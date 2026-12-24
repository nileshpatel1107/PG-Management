import { useBreakpointsContext } from "app/contexts/breakpoint/context";
import { EmptyState } from "components/shared/EmptyState";
// Import Dependencies
import {
  getCoreRowModel,
  getFacetedMinMaxValues,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  flexRender,
} from "@tanstack/react-table";
import clsx from "clsx";
import { useState, useCallback, useEffect } from "react";

// Local Imports
import { Page } from "components/shared/Page";
import { Box, Card, Spinner } from "components/ui";
import { useLockScrollbar, useDidUpdate, useLocalStorage } from "hooks";
import { fuzzyFilter } from "utils/react-table/fuzzyFilter";
import { useSkipper } from "utils/react-table/useSkipper";
import { Toolbar } from "./Toolbar";
import { columns } from "./columns";
import { PaginationSection } from "components/shared/table/PaginationSection";
import { SelectedRowsActions } from "./SelectedRowsActions";
import { ListView } from "./ListView";
import { userApi } from "server/api";
import { useAuthContext } from "app/contexts/auth/context";
import UserFormModal from "./UserFormModal";
import UserViewModal from "./UserViewModal";

// ----------------------------------------------------------------------

export default function UsersPage() {
  const { user: currentUser } = useAuthContext();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState(null);

  const [tableSettings, setTableSettings] = useState({
    enableFullScreen: false,
    enableRowDense: false,
    enableSorting: true,
    enableColumnFilters: true,
  });

  const [globalFilter, setGlobalFilter] = useState("");

  const [sorting, setSorting] = useState([]);

  const { isXs } = useBreakpointsContext();
  const [viewPreference, setViewType] = useLocalStorage(
    "users-table-view-type",
    null,
  );

  const viewType = viewPreference || (isXs ? "grid" : "list");
  const [columnVisibility, setColumnVisibility] = useLocalStorage(
    "column-visibility-users",
    {},
  );

  const [columnPinning, setColumnPinning] = useLocalStorage(
    "column-pinning-users",
    {},
  );

  const [autoResetPageIndex, skipAutoResetPageIndex] = useSkipper();


  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await userApi.getAll();
      const usersData = response.data || response;
      setUsers(Array.isArray(usersData) ? usersData : []);
    } catch (error) {
      console.error("Failed to fetch users:", error);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCreate = () => {
    setEditingUser(null);
    setIsFormOpen(true);
  };

  const loadDetails = async (user, edit) => {
    try {
      const { data } = await userApi.getById(user.id);
      if (edit) {
        setEditingUser(data);
        setIsFormOpen(true);
      } else {
        setViewingUser(data);
        setIsViewOpen(true);
      }
    } catch (error) {
      alert(error.message || "Could not load this user.");
    }
  };

  const handleFormSubmit = async () => {
    await fetchUsers();
    setIsFormOpen(false);
    setEditingUser(null);
  };

  const table = useReactTable({
    data: users,
    columns: columns,
    initialState: {
      pagination: {
        pageSize: 20,
      },
    },
    state: {
      globalFilter,
      sorting,
      columnVisibility,
      columnPinning,
      tableSettings,
      viewType,
    },
    meta: {
      canEdit: (account) => currentUser.id !== account.id &&
        (currentUser.role === "SuperAdmin" || ["Staff", "Tenant"].includes(account.role)),
      canArchive: (account) => currentUser.role === "SuperAdmin" && account.role !== "SuperAdmin",
      updateData: (rowIndex, columnId, value) => {
        // Skip page index reset until after next rerender
        skipAutoResetPageIndex();
        setUsers((old) =>
          old.map((row, index) => {
            if (index === rowIndex) {
              return {
                ...old[rowIndex],
                [columnId]: value,
              };
            }
            return row;
          }),
        );
      },
      deleteRow: (row) => {
        // Skip page index reset until after next rerender
        skipAutoResetPageIndex();
        setUsers((old) =>
          old.filter((oldRow) => oldRow.id !== row.original.id),
        );
      },
      deleteRows: (rows) => {
        // Skip page index reset until after next rerender
        skipAutoResetPageIndex();
        const rowIds = rows.map((row) => row.original.id);
        setUsers((old) => old.filter((row) => !rowIds.includes(row.id)));
      },
      setTableSettings,
      setViewType,
      onEdit: (user) => loadDetails(user, true),
      onView: (user) => loadDetails(user, false),
      refreshData: fetchUsers,
    },
    filterFns: {
      fuzzy: fuzzyFilter,
    },
    enableSorting: tableSettings.enableSorting,
    enableColumnFilters: tableSettings.enableColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    onGlobalFilterChange: setGlobalFilter,
    getFilteredRowModel: getFilteredRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getFacetedMinMaxValues: getFacetedMinMaxValues(),
    globalFilterFn: fuzzyFilter,
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),

    getPaginationRowModel: getPaginationRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onColumnPinningChange: setColumnPinning,

    autoResetPageIndex,
    enableRowSelection: (row) => currentUser.role === "SuperAdmin" && row.original.role !== "SuperAdmin",
  });

  useDidUpdate(() => table.resetRowSelection(), [users]);

  useLockScrollbar(tableSettings.enableFullScreen);

  const rows = table.getRowModel().rows;

  const WrapComponent = viewType === "list" ? Card : Box;

  const canCreate = ["PGAdmin", "SuperAdmin"].includes(currentUser?.role);

  if (loading) {
    return (
      <Page title="Users Management">
        <div className="flex items-center justify-center py-12">
          <Spinner />
        </div>
      </Page>
    );
  }

  return (
    <Page title="Users Management">
      <div className="transition-content w-full pb-5">
        <div
          className={clsx(
            "flex h-full w-full flex-col",
            tableSettings.enableFullScreen &&
              "fixed inset-0 z-61 bg-white pt-3 dark:bg-dark-900",
          )}
        >
          <Toolbar table={table} onCreateUser={handleCreate} canCreate={canCreate} />
          <div
            className={clsx(
              "transition-content flex grow flex-col pt-3",
              tableSettings.enableFullScreen
                ? "overflow-hidden"
                : "px-(--margin-x)",
            )}
          >
            <WrapComponent
              className={clsx(
                "relative flex grow flex-col",
                tableSettings.enableFullScreen && "overflow-hidden",
              )}
            >
              {viewType === "list" && (
                <ListView table={table} flexRender={flexRender} rows={rows} />
              )}

              {viewType === "grid" && (
                <div className="grid min-h-0 gap-4 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
                  {rows.map((row) => (
                    <Card key={row.id} className="min-w-0 space-y-4 p-5">
                      {row.getVisibleCells().map((cell) => (
                        <div key={cell.id} className="flex items-center justify-between gap-3 text-sm wrap-anywhere">
                          {cell.column.id !== "name" && (
                            <span className="shrink-0 text-gray-500 dark:text-dark-300">
                              {cell.column.columnDef.label}
                            </span>
                          )}
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </div>
                      ))}
                    </Card>
                  ))}
                  {!rows.length && (
                    <Card className="col-span-full">
                      <EmptyState>{table.getPreFilteredRowModel().rows.length ? "No users match your filters" : "No users found"}</EmptyState>
                    </Card>
                  )}
                </div>
              )}

              {table.getCoreRowModel().rows.length > 0 && (
                <div
                  className={clsx(
                    "pb-4 sm:pt-4",
                    (viewType === "list" || tableSettings.enableFullScreen) &&
                      "px-4 sm:px-5",
                    tableSettings.enableFullScreen &&
                      "bg-gray-50 dark:bg-dark-800",
                    !(
                      table.getIsSomeRowsSelected() ||
                      table.getIsAllRowsSelected()
                    ) && "pt-4",
                    viewType === "grid" &&
                      !tableSettings.enableFullScreen &&
                      "mt-3",
                  )}
                >
                  <PaginationSection table={table} />
                </div>
              )}
            </WrapComponent>
            <SelectedRowsActions table={table} />
          </div>
        </div>
      </div>

      {isFormOpen && (
        <UserFormModal
          isOpen={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setEditingUser(null);
          }}
          onSubmit={handleFormSubmit}
          user={editingUser}
        />
      )}

      {isViewOpen && (
        <UserViewModal
          isOpen={isViewOpen}
          onClose={() => {
            setIsViewOpen(false);
            setViewingUser(null);
          }}
          user={viewingUser}
        />
      )}
    </Page>
  );
}
