// Import Dependencies
import { useState } from "react";
import { useLocation } from "react-router";

// Local Imports
import { useBreakpointsContext } from "app/contexts/breakpoint/context";
import { useSidebarContext } from "app/contexts/sidebar/context";
import { useMenu, matchesGroup } from "app/navigation/useMenu";
import { useDidUpdate } from "hooks";
import { MainPanel } from "./MainPanel";
import { PrimePanel } from "./PrimePanel";

// ----------------------------------------------------------------------

export function Sidebar() {
  const { pathname } = useLocation();
  const { name, lgAndDown } = useBreakpointsContext();
  const { isExpanded, close } = useSidebarContext();

  const navigation = useMenu();
  const active = navigation.find((item) => matchesGroup(item, pathname)) ?? navigation[0];
  const [activeSegmentPath, setActiveSegmentPath] = useState(active.path);
  const currentSegment = navigation.find((item) => item.path === activeSegmentPath) ?? active;

  useDidUpdate(() => {
    setActiveSegmentPath(active.path);
    if (lgAndDown) close();
  }, [pathname]);

  useDidUpdate(() => {
    if (lgAndDown && isExpanded) close();
  }, [name]);

  return (
    <>
      <MainPanel
        nav={navigation.filter((item) => item.id !== "settings")}
        activeSegment={activeSegmentPath}
        setActiveSegment={setActiveSegmentPath}
      />
      <PrimePanel
        close={close}
        currentSegment={currentSegment}
        pathname={pathname}
      />
    </>
  );
}
