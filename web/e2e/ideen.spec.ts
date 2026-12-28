// Oberflächentests für die Funktionen vom 23.12.2026: Ideen-Box, Kollegen-Boost, Foto, Zahlen von LinkedIn,
// Themen-Mix und Wochenstart-Autopilot
import { expect, test, type BrowserContext, type APIRequestContext } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verschluesseln } from '../lib/crypto/keybox';
import { TEST_SECRET } from '../playwright.config';

const FAKE = 'http://localhost:54399';
const FIRMA = '22222222-2222-4222-8222-222222222222';
const mitSchluessel = () => ({ chiffre: verschluesseln('sk-ant-api03-test-schluessel-wxyz', TEST_SECRET, FIRMA) });
const zustand = (request: APIRequestContext, neu: Record<string, unknown>) => request.post(`${FAKE}/__zustand`, { data: neu });
const lies = async (request: APIRequestContext) => (await request.get(`${FAKE}/__zustand`)).json();

async function anmelden(context: BrowserContext) {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const id = '11111111-1111-4111-8111-111111111111';
  const sitzung = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated' })}.sig`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id, email: 'guy@flexunite.example', aud: 'authenticated', role: 'authenticated' } };
  await context.addCookies([{ name: 'sb-localhost-auth-token', value: 'base64-' + b64(sitzung), domain: 'localhost', path: '/' }]);
}
const ENTWURF = (nr: number, titel: string, mehr: Record<string, unknown> = {}) => ({
  id: `33333333-3333-4333-8333-${String(nr).padStart(12, '0')}`, titel, erstellt: `2026-12-1${nr}T10:00:00Z`,
  varianten: [{ titel: 'A', text: titel + '. Text.', bildzeile: titel }, { titel: 'B', text: 'b', bildzeile: 'b' }, { titel: 'C', text: 'c', bildzeile: 'c' }], ...mehr,
});

test('Ideen-Box: Idee festhalten, daraus einen Post machen, danach gilt sie als verwendet', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/ideen');
  await page.getByLabel('Neue Idee').fill('Kunde hatte heute wieder das MFA-Problem nach dem Handywechsel');
  await page.getByRole('button', { name: 'Festhalten' }).click();
  await expect(page.getByText('Idee festgehalten.')).toBeVisible();
  await page.getByRole('link', { name: 'Daraus einen Post machen' }).click();
  await expect(page.getByLabel('Deine Stichworte')).toHaveValue('Kunde hatte heute wieder das MFA-Problem nach dem Handywechsel');
  await expect(page.getByRole('heading', { name: 'Aus deiner Ideen-Box' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Post in drei Varianten' })).toBeVisible();
  await expect.poll(async () => (await lies(request)).ideen[0].verwendet).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await page.goto('/ideen');
  await expect(page.getByText('Noch keine offenen Ideen.')).toBeVisible();
  await expect(page.getByText('Schon verwendet')).toBeVisible();
});

test('Kollegen-Boost: Link eintragen, Ideen holen, In Teams teilen führt zu Teams mit der Nachricht', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), entwuerfe: [ENTWURF(1, 'Backup zurückgespielt')] });
  await anmelden(context);
  await page.goto('/entwuerfe/33333333-3333-4333-8333-000000000001');
  await page.getByLabel('Link zum Post auf LinkedIn').fill('https://example.com/kein-post');
  await page.getByLabel('Link zum Post auf LinkedIn').blur();
  await expect(page.getByText('Das ist kein Link zu einem LinkedIn-Post.')).toBeVisible();
  const link = 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000001/';
  await page.getByLabel('Link zum Post auf LinkedIn').fill(link);
  await page.getByLabel('Link zum Post auf LinkedIn').blur();
  await expect(page.getByText('Link gespeichert, der Entwurf gilt als gepostet.')).toBeVisible();
  await page.getByRole('button', { name: 'Ideen für Kommentare' }).click();
  await expect(page.getByText('Wie habt ihr die Benutzer vorgewarnt?')).toBeVisible();
  const href = await page.getByRole('link', { name: 'In Teams teilen' }).getAttribute('href');
  const u = new URL(href!);
  expect(u.origin + u.pathname).toBe('https://teams.microsoft.com/share');
  expect(u.searchParams.get('href')).toBe(link);
  expect(u.searchParams.get('msgText')).toContain('1. Wie habt ihr die Benutzer vorgewarnt?');
  const e = (await lies(request)).entwurfListe[0];
  expect(e).toMatchObject({ linkedin_url: link, gepostet: true });
  expect(e.boost).toHaveLength(4);
});

