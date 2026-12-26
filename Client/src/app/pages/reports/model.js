import { labelDate, labelMonth } from "../rent/format";

export const rate = (value) =>
  value == null ? "N/A" : (value * 100).toFixed(1).replace(/\.0$/, "") + "%";
const totals = (rooms, tracked) => {
  const capacity = rooms.reduce((sum, r) => sum + r.capacity, 0);
  const occupied = rooms.reduce((sum, r) => sum + r.occupied, 0);
  return tracked
    ? {
        capacity,
        occupied,
        vacant: Math.max(0, capacity - occupied),
        occupancy: capacity ? occupied / capacity : null,
      }
    : { capacity: null, occupied: null, vacant: null, occupancy: null };
};

export function reportModel(data) {
  const tracked = data.period >= data.trackingFrom;
  const groups = new Map(data.rows.map((p) => [p.id, []]));
  const rooms = data.rooms.map((r) => {
    const row = { ...r, ...totals([r], true) };
    groups.get(r.pg).push(row);
    return row;
  });
  const rows = data.rows.map((p) => ({
    ...p,
    name: p.name + (p.isDeleted ? " (archived)" : ""),
    ...totals(groups.get(p.id), tracked),
    rooms: groups.get(p.id),
  }));
  const all = {
    ...totals(rooms, tracked),
    revenue: data.trend.at(-1).amount,
    receipts: data.methods.reduce((sum, m) => sum + m.count, 0),
  };
  const scope = rows.length === 1 ? rows[0].name : "All properties";
  const note = tracked
    ? (data.isCurrent ? "Live bed counts" : "Month-end bed counts") +
      " as of " +
      labelDate(data.asOf) +
      " (IST)."
    : "Bed counts unavailable. Tracking began " +
      labelMonth(data.trackingFrom) +
      ".";
  return {
    ...data,
    rows,
    rooms,
    tracked,
    all,
    scope,
    note,
    month: labelMonth(data.period),
  };
}
