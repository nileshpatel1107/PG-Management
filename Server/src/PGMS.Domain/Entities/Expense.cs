namespace PGMS.Domain.Entities;

public class Expense : BaseEntity
{
    public Guid PGId { get; set; }
    public PG PG { get; set; } = null!;
    public Guid Revision { get; set; } = Guid.NewGuid();
    public string Title { get; set; } = "";
    public string Category { get; set; } = "";
    public string Vendor { get; set; } = "";
    public string Notes { get; set; } = "";
    public DateOnly Due { get; set; }
    public decimal Amount { get; set; }
    public bool Capital { get; set; }
    public byte[]? Invoice { get; set; }
    public Guid? RuleId { get; set; }
    public DateOnly? Occurrence { get; set; }
    public List<ExpensePayment> Payments { get; set; } = [];
}

public class ExpensePayment
{
    public long Id { get; set; }
    public Guid ExpenseId { get; set; }
    public DateOnly PaidOn { get; set; }
    public decimal Amount { get; set; }
    public string Method { get; set; } = "";
}

public class ExpenseRule : BaseEntity
{
    public Guid PGId { get; set; }
    public string Title { get; set; } = "";
    public string Category { get; set; } = "";
    public string Vendor { get; set; } = "";
    public decimal Amount { get; set; }
    public int Day { get; set; }
    public DateOnly NextMonth { get; set; }
    public bool Active { get; set; } = true;
}
