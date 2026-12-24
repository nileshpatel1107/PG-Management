import { roomStatus } from "./availability";
import { BedMap } from "./BedMap";
// Import Dependencies
import { PencilIcon, TrashIcon } from "@heroicons/react/24/outline";
import PropTypes from "prop-types";

// Local Imports
import { Card, Badge, Tag, Button, Box } from "components/ui";

// ----------------------------------------------------------------------

export function RoomCard({ room, onAssign, onEdit, onDelete, canEdit, canDelete }) {
  const status = roomStatus(room);
  const available = status === "Available";
  return (
    <Card className="group min-w-0 overflow-hidden motion-safe:transition-shadow hover:shadow-lg">
      {room.images?.[0] && (
        <img src={room.images[0]} alt="" className="h-36 w-full object-cover" />
      )}
      <Box className="flex grow flex-col gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold wrap-anywhere text-gray-800 dark:text-dark-100">
              Room {room.roomNumber}
            </h3>
            <p className="text-xs text-gray-500 dark:text-dark-300">
              {[room.roomType, room.floorNumber != null && `Floor ${room.floorNumber}`].filter(Boolean).join(" / ")}
            </p>
          </div>
          <Badge color={available ? "success" : status === "Check beds" ? "warning" : "neutral"}>
            {status}
          </Badge>
        </div>
        {room.price != null && (
          <p className="font-semibold text-gray-800 dark:text-dark-100">
            &#8377;{room.price.toLocaleString("en-IN")} <span className="text-xs font-normal">per bed / month</span>
          </p>
        )}
        {/* Description */}
        {room.description && (
          <p className="mb-3 line-clamp-2 text-sm text-gray-600 dark:text-dark-300">
            {room.description}
          </p>
        )}

        {room.assignedNumbersOutsideCapacity?.length ? (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            {room.assignedNumbersOutsideCapacity.map((n) => "B" + n).join(", ")} exceeds
            the room capacity of {room.capacity}. Reassign the student in Users or correct the bed count.
          </p>
        ) : <BedMap
          capacity={room.capacity}
          onSelect={available && onAssign ? (bed) => onAssign({ room, bed }) : undefined}
          occupied={room.occupiedBedNumbers ?? (room.occupiedBeds ? null : [])}
        />}
        {room.occupiedBeds > 0 && !room.occupiedBedNumbers && (
          <p className="text-xs">{room.occupiedBeds} of {room.capacity} beds occupied</p>
        )}
        {/* Amenities */}
        {room.amenities && room.amenities.length > 0 && (
          <Box className="mb-3 flex flex-wrap gap-1">
            {room.amenities.slice(0, 3).map((amenity, index) => (
              <Tag
                key={index}
                variant="soft"
                color="info"
                className="text-xs"
              >
                {amenity}
              </Tag>
            ))}
            {room.amenities.length > 3 && (
              <Tag variant="soft" color="neutral" className="text-xs">
                +{room.amenities.length - 3} more
              </Tag>
            )}
          </Box>
        )}

        {/* Actions */}
        {(canEdit || canDelete) && (
          <Box className="mt-auto flex items-center gap-2 border-t border-gray-200 pt-3 dark:border-dark-600">
            {canEdit && (
              <Button
                variant="outlined"
                size="sm"
                onClick={() => onEdit(room)}
                className="flex-1"
              >
                <PencilIcon className="size-4" />
                <span>Edit room</span>
              </Button>
            )}
            {canDelete && !room.occupiedBeds && (
              <Button
                variant="outlined"
                color="error"
                size="sm"
                onClick={() => onDelete(room)}
                className="flex-1"
              >
                <TrashIcon className="size-4" />
                <span>Archive</span>
              </Button>
            )}
          </Box>
        )}
      </Box>
    </Card>
  );
}

RoomCard.propTypes = {
  room: PropTypes.object.isRequired,
  onAssign: PropTypes.func,
  onEdit: PropTypes.func,
  onDelete: PropTypes.func,
  canEdit: PropTypes.bool,
  canDelete: PropTypes.bool,
};

