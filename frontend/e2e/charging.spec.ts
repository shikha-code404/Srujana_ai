import { expect, test } from "@playwright/test";

test("manufacturer profile produces a longer quote and preserves the booked vehicle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 380, height: 800 });
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Catalogue Driver");
  await page.getByLabel("Username or email").fill(`catalogue-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("catalogue-test-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("4-wheeler", { exact: true }).click();
  await page.getByLabel("Or select a model and variant").selectOption("mg-comet-33");
  await page.getByLabel("Year of manufacture").fill("2024");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Battery capacity (kWh)")).toHaveValue("17.3");
  await expect(page.getByLabel("Type 2", { exact: true })).toBeChecked();
  await expect(
    page.getByRole("complementary", { name: "Manufacturer specification reference" }),
  ).toContainText("230 km");
  await expect(page.getByLabel("Current range at 100% (km)")).toHaveValue("");
  await page.getByLabel("Current range at 100% (km)").fill("150");
  await page.getByRole("checkbox", { name: /I have checked/ }).check();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page.getByRole("heading", { name: "Check charging details" })).toBeHidden();
  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.getByRole("button", { name: "Search origin: Shivajinagar" })).toBeVisible();
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 18.53, longitude: 73.84, accuracy: 10 });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByRole("button", { name: /You are here/ })).toBeVisible();
  const stations = await page.request.get("/api/backend/api/v1/stations");
  const pune = (await stations.json()).find((s: { short_name: string }) => s.short_name === "Pune");
  await page.goto(`/owner/stations/${pune.id}`);
  await page.getByText(/Around this station/).click();
  await expect(page.getByRole("link", { name: "See nearby ratings on Google Maps" })).toBeVisible();
  await page.getByLabel("How much charging do you need?").selectOption("soc");
  await page.getByLabel("Current charge (%)", { exact: true }).fill("30");
  await page.getByLabel("Target charge (%)", { exact: true }).fill("60");
  const quote = page.getByLabel("Charging quote");
  await expect(quote).toContainText("135 min reserved");
  await expect(quote).toContainText(/Booking deposit.*₹75.*applied to the final charging bill/);
  await page.getByRole("button", { name: /Confirm booking/ }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await expect(page.getByText(/Reserved 135 min/)).toBeVisible();
  const reservations = await page.request.get("/api/backend/api/v1/reservations/me");
  const reservation = (await reservations.json())[0];
  expect(reservation.vehicle_snapshot.model).toBe("Comet EV");
  expect(reservation.charging_plan.energy_kwh).toBe(5.19);
  await page.goto("/owner/profile");
  await page.getByLabel("Or select a model and variant").selectOption("tata-nexon-45");
  await expect(page.getByLabel("Battery capacity (kWh)")).toHaveValue("45");
  await page.getByLabel("Year of manufacture").fill("2024");
  await page.getByLabel("Current range at 100% (km)").fill("300");
  await page.getByRole("checkbox", { name: /I have checked/ }).check();
  await page.getByRole("button", { name: "Save vehicle" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Vehicle saved" })).toBeVisible();
  const unchanged = await page.request.get("/api/backend/api/v1/reservations/me");
  expect((await unchanged.json())[0].vehicle_snapshot.model).toBe("Comet EV");
  await page.goto("/owner/bookings");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
});
