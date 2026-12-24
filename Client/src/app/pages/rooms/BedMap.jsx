import { useState } from "react";
import PropTypes from "prop-types";
import "./BedMap.css";

const pageSize = 24;

export function BedMap({ capacity, occupied = [], selected, onSelect, disabled }) {
  const [page, setPage] = useState(0);
  const last = Math.ceil(capacity / pageSize) - 1;
  const start = Math.min(page, last) * pageSize;
  const unavailable = new Set(occupied);
  const Tile = onSelect ? "button" : "div";

  if (!Number.isInteger(capacity) || capacity < 1) return null;
  if (occupied === null) {
    return <p className="text-sm text-amber-700 dark:text-amber-300">Bed numbers are missing or inconsistent. Check existing assignments before booking.</p>;
  }

  return (
    <section aria-label="Bed layout" className="rounded-2xl border border-gray-150 bg-gray-50 p-3 dark:border-dark-500 dark:bg-dark-800">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-medium">
        <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
          <span className="size-2 rounded-full bg-emerald-500" />{capacity - unavailable.size} available
        </span>
        <span className="flex items-center gap-1.5 text-gray-600 dark:text-dark-200">
          <span className="size-2 rounded-full bg-gray-400" />{unavailable.size} occupied
        </span>
      </div>
      <div className="bed-layout">
        {Array.from({ length: Math.min(pageSize, capacity - start) }, (_, index) => {
          const number = start + index + 1;
          const name = `B${number}`;
          const taken = unavailable.has(number);
          const chosen = selected === name;
          const state = taken ? "occupied" : chosen ? "selected" : "available";
          return (
            <Tile
              key={number}
              {...(onSelect ? {
                type: "button",
                disabled: disabled || taken,
                "aria-pressed": chosen,
                onClick: () => onSelect(chosen ? "" : name),
              } : { role: "img" })}
              aria-label={`Bed ${name}, ${state}`}
              title={`Bed ${name}, ${state}`}
              style={{ animationDelay: `${Math.min(index, 8) * 32}ms` }}
              className={`bed-slot flex flex-col items-center gap-1 rounded-xl border py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 ${taken
                ? "border-gray-200 bg-gray-200 text-gray-600 dark:border-dark-500 dark:bg-dark-600 dark:text-dark-200"
                : chosen
                  ? "cursor-pointer border-primary-600 bg-primary-600 text-white shadow-md"
                  : "border-emerald-300 bg-white text-emerald-700 dark:border-emerald-500/50 dark:bg-emerald-500/10 dark:text-emerald-300"} ${onSelect && !taken ? "cursor-pointer enabled:hover:shadow-sm" : ""}`}
            >
              <svg aria-hidden="true" width="26" height="32" viewBox="0 0 26 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="2" width="20" height="27" rx="4" />
                <rect x="7" y="5" width="12" height="5" rx="2" fill="currentColor" fillOpacity=".18" />
                <path d="M3 13h20M6 29v2m14-2v2" />
                {taken && <path d="m10 18 6 6m0-6-6 6" />}
                {chosen && <path d="m9 21 3 3 5-6" />}
              </svg>
              {name}
            </Tile>
          );
        })}
      </div>
      {last > 0 && (
        <div className="flex items-center justify-between text-xs">
          <button type="button" className="p-2 disabled:opacity-40" disabled={!start} onClick={() => setPage(start / pageSize - 1)}>Previous</button>
          <span>{start / pageSize + 1} / {last + 1}</span>
          <button type="button" className="p-2 disabled:opacity-40" disabled={start / pageSize >= last} onClick={() => setPage(start / pageSize + 1)}>Next</button>
        </div>
      )}
      {onSelect && <p aria-live="polite" className="mt-2 px-1 text-sm font-medium text-gray-700 dark:text-dark-100">
        {selected ? `Bed ${selected} selected` : "Choose one available bed"}
      </p>}
    </section>
  );
}

BedMap.propTypes = {
  capacity: PropTypes.number.isRequired,
  occupied: PropTypes.arrayOf(PropTypes.number),
  selected: PropTypes.string,
  onSelect: PropTypes.func,
  disabled: PropTypes.bool,
};
