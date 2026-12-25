using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PGMS.Application.DTOs.Rent;
using PGMS.Application.Services;
using PGMS.Domain.Entities;
using PGMS.Domain.Interfaces;

namespace PGMS.Api.Controllers;

[ApiController]
[Route("api/rent")]
[Authorize(Roles = "SuperAdmin,PGAdmin,Tenant")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class RentController(IRentService service, IUnitOfWork unit) : ControllerBase
{
    // Recheck the current account and assignment even for an unexpired JWT.
    private async Task<User> Actor()
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
            throw new UnauthorizedAccessException();
        var user = await unit.Users.GetByIdAsync(id);
        if (user == null || user.IsDeleted || !user.IsActive || !User.IsInRole(user.Role.ToString()))
            throw new UnauthorizedAccessException("This account no longer has access.");
        return user;
    }

    [HttpGet]
    public async Task<IActionResult> Read(DateOnly? month, Guid? pgId) =>
        Ok(new { success = true, data = await service.Read(await Actor(), month, pgId) });

    [HttpGet("summary")]
    public async Task<IActionResult> Summary() =>
        Ok(new { success = true, data = (await service.Read(await Actor(), null, null)).Summary });

    [HttpGet("receipts/{id:long}")]
    public async Task<IActionResult> GetReceipt(long id) =>
        Ok(new { success = true, data = await service.GetReceipt(await Actor(), id) });

    [HttpPost("payments")]
    [Authorize(Roles = "SuperAdmin,PGAdmin")]
    public async Task<IActionResult> Receive(RecordPayment payment)
    {
        try
        {
            var data = await service.Receive(await Actor(), payment);
            return Ok(new { success = true, data });
        }
        catch (RentConflictException ex)
        {
            return Conflict(new { success = false, message = ex.Message });
        }
    }

    [HttpPut("tenants/{tenantId:guid}/rate")]
    [Authorize(Roles = "SuperAdmin,PGAdmin")]
    public async Task<IActionResult> SetRate(Guid tenantId, SetRent rate)
    {
        await service.SetRate(await Actor(), tenantId, rate.Amount);
        return NoContent();
    }
}
