import { expect, test, type Browser, type Page } from "@playwright/test";
import { checkPins, expectDemandRaised, watchLonavala } from "./planner-steps";

// The Stage 4 story, with screenshots of every page at both widths along the way.
const PHONE = { width: 380, height: 800 };
const DESKTOP = { width: 1280, height: 900 };

async function open(browser: Browser, viewport: typeof PHONE) {
  const context = await browser.newContext({ viewport });
  return context.newPage();
}

async function login(page: Page, who: string) {
  await page.goto("/login");
  await page.getByLabel("Username or email").fill(`${who}@demo`);
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

/** Saves the page at 380 px and 1280 px, and checks nothing spills sideways on the phone. */
async function shoot(page: Page, name: string) {
  const before = page.viewportSize()!;
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(600); // charts and maps resize
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${name} scrolls sideways at ${size.width}px`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `screenshots/${name}-${size.width}.png`, fullPage: true });
  }
  await page.setViewportSize(before);
}

test("digital twin places a site without losing the selected station", async ({ page }) => {
  await login(page, "arjun");
  const station = page.getByRole("button", { name: "Station: Lonavala food plaza" });
  const preview = page.getByRole("region", { name: "Selected location" });
  await station.press("Enter");
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await expect(preview).toContainText("Lonavala food plaza");
    await page.getByRole("button", { name: "Demand & digital twin" }).click();
    await expect(preview).toBeHidden();
    const lat = page.getByLabel("Latitude").first();
    await lat.fill("18.52");
    await station.press("Enter");
    await expect(lat).not.toHaveValue("18.52");
    await page.getByRole("button", { name: "Close digital twin" }).click();
    await expect(preview).toContainText("Lonavala food plaza");
  }
});

test("station outlook with simulated operator history", async ({ page }) => {
  test.skip(
    process.env.E2E_OPERATOR_HISTORY !== "1",
    "Requires the optional operator history fixture",
  );
  await login(page, "meera");
  const outlook = page.getByRole("region", { name: "Station outlook" });
  await expect(outlook.getByText(/Demo history includes/)).toBeVisible();
  await expect(outlook.getByText(/busiest expected hour/)).toBeVisible();
  await expect(outlook.getByText("Most used bay")).toBeVisible();
  await expect(outlook.getByText("Only charger type")).toBeVisible();
  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size);
    await outlook.scrollIntoViewIfNeeded();
    await outlook.screenshot({
      path: `screenshots/station-outlook-${size.width}.png`,
      style: "header.sticky, nav.fixed { visibility: hidden }",
    });
    await outlook.getByText("Hourly percentages").click();
    await expect(outlook.getByRole("listitem")).toHaveCount(24);
    await outlook.getByText("Daily revenue and demand").click();
    await expect(outlook.locator("tbody tr")).toHaveCount(14);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await outlook.getByText("Daily revenue and demand").click();
    await outlook.getByText("Hourly percentages").click();
  }
});

async function openLonavala(page: Page) {
  await page.goto("/owner");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.getByRole("button", { name: "Pune → Mumbai" }).click();
  await page.getByRole("link", { name: /Lonavala food plaza/ }).click();
  await expect(page.getByRole("heading", { name: "Lonavala food plaza" })).toBeVisible();
}

async function book(page: Page, slot: string) {
  await openLonavala(page);
  await page.getByLabel("Start time").selectOption(slot);
  await page.getByRole("button", { name: /Confirm booking/ }).click();
}

test("bookings update the operator, and unmet demand changes the planner ranking", async ({
  browser,
}) => {
  const visitor = await open(browser, PHONE);
  await visitor.goto("/");
  await shoot(visitor, "01-home");
  await visitor.goto("/login");
  await shoot(visitor, "02-login");

  const meera = await open(browser, DESKTOP);
  await login(meera, "meera");
  await expect(meera).toHaveURL(/\/operator/);
  await expect(meera.getByRole("heading", { name: "Lonavala food plaza" })).toBeVisible();
  await expect(meera.getByText("● Live")).toBeVisible();
  await expect(meera.getByTestId("booking-bar")).toHaveCount(0);
  // Survives only as long as the page is not reloaded.
  await meera.evaluate(() => Object.assign(window, { notReloaded: true }));

  const arjun = await open(browser, PHONE);
  await login(arjun, "arjun");
  await expect(arjun).toHaveURL(/\/planner/);
  await expect(arjun.getByRole("heading", { name: "Network planning" })).toBeVisible();
  await expect(arjun.getByText("Live demand updates")).toBeVisible();
  const ranked = arjun.getByRole("list", { name: "Ranked candidate sites" }).getByRole("listitem");
  // A phone opens on the map; the rankings are in the list view.
  await arjun
    .getByRole("group", { name: "Planner view" })
    .getByRole("button", { name: "List" })
    .click();
  await expect(ranked.first()).toContainText("Talegaon");
  await arjun.setViewportSize(DESKTOP);
  await checkPins(arjun);
  await shoot(arjun, "13-planner-selected");
  await watchLonavala(arjun);

  const rahul = await open(browser, PHONE);
  await login(rahul, "rahul");
  await expect(rahul.getByText("OpenStreetMap")).toBeVisible();
  await expect(rahul.getByRole("button", { name: "Search origin: Shivajinagar" })).toBeVisible();
  await shoot(rahul, "04-owner-map");
  await rahul.getByRole("button", { name: "List", exact: true }).click();
  await expect(rahul.getByRole("link", { name: /charging hub|Pune/ }).first()).toBeVisible();
  await shoot(rahul, "03-owner-list");
  await rahul.getByRole("button", { name: "Pune → Mumbai" }).click();
  await expect(rahul.getByRole("link", { name: /Panvel/ })).toBeVisible();
  await expect(rahul.getByRole("link", { name: /Talegaon/ })).toBeVisible();
  const filtersBtn = rahul.getByRole("button", { name: /^Filters/ });
  if (await filtersBtn.isVisible()) await filtersBtn.click();
  await rahul.getByLabel("Mobile minimum charger power").selectOption("50");
  await expect(rahul.getByRole("link", { name: /Lonavala/ })).toBeVisible();
  await expect(rahul.getByRole("link", { name: /Talegaon/ })).toHaveCount(0);
  await rahul.getByLabel("Mobile minimum charger power").selectOption("0");
  await expect(rahul.getByRole("link", { name: /Talegaon/ })).toBeVisible();
  await shoot(rahul, "05-owner-corridor");

  await openLonavala(rahul);
  await shoot(rahul, "06-station");
  // The furthest slot stays bookable while the other drivers try for it.
  const options = rahul.getByLabel("Start time").locator("option");
  const slot = (await options.last().getAttribute("value"))!;
  await rahul.getByLabel("Start time").selectOption(slot);
  await rahul.getByRole("button", { name: /Confirm booking.*₹75/ }).click();
  await expect(rahul.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await shoot(rahul, "07-booking-confirmed");

  // Done when 1: the booking reaches the operator without a refresh.
  await meera.getByLabel("Schedule layout").selectOption("list");
  const rahulBooking = meera
    .getByRole("list", { name: "Bookings for L1" })
    .getByRole("listitem", { name: /Rahul/ });
  await expect(rahulBooking).toHaveCount(1);
  await expect(rahulBooking.first()).toBeVisible();

  const imran = await open(browser, PHONE);
  await login(imran, "imran");
  await book(imran, slot);
  await expect(imran.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  // Done when 2: both chargers are taken, so Sneha is offered another station.
  const sneha = await open(browser, PHONE);
  await login(sneha, "sneha");
  await openLonavala(sneha);
  await sneha.getByLabel("Start time").selectOption(slot);
  await expect(sneha.getByText("This charging window is full", { exact: true })).toBeVisible();
  await expect(sneha.getByRole("button", { name: /Confirm booking/ })).toHaveCount(0);
  await expect(sneha.getByText(/Booking deposit/)).toHaveCount(0);
  await sneha.getByRole("button", { name: "Find next best station" }).click();
  await expect(sneha.getByText("No deposit was taken.", { exact: true })).toBeVisible();
  await expect(sneha.getByRole("link", { name: /Review Kamshet Food Plaza/ })).toBeVisible();
  await sneha.getByRole("button", { name: "Too far for me" }).click();
  await expect(sneha.getByText("Distance feedback recorded.")).toBeVisible();
  await shoot(sneha, "08-no-slot-alternative");
  const unmet = meera.getByRole("list", { name: "Unmet requests" });
  await expect(unmet.getByText("CCS2 · All compatible bays busy")).toBeVisible();
  await expect(unmet).not.toContainText("Kamshet");
  const imranBooking = meera
    .getByRole("list", { name: "Bookings for L2" })
    .getByRole("listitem", { name: /Imran/ });
  await expect(imranBooking).toHaveCount(1);
  await expect(imranBooking.first()).toBeVisible();
  expect(await meera.evaluate(() => "notReloaded" in window)).toBe(true);

  // A second refusal at a full station triggers the expansion alert.
  await sneha.getByLabel("Start time").selectOption(String(Number(slot) - 15 * 60_000));
  await sneha.getByRole("button", { name: "Find next best station" }).click();
  await expect(meera.getByText("Review capacity and connector mix")).toBeVisible();
  await expectDemandRaised(arjun);
  await expect(ranked.first()).toContainText("Lonavala");
  await expect(ranked.first()).toContainText("2 unmet CCS2 requests");
  await shoot(arjun, "13-planner");
  await arjun.getByRole("button", { name: "Demand & digital twin" }).click();
  await arjun.getByText(/Lonavala food plaza · 2 requests/).click();
  await expect(arjun.getByText("Suggestions marked too far · 1")).toBeVisible();
  await arjun.getByLabel("Chargers", { exact: true }).last().fill("4");
  await arjun.getByRole("button", { name: "Compare proposals" }).click();
  await expect(arjun.getByText("B · 1 potentially served")).toBeVisible();
  await shoot(arjun, "digital-twin");
  await arjun.getByRole("button", { name: "Close digital twin" }).click();

  await sneha.getByRole("link", { name: /Review Kamshet Food Plaza/ }).click();
  await expect(
    sneha.getByRole("heading", { name: "Kamshet Food Plaza", exact: true }),
  ).toBeVisible();
  await sneha.getByRole("button", { name: /Confirm booking/ }).click();
  await expect(sneha.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();

  await rahul.goto("/owner/bookings");
  await expect(rahul.getByRole("button", { name: "Simulate QR scan" })).toBeVisible();
  await rahul.getByRole("button", { name: "Show QR" }).click();
  await shoot(rahul, "09-my-bookings");
  // The slot is too far ahead to check in, so the API's reason is shown on the card.
  await rahul.getByRole("button", { name: "Simulate QR scan" }).click();
  await expect(rahul.getByText(/Check-in opens/)).toBeVisible();
  await rahul.getByRole("button", { name: "Cancel", exact: true }).click();
  await rahul.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(rahul.getByText("Cancelled", { exact: true })).toBeVisible();

  await rahul.goto("/owner/trip");
  await rahul.getByLabel("Battery now (%)").fill("500");
  await rahul.getByRole("button", { name: "Plan trip" }).click();
  expect(
    await rahul
      .getByLabel("Battery now (%)")
      .evaluate((input: HTMLInputElement) => input.validity.rangeOverflow),
  ).toBe(true);
  await rahul.getByLabel("Battery now (%)").fill("45");
  await rahul.route(
    "**/api/backend/api/v1/trips",
    (route) =>
      route.fulfill({
        status: 503,
        json: { detail: "Road routing unavailable. Enter a checked road distance to continue." },
      }),
    { times: 1 },
  );
  await rahul.getByRole("button", { name: "Plan trip" }).click();
  await expect(rahul.getByLabel("Permitted road distance (km)")).toBeVisible();
  await rahul.getByLabel("Permitted road distance (km)").fill("20");
  await rahul.getByRole("button", { name: "Plan trip" }).click();
  await expect(
    rahul.getByRole("heading", { name: /Destination reachable with .* battery on arrival/ }),
  ).toBeVisible();
  await shoot(rahul, "10-trip-planner");
  await openLonavala(rahul);
  await expect(rahul.getByLabel("Start time")).toHaveValue(/^\d+$/);

  await meera.getByLabel("Vehicle model").fill("Tata Nexon EV");
  await meera.getByRole("button", { name: /Nexon.ev.*MR 30/ }).click();
  await meera.getByLabel("Minutes", { exact: true }).fill("18");
  await shoot(meera, "duration-entry");
  await meera.getByRole("button", { name: "Battery %" }).click();
  await expect(meera.getByText(/18 kWh requested/)).toBeVisible();
  await shoot(meera, "percentage-entry");
  await meera.getByRole("button", { name: "Record arrival" }).click();
  await expect(meera.getByRole("list", { name: "Waiting walk-ins" })).toContainText("18 kWh");
  await meera.getByRole("button", { name: "Start walk-in" }).click();
  await expect(meera.getByText("Accepted", { exact: true })).toBeVisible();
  await expect(meera.getByText("1 measured in 7 days")).toBeVisible();
  await meera.getByText(/Walk-in activity \(1\)/).click();
  await expect(meera.getByRole("list", { name: "Walk-in activity" })).toContainText(/Nexon.ev.*₹/);
  await expect(ranked.first()).toContainText("Mean walk-in wait");
  await expect(meera.getByRole("heading", { name: "Today by hour" })).toBeVisible();
  await meera.getByText("Recent maintenance and service log").first().click();
  await meera.getByLabel("Completed work").first().fill("Cable inspection");
  await meera.getByRole("button", { name: "Log service" }).first().click();
  await expect(meera.getByText(/IST · Cable inspection/)).toBeVisible();
  await shoot(meera, "11-operator");

  await meera.getByRole("button", { name: "Report fault on L2" }).click();
  await expect(meera.getByRole("dialog")).toBeVisible();
  await meera.screenshot({ path: "screenshots/12-fault-dialog-1280.png" });
  await meera.getByRole("button", { name: "Confirm fault" }).click();
  await expect(meera.getByRole("button", { name: "Repair L2" })).toBeVisible();
  await meera.getByRole("button", { name: "Repair L2" }).click();
  await meera.getByRole("button", { name: "Confirm repair" }).click();
  await expect(meera.getByRole("button", { name: "Report fault on L2" })).toBeVisible();

  await meera.getByText("Add a charger", { exact: true }).click();
  await meera.getByLabel("Charger code").fill("L3");
  await meera
    .locator("#onboarding")
    .getByRole("button", { name: "Add charger", exact: true })
    .click();
  await expect(meera.getByText(/L3 added/)).toBeVisible();
  await expect(
    meera.getByTestId("charger-L3").getByText("Available", { exact: true }),
  ).toBeVisible();
});
