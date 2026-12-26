import { useRef, useState } from "react";
import PropTypes from "prop-types";
import {
  Dialog,
  DialogPanel,
  DialogTitle,
  DialogBackdrop,
} from "@headlessui/react";
import {
  XMarkIcon,
  CheckBadgeIcon,
  PrinterIcon,
  BanknotesIcon,
  CreditCardIcon,
  BuildingLibraryIcon,
  QrCodeIcon,
} from "@heroicons/react/24/outline";
import { Button, Input, Select, GhostSpinner } from "components/ui";
import { rentApi } from "server/api";
import { bedLabel, money, labelDate, labelMonth, methods } from "./format";

const icons = [BanknotesIcon, QrCodeIcon, BuildingLibraryIcon, CreditCardIcon];

export function Sheet({ title, children, onClose, busy, receipt }) {
  return (
    <Dialog
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="rent-layer relative z-[110]"
    >
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm data-closed:opacity-0 motion-safe:transition-opacity motion-safe:duration-200 print:hidden"
      />
      <div className="rent-layer fixed inset-0 overflow-y-auto">
        <div className="rent-layer flex min-h-full items-end justify-center sm:items-center sm:p-5">
          <DialogPanel
            transition
            className={
              "dark:bg-dark-700 dark:text-dark-100 w-full max-w-lg rounded-t-2xl bg-white p-5 text-sm text-gray-700 shadow-2xl data-closed:translate-y-3 data-closed:opacity-0 motion-safe:transition motion-safe:duration-200 sm:rounded-2xl sm:p-6 " +
              (receipt ? "rent-receipt" : "")
            }
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <DialogTitle className="dark:text-dark-50 text-lg font-semibold text-gray-900">
                {title}
              </DialogTitle>
              <Button
                variant="flat"
                isIcon
                className="size-9 rounded-full print:hidden"
                aria-label="Close dialog"
                disabled={busy}
                onClick={onClose}
              >
                <XMarkIcon className="size-5" />
              </Button>
            </div>
            {children}
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
Sheet.propTypes = {
  title: PropTypes.string.isRequired,
  children: PropTypes.node,
  onClose: PropTypes.func.isRequired,
  busy: PropTypes.bool,
  receipt: PropTypes.bool,
};

export function Receipt({ payment: r, onClose }) {
  const details = [
    ["Student", r.student],
    ["Room & bed", bedLabel(r)],
    ["Billing month", labelMonth(r.month)],
    ["Payment date", labelDate(r.paidOn)],
    ["Payment method", r.method],
    ["Reference", r.reference],
    ["Received by", r.collector],
    ["Monthly rent", money(r.rent)],
    ["Balance after payment", money(r.balanceAfter)],
  ];
  const print = () => {
    const old = document.title;
    document.title = "Rent receipt " + r.number;
    window.print();
    document.title = old;
  };
  return (
    <Sheet title="Payment receipt" onClose={onClose} receipt>
      <div className="text-center wrap-anywhere">
        <p className="font-semibold">{r.property}</p>
        <p className="dark:text-dark-300 mt-1 text-xs text-gray-500">
          {r.address}
        </p>
        <div className="my-5 space-y-1 rounded-xl bg-emerald-50 py-4 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <p className="flex items-center justify-center gap-1.5 text-xs font-medium">
            <CheckBadgeIcon className="size-5" />
            Payment received
          </p>
          <p className="text-3xl font-bold tracking-tight">{money(r.amount)}</p>
          <p className="font-mono text-xs">{r.number}</p>
        </div>
      </div>
      <dl className="space-y-3">
        {details
          .filter(([, v]) => v)
          .map(([label, value]) => (
            <div
              key={label}
              className="dark:last:border-dark-400 flex justify-between gap-4 last:border-t last:border-dashed last:border-gray-300 last:pt-3"
            >
              <dt className="dark:text-dark-300 shrink-0 text-gray-500">
                {label}
              </dt>
              <dd className="text-end font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
      </dl>
      <Button
        color="primary"
        className="mt-6 h-11 w-full gap-2 print:hidden"
        onClick={print}
      >
        <PrinterIcon className="size-5" />
        Print / Save PDF
      </Button>
    </Sheet>
  );
}
Receipt.propTypes = {
  payment: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
};

const keyOf = (row) => row.tenantId + row.month;

export function RentForm({
  row,
  dues,
  today,
  onClose,
  onSaved,
  setup = false,
  cashOnly = false,
}) {
  const [selected, setSelected] = useState(row);
  const [amount, setAmount] = useState(
    setup || !row ? "" : String(row.balance),
  );
  const [method, setMethod] = useState("Cash");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const inFlight = useRef(false);
  const remaining = selected
    ? Math.round(selected.balance * 100) - Math.round(Number(amount) * 100)
    : 0;
  const submit = async (e) => {
    e.preventDefault();
    if (!selected || inFlight.current) return;
    setError("");
    if (!setup && method !== "Cash" && !reference.trim())
      return setError("Enter the transaction reference.");
    const value = Number(amount);
    if (
      !Number.isFinite(value) ||
      value < (setup ? 0 : 0.01) ||
      (!setup && remaining < 0)
    )
      return setError("Check the amount and try again.");
    inFlight.current = true;
    setBusy(true);
    try {
      if (setup) {
        await rentApi.setRate(selected.tenantId, value);
        onSaved();
      } else {
        const fields = {
          tenantId: selected.tenantId,
          month: selected.month,
          amount: value,
          expectedBalance: selected.balance,
          paidOn,
          method,
          reference: method === "Cash" ? null : reference.trim(),
        };
        const key = JSON.stringify(fields);
        if (request.current?.key !== key)
          request.current = { key, id: crypto.randomUUID() };
        const receipt = await rentApi.receive({
          ...fields,
          requestId: request.current.id,
        });
        onSaved(receipt);
      }
    } catch (err) {
      setError(
        err.status
          ? err.message
          : setup
            ? "Could not save the rent. Refresh and check the student profile."
            : "Could not confirm the payment. Check receipts before retrying.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={
        setup
          ? "Set monthly rent"
          : cashOnly
            ? "Record cash payment"
            : "Record payment"
      }
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          {!row && (
            <Select
              label="Student and billing month"
              aria-label="Student and billing month"
              required
              data={[
                {
                  label: "Select an outstanding balance",
                  value: "",
                  disabled: true,
                },
                ...dues.map((item) => ({
                  value: keyOf(item),
                  label: [
                    item.student,
                    labelMonth(item.month),
                    money(item.balance),
                    item.property,
                    item.email,
                  ].join(" · "),
                })),
              ]}
              value={selected ? keyOf(selected) : ""}
              onChange={(e) => {
                const next = dues.find((r) => keyOf(r) === e.target.value);
                setSelected(next);
                setAmount(String(next.balance));
                setError("");
              }}
            />
          )}
          {selected && (
            <>
              <div className="dark:bg-dark-800 rounded-xl bg-gray-50 p-4 wrap-anywhere">
                <p className="font-semibold">{selected.student}</p>
                <p className="mt-1 text-xs">
                  {[selected.email, selected.property, bedLabel(selected)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {!setup && (
                  <div className="dark:border-dark-500 mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-gray-200 pt-3">
                    <span>{labelMonth(selected.month)} balance</span>
                    <strong className="text-lg">
                      {money(selected.balance)}
                    </strong>
                  </div>
                )}
              </div>
              <Input
                autoFocus
                label={setup ? "Monthly rent (INR)" : "Amount received (INR)"}
                name="amount"
                type="number"
                inputMode="decimal"
                className="text-lg font-medium"
                prefix={<span>₹</span>}
                required
                min={setup ? 0 : 0.01}
                max={setup ? 99999999.99 : selected.balance}
                step=".01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              {setup ? (
                <p className="text-xs">
                  Applies from this month. Future months use this rent until the
                  student profile is updated.
                </p>
              ) : (
                <>
                  <div className="-mt-2 flex justify-between gap-2 text-xs">
                    <span role="status">
                      {remaining < 0
                        ? "Amount exceeds the balance"
                        : amount
                          ? "Balance after payment  " + money(remaining / 100)
                          : "Enter a full or partial payment"}
                    </span>
                    <button
                      type="button"
                      className="text-primary-600 dark:text-primary-400 shrink-0 font-medium"
                      onClick={() => setAmount(String(selected.balance))}
                    >
                      Full balance
                    </button>
                  </div>
                  {!cashOnly && (
                    <fieldset>
                      <legend className="mb-2">Payment method</legend>
                      <div className="grid grid-cols-4 gap-1.5">
                        {methods.map((name, i) => {
                          const Icon = icons[i];
                          return (
                            <label
                              key={name}
                              className="relative cursor-pointer"
                            >
                              <input
                                type="radio"
                                name="method"
                                checked={method === name}
                                onChange={() => setMethod(name)}
                                className="peer sr-only"
                              />
                              <span className="peer-checked:border-primary-500 peer-checked:bg-primary-50 peer-checked:text-primary-700 dark:border-dark-400 dark:peer-checked:bg-primary-500/15 dark:peer-checked:text-primary-300 flex h-20 flex-col items-center justify-center gap-1 rounded-lg border border-gray-200 px-1 text-center text-xs peer-focus-visible:ring-2 motion-safe:transition-colors">
                                <Icon className="size-5" />
                                {name}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Payment date"
                      type="date"
                      required
                      value={paidOn}
                      min={selected.dueFrom}
                      max={today}
                      onChange={(e) => setPaidOn(e.target.value)}
                    />
                    {method !== "Cash" && (
                      <Input
                        label="Transaction reference"
                        name="reference"
                        placeholder="UTR or transaction ID"
                        required
                        maxLength={80}
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                      />
                    )}
                  </div>
                  <p className="dark:text-dark-300 text-xs text-gray-500">
                    {cashOnly
                      ? "Confirm you received this cash in person. Issuing a receipt immediately reduces the balance."
                      : "Record only money already received. This issues a permanent receipt and does not charge the student."}
                  </p>
                </>
              )}
            </>
          )}
        </fieldset>
        {error && (
          <p
            className="mt-3 text-sm text-red-600 dark:text-red-400"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outlined" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            color="primary"
            className="gap-2"
            disabled={busy || !selected}
            aria-busy={busy}
          >
            {busy && <GhostSpinner className="size-4 border-2" />}
            {busy ? "Saving..." : setup ? "Save rent" : "Issue receipt"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
RentForm.propTypes = {
  row: PropTypes.object,
  dues: PropTypes.array.isRequired,
  today: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
  setup: PropTypes.bool,
  cashOnly: PropTypes.bool,
};
