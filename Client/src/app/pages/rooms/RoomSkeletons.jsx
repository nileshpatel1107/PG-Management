import PropTypes from "prop-types";
import { Card, Skeleton } from "components/ui";
import { Loading } from "components/shared/Loading";

export function RoomStatsSkeleton() {
  return (
    <Loading
      label="Loading occupancy"
      className="grid grid-cols-2 gap-3 lg:grid-cols-5"
    >
      {[1, 2, 3, 4, 5].map((id) => (
        <Card key={id} className="p-4 first:col-span-2 lg:first:col-span-1">
          <Skeleton className="my-1 h-3 w-24 max-w-full rounded" />
          <Skeleton className="my-1.5 h-6 w-14 rounded" />
        </Card>
      ))}
    </Loading>
  );
}

export function RoomFiltersSkeleton() {
  return (
    <Card className="p-4">
      <Loading label="Loading properties" className="space-y-4">
        <Skeleton className="h-16 w-full rounded-lg sm:max-w-xs" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          <Skeleton className="col-span-2 h-16 rounded-lg xl:col-span-3" />
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
        </div>
      </Loading>
    </Card>
  );
}

export function BedMapSkeleton() {
  return (
    <div className="border-gray-150 dark:border-dark-500 space-y-4 rounded-xl border p-4">
      <Skeleton className="h-3 w-24 rounded" />
      <div className="flex flex-wrap justify-center gap-3">
        {[1, 2, 3].map((id) => (
          <Skeleton key={id} className="h-20 w-16 rounded-xl" />
        ))}
      </div>
      <Skeleton className="mx-auto h-3 w-40 max-w-full rounded" />
    </div>
  );
}

export function RoomCardsSkeleton({ grid }) {
  return (
    <Loading
      label="Loading rooms and beds"
      className={
        grid
          ? "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          : "space-y-4"
      }
    >
      {[1, 2, 3].map((id) => (
        <Card key={id} className="space-y-4 p-4">
          <div className="flex justify-between gap-2">
            <div className="w-1/2 space-y-2">
              <Skeleton className="h-5 rounded" />
              <Skeleton className="h-3 w-2/3 rounded" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="h-5 w-28 rounded" />
          <BedMapSkeleton />
          <div className="flex justify-end gap-3">
            <Skeleton className="h-9 w-20 rounded-lg" />
            <Skeleton className="h-9 w-20 rounded-lg" />
          </div>
        </Card>
      ))}
    </Loading>
  );
}

RoomCardsSkeleton.propTypes = { grid: PropTypes.bool.isRequired };
