const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const money = (value) =>
  value == null ? "—" : inr.format(value).replace(/\.00$/, "");
export const labelMonth = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const labelDate = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const currentMonth = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
export const bedLabel = (row) =>
  [row.room && "Room " + row.room, row.bed && "Bed " + row.bed]
    .filter(Boolean)
    .join(" · ");
export const status = (row) =>
  row.rent == null
    ? "Not set"
    : row.rent === 0
      ? "No rent"
      : !row.balance
        ? "Paid"
        : row.paid > 0
          ? "Partial"
          : "Unpaid";
export const methods = ["Cash", "UPI", "Bank transfer", "Card"];
