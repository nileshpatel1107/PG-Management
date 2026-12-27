using Microsoft.EntityFrameworkCore;
using PGMS.Domain.Entities;
using PGMS.Infrastructure.Data;

namespace PGMS.Api;

internal static class ExpenseSchedule
{
    public static async Task Run(ApplicationDbContext db, DateOnly today, Guid[]? scope = null)
    {
        var ids = scope ?? await db.PGs.Select(p => p.Id).ToArrayAsync();
        var horizon = today.AddDays(3);
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(548312)");
        var rules = await db.ExpenseRules.Where(r => ids.Contains(r.PGId) && r.Active && r.NextMonth <= horizon).ToListAsync();
        foreach (var rule in rules)
        {
            while (rule.NextMonth <= horizon)
            {
                var month = rule.NextMonth;
                rule.NextMonth = month.AddMonths(1);
                db.Expenses.Add(new Expense {
                    PGId = rule.PGId, Title = rule.Title, Category = rule.Category, Vendor = rule.Vendor,
                    Amount = rule.Amount, RuleId = rule.Id, Occurrence = month,
                    Due = month.AddDays(Math.Min(rule.Day, DateTime.DaysInMonth(month.Year, month.Month)) - 1)
                });
            }
        }
        await db.SaveChangesAsync();
        var open = await db.Expenses.Where(e => ids.Contains(e.PGId) && e.Due <= horizon &&
            e.Payments.Sum(p => p.Amount) < e.Amount)
            .Select(e => new { e.Id, e.PGId, e.PG.OwnerId, e.Title, e.Due }).ToListAsync();
        var sent = (await db.Notifications.Where(n => ids.Contains(n.PGId) && n.ExpenseId != null)
            .Select(n => n.ReminderKey).ToListAsync()).ToHashSet();
        foreach (var bill in open)
        {
            var late = bill.Due < today;
            var key = $"expense/{bill.Id:N}/{bill.OwnerId:N}/{bill.Due:yyyyMMdd}/{late}";
            if (sent.Contains(key)) continue;
            await db.Notifications.Where(n => n.ExpenseId == bill.Id).ExecuteUpdateAsync(u => u.SetProperty(n => n.IsRead, true));
            db.Notifications.Add(new Notification {
                UserId = bill.OwnerId, PGId = bill.PGId, ExpenseId = bill.Id, ReminderKey = key, RetryAt = null,
                Title = late ? "Overdue expense" : "Upcoming expense",
                Message = $"{bill.Title} is due on {bill.Due:dd MMM yyyy}. Review the balance in Finance."
            });
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }
}
