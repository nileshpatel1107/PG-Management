using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using PGMS.Api;
using PGMS.Application.Services;
using PGMS.Domain.Entities;
using PGMS.Infrastructure.Data;
using PGMS.Infrastructure.Services;

var connection = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
if (connection.Host != "localhost" || connection.Database != "pgms_notice_qa")
    throw new Exception("Run only against localhost/pgms_notice_qa with notifications.mjs UI fixtures.");

var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
{
    ["Notifications:EmailEnabled"] = "true", ["Notifications:ApiKey"] = "dummy",
    ["Notifications:From"] = "Alerts <alerts@example.test>"
}).Build();
var services = new ServiceCollection();
services.AddSingleton<IConfiguration>(config);
services.AddDbContext<ApplicationDbContext>(o => o.UseNpgsql(connection.ConnectionString));
services.AddScoped<IRentService, RentService>();
services.AddScoped<NotificationService>();
await using var sp = services.BuildServiceProvider();
using var scope = sp.CreateScope();
var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
var service = scope.ServiceProvider.GetRequiredService<NotificationService>();
var tenant = await db.Tenants.Include(t=>t.User).Include(t=>t.PG.Owner)
    .SingleAsync(t=>t.User.Email == "maya-mailtest@example.test");
var mock = new MockProvider();
var worker = new NotificationWorker(sp.GetRequiredService<IServiceScopeFactory>(), config, mock,
    NullLogger<NotificationWorker>.Instance);
var ct = CancellationToken.None;
await db.Notifications.ExecuteUpdateAsync(x=>x.SetProperty(n=>n.RetryAt,(DateTime?)null));
await db.Notifications.Where(n=>n.TenantId==tenant.Id).ExecuteDeleteAsync();
await service.Schedule(ct);
await service.Schedule(ct);
var notice = await db.Notifications.SingleAsync(n=>n.TenantId==tenant.Id);
if (notice.RetryAt == null || notice.ComplaintId != null) throw new Exception("Missing scheduled reminder");
await worker.Deliver(ct);
await db.Entry(notice).ReloadAsync();
if (notice.Attempts != 1 || notice.RetryAt <= DateTime.UtcNow || notice.SentAt != null) throw new Exception("Missing retry");
notice.RetryAt = DateTime.UtcNow;
await db.SaveChangesAsync();
await worker.Deliver(ct);
await db.Entry(notice).ReloadAsync();
if (notice.SentAt == null || mock.Keys.Count != 2 || mock.Keys[0] != mock.Keys[1] ||
    mock.Recipients.Last() != tenant.User.Email) throw new Exception("Invalid retry");
db.Complaints.Add(new Complaint{TenantId=tenant.Id, Title="Private content", Description="Personal details"});
await db.SaveChangesAsync();
await worker.Deliver(ct);
await worker.Deliver(ct);
if (mock.Keys.Count != 3 || mock.Recipients.Last() != tenant.PG.Owner.Email) throw new Exception("Wrong complaint delivery");
Console.WriteLine("PASS weekly deduplication, Resend payload, retry keys, delivery and complaint privacy");

class MockProvider : HttpMessageHandler, IHttpClientFactory
{
    public List<string> Keys { get; } = [];
    public List<string> Recipients { get; } = [];
    public HttpClient CreateClient(string name) => new(this, false);
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        if (request.RequestUri?.ToString() != "https://api.resend.com/emails" ||
            request.Headers.Authorization?.ToString() != "Bearer dummy") throw new Exception("Unexpected request");
        Keys.Add(request.Headers.GetValues("Idempotency-Key").Single());
        var body = await request.Content!.ReadAsStringAsync(token);
        if (body.Contains("Private content") || body.Contains("Personal details")) throw new Exception("Sensitive email");
        using var json = JsonDocument.Parse(body);
        Recipients.Add(json.RootElement.GetProperty("to")[0].GetString()!);
        return new HttpResponseMessage(Keys.Count == 1 ? HttpStatusCode.TooManyRequests : HttpStatusCode.OK);
    }
}
