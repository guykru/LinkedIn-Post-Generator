import { expect, test, type BrowserContext, type APIRequestContext } from '@playwright/test';
import { verschluesseln } from '../lib/crypto/keybox';
import { TEST_SECRET } from '../playwright.config';

const FAKE = 'http://localhost:54399';
const FIRMA = '22222222-2222-4222-8222-222222222222';
const SCHLUESSEL = 'sk-ant-api03-test-schluessel-wxyz';

async function zustand(request: APIRequestContext, neu: Record<string, unknown>) {
  await request.post(`${FAKE}/__zustand`, { data: neu });
}

/** Legt die Sitzung so ab, wie Supabase es nach dem Klick auf den E-Mail-Link tut. */
async function anmelden(context: BrowserContext) {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const sitzung = {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '11111111-1111-4111-8111-111111111111', exp, role: 'authenticated' })}.sig`,
    refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id: '11111111-1111-4111-8111-111111111111', email: 'guy@flexunite.example', aud: 'authenticated', role: 'authenticated' },
  };
  await context.addCookies([{ name: 'sb-localhost-auth-token', value: 'base64-' + b64(sitzung), domain: 'localhost', path: '/' }]);
}

const mitSchluessel = () => ({ chiffre: verschluesseln(SCHLUESSEL, TEST_SECRET, FIRMA) });

test('ohne Anmeldung landet man auf der Anmeldeseite', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/anmelden$/);
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
});

test('von Stichworten zu drei Varianten mit Bild, Entwurf wird gespeichert', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Worüber willst du posten?' })).toBeVisible();
  await expect(page.getByText('0 von 30 Posts diesen Monat')).toBeVisible();
  await page.getByLabel('Deine Stichworte').fill('Citrix-Migration am Wochenende');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await expect(page.getByRole('heading', { name: 'Drei kurze Rückfragen' })).toBeVisible();
  await expect(page.getByLabel('1. Was war die grösste Hürde?')).toBeVisible();
  await page.getByLabel('1. Was war die grösste Hürde?').fill('Die Profile');
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Post in drei Varianten' })).toBeVisible();
  await expect(page.locator('#post')).toHaveText('Am Wochenende haben wir Citrix migriert. Montag lief alles, und das ist gross.');
  await page.getByRole('button', { name: 'Mit Frage', exact: true }).click();
  await expect(page.locator('#post')).toHaveText('Wann habt ihr zuletzt ein Backup zurückgespielt?');

  await page.getByRole('button', { name: 'Text kopieren' }).click();
  await expect(page.getByText('Kopiert. Jetzt in LinkedIn einfügen.')).toBeVisible();

  const bild = page.locator('canvas#bild');
  await expect(bild).toBeVisible();
  const vorher = await bild.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.getByLabel('Schlagzeile auf dem Bild').fill('Ganz andere Schlagzeile');
  await expect.poll(() => bild.evaluate((c: HTMLCanvasElement) => c.toDataURL())).not.toBe(vorher);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Bild herunterladen' }).click()]);
  expect(download.suggestedFilename()).toBe('linkedin-post-bild.png');

  await page.getByRole('button', { name: 'Kürzer', exact: true }).click();
  await expect(page.locator('#post')).toHaveText('Kürzer: Citrix migriert, Montag lief alles. Gross.');

  await expect(page.getByText('1 von 30 Posts diesen Monat')).toBeVisible();
  await page.getByRole('link', { name: 'Meine Entwürfe' }).click();
  await expect(page.getByRole('heading', { name: 'Citrix-Migration am Wochenende' })).toBeVisible();
  await page.getByRole('link', { name: 'Öffnen' }).click();
  await expect(page.locator('#post')).toContainText('Citrix');
});

test('unlesbare Antwort: Meldung erscheint, Stichworte bleiben stehen', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), ki: 'unlesbar' });
  await anmelden(context);
  await page.goto('/');
  await page.getByLabel('Deine Stichworte').fill('Backup-Test');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Versuche es noch einmal.' })).toBeVisible();
  await expect(page.getByLabel('Deine Stichworte')).toHaveValue('Backup-Test');
});

test('ohne Schlüssel: Verwalter bekommt den Link zu den Einstellungen', async ({ page, context, request }) => {
  await zustand(request, { rolle: 'verwalter' });
  await anmelden(context);
  await page.goto('/');
  await page.getByLabel('Deine Stichworte').fill('Backup-Test');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  const hinweis = page.getByRole('alert').filter({ hasText: 'KI-Schlüssel' });
  await expect(hinweis).toBeVisible();
  await expect(hinweis.getByRole('link', { name: 'Zu den Einstellungen' })).toHaveAttribute('href', '/einstellungen');
});

test('ohne Schlüssel: Mitglied wird an den Verwalter verwiesen und sieht keine Verwalter-Einstellungen', async ({ page, context, request }) => {
  await zustand(request, { rolle: 'mitglied' });
  await anmelden(context);
  await page.goto('/');
  await page.getByLabel('Deine Stichworte').fill('Backup-Test');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Bitte deinen Verwalter, den Schlüssel zu hinterlegen.' })).toBeVisible();
  await page.goto('/einstellungen');
  await expect(page.getByText('0 von 30 Posts diesen Monat').first()).toBeVisible();
  await expect(page.getByLabel('KI-Schlüssel von Anthropic')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Mitglieder einladen' })).toHaveCount(0);
});

test('Monatslimit erreicht: Meldung mit Datum, Menü zeigt 30 von 30', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), posts: 30 });
  await anmelden(context);
  await page.goto('/');
  await expect(page.getByText('30 von 30 Posts diesen Monat')).toBeVisible();
  await page.getByLabel('Deine Stichworte').fill('Backup-Test');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /Monatslimit von 30 Posts erreicht\. Ab dem 1\. \S+ \d{4} geht es weiter/ })).toBeVisible();
  const stand = await (await request.get(`${FAKE}/__zustand`)).json();
  expect(stand.entwuerfe).toBe(0);
});

test('Einstellungen: Verwalter hinterlegt den Schlüssel, er wird verschlüsselt gespeichert, die Seite zeigt nur die Endung und den Stand', async ({ page, context, request }) => {
  await zustand(request, { rolle: 'verwalter' });
  await anmelden(context);
  await page.goto('/einstellungen');
  await expect(page.getByText('Stand abc1234, 18.12.2026')).toBeVisible();
  await page.getByLabel('KI-Schlüssel von Anthropic').fill(SCHLUESSEL);
  await page.getByRole('button', { name: 'Schlüssel prüfen und speichern' }).click();
  await expect(page.getByText('Schlüssel endet auf ••••wxyz')).toBeVisible();
  const stand = await (await request.get(`${FAKE}/__zustand`)).json();
  expect(stand.chiffre).toMatch(/^v1\./);
  expect(stand.chiffre).not.toContain('sk-ant');
  expect(await page.content()).not.toContain(SCHLUESSEL);

  await page.getByLabel('Posts pro Person und Monat').fill('12');
  await page.getByRole('button', { name: 'Limit speichern' }).click();
  await expect(page.getByText('0 von 12 Posts diesen Monat').first()).toBeVisible();

  await page.getByLabel('E-Mail-Adresse der Person').fill('kollege@flexunite.example');
  await page.getByRole('button', { name: 'Einladen' }).click();
  await expect(page.getByText('kollege@flexunite.example, Mitglied, noch nicht angemeldet')).toBeVisible();
});

test('Themen der Woche: Liste laden und Entwurf zum Thema schreiben', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/themen');
  await page.getByRole('button', { name: 'Aktuelle Themen suchen' }).click();
  await expect(page.getByRole('heading', { name: 'Neue Lücke in VPN-Gateways' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Hersteller' })).toHaveAttribute('href', 'https://example.com/advisory');
  await page.getByRole('button', { name: 'Entwurf schreiben' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Post in drei Varianten' })).toBeVisible();
});

test('Schreibvorgaben: Verwalter speichert Schlusszeile und Hashtags, der nächste Post endet damit, In LinkedIn öffnen', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => { (window as unknown as { __offen: string[] }).__offen = []; window.open = (u?: string | URL) => { (window as unknown as { __offen: string[] }).__offen.push(String(u)); return null; }; });
  await page.goto('/einstellungen');
  await page.getByLabel('Feste Schlusszeile').fill('Mehr auf flexunite.ch');
  await page.getByLabel('Feste Hashtags der Firma').fill('#flexunite');
  await page.getByRole('button', { name: 'Kurz', exact: true }).click();
  await page.getByRole('button', { name: 'Einstellungen speichern' }).click();
  await expect(page.getByText('Gespeichert. Die Vorgaben gelten')).toBeVisible();
  const stand = await (await request.get(`${FAKE}/__zustand`)).json();
  expect(stand.einstellungen).toMatchObject({ signatur: 'Mehr auf flexunite.ch', hashtagsFest: '#flexunite', laenge: 'Kurz' });

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Kurz', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Deine Stichworte').fill('Citrix-Migration am Wochenende');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.locator('#post')).toContainText('Mehr auf flexunite.ch');
  await expect(page.locator('#post')).toContainText('#flexunite');
  await expect(page.getByRole('heading', { name: 'Klingt das nach KI?' })).toBeVisible();

  await page.getByRole('button', { name: 'In LinkedIn öffnen' }).click();
  await expect(page.getByText('LinkedIn ist in einem neuen Tab offen')).toBeVisible();
  const offen = await page.evaluate(() => (window as unknown as { __offen: string[] }).__offen);
  expect(offen[0]).toMatch(/^https:\/\/www\.linkedin\.com\/feed\/\?shareActive=true&text=/);
  expect(decodeURIComponent(offen[0])).toContain('Mehr auf flexunite.ch');
});

test('Schreibvorgaben: Mitglied sieht sie, kann sie aber nicht ändern', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), rolle: 'mitglied', einstellungen: { signatur: 'Gruss vom Team' } });
  await anmelden(context);
  await page.goto('/einstellungen');
  await expect(page.getByLabel('Feste Schlusszeile')).toHaveValue('Gruss vom Team');
  await expect(page.getByLabel('Feste Schlusszeile')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Einstellungen speichern' })).toHaveCount(0);
});

test('Themen mit Suchgebiet: Eigenes Thema verlangt einen Begriff, die Suche nennt das Gebiet', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/themen');
  await page.getByRole('button', { name: 'Eigenes' }).click();
  await page.getByRole('button', { name: 'Aktuelle Themen suchen' }).click();
  await expect(page.getByText('Schreib ein Thema ins Feld')).toBeVisible();
  await page.getByLabel('Eigenes Thema').fill('Backup');
  await page.getByRole('button', { name: 'Aktuelle Themen suchen' }).click();
  await expect(page.getByText(/Suchgebiet Backup/)).toBeVisible();
  await page.getByRole('button', { name: 'Alles' }).click();
  await page.getByRole('button', { name: 'Neu suchen' }).click();
  await expect(page.getByText(/alle Gebiete/)).toBeVisible();
});
