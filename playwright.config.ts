import { defineConfig } from '@playwright/test';

const CHROMIUM_EXECUTABLE =
  process.env.PLAYWRIGHT_EXECUTABLE_PATH ||
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3000',
    headless: true,
    acceptDownloads: true,
    launchOptions: {
      executablePath: CHROMIUM_EXECUTABLE,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    },
  },
});
