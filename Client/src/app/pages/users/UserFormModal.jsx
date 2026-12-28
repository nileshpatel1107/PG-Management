import StudentRegistration from "./StudentRegistration";
import { useList } from "hooks/useResource";
import { Loading, LoadError } from "components/shared/Loading";
import { BedMapSkeleton } from "../rooms/RoomSkeletons";
import { BedMap } from "../rooms/BedMap";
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
import { useState, Fragment, useRef, useCallback, useMemo } from "react";

// Local Imports
import { Button, Input, Select, Checkbox, GhostSpinner, Skeleton, Textarea } from "components/ui";
import { userApi, roleApi, pgApi, roomApi } from "server/api";
import { useAuthContext } from "app/contexts/auth/context";

// ----------------------------------------------------------------------

const schema = Yup.object().shape({
  email: Yup.string()
    .email("Invalid email address")
    .required("Email is required"),
  password: Yup.string()
    .when("$isEdit", {
      is: false,
      then: (schema) =>
        schema
          .required("Password is required")
          .min(6, "Password must be at least 6 characters"),
      otherwise: (schema) => schema.notRequired(),
    }),
  roleValue: Yup.number()
    .required("Role is required")
    .min(1, "Please select a role")
    .max(4, "Invalid role selected"),
  isActive: Yup.boolean(),
});

