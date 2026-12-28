// Import Dependencies
import { Navigate } from "react-router";

// Local Imports
import { MenuLayout } from "app/layouts/DynamicLayout";
import AuthGuard from "middleware/AuthGuard";

// ----------------------------------------------------------------------

const protectedRoutes = {
  id: "protected",
  Component: AuthGuard,
  children: [
    // The dynamic layout supports both the main layout and the sideblock.
    {
      Component: MenuLayout,
      children: [
        {
          index: true,
          element: <Navigate to="/dashboards" />,
        },
        {
          path: "dashboards",
          children: [
            {
              index: true,
              element: <Navigate to="/dashboards/home" />,
            },
            {
              path: "home",
              lazy: async () => ({
                Component: (await import("app/pages/dashboards/home")).default,
              }),
            },
          ],
        },
        {
          path: "users",
          lazy: async () => ({
            Component: (await import("app/pages/users")).default,
          }),
        },
        {
          path: "pg",
          lazy: async () => ({
            Component: (await import("app/pages/pg")).default,
          }),
        },
        {
          path: "rooms",
          lazy: async () => ({
            Component: (await import("app/pages/rooms")).default,
          }),
        },
        {
          path: "recycle-bin",
          lazy: async () => ({ Component: (await import("app/pages/recycle-bin")).default }),
        },
        {
          path: "settlements",
          lazy: async () => ({ Component: (await import("app/pages/settlements")).default }),
        },
        {
          path: "payroll",
          lazy: async () => ({ Component: (await import("app/pages/payroll")).default }),
        },
        {
          path: "finance",
          lazy: async () => ({ Component: (await import("app/pages/finance")).default }),
        },
        {
          path: "reports",
          lazy: async () => ({ Component: (await import("app/pages/reports")).default }),
        },
        {
          path: "rent",
          lazy: async () => ({ Component: (await import("app/pages/rent")).default }),
        },
        {
          path: "complaints",
          children: [
            { index: true, element: <Navigate to="/complaints/my" replace /> },
            {
              path: "my",
              lazy: async () => ({
                Component: (await import("app/pages/complaints")).default,
              }),
            },
          ],
        },
        {
          path: "settings",
          lazy: async () => ({
            Component: (await import("app/pages/settings/Layout")).default,
          }),
          children: [
            {
              index: true,
              element: <Navigate to="/settings/general" />,
            },
            {
              path: "general",
              lazy: async () => ({
                Component: (await import("app/pages/settings/sections/General"))
                  .default,
              }),
            },
            {
              path: "appearance",
              lazy: async () => ({
                Component: (
                  await import("app/pages/settings/sections/Appearance")
                ).default,
              }),
            },
          ],
        },
      ],
    },
  ],
};

export { protectedRoutes };
