using PGMS.Infrastructure.Services;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;

namespace PGMS.Api.Controllers;

[ApiController, Route("api/finance"), Authorize(Roles = "PGAdmin,SuperAdmin"), ResponseCache(NoStore = true)]
public class FinanceController(ApplicationDbContext db) : ControllerBase
{
    private IQueryable<PG> Scope()
    {
        var id = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var role = User.IsInRole("SuperAdmin") ? Role.SuperAdmin : Role.PGAdmin;
        return db.PGs.Where(p => db.Users.Any(u => u.Id == id && u.IsActive && u.Role == role &&
            (role == Role.SuperAdmin || (u.PGId == p.Id && p.OwnerId == id))));
    }

    [HttpGet]
    public async Task<IActionResult> Read(DateOnly? month, Guid? pgId)
    {
        var today = RentRate.Today;
        var period = month ?? RentRate.Month(today);
        if (period.Day != 1 || period.Year < 2000 || period > RentRate.Month(today).AddMonths(12))
            return BadRequest(new { message = "Choose a valid month within the next year or earlier." });
        var properties = await Scope().OrderBy(p => p.Name).Select(p => new { p.Id, p.Name }).ToListAsync();
        var ids = properties.Where(p => pgId == null || p.Id == pgId).Select(p => p.Id).ToArray();
        if (pgId != null && ids.Length == 0) return NotFound();
        await ExpenseSchedule.Run(db, today, ids);
        var start = period.AddMonths(-5);
        var end = period.AddMonths(1);
        var income = await db.RentPayments.Where(p => ids.Contains(p.PGId) && p.PaidOn >= start && p.PaidOn < end)
            .GroupBy(p => new { p.PGId, p.PaidOn.Year, p.PaidOn.Month })
            .Select(g => new { g.Key.PGId, g.Key.Year, g.Key.Month, amount = g.Sum(p => p.Amount) }).ToListAsync();
        var expenses = db.Expenses.AsNoTracking().Where(e => ids.Contains(e.PGId));
        var bills = await expenses.Where(e => (e.Due >= period && e.Due < end) ||
            (e.Due < period && e.Payments.Sum(p => p.Amount) < e.Amount) ||
            e.Payments.Any(p => p.PaidOn >= start && p.PaidOn < end))
            .OrderBy(e => e.Due).Select(e => new {
                e.Id, e.Revision, e.PGId, e.Title, e.Category, e.Vendor, e.Amount, e.Due, e.Capital, e.Notes,
                e.RuleId, payrollMonth = db.StaffMonths.Where(m => m.ExpenseId == e.Id).Select(m => (DateOnly?)m.Month).FirstOrDefault(), hasInvoice = e.Invoice != null,
                payments = e.Payments.OrderBy(p => p.PaidOn).Select(p => new { p.Amount, p.Method, p.PaidOn })
            }).ToListAsync();
        var budgets = await BudgetTracker.Read(db, period, ids, bills.SelectMany(b =>
            b.payments.Where(p => p.PaidOn >= period && p.PaidOn < end)
                .Select(p => new BudgetTracker.Spending(b.PGId, b.Category, p.Amount))));
        var categories = await expenses.Select(e => e.Category).Distinct().ToListAsync();
        var rules = await db.ExpenseRules.AsNoTracking().Where(r => ids.Contains(r.PGId)).ToListAsync();
        return Ok(new { data = new { today, period, properties, bills, budgets, categories, rules, income } });
    }

    public record BudgetInput(Guid PGId, DateOnly Month, string? Category, decimal Amount, int WarningPercent, Guid? Revision);

    [HttpPost("budgets"), HttpPut("budgets/{id:guid}")]
    public async Task<IActionResult> SaveBudget(BudgetInput input, [FromRoute] Guid? id = null)
    {
        if (!await Scope().AnyAsync(p => p.Id == input.PGId)) return NotFound();
        var category = input.Category?.Trim() ?? "";
        if (input.Month.Day != 1 || input.Month.Year < 2000 ||
            input.Month > RentRate.Month(RentRate.Today).AddMonths(12) || category.Length > 50 ||
            !Valid(input.Amount) || input.WarningPercent is < 1 or > 99)
            return BadRequest(new { message = "Enter a valid monthly limit and a warning between 1 and 99%." });
        MonthlyBudget budget;
        if (id == null)
        {
            budget = new MonthlyBudget { PGId = input.PGId, Month = input.Month,
                Category = category, CategoryKey = category.ToUpperInvariant() };
            db.Budgets.Add(budget);
        }
        else
        {
            var existing = await db.Budgets.SingleOrDefaultAsync(b => b.Id == id && b.PGId == input.PGId);
            if (existing == null) return NotFound();
            if (existing.Revision != input.Revision || existing.Month != input.Month ||
                existing.Category != category) return Stale();
            budget = existing;
            budget.Revision = Guid.NewGuid();
        }
        budget.Amount = input.Amount;
        budget.WarningPercent = input.WarningPercent;
        try { return await Persist(budget.Id); }
        catch (DbUpdateException ex) when (ex.InnerException is Npgsql.PostgresException { SqlState: "23505" })
        {
            return Conflict(new { message = "This budget already exists. Edit the existing limit instead." });
        }
    }

    [HttpDelete("budgets/{id:guid}")]
    public async Task<IActionResult> RemoveBudget(Guid id, Guid revision)
    {
        var ids = ScopeIds;
        var budget = await db.Budgets.SingleOrDefaultAsync(b => b.Id == id && ids.Contains(b.PGId));
        if (budget == null) return NotFound();
        if (budget.Revision != revision) return Stale();
        budget.IsDeleted = true;
        budget.Revision = Guid.NewGuid();
        return await Persist(id);
    }

