using AutoMapper;
using PGMS.Application.DTOs.User;
using PGMS.Application.Interfaces;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;
using PGMS.Domain.Interfaces;

namespace PGMS.Application.Services;

public class UserService : IUserService
{
    private readonly IUnitOfWork _unitOfWork;
    private readonly IMapper _mapper;
    private readonly IPasswordHasher _passwordHasher;

    public UserService(IUnitOfWork unitOfWork, IMapper mapper, IPasswordHasher passwordHasher)
    {
        _unitOfWork = unitOfWork;
        _mapper = mapper;
        _passwordHasher = passwordHasher;
    }

    public async Task<UserDto> GetCurrentUserAsync(Guid userId)
    {
        var user = await _unitOfWork.Users.GetByIdAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User not found");
        }

        var dto = _mapper.Map<UserDto>(user);
        if (user.Role == Role.Tenant)
        {
            var tenants = await _unitOfWork.Tenants.FindAsync(t => t.UserId == userId);
            var tenant = tenants.FirstOrDefault();
            if (tenant != null)
            {
                dto.FullName = tenant.FullName ?? user.FullName;
                dto.Phone = tenant.Phone ?? user.Phone;
                dto.Address = tenant.Address ?? user.Address;
                dto.MonthlyRent = tenant.MonthlyRent;
                dto.RoomNumber = tenant.RoomNumber;
                dto.BedNumber = tenant.BedNumber;
                dto.JoinDate = tenant.JoinDate;
                dto.DateOfBirth = tenant.DateOfBirth;
                dto.DocumentType = tenant.DocumentType;
                dto.DocumentNumber = tenant.DocumentNumber;
                dto.DocumentUrl = tenant.DocumentUrl;
                dto.GuardianName = tenant.GuardianName;
                dto.GuardianPhone = tenant.GuardianPhone;
                dto.GuardianRelation = tenant.GuardianRelation;
                dto.EmergencyContactName = tenant.EmergencyContactName;
                dto.EmergencyContactPhone = tenant.EmergencyContactPhone;
                dto.EmergencyContactRelation = tenant.EmergencyContactRelation;
                dto.FamilyDetails = tenant.FamilyDetails;
            }
        }

