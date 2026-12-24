// Adapted from Tailux's teacher dashboard welcome card.
import PropTypes from "prop-types";
import { Card } from "components/ui";
import studentArt from "assets/illustrations/boy-dashboard.svg";
import adminArt from "assets/illustrations/performance-indigo.svg";

export function Welcome({ student, label, title, description, children }) {
  return (
    <Card skin="none" className="flex flex-col items-center gap-4 overflow-hidden bg-linear-to-l from-purple-400 via-indigo-600 to-indigo-800 p-5 text-white sm:flex-row sm:p-6">
      <img src={student ? studentArt : adminArt} alt="" className="h-28 w-44 object-contain sm:order-last sm:h-40 sm:w-1/3" />
      <div className="min-w-0 flex-1 text-center wrap-anywhere sm:text-start">
        <p className="text-xs font-semibold tracking-widest text-indigo-100 uppercase">{label}</p>
        <h2 className="mt-2 text-2xl font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-indigo-50">{description}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">{children}</div>
      </div>
    </Card>
  );
}

Welcome.propTypes = {
  student: PropTypes.bool,
  label: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};
