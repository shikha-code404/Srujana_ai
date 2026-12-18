import { expect, test } from "@playwright/test";

const time = (value: string) => "2026-12-18T" + value + ":00+05:30";
const sessions = ["08", "10", "12", "13"].map((hour, id) => ({
  id,
  start: time(hour + ":05"),
  end: time(hour + ":35"),
  open: false,
  walk_in: true,
  energy_kwh: 15,
  revenue: 330,
}));
const bay = {
  code: "L1",
  id: 1,
  status: "offline",
  power_kw: 60,
  charger_type: "DC",
  connector: "CCS2",
  price_per_kwh: 22,
  reservations: [],
  sessions,
};
const board = {
  station_id: 1,
  station_name: "Lonavala",
  now: time("19:31"),
  day_start: time("00:00"),
  day_end: "2026-12-19T00:00:00+05:30",
  chargers: [
    bay,
    {
      ...bay,
      id: 2,
      code: "L2",
      status: "charging",
      sessions: [{ ...sessions[0], start: time("19:20"), end: time("19:50"), open: true }],
      reservations: [
        { id: 1, driver_name: "Rahul", status: "booked", start: time("20:00"), end: time("20:30") },
      ],
    },
  ],
  kpis: {
    utilisation_pct: 6.95236689,
    peak_occupancy_pct: 33.333333,
    revenue: 1320,
    unmet_7d: 0,
    mean_walk_in_wait_minutes: null,
  },
  walk_in_arrivals: [],
  walk_in_activity: [],
  walkin_time_factor: 1.1,
  walkin_buffer_minutes: 5,
  unmet: [],
  unmet_by_hour: [],
  hourly: [],
  history: [],
  expansion: { suggested: false },
};

test("bay schedule shows exact times, upcoming driver and expandable history", async ({
  page,
  baseURL,
}) => {
  const payload = Buffer.from(
    JSON.stringify({ role: "operator", exp: Math.floor(Date.now() / 1000) + 600 }),
  ).toString("base64url");
  await page
    .context()
    .addCookies([{ name: "evc_token", value: "fixture." + payload + ".fixture", url: baseURL! }]);
  await page.route("**/api/backend/**", (route) => {
    const url = new URL(route.request().url()).pathname;
    const json = url.endsWith("/dashboard")
      ? board
      : url.endsWith("/operator/stations")
        ? [{ id: 1, name: "Lonavala" }]
        : url.endsWith("/me")
          ? { role: "operator", name: "Meera" }
          : url.endsWith("/vehicle-catalogue")
            ? { vehicles: [] }
            : url.endsWith("/reliability")
              ? []
              : { chargers: [] };
    return route.fulfill({ json });
  });
  await page.goto("/operator");
  const panel = page.locator("#board");
  await expect(panel.getByLabel("Schedule layout")).toHaveValue("table");
  await expect(panel.getByRole("table", { name: "Bay timetable" })).toBeVisible();
  await expect(page.locator("#insights")).toContainText("6.95%");
  await expect(page.locator("#insights")).toContainText("33.33%");
  await panel.getByLabel("Schedule layout").selectOption("list");
  for (const width of [380, 1280]) {
    await page.setViewportSize({ width, height: 880 });
    await panel.getByRole("button", { name: "Now & next" }).click();
    await expect(panel.getByTestId("charger-L2")).toContainText("Rahul");
    await expect(panel.getByTestId("charger-L2")).toContainText("Est. finish");
    await panel.getByRole("button", { name: "Whole day" }).click();
    await panel.getByRole("button", { name: "Show all 4 sessions" }).click();
    const history = panel.getByRole("list", { name: "Charging sessions for L1" });
    await expect(history.getByRole("listitem")).toHaveCount(4);
    await expect(history).toContainText("30 min");
    await expect(history).toContainText("₹330");
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await panel.screenshot({
      path: `screenshots/bay-schedule-${width}.png`,
      style: "header.sticky, nav.fixed {visibility:hidden}",
    });
    await panel.getByRole("button", { name: "Show fewer sessions" }).click();
    await panel.getByText("Bay L1 schedule").click();
    await expect(history).toBeHidden();
    await panel.getByLabel("Schedule layout").selectOption("table");
    const table = panel.getByRole("table", { name: "Bay timetable" });
    await expect(table).toContainText("Rahul");
    await expect(table).toContainText("₹330");
    await expect(table).toContainText("Charging now");
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await panel.screenshot({
      path: `screenshots/bay-timetable-${width}.png`,
      style: "header.sticky, nav.fixed {visibility:hidden}",
    });
    await panel.getByRole("button", { name: "Next hours" }).click();
    await expect(table).not.toContainText("₹330");
    await panel.getByRole("button", { name: "Report fault on L1" }).click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await panel.getByLabel("Schedule layout").selectOption("list");
  }
});
