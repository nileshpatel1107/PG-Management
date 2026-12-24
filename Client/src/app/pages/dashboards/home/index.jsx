import { Welcome } from "./Welcome";
import { useCallback, useEffect, useMemo, useState } from "react";
import Chart from "react-apexcharts";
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
import { Button, Card, Spinner } from "components/ui";
import { pgApi, roomApi } from "server/api";
import { useThemeContext } from "app/contexts/theme/context";
import { useAuthContext } from "app/contexts/auth/context";
import { Link } from "react-router";

const unwrapResponse = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);

function StudentDashboard() {
  const { user: currentUser } = useAuthContext();
  const [assignedPG, setAssignedPG] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAssignedPG = async () => {
      try {
        setLoading(true);
        if (!currentUser?.pgId) {
          setAssignedPG(null);
          return;
        }
        const response = await pgApi.getById(currentUser.pgId);
        setAssignedPG(response?.data || response);
      } catch (error) {
        console.error("Failed to load student property:", error);
        setAssignedPG(null);
      } finally {
        setLoading(false);
      }
    };

    loadAssignedPG();
  }, [currentUser?.pgId]);

  if (loading) {
    return (
      <Page title="Student Dashboard">
        <div className="flex min-h-96 items-center justify-center"><Spinner /></div>
      </Page>
    );
  }

  const studentName = currentUser?.email?.split("@")[0] || "Student";

  return (
    <Page title="Student Dashboard">
      <div className="transition-content w-full px-(--margin-x) pt-5 lg:pt-6">
        <div className="min-w-0 space-y-5">
          <Welcome student label="Student Portal" title={`Welcome, ${studentName}`} description="Your accommodation overview and requests">
            <Button component={Link} to="/complaints/my" unstyled className="rounded-lg bg-white px-4 py-2 font-medium text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Raise Request</Button>
          </Welcome>

          <Card className="overflow-hidden">
            <div className="bg-primary-600 p-5 text-white dark:bg-primary-700 sm:p-6">
              <p className="text-sm text-primary-100">Your PG</p>
              <h3 className="mt-1 text-2xl font-semibold">{assignedPG?.name || "PG not assigned"}</h3>
              <div className="mt-3 flex items-center gap-2 text-sm text-primary-100">
                <MapPinIcon className="size-4" />
                <span>{assignedPG?.address || "Contact your PG administrator"}</span>
              </div>
            </div>
            <div className="grid gap-px bg-gray-150 dark:bg-dark-500 sm:grid-cols-3">
              {[["Room", "Assigned on request"], ["Bed", "Assigned on request"], ["Status", "Active"]].map(([label, value]) => (
                <div key={label} className="bg-white p-5 dark:bg-dark-700">
                  <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-dark-300">{label}</p>
                  <p className="mt-2 font-medium text-gray-800 dark:text-dark-100">{value}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              [CalendarDaysIcon, "Move-in Date", "Contact admin", "bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-400"],
              [BanknotesIcon, "Monthly Rent", "Not assigned", "bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400"],
              [WrenchScrewdriverIcon, "Open Requests", "View complaints", "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"],
            ].map(([Icon, label, value, color]) => (
              <Card key={label} className="p-5">
                <div className="flex items-center gap-3">
                  <div className={`grid size-11 place-items-center rounded-xl ${color}`}>
                    <Icon className="size-6" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 dark:text-dark-300">{label}</p>
                    <p className="font-medium text-gray-800 dark:text-dark-100">{value}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <Card className="p-5">
            <h3 className="font-medium text-gray-800 dark:text-dark-100">Quick Actions</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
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

function DashboardHome() {
  const { isDark, primaryColorScheme: primary } = useThemeContext();
  const { user: currentUser } = useAuthContext();
  const [pgs, setPGs] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const role = String(currentUser?.role || currentUser?.Role || "").toLowerCase();
  const isPGAdmin = role === "pgadmin" || role === "2";
  const isSuperAdmin = role === "superadmin" || role === "1";

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      const [pgResponse, roomResponse] = await Promise.all([
        pgApi.getAll(),
        roomApi.getAll(),
      ]);
      const pgData = unwrapResponse(pgResponse);
      const allRooms = unwrapResponse(roomResponse);
      const scopedPGIds = new Set(pgData.map((pg) => pg.id));
      setPGs(pgData);
      setRooms(isPGAdmin ? allRooms.filter((room) => scopedPGIds.has(room.pgId)) : allRooms);
    } catch (error) {
      console.error("Failed to load dashboard analytics:", error);
      setPGs([]);
      setRooms([]);
    } finally {
      setLoading(false);
    }
  }, [isPGAdmin]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const analytics = useMemo(() => {
    const totalCapacity = rooms.reduce(
      (sum, room) => sum + Number(room.capacity || 0),
      0,
    );
    const occupiedBeds = rooms.reduce(
      (sum, room) => sum + Number(room.occupiedBeds || 0),
      0,
    );
    const monthlyRevenue = rooms.reduce(
      (sum, room) =>
        sum + Number(room.price || 0) * Number(room.occupiedBeds || 0),
      0,
    );

    return {
      totalCapacity,
      occupiedBeds,
      availableBeds: Math.max(totalCapacity - occupiedBeds, 0),
      occupancyRate: totalCapacity
        ? Math.round((occupiedBeds / totalCapacity) * 100)
        : 0,
      monthlyRevenue,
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
      label: "Monthly Revenue",
      value: formatCurrency(analytics.monthlyRevenue),
      icon: BanknotesIcon,
      iconClass: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
    },
  ];

  if (loading) {
    return (
      <Page title="Analytics Dashboard">
        <div className="flex min-h-96 items-center justify-center">
          <Spinner />
        </div>
      </Page>
    );
  }

  return (
    <Page title="Analytics Dashboard">
      <div className="transition-content w-full px-(--margin-x) pt-5 lg:pt-6">
        <div className="min-w-0 space-y-5">
          <Welcome
            label={isPGAdmin ? "PG Admin Workspace" : isSuperAdmin ? "SuperAdmin Console" : "Operations Dashboard"}
            title={isPGAdmin ? "Property Analytics" : "Analytics Overview"}
            description={isPGAdmin ? pgs.map((pg) => pg.name).join(", ") || "Assigned property" : "Property, room, occupancy, and revenue performance"}
          >
            <Button component={Link} to="/pg" unstyled className="rounded-lg border border-white/60 px-4 py-2 font-medium text-white hover:bg-white/15">View Properties</Button>
            <Button component={Link} to="/rooms" unstyled className="rounded-lg bg-white px-4 py-2 font-medium text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Manage Rooms</Button>
          </Welcome>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((stat) => {
              const Icon = stat.icon;
              return (
                <Card key={stat.label} className="p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-500 dark:text-dark-300">{stat.label}</p>
                      <p className="mt-2 text-2xl font-semibold text-gray-800 dark:text-dark-100">
                        {stat.value}
                      </p>
                    </div>
                    <div className={`grid size-12 place-items-center rounded-xl ${stat.iconClass}`}>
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
                <div className="grid h-72 place-items-center text-sm text-gray-500">No room data</div>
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
                <div className="grid h-72 place-items-center text-sm text-gray-500">No room data</div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <Card className="p-5">
              <h3 className="font-medium text-gray-800 dark:text-dark-100">Occupancy</h3>
              <p className="text-xs text-gray-500 dark:text-dark-300">Beds currently occupied</p>
              <div className="mt-6 flex items-end gap-3">
                <span className="text-4xl font-semibold text-gray-800 dark:text-dark-100">
                  {analytics.occupancyRate}%
                </span>
                <span className="mb-1 text-sm text-gray-500 dark:text-dark-300">
                  {analytics.availableBeds} beds available
                </span>
              </div>
              <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-gray-150 dark:bg-dark-500">
                <div
                  className="h-full rounded-full bg-primary-500"
                  style={{ width: `${analytics.occupancyRate}%` }}
                />
              </div>
            </Card>

            <Card className="p-5 xl:col-span-2">
              <h3 className="font-medium text-gray-800 dark:text-dark-100">Properties</h3>
              <p className="text-xs text-gray-500 dark:text-dark-300">Latest property portfolio</p>
              <div className="mt-4 divide-y divide-gray-150 dark:divide-dark-500">
                {pgs.slice(0, 5).map((pg) => {
                  const pgRooms = rooms.filter((room) => room.pgId === pg.id);
                  const capacity = pgRooms.reduce((sum, room) => sum + Number(room.capacity || 0), 0);
                  const occupied = pgRooms.reduce((sum, room) => sum + Number(room.occupiedBeds || 0), 0);
                  return (
                    <div key={pg.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-800 dark:text-dark-100">{pg.name}</p>
                        <p className="truncate text-xs text-gray-500 dark:text-dark-300">{pg.address}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-medium text-gray-800 dark:text-dark-100">
                          {pgRooms.length} rooms
                        </p>
                        <p className="text-xs text-gray-500 dark:text-dark-300">
                          {occupied}/{capacity} beds
                        </p>
                      </div>
                    </div>
                  );
                })}
                {!pgs.length && (
                  <p className="py-8 text-center text-sm text-gray-500">No properties available</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </Page>
  );
}
