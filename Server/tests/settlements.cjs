// Run against a disposable, seeded localhost API with email disabled and Vite on port 5173.
// Set SETTLEMENT_TEST_URL (e.g. http://localhost:5016/api) and SETTLEMENT_ADMIN_PASSWORD.
// Requires playwright-core and Chrome. Each run creates a fresh PG and test users.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const base = process.env.SETTLEMENT_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
assert.ok(process.env.SETTLEMENT_ADMIN_PASSWORD);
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
    process.env.SETTLEMENT_ADMIN_PASSWORD,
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
      p.setDefaultTimeout(45000);

      p.on("pageerror", (e) => errors.push(e.message));

      await p.route("**/*", async (r) => {
        const u = new URL(r.request().url());
        if (u.protocol === "blob:") return r.continue();
        if (u.hostname !== "localhost" || !["5173", "5000"].includes(u.port))
          return r.abort();
        if (u.pathname === "/src/configs/auth.config.js")
          return r.fulfill({
            contentType: "application/javascript",
            body: 'export const JWT_HOST_API="/api";',
          });
        if (u.pathname.startsWith("/api/")) {
          u.port = new URL(base).port;
          return r.fulfill({ response: await r.fetch({ url: u.href }) });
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
      await p.goto(home + "/settlements");
    };

    const click = async (name) => btn(name).click();
    await signIn("owner");
    await click("Collect deposit");
    const confirm = async (name) => {
      await p.getByRole("dialog").getByRole("checkbox").check();
      await click(name);
      await p.getByRole("dialog").waitFor({ state: "hidden" });
    };
    const fill = (name, value) =>
      p.getByLabel(name, { exact: true }).fill(value);
    await fill("Amount (INR)", "12000");
    await check("Desktop deposit");
    await confirm("Record deposit");
    await click("Refund deposit");
    await fill("Amount (INR)", "500");
    await fill("Refund reason", "Adjustment");
    await confirm("Record refund");
    await p.setViewportSize({ width: 375, height: 812 });
    await click("Check out");
    await fill("Other charges (INR)", "300");
    await fill("Explain charges", "Key replacement");
    await p.getByText(/2,200/).waitFor();
    await check("Mobile checkout preview");
    await confirm("Confirm checkout");
    await p.getByText(/Checked out .*\d/).waitFor();
    await check("Closed stay");
    await signIn("isha", 375);
    await click("Statement");
    await p.getByText("Final settlement",{exact:true}).waitFor();
    await p.getByRole("dialog").getByText(/2,200/).waitFor();
    assert.equal(await btn("Check out").count(), 0);
    await check("Student settlement");
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log(errors, (await p.locator("body").innerText()).slice(-600));
    throw e;
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
