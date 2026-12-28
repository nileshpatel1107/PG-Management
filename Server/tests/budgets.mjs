// Use a disposable local PGMS database. This test creates real records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.BUDGET_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
const tag = process.env.BUDGET_TEST_TAG || randomUUID().slice(0, 8);
const password = process.env.BUDGET_FIXTURE_PASSWORD || randomUUID();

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
const admin = await login("admin@pgms.com", process.env.BUDGET_ADMIN_PASSWORD);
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
const { month, today, rows } = await api(student, "/rent");
await api(owner, "/rent/payments", {
  requestId: randomUUID(),
  tenantId: rows[0].tenantId,
  month,
  paidOn: today,
  amount: 9000,
  expectedBalance: 9000,
  method: "Cash",
});
const path = "/finance";
const read = () => api(owner, path);
const budgetPath = path + "/budgets";
const limit = { pgId, month, category: "", amount: 1000, warningPercent: 80 };
const alerts = async () =>
  (await api(owner, "/notifications")).items.filter((n) => n.kind === "budget");
await api(student, budgetPath, limit, 403);
await api(other, budgetPath, limit, 404);
for (const invalid of [
  { amount: 0 },
  { amount: 0.001 },
  { warningPercent: 100 },
  { month: "1999-01-01" },
])
  await api(owner, budgetPath, { ...limit, ...invalid }, 400);
const { id: budgetId } = await api(owner, budgetPath, limit);
const category = { ...limit, category: "Groceries", amount: 500 };
await api(admin, budgetPath, category);
await api(owner, budgetPath, { ...category, category: " groceries " }, 409);
assert.equal((await read()).budgets.length, 2);
assert.equal((await api(other, path)).budgets.length, 0);
const editBudget = budgetPath + "/" + budgetId;
const original = (await read()).budgets[0];
await api(
  other,
  editBudget,
  { ...limit, revision: original.revision },
  404,
  "PUT",
);
await api(
  owner,
  editBudget,
  { ...limit, revision: original.revision, warningPercent: 90 },
  200,
  "PUT",
);
await api(
  owner,
  editBudget,
  { ...limit, revision: original.revision },
  409,
  "PUT",
);
const bill = {
  pgId,
  title: "Produce",
  category: "groceries",
  amount: 1000,
  due: today,
  payments: [],
};
const { id } = await api(owner, path, bill);
assert.equal((await read()).budgets[0].spent, 0);
const url = path + "/" + id;
const pay = async (amount) => {
  const { revision } = (await read()).bills.find((b) => b.id === id);
  await api(
    owner,
    url,
    {
      ...bill,
      revision,
      payments: [{ method: "Cash", paidOn: today, amount }],
    },
    200,
    "PUT",
  );
};
await pay(399.99);
assert.equal((await alerts()).length, 0);
await pay(400);
const [first] = await alerts();
assert.equal(first.title, "Near limit");
await api(owner, "/notifications/read", [first.id], 204, "PUT");
assert.ok((await alerts())[0].isRead);
await pay(500);
assert.equal((await alerts())[0].title, "Limit reached");
await pay(900);
assert.deepEqual((await alerts()).map((x) => x.title).sort(), [
  "Near limit",
  "Over budget",
]);
assert.equal((await alerts()).length, 2);
assert.equal(
  (await api(other, "/notifications")).items.filter((n) => n.kind === "budget")
    .length,
  0,
);
const rev = (await read()).bills[0].revision;
await api(owner, url + "?revision=" + rev, null, 200, "DELETE");
assert.equal((await alerts()).length, 0);
await api(owner, "/recycle-bin/expense/" + id + "/restore", {}, 204);
assert.equal((await alerts()).length, 2);
const active = (await read()).budgets[0];
await api(
  other,
  editBudget + "?revision=" + active.revision,
  null,
  404,
  "DELETE",
);
await api(
  owner,
  editBudget + "?revision=" + active.revision,
  null,
  200,
  "DELETE",
);
assert.equal((await alerts()).length, 1);
const restore = "/recycle-bin/budget/" + budgetId + "/restore";
assert.ok((await api(owner, "/recycle-bin")).some((x) => x.id === budgetId));
assert.ok(!(await api(other, "/recycle-bin")).some((x) => x.id === budgetId));
await api(owner, restore, {}, 204);
const restored = (await read()).budgets[0];
assert.equal(restored.id, budgetId);
await api(
  owner,
  editBudget + "?revision=" + restored.revision,
  null,
  200,
  "DELETE",
);
await api(owner, budgetPath, limit);
await api(owner, restore, {}, 409);
assert.equal((await read()).budgets.length, 2);
const prior = new Date(month);
prior.setUTCMonth(prior.getUTCMonth() - 1);
const previous = prior.toISOString().slice(0, 10);
await api(owner, budgetPath, { ...limit, month: previous });
await api(owner, path, {
  ...bill,
  capital: true,
  due: today,
  payments: [{ method: "Cash", paidOn: previous, amount: 100 }],
});
assert.equal(
  (await api(owner, path + "?month=" + previous)).budgets[0].spent,
  100,
);
assert.equal((await read()).budgets[0].spent, 900);
console.log(
  "Budget ownership, validation, thresholds, read state, deduplication, restoration and payment dates passed",
);
