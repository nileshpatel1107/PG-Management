// Use a disposable local PGMS database. This test creates real records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.PAYROLL_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
const tag = process.env.PAYROLL_TEST_TAG || randomUUID().slice(0, 8);
const password = process.env.PAYROLL_FIXTURE_PASSWORD || randomUUID();

async function api(
  token,
  path,
  body,
  status = 200,
  method = body ? "POST" : "GET",
) {
  const r = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const result = await r.json().catch(() => ({}));
  if (status === null) return r.status;
  assert.equal(
    r.status,
    status,
    path + " " + (result.message || result.title || ""),
  );
  return result.data;
}
const login = async (email, password) =>
  (await api(null, "/auth/login", { email, password })).accessToken;
const admin = await login("admin@pgms.com", process.env.PAYROLL_ADMIN_PASSWORD);
const email = (name) => name + "-" + tag + "@example.test";
const account = (token, name, role, props = {}) =>
  api(token, "/users", { email: email(name), password, role, ...props });
const pg = (name) =>
  api(admin, "/pg", { name: name + " " + tag, address: "24 Park Road" });
const site = await pg("Orchid House");
const pgId = site.id;
await account(admin, "owner", "PGAdmin", { pgId });
await account(admin, "other", "PGAdmin", { pgId: (await pg("Lily House")).id });
const owner = await login(email("owner"), password);
const other = await login(email("other"), password);
const room = (roomNumber) =>
  api(owner, "/rooms", { pgId, roomNumber, capacity: 2 });
await room("A-102");
const assignment = { roomNumber: "A-102", bedNumber: "B1", monthlyRent: 9000 };
await account(owner, "isha", "Tenant", {
  ...assignment,
  fullName: "Isha Kapoor",
});
const student = await login(email("isha"), password);
const path = "/payroll";
await account(owner, "cook", "Staff", { fullName: "Priya Shah" });
await account(owner, "cleaner", "Staff", { fullName: "Ravi Patel" });
const cook = await login(email("cook"), password);
const get = async (token = owner, q = "") => api(token, path + q);
const { rows, period: month, today } = await get();
assert.equal(rows.length, 2);
const me = (await get(cook)).rows;
assert.equal(me.length, 1);
const { staffId } = me[0];
const read = async () => (await get()).rows.find((r) => r.staffId === staffId);
const save = (token, input, status = 200, id = staffId) =>
  api(token, path + "/" + id, { pgId, month, ...input }, status, "PUT");
const marks = { action: "attendance", days: { 1: "Absent" } };
await api(student, path, null, 403);
await api(other, path + "?pgId=" + pgId, null, 404);
await save(other, marks, 404);
await save(cook, marks, 403);
await save(owner, { ...marks, days: { 32: "Present" } }, 400);
await save(owner, { ...marks, days: { 1: "invalid" } }, 400);
await save(owner, marks);
await save(owner, marks, 409);
const prior = new Date(month);
prior.setUTCMonth(prior.getUTCMonth() - 1);
const previous = prior.toISOString().slice(0, 10);
await save(owner, {
  ...marks,
  month: previous,
  days: {
    1: "Present",
    2: "Half day",
    3: "Absent",
    4: "Paid leave",
    5: "Day off",
  },
});
const before = async () =>
  (await get(owner, "?month=" + previous)).rows.find(
    (r) => r.staffId === staffId,
  );
const salary = {
  action: "salary",
  month: previous,
  salary: 15000,
  unpaidRate: 500,
  bonus: 500,
  deduction: 150,
  notes: "Travel adjustment",
  revision: (await before()).revision,
};
await save(owner, { ...salary, deduction: 20000 }, 400);
await save(admin, salary);
const draft = await before();
assert.equal(draft.net, 14600);
assert.equal(draft.unpaidDays, 1.5);
assert.equal((await read()).suggestedSalary, 15000);
const payment = {
  action: "pay",
  month: previous,
  revision: draft.revision,
  expectedNet: 14600,
  paidOn: today,
  method: "UPI",
  confirmed: true,
  reference: "TX123",
};
await save(owner, { ...payment, expectedNet: 100 }, 400);
await save(owner, { ...payment, reference: "" }, 400);
assert.deepEqual(
  (
    await Promise.all([save(owner, payment, null), save(owner, payment, null)])
  ).sort(),
  [200, 409],
);
const paid = await before();
await save(owner, { ...salary, revision: paid.revision }, 409);
await save(owner, {
  ...marks,
  month: previous,
  revision: paid.revision,
  days: { 1: "Present" },
});
assert.equal((await before()).net, 14600);
assert.equal((await before()).days[2], undefined);
const finance = (await api(owner, "/finance")).bills;
assert.equal(finance.length, 1);
const bill = finance[0];
assert.equal(bill.payrollMonth, previous);
assert.equal(bill.payments[0].amount, 14600);
assert.equal(bill.category, "Staff salaries");
await api(
  owner,
  "/finance/" + bill.id + "?revision=" + bill.revision,
  null,
  409,
  "DELETE",
);
await api(owner, "/finance/" + bill.id, { ...bill, amount: 15000 }, 409, "PUT");
const second = rows.find((r) => r.staffId !== staffId).staffId;
await save(owner, { ...salary, revision: null }, 200, second);
const secondRow = (await get(owner, "?month=" + previous)).rows.find(
  (r) => r.staffId === second,
);
await save(
  owner,
  { ...payment, revision: secondRow.revision, expectedNet: secondRow.net },
  409,
  second,
);
assert.equal((await api(owner, "/finance")).bills.length, 1);
console.log(
  "Staff access, cross-property isolation, attendance, deductions, salary carry-forward, duplicate posting, Finance and paid locks passed",
);
