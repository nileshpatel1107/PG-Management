import { useAuthContext } from "app/contexts/auth/context";

const guides = {
  SuperAdmin: ["Super Admin", "super-admin"],
  PGAdmin: ["PG Admin", "pg-admin"],
  Staff: ["Staff", "staff"],
  Tenant: ["Student", "student"],
};

export function useGuide() {
  const { user } = useAuthContext();
  if (!Object.hasOwn(guides, user?.role)) return null;

  const [role, slug] = guides[user.role];
  const file = "stayledger-" + slug + ".pdf";
  const label = role + " guide (PDF)";
  return {
    role,
    file,
    label,
    href: "/guides/" + file,
    openLabel: "Open " + label,
    downloadLabel: "Download " + label,
  };
}

