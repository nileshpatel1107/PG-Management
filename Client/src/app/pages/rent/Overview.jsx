import PropTypes from "prop-types";
import {
  ArrowUpRightIcon,
  ClockIcon,
  WalletIcon,
} from "@heroicons/react/24/outline";
import { Card } from "components/ui";
import { money, labelMonth } from "./format";

export function Overview({ data, student, onTab }) {
  const { billed, collected, pending, earlierDues, missingRates } =
    data.summary;
  const ratio = billed
    ? pending === 0
      ? 100
      : Math.min(99, Math.round((100 * collected) / billed))
    : 0;
  const month = labelMonth(data.month);
  const outstanding = data.rows.filter((r) => r.balance > 0).length;
  const missing = student && (missingRates || !data.rows.length);
  return (
    <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-[1.28fr_1fr_1fr] lg:gap-4">
      <Card
        skin="none"
        className="rent-highlight relative col-span-2 flex items-center justify-between gap-2 overflow-hidden p-5 text-white lg:col-span-1"
      >
        <div className="relative min-w-0">
          <p className="text-sm font-medium text-indigo-100">
            {student ? "Rent paid" : "Rent collected"}
          </p>
          <p className="my-2 text-2xl font-semibold tracking-tight wrap-anywhere tabular-nums xl:text-3xl">
            {money(collected)}
          </p>
          <button
            onClick={() => onTab("Receipts")}
            className="inline-flex items-center gap-1 text-xs text-indigo-100 hover:text-white hover:underline"
          >
            {data.receipts.length}{" "}
            {data.receipts.length === 1 ? "receipt" : "receipts"}{" "}
            <ArrowUpRightIcon className="size-3.5" />
          </button>
        </div>
        <div className="relative grid size-20 shrink-0 place-items-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 80 80"
            className="absolute inset-0 -rotate-90"
          >
            <circle
              cx="40"
              cy="40"
              r="35"
              fill="none"
              stroke="currentColor"
              strokeOpacity=".18"
              strokeWidth="6"
            />
            {ratio > 0 && (
              <circle
                className="rent-ring"
                cx="40"
                cy="40"
                r="35"
                fill="none"
                stroke="#7ff5d7"
                strokeWidth="6"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - ratio}
              />
            )}
          </svg>
          <span className="text-lg font-semibold">
            {billed ? ratio + "%" : "—"}
          </span>
        </div>
      </Card>
      <Card className="min-w-0 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-1 text-sm font-medium">
          <span>{student ? "Monthly rent" : "Total billed"}</span>
          <WalletIcon className="text-primary-500 size-5 shrink-0" />
        </div>
        <p className="dark:text-dark-50 my-2 text-xl font-semibold tracking-tight wrap-anywhere text-gray-900 tabular-nums sm:text-2xl">
          {missing ? "—" : money(billed)}
        </p>
        <p className="dark:text-dark-300 text-xs text-gray-500">
          {student
            ? month
            : data.rows.length -
              missingRates +
              " of " +
              data.rows.length +
              " rates set"}
        </p>
      </Card>
      <Card className="min-w-0 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-1 text-sm font-medium">
          Pending <ClockIcon className="size-5 shrink-0 text-amber-500" />
        </div>
        <p className="dark:text-dark-50 my-2 text-xl font-semibold tracking-tight wrap-anywhere text-gray-900 tabular-nums sm:text-2xl">
          {missing ? "—" : money(pending)}
        </p>
        <button
          onClick={() => onTab("Pending dues")}
          className="text-primary-600 dark:text-primary-400 inline-flex items-center gap-1 text-start text-xs hover:underline"
        >
          {student
            ? "View dues"
            : outstanding
              ? outstanding +
                (outstanding === 1 ? " balance due" : " balances due")
              : "View dues"}
          <ArrowUpRightIcon className="size-3.5" />
        </button>
      </Card>
      {(earlierDues > 0 || missingRates > 0) && (
        <div className="col-span-full flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          {earlierDues > 0 && (
            <button
              onClick={() => onTab("Pending dues")}
              className="text-start underline underline-offset-4"
            >
              {money(earlierDues)} also due from earlier months
            </button>
          )}
          {missingRates > 0 && (
            <span>
              {student
                ? "Contact your PG administrator to confirm your rent."
                : `${missingRates} ${missingRates === 1 ? "student has" : "students have"} no rent set. Excluded from totals.`}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
Overview.propTypes = {
  data: PropTypes.object.isRequired,
  student: PropTypes.bool.isRequired,
  onTab: PropTypes.func.isRequired,
};
