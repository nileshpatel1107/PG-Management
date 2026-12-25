import { Occupancy } from "./Occupancy";
import { EmptyState } from "components/shared/EmptyState";
import { Welcome } from "./Welcome";
import { useCallback, useMemo } from "react";
import { Chart } from "./Chart";
import {
  BanknotesIcon,
  BuildingOfficeIcon,
  HomeModernIcon,
  UserGroupIcon,
  CalendarDaysIcon,
  MapPinIcon,
  WrenchScrewdriverIcon,
} from "@heroicons/react/24/outline";

import { Page } from "components/shared/Page";
import { Button, Card, Skeleton } from "components/ui";
import { complaintApi, pgApi, roomApi, rentApi } from "server/api";
import { useThemeContext } from "app/contexts/theme/context";
import { useAuthContext } from "app/contexts/auth/context";
import { Link } from "react-router";

import { useList, useResource, readList } from "hooks/useResource";
import { Loading, LoadError } from "components/shared/Loading";
import { labelMonth, money } from "../../rent/format";
import { AnalyticsSkeleton } from "./AnalyticsSkeleton";

function RentMetric() {
  const { user } = useAuthContext();
  const student = user.role === "Tenant";
  const { data, loading, failed, reload } = useResource(rentApi.summary);
  if (loading) return <Loading label="Loading rent"><Skeleton className="my-1 h-5 w-20 rounded" /></Loading>;
  if (failed) return <button onClick={reload} className="text-sm underline">Retry rent</button>;
  const amount = student ? data.pending + data.earlierDues : data.collected;
  return (
    <Link to="/rent" className="block wrap-anywhere hover:underline">
      {student && !amount && data.missingRates ? "Not set" : money(amount)}
      <span className="mt-1 block text-xs font-normal text-gray-500 dark:text-dark-300">
        {student ? "View rent and receipts" : labelMonth(data.month) + " rent"}
      </span>
    </Link>
  );
}

