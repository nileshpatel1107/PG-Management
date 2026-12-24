import { flexRender } from "@tanstack/react-table";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import PropTypes from "prop-types";
import { Card, Input, Table, THead, TBody, Tr, Th, Td } from "components/ui";
import {
  TableSkeleton,
  Refreshing,
  LoadError,
} from "components/shared/Loading";
import { EmptyState } from "components/shared/EmptyState";
import { PaginationSection } from "./PaginationSection";

export function SearchableTable({
  table,
  loading,
  subject,
  retry,
  label,
  empty,
}) {
  const { rows } = table.getRowModel();
  const refreshing = loading && table.getCoreRowModel().rows.length > 0;
  const query = table.getState().globalFilter ?? "";
  const matches = table.getFilteredRowModel().rows.length;

  return (
    <Card className="overflow-hidden">
      <div className="border-gray-150 dark:border-dark-500 flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div className="w-full sm:max-w-xs">
          <Input
            type="search"
            aria-label={label}
            placeholder={label}
            prefix={<MagnifyingGlassIcon className="size-4" />}
            value={query}
            onChange={(event) => table.setGlobalFilter(event.target.value)}
          />
        </div>
        {refreshing && <Refreshing />}
        {!loading && !retry && (
          <span
            role="status"
            className="dark:text-dark-300 text-sm text-gray-500"
          >
            {matches} {matches === 1 ? "result" : "results"}
          </span>
        )}
      </div>
      {retry ? (
        <LoadError subject={subject} retry={retry} />
      ) : loading && !refreshing ? (
        <TableSkeleton
          label={"Loading " + subject}
          columns={table.getVisibleLeafColumns().length}
        />
      ) : !rows.length ? (
        <EmptyState>
          {query ? "No matches. Try another search." : empty}
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto">
            <Table hoverable className="w-full max-sm:block">
              <THead className="max-sm:sr-only">
                {table.getHeaderGroups().map((group) => (
                  <Tr key={group.id}>
                    {group.headers.map((header) => (
                      <Th key={header.id}>
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                      </Th>
                    ))}
                  </Tr>
                ))}
              </THead>
              <TBody className="max-sm:divide-gray-150 dark:max-sm:divide-dark-500 max-sm:block max-sm:divide-y">
                {rows.map((row) => (
                  <Tr key={row.id} className="max-sm:block max-sm:py-3">
                    {row.getVisibleCells().map((cell) => (
                      <Td
                        key={cell.id}
                        className="max-sm:flex max-sm:items-start max-sm:gap-3 max-sm:py-2 max-sm:whitespace-normal"
                      >
                        <span
                          aria-hidden="true"
                          className="dark:text-dark-300 w-20 shrink-0 text-xs text-gray-500 sm:hidden"
                        >
                          {cell.column.columnDef.header}
                        </span>
                        <div className="min-w-0 wrap-anywhere">
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </div>
                      </Td>
                    ))}
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
          {matches > 10 && (
            <div className="dark:border-dark-500 border-t border-gray-200 p-4">
              <PaginationSection table={table} />
            </div>
          )}
        </>
      )}
    </Card>
  );
}

SearchableTable.propTypes = {
  table: PropTypes.object.isRequired,
  loading: PropTypes.bool.isRequired,
  label: PropTypes.string.isRequired,
  subject: PropTypes.string.isRequired,
  retry: PropTypes.func,
  empty: PropTypes.string.isRequired,
};
