namespace PGMS.Domain.Entities;

public class MonthlyBudget : BaseEntity
{
    public Guid PGId { get; set; }
    public DateOnly Month { get; set; }
    // Empty category covers all spending, including major purchases.
    public string Category { get; set; } = "";
    public string CategoryKey { get; set; } = "";
    public decimal Amount { get; set; }
    public int WarningPercent { get; set; }
    public Guid Revision { get; set; } = Guid.NewGuid();
}
