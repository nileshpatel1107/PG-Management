import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import {
  ArrowRightIcon,
  CheckIcon,
  XMarkIcon,
  AcademicCapIcon,
} from "@heroicons/react/24/outline";
import PropTypes from "prop-types";
import { toast } from "sonner";
import { string } from "yup";
import {
  Button,
  Checkbox,
  GhostSpinner,
  Input,
  Select,
  Textarea,
} from "components/ui";
import { Loading, LoadError } from "components/shared/Loading";
import { BedMap } from "../rooms/BedMap";
import { BedMapSkeleton } from "../rooms/RoomSkeletons";
import { money, labelDate } from "../rent/format";

const steps = ["Profile", "Stay", "Contacts", "Review"];
const titles = [
  "Student profile",
  "Room and rent",
  "Contacts and documents",
  "Review registration",
];
const grid = "grid gap-4 sm:grid-cols-2";
const hint = "text-xs text-gray-500 dark:text-dark-300";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

function validate(step, v, needsBed) {
  const errors = {};
  if (step === 0) {
    if (!v.fullName.trim()) errors.fullName = "Enter the student's name.";
    if (!string().email().required().isValidSync(v.email.trim()))
      errors.email = "Enter a valid email address.";
    if (!v.password.trim() || v.password.length < 6)
      errors.password = "Use at least 6 characters.";
    if (v.dateOfBirth && v.dateOfBirth >= today())
      errors.dateOfBirth = "Choose a birth date before today.";
  }
  if (step === 1) {
    if (v.joinDate && v.dateOfBirth && v.joinDate <= v.dateOfBirth)
      errors.joinDate = "Move-in must be after the birth date.";
    if (
      v.monthlyRent !== "" &&
      !/^\d{1,8}(\.\d{1,2})?$/.test(String(v.monthlyRent))
    )
      errors.monthlyRent =
        "Enter 0 to 99,999,999.99 with up to two decimal places.";
    if (needsBed)
      errors.bedNumber = "Choose a free bed or leave the room unassigned.";
  }
  for (const key of step === 0
    ? ["phone"]
    : step === 2
      ? ["guardianPhone", "emergencyContactPhone"]
      : []) {
    const phone = v[key].trim();
    if (phone && !/^\+?\d{7,15}$/.test(phone.replace(/[ ().-]/g, "")))
      errors[key] = "Use 7 to 15 digits with an optional country code.";
  }
  return errors;
}

