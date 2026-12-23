// Tests für die sieben Funktionen vom 23.12.2026: Kollegen-Boost, Diktat, Ideen-Box, LinkedIn-Zahlen,
// Themen-Mix, eigenes Foto und Wochenstart-Autopilot
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as L from '../logic.js';
import { IDEEN, pruefungFuer } from '../pfade.js';

const profil = { was: 'IT-Infrastruktur', wen: 'Mittelstand', tabu: '' };

// ---------- Themen-Mix ----------
test('Post-Auftrag fragt nach der Säule, parseVariants liest sie', () => {
  const p = L.buildPostPrompt({ stichworte: 'Backup', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil });
  assert.match(p, /"saeule"/);
  for (const s of L.SAEULEN) assert.ok(p.includes(s), s);
  const v = { varianten: [1, 2, 3].map((i) => ({ titel: 't' + i, text: 'x' + i })), pruefen: [] };
  assert.equal(L.parseVariants({ ...v, saeule: 'Hinter den Kulissen' }).saeule, 'Hinter den Kulissen');
  assert.equal(L.parseVariants({ ...v, saeule: 'Unsinn' }).saeule, 'Fachwissen');
  assert.equal(L.parseVariants(v).saeule, 'Fachwissen');
});

test('saeuleVon: Posts mit Angebot sind immer «Angebot», alte Entwürfe ohne Säule zählen als Fachwissen', () => {
  assert.equal(L.saeuleVon({ angebot: 'Checkliste', saeule: 'Persönlich' }), 'Angebot');
  assert.equal(L.saeuleVon({ saeule: 'Persönlich' }), 'Persönlich');
  assert.equal(L.saeuleVon({}), 'Fachwissen');
});

test('themenMix zählt geplante und gepostete Posts und warnt bei drei Angeboten hintereinander', () => {
  const d = (id, tag, extra) => ({ id, geplant: tag, varianten: [{ text: 'x' }], ...extra });
  const mix = L.themenMix([
    d('a', '2026-12-01', { saeule: 'Fachwissen', gepostet: true }),
    d('b', '2026-12-08', { angebot: 'A' }),
    d('c', '2026-12-15', { angebot: 'B' }),
    d('d', '2026-12-22', { angebot: 'C' }),
    { id: 'e', varianten: [{ text: 'nur Entwurf' }], saeule: 'Persönlich' },
  ]);
  assert.equal(mix.gesamt, 4);
  assert.deepEqual(mix.anzahl, { Fachwissen: 1, 'Hinter den Kulissen': 0, Persönlich: 0, Angebot: 3 });
  assert.ok(mix.hinweise.some((h) => /drei Angebote hintereinander/i.test(h)));
  assert.ok(mix.hinweise.some((h) => /Hinter den Kulissen/.test(h)));
  assert.deepEqual(L.themenMix([]).hinweise, []);
});

test('themenMix warnt nicht bei wenigen Posts und ausgewogener Mischung', () => {
  const liste = L.SAEULEN.map((s, i) => ({ id: 'x' + i, geplant: '2026-12-0' + (i + 1), saeule: s, varianten: [{ text: 'x' }] }));
  assert.deepEqual(L.themenMix(liste).hinweise, []);
});

// ---------- Kollegen-Boost ----------
test('linkedinPostId erkennt die üblichen Formen von Post-Links', () => {
  assert.equal(L.linkedinPostId('https://www.linkedin.com/feed/update/urn:li:activity:7272727272727272727/'), '7272727272727272727');
  assert.equal(L.linkedinPostId('https://www.linkedin.com/posts/guy-k_backup-activity-7272727272727272727-AbCd?utm_source=share'), '7272727272727272727');
  assert.equal(L.linkedinPostId('https://www.linkedin.com/feed/update/urn:li:ugcPost:7111111111111111111'), '7111111111111111111');
  assert.equal(L.linkedinPostId('https://example.com/activity-7272727272727272727'), null);
  assert.equal(L.linkedinPostId('http://www.linkedin.com/feed/update/urn:li:activity:7272727272727272727'), null);
  assert.equal(L.linkedinPostId(''), null);
});

