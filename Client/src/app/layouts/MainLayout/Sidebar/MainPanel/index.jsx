// Import Dependencies
import { BookOpenIcon } from "@heroicons/react/24/outline";
import PropTypes from "prop-types";
import { Link } from "react-router";
import clsx from "clsx";

// Local Imports
import { useGuide } from "app/navigation/useGuide";
import Logo from "assets/appLogo.svg?react";
import { Menu } from "./Menu";
import { Item } from "./Menu/Item";
import { Profile } from "../../Profile";
import { useThemeContext } from "app/contexts/theme/context";
import { settings } from "app/navigation/settings";

// ----------------------------------------------------------------------

export function MainPanel({ nav, setActiveSegment, activeSegment }) {
  const guide = useGuide();
  const { cardSkin } = useThemeContext();
  return (
    <div className="main-panel">
      <div
        className={clsx(
          "flex h-full w-full flex-col items-center border-gray-150 bg-white dark:border-dark-600/80 ltr:border-r rtl:border-l",
          cardSkin === "shadow" ? "dark:bg-dark-750" : "dark:bg-dark-900",
        )}
      >
        {/* Application Logo */}
        <div className="flex pt-3.5">
          <Link aria-label="Home" to="/">
            <Logo className="size-10 text-primary-600 dark:text-primary-400" />
          </Link>
        </div>

        <Menu
          nav={nav}
          activeSegment={activeSegment}
          setActiveSegment={setActiveSegment}
        />

        {/* Bottom Links */}
        <div className="flex flex-col items-center space-y-3 py-2.5">
          <Item
            id={settings.id}
            component={Link}
            to="/settings/general"
            title={"Settings"}
            isActive={activeSegment === settings.path}
            Icon={settings.Icon}
          />
          {guide && (
            <a
              href={guide.href}
              aria-label={guide.openLabel}
              target="_blank"
              rel="noopener noreferrer"
              title={guide.label}
              className="flex size-11 shrink-0 flex-col items-center justify-center rounded-lg text-gray-500 hover:bg-primary-500/10 hover:text-primary-600 dark:text-dark-200 dark:hover:text-primary-300"
            >
              <BookOpenIcon className="size-6" />
              <span className="text-[10px] font-medium">Guide</span>
            </a>
          )}
          <Profile />
        </div>
      </div>
    </div>
  );
}

MainPanel.propTypes = {
  nav: PropTypes.array,
  setActiveSegment: PropTypes.func,
  activeSegment: PropTypes.string,
};
