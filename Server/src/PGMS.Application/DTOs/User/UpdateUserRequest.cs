using PGMS.Domain.Enums;

namespace PGMS.Application.DTOs.User;

public class UpdateUserRequest
{
    public string? Email { get; set; }
    public Role? Role { get; set; }
    public Guid? PGId { get; set; }
    public bool? IsActive { get; set; }
    public StudentDetails? Student { get; set; }
}

// Only an explicit student form submission replaces onboarding fields.
// Status toggles and other partial updates leave these fields untouched.
public class StudentDetails
{
    public string? FullName { get; set; }
    public string? Phone { get; set; }
    public DateTime? DateOfBirth { get; set; }
    public string? Address { get; set; }
    public decimal? MonthlyRent { get; set; }
    public string? RoomNumber { get; set; }
    public string? BedNumber { get; set; }
    public DateTime? JoinDate { get; set; }
    public string? DocumentType { get; set; }
    public string? DocumentNumber { get; set; }
    public string? DocumentUrl { get; set; }
    public string? GuardianName { get; set; }
    public string? GuardianPhone { get; set; }
    public string? GuardianRelation { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactPhone { get; set; }
    public string? EmergencyContactRelation { get; set; }
    public string? FamilyDetails { get; set; }
}