test('buildBoostPrompt verlangt ehrliche Kommentar-Ideen ohne erfundene Angaben', () => {
  const p = L.buildBoostPrompt({ post: 'Unser Backup lief.', profil, einstellungen: {} });
  assert.match(p, /Unser Backup lief/);
  assert.match(p, /erfinde/i);
  assert.match(p, /eigene/i);
  assert.match(p, /"ideen"/);
  assert.match(p, /nie Eszett/);
});

test('parseBoost liefert höchstens vier Ideen ohne Eszett', () => {
  assert.deepEqual(L.parseBoost({ ideen: ['Gross', ' ', 'b', 'c', 'd', 'e'] }), ['Gross', 'b', 'c', 'd']);
  assert.throws(() => L.parseBoost({}));
  assert.throws(() => L.parseBoost({ ideen: [' '] }));
});

test('boostNachricht und teamsTeilenUrl bauen die Nachricht für Teams', () => {
  const text = L.boostNachricht('https://www.linkedin.com/feed/update/urn:li:activity:1234567890123', ['Idee eins', 'Idee zwei']);
  assert.match(text, /linkedin\.com/);
  assert.match(text, /1\. Idee eins/);
  assert.match(text, /eigenen Worten/);
  const url = L.teamsTeilenUrl('https://www.linkedin.com/feed/update/urn:li:activity:1234567890123', text);
  assert.ok(url.startsWith('https://teams.microsoft.com/share?href='));
  const u = new URL(url);
  assert.equal(u.searchParams.get('href'), 'https://www.linkedin.com/feed/update/urn:li:activity:1234567890123');
  assert.equal(u.searchParams.get('msgText'), text);
  assert.ok(L.teamsTeilenUrl('https://www.linkedin.com/x', 'y'.repeat(5000)).length < 4000);
});

// ---------- Diktat ----------
test('mitDiktat hängt Gesprochenes mit Leerzeichen an und hält die Länge ein', () => {
  assert.equal(L.mitDiktat('', ' hallo welt '), 'hallo welt');
  assert.equal(L.mitDiktat('Backup', 'lief gut'), 'Backup lief gut');
  assert.equal(L.mitDiktat('Zeile\n', 'neu'), 'Zeile\nneu');
  assert.equal(L.mitDiktat('a', 'Strasse ß'), 'a Strasse ss');
  assert.equal(L.mitDiktat('x'.repeat(3999), 'abc').length, L.MAX_INPUT);
});

// ---------- Ideen-Box ----------
test('neueIdee und normIdeen halten die Ideen-Liste sauber', () => {
  const i = L.neueIdee('  Kunde hatte MFA-Problem ß ', '2026-12-23T10:00:00.000Z', 'i1');
  assert.deepEqual(i, { id: 'i1', text: 'Kunde hatte MFA-Problem ss', erstellt: '2026-12-23T10:00:00.000Z' });
  assert.equal(L.neueIdee('   ', 'x', 'i2'), null);
  assert.equal(L.neueIdee('y'.repeat(900), 'x', 'i3').text.length, L.IDEE_MAX);
  const liste = L.normIdeen({ ideen: [i, { id: 'i1', text: 'doppelt', erstellt: 'x' }, { id: 'kaputt' }, 'falsch', { id: 'i4', text: 'zwei', erstellt: '2026-12-22', verwendet: '2026-12-23' }] });
  assert.deepEqual(liste.map((x) => x.id), ['i1', 'i4']);
  assert.equal(liste[1].verwendet, '2026-12-23');
  assert.deepEqual(L.normIdeen(null), []);
  assert.equal(L.normIdeen({ ideen: Array.from({ length: 300 }, (_, n) => ({ id: 'i' + n, text: 't', erstellt: 'x' })) }).length, L.IDEEN_ANZAHL);
});

