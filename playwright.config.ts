import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/E2E',
  timeout: 30_000,
  use: {
    baseURL: process.env.WP_BASE_URL || 'http://localhost',
    headless: true,
  },
});
