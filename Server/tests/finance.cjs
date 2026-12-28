// Run against a disposable, seeded localhost API with email disabled and Vite on port 5173.
// Set FINANCE_TEST_URL (e.g. http://localhost:5016/api) and FINANCE_ADMIN_PASSWORD.
// Requires playwright-core and Chrome. Each run creates a fresh PG and test users.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const base = process.env.FINANCE_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
assert.ok(process.env.FINANCE_ADMIN_PASSWORD);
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
    process.env.FINANCE_ADMIN_PASSWORD,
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
      await p.goto(home + "/finance");
    };

    const click = async (name) => btn(name).click();
    await signIn("owner");
    await btn("Add expense").waitFor();
    await check("Desktop finance");
    await click("Add expense");
    const fill = (name, value) =>
      p.getByLabel(name, { exact: true }).fill(value);
    await fill("Expense name", "Power " + tag);
    await fill("Amount (INR)", "1200");
    await fill("Category", "Electricity");
    await click("Add payment");
    await fill("Payment amount", "700");
    await check("Expense form");
    await click("Save expense");
    await p.getByText("Power " + tag, { exact: true }).click();
    await click("Add payment");
    await click("Save expense");
    await p
      .locator("button")
      .getByText("Paid", { exact: true })
      .first()
      .waitFor();
    await check("Edit and settle");
    await click("Add budget");
    await fill("Monthly limit (INR)", "1000");
    await click("Save budget");
    await p.getByText("Over budget", { exact: true }).waitFor();
    await check("Over budget warning");
    for (const [name, ext] of [
      ["Download PDF", "pdf"],
      ["Excel", "xlsx"],
    ]) {
      const promise = p.waitForEvent("download", { timeout: 60000 });
      await click(name);
      const file = await promise;
      const path = await file.path();
      if (process.env.FINANCE_OUTPUT)
        await file.saveAs(process.env.FINANCE_OUTPUT + "." + ext);
      if (ext === "xlsx") {
        const book =
          new (require("../../Client/node_modules/exceljs").Workbook)();
        await book.xlsx.readFile(path);
        assert.equal(
          book.getWorksheet("Property summary").getCell("C5").value,
          1200,
        );
        assert.equal(
          book.getWorksheet("Monthly budgets").getCell("E5").value,
          -200,
        );
        assert.equal(book.getWorksheet("Payments").rowCount, 6);
      } else
        assert.equal(
          require("fs").readFileSync(path).slice(0, 4).toString(),
          "%PDF",
        );
      console.log(name, "OK");
    }
    await p.setViewportSize({ width: 375, height: 812 });
    await check("Mobile finance");
    await p
      .getByRole("button", { name: /Edit budget for all spending/ })
      .click();
    await fill("Monthly limit (INR)", "1500");
    await check("Mobile budget form");
    await click("Save budget");
    await p.getByText("Near limit", { exact: true }).waitFor();
    await p.getByText("Power " + tag, { exact: true }).click();
    await check("Mobile form");
    await click("Archive");
    await click("Move to Recycle Bin");
    await p.getByText("No matching expenses.", { exact: false }).waitFor();
    await check("Mobile archive");
    await p.getByText("On track", { exact: true }).waitFor();
    await p
      .getByRole("button", { name: /Edit budget for all spending/ })
      .click();
    await click("Remove");
    await click("Confirm removal");
    await p.getByText(/Set a spending limit/).waitFor();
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
