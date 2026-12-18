import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

const profil = { was: 'IT-Infrastruktur', wen: 'Mittelstand', tabu: 'disruptiv' };

test('clip kürzt auf 4000 Zeichen und trimmt', () => {
  assert.equal(L.clip('  a  '), 'a');
  assert.equal(L.clip('x'.repeat(5000)).length, 4000);
  assert.equal(L.clip(null), '');
});

test('safeUrl lässt nur https durch', () => {
  assert.equal(L.safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(L.safeUrl('http://example.com'), null);
  assert.equal(L.safeUrl('javascript:alert(1)'), null);
  assert.equal(L.safeUrl(undefined), null);
});

test('buildQuestionsPrompt enthält Stichworte, Ton, Branche, Profil und JSON-Format', () => {
  const p = L.buildQuestionsPrompt({ stichworte: 'Citrix-Migration', ton: 'Lustig', branche: 'IT und Infrastruktur', profil });
  for (const s of ['Citrix-Migration', 'Lustig', 'IT und Infrastruktur', 'Mittelstand', '"fragen"']) assert.ok(p.includes(s), s);
});

test('parseQuestions liefert genau drei Fragen', () => {
  assert.deepEqual(L.parseQuestions({ fragen: ['a?', ' b? ', 'c?', 'd?'] }), ['a?', 'b?', 'c?']);
  assert.throws(() => L.parseQuestions({ fragen: ['a?'] }));
  assert.throws(() => L.parseQuestions('quatsch'));
  assert.throws(() => L.parseQuestions({ fragen: ['a', 5, 'c'] }));
});

test('buildPostPrompt enthält Antworten, Ehrlichkeitsregel, Tabu und Stil', () => {
  const p = L.buildPostPrompt({ stichworte: 'Citrix', ton: 'Fachlich', laenge: 'Kurz', branche: 'IT', profil, stil: 'MEINSTIL',
    antworten: [{ frage: 'Was war los?', antwort: '400 Benutzer' }] });
  for (const s of ['400 Benutzer', 'Was war los?', 'disruptiv', 'MEINSTIL', 'Erfinde keine', '"varianten"', '"pruefen"', 'Fachlich']) assert.ok(p.includes(s), s);
});

test('buildPostPrompt mit Thema nennt Thema, Quelle und Meinung', () => {
  const p = L.buildPostPrompt({ ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil, stil: '',
    thema: { titel: 'Patchday', warum: 'wichtig', quelle_titel: 'Heise', quelle_url: 'https://heise.de/x' }, meinung: 'Erst testen' });
  for (const s of ['Patchday', 'https://heise.de/x', 'Erst testen']) assert.ok(p.includes(s), s);
});

test('Längen ergeben unterschiedliche Vorgaben', () => {
  const mk = (laenge) => L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge, branche: 'IT', profil, stil: '', antworten: [] });
  assert.notEqual(mk('Kurz'), mk('Lang'));
});

test('parseVariants prüft drei Varianten und Prüfliste', () => {
  const ok = { varianten: [{ titel: 'A', text: 'eins' }, { titel: 'B', text: 'zwei' }, { titel: 'C', text: 'drei' }], pruefen: ['Zahl 400', 7] };
  const r = L.parseVariants(ok);
  assert.equal(r.varianten.length, 3);
  assert.equal(r.varianten[1].text, 'zwei');
  assert.deepEqual(r.pruefen, ['Zahl 400']);
  assert.throws(() => L.parseVariants({ varianten: [{ titel: 'A', text: 'eins' }] }));
  assert.throws(() => L.parseVariants({ varianten: [{ titel: 'A', text: '' }, { titel: 'B', text: 'x' }, { titel: 'C', text: 'y' }] }));
  assert.throws(() => L.parseVariants(null));
  assert.deepEqual(L.parseVariants({ varianten: ok.varianten }).pruefen, []);
});

test('parseTopics behält gültige Themen und entfernt unsichere Links', () => {
  const r = L.parseTopics({ themen: [
    { rubrik: 'Sicherheit', titel: 'Patchday', warum: 'w', quelle_titel: 'Heise', quelle_url: 'https://heise.de/a' },
    { rubrik: 'KI', titel: 'Agenten', warum: 'w', quelle_titel: 'Blog', quelle_url: 'javascript:1' },
    { rubrik: 'X', titel: '' }, 'kaputt'
  ] });
  assert.equal(r.length, 2);
  assert.equal(r[0].quelle_url, 'https://heise.de/a');
  assert.equal(r[1].quelle_url, null);
  assert.throws(() => L.parseTopics({ themen: [] }));
  assert.throws(() => L.parseTopics(undefined));
});

test('buildTopicsPrompt nennt Branche und Datum', () => {
  const p = L.buildTopicsPrompt({ branche: 'IT und Infrastruktur', heute: '2026-12-18' });
  for (const s of ['IT und Infrastruktur', '2026-12-18', '"themen"', 'quelle_url']) assert.ok(p.includes(s), s);
});

