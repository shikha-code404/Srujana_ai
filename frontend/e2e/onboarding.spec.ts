import { expect, test, type Page } from "@playwright/test";

const password = "onboarding-test-123";

for (const [account, model, connector] of [
  ["scooter@demo", "Ather 450X", "LECCS"],
  ["car@demo", "Tata Nexon.ev", "CCS2"],
]) {
  test(`the ${model} demo opens its existing profile without repeating setup`, async ({ page }) => {
    await page.goto("/login");
    const demo = page.getByRole("region", { name: "Demo accounts" });
    await page.getByLabel("Username or email").waitFor();
    const withDemo = await demo.isVisible();
    if (withDemo) {
      await demo.getByRole("button", { name: new RegExp(model) }).click();
      await expect(page.getByLabel("Username or email")).toHaveValue(account);
      await expect(page.locator("#password")).toHaveValue("demo1234");
      await expect(page.locator("#password")).toHaveAttribute("type", "password");
      await expect(page).toHaveURL(/\/login$/);
    } else {
      await page.getByLabel("Username or email").fill(account);
      await page.getByLabel("Password", { exact: true }).fill("demo1234");
    }
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/owner(\?|$)/);
    if (withDemo) {
      await expect(page.getByRole("region", { name: "Demo starting point" })).toContainText(model);
    }
    await expect(page.getByRole("heading", { name: "What do you drive?" })).toHaveCount(0);
    const response = await page.request.get("/api/backend/api/v1/auth/vehicles");
    expect((await response.json())[0].connectors).toContain(connector);
  });
}

async function createDriver(page: Page) {
  const username = `rider_${Date.now()}`;
  await page.goto("/register");
  await page.getByLabel("Username or email").fill(username);
  await page.getByLabel("Name", { exact: true }).fill("Test Rider");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "What do you drive?" })).toBeVisible();
  return username;
}

async function finish(page: Page) {
  const confirmation = page.getByRole("checkbox", { name: /owner’s manual/ });
  await expect(confirmation).not.toBeChecked();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(confirmation).toBeFocused();
  await confirmation.check();
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/auth/vehicles") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Finish setup" }).click();
  expect((await saved).status()).toBe(201);
  await expect(page.getByRole("heading", { name: "Check charging details" })).toBeHidden();
  const response = await page.request.get("/api/backend/api/v1/auth/vehicles");
  return (await response.json())[0];
}

test("a username account resumes setup and quick search fills a two-wheeler", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const username = await createDriver(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByLabel("Username or email").fill(username.toUpperCase());
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "What do you drive?" })).toBeVisible();
  await expect(page.getByLabel("Quick search")).toHaveCount(0);
  await page.getByText("2-wheeler", { exact: true }).click();
  await page.getByLabel("Quick search").fill("450x ather");
  await page.getByRole("button", { name: /Ather 450X 3.5 kWh/ }).click();
  await expect(page.getByText("Ather 450X", { exact: true })).toBeVisible();
  await page.getByLabel("Year of manufacture").fill("2025");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("LECCS", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Battery capacity (kWh)")).toHaveValue("3.5");
  const range = page.getByLabel("Current range at 100% (km)");
  await expect(range).toHaveValue("");
  await range.fill("121");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(range).toHaveValue("121");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(await finish(page)).toMatchObject({
    catalogue_id: "ather-450x-35-current",
    vehicle_class: "2W",
    connectors: ["LECCS"],
    battery_kwh: 3.5,
    full_range_km: 121,
    odometer_km: null,
  });
});

test("switching types clears specs and manual entry accepts zero odometer", async ({ page }) => {
  await createDriver(page);
  await page.getByText("4-wheeler", { exact: true }).click();
  await page.getByLabel("Or select a model and variant").selectOption("tata-nexon-45");
  await page.getByLabel("Year of manufacture").fill("2024");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("CCS2", { exact: true })).toBeChecked();
  await page.getByLabel("Current range at 100% (km)").fill("200");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByText("2-wheeler", { exact: true }).click();
  await page.getByLabel("Quick search").fill("Not listed");
  await expect(page.getByText(/No matches/)).toBeVisible();
  await page.getByRole("button", { name: "Enter vehicle manually" }).click();
  await page.getByLabel("Manufacturer").fill("Sample");
  await page.getByLabel("Model", { exact: true }).fill("Scooter");
  await page.getByLabel("Year of manufacture").fill("2025");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Current range at 100% (km)")).toHaveValue("");
  await expect(page.getByLabel("Battery capacity (kWh)")).toHaveValue("");
  await expect(page.getByLabel("CCS2", { exact: true })).toHaveCount(0);
  await page.getByLabel("Type 6", { exact: true }).check();
  await page.getByLabel("Current range at 100% (km)").fill("80");
  await page.getByLabel("Odometer (km, optional)").fill("0");
  expect(await finish(page)).toMatchObject({
    catalogue_id: null,
    vehicle_class: "2W",
    connectors: ["Type 6"],
    full_range_km: 80,
    battery_kwh: null,
    max_ac_kw: null,
    odometer_km: 0,
  });
});

test("a different edition replaces the charger defaults without guessing missing specs", async ({
  page,
}) => {
  await createDriver(page);
  await page.getByText("4-wheeler", { exact: true }).click();
  const dropdown = page.getByLabel("Or select a model and variant");
  await dropdown.selectOption("mg-comet-74");
  await page.getByLabel("Year of manufacture").fill("2025");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator('[name="max_ac_kw"]')).toHaveValue("7.4");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await dropdown.selectOption("citroen-e-c3x");
  await page.getByLabel("Year of manufacture").fill("2025");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Type 2", { exact: true })).not.toBeChecked();
  await expect(page.getByLabel("Battery capacity (kWh)")).toHaveValue("");
  await expect(page.locator('[name="max_ac_kw"]')).toHaveValue("");
  await page.getByLabel("Current range at 100% (km)").fill("240");
  await page.getByRole("checkbox", { name: /I have checked/ }).check();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page.getByText(/Select at least one charging connector/)).toBeVisible();
});
