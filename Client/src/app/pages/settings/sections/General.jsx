import { useState } from "react";
import { Avatar, Button, Input } from "components/ui";
import { useAuthContext } from "app/contexts/auth/context";
import { userApi } from "server/api";

const fields = [
  ["fullName", "Full name", "text", 200],
  ["email", "Email", "email", 255],
  ["phone", "Phone number", "tel", 30],
  ["address", "Address", "text", 1000],
];

export default function General() {
  const { user: details, updateProfile } = useAuthContext();
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const isStudent = ["Tenant", 4].includes(details?.role);
  const formatDate = (date) => date ? new Date(date).toLocaleDateString("en-IN") : "Not set";
  const value = (key) => draft[key] ?? details?.[key] ?? "";
  const changed = fields.some(([key]) => value(key) !== (details?.[key] ?? ""));

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const profile = Object.fromEntries(fields.map(([key]) => [key, value(key).trim()]));
      const response = await userApi.updateProfile(profile);
      updateProfile(response.data ?? response);
      setDraft({});
      setNotice("Profile saved.");
    } catch (error) {
      setNotice(error.message || "Could not save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center gap-4">
        <Avatar size={14} name={details?.fullName || details?.email} initialColor="auto" />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-dark-50">Your profile</h3>
          <p className="truncate text-sm text-gray-500 dark:text-dark-200">{details?.email}</p>
        </div>
      </div>
      <form onSubmit={save} className="mt-5 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(([key, label, type, length]) => (
            <Input key={key} label={label} type={type} name={key} maxLength={length}
              required={key === "email"} value={value(key)} disabled={saving}
              onChange={(e) => {
                setDraft({ ...draft, [key]: e.target.value });
                setNotice("");
              }}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <p role="status" className="me-auto text-sm">{notice}</p>
          <Button type="button" variant="outlined" disabled={!changed || saving}
            onClick={() => { setDraft({}); setNotice(""); }}>Cancel</Button>
          <Button type="submit" color="primary" disabled={!changed || saving}>
            {saving ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </form>
      {isStudent && (
        <div className="mt-7">
          <h6 className="text-base font-medium text-gray-800 dark:text-dark-100">Accommodation and contacts</h6>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-dark-300">
            Details captured during PG onboarding.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Date of Birth", formatDate(details?.dateOfBirth)],
              ["Joining Date", formatDate(details?.joinDate)],
              ["Monthly Rent", details?.monthlyRent != null ? `\u20B9${Number(details.monthlyRent).toLocaleString("en-IN")}` : "Not set"],
              ["Room", details?.roomNumber || "Not assigned"],
              ["Bed", details?.bedNumber || "Not assigned"],
              ["Document", details?.documentType ? `${details.documentType}${details.documentNumber ? ` • ${details.documentNumber}` : ""}` : "Not set"],
              ["Guardian", [details?.guardianName, details?.guardianRelation].filter(Boolean).join(" • ") || "Not set"],
              ["Guardian Phone", details?.guardianPhone || "Not set"],
              ["Emergency Contact", [details?.emergencyContactName, details?.emergencyContactRelation].filter(Boolean).join(" • ") || "Not set"],
              ["Emergency Phone", details?.emergencyContactPhone || "Not set"],
              ["Family Details", details?.familyDetails || "Not set"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-gray-200 p-3 dark:border-dark-500">
                <p className="text-xs text-gray-500 dark:text-dark-300">{label}</p>
                <p className="mt-1 wrap-anywhere text-sm font-medium text-gray-800 dark:text-dark-100">{value}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
