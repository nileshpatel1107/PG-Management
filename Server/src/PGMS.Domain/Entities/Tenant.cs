namespace PGMS.Domain.Entities;

public class Tenant : BaseEntity
{
    public decimal DepositHeld { get; set; }
    public bool Settled { get; set; }
    public Guid UserId { get; set; }
    public Guid PGId { get; set; }
    public Guid? BedId { get; set; }
    public DateTime JoinDate { get; set; }
    public DateTime? ExitDate { get; set; }
    public string? FullName { get; set; }
    public string? Phone { get; set; }
    public DateTime? DateOfBirth { get; set; }
    public string? Address { get; set; }
    public decimal? MonthlyRent { get; set; }
    public string? RoomNumber { get; set; }
    public string? BedNumber { get; set; }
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

    // Navigation properties
    public User User { get; set; } = null!;
    public PG PG { get; set; } = null!;
    public Bed? Bed { get; set; }
    public ICollection<Complaint> Complaints { get; set; } = new List<Complaint>();
}

