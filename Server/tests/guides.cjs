// Run with playwright-core and Chrome against a local app with four existing demo users.
// Set GUIDE_TEST_URL to the origin. For each key below, supply GUIDE_<KEY>_EMAIL
// and GUIDE_<KEY>_PASSWORD. All changes are limited to the browser context.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright-core");

const origin = process.env.GUIDE_TEST_URL;
assert.match(origin || "", /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const roles = [
  ["SUPER_ADMIN", "Super Admin", "super-admin"],
  ["PG_ADMIN", "PG Admin", "pg-admin"],
  ["STUDENT", "Student", "student"],
  ["STAFF", "Staff", "staff"],
];

async function checkRole(browser, [key, title, slug]) {
  const email = process.env["GUIDE_" + key + "_EMAIL"];
  const password = process.env["GUIDE_" + key + "_PASSWORD"];
  assert.ok(email && password, "Missing test credentials for " + title);
  const file = "stayledger-" + slug + ".pdf";
  const href = "/guides/" + file;
  const expected = await fs.readFile(path.resolve(__dirname, "../../Client/public/guides", file));
  assert.equal(expected.subarray(0, 5).toString(), "%PDF-");

  const page = await browser.newPage({ viewport: { width: 1360, height: 768 } });
  page.setDefaultTimeout(10000);
  try {
    await page.goto(origin + "/login");
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboards/home");

    const openName = "Open " + title + " guide (PDF)";
    const guide = page.getByRole("link", { name: openName, exact: true });
    const settings = page.getByRole("navigation", { name: "Settings" });
    const download = settings.getByRole("link", { name: "Download " + title + " guide (PDF)" });
    const checkLinks = async () => {
      const links = await page.locator('a[href^="/guides/"]').evaluateAll(
        items => items.map(item => item.getAttribute("href")),
      );
      assert.ok(links.length && links.every(link => link === href), title);
    };

    await guide.waitFor();
    await checkLinks();
    const response = await page.request.get(origin + href);
    assert.equal(response.status(), 200);
    assert.match(response.headers()["content-type"], /^application\/pdf/);
    assert.ok((await response.body()).equals(expected));
    const [popup] = await Promise.all([page.waitForEvent("popup"), guide.click()]);
    await popup.waitForURL(origin + href, { waitUntil: "commit" });
    await popup.close();
    console.log(title, "opened the correct PDF");

    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await download.waitFor();
    await checkLinks();
    await page.setViewportSize({ width: 390, height: 844 });
    await settings.getByRole("link", { name: openName }).waitFor();
    // Wait for the desktop sidebar to slide away after the breakpoint change.
    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth);
    await download.click({ trial: true });
    const box = await download.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390);
    const [saved] = await Promise.all([page.waitForEvent("download"), download.click()]);
    assert.equal(saved.suggestedFilename(), file);
    assert.ok((await fs.readFile(await saved.path())).equals(expected));
    await page.getByRole("button", { name: "Toggle menu" }).click();
    await page.locator(".main-panel").getByRole("link", { name: openName }).click({ trial: true });
    console.log(title, "phone menu and downloaded bytes verified");

    // Exercise the alternate layout with dark mode.
    await page.setViewportSize({ width: 1360, height: 768 });
    await page.goto(origin + "/settings/appearance");
    await page.getByRole("radio", { name: "Dark", exact: true }).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("settings"))?.themeMode === "dark");
    await page.evaluate(() => {
      const prefs = JSON.parse(localStorage.getItem("settings"));
      localStorage.setItem("settings", JSON.stringify({ ...prefs, themeLayout: "sideblock" }));
    });
    await page.goto(origin + "/dashboards/home");
    await guide.click({ trial: true });
    await checkLinks();
    assert.equal(await page.locator('a[download="' + file + '"]').count(), 1);
    console.log(title, "alternate sidebar verified");
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const role of roles) await checkRole(browser, role);
  } finally {
    await browser.close();
  }
})();
