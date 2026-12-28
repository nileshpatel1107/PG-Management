using System.Data;
using Microsoft.EntityFrameworkCore;
using PGMS.Application.Services;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Domain.Interfaces;
using PGMS.Infrastructure.Data;

namespace PGMS.Infrastructure.Services;

public record ArchivedItem(string Kind, Guid Id, string Name, string Detail, string? Property,
    DateTime? ArchivedAt, string? Blocked = null, string? Assignment = null);

public record RestoreOptions(bool EnableLogin = false, bool RestoreBed = false);

public class RecycleBin(ApplicationDbContext db, IUnitOfWork unit)
{
    private const string MissingPG = "Restore the property first.";
    private const string Taken = "This room number is in use. Rename the active room before restoring.";
    private const string Replaced = "Another administrator now manages this property.";

    private IQueryable<MonthlyBudget> Budgets(User actor) =>
        db.Budgets.IgnoreQueryFilters().Where(b => b.IsDeleted && db.PGs.Any(p =>
            !p.IsDeleted && p.Id == b.PGId && (actor.Role == Role.SuperAdmin ||
                actor.Role == Role.PGAdmin && actor.PGId == p.Id && p.OwnerId == actor.Id)));

    private IQueryable<Expense> Expenses(User actor) => db.Expenses.IgnoreQueryFilters().Where(e =>
        e.IsDeleted && !e.PG.IsDeleted && (actor.Role == Role.SuperAdmin ||
            (actor.Role == Role.PGAdmin && e.PGId == actor.PGId && e.PG.OwnerId == actor.Id)));

    private IQueryable<Room> Rooms(User actor) => db.Rooms.IgnoreQueryFilters().Where(r =>
        r.IsDeleted && (actor.Role == Role.SuperAdmin ||
            (actor.Role == Role.PGAdmin && actor.PGId == r.PGId && !r.PG.IsDeleted)));

    private IQueryable<User> Accounts() => db.Users.IgnoreQueryFilters()
        .Where(u => u.IsDeleted && u.Role != Role.SuperAdmin);

    private IQueryable<Complaint> Withdrawals(User actor) => db.Complaints.IgnoreQueryFilters()
        .Where(c => c.IsDeleted && c.Status == ComplaintStatus.Pending &&
            c.Tenant.UserId == actor.Id && c.Tenant.PGId == actor.PGId &&
            !c.Tenant.IsDeleted && !c.Tenant.PG.IsDeleted);

    public async Task<List<ArchivedItem>> List(User actor)
    {
        var items = new List<ArchivedItem>();
        if (actor.Role == Role.SuperAdmin)
        {
            items.AddRange(await db.PGs.IgnoreQueryFilters().Where(p => p.IsDeleted)
                .Select(p => new ArchivedItem("property", p.Id, p.Name, p.Address,
                    null, p.UpdatedAt, null, null)).ToListAsync());

            items.AddRange(await Accounts().Select(u => new ArchivedItem("user", u.Id,
                u.FullName ?? u.Email, (u.Role == Role.Tenant ? "Student" : u.Role == Role.PGAdmin ? "PG admin" : "Staff") + " / " + u.Email,
                u.PG == null ? null : u.PG.Name, u.UpdatedAt,
                u.PG != null && u.PG.IsDeleted ? MissingPG :
                    u.Role == Role.PGAdmin && u.PG != null && u.PG.OwnerId != u.Id ? Replaced : null,
                u.Tenant != null && u.Tenant.RoomNumber != null && u.Tenant.BedNumber != null
                    ? "Room " + u.Tenant.RoomNumber + " / " + u.Tenant.BedNumber : null)).ToListAsync());
        }
        if (actor.Role is Role.SuperAdmin or Role.PGAdmin)
        {
            var budgets = await Budgets(actor).Select(b => new {
                b.Id, b.Category, b.Month, b.Amount, b.UpdatedAt,
                Property = db.PGs.Where(p => p.Id == b.PGId).Select(p => p.Name).FirstOrDefault(),
                Replaced = db.Budgets.Any(active => !active.IsDeleted && active.PGId == b.PGId &&
                    active.Month == b.Month && active.CategoryKey == b.CategoryKey)
            }).ToListAsync();
            items.AddRange(budgets.Select(b => new ArchivedItem("budget", b.Id,
                b.Category == "" ? "All spending" : b.Category, $"{b.Month:MMM yyyy} / INR {b.Amount:N2}",
                b.Property, b.UpdatedAt, b.Replaced ? "A budget already exists for this month and category." : null)));
            items.AddRange(await Expenses(actor).Select(e => new ArchivedItem("expense", e.Id,
                e.Title, e.Category, e.PG.Name, e.UpdatedAt, null, null)).ToListAsync());
            items.AddRange(await Rooms(actor).Select(r => new ArchivedItem("room", r.Id,
                "Room " + r.RoomNumber, r.Capacity + (r.Capacity == 1 ? " bed" : " beds"),
                r.PG.Name, r.UpdatedAt, r.PG.IsDeleted ? MissingPG :
                    db.Rooms.Any(other => !other.IsDeleted && other.PGId == r.PGId &&
                        other.RoomNumber == r.RoomNumber) ? Taken : null, null)).ToListAsync());
        }
        if (actor.Role == Role.Tenant)
        {
            items.AddRange(await Withdrawals(actor).Select(c => new ArchivedItem("complaint", c.Id,
                c.Title, "Withdrawn complaint", c.Tenant.PG.Name, c.UpdatedAt, null, null)).ToListAsync());
        }
        return items.OrderByDescending(i => i.ArchivedAt).ToList();
    }

