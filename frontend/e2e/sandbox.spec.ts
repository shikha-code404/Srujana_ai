import { expect, test, type Page } from "@playwright/test";
import { baseline, minute, day, midnight } from "../lib/sandbox/state";
import { route, receipt } from "../lib/sandbox/api";
import { dashboard } from "../lib/sandbox/metrics";

test("100 independent visitor datasets and all-day IST coverage", async () => {
  const start = Date.parse("2026-12-19T00:00:00+05:30");
  const then = performance.now();
  const sessions = Array.from({ length: 100 }, (_, i) => baseline(start + (i % 24) * 60 * minute));
  for (const [i, s] of sessions.entries()) {
    const now = start + (i % 24) * 60 * minute;
    const slot = now + 15 * minute;
    const body = {
      station_id: 4,
      connector: "CCS2",
      charger_id: 401,
      duration_minutes: 30,
      slot_start: new Date(slot).toISOString(),
    };
    const request = (path: string, form: object = body) =>
      route(s, path, new URLSearchParams(), form as Parameters<typeof route>[3], true, now);
    const before = dashboard(s, s.stations[3], now);
    expect(before.history).toHaveLength(14);
    expect(midnight(now)).toBe(start);
    expect(before.day_end).toBe(new Date(start + day).toISOString());
    expect(request("/reservations")).toMatchObject({
      unmet: false,
      reservation: { charger_code: "L1", deposit_amount: 75 },
    });
    expect(request("/reservations")).toMatchObject({ unmet: true });
    s.role = "lonavala";
    const board = dashboard(s, s.stations[3], now);
    expect(
      board.chargers[0].reservations.some((r) => r.driver_name === "Your booking"),
    ).toBeTruthy();
    expect(
      request("/operator/stations/4/walk-ins", { connector: "CCS2", energy_kwh: 20 }),
    ).toMatchObject({ accepted: false });
    if (!i) request("/operator/chargers/401/fault");
    else expect(s.stations[3].chargers[0].status).toBe("available");
    const last = s.bookings.at(-1)!;
    expect(receipt({ ...last, delivered: 2 })).toMatchObject({
      deposit_returned: 31,
      balance_due: 0,
    });
    expect(receipt({ ...last, delivered: 10 })).toMatchObject({
      deposit_applied: 75,
      balance_due: 145,
    });
  }
  console.log(
    "100 sessions, ms",
    Math.round(performance.now() - then),
    "bytes per session",
    JSON.stringify(sessions[0]).length,
  );
});

async function choose(p: Page, role: RegExp) {
  await p.goto("/sandbox");
  await p.getByRole("button", { name: role }).click();
  await expect(p.getByText(/Sandbox Mode/)).toBeVisible();
}
test("two tabs can book L1 independently and share changes only across their own roles", async ({
  page,
  context,
}) => {
  const leaks: string[] = [];
  context.on("request", (r) => {
    if (r.url().includes("/api/")) leaks.push(r.url());
  });
  const other = await context.newPage();
  for (const [p, width] of [
    [page, 390],
    [other, 768],
  ] as const) {
    p.on("websocket", (ws) => leaks.push(ws.url()));
    await p.setViewportSize({ width, height: 900 });
    await choose(p, /Electric car/);
    await expect(p.locator(".leaflet-container").first()).toBeVisible();
    if (width === 390) await p.getByText("List", { exact: true }).first().click();
    await p.locator('a[href*="/stations/4?"]').first().click();
    await expect(p).toHaveURL(/\/sandbox\/owner\/stations\/4\?/);
    await p.getByRole("button", { name: /Confirm booking/ }).click();
    await expect(p.getByText("Booking confirmed")).toBeVisible();
    await p.reload();
    await expect(p.getByText(/Lonavala · L1/)).toBeVisible();
    await p.locator('nav a[href="/sandbox/owner/bookings"]:visible').first().click();
    await expect(p).toHaveURL(/\/sandbox\/owner\/bookings$/);
    await expect(p.getByRole("button", { name: "Cancel", exact: true }).first()).toBeVisible();
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
  await other.getByRole("button", { name: "Cancel", exact: true }).first().click();
  await other.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(other.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 900 });
  await choose(page, /Lonavala/);
  await expect(page.getByText("Bay schedule", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Start charging", exact: true }).first().click();
  await expect(page.getByText(/60× speed/)).toBeVisible();
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: "Complete charging" }).first().click();
  await expect(page.getByText(/due after deposit/)).toBeVisible();
  await choose(page, /Electric car/);
  await page.goto("/sandbox/owner/bookings");
  await expect(page.getByText(/Final charging bill/).first()).toBeVisible();
  await choose(page, /planner/i);
  await page.getByRole("button", { name: "Demand & digital twin" }).click();
  await expect(page.getByText(/potentially served/).first()).toBeVisible();
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  await expect(page).toHaveURL(/sandbox$/);
  expect(await page.evaluate(() => sessionStorage.getItem("evc.sandbox"))).toBeNull();
  expect(leaks).toEqual([]);
});
test("scooter station cards, return link and navigation stay in the visitor workspace", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await choose(page, /Electric scooter/);
  await expect(page.locator(".leaflet-container").first()).toBeVisible();
  await page.getByText("List", { exact: true }).first().click();
  const cards = page.getByRole("list", { name: "Charging stations" }).getByRole("link");
  await expect(cards.first()).toBeVisible();
  for (const card of await cards.all()) {
    await expect(card).toHaveAttribute("href", /^\/sandbox\/owner\/stations\//);
  }
  await cards.first().click();
  await page.getByRole("link", { name: "All stations" }).click();
  await expect(page).toHaveURL(/sandbox\/owner\?.*view=list/);
  for (const [name, path] of [
    ["Trip planner", "trip"],
    ["My bookings", "bookings"],
    ["My vehicle", "profile"],
  ]) {
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp("/sandbox/owner/" + path + "$"));
  }
  await page.getByRole("link", { name: "EVConnect home" }).click();
  await expect(page.getByText("Choose your role")).toBeVisible();
});

