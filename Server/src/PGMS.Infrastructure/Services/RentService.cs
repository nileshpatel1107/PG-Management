using Microsoft.EntityFrameworkCore;
using Npgsql;
using PGMS.Application.DTOs.Rent;
using PGMS.Application.Services;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;
using static PGMS.Domain.Entities.RentRate;

namespace PGMS.Infrastructure.Services;

public class RentService(ApplicationDbContext db) : IRentService
{
    private IQueryable<PG> Properties(User actor) => actor.Role switch
    {
        Role.SuperAdmin => db.PGs.IgnoreQueryFilters(),
        Role.PGAdmin => db.PGs.Where(p => p.Id == actor.PGId && p.OwnerId == actor.Id),
        Role.Tenant => db.PGs.Where(p => p.Id == actor.PGId),
        _ => throw new UnauthorizedAccessException()
    };

    private IQueryable<Tenant> Residents(User actor)
    {
        var ids = Properties(actor).Select(p => p.Id);
        // Preserve settled records and unpaid balances after an account is archived.
        // IgnoreQueryFilters also affects subqueries, so explicitly scope archived PGs.
        var residents = db.Tenants.IgnoreQueryFilters()
            .Where(t => ids.Contains(t.PGId) && (actor.Role == Role.SuperAdmin || !t.PG.IsDeleted));
        return actor.Role == Role.Tenant
            ? residents.Where(t => t.UserId == actor.Id && !t.IsDeleted)
            : residents;
    }

    private IQueryable<RentPayment> Payments(User actor)
    {
        var residents = Residents(actor);
        return db.RentPayments.AsNoTracking().Where(p =>
            residents.Any(t => t.Id == p.TenantId && t.PGId == p.PGId));
    }

    private static Receipt ToReceipt(RentPayment p) =>
        new(p.Id, p.TenantId, p.Month, p.PaidOn, p.RecordedAt, p.Rent, p.Amount, p.BalanceAfter,
            p.Method, p.Reference, p.Student, p.Property, p.Address, p.Room, p.Bed, p.Collector);

    public async Task<Receipt> GetReceipt(User actor, long id) =>
        ToReceipt(await Payments(actor).SingleOrDefaultAsync(p => p.Id == id)
            ?? throw new KeyNotFoundException("Receipt not found."));

    private static DateOnly Local(DateTime time) => DateOnly.FromDateTime(time.AddMinutes(330));

    private static void CheckMonth(DateOnly month)
    {
        if (month.Day != 1 || month > Month(Today) || month.Year < 2000)
            throw new ArgumentException("Choose a valid billing month up to the current month.");
    }

