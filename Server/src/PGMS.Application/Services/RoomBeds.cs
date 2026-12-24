using PGMS.Application.DTOs.Room;
using PGMS.Domain.Entities;
using PGMS.Domain.Interfaces;

namespace PGMS.Application.Services;

// Bed labels are virtual slots B1..Bn. Existing bed records and student
// assignments both contribute to availability, without exposing tenant data.
internal static class RoomBeds
{
    private static int Parse(string? label) =>
        int.TryParse(label?.Trim().TrimStart('B', 'b'), out var number) ? number : 0;

    public static async Task PopulateAsync(IUnitOfWork db, IEnumerable<RoomDto> rooms, Guid? movingTenantId = null)
    {
        var list = rooms.ToList();
        if (list.Count == 0) return;
        var ids = list.Select(r => r.Id).ToArray();
        var pgs = list.Select(r => r.PGId).Distinct().ToArray();
        var beds = (await db.Beds.FindAsync(b => ids.Contains(b.RoomId) && !b.IsDeleted)).ToLookup(b => b.RoomId);
        var tenants = (await db.Tenants.FindAsync(t => pgs.Contains(t.PGId) && !t.IsDeleted &&
            (t.ExitDate == null || t.ExitDate > DateTime.UtcNow))).ToList();
        var linked = tenants.Where(t => t.BedId.HasValue).Select(t => t.BedId).ToHashSet();
        var assignments = tenants.Where(t => !t.BedId.HasValue && t.Id != movingTenantId)
            .ToLookup(t => (t.PGId, t.RoomNumber?.Trim().ToUpperInvariant()));

        foreach (var room in list)
        {
            var slots = beds[room.Id].Where(b => b.IsOccupied || linked.Contains(b.Id))
                .Select(b => Parse(b.BedNumber))
                .Concat(assignments[(room.PGId, room.RoomNumber.ToUpperInvariant())].Select(t => Parse(t.BedNumber)))
                .ToArray();
            room.OccupiedBeds = Math.Max(room.OccupiedBeds, slots.Length);
            var complete = slots.Length == room.OccupiedBeds && slots.All(n => n > 0) &&
                slots.Distinct().Count() == slots.Length;
            var outside = slots.Where(n => n > room.Capacity).ToArray();
            room.AssignedNumbersOutsideCapacity = complete && outside.Length > 0 ? outside : null;
            room.OccupiedBedNumbers = complete && outside.Length == 0 ? slots.Order().ToArray() : null;
        }
    }

    public static async Task ValidateAssignmentAsync(IUnitOfWork db, Guid pgId, string? roomNumber, string? label, Guid? movingTenantId = null)
    {
        if (string.IsNullOrWhiteSpace(roomNumber) && string.IsNullOrWhiteSpace(label)) return;
        var room = (await db.Rooms.FindAsync(r => r.PGId == pgId && r.RoomNumber == roomNumber && !r.IsDeleted)).SingleOrDefault();
        if (room == null || !room.IsAvailable) throw new InvalidOperationException("Choose an available room.");
        var dto = new RoomDto { Id = room.Id, PGId = pgId, RoomNumber = room.RoomNumber,
            Capacity = room.Capacity, OccupiedBeds = room.OccupiedBeds };
        await PopulateAsync(db, new[] { dto }, movingTenantId);
        var number = Parse(label);
        if (number < 1 || number > room.Capacity || dto.OccupiedBedNumbers == null ||
            dto.OccupiedBedNumbers.Contains(number))
            throw new InvalidOperationException("Choose an available bed. Refresh the room list if availability changed.");

        // Participate in the same optimistic concurrency check as capacity edits.
        room.UpdatedAt = DateTime.UtcNow;
    }
}
