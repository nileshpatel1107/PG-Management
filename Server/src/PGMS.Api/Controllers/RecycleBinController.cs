using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PGMS.Domain.Entities;
using PGMS.Infrastructure.Data;
using PGMS.Infrastructure.Services;

namespace PGMS.Api.Controllers;

[ApiController]
[Route("api/recycle-bin")]
[Authorize(Roles = "SuperAdmin,PGAdmin,Tenant")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class RecycleBinController(ApplicationDbContext db, RecycleBin bin) : ControllerBase
{
    private async Task<User> Actor()
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            throw new UnauthorizedAccessException();
        var actor = await db.Users.SingleOrDefaultAsync(u => u.Id == id && u.IsActive);
        if (actor == null || !User.IsInRole(actor.Role.ToString())) throw new UnauthorizedAccessException();
        return actor;
    }

    [HttpGet]
    public async Task<IActionResult> List() => Ok(new { success = true, data = await bin.List(await Actor()) });

    [HttpPost("{kind}/{id:guid}/restore")]
    public async Task<IActionResult> Restore(string kind, Guid id, RestoreOptions options)
    {
        var actor = await Actor();
        try
        {
            await bin.Restore(actor, kind, id, options);
            return NoContent();
        }
        catch (InvalidOperationException e)
        {
            return Conflict(new { message = e.Message });
        }
        catch (DbUpdateException)
        {
            return Conflict(new { message = "The record or its assignment changed. Refresh and try again." });
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.SerializationFailure)
        {
            return Conflict(new { message = "A related record changed. Refresh and try again." });
        }
    }
}
