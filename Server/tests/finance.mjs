// Use a disposable local PGMS database. This test creates real records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.FINANCE_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
const tag = process.env.FINANCE_TEST_TAG || randomUUID().slice(0, 8);
const password = process.env.FINANCE_FIXTURE_PASSWORD || randomUUID();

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
const admin = await login("admin@pgms.com", process.env.FINANCE_ADMIN_PASSWORD);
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
const invoice =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC";
const bill = {
  pgId,
  title: "Kitchen supplies",
  category: "Groceries",
  amount: 800,
  due: today,
  invoice,
  repeat: true,
  payments: [{ paidOn: today, amount: 300, method: "Cash" }],
};
await api(student, path, null, 403);
await api(other, path, { ...bill }, 404);
await api(owner, path, { ...bill, amount: 250 }, 400);
await api(owner, path, { ...bill, invoice: "AAAA" }, 400);
const { id } = await api(owner, path, bill);
const url = path + "/" + id;
await api(other, url + "/invoice", null, 404);
assert.equal(await api(owner, url + "/invoice"), invoice);
const result = await read();
assert.equal(result.income[0].amount, 9000);
assert.equal((await api(admin, path + "?pgId=" + pgId)).bills.length, 1);
assert.equal((await api(other, path)).bills.length, 0);
const rule = path + "/rules/" + result.rules[0].id;
await api(owner, rule, false, 200, "PUT");
assert.equal((await read()).rules[0].active, false);
await api(owner, rule, true, 200, "PUT");
const notices = async () =>
  (await api(owner, "/notifications")).items.filter(
    (n) => n.kind === "expense",
  );
assert.equal((await notices()).length, 1);
const edit = { ...result.bills[0], amount: 850 };
await api(owner, url, edit, 200, "PUT");
await api(owner, url, edit, 409, "PUT");
const current = (await read()).bills[0];
assert.equal(current.amount, 850);
assert.equal(current.payments.length, 1);
await api(owner, url + "?revision=" + current.revision, null, 200, "DELETE");
assert.equal((await read()).bills.length, 0);
assert.equal((await notices()).length, 0);
assert.ok((await api(owner, "/recycle-bin")).some((b) => b.id === id));
assert.ok(!(await api(other, "/recycle-bin")).some((b) => b.id === id));
await api(owner, "/recycle-bin/expense/" + id + "/restore", {}, 204);
assert.equal(await api(owner, url + "/invoice"), invoice);
assert.equal((await read()).bills[0].payments[0].amount, 300);
console.log(
  "Finance permissions, receipts, validation, invoice, schedules, reminders, edits, archive and restore passed",
);
