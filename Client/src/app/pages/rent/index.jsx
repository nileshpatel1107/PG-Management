import { useState, useCallback } from "react";
import { Navigate } from "react-router";
import {
  ArrowPathIcon,
  PlusIcon,
  BuildingOffice2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
import { useAuthContext } from "app/contexts/auth/context";
import { Page } from "components/shared/Page";
import { Button, Card, Select, Skeleton } from "components/ui";
import { LoadError, Loading, TableSkeleton } from "components/shared/Loading";
import { useResource } from "hooks/useResource";
import { rentApi } from "server/api";
import { Transfers } from "./Transfers";
import { Overview } from "./Overview";
import { Ledger } from "./Ledger";
import { RentForm, Receipt } from "./Dialogs";
import { currentMonth } from "./format";
import "./rent.css";

export default function RentPage() {
  const { user } = useAuthContext();
  if (!["SuperAdmin", "PGAdmin", "Tenant"].includes(user?.role))
    return <Navigate to="/dashboards/home" replace />;
  return <Workspace />;
}

function Workspace() {
  const { user } = useAuthContext();
  const student = user.role === "Tenant";
  const title = student ? "My rent" : "Rent collection";
  const [month, setMonth] = useState(currentMonth);
  const [pgId, setPgId] = useState("");
  const [tab, setTab] = useState(student ? "My rent" : "Students");
  const [receiptFilter, setReceiptFilter] = useState(null);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const load = useCallback(
    () => rentApi.ledger(month + "-01", pgId),
    [month, pgId],
  );
  const { data, loading, failed, reload } = useResource(load);
  const dues = data
    ? [...data.earlierDues, ...data.rows.filter((row) => row.balance > 0)].sort(
        (a, b) => a.month.localeCompare(b.month),
      )
    : [];
  const changeTab = (name, tenantId) => {
    setTab(name);
    setReceiptFilter(tenantId || null);
  };
  const setPeriod = (value) => {
    if (value && value >= "2000-01" && value <= currentMonth()) {
      setMonth(value);
      setReceiptFilter(null);
    }
  };
  const shift = (offset) => {
    const date = new Date(month + "-01T00:00:00Z");
    date.setUTCMonth(date.getUTCMonth() + offset);
    setPeriod(date.toISOString().slice(0, 7));
  };
  const saved = (payment) => {
    setForm(null);
    if (payment) setReceipt(payment);
    reload();
  };
  return (
    <Page title={title}>
      <div className="transition-content w-full space-y-5 px-(--margin-x) py-5 lg:py-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="dark:text-dark-50 text-2xl font-semibold tracking-tight text-gray-900">
              {title}
            </h2>
            <p className="dark:text-dark-300 mt-1 text-sm text-gray-500">
              {student
                ? "Check your balance and save your payment receipts."
                : "Track monthly balances and issue payment receipts."}
            </p>
          </div>
          {!student && (
            <Button
              className="h-10 gap-2 max-sm:w-full"
              color="primary"
              disabled={loading || !dues.length}
              onClick={() => setForm({})}
            >
              <PlusIcon className="size-4" />
              {user.role === "PGAdmin" ? "Record cash" : "Record payment"}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="dark:border-dark-450 dark:bg-dark-700 flex h-10 min-w-0 items-center gap-1 rounded-lg border border-gray-300 bg-white px-1">
            <Button
              isIcon
              variant="flat"
              aria-label="Previous month"
              className="size-8"
              disabled={month === "2000-01"}
              onClick={() => shift(-1)}
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <input
              type="month"
              min="2000-01"
              max={currentMonth()}
              value={month}
              onChange={(e) => setPeriod(e.target.value)}
              aria-label="Billing month"
              className="w-40 max-w-full bg-transparent text-sm font-medium max-[370px]:w-32 dark:scheme-dark"
            />
            <Button
              isIcon
              variant="flat"
              aria-label="Next month"
              className="size-8"
              disabled={month >= currentMonth()}
              onClick={() => shift(1)}
            >
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
          {user.role === "SuperAdmin" && data && (
            <div className="max-sm:order-last max-sm:w-full sm:w-56">
              <Select
                prefix={<BuildingOffice2Icon className="size-4" />}
                aria-label="Property"
                className="h-10"
                data={[
                  { label: "All properties", value: "" },
                  ...data.properties.map((p) => ({
                    value: p.id,
                    label: p.name,
                  })),
                ]}
                value={pgId}
                onChange={(e) => {
                  setPgId(e.target.value);
                  setReceiptFilter(null);
                }}
              />
            </div>
          )}
          {user.role === "PGAdmin" && data?.properties[0] && (
            <span className="flex items-center gap-2 text-sm max-sm:order-last max-sm:w-full">
              <BuildingOffice2Icon className="size-4" />
              {data.properties[0].name}
            </span>
          )}
          <Button
            variant="outlined"
            className="ms-auto size-10"
            isIcon
            aria-label="Refresh rent"
            title="Refresh rent"
            disabled={loading}
            onClick={() => {
              setVersion((v) => v + 1);
              reload();
            }}
          >
            <ArrowPathIcon
              className={
                "size-4 " + (loading ? "motion-safe:animate-spin" : "")
              }
            />
          </Button>
        </div>
        {failed ? (
          <LoadError subject="rent records" retry={reload} />
        ) : !data ? (
          <>
            <Loading
              label="Loading balances"
              className="grid grid-cols-2 gap-3 lg:grid-cols-3"
            >
              {[1, 2, 3].map((id) => (
                <Skeleton
                  key={id}
                  className="h-36 rounded-lg first:col-span-2 lg:first:col-span-1"
                />
              ))}
            </Loading>
            <Card>
              <TableSkeleton label="Loading rent records" columns={5} />
            </Card>
          </>
        ) : (
          <>
            <Overview data={data} student={student} onTab={changeTab} />
            {user.role !== "SuperAdmin" && (
              <Transfers
                key={version}
                dues={dues}
                today={data.today}
                student={student}
                onReceipt={setReceipt}
                refresh={reload}
              />
            )}
            <Ledger
              key={[month, pgId, tab, receiptFilter].join("/")}
              data={data}
              student={student}
              tab={tab}
              onTab={changeTab}
              dues={dues}
              onCollect={(row) => setForm({ row })}
              onRate={(row) => setForm({ row, setup: true })}
              onReceipt={setReceipt}
              disabled={loading}
              receiptFilter={receiptFilter}
            />
            <p className="dark:text-dark-300 text-xs text-gray-500">
              Totals and receipts are grouped by rent month, including payments
              received later. All amounts in INR.
            </p>
          </>
        )}
      </div>
      {form && data && (
        <RentForm
          {...form}
          cashOnly={user.role === "PGAdmin"}
          dues={dues}
          today={data.today}
          onClose={() => setForm(null)}
          onSaved={saved}
        />
      )}
      {receipt && (
        <Receipt payment={receipt} onClose={() => setReceipt(null)} />
      )}
    </Page>
  );
}
