import { useState } from "react";
import PropTypes from "prop-types";
import { Button } from "components/ui";
import { ConfirmModal } from "components/shared/ConfirmModal";
import { userApi } from "server/api";

export function SelectedRowsActions({ table }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const selected = table.getSelectedRowModel().rows;
  if (!selected.length) return null;

  async function archive() {
    setBusy(true);
    const results = await Promise.allSettled(selected.map(({ original }) => userApi.delete(original.id)));
    const failed = results.filter((item) => item.status === "rejected").length;
    setBusy(false);
    setConfirm(false);
    table.resetRowSelection();
    if (failed) alert(`Could not archive ${failed} of ${selected.length} users.`);
    await table.options.meta.refreshData();
  }

  return (
    <div className="sticky bottom-2 z-10 mx-auto flex items-center gap-3 rounded-xl bg-white p-3 shadow-lg dark:bg-dark-600">
      <span>{selected.length} selected</span>
      <Button variant="flat" onClick={() => table.resetRowSelection()}>Clear</Button>
      <Button color="error" onClick={() => setConfirm(true)}>Archive</Button>
      <ConfirmModal show={confirm} state="pending" confirmLoading={busy}
        onClose={() => !busy && setConfirm(false)} onOk={archive}
        messages={{ pending: {
          title: `Archive ${selected.length} selected accounts?`,
          description: "These users will lose access and their beds will be released. Their records will be kept.",
          actionText: "Archive",
        } }}
      />
    </div>
  );
}

SelectedRowsActions.propTypes = { table: PropTypes.object.isRequired };
