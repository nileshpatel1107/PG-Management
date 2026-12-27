using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PGMS.Application.DTOs.Rent;
using PGMS.Application.Services;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;

namespace PGMS.Api.Controllers;

[ApiController]
[Route("api/rent/transfers")]
[Authorize(Roles = "PGAdmin,Tenant")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[RequestSizeLimit(3_000_000)]
public class RentTransfersController(ApplicationDbContext db, IRentService rent) : ControllerBase
{
    public record Destination(string? Holder, string? Bank, string? Account, string? Ifsc, byte[]? Qr, Guid? Revision);
    public record Submission(DateOnly Month, DateOnly PaidOn, decimal Amount, string Method, string Reference,
        byte[] Proof, Guid Revision);
    public record Decision(bool Approve, string? Reason);

    private async Task<User> Actor(bool history = false)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            throw new UnauthorizedAccessException();
        var actor = await db.Users.Include(u => u.PG).SingleOrDefaultAsync(u => u.Id == id && u.IsActive);
        if (actor?.PG == null || !User.IsInRole(actor.Role.ToString()) ||
            (actor.Role == Role.PGAdmin ? actor.PG.OwnerId != id :
                !await db.Tenants.AnyAsync(t => t.UserId == id && t.PGId == actor.PGId &&
                    (history || t.ExitDate == null || t.ExitDate > DateTime.UtcNow))))
            throw new UnauthorizedAccessException("This account cannot access payment details.");
        return actor;
    }

    private IQueryable<RentTransfer> Visible(User actor) =>
        db.RentTransfers.Where(t => t.PGId == actor.PGId &&
            (actor.Role == Role.PGAdmin || t.SubmittedBy == actor.Id));

    [HttpGet]
    public async Task<IActionResult> List()
    {
        var actor = await Actor(history: true);
        var closed = actor.Role == Role.Tenant && await db.Tenants.AnyAsync(t => t.UserId == actor.Id && t.ExitDate != null);
        var destination = closed ? null : await db.RentDestinations.AsNoTracking().SingleOrDefaultAsync(d => d.PGId == actor.PGId);
        var items = await Visible(actor).OrderByDescending(t => t.Status == "Pending").ThenByDescending(t => t.SubmittedAt)
            .Select(t => new { t.Id, t.Month, t.PaidOn, t.Amount, t.Method, t.Reference, t.Student,
                t.Status, t.Reason, t.ReceiptId, t.SubmittedAt, t.ReviewedAt }).ToListAsync();
        return Ok(new { data = new { destination, items } });
    }

    [HttpGet("{id:guid}/proof")]
    public async Task<IActionResult> Proof(Guid id)
    {
        var actor = await Actor(history: true);
        var image = await Visible(actor).Where(x => x.Id == id).Select(t => t.Proof).SingleOrDefaultAsync();
        return image == null ? NotFound() : Ok(new { data = image });
    }

    [HttpPut("destination")]
    [Authorize(Roles = "PGAdmin")]
    public async Task<IActionResult> Save(Destination input)
    {
        var actor = await Actor();
        var d = await db.RentDestinations.SingleOrDefaultAsync(x => x.PGId == actor.PGId);
        if (d?.Revision != input.Revision) return Conflict(new { message = "Payment details changed. Refresh and retry." });
        if (d == null)
        {
            d = new RentDestination { PGId = actor.PGId!.Value };
            db.RentDestinations.Add(d);
        }
        static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
        d.Holder = Clean(input.Holder);
        d.Bank = Clean(input.Bank);
        d.Account = Clean(input.Account);
        d.Ifsc = Clean(input.Ifsc)?.ToUpperInvariant();
        if (d.Holder != null || d.Bank != null || d.Account != null || d.Ifsc != null)
        {
            if (d.Holder == null || d.Bank == null || d.Holder.Length > 120 || d.Bank.Length > 120 ||
                !Regex.IsMatch(d.Account ?? "", "^[0-9]{6,24}$") ||
                !Regex.IsMatch(d.Ifsc ?? "", "^[A-Z]{4}0[A-Z0-9]{6}$"))
                return BadRequest(new { message = "Enter the account holder, bank, account number and a valid IFSC." });
        }
        if (input.Qr != null) PaymentImage.Validate(input.Qr);
        d.Qr = input.Qr;
        d.Revision = Guid.NewGuid();
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { return Conflict(new { message = "Could not save payment details. Refresh and try again." }); }
        return NoContent();
    }

    [HttpPost]
    [Authorize(Roles = "Tenant")]
    public async Task<IActionResult> Submit(Submission input)
    {
        var actor = await Actor();
        var d = await db.RentDestinations.AsNoTracking().SingleOrDefaultAsync(x => x.PGId == actor.PGId);
        if (d == null || d.Revision != input.Revision ||
            !(input.Method == "UPI" && d.Qr != null || input.Method == "Bank transfer" && d.Account != null))
            return Conflict(new { message = "Payment instructions changed or this method is unavailable. Check with your PG admin." });
        var reference = input.Reference.Trim().ToUpperInvariant();
        if (reference.Length is < 1 or > 80 || reference.Any(char.IsControl))
            throw new ArgumentException("Enter the transaction reference (up to 80 characters).");
        PaymentImage.Validate(input.Proof);
        await using var submission = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT id FROM tenants WHERE user_id = {actor.Id} FOR UPDATE");
        if (!await db.Tenants.AnyAsync(t => t.UserId == actor.Id && t.ExitDate == null))
            return Conflict(new { message = "This tenancy has ended." });
        var ledger = await rent.Read(actor, input.Month, null);
        var due = ledger.Rows.SingleOrDefault(r => !r.Archived && r.PGId == actor.PGId);
        if (due == null || input.Amount <= 0 || input.Amount > due.Balance || input.Amount != decimal.Round(input.Amount, 2))
            throw new ArgumentException("Check the unpaid balance and enter a valid payment amount.");
        if (input.PaidOn < due.DueFrom || input.PaidOn > ledger.Today)
            throw new ArgumentException("Check the payment date.");
        if (await db.RentPayments.AnyAsync(p => p.PGId == actor.PGId && p.Reference == reference))
            return Conflict(new { message = "This reference has already been recorded." });
        var transfer = new RentTransfer {
            PGId = due.PGId, TenantId = due.TenantId, SubmittedBy = actor.Id, Student = due.Student,
            Month = input.Month, PaidOn = input.PaidOn, Amount = input.Amount, Method = input.Method,
            Reference = reference, Proof = input.Proof, DestinationRevision = d.Revision
        };
        db.RentTransfers.Add(transfer);
        Notify(transfer, actor.PG!.OwnerId, "Rent payment to review");
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: "23505" })
        {
            return Conflict(new { message = "There is already a submission for this reference or a pending review for this month." });
        }
        await submission.CommitAsync();
        return NoContent();
    }

    private void Notify(RentTransfer transfer, Guid userId, string title) =>
        db.Notifications.Add(new Notification {
            TransferId = transfer.Id, TenantId = transfer.TenantId, PGId = transfer.PGId,
            UserId = userId, Title = title, RetryAt = null,
            Message = $"{transfer.Student} / {transfer.Month:MMM yyyy}. Open Rent for details."
        });

    [HttpPost("{id:guid}/review")]
    [Authorize(Roles = "PGAdmin")]
    public async Task<IActionResult> Review(Guid id, Decision decision)
    {
        var actor = await Actor();
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM rent_transfers WHERE \"Id\" = {id} AND \"PGId\" = {actor.PGId} FOR UPDATE");
        var item = await Visible(actor).SingleOrDefaultAsync(t => t.Id == id);
        if (item == null) return NotFound();
        if (item.Status != "Pending") return Conflict(new { message = "Already reviewed. Refresh the list." });
        item.ReviewedBy = actor.Id;
        item.ReviewedAt = DateTime.UtcNow;
        Receipt? receipt = null;
        if (!decision.Approve)
        {
            if (string.IsNullOrWhiteSpace(decision.Reason) || decision.Reason.Length > 300)
                throw new ArgumentException("Give the student a reason of up to 300 characters.");
            item.Status = "Rejected";
            item.Reason = decision.Reason.Trim();
        }
        else
        {
            var row = (await rent.Read(actor, item.Month, item.PGId)).Rows
                .SingleOrDefault(r => r.TenantId == item.TenantId && !r.Archived);
            if (row == null || row.Balance < item.Amount)
                return Conflict(new { message = "The outstanding rent has changed. Check receipts before rejecting this submission." });
            try
            {
                receipt = await rent.Receive(actor, new RecordPayment(item.Id, item.TenantId, item.Month,
                    item.Amount, row.Balance, item.PaidOn, item.Method, item.Reference));
            }
            catch (RentConflictException e) { return Conflict(new { message = e.Message }); }
            item.Status = "Approved";
            item.ReceiptId = receipt.Id;
        }
        Notify(item, item.SubmittedBy, decision.Approve ? "Rent payment approved" : "Rent payment rejected");
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Ok(new { data = receipt });
    }
}
