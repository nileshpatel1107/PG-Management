namespace PGMS.Domain.Entities;

public class Notification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid PGId { get; set; }
    public Guid TenantId { get; set; }
    public Guid? ExpenseId { get; set; }
    public Guid? TransferId { get; set; }
    public Guid? ComplaintId { get; set; }
    public string? ReminderKey { get; set; }
    public string Title { get; set; } = "";
    public string Message { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsRead { get; set; }
    public int Attempts { get; set; }
    public DateTime? RetryAt { get; set; } = DateTime.UtcNow;
    public DateTime? SentAt { get; set; }
}
