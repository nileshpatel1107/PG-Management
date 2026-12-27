import { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { toast } from "sonner";
import {
  QrCodeIcon,
  BuildingLibraryIcon,
  BanknotesIcon,
  Cog6ToothIcon,
  CheckBadgeIcon,
  ArrowUpTrayIcon,
  ArrowPathIcon,
  ClipboardDocumentIcon,
} from "@heroicons/react/24/outline";
import {
  Button,
  Card,
  Input,
  Select,
  Checkbox,
  Skeleton,
  Textarea,
} from "components/ui";
import { LoadError } from "components/shared/Loading";
import { useResource } from "hooks/useResource";
import http from "server/http";
import { Sheet } from "./Dialogs";
import { money, labelDate, labelMonth } from "./format";

const root = "/rent/transfers";
const muted = "text-xs leading-relaxed text-gray-500 dark:text-dark-300";
const panel = "rounded-xl bg-gray-50 p-4 dark:bg-dark-800";
const image = (value) => "data:image/png;base64," + value;
const methodName = (m) => (m === "UPI" ? "QR / UPI" : m);
const options = [
  ["UPI", QrCodeIcon],
  ["Bank transfer", BuildingLibraryIcon],
  ["Cash", BanknotesIcon],
];
const accountFields = [
  ["holder", "Account holder"],
  ["bank", "Bank name"],
  ["account", "Account number"],
  ["ifsc", "IFSC code"],
];

function useAction() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (task) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return {
    run,
    busy,
    alert: error && (
      <p
        role="alert"
        className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
      >
        {error}
      </p>
    ),
  };
}

async function normalize(file) {
  if (
    !["image/png", "image/jpeg"].includes(file.type) ||
    file.size > 8 * 1024 * 1024
  )
    throw new Error("Choose a PNG or JPEG up to 8 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (let edge = 1800; edge >= 600; edge -= 300) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const bytes = canvas.toDataURL("image/png").split(",")[1];
      if (bytes.length < 2796200) return bytes;
    }
    throw new Error("Crop the image and try again.");
  } finally {
    bitmap.close();
  }
}

export function Upload({ label, value, onChange, onReading }) {
  const { busy, run, alert } = useAction();
  return (
    <div className="space-y-2">
      <label className="border-primary-300 bg-primary-50/60 text-primary-700 dark:bg-primary-500/10 dark:text-primary-300 relative flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-sm focus-within:ring-2">
        <ArrowUpTrayIcon className="size-5" />
        {busy ? "Processing..." : label}
        <input
          aria-label={label}
          disabled={busy}
          type="file"
          accept="image/jpeg,image/png"
          className="absolute inset-0 w-full cursor-pointer opacity-0"
          onChange={(e) => {
            const file = e.target.files[0];
            e.target.value = "";
            if (!file) return;
            onReading(true);
            run(async () => onChange(await normalize(file))).finally(() =>
              onReading(false),
            );
          }}
        />
      </label>
      {alert}
      {value ? (
        <div className="flex items-center justify-between gap-4">
          <img
            src={image(value)}
            className="max-h-40 max-w-[65%] rounded-lg object-contain"
            alt={label + " preview"}
          />
          <button
            type="button"
            className="text-red-600 dark:text-red-300"
            onClick={() => onChange(null)}
          >
            Remove
          </button>
        </div>
      ) : (
        <p className={muted}>PNG or JPEG up to 8 MB</p>
      )}
    </div>
  );
}
Upload.propTypes = {
  label: PropTypes.string,
  value: PropTypes.string,
  onChange: PropTypes.func,
  onReading: PropTypes.func,
};

