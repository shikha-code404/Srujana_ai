import { expect, test } from "@playwright/test";

for (const width of [360, 1366]) {
  test(`account screens at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/login", "/register"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: "EVConnect home" })).toHaveAttribute("href", "/");
      const image = page.locator("aside img");
      await expect(image).toHaveAttribute("src", /charging-port\.webp/);
      await image.evaluate((node: HTMLImageElement) => node.decode());
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await expect(page.locator("#password")).toHaveAttribute("type", "password");
      if (path === "/login") {
        await page.getByRole("button", { name: "Log in", exact: true }).click();
        await expect(page.getByText("Enter your password", { exact: true })).toBeVisible();
      } else {
        await expect(
          page.getByRole("list", { name: "Driver setup" }).locator('[aria-current="step"]'),
        ).toContainText("Account");
      }
    }
  });
}

test("demo visibility and explicit login", async ({ page }) => {
  let submissions = 0;
  await page.route("**/api/auth/login", (route) => {
    submissions++;
    return route.fulfill({ status: 401, json: { detail: "Test sign-in rejected" } });
  });
  await page.goto("/login");
  await expect(page.getByLabel("Username or email")).toBeVisible();
  const demo = page.getByRole("region", { name: "Demo accounts" });
  if (process.env.NEXT_PUBLIC_DEMO_LOGIN !== "true") {
    await expect(demo).toHaveCount(0);
    return;
  }
  await expect(demo.getByText("Demo only")).toBeVisible();
  await page.getByRole("button", { name: "Show characters" }).click();
  for (const [role, id] of [
    ["Car driver", "car"],
    ["Scooter rider", "scooter"],
    ["Planner", "arjun"],
    ["Operator", "meera"],
  ]) {
    const choice = demo.getByRole("button", { name: new RegExp(role) });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#identifier")).toHaveValue(id + "@demo");
    await expect(page.locator("#password")).toHaveAttribute("type", "password");
    await expect(page.locator("#password")).toHaveValue("demo1234");
  }
  expect(submissions).toBe(0);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("Test sign-in rejected")).toBeVisible();
  expect(submissions).toBe(1);
});
