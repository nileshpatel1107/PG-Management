// Run against a disposable, seeded localhost API with email disabled and Vite on port 5173.
// Set TRANSFER_API (e.g. http://localhost:5016/api) and TRANSFER_ADMIN_PASSWORD.
// Requires playwright-core and Chrome. Each run creates a fresh PG and test users.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const base = process.env.TRANSFER_API;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
assert.ok(process.env.TRANSFER_ADMIN_PASSWORD);
const tag = randomUUID().slice(0, 8);
const email = (name) => name + "-" + tag + "@example.test";
const password = randomUUID();
async function api(path, token, body) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(res.status, 200, path);
  return (await res.json()).data;
}
const login = async (email, password) =>
  (await api("/auth/login", null, { email, password })).accessToken;
async function run() {
  const admin = await login(
    "admin@pgms.com",
    process.env.TRANSFER_ADMIN_PASSWORD,
  );
  const { id: pgId } = await api("/pg", admin, {
    name: "Transfer " + tag,
    address: "24 Test Street",
  });
  await api("/users", admin, {
    email: email("owner"),
    password,
    role: "PGAdmin",
    pgId,
  });
  const owner = await login(email("owner"), password);
  await api("/rooms", owner, { pgId, roomNumber: "A-102", capacity: 2 });
  const home = "http://localhost:5173";
  await api("/users", owner, {
    email: email("isha"),
    role: "Tenant",
    password,
    fullName: "Test student",
    roomNumber: "A-102",
    bedNumber: "B1",
    monthlyRent: 9000,
  });
  const b = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  let p;
  try {
    const btn = (name) => p.getByRole("button", { name, exact: true }).first();
    const check = async (label) => {
      await p.waitForTimeout(350);
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        "overflow " + label,
      );
      console.log(label, "OK");
    };
    const signIn = async (role, width = 1370) => {
      p = await b.newPage({ viewport: { width, height: 890 } });
      p.setDefaultTimeout(24000);

      p.on("pageerror", (e) => errors.push(e.message));

      await p.route("**/*", async (r) => {
        const u = new URL(r.request().url());
        if (u.protocol === "blob:") return r.continue();
        if (u.hostname !== "localhost" || !["5173", "5000"].includes(u.port))
          return r.abort();
        if (u.pathname.startsWith("/api/") && u.port !== "5000")
          return r.abort();
        if (u.port === "5000") {
          u.port = new URL(base).port;
          return r.continue({ url: u.href });
        }
        return r.continue();
      });
      await p.goto(home + "/login", {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });
      await p.locator("[name=email]").fill(email(role));
      await p.locator("[name=password]").fill(password);
      await btn("Sign in").click();
      await p.waitForURL("**/dashboards/home");
      await p.goto(home + "/rent");
    };

    const click = async (name) => btn(name).click();
    const dialog = () => p.getByRole("dialog").last();
    const wait = (ms) => p.waitForTimeout(ms);
    const closed = async () => {
      await p.locator("[role=dialog]").waitFor({ state: "hidden" });
      await wait(550);
    };
    const input = (key, val) =>
      dialog()
        .locator('[name="' + key + '"]')
        .fill(val);
    const upload = async () => {
      const data = await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 400;
        c.height = 200;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#eef";
        ctx.fillRect(0, 0, 400, 200);
        ctx.fillStyle = "#124";
        ctx.font = "22px sans-serif";
        ctx.fillText("TEST ONLY", 40, 90);
        return c.toDataURL("image/jpeg").split(",")[1];
      });
      await dialog()
        .locator("input[type=file]")
        .setInputFiles({
          name: "sample.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from(data, "base64"),
        });
      await dialog().locator("img[alt*='preview']").waitFor();
    };
    const hot = async () => {
      await click("Refresh payments");
      await wait(900);
    };
    await signIn("owner");
    const adminPage = p;
    await click("Payment details");
    await upload();
    await dialog().locator("input[type=checkbox]").check({ force: true });
    await input("holder", "Test Holder");
    await input("bank", "Demo Bank");
    await input("account", "00123456789");
    await input("ifsc", "TEST0123456");
    await click("Save payment details");
    await closed();
    await check("PG settings");
    await signIn("isha", 360);
    const student = p;
    const send = async (method, id) => {
      await click("Pay rent");
      await click(method);
      if (method === "Bank transfer")
        await dialog().getByText("00123456789").waitFor();
      else await dialog().getByAltText("PG payment QR code").waitFor();
      await input("amount", "2000");
      await input("reference", id);
      await upload();
      await check("Student " + method);

      await click("Submit for verification");
      await closed();
      await p.getByText("Pending", { exact: true }).first().waitFor();
    };
    await click("Pay rent");
    await click("Cash");
    await dialog()
      .getByText(/in person/)
      .waitFor();
    await click("Close dialog");
    await closed();
    await send("QR / UPI", "FIRST");
    p = adminPage;
    await hot();
    await click("Review");
    await dialog().getByAltText("Payment screenshot").waitFor();
    await click("Reject");
    await dialog().locator("textarea").fill("Check your payment ID");
    await click("Confirm rejection");
    await closed();
    p = student;
    await hot();
    await p.getByText("Check your payment ID").first().waitFor();
    await send("Bank transfer", "SECOND");
    p = adminPage;
    await hot();
    await click("Review");
    await dialog().getByAltText("Payment screenshot").waitFor();
    await dialog().locator("input[type=checkbox]").check({ force: true });
    await click("Approve & issue receipt");
    await dialog().getByText("Payment received").waitFor();
    await click("Close dialog");
    await closed();
    p = student;
    await hot();
    await p.getByText("Approved", { exact: true }).first().waitFor();
    await check("Student approval");
    await click("Receipt");
    await dialog().getByText("Payment received").waitFor();
    await click("Close dialog");
    await closed();
    p = adminPage;
    await click("Record cash");
    await dialog().locator("select").selectOption({ index: 1 });
    await input("amount", "1000");
    await click("Issue receipt");
    await dialog().getByText("Payment received").waitFor();
    await check("Direct cash");
    assert.deepEqual(errors, []);
    const { rows } = await api("/rent", owner);
    assert.equal(rows[0].balance, 6000);
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