function Settings({ destination, onClose, onSaved }) {
  const [d, setD] = useState(destination || {});
  const [bank, setBank] = useState(!!d.account);
  const [reading, setReading] = useState(false);
  const { busy, run, alert } = useAction();
  return (
    <Sheet title="Payment details" busy={busy || reading} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (reading) return;
          run(async () => {
            const body = { revision: d.revision, qr: d.qr };
            if (bank)
              for (const [key] of accountFields) body[key] = d[key]?.trim();
            await http.put(root + "/destination", body);
            onSaved("Payment details updated.");
          });
        }}
      >
        <fieldset className="space-y-5" disabled={busy}>
          <p className={muted}>
            Students in this PG can see the details you publish. Check the
            recipient and account number before saving.
          </p>
          <div className="space-y-2">
            <h4 className="font-semibold">UPI QR code</h4>
            <Upload
              label="Upload QR code"
              value={d.qr}
              onReading={setReading}
              onChange={(qr) => setD((v) => ({ ...v, qr }))}
            />
          </div>
          <Checkbox
            label="Accept bank transfers"
            checked={bank}
            onChange={(e) => setBank(e.target.checked)}
          />
          {bank && (
            <div className="grid gap-3 sm:grid-cols-2">
              {accountFields.map(([key, label]) => (
                <Input
                  key={key}
                  required
                  name={key}
                  autoComplete="off"
                  label={label}
                  value={d[key] || ""}
                  maxLength={key === "account" ? 24 : key === "ifsc" ? 11 : 120}
                  onChange={(e) =>
                    setD({
                      ...d,
                      [key]:
                        key === "ifsc"
                          ? e.target.value.toUpperCase()
                          : e.target.value,
                    })
                  }
                />
              ))}
            </div>
          )}
          <p className={muted}>
            Cash is always available. Remove the QR code and turn off bank
            transfers to accept cash only.
          </p>
          {alert}
          <Button
            className="h-11 w-full"
            type="submit"
            color="primary"
            disabled={reading || busy}
          >
            {busy ? "Saving..." : "Save payment details"}
          </Button>
        </fieldset>
      </form>
    </Sheet>
  );
}
Settings.propTypes = {
  destination: PropTypes.object,
  onClose: PropTypes.func,
  onSaved: PropTypes.func,
};

