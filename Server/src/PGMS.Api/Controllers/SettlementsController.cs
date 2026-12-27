using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PGMS.Application.DTOs.Rent;
using PGMS.Application.Services;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;

namespace PGMS.Api.Controllers;

[ApiController, Route("api/settlements"), Authorize(Roles = "Tenant,PGAdmin,SuperAdmin")]
[ResponseCache(NoStore = true)]
public class SettlementsController(ApplicationDbContext db, IRentService rent) : ControllerBase
{
    private async Task<User> Actor()
    {
        var id = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == id && u.IsActive);
        if (user == null || !User.IsInRole(user.Role.ToString())) throw new UnauthorizedAccessException();
        return user;
    }

    private IQueryable<Tenant> Scope(User user) => db.Tenants.Where(t => !t.PG.IsDeleted &&
        (user.Role == Role.SuperAdmin || (t.PGId == user.PGId &&
        (user.Role == Role.PGAdmin && t.PG.OwnerId == user.Id || user.Role == Role.Tenant && t.UserId == user.Id))));

    private static RentRow[] Dues(RentLedger ledger, Guid id) =>
        ledger.EarlierDues.Concat(ledger.Rows).Where(r => r.TenantId == id && r.Balance > 0).OrderBy(r => r.Month).ToArray();

    [HttpGet]
    public async Task<IActionResult> List()
    {
        var user = await Actor();
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead);
        var tenants = await Scope(user).OrderBy(t => t.FullName).Select(t => new {
            t.Id, student = t.FullName ?? t.User.Email, property = t.PG.Name, t.RoomNumber, t.BedNumber,
            t.DepositHeld, t.Settled, t.ExitDate, pending = db.RentTransfers.Any(x => x.TenantId == t.Id && x.Status == "Pending")
        }).ToListAsync();
        var ids = tenants.Select(t => t.Id).ToArray();
        var entries = await db.DepositEntries.Where(e => ids.Contains(e.TenantId))
            .OrderByDescending(e => e.RecordedAt).ToListAsync();
        var ledger = await rent.Read(user, null, null);
        var rows = tenants.Select(t => new {
            t.Id, t.student, t.property, t.RoomNumber, t.BedNumber, t.DepositHeld, t.Settled, t.ExitDate, t.pending,
            ready = ledger.Rows.Any(r => r.TenantId == t.Id && r.Rent != null),
            rentDue = Dues(ledger, t.Id).Sum(r => r.Balance),
            entries = entries.Where(e => e.TenantId == t.Id)
        });
        return Ok(new { data = rows });
    }

    public record Movement(Guid RequestId, string Kind, decimal Amount, decimal ExpectedHeld,
        decimal ExpectedRent, string Method, string? Reference, string? Note, bool Confirmed);

    [HttpPost("{id:guid}"), Authorize(Roles = "PGAdmin,SuperAdmin")]
    public async Task<IActionResult> Record(Guid id, Movement input)
    {
        var user = await Actor();
        var checkout = input.Kind == "Checkout";
        if (input.RequestId == Guid.Empty || input.Kind is not ("Collect" or "Refund" or "Checkout") ||
            input.Amount < 0 || input.Amount > 99999999.99m || decimal.Round(input.Amount, 2) != input.Amount ||
            (!checkout && input.Amount == 0) || input.Note?.Length > 300 || !input.Confirmed ||
            ((input.Kind == "Refund" || checkout && input.Amount > 0) && string.IsNullOrWhiteSpace(input.Note)))
            return BadRequest(new { message = "Confirm the amount and explain any refund or additional charges." });

        await using var tx = await db.Database.BeginTransactionAsync();
        if (!await Scope(user).AnyAsync(t => t.Id == id)) return NotFound();
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT id FROM tenants WHERE id = {id} FOR UPDATE");
        var t = await Scope(user).SingleOrDefaultAsync(t => t.Id == id);
        if (t == null) return NotFound();
        if (t.ExitDate != null || t.Settled || t.DepositHeld != input.ExpectedHeld ||
            await db.DepositEntries.AnyAsync(e => e.Id == input.RequestId))
            return Conflict(new { message = "This account changed. Refresh and check the statement." });

        var entry = new DepositEntry {
            Id = input.RequestId, Kind = input.Kind, TenantId = id, RecordedBy = user.Id, PGId = t.PGId,
            Room = t.RoomNumber, Bed = t.BedNumber, HeldBefore = t.DepositHeld, Note = input.Note?.Trim() ?? ""
        };
        RentRow[] dues = [];
        decimal net = input.Kind == "Collect" ? input.Amount : -input.Amount;
        if (checkout)
        {
            if (await db.RentTransfers.AnyAsync(x => x.TenantId == id && x.Status == "Pending"))
                return Conflict(new { message = "Review pending rent transfers before checkout." });
            var ledger = await rent.Read(user, null, t.PGId);
            if (!ledger.Rows.Any(r => r.TenantId == id && r.Rent != null))
                return Conflict(new { message = "Check the move-in date and set the monthly rent first." });
            dues = Dues(ledger, id);
            entry.RentDue = dues.Sum(r => r.Balance);
            if (entry.RentDue != input.ExpectedRent)
                return Conflict(new { message = "Rent changed. Refresh and review the new balance." });
            entry.Charges = input.Amount;
            net = entry.RentDue + entry.Charges - t.DepositHeld;
        }
        else if (t.DepositHeld + net is < 0 or > 99999999.99m)
            return BadRequest(new { message = "Check the deposit amount. A refund cannot exceed the balance." });

        if (net != 0)
        {
            entry.Method = input.Method;
            if (input.Method is not ("Cash" or "Bank transfer" or "UPI") ||
                (checkout && net > 0 && input.Method != "Cash"))
                return BadRequest(new { message = "Use cash for a checkout shortfall or verify digital rent in Rent first." });
            if (input.Method != "Cash")
            {
                entry.Reference = input.Reference?.Trim().ToUpperInvariant();
                if (string.IsNullOrWhiteSpace(entry.Reference) || entry.Reference.Length > 80)
                    return BadRequest(new { message = "Enter a transaction reference." });
            }
        }
        entry.Received = Math.Max(net, 0);
        entry.Refunded = Math.Max(-net, 0);

        if (checkout)
        {
            var available = t.DepositHeld;
            foreach (var due in dues)
            {
                var offset = Math.Min(available, due.Balance);
                if (offset > 0)
                    await rent.Receive(user, new RecordPayment(Guid.NewGuid(), id, due.Month, offset,
                        due.Balance, RentRate.Today, "Security deposit", null));
                available -= offset;
                var cash = due.Balance - offset;
                if (cash > 0)
                    await rent.Receive(user, new RecordPayment(Guid.NewGuid(), id, due.Month, cash,
                        cash, RentRate.Today, "Cash", null));
            }
            if (t.BedId is Guid bedId && await db.Beds.SingleOrDefaultAsync(b => b.Id == bedId && b.Room.PGId == t.PGId) is Bed bed)
                bed.IsOccupied = false;
            t.RoomNumber = t.BedNumber = null;
            t.BedId = null;
            t.ExitDate = DateTime.UtcNow;
            t.Settled = true;
        }
        t.DepositHeld = checkout ? 0 : t.DepositHeld + net;
        db.DepositEntries.Add(entry);
        try
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch (DbUpdateException e) when (e.InnerException is Npgsql.PostgresException { SqlState: "23505" })
        {
            return Conflict(new { message = "A payment with this reference already exists." });
        }
        return Ok(new { data = entry });
    }
}
