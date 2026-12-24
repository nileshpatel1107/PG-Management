import PropTypes from "prop-types";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { Button, Skeleton } from "components/ui";

export function Loading({ label, children, className }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={className}>
        {children}
      </div>
    </div>
  );
}

Loading.propTypes = {
  children: PropTypes.node.isRequired,
  label: PropTypes.string.isRequired,
  className: PropTypes.string,
};

export function Refreshing() {
  return (
    <span
      role="status"
      className="text-primary-600 dark:text-primary-400 inline-flex items-center gap-2 text-sm"
    >
      <ArrowPathIcon
        aria-hidden="true"
        className="size-4 motion-safe:animate-spin"
      />
      Refreshing...
    </span>
  );
}

export function LoadError({ subject, retry }) {
  return (
    <div
      role="alert"
      className="dark:bg-dark-700 dark:text-dark-100 flex flex-wrap items-center justify-center gap-3 rounded-lg bg-white p-5 text-sm text-gray-700"
    >
      <span>Could not load {subject}.</span>
      <Button
        variant="outlined"
        type="button"
        color="primary"
        className="gap-2"
        onClick={retry}
      >
        <ArrowPathIcon className="size-4" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}

LoadError.propTypes = {
  subject: PropTypes.string.isRequired,
  retry: PropTypes.func.isRequired,
};

export function TableSkeleton({ columns, label }) {
  return (
    <Loading
      label={label}
      className="divide-gray-150 dark:divide-dark-500 divide-y"
    >
      {Array.from({ length: 6 }, (_, row) => (
        <div
          key={row}
          className={
            row === 0
              ? "dark:bg-dark-800 hidden gap-6 bg-gray-50 px-5 py-4 sm:flex"
              : "flex flex-col gap-5 px-5 py-5 sm:flex-row sm:items-center sm:gap-6"
          }
        >
          {Array.from({ length: columns }, (_, col) => (
            <div key={col} className="flex min-w-0 flex-1 items-center gap-4">
              <Skeleton className="h-3 w-16 shrink-0 rounded sm:hidden" />
              <Skeleton
                className={
                  row === 0
                    ? "h-3 w-1/2 rounded"
                    : (col + row) % 2
                      ? "h-4 w-2/3 rounded"
                      : "h-4 w-5/6 rounded"
                }
              />
            </div>
          ))}
        </div>
      ))}
    </Loading>
  );
}

TableSkeleton.propTypes = {
  columns: PropTypes.number.isRequired,
  label: PropTypes.string.isRequired,
};