test('offeneIdeen: noch nicht verwendete zuerst, älteste zuerst', () => {
  const ideen = [
    { id: 'a', text: 'neu', erstellt: '2026-12-22' },
    { id: 'b', text: 'alt', erstellt: '2026-12-01' },
    { id: 'c', text: 'weg', erstellt: '2026-11-01', verwendet: '2026-12-02' },
  ];
  assert.deepEqual(L.offeneIdeen(ideen).map((x) => x.id), ['b', 'a']);
});

test('Ideen lassen sich am Pfad IDEEN speichern, sonst nichts', () => {
  const pruefe = pruefungFuer(IDEEN);
  assert.ok(pruefe({ ideen: [{ id: 'i1', text: 'x', erstellt: 'y' }] }));
  assert.ok(pruefe({ ideen: [] }));
  assert.ok(!pruefe({ ideen: [{ id: 'i1', text: 5 }] }));
  assert.ok(!pruefe({ ideen: 'x' }));
  assert.ok(!pruefe({ ideen: [], mehr: 1 }));
  assert.ok(!pruefe({ ideen: Array.from({ length: L.IDEEN_ANZAHL + 1 }, (_, n) => ({ id: 'i' + n, text: 't', erstellt: 'x' })) }));
});

// ---------- LinkedIn-Zahlen einlesen ----------
// Kleine xlsx-Datei wie aus dem Export von LinkedIn: Arbeitsmappe mit geteilten Texten, gepackt mit Deflate
function zip(dateien) {
  const lokal = []; const zentral = []; let pos = 0;
  for (const [name, inhalt] of Object.entries(dateien)) {
    const roh = Buffer.from(inhalt, 'utf8'); const gepackt = deflateRawSync(roh); const n = Buffer.from(name, 'utf8');
    const kopf = Buffer.alloc(30); kopf.writeUInt32LE(0x04034b50, 0); kopf.writeUInt16LE(20, 4); kopf.writeUInt16LE(8, 8);
    kopf.writeUInt32LE(gepackt.length, 18); kopf.writeUInt32LE(roh.length, 22); kopf.writeUInt16LE(n.length, 26);
    const z = Buffer.alloc(46); z.writeUInt32LE(0x02014b50, 0); z.writeUInt16LE(20, 6); z.writeUInt16LE(8, 10);
    z.writeUInt32LE(gepackt.length, 20); z.writeUInt32LE(roh.length, 24); z.writeUInt16LE(n.length, 28); z.writeUInt32LE(pos, 42);
    lokal.push(kopf, n, gepackt); zentral.push(z, n); pos += 30 + n.length + gepackt.length;
  }
  const zl = Buffer.concat(zentral); const ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50, 0); ende.writeUInt16LE(zentral.length / 2, 8); ende.writeUInt16LE(zentral.length / 2, 10);
  ende.writeUInt32LE(zl.length, 12); ende.writeUInt32LE(pos, 16);
  return new Uint8Array(Buffer.concat([...lokal, zl, ende]));
}
const URL1 = 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000001';
const URL2 = 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000002';
function exportXlsx() {
  const texte = ['Maximum 50 posts', 'Post URL', 'Post publish date', 'Engagements', 'Impressions', URL1, URL2, '12/16/2026'];
  const sst = '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + texte.map((t) => `<si><t>${t.replace(/&/g, '&amp;')}</t></si>`).join('') + '</sst>';
  const s = (r, i) => `<c r="${r}" t="s"><v>${i}</v></c>`; const n = (r, v) => `<c r="${r}"><v>${v}</v></c>`;
  const blatt = '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
    + `<row r="1">${s('A1', 0)}</row>`
    + `<row r="3">${s('A3', 1)}${s('B3', 2)}${s('C3', 3)}${s('E3', 1)}${s('F3', 2)}${s('G3', 4)}</row>`
    + `<row r="4">${s('A4', 5)}${s('B4', 7)}${n('C4', 42)}${s('E4', 6)}${s('F4', 7)}${n('G4', 900)}</row>`
    + `<row r="5">${s('A5', 6)}${n('B5', 46372)}${n('C5', 7)}${s('E5', 5)}${s('F5', 7)}${n('G5', 3100)}</row>`
    + '</sheetData></worksheet>';
  const mappe = '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="TOP POSTS" sheetId="1" r:id="rId1"/></sheets></workbook>';
  const rels = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
  return zip({ 'xl/workbook.xml': mappe, 'xl/_rels/workbook.xml.rels': rels, 'xl/sharedStrings.xml': sst, 'xl/worksheets/sheet1.xml': blatt });
}

