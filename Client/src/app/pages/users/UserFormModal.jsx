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
import { useState, Fragment, useRef, useEffect, useMemo } from "react";

// Local Imports
import { Button, Input, Select, Checkbox, GhostSpinner, Textarea } from "components/ui";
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
}) {
  const { user: currentUser } = useAuthContext();
  const [loading, setLoading] = useState(false);
  const [roles, setRoles] = useState([]);
  const [loadingRoles, setLoadingRoles] = useState(true);
  const [pgs, setPGs] = useState([]);
  const [loadingPGs, setLoadingPGs] = useState(true);
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const focusRef = useRef(null);
  const isEdit = !!user;

  // Fetch roles from API
  useEffect(() => {
    const fetchRoles = async () => {
      try {
        setLoadingRoles(true);
        const response = await roleApi.getAll();
        // Handle ApiResponse structure: { success, message, data: [...] }
        // or direct array response
        let rolesList = [];
        if (Array.isArray(response)) {
          rolesList = response;
        } else if (response?.data && Array.isArray(response.data)) {
          rolesList = response.data;
        } else if (response?.data?.data && Array.isArray(response.data.data)) {
          rolesList = response.data.data;
        }
        
        console.log("API Response:", response);
        console.log("Fetched roles list:", rolesList);
        console.log("Current user:", currentUser);
        
        // Filter roles based on current user role
        // Role values: SuperAdmin = 1, PGAdmin = 2, Staff = 3, Tenant = 4
        let filteredRoles = [];
        
        const userRole = currentUser?.role;
        const userRoleValue = currentUser?.roleValue;
        
        console.log("User role check:", { userRole, userRoleValue, typeOfRole: typeof userRole });
        
        // Check if user is SuperAdmin (roleValue 1 or role "SuperAdmin")
        // Handle both numeric and string values
        const isSuperAdmin = 
          userRole === "SuperAdmin" || 
          userRole === 1 || 
          userRole === "1" ||
          userRoleValue === 1 || 
          userRoleValue === "1";
        
        // Check if user is PGAdmin (roleValue 2 or role "PGAdmin")
        // Handle both numeric and string values
        const isPGAdmin = 
          userRole === "PGAdmin" || 
          userRole === "PG Admin" ||
          userRole === 2 ||
          userRole === "2" ||
          userRoleValue === 2 || 
          userRoleValue === "2";
        
        console.log("Role checks:", { isSuperAdmin, isPGAdmin });
        
        if (isSuperAdmin) {
          // SuperAdmin can create other SuperAdmins and PGAdmins.
          filteredRoles = rolesList.filter(role => {
            // Database uses snake_case: role_value, is_active
            const roleValue = role.role_value || role.roleValue;
            const isActive = role.is_active !== undefined ? role.is_active : (role.isActive !== undefined ? role.isActive : true);
            return isActive && (roleValue === 1 || roleValue === 2);
          });
        } else if (isPGAdmin) {
          // PGAdmin (2) can create: Staff (3), Tenant (4)
          filteredRoles = rolesList.filter(role => {
            // Database uses snake_case: role_value, is_active
            const roleValue = role.role_value || role.roleValue;
            const isActive = role.is_active !== undefined ? role.is_active : (role.isActive !== undefined ? role.isActive : true);
            return isActive && (roleValue === 3 || roleValue === 4); // Staff and Tenant
          });
        } else {
          filteredRoles = [];
        }
        
        console.log("Filtered roles:", filteredRoles);
        setRoles(filteredRoles);
      } catch (error) {
        console.error("Failed to fetch roles:", error);
        console.error("Error details:", error.response || error.message);
        setRoles([]);
      } finally {
        setLoadingRoles(false);
      }
    };

    if (isOpen) {
      fetchRoles();
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    const fetchPGs = async () => {
      if (!isOpen) return;
      try {
        setLoadingPGs(true);
        const response = await pgApi.getAll();
        const data = response?.data || response;
        setPGs(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch PGs:", error);
        setPGs([]);
      } finally {
        setLoadingPGs(false);
      }
    };

    fetchPGs();
  }, [isOpen]);

  // Map roles to dropdown options: value = role_value, label = name
  // Memoize to prevent infinite loops
  // Add a default "Select" option at the beginning
  const roleOptions = useMemo(() => {
    const options = roles.map(role => {
      const roleValue = role.role_value || role.roleValue;
      return {
        value: roleValue,
        label: roleValue === 4 ? "Student" : (role.name || role.Name),
      };
    });
    
    // Add default "Select Role" option at the beginning (disabled, empty value)
    return [
      { value: "", label: "Select Role", disabled: true },
      ...options
    ];
  }, [roles]);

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
      email: user?.email || "",
      password: "",
      roleValue: assignment ? 4 : user?.roleValue || user?.role || "",
      isActive: user?.isActive ?? true,
      pgId: user?.pgId || "",
      fullName: "",
      phone: "",
      dateOfBirth: "",
      address: "",
      monthlyRent: assignment?.room.price ?? "",
      roomNumber: assignment?.room.roomNumber ?? "",
      bedNumber: assignment?.bed ?? "",
      joinDate: "",
      documentType: "",
      documentNumber: "",
      documentUrl: "",
      guardianName: "",
      guardianPhone: "",
      guardianRelation: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      familyDetails: "",
    },
    context: { isEdit },
  });

  const selectedRole = watch("roleValue");
  const roomNumber = watch("roomNumber");
  const selectedRoom = rooms.find((room) => room.roomNumber === roomNumber);
  const bedNumber = watch("bedNumber");
  const needsBed = !isEdit && Number(selectedRole) === 4 && !!roomNumber &&
    (!bedNumber || !selectedRoom || selectedRoom.isAvailable === false ||
      Number(bedNumber.slice(1)) > selectedRoom.capacity ||
      (selectedRoom.occupiedBeds > 0 && (!selectedRoom.occupiedBedNumbers ||
        selectedRoom.occupiedBedNumbers.includes(Number(bedNumber.slice(1))))));

  useEffect(() => {
    const fetchRooms = async () => {
      const pgId = currentUser?.pgId;
      if (!isOpen || Number(selectedRole) !== 4 || !pgId) {
        setRooms([]);
        return;
      }
      try {
        setLoadingRooms(true);
        const response = await roomApi.getByPgId(pgId);
        const data = response?.data || response;
        setRooms(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch rooms:", error);
        setRooms([]);
      } finally {
        setLoadingRooms(false);
      }
    };

    fetchRooms();
  }, [isOpen, currentUser?.pgId, selectedRole, watch]);

  // Update form when roles are loaded (only for new users, not editing)
  // Don't auto-select a role - let user choose
  // useEffect removed - we want empty default

  const handleFormSubmit = async (data) => {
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

      if (roleValue === 2) {
        if (!data.pgId) {
          throw new Error("Please select a PG for the PGAdmin");
        }
        userData.pgId = data.pgId;
      }

      if (needsBed) throw new Error("Choose an available bed.");
      if (roleValue === 4) {
        Object.assign(userData, {
          fullName: data.fullName?.trim() || null,
          phone: data.phone?.trim() || null,
          dateOfBirth: data.dateOfBirth || null,
          address: data.address?.trim() || null,
          monthlyRent: data.monthlyRent ? Number(data.monthlyRent) : null,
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
        });
      }

      if (!isEdit && data.password) {
        userData.password = data.password;
      }



      if (isEdit) {
        await userApi.update(user.id, userData);
      } else {
        await userApi.create(userData);
      }

      onSubmit();
      reset();
    } catch (error) {
      console.error("Failed to save user:", error);
      console.error("Error response:", error?.response?.data);
      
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
                {assignment ? "Add student" : isEdit ? "Edit User" : "Create User"}
              </DialogTitle>
              <Button
                variant="flat"
                isIcon
                onClick={handleClose}
                disabled={loading}
                className="size-6 rounded-full"
              >
                <XMarkIcon className="size-4.5" />
              </Button>
            </div>

            {loadingRoles ? (
              <div className="flex items-center justify-center py-8">
                <GhostSpinner variant="soft" className="size-6 border-2" />
              </div>
            ) : (
              <form
                onSubmit={handleSubmit(handleFormSubmit)}
                className="mt-6 space-y-4"
              >
                {assignment && roomNumber && (
                  <p role="status" className="rounded-lg bg-primary-50 p-3 font-medium text-primary-700 dark:bg-primary-500/15 dark:text-primary-300">
                    Room {roomNumber} / {loadingRooms ? "Checking beds..." : needsBed ? "Choose an available bed below" : `Bed ${bedNumber}`}
                  </p>
                )}
                <Input
                  label="Email"
                  type="email"
                  placeholder="Enter email"
                  {...register("email")}
                  error={errors?.email?.message}
                  disabled={isEdit || loading}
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
                    !!assignment || (isEdit && currentUser?.role !== "SuperAdmin") || loading || loadingRoles
                  }
                />

                {Number(watch("roleValue")) === 2 && (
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

                    {!isEdit && (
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
                            disabled={loading || loadingRooms}
                          />
                          <Input label="Monthly rent (INR)" type="number" placeholder="Amount" {...register("monthlyRent")} disabled={loading} />
                        </div>
                        {selectedRoom && (
                          <BedMap
                            key={selectedRoom.id}
                            capacity={selectedRoom.capacity}
                            occupied={selectedRoom.occupiedBedNumbers ?? (selectedRoom.occupiedBeds ? null : [])}
                            selected={needsBed ? "" : bedNumber}
                            onSelect={(name) => setValue("bedNumber", name)}
                            disabled={loading}
                          />
                        )}
                      </div>
                    )}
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
                    color="primary"
                    disabled={loading || loadingRoles || roleOptions.length === 0 || needsBed}
                    className="min-w-[7rem] space-x-2"
                  >
                    {loading && (
                      <GhostSpinner variant="soft" className="size-4 border-2" />
                    )}
                    <span>{isEdit ? "Update" : "Create"}</span>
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
