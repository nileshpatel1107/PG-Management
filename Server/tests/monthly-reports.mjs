// Use a disposable local PGMS database. This test creates real records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.REPORT_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
const tag = process.env.REPORT_TEST_TAG || randomUUID().slice(0, 8);
const password = process.env.REPORT_FIXTURE_PASSWORD || randomUUID();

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
    body: body ? JSON.stringify(body) : undefined,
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
const admin = await login("admin@pgms.com", process.env.REPORT_ADMIN_PASSWORD);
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
const path = "/reports/monthly";
await api(null, path, null, 401);
await api(student, path, null, 403);
await api(other, path + "?pgId=" + pgId, null, 404);
await api(owner, path + "?month=2099-01-01", null, 400);
const { month, today, rows } = await api(student, "/rent");
const pay = (amount, expectedBalance, method) =>
  api(owner, "/rent/payments", {
    tenantId: rows[0].tenantId,
    month,
    paidOn: today,
    amount,
    expectedBalance,
    method,
    requestId: randomUUID(),
    reference: method === "Cash" ? null : randomUUID(),
  });
await pay(1000.25, 9000, "Cash");
await pay(2500, 7999.75, "UPI");
const result = await api(owner, path);
assert.equal(result.rows.length, 1);
assert.equal(result.rows[0].revenue, 3500.25);
assert.equal(result.rows[0].receipts, 2);
assert.equal(result.methods.length, 2);
assert.equal(result.trend.at(-1).amount, 3500.25);
assert.equal(result.trend.length, 6);
assert.equal(result.rooms.length, 1);
assert.equal(result.rooms[0].occupied, 1);
assert.equal(result.rooms[0].capacity, 2);
assert.deepEqual((await api(admin, path + "?pgId=" + pgId)).rows, result.rows);
assert.ok((await api(admin, path)).rows.length >= 2);
assert.equal((await api(other, path)).rooms.length, 0);
const prior = await api(owner, path + "?month=2000-01-01");
assert.equal(prior.rows[0].revenue, 0);
assert.deepEqual(prior.rooms, []);
console.log(
  "PASS access, PG isolation, revenue, receipt counts, occupancy, month filters",
);