export default function StudentRegistration({
  form,
  rooms,
  roomState,
  saving,
  onClose,
  onRegister,
}) {
  const { watch, setValue } = form;
  const v = watch();
  const { loadingRooms, roomsFailed, retryRooms, needsBed } = roomState;
  const room = rooms.find((r) => r.roomNumber === v.roomNumber);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [discard, setDiscard] = useState(false);
  const edited = useRef(false);
  const busy = useRef(false);
  const content = useRef(null);
  useEffect(() => {
    content.current.scrollTop = 0;
    content.current.focus({ preventScroll: true });
  }, [step, discard]);
  const go = (i) => {
    setErrors({});
    setNotice("");
    setStep(i);
  };
  const close = () => {
    if (saving) return;
    if (discard) setDiscard(false);
    else if (edited.current) setDiscard(true);
    else onClose();
  };
  const change = (key, value) => {
    edited.current = true;
    setValue(key, value);
    setErrors((old) => ({ ...old, [key]: undefined }));
    setNotice("");
  };
  const field = (key, label, props = {}) => {
    const Control = props.rows ? Textarea : Input;
    return (
      <Control
        label={label}
        name={key}
        value={v[key]}
        error={errors[key]}
        onChange={(e) => change(key, e.target.value)}
        {...props}
      />
    );
  };
  const selectRoom = (number) => {
    const next = rooms.find((r) => r.roomNumber === number);
    if (v.monthlyRent === "" || String(v.monthlyRent) === String(room?.price))
      change("monthlyRent", next?.price ?? "");
    change("roomNumber", number);
    change("bedNumber", "");
  };
  const pending = loadingRooms || roomsFailed;
  const submit = async (e) => {
    e.preventDefault();
    if (busy.current || discard) return;
    for (let i = 0; i <= Math.min(step, 2); i++) {
      const issues = validate(i, v, needsBed);
      if (Object.keys(issues).length) {
        go(i);
        setErrors(issues);
        requestAnimationFrame(() =>
          content.current
            ?.querySelector('[name="' + Object.keys(issues)[0] + '"]')
            ?.focus(),
        );
        return;
      }
    }
    if (step < 3) {
      go(step + 1);
      return;
    }
    if (pending) {
      go(1);
      return;
    }
    busy.current = true;
    try {
      await onRegister({ ...v, email: v.email.trim() });
      toast.success(v.fullName.trim() + " registered successfully.");
    } catch (error) {
      const response = error.data ?? error.response?.data;
      const message =
        Object.values(response?.errors ?? {})
          .flat()
          .join(" ") ||
        response?.message ||
        error.message ||
        "Could not register the student. Check your details and try again.";
      if (/email/i.test(message)) go(0);
      else if (/bed|room/i.test(message)) {
        go(1);
        retryRooms();
      }
      setNotice(message);
    } finally {
      busy.current = false;
    }
  };

  return (
    <Dialog open onClose={close} className="relative z-100">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-gray-950/50 backdrop-blur-sm data-closed:opacity-0 motion-safe:transition"
      />
      <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-5">
        <DialogPanel
          transition
          className="dark:bg-dark-800 dark:text-dark-50 flex max-h-[96dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-gray-800 shadow-2xl data-closed:translate-y-4 data-closed:opacity-0 motion-safe:transition motion-safe:duration-200 sm:max-h-[90dvh] sm:rounded-3xl"
        >
          <header className="from-primary-50 dark:border-dark-600 dark:from-primary-500/15 dark:to-dark-800 shrink-0 border-b border-gray-100 bg-linear-to-br to-white px-5 py-4 sm:px-7 sm:py-5">
            <div className="flex items-center gap-3">
              <span className="bg-primary-600 grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-sm">
                <AcademicCapIcon className="size-6" />
              </span>
              <div className="grow">
                <DialogTitle className="text-base font-semibold sm:text-lg">
                  Register student
                </DialogTitle>
                <p className={hint}>
                  Step {step + 1} of 4{" "}
                  {v.roomNumber && (
                    <span className="break-all">
                      {" "}
                      &middot; Room {v.roomNumber}{" "}
                      {v.bedNumber && " / " + v.bedNumber}
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close registration"
                disabled={saving}
                onClick={close}
                className="dark:hover:bg-dark-600 grid size-9 shrink-0 place-items-center rounded-full hover:bg-gray-100"
              >
                <XMarkIcon className="size-5" />
              </button>
            </div>
            {!discard && (
              <ol className="mt-5 grid grid-cols-4 gap-2">
                {steps.map((name, i) => (
                  <li key={name} aria-current={i === step ? "step" : undefined}>
                    <div
                      className={
                        "h-1 rounded-full motion-safe:transition-colors " +
                        (i <= step
                          ? "bg-primary-500"
                          : "dark:bg-dark-500 bg-gray-200")
                      }
                    />
                    <span
                      className={
                        "mt-2 flex items-center gap-1 text-xs font-medium " +
                        (i <= step
                          ? "text-primary-700 dark:text-primary-300"
                          : hint)
                      }
                    >
                      {i < step && <CheckIcon className="size-3" />}
                      {name}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </header>
          <form noValidate onSubmit={submit} className="flex min-h-0 flex-col">
            <div
              ref={content}
              tabIndex={-1}
              className="scrollbar-sm min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5 outline-none sm:p-7"
            >
              {discard ? (
                <>
                  <h3 className="text-lg font-semibold">
                    Discard registration?
                  </h3>
                  <p>All details entered for this student will be lost.</p>
                </>
              ) : (
                <>
                  <h3 aria-live="polite" className="text-lg font-semibold">
                    {titles[step]}
                  </h3>
                  {notice && (
                    <p
                      role="alert"
                      className="rounded-xl bg-red-50 p-3 text-sm break-words text-red-800 dark:bg-red-500/10 dark:text-red-300"
                    >
                      {notice}
                    </p>
                  )}
                  <fieldset
                    key={step}
                    disabled={saving}
                    className="min-w-0 space-y-4"
                  >
                    {step === 0 && (
                      <>
                        <div className={grid}>
                          {field("fullName", "Full name *", {
                            autoFocus: true,
                            maxLength: 200,
                            placeholder: "Student's full name",
                          })}
                          {field("phone", "Phone", {
                            type: "tel",
                            maxLength: 30,
                            placeholder: "+91 98765 43210",
                          })}
                          {field("email", "Email *", {
                            type: "email",
                            autoComplete: "off",
                            maxLength: 255,
                            placeholder: "student@example.com",
                          })}
                          {field("password", "Password *", {
                            type: "password",
                            autoComplete: "new-password",
                            maxLength: 100,
                            placeholder: "At least 6 characters",
                          })}
                          {field("dateOfBirth", "Date of birth", {
                            type: "date",
                            max: today(),
                          })}
                          <div className="flex items-center sm:pt-5">
                            <Checkbox
                              label="Allow student sign-in"
                              checked={v.isActive}
                              onChange={(e) =>
                                change("isActive", e.target.checked)
                              }
                            />
                          </div>
                        </div>
                        {field("address", "Home address", {
                          rows: 2,
                          maxLength: 1000,
                          placeholder: "Street, city and postal code",
                        })}
                      </>
                    )}
                    {step === 1 && (
                      <>
                        <p className={hint}>
                          Choose a room to see available beds. You can assign a
                          room and set rent later.
                        </p>
                        <div className={grid}>
                          {field("joinDate", "Move-in date", {
                            type: "date",
                            description: "Defaults to today if left blank.",
                          })}
                          {field("monthlyRent", "Monthly rent (INR)", {
                            inputMode: "decimal",
                            placeholder: "Set later",
                            maxLength: 11,
                          })}
                        </div>
                        <Select
                          label="Room"
                          value={v.roomNumber}
                          disabled={pending}
                          onChange={(e) => selectRoom(e.target.value)}
                          data={[
                            { value: "", label: "Assign later" },
                            ...rooms.map((r) => {
                              const free = r.capacity - r.occupiedBeds;
                              const blocked =
                                r.isAvailable === false ||
                                !!r.assignedNumbersOutsideCapacity?.length ||
                                (r.occupiedBeds > 0 && !r.occupiedBedNumbers);
                              return {
                                value: r.roomNumber,
                                label:
                                  "Room " +
                                  r.roomNumber +
                                  " - " +
                                  (blocked
                                    ? "Unavailable"
                                    : free <= 0
                                      ? "Full"
                                      : free + " free"),
                                disabled: blocked || free <= 0,
                              };
                            }),
                          ]}
                        />
                        {loadingRooms ? (
                          <Loading label="Checking available beds">
                            <BedMapSkeleton />
                          </Loading>
                        ) : roomsFailed ? (
                          <LoadError
                            subject="rooms and beds"
                            retry={retryRooms}
                          />
                        ) : (
                          room && (
                            <BedMap
                              key={room.id}
                              capacity={room.capacity}
                              occupied={
                                room.occupiedBedNumbers ??
                                (room.occupiedBeds ? null : [])
                              }
                              selected={needsBed ? "" : v.bedNumber}
                              onSelect={(n) => change("bedNumber", n)}
                              disabled={room.isAvailable === false}
                            />
                          )
                        )}
                        {!pending &&
                          (errors.bedNumber || (needsBed && v.bedNumber)) && (
                            <p
                              role="alert"
                              className="text-sm text-red-600 dark:text-red-300"
                            >
                              {errors.bedNumber ||
                                "This bed is no longer available. Choose another bed."}
                            </p>
                          )}
                      </>
                    )}
                    {step === 2 && (
                      <>
                        <p className={hint}>
                          These details are optional. You can add them later
                          from the student profile.
                        </p>
                        <div className="grid gap-3 sm:grid-cols-3">
                          {field("guardianName", "Guardian name", {
                            maxLength: 200,
                          })}
                          {field("guardianPhone", "Guardian phone", {
                            type: "tel",
                            maxLength: 30,
                          })}
                          {field("guardianRelation", "Relationship", {
                            maxLength: 100,
                          })}
                          {field("emergencyContactName", "Emergency contact", {
                            maxLength: 200,
                          })}
                          {field("emergencyContactPhone", "Emergency phone", {
                            type: "tel",
                            maxLength: 30,
                          })}
                          {field("emergencyContactRelation", "Relationship", {
                            maxLength: 100,
                          })}
                        </div>
                        {field("familyDetails", "Family notes", {
                          rows: 2,
                          maxLength: 2000,
                        })}
                        <div className="dark:border-dark-500 grid gap-3 border-t border-gray-200 pt-4 sm:grid-cols-3">
                          {field("documentType", "ID type", {
                            placeholder: "Passport, PAN...",
                            maxLength: 100,
                          })}
                          {field("documentNumber", "ID number", {
                            maxLength: 100,
                          })}
                          {field("documentUrl", "Link or reference", {
                            maxLength: 2000,
                          })}
                        </div>
                      </>
                    )}
                    {step === 3 && (
                      <>
                        <p className={hint}>
                          Check the details below. Registration creates the
                          account and saves any bed assignment.
                        </p>
                        {[
                          [
                            v.fullName,
                            v.email,
                            v.phone,
                            v.dateOfBirth && "Born " + labelDate(v.dateOfBirth),
                            v.address,
                            v.isActive ? "Sign-in enabled" : "Sign-in disabled",
                          ],
                          [
                            v.roomNumber
                              ? "Room " + v.roomNumber + " / Bed " + v.bedNumber
                              : "Room unassigned",
                            v.monthlyRent === ""
                              ? "Rent not set"
                              : money(Number(v.monthlyRent)) + " per month",
                            "Move-in " + labelDate(v.joinDate || today()),
                          ],
                          [
                            v.guardianName && "Guardian: " + v.guardianName,
                            v.guardianPhone,
                            v.guardianRelation,
                            v.emergencyContactName &&
                              "Emergency: " + v.emergencyContactName,
                            v.emergencyContactPhone,
                            v.emergencyContactRelation,
                            v.familyDetails && "Family notes added",
                            v.documentType,
                            v.documentNumber &&
                              "ID ending in " + v.documentNumber.slice(-4),
                            v.documentUrl && "Reference added",
                          ],
                        ].map((lines, i) => (
                          <section
                            key={i}
                            className="dark:border-dark-500 rounded-xl border border-gray-200 p-4"
                          >
                            <div className="mb-1 flex items-center justify-between">
                              <h4 className="font-semibold">{steps[i]}</h4>
                              <button
                                type="button"
                                aria-label={"Edit " + steps[i]}
                                className="text-primary-600 dark:text-primary-300 px-2 py-1 text-sm font-medium hover:underline"
                                onClick={() => go(i)}
                              >
                                Edit
                              </button>
                            </div>
                            <p className="dark:text-dark-200 text-sm leading-relaxed break-words whitespace-pre-line text-gray-600">
                              {lines.filter(Boolean).join("\n") ||
                                "No optional details added"}
                            </p>
                          </section>
                        ))}
                      </>
                    )}
                  </fieldset>
                </>
              )}
            </div>
            <footer className="dark:border-dark-600 flex shrink-0 items-center justify-between gap-2 border-t border-gray-200 p-4 sm:px-7">
              {discard ? (
                <>
                  <Button type="button" variant="outlined" onClick={close}>
                    Keep editing
                  </Button>
                  <Button type="button" color="error" onClick={onClose}>
                    Discard
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outlined"
                    disabled={saving}
                    onClick={() => (step ? go(step - 1) : close())}
                  >
                    {step ? "Back" : "Cancel"}
                  </Button>
                  <Button
                    type="submit"
                    color="primary"
                    className="gap-2"
                    disabled={saving || (step === 1 && pending)}
                  >
                    {saving && <GhostSpinner className="size-4" />}
                    {saving
                      ? "Registering..."
                      : step === 3
                        ? "Register student"
                        : step === 2
                          ? "Review details"
                          : "Continue"}
                    {step !== 3 && <ArrowRightIcon className="size-4" />}
                  </Button>
                </>
              )}
            </footer>
          </form>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
StudentRegistration.propTypes = {
  form: PropTypes.object.isRequired,
  rooms: PropTypes.array.isRequired,
  roomState: PropTypes.object.isRequired,
  saving: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onRegister: PropTypes.func.isRequired,
};