    public async Task<RentLedger> Read(User actor, DateOnly? month, Guid? pgId)
    {
        var period = month ?? Month(Today);
        CheckMonth(period);
        var properties = await Properties(actor).OrderBy(p => p.Name)
            .Select(p => new PropertyOption(p.Id, p.Name)).ToListAsync();
        if (pgId.HasValue && properties.All(p => p.Id != pgId))
            throw new KeyNotFoundException("Property not found.");

        var residents = Residents(actor);
        if (pgId.HasValue) residents = residents.Where(t => t.PGId == pgId);
        var students = await residents.OrderBy(t => t.FullName ?? t.User.Email)
            .Select(t => new
            {
                t.Id, t.PGId, t.PG.Name, t.User.Email, t.RoomNumber, t.BedNumber, t.JoinDate, t.ExitDate,
                Student = t.FullName ?? t.User.FullName ?? t.User.Email,
                Archived = t.IsDeleted || t.User.IsDeleted || t.PG.IsDeleted
            }).ToListAsync();

        var ids = students.Select(t => t.Id).ToArray();
        var rates = (await db.RentRates.AsNoTracking()
            .Where(r => ids.Contains(r.TenantId) && r.FromMonth <= period)
            .OrderBy(r => r.FromMonth).ThenBy(r => r.Id).ToListAsync()).ToLookup(r => r.TenantId);
        var payments = Payments(actor).Where(p => ids.Contains(p.TenantId));
        var receipts = await payments.Where(p => p.Month == period).OrderByDescending(p => p.Id).ToListAsync();
        var prior = await payments.Where(p => p.Month < period)
            .GroupBy(p => new { p.TenantId, p.Month })
            .Select(g => new { g.Key.TenantId, g.Key.Month, Rent = g.Max(p => p.Rent), Paid = g.Sum(p => p.Amount) })
            .ToListAsync();
        var paid = prior.ToDictionary(x => (x.TenantId, x.Month), x => (x.Rent, x.Paid));
        foreach (var group in receipts.GroupBy(p => p.TenantId))
            paid[(group.Key, period)] = (group.First().Rent, group.Sum(p => p.Amount));

        var rows = new List<RentRow>();
        var earlier = new List<RentRow>();
        foreach (var t in students)
        {
            var history = rates[t.Id].ToArray();
            if (history.Length == 0) continue;
            var joined = Local(t.JoinDate);
            var exit = t.ExitDate.HasValue ? Local(t.ExitDate.Value) : DateOnly.MaxValue;
            int rateIndex = 0;
            for (var m = history[0].FromMonth; m <= period; m = m.AddMonths(1))
            {
                while (rateIndex + 1 < history.Length && history[rateIndex + 1].FromMonth <= m) rateIndex++;
                var hasPayment = paid.TryGetValue((t.Id, m), out var entry);
                if (!hasPayment && (m < Month(joined) || joined > Today || m > Month(exit)
                    || (t.Archived && !t.ExitDate.HasValue))) continue;
                // First installment freezes the charge. Future profile edits never rewrite a receipt.
                var rent = hasPayment ? entry.Rent : history[rateIndex].Amount;
                if (m < period && !(rent > entry.Paid)) continue;
                var row = new RentRow(t.Id, t.PGId, t.Name, t.Student, t.Email, t.RoomNumber, t.BedNumber,
                    m, m < joined ? joined : m, rent, entry.Paid, t.Archived);
                if (m == period) rows.Add(row);
                else earlier.Add(row);
            }
        }

        return new RentLedger(Today, period, properties, rows, earlier, receipts.Select(ToReceipt).ToList());
    }

    // All writers lock the same tenancy before reading rates and payments. A second
    // cashier must observe the first commit, even for a first partial payment.
    private async Task<Tenant> LockResident(User actor, Guid tenantId)
    {
        if (actor.Role is not (Role.SuperAdmin or Role.PGAdmin))
            throw new UnauthorizedAccessException();
        var scoped = Residents(actor).Where(t => t.Id == tenantId);
        if (!await scoped.AnyAsync()) throw new KeyNotFoundException("Student not found.");
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT id FROM tenants WHERE id = {tenantId} FOR UPDATE");
        return await scoped.Include(t => t.User).Include(t => t.PG).SingleOrDefaultAsync()
            ?? throw new KeyNotFoundException("Student not found.");
    }

    public async Task SetRate(User actor, Guid tenantId, decimal? amount)
    {
        if (amount == null) throw new ArgumentException("Enter the monthly rent.");
        await using var tx = await db.Database.BeginTransactionAsync();
        var tenant = await LockResident(actor, tenantId);
        if (tenant.MonthlyRent != null || tenant.IsDeleted || tenant.PG.IsDeleted || tenant.ExitDate != null)
            throw new InvalidOperationException("This rate cannot be set here. Refresh and check the student profile.");
        tenant.MonthlyRent = amount;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }

