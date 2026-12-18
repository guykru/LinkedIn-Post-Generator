import { defineConfig } from '@playwright/test';

const FAKE = 'http://localhost:54399';
// Nur für Tests. 32 Byte base64, kein echtes Geheimnis.
export const TEST_SECRET = 'dGVzdC1zZWNyZXQtdGVzdC1zZWNyZXQtdGVzdC1zZWM=';

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  use: { baseURL: 'http://localhost:3100', permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: [
    { command: 'node e2e/fake-dienste.mjs', url: `${FAKE}/__zustand`, reuseExistingServer: !process.env.CI },
    {
      command: 'npm run build && npm run start -- -p 3100',
      url: 'http://localhost:3100/anmelden',
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: FAKE,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
        KEY_ENCRYPTION_SECRET: TEST_SECRET,
        ANTHROPIC_BASE_URL: FAKE,
        NEXT_PUBLIC_APP_STAND: 'abc1234, 18.12.2026',
      },
    },
  ],
});