test('Eigenes Foto: das Bild zum Post nimmt es als Hintergrund', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), entwuerfe: [ENTWURF(1, 'Serverraum aufgeräumt')] });
  await anmelden(context);
  await page.goto('/entwuerfe/33333333-3333-4333-8333-000000000001');
  const mitte = () => page.locator('canvas#bild').evaluate((c: HTMLCanvasElement) => Array.from(c.getContext('2d')!.getImageData(600, 1000, 1, 1).data).slice(0, 3));
  await expect.poll(mitte).toEqual(expect.any(Array));
  const vorher = await mitte();
  // Ein rotes Foto als PNG, im Browser erzeugt
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d')!; x.fillStyle = '#ff0000'; x.fillRect(0, 0, 400, 300); return c.toDataURL('image/png').split(',')[1]; });
  const datei = join(tmpdir(), 'foto-test.png'); writeFileSync(datei, Buffer.from(png, 'base64'));
  await page.locator('input[type=file][accept="image/*"]').setInputFiles(datei);
  await expect(page.getByText('Foto gesetzt.')).toBeVisible();
  await expect.poll(async () => (await mitte())[0]).toBeGreaterThan(vorher[0] + 20);
  await expect(page.getByRole('button', { name: 'Foto entfernen' })).toBeVisible();
});

test('Zahlen von LinkedIn: der Export ordnet über Link und Tag zu, die Lernkarte zeigt die Interaktionen', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), entwuerfe: [
    ENTWURF(1, 'Backup zurückgespielt', { gepostet: true, linkedin_url: 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000001' }),
    ENTWURF(2, 'Profile aufgeräumt', { gepostet: true, geplant: '2026-12-15' }),
  ] });
  await anmelden(context);
  await page.goto('/entwuerfe');
  const csv = join(tmpdir(), 'linkedin-export.csv');
  writeFileSync(csv, 'Post URL,Post publish date,Engagements,Impressions\n'
    + 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000001,12/10/2026,48,2400\n'
    + 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000002,12/15/2026,19,1500\n'
    + 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000003,12/01/2026,3,200\n');
  await page.locator('input[type=file][accept=".xlsx,.csv"]').setInputFiles(csv);
  await expect(page.getByText('2 Posts haben jetzt Zahlen von LinkedIn. 1 aus der Datei ohne passenden Entwurf')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Die App lernt aus 2 Posts' })).toBeVisible();
  await expect(page.getByText('48 Interaktionen, 2400 Aufrufe').first()).toBeVisible();
});

test('Themen-Mix im Kalender warnt bei drei Angeboten hintereinander', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), entwuerfe: [
    ENTWURF(1, 'Fachpost', { gepostet: true, geplant: '2026-12-01', saeule: 'Fachwissen' }),
    ENTWURF(2, 'Angebot eins', { gepostet: true, geplant: '2026-12-08', angebot: 'Checkliste' }),
    ENTWURF(3, 'Angebot zwei', { geplant: '2027-01-05', angebot: 'Checkliste' }),
    ENTWURF(4, 'Angebot drei', { geplant: '2027-01-06', angebot: 'Kurz-Check' }),
  ] });
  await anmelden(context);
  await page.goto('/kalender');
  await expect(page.getByRole('heading', { name: 'Themen-Mix' })).toBeVisible();
  await expect(page.getByText(/Drei Angebote hintereinander/)).toBeVisible();
  await expect(page.getByRole('img', { name: '3 Posts' })).toBeVisible();
});

