import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Tests der Datenbankregeln. Brauchen ein lokales Postgres, siehe tests/rls/datenbank.ts.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname) } },
  test: { include: ['tests/rls/**/*.test.ts'], environment: 'node', fileParallelism: false, testTimeout: 20000, hookTimeout: 30000 },
});
