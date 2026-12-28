import { useEffect, useRef, useState } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import {
  BanknotesIcon,
  BellIcon,
  ChatBubbleLeftRightIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { Link } from "react-router";
import { toast } from "sonner";
import { useAuthContext } from "app/contexts/auth/context";
import http from "server/http";

const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export function Notifications() {
  const { user } = useAuthContext();
  return ["Tenant", "PGAdmin"].includes(user?.role) ? (
    <Inbox key={user.id || user.email} />
  ) : null;
}

function Inbox() {
  const [feed, setFeed] = useState(null);
  const [failed, setFailed] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const refresh = async () => {
    const id = ++seq.current;
    try {
      const { data } = await http.get("/notifications");
      if (id === seq.current) {
        setFeed(data.data);
        setFailed(false);
      }
    } catch {
      if (id === seq.current) setFailed(true);
    }
  };
  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const mark = async (ids) => {
    if (!ids.length) return;
    setSaving(true);
    try {
      await http.put("/notifications/read", ids);
      await refresh();
    } catch {
      toast.error("Could not mark notifications as read.");
    } finally {
      setSaving(false);
    }
  };
  const unread = feed?.unread || 0;
  const items = feed?.items.filter((n) => !unreadOnly || !n.isRead) || [];
  return (
    <Popover>
      <PopoverButton
        aria-label="Notifications"
        onClick={refresh}
        className="dark:hover:bg-dark-600 focus-visible:outline-primary-500 relative grid size-10 place-items-center rounded-full hover:bg-gray-100"
      >
        <BellIcon className="size-6" />
        {unread > 0 && (
          <span
            aria-live="polite"
            className="bg-primary-600 dark:ring-dark-800 absolute -top-0.5 right-0 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: "bottom end", gap: 12, padding: 12 }}
        transition
        className="dark:border-dark-500 dark:bg-dark-800 dark:text-dark-50 z-60 w-[min(24rem,calc(100vw-1.5rem))] origin-top-right overflow-y-auto rounded-2xl border border-gray-200 bg-white text-gray-800 shadow-xl data-closed:scale-95 data-closed:opacity-0 motion-safe:transition motion-safe:duration-200"
      >
        {({ close }) => (
          <>
            <div className="px-5 pt-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Notifications</h2>
                {unread > 0 && (
                  <button
                    className="text-primary-600 dark:text-primary-300 text-xs font-medium hover:underline disabled:opacity-50"
                    disabled={saving}
                    onClick={() =>
                      mark(items.filter((n) => !n.isRead).map((n) => n.id))
                    }
                  >
                    {unread > 50 ? "Mark 50 read" : "Mark all read"}
                  </button>
                )}
              </div>
              <div className="mt-4 flex gap-5 text-sm">
                {["All updates", "Unread"].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={unreadOnly === !!i}
                    onClick={() => setUnreadOnly(!!i)}
                    className="aria-pressed:border-primary-500 aria-pressed:text-primary-600 dark:text-dark-300 dark:aria-pressed:text-primary-300 border-b-2 border-transparent pb-2.5 font-medium text-gray-500"
                  >
                    {label}
                    {i === 1 ? " (" + unread + ")" : ""}
                  </button>
                ))}
              </div>
            </div>
            {failed && (
              <button
                className="w-full bg-amber-50 p-3 text-sm text-amber-900"
                onClick={refresh}
              >
                Could not refresh. Try again
              </button>
            )}
            {!feed && !failed ? (
              <div className="space-y-3 p-4" aria-label="Loading notifications">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="dark:bg-dark-600 h-16 animate-pulse rounded-xl bg-gray-100"
                  />
                ))}
              </div>
            ) : feed && !items.length ? (
              <div className="dark:border-dark-600 grid justify-items-center gap-2 border-t border-gray-100 px-5 py-10">
                <CheckCircleIcon className="size-10 text-emerald-500" />
                <p className="font-medium">You are all caught up</p>
                <p className="dark:text-dark-300 text-xs text-gray-500">
                  New updates will appear here.
                </p>
              </div>
            ) : (
              <div className="max-h-[55dvh] overflow-y-auto">
                {items.map((n) => {
                  const rent = n.kind !== "complaint";
                  const Icon = rent ? BanknotesIcon : ChatBubbleLeftRightIcon;
                  return (
                    <Link
                      key={n.id}
                      to={["expense", "budget"].includes(n.kind) ? "/finance" : rent ? "/rent" : "/complaints/my"}
                      onClick={() => {
                        if (!n.isRead) mark([n.id]);
                        close();
                      }}
                      data-unread={!n.isRead}
                      className="data-[unread=true]:bg-primary-50/60 dark:border-dark-600 dark:data-[unread=true]:bg-primary-500/10 dark:hover:bg-dark-600 flex items-start gap-3 border-t border-gray-100 px-5 py-4 transition-colors hover:bg-gray-100"
                    >
                      <span
                        className={
                          "grid size-10 shrink-0 place-items-center rounded-xl " +
                          (rent
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                            : "bg-primary-500/10 text-primary-600 dark:text-primary-300")
                        }
                      >
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0 grow">
                        <div className="flex items-center justify-between text-sm font-semibold">
                          {n.title}
                          {!n.isRead && (
                            <span className="bg-primary-500 size-2 rounded-full" />
                          )}
                        </div>
                        <p className="dark:text-dark-200 mt-1 line-clamp-2 text-sm break-words text-gray-600">
                          {n.message}
                        </p>
                        <time
                          className="dark:text-dark-300 mt-1 block text-xs text-gray-500"
                          dateTime={n.createdAt}
                        >
                          {date.format(new Date(n.createdAt))}
                        </time>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
