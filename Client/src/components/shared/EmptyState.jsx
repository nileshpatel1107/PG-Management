import PropTypes from "prop-types";
import emptyBox from "assets/illustrations/girl-empty-box.svg";

export function EmptyState({ children }) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-5 text-center whitespace-normal">
      <img alt="" src={emptyBox} className="h-32 w-44 object-contain" />
      <p className="max-w-sm font-medium text-gray-600 dark:text-dark-200">{children}</p>
    </div>
  );
}

EmptyState.propTypes = { children: PropTypes.node.isRequired };
