import { labelMonth } from "../rent/format.js";
const cents = (n) => Math.round(n * 100);
export const balance = (b) =>
  (cents(b.amount) - b.payments.reduce((sum, p) => sum + cents(p.amount), 0)) /
  100;
const key = (date) => date.slice(0, 7);
export function summarize(data, pgId) {
  const { income, bills, properties, period, today } = data;
  const month = key(period);
  const payments = bills.flatMap((b) => b.payments.map((p) => ({ ...p, b })));
  function totals(m, id) {
    const selected = (x) => !id || x.pgId === id;
    const rent = income
      .filter(
        (x) =>
          selected(x) && x.year === +m.slice(0, 4) && x.month === +m.slice(5),
      )
      .reduce((s, x) => s + cents(x.amount), 0);
    let costs = 0,
      purchases = 0;
    for (const p of payments)
      if (selected(p.b) && key(p.paidOn) === m) {
        if (p.b.capital) purchases += cents(p.amount);
        else costs += cents(p.amount);
      }
    return {
      month: m,
      rent: rent / 100,
      costs: costs / 100,
      purchases: purchases / 100,
      paid: (costs + purchases) / 100,
      profit: (rent - costs) / 100,
      net: (rent - costs - purchases) / 100,
      margin: rent ? Math.round(((rent - costs) * 1000) / rent) / 10 : null,
    };
  }
  const trend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(period);
    d.setUTCMonth(d.getUTCMonth() + i - 5);
    return totals(key(d.toISOString()));
  });
  const current = trend[5];
  const entries = payments.filter((p) => key(p.paidOn) === month);
  const groups = new Map();
  for (const p of entries)
    groups.set(p.b.category, (groups.get(p.b.category) || 0) + cents(p.amount));
  const categories = Array.from(groups, ([name, n]) => [name, n / 100]).sort(
    (a, b) => b[1] - a[1],
  );
  const list = bills.filter(
    (b) =>
      key(b.due) === month ||
      (balance(b) > 0 && key(b.due) < month) ||
      b.payments.some((p) => key(p.paidOn) === month),
  );
  const outstanding = list.filter((b) => key(b.due) <= month && balance(b) > 0);
  const due = outstanding.reduce((s, b) => s + cents(balance(b)), 0) / 100;
  const sites = properties
    .filter((p) => !pgId || p.id === pgId)
    .map((p) => ({ ...p, ...totals(month, p.id) }));
  const name = (b) => properties.find((p) => p.id === b.pgId)?.name;
  const header = [
    "Rent (INR)",
    "Operating (INR)",
    "Profit (INR)",
    "Purchases (INR)",
    "Net cash (INR)",
  ];
  const values = (x) => [x.rent, x.costs, x.profit, x.purchases, x.net];
  const report = {
    period,
    month: labelMonth(period),
    scope: sites.length === 1 ? sites[0].name : "All properties",
    intro:
      "Cash basis. Operating profit is rent received less operating payments. Net cash also deducts major purchases.",
    note:
      "Balances as of " +
      today +
      ". Includes open earlier bills. Outstanding through " +
      month +
      " (INR) " +
      due.toFixed(2),
    sections: [
      [
        "Property summary",
        ["Property", ...header],
        sites.map((x) => [x.name, ...values(x)]),
      ],
      [
        "Six month trend",
        ["Month", ...header],
        trend.map((x) => [x.month, ...values(x)]),
      ],
      [
        "Monthly budgets",
        [
          "Property",
          "Category",
          "Limit (INR)",
          "Paid (INR)",
          "Left (INR)",
          "Warn at",
          "Status",
        ],
        (data.budgets || []).map((b) => [
          name(b),
          b.category || "All spending",
          b.amount,
          b.spent,
          (cents(b.amount) - cents(b.spent)) / 100,
          b.warningPercent + "%",
          b.status,
        ]),
      ],
      ["Expense categories", ["Category", "Paid (INR)"], categories],
      [
        "Bills",
        ["Property", "Expense", "Due", "Vendor", "Bill (INR)", "Open (INR)"],
        list.map((b) => [
          name(b),
          b.title,
          b.due,
          b.vendor,
          b.amount,
          balance(b),
        ]),
      ],
      [
        "Payments",
        [
          "Property",
          "Expense",
          "Category",
          "Type",
          "Paid on",
          "Method",
          "Paid (INR)",
        ],
        entries.map((p) => [
          name(p.b),
          p.b.title,
          p.b.category,
          p.b.capital ? "Purchase" : "Operating",
          p.paidOn,
          p.method,
          p.amount,
        ]),
      ],
    ],
  };
  return {
    ...data,
    current,
    trend,
    categoriesPaid: categories,
    list,
    due,
    sites,
    name,
    report,
    outstanding,
  };
}
