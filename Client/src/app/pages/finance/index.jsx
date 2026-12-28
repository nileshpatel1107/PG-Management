import Budgets from "./Budgets";
import { useState, useCallback } from "react";
import { Navigate, useNavigate } from "react-router";
import {
  PlusIcon,
  ArrowTrendingUpIcon,
  WalletIcon,
  ClockIcon,
  BanknotesIcon,
} from "@heroicons/react/24/outline";
import { toast } from "sonner";
import { Page } from "components/shared/Page";
import { LoadError } from "components/shared/Loading";
import { Button, Card, Skeleton } from "components/ui";
import { useAuthContext } from "app/contexts/auth/context";
import { useResource } from "hooks/useResource";
import http from "server/http";
import { Sheet } from "../rent/Dialogs";
import { Upload } from "../rent/Transfers";
import {
  money,
  currentMonth,
  labelDate,
  labelMonth,
  methods,
} from "../rent/format";
import { balance, summarize } from "./model";

const field =
  "min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-primary-500 dark:bg-dark-700 dark:border-dark-400";
const muted = "text-sm text-gray-500 dark:text-dark-300";
const heading = "font-semibold text-base text-gray-900 dark:text-dark-50";
const row = "flex flex-wrap items-center justify-between gap-3";
const types = [
  "Electricity",
  "Food & groceries",
  "Water",
  "Internet",
  "Staff salaries",
  "Maintenance",
  "Rent",
  "Furniture",
  "Equipment",
  "Other",
];
const blank = {
  title: "",
  category: "",
  vendor: "",
  notes: "",
  amount: "",
  payments: [],
  capital: false,
  repeat: false,
};
export default function Finance() {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const allowed = ["SuperAdmin", "PGAdmin"].includes(user?.role);
  const [month, setMonth] = useState(currentMonth);
  const [pg, setPg] = useState("");
  const [tab, setTab] = useState("Bills");
  const [filter, setFilter] = useState("All");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [draft, setDraft] = useState(null);
  const [query, setQuery] = useState("");
  const [archive, setArchive] = useState(false);
  const load = useCallback(
    async () =>
      summarize(
        (
          await http.get("/finance", {
            params: { month: month + "-01", pgId: pg || undefined },
          })
        ).data.data,
        pg,
      ),
    [pg, month],
  );
  const {
    data: r,
    loading,
    failed,
    reload,
  } = useResource(allowed ? load : null);
  if (!allowed) return <Navigate to="/dashboards/home" replace />;
  const maxMonth =
    String(+currentMonth().slice(0, 4) + 1) + currentMonth().slice(4);
  const action = async (fn) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(
        e.response?.data?.message ||
          "Could not complete this action. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const save = (format) =>
    action(async () => {
      const { exportReport } = await import("../reports/exports");
      await exportReport(r.report, format);
    });
  const open = (b) =>
    action(async () => {
      const invoice = b?.hasInvoice
        ? (await http.get("/finance/" + b.id + "/invoice")).data.data
        : null;
      setArchive(false);
      setDraft(
        b
          ? { ...b, invoice }
          : {
              ...blank,
              pgId: pg || (r.properties.length === 1 ? r.properties[0].id : ""),
              due: month === currentMonth() ? r.today : r.period,
            },
      );
    });
  const update = (changes) => setDraft((d) => ({ ...d, ...changes }));
  const submit = (e) => {
    e.preventDefault();
    action(async () => {
      if (archive)
        await http.delete("/finance/" + draft.id, {
          params: { revision: draft.revision },
        });
      else if (draft.id) await http.put("/finance/" + draft.id, draft);
      else await http.post("/finance", draft);
      toast.success(archive ? "Moved to Recycle Bin" : "Expense saved");
      setDraft(null);
      setFilter("All");
      setQuery("");
      setTab("Bills");
      if (!archive && draft.due.slice(0, 7) !== month)
        setMonth(draft.due.slice(0, 7));
      else await reload();
    });
  };
  const status = (b) =>
    balance(b) === 0 ? "Paid" : b.payments.length ? "Partial" : "Unpaid";
  const visible = r?.list.filter(
    (b) =>
      (filter === "All" ||
        filter === status(b) ||
        (filter === "Overdue" && balance(b) > 0 && b.due < r.today)) &&
      [b.title, b.vendor, b.category]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const c = r?.current;
  const max =
    r &&
    Math.max(
      1,
      ...r.trend.flatMap((t) => [t.rent, t.paid, Math.abs(t.profit)]),
    );
  const change = c && Math.round((c.profit - r.trend[4].profit) * 100) / 100;
  const input = (name, label, props = {}) => (
    <label className="grid min-w-0 gap-1">
      {label}
      <input
        className={field}
        value={draft[name]}
        onChange={(e) => update({ [name]: e.target.value })}
        {...props}
      />
    </label>
  );
  const payment = (i, v) =>
    update({
      payments: draft.payments.map((p, n) => (n === i ? { ...p, ...v } : p)),
    });
  const number = {
    required: true,
    type: "number",
    min: 0.01,
    max: 999999999,
    step: 0.01,
  };
  const properties = r?.properties.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  return (
    <Page title="Expenses & profit">
      <div className="transition-content w-full space-y-5 px-(--margin-x) py-6">
        <header className={row}>
          <div>
            <h1 className="dark:text-dark-50 text-2xl font-semibold tracking-tight text-gray-900">
              Expenses &amp; profit
            </h1>
            <p className={muted}>
              Track rent received, bills paid and cash left over.
            </p>
          </div>
          <Button
            color="primary"
            disabled={!r?.properties.length || busy}
            onClick={() => open()}
            className="gap-2"
          >
            <PlusIcon className="size-5" />
            Add expense
          </Button>
        </header>
        <div className={row}>
          <div className="flex max-w-full flex-wrap gap-2">
            <input
              aria-label="Report month"
              className={field}
              type="month"
              min="2000-01"
              max={maxMonth}
              value={month}
              onChange={(e) => {
                if (e.target.validity.valid && e.target.value)
                  setMonth(e.target.value);
              }}
            />
            {user.role === "SuperAdmin" && (
              <select
                className={field + " max-w-full"}
                aria-label="Property filter"
                value={pg}
                onChange={(e) => setPg(e.target.value)}
              >
                <option value="">All properties</option>
                {properties}
              </select>
            )}
          </div>
          <div className="flex gap-2">
            {["pdf", "xlsx"].map((f) => (
              <Button
                key={f}
                disabled={!r || busy || loading}
                onClick={() => save(f)}
              >
                {f === "pdf" ? "Download PDF" : "Excel"}
              </Button>
            ))}
          </div>
        </div>
        {failed ? (
          <LoadError subject="finance" retry={reload} />
        ) : loading || !r ? (
          <>
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-80 rounded-xl" />
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                [BanknotesIcon, "Rent collected", c.rent, "Verified receipts"],
                [WalletIcon, "Operating costs", c.costs, "Paid this month"],
                [
                  ArrowTrendingUpIcon,
                  "Operating profit",
                  c.profit,
                  (change > 0 ? "+" : "") + money(change) + " vs last month",
                ],
                [
                  ClockIcon,
                  "Outstanding bills",
                  r.due,
                  r.outstanding.length +
                    " open through " +
                    labelMonth(r.period),
                ],
              ].map(([Icon, title, value, note], i) => (
                <Card key={title} className="min-w-0 space-y-2 p-5">
                  <div className={row}>
                    <span>{title}</span>
                    <Icon
                      className={
                        "size-5 " +
                        [
                          "text-primary-500",
                          "text-sky-500",
                          "text-emerald-500",
                          "text-amber-500",
                        ][i]
                      }
                    />
                  </div>
                  <p
                    className={
                      "text-2xl font-semibold tracking-tight break-words " +
                      (value < 0
                        ? "text-rose-500"
                        : "dark:text-dark-50 text-gray-900")
                    }
                  >
                    {money(value)}
                  </p>
                  <p className={muted}>{note}</p>
                </Card>
              ))}
            </div>
            <Budgets report={r} types={types} reload={reload} />
            <div className="grid gap-4 lg:grid-cols-5">
              <Card className="min-w-0 p-5 lg:col-span-3">
                <div className={row}>
                  <h2 className={heading}>Six-month trend</h2>
                  <span className={muted}>
                    Margin {c.margin === null ? "N/A" : c.margin + "%"}
                  </span>
                </div>
                <div className="my-3 flex flex-wrap gap-4 text-xs">
                  <span className="text-indigo-500">Rent</span>
                  <span className="text-amber-600">All payments</span>
                  <span className="text-emerald-600">
                    Profit / <span className="text-rose-500">Loss</span>
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {r.trend.map((t) => (
                    <button
                      key={t.month}
                      disabled={t.month < "2000-01"}
                      title={
                        "Rent " +
                        money(t.rent) +
                        " / Paid " +
                        money(t.paid) +
                        " / Profit " +
                        money(t.profit)
                      }
                      className="group rounded-lg py-2 hover:bg-indigo-500/10"
                      onClick={() => setMonth(t.month)}
                    >
                      <div className="dark:border-dark-400 flex h-32 items-end justify-center gap-1 border-b border-gray-200">
                        {[t.rent, t.paid, t.profit].map((n, i) => (
                          <span
                            key={i}
                            className={
                              "w-1/5 max-w-4 rounded-t motion-safe:transition-all " +
                              [
                                "bg-indigo-500",
                                "bg-amber-400",
                                n < 0 ? "bg-rose-500" : "bg-emerald-500",
                              ][i]
                            }
                            style={{ height: (Math.abs(n) / max) * 100 + "%" }}
                          />
                        ))}
                      </div>
                      <span className="text-xs">
                        {labelMonth(t.month + "-01").split(" ")[0]}
                      </span>
                    </button>
                  ))}
                </div>
                <div className={row + " mt-4 rounded-xl bg-indigo-500/10 p-4"}>
                  <span>Major purchases {money(c.purchases)}</span>
                  <strong>Net cash {money(c.net)}</strong>
                </div>
              </Card>
              <Card className="min-w-0 space-y-4 p-5 lg:col-span-2">
                <div className={row}>
                  <h2 className={heading}>Spending by category</h2>
                  <strong>{money(c.paid)}</strong>
                </div>
                {!c.paid && (
                  <p className={muted}>
                    Record a payment to see where your money goes.
                  </p>
                )}
                <div className="max-h-64 space-y-4 overflow-auto">
                  {r.categoriesPaid.map(([name, n], i) => (
                    <div key={name}>
                      <div className={row + " mb-2 break-all"}>
                        <span>{name}</span>
                        <strong>{money(n)}</strong>
                      </div>
                      <div className="dark:bg-dark-500 h-2 rounded-full bg-gray-100">
                        <div
                          className={
                            "h-full rounded-full " +
                            [
                              "bg-indigo-500",
                              "bg-teal-500",
                              "bg-sky-500",
                              "bg-violet-500",
                            ][i % 4]
                          }
                          style={{ width: (n / c.paid) * 100 + "%" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
            {r.sites.length > 1 && (
              <Card className="space-y-3 p-5">
                <h2 className={heading}>Property comparison</h2>
                {r.sites.map((s) => (
                  <button
                    className={row + " hover:text-primary-500 w-full text-left"}
                    key={s.id}
                    onClick={() => setPg(s.id)}
                  >
                    <strong>{s.name}</strong>
                    <span>Rent {money(s.rent)}</span>
                    <span>Profit {money(s.profit)}</span>
                    <span>Net cash {money(s.net)}</span>
                  </button>
                ))}
              </Card>
            )}
            <Card className="space-y-4 p-5">
              <div className={row}>
                <div className="flex gap-2">
                  {["Bills", "Recurring"].map((t) => (
                    <Button
                      key={t}
                      color={tab === t ? "primary" : "neutral"}
                      variant="soft"
                      onClick={() => setTab(t)}
                    >
                      {t}
                    </Button>
                  ))}
                </div>
                {tab === "Bills" && (
                  <div className="flex max-w-full flex-wrap gap-2">
                    <input
                      type="search"
                      placeholder="Search bills or vendors"
                      aria-label="Search expenses"
                      className={field + " max-w-full"}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    <select
                      aria-label="Payment status"
                      className={field}
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      {["All", "Paid", "Partial", "Unpaid", "Overdue"].map(
                        (s) => (
                          <option key={s}>{s}</option>
                        ),
                      )}
                    </select>
                  </div>
                )}
              </div>
              {tab === "Bills" ? (
                <>
                  <p className={muted}>
                    Bills due or paid this month, plus earlier unpaid bills.
                    Balances reflect payments through today.
                  </p>
                  {!visible.length && (
                    <p className="py-8 text-center">
                      No matching expenses. Try another month or add a bill.
                    </p>
                  )}
                  {visible.map((b) => (
                    <button
                      key={b.id}
                      disabled={busy}
                      className="hover:border-primary-400 dark:border-dark-500 grid w-full min-w-0 gap-3 rounded-xl border border-gray-200 p-4 text-left transition hover:shadow-sm sm:grid-cols-[2fr_1fr_1fr] sm:items-center"
                      onClick={() =>
                        b.payrollMonth
                          ? navigate(
                              "/payroll?month=" + b.payrollMonth.slice(0, 7),
                            )
                          : open(b)
                      }
                    >
                      <div className="min-w-0 break-words">
                        <strong className={heading}>{b.title}</strong>
                        <p className={muted}>
                          {[
                            r.name(b),
                            b.category,
                            b.vendor,
                            b.capital ? "Purchase" : "",
                            b.hasInvoice ? "Attached" : "",
                          ]
                            .filter(Boolean)
                            .join(" / ")}
                        </p>
                      </div>
                      <div>
                        <span
                          className={
                            "inline-flex rounded-full px-2 py-1 text-xs font-medium " +
                            (!balance(b)
                              ? "bg-emerald-500/10 text-emerald-600"
                              : b.due < r.today
                                ? "bg-rose-500/10 text-rose-500"
                                : "bg-amber-500/10 text-amber-600")
                          }
                        >
                          {status(b)}
                          {balance(b) > 0 && b.due < r.today
                            ? " - overdue"
                            : ""}
                        </span>
                        <p className={muted}>Due {labelDate(b.due)}</p>
                      </div>
                      <div className="sm:text-right">
                        <strong>{money(b.amount)}</strong>
                        <p className={muted}>{money(balance(b))} left</p>
                        <span className="text-primary-500">
                          {b.payrollMonth ? "View payroll" : "View & edit"}
                        </span>
                      </div>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <p className={muted}>
                    Monthly bills appear up to three days before the month
                    starts. Pausing leaves existing bills in place. Resuming
                    skips paused months.
                  </p>
                  {!r.rules.length && (
                    <p>
                      Choose Repeat monthly when adding a bill to start a
                      schedule.
                    </p>
                  )}
                  {r.rules.map((x) => (
                    <div key={x.id} className={row}>
                      <div>
                        <strong>
                          {x.title} / {money(x.amount)}
                        </strong>
                        <p className={muted}>
                          {r.name(x)} &middot; Day {x.day} or month end &middot;{" "}
                          {x.active
                            ? "Next " + labelMonth(x.nextMonth)
                            : "Paused"}
                        </p>
                      </div>
                      <Button
                        disabled={busy}
                        onClick={() =>
                          action(async () => {
                            await http.put(
                              "/finance/rules/" + x.id,
                              JSON.stringify(!x.active),
                              {
                                headers: { "Content-Type": "application/json" },
                              },
                            );
                            await reload();
                          })
                        }
                      >
                        {x.active ? "Pause" : "Resume"}
                      </Button>
                    </div>
                  ))}
                </>
              )}
            </Card>
            {draft && (
              <Sheet
                title={
                  archive
                    ? "Archive expense?"
                    : draft.id
                      ? "Edit expense"
                      : "Add expense"
                }
                busy={busy || reading}
                onClose={() => setDraft(null)}
              >
                <form className="space-y-4" onSubmit={submit}>
                  {archive ? (
                    <p>
                      Move {draft.title} and its payments to the Recycle Bin?
                      This updates your reports. Monthly schedules continue
                      until paused.
                    </p>
                  ) : (
                    <>
                      {r.properties.length > 1 && (
                        <label className="grid gap-1">
                          Property
                          <select
                            required
                            disabled={!!draft.id}
                            className={field}
                            value={draft.pgId}
                            onChange={(e) => update({ pgId: e.target.value })}
                          >
                            <option value="">Choose a property</option>
                            {properties}
                          </select>
                        </label>
                      )}
                      {input("title", "Expense name", {
                        required: true,
                        maxLength: 100,
                        placeholder: "e.g. Kitchen supplies",
                      })}
                      <div className="grid grid-cols-2 gap-3">
                        {input("amount", "Amount (INR)", number)}
                        {input("due", "Due date", {
                          type: "date",
                          required: true,
                          min: "2000-01-01",
                        })}
                        {input("category", "Category", {
                          required: true,
                          list: "categories",
                          maxLength: 50,
                          placeholder: "Pick or type",
                        })}
                        {input("vendor", "Vendor", { maxLength: 100 })}
                      </div>
                      <datalist id="categories">
                        {[
                          ...new Set([
                            ...types,
                            ...r.categories,
                            ...r.budgets.map((b) => b.category).filter(Boolean),
                          ]),
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </datalist>
                      {input("notes", "Notes", { maxLength: 500 })}
                      <div className="flex flex-wrap gap-4">
                        <label>
                          <input
                            type="checkbox"
                            checked={draft.capital}
                            onChange={(e) =>
                              update({
                                capital: e.target.checked,
                                repeat: false,
                              })
                            }
                          />{" "}
                          Major purchase
                        </label>
                        {!draft.id && !draft.capital && (
                          <label>
                            <input
                              type="checkbox"
                              checked={draft.repeat}
                              onChange={(e) =>
                                update({ repeat: e.target.checked })
                              }
                            />{" "}
                            Repeat monthly
                          </label>
                        )}
                      </div>
                      {draft.ruleId && (
                        <p className={muted}>
                          Changes apply to this bill only.
                        </p>
                      )}
                      <div className="dark:bg-dark-600 space-y-3 rounded-xl bg-gray-100 p-3">
                        <div className={row}>
                          <strong>Payments</strong>
                          <span>{money(balance(draft))} remaining</span>
                        </div>
                        {draft.payments.map((p, i) => (
                          <div key={i} className="grid grid-cols-2 gap-2">
                            <input
                              {...number}
                              aria-label="Payment amount"
                              className={field}
                              value={p.amount}
                              onChange={(e) =>
                                payment(i, { amount: e.target.value })
                              }
                            />
                            <input
                              type="date"
                              aria-label="Payment date"
                              required
                              className={field}
                              max={r.today}
                              value={p.paidOn}
                              onChange={(e) =>
                                payment(i, { paidOn: e.target.value })
                              }
                            />
                            <select
                              aria-label="Method"
                              className={field}
                              value={p.method}
                              onChange={(e) =>
                                payment(i, { method: e.target.value })
                              }
                            >
                              {methods.map((m) => (
                                <option key={m}>{m}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="text-rose-500"
                              onClick={() =>
                                update({
                                  payments: draft.payments.filter(
                                    (_, j) => j !== i,
                                  ),
                                })
                              }
                            >
                              Remove payment
                            </button>
                          </div>
                        ))}
                        {balance(draft) > 0 && (
                          <Button
                            type="button"
                            variant="soft"
                            color="primary"
                            onClick={() =>
                              update({
                                payments: [
                                  ...draft.payments,
                                  {
                                    paidOn: r.today,
                                    amount: balance(draft),
                                    method: "Cash",
                                  },
                                ],
                              })
                            }
                          >
                            Add payment
                          </Button>
                        )}
                        {balance(draft) < 0 && (
                          <p role="alert">Payments exceed the bill amount.</p>
                        )}
                      </div>
                      <Upload
                        label="Attach bill"
                        value={draft.invoice}
                        onReading={setReading}
                        onChange={(invoice) =>
                          update({ invoice, removeInvoice: !invoice })
                        }
                      />
                    </>
                  )}
                  <div className={row}>
                    {draft.id && (
                      <Button
                        key="archive"
                        type="button"
                        disabled={busy || reading}
                        onClick={() => setArchive(!archive)}
                      >
                        {archive ? "Cancel" : "Archive"}
                      </Button>
                    )}
                    <Button
                      key="submit"
                      type="submit"
                      color={archive ? "error" : "primary"}
                      disabled={
                        busy || reading || (!archive && balance(draft) < 0)
                      }
                    >
                      {busy
                        ? "Saving..."
                        : archive
                          ? "Move to Recycle Bin"
                          : "Save expense"}
                    </Button>
                  </div>
                </form>
              </Sheet>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
