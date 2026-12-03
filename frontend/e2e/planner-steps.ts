import { expect, type Page } from "@playwright/test";
import { DEMAND_BINS, SCORE_BINS } from "../lib/planner";

// The planner map steps of the browser story.
const preview = (page: Page) => page.getByRole("region", { name: "Selected location" });
const lonavalaCell = (page: Page) => page.locator("path.cell-lonavala");
const unmetInDialog = (page: Page) =>
  page.getByRole("dialog").locator('dt:text-is("Unmet CCS2 requests") + dd');

async function openDetails(page: Page) {
  await preview(page).getByRole("button", { name: "View full details" }).click();
  return page.getByRole("dialog");
}

async function backToMap(page: Page) {
  await page.getByRole("button", { name: "Back to map" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

const lonavalaPin = (page: Page) =>
  page.getByRole("button", { name: "Candidate site: Lonavala" }).getByTestId("pin-fill");

/** A station pin and a candidate pin each open the right summary and details. */
export async function checkPins(page: Page) {
  // Keyboard on one pin, pointer on the other.
  await page.getByRole("button", { name: "Station: Lonavala food plaza" }).press("Enter");
  await expect(preview(page)).toContainText("Existing station");
  await expect(preview(page)).toContainText("60 kW");
  await expect(preview(page)).toContainText("available");
  let dialog = await openDetails(page);
  const inventory = dialog.getByRole("list", { name: "Charger inventory" });
  await expect(inventory.getByRole("listitem")).toHaveCount(2);
  await expect(inventory).toContainText("L1");
  await backToMap(page);
  await expect(preview(page)).toContainText("Lonavala food plaza");

  await page.getByRole("button", { name: "Candidate site: Talegaon" }).click();
  await expect(preview(page)).toContainText("Candidate site");
  await expect(preview(page)).toContainText("Nearby fast chargers");
  dialog = await openDetails(page);
  await expect(dialog.getByRole("table", { name: "Score drivers" })).toContainText("sample input");
  await expect(dialog).toContainText("Illustrative payback");
  await expect(dialog).toContainText("MH12 and MH14 combined");
  await backToMap(page);

  await page.getByRole("button", { name: "Show Khandala approach on the map" }).click();
  await expect(preview(page)).toContainText("Unavailable: no station nearby");
}

/** Selects Lonavala from the rankings and leaves its details open. */
export async function watchLonavala(page: Page) {
  await expect(lonavalaCell(page)).toHaveAttribute("fill", DEMAND_BINS[0].color);
  await expect(lonavalaPin(page)).toHaveAttribute("data-fill", DEMAND_BINS[0].color);
  await page.getByRole("button", { name: "Show Lonavala on the map" }).click();
  await expect(preview(page)).toContainText("0 in 7 days");
  await openDetails(page);
  await expect(unmetInDialog(page)).toHaveText("0");
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));
}

/** After two refusals: everything moved without a reload, and the selection stayed. */
export async function expectDemandRaised(page: Page) {
  await expect(unmetInDialog(page)).toHaveText("2");
  await expect(page.getByRole("dialog")).toContainText("Lonavala");
  await backToMap(page);
  await expect(preview(page)).toContainText("2 in 7 days");
  await expect(lonavalaCell(page)).toHaveAttribute("fill", DEMAND_BINS[2].color);
  await expect(lonavalaPin(page)).toHaveAttribute("data-fill", DEMAND_BINS[2].color);
  expect(await page.evaluate(() => "notReloaded" in window)).toBe(true);

  await page.getByRole("button", { name: "Site opportunity" }).click();
  await expect(page.getByRole("group", { name: "Map legend" })).toContainText("composite score");
  const fill = await lonavalaCell(page).getAttribute("fill");
  expect(SCORE_BINS.map((bin) => bin.color)).toContain(fill);
  await page.getByRole("button", { name: "Observed demand" }).click();
}
