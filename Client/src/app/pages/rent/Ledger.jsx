import { useState } from "react";
import {
  Dialog,
  DialogPanel,
  DialogTitle,
  DialogBackdrop,
} from "@headlessui/react";
import { toast } from "sonner";
import http from "server/http";
import PropTypes from "prop-types";
import {
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MagnifyingGlassIcon,
  DocumentTextIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { Avatar, Badge, Button, Card, Input, Select } from "components/ui";
import {
  bedLabel,
  labelDate,
  labelMonth,
  money,
  status,
  methods,
} from "./format";

const colors = {
  Paid: "success",
  Partial: "warning",
  Unpaid: "error",
  "No rent": "neutral",
  "Not set": "neutral",
};
const rowGrid =
  "grid min-w-0 items-center gap-3 @3xl:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_5rem_8.75rem]";
const text = "text-gray-800 dark:text-dark-100";
const sub = "text-xs text-gray-500 dark:text-dark-300";

function Remind({ row, disabled }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await http.post("/notifications/rent/" + row.tenantId);
      toast.success("Reminder added to the student's inbox.");
      setOpen(false);
    } catch (e) {
      toast.error(
        e.response?.data?.message ||
          "Could not send reminder. Refresh and try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        disabled={disabled}
        aria-label={"Remind " + row.student}
        title="Send rent reminder"
        className="text-primary-600 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-dark-500 grid size-9 shrink-0 place-items-center rounded-lg"
        onClick={() => setOpen(true)}
      >
        <BellIcon className="size-5" />
      </button>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        className="relative z-100"
      >
        <DialogBackdrop className="fixed inset-0 bg-gray-950/45 backdrop-blur-sm" />
        <div className="fixed inset-0 grid place-items-center overflow-y-auto p-4">
          <DialogPanel
            transition
            className="dark:bg-dark-800 w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl data-closed:scale-95 data-closed:opacity-0 motion-safe:transition"
          >
            <BellIcon className="bg-primary-500/10 text-primary-500 mb-4 size-10 rounded-xl p-2" />
            <DialogTitle className="text-lg font-semibold">
              Send rent reminder?
            </DialogTitle>
            <p className="mt-2 text-sm break-words">
              We will notify <strong>{row.student}</strong> about their total
              unpaid rent across all months. Email is included when enabled.
            </p>
            <p className="dark:text-dark-300 mt-3 text-xs text-gray-500">
              Limit of one reminder per student per day.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outlined"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button color="primary" disabled={busy} onClick={send}>
                {busy ? "Sending..." : "Send reminder"}
              </Button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}
Remind.propTypes = {
  row: PropTypes.object.isRequired,
  disabled: PropTypes.bool,
};

function Person({ row, student }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {row.number ? (
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
          <DocumentTextIcon className="size-5" />
        </span>
      ) : (
        <Avatar
          size={10}
          name={row.student}
          initialColor="auto"
          initialVariant="soft"
        />
      )}
      <div className="min-w-0">
        <div className={"font-medium wrap-anywhere " + text}>
          {row.number || (student ? labelMonth(row.month) : row.student)}
        </div>
        <div className={"mt-0.5 wrap-anywhere " + sub}>
          {[
            row.number && !student && row.student,
            row.property,
            bedLabel(row) ||
              (!student && row.email !== row.student && row.email),
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
        {row.archived && <div className={sub}>Archived</div>}
      </div>
    </div>
  );
}
Person.propTypes = {
  row: PropTypes.object.isRequired,
  student: PropTypes.bool.isRequired,
};

function Field({ label, children, emphasis }) {
  return (
    <div className="min-w-0 wrap-anywhere">
      <dt className={sub + " mb-1 @3xl:sr-only"}>{label}</dt>
      <dd className={emphasis ? "font-semibold " + text : ""}>{children}</dd>
    </div>
  );
}
Field.propTypes = {
  label: PropTypes.string.isRequired,
  children: PropTypes.node,
  emphasis: PropTypes.bool,
};

const limit = 10;

export function Ledger({
  data,
  student,
  tab,
  onTab,
  dues,
  onCollect,
  onReceipt,
  onRate,
  disabled,
  receiptFilter,
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const receipts = tab === "Receipts";
  const pending = tab === "Pending dues";
  const source = receipts ? data.receipts : pending ? dues : data.rows;
  const tabs = [student ? "My rent" : "Students", "Pending dues", "Receipts"];
  const fields = receipts
    ? ["Receipt", "Paid on", "Rent month", "Amount", "Method", ""]
    : [
        student ? "Rent month" : "Student",
        "Rent",
        "Paid",
        "Balance",
        "Status",
        "",
      ];
  const matches = source.filter(
    (r) =>
      (!receiptFilter || r.tenantId === receiptFilter) &&
      (!filter || (receipts ? r.method : status(r)) === filter) &&
      [
        r.student,
        r.email,
        r.room,
        r.bed,
        r.property,
        r.number,
        r.reference,
        labelMonth(r.month),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const start =
    Math.min(page, Math.max(0, Math.ceil(matches.length / limit) - 1)) * limit;
  const current = data.month.slice(0, 7) === data.today.slice(0, 7);
  const noRows = receipts
    ? "No receipts for this billing month."
    : pending
      ? "No outstanding balances through this month."
      : "No rent records for this month.";
  return (
    <Card className="@container min-w-0 overflow-hidden text-sm">
      <div className="border-gray-150 dark:border-dark-500 flex gap-4 border-b px-4 sm:gap-6 sm:px-5">
        {tabs.map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => onTab(name)}
            className={
              "min-h-14 border-b-2 text-xs font-medium motion-safe:transition-colors sm:text-sm " +
              (name === tab
                ? "border-primary-600 text-primary-600 dark:border-primary-400 dark:text-primary-400"
                : "hover:text-primary-500 border-transparent")
            }
          >
            {name}
            {name === "Pending dues" && dues.length > 0 && (
              <span className="ms-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                {dues.length}
              </span>
            )}
          </button>
        ))}
      </div>
      {(!student || source.length > 5) && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
          <div className="w-full @xl:max-w-xs">
            <Input
              type="search"
              aria-label="Search ledger"
              prefix={<MagnifyingGlassIcon className="size-4" />}
              placeholder={
                receipts
                  ? "Search receipts or references"
                  : "Search student, email or room"
              }
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <div className="flex w-full items-center justify-between gap-3 @xl:w-auto">
            <span className={sub}>
              {matches.length} {matches.length === 1 ? "result" : "results"}
            </span>
            <div className="w-40">
              <Select
                aria-label={receipts ? "Payment method" : "Rent status"}
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(0);
                }}
                data={[
                  {
                    value: "",
                    label: receipts ? "All methods" : "All statuses",
                  },
                  ...(receipts
                    ? methods
                    : pending
                      ? ["Partial", "Unpaid"]
                      : Object.keys(colors)),
                ]}
              />
            </div>
          </div>
        </div>
      )}
      {receiptFilter && (
        <button
          className="text-primary-600 dark:text-primary-400 mx-5 my-3 text-start underline"
          onClick={() => onTab("Receipts")}
        >
          Show all receipts
        </button>
      )}
      {pending && (
        <p className="px-5 py-3 text-xs">
          <strong className="text-sm">
            {money(data.summary.pending + data.summary.earlierDues)}
          </strong>{" "}
          outstanding through {labelMonth(data.month)}. Oldest balances first.
        </p>
      )}
      {matches.length === 0 ? (
        <div className="grid justify-items-center gap-3 px-6 py-12 text-center">
          {pending && !source.length ? (
            <CheckCircleIcon className="size-10 text-emerald-500" />
          ) : (
            <DocumentTextIcon className="size-10 text-gray-400" />
          )}
          <p>
            {source.length
              ? "No matches. Try a different search or filter."
              : noRows}
          </p>
          {source.length > 0 && (
            <Button
              variant="outlined"
              onClick={() => {
                setQuery("");
                setFilter("");
                setPage(0);
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <>
          <div
            aria-hidden="true"
            className={
              rowGrid +
              " dark:bg-dark-800 dark:text-dark-300 hidden bg-gray-50 px-5 py-3 text-xs font-medium text-gray-500 @3xl:grid"
            }
          >
            {fields.map((name, i) => (
              <span key={i}>{name}</span>
            ))}
          </div>
          <ul className="divide-gray-150 dark:divide-dark-500 divide-y">
            {matches.slice(start, start + limit).map((row) => {
              const state = receipts ? null : status(row);
              const paidReceipts =
                !receipts &&
                data.receipts.filter(
                  (r) => r.tenantId === row.tenantId && r.month === row.month,
                );
              return (
                <li
                  key={row.id || row.tenantId + row.month}
                  className={
                    rowGrid +
                    " dark:hover:bg-dark-600/40 px-4 py-4 hover:bg-gray-50 motion-safe:transition-colors sm:px-5"
                  }
                >
                  <div className="min-w-0">
                    <Person row={row} student={student} />
                    {pending && !student && (
                      <span className="ms-[3.25rem] text-xs text-amber-700 dark:text-amber-300">
                        {labelMonth(row.month)}
                      </span>
                    )}
                  </div>
                  <dl className="grid grid-cols-3 gap-3 tabular-nums @3xl:contents">
                    {receipts ? (
                      <>
                        <Field label="Paid on">{labelDate(row.paidOn)}</Field>
                        <Field label="Rent month">
                          {labelMonth(row.month)}
                        </Field>
                        <Field label="Amount" emphasis>
                          {money(row.amount)}
                        </Field>
                      </>
                    ) : (
                      <>
                        <Field label="Rent">{money(row.rent)}</Field>
                        <Field label="Paid">{money(row.paid)}</Field>
                        <Field label="Balance" emphasis>
                          {row.rent == null ? "—" : money(row.balance)}
                        </Field>
                      </>
                    )}
                  </dl>
                  <div className="flex items-center justify-between gap-2 @3xl:contents">
                    <div>
                      {receipts ? (
                        <span className={sub}>{row.method}</span>
                      ) : (
                        <Badge
                          color={colors[state]}
                          variant="soft"
                          className="rounded-full"
                        >
                          {state}
                        </Badge>
                      )}
                    </div>
                    <div className="flex justify-end">
                      {receipts ? (
                        <Button
                          variant="outlined"
                          className="h-9 gap-1.5"
                          onClick={() => onReceipt(row)}
                        >
                          View <DocumentTextIcon className="size-4" />
                        </Button>
                      ) : !student && row.balance > 0 ? (
                        <>
                          {!row.archived && (
                            <Remind row={row} disabled={disabled} />
                          )}
                          <Button
                            variant="soft"
                            color="primary"
                            className="h-9 min-w-24"
                            aria-label={
                              "Collect from " +
                              row.student +
                              " for " +
                              labelMonth(row.month)
                            }
                            disabled={disabled}
                            onClick={() => onCollect(row)}
                          >
                            Collect
                          </Button>
                        </>
                      ) : !student &&
                        row.rent == null &&
                        current &&
                        !row.archived ? (
                        <Button
                          variant="outlined"
                          className="h-9"
                          disabled={disabled}
                          onClick={() => onRate(row)}
                        >
                          Set rent
                        </Button>
                      ) : paidReceipts.length > 0 ? (
                        <Button
                          variant="flat"
                          color="primary"
                          className="h-9"
                          aria-label={"View receipts for " + row.student}
                          onClick={() =>
                            paidReceipts.length === 1
                              ? onReceipt(paidReceipts[0])
                              : onTab("Receipts", row.tenantId)
                          }
                        >
                          Receipt{paidReceipts.length > 1 ? "s" : ""}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {matches.length > limit && (
            <div className="border-gray-150 dark:border-dark-500 flex items-center justify-between border-t px-5 py-3">
              <span>
                {start + 1}–{Math.min(start + limit, matches.length)} of{" "}
                {matches.length}
              </span>
              <div className="flex gap-2">
                {[-1, 1].map((n) => (
                  <Button
                    key={n}
                    variant="outlined"
                    isIcon
                    className="size-9"
                    aria-label={n < 0 ? "Previous page" : "Next page"}
                    disabled={n < 0 ? !start : start + limit >= matches.length}
                    onClick={() => setPage(start / limit + n)}
                  >
                    {n < 0 ? (
                      <ChevronLeftIcon className="size-4" />
                    ) : (
                      <ChevronRightIcon className="size-4" />
                    )}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

Ledger.propTypes = {
  data: PropTypes.object.isRequired,
  student: PropTypes.bool.isRequired,
  tab: PropTypes.string.isRequired,
  onTab: PropTypes.func.isRequired,
  dues: PropTypes.array.isRequired,
  onCollect: PropTypes.func.isRequired,
  onRate: PropTypes.func.isRequired,
  onReceipt: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  receiptFilter: PropTypes.string,
};
