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
  await page.evaluate(() => window.scrollTo(0, 0)); // sonst rutscht die feste Seitenleiste im Bild nach unten
  await page.screenshot({ path: `${ZIEL}/web-varianten.png`, fullPage: true });
  await page.goto('/themen');
  await page.getByRole('button', { name: 'Aktuelle Themen suchen' }).click();
  await page.getByRole('heading', { name: 'Neue Lücke in VPN-Gateways' }).waitFor();
  await page.screenshot({ path: `${ZIEL}/web-themen.png` });
  await page.goto('/');
  await page.getByLabel('Deine Stichworte').fill('Citrix-Migration am Wochenende');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await page.getByRole('button', { name: 'Ersten Satz prüfen' }).click();
  await page.getByRole('img', { name: 'Note 6 von 10' }).waitFor();
  await page.getByRole('button', { name: 'Karussell-PDF erstellen' }).click();
  await page.getByRole('heading', { name: /^Karussell mit/ }).waitFor();
  await page.waitForTimeout(500);
  await page.locator('.card.hook').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ZIEL}/web-hook.png` });
  await page.goto('/kommentare');
  await page.getByLabel('Der Kommentar').fill('CHECKLISTE bitte, das klingt genau nach unserem Projekt.');
  await page.getByRole('button', { name: 'Antworten vorschlagen' }).click();
  await page.getByRole('heading', { name: 'Direktnachricht dazu' }).waitFor();
  await page.screenshot({ path: `${ZIEL}/web-kommentare.png`, fullPage: true });
  const titel = ['Montag lief alles: Citrix-Migration', 'Backup zurückgespielt, nicht nur gesichert', 'Drei Fragen vor jedem Update', 'Profile aufgeräumt'];
  await request.post(`${FAKE}/__zustand`, { data: { chiffre: verschluesseln('sk-ant-api03-test-schluessel-wxyz', TEST_SECRET, FIRMA), posts: 11, einstellungen: { kontaktStichwort: 'CHECKLISTE' },
    entwuerfe: titel.map((t, i) => ({ id: `33333333-3333-4333-8333-${String(i + 1).padStart(12, '0')}`, titel: t, erstellt: `2026-12-1${i}T10:00:00Z`, varianten: [{ titel: 'Geschichte', text: t + '. Ein Erlebnis aus dem Alltag.', bildzeile: t }],
      ...(i === 0 ? { gepostet: true, ergebnis: { variante: 0, reaktionen: 48, kommentare: 9, aufrufe: 2100 } } : {}), ...(i === 1 ? { gepostet: true, ergebnis: { variante: 0, reaktionen: 21, kommentare: 2 } } : {}) })) } });
  await page.goto('/kalender');
  for (const t of titel.slice(2)) await page.locator('.plan li').filter({ hasText: t }).getByRole('button', { name: /^Auf / }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${ZIEL}/web-kalender.png`, fullPage: true });
  await page.goto('/entwuerfe');
  await page.screenshot({ path: `${ZIEL}/web-entwuerfe.png` });
  await page.goto('/einstellungen');
  await page.screenshot({ path: `${ZIEL}/web-einstellungen.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.screenshot({ path: `${ZIEL}/web-mobil.png` });
  await context.close();
});
