using Microsoft.EntityFrameworkCore;
using Npgsql;
using PGMS.Application.DTOs.Rent;
using PGMS.Application.Services;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;

namespace PGMS.Infrastructure.Services;

public class NotificationService(ApplicationDbContext db, IRentService rent)
{
    public IQueryable<Notification> Inbox(User user) => db.Notifications.Where(n =>
        n.UserId == user.Id && n.PGId == user.PGId &&
        (n.ReminderKey != null && n.ReminderKey.StartsWith("budget/") ?
            user.Role == Role.PGAdmin && db.PGs.Any(p => p.Id == n.PGId && p.OwnerId == user.Id) :
        n.ExpenseId != null ? user.Role == Role.PGAdmin && db.Expenses.Any(e =>
            e.Id == n.ExpenseId && e.PGId == n.PGId && e.PG.OwnerId == user.Id &&
            e.Payments.Sum(p => p.Amount) < e.Amount) :
        db.Tenants.Any(t => t.Id == n.TenantId && t.PGId == n.PGId && !t.PG.IsDeleted &&
            ((user.Role == Role.Tenant && t.UserId == user.Id) ||
             (user.Role == Role.PGAdmin && t.PG.OwnerId == user.Id && (n.ComplaintId != null || n.TransferId != null)))) &&
        (n.ComplaintId == null || db.Complaints.Any(c => c.Id == n.ComplaintId && c.TenantId == n.TenantId))));

    private IQueryable<Tenant> Active => db.Tenants.Where(t => t.ExitDate == null &&
        t.User.IsActive && t.User.Role == Role.Tenant && t.User.PGId == t.PGId && !t.PG.IsDeleted);

    private static IEnumerable<RentRow> Dues(RentLedger ledger) =>
        ledger.Rows.Concat(ledger.EarlierDues).Where(r => !r.Archived && r.Balance > 0);

    public async Task<bool> Remind(User actor, Guid tenantId)
    {
        var tenant = await Active.SingleOrDefaultAsync(t => t.Id == tenantId &&
            (actor.Role == Role.SuperAdmin || (t.PGId == actor.PGId && t.PG.OwnerId == actor.Id)));
        if (tenant == null) throw new KeyNotFoundException("Active student not found.");
        var ledger = await rent.Read(actor, null, tenant.PGId);
        var balance = Dues(ledger).Where(r => r.TenantId == tenantId).Sum(r => r.Balance);
        return balance > 0 && await Queue(tenant, balance, ledger.Today);
    }

    private async Task<bool> Queue(Tenant tenant, decimal balance, DateOnly day)
    {
        var notice = new Notification
        {
            UserId = tenant.UserId, PGId = tenant.PGId, TenantId = tenant.Id,
            ReminderKey = $"{tenant.Id:N}/{day:yyyyMMdd}",
            Title = "Rent reminder",
            Message = FormattableString.Invariant($"INR {balance:N2} outstanding as of {day:d MMM}. View rent for a breakdown.")
        };
        db.Notifications.Add(notice);
        try { await db.SaveChangesAsync(); return true; }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: "23505" })
        {
            db.Entry(notice).State = EntityState.Detached;
            return false;
        }
    }

    public async Task Schedule(CancellationToken ct)
    {
        var owners = await db.Users.Where(u => u.Role == Role.PGAdmin && u.IsActive &&
            db.PGs.Any(p => p.Id == u.PGId && p.OwnerId == u.Id)).ToListAsync(ct);
        var since = RentRate.Today.AddDays(-6).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddMinutes(-330);
        foreach (var owner in owners)
        {
            var eligible = await Active.Where(t => t.PGId == owner.PGId && !db.Notifications.Any(n =>
                n.TenantId == t.Id && n.ReminderKey != null && n.CreatedAt >= since)).ToDictionaryAsync(t => t.Id, ct);
            if (eligible.Count == 0) continue;
            var ledger = await rent.Read(owner, null, owner.PGId);
            foreach (var group in Dues(ledger).GroupBy(r => r.TenantId))
                if (eligible.TryGetValue(group.Key, out var tenant))
                    await Queue(tenant, group.Sum(r => r.Balance), ledger.Today);
        }
    }

    public async Task<User?> EmailRecipient(Notification notice)
    {
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == notice.UserId && u.IsActive);
        if (user == null || !await Inbox(user).AnyAsync(n => n.Id == notice.Id)) return null;
        if (notice.ComplaintId != null) return user;
        if (!await Active.AnyAsync(t => t.Id == notice.TenantId)) return null;
        return Dues(await rent.Read(user, null, null)).Any(r => r.TenantId == notice.TenantId) ? user : null;
    }
}
