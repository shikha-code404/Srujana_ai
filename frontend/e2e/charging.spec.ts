import { expect, test, type Page } from "@playwright/test";

async function selectVehicle(page: Page, maker: string, model: string, edition: string) {
  await page.getByRole("combobox", { name: "Manufacturer", exact: true }).selectOption(maker);
  await page.getByRole("combobox", { name: "Model", exact: true }).selectOption(model);
  await page.getByRole("combobox", { name: "Battery / charging edition" }).selectOption(edition);
}

test("manufacturer profile produces a longer quote and preserves the booked vehicle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 380, height: 800 });
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Catalogue Driver");
  await page.getByLabel("Email", { exact: true }).fill(`catalogue-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("catalogue-test-123");
  await selectVehicle(page, "MG", "Comet EV", "mg-comet-33");
  await expect(page.getByLabel("Battery capacity (kWh, optional)")).toHaveValue("17.3");
  await expect(
    page.getByRole("complementary", { name: "Manufacturer specification reference" }),
  ).toContainText("230 km");
  await expect(page.getByLabel("Current range at 100% (km)")).toHaveValue("");
  await page.getByLabel("Year of manufacture").fill("2024");
  await page.getByLabel("Current range at 100% (km)").fill("150");
  await page.getByRole("checkbox", { name: /I have checked/ }).check();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Create driver account" }).click();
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
  await expect(quote).toContainText("Separate refundable test deposit");
  await page.getByRole("button", { name: /Confirm booking/ }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await expect(page.getByText(/Reserved 135 min/)).toBeVisible();
  const reservations = await page.request.get("/api/backend/api/v1/reservations/me");
  const reservation = (await reservations.json())[0];
  expect(reservation.vehicle_snapshot.model).toBe("Comet EV");
  expect(reservation.charging_plan.energy_kwh).toBe(5.19);
  await page.goto("/owner/profile");
  await selectVehicle(page, "Tata", "Nexon.ev", "tata-nexon-45");
  await expect(page.getByLabel("Battery capacity (kWh, optional)")).toHaveValue("45");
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
