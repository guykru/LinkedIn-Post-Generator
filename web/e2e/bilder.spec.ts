// Nimmt die Bilder für das README auf. Läuft nur mit BILDER=1: BILDER=1 npx playwright test bilder
import { test, type BrowserContext } from '@playwright/test';
import { verschluesseln } from '../lib/crypto/keybox';
import { TEST_SECRET } from '../playwright.config';

const FAKE = 'http://localhost:54399';
const FIRMA = '22222222-2222-4222-8222-222222222222';
const ZIEL = process.env.BILDER_ZIEL ?? '../docs/images';

async function anmelden(context: BrowserContext) {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const id = '11111111-1111-4111-8111-111111111111';
  const sitzung = { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: id, exp })}.sig`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id, email: 'guy@flexunite.example' } };
  await context.addCookies([{ name: 'sb-localhost-auth-token', value: 'base64-' + b64(sitzung), domain: 'localhost', path: '/' }]);
}

test.skip(!process.env.BILDER, 'nur mit BILDER=1');

test('Bilder der Web-App', async ({ browser, request }) => {
  await request.post(`${FAKE}/__zustand`, { data: { chiffre: verschluesseln('sk-ant-api03-test-schluessel-wxyz', TEST_SECRET, FIRMA), posts: 11 } });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: Number(process.env.BILDER_SCHARF ?? 2) });
  const page = await context.newPage();
  await page.goto('/anmelden');
  await anmelden(context);
  await page.goto('/');
  await page.getByLabel('Deine Stichworte').fill('Citrix-Migration am Wochenende, Montag lief alles');
  await page.screenshot({ path: `${ZIEL}/web-start.png` });
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByLabel(/^1\./).fill('Die Profile der Benutzer, die haben wir vorab getestet.');
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await page.locator('canvas#bild').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${ZIEL}/web-varianten.png`, fullPage: true });
  await page.goto('/themen');
  await page.getByRole('button', { name: 'Aktuelle Themen suchen' }).click();
  await page.getByRole('heading', { name: 'Neue Lücke in VPN-Gateways' }).waitFor();
  await page.screenshot({ path: `${ZIEL}/web-themen.png` });
  await page.goto('/einstellungen');
  await page.screenshot({ path: `${ZIEL}/web-einstellungen.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.screenshot({ path: `${ZIEL}/web-mobil.png` });
  await context.close();
});