function StudentDashboard() {
  const { user: currentUser } = useAuthContext();

  const pgId = currentUser?.pgId;
  const getProperty = useCallback(async () => {
    const response = await pgApi.getById(pgId);
    return response?.data || response;
  }, [pgId]);
  const property = useResource(pgId ? getProperty : null);
  const assignedPG = property.data;
  const requests = useList(complaintApi.getMyComplaints);
  const openRequests = requests.data.filter(({ status }) =>
    ["Pending", "InProgress", 1, 2].includes(status),
  ).length;

  const studentName = currentUser?.fullName || currentUser?.email?.split("@")[0] || "Student";

  return (
    <Page title="Student Dashboard">
      <div className="transition-content w-full px-(--margin-x) pt-5 lg:pt-6">
        <div className="min-w-0 space-y-5">
          <Welcome student label="Student Portal" title={`Welcome, ${studentName}`} description="Your accommodation overview and requests">
            <Button component={Link} to="/complaints/my?new=1" unstyled className="rounded-lg bg-white px-4 py-2 font-medium text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Raise a complaint</Button>
          </Welcome>

          <Card className="overflow-hidden">
            <div className="bg-primary-600 p-5 text-white dark:bg-primary-700 sm:p-6">
              <p className="text-sm text-primary-100">Your PG</p>
              {property.loading ? (
                <Loading label="Loading your property" className="mt-1 space-y-3 py-1">
                  <Skeleton className="h-7 w-52 max-w-full rounded-md opacity-60" />
                  <Skeleton className="h-4 w-80 max-w-full rounded opacity-50" />
                </Loading>
              ) : property.failed ? (
                <LoadError subject="your property" retry={property.reload} />
              ) : (
                <>
                  <h3 className="mt-1 text-2xl font-semibold">{assignedPG?.name || "PG not assigned"}</h3>
                  <div className="mt-3 flex items-center gap-2 text-sm text-primary-100">
                    <MapPinIcon className="size-4" />
                    <span>{assignedPG?.address || "Contact your PG administrator"}</span>
                  </div>
                </>
              )}
            </div>
            <div className="grid gap-px bg-gray-150 dark:bg-dark-500 sm:grid-cols-3">
              {[["Room", currentUser?.roomNumber || "Not assigned"], ["Bed", currentUser?.bedNumber || "Not assigned"], ["Account", currentUser?.isActive ? "Active" : "Inactive"]].map(([label, value]) => (
                <div key={label} className="bg-white p-5 dark:bg-dark-700">
                  <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-dark-300">{label}</p>
                  <p className="mt-2 font-medium text-gray-800 dark:text-dark-100">{value}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              [CalendarDaysIcon, "Move-in date", currentUser?.joinDate ? new Date(currentUser.joinDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Not recorded", "bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-400"],
              [BanknotesIcon, "Rent due", <RentMetric key="rent" />, "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400"],
              [WrenchScrewdriverIcon, "Open requests", requests.loading ? (
                <Loading label="Loading open requests"><Skeleton className="my-1 h-4 w-12 rounded" /></Loading>
              ) : requests.failed ? (
                <button type="button" onClick={requests.reload} className="text-sm text-primary-600 underline dark:text-primary-400">Retry request count</button>
              ) : openRequests, "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"],
            ].map(([Icon, label, value, color]) => (
              <Card key={label} className="p-5">
                <div className="flex items-center gap-3">
                  <div className={`grid size-11 place-items-center rounded-xl ${color}`}>
                    <Icon className="size-6" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 dark:text-dark-300">{label}</p>
                    <div className="font-medium text-gray-800 dark:text-dark-100">{value}</div>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <Card className="p-5">
            <h3 className="font-medium text-gray-800 dark:text-dark-100">Quick Actions</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Button component={Link} to="/rent" color="primary">My rent</Button>
              <Button component={Link} to="/complaints/my" variant="outlined">My Complaints</Button>
              <Button component={Link} to="/settings/general" variant="outlined">My Profile</Button>
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}

export default function Home() {
  const { user: currentUser } = useAuthContext();
  const role = String(currentUser?.role || currentUser?.Role || "").toLowerCase();
  const isStudent = role === "tenant" || role === "4";

  if (isStudent) {
    return <StudentDashboard />;
  }

  return <DashboardHome />;
}

const emptyAnalytics = { rooms: [], pgs: [] };

function DashboardHome() {
  const { isDark, primaryColorScheme: primary } = useThemeContext();
  const { user: currentUser } = useAuthContext();
  const role = String(currentUser?.role || currentUser?.Role || "").toLowerCase();
  const isPGAdmin = role === "pgadmin" || role === "2";
  const isSuperAdmin = role === "superadmin" || role === "1";

  const loadAnalytics = useCallback(async () => {
    const [properties, inventory] = await Promise.all([pgApi.getAll(), roomApi.getAll()]);
    const pgs = readList(properties);
    const rooms = readList(inventory);
    const ids = new Set(pgs.map((pg) => pg.id));
    return { pgs, rooms: isPGAdmin ? rooms.filter((room) => ids.has(room.pgId)) : rooms };
  }, [isPGAdmin]);
  const { data = emptyAnalytics, loading, failed, reload } = useResource(loadAnalytics);
  const { rooms, pgs } = data;

  const analytics = useMemo(() => {
    const totalCapacity = rooms.reduce(
      (sum, room) => sum + Number(room.capacity || 0),
      0,
    );
    const occupiedBeds = rooms.reduce(
      (sum, room) => sum + Number(room.occupiedBeds || 0),
      0,
    );
    return {
      totalCapacity,
      occupiedBeds,
      availableBeds: Math.max(totalCapacity - occupiedBeds, 0),
      occupancyRate: totalCapacity
        ? Math.round((occupiedBeds / totalCapacity) * 100)
        : 0,
    };
  }, [rooms]);

  const roomsByPG = useMemo(() => {
    const pgNames = new Map(pgs.map((pg) => [pg.id, pg.name]));
    const counts = new Map();

    rooms.forEach((room) => {
      const name = pgNames.get(room.pgId) || "Other";
      counts.set(name, (counts.get(name) || 0) + 1);
    });

    return {
      categories: [...counts.keys()],
      values: [...counts.values()],
    };
  }, [pgs, rooms]);

  const roomTypes = useMemo(() => {
    const counts = new Map();
    rooms.forEach((room) => {
      const type = room.roomType || "Standard";
      counts.set(type, (counts.get(type) || 0) + 1);
    });
    return {
      labels: [...counts.keys()],
      values: [...counts.values()],
    };
  }, [rooms]);

  const textColor = isDark ? "#cbd5e1" : "#64748b";
  const gridColor = isDark ? "#334155" : "#e2e8f0";
  const primaryColor = primary?.[500] || "#3b82f6";

  const barOptions = {
    chart: { toolbar: { show: false }, fontFamily: "inherit" },
    colors: [primaryColor],
    plotOptions: { bar: { borderRadius: 5, columnWidth: "48%" } },
    dataLabels: { enabled: false },
    xaxis: {
      categories: roomsByPG.categories,
      labels: { style: { colors: textColor } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      labels: { style: { colors: textColor }, formatter: (value) => Math.round(value) },
    },
    grid: { borderColor: gridColor, strokeDashArray: 4 },
    tooltip: { theme: isDark ? "dark" : "light" },
  };

  const donutOptions = {
    chart: { fontFamily: "inherit" },
    labels: roomTypes.labels,
    colors: [primaryColor, "#14b8a6", "#f59e0b", "#ef4444", "#8b5cf6"],
    legend: { position: "bottom", labels: { colors: textColor } },
    dataLabels: { enabled: true, dropShadow: { enabled: false } },
    stroke: { colors: [isDark ? "#1e293b" : "#ffffff"], width: 3 },
    tooltip: { theme: isDark ? "dark" : "light" },
  };

  const statCards = [
    {
      label: "Properties",
      value: pgs.length,
      icon: BuildingOfficeIcon,
      iconClass: "bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-400",
    },
    {
      label: "Rooms",
      value: rooms.length,
      icon: HomeModernIcon,
      iconClass: "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400",
    },
    {
      label: "Occupied Beds",
      value: `${analytics.occupiedBeds} / ${analytics.totalCapacity}`,
      icon: UserGroupIcon,
      iconClass: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
    },
    {
      visible: isPGAdmin || isSuperAdmin,
      label: "Rent collected",
      value: <RentMetric />,
      icon: BanknotesIcon,
      iconClass: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
    },
  ];

  return (
    <Page title="Analytics Dashboard">
      <div className="transition-content w-full px-(--margin-x) pt-5 lg:pt-6">
        <div className="min-w-0 space-y-5">
          <Welcome
            label={isPGAdmin ? "PG Admin Workspace" : isSuperAdmin ? "SuperAdmin Console" : "Operations Dashboard"}
            title={isPGAdmin ? "Property Analytics" : "Analytics Overview"}
            description={isPGAdmin ? pgs.map((pg) => pg.name).join(", ") || "Assigned property" : "Property, room, occupancy, and revenue performance"}
          >
            {(isPGAdmin || isSuperAdmin) && <Button component={Link} to="/rent" unstyled className="rounded-lg border border-white/60 px-4 py-2 font-medium text-white hover:bg-white/15">Rent collection</Button>}
            <Button component={Link} to="/pg" unstyled className="rounded-lg border border-white/60 px-4 py-2 font-medium text-white hover:bg-white/15">View Properties</Button>
            <Button component={Link} to="/rooms" unstyled className="rounded-lg bg-white px-4 py-2 font-medium text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Manage Rooms</Button>
          </Welcome>

          {loading ? <AnalyticsSkeleton /> : failed ? (
            <LoadError subject="property analytics" retry={reload} />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {statCards.filter(stat => stat.visible !== false).map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <Card key={stat.label} className="p-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-gray-500 dark:text-dark-300">{stat.label}</p>
                          <div className="mt-2 text-xl font-semibold text-gray-800 tabular-nums dark:text-dark-100">
                            {stat.value}
                          </div>
                        </div>
                        <div className={`grid size-12 shrink-0 place-items-center rounded-xl ${stat.iconClass}`}>
                          <Icon className="size-6" />
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                <Card className="p-5 xl:col-span-2">
                  <div className="mb-3">
                    <h3 className="font-medium text-gray-800 dark:text-dark-100">Rooms by Property</h3>
                    <p className="text-xs text-gray-500 dark:text-dark-300">Current room inventory</p>
                  </div>
                  {roomsByPG.categories.length ? (
                    <Chart
                      type="bar"
                      height={300}
                      options={barOptions}
                      series={[{ name: "Rooms", data: roomsByPG.values }]}
                    />
                  ) : (
                    <EmptyState>No room data</EmptyState>
                  )}
                </Card>

                <Card className="p-5">
                  <div className="mb-3">
                    <h3 className="font-medium text-gray-800 dark:text-dark-100">Room Types</h3>
                    <p className="text-xs text-gray-500 dark:text-dark-300">Distribution by category</p>
                  </div>
                  {roomTypes.labels.length ? (
                    <Chart
                      type="donut"
                      height={300}
                      options={donutOptions}
                      series={roomTypes.values}
                    />
                  ) : (
                    <EmptyState>No room data</EmptyState>
                  )}
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                <Occupancy analytics={analytics} color={primaryColor} isDark={isDark} />

                <Card className="p-5 xl:col-span-2">
                  <h3 className="font-medium text-gray-800 dark:text-dark-100">Properties</h3>
                  <p className="text-xs text-gray-500 dark:text-dark-300">Select a property to view its rooms</p>
                  <div className="mt-4 divide-y divide-gray-150 dark:divide-dark-500">
                    {pgs.slice(0, 5).map((pg) => {
                      const pgRooms = rooms.filter((room) => room.pgId === pg.id);
                      const capacity = pgRooms.reduce((sum, room) => sum + Number(room.capacity || 0), 0);
                      const occupied = pgRooms.reduce((sum, room) => sum + Number(room.occupiedBeds || 0), 0);
                      return (
                        <Link key={pg.id} to={`/rooms?property=${pg.id}`} className="flex items-center justify-between gap-4 rounded-lg p-3 hover:bg-gray-100 dark:hover:bg-dark-600">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-gray-800 dark:text-dark-100">{pg.name}</p>
                            <p className="truncate text-xs text-gray-500 dark:text-dark-300">{pg.address}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-medium text-gray-800 dark:text-dark-100">
                              {pgRooms.length} {pgRooms.length === 1 ? "room" : "rooms"}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-dark-300">
                              {occupied}/{capacity} beds
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                    {!pgs.length && (
                      <EmptyState>No properties available</EmptyState>
                    )}
                  </div>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </Page>
  );
}
