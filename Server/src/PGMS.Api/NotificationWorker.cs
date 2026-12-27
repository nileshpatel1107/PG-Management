using Microsoft.EntityFrameworkCore;
using PGMS.Infrastructure.Data;
using PGMS.Infrastructure.Services;

namespace PGMS.Api;

public class NotificationWorker(IServiceScopeFactory scopes, IConfiguration config,
    IHttpClientFactory clients, ILogger<NotificationWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        DateOnly? lastScan = null;
        var enabled = config.GetValue<bool>("Notifications:EmailEnabled");
        if (enabled && new[] { "ApiKey", "From" }.Any(k => string.IsNullOrWhiteSpace(config["Notifications:" + k])))
        {
            log.LogError("Email disabled. Supply Notifications ApiKey and From.");
            enabled = false;
        }
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var now = DateTime.UtcNow.AddMinutes(330);
                if (now.Hour >= 9 && lastScan != DateOnly.FromDateTime(now))
                {
                    using var scope = scopes.CreateScope();
                    await scope.ServiceProvider.GetRequiredService<NotificationService>().Schedule(ct);
                    await ExpenseSchedule.Run(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>(), DateOnly.FromDateTime(now));
                    lastScan = DateOnly.FromDateTime(now);
                }
            }
            catch (Exception e) when (!ct.IsCancellationRequested) { log.LogError(e, "Rent reminder scan failed"); }

            try
            {
                if (enabled) await Deliver(ct);
            }
            catch (Exception e) when (!ct.IsCancellationRequested) { log.LogError(e, "Email batch failed"); }
            await Task.Delay(TimeSpan.FromSeconds(30), ct);
        }
    }

    public async Task Deliver(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var service = scope.ServiceProvider.GetRequiredService<NotificationService>();
        using var client = clients.CreateClient("Resend");
        var now = DateTime.UtcNow;
        // Never replay old notifications when delivery is enabled later.
        var batch = await db.Notifications.Where(n => n.RetryAt <= now && n.CreatedAt > now.AddHours(-23))
            .OrderBy(n => n.CreatedAt).Take(20).ToListAsync(ct);
        foreach (var n in batch)
        {
            var user = await service.EmailRecipient(n);
            n.RetryAt = null;
            if (user != null)
            {
                n.Attempts++;
                using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails");
                request.Headers.Authorization = new("Bearer", config["Notifications:ApiKey"]);
                request.Headers.Add("Idempotency-Key", $"pgms/{n.Id}");
                // Avoid exposing complaint details, balances or user-supplied text in email.
                var action = n.ComplaintId == null
                    ? "You have outstanding rent. Sign in to PGMS and open Rent to review your balance and receipts."
                    : "Sign in to PGMS and open Complaints to see the details.";
                request.Content = JsonContent.Create(new {
                    from = config["Notifications:From"], to = new[] { user.Email },
                    subject = "PGMS | " + n.Title, text = n.Title + "\n\n" + action
                });
                try
                {
                    using var response = await client.SendAsync(request, ct);
                    if (response.IsSuccessStatusCode) n.SentAt = DateTime.UtcNow;
                    else log.LogWarning("Email {Id} returned {Status}", n.Id, response.StatusCode);
                }
                catch (Exception e) when (!ct.IsCancellationRequested && e is HttpRequestException or TaskCanceledException)
                {
                    log.LogWarning("Email request failed for {Id}", n.Id);
                }
                if (n.SentAt == null && n.Attempts < 5)
                    n.RetryAt = DateTime.UtcNow.AddMinutes(Math.Pow(4, n.Attempts - 1));
            }
            await db.SaveChangesAsync(ct);
            await Task.Delay(600, ct);
        }
    }
}
