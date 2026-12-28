// Run against a disposable, seeded localhost API with email disabled and Vite on port 5173.
// Set PAYROLL_TEST_URL (e.g. http://localhost:5016/api) and PAYROLL_ADMIN_PASSWORD.
// Requires playwright-core and Chrome. Each run creates a fresh PG and test users.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const base = process.env.PAYROLL_TEST_URL;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
assert.ok(process.env.PAYROLL_ADMIN_PASSWORD);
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
    process.env.PAYROLL_ADMIN_PASSWORD,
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
      await p.goto(home + "/payroll");
    };

    const click = async (name) => btn(name).click();
    await signIn("owner");
    await p.getByRole("link", { name: "Manage staff accounts" }).click();
    await click("Add staff");
    const dialog = p.getByRole("dialog");
    await dialog.locator("[name=fullName]").fill("Isha Shah");
    await dialog.locator("[name=email]").fill(email("isha"));
    await dialog.locator("[name=password]").fill(password);
    await click("Create");
    await dialog.waitFor({ state: "hidden" });
    await p.goto(home + "/payroll");
    await p.getByText("Isha Shah", { exact: true }).waitFor();
    await check("Staff account creation");
    await click("Attendance");
    await p.getByRole("button", { name: "Absent 0" }).click();
    await p
      .getByRole("button", { name: /Unmarked/ })
      .first()
      .click();
    await click("Save attendance");
    await p.getByText("Absent 1", { exact: true }).waitFor();
    await check("Desktop attendance");
    await click("Set salary");
    const fill = (name, value) =>
      p.getByLabel(name, { exact: true }).fill(value);
    await fill("Base salary", "12000");
    await fill("Unpaid day rate", "400");
    await fill("Bonus", "500");
    await click("Save salary");
    await click("Record payment");
    await p.getByRole("dialog").getByRole("checkbox").check();
    await click("Confirm payment");
    await btn("Payslip PDF").waitFor();
    await check("Salary payment");
    const download = async (name) => {
      const pair = await Promise.all([
        p.waitForEvent("download", { timeout: 60000 }),
        click(name),
      ]);
      return await pair[0].path();
    };
    const book = new (require("../../Client/node_modules/exceljs").Workbook)();
    await book.xlsx.readFile(await download("Export Excel"));
    assert.equal(book.getWorksheet("Payroll").getCell("G5").value, 12100);
    assert.equal(book.getWorksheet("Attendance").getCell("C5").value, "Absent");
    await p.goto(home + "/finance");
    await p.getByText("View payroll", { exact: true }).click();
    await btn("Payslip PDF").waitFor();
    await check("Linked finance bill");
    await signIn("isha", 375);
    await click("Attendance");
    await p
      .getByRole("dialog")
      .getByText("Absent 1", { exact: true })
      .waitFor();
    assert.equal(await btn("Save attendance").count(), 0);
    await check("Mobile read-only calendar");
    await p.keyboard.press("Escape");
    await click("Salary details");
    await p
      .getByRole("dialog")
      .getByText(/12,100/)
      .waitFor();
    await check("Mobile salary details");
    await p.keyboard.press("Escape");
    const pdf = await download("Payslip PDF");
    assert.equal(
      require("fs").readFileSync(pdf).slice(0, 4).toString(),
      "%PDF",
    );
    await check("Payslip PDF");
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