test('leseXlsx liest Blätter mit geteilten Texten und Zahlen', async () => {
  const blaetter = await L.leseXlsx(exportXlsx());
  assert.equal(blaetter.length, 1);
  assert.equal(blaetter[0].name, 'TOP POSTS');
  assert.deepEqual(blaetter[0].zeilen[2], ['Post URL', 'Post publish date', 'Engagements', '', 'Post URL', 'Post publish date', 'Impressions']);
  assert.equal(blaetter[0].zeilen[3][2], '42');
  await assert.rejects(() => L.leseXlsx(new Uint8Array([1, 2, 3])));
});

test('leseCsv versteht Komma, Semikolon und Anführungszeichen', () => {
  assert.deepEqual(L.leseCsv('a,b\n"x, y",2\r\n'), [['a', 'b'], ['x, y', '2']]);
  assert.deepEqual(L.leseCsv('Beitrags-URL;Impressionen\n"https://a";"1\'200"'), [['Beitrags-URL', 'Impressionen'], ['https://a', "1'200"]]);
  assert.deepEqual(L.leseCsv('"a ""b"""'), [['a "b"']]);
});

test('linkedinZahlen führt Interaktionen und Impressionen je Post zusammen, auch mit deutschen Spalten', async () => {
  const zahlen = L.linkedinZahlen((await L.leseXlsx(exportXlsx())).map((b) => b.zeilen));
  assert.deepEqual(zahlen, [
    { id: '7270000000000000001', url: URL1, datum: '2026-12-16', interaktionen: 42, impressionen: 3100 },
    { id: '7270000000000000002', url: URL2, datum: '2026-12-16', interaktionen: 7, impressionen: 900 },
  ]);
  const de = L.linkedinZahlen([[['Beitrags-URL', 'Veröffentlichungsdatum', 'Impressionen', 'Interaktionen'], [URL1, '16.12.2026', "3'100", '1.042']]]);
  assert.deepEqual(de, [{ id: '7270000000000000001', url: URL1, datum: '2026-12-16', interaktionen: 1042, impressionen: 3100 }]);
  assert.deepEqual(L.linkedinZahlen([[['nichts', 'brauchbares']]]), []);
});

test('zahlenZuordnen: erst über den Link, sonst über den einzigen geposteten Entwurf am selben Tag', () => {
  const entwuerfe = [
    { id: 'a', linkedinUrl: URL1, gepostet: true, varianten: [{ text: 'x' }], ergebnis: { variante: 1, reaktionen: 5, kommentare: 2, aufrufe: 0 } },
    { id: 'b', geplant: '2026-12-17', gepostet: true, varianten: [{ text: 'y' }] },
    { id: 'c', geplant: '2026-12-18', varianten: [{ text: 'z' }] },
    { id: 'd', geplant: '2026-12-19', gepostet: true, varianten: [{ text: 'z' }] },
    { id: 'e', geplant: '2026-12-19', gepostet: true, varianten: [{ text: 'z' }] },
  ];
  const zahlen = [
    { id: '7270000000000000001', url: URL1, datum: '2026-12-16', interaktionen: 42, impressionen: 3100 },
    { id: '7270000000000000002', url: URL2, datum: '2026-12-17', interaktionen: 7, impressionen: 900 },
    { id: '7270000000000000003', url: 'u3', datum: '2026-12-18', interaktionen: 1, impressionen: 10 },
    { id: '7270000000000000004', url: 'u4', datum: '2026-12-19', interaktionen: 1, impressionen: 10 },
  ];
  const r = L.zahlenZuordnen(entwuerfe, zahlen);
  assert.deepEqual(r.zugeordnet.map((z) => z.id), ['a', 'b']);
  assert.deepEqual(r.zugeordnet[0].ergebnis, { variante: 1, reaktionen: 5, kommentare: 2, aufrufe: 3100, interaktionen: 42 });
  assert.deepEqual(r.zugeordnet[1].ergebnis, { variante: 0, reaktionen: 0, kommentare: 0, aufrufe: 900, interaktionen: 7 });
  assert.equal(r.zugeordnet[1].linkedinUrl, URL2);
  assert.equal(r.offen, 2);
});

