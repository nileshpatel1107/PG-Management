// Use a disposable local PGMS database. This test creates real records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.SETTLEMENT_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
const tag = process.env.SETTLEMENT_TEST_TAG || randomUUID().slice(0, 8);
const password = process.env.SETTLEMENT_FIXTURE_PASSWORD || randomUUID();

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
const admin = await login(
  "admin@pgms.com",
  process.env.SETTLEMENT_ADMIN_PASSWORD,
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
const path = "/settlements";
const get = async (t = student) => (await api(t, path))[0];
const { id } = await get();
const move = (kind, amount, expectedHeld, props = {}) => ({
  kind,
  amount,
  expectedHeld,
  expectedRent: 9000,
  requestId: randomUUID(),
  confirmed: true,
  method: "Cash",
  note: "Key replacement",
  ...props,
});
const url = path + "/" + id;
const collect = move("Collect", 12000, 0);
await api(student, url, collect, 403);
await api(other, url, collect, 404);
await api(owner, url, move("Collect", -1, 0), 400);
await api(owner, url, move("Collect", 10, 0, { method: "UPI" }), 400);
await api(owner, url, collect);
await api(owner, url, collect, 409);
assert.equal((await get()).depositHeld, 12000);
assert.equal((await api(owner, "/finance")).income.length, 0);
await api(owner, url, move("Refund", 12001, 12000), 400);
await api(
  owner,
  url,
  move("Refund", 1000, 12000, { method: "UPI", reference: "refund1" }),
);
await api(
  owner,
  url,
  move("Checkout", 300, 11000, { expectedRent: 8000 }),
  409,
);
await api(
  owner,
  url,
  move("Checkout", 300, 11000, { method: "UPI", reference: "refund1" }),
  409,
);
assert.equal((await api(student, "/rent")).rows[0].balance, 9000);
const checkout = move("Checkout", 300, 11000);
assert.deepEqual(
  (
    await Promise.all([
      api(owner, url, checkout, null),
      api(owner, url, checkout, null),
    ])
  ).sort(),
  [200, 409],
);
const history = await get();
assert.ok(history.settled);
assert.equal(history.entries[0].refunded, 1700);
assert.equal(history.entries[0].bed, "B1");
assert.equal(history.depositHeld, 0);
assert.equal(history.roomNumber, null);
assert.equal(history.rentDue, 0);
assert.equal(
  (await api(student, "/rent")).receipts[0].method,
  "Security deposit",
);
assert.equal((await api(owner, "/finance")).income[0].amount, 9000);
await account(owner, "second", "Tenant", {
  ...assignment,
  fullName: "Next Student",
});
const second = await login(email("second"), password);
const next = path + "/" + (await get(second)).id;
await api(owner, next, move("Collect", 2000, 0));
const short = await api(owner, next, move("Checkout", 200, 2000));
assert.equal(short.received, 7200);
assert.equal((await api(second, "/rent")).receipts.length, 2);
assert.equal((await api(second, "/rent")).rows[0].balance, 0);
assert.equal((await api(student, path)).length, 1);
console.log(
  "Deposit isolation, refunds, rollback, concurrent checkout, bed reuse, receipts and cash shortfall passed",
);

await account(owner,"third","Tenant",{...assignment,fullName:"Pending Review"});
const third=await login(email("third"),password);
const transferPath="/rent/transfers";
const proof="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC";
await api(owner,transferPath+"/destination",{qr:proof},204,"PUT");
const {destination}=await api(third,transferPath);
const {today,month}=await api(third,"/rent");
await api(third,transferPath,{month,paidOn:today,method:"UPI",reference:"PENDING-1",proof,amount:2000,revision:destination.revision},204);
const pending=await get(third);
assert.equal(pending.pending,true);
await api(owner,path+"/"+pending.id,move("Checkout",0,0),409);
assert.equal((await get(third)).settled,false);
assert.equal((await api(student,transferPath)).destination,null);
console.log("Pending transfers block checkout and closed students cannot view bank instructions");