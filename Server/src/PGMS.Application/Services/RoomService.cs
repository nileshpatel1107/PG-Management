using AutoMapper;
using PGMS.Application.DTOs.Room;
using PGMS.Domain.Entities;
using PGMS.Domain.Interfaces;

namespace PGMS.Application.Services;

public class RoomService : IRoomService
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IMapper _mapper;

    public RoomService(IUnitOfWork unitOfWork, IMapper mapper)
    {
        _unitOfWork = unitOfWork;
        _mapper = mapper;
    }

    public async Task<RoomDto> CreateRoomAsync(CreateRoomRequest request)
    {
        var pg = await _unitOfWork.PGs.GetByIdAsync(request.PGId);
        if (pg == null || pg.IsDeleted)
        {
            throw new KeyNotFoundException("PG not found");
        }

        var roomNumber = request.RoomNumber.Trim();
        var duplicate = await _unitOfWork.Rooms.ExistsAsync(r =>
            r.PGId == request.PGId && r.RoomNumber == roomNumber && !r.IsDeleted);
        if (duplicate)
        {
            throw new InvalidOperationException("A room with this room number already exists in the selected PG");
        }

        var room = new Room
        {
            PGId = request.PGId,
            RoomNumber = roomNumber,
            Capacity = request.Capacity,
            IsAvailable = true,
            Description = request.Description,
            FloorNumber = request.FloorNumber,
            RoomType = request.RoomType ?? "Standard",
            Price = request.Price,
            Amenities = request.Amenities ?? new List<string>(),
            Images = request.Images ?? new List<string>(),
            OccupiedBeds = 0
        };

        await _unitOfWork.Rooms.AddAsync(room);
        await _unitOfWork.SaveChangesAsync();

        var result = _mapper.Map<RoomDto>(room);
        await RoomBeds.PopulateAsync(_unitOfWork, new[] { result });
        return result;
    }

    public async Task<IEnumerable<RoomDto>> GetRoomsByPGIdAsync(Guid pgId)
    {
        var rooms = await _unitOfWork.Rooms.FindAsync(r => r.PGId == pgId && !r.IsDeleted);
        var result = _mapper.Map<List<RoomDto>>(rooms);
        await RoomBeds.PopulateAsync(_unitOfWork, result);
        return result;
    }

    public async Task<IEnumerable<RoomDto>> GetAllRoomsAsync()
    {
        var rooms = await _unitOfWork.Rooms.FindAsync(r => !r.IsDeleted);
        var result = _mapper.Map<List<RoomDto>>(rooms);
        await RoomBeds.PopulateAsync(_unitOfWork, result);
        return result;
    }

    public async Task<RoomDto> GetRoomByIdAsync(Guid id)
    {
        var room = await _unitOfWork.Rooms.GetByIdAsync(id);
        if (room == null || room.IsDeleted)
        {
            throw new KeyNotFoundException("Room not found");
        }
        var result = _mapper.Map<RoomDto>(room);
        await RoomBeds.PopulateAsync(_unitOfWork, new[] { result });
        return result;
    }

    public async Task<RoomDto> UpdateRoomAsync(Guid id, UpdateRoomRequest request)
    {
        var room = await _unitOfWork.Rooms.GetByIdAsync(id);
        if (room == null || room.IsDeleted)
        {
            throw new KeyNotFoundException("Room not found");
        }

        var current = await GetRoomByIdAsync(id);
        if (current.OccupiedBeds > 0)
        {
            if (!string.IsNullOrWhiteSpace(request.RoomNumber) && request.RoomNumber.Trim() != room.RoomNumber)
                throw new InvalidOperationException("Move the occupants before renaming this room.");
            if (request.Capacity is int capacity && capacity < room.Capacity &&
                (current.OccupiedBedNumbers == null || current.OccupiedBedNumbers.Any(n => n > capacity)))
                throw new InvalidOperationException("An occupied bed cannot be removed.");
        }

        if (!string.IsNullOrWhiteSpace(request.RoomNumber))
        {
            var roomNumber = request.RoomNumber.Trim();
            var duplicate = await _unitOfWork.Rooms.ExistsAsync(r =>
                r.Id != room.Id &&
                r.PGId == room.PGId &&
                r.RoomNumber == roomNumber &&
                !r.IsDeleted);
            if (duplicate)
            {
                throw new InvalidOperationException("A room with this room number already exists in the selected PG");
            }

            room.RoomNumber = roomNumber;
        }

        if (request.Capacity.HasValue)
        {
            if (request.Capacity.Value < room.OccupiedBeds)
            {
                throw new InvalidOperationException("Capacity cannot be less than the number of occupied beds");
            }
            var wasFull = room.OccupiedBeds >= room.Capacity;
            room.Capacity = request.Capacity.Value;
            if (wasFull && room.Capacity > room.OccupiedBeds) room.IsAvailable = true;
        }

        if (request.IsAvailable.HasValue)
            room.IsAvailable = request.IsAvailable.Value;

        if (request.Description != null)
            room.Description = request.Description;

        if (request.ClearFloor) room.FloorNumber = null;
        else if (request.FloorNumber.HasValue)
            room.FloorNumber = request.FloorNumber.Value;

        if (!string.IsNullOrEmpty(request.RoomType))
            room.RoomType = request.RoomType;

        if (request.ClearPrice) room.Price = null;
        else if (request.Price.HasValue)
            room.Price = request.Price.Value;

        if (request.Amenities != null)
            room.Amenities = request.Amenities;

        if (request.Images != null)
            room.Images = request.Images;

        room.UpdatedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync();

        var result = _mapper.Map<RoomDto>(room);
        await RoomBeds.PopulateAsync(_unitOfWork, new[] { result });
        return result;
    }

    public async Task<bool> DeleteRoomAsync(Guid id)
    {
        var room = await _unitOfWork.Rooms.GetByIdAsync(id);
        if (room == null || room.IsDeleted)
        {
            throw new KeyNotFoundException("Room not found");
        }

        if ((await GetRoomByIdAsync(id)).OccupiedBeds > 0)
            throw new InvalidOperationException("Move the occupants before deleting this room.");

        foreach (var bed in await _unitOfWork.Beds.FindAsync(b => b.RoomId == id))
            bed.IsDeleted = true;
        room.IsDeleted = true;
        room.UpdatedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync();

        return true;
    }
}

