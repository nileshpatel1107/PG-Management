using Microsoft.EntityFrameworkCore;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;

namespace PGMS.Infrastructure.Services;

public static class BudgetTracker
{
    public record Spending(Guid PGId, string Category, decimal Amount);
    public record Progress(Guid Id, Guid Revision, Guid PGId, string Category, decimal Amount,
        int WarningPercent, decimal Spent, string Status);

    public static async Task<List<Progress>> Read(ApplicationDbContext db, DateOnly month, Guid[] ids,
        IEnumerable<Spending>? payments = null)
    {
        var limits = await db.Budgets.AsNoTracking().Where(b => ids.Contains(b.PGId) && b.Month == month)
            .OrderBy(b => b.Category).ToListAsync();
        if (limits.Count == 0) return [];
        var end = month.AddMonths(1);
        payments ??= await db.Expenses.Where(e => ids.Contains(e.PGId))
            .SelectMany(e => e.Payments.Where(p => p.PaidOn >= month && p.PaidOn < end)
                .Select(p => new Spending(e.PGId, e.Category, p.Amount))).ToListAsync();
        var sums = new Dictionary<(Guid, string), decimal>();
        foreach (var p in payments)
        {
            var all = (p.PGId, "");
            var key = (p.PGId, p.Category.Trim().ToUpperInvariant());
            sums[all] = sums.GetValueOrDefault(all) + p.Amount;
            sums[key] = sums.GetValueOrDefault(key) + p.Amount;
        }
        return limits.Select(b =>
        {
            var paid = sums.GetValueOrDefault((b.PGId, b.CategoryKey));
            var status = paid > b.Amount ? "Over budget" : paid == b.Amount ? "Limit reached" :
                paid * 100 >= b.Amount * b.WarningPercent ? "Near limit" : "On track";
            return new Progress(b.Id, b.Revision, b.PGId, b.Category, b.Amount, b.WarningPercent, paid, status);
        }).ToList();
    }

    // Reconcile on inbox refresh so edits, archiving and restoration all use the same current totals.
    public static async Task RefreshInbox(ApplicationDbContext db, User user)
    {
        if (user.Role != Role.PGAdmin || user.PGId is not Guid pgId ||
            !await db.PGs.AnyAsync(p => p.Id == pgId && p.OwnerId == user.Id)) return;
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock(62193, {pgId.GetHashCode()})");
        var alerts = await db.Notifications.Where(n => n.UserId == user.Id && n.PGId == pgId &&
            n.ReminderKey != null && n.ReminderKey.StartsWith("budget/")).ToListAsync();
        var month = RentRate.Month(RentRate.Today);
        foreach (var b in await Read(db, month, [pgId]))
        {
            if (b.Status == "On track") continue;
            var key = $"budget/{user.Id:N}/{b.Id:N}";
            var alert = alerts.FirstOrDefault(n => n.ReminderKey == key);
            if (alert == null)
            {
                alert = new Notification { UserId = user.Id, PGId = pgId, ReminderKey = key, RetryAt = null };
                db.Notifications.Add(alert);
            }
            else alerts.Remove(alert);
            if (alert.Title != b.Status)
            {
                alert.IsRead = false;
                alert.CreatedAt = DateTime.UtcNow;
            }
            alert.Title = b.Status;
            var category = b.Category.Length == 0 ? "All spending" : b.Category;
            alert.Message = $"{month:MMM yyyy} / {category} - INR {b.Spent:N2} spent of {b.Amount:N2}.";
        }
        db.Notifications.RemoveRange(alerts);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }
}
