// Adapted from the Tailux travel dashboard analytics widget.
import Chart from "react-apexcharts";
import PropTypes from "prop-types";
import { Card } from "components/ui";

export function Occupancy({ analytics, color, isDark }) {
  const { occupancyRate, occupiedBeds, availableBeds, totalCapacity } = analytics;
  const options = {
    chart: { sparkline: { enabled: true }, fontFamily: "inherit" },
    colors: [color],
    labels: ["Occupied"],
    stroke: { lineCap: "round" },
    plotOptions: {
      radialBar: {
        hollow: { size: "68%" },
        track: { background: isDark ? "#334155" : "#e2e8f0" },
        dataLabels: {
          name: { offsetY: 22, fontSize: "13px", color: isDark ? "#cbd5e1" : "#475569" },
          value: { offsetY: -14, fontSize: "28px", fontWeight: 600, color: isDark ? "#f1f5f9" : "#1e293b" },
        },
      },
    },
  };

  return (
    <Card className="min-w-0 p-5">
      <h3 className="font-medium text-gray-800 dark:text-dark-100">Bed occupancy</h3>
      {totalCapacity ? (
        <>
          <div aria-hidden="true" className="my-2">
            <Chart type="radialBar" height={180} options={options} series={[occupancyRate]} />
          </div>
          <p className="sr-only">{occupancyRate}% occupied</p>
          <dl className="grid grid-cols-2 divide-x divide-gray-200 text-center dark:divide-dark-500">
            {[["Occupied", occupiedBeds], ["Available", availableBeds]].map(([label, count]) => (
              <div key={label}>
                <dt className="text-xs text-gray-500 dark:text-dark-300">{label}</dt>
                <dd className="mt-1 text-xl font-semibold text-gray-800 dark:text-dark-100">{count}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="py-12 text-center text-gray-500 dark:text-dark-300">No bed capacity recorded</p>
      )}
    </Card>
  );
}

Occupancy.propTypes = {
  analytics: PropTypes.shape({
    occupancyRate: PropTypes.number.isRequired,
    occupiedBeds: PropTypes.number.isRequired,
    availableBeds: PropTypes.number.isRequired,
    totalCapacity: PropTypes.number.isRequired,
  }).isRequired,
  color: PropTypes.string.isRequired,
  isDark: PropTypes.bool.isRequired,
};
