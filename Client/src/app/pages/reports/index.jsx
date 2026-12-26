import { useState, useCallback } from "react";
import { Navigate } from "react-router";
import {
  ArrowPathIcon,
  ArrowDownTrayIcon,
  BuildingOffice2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";
import { toast } from "sonner";
import { useAuthContext } from "app/contexts/auth/context";
import { Page } from "components/shared/Page";
import { Button, Card, Select, Skeleton } from "components/ui";
import { LoadError, Loading } from "components/shared/Loading";
import { useResource } from "hooks/useResource";
import http from "server/http";
import { currentMonth, labelMonth, money } from "../rent/format";
import { rate, reportModel } from "./model";

const muted = "text-sm text-gray-500 dark:text-dark-300";
const title = "text-base font-semibold text-gray-900 dark:text-dark-50";
const grid =
  "grid grid-cols-2 items-center gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]";

export default function Reports() {
  const { user } = useAuthContext();
  const admin = user?.role === "SuperAdmin";
  const [month, setMonth] = useState(currentMonth);
  const [pgId, setPgId] = useState("");
  const [saving, setSaving] = useState("");
  const load = useCallback(async () => {
    const result = await http.get("/reports/monthly", {
      params: { month: month + "-01", pgId: pgId || undefined },
    });
    return reportModel(result.data.data);
  }, [month, pgId]);
  const allowed = admin || user?.role === "PGAdmin";
  const {
    data: r,
    loading,
    failed,
    reload,
  } = useResource(allowed ? load : null);
  if (!allowed) return <Navigate to="/dashboards/home" replace />;
  const change = (value) => {
    if (value >= "2000-01" && value <= currentMonth()) setMonth(value);
  };
  const shift = (n) => {
    const d = new Date(month + "-01T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + n);
    change(d.toISOString().slice(0, 7));
  };
  const save = async (format) => {
    setSaving(format);
    try {
      const { exportReport } = await import("./exports");
      await exportReport(r, format);
    } catch {
      toast.error("Could not create the file. Please try again.");
    } finally {
      setSaving("");
    }
  };
  const blocked = !!saving || loading || failed || !r;
  const max = r && Math.max(1, ...r.trend.map((m) => m.amount));
  const total = r?.all;
  const color = "text-primary-600 dark:text-primary-300";
  return (
    <Page title="Monthly reports">
      <div className="transition-content w-full space-y-5 px-(--margin-x) py-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="dark:text-dark-50 text-2xl font-semibold tracking-tight text-gray-900">
              Monthly reports
            </h2>
            <p className={muted + " mt-1"}>
              Rent received and bed occupancy by property.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            {["pdf", "xlsx"].map((format) => (
              <Button
                key={format}
                className="h-10 gap-2 max-sm:grow"
                color="primary"
                variant={format === "pdf" ? "outlined" : "filled"}
                disabled={blocked}
                onClick={() => save(format)}
              >
                {saving === format ? (
                  <ArrowPathIcon className="size-4 animate-spin" />
                ) : format === "pdf" ? (
                  <ArrowDownTrayIcon className="size-4" />
                ) : (
                  <TableCellsIcon className="size-4" />
                )}
                {saving === format
                  ? "Preparing..."
                  : format === "pdf"
                    ? "Download PDF"
                    : "Export Excel"}
              </Button>
            ))}
          </div>
        </header>
        <div className="flex flex-wrap items-center gap-3">
          <div className="dark:border-dark-500 dark:bg-dark-700 flex h-11 min-w-0 items-center rounded-xl border border-gray-300 bg-white px-1 max-sm:grow">
            <Button
              isIcon
              variant="flat"
              className="size-8"
              aria-label="Previous month"
              onClick={() => shift(-1)}
              disabled={month === "2000-01"}
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <input
              aria-label="Report month"
              className="min-w-0 grow bg-transparent px-1 text-center font-medium dark:scheme-dark"
              type="month"
              value={month}
              onChange={(e) => change(e.target.value)}
              min="2000-01"
              max={currentMonth()}
            />
            <Button
              isIcon
              variant="flat"
              className="size-8"
              aria-label="Next month"
              onClick={() => shift(1)}
              disabled={month === currentMonth()}
            >
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
          {admin ? (
            <div className="min-w-0 max-sm:order-3 max-sm:w-full sm:w-64">
              <Select
                aria-label="Property"
                disabled={loading || !r}
                value={pgId}
                onChange={(e) => setPgId(e.target.value)}
                data={[
                  { value: "", label: "All properties" },
                  ...(r?.properties || []).map((p) => ({
                    value: p.id,
                    label: p.name + (p.isDeleted ? " (archived)" : ""),
                  })),
                ]}
              />
            </div>
          ) : (
            r && (
              <span
                className={
                  "flex min-w-0 items-center gap-2 wrap-anywhere max-sm:order-3 " +
                  muted
                }
              >
                <BuildingOffice2Icon className="size-4 shrink-0" />
                {r.scope}
              </span>
            )
          )}
          <Button
            variant="outlined"
            className="ms-auto size-10"
            isIcon
            aria-label="Refresh report"
            disabled={loading}
            onClick={reload}
          >
            <ArrowPathIcon
              className={"size-4 " + (loading ? "animate-spin" : "")}
            />
          </Button>
        </div>
        {loading ? (
          <Loading label="Loading monthly report" className="space-y-5">
            <Skeleton className="h-80 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
          </Loading>
        ) : failed ? (
          <LoadError subject="monthly report" retry={reload} />
        ) : (
          r && (
            <>
              <div className="grid gap-5 lg:grid-cols-5">
                <Card className="min-w-0 p-5 sm:p-6 lg:col-span-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={title}>Revenue received</h3>
                    <span className="bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300 rounded-full px-3 py-1 text-xs font-medium">
                      {r.isCurrent ? "Month to date" : r.month}
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-semibold tracking-tight break-words text-gray-900 tabular-nums dark:text-white">
                    {money(total.revenue)}
                  </p>
                  <p className={muted + " mt-1"}>
                    {total.receipts}{" "}
                    {total.receipts === 1 ? "receipt" : "receipts"} &middot;
                    Includes payments for earlier months
                  </p>
                  <div className="relative mt-5">
                    <div
                      aria-hidden
                      className="absolute inset-x-0 top-0 flex h-32 flex-col justify-between"
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="dark:border-dark-500 border-t border-dashed border-gray-200"
                        />
                      ))}
                    </div>
                    <div className="relative grid grid-cols-6 gap-1">
                      {r.trend.map((t, i) => (
                        <button
                          key={t.month}
                          type="button"
                          disabled={t.month < "2000-01-01"}
                          className="group flex min-w-0 flex-col items-center"
                          onClick={() => change(t.month.slice(0, 7))}
                          aria-label={
                            labelMonth(t.month) + " " + money(t.amount)
                          }
                        >
                          <span className="flex h-32 w-3/5 max-w-12 items-end">
                            <span
                              style={{
                                height: t.amount
                                  ? Math.max(2, (t.amount / max) * 100) + "%"
                                  : 0,
                              }}
                              className={
                                "group-hover:bg-primary-500 w-full rounded-t-lg motion-safe:transition-all " +
                                (i === 5
                                  ? "bg-primary-600"
                                  : "bg-primary-200 dark:bg-primary-400/40")
                              }
                            />
                          </span>
                          <span
                            className={
                              "mt-2 text-xs " + (i === 5 ? color : muted)
                            }
                          >
                            {labelMonth(t.month).split(" ")[0]}
                          </span>
                          <span className="absolute -top-5 left-1/2 z-10 hidden -translate-x-1/2 rounded-lg bg-gray-900 px-2 py-1 text-xs text-white group-hover:block group-focus-visible:block">
                            {money(t.amount)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs">
                    {r.methods.length ? (
                      r.methods.map((m) => (
                        <span key={m.method}>
                          {m.method}{" "}
                          <strong className="ms-1">{money(m.amount)}</strong>
                        </span>
                      ))
                    ) : (
                      <span>No payments received in {r.month}.</span>
                    )}
                  </div>
                </Card>
                <Card className="flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-2">
                  <h3 className={title}>Bed occupancy</h3>
                  <p className={muted + " mt-1"}>{r.note}</p>
                  <div className="relative mx-auto my-5 grid size-40 place-items-center">
                    <svg
                      viewBox="0 0 120 120"
                      aria-hidden
                      className="absolute inset-0 -rotate-90 fill-none stroke-[10]"
                    >
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        className="dark:stroke-dark-500 stroke-gray-100"
                      />
                      {!!total.occupied && (
                        <circle
                          cx="60"
                          cy="60"
                          r="52"
                          strokeLinecap="round"
                          pathLength="100"
                          strokeDasharray={
                            Math.min(100, total.occupancy * 100) + " 100"
                          }
                          className="stroke-teal-500 motion-safe:transition-all"
                        />
                      )}
                    </svg>
                    <div className="text-center">
                      <p className="text-2xl font-semibold text-gray-900 dark:text-white">
                        {rate(total.occupancy)}
                      </p>
                      <p className={muted}>
                        {total.capacity
                          ? total.capacity + " beds"
                          : r.tracked
                            ? "No beds"
                            : "No history"}
                      </p>
                    </div>
                  </div>
                  <dl className="mt-auto grid grid-cols-2 gap-3 text-center">
                    {["Occupied", "Vacant"].map((name, i) => (
                      <div
                        key={name}
                        className="dark:bg-dark-700 rounded-xl bg-gray-50 p-2"
                      >
                        <dt className={muted}>{name}</dt>
                        <dd className="text-lg font-semibold">
                          {(i ? total.vacant : total.occupied) ?? "N/A"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              </div>
              <Card className="overflow-hidden">
                <h3 className={title + " p-5"}>Property breakdown</h3>
                <div
                  className={
                    grid +
                    " dark:bg-dark-700 hidden bg-gray-50 px-5 py-3 text-xs font-medium sm:grid"
                  }
                >
                  <span>Property</span>
                  <span>Revenue</span>
                  <span>Occupied / total</span>
                  <span>Occupancy</span>
                </div>
                {!r.rows.length && (
                  <p className={muted + " p-5"}>
                    No properties in this account.
                  </p>
                )}
                {r.rows.map((p) => (
                  <details
                    key={p.id}
                    className="group border-gray-150 dark:border-dark-500 border-t"
                  >
                    <summary
                      className={
                        grid +
                        " dark:hover:bg-dark-700 cursor-pointer list-none px-5 py-4 text-sm hover:bg-gray-50"
                      }
                    >
                      <span className="flex min-w-0 items-center gap-2 font-semibold wrap-anywhere">
                        <ChevronDownIcon className="size-4 shrink-0 group-open:rotate-180" />
                        {p.name}
                      </span>
                      <span className="font-medium break-words tabular-nums max-sm:text-right">
                        {money(p.revenue)}
                        <small className={"block " + muted}>
                          {p.receipts}{" "}
                          {p.receipts === 1 ? "receipt" : "receipts"}
                        </small>
                      </span>
                      <span>
                        {r.tracked
                          ? p.occupied + " / " + p.capacity + " beds"
                          : "Not tracked"}
                      </span>
                      <div className="flex items-center justify-end gap-3 sm:justify-start">
                        <span className="dark:bg-dark-500 h-1.5 w-16 overflow-hidden rounded-full bg-gray-100">
                          <span
                            className="block h-full rounded-full bg-teal-500"
                            style={{ width: rate(p.occupancy || 0) }}
                          />
                        </span>
                        {rate(p.occupancy)}
                      </div>
                    </summary>
                    <div className="dark:bg-dark-900 grid gap-3 bg-gray-50 p-4 sm:grid-cols-2 xl:grid-cols-3">
                      {p.rooms.length ? (
                        p.rooms.map((room, i) => (
                          <div
                            key={i}
                            className="dark:bg-dark-700 rounded-xl bg-white p-4 text-sm"
                          >
                            <div className="flex justify-between gap-2 font-medium">
                              <span className="wrap-anywhere">
                                Room {room.room}
                              </span>
                              {rate(room.occupancy)}
                            </div>
                            <p className={muted + " mt-1"}>
                              {room.occupied} occupied &middot; {room.vacant}{" "}
                              vacant
                            </p>
                          </div>
                        ))
                      ) : (
                        <p className={muted}>
                          {r.tracked ? "No rooms for this month." : r.note}
                        </p>
                      )}
                    </div>
                  </details>
                ))}
              </Card>
            </>
          )
        )}
      </div>
    </Page>
  );
}
