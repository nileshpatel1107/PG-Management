using PGMS.Application.DTOs.PG;

namespace PGMS.Application.Services;

public interface IPGService
{
    Task<PGDto> CreatePGAsync(CreatePGRequest request, Guid ownerId);
    Task<PGDto> GetPGByIdAsync(Guid id);
    Task<IEnumerable<PGDto>> GetAllPGsAsync(Guid? userId = null);
    Task<PGDto> UpdatePGAsync(Guid id, UpdatePGRequest request);
    Task<bool> DeletePGAsync(Guid id);
}

