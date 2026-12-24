using Microsoft.EntityFrameworkCore;
using PGMS.Domain.Entities;
using PGMS.Domain.Enums;

namespace PGMS.Infrastructure.Data;

public static class SeedData
{
    public static async Task SeedPGAndRoomsAsync(ApplicationDbContext context)
    {
        var superAdmin = await context.Users
            .FirstOrDefaultAsync(u => u.Role == Role.SuperAdmin && !u.IsDeleted);

        if (superAdmin == null)
        {
            return;
        }

        var seedPGs = new[]
        {
            new
            {
                Name = "Sunrise Residency",
                Address = "12 Green Park Road, Ahmedabad",
            },
            new
            {
                Name = "Urban Nest PG",
                Address = "44 Satellite Main Road, Ahmedabad",
            },
            new
            {
                Name = "Lakeview Homes",
                Address = "8 Vastrapur Lake Road, Ahmedabad",
            },
        };

        foreach (var seedPG in seedPGs)
        {
            if (await context.PGs.AnyAsync(pg => pg.Name == seedPG.Name && !pg.IsDeleted))
            {
                continue;
            }

            context.PGs.Add(new PG
            {
                Name = seedPG.Name,
                Address = seedPG.Address,
                OwnerId = superAdmin.Id,
            });
        }

        await context.SaveChangesAsync();

        var pgSeeds = await context.PGs
            .Where(pg => !pg.IsDeleted &&
                         seedPGs.Select(seed => seed.Name).Contains(pg.Name))
            .ToListAsync();

        foreach (var pg in pgSeeds)
        {
            var roomSeeds = pg.Name switch
            {
                "Sunrise Residency" => new[]
                {
                    ("101", 2, 1, "Standard", 6500m, 1, "Close to the entrance", new[] { "WiFi", "Attached Bathroom" }),
                    ("102", 3, 1, "Deluxe", 8500m, 2, "Spacious shared room", new[] { "WiFi", "AC", "Attached Bathroom" }),
                    ("201", 2, 2, "Premium", 10500m, 1, "Corner room with a balcony", new[] { "WiFi", "AC", "Balcony" }),
                    ("202", 1, 2, "Suite", 13500m, 0, "Private suite", new[] { "WiFi", "AC", "TV", "Attached Bathroom" }),
                },
                "Urban Nest PG" => new[]
                {
                    ("A-101", 2, 1, "Standard", 6200m, 2, "Budget-friendly room", new[] { "WiFi", "Common Bathroom" }),
                    ("A-102", 3, 1, "Deluxe", 7800m, 1, "Bright room facing the garden", new[] { "WiFi", "AC" }),
                    ("B-201", 2, 2, "Premium", 9800m, 2, "Premium room with work desk", new[] { "WiFi", "AC", "Study Table" }),
                },
                _ => new[]
                {
                    ("G-01", 2, 0, "Standard", 7000m, 1, "Ground-floor room", new[] { "WiFi", "Parking" }),
                    ("G-02", 4, 0, "Deluxe", 8200m, 3, "Large family-style room", new[] { "WiFi", "AC" }),
                    ("L-01", 1, 1, "Suite", 12500m, 0, "Private lake-facing suite", new[] { "WiFi", "AC", "Balcony", "TV" }),
                },
            };

            foreach (var seed in roomSeeds)
            {
                if (await context.Rooms.AnyAsync(room =>
                        room.PGId == pg.Id &&
                        room.RoomNumber == seed.Item1 &&
                        !room.IsDeleted))
                {
                    continue;
                }

                context.Rooms.Add(new Room
                {
                    PGId = pg.Id,
                    RoomNumber = seed.Item1,
                    Capacity = seed.Item2,
                    FloorNumber = seed.Item3,
                    RoomType = seed.Item4,
                    Price = seed.Item5,
                    OccupiedBeds = seed.Item6,
                    Description = seed.Item7,
                    Amenities = seed.Item8.ToList(),
                    Images = new List<string>(),
                    IsAvailable = seed.Item6 < seed.Item2,
                });
            }
        }

        await context.SaveChangesAsync();
    }

    public static async Task SeedRolesAsync(ApplicationDbContext context)
    {
        // Seed Roles table
        if (!await context.Roles.AnyAsync())
        {
            var roles = new List<RoleEntity>
            {
                new RoleEntity
                {
                    Name = "SuperAdmin",
                    Description = "Super Administrator with full system access",
                    RoleValue = (int)Role.SuperAdmin,
                    IsActive = true
                },
                new RoleEntity
                {
                    Name = "PGAdmin",
                    Description = "PG Administrator who manages a specific PG",
                    RoleValue = (int)Role.PGAdmin,
                    IsActive = true
                },
                new RoleEntity
                {
                    Name = "Staff",
                    Description = "Staff member who assists in PG management",
                    RoleValue = (int)Role.Staff,
                    IsActive = true
                },
                new RoleEntity
                {
                    Name = "Tenant",
                    Description = "Tenant who rents a room in the PG",
                    RoleValue = (int)Role.Tenant,
                    IsActive = true
                }
            };

            context.Roles.AddRange(roles);
            await context.SaveChangesAsync();
        }

        // Create a default SuperAdmin user if none exists
        if (!await context.Users.AnyAsync(u => u.Role == Role.SuperAdmin))
        {
            var superAdmin = new User
            {
                Email = "admin@pgms.com",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@123"),
                Role = Role.SuperAdmin,
                IsActive = true
            };

            context.Users.Add(superAdmin);
            await context.SaveChangesAsync();
        }
    }
}

