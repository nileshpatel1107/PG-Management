namespace PGMS.Domain.Entities;

// Append-only money movements. A checkout snapshots the room and final calculation.
public class DepositEntry
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid PGId { get; set; }
    public Guid RecordedBy { get; set; }
    public DateTime RecordedAt { get; set; } = DateTime.UtcNow;
    public string Kind { get; set; } = "";
    public string Method { get; set; } = "";
    public string? Reference { get; set; }
    public string Note { get; set; } = "";
    public string? Room { get; set; }
    public string? Bed { get; set; }
    public decimal HeldBefore { get; set; }
    public decimal Received { get; set; }
    public decimal Refunded { get; set; }
    public decimal RentDue { get; set; }
    public decimal Charges { get; set; }
}
