import { expect, test, type BrowserContext, type APIRequestContext, type Page } from '@playwright/test';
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

/** Klappt einen Abschnitt der Einstellungen auf. */
async function aufklappen(page: Page, titel: string) {
  await page.locator('summary').filter({ hasText: titel }).click();
}

const mitSchluessel = () => ({ chiffre: verschluesseln(SCHLUESSEL, TEST_SECRET, FIRMA) });

test('ohne Anmeldung landet man auf der Anmeldeseite', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/anmelden$/);
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
  await expect(page.getByLabel('E-Mail-Adresse')).toBeVisible();
});

test('jede Seite kommt mit einer strengen Content-Security-Policy, und die App läuft damit', async ({ page }) => {
  const fehler: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) fehler.push(m.text()); });
  const antwort = await page.goto('/anmelden');
  const csp = antwort!.headers()['content-security-policy'] ?? '';
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  // Das Formular ist interaktiv, also laufen die Skripte der App trotz der Regeln
  await page.getByLabel('E-Mail-Adresse').fill('neu@example.com');
  await page.getByRole('button', { name: 'Link schicken' }).click();
  await expect(page.getByText(/Der Link ist unterwegs|nicht verschickt/)).toBeVisible();
  expect(fehler).toEqual([]);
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
  await expect(page.getByText('Hilfsaufrufe heute 0 von 40')).toBeVisible();
  await expect(page.getByText(/KI-Kosten der Firma/)).toHaveCount(0);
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

  await aufklappen(page, 'Budget und Grenzen');
  await page.getByLabel('Posts pro Person und Monat').fill('12');
  await page.getByRole('button', { name: 'Limit speichern' }).click();
  await expect(page.getByText('0 von 12 Posts diesen Monat').first()).toBeVisible();

  await aufklappen(page, 'Mitglieder einladen');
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
  await aufklappen(page, 'Schreibvorgaben der Firma');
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
  await aufklappen(page, 'Schreibvorgaben der Firma');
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

const ENTWURF = (nr: number, titel: string, mehr: Record<string, unknown> = {}) => ({
  id: `33333333-3333-4333-8333-${String(nr).padStart(12, '0')}`, titel, erstellt: `2026-12-1${nr}T10:00:00Z`,
  varianten: [{ titel: 'Geschichte', text: `${titel}. Montag lief alles.`, bildzeile: titel }], ...mehr,
});

async function dreiVarianten(page: import('@playwright/test').Page) {
  await page.getByLabel('Deine Stichworte').fill('Citrix-Migration am Wochenende');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Post in drei Varianten' })).toBeVisible();
}

test('Aus Ticket oder Notiz: ohne Rückfragen direkt zu den Varianten, Titel ist die Bildzeile', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/');
  await page.getByRole('button', { name: 'Ticket oder Notiz' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByText('Füg zuerst das Ticket')).toBeVisible();
  await page.getByLabel('Ticket, Störungsnotiz oder Changelog').fill('Profil-Server voll, Anmeldung dauerte 4 Minuten, Ordner umgeleitet');
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Post in drei Varianten' })).toBeVisible();
  await page.goto('/entwuerfe');
  // Titel ist die Bildzeile der ersten Variante, nie der rohe Anfang der Notiz (könnte Ticketnummer oder Kunde enthalten)
  await expect(page.getByRole('heading', { name: 'Montag lief alles' })).toBeVisible();
  await expect(page.getByText('Profil-Server voll')).toHaveCount(0);
});

test('Anfragen gewinnen: ohne Angebot ein Hinweis, mit Angebot führt der Post zum Kommentar-Helfer mit Direktnachricht', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/');
  await page.getByRole('button', { name: 'Anfragen gewinnen' }).click();
  await expect(page.getByText('Die App erfindet keines.')).toBeVisible();

  await zustand(request, { ...mitSchluessel(), einstellungen: { angebote: 'Checkliste für die Citrix-Migration', kontaktweg: 'Kommentar-Stichwort', kontaktStichwort: 'CHECKLISTE' } });
  await page.goto('/');
  await page.getByRole('button', { name: 'Anfragen gewinnen' }).click();
  await expect(page.getByLabel('Was bietest du an?')).toHaveValue('Checkliste für die Citrix-Migration');
  await expect(page.getByText('«CHECKLISTE» in die Kommentare')).toBeVisible();
  await dreiVarianten(page);
  await expect(page.getByRole('heading', { name: 'Wenn sich jemand meldet' })).toBeVisible();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('link', { name: 'Zum Kommentar-Helfer' }).click();
  await expect(page.getByRole('heading', { name: 'Kommentar-Helfer' })).toBeVisible();
  await expect(page.getByLabel('Zu welchem Post?')).not.toHaveValue('');
  await page.getByLabel('Der Kommentar').fill('CHECKLISTE bitte!');
  await page.getByRole('button', { name: 'Antworten vorschlagen' }).click();
  await expect(page.getByText('Danke dir! Genau so war es.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Direktnachricht dazu' })).toBeVisible();
  await page.getByRole('button', { name: 'Kopieren' }).last().click();
  await expect(page.getByText('Nachricht kopiert.')).toBeVisible();
});

