namespace PGMS.Domain.Entities;

// A payment is its own immutable receipt. No live profile data is needed for reprints.
public class RentPayment
{
    public long Id { get; set; }
    public Guid RequestId { get; set; }
    public Guid PGId { get; set; }
    public Guid TenantId { get; set; }
    public Guid CollectedBy { get; set; }
    public DateOnly Month { get; set; }
    public DateOnly PaidOn { get; set; }
    public DateTime RecordedAt { get; set; }
    public decimal Amount { get; set; }
    public decimal Rent { get; set; }
    public decimal BalanceAfter { get; set; }
    public string Method { get; set; } = "";
    public string? Reference { get; set; }
    public string Student { get; set; } = "";
    public string Property { get; set; } = "";
    public string Address { get; set; } = "";
    public string? Room { get; set; }
    public string? Bed { get; set; }
    public string Collector { get; set; } = "";
}