export default function UserFormModal({
  isOpen,
  onClose,
  onSubmit,
  user,
  assignment,
  initialRole = "",
}) {
  const { user: currentUser } = useAuthContext();
  const [loading, setLoading] = useState(false);
  const focusRef = useRef(null);
  const isEdit = !!user;

  const { data: roles, loading: loadingRoles, failed: rolesFailed, reload: retryRoles } = useList(isOpen ? roleApi.getAll : null);

  const roleOptions = useMemo(() => {
    const allowed = currentUser?.role === "SuperAdmin" ? [1, 2] : [3, 4];
    const options = roles.filter((role) => {
      const value = Number(role.role_value ?? role.roleValue);
      const active = role.is_active ?? role.isActive ?? true;
      return active && (allowed.includes(value) || (isEdit && role.name === user.role));
    }).map(role => {
      const value = Number(role.role_value ?? role.roleValue);
      return { value, label: value === 4 ? "Student" : (role.name || role.Name) };
    });
    return [{ value: "", label: "Select Role", disabled: true }, ...options];
  }, [roles, currentUser?.role, isEdit, user]);

  const form = useForm({
    resolver: yupResolver(schema),
    defaultValues: {
      email: user?.email || "",
      password: "",
      roleValue: assignment ? 4 : user?.roleValue || (user ? ["", "SuperAdmin", "PGAdmin", "Staff", "Tenant"].indexOf(user.role) : initialRole),
      isActive: user?.isActive ?? true,
      pgId: user?.pgId || "",
      fullName: user?.fullName ?? "",
      phone: user?.phone ?? "",
      dateOfBirth: user?.dateOfBirth?.slice(0, 10) ?? "",
      address: user?.address ?? "",
      monthlyRent: assignment?.room.price ?? user?.monthlyRent ?? "",
      roomNumber: assignment?.room.roomNumber ?? user?.roomNumber ?? "",
      bedNumber: assignment?.bed ?? user?.bedNumber ?? "",
      joinDate: user?.joinDate?.slice(0, 10) ?? "",
      documentType: user?.documentType ?? "",
      documentNumber: user?.documentNumber ?? "",
      documentUrl: user?.documentUrl ?? "",
      guardianName: user?.guardianName ?? "",
      guardianPhone: user?.guardianPhone ?? "",
      guardianRelation: user?.guardianRelation ?? "",
      emergencyContactName: user?.emergencyContactName ?? "",
      emergencyContactPhone: user?.emergencyContactPhone ?? "",
      emergencyContactRelation: user?.emergencyContactRelation ?? "",
      familyDetails: user?.familyDetails ?? "",
    },
    context: { isEdit },
  });

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = form;
  const selectedRole = watch("roleValue");
  const { data: pgs, loading: loadingPGs, failed: pgsFailed, reload: retryPGs } =
    useList(isOpen && Number(selectedRole) === 2 ? pgApi.getAll : null);
  const pgId = user?.pgId ?? currentUser?.pgId;
  const getRooms = useCallback(() => roomApi.getByPgId(pgId), [pgId]);
  const { data: availableRooms, loading: loadingRooms, failed: roomsFailed, reload: retryRooms } =
    useList(isOpen && Number(selectedRole) === 4 && pgId ? getRooms : null);
  const rooms = useMemo(() => availableRooms.map((room) => {
    if (room.roomNumber !== user?.roomNumber) return room;
    const own = Number(user.bedNumber?.replace(/^B/i, ""));
    // A single out-of-range assignment can be corrected without guessing any other bed.
    const canCorrect = room.occupiedBeds === 1 && room.assignedNumbersOutsideCapacity?.includes(own);
    if (!room.occupiedBedNumbers && !canCorrect) return room;
    const otherBeds = (room.occupiedBedNumbers ?? []).filter((n) => n !== own);
    return { ...room, occupiedBedNumbers: otherBeds, occupiedBeds: otherBeds.length };
  }), [availableRooms, user]);
  const roomNumber = watch("roomNumber");
  const selectedRoom = rooms.find((room) => room.roomNumber === roomNumber);
  const bedNumber = watch("bedNumber");
  const sameBed = isEdit && roomNumber === user.roomNumber && bedNumber === user.bedNumber;
  const needsBed = !sameBed && Number(selectedRole) === 4 && !!roomNumber &&
    (!bedNumber || !selectedRoom || selectedRoom.isAvailable === false ||
      Number(bedNumber.slice(1)) > selectedRoom.capacity ||
      (selectedRoom.occupiedBeds > 0 && (!selectedRoom.occupiedBedNumbers ||
        selectedRoom.occupiedBedNumbers.includes(Number(bedNumber.slice(1))))));

  const onboarding = !isEdit && Number(selectedRole) === 4;
  const formBlocked = loading || loadingRoles || loadingPGs || loadingRooms || pgsFailed || roomsFailed || needsBed;

  const handleFormSubmit = async (data) => {
    if (formBlocked) return;
    try {
      setLoading(true);
      
      // Convert roleValue to Role enum name
      // Role enum: SuperAdmin = 1, PGAdmin = 2, Staff = 3, Tenant = 4
      const roleValueMap = {
        1: "SuperAdmin",
        2: "PGAdmin",
        3: "Staff",
        4: "Tenant",
      };
      
      const roleValue = Number(data.roleValue);
      
      // Validate roleValue is not empty
      if (!roleValue || roleValue < 1 || roleValue > 4) {
        throw new Error("Please select a valid role");
      }
      
      const roleName = roleValueMap[roleValue];
      
      if (!roleName) {
        throw new Error(`Invalid role value: ${roleValue}`);
      }
      
      // ASP.NET Core can accept enum as string name (e.g., "PGAdmin")
      // Based on RegisterRequest which uses string, we'll send as string
      const userData = {
        email: data.email,
        role: roleName, // Send as enum name string (e.g., "PGAdmin", "Staff", "Tenant")
        isActive: data.isActive,
      };

      if (!isEdit && roleValue === 3) userData.fullName = data.fullName?.trim() || null;
      if (roleValue === 2) {
        if (!data.pgId) {
          throw new Error("Please select a PG for the PGAdmin");
        }
        userData.pgId = data.pgId;
      }

      if (needsBed) throw new Error("Choose an available bed.");
      if (roleValue === 4) {
        const student = {
          fullName: data.fullName?.trim() || null,
          phone: data.phone?.trim() || null,
          dateOfBirth: data.dateOfBirth || null,
          address: data.address?.trim() || null,
          monthlyRent: data.monthlyRent !== "" ? Number(data.monthlyRent) : null,
          roomNumber: data.roomNumber?.trim() || null,
          bedNumber: data.bedNumber?.trim() || null,
          joinDate: data.joinDate || null,
          documentType: data.documentType?.trim() || null,
          documentNumber: data.documentNumber?.trim() || null,
          documentUrl: data.documentUrl?.trim() || null,
          guardianName: data.guardianName?.trim() || null,
          guardianPhone: data.guardianPhone?.trim() || null,
          guardianRelation: data.guardianRelation?.trim() || null,
          emergencyContactName: data.emergencyContactName?.trim() || null,
          emergencyContactPhone: data.emergencyContactPhone?.trim() || null,
          emergencyContactRelation: data.emergencyContactRelation?.trim() || null,
          familyDetails: data.familyDetails?.trim() || null,
        };
        if (isEdit) userData.student = student;
        else Object.assign(userData, student);
      }

      if (!isEdit && data.password) {
        userData.password = data.password;
      }



      if (isEdit) {
        await userApi.update(user.id, userData);
      } else {
        await userApi.create(userData);
      }

      await onSubmit();
    } catch (error) {
      if (onboarding) throw error;
      
      // Show detailed validation errors if available
      let errorMessage = error?.response?.data?.message || error?.message || "Failed to save user";
      
      if (error?.response?.data?.errors) {
        const validationErrors = Object.entries(error.response.data.errors)
          .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(", ") : messages}`)
          .join("\n");
        errorMessage = `Validation errors:\n${validationErrors}`;
      }
      
      alert(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (loading) return; // Prevent closing during save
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

  if (onboarding && !loadingRoles && !rolesFailed && roleOptions.some(r => r.value === 4)) {
    return (
      <StudentRegistration
        form={form}
        rooms={rooms}
        roomState={{ loadingRooms, roomsFailed, retryRooms, needsBed }}
        saving={loading}
        onClose={handleClose}
        onRegister={handleFormSubmit}
      />
    );
  }

  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog
        as="div"
        className="fixed inset-0 z-100 flex flex-col items-center justify-center overflow-hidden px-4 py-6 sm:px-5"
        initialFocus={focusRef}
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
          <DialogPanel className="scrollbar-sm relative flex w-full max-w-3xl flex-col overflow-y-auto rounded-lg bg-white px-4 py-6 transition-opacity duration-300 dark:bg-dark-700 sm:px-5">
            <div className="flex items-center justify-between border-b border-gray-200 pb-4 dark:border-dark-600">
              <DialogTitle
                as="h3"
                className="text-lg font-semibold text-gray-800 dark:text-dark-100"
              >
                {isEdit ? "Edit User" : "Create User"}
              </DialogTitle>
              <Button
                variant="flat"
                isIcon
                onClick={handleClose}
                disabled={loading}
                aria-label="Close user form" className="size-9 rounded-full"
              >
                <XMarkIcon className="size-4.5" />
              </Button>
            </div>

            {loadingRoles ? (
              <Loading label="Loading user form" className="mt-6 space-y-4">
                {[1, 2, 3].map((id) => (
                  <div key={id} className="space-y-2">
                    <Skeleton className="h-3 w-24 rounded" />
                    <Skeleton className="h-10 w-full rounded-lg" />
                  </div>
                ))}
                <Skeleton className="h-5 w-28 rounded" />
                <Skeleton className="ms-auto h-10 w-40 rounded-lg" />
              </Loading>
            ) : rolesFailed || roleOptions.length === 1 || onboarding ? (
              <LoadError subject="account roles" retry={retryRoles} />
            ) : (
              <form
                onSubmit={handleSubmit(handleFormSubmit)}
                className="mt-6 space-y-4"
              >
                {!isEdit && Number(selectedRole) === 3 && (
                  <Input label="Staff name" placeholder="Name for payslips" maxLength={100} {...register("fullName")} disabled={loading} />
                )}
                <Input
                  label="Email"
                  type="email"
                  placeholder="Enter email"
                  {...register("email")}
                  error={errors?.email?.message}
                  disabled={loading}
                />

                {!isEdit && (
                  <Input
                    label="Password"
                    type="password"
                    placeholder="Enter password"
                    {...register("password")}
                    error={errors?.password?.message}
                    disabled={loading}
                  />
                )}

                <Select
                  label="Role"
                  data={roleOptions}
                  value={watch("roleValue") ?? ""}
                  onChange={(event) => setValue("roleValue", Number(event.target.value))}
                  error={errors?.roleValue?.message}
                  disabled={
                    !!assignment || isEdit || loading || loadingRoles
                  }
                />

                {Number(watch("roleValue")) === 2 && (
                  pgsFailed ? <LoadError subject="properties" retry={retryPGs} /> :
                  <Select
                    label="Assigned PG"
                    data={[
                      { value: "", label: loadingPGs ? "Loading PGs..." : "Select PG", disabled: true },
                      ...pgs.map((pg) => ({ value: pg.id, label: pg.name })),
                    ]}
                    value={watch("pgId") ?? ""}
                    onChange={(event) => setValue("pgId", event.target.value)}
                    disabled={loading || loadingPGs}
                  />
                )}

                {Number(watch("roleValue")) === 4 && (
                  <div className="space-y-5 border-t border-gray-200 pt-5 dark:border-dark-600">
                    <div>
                      <h4 className="font-medium text-gray-800 dark:text-dark-100">Student Details</h4>
                      <p className="text-xs text-gray-500 dark:text-dark-300">Account, contact, and personal information</p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Input label="Full Name" placeholder="Student full name" {...register("fullName")} disabled={loading} />
                      <Input label="Phone" placeholder="Student phone number" {...register("phone")} disabled={loading} />
                      <Input label="Date of Birth" type="date" {...register("dateOfBirth")} disabled={loading} />
                      <Input label="Joining Date" type="date" {...register("joinDate")} disabled={loading} />
                      <div className="md:col-span-2">
                        <Textarea label="Current Address" placeholder="Student address" rows={2} {...register("address")} disabled={loading} />
                      </div>
                    </div>

                    <div className="space-y-3">
                        <h4 className="font-medium text-gray-800 dark:text-dark-100">Room and bed</h4>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Select
                            label="Room"
                            data={[
                              { value: "", label: loadingRooms ? "Loading rooms..." : "No room assigned" },
                              ...rooms.map((room) => {
                                const free = room.capacity - room.occupiedBeds;
                                const unknown = room.occupiedBeds > 0 && !room.occupiedBedNumbers;
                                const status = room.isAvailable === false ? "Unavailable" : free <= 0 ? "Full" : unknown ? "Check assignments" : `${free} free`;
                                return { value: room.roomNumber, label: `Room ${room.roomNumber} - ${status}`, disabled: free <= 0 || unknown || room.isAvailable === false };
                              }),
                            ]}
                            value={roomNumber ?? ""}
                            onChange={(event) => {
                              setValue("roomNumber", event.target.value);
                              setValue("bedNumber", "");
                            }}
                            disabled={loading || loadingRooms || roomsFailed}
                          />
                          <Input label="Monthly rent (INR)" type="number" min="0" step="0.01" placeholder="Amount" {...register("monthlyRent")} disabled={loading} />
                        </div>
                        {loadingRooms && (
                          <Loading label="Checking available beds"><BedMapSkeleton /></Loading>
                        )}
                        {roomsFailed && <LoadError subject="rooms and beds" retry={retryRooms} />}
                        {selectedRoom?.assignedNumbersOutsideCapacity?.length > 0 && sameBed && (
                          <p className="text-sm text-amber-700 dark:text-amber-300">
                            Bed {bedNumber} is outside this room. Select a valid bed to correct the assignment.
                          </p>
                        )}
                        {selectedRoom && (
                          <BedMap
                            key={selectedRoom.id}
                            capacity={selectedRoom.capacity}
                            occupied={selectedRoom.occupiedBedNumbers ?? (selectedRoom.occupiedBeds ? null : [])}
                            selected={needsBed || (selectedRoom.assignedNumbersOutsideCapacity && sameBed) ? "" : bedNumber}
                            onSelect={(name) => setValue("bedNumber", name)}
                            disabled={loading}
                          />
                        )}
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-800 dark:text-dark-100">Identity Document</h4>
                    </div>
                    <div className="grid gap-4 md:grid-cols-3">
                      <Input label="Document Type" placeholder="Aadhaar, PAN, Passport..." {...register("documentType")} disabled={loading} />
                      <Input label="Document Number" placeholder="Document number" {...register("documentNumber")} disabled={loading} />
                      <Input label="Document/Link" placeholder="URL or reference" {...register("documentUrl")} disabled={loading} />
                    </div>

                    <div>
                      <h4 className="font-medium text-gray-800 dark:text-dark-100">Family and Emergency</h4>
                    </div>
                    <div className="grid gap-4 md:grid-cols-3">
                      <Input label="Guardian Name" placeholder="Guardian name" {...register("guardianName")} disabled={loading} />
                      <Input label="Guardian Phone" placeholder="Guardian phone" {...register("guardianPhone")} disabled={loading} />
                      <Input label="Relation" placeholder="Father, Mother..." {...register("guardianRelation")} disabled={loading} />
                      <Input label="Emergency Contact" placeholder="Contact name" {...register("emergencyContactName")} disabled={loading} />
                      <Input label="Emergency Phone" placeholder="Phone number" {...register("emergencyContactPhone")} disabled={loading} />
                      <Input label="Emergency Relation" placeholder="Relation" {...register("emergencyContactRelation")} disabled={loading} />
                      <div className="md:col-span-3">
                        <Textarea label="Family Details" placeholder="Family, occupation, and other notes" rows={3} {...register("familyDetails")} disabled={loading} />
                      </div>
                    </div>
                  </div>
                )}

                <Checkbox
                  label="Active"
                  type="checkbox"
                  {...register("isActive")}
                  disabled={loading}
                  defaultChecked={user?.isActive ?? true}
                />

                <div className="flex justify-end space-x-3 border-t border-gray-200 pt-4 dark:border-dark-600">
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={handleClose}
                    disabled={loading}
                    className="min-w-[7rem]"
                  >
                    Cancel
                  </Button>
                  <Button
                    ref={focusRef}
                    type="submit"
                    aria-busy={loading}
                    color="primary"
                    disabled={formBlocked}
                    className="min-w-[7rem] space-x-2"
                  >
                    {loading && (
                      <GhostSpinner variant="soft" className="size-4 border-2" />
                    )}
                    <span>{loading ? "Saving..." : isEdit ? "Update" : "Create"}</span>
                  </Button>
                </div>
              </form>
            )}
          </DialogPanel>
        </TransitionChild>
      </Dialog>
    </Transition>
  );
}
