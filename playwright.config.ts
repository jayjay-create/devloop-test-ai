import { defineConfig } from "@playwright/test";

// Chromium is the default browser; other browsers are not tested.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  reporter: "list",
});