test('Wochenstart-Autopilot: beim ersten Öffnen der Woche zwei Entwürfe aus der Ideen-Box, danach nicht mehr', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), einstellungen: { autopilot: 'an' }, ideen: [{ text: 'MFA nach Handywechsel' }, { text: 'Updates nie am Freitag' }] });
  await anmelden(context);
  await page.goto('/');
  await expect(page.getByText(/Wochenstart: 2 Entwürfe liegen bereit, eingeplant am/)).toBeVisible();
  await expect(page.getByRole('link', { name: /MFA nach Handywechsel/ })).toBeVisible();
  const z = await lies(request);
  expect(z.entwuerfe).toBe(2);
  expect(z.ideen.every((i: { verwendet: string | null }) => !!i.verwendet)).toBe(true);
  expect(z.entwurfListe.every((e: { autopilot: string | null; geplant: string | null }) => !!e.autopilot && !!e.geplant)).toBe(true);
  const aufrufe = z.kiAufrufe;
  await page.reload();
  await expect(page.getByText('Für diese Woche liegen bereit:')).toBeVisible();
  expect((await lies(request)).kiAufrufe).toBe(aufrufe);
  // Auch wer beide Entwürfe löscht, bekommt sie nicht ungefragt noch einmal
  for (const e of z.entwurfListe) await request.delete(`${FAKE}/rest/v1/entwuerfe?id=eq.${e.id}`);
  await Promise.all([page.waitForResponse('**/api/ai/wochenstart'), page.reload()]);
  await expect(page.getByRole('button', { name: 'Zwei Entwürfe vorbereiten' })).toBeEnabled();
  expect((await lies(request)).kiAufrufe).toBe(aufrufe);
});

test('auch die neueste von vielen Ideen öffnet sich, und ein ganz anderer Text verbraucht sie nicht', async ({ page, context, request }) => {
  const ideen = Array.from({ length: 25 }, (_, n) => ({ text: `Idee Nummer ${n + 1}`, erstellt: `2026-12-${String(n + 1).padStart(2, '0')}T10:00:00Z` }));
  await zustand(request, { ...mitSchluessel(), ideen });
  await anmelden(context);
  await page.goto('/?idee=66666666-6666-4666-8666-000000000025');
  await expect(page.getByLabel('Deine Stichworte')).toHaveValue('Idee Nummer 25');
  await page.getByLabel('Deine Stichworte').fill('Backup am Freitag zurückgespielt');
  await page.getByRole('button', { name: 'Weiter zu den Rückfragen' }).click();
  await page.getByRole('button', { name: 'Drei Varianten schreiben' }).click();
  await expect(page.getByRole('heading', { name: 'Dein Post in drei Varianten' })).toBeVisible();
  await expect(page.getByText(/^\d+ von 3000 Zeichen$/)).toBeVisible();
  expect((await lies(request)).ideen.every((i: { verwendet: string | null }) => !i.verwendet)).toBe(true);
});

test('ein zu langer Post warnt vor der Grenze von LinkedIn', async ({ page, context, request }) => {
  await zustand(request, { ...mitSchluessel(), entwuerfe: [{ ...ENTWURF(1, 'Lang'), varianten: ['A', 'B', 'C'].map((titel) => ({ titel, text: 'x'.repeat(3100), bildzeile: 'x' })) }] });
  await anmelden(context);
  await page.goto('/entwuerfe/33333333-3333-4333-8333-000000000001');
  await expect(page.getByText('Dieser Post ist 100 Zeichen zu lang.')).toBeVisible();
});

test('Wochenstart in den Einstellungen: Verwalter schaltet ein, Montags-Erinnerung als Kalenderdatei', async ({ page, context, request }) => {
  await zustand(request, mitSchluessel());
  await anmelden(context);
  await page.goto('/einstellungen');
  await page.locator('summary').filter({ hasText: 'Schreibvorgaben' }).click();
  await page.getByRole('button', { name: 'Jede Woche automatisch' }).click();
  await page.getByRole('button', { name: 'Einstellungen speichern' }).click();
  await expect.poll(async () => (await lies(request)).einstellungen.autopilot).toBe('an');
  const [ics] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Montags-Erinnerung für Outlook' }).click()]);
  expect(ics.suggestedFilename()).toBe('linkedin-wochenstart.ics');
});