test('Hook-Check zeigt nur bessere Vorschläge, Übernehmen ersetzt die erste Zeile, Karussell als PDF', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/');
  await dreiVarianten(page);
  await page.getByRole('button', { name: 'Ersten Satz prüfen' }).click();
  await expect(page.getByRole('img', { name: 'Note 6 von 10' })).toBeVisible();
  await expect(page.getByText('Montag, 7 Uhr: kein Telefon klingelte')).toBeVisible();
  await expect(page.getByText('Ein Satz ohne Gewinn.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.locator('#post')).toContainText('Montag, 7 Uhr: kein Telefon klingelte nach der Citrix-Migration.');
  await expect(page.getByRole('img', { name: 'Note 8 von 10' })).toBeVisible();

  await page.getByRole('button', { name: 'Karussell-PDF erstellen' }).click();
  await expect(page.getByRole('heading', { name: 'Karussell mit 3 Folien' })).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF herunterladen' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);

  await page.reload();
  await expect(page.getByRole('img', { name: 'Note 8 von 10' })).toHaveCount(0);
  await page.goto('/entwuerfe');
  await page.getByRole('link', { name: 'Öffnen' }).click();
  await expect(page.getByRole('img', { name: 'Note 8 von 10' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Karussell mit 3 Folien' })).toBeVisible();
});

test('Kalender: das Datumsfeld plant erst beim Verlassen und nie in die Vergangenheit', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), entwuerfe: [ENTWURF(1, 'Backup zurückgespielt')] });
  await anmelden(context);
  await page.goto('/kalender');
  const feld = page.getByLabel('Anderes Datum für «Backup zurückgespielt»');
  // So sieht es aus, während jemand das Jahr tippt
  await feld.fill('0002-12-20');
  await expect(page.getByText(/eingeplant\./)).toHaveCount(0);
  await feld.blur();
  await expect(page.getByText('Wähle ein Datum ab heute, höchstens zwei Jahre voraus.')).toBeVisible();
  await expect(page.getByText('Noch nichts geplant')).toBeVisible();
  const bald = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await feld.fill(bald);
  await feld.blur();
  await expect(page.getByText(/«Backup zurückgespielt» ist für .* eingeplant\./)).toBeVisible();
});

test('Kalender: Entwurf einplanen, Outlook-Datei, als gepostet markieren, Ergebnis eintragen, Lernkarte', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), entwuerfe: [ENTWURF(1, 'Backup zurückgespielt'), ENTWURF(2, 'Profile aufgeräumt')] });
  await anmelden(context);
  await page.goto('/kalender');
  await expect(page.getByRole('heading', { name: 'Redaktionskalender' })).toBeVisible();
  await expect(page.getByText('Noch nichts geplant')).toBeVisible();
  const zeile = page.locator('.plan li').filter({ hasText: 'Profile aufgeräumt' });
  await zeile.getByRole('button', { name: /^Auf / }).click();
  await expect(page.getByText(/«Profile aufgeräumt» ist für .* eingeplant\./)).toBeVisible();
  await expect(page.locator('.kalender .eintrag', { hasText: 'Profile aufgeräumt' })).toBeVisible();
  const [ics] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Erinnerungen für Outlook herunterladen' }).click()]);
  expect(ics.suggestedFilename()).toBe('linkedin-posts.ics');

  await page.reload();
  await expect(page.getByText('1 geplant')).toBeVisible();
  await page.getByRole('button', { name: 'Ist gepostet' }).click();
  await expect(page.getByText('Als gepostet markiert.')).toBeVisible();

  await page.goto('/entwuerfe');
  await expect(page.getByText(/Profile aufgeräumt|gepostet/).first()).toBeVisible();
  const karte = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Profile aufgeräumt' }) });
  await expect(karte.getByText(/gepostet/)).toBeVisible();
  await karte.getByRole('button', { name: 'Wie lief er?' }).click();
  await karte.getByLabel('Reaktionen').fill('40');
  await karte.getByLabel('Kommentare').fill('6');
  await karte.getByRole('button', { name: 'Ergebnis speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Die App lernt aus 1 Post' })).toBeVisible();
  await expect(karte.getByText('40 Reaktionen, 6 Kommentare')).toBeVisible();
});

