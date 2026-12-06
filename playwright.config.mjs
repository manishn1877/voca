import { defineConfig, devices } from '@playwright/test';
// Serves the BUILT site (_site/, made by tools/build_site.py) and runs it in Chromium with a fake microphone.
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60000, retries: 1, reporter: [['list']],
  webServer: { command: 'python3 -m http.server 4173 -d _site', url: 'http://localhost:4173/', reuseExistingServer: true },
  use: { baseURL: 'http://localhost:4173', permissions: ['microphone'], launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }, { name: 'phone', use: { ...devices['Pixel 5'] } }],
});
