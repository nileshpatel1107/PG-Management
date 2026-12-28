import { useState, useCallback } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import {
  CalendarDaysIcon,
  BanknotesIcon,
  CheckBadgeIcon,
} from "@heroicons/react/24/outline";
import { toast } from "sonner";
import { useAuthContext } from "app/contexts/auth/context";
import { Page } from "components/shared/Page";
import { Button, Card, Skeleton } from "components/ui";
import { LoadError } from "components/shared/Loading";
import { useResource } from "hooks/useResource";
import http from "server/http";
import { Sheet } from "../rent/Dialogs";
import {
  money,
  currentMonth,
  labelDate,
  labelMonth,
  methods,
} from "../rent/format";

const field =
  "min-w-0 max-w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white dark:border-dark-400 dark:bg-dark-700";
const muted = "text-sm text-gray-500 dark:text-dark-300";
const row = "flex flex-wrap items-center justify-between gap-3";
const statuses = {
  Present: ["P", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"],
  Absent: ["A", "bg-rose-500/15 text-rose-700 dark:text-rose-300"],
  "Half day": ["H", "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
  "Paid leave": ["L", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
  "Day off": ["O", "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"],
  Clear: ["-", "bg-gray-100 text-gray-600 dark:bg-dark-600 dark:text-dark-200"],
};
const count = (days, status) =>
  Object.values(days).filter((x) => x === status).length;
const cents = (n) => Math.round(Number(n || 0) * 100);
const sum = (rows, key) => rows.reduce((n, r) => n + cents(r[key]), 0) / 100;
const payStatus = (r) =>
  r.paidOn ? "Paid" : r.salary == null ? "Not set" : "Unpaid";
const line = (name, amount) => (
  <div className={row}>
    <span>{name}</span>
    <strong>{money(amount)}</strong>
  </div>
);
const title = {
  attendance: "Attendance",
  salary: "Monthly salary",
  pay: "Record salary payment",
  slip: "Salary details",
};
const payrollSheet = (rows, property) => [
  "Payroll",
  [
    "Property",
    "Staff",
    "Base (INR)",
    "Bonus (INR)",
    "Absence (INR)",
    "Other deductions (INR)",
    "Net (INR)",
    "Status",
  ],
  rows.map((r) => [
    property(r),
    r.name,
    r.salary,
    r.bonus,
    r.absenceCost,
    r.deduction,
    r.net,
    payStatus(r),
  ]),
];

export default function Payroll() {
  const { user } = useAuthContext();
  const own = user?.role === "Staff";
  const allowed = own || ["PGAdmin", "SuperAdmin"].includes(user?.role);
  const [params] = useSearchParams();
  const initial = params.get("month");
  const [month, setMonth] = useState(
    initial &&
      /^20\d\d-(0[1-9]|1[0-2])$/.test(initial) &&
      initial <= currentMonth()
      ? initial
      : currentMonth(),
  );
  const [pg, setPg] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(null);
  const [brush, setBrush] = useState("Present");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    async () =>
      (
        await http.get("/payroll", {
          params: { month: month + "-01", pgId: pg || undefined },
        })
      ).data.data,
    [month, pg],
  );
  const { data, loading, failed, reload } = useResource(allowed ? load : null);
  if (!allowed) return <Navigate to="/dashboards/home" replace />;
  const rows = data?.rows || [];
  const property = (r) => data.properties.find((p) => p.id === r.pgId)?.name;
  const visible = rows.filter((r) =>
    r.name.toLowerCase().includes(query.toLowerCase().trim()),
  );
  const editable = (r) => !own && r.active;
  const open = (r, action) => {
    setError("");
    setBrush("Present");
    setDraft({
      ...r,
      action,
      days: { ...r.days },
      salary: r.salary ?? r.suggestedSalary ?? "",
      unpaidRate: r.salary == null ? (r.suggestedRate ?? 0) : r.unpaidRate,
      method: r.method || "Cash",
      reference: r.reference || "",
      paidOn: r.paidOn || data.today,
      confirmed: false,
    });
  };
  const change = (values) =>
    setDraft({ ...draft, confirmed: false, ...values });
  const mark = (day) => {
    const days = { ...draft.days };
    if (brush === "Clear") delete days[day];
    else days[day] = brush;
    change({ days });
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const {
        action,
        staffId,
        pgId,
        revision,
        days,
        salary,
        unpaidRate,
        bonus,
        deduction,
        notes,
        paidOn,
        method,
        reference,
        confirmed,
        net,
      } = draft;
      const fields =
        action === "attendance"
          ? { days }
          : action === "salary"
            ? {
                salary: +salary,
                unpaidRate: +unpaidRate,
                bonus: +bonus,
                deduction: +deduction,
                notes,
              }
            : { paidOn, method, reference, confirmed, expectedNet: net };
      await http.put("/payroll/" + staffId, {
        pgId,
        revision,
        month: data.period,
        action,
        ...fields,
      });
      setDraft(null);
      toast.success(
        action === "pay"
          ? "Salary recorded in Finance"
          : action === "salary"
            ? "Salary saved"
            : "Attendance saved",
      );
      await reload();
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Could not save. Refresh and review the record.",
      );
    } finally {
      setBusy(false);
    }
  };
  const download = async (person) => {
    setBusy(true);
    try {
      const { exportReport } = await import("../reports/exports");
      const list = person ? [person] : visible;
      await exportReport(
        {
          title: person ? "SALARY SLIP" : "STAFF PAYROLL",
          month: labelMonth(data.period),
          period: data.period,
          scope: person ? "Payslip-" + person.name : "Staff-payroll",
          intro: person
            ? property(person) +
              " / " +
              person.name +
              " / Paid " +
              labelDate(person.paidOn)
            : "Monthly salaries and attendance for the selected staff.",
          note: person
            ? [person.method, person.reference, person.notes]
                .filter(Boolean)
                .join(" / ")
            : "Unmarked days carry no deduction. Paid amounts are fixed when recorded.",
          sections: [
            payrollSheet(list, property),
            person
              ? [
                  "Payment details",
                  ["Unpaid days", "Day rate (INR)", "Payment ID"],
                  [[person.unpaidDays, person.unpaidRate, person.expenseId]],
                ]
              : [
                  "Attendance",
                  ["Staff", "Date", "Status"],
                  list.flatMap((r) =>
                    Object.entries(r.days).map(([day, status]) => [
                      r.name,
                      month + "-" + day.padStart(2, "0"),
                      status,
                    ]),
                  ),
                ],
          ],
        },
        person ? "pdf" : "xlsx",
      );
    } catch {
      toast.error("Could not download the file. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const d = draft;
  const absence = d ? Math.round(cents(d.unpaidRate) * d.unpaidDays) / 100 : 0;
  const net = d
    ? (cents(d.salary) + cents(d.bonus) - cents(d.deduction) - cents(absence)) /
      100
    : 0;
  const amount = (key, label, min = 0) => (
    <label className="grid min-w-0 gap-1">
      {label}
      <input
        className={field}
        type="number"
        required
        min={min}
        max="99999999.99"
        step="0.01"
        value={d[key]}
        onChange={(e) => change({ [key]: e.target.value })}
      />
    </label>
  );
  const dayCount = new Date(
    Date.UTC(+month.slice(0, 4), +month.slice(5), 0),
  ).getUTCDate();
  const paid = rows.filter((r) => r.paidOn);
  return (
    <Page title="Staff payroll">
      <div className="transition-content w-full space-y-5 px-(--margin-x) py-6">
        <header className={row}>
          <div>
            <h1 className="dark:text-dark-50 text-2xl font-semibold tracking-tight text-gray-900">
              {own ? "My pay & attendance" : "Staff payroll"}
            </h1>
            <p className={muted}>
              {own
                ? "Review your daily attendance and download paid salary slips."
                : "Track attendance, review salaries and record payments."}
            </p>
          </div>
          {!own && (
            <Button
              color="primary"
              disabled={busy || loading || !visible.length}
              onClick={() => download()}
            >
              Export Excel
            </Button>
          )}
        </header>
        <div className={row}>
          <div className="flex max-w-full flex-wrap gap-2">
            <input
              aria-label="Payroll month"
              className={field}
              type="month"
              min="2000-01"
              max={currentMonth()}
              value={month}
              onChange={(e) => {
                if (e.target.validity.valid && e.target.value)
                  setMonth(e.target.value);
              }}
            />
            {user.role === "SuperAdmin" && (
              <select
                className={field}
                aria-label="Property filter"
                value={pg}
                onChange={(e) => setPg(e.target.value)}
              >
                <option value="">All properties</option>
                {data?.properties.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {!own && (
            <input
              type="search"
              aria-label="Search staff"
              placeholder="Search staff"
              className={field}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
        </div>
        {failed ? (
          <LoadError retry={reload} subject="payroll" />
        ) : loading || !data ? (
          <>
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                [
                  CalendarDaysIcon,
                  own ? "Attendance days marked" : "Staff records",
                  own ? Object.keys(rows[0]?.days || {}).length : rows.length,
                ],
                [BanknotesIcon, "Net salary", money(sum(rows, "net"))],
                [CheckBadgeIcon, "Paid", money(sum(paid, "net"))],
              ].map(([Icon, label, value]) => (
                <Card key={label} className="min-w-0 space-y-3 p-5">
                  <div className={row}>
                    <span>{label}</span>
                    <Icon className="text-primary-500 size-5" />
                  </div>
                  <strong className="block text-2xl break-words">
                    {value}
                  </strong>
                </Card>
              ))}
            </div>
            {!own && (
              <div className={row}>
                <span className={muted}>
                  {paid.length} paid &middot;{" "}
                  {rows.filter((r) => r.salary == null).length} salaries not set
                </span>
                <Link
                  className="text-primary-600 dark:text-primary-300"
                  to="/users"
                >
                  Manage staff accounts
                </Link>
              </div>
            )}
            {!visible.length && (
              <Card className="space-y-2 p-8 text-center">
                <strong>No matching staff</strong>
                <p className={muted}>
                  {query
                    ? "Try another name."
                    : user.role === "PGAdmin"
                      ? "In Users, create an account with the Staff role to start tracking attendance."
                      : "Check the selected month and property."}
                </p>
              </Card>
            )}
            {visible.map((r) => (
              <Card key={r.pgId + r.staffId} className="space-y-4 p-5">
                <div className={row}>
                  <div className="min-w-0 break-words">
                    <strong className="text-base">{r.name}</strong>
                    <p className={muted}>
                      {property(r)}
                      {!r.active && " / Inactive"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <strong className="text-lg">
                      {r.net != null ? money(r.net) : "Salary pending"}
                    </strong>
                    <span
                      className={
                        "rounded-full px-3 py-1 text-xs font-medium " +
                        (r.paidOn
                          ? statuses.Present[1]
                          : statuses["Half day"][1])
                      }
                    >
                      {payStatus(r)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(statuses)
                    .slice(0, -1)
                    .map((x) => (
                      <span
                        className={
                          "rounded-lg px-3 py-1 text-xs " + statuses[x][1]
                        }
                        key={x}
                      >
                        {x} {count(r.days, x)}
                      </span>
                    ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="soft"
                    color="primary"
                    onClick={() => open(r, "attendance")}
                  >
                    Attendance
                  </Button>
                  {editable(r) && !r.paidOn ? (
                    <>
                      <Button onClick={() => open(r, "salary")}>
                        {r.salary ? "Edit salary" : "Set salary"}
                      </Button>
                      {r.net > 0 && (
                        <Button color="primary" onClick={() => open(r, "pay")}>
                          Record payment
                        </Button>
                      )}
                    </>
                  ) : (
                    r.salary != null && (
                      <Button onClick={() => open(r, "slip")}>
                        Salary details
                      </Button>
                    )
                  )}
                  {r.paidOn && (
                    <Button
                      color="primary"
                      disabled={busy}
                      onClick={() => download(r)}
                    >
                      Payslip PDF
                    </Button>
                  )}
                </div>
                {r.paidOn && (
                  <p className={muted}>
                    Paid {labelDate(r.paidOn)} by {r.method}
                  </p>
                )}
                {r.net < 0 && (
                  <p role="alert" className="text-rose-500">
                    Deductions exceed salary. Review the monthly salary before
                    paying.
                  </p>
                )}
              </Card>
            ))}
            {d && (
              <Sheet
                title={title[d.action]}
                busy={busy}
                onClose={() => setDraft(null)}
              >
                <form className="space-y-4" onSubmit={submit}>
                  <p className="break-words">
                    {d.name} &middot; {labelMonth(data.period)}
                  </p>
                  {d.action === "attendance" ? (
                    <>
                      {editable(d) && (
                        <p className={muted}>
                          Choose a status, then tap each date to mark it.{" "}
                          {d.expenseId
                            ? "Changes will leave the paid salary unchanged."
                            : "Unmarked days carry no deduction."}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {Object.keys(statuses)
                          .filter((x) => editable(d) || x !== "Clear")
                          .map((x) => (
                            <button
                              type="button"
                              disabled={!editable(d)}
                              aria-pressed={editable(d) && brush === x}
                              onClick={() => setBrush(x)}
                              key={x}
                              className={
                                "aria-pressed:ring-primary-500 rounded-lg px-2 py-2 text-xs font-medium aria-pressed:ring-2 " +
                                statuses[x][1]
                              }
                            >
                              {x}
                              {x !== "Clear" && " " + count(d.days, x)}
                            </button>
                          ))}
                      </div>
                      <div className="grid grid-cols-7 gap-1 text-center text-xs">
                        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((x) => (
                          <span key={x} className="py-1">
                            {x}
                          </span>
                        ))}
                        {Array.from({ length: dayCount }, (_, i) => {
                          const day = i + 1;
                          const date =
                            month + "-" + String(day).padStart(2, "0");
                          const state = d.days[day] || "Clear";
                          return (
                            <button
                              key={day}
                              type="button"
                              aria-label={
                                labelDate(date) +
                                " " +
                                (d.days[day] || "Unmarked")
                              }
                              disabled={!editable(d) || date > data.today}
                              style={
                                day === 1
                                  ? {
                                      gridColumnStart:
                                        new Date(data.period).getUTCDay() + 1,
                                    }
                                  : undefined
                              }
                              className={
                                "grid h-12 place-items-center rounded-lg py-1 enabled:hover:ring-2 motion-safe:transition " +
                                statuses[state][1] +
                                (date > data.today ? " opacity-35" : "") +
                                (date === data.today
                                  ? " ring-primary-500 ring-1"
                                  : "")
                              }
                              onClick={() => mark(day)}
                            >
                              <strong>{day}</strong>
                              <span>{statuses[state][0]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : d.action === "salary" ? (
                    <>
                      <p className={muted}>
                        All amounts in INR. Review the figures before saving.{" "}
                        {d.suggestedSalary &&
                          "The most recent base salary was " +
                            money(d.suggestedSalary) +
                            "."}
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        {amount("salary", "Base salary", 0.01)}
                        {amount("bonus", "Bonus")}
                        {amount("unpaidRate", "Unpaid day rate")}
                        {amount("deduction", "Other deductions")}
                      </div>
                      <p className={muted}>
                        Each absence counts as one unpaid day and a half day
                        counts as 0.5. Leave the rate at zero for no automatic
                        deductions.
                      </p>
                      <label className="grid gap-1">
                        Payslip notes
                        <input
                          className={field}
                          value={d.notes}
                          maxLength={300}
                          onChange={(e) => change({ notes: e.target.value })}
                        />
                      </label>
                      <div className="bg-primary-500/10 space-y-2 rounded-xl p-4">
                        {line(
                          "Attendance deduction (" + d.unpaidDays + " days)",
                          absence,
                        )}
                        {line("Net salary", net)}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="bg-primary-500/10 space-y-2 rounded-xl p-4">
                        {line("Base salary", d.salary)}
                        {line("Bonus", d.bonus)}
                        {line(
                          "Attendance (" + d.unpaidDays + " days)",
                          -d.absenceCost,
                        )}
                        {line("Other deductions", -d.deduction)}
                        {line("Net salary", d.net)}
                      </div>
                      {d.notes && <p className="break-words">{d.notes}</p>}
                      {d.action === "pay" ? (
                        <>
                          <div className="grid grid-cols-2 gap-3">
                            <label className="grid min-w-0 gap-1">
                              Paid on
                              <input
                                required
                                type="date"
                                className={field}
                                min={data.period}
                                max={data.today}
                                value={d.paidOn}
                                onChange={(e) =>
                                  change({ paidOn: e.target.value })
                                }
                              />
                            </label>
                            <label className="grid min-w-0 gap-1">
                              Method
                              <select
                                className={field}
                                value={d.method}
                                onChange={(e) =>
                                  change({ method: e.target.value })
                                }
                              >
                                {methods.map((m) => (
                                  <option key={m}>{m}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          {d.method !== "Cash" && (
                            <label className="grid gap-1">
                              Payment reference
                              <input
                                className={field}
                                required
                                maxLength={80}
                                value={d.reference}
                                onChange={(e) =>
                                  change({ reference: e.target.value })
                                }
                              />
                            </label>
                          )}
                          <p className={muted}>
                            This saves a paid expense in Finance and locks the
                            salary. Check for any salary bill already entered
                            manually.
                          </p>
                          <label className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              className="mt-1"
                              required
                              checked={d.confirmed}
                              onChange={(e) =>
                                change({ confirmed: e.target.checked })
                              }
                            />
                            I have paid {money(d.net)} to {d.name}.
                          </label>
                        </>
                      ) : (
                        d.expenseId && (
                          <p className="break-words">
                            {labelDate(d.paidOn)} &middot; {d.method}{" "}
                            {d.reference}
                          </p>
                        )
                      )}
                    </>
                  )}
                  {error && (
                    <p role="alert" className="text-rose-500">
                      {error}
                    </p>
                  )}
                  {editable(d) && d.action !== "slip" && (
                    <Button
                      type="submit"
                      color="primary"
                      className="w-full"
                      disabled={
                        busy ||
                        (d.action === "pay" && !d.confirmed) ||
                        (d.action === "salary" && net < 0)
                      }
                    >
                      {busy
                        ? "Saving..."
                        : d.action === "attendance"
                          ? "Save attendance"
                          : d.action === "salary"
                            ? "Save salary"
                            : "Confirm payment"}
                    </Button>
                  )}
                </form>
              </Sheet>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