test('wirkung nimmt die Interaktionen, wenn sie mehr sagen als Reaktionen und Kommentare', () => {
  assert.equal(L.wirkung({ reaktionen: 2, kommentare: 1 }), 5);
  assert.equal(L.wirkung({ reaktionen: 2, kommentare: 1, interaktionen: 40 }), 40);
  assert.equal(L.wirkung({ reaktionen: 20, kommentare: 10, interaktionen: 40 }), 50);
});

// ---------- Eigenes Foto ----------
test('fotoAusschnitt schneidet das Foto quadratisch aus der Mitte', () => {
  assert.deepEqual(L.fotoAusschnitt(4000, 3000), { sx: 500, sy: 0, sw: 3000, sh: 3000 });
  assert.deepEqual(L.fotoAusschnitt(1000, 2000), { sx: 0, sy: 500, sw: 1000, sh: 1000 });
  assert.deepEqual(L.fotoAusschnitt(800, 800), { sx: 0, sy: 0, sw: 800, sh: 800 });
  assert.equal(L.fotoAusschnitt(0, 10), null);
});

// ---------- Wochenstart-Autopilot ----------
test('wochenStart liefert den Montag der Woche', () => {
  assert.equal(L.wochenStart('2026-12-23'), '2026-12-21');
  assert.equal(L.wochenStart('2026-12-21'), '2026-12-21');
  assert.equal(L.wochenStart('2026-12-27'), '2026-12-21');
});

test('autopilotFaellig nur, wenn eingeschaltet und diese Woche noch kein Autopilot-Entwurf da ist', () => {
  assert.equal(L.autopilotFaellig({ autopilot: 'an' }, [], '2026-12-23'), true);
  assert.equal(L.autopilotFaellig({ autopilot: 'an' }, [{ id: 'a', autopilot: '2026-12-21' }], '2026-12-23'), false);
  assert.equal(L.autopilotFaellig({ autopilot: 'an' }, [{ id: 'a', autopilot: '2026-12-14' }], '2026-12-23'), true);
  assert.equal(L.autopilotFaellig({ autopilot: 'aus' }, [], '2026-12-23'), false);
  assert.equal(L.normEinstellungen({}).autopilot, 'aus');
  assert.equal(L.normEinstellungen({ autopilot: 'an' }).autopilot, 'an');
});

test('autopilotQuellen nimmt zuerst offene Ideen, dann aktuelle Themen', () => {
  const ideen = [{ id: 'a', text: 'Idee A', erstellt: '2026-12-01' }, { id: 'b', text: 'Idee B', erstellt: '2026-12-02', verwendet: 'x' }];
  const themen = [{ titel: 'T1' }, { titel: 'T2' }];
  assert.deepEqual(L.autopilotQuellen(ideen, themen, 2), [{ idee: ideen[0] }, { thema: themen[0] }]);
  assert.deepEqual(L.autopilotQuellen([], [], 2), []);
});

test('baueWochenIcs legt eine Erinnerung jeden Montag um 8 Uhr an', () => {
  const ics = L.baueWochenIcs('2026-12-23', '2026-12-23T10:00:00.000Z');
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO/);
  assert.match(ics, /DTSTART:20261228T080000/);
  assert.match(ics, /SUMMARY:LinkedIn-Woche planen/);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});