    public async Task<Receipt> Receive(User actor, RecordPayment payment)
    {
        var month = payment.Month;
        CheckMonth(month);
        if (payment.Amount <= 0 || payment.Amount > 99999999.99m || decimal.Round(payment.Amount, 2) != payment.Amount)
            throw new ArgumentException("Use a positive amount with at most two decimal places.");
        // Only an internal checkout transaction can convert held funds to rent.
        var deposit = db.Database.CurrentTransaction != null && payment.Method == "Security deposit";
        if (payment.RequestId == Guid.Empty || !deposit && payment.Method is not ("Cash" or "UPI" or "Bank transfer" or "Card"))
            throw new ArgumentException("Choose a valid payment method and request ID.");
        var reference = string.IsNullOrWhiteSpace(payment.Reference) ? null : payment.Reference.Trim().ToUpperInvariant();
        if (reference?.Length > 80 || (!deposit && payment.Method != "Cash" && reference == null))
            throw new ArgumentException("Add a transaction reference of up to 80 characters.");
        if (payment.PaidOn < month || payment.PaidOn > Today)
            throw new ArgumentException("Check the payment date.");

        // A transfer review owns the transaction encompassing both the receipt and the decision.
        await using var tx = db.Database.CurrentTransaction == null ? await db.Database.BeginTransactionAsync() : null;
        var tenant = await LockResident(actor, payment.TenantId);
        // Direct entry and verified transfers share the receipt writer. Only the
        // locked review transaction may post a pending reference.
        if (tx != null && reference != null && await db.RentTransfers.AnyAsync(t =>
            t.PGId == tenant.PGId && t.Status == "Pending" && t.Reference == reference))
            throw new RentConflictException("Review this payment in the transfer queue.");
        var payments = db.RentPayments.Where(p => p.TenantId == tenant.Id && p.PGId == tenant.PGId);
        var existing = await payments.SingleOrDefaultAsync(p => p.RequestId == payment.RequestId);
        if (existing != null)
        {
            if (existing.CollectedBy == actor.Id && existing.Amount == payment.Amount && existing.Month == month
                && existing.PaidOn == payment.PaidOn && existing.Method == payment.Method && existing.Reference == reference)
                return ToReceipt(existing);
            throw new RentConflictException("This request was already used for a different payment.");
        }

        if (tenant.Settled) throw new RentConflictException("This student has checked out.");
        if (tx != null && actor.Role == Role.PGAdmin && payment.Method != "Cash" &&
            await db.RentDestinations.AnyAsync(d => d.PGId == tenant.PGId))
            throw new RentConflictException("Use student payment verification for digital payments.");
        var previous = await payments.Where(p => p.Month == month).OrderByDescending(p => p.Id).FirstOrDefaultAsync();
        var joined = Local(tenant.JoinDate);
        if (payment.PaidOn < joined || previous == null && (month < Month(joined) ||
            (tenant.ExitDate.HasValue && month > Month(Local(tenant.ExitDate.Value))) ||
            (tenant.IsDeleted || tenant.PG.IsDeleted) && !tenant.ExitDate.HasValue))
            throw new ArgumentException("This billing month is outside the tenancy.");
        var rent = previous?.Rent ?? await db.RentRates.Where(r => r.TenantId == tenant.Id && r.FromMonth <= month)
            .OrderByDescending(r => r.FromMonth).ThenByDescending(r => r.Id).Select(r => r.Amount).FirstOrDefaultAsync()
            ?? throw new InvalidOperationException("Set the monthly rent before recording a payment.");
        var balance = previous?.BalanceAfter ?? rent;
        if (balance != payment.ExpectedBalance)
            throw new RentConflictException("The balance changed. Refresh and review recent receipts before continuing.");
        if (payment.Amount > balance)
            throw new ArgumentException("The payment exceeds the outstanding balance.");

        // PostgreSQL stores timestamps to microsecond precision. Match the first response to reprints.
        var now = DateTime.UtcNow;
        var receipt = new RentPayment
        {
            RequestId = payment.RequestId, TenantId = tenant.Id, PGId = tenant.PGId, CollectedBy = actor.Id,
            Collector = actor.FullName ?? actor.Email, Student = tenant.FullName ?? tenant.User.FullName ?? tenant.User.Email,
            Property = tenant.PG.Name, Address = tenant.PG.Address, Room = tenant.RoomNumber, Bed = tenant.BedNumber,
            Month = month, Amount = payment.Amount, Method = payment.Method, Reference = reference,
            PaidOn = payment.PaidOn, RecordedAt = now.AddTicks(-(now.Ticks % 10)), Rent = rent, BalanceAfter = balance - payment.Amount
        };
        db.RentPayments.Add(receipt);
        try
        {
            await db.SaveChangesAsync();
            if (tx != null) await tx.CommitAsync();
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new RentConflictException("Duplicate payment or transaction reference. Check the receipts before retrying.");
        }
        return ToReceipt(receipt);
    }
}
