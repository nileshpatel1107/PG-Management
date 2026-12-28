using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PGMS.Domain.Entities;
using PGMS.Infrastructure.Data;
using PGMS.Infrastructure.Services;

namespace PGMS.Api.Controllers;

[ApiController]
[Route("api/notifications")]
[Authorize]
[ResponseCache(NoStore = true)]
public class NotificationsController(ApplicationDbContext db, NotificationService service) : ControllerBase
{
    private async Task<User> Actor()
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            throw new UnauthorizedAccessException();
        var user = await db.Users.SingleOrDefaultAsync(u => u.Id == id && u.IsActive);
        if (user == null || !User.IsInRole(user.Role.ToString())) throw new UnauthorizedAccessException();
        return user;
    }

    [HttpGet]
    [Authorize(Roles = "Tenant,PGAdmin")]
    public async Task<IActionResult> List()
    {
        var actor = await Actor();
        await BudgetTracker.RefreshInbox(db, actor);
        var inbox = service.Inbox(actor);
        var unread = await inbox.CountAsync(n => !n.IsRead);
        var items = await inbox.OrderBy(n => n.IsRead).ThenByDescending(n => n.CreatedAt)
            .Take(50).Select(n => new { n.Id, n.Title, n.Message, n.CreatedAt, n.IsRead,
                kind = n.ReminderKey != null && n.ReminderKey.StartsWith("budget/") ? "budget" :
                    n.ExpenseId != null ? "expense" : n.ComplaintId == null ? "rent" : "complaint" }).ToListAsync();
        return Ok(new { data = new { unread, items } });
    }

    [HttpPut("read")]
    [Authorize(Roles = "Tenant,PGAdmin")]
    public async Task<IActionResult> Read([FromBody] Guid[] ids)
    {
        if (ids.Length is 0 or > 50) return BadRequest();
        await service.Inbox(await Actor()).Where(n => ids.Contains(n.Id))
            .ExecuteUpdateAsync(x => x.SetProperty(n => n.IsRead, true));
        return NoContent();
    }

    [HttpPost("rent/{tenantId:guid}")]
    [Authorize(Roles = "SuperAdmin,PGAdmin")]
    public async Task<IActionResult> Remind(Guid tenantId)
    {
        if (!await service.Remind(await Actor(), tenantId))
            return Conflict(new { message = "Already reminded today or no balance remains." });
        return NoContent();
    }
}