    private IQueryable<Expense> Accessible { get { var ids = ScopeIds; return db.Expenses.Where(e => ids.Contains(e.PGId)); } }
    private IQueryable<Guid> ScopeIds => Scope().Select(p => p.Id);

    [HttpGet("{id:guid}/invoice")]
    public async Task<IActionResult> Invoice(Guid id)
    {
        var image = await Accessible.Where(e => e.Id == id).Select(e => e.Invoice).SingleOrDefaultAsync();
        return image == null ? NotFound() : Ok(new { data = image });
    }

    public record Line(decimal Amount, DateOnly PaidOn, string Method);
    public record Bill(Guid PGId, Guid? Revision, string Title, string Category, string? Vendor, string? Notes,
        decimal Amount, DateOnly Due, bool Capital, bool Repeat, Line[] Payments, byte[]? Invoice, bool RemoveInvoice);

    private static bool Valid(decimal amount) => amount > 0 && amount <= 999999999 && decimal.Round(amount, 2) == amount;

    [HttpPost, HttpPut("{id:guid}")]
    public async Task<IActionResult> Save(Bill input, [FromRoute] Guid? id = null)
    {
        if (!await Scope().AnyAsync(p => p.Id == input.PGId)) return NotFound();
        var today = RentRate.Today;
        if (string.IsNullOrWhiteSpace(input.Title) || input.Title.Length > 100 ||
            string.IsNullOrWhiteSpace(input.Category) || input.Category.Length > 50 ||
            input.Vendor?.Length > 100 || input.Notes?.Length > 500 ||
            input.Due.Year < 2000 || RentRate.Month(input.Due) > RentRate.Month(today).AddMonths(12) ||
            (input.Repeat && (id != null || input.Capital || RentRate.Month(input.Due) < RentRate.Month(today))))
            return BadRequest(new { message = "Check the title, category and date. Monthly bills must start this month or later." });
        if (!Valid(input.Amount) || input.Payments.Length > 100 ||
            input.Payments.Any(p => p == null || !Valid(p.Amount) || p.PaidOn > today || p.PaidOn.Year < 2000 ||
                p.Method is not ("Cash" or "UPI" or "Bank transfer" or "Card")) ||
            input.Payments.Sum(p => p.Amount) > input.Amount)
            return BadRequest(new { message = "Check payment dates and amounts. Payments cannot exceed the bill." });
        if (input.Invoice != null) PaymentImage.Validate(input.Invoice);
        Expense bill;
        if (id == null)
        {
            bill = new Expense { PGId = input.PGId };
            db.Expenses.Add(bill);
        }
        else
        {
            var found = await Accessible.Include(e => e.Payments).SingleOrDefaultAsync(e => e.Id == id && e.PGId == input.PGId);
            if (found == null) return NotFound();
            if (await db.StaffMonths.AnyAsync(m => m.ExpenseId == found.Id)) return Conflict(new { message = "Paid salaries are locked." });
            if (found.Revision != input.Revision) return Stale();
            bill = found;
            bill.Payments.Clear();
            bill.Revision = Guid.NewGuid();
        }
        bill.Category = input.Category.Trim();
        bill.Title = input.Title.Trim();
        bill.Vendor = input.Vendor?.Trim() ?? "";
        bill.Notes = input.Notes?.Trim() ?? "";
        bill.Due = input.Due;
        bill.Amount = input.Amount;
        bill.Capital = input.Capital;
        bill.Invoice = input.RemoveInvoice ? null : input.Invoice ?? bill.Invoice;
        foreach (var line in input.Payments)
            bill.Payments.Add(new ExpensePayment { PaidOn = line.PaidOn, Amount = line.Amount, Method = line.Method });
        if (input.Repeat)
        {
            var rule = new ExpenseRule { PGId = bill.PGId, Title = bill.Title, Category = bill.Category,
                Amount = bill.Amount, Vendor = bill.Vendor, Day = bill.Due.Day, NextMonth = RentRate.Month(bill.Due).AddMonths(1) };
            db.ExpenseRules.Add(rule);
            bill.RuleId = rule.Id;
            bill.Occurrence = RentRate.Month(bill.Due);
        }
        return await Persist(bill.Id);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Archive(Guid id, Guid revision)
    {
        var bill = await Accessible.SingleOrDefaultAsync(e => e.Id == id);
        if (bill == null) return NotFound();
        if (await db.StaffMonths.AnyAsync(m => m.ExpenseId == bill.Id)) return Conflict(new { message = "Paid salaries are locked." });
        if (bill.Revision != revision) return Stale();
        bill.IsDeleted = true;
        bill.Revision = Guid.NewGuid();
        bill.UpdatedAt = DateTime.UtcNow;
        return await Persist(id);
    }

    [HttpPut("rules/{id:guid}")]
    public async Task<IActionResult> Toggle(Guid id, [FromBody] bool active)
    {
        var ids = ScopeIds;
        var rule = await db.ExpenseRules.SingleOrDefaultAsync(r => r.Id == id && ids.Contains(r.PGId));
        if (rule == null) return NotFound();
        if (active && !rule.Active && rule.NextMonth <= RentRate.Month(RentRate.Today))
            rule.NextMonth = RentRate.Month(RentRate.Today).AddMonths(1);
        rule.Active = active;
        return await Persist(id);
    }

    private IActionResult Stale() => Conflict(new { message = "This record changed. Refresh and try again." });
    private async Task<IActionResult> Persist(Guid id)
    {
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateConcurrencyException) { return Stale(); }
        return Ok(new { data = new { id } });
    }
}
