import { lazy, Suspense } from "react";
import PropTypes from "prop-types";
import { Loading } from "components/shared/Loading";
import { useMediaQuery } from "hooks/useMediaQuery";
import { ChartPlaceholder } from "./AnalyticsSkeleton";

const ApexChart = lazy(() => import("react-apexcharts"));

export function Chart({ type, options, ...props }) {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const settings = reducedMotion
    ? {
        ...options,
        chart: { ...options.chart, animations: { enabled: false } },
      }
    : options;
  return (
    <Suspense
      fallback={
        <Loading label="Loading chart">
          <ChartPlaceholder type={type} />
        </Loading>
      }
    >
      <ApexChart type={type} options={settings} {...props} />
    </Suspense>
  );
}

Chart.propTypes = {
  type: PropTypes.string.isRequired,
  options: PropTypes.object.isRequired,
};
