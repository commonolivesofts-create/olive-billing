import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["**/application.spec.ts", "**/authentication.spec.ts", "**/module-acceptance.spec.ts", "**/positive-path.spec.ts", "**/mutation-workflows.spec.ts", "**/create-recovery.spec.ts", "**/confirmation-workflows.spec.ts"],
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 2,

  reporter: "list",

  outputDir: "./e2e/test-results",

  use: {
    baseURL: "http://localhost:4175",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
  ],

  webServer: {
    command: "npm run preview -- --host localhost --port 4175 --strictPort",
    url: "http://localhost:4175",
    reuseExistingServer: false,
    timeout: 30000,
  },
});