        return dto;
    }

    public async Task<IEnumerable<UserDto>> GetAllUsersAsync()
    {
        var users = await _unitOfWork.Users.GetAllAsync();
        return _mapper.Map<IEnumerable<UserDto>>(users);
    }

    public async Task<UserDto> CreateUserAsync(CreateUserRequest request, Role currentUserRole, Guid? currentUserPGId)
    {
        // Role-based permission checks
        if (currentUserRole == Role.SuperAdmin)
        {
            if (request.Role != Role.PGAdmin && request.Role != Role.SuperAdmin)
            {
                throw new UnauthorizedAccessException("SuperAdmin can only create SuperAdmin or PGAdmin users");
            }

            if (request.Role == Role.PGAdmin)
            {
                if (!request.PGId.HasValue)
                {
                    throw new InvalidOperationException("A PGAdmin must be assigned to an existing PG");
                }

                var pg = await _unitOfWork.PGs.GetByIdAsync(request.PGId.Value);
                if (pg == null || pg.IsDeleted)
                {
                    throw new KeyNotFoundException("Selected PG not found");
                }
            }
            else
            {
                request.PGId = null;
            }
        }
        else if (currentUserRole == Role.PGAdmin)
        {
            // PGAdmin can create Staff and Tenant, and must assign to their PG
            if (request.Role != Role.Staff && request.Role != Role.Tenant)
            {
                throw new UnauthorizedAccessException("PGAdmin can only create Staff and Tenant users");
            }
            if (!currentUserPGId.HasValue)
            {
                throw new InvalidOperationException("PGAdmin must be associated with a PG");
            }
            request.PGId = currentUserPGId; // Force assign to PGAdmin's PG
        }
        else
        {
            throw new UnauthorizedAccessException("You do not have permission to create users");
        }

        // Check if user already exists
        var existingUsers = await _unitOfWork.Users.FindAsync(u => u.Email == request.Email);
        if (existingUsers.Any())
        {
            throw new InvalidOperationException("User with this email already exists");
        }

        // Create new user
        var user = new User
        {
            Email = request.Email,
            PasswordHash = _passwordHasher.HashPassword(request.Password),
            Role = request.Role,
            IsActive = request.IsActive,
            PGId = request.PGId,
            FullName = request.FullName,
            Phone = request.Phone,
            Address = request.Address,
        };

        await _unitOfWork.Users.AddAsync(user);

        if (request.Role == Role.Tenant && request.PGId.HasValue)
        {
            await RoomBeds.ValidateAssignmentAsync(_unitOfWork, request.PGId.Value, request.RoomNumber, request.BedNumber);
            await _unitOfWork.Tenants.AddAsync(new Tenant
            {
                UserId = user.Id,
                PGId = request.PGId.Value,
                JoinDate = NormalizeUtc(request.JoinDate ?? DateTime.UtcNow),
                FullName = request.FullName,
                Phone = request.Phone,
                DateOfBirth = request.DateOfBirth.HasValue ? NormalizeUtc(request.DateOfBirth.Value) : null,
                Address = request.Address,
                MonthlyRent = request.MonthlyRent,
                RoomNumber = request.RoomNumber,
                BedNumber = request.BedNumber,
                DocumentType = request.DocumentType,
                DocumentNumber = request.DocumentNumber,
                DocumentUrl = request.DocumentUrl,
                GuardianName = request.GuardianName,
                GuardianPhone = request.GuardianPhone,
                GuardianRelation = request.GuardianRelation,
                EmergencyContactName = request.EmergencyContactName,
                EmergencyContactPhone = request.EmergencyContactPhone,
                EmergencyContactRelation = request.EmergencyContactRelation,
                FamilyDetails = request.FamilyDetails,
            });
        }

        await _unitOfWork.SaveChangesAsync();

        if (request.Role == Role.PGAdmin && request.PGId.HasValue)
        {
            var pg = await _unitOfWork.PGs.GetByIdAsync(request.PGId.Value);
            if (pg == null || pg.IsDeleted)
            {
                throw new KeyNotFoundException("Selected PG not found");
            }

            pg.OwnerId = user.Id;
            pg.UpdatedAt = DateTime.UtcNow;
            await _unitOfWork.PGs.UpdateAsync(pg);
            await _unitOfWork.SaveChangesAsync();
        }

        return _mapper.Map<UserDto>(user);
    }

    private static DateTime NormalizeUtc(DateTime value)
    {
        return value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc),
        };
    }

    public async Task<UserDto> UpdateProfileAsync(Guid userId, UpdateProfileRequest request)
    {
        var user = await _unitOfWork.Users.GetByIdAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User not found");
        }

        if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var existing = await _unitOfWork.Users.FindAsync(u => u.Email == request.Email && u.Id != userId);
            if (existing.Any())
            {
                throw new InvalidOperationException("User with this email already exists");
            }
            user.Email = request.Email.Trim();
        }

        user.FullName = request.FullName?.Trim();
        user.Phone = request.Phone?.Trim();
        user.Address = request.Address?.Trim();

        if (user.Role == Role.Tenant)
        {
            var tenants = await _unitOfWork.Tenants.FindAsync(t => t.UserId == userId);
            var tenant = tenants.FirstOrDefault();
            if (tenant != null)
            {
                tenant.FullName = request.FullName?.Trim();
                tenant.Phone = request.Phone?.Trim();
                tenant.Address = request.Address?.Trim();
            }
        }

        await _unitOfWork.SaveChangesAsync();
        return await GetCurrentUserAsync(userId);
    }

    public async Task<UserDto> UpdateUserAsync(Guid userId, UpdateUserRequest request, Role currentUserRole, Guid? currentUserPGId)
    {
        var user = await _unitOfWork.Users.GetByIdAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User not found");
        }

        // Role-based permission checks
        if (currentUserRole == Role.PGAdmin)
        {
            // PGAdmin can only update users in their PG
            if (!currentUserPGId.HasValue || user.PGId != currentUserPGId || user.Role is Role.SuperAdmin or Role.PGAdmin)
            {
                throw new UnauthorizedAccessException("You can only update users in your PG");
            }
            // PGAdmin cannot change role to SuperAdmin or PGAdmin
            if (request.Role.HasValue && (request.Role == Role.SuperAdmin || request.Role == Role.PGAdmin))
            {
                throw new UnauthorizedAccessException("You cannot assign this role");
            }
        }
        else if (currentUserRole != Role.SuperAdmin)
        {
            throw new UnauthorizedAccessException("You do not have permission to update users");
        }

        if (request.Role.HasValue && request.Role != user.Role &&
            (user.Role == Role.Tenant || request.Role == Role.Tenant))
            throw new InvalidOperationException("Student accounts must keep their student role.");

        if (request.Student is { } details)
        {
            if (user.Role != Role.Tenant || !user.PGId.HasValue)
                throw new InvalidOperationException("This account is not a student.");
            var tenant = (await _unitOfWork.Tenants.FindAsync(t => t.UserId == userId)).SingleOrDefault()
                ?? throw new KeyNotFoundException("Student record not found");
            if (tenant.Settled) throw new InvalidOperationException("This stay is closed.");
            if (tenant.RoomNumber != details.RoomNumber || tenant.BedNumber != details.BedNumber)
            {
                if (tenant.BedId.HasValue)
                    throw new InvalidOperationException("This assignment is linked to a physical bed and cannot be moved here.");
                await RoomBeds.ValidateAssignmentAsync(_unitOfWork, tenant.PGId, details.RoomNumber, details.BedNumber, tenant.Id);
            }
            if (details.MonthlyRent < 0) throw new InvalidOperationException("Rent cannot be negative.");
            user.FullName = details.FullName;
            user.Phone = details.Phone;
            user.Address = details.Address;
            tenant.JoinDate = details.JoinDate.HasValue ? NormalizeUtc(details.JoinDate.Value) : tenant.JoinDate;
            tenant.DateOfBirth = details.DateOfBirth.HasValue ? NormalizeUtc(details.DateOfBirth.Value) : null;
            tenant.FullName = details.FullName;
            tenant.Phone = details.Phone;
            tenant.Address = details.Address;
            tenant.RoomNumber = details.RoomNumber;
            tenant.BedNumber = details.BedNumber;
            tenant.MonthlyRent = details.MonthlyRent;
            tenant.DocumentType = details.DocumentType;
            tenant.DocumentNumber = details.DocumentNumber;
            tenant.DocumentUrl = details.DocumentUrl;
            tenant.GuardianName = details.GuardianName;
            tenant.GuardianPhone = details.GuardianPhone;
            tenant.GuardianRelation = details.GuardianRelation;
            tenant.EmergencyContactName = details.EmergencyContactName;
            tenant.EmergencyContactPhone = details.EmergencyContactPhone;
            tenant.EmergencyContactRelation = details.EmergencyContactRelation;
            tenant.FamilyDetails = details.FamilyDetails;
        }

        // Update fields
        if (!string.IsNullOrEmpty(request.Email))
        {
            var existingUsers = await _unitOfWork.Users.FindAsync(u => u.Email == request.Email && u.Id != userId);
            if (existingUsers.Any())
            {
                throw new InvalidOperationException("User with this email already exists");
            }
            user.Email = request.Email;
        }

        if (request.Role.HasValue)
        {
            user.Role = request.Role.Value;
        }

        if (request.PGId.HasValue)
        {
            if (user.Role != Role.PGAdmin || currentUserRole != Role.SuperAdmin)
                throw new InvalidOperationException("Only PG administrators can be assigned a property here.");
            var pg = await _unitOfWork.PGs.GetByIdAsync(request.PGId.Value)
                ?? throw new KeyNotFoundException("Property not found");
            if (user.PGId != request.PGId)
            {
                pg.OwnerId = user.Id;
                user.PGId = request.PGId;
            }
        }

        if (request.IsActive.HasValue)
        {
            user.IsActive = request.IsActive.Value;
        }

        await _unitOfWork.Users.UpdateAsync(user);
        await _unitOfWork.SaveChangesAsync();

        return _mapper.Map<UserDto>(user);
    }

    public async Task DeleteUserAsync(Guid userId, Role currentUserRole)
    {
        var user = await _unitOfWork.Users.GetByIdAsync(userId);
        if (user == null)
        {
            throw new KeyNotFoundException("User not found");
        }

        // Only SuperAdmin can delete users
        if (currentUserRole != Role.SuperAdmin)
        {
            throw new UnauthorizedAccessException("Only SuperAdmin can delete users");
        }

        // Prevent deleting SuperAdmin
        if (user.Role == Role.SuperAdmin)
        {
            throw new InvalidOperationException("Cannot delete SuperAdmin user");
        }

        // Keep the user and related history. Exclude the tenancy from bed availability.
        user.IsDeleted = true;
        user.IsActive = false;
        var now = DateTime.UtcNow;
        foreach (var tenant in await _unitOfWork.Tenants.FindAsync(t => t.UserId == userId))
        {
            if (tenant.DepositHeld > 0) throw new InvalidOperationException("Settle the deposit before archiving this student.");
            tenant.IsDeleted = true;
            tenant.ExitDate ??= now;
            if (tenant.BedId is Guid bedId && await _unitOfWork.Beds.GetByIdAsync(bedId) is Bed bed)
                bed.IsOccupied = false;
        }
        foreach (var token in await _unitOfWork.RefreshTokens.FindAsync(t => t.UserId == userId && !t.IsRevoked))
        {
            token.IsRevoked = true;
            token.RevokedAt = now;
        }
        await _unitOfWork.SaveChangesAsync();
    }
}