test('Budget und Kosten: Verwalter setzt Budget und Tageslimit, sieht die Kosten; die KI denkt beim Post mittel, bei Hilfen wenig, mit Ausweichmodell', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/');
  await page.getByLabel('Deine Stichworte').fill('Citrix-Migration am Wochenende');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Post in drei Varianten' })).toBeVisible();
  const stand = await (await request.get(`${FAKE}/__zustand`)).json();
  // Jeder Aufruf mit Ausweichmodell, falls Claude Fable 5.2 ablehnt
  const ausweich = { fallbacks: 'default', beta: 'server-side-fallback-2026-07-01' };
  expect(stand.anfragen).toEqual([{ effort: 'low', max_tokens: 16000, ...ausweich }, { effort: 'medium', max_tokens: 32000, ...ausweich }]);
  expect(stand.kosten).toHaveLength(2);
  expect(stand.kosten.every((k: { usd: number }) => k.usd > 0)).toBe(true);

  await page.goto('/einstellungen');
  await expect(page.getByText('KI-Kosten der Firma diesen Monat: 0.00 von 50.00 USD')).toBeVisible();
  await expect(page.getByText('Hilfsaufrufe heute 1 von 40')).toBeVisible();
  await expect(page.getByText('Geschätzt aus Tokens und Listenpreisen, massgebend ist die Abrechnung in der Anthropic Console.').first()).toBeVisible();
  // Der Schlüssel ist hinterlegt, sein Abschnitt bleibt zu und nennt die Endung
  await expect(page.locator('summary').filter({ hasText: 'KI-Schlüssel der Firma' })).toContainText('endet auf ••••wxyz');
  await expect(page.getByLabel('KI-Schlüssel von Anthropic')).toBeHidden();
  await aufklappen(page, 'Budget und Grenzen');
  await page.getByLabel('Monatsbudget der Firma in USD').fill('120');
  await page.getByLabel('Hilfsaufrufe pro Person und Tag').fill('25');
  await page.getByRole('button', { name: 'Budget und Hilfsaufrufe speichern' }).click();
  await expect(page.getByText('Budget und Tageslimit gespeichert.')).toBeVisible();
  await expect(page.getByText('KI-Kosten der Firma diesen Monat: 0.00 von 120.00 USD')).toBeVisible();
  await expect(page.getByText('Hilfsaufrufe heute 1 von 25')).toBeVisible();
  const nachher = await (await request.get(`${FAKE}/__zustand`)).json();
  expect(nachher).toMatchObject({ budgetUsd: 120, hilfenLimit: 25 });
  await aufklappen(page, 'Verbrauch in diesem Monat');
  await expect(page.getByRole('cell', { name: /USD$/ })).toHaveText('0.00 USD');
});

test('Budget aufgebraucht: niemand ruft die KI mehr, die Meldung sagt, wer es ändern kann und ab wann es weitergeht', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), rolle: 'mitglied', budgetUsd: 1, kosten: [{ eingabe: 0, ausgabe: 25000, suchen: 0, usd: 1 }] });
  await anmelden(context);
  await page.goto('/');
  await page.getByLabel('Deine Stichworte').fill('Backup-Test');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /Monatsbudget eurer Firma für die KI von 1 USD ist aufgebraucht\. Ab dem 1\. \S+ \d{4} geht es weiter, oder euer Verwalter erhöht/ })).toBeVisible();
  const stand = await (await request.get(`${FAKE}/__zustand`)).json();
  expect(stand.kiAufrufe).toBe(0);
});

test('Meine Daten: herunterladen liefert die eigenen Entwürfe, Konto löschen verlangt LÖSCHEN und meldet ab', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), rolle: 'mitglied', entwuerfe: [ENTWURF(1, 'Backup-Test')] });
  await anmelden(context);
  await page.goto('/einstellungen');
  await aufklappen(page, 'Meine Daten und Konto');
  const [datei] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Meine Daten herunterladen' }).click()]);
  expect(datei.suggestedFilename()).toMatch(/^linkedin-post-generator-meine-daten-\d{4}-\d{2}-\d{2}\.json$/);
  const inhalt = JSON.parse(await (await import('node:fs/promises')).readFile(await datei.path(), 'utf8'));
  expect(inhalt.konto.email).toBe('guy@flexunite.example');
  expect(inhalt.entwuerfe.map((e: { titel: string }) => e.titel)).toEqual(['Backup-Test']);

  await page.getByRole('button', { name: 'Konto löschen' }).click();
  await page.getByLabel('Zur Bestätigung LÖSCHEN eintippen').fill('ja');
  await page.getByRole('button', { name: 'Konto endgültig löschen' }).click();
  await expect(page.getByText('Schreib LÖSCHEN ins Feld')).toBeVisible();
  expect((await (await request.get(`${FAKE}/__zustand`)).json()).kontoGeloescht).toBe(false);
  await page.getByLabel('Zur Bestätigung LÖSCHEN eintippen').fill('LÖSCHEN');
  await page.getByRole('button', { name: 'Konto endgültig löschen' }).click();
  await expect(page.getByText('Dein Konto ist gelöscht.')).toBeVisible();
  expect((await (await request.get(`${FAKE}/__zustand`)).json()).kontoGeloescht).toBe(true);
});
