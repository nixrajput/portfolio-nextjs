import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "html",
  use: {
    baseURL: "http://localhost:4000",
    trace: "on-first-retry",
    // Linux: the scrollbar is hidden, but scrollbar-gutter still keeps 15px. This one takes no space.
    launchOptions: { args: ["--enable-features=OverlayScrollbar"] },
  },
  // The admin specs change rows that other specs read, so they run last and one after the other.
  projects: [
    { name: "chromium", testIgnore: /admin-.*spec/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "admin",
      testMatch: /admin-.*spec/,
      dependencies: ["chromium"],
      workers: 1,
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    // CI has a production build already, and the dev server is too slow for the whole suite.
    command: process.env.CI ? "pnpm start -p 4000" : "pnpm dev",
    url: "http://localhost:4000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL ?? "postgres://build:build@localhost:5432/build",
      AUTH_SECRET: process.env.AUTH_SECRET ?? "ci-dummy-secret",
    },
  },
});
