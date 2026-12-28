import { useState } from "react";
import { Navigate } from "react-router";
import { toast } from "sonner";
import PropTypes from "prop-types";
import {
  Dialog,
  DialogPanel,
  DialogTitle,
  DialogBackdrop,
} from "@headlessui/react";
import {
  ArchiveBoxIcon,
  ArrowPathIcon,
  ArrowUturnLeftIcon,
  BuildingOffice2Icon,
  HomeModernIcon,
  UserIcon,
  ChatBubbleLeftEllipsisIcon,
  MagnifyingGlassIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { Page } from "components/shared/Page";
import { LoadError, TableSkeleton } from "components/shared/Loading";
import {
  Button,
  Card,
  Checkbox,
  Input,
  Select,
  GhostSpinner,
} from "components/ui";
import { useAuthContext } from "app/contexts/auth/context";
import { useList } from "hooks/useResource";
import http from "server/http";

const kinds = {
  property: {
    title: "Properties",
    Icon: BuildingOffice2Icon,
    color:
      "bg-indigo-50 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300",
    message:
      "This property will return to Properties. Restore its rooms and accounts separately.",
  },
  budget: {
    title: "Budgets",
    Icon: ArchiveBoxIcon,
    color: "bg-indigo-50 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300",
    message: "Restore the monthly limit. Alerts will reflect current payments.",
  },
  expense: {
    title: "Expenses",
    Icon: ArchiveBoxIcon,
    color: "bg-teal-50 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
    message: "Restore this bill, its payments and attachment to Finance. Monthly totals will update.",
  },
  room: {
    title: "Rooms",
    Icon: HomeModernIcon,
    color: "bg-teal-50 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
    message:
      "The room and its beds will return to the property. This will not change current student assignments.",
  },
  user: {
    title: "Accounts",
    Icon: UserIcon,
    color: "bg-sky-50 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
    message:
      "The account will return to Users. Student billing resumes this month, even if sign-in stays disabled.",
  },
  complaint: {
    title: "Complaints",
    Icon: ChatBubbleLeftEllipsisIcon,
    color:
      "bg-violet-50 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    message:
      "Your complaint will return to My Complaints as pending. Your PG administrator will see it again.",
  },
};
const roles = {
  SuperAdmin: ["property", "budget", "expense", "room", "user"],
  PGAdmin: ["room", "expense", "budget"],
  Tenant: ["complaint"],
};
const list = async () => (await http.get("/recycle-bin")).data;
const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const pageSize = 10;

function Identity({ item }) {
  const { Icon, color } = kinds[item.kind];
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        className={
          "grid size-11 shrink-0 place-items-center rounded-xl " + color
        }
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 space-y-1 wrap-anywhere">
        <p className="dark:text-dark-50 font-medium text-gray-900">
          {item.name}
        </p>
        <p className="dark:text-dark-300 text-xs text-gray-500">
          {[
            item.kind === "user"
              ? item.detail.replace(" / " + item.name, "")
              : item.detail,
            item.property,
          ]
            .filter(Boolean)
            .join(" \u00b7 ")}
        </p>
      </div>
    </div>
  );
}
Identity.propTypes = { item: PropTypes.object.isRequired };

