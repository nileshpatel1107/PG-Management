import { useSearchParams } from "react-router";
import { SearchableTable } from "components/shared/table/SearchableTable";
// Import Dependencies
import { useMemo, useState, useCallback, useEffect } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
} from "@tanstack/react-table";
import { PlusIcon } from "@heroicons/react/24/outline";

// Local Imports
import { Page } from "components/shared/Page";
import { Button, Badge } from "components/ui";
import { complaintApi } from "server/api";
import { useAuthContext } from "app/contexts/auth/context";
import ComplaintFormModal from "./ComplaintFormModal";

// ----------------------------------------------------------------------

const STATUS_LABELS = {
  1: "Pending",
  2: "In Progress",
  3: "Resolved",
  4: "Closed",
  Pending: "Pending",
  InProgress: "In Progress",
  Resolved: "Resolved",
  Closed: "Closed",
};

const STATUS_COLORS = {
  1: "warning",
  2: "info",
  3: "success",
  4: "neutral",
  Pending: "warning",
  InProgress: "info",
  Resolved: "success",
  Closed: "neutral",
};

export default function ComplaintsPage() {
  const { user: currentUser } = useAuthContext();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const isFormOpen = params.get("new") === "1" && ["Tenant", 4].includes(currentUser?.role);
  const setIsFormOpen = (open) => setParams(open ? { new: "1" } : {}, { replace: true });

  const fetchComplaints = useCallback(async () => {
    try {
      setLoading(true);
      const role = String(currentUser?.role || currentUser?.Role || "").toLowerCase();
      const isPGAdmin = role === "pgadmin" || role === "2";
      const response = isPGAdmin
        ? await complaintApi.getByPgId(currentUser.pgId)
        : await complaintApi.getMyComplaints();
      const complaintsData = response.data || response;
      setComplaints(Array.isArray(complaintsData) ? complaintsData : []);
    } catch (error) {
      console.error("Failed to fetch complaints:", error);
      setComplaints([]);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  const handleCreate = () => {
    setIsFormOpen(true);
  };

  const handleFormSubmit = async () => {
    await fetchComplaints();
    setIsFormOpen(false);
  };

  const columns = useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Title",
        cell: (info) => info.getValue(),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: (info) => {
          const desc = info.getValue() ?? "";
          return <p className="max-w-md min-w-40 whitespace-normal wrap-anywhere">{desc}</p>;
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: (info) => {
          const status = info.getValue();
          return (
            <Badge color={STATUS_COLORS[status] || "neutral"}>
              {STATUS_LABELS[status] || status}
            </Badge>
          );
        },
      },
      {
        accessorKey: "createdAt",
        header: "Created",
        cell: (info) => {
          const date = new Date(info.getValue());
          return date.toLocaleDateString();
        },
      },
    ],
    []
  );

  const table = useReactTable({
    data: complaints,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
      },
    },
  });

  const role = String(currentUser?.role || currentUser?.Role || "").toLowerCase();
  const isPGAdmin = role === "pgadmin" || role === "2";
  const canCreate = role === "tenant" || role === "4";

  return (
    <Page title="Complaints">
      <div className="transition-content w-full px-(--margin-x) pt-5 lg:pt-6">
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-gray-800 dark:text-dark-50">
              {isPGAdmin ? "PG Complaints" : "My Complaints"}
            </h2>
            {canCreate && (
              <Button className="gap-2" onClick={handleCreate} color="primary">
                <PlusIcon className="size-4" />
                <span>Raise Complaint</span>
              </Button>
            )}
          </div>

          <SearchableTable table={table} loading={loading} label="Search complaints" empty="No complaints found" />
        </div>
      </div>

      {isFormOpen && (
        <ComplaintFormModal
          isOpen={isFormOpen}
          onClose={() => setIsFormOpen(false)}
          onSubmit={handleFormSubmit}
        />
      )}
    </Page>
  );
}







