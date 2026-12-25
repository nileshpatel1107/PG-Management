// Run only against a disposable PostgreSQL-backed PGMS API. Creates two PGs,
// staff and residents and records real payments in that test database.
// RENT_TEST_URL=http://localhost:5016/api RENT_ADMIN_PASSWORD=... node Server/tests/rent.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = process.env.RENT_TEST_URL;
assert.match(base ?? "", /^http:\/\/localhost:\d+\/api$/, "Use a disposable localhost test API");
const password = process.env.RENT_ADMIN_PASSWORD;
assert.ok(password);
const tag = process.env.RENT_TEST_TAG || randomUUID().slice(0, 8);
const secret = process.env.RENT_FIXTURE_PASSWORD || randomUUID();

async function request(token, path, body, status = 200, method = body ? "POST" : "GET") {
  const response = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => ({}));
  if (status === null) return response.status;
  assert.equal(response.status, status, method + " " + path + " " + (json.message || json.title || ""));
  return json.data;
}

const login = async (email, password = secret) =>
  (await request(null, "/auth/login", { email, password })).accessToken;
const admin = await login("admin@pgms.com", password);
const email = name => name + "-" + tag + "@example.test";
const create = (token, name, role, details) => request(token, "/users", {
  email: email(name), password: secret, role, ...details,
});
async function property(name, owner) {
  const pg = await request(admin, "/pg", { name: name + " " + tag, address: "18 Park Road, Ahmedabad" });
  await create(admin, owner, "PGAdmin", { pgId: pg.id, fullName: "Property Manager" });
  return { id: pg.id, token: await login(email(owner)) };
}

const first = await property("Maple Heights", "owner");
const other = await property("Lake View", "other");
const owner = first.token;
const user = await create(owner, "isha", "Tenant", { fullName: "Isha Patel", monthlyRent: 8700.25 });
await create(owner, "omar", "Tenant", { fullName: "Omar Ali" });
await create(owner, "neha", "Tenant", { fullName: "Neha Rao", monthlyRent: 7800 });
await create(owner, "staff", "Staff", {});
const student = await login(email("isha"));
const roommate = await login(email("omar"));
const staff = await login(email("staff"));
const ledger = token => request(token, "/rent");
const { rows, today, month, summary } = await ledger(owner);
assert.equal(rows.length, 3);
assert.equal(summary.missingRates, 1);
assert.equal(summary.billed, 16500.25);
const tenant = rows.find(x => x.student === "Isha Patel").tenantId;
const missing = rows.find(x => !x.rent).tenantId;
const payment = (amount, expectedBalance = 8700.25) => ({
  requestId: randomUUID(), tenantId: tenant, month, paidOn: today, method: "Cash", amount, expectedBalance
});
const pay = (token, body, status) => request(token, "/rent/payments", body, status);
const setRate = (token, amount, status) =>
  request(token, "/rent/tenants/" + missing + "/rate", { amount }, status, "PUT");

await request(null, "/rent", undefined, 401);
await request(null, "/auth/register", { email: email("invalid"), password: secret, role: "PGAdmin" }, 400);
await request(staff, "/rent", undefined, 403);
await pay(student, payment(100), 403);
await pay(other.token, payment(100), 404);
await request(other.token, "/rent?pgId=" + first.id, undefined, 404);
await setRate(student, 500, 403);
await setRate(other.token, 500, 404);
assert.equal((await ledger(student)).rows.length, 1);
assert.equal((await ledger(other.token)).rows.length, 0);
console.log("PASS role and property scoping");

await pay(owner, { ...payment(1), tenantId: missing }, 400);
await setRate(owner, -10, 400);
await setRate(owner, 6500, 204);
await setRate(owner, 9000, 400);
for (const invalid of [0, -1, 0.001, 8700.26]) await pay(owner, payment(invalid), 400);
await pay(owner, { ...payment(1), paidOn: "2100-01-01" }, 400);
await pay(owner, { ...payment(1), method: "UPI" }, 400);
await pay(owner, { ...payment(1), method: "Cheese" }, 400);
await request(owner, "/rent?month=2100-01-01", undefined, 400);
assert.equal((await request(owner, "/rent?month=2000-01-01")).rows.length, 0);
console.log("PASS missing rent, precision, overpayment and date validation");

const part = { ...payment(2700.25), method: "UPI", reference: "Tx-" + tag };
const receipt = await pay(owner, part);
assert.equal(receipt.balanceAfter, 6000);
assert.equal((await pay(owner, part)).id, receipt.id);
await pay(owner, { ...part, amount: 1 }, 409);
await pay(owner, { ...part, requestId: randomUUID(), expectedBalance: 6000 }, 409);
const path = "/rent/receipts/" + receipt.id;
await request(roommate, path, undefined, 404);
await request(other.token, path, undefined, 404);
assert.deepEqual(await request(student, path), receipt);
await request(owner, "/users/" + user.id, { student: { fullName: "Isha Shah", monthlyRent: 9600 } }, 200, "PUT");
assert.deepEqual(await request(admin, path), receipt);
assert.equal((await ledger(student)).summary.pending, 6000);
console.log("PASS idempotency, reference uniqueness, snapshot and receipt access");

const simultaneous = await Promise.all([pay(owner, payment(2000, 6000), null), pay(admin, payment(2000, 6000), null)]);
assert.deepEqual(simultaneous.sort(), [200, 409]);
const final = await pay(admin, payment(4000, 4000));
assert.equal(final.balanceAfter, 0);
await pay(owner, payment(1, 0), 400);
const mine = await ledger(student);
assert.equal(mine.receipts.length, 3);
assert.equal(mine.summary.collected, 8700.25);
assert.equal(mine.summary.pending, 0);
assert.equal((await request(owner, "/rent/summary")).pending, 14300);
assert.equal((await request(admin, "/rent?pgId=" + first.id)).summary.collected, 8700.25);
assert.equal((await ledger(roommate)).receipts.length, 0);
console.log("PASS concurrent collection, settlement, student view and reconciled totals");

await request(admin, "/users/" + user.id, undefined, 200, "DELETE");
assert.deepEqual(await request(owner, path), receipt);
assert.equal((await ledger(owner)).summary.collected, 8700.25);
assert.equal((await ledger(owner)).rows.find(x => x.tenantId === tenant).archived, true);
await request(student, path, undefined, 401);
console.log("PASS archived student history and revoked access");
