// Import Dependencies
import { useState } from "react";
import { CheckIcon } from "@heroicons/react/20/solid";
import PropTypes from "prop-types";

// Local Imports
import { Avatar, Badge, Swap, SwapOff, SwapOn } from "components/ui";
import { StyledSwitch } from "components/shared/form/StyledSwitch";
import { Highlight } from "components/shared/Highlight";
import { ensureString } from "utils/ensureString";
import { userApi } from "server/api";

// ----------------------------------------------------------------------

const roles = {
  SuperAdmin: ["Super Admin", "primary"],
  PGAdmin: ["PG Admin", "info"],
  Staff: ["Staff", "success"],
  Tenant: ["Student", "warning"],
};

export function NameCell({ row, getValue, column, table }) {
  const globalQuery = ensureString(table.getState().globalFilter);
  const columnQuery = ensureString(column.getFilterValue());
  const user = row.original;

  return (
    <div className="flex items-center space-x-3 ltr:-ml-1 rtl:-mr-1 ">
      <Swap
        effect="flip"
        disabled={!row.getCanSelect()}
        onChange={(val) => row.toggleSelected(val === "on")}
        value={row.getIsSelected() ? "on" : "off"}
      >
        <SwapOn className="flex size-10 items-center justify-center p-1">
          <div className="flex h-full w-full items-center justify-center rounded-full bg-primary-500">
            <CheckIcon className="size-5 text-white" />
          </div>
        </SwapOn>
        <SwapOff>
          <Avatar
            size={10}
            classNames={{
              root: "rounded-full border-2 border-dashed border-transparent p-0.5 transition-colors group-hover/tr:border-gray-400 dark:group-hover/tr:border-dark-300",
              display: "text-xs-plus",
            }}
            src={user.avatar}
            initialColor="auto"
            name={user.fullName || user.email || user.name || "User"}
          />
        </SwapOff>
      </Swap>

      <div className="font-medium text-gray-800 dark:text-dark-100">
        <Highlight query={[globalQuery, columnQuery]}>
          {getValue() || user.email || "Unknown"}
        </Highlight>
      </div>
    </div>
  );
}

export function RoleCell({ getValue }) {
  const [label, color] = roles[getValue()] ?? [getValue(), "neutral"];
  return <Badge color={color} variant="outlined">{label}</Badge>;
}

export function StatusCell({
  getValue,
  row: { index, original },

  table,
}) {
  const val = getValue();
  const [loading, setLoading] = useState(false);

  const onChange = async (checked) => {
    setLoading(true);
    try {
      await userApi.update(original.id, { isActive: checked });
      table.options.meta?.updateData(index, "isActive", checked);
    } catch (error) {
      alert(error.message || "Could not change account status.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <StyledSwitch
      className="mx-auto"
      aria-label={`Active account for ${original.email}`}
      disabled={!table.options.meta.canEdit(original) || loading}
      checked={val}
      onChange={onChange}
      loading={loading}
    />
  );
}

NameCell.propTypes = {
  getValue: PropTypes.func,
  row: PropTypes.object,
  column: PropTypes.object,
  table: PropTypes.object,
};

RoleCell.propTypes = {
  getValue: PropTypes.func,
  row: PropTypes.object,
};

StatusCell.propTypes = {
  getValue: PropTypes.func,
  row: PropTypes.object,
  column: PropTypes.object,
  table: PropTypes.object,
};


