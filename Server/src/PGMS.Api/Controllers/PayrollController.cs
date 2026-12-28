using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;

namespace PGMS.Api.Controllers;

[ApiController, Route("api/payroll"), Authorize(Roles = "SuperAdmin,PGAdmin,Staff")]
[ResponseCache(NoStore = true)]
public class PayrollController(ApplicationDbContext db) : ControllerBase
{
    private async Task<User> Actor()
    {
        var id = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var actor = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == id && u.IsActive);
        if (actor == null || !User.IsInRole(actor.Role.ToString())) throw new UnauthorizedAccessException();
        return actor;
    }

    private IQueryable<PG> Scope(User actor) => db.PGs.Where(p => actor.Role == Role.SuperAdmin ||
        (p.Id == actor.PGId && (actor.Role == Role.Staff || p.OwnerId == actor.Id)));

    private static bool ValidMonth(DateOnly month) =>
        month.Day == 1 && month.Year >= 2000 && month <= RentRate.Month(RentRate.Today);

    private static decimal UnpaidDays(StaffMonth m) => m.FinalUnpaidDays ??
        m.Days.Sum(d => d.Status == "Absent" ? 1m : d.Status == "Half day" ? 0.5m : 0m);

    private static decimal AbsenceCost(StaffMonth m) =>
        decimal.Round(UnpaidDays(m) * m.UnpaidRate, 2, MidpointRounding.AwayFromZero);

    private static decimal? Net(StaffMonth m) => m.Salary + m.Bonus - m.Deduction - AbsenceCost(m);

    [HttpGet]
    public async Task<IActionResult> List(DateOnly? month, Guid? pgId)
    {
        var actor = await Actor();
        var period = month ?? RentRate.Month(RentRate.Today);
        if (!ValidMonth(period)) return BadRequest();
        var properties = await Scope(actor).OrderBy(p => p.Name).Select(p => new { p.Id, p.Name }).ToListAsync();
        var ids = properties.Where(p => pgId == null || p.Id == pgId).Select(p => p.Id).ToArray();
        if (pgId != null && ids.Length == 0) return NotFound();
        var own = actor.Role == Role.Staff;
        var staff = await db.Users.AsNoTracking().Where(u => u.Role == Role.Staff && u.PGId.HasValue &&
            ids.Contains(u.PGId.Value) && (!own || u.Id == actor.Id))
            .Select(u => new { u.Id, PGId = u.PGId!.Value, Name = u.FullName ?? u.Email, u.IsActive }).ToListAsync();
        var history = db.StaffMonths.AsNoTracking().Where(m => ids.Contains(m.PGId) && (!own || m.StaffId == actor.Id));
        var records = await history.Include(m => m.Days).Where(m => m.Month == period).ToListAsync();
        var previous = await history.Where(m => m.Month < period && m.Salary != null)
            .GroupBy(m => new { m.PGId, m.StaffId })
            .Select(g => g.OrderByDescending(m => m.Month).Select(m => new { m.PGId, m.StaffId, m.Salary, m.UnpaidRate }).First())
            .ToListAsync();
        var active = staff.ToDictionary(u => (u.PGId, u.Id));
        var existing = records.Select(m => (m.PGId, m.StaffId)).ToHashSet();
        records.AddRange(staff.Where(u => u.IsActive && !existing.Contains((u.PGId, u.Id)))
            .Select(u => new StaffMonth { StaffId = u.Id, PGId = u.PGId, Name = u.Name, Month = period }));
        var rows = records.OrderBy(m => m.Name).Select(m =>
        {
            var key = (m.PGId, m.StaffId);
            var prior = previous.FirstOrDefault(p => p.PGId == m.PGId && p.StaffId == m.StaffId);
            return new {
                m.StaffId, m.PGId, m.Name, active = active.GetValueOrDefault(key)?.IsActive == true,
                revision = existing.Contains(key) ? (Guid?)m.Revision : null,
                days = m.Days.ToDictionary(d => d.Day, d => d.Status),
                m.Salary, m.Bonus, m.Deduction, m.UnpaidRate, m.Notes, unpaidDays = UnpaidDays(m),
                absenceCost = AbsenceCost(m), net = Net(m), m.Method, m.Reference, m.PaidOn, m.ExpenseId,
                suggestedSalary = own ? null : prior?.Salary, suggestedRate = own ? null : prior?.UnpaidRate
            };
        });
        return Ok(new { data = new { properties, rows, period, today = RentRate.Today } });
    }

    public record Change(Guid PGId, DateOnly Month, Guid? Revision, string Action,
        Dictionary<int, string>? Days, decimal Salary, decimal Bonus, decimal Deduction, decimal UnpaidRate,
        string? Notes, decimal? ExpectedNet, DateOnly? PaidOn, string? Method, string? Reference, bool Confirmed);

    private static bool Money(decimal n) => n >= 0 && n <= 99999999.99m && decimal.Round(n, 2) == n;
    private IActionResult Changed() => Conflict(new { message = "This record changed. Refresh and review the latest figures." });

    [HttpPut("{staffId:guid}"), Authorize(Roles = "SuperAdmin,PGAdmin")]
    public async Task<IActionResult> Update(Guid staffId, Change input)
    {
        var actor = await Actor();
        if (!ValidMonth(input.Month)) return BadRequest();
        if (!await Scope(actor).AnyAsync(p => p.Id == input.PGId)) return NotFound();
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT id FROM users WHERE id = {staffId} FOR UPDATE");
        var staff = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == staffId &&
            u.PGId == input.PGId && u.Role == Role.Staff && u.IsActive);
        if (staff == null) return NotFound();
        var m = await db.StaffMonths.Include(x => x.Days).SingleOrDefaultAsync(x =>
            x.StaffId == staffId && x.PGId == input.PGId && x.Month == input.Month);
        if (m?.Revision != input.Revision) return Changed();
        if (m == null)
        {
            m = new StaffMonth { StaffId = staffId, PGId = input.PGId, Month = input.Month, Name = staff.FullName ?? staff.Email };
            db.StaffMonths.Add(m);
        }
        m.Revision = Guid.NewGuid();
        if (input.Action == "attendance")
        {
            if (input.Days == null) return BadRequest();
            foreach (var (day, status) in input.Days)
            {
                if (day < 1 || day > DateTime.DaysInMonth(m.Month.Year, m.Month.Month) ||
                    m.Month.AddDays(day - 1) > RentRate.Today ||
                    status is not ("Present" or "Absent" or "Half day" or "Paid leave" or "Day off"))
                    return BadRequest(new { message = "Check the attendance status and date." });
                var mark = m.Days.SingleOrDefault(d => d.Day == day);
                if (mark?.Status == status) continue;
                if (mark == null) { mark = new AttendanceDay { Day = day }; m.Days.Add(mark); }
                mark.Status = status;
                mark.MarkedBy = actor.Id;
                mark.UpdatedAt = DateTime.UtcNow;
            }
            m.Days.RemoveAll(d => !input.Days.ContainsKey(d.Day));
        }
        else if (m.PaidOn != null) return Changed();
        else if (input.Action == "salary")
        {
            if (!Money(input.Salary) || input.Salary == 0 || !Money(input.Bonus) || !Money(input.Deduction) ||
                !Money(input.UnpaidRate) || input.Notes?.Length > 300)
                return BadRequest(new { message = "Enter valid amounts with up to two decimal places." });
            m.Salary = input.Salary;
            m.Bonus = input.Bonus;
            m.Deduction = input.Deduction;
            m.UnpaidRate = input.UnpaidRate;
            m.Notes = input.Notes?.Trim() ?? "";
            if (Net(m) < 0) return BadRequest(new { message = "Deductions exceed total earnings." });
        }
        else if (input.Action == "pay")
        {
            if (!input.Confirmed || m.Salary == null || Net(m) != input.ExpectedNet || Net(m) <= 0 ||
                input.PaidOn == null || input.PaidOn < m.Month || input.PaidOn > RentRate.Today ||
                input.Method is not ("UPI" or "Bank transfer" or "Cash" or "Card"))
                return BadRequest(new { message = "Review the net salary, payment date and method." });
            if (input.Method != "Cash")
            {
                m.Reference = input.Reference?.Trim().ToUpperInvariant();
                if (string.IsNullOrWhiteSpace(m.Reference) || m.Reference.Length > 80)
                    return BadRequest(new { message = "Enter a payment reference." });
            }
            m.FinalUnpaidDays = UnpaidDays(m);
            m.PaidOn = input.PaidOn;
            m.PaidBy = actor.Id;
            m.Method = input.Method;
            var amount = Net(m)!.Value;
            var expense = new Expense {
                PGId = m.PGId, Title = $"Salary / {m.Month:MMM yyyy}", Category = "Staff salaries",
                Vendor = m.Name, Due = m.Month.AddMonths(1).AddDays(-1), Amount = amount,
                Payments = [new ExpensePayment { Amount = amount, PaidOn = input.PaidOn.Value, Method = input.Method }]
            };
            db.Expenses.Add(expense);
            m.ExpenseId = expense.Id;
        }
        else return BadRequest();
        try
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch (DbUpdateException e) when (e.InnerException is Npgsql.PostgresException { SqlState: "23505" })
        {
            return Conflict(new { message = "Duplicate payment reference or payroll entry." });
        }
        return Ok(new { data = new { m.Revision, m.ExpenseId, net = Net(m) } });
    }
}