function Pay({ dues, today, destination: d, onClose, onSaved }) {
  const [index, setIndex] = useState(0);
  const row = dues[index];
  const [method, setMethod] = useState(
    d?.qr ? "UPI" : d?.account ? "Bank transfer" : "Cash",
  );
  const [amount, setAmount] = useState(String(row.balance));
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState(null);
  const [reading, setReading] = useState(false);
  const { busy, run, alert } = useAction();
  const copy = async (v) => {
    try {
      await navigator.clipboard.writeText(v);
      toast.success("Copied");
    } catch {
      toast.error("Select and copy the value manually.");
    }
  };
  return (
    <Sheet title="Pay rent" busy={busy || reading} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (method === "Cash" || !proof || reading) return;
          run(async () => {
            await http.post(root, {
              month: row.month,
              method,
              paidOn,
              amount: Number(amount),
              reference,
              proof,
              revision: d.revision,
            });
            onSaved("Payment sent for verification.");
          });
        }}
      >
        <fieldset className="min-w-0 space-y-4" disabled={busy}>
          <Select
            label="Billing month and balance"
            aria-label="Billing month and balance"
            value={index}
            data={dues.map((r, i) => ({
              value: i,
              label: labelMonth(r.month) + " / " + money(r.balance),
            }))}
            onChange={(e) => {
              const i = Number(e.target.value);
              setIndex(i);
              setAmount(String(dues[i].balance));
              setPaidOn(today);
            }}
          />
          <div className="grid grid-cols-3 gap-2">
            {options.map(([key, Icon]) => {
              const enabled =
                key === "Cash" || (key === "UPI" ? d?.qr : d?.account);
              return (
                <button
                  type="button"
                  key={key}
                  disabled={!enabled || reading}
                  aria-pressed={key === method}
                  className="aria-pressed:border-primary-500 aria-pressed:bg-primary-50 aria-pressed:text-primary-700 dark:border-dark-400 dark:aria-pressed:bg-primary-500/15 dark:aria-pressed:text-primary-300 grid min-h-20 place-items-center gap-1 rounded-xl border border-gray-200 p-2 text-xs font-medium transition-colors disabled:opacity-50"
                  onClick={() => setMethod(key)}
                >
                  <Icon className="size-6" />
                  {methodName(key)}
                  {!enabled && <span className="text-[10px]">Unavailable</span>}
                </button>
              );
            })}
          </div>
          {method === "Cash" ? (
            <div className={panel}>
              <p className="font-semibold">Pay your PG admin in person</p>
              <p className="mt-2">
                Hand over the cash for {labelMonth(row.month)}. Your admin will
                confirm the amount received and issue your receipt. No upload is
                needed.
              </p>
            </div>
          ) : (
            <>
              {method === "UPI" ? (
                <div className={panel + " text-center"}>
                  <img
                    className="mx-auto max-h-56 max-w-full rounded-xl"
                    src={image(d.qr)}
                    alt="PG payment QR code"
                  />
                  <a
                    className="text-primary-600 dark:text-primary-300 mt-2 inline-block font-medium"
                    href={image(d.qr)}
                    download="rent-qr.png"
                  >
                    Save QR code
                  </a>
                </div>
              ) : (
                <dl className={panel + " space-y-2"}>
                  {accountFields.map(([key, label]) => (
                    <div
                      className="flex items-center justify-between gap-3"
                      key={key}
                    >
                      <dt className={muted}>{label}</dt>
                      <dd className="flex min-w-0 items-center gap-2 text-right font-medium wrap-anywhere">
                        {d[key]}
                        <button
                          type="button"
                          className="shrink-0 p-1"
                          aria-label={"Copy " + label}
                          onClick={() => copy(d[key])}
                        >
                          <ClipboardDocumentIcon className="size-4" />
                        </button>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className={muted}>
                Pay in your banking app first. Confirm the recipient with your
                PG admin. Upload the successful transfer only, with unrelated
                details hidden.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Amount paid (INR)"
                  name="amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max={row.balance}
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <Input
                  label="Payment date"
                  type="date"
                  min={row.dueFrom}
                  max={today}
                  required
                  value={paidOn}
                  onChange={(e) => setPaidOn(e.target.value)}
                />
              </div>
              <Input
                label="Transaction reference"
                name="reference"
                placeholder="UTR or transaction ID"
                autoComplete="off"
                maxLength={80}
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
              <Upload
                label="Upload payment screenshot"
                value={proof}
                onChange={setProof}
                onReading={setReading}
              />
              {alert}
              <Button
                type="submit"
                color="primary"
                disabled={busy || reading || !proof || !reference.trim()}
                className="h-11 w-full"
              >
                {busy ? "Submitting..." : "Submit for verification"}
              </Button>
              <p className={muted}>
                Your balance updates and a receipt appears after approval.
              </p>
            </>
          )}
        </fieldset>
      </form>
    </Sheet>
  );
}
Pay.propTypes = {
  ...Settings.propTypes,
  dues: PropTypes.array,
  today: PropTypes.string,
};

function Review({ item: t, student, onClose, onSaved }) {
  const load = useCallback(
    async () => (await http.get(root + "/" + t.id + "/proof")).data.data,
    [t.id],
  );
  const { data, failed, reload } = useResource(load);
  const [reject, setReject] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const { busy, run, alert } = useAction();
  return (
    <Sheet
      title={student ? "Submission details" : "Verify payment"}
      busy={busy}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className={panel + " space-y-1 wrap-anywhere"}>
          <p className="font-medium">
            {t.student} / {labelMonth(t.month)}
          </p>
          <p className="text-2xl font-semibold">{money(t.amount)}</p>
          <p>
            {methodName(t.method)} &middot; {labelDate(t.paidOn)}
          </p>
          <p className="font-mono">{t.reference}</p>
          <p>
            {t.status}
            {t.reason && " - " + t.reason}
          </p>
        </div>
        {failed ? (
          <LoadError subject="payment proof" retry={reload} />
        ) : !data ? (
          <Skeleton className="h-60 rounded-xl" />
        ) : (
          <img
            src={image(data)}
            className="mx-auto max-w-full rounded-xl"
            alt="Payment screenshot"
          />
        )}
        {!student && t.status === "Pending" && (
          <>
            {reject ? (
              <Textarea
                label="Reason for rejection"
                rows={3}
                maxLength={300}
                placeholder="Tell the student what to correct"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            ) : (
              <Checkbox
                label="I checked the reference and confirmed this amount reached the PG account."
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
            )}
            {alert}
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                variant="outlined"
                disabled={busy}
                onClick={() => setReject(!reject)}
              >
                {reject ? "Back" : "Reject"}
              </Button>
              <Button
                color={reject ? "error" : "primary"}
                disabled={
                  busy || (reject ? !reason.trim() : !confirmed || !data)
                }
                onClick={() =>
                  run(async () => {
                    const result = await http.post(
                      root + "/" + t.id + "/review",
                      { approve: !reject, reason },
                    );
                    onSaved(
                      reject ? "Payment rejected." : "Payment verified.",
                      result.data.data,
                    );
                  })
                }
              >
                {busy
                  ? "Saving..."
                  : reject
                    ? "Confirm rejection"
                    : "Approve & issue receipt"}
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
Review.propTypes = {
  student: PropTypes.bool,
  item: PropTypes.object,
  onClose: PropTypes.func,
  onSaved: PropTypes.func,
};

const fetchList = async () => (await http.get(root)).data.data;
export function Transfers({ dues, today, student, onReceipt, refresh }) {
  const { data, loading, failed, reload } = useResource(fetchList);
  const [dialog, setDialog] = useState(null);
  useEffect(() => {
    if (dialog) return;
    const sync = () => {
      reload();
      refresh();
    };
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, [dialog, reload, refresh]);
  const [expanded, setExpanded] = useState(false);
  const { run, busy, alert } = useAction();
  const onClose = () => setDialog(null);
  const onSaved = (message, receipt) => {
    onClose();
    toast.success(message);
    reload();
    refresh();
    if (receipt) onReceipt(receipt);
  };
  if (failed) return <LoadError subject="payment options" retry={reload} />;
  if (!data) return <Skeleton className="h-28 rounded-xl" />;
  const { destination, items } = data;
  const pending = items.filter((t) => t.status === "Pending");
  const openDues = dues.filter(
    (d) => !pending.some((t) => t.month === d.month),
  );
  const common = { onClose, onSaved };
  const limit = Math.max(3, pending.length);
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-primary-50 text-primary-600 dark:bg-primary-500/10 dark:text-primary-300 grid size-11 shrink-0 place-items-center rounded-xl">
            <CheckBadgeIcon className="size-6" />
          </span>
          <div>
            <h3 className="dark:text-dark-50 font-semibold text-gray-900">
              {student ? "Rent payments" : "Payment verification"}
            </h3>
            <p className={muted}>
              {pending.length
                ? pending.length + " awaiting verification across all months"
                : student
                  ? "Only confirmed payments reduce your dues."
                  : "No transfers waiting for review."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            isIcon
            variant="flat"
            className="size-10"
            disabled={loading}
            aria-label="Refresh payments"
            onClick={() => {
              reload();
              refresh();
            }}
          >
            <ArrowPathIcon
              className={"size-4 " + (loading ? "animate-spin" : "")}
            />
          </Button>
          {student ? (
            <Button
              className="h-10 gap-2"
              color="primary"
              disabled={!openDues.length || loading}
              onClick={() =>
                setDialog({ type: "pay", dues: openDues, destination })
              }
            >
              <QrCodeIcon className="size-5" />
              Pay rent
            </Button>
          ) : (
            <Button
              variant="outlined"
              className="h-10 gap-2"
              onClick={() => setDialog({ type: "settings" })}
            >
              <Cog6ToothIcon className="size-5" />
              Payment details
            </Button>
          )}
        </div>
      </div>
      {!student && (
        <p className={muted + " px-5 pb-4"}>
          {[
            destination?.qr && "QR / UPI",
            destination?.account && "Bank transfer",
            "Cash",
          ]
            .filter(Boolean)
            .join(" / ")}{" "}
          available to students. Record cash after collecting it in person.
        </p>
      )}
      {items.slice(0, expanded ? items.length : limit).map((t) => (
        <div
          key={t.id}
          className="border-gray-150 dark:border-dark-500 flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3"
        >
          <div className="min-w-0 grow wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {student ? labelMonth(t.month) : t.student}
              <span
                className={
                  "rounded-full px-2 py-1 text-xs " +
                  (t.status === "Pending"
                    ? "bg-amber-100 text-amber-900"
                    : t.status === "Rejected"
                      ? "bg-red-100 text-red-900"
                      : "bg-emerald-100 text-emerald-900")
                }
              >
                {t.status}
              </span>
            </div>
            <p className={muted + " mt-1"}>
              {!student && labelMonth(t.month) + " / "}
              {methodName(t.method)} &middot; {labelDate(t.paidOn)} &middot;{" "}
              {t.reference}
            </p>
            {t.reason && (
              <p className="mt-1 text-sm text-red-600 dark:text-red-300">
                {t.reason}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="me-2 font-semibold tabular-nums">
              {money(t.amount)}
            </span>
            <Button
              color="primary"
              variant="soft"
              onClick={() => setDialog({ type: "proof", item: t })}
            >
              {!student && t.status === "Pending" ? "Review" : "View proof"}
            </Button>
            {t.receiptId && (
              <Button
                disabled={busy}
                variant="outlined"
                onClick={() =>
                  run(async () =>
                    onReceipt(
                      (await http.get("/rent/receipts/" + t.receiptId)).data
                        .data,
                    ),
                  )
                }
              >
                Receipt
              </Button>
            )}
          </div>
        </div>
      ))}
      {items.length > limit && (
        <button
          className="text-primary-600 dark:text-primary-300 w-full p-3 text-sm"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show less" : "Show all " + items.length + " transfers"}
        </button>
      )}
      {alert}
      {dialog?.type === "settings" && (
        <Settings destination={destination} {...common} />
      )}
      {dialog?.type === "pay" && (
        <Pay
          dues={dialog.dues}
          today={today}
          destination={dialog.destination}
          {...common}
        />
      )}
      {dialog?.type === "proof" && (
        <Review item={dialog.item} student={student} {...common} />
      )}
    </Card>
  );
}
Transfers.propTypes = {
  dues: PropTypes.array,
  today: PropTypes.string,
  student: PropTypes.bool,
  onReceipt: PropTypes.func,
  refresh: PropTypes.func,
};
