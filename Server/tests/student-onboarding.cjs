// Run against a disposable, seeded localhost API with email disabled and Vite on port 5173.
// Set ONBOARDING_API (e.g. http://localhost:5016/api) and ONBOARDING_ADMIN_PASSWORD.
// Requires playwright-core and Chrome. Each run creates a fresh PG and test users.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const base = process.env.ONBOARDING_API;
assert.match(base || "", /^http:\/\/localhost:\d+\/api$/);
assert.ok(process.env.ONBOARDING_ADMIN_PASSWORD);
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
    process.env.ONBOARDING_ADMIN_PASSWORD,
  );
  const { id: pgId } = await api("/pg", admin, {
    name: "Registration " + tag,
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
  try {
    const p = await b.newPage({ viewport: { width: 1370, height: 860 } });
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    await p.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === home && !url.pathname.startsWith("/api/"))
        return route.continue();
      if (
        url.origin === "http://localhost:5000" &&
        url.pathname.startsWith("/api/")
      ) {
        url.port = new URL(base).port;
        return route.continue({ url: url.href });
      }
      return route.abort();
    });
    const btn = (name) => p.getByRole("button", { name, exact: true }).first();
    const check = async (label) => {
      assert.deepEqual(errors, []);
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        label,
      );
    };
    await p.goto(home + "/login");
    await p.locator("[name=email]").fill(email("owner"));
    await p.locator("[name=password]").fill(password);
    await btn("Sign in").click();
    await p.waitForURL("**/dashboards/home");
    const dialog = p.getByRole("dialog");
    const field = (name) => dialog.locator('[name="' + name + '"]');
    const fill = (key, value) => field(key).fill(value);
    const click = (label) => btn(label).click();
    const text = (label) =>
      dialog.getByText(label, { exact: false }).first().waitFor();
    const fit = async (label) => {
      await check(label);
      assert.ok(
        await dialog.evaluate((el) =>
          [...el.querySelectorAll("input,select,button")].every(
            (x) => x.getBoundingClientRect().right <= innerWidth + 1,
          ),
        ),
        label,
      );
    };
    await p.goto(home + "/users");
    await click("Add student");
    await click("Continue");
    await text("Enter the student's name");
    await fill("fullName", "Asha Demo");
    await fill("email", email("owner"));
    await fill("password", password);
    await fill("phone", "123");
    await click("Continue");
    await text("7 to 15");
    await fill("phone", "9876500000");
    await click("Continue");
    await dialog.locator("select").selectOption("A-102");
    await fill("monthlyRent", "-1");
    await click("Continue");
    await text("Choose a free bed");
    await text("Enter 0 to");
    await fill("monthlyRent", "7250.50");
    await click("Bed B1, available");
    await fit("Desktop bed selection");
    await click("Continue");
    await fill("guardianName", "Demo Guardian");
    await fill("documentNumber", "00001234");
    await click("Review details");
    await text("ID ending in 1234");
    assert.ok(!(await dialog.innerText()).includes(password));
    await click("Edit Stay");
    assert.equal(await field("monthlyRent").inputValue(), "7250.50");
    await click("Continue");
    await click("Review details");
    await click("Register student");
    await text("already exists");
    await fill("email", email("asha"));
    await click("Continue");
    await click("Continue");
    await click("Review details");
    await fit("Duplicate correction");
    await click("Register student");
    await dialog.waitFor({ state: "hidden" });
    console.log("Registered from Users");
    await click("Add staff");
    await text("Role");
    await click("Cancel");
    await p.setViewportSize({ width: 360, height: 740 });
    await p.goto(home + "/rooms");
    await btn("Bed B1, occupied").waitFor();
    await click("Bed B2, available");
    await text("Room A-102");
    await fit("Mobile profile");
    await fill("fullName", "Mobile Student");
    await fill("email", email("mobile"));
    await fill("password", password);
    await click("Close registration");
    await click("Keep editing");
    await click("Continue");
    await btn("Bed B2, selected").waitFor();
    await fit("Mobile preselected bed");
    await fill("monthlyRent", "6600");
    await click("Continue");
    await click("Back");
    await click("Continue");
    await click("Review details");
    await fit("Mobile review");
    await click("Register student");
    await dialog.waitFor({ state: "hidden" });
    await p.getByRole("img", { name: "Bed B2, occupied" }).waitFor();
    console.log("Mobile registration OK");

    for (const [name, bed, rent] of [
      ["asha", "B1", 7250.5],
      ["mobile", "B2", 6600],
    ]) {
      const token = await login(email(name), password);
      const profile = await api("/users/me", token);
      assert.equal(profile.roomNumber, "A-102");
      assert.equal(profile.bedNumber, bed);
      if (name === "asha") assert.equal(profile.guardianName, "Demo Guardian");
      const { rows } = await api("/rent", token);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].rent, rent);
    }
    await p.goto(home + "/users");
    await click("Add student");
    await fill("fullName", "Unsaved");
    await click("Cancel");
    await click("Discard");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      (await api("/users", owner)).filter((u) => u.role === "Tenant").length,
      2,
    );
    await check("Mobile users");
    console.log(
      "PASS registration, duplicate correction, sign-in, occupancy, rent and discard",
    );
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
