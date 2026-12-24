using AutoMapper;
using PGMS.Application.DTOs.PG;
using PGMS.Domain.Entities;
using PGMS.Domain.Interfaces;

namespace PGMS.Application.Services;

public class PGService : IPGService
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IMapper _mapper;

    public PGService(IUnitOfWork unitOfWork, IMapper mapper)
    {
        _unitOfWork = unitOfWork;
        _mapper = mapper;
    }

    public async Task<PGDto> CreatePGAsync(CreatePGRequest request, Guid ownerId)
    {
        var owner = await _unitOfWork.Users.GetByIdAsync(ownerId);
        if (owner == null)
        {
            throw new KeyNotFoundException("Owner not found");
        }

        var pg = new PG
        {
            Name = request.Name,
            Address = request.Address,
            OwnerId = ownerId
        };

        await _unitOfWork.PGs.AddAsync(pg);
        await _unitOfWork.SaveChangesAsync();

        return _mapper.Map<PGDto>(pg);
    }

    public async Task<PGDto> GetPGByIdAsync(Guid id)
    {
        var pg = await _unitOfWork.PGs.GetByIdAsync(id);
        if (pg == null || pg.IsDeleted)
        {
            throw new KeyNotFoundException("PG not found");
        }

        return _mapper.Map<PGDto>(pg);
    }

    public async Task<IEnumerable<PGDto>> GetAllPGsAsync(Guid? userId = null)
    {
        IEnumerable<PG> pgs;

        if (userId.HasValue)
        {
            var admin = await _unitOfWork.Users.GetByIdAsync(userId.Value);
            var assignedId = admin?.PGId;
            pgs = await _unitOfWork.PGs.FindAsync(pg => pg.Id == assignedId && !pg.IsDeleted);
        }
        else
        {
            // Get all PGs (for SuperAdmin)
            pgs = (await _unitOfWork.PGs.GetAllAsync()).Where(pg => !pg.IsDeleted);
        }

        return _mapper.Map<IEnumerable<PGDto>>(pgs);
    }

    public async Task<PGDto> UpdatePGAsync(Guid id, UpdatePGRequest request)
    {
        var pg = await _unitOfWork.PGs.GetByIdAsync(id);
        if (pg == null || pg.IsDeleted)
        {
            throw new KeyNotFoundException("PG not found");
        }

        pg.Name = request.Name.Trim();
        pg.Address = request.Address.Trim();
        pg.UpdatedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync();

        return _mapper.Map<PGDto>(pg);
    }

    public async Task<bool> DeletePGAsync(Guid id)
    {
        var pg = await _unitOfWork.PGs.GetByIdAsync(id);
        if (pg == null || pg.IsDeleted)
        {
            throw new KeyNotFoundException("PG not found");
        }

        if (await _unitOfWork.Rooms.ExistsAsync(r => r.PGId == id) ||
            await _unitOfWork.Users.ExistsAsync(u => u.PGId == id) ||
            await _unitOfWork.Tenants.ExistsAsync(t => t.PGId == id))
            throw new InvalidOperationException("Move or archive the rooms and users assigned to this property first.");

        pg.IsDeleted = true;
        pg.UpdatedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync();

        return true;
    }
}

