// Befunde der fünften Prüfung vom 28.12.2026
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { AUTOPILOT, IDEEN_LISTE, pruefungFuer } from '../pfade.js';

const profil = { was: 'IT-Infrastruktur', wen: 'Mittelstand', tabu: '' };
const idee = (id, mehr = {}) => ({ id, text: 'Idee ' + id, erstellt: '2026-12-0' + id.slice(-1), ...mehr });

// ---------- Nr. 1, 2 und 8: Ideen einzeln speichern ----------
test('jede Idee hat ihren eigenen Speicherplatz, geprüft nach Form und Kennung', () => {
  const pruefe = pruefungFuer(IDEEN_LISTE + '/i1');
  assert.ok(pruefe(idee('i1')));
  assert.ok(pruefe(idee('i1', { verwendet: '2026-12-28' })));
  assert.ok(!pruefe(idee('i2')), 'Kennung passt nicht zum Pfad');
  assert.ok(!pruefe({ ...idee('i1'), text: 5 }));
  assert.ok(!pruefe({ ...idee('i1'), text: 'x'.repeat(5000) }));
  assert.ok(!pruefe({ ...idee('i1'), mehr: 1 }));
  assert.equal(pruefungFuer(IDEEN_LISTE + '/../x'), null);
});

test('ideenStand: der Speicher gilt, nur noch nicht hochgeladene Ideen dieses Geräts kommen dazu', () => {
  const server = [idee('i1', { verwendet: '2026-12-28' }), idee('i3')];
  const lokal = [idee('i1'), idee('i2'), idee('i4')];
  assert.deepEqual(L.ideenStand(server, lokal, ['i4']).map((i) => i.id), ['i4', 'i3', 'i1']);
  assert.equal(L.ideenStand(server, lokal, []).find((i) => i.id === 'i1').verwendet, '2026-12-28');
  // Auf diesem Gerät als benutzt markiert, aber noch nicht hochgeladen: der lokale Stand zählt
  assert.equal(L.ideenStand([idee('i1')], [idee('i1', { verwendet: 'x' })], ['i1'])[0].verwendet, 'x');
  assert.deepEqual(L.ideenStand([{ kaputt: 1 }, null], [], []), []);
});

test('normIdeen lässt keine Idee mehr still weg', () => {
  assert.equal(L.normIdeen({ ideen: Array.from({ length: 300 }, (_, n) => ({ id: 'i' + n, text: 't', erstellt: 'x' })) }).length, 300);
});

test('ablageFehler: zu grosse Daten sind kein Verbindungsfehler', () => {
  assert.match(L.ablageFehler('server', { code: 'zu_gross' }, 'Rest.'), /zu gross/);
  assert.doesNotMatch(L.ablageFehler('server', { code: 'zu_gross' }, 'Rest.'), /nicht erreichbar/);
});

// ---------- Nr. 4 und 5: Autopilot ----------
test('themenAktuell: nur Themen, die diese Woche gesucht wurden', () => {
  const themen = [{ titel: 'A' }];
  assert.deepEqual(L.themenAktuell(themen, '2026-12-28', '2026-12-30'), themen);
  assert.deepEqual(L.themenAktuell(themen, '2026-12-27', '2026-12-30'), []);
  assert.deepEqual(L.themenAktuell(themen, '', '2026-12-30'), []);
  assert.deepEqual(L.themenAktuell(null, '2026-12-28', '2026-12-30'), []);
});

test('autopilotQuellen überspringt Themen, zu denen es schon einen Entwurf gibt', () => {
  const themen = [{ titel: 'Neue Lücke', quelle_url: 'https://a.example/1' }, { titel: 'Update', quelle_url: 'https://a.example/2' }, { titel: 'Drittes', quelle_url: null }];
  const entwuerfe = [{ titel: 'neue lücke', ausThema: true }, { titel: 'anders formuliert', quelle: { url: 'https://a.example/2' } }];
  assert.deepEqual(L.autopilotQuellen([], themen, 2, entwuerfe), [{ thema: themen[2] }]);
  assert.deepEqual(L.autopilotQuellen([], themen, 2), [{ thema: themen[0] }, { thema: themen[1] }]);
});

test('der Lauf einer Woche hat einen eigenen Speicherplatz', () => {
  const pruefe = pruefungFuer(AUTOPILOT + '/2026-12-28');
  assert.ok(pruefe({ woche: '2026-12-28', zeit: '2026-12-28T08:00:00Z' }));
  assert.ok(!pruefe({ woche: '2026-12-21', zeit: 'x' }));
  assert.equal(pruefungFuer(AUTOPILOT + '/morgen'), null);
});

