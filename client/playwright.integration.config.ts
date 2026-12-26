import { defineConfig } from "@playwright/test";
import previewConfig from "./playwright.config";

export default defineConfig({
  ...previewConfig,
  testMatch: ["**/foundation-live.spec.ts", "**/live-*.spec.ts"],
  workers: 1,
  outputDir: "./e2e/test-results/integration",
  use: {
    ...previewConfig.use,
    baseURL: "http://localhost:4176",
  },
  webServer: {
    command:
      "npm run dev -- --host localhost --port 4176 --strictPort --bypass-lock",
    url: "http://localhost:4176",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