test('buildRefinePrompt enthält Text, Wunsch und Ehrlichkeitsregel', () => {
  const p = L.buildRefinePrompt({ text: 'ALTERTEXT', wunsch: 'Kürzer', profil });
  for (const s of ['ALTERTEXT', 'Kürzer', 'Erfinde keine', 'disruptiv']) assert.ok(p.includes(s), s);
});

test('extractJson findet JSON in umgebendem Text', () => {
  assert.deepEqual(L.extractJson('Hier:\n```json\n{"a": 1}\n```'), { a: 1 });
  assert.throws(() => L.extractJson('kein json'));
  assert.throws(() => L.extractJson('{kaputt}'));
});

test('ohneEszett ersetzt Eszett überall durch ss', () => {
  assert.equal(L.ohneEszett('hei\u00dft gro\u00df, STRA\u1e9eE'), 'heisst gross, STRASSE');
  assert.deepEqual(L.ohneEszett({ a: ['Stra\u00dfe', 3], b: { c: 'Ma\u00df' }, d: null }), { a: ['Strasse', 3], b: { c: 'Mass' }, d: null });
});

test('Aufträge an die KI enthalten kein Eszett und verlangen Schweizer Rechtschreibung', () => {
  const p = L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: '', antworten: [] });
  assert.ok(p.includes('Schweizer Rechtschreibung'));
  for (const q of [p, L.buildQuestionsPrompt({ stichworte: 'x', ton: 'Lustig', branche: 'IT', profil: {} }), L.buildTopicsPrompt({ branche: 'IT', heute: '2026-12-18' }), L.buildRefinePrompt({ text: 'x', wunsch: 'Kürzer', profil: {} })]) assert.ok(!q.includes('\u00df'));
});

test('parseVariants liefert eine Bildzeile, notfalls den ersten Satz', () => {
  const r = L.parseVariants({ varianten: [
    { titel: 'A', text: 'Erster Satz. Zweiter Satz.', bildzeile: ' Proben rettet den Montag ' },
    { titel: 'B', text: 'Nur ein Satz hier! Und mehr.' },
    { titel: 'C', text: 'x'.repeat(300) },
  ] });
  assert.equal(r.varianten[0].bildzeile, 'Proben rettet den Montag');
  assert.equal(r.varianten[1].bildzeile, 'Nur ein Satz hier!');
  assert.equal(r.varianten[2].bildzeile.length, L.BILDZEILE_MAX);
  assert.ok(r.varianten[2].bildzeile.endsWith('…'));
});

test('buildPostPrompt verlangt eine Bildzeile', () => {
  const p = L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: '', antworten: [] });
  assert.ok(p.includes('"bildzeile"'));
  assert.ok(p.includes('höchstens 60 Zeichen'));
});

test('wrapText bricht nach Breite um', () => {
  const m = (s) => s.length;
  assert.deepEqual(L.wrapText('eins zwei drei vier', 9, m), ['eins zwei', 'drei vier']);
  assert.deepEqual(L.wrapText('Donaudampfschiff ab', 5, m), ['Donaudampfschiff', 'ab']);
  assert.deepEqual(L.wrapText('   ', 5, m), []);
  assert.deepEqual(L.wrapText(null, 5, m), []);
});

test('Gründlichkeit: Standard ist Hoch, Unbekanntes fällt darauf zurück', () => {
  assert.deepEqual(L.GRUENDLICHKEIT, ['Hoch', 'Mittel', 'Niedrig']);
  assert.deepEqual(L.GRUENDLICHKEIT.map(L.modelTierFuer), ['complex', 'default', 'quick']);
  for (const x of [undefined, null, '', 'hoch', 'constructor', 5]) assert.equal(L.modelTierFuer(x), 'complex', String(x));
});

test('speicherHinweis sagt, wo Profil und Entwürfe liegen', () => {
  assert.equal(L.speicherHinweis('onedrive'), 'Schlüssel, Profil und Entwürfe liegen in deinem OneDrive. Nur du siehst sie.');
  assert.equal(L.speicherHinweis('server'), 'Profil und Entwürfe liegen auf dem Server, auf allen Geräten gleich.');
  assert.equal(L.speicherHinweis('claude'), 'Profil und Entwürfe werden in Claude gespeichert.');
  assert.equal(L.speicherHinweis('browser'), 'Profil und Entwürfe werden in diesem Browser gespeichert.');
  assert.equal(L.speicherHinweis('unbekannt'), L.speicherHinweis('browser'));
});

test('ablageFehler nennt OneDrive oder den Server und reicht die Freigabe-Meldung durch', () => {
  assert.equal(L.ablageFehler('server', null, 'Der Entwurf ist noch nicht gelöscht.'), 'Der Server ist nicht erreichbar. Der Entwurf ist noch nicht gelöscht.');
  assert.equal(L.ablageFehler('onedrive', { code: 'keine_verbindung' }, 'Der Entwurf ist noch nicht gelöscht.'), 'OneDrive ist nicht erreichbar. Der Entwurf ist noch nicht gelöscht.');
  const freigabe = { code: 'keine_freigabe', message: 'Die Verwaltung muss … bestätigen.' };
  assert.equal(L.ablageFehler('onedrive', freigabe, 'egal'), 'Die Verwaltung muss … bestätigen.');
});
