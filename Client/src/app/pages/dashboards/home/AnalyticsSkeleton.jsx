import PropTypes from "prop-types";
import { Loading } from "components/shared/Loading";
import { Card, Skeleton } from "components/ui";

export function AnalyticsSkeleton() {
  return (
    <Loading label="Loading property analytics" className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((id) => (
          <Card
            key={id}
            className="flex flex-row items-center justify-between p-5"
          >
            <div className="w-2/3 py-1">
              <Skeleton className="h-4 w-4/5 rounded" />
              <Skeleton className="mt-3 h-6 w-1/2 rounded-md" />
            </div>
            <Skeleton className="size-12 rounded-xl" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <Skeleton className="h-5 w-40 rounded" />
          <Skeleton className="mt-1 h-3 w-32 rounded" />
          <div className="mt-3">
            <ChartPlaceholder type="bar" />
          </div>
        </Card>
        <Card className="p-5">
          <Skeleton className="h-5 w-28 rounded" />
          <Skeleton className="mt-1 h-3 w-36 rounded" />
          <div className="mt-3">
            <ChartPlaceholder type="donut" />
          </div>
        </Card>
      </div>
    </Loading>
  );
}

export function ChartPlaceholder({ type }) {
  return type === "bar" ? (
    <div className="border-gray-150 dark:border-dark-500 flex h-[300px] items-end justify-around gap-3 border-b p-3">
      {["h-1/3", "h-3/5", "h-1/2", "h-5/6", "h-2/3", "h-2/5"].map((height) => (
        <Skeleton key={height} className={`w-1/12 rounded-t-lg ${height}`} />
      ))}
    </div>
  ) : (
    <div
      className={
        type === "radialBar"
          ? "grid h-[180px] place-items-center"
          : "grid h-[300px] place-items-center"
      }
    >
      <Skeleton className="grid aspect-square h-2/3 max-w-full place-items-center rounded-full">
        <div className="dark:bg-dark-700 size-3/5 rounded-full bg-white" />
      </Skeleton>
    </div>
  );
}

ChartPlaceholder.propTypes = { type: PropTypes.string.isRequired };
