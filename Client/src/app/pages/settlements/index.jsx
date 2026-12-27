import { useState } from "react";
import { Navigate } from "react-router";
import { toast } from "sonner";
import {
  BanknotesIcon,
  KeyIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { useAuthContext } from "app/contexts/auth/context";
import { Page } from "components/shared/Page";
import { LoadError } from "components/shared/Loading";
import { Button, Card, Skeleton } from "components/ui";
import { useResource } from "hooks/useResource";
import http from "server/http";
import { Sheet } from "../rent/Dialogs";
import { money } from "../rent/format";

const path = "/settlements";
const load = async () => (await http.get(path)).data.data;
const muted = "text-sm text-gray-500 dark:text-dark-300";
const row = "flex flex-wrap items-center justify-between gap-3";
const field =
  "w-full min-w-0 rounded-lg border border-gray-300 p-2.5 dark:border-dark-400 dark:bg-dark-700";
const date = (value) =>
  new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
const label = {
  Collect: "Collect deposit",
  Refund: "Refund deposit",
  Checkout: "Check out",
  History: "Statement",
};
const item = (title, value) => (
  <div className={row}>
    <span>{title}</span>
    <strong>{money(value)}</strong>
  </div>
);
const total = (rows, key) =>
  rows.reduce((sum, x) => sum + Math.round(x[key] * 100), 0) / 100;

export default function Settlements() {
  const { user } = useAuthContext();
  const allowed = ["PGAdmin", "SuperAdmin", "Tenant"].includes(user?.role);
  const student = user?.role === "Tenant";
  const {
    data: rows = [],
    reload,
    loading,
    failed,
  } = useResource(allowed ? load : null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!allowed) return <Navigate to="/dashboards/home" replace />;
  const visible = rows.filter(
    (t) =>
      (filter === "All" || (filter === "Closed") === t.settled) &&
      [t.student, t.property, t.roomNumber, t.bedNumber]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const open = (t, kind) => {
    setError("");
    setDraft({
      t,
      kind,
      requestId: crypto.randomUUID(),
      amount: kind === "Checkout" ? 0 : "",
      method: "Cash",
      note: "",
      reference: "",
      confirmed: false,
    });
  };
  const change = (values) =>
    setDraft({ ...draft, confirmed: false, ...values });
  const t = draft?.t;
  const checkout = draft?.kind === "Checkout";
  const refund = draft?.kind === "Refund";
  const amount = Number(draft?.amount || 0);
  const net = checkout
    ? (Math.round(t.rentDue * 100) +
        Math.round(amount * 100) -
        Math.round(t.depositHeld * 100)) /
      100
    : refund
      ? -amount
      : amount;
  const cashOnly = checkout && net > 0;
  const method = cashOnly ? "Cash" : draft?.method;
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { t: person, ...input } = draft;
      await http.post(path + "/" + person.id, {
        ...input,
        method,
        amount,
        expectedHeld: person.depositHeld,
        expectedRent: person.rentDue,
      });
      setDraft(null);
      toast.success(
        checkout
          ? "Checkout complete. The bed is available."
          : "Deposit statement updated.",
      );
      await reload();
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Could not confirm the transaction. Refresh and check the statement before retrying.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Deposits & checkout">
      <div className="transition-content w-full space-y-5 px-(--margin-x) py-6">
        <header className={row}>
          <div>
            <h1 className="dark:text-dark-50 text-2xl font-semibold tracking-tight text-gray-900">
              {student ? "My security deposit" : "Deposits & checkout"}
            </h1>
            <p className={muted}>
              {student
                ? "View your payments, refunds and final settlement."
                : "Manage refundable deposits and close each stay with a final statement."}
            </p>
          </div>
          <Button disabled={loading} onClick={reload}>
            Refresh
          </Button>
        </header>
        {failed ? (
          <LoadError subject="deposits" retry={reload} />
        ) : loading ? (
          <>
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                [
                  ShieldCheckIcon,
                  "Deposits held",
                  money(total(rows, "depositHeld")),
                ],
                [
                  BanknotesIcon,
                  "Total refunded",
                  money(
                    total(
                      rows.flatMap((t) => t.entries),
                      "refunded",
                    ),
                  ),
                ],
                [KeyIcon, "Checked out", rows.filter((t) => t.settled).length],
              ].map(([Icon, title, value]) => (
                <Card className="min-w-0 space-y-3 p-5" key={title}>
                  <div className={row}>
                    <span>{title}</span>
                    <Icon className="text-primary-500 size-5" />
                  </div>
                  <strong className="block text-2xl break-words">
                    {value}
                  </strong>
                </Card>
              ))}
            </div>
            {!student && (
              <div className={row}>
                <input
                  type="search"
                  className={field + " sm:max-w-sm"}
                  placeholder="Search student, property or room"
                  aria-label="Search students"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div className="flex gap-2">
                  {["All", "Active", "Closed"].map((x) => (
                    <Button
                      key={x}
                      variant="soft"
                      color={filter === x ? "primary" : "neutral"}
                      onClick={() => setFilter(x)}
                    >
                      {x}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {!visible.length && (
              <Card className="p-8 text-center">No matching stays.</Card>
            )}
            {visible.map((person) => (
              <Card key={person.id} className="space-y-4 p-5">
                <div className={row}>
                  <div className="min-w-0 break-words">
                    <strong className="text-base">{person.student}</strong>
                    <p className={muted}>
                      {[
                        person.property,
                        person.roomNumber && "Room " + person.roomNumber,
                        person.bedNumber && "Bed " + person.bedNumber,
                      ]
                        .filter(Boolean)
                        .join(" / ")}
                    </p>
                  </div>
                  {person.settled ? (
                    <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-emerald-600 dark:text-emerald-300">
                      Checked out &middot; {date(person.exitDate)}
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-6">
                      <div>
                        <p className={muted}>Deposit held</p>
                        <strong>{money(person.depositHeld)}</strong>
                      </div>
                      <div>
                        <p className={muted}>Rent due</p>
                        <strong>
                          {person.ready ? money(person.rentDue) : "Check rent"}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => open(person, "History")}>
                    Statement
                  </Button>
                  {!student && !person.settled && (
                    <>
                      <Button
                        color="primary"
                        variant="soft"
                        onClick={() => open(person, "Collect")}
                      >
                        Collect deposit
                      </Button>
                      {!!person.depositHeld && (
                        <Button onClick={() => open(person, "Refund")}>
                          Refund deposit
                        </Button>
                      )}
                      <Button
                        color="primary"
                        disabled={!person.ready || person.pending}
                        onClick={() => open(person, "Checkout")}
                      >
                        Check out
                      </Button>
                    </>
                  )}
                </div>
                {!person.settled && (person.pending || !person.ready) && (
                  <p className={muted}>
                    {person.pending
                      ? "Rent verification is pending."
                      : "Check the move-in date and monthly rent before checkout."}
                  </p>
                )}
              </Card>
            ))}
          </>
        )}
        {draft && (
          <Sheet
            title={label[draft.kind]}
            busy={busy}
            onClose={() => setDraft(null)}
          >
            <p className="mb-4 break-words">
              {t.student} &middot; {t.property}
            </p>
            {draft.kind === "History" ? (
              <div className="space-y-4">
                {item("Deposit held", t.depositHeld)}
                {!t.entries.length && <p>No deposit activity yet.</p>}
                {t.entries.map((e) => (
                  <section
                    key={e.id}
                    className="dark:border-dark-400 space-y-2 rounded-xl border border-gray-200 p-4 break-words"
                  >
                    <strong>
                      {e.kind === "Checkout"
                        ? "Final settlement"
                        : e.kind === "Collect"
                          ? "Deposit received"
                          : "Deposit refunded"}
                    </strong>
                    <p className={muted}>
                      {date(e.recordedAt)} {e.method} {e.reference}
                    </p>
                    {e.kind === "Checkout" && (
                      <>
                        <p>{[e.room, e.bed].filter(Boolean).join(" / ")}</p>
                        {item("Deposit applied or returned", e.heldBefore)}
                        {item("Rent settled", e.rentDue)}
                        {item("Other charges", e.charges)}
                      </>
                    )}
                    {e.received > 0 && item("Received", e.received)}
                    {e.refunded > 0 && item("Refunded", e.refunded)}
                    <p>{e.note}</p>
                    <p className={muted + " break-all"}>Receipt {e.id}</p>
                  </section>
                ))}
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                {item("Deposit held", t.depositHeld)}
                {checkout && (
                  <>
                    {item("Unpaid rent", t.rentDue)}
                    <p className={muted}>
                      Includes the full current month and earlier dues. The
                      deposit covers rent first. Checkout ends the stay today
                      and releases the bed.
                    </p>
                  </>
                )}
                <label className="grid gap-1">
                  {checkout ? "Other charges (INR)" : "Amount (INR)"}
                  <input
                    className={field}
                    type="number"
                    min={checkout ? 0 : 0.01}
                    step="0.01"
                    max={refund ? t.depositHeld : 99999999.99}
                    value={draft.amount}
                    required
                    onChange={(e) => change({ amount: e.target.value })}
                  />
                </label>
                <label className="grid gap-1">
                  {refund
                    ? "Refund reason"
                    : checkout && amount > 0
                      ? "Explain charges"
                      : "Notes"}
                  <input
                    className={field}
                    required={refund || (checkout && amount > 0)}
                    value={draft.note}
                    maxLength={300}
                    onChange={(e) => change({ note: e.target.value })}
                  />
                </label>
                <div className="space-y-2 rounded-xl bg-indigo-500/10 p-4">
                  {item(
                    net < 0
                      ? "Refund to student"
                      : net > 0
                        ? "Collect from student"
                        : "Nothing to exchange",
                    Math.abs(net),
                  )}
                  {item("Deposit after", checkout ? 0 : t.depositHeld + net)}
                </div>
                {net !== 0 && (
                  <>
                    {cashOnly ? (
                      <p>
                        Collect the shortfall in cash. For digital rent, verify
                        the transfer in Rent before checkout.
                      </p>
                    ) : (
                      <label className="grid gap-1">
                        Method
                        <select
                          className={field}
                          value={method}
                          onChange={(e) => change({ method: e.target.value })}
                        >
                          <option>Cash</option>
                          <option>UPI</option>
                          <option>Bank transfer</option>
                        </select>
                      </label>
                    )}
                    {method !== "Cash" && (
                      <label className="grid gap-1">
                        Transaction reference
                        <input
                          required
                          className={field}
                          maxLength={80}
                          value={draft.reference}
                          onChange={(e) =>
                            change({ reference: e.target.value })
                          }
                        />
                      </label>
                    )}
                  </>
                )}
                <label className="flex items-start gap-2">
                  <input
                    className="mt-1"
                    type="checkbox"
                    required
                    checked={draft.confirmed}
                    onChange={(e) => change({ confirmed: e.target.checked })}
                  />
                  <span>
                    {net < 0
                      ? "I have returned the refund."
                      : net > 0
                        ? "I have received the money."
                        : "I confirm the balance."}{" "}
                    {checkout && "This permanently closes the stay."}
                  </span>
                </label>
                {error && (
                  <p role="alert" className="text-rose-500">
                    {error}
                  </p>
                )}
                <Button
                  color="primary"
                  type="submit"
                  className="w-full"
                  disabled={busy || !draft.confirmed}
                >
                  {busy
                    ? "Saving..."
                    : checkout
                      ? "Confirm checkout"
                      : refund
                        ? "Record refund"
                        : "Record deposit"}
                </Button>
              </form>
            )}
          </Sheet>
        )}
      </div>
    </Page>
  );
}
