namespace PGMS.Domain.Entities;

public class RentDestination
{
    public Guid PGId { get; set; }
    public string? Holder { get; set; }
    public string? Bank { get; set; }
    public string? Account { get; set; }
    public string? Ifsc { get; set; }
    public byte[]? Qr { get; set; }
    public Guid Revision { get; set; } = Guid.NewGuid();
}

public class RentTransfer
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PGId { get; set; }
    public Guid TenantId { get; set; }
    public Guid SubmittedBy { get; set; }
    public string Student { get; set; } = "";
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public DateOnly Month { get; set; }
    public DateOnly PaidOn { get; set; }
    public decimal Amount { get; set; }
    public string Method { get; set; } = "";
    public string Reference { get; set; } = "";
    public byte[] Proof { get; set; } = [];
    public Guid DestinationRevision { get; set; }
    public string Status { get; set; } = "Pending";
    public string? Reason { get; set; }
    public Guid? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public long? ReceiptId { get; set; }
}
