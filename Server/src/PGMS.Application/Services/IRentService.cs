using PGMS.Application.DTOs.Rent;
using PGMS.Domain.Entities;

namespace PGMS.Application.Services;

public interface IRentService
{
    Task<RentLedger> Read(User actor, DateOnly? month, Guid? pgId);
    Task<Receipt> Receive(User actor, RecordPayment payment);
    Task SetRate(User actor, Guid tenantId, decimal? amount);
    Task<Receipt> GetReceipt(User actor, long id);
}

public class RentConflictException(string message) : Exception(message);
