import { useList } from "hooks/useResource";
import { useSearchParams } from "react-router";
import { SearchableTable } from "components/shared/table/SearchableTable";
// Import Dependencies
import { useMemo, useState, useCallback } from "react";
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
import { ConfirmModal } from "components/shared/ConfirmModal";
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
  const role = String(currentUser?.role || currentUser?.Role || "").toLowerCase();
  const isPGAdmin = role === "pgadmin" || role === "2";
  const canCreate = role === "tenant" || role === "4";

  const pgId = currentUser?.pgId;
  const getComplaints = useCallback(() => isPGAdmin
    ? complaintApi.getByPgId(pgId) : complaintApi.getMyComplaints(), [isPGAdmin, pgId]);
  const { data: complaints, loading, failed, reload: fetchComplaints } = useList(getComplaints);
  const [editing, setEditing] = useState(null);
  const [withdraw, setWithdraw] = useState(null);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [params, setParams] = useSearchParams();
  const isFormOpen = params.get("new") === "1" && ["Tenant", 4].includes(currentUser?.role);
  const setIsFormOpen = (open) => setParams(open ? { new: "1" } : {}, { replace: true });

  const handleCreate = () => {
    setIsFormOpen(true);
  };

  const handleFormSubmit = async () => {
    await fetchComplaints();
    setEditing(null);
    setIsFormOpen(false);
  };

  const saveStatus = useCallback(async (id, status) => {
    setUpdatingId(id);
    try {
      await complaintApi.changeStatus(id, status);
      await fetchComplaints();
    } catch (error) {
      alert(error.message || "Could not update the complaint.");
    } finally {
      setUpdatingId(null);
    }
  }, [fetchComplaints]);

  const withdrawComplaint = async () => {
    setSaving(true);
    try {
      await complaintApi.delete(withdraw.id);
      setWithdraw(null);
      await fetchComplaints();
    } catch (error) {
      alert(error.message || "Could not withdraw this complaint.");
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Title",
        cell: (info) => <p className="max-w-xs font-medium whitespace-normal wrap-anywhere">{info.getValue()}</p>,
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
      {
        id: "actions",
        header: "Actions",
        cell: ({ row: { original: item } }) => isPGAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="rounded-lg border border-gray-300 bg-white p-2 text-sm dark:border-dark-400 dark:bg-dark-700"
              aria-label={`Status for ${item.title}`}
              value={item.status}
              disabled={!!updatingId}
              aria-busy={updatingId === item.id}
              onChange={(event) => saveStatus(item.id, event.target.value)}
            >
              {["Pending", "InProgress", "Resolved", "Closed"].map((status) =>
                <option key={status} value={status}>{STATUS_LABELS[status]}</option>
              )}
            </select>
            {updatingId === item.id && <span role="status" className="text-xs">Saving...</span>}
          </div>
        ) : item.status === "Pending" ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outlined" onClick={() => setEditing(item)}>Edit</Button>
            <Button variant="flat" color="error" onClick={() => setWithdraw(item)}>Withdraw</Button>
          </div>
        ) : <span className="text-xs">Read only</span>,
      },
    ],
    [isPGAdmin, updatingId, saveStatus]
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

          <SearchableTable subject="complaints" retry={failed ? fetchComplaints : undefined} table={table} loading={loading} label="Search complaints" empty="No complaints found" />
        </div>
      </div>

      {withdraw && (
        <ConfirmModal show state="pending" confirmLoading={saving} onClose={() => !saving && setWithdraw(null)} onOk={withdrawComplaint}
          messages={{ pending: { title: "Withdraw complaint?", description: withdraw.title, actionText: "Withdraw" } }} />
      )}
      {(isFormOpen || editing) && (
        <ComplaintFormModal
          isOpen
          complaint={editing}
          onClose={() => { setEditing(null); setIsFormOpen(false); }}
          onSubmit={handleFormSubmit}
        />
      )}
    </Page>
  );
}







