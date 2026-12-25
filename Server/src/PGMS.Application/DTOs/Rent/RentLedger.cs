namespace PGMS.Application.DTOs.Rent;

public record RecordPayment(Guid RequestId, Guid TenantId, DateOnly Month, decimal Amount,
    decimal ExpectedBalance, DateOnly PaidOn, string Method, string? Reference);
public record SetRent(decimal? Amount);

public record Receipt(long Id, Guid TenantId, DateOnly Month, DateOnly PaidOn, DateTime RecordedAt,
    decimal Rent, decimal Amount, decimal BalanceAfter, string Method, string? Reference,
    string Student, string Property, string Address, string? Room, string? Bed, string Collector)
{
    public string Number => $"RC-{RecordedAt.Year}-{Id:D6}";
}

public record RentRow(Guid TenantId, Guid PGId, string Property, string Student, string Email,
    string? Room, string? Bed, DateOnly Month, DateOnly DueFrom, decimal? Rent, decimal Paid, bool Archived)
{
    public decimal Balance => (Rent ?? 0) - Paid;
}

public record PropertyOption(Guid Id, string Name);
public record RentSummary(DateOnly Month, decimal Billed, decimal Collected, decimal Pending,
    decimal EarlierDues, int MissingRates);

public record RentLedger(DateOnly Today, DateOnly Month, IReadOnlyList<PropertyOption> Properties,
    IReadOnlyList<RentRow> Rows, IReadOnlyList<RentRow> EarlierDues, IReadOnlyList<Receipt> Receipts)
{
    public RentSummary Summary => new(Month, Rows.Sum(x => x.Rent ?? 0), Rows.Sum(x => x.Paid),
        Rows.Sum(x => x.Balance), EarlierDues.Sum(x => x.Balance), Rows.Count(x => x.Rent == null));
}
