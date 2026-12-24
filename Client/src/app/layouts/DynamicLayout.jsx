import { Navigate, useLocation } from "react-router";
import { useMenu, matchesGroup } from "app/navigation/useMenu";
// Import Dependencies
import { lazy, useMemo } from "react";

// Local Imports
import { useThemeContext } from "app/contexts/theme/context";
import { Loadable } from "components/shared/Loadable";
import { SplashScreen } from "components/template/SplashScreen";

// ----------------------------------------------------------------------

const themeLayouts = {
  "main-layout": lazy(() => import("./MainLayout")),
  sideblock: lazy(() => import("./Sideblock")),
};

export function DynamicLayout() {
  const { themeLayout } = useThemeContext();

  const CurrentLayout = useMemo(
    () => Loadable(themeLayouts[themeLayout], SplashScreen),
    [themeLayout],
  );

  return <CurrentLayout />;
}

export function MenuLayout() {
  const menu = useMenu();
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === "/" || menu.some((item) => matchesGroup(item, path))
    ? <DynamicLayout />
    : <Navigate to="/" replace />;
}
