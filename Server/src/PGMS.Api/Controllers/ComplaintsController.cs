using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PGMS.Application.DTOs.Common;
using PGMS.Application.DTOs.Complaint;
using PGMS.Application.Services;
using PGMS.Domain.Interfaces;
using System.Security.Claims;
using PGMS.Domain.Enums;
using PGMS.Domain.Entities;

namespace PGMS.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ComplaintsController : ControllerBase
{
    private readonly IComplaintService _complaintService;
    private readonly IUnitOfWork _unitOfWork;

    public ComplaintsController(IComplaintService complaintService, IUnitOfWork unitOfWork)
    {
        _complaintService = complaintService;
        _unitOfWork = unitOfWork;
    }

    [HttpPost]
    [Authorize(Roles = "Tenant")]
    public async Task<ActionResult<ApiResponse<ComplaintDto>>> CreateComplaint([FromBody] CreateComplaintRequest request)
    {
        try
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null || !Guid.TryParse(userIdClaim.Value, out var userId))
            {
                return Unauthorized(new ApiResponse<ComplaintDto>
                {
                    Success = false,
                    Message = "Invalid user token",
                    Data = null
                });
            }

            // Get tenant by user ID
            var tenants = await _unitOfWork.Tenants.FindAsync(t => t.UserId == userId);
            var tenant = tenants.FirstOrDefault();
            if (tenant == null)
            {
                return NotFound(new ApiResponse<ComplaintDto>
                {
                    Success = false,
                    Message = "Tenant not found",
                    Data = null
                });
            }

            var result = await _complaintService.CreateComplaintAsync(request, tenant.Id);
            return Ok(new ApiResponse<ComplaintDto>
            {
                Success = true,
                Message = "Complaint created successfully",
                Data = result
            });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new ApiResponse<ComplaintDto>
            {
                Success = false,
                Message = ex.Message,
                Data = null
            });
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<ComplaintDto>
            {
                Success = false,
                Message = ex.Message,
                Data = null
            });
        }
    }

    private async Task<Complaint?> OwnComplaint(Guid id)
    {
        if (!Guid.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var userId)) return null;
        var complaint = await _unitOfWork.Complaints.GetByIdAsync(id);
        if (complaint == null) return null;
        return await _unitOfWork.Tenants.ExistsAsync(t => t.Id == complaint.TenantId && t.UserId == userId)
            ? complaint : null;
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Tenant")]
    public async Task<IActionResult> Edit(Guid id, CreateComplaintRequest request)
    {
        var complaint = await OwnComplaint(id);
        if (complaint == null) return NotFound();
        if (complaint.Status != ComplaintStatus.Pending)
            return Conflict(new { message = "Only pending complaints can be edited." });
        complaint.Title = request.Title.Trim();
        complaint.Description = request.Description.Trim();
        await _unitOfWork.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = "Tenant")]
    public async Task<IActionResult> Withdraw(Guid id)
    {
        var complaint = await OwnComplaint(id);
        if (complaint == null) return NotFound();
        if (complaint.Status != ComplaintStatus.Pending)
            return Conflict(new { message = "Only pending complaints can be withdrawn." });
        complaint.IsDeleted = true;
        await _unitOfWork.SaveChangesAsync();
        return NoContent();
    }

    [HttpPut("{id:guid}/status")]
    [Authorize(Roles = "PGAdmin")]
    public async Task<IActionResult> ChangeStatus(Guid id, [FromBody] ComplaintStatus status)
    {
        if (!Enum.IsDefined(status)) return BadRequest();
        if (!Guid.TryParse(User.FindFirst("pgId")?.Value, out var pgId)) return Forbid();
        var complaint = await _unitOfWork.Complaints.GetByIdAsync(id);
        if (complaint == null || !await _unitOfWork.Tenants.ExistsAsync(t => t.Id == complaint.TenantId && t.PGId == pgId))
            return NotFound();
        complaint.Status = status;
        await _unitOfWork.SaveChangesAsync();
        return NoContent();
    }

    [HttpGet("my")]
    [Authorize(Roles = "Tenant")]
    public async Task<ActionResult<ApiResponse<IEnumerable<ComplaintDto>>>> GetMyComplaints()
    {
        try
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null || !Guid.TryParse(userIdClaim.Value, out var userId))
            {
                return Unauthorized(new ApiResponse<IEnumerable<ComplaintDto>>
                {
                    Success = false,
                    Message = "Invalid user token",
                    Data = null
                });
            }

            // Get tenant by user ID
            var tenants = await _unitOfWork.Tenants.FindAsync(t => t.UserId == userId);
            var tenant = tenants.FirstOrDefault();
            if (tenant == null)
            {
                return NotFound(new ApiResponse<IEnumerable<ComplaintDto>>
                {
                    Success = false,
                    Message = "Tenant not found",
                    Data = null
                });
            }

            var result = await _complaintService.GetMyComplaintsAsync(tenant.Id);
            return Ok(new ApiResponse<IEnumerable<ComplaintDto>>
            {
                Success = true,
                Message = "Complaints retrieved successfully",
                Data = result
            });
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<IEnumerable<ComplaintDto>>
            {
                Success = false,
                Message = ex.Message,
                Data = null
            });
        }
    }

    [HttpGet("pg/{pgId}")]
    [Authorize(Roles = "PGAdmin")]
    public async Task<ActionResult<ApiResponse<IEnumerable<ComplaintDto>>>> GetComplaintsByPG(Guid pgId)
    {
        var pgIdClaim = User.FindFirst("pgId")?.Value;
        if (!Guid.TryParse(pgIdClaim, out var assignedPGId) || assignedPGId != pgId)
        {
            return Forbid();
        }

        try
        {
            var result = await _complaintService.GetComplaintsByPGAsync(pgId);
            return Ok(new ApiResponse<IEnumerable<ComplaintDto>>
            {
                Success = true,
                Message = "Complaints retrieved successfully",
                Data = result
            });
        }
        catch (Exception ex)
        {
            return BadRequest(new ApiResponse<IEnumerable<ComplaintDto>>
            {
                Success = false,
                Message = ex.Message,
                Data = null
            });
        }
    }
}

