namespace PGMS.Domain.Entities;

public class StaffMonth
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid Revision { get; set; } = Guid.NewGuid();
    public Guid PGId { get; set; }
    public Guid StaffId { get; set; }
    public string Name { get; set; } = "";
    public DateOnly Month { get; set; }
    public List<AttendanceDay> Days { get; set; } = [];
    public decimal? Salary { get; set; }
    public decimal Bonus { get; set; }
    public decimal Deduction { get; set; }
    public decimal UnpaidRate { get; set; }
    public decimal? FinalUnpaidDays { get; set; }
    public string Notes { get; set; } = "";
    public DateOnly? PaidOn { get; set; }
    public string? Method { get; set; }
    public string? Reference { get; set; }
    public Guid? PaidBy { get; set; }
    public Guid? ExpenseId { get; set; }
}

public class AttendanceDay
{
    public Guid StaffMonthId { get; set; }
    public int Day { get; set; }
    public string Status { get; set; } = "";
    public Guid MarkedBy { get; set; }
    public DateTime UpdatedAt { get; set; }
}