test("Pune trips show two local destination stations even below the reserve", async ({ page }) => {
  await choose(page, /Electric car/);
  await page.getByRole("link", { name: "Trip planner" }).first().click();
  for (const [width, battery] of [
    [1280, 30],
    [380, 80],
  ]) {
    await page.setViewportSize({ width, height: 850 });
    await page.locator("[name=battery]").fill(String(battery));
    await page.locator("[name=range]").fill("100");
    await page.getByRole("button", { name: "Plan trip" }).click();
    const nearby = page.getByRole("region", { name: "Chargers near destination" });
    await expect(nearby.getByRole("listitem")).toHaveCount(2);
    await expect(nearby.getByRole("listitem").first()).toContainText("Hinjewadi IT Park");
    await expect(nearby.getByRole("listitem").last()).toContainText("Wakad");
    if (battery === 30) await expect(page.getByText(/Direct drive.*29 min/)).toBeVisible();
    else await expect(page.getByText(/Destination reachable with/)).toBeVisible();
    const markers = page.locator(".leaflet-marker-icon");
    await expect(markers.filter({ hasText: "C1" })).toBeVisible();
    const a = await page.locator('.leaflet-marker-icon[title="Start"]').boundingBox();
    const b = await page.locator('.leaflet-marker-icon[title="Destination"]').boundingBox();
    expect(Math.abs(a!.x - b!.x)).toBeGreaterThan(50);
  }
  await page.getByRole("link", { name: "Check available slots" }).first().click();
  await expect(page).toHaveURL(/sandbox\/owner\/stations\//);
});

test("scooter distance, local map bounds and offline advice", async ({ page }) => {
  await choose(page, /Electric scooter/);
  await page.getByRole("link", { name: "Trip planner" }).first().click();
  await page.locator("[name=distance]").fill("10");
  await page.locator("[name=battery]").fill("30");
  await page.locator("[name=range]").fill("100");
  await page.getByRole("button", { name: "Plan trip" }).click();
  await expect(page.getByText(/No AI used/)).toBeVisible();
  const cards = page
    .getByRole("region", { name: "Chargers near destination" })
    .getByRole("listitem");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText(/Balewadi Office Park/);
  await expect(cards.last()).toContainText(/Ravet Transit Parking/);
  await expect(cards.first()).toContainText(/\d+\.\d{2} km estimated/);
  await page.setViewportSize({ width: 380, height: 840 });
  await expect
    .poll(() =>
      page.locator(".leaflet-container").evaluate((map) => {
        const rect = map.getBoundingClientRect();
        const pins = Array.from(map.querySelectorAll(".leaflet-marker-icon"), (el) =>
          el.getBoundingClientRect(),
        );
        return (
          pins.length === 4 &&
          pins.every(
            (p) =>
              p.left >= rect.left &&
              p.right <= rect.right &&
              p.top >= rect.top &&
              p.bottom <= rect.bottom,
          ) &&
          Math.abs(pins[0].x - pins[1].x) > 50
        );
      }),
    )
    .toBe(true);
});

test("normal signup submits to live registration without creating a sandbox", async ({ page }) => {
  await page.route("**/api/auth/register", (r) =>
    r.fulfill({ status: 409, json: { detail: "Registration reached" } }),
  );
  for (const width of [380, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/register");
    await expect(page.getByText(/19 December 2026/)).toBeVisible();
    await page.locator('[name="identifier"]').fill("visitor");
    await page.locator('[name="name"]').fill("Visitor");
    await page.locator('[name="password"]').fill("test-password-123");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("Registration reached")).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("evc.sandbox"))).toBeNull();
  }
});

test("temporary sign up, timeout and reset", async ({ page }) => {
  await page.goto("/register?sandbox=1");
  await page.locator('[name="identifier"]').fill("testdrive");
  await page.locator('[name="name"]').fill("Test Driver");
  await page.locator('[name="password"]').fill("test-password-123");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/sandbox\/owner\/profile/);
  expect(await page.evaluate(() => sessionStorage.getItem("evc.sandbox"))).not.toContain(
    "test-password",
  );
  await page.evaluate(() => {
    const s = JSON.parse(sessionStorage.getItem("evc.sandbox")!);
    s.last -= 1800001;
    sessionStorage.setItem("evc.sandbox", JSON.stringify(s));
  });
  await page.reload();
  await expect(page).toHaveURL(/sandbox$/);
  await choose(page, /Electric scooter/);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset Demo" }).click();
  await expect(page).toHaveURL(/sandbox$/);
  expect(await page.evaluate(() => sessionStorage.getItem("evc.sandbox"))).toBeNull();
});