    public async Task Restore(User actor, string kind, Guid id, RestoreOptions options)
    {
        // Keep dependency checks and all child changes in the same snapshot.
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead);
        switch (kind)
        {
            case "property" when actor.Role == Role.SuperAdmin:
                var pg = await db.PGs.IgnoreQueryFilters().SingleOrDefaultAsync(p => p.Id == id && p.IsDeleted);
                if (pg == null) throw Missing();
                pg.IsDeleted = false;
                break;
            case "budget" when actor.Role is Role.SuperAdmin or Role.PGAdmin:
                var budget = await Budgets(actor).SingleOrDefaultAsync(b => b.Id == id);
                if (budget == null) throw Missing();
                if (await db.Budgets.AnyAsync(b => b.PGId == budget.PGId && b.Month == budget.Month &&
                    b.CategoryKey == budget.CategoryKey))
                    throw new InvalidOperationException("A budget already exists for this month and category.");
                budget.IsDeleted = false;
                budget.Revision = Guid.NewGuid();
                break;
            case "expense" when actor.Role is Role.SuperAdmin or Role.PGAdmin:
                var expense = await Expenses(actor).SingleOrDefaultAsync(e => e.Id == id);
                if (expense == null) throw Missing();
                expense.IsDeleted = false;
                expense.Revision = Guid.NewGuid();
                break;
            case "room" when actor.Role is Role.SuperAdmin or Role.PGAdmin:
                var room = await Rooms(actor).Include(r => r.PG).SingleOrDefaultAsync(r => r.Id == id);
                if (room == null) throw Missing();
                if (room.PG.IsDeleted) throw new InvalidOperationException(MissingPG);
                if (await db.Rooms.AnyAsync(r => r.PGId == room.PGId && r.RoomNumber == room.RoomNumber))
                    throw new InvalidOperationException(Taken);
                room.PG.UpdatedAt = DateTime.UtcNow;
                room.IsDeleted = false;
                foreach (var bed in await db.Beds.IgnoreQueryFilters().Where(b => b.RoomId == id && b.IsDeleted).ToListAsync())
                    bed.IsDeleted = false;
                break;
            case "user" when actor.Role == Role.SuperAdmin:
                await RestoreUser(id, options);
                break;
            case "complaint" when actor.Role == Role.Tenant:
                var complaint = await Withdrawals(actor).SingleOrDefaultAsync(c => c.Id == id);
                if (complaint == null) throw Missing();
                complaint.IsDeleted = false;
                break;
            default:
                throw Missing();
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    private static KeyNotFoundException Missing() => new("Archived record unavailable. Refresh the recycle bin.");

    private async Task RestoreUser(Guid id, RestoreOptions options)
    {
        var user = await Accounts().Include(u => u.PG).Include(u => u.Tenant).SingleOrDefaultAsync(u => u.Id == id);
        if (user == null) throw Missing();
        if (user.PG?.IsDeleted == true) throw new InvalidOperationException(MissingPG);
        if (user.Role == Role.PGAdmin && user.PG != null && user.PG.OwnerId != id)
            throw new InvalidOperationException(Replaced);

        user.IsDeleted = false;
        user.IsActive = options.EnableLogin;
        if (user.Role != Role.Tenant || user.Tenant is not { } tenant) return;
        if (!tenant.IsDeleted || user.PGId != tenant.PGId)
            throw new InvalidOperationException("Check the student and property assignment before restoring.");

        if (tenant.Settled)
        {
            tenant.IsDeleted = false;
            return;
        }

        if (options.RestoreBed)
        {
            var bed = tenant.BedId.HasValue
                ? await db.Beds.Include(b => b.Room).SingleOrDefaultAsync(b => b.Id == tenant.BedId)
                : null;
            if (tenant.BedId.HasValue && (bed == null || bed.Room.PGId != tenant.PGId))
                throw new InvalidOperationException("Previous bed unavailable. Restore without a bed.");
            await RoomBeds.ValidateAssignmentAsync(unit, tenant.PGId,
                bed?.Room.RoomNumber ?? tenant.RoomNumber, bed?.BedNumber ?? tenant.BedNumber);
            if (bed != null) bed.IsOccupied = true;
        }
        else
        {
            tenant.BedId = null;
            tenant.RoomNumber = null;
            tenant.BedNumber = null;
        }

        // Clearing ExitDate must not create rent for complete months spent archived.
        var current = RentRate.Month(RentRate.Today);
        if (!await db.RentRates.AnyAsync(rate => rate.TenantId == tenant.Id))
        {
            // Tenancies already archived during ledger rollout have no opening rate.
            db.RentRates.Add(new RentRate { TenantId = tenant.Id, FromMonth = current, Amount = tenant.MonthlyRent });
        }
        else if (tenant.ExitDate is DateTime exit)
        {
            var firstSkipped = RentRate.Month(DateOnly.FromDateTime(exit.AddMinutes(330))).AddMonths(1);
            if (firstSkipped < current)
            {
                db.RentRates.Add(new RentRate { TenantId = tenant.Id, FromMonth = firstSkipped, Amount = 0 });
                db.RentRates.Add(new RentRate { TenantId = tenant.Id, FromMonth = current, Amount = tenant.MonthlyRent });
            }
        }
        tenant.ExitDate = null;
        tenant.IsDeleted = false;
    }
}
