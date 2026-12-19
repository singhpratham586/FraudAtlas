import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 200000,
  workers: 1,
  expect: { timeout: 30000 },
  use: {
    baseURL: process.env.BASE_URL || "http://127.0.0.1:5173",
    channel: process.env.CHROME_CHANNEL || undefined,
    viewport: { width: 1440, height: 920 },
    reducedMotion: "reduce",
    actionTimeout: 25000,
  },
});
