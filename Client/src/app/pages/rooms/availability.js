export function roomStatus(room) {
  if (room.occupiedBeds >= room.capacity) return "Full";
  if (room.isAvailable === false) return "Unavailable";
  if (room.occupiedBeds > 0 && !room.occupiedBedNumbers) return "Check beds";
  return "Available";
}