// ---------- Nr. 6: Überarbeiten ----------
test('Überarbeiten behält bei «Anfragen gewinnen» Angebot und Kontaktweg', () => {
  const einstellungen = { kontaktweg: 'Kommentar-Stichwort', kontaktStichwort: 'CHECK' };
  const p = L.buildRefinePrompt({ text: 'x', wunsch: 'Kürzer', profil, einstellungen, angebot: 'Checkliste für die Migration' });
  assert.match(p, /Checkliste für die Migration/);
  assert.match(p, /«CHECK»/);
  assert.doesNotMatch(p, /nicht mit einem Verkaufsaufruf/);
  assert.match(L.buildRefinePrompt({ text: 'x', wunsch: 'Kürzer', profil, einstellungen }), /nicht mit einem Verkaufsaufruf/);
});

test('Überarbeiten bekommt die Stilvorlage', () => {
  assert.match(L.buildRefinePrompt({ text: 'x', wunsch: 'Natürlicher', profil, stil: 'MEINSTIL' }), /<stil>\nMEINSTIL\n<\/stil>/);
  assert.doesNotMatch(L.buildRefinePrompt({ text: 'x', wunsch: 'Natürlicher', profil }), /<stil>/);
});

// ---------- Nr. 7: lange Posts ----------
test('lange zweisprachige Posts gehen vollständig an Claude', () => {
  const text = 'x'.repeat(4400) + ' ENDE';
  for (const p of [L.buildRefinePrompt({ text, wunsch: 'Kürzer', profil }), L.buildHookPrompt({ text, profil }), L.buildCarouselPrompt({ text }), L.buildBoostPrompt({ post: text, profil }), L.buildReplyPrompt({ kommentar: 'x', post: text, profil })]) assert.ok(p.includes('ENDE'));
});

test('laenge zählt die Zeichen und warnt über der Grenze von LinkedIn', () => {
  assert.deepEqual(L.postLaenge('abc'), { zeichen: 3, zuLang: 0 });
  assert.deepEqual(L.postLaenge('x'.repeat(3000)), { zeichen: 3000, zuLang: 0 });
  assert.deepEqual(L.postLaenge('x'.repeat(3120)), { zeichen: 3120, zuLang: 120 });
});

test('bei zwei Sprachen nennt der Auftrag eine gemeinsame Obergrenze', () => {
  const basis = { stichworte: 'x', ton: 'Fachlich', laenge: 'Lang', branche: 'IT', profil };
  assert.match(L.buildPostPrompt({ ...basis, einstellungen: { sprache: 'Beides' } }), /zusammen höchstens 2800 Zeichen/);
  assert.doesNotMatch(L.buildPostPrompt({ ...basis, einstellungen: { sprache: 'Deutsch' } }), /2800/);
});

// ---------- Nr. 9: Datensicherung ----------
test('die Sicherung enthält die Ideen, alte Sicherungen ohne Ideen gehen weiter', () => {
  const s = L.baueSicherung({ profil, stil: '', einstellungen: {}, entwuerfe: [], ideen: [idee('i1')] }, 'x');
  assert.deepEqual(L.leseSicherung(JSON.stringify(s)).ideen, [idee('i1')]);
  delete s.ideen;
  assert.deepEqual(L.leseSicherung(JSON.stringify(s)).ideen, []);
});

// ---------- Nr. 10: gewählte Idee ----------
test('ideePasst: angepasste Stichworte gehören noch zur Idee, ein neuer Text nicht', () => {
  const i = 'Kunde hatte heute wieder das MFA-Problem nach dem Handywechsel';
  assert.equal(L.ideePasst(i, i), true);
  assert.equal(L.ideePasst(i, 'MFA-Problem nach Handywechsel, Kunde war ausgesperrt, 20 Minuten'), true);
  assert.equal(L.ideePasst(i, 'Backup am Freitag zurückgespielt'), false);
  assert.equal(L.ideePasst(i, ''), false);
  assert.equal(L.ideePasst('MFA', 'MFA nach Handywechsel'), true);
});

// ---------- Nr. 12: beschädigter Link ----------
test('linkedinPostId gibt bei beschädigten Links null zurück', () => {
  assert.equal(L.linkedinPostId('https://www.linkedin.com/posts/%E0%A4%A'), null);
});

// ---------- Nr. 13: falscher Alarm ----------
test('Versionsnummern und bekannte Kürzel gelten nicht als vertraulich', () => {
  for (const t of ['Update auf NetScaler 14.1.38.53 ist da', 'Von Version 14.1.4.42 auf 14.1.38.53', 'Firmware 13.1.55.29 eingespielt', 'KB-5031 behebt das', 'Prüfung AZ-104 bestanden', 'MS-900', 'SC-300', 'RFC-1918', 'AES-256', 'TCP-443', 'Zahl 999.1.1.1']) {
    assert.deepEqual(L.findeVertrauliches(t), [], t);
  }
});
test('echte Adressen und Tickets werden weiter erkannt', () => {
  for (const t of ['Server 10.0.0.1', 'NetScaler 10.1.2.3', 'Version 5 läuft auf 192.168.1.10', 'Der NetScaler antwortet unter 81.6.10.20', 'HELP-1234', 'AZ-10432', 'INC0012345']) {
    assert.equal(L.findeVertrauliches(t).length, 1, t);
  }
});
