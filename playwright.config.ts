import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests/browser', testMatch: '*.spec.ts', workers: 1,
    use: {
        baseURL: 'http://127.0.0.1:3099', viewport: { width: 360, height: 800 },
        reducedMotion: 'reduce', trace: 'retain-on-failure',
        launchOptions: process.env.PLAYWRIGHT_CHROME_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH } : {},
    },
    webServer: { command: 'node --import tsx tests/browser/start-fixture-app.ts', url: 'http://127.0.0.1:3099', timeout: 120_000, reuseExistingServer: false },
});
