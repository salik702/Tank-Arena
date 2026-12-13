import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests drive the real IDE against the real local backend and the
 * installed EMU8086 assembler. Start both first:
 *
 *   web-ide/backend:  python run.py
 *   web-ide/frontend: npm run dev
 *
 * Then: npm run test:e2e
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 600_000,
  expect: { timeout: 25_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    viewport: { width: 1600, height: 1000 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
