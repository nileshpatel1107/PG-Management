import { BedMap } from "./BedMap";
// Import Dependencies
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as Yup from "yup";
import {
  Dialog,
  DialogPanel,
  DialogTitle,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useState, Fragment } from "react";

// Local Imports
import { Button, Input, GhostSpinner, Textarea, Select } from "components/ui";
import { roomApi } from "server/api";

// ----------------------------------------------------------------------

const schema = Yup.object().shape({
  roomNumber: Yup.string().required("Room number is required"),
  capacity: Yup.number()
    .required("Capacity is required")
    .min(1, "Capacity must be at least 1")
    .integer("Capacity must be a whole number"),
  floorNumber: Yup.number()
    .transform((value, originalValue) => originalValue === "" ? undefined : value)
    .nullable()
    .min(0, "Floor number must be 0 or greater")
    .integer("Floor number must be a whole number"),
  roomType: Yup.string(),
  price: Yup.number()
    .transform((value, originalValue) => originalValue === "" ? undefined : value)
    .nullable()
    .min(0, "Price must be 0 or greater"),
  description: Yup.string(),
});

export default function RoomFormModal({
  isOpen,
  onClose,
  onSubmit,
  room,
  pgId,
}) {
  const [loading, setLoading] = useState(false);

  const isEdit = !!room;

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
    setValue,
  } = useForm({
    resolver: yupResolver(schema),
    defaultValues: {
      roomNumber: room?.roomNumber || "",
      capacity: room?.capacity || 1,
      floorNumber: room?.floorNumber ?? "",
      roomType: room?.roomType || "Standard",
      price: room?.price ?? "",
      description: room?.description || "",
    },
  });

  const capacity = Number(watch("capacity"));
  const occupied = room?.occupiedBedNumbers ?? (room?.occupiedBeds ? null : []);
  const minimum = occupied ? Math.max(1, ...occupied) : room.capacity;
  const changeBeds = (delta) => setValue("capacity", Math.max(minimum, capacity + delta), { shouldValidate: true });

  const roomTypeOptions = [
    { value: "Standard", label: "Standard" },
    { value: "Deluxe", label: "Deluxe" },
    { value: "Premium", label: "Premium" },
    { value: "Suite", label: "Suite" },
  ];

  const handleFormSubmit = async (data) => {
    try {
      setLoading(true);

      // Validate required fields
      if (!pgId) {
        alert("Please select a PG first");
        setLoading(false);
        return;
      }

      if (!data.roomNumber || !data.capacity) {
        alert("Room number and capacity are required");
        setLoading(false);
        return;
      }

      const roomData = {
        pgId: pgId,
        roomNumber: data.roomNumber.trim(),
        capacity: Number(data.capacity),
        floorNumber: data.floorNumber ?? null,
        roomType: data.roomType || "Standard",
        price: data.price ?? null,
        description: data.description?.trim() || "",
        clearPrice: isEdit && data.price == null,
        clearFloor: isEdit && data.floorNumber == null,
        amenities: null, // Can be added later
        images: null, // Can be added later
      };


      if (isEdit) {
        await roomApi.update(room.id, roomData);
      } else {
        await roomApi.create(roomData);
      }

      await onSubmit();
    } catch (error) {
      console.error("Failed to save room:", error);
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to save room";
      alert(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (loading) return;
    reset();
    onClose();
  };

  const dialogProps = loading
    ? {
        onClose: () => {},
        static: true,
      }
    : {
        onClose: handleClose,
      };

  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog
        as="div"
        className="fixed inset-0 z-100 flex flex-col items-center justify-center overflow-hidden px-2 py-3 sm:px-5"
        {...dialogProps}
      >
        <TransitionChild
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="absolute inset-0 bg-gray-900/50 transition-opacity dark:bg-black/40" />
        </TransitionChild>

        <TransitionChild
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0 scale-95"
          enterTo="opacity-100 scale-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100 scale-100"
          leaveTo="opacity-0 scale-95"
        >
          <DialogPanel className="scrollbar-sm relative flex w-full max-w-xl flex-col overflow-y-auto rounded-lg bg-white px-4 py-6 transition duration-300 motion-reduce:transition-none dark:bg-dark-700 sm:px-5">
            <div className="flex items-center justify-between border-b border-gray-200 pb-4 dark:border-dark-600">
              <DialogTitle
                as="h3"
                className="text-lg font-semibold text-gray-800 dark:text-dark-100"
              >
                {isEdit ? "Edit room" : "Add room"}
              </DialogTitle>
              <Button
                variant="flat"
                isIcon
                onClick={handleClose}
                disabled={loading}
                aria-label="Close room form" className="size-9 rounded-full"
              >
                <XMarkIcon className="size-4.5" />
              </Button>
            </div>

            <form
              onSubmit={handleSubmit(handleFormSubmit)}
              className="mt-6 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                <Input
                  label="Room number" readOnly={!!room?.occupiedBeds}
                  placeholder="e.g., 101, A-12"
                  {...register("roomNumber")}
                  error={errors?.roomNumber?.message}
                  disabled={loading}
                />

                <div className="flex items-end gap-1">
                  <button type="button" aria-label="Remove a bed" className="size-10 shrink-0 rounded-lg bg-gray-100 px-2 text-lg disabled:opacity-40 dark:bg-dark-500" disabled={loading || capacity <= minimum} onClick={() => changeBeds(-1)}>&minus;</button>
                  <div className="min-w-0 flex-1">
                    <Input label="Number of beds" type="number" min={minimum} inputMode="numeric"
                      {...register("capacity")} disabled={loading} />
                  </div>
                  <button type="button" aria-label="Add a bed" className="size-10 shrink-0 rounded-lg bg-primary-600 px-2 text-lg text-white" disabled={loading} onClick={() => changeBeds(1)}>+</button>
                </div>
              </div>
              {errors.capacity && <p role="alert" className="text-sm text-error-600">{errors.capacity.message}</p>}
              {room?.occupiedBeds > 0 && (
                <p className="text-xs">The room number and occupied beds are locked until students move out.</p>
              )}
              {capacity >= minimum && <BedMap capacity={capacity} occupied={occupied} />}

              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                <Input
                  label="Floor"
                  type="number"
                  placeholder="e.g., 1, 2, 3"
                  {...register("floorNumber")}
                  error={errors?.floorNumber?.message}
                  disabled={loading}
                />

                <Select
                  label="Room type"
                  data={roomTypeOptions}
                  value={watch("roomType")}
                  onChange={(e) => setValue("roomType", e.target.value)}
                  disabled={loading}
                />
              </div>

              <Input
                label="Monthly rent per bed (INR)"
                type="number"
                placeholder="Enter monthly rent"
                {...register("price")}
                error={errors?.price?.message}
                disabled={loading}
              />

              <Textarea
                label="Description"
                placeholder="Add details such as a balcony or attached bath"
                rows={2}
                {...register("description")}
                error={errors?.description?.message}
                disabled={loading}
              />

              <div className="flex justify-end space-x-3 border-t border-gray-200 pt-4 dark:border-dark-600">
                <Button
                  type="button"
                  variant="outlined"
                  onClick={handleClose}
                  disabled={loading}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button

                  type="submit"
                  aria-busy={loading}
                  color="primary"
                  disabled={loading}
                  className="flex-1 space-x-2"
                >
                  {loading && (
                    <GhostSpinner variant="soft" className="size-4 border-2" />
                  )}
                  <span>{loading ? "Saving..." : isEdit ? "Save changes" : "Add room"}</span>
                </Button>
              </div>
            </form>
          </DialogPanel>
        </TransitionChild>
      </Dialog>
    </Transition>
  );
}







