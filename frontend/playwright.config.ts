import { defineConfig } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL || "http://localhost:3000";

// Needs the backend (with the simulator) on :8000 and `npm start` or `npm run dev` on :3000,
// on a freshly seeded database. PW_CHANNEL=msedge uses an installed browser.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    channel: process.env.PW_CHANNEL || undefined,
    trace: "retain-on-failure",
  },
  webServer: process.env.E2E_START_FRONTEND
    ? { command: "npm start", url: baseURL, timeout: 60_000, stdout: "pipe" }
    : undefined,
});
