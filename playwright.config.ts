import { defineConfig } from '@playwright/test'

// End-to-end tests run against the production build, with the same relative paths GitHub Pages uses.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173', viewport: { width: 1440, height: 900 }, actionTimeout: 8_000 },
  webServer: { command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort', url: 'http://127.0.0.1:4173/app/', reuseExistingServer: false, timeout: 90_000 },
})
