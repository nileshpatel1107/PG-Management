import { useState } from "react";
import PropTypes from "prop-types";
import {
  AdjustmentsHorizontalIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import { toast } from "sonner";
import { Card, Button } from "components/ui";
import http from "server/http";
import { Sheet } from "../rent/Dialogs";
import { money, labelMonth, currentMonth } from "../rent/format";

const row = "flex flex-wrap items-center justify-between gap-3";
const muted = "text-sm text-gray-500 dark:text-dark-300";
const field =
  "w-full min-w-0 rounded-lg border border-gray-300 p-2.5 dark:border-dark-400 dark:bg-dark-700";
const tones = {
  "On track": ["bg-emerald-500", "text-emerald-700 dark:text-emerald-300"],
  "Near limit": ["bg-amber-500", "text-amber-700 dark:text-amber-300"],
  "Limit reached": ["bg-orange-500", "text-orange-700 dark:text-orange-300"],
  "Over budget": ["bg-rose-500", "text-rose-700 dark:text-rose-300"],
};
const path = "/finance/budgets";
export default function Budgets({ report, types, reload }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { period, budgets, sites, name, categories } = report;
  const open = (b) => {
    setError("");
    setDraft(
      b
        ? { ...b, specific: !!b.category }
        : {
            pgId: sites.length === 1 ? sites[0].id : "",
            category: "",
            specific: false,
            amount: "",
            warningPercent: 80,
          },
    );
  };
  const set = (values) => setDraft({ ...draft, ...values });
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (draft.specific && !draft.category.trim())
      return setError("Choose a category or enter a new one.");
    setBusy(true);
    try {
      const body = {
        pgId: draft.pgId,
        month: period,
        category: draft.category.trim(),
        amount: Number(draft.amount),
        warningPercent: Number(draft.warningPercent),
        revision: draft.revision,
      };
      if (draft.remove)
        await http.delete(path + "/" + draft.id, {
          params: { revision: draft.revision },
        });
      else if (draft.id) await http.put(path + "/" + draft.id, body);
      else await http.post(path, body);
      toast.success(draft.remove ? "Budget removed" : "Budget saved");
      setDraft(null);
      await reload();
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Could not save the budget. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  if (!sites.length) return null;
  return (
    <Card className="space-y-4 p-5">
      <div className={row}>
        <div>
          <h2 className="dark:text-dark-50 text-base font-semibold text-gray-900">
            Monthly budgets
          </h2>
          <p className={muted}>
            Payments in {labelMonth(period)}, including major purchases.
            Category limits overlap the total.
          </p>
        </div>
        <Button
          color="primary"
          variant="soft"
          className="gap-2"
          onClick={() => open()}
        >
          <PlusIcon className="size-4" />
          Add budget
        </Button>
      </div>
      {budgets.length === 0 ? (
        <p className="rounded-xl bg-indigo-500/5 p-4">
          Set a spending limit for the whole property or a category like
          electricity. Choose when to receive a warning.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {budgets.map((b) => {
            const [color, tone] = tones[b.status];
            const pct =
              Math.floor(
                (Math.round(b.spent * 100) * 1000) / Math.round(b.amount * 100),
              ) / 10;
            const left =
              (Math.round(b.amount * 100) - Math.round(b.spent * 100)) / 100;
            return (
              <div
                key={b.id}
                className="dark:border-dark-500 min-w-0 space-y-3 rounded-xl border border-gray-200 p-4"
              >
                <div className={row}>
                  <div className="min-w-0 break-words">
                    <strong>{b.category || "All spending"}</strong>
                    <p className={muted}>{name(b)}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={
                      "Edit budget for " +
                      (b.category || "all spending") +
                      " at " +
                      name(b)
                    }
                    className="text-primary-600 hover:bg-primary-500/10 dark:text-primary-300 inline-flex items-center gap-1 rounded-lg p-2"
                    onClick={() => open(b)}
                  >
                    <AdjustmentsHorizontalIcon className="size-4" />
                    Edit
                  </button>
                </div>
                <div className={row}>
                  <span>
                    <strong>{money(b.spent)}</strong> of {money(b.amount)}
                  </span>
                  <span className={tone}>{b.status}</span>
                </div>
                <div
                  className="dark:bg-dark-500 relative h-2 rounded-full bg-gray-100"
                  role="progressbar"
                  aria-label={b.category || "All spending"}
                  aria-valuenow={Math.min(100, pct)}
                  aria-valuetext={pct + "% spent"}
                >
                  <div
                    className={
                      "h-full rounded-full motion-safe:transition-all " + color
                    }
                    style={{ width: Math.min(100, pct) + "%" }}
                  />
                  <span
                    className="absolute -top-0.5 h-3 w-0.5 bg-gray-700 dark:bg-white"
                    style={{ left: b.warningPercent + "%" }}
                  />
                </div>
                <div className={row}>
                  <span className={muted}>
                    {pct}% used &middot; Alert at {b.warningPercent}%
                  </span>
                  <strong className={tone}>
                    {money(Math.abs(left))} {left < 0 ? "over" : "left"}
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {draft && (
        <Sheet
          title={
            draft.remove
              ? "Remove budget?"
              : draft.id
                ? "Edit budget"
                : "Add budget"
          }
          busy={busy}
          onClose={() => setDraft(null)}
        >
          <form className="space-y-4" onSubmit={submit}>
            <p className={muted}>
              {labelMonth(period)} {draft.pgId && " / " + name(draft)}
            </p>
            {draft.remove ? (
              <p>
                Remove the {money(draft.amount)} limit for{" "}
                {draft.category || "all spending"}? Restore it later from the
                Recycle Bin. Bills and payments will stay unchanged.
              </p>
            ) : (
              <>
                {sites.length > 1 && !draft.id && (
                  <label className="grid gap-1">
                    Property
                    <select
                      required
                      className={field}
                      value={draft.pgId}
                      onChange={(e) => set({ pgId: e.target.value })}
                    >
                      <option value="">Select a property</option>
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {draft.id ? (
                  <strong>{draft.category || "All spending"}</strong>
                ) : (
                  <>
                    <label className="grid gap-1">
                      Budget type
                      <select
                        className={field}
                        value={draft.specific ? "category" : "all"}
                        onChange={(e) =>
                          set({
                            specific: e.target.value === "category",
                            category: "",
                          })
                        }
                      >
                        <option value="all">All spending</option>
                        <option value="category">One category</option>
                      </select>
                    </label>
                    {draft.specific && (
                      <label className="grid gap-1">
                        Budget category
                        <input
                          required
                          maxLength={50}
                          list="budgetCategories"
                          className={field}
                          value={draft.category}
                          onChange={(e) => set({ category: e.target.value })}
                          placeholder="Choose or type a category"
                        />
                        <datalist id="budgetCategories">
                          {[...new Set([...types, ...categories])].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </datalist>
                      </label>
                    )}
                  </>
                )}
                <label className="grid gap-1">
                  Monthly limit (INR)
                  <input
                    className={field}
                    type="number"
                    min="0.01"
                    max="999999999"
                    step="0.01"
                    required
                    value={draft.amount}
                    onChange={(e) => set({ amount: e.target.value })}
                  />
                </label>
                <label className="grid gap-1">
                  Warn at (%)
                  <input
                    className={field}
                    type="number"
                    min="1"
                    max="99"
                    required
                    value={draft.warningPercent}
                    onChange={(e) => set({ warningPercent: e.target.value })}
                  />
                </label>
                <p className={muted}>
                  {period.slice(0, 7) < currentMonth()
                    ? "Past months are for reporting only."
                    : "The PG owner receives in-app alerts during this month."}{" "}
                  {draft.amount > 0 &&
                    draft.warningPercent > 0 &&
                    draft.warningPercent < 100 &&
                    "Warning starts at " +
                      money(
                        Math.ceil(
                          (Math.round(draft.amount * 100) *
                            draft.warningPercent) /
                            100,
                        ) / 100,
                      ) +
                      "."}
                </p>
              </>
            )}
            {error && (
              <p role="alert" className="text-rose-500">
                {error}
              </p>
            )}
            <div className={row}>
              {draft.id && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    set({ remove: !draft.remove });
                  }}
                >
                  {draft.remove ? "Cancel" : "Remove"}
                </Button>
              )}
              <Button
                type="submit"
                color={draft.remove ? "error" : "primary"}
                disabled={busy}
              >
                {busy
                  ? "Saving..."
                  : draft.remove
                    ? "Confirm removal"
                    : "Save budget"}
              </Button>
            </div>
          </form>
        </Sheet>
      )}
    </Card>
  );
}
Budgets.propTypes = {
  report: PropTypes.object.isRequired,
  types: PropTypes.array.isRequired,
  reload: PropTypes.func.isRequired,
};
