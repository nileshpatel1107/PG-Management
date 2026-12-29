import { GuideLinks } from "app/navigation/GuideLinks";
import { NavLink, Outlet } from "react-router";
import { Page } from "components/shared/Page";
import { Card } from "components/ui";

export default function Settings() {
  return (
    <Page title="Settings">
      <div className="transition-content w-full px-(--margin-x) py-6">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-dark-50">Settings</h2>
          <nav aria-label="Settings" className="my-5 flex flex-wrap items-center gap-2">
            {["General", "Appearance"].map((label) => (
              <NavLink
                key={label}
                to={label.toLowerCase()}
                className={({ isActive }) =>
                  `rounded-lg px-4 py-2 font-medium ${isActive
                    ? "bg-primary-600 text-white"
                    : "text-gray-600 hover:bg-gray-200 dark:text-dark-200 dark:hover:bg-dark-600"}`
                }
              >
                {label}
              </NavLink>
            ))}
            <div className="w-full sm:ms-auto sm:w-auto">
              <GuideLinks />
            </div>
          </nav>
          <Card className="p-4 sm:p-6">
            <Outlet />
          </Card>
        </div>
      </div>
    </Page>
  );
}