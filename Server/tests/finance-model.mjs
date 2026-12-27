import assert from "node:assert/strict";
import {
  summarize,
  balance,
} from "../../Client/src/app/pages/finance/model.js";
const data = {
  period: "2026-02-01",
  today: "2026-02-20",
  properties: [
    { name: "PG", id: "a" },
    { name: "Annex", id: "b" },
  ],
  income: [{ pgId: "a", year: 2026, month: 2, amount: 1000 }],
  bills: [
    {
      pgId: "a",
      category: "Food",
      amount: 500,
      due: "2026-01-03",
      payments: [
        { paidOn: "2026-01-04", amount: 200.01 },
        { paidOn: "2026-02-05", amount: 100.02 },
      ],
    },
    {
      pgId: "b",
      category: "Bed",
      amount: 1500,
      due: "2026-02-03",
      capital: true,
      payments: [{ paidOn: "2026-02-04", amount: 1500 }],
    },
    {
      pgId: "b",
      category: "Rent",
      amount: 400,
      due: "2026-02-08",
      payments: [],
    },
  ],
};
const r = summarize(data);
assert.equal(balance(data.bills[0]), 199.97);
assert.equal(r.due, 599.97);
assert.equal(r.current.profit, 899.98);
assert.equal(r.current.net, -600.02);
assert.equal(r.trend[4].costs, 200.01);
assert.equal(r.trend[4].margin, null);
assert.equal(r.sites[1].net, -1500);
assert.deepEqual(r.categoriesPaid, [
  ["Bed", 1500],
  ["Food", 100.02],
]);
console.log(
  "Cross-month payments, cash, profit, balances and property totals passed",
);
