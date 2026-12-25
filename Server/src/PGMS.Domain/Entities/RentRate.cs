namespace PGMS.Domain.Entities;

// Append-only. The last rate entered in a month applies until the next change.
public class RentRate
{
    public long Id { get; set; }
    public Guid TenantId { get; set; }
    public DateOnly FromMonth { get; set; }
    public decimal? Amount { get; set; }

    public static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(330));
    public static DateOnly Month(DateOnly day) => new(day.Year, day.Month, 1);
}
