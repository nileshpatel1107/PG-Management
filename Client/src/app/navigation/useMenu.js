import { useMemo } from "react";
import { useAuthContext } from "app/contexts/auth/context";
import { navigation } from "./index";
import { settings } from "./settings";

export function useMenu() {
  const { user } = useAuthContext();
  const role = user?.role;
  return useMemo(() => {
    const groups = [...navigation, settings].filter(({ id }) => {
      if (id === "payroll") return ["Staff", "PGAdmin", "SuperAdmin"].includes(role);
      if (id === "finance" || id === "reports" || id === "users" || id === "property-management")
        return role === "SuperAdmin" || role === "PGAdmin";
      if (id === "settlements" || id === "rent" || id === "recycle-bin") return ["SuperAdmin", "PGAdmin", "Tenant"].includes(role);
      if (id === "complaints") return role === "Tenant" || role === "PGAdmin";
      return true;
    });
    return groups.map((group) => {
      if (group.id === "rent" && role === "Tenant") {
        return { ...group, childs: group.childs.map(item => ({ ...item, title: "My rent" })) };
      }
      if (group.id !== "complaints" || role !== "PGAdmin") return group;
      return {
        ...group,
        childs: group.childs.map((item) => ({ ...item, title: "PG complaints", transKey: undefined })),
      };
    });
  }, [role]);
}

export function matchesGroup(item, path) {
  return path === item.path || item.childs.some((child) => child.path === path);
}
