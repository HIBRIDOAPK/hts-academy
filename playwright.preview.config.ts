import { defineConfig } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
  ...base,
  testDir: './tests/preview',
  timeout: 90_000,
  retries: 0,
  reporter: [['line'], ['html', { open: 'never' }]],
})
