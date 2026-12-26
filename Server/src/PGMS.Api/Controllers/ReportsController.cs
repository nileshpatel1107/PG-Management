using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Infrastructure.Data;

namespace PGMS.Api.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize(Roles = "PGAdmin,SuperAdmin")]
[ResponseCache(NoStore = true)]
public class ReportsController(ApplicationDbContext db) : ControllerBase
{
    public record RoomCount(Guid Pg, string Room, int Capacity, int Occupied);

    private Task<List<RoomCount>> Occupancy(Guid[] ids, DateOnly month, DateTime cutoff) =>
        db.Database.SqlQuery<RoomCount>($"""
            WITH latest AS (
                SELECT DISTINCT ON (kind,entity) * FROM occupancy_history
                WHERE pg = ANY({ids}) AND period <= {month}
                ORDER BY kind,entity,period DESC
            ), active AS (
                SELECT * FROM latest WHERE NOT removed
            ), residents AS (
                SELECT * FROM active WHERE kind='tenants' AND joined < {cutoff}
                    AND (exited IS NULL OR exited >= {cutoff})
            ), assigned AS (
                SELECT pg, room, count(*)::int AS n FROM residents
                WHERE link IS NULL GROUP BY pg, room
            ), linked AS (
                SELECT b.link, count(*)::int AS n FROM active b
                WHERE b.kind='beds' AND (b.occupied=1 OR EXISTS (
                    SELECT 1 FROM residents t WHERE t.link=b.entity AND t.pg=b.pg
                )) GROUP BY b.link
            )
            SELECT r.pg AS "Pg", r.room AS "Room", r.capacity AS "Capacity",
                greatest(r.occupied, coalesce(a.n,0)+coalesce(b.n,0)) AS "Occupied"
            FROM active r JOIN active p ON p.kind='pgs' AND p.entity=r.pg
            LEFT JOIN assigned a ON a.pg=r.pg AND a.room=r.room
            LEFT JOIN linked b ON b.link=r.entity
            WHERE r.kind='rooms' ORDER BY r.pg,r.room
            """).ToListAsync();

    [HttpGet("monthly")]
    public async Task<IActionResult> Monthly(DateOnly? month, Guid? pgId)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)) return Unauthorized();
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead);
        var actor = await db.Users.SingleOrDefaultAsync(u => u.Id == id && u.IsActive);
        if (actor == null || !User.IsInRole(actor.Role.ToString())) return Forbid();
        var properties = await (actor.Role == Role.SuperAdmin ? db.PGs.IgnoreQueryFilters() :
            db.PGs.Where(p => p.OwnerId == actor.Id && p.Id == actor.PGId))
            .OrderBy(p => p.Name).Select(p => new { p.Id, p.Name, p.IsDeleted }).ToListAsync();
        var scope = properties.Where(p => pgId == null || p.Id == pgId).ToArray();
        if (pgId != null && scope.Length == 0) return NotFound();
        var ids = scope.Select(p => p.Id).ToArray();
        var now = DateTime.UtcNow;
        var today = DateOnly.FromDateTime(now.AddMinutes(330));
        var current = RentRate.Month(today);
        var period = month ?? current;
        if (period.Day != 1 || period.Year < 2000 || period > current)
            return BadRequest(new { message = "Choose a month from January 2000 through this month." });
        var end = period.AddMonths(1);
        var cutoff = period == current ? now : end.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddMinutes(-330);
        var trackingFrom = await db.Database.SqlQuery<DateOnly>($"SELECT period AS \"Value\" FROM occupancy_start").SingleAsync();
        var rooms = period < trackingFrom ? [] : await Occupancy(ids, period, cutoff);
        var start = period.AddMonths(-5);
        var payments = db.RentPayments.Where(x => ids.Contains(x.PGId) && x.PaidOn >= start && x.PaidOn < end);
        var totals = await payments.GroupBy(x => new { x.PGId, x.PaidOn.Year, x.PaidOn.Month })
            .Select(g => new { g.Key.PGId, g.Key.Year, g.Key.Month, Amount = g.Sum(x => x.Amount), Count = g.Count() })
            .ToListAsync();
        var methods = await payments.Where(x => x.PaidOn >= period).GroupBy(x => x.Method)
            .Select(g => new { method = g.Key, count = g.Count(), amount = g.Sum(x => x.Amount) })
            .OrderByDescending(x => x.amount).ToListAsync();
        var trend = Enumerable.Range(0, 6).Select(i => start.AddMonths(i)).Select(m =>
            new { month = m, amount = totals.Where(t => t.Year == m.Year && t.Month == m.Month).Sum(t => t.Amount) });
        var selected = totals.Where(x => x.Year == period.Year && x.Month == period.Month).ToDictionary(x => x.PGId);
        var rows = scope.Select(p => new {
            p.Id, p.Name, p.IsDeleted, revenue = selected.GetValueOrDefault(p.Id)?.Amount ?? 0,
            receipts = selected.GetValueOrDefault(p.Id)?.Count ?? 0
        });
        return Ok(new { data = new { properties, rows, rooms, methods, trend, trackingFrom, period,
            asOf = period == current ? today : end.AddDays(-1), isCurrent = period == current } });
    }
}