function RestoreDialog({ item, onClose, onRestored }) {
  const [busy, setBusy] = useState(false);
  const [enableLogin, setLogin] = useState(false);
  const [restoreBed, setBed] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await http.post(`/recycle-bin/${item.kind}/${item.id}/restore`, {
        enableLogin,
        restoreBed,
      });
      onRestored(item);
    } catch (e) {
      setError(
        e.status === 409 || e.status === 404
          ? e.message
          : "Could not confirm the restore. Refresh the bin and try again.",
      );
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onClose={() => !busy && onClose()}
      className="relative z-[110]"
    >
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm data-closed:opacity-0 motion-safe:transition-opacity"
      />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-end justify-center sm:items-center sm:p-5">
          <DialogPanel
            transition
            className="dark:bg-dark-700 w-full max-w-md space-y-5 rounded-t-2xl bg-white p-6 text-sm shadow-2xl data-closed:translate-y-4 data-closed:opacity-0 motion-safe:transition motion-safe:duration-200 sm:rounded-2xl"
          >
            <DialogTitle className="dark:text-dark-50 text-xl font-semibold text-gray-900">
              Restore {item.kind === "user" ? "account" : item.kind}?
            </DialogTitle>
            <div className="dark:bg-dark-800 rounded-xl bg-gray-50 p-4">
              <Identity item={item} />
            </div>
            <p>{kinds[item.kind].message}</p>
            {item.kind === "user" && (
              <div className="flex flex-col gap-3">
                <Checkbox
                  label="Enable sign-in"
                  disabled={busy}
                  checked={enableLogin}
                  onChange={(e) => setLogin(e.target.checked)}
                />
                {item.assignment && (
                  <div>
                    <Checkbox
                      label={"Reassign " + item.assignment}
                      disabled={busy}
                      checked={restoreBed}
                      onChange={(e) => {
                        setBed(e.target.checked);
                        setError("");
                      }}
                    />
                    <p className="dark:text-dark-300 mt-1 text-xs text-gray-500">
                      {restoreBed
                        ? "Availability will be checked before restoring."
                        : "The student will return without a bed."}
                    </p>
                  </div>
                )}
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-red-700 dark:bg-red-500/10 dark:text-red-300"
              >
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                data-autofocus
                variant="outlined"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                color="primary"
                disabled={busy}
                onClick={submit}
                className="gap-2"
              >
                {busy ? (
                  <GhostSpinner className="size-4 border-2" />
                ) : (
                  <ArrowUturnLeftIcon className="size-4" />
                )}
                {busy ? "Restoring..." : "Confirm restore"}
              </Button>
            </div>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
RestoreDialog.propTypes = {
  item: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
  onRestored: PropTypes.func.isRequired,
};

export default function RecycleBin() {
  const { user } = useAuthContext();
  const allowed = roles[user?.role];
  const { data, loading, failed, reload, updateData } = useList(
    allowed ? list : null,
  );
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [order, setOrder] = useState("newest");
  const [page, setPage] = useState(0);
  if (!allowed) return <Navigate to="/dashboards/home" replace />;
  const filtered = data.filter(
    (r) =>
      (tab === "all" || r.kind === tab) &&
      [r.name, r.detail, r.property, r.assignment]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (order === "oldest") filtered.reverse();
  const start =
    Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1)) *
    pageSize;
  const available = data.filter((r) => !r.blocked).length;
  const restored = (item) => {
    setSelected(null);
    updateData((rows) =>
      rows.filter((r) => r.id !== item.id || r.kind !== item.kind),
    );
    toast.success(item.name + " restored");
    reload();
  };
  return (
    <Page title="Recycle bin">
      <div className="transition-content w-full space-y-5 px-(--margin-x) py-5 lg:py-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="dark:text-dark-50 text-2xl font-semibold tracking-tight text-gray-900">
              Recycle bin
            </h2>
            <p className="dark:text-dark-300 mt-1 text-sm text-gray-500">
              {user.role === "Tenant"
                ? "Reopen a complaint you withdrew."
                : user.role === "PGAdmin"
                  ? "Restore rooms, budgets and expenses archived at your property."
                  : "Review archived properties, budgets, expenses, rooms and accounts."}
            </p>
          </div>
          <Button
            variant="outlined"
            aria-label="Refresh recycle bin"
            onClick={reload}
            disabled={loading}
            className="h-10 shrink-0 gap-2 max-sm:px-3"
          >
            <ArrowPathIcon
              className={
                "size-4 " + (loading ? "motion-safe:animate-spin" : "")
              }
            />
            <span className="max-sm:hidden">Refresh</span>
          </Button>
        </div>
        {failed ? (
          <LoadError subject="archived records" retry={reload} />
        ) : loading && !data.length ? (
          <Card>
            <TableSkeleton label="Loading recycle bin" columns={4} />
          </Card>
        ) : (
          <>
            <Card
              skin="none"
              className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden bg-linear-to-br from-indigo-950 via-indigo-800 to-indigo-600 p-5 text-white sm:p-6"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -bottom-56 size-96 rounded-full border-[36px] border-white/5 ring-32 ring-white/5"
              />
              <div className="flex items-center gap-4">
                <span className="grid size-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                  <ArchiveBoxIcon className="size-7" />
                </span>
                <div>
                  <p className="text-sm text-indigo-100">Archived records</p>
                  <p className="text-3xl font-semibold tabular-nums">
                    {data.length}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-6 text-sm sm:gap-10">
                <div>
                  <p className="flex items-center gap-1.5 text-indigo-100">
                    <CheckCircleIcon className="size-4 text-teal-200" />
                    Ready to restore
                  </p>
                  <p className="mt-1 text-xl font-semibold">{available}</p>
                </div>
                {user.role !== "Tenant" && (
                  <div>
                    <p className="flex items-center gap-1.5 text-indigo-100">
                      <ExclamationTriangleIcon className="size-4 text-amber-200" />
                      Needs attention
                    </p>
                    <p className="mt-1 text-xl font-semibold">
                      {data.length - available}
                    </p>
                  </div>
                )}
              </div>
            </Card>
            <Card className="@container min-w-0 overflow-hidden text-sm">
              {allowed.length > 1 && (
                <div className="border-gray-150 dark:border-dark-500 grid grid-cols-2 gap-x-5 border-b px-4 sm:flex sm:px-5">
                  {["all", ...allowed].map((t) => (
                    <button
                      key={t}
                      aria-pressed={tab === t}
                      onClick={() => {
                        setTab(t);
                        setPage(0);
                      }}
                      className={
                        "flex h-12 items-center gap-2 border-b-2 text-xs font-medium sm:text-sm " +
                        (tab === t
                          ? "border-primary-600 text-primary-600 dark:text-primary-400"
                          : "hover:text-primary-500 border-transparent")
                      }
                    >
                      {t === "all" ? "All items" : kinds[t].title}
                      <span className="dark:bg-dark-600 rounded-md bg-gray-100 px-1.5 text-xs">
                        {t === "all"
                          ? data.length
                          : data.filter((r) => r.kind === t).length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {!!data.length && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                  <div className="w-full @xl:max-w-xs">
                    <Input
                      type="search"
                      aria-label="Search archived records"
                      prefix={<MagnifyingGlassIcon className="size-4" />}
                      placeholder="Search archived records"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setPage(0);
                      }}
                    />
                  </div>
                  <div className="flex w-full items-center justify-between gap-3 @xl:w-auto">
                    <span
                      className="dark:text-dark-300 text-xs text-gray-500"
                      role="status"
                    >
                      {filtered.length}{" "}
                      {filtered.length === 1 ? "result" : "results"}
                    </span>
                    <div className="w-40">
                      <Select
                        aria-label="Archive order"
                        data={[
                          { value: "newest", label: "Newest first" },
                          { value: "oldest", label: "Oldest first" },
                        ]}
                        value={order}
                        onChange={(e) => {
                          setOrder(e.target.value);
                          setPage(0);
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
              {!filtered.length ? (
                <div className="grid justify-items-center gap-3 px-5 py-14 text-center">
                  <span className="bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-300 grid size-16 place-items-center rounded-full">
                    <ArchiveBoxIcon className="size-8" />
                  </span>
                  <h3 className="text-lg font-semibold">
                    {data.length
                      ? "No matching records"
                      : "Your recycle bin is empty"}
                  </h3>
                  {data.length ? (
                    <Button
                      variant="outlined"
                      onClick={() => {
                        setTab("all");
                        setQuery("");
                        setPage(0);
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : (
                    <p className="dark:text-dark-300 text-gray-500">
                      {user.role === "Tenant"
                        ? "Withdrawn complaints will appear here."
                        : "Archived records will appear here for recovery."}
                    </p>
                  )}
                </div>
              ) : (
                <ul className="divide-gray-150 dark:divide-dark-500 divide-y">
                  {filtered.slice(start, start + pageSize).map((item) => (
                    <li
                      key={item.kind + item.id}
                      className="dark:hover:bg-dark-600/40 grid items-center gap-3 px-4 py-5 hover:bg-gray-50 motion-safe:transition-colors sm:px-5 @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_7rem]"
                    >
                      <Identity item={item} />
                      <div className="dark:text-dark-300 flex items-center gap-2 text-xs text-gray-500">
                        <ClockIcon className="size-4 shrink-0" />
                        {item.archivedAt
                          ? date.format(new Date(item.archivedAt))
                          : "Date unavailable"}
                      </div>
                      <div className="flex items-center justify-between gap-3 @3xl:contents">
                        {item.blocked ? (
                          <p className="text-xs text-amber-700 dark:text-amber-300">
                            {item.blocked}
                          </p>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-300">
                            <span className="size-2 rounded-full bg-teal-500" />
                            Ready
                          </span>
                        )}
                        <Button
                          variant="soft"
                          color="primary"
                          className="h-10 shrink-0 gap-2"
                          aria-label={"Restore " + item.name}
                          disabled={loading || !!item.blocked}
                          onClick={() => setSelected(item)}
                        >
                          <ArrowUturnLeftIcon className="size-4" />
                          Restore
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {filtered.length > pageSize && (
                <div className="border-gray-150 dark:border-dark-500 flex items-center justify-between border-t p-4">
                  <Button
                    variant="outlined"
                    disabled={!start}
                    onClick={() => setPage(start / pageSize - 1)}
                  >
                    Previous
                  </Button>
                  <span>
                    {start / pageSize + 1} /{" "}
                    {Math.ceil(filtered.length / pageSize)}
                  </span>
                  <Button
                    variant="outlined"
                    disabled={start + pageSize >= filtered.length}
                    onClick={() => setPage(start / pageSize + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
      {selected && (
        <RestoreDialog
          item={selected}
          onClose={() => setSelected(null)}
          onRestored={restored}
        />
      )}
    </Page>
  );
}
