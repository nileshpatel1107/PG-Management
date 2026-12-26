// Use a disposable local PGMS database. This test creates real records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.TRANSFER_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
const tag = process.env.TRANSFER_TEST_TAG || randomUUID().slice(0, 8);
const password = process.env.TRANSFER_FIXTURE_PASSWORD || randomUUID();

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
const admin = await login(
  "admin@pgms.com",
  process.env.TRANSFER_ADMIN_PASSWORD,
);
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
const path = "/rent/transfers";
const get = (token) => api(token, path);
const ledger = () => api(student, "/rent");
const { month, today, rows } = await ledger();
const proof =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC";
const config = {
  holder: "Demo Owner",
  bank: "Demo Bank",
  account: "001234567890",
  ifsc: "TEST0123456",
  qr: proof,
};
const save = (token, body, status = 204) =>
  api(token, path + "/destination", body, status, "PUT");
await api(null, path, null, 401);
await save(student, config, 403);
await save(owner, { ...config, qr: "YWJj" }, 400);
await save(owner, config);
await save(owner, config, 409);
const { destination } = await get(student);
assert.equal(destination.account, config.account);
assert.equal((await get(other)).destination, null);
await account(owner, "maya", "Tenant", { ...assignment, bedNumber: "B2" });
const second = await login(email("maya"), password);
const transfer = {
  month,
  paidOn: today,
  method: "UPI",
  reference: "PAY-001",
  proof,
  amount: 2000,
  revision: destination.revision,
};
const submit = (overrides, status = 204) =>
  api(student, path, { ...transfer, ...overrides }, status);
await submit({ proof: "YWJj" }, 400);
await submit({ method: "Cash" }, 409);
await submit({ amount: 10000 }, 400);
await submit({});
await submit({ reference: "PAY-002" }, 409);
const item = (await get(owner)).items[0];
const manual = {
  ...transfer,
  requestId: item.id,
  expectedBalance: 9000,
  tenantId: rows[0].tenantId,
};
await api(owner, "/rent/payments", manual, 409);
await api(owner, "/rent/payments", { ...manual, reference: "OTHER" }, 409);
const review = (token, body, status = 200, id = item.id) =>
  api(token, path + "/" + id + "/review", body, status);
const file = path + "/" + item.id + "/proof";
assert.equal(await api(owner, file), proof);
await api(other, file, null, 404);
await api(second, file, null, 404);
assert.equal((await get(second)).items.length, 0);
await review(student, { approve: true }, 403);
await review(other, { approve: true }, 404);
assert.equal((await ledger()).rows[0].balance, 9000);
assert.equal((await api(owner, "/reports/monthly")).rows[0].revenue, 0);
await review(owner, { approve: false }, 400);
await review(owner, { approve: false, reason: "Please check UTR" });
assert.equal((await get(student)).items[0].reason, "Please check UTR");
await review(owner, { approve: true }, 409);
assert.equal((await ledger()).receipts.length, 0);
console.log("PASS scope, upload validation, pending and rejection");
await submit({ method: "Bank transfer" });
const id = (await get(owner)).items[0].id;
const approve = () => review(owner, { approve: true }, null, id);
assert.deepEqual(
  (await Promise.all([approve(), approve()])).sort(),
  [200, 409],
);
assert.equal((await ledger()).receipts.length, 1);
assert.equal((await ledger()).rows[0].balance, 7000);
assert.equal((await api(owner, "/reports/monthly")).rows[0].revenue, 2000);
await submit({}, 409);
await submit({ reference: "QR-2" });
const qr = (await get(owner)).items[0];
const receipt = await review(owner, { approve: true }, 200, qr.id);
assert.equal(receipt.method, "UPI");
assert.equal((await api(student, "/rent/receipts/" + receipt.id)).amount, 2000);
assert.ok(
  (await api(student, "/notifications")).items.some(
    (n) => n.title === "Rent payment approved",
  ),
);
await submit({ reference: "QR-3", amount: 5000 });
const stale = (await get(owner)).items[0];
await api(owner, "/rent/payments", {
  requestId: randomUUID(),
  tenantId: rows[0].tenantId,
  month,
  paidOn: today,
  amount: 1000,
  expectedBalance: 5000,
  method: "Cash",
});
await review(owner, { approve: true }, 409, stale.id);
assert.equal((await ledger()).rows[0].balance, 4000);
await review(
  owner,
  { approve: false, reason: "Balance changed" },
  200,
  stale.id,
);
console.log(
  "PASS single receipt under concurrent approval, QR, bank, cash, notifications and stale balances",
);
