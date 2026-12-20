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

// ---------- Einstellungen ----------
test('normEinstellungen füllt Vorgaben und verwirft Unbekanntes und Kaputtes', () => {
  assert.deepEqual(L.normEinstellungen(null), L.VORGABE_EINSTELLUNGEN);
  const e = L.normEinstellungen({ ton: 'Lustig', emojis: 'quatsch', hashtagZahl: 99, hashtagsFest: 5, signatur: '  Mehr auf flexunite.ch  ', fremd: 1 });
  assert.equal(e.ton, 'Lustig');
  assert.equal(e.emojis, L.VORGABE_EINSTELLUNGEN.emojis);
  assert.equal(e.hashtagZahl, 5);
  assert.equal(e.hashtagsFest, '');
  assert.equal(e.signatur, 'Mehr auf flexunite.ch');
  assert.ok(!('fremd' in e));
  assert.equal(L.normEinstellungen({ hashtagZahl: '2' }).hashtagZahl, 2);
  assert.equal(L.normEinstellungen({ hashtagZahl: -3 }).hashtagZahl, 0);
  assert.equal(L.normEinstellungen({ signatur: 'Stra\u00dfe' }).signatur, 'Strasse');
});

test('hashtagListe macht aus freiem Text saubere Hashtags ohne Doppelte', () => {
  assert.deepEqual(L.hashtagListe('flexunite, #Citrix  #citrix it-betrieb'), ['#flexunite', '#Citrix', '#itbetrieb']);
  assert.deepEqual(L.hashtagListe(''), []);
});

test('Emoji-, Hashtag- und Signatur-Einstellungen stehen im Auftrag', () => {
  const mk = (einstellungen) => L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: '', antworten: [], einstellungen });
  assert.ok(mk({ emojis: 'keine' }).includes('Keine Emojis'));
  assert.ok(mk({ emojis: 'viele' }).includes('Emojis sind erwünscht'));
  assert.ok(mk({ hashtagZahl: 0 }).includes('Keine Hashtags'));
  assert.ok(mk({ hashtagZahl: 5 }).includes('Höchstens 5 Hashtags'));
  assert.ok(mk({ hashtagsFest: 'flexunite citrix' }).includes('#flexunite #citrix'));
  assert.ok(mk({ signatur: 'Mehr auf flexunite.ch' }).includes('Mehr auf flexunite.ch'));
  assert.ok(mk(undefined).includes('Höchstens 3 Hashtags'));
  assert.ok(L.buildRefinePrompt({ text: 'x', wunsch: 'Kürzer', profil: {}, einstellungen: { emojis: 'viele' } }).includes('Emojis sind erwünscht'));
});

test('abschluss setzt Signatur vor die Hashtags und ergänzt feste Hashtags', () => {
  const e = { signatur: 'Mehr auf flexunite.ch', hashtagsFest: 'flexunite', hashtagZahl: 3 };
  assert.equal(L.abschluss('Text.\n\n#Citrix #IT', e), 'Text.\n\nMehr auf flexunite.ch\n\n#flexunite #Citrix #IT');
  assert.equal(L.abschluss('Text.', e), 'Text.\n\nMehr auf flexunite.ch\n\n#flexunite');
  const fertig = 'Text.\n\nMehr auf flexunite.ch\n\n#Flexunite';
  assert.equal(L.abschluss(fertig, e), fertig);
  assert.equal(L.abschluss('Text.\n\n#a', {}), 'Text.\n\n#a');
  assert.equal(L.abschluss('Text.', { hashtagsFest: 'flexunite', hashtagZahl: 0 }), 'Text.');
});

// ---------- Hook-Check ----------
test('hookVon und mitNeuemHook arbeiten mit der ersten Zeile', () => {
  assert.equal(L.hookVon('\n  Montag, 7 Uhr.  \n\nRest'), 'Montag, 7 Uhr.');
  assert.equal(L.mitNeuemHook('Alt.\n\nRest bleibt.', 'Neu!'), 'Neu!\n\nRest bleibt.');
  assert.equal(L.mitNeuemHook('Nur eine Zeile', 'Neu'), 'Neu');
  assert.equal(L.hookVon(''), '');
});

test('buildHookPrompt nennt den ersten Satz, den Post und die Ehrlichkeitsregel', () => {
  const p = L.buildHookPrompt({ text: 'Montag, 7 Uhr.\n\nALLESANDERE', profil });
  for (const s of ['Montag, 7 Uhr.', 'ALLESANDERE', 'Erfinde keine', '"note"', '"vorschlaege"', 'disruptiv']) assert.ok(p.includes(s), s);
  assert.ok(!p.includes('\u00df'));
});

test('parseHook liefert Note, Urteil und bis zu drei Vorschläge', () => {
  const r = L.parseHook({ note: 6.6, urteil: ' Solide. ', vorschlaege: [' A ', '', 'B', 'C', 'D', 4] });
  assert.deepEqual(r, { note: 7, urteil: 'Solide.', vorschlaege: [{ text: 'A', note: null }, { text: 'B', note: null }, { text: 'C', note: null }] });
  assert.equal(L.parseHook({ note: 55, urteil: '', vorschlaege: ['A'] }).note, 10);
  assert.equal(L.parseHook({ note: '4', urteil: '', vorschlaege: ['A'] }).note, 4);
  assert.throws(() => L.parseHook({ note: 'gut', vorschlaege: ['A'] }));
  assert.throws(() => L.parseHook({ note: 5, vorschlaege: [] }));
  assert.throws(() => L.parseHook(null));
});

// ---------- Karussell ----------
test('buildCarouselPrompt enthält den Post, das Format und die Ehrlichkeitsregel', () => {
  const p = L.buildCarouselPrompt({ text: 'MEINPOST' });
  for (const s of ['MEINPOST', '"folien"', 'Erfinde keine', 'Schweizer Rechtschreibung']) assert.ok(p.includes(s), s);
});

test('parseSlides behält gültige Folien, kürzt und verlangt mindestens drei', () => {
  const r = L.parseSlides({ folien: [{ titel: ' Eins ', text: ' a ' }, { titel: 'Zwei' }, { titel: '', text: 'ohne Titel' }, 'kaputt', { titel: 'T'.repeat(200), text: 'x'.repeat(900) },
    ...Array.from({ length: 10 }, (_, i) => ({ titel: 'F' + i, text: '' }))] });
  assert.equal(r.length, L.FOLIEN_MAX);
  assert.deepEqual(r[0], { titel: 'Eins', text: 'a' });
  assert.deepEqual(r[1], { titel: 'Zwei', text: '' });
  assert.ok(r[2].titel.length <= 70 && r[2].titel.endsWith('…'));
  assert.ok(r[2].text.length <= 260);
  assert.throws(() => L.parseSlides({ folien: [{ titel: 'A' }, { titel: 'B' }] }));
  assert.throws(() => L.parseSlides(undefined));
});

test('baueBilderPdf baut ein PDF mit einer Seite je Bild und stimmigem Verzeichnis', () => {
  const jpeg = (n) => Uint8Array.from([0xff, 0xd8, n, n, n, 0xff, 0xd9]);
  const pdf = L.baueBilderPdf([{ jpeg: jpeg(1), breite: 1080, hoehe: 1350 }, { jpeg: jpeg(2), breite: 1080, hoehe: 1350 }]);
  assert.ok(pdf instanceof Uint8Array);
  const s = Buffer.from(pdf).toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  assert.ok(s.includes('/Count 2'));
  assert.equal(s.match(/\/Subtype \/Image/g).length, 2);
  assert.ok(s.includes('/MediaBox [0 0 810 1012.5]'));
  assert.ok(s.includes('\u00ff\u00d8\u0002\u0002\u0002\u00ff\u00d9'));
  // Jeder Eintrag im Verzeichnis zeigt genau auf den Anfang seines Objekts
  const start = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.ok(s.slice(start).startsWith('xref\n0 9\n'));
  const zeilen = s.slice(start).split('\n').slice(2, 11);
  zeilen.slice(1).forEach((z, i) => assert.ok(s.slice(Number(z.slice(0, 10))).startsWith((i + 1) + ' 0 obj'), 'Objekt ' + (i + 1)));
  assert.throws(() => L.baueBilderPdf([]));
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

// ---------- Sprache, Anrede, Wörter ----------
test('Sprache und Anrede stehen im Auftrag, Vorgabe ist Deutsch in der Du-Form', () => {
  const mk = (einstellungen) => L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: '', antworten: [], einstellungen });
  assert.ok(mk(undefined).includes('Schreibe auf Deutsch, in der Du-Form'));
  assert.ok(mk({ anrede: 'Sie' }).includes('in der Sie-Form'));
  assert.ok(mk({ sprache: 'Englisch' }).includes('Schreibe den Post auf Englisch'));
  assert.ok(!mk({ sprache: 'Englisch' }).includes('Schreibe auf Deutsch'));
  const beides = mk({ sprache: 'Beides', anrede: 'Sie' });
  assert.ok(beides.includes('zweisprachig') && beides.includes('Sie-Form'));
  assert.equal(L.normEinstellungen({ sprache: 'Klingonisch', anrede: 'Ihr' }).sprache, 'Deutsch');
  assert.equal(L.normEinstellungen({ anrede: 'Ihr' }).anrede, 'Du');
});

test('verbotene Wörter und Lieblingsbegriffe stehen im Auftrag', () => {
  const p = L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: '', antworten: [], einstellungen: { verboten: 'Synergie, Gamechanger', lieblinge: 'Betriebssicherheit' } });
  assert.ok(p.includes('kommen nie vor: Synergie, Gamechanger'));
  assert.ok(p.includes('Betriebssicherheit'));
  const ohne = L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: '', antworten: [] });
  assert.ok(!ohne.includes('kommen nie vor'));
});

test('findeVerbotene meldet gesperrte Wörter im Text, ohne Gross- und Kleinschreibung', () => {
  assert.deepEqual(L.findeVerbotene('Das ist ein echter GAMECHANGER mit Synergien.', 'Synergie, Gamechanger\nDisruptiv; '), ['Synergie', 'Gamechanger']);
  assert.deepEqual(L.findeVerbotene('Alles gut.', 'Synergie'), []);
  assert.deepEqual(L.findeVerbotene('Alles gut.', ''), []);
});

test('findeVerbotene erkennt Wörter nur am Wortanfang und mit kurzer Endung, nicht als Teil eines anderen Worts', () => {
  assert.deepEqual(L.findeVerbotene('Ein Artikel zur Lage, ganz ohne Kunst.', 'Art, Kunststoff'), []);
  assert.deepEqual(L.findeVerbotene('Neue Arten von Angriffen', 'Art'), ['Art']);
  assert.deepEqual(L.findeVerbotene('Das ist next level und ein Synergie-Effekt.', 'Next Level, Synergie'), ['Next Level', 'Synergie']);
  assert.deepEqual(L.findeVerbotene('Kosten (ca.) sinken', 'ca.)'), ['ca.)']);
});

// ---------- Bildvorlage ----------
test('Bildvorlage: nur gültige Farben, Positionen und Schriften, sonst die flexunite-Vorgabe', () => {
  const v = L.VORGABE_EINSTELLUNGEN;
  assert.deepEqual([v.bildAkzent, v.bildGrund, v.bildLogo, v.bildSchrift], ['#8FDC3C', '#050705', 'oben links', 'Schibsted Grotesk']);
  const e = L.normEinstellungen({ bildAkzent: '#ff8800', bildGrund: 'rot', bildLogo: 'mitte', bildSchrift: 'Serif' });
  assert.deepEqual([e.bildAkzent, e.bildGrund, e.bildLogo, e.bildSchrift], ['#ff8800', '#050705', 'oben links', 'Serif']);
  assert.equal(L.normEinstellungen({ bildAkzent: 'javascript:1' }).bildAkzent, '#8FDC3C');
});

test('schriftfarbeAuf wählt helle Schrift auf dunklem und dunkle auf hellem Grund', () => {
  assert.equal(L.schriftfarbeAuf('#050705'), '#ffffff');
  assert.equal(L.schriftfarbeAuf('#ffffff'), '#0b0f09');
  assert.equal(L.schriftfarbeAuf('#8FDC3C'), '#0b0f09');
  assert.equal(L.schriftfarbeAuf('kaputt'), '#ffffff');
});

// ---------- Datensicherung ----------
const guterEntwurf = { id: 'e1', erstellt: '2026-12-18T10:00:00Z', titel: 'T', varianten: [{ titel: 'A', text: 'Hallo' }], pruefen: [] };
test('Sicherung: was exportiert wird, kommt beim Import gleich zurück', () => {
  const daten = { profil: { was: 'IT', wen: 'KMU', tabu: '' }, stil: 'MEINSTIL', einstellungen: L.normEinstellungen({ signatur: 'Mehr auf flexunite.ch' }), entwuerfe: [guterEntwurf] };
  const text = JSON.stringify(L.baueSicherung(daten, '2026-12-18T12:00:00Z'));
  const r = L.leseSicherung(text);
  assert.equal(r.erstellt, '2026-12-18T12:00:00Z');
  assert.deepEqual(r.profil, daten.profil);
  assert.equal(r.stil, 'MEINSTIL');
  assert.equal(r.einstellungen.signatur, 'Mehr auf flexunite.ch');
  assert.deepEqual(r.entwuerfe, [guterEntwurf]);
});

test('leseSicherung weist Fremdes ab und lässt kaputte Entwürfe weg', () => {
  for (const t of ['', 'kein json', '{}', '{"art":"etwas-anderes"}', '[1,2]']) assert.throws(() => L.leseSicherung(t), /keine Sicherung/, t);
  const s = L.baueSicherung({ profil: { was: 5, fremd: 'x' }, stil: 7, einstellungen: { emojis: 'quatsch' },
    entwuerfe: [guterEntwurf, { id: '../boese', varianten: [{ text: 'x' }], pruefen: [] }, { id: 'e2', varianten: [], pruefen: [] }, { id: 'e3', varianten: [{ text: 5 }], pruefen: [] }, null] }, 'jetzt');
  const r = L.leseSicherung(JSON.stringify(s));
  assert.deepEqual(r.profil, { was: '', wen: '', tabu: '' });
  assert.equal(r.stil, '');
  assert.equal(r.einstellungen.emojis, 'keine');
  assert.deepEqual(r.entwuerfe.map((e) => e.id), ['e1']);
});

// ---------- Natürlich statt nach KI ----------
test('Aufträge verlangen natürliche Sprache und nennen die typischen KI-Muster', () => {
  const post = L.buildPostPrompt({ stichworte: 'x', ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: 'MEINSTIL', antworten: [] });
  const fein = L.buildRefinePrompt({ text: 'x', wunsch: 'Natürlicher', profil: {} });
  const hook = L.buildHookPrompt({ text: 'x', profil: {} });
  for (const p of [post, fein, hook]) for (const s of ['wie ein Mensch', 'Gedankenstrich', 'Dreierlisten', 'Satzlängen']) assert.ok(p.includes(s), s);
  assert.ok(post.includes('Die Stilvorlage hat Vorrang'));
});

test('findeKiMuster markiert verdächtige Stellen mit Grund und Fundstelle', () => {
  const text = 'In der heutigen schnelllebigen Welt zählt jede Minute \u2013 wirklich.\n\nEs ist nicht nur schnell, sondern auch sicher.\n\n\u2705 Erstens\n\u2705 Zweitens\n\nFazit: Lasst uns eintauchen!';
  const r = L.findeKiMuster(text);
  const gruende = r.map((x) => x.grund).join('|');
  for (const g of ['Gedankenstrich', 'Floskel', 'nicht nur', 'Emoji als Aufzählungszeichen', 'Fazit']) assert.ok(gruende.includes(g), g);
  assert.ok(r.every((x) => x.stelle && text.includes(x.stelle)));
  assert.deepEqual(L.findeKiMuster('Am Montag um 7 Uhr klingelte kein Telefon. Wir hatten zwei Wochen vorher geprobt.'), []);
  assert.deepEqual(L.findeKiMuster(null), []);
});

// ---------- Aus Ticket oder Notiz ----------
const basis = { ton: 'Fachlich', laenge: 'Mittel', branche: 'IT', profil: {}, stil: '', antworten: [] };
test('buildPostPrompt macht aus einer Notiz eine Geschichte ohne Namen und Kennungen', () => {
  const p = L.buildPostPrompt({ ...basis, notiz: 'INC-4711: srv-ctx01 bei Muster AG, Profil defekt, FSLogix neu aufgebaut' });
  for (const s of ['INC-4711', '<notiz>', 'Kundennamen', 'Ticketnummern', 'Erfinde keine']) assert.ok(p.includes(s), s);
  assert.ok(!p.includes('<stichworte>'));
});

test('findeVertrauliches meldet IP-Adressen, Ticketnummern, Rechnernamen und Mail-Adressen', () => {
  const r = L.findeVertrauliches('Ticket INC-4711 auf srv-ctx01.muster.local (10.0.12.5), Kontakt hans@muster.ch. Sonst ruhig.');
  assert.deepEqual(r.map((x) => x.stelle).sort(), ['10.0.12.5', 'INC-4711', 'hans@muster.ch', 'srv-ctx01.muster.local']);
  assert.ok(r.every((x) => x.grund));
  assert.deepEqual(L.findeVertrauliches('Am Montag um 7.30 Uhr lief alles. Version 2.1 ist da, mehr auf flexunite.ch'), []);
});

// ---------- Serien ----------
test('Serien: Liste aus den Einstellungen, nächste Folge aus den Entwürfen, Hinweis im Auftrag', () => {
  assert.deepEqual(L.serienListe(' Tech-Tipp der Woche \n\nAus dem Maschinenraum\nTech-Tipp der Woche'), ['Tech-Tipp der Woche', 'Aus dem Maschinenraum']);
  const entwuerfe = [{ serie: { name: 'Tech-Tipp der Woche', nr: 2 }, gepostet: true }, { serie: { name: 'Tech-Tipp der Woche', nr: 5 }, gepostet: true }, { serie: { name: 'Anderes', nr: 9 }, gepostet: true }, {}];
  assert.equal(L.naechsteFolge(entwuerfe, 'Tech-Tipp der Woche'), 6);
  assert.equal(L.naechsteFolge(entwuerfe, 'Neu'), 1);
  const p = L.buildPostPrompt({ ...basis, stichworte: 'x', serie: { name: 'Tech-Tipp der Woche', nr: 6 } });
  assert.ok(p.includes('Serie «Tech-Tipp der Woche»') && p.includes('Folge 6'));
  assert.ok(!L.buildPostPrompt({ ...basis, stichworte: 'x' }).includes('Serie «'));
});

// ---------- Redaktionskalender ----------
test('naechsteTermine schlägt freie Tage von Dienstag bis Donnerstag vor', () => {
  // Der 18.12.2026 ist ein Freitag
  assert.deepEqual(L.naechsteTermine('2026-12-18', [], 4), ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-29']);
  assert.deepEqual(L.naechsteTermine('2026-12-18', ['2026-12-22', '2026-12-24'], 2), ['2026-12-23', '2026-12-29']);
  // Heute zählt nicht mehr, auch an einem Dienstag
  assert.deepEqual(L.naechsteTermine('2026-12-22', [], 1), ['2026-12-23']);
});

test('kalenderWochen liefert ganze Wochen ab dem Montag der laufenden Woche', () => {
  const w = L.kalenderWochen('2026-12-18', 3);
  assert.equal(w.length, 3);
  assert.deepEqual(w[0], ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  assert.equal(w[2][6], '2027-01-03');
});

test('baueIcs erzeugt Termine um 8 Uhr mit Erinnerung und entschärft Sonderzeichen', () => {
  const ics = L.baueIcs([{ id: 'e1', datum: '2026-12-22', titel: 'Citrix; Migration, Teil 1\nZeile' }, { id: 'e2', datum: 'kaputt', titel: 'x' }], '2026-12-18T12:00:00Z');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
  for (const s of ['DTSTART:20261222T080000', 'DTEND:20261222T081500', 'UID:e1@linkedin-post-generator', 'BEGIN:VALARM', 'TRIGGER:PT0M', 'SUMMARY:LinkedIn-Post: Citrix\\; Migration\\, Teil 1 Zeile', 'DTSTAMP:20261218T120000Z']) assert.ok(ics.includes(s), s);
});

// ---------- Kommentar-Helfer ----------
test('buildReplyPrompt enthält Kommentar, Post und Ehrlichkeitsregel, parseReplies prüft die Antworten', () => {
  const p = L.buildReplyPrompt({ kommentar: 'TOLLERKOMMENTAR', post: 'MEINPOST', profil });
  for (const s of ['TOLLERKOMMENTAR', 'MEINPOST', 'Erfinde keine', '"antworten"', 'disruptiv', 'wie ein Mensch']) assert.ok(p.includes(s), s);
  const r = L.parseReplies({ antworten: [{ art: ' Kurz ', text: ' Danke dir! ' }, { text: 'Ohne Art' }, { art: 'Leer', text: '' }, 'kaputt', { art: 'D', text: 'd' }, { art: 'E', text: 'e' }], nachricht: ' Hallo, hier die Liste. ' });
  assert.deepEqual(r.antworten, [{ art: 'Kurz', text: 'Danke dir!' }, { art: 'Antwort 2', text: 'Ohne Art' }, { art: 'D', text: 'd' }]);
  assert.equal(r.nachricht, 'Hallo, hier die Liste.');
  assert.equal(L.parseReplies({ antworten: [{ text: 'a' }] }).nachricht, '');
  assert.throws(() => L.parseReplies({ antworten: [] }));
  assert.throws(() => L.parseReplies(null));
});

// ---------- Lernkurve ----------
test('besteBeispiele wählt die Posts mit der stärksten Wirkung und nimmt die gepostete Variante', () => {
  const mk = (id, ergebnis, texte = ['A' + id, 'B' + id]) => ({ id, varianten: texte.map((text) => ({ text })), ergebnis });
  const liste = [mk('1', { reaktionen: 10, kommentare: 1, variante: 0 }), mk('2', { reaktionen: 5, kommentare: 9, variante: 1 }), mk('3', null), mk('4', { reaktionen: 0, kommentare: 0 }), mk('5', { reaktionen: 40, kommentare: 0, variante: 7 })];
  assert.deepEqual(L.besteBeispiele(liste, 2), ['A5', 'B2']);
  assert.deepEqual(L.besteBeispiele([], 2), []);
  assert.equal(L.wirkung({ reaktionen: 5, kommentare: 9 }), 32);
  assert.equal(L.wirkung({ reaktionen: 'x' }), 0);
  const p = L.buildPostPrompt({ ...basis, stichworte: 'x', beispiele: ['GUTERPOST'] });
  assert.ok(p.includes('GUTERPOST') && p.includes('gut angekommen'));
});

// ---------- Anfragen gewinnen ----------
test('Ziel «Anfragen gewinnen»: Angebot und Kontaktweg stehen im Auftrag, nichts wird dazuerfunden', () => {
  const e = { angebote: 'Checkliste Citrix-Migration\n20 Minuten Kurz-Check', kontaktweg: 'Kommentar-Stichwort', kontaktStichwort: 'check' };
  const p = L.buildPostPrompt({ ...basis, stichworte: 'x', ziel: 'Anfragen gewinnen', angebot: 'Checkliste Citrix-Migration', einstellungen: e });
  for (const s of ['Anfragen gewinnen', 'Checkliste Citrix-Migration', '«CHECK»', 'Kommentare', 'künstliche Knappheit', 'Erfinde keine']) assert.ok(p.includes(s), s);
  assert.ok(!p.includes('nicht mit einem Verkaufsaufruf'));
  assert.ok(!p.includes('20 Minuten Kurz-Check'));
  const link = L.buildPostPrompt({ ...basis, stichworte: 'x', ziel: 'Anfragen gewinnen', angebot: 'Kurz-Check', einstellungen: { kontaktweg: 'Buchungslink', kontaktAdresse: 'https://flexunite.ch/termin' } });
  assert.ok(link.includes('https://flexunite.ch/termin'));
  const ohne = L.buildPostPrompt({ ...basis, stichworte: 'x', einstellungen: e });
  assert.ok(ohne.includes('nicht mit einem Verkaufsaufruf') && !ohne.includes('Checkliste'));
  assert.deepEqual(L.angebotListe(e.angebote), ['Checkliste Citrix-Migration', '20 Minuten Kurz-Check']);
  assert.equal(L.kontaktStichwort({ kontaktStichwort: '' }), 'INFO');
  assert.equal(L.kontaktStichwort({ kontaktStichwort: 'check!' }), 'CHECK');
});

test('der Kommentar-Helfer schlägt eine Nachricht vor, wenn das Stichwort im Kommentar steht', () => {
  const e = { angebote: 'Checkliste', kontaktweg: 'Kommentar-Stichwort', kontaktStichwort: 'CHECK' };
  assert.ok(L.buildReplyPrompt({ kommentar: 'Check bitte!', post: 'x', profil: {}, einstellungen: e }).includes('"nachricht"'));
  assert.ok(!L.buildReplyPrompt({ kommentar: 'Guter Post', post: 'x', profil: {}, einstellungen: e }).includes('"nachricht"'));
});

test('linkedinUrl öffnet das Beitragsfenster mit dem Text', () => {
  const url = new URL(L.linkedinUrl('Hallo Welt & mehr\n#Citrix'));
  assert.equal(url.origin + url.pathname, 'https://www.linkedin.com/feed/');
  assert.equal(url.searchParams.get('shareActive'), 'true');
  assert.equal(url.searchParams.get('text'), 'Hallo Welt & mehr\n#Citrix');
});

test('linkedinUrl lässt den Text weg, wenn die Adresse zu lang würde', () => {
  const url = new URL(L.linkedinUrl('ä'.repeat(4000)));
  assert.equal(url.searchParams.get('shareActive'), 'true');
  assert.equal(url.searchParams.get('text'), null);
  assert.equal(new URL(L.linkedinUrl('')).searchParams.get('text'), null);
});

test('parseHook liest zu jedem Vorschlag die eigene Note', () => {
  const r = L.parseHook({ note: 5, urteil: '', vorschlaege: [{ text: ' A ', note: 8.4 }, { text: 'B', note: 99 }, { text: 'C', note: 'gut' }, { text: '', note: 9 }] });
  assert.deepEqual(r.vorschlaege, [{ text: 'A', note: 8 }, { text: 'B', note: 10 }, { text: 'C', note: null }]);
});

test('buildHookPrompt verlangt eine Note pro Vorschlag nach demselben Massstab', () => {
  const p = L.buildHookPrompt({ text: 'x', profil: {} });
  assert.ok(p.includes('{"text": "Einstieg 1", "note": 8}'));
  assert.ok(p.includes('demselben Massstab'));
});

test('nachHookWechsel zeigt die Note des übernommenen Satzes und behält die übrigen Vorschläge', () => {
  const hook = { note: 6, urteil: 'alt', vorschlaege: [{ text: 'A', note: 8 }, { text: 'B', note: 7 }] };
  assert.deepEqual(L.nachHookWechsel(hook, 'A', 'Alter Satz.'), { note: 8, urteil: '', vorschlaege: [{ text: 'B', note: 7 }], uebernommen: true, vorher: { satz: 'Alter Satz.', note: 6, urteil: 'alt' } });
  assert.equal(L.nachHookWechsel({ note: 6, urteil: '', vorschlaege: ['A', 'B'] }, 'A'), null);
  assert.equal(L.nachHookWechsel(null, 'A'), null);
});

test('bessereVorschlaege zeigt nur Einstiege, die klar über der jetzigen Note liegen, die besten zuerst', () => {
  const hook = { note: 6, urteil: '', vorschlaege: [{ text: 'A', note: 6 }, { text: 'B', note: 8 }, { text: 'C', note: 5 }, { text: 'D', note: 9 }] };
  assert.deepEqual(L.bessereVorschlaege(hook), [{ text: 'D', note: 9 }, { text: 'B', note: 8 }]);
  assert.deepEqual(L.bessereVorschlaege({ note: 6, vorschlaege: ['alt ohne Note'] }), [{ text: 'alt ohne Note', note: null }]);
  assert.deepEqual(L.bessereVorschlaege(null), []);
});

test('buildHookPrompt verlangt Vorschläge, die die Kritik beheben und besser sind als das Original', () => {
  const p = L.buildHookPrompt({ text: 'x', profil: {} });
  for (const s of ['Schwäche beheben', 'mindestens einen Punkt besser']) assert.ok(p.includes(s), s);
});

test('buildHookPrompt gibt die frühere Bewertung mit, damit der Massstab gleich bleibt', () => {
  const p = L.buildHookPrompt({ text: 'Neuer Satz.\n\nRest', profil: {}, vorher: { satz: 'ALTERSATZ', note: 6, urteil: 'ALTESURTEIL' } });
  for (const s of ['ALTERSATZ', 'ALTESURTEIL', 'Note 6', 'denselben Massstab']) assert.ok(p.includes(s), s);
  assert.ok(!L.buildHookPrompt({ text: 'x', profil: {} }).includes('<frueher>'));
});

test('buildTopicsPrompt ohne Schwerpunkt sucht in allen Bereichen', () => {
  const p = L.buildTopicsPrompt({ branche: 'IT und Infrastruktur', heute: '2026-12-18' });
  assert.ok(p.includes('verschiedenen Bereichen'));
  assert.ok(!p.includes('Schwerpunkt'));
});

test('buildTopicsPrompt mit Schwerpunkt sucht nur dort und erfindet nichts dazu', () => {
  const p = L.buildTopicsPrompt({ branche: 'IT und Infrastruktur', heute: '2026-12-18', fokus: 'Citrix' });
  assert.ok(p.includes('Schwerpunkt: Citrix'));
  assert.ok(p.includes('nur Themen zu diesem Schwerpunkt'));
  assert.ok(p.includes('lieber weniger'));
  assert.ok(!p.includes('verschiedenen Bereichen'));
});

test('normFokus: «Alles» und Leeres heisst ohne Einschränkung, Eingaben werden gekürzt', () => {
  assert.equal(L.normFokus('Alles'), '');
  assert.equal(L.normFokus('  '), '');
  assert.equal(L.normFokus(null), '');
  assert.equal(L.normFokus('  Microsoft 365 '), 'Microsoft 365');
  assert.equal(L.normFokus('x'.repeat(200)).length, L.FOKUS_MAX);
  assert.ok(L.THEMENGEBIETE[0] === 'Alles' && L.THEMENGEBIETE.length >= 5);
});

// ---------- Befunde der Prüfung vom 18.12.2026 ----------
test('feste Hashtags kommen zuerst, zusammen höchstens so viele wie erlaubt', () => {
  const e = { hashtagsFest: '#flexunite #Citrix', hashtagZahl: 3 };
  assert.equal(L.abschluss('Text.\n\n#IT #Cloud #Backup', e), 'Text.\n\n#flexunite #Citrix #IT');
  assert.equal(L.abschluss('Text.\n\n#citrix #IT', e), 'Text.\n\n#flexunite #citrix #IT');
  assert.equal(L.abschluss('Text.\n\n#IT #Cloud', { hashtagsFest: '', hashtagZahl: 1 }), 'Text.\n\n#IT');
  assert.equal(L.abschluss('Text.\n\n#IT', { hashtagsFest: '#flexunite', hashtagZahl: 0 }), 'Text.');
});

test('die Folgennummer einer Serie zählt nur gepostete Entwürfe', () => {
  const entwuerfe = [
    { serie: { name: 'Tipp', nr: 1 }, gepostet: true },
    { serie: { name: 'Tipp', nr: 2 } },
    { serie: { name: 'Tipp', nr: 2 } },
  ];
  assert.equal(L.naechsteFolge(entwuerfe, 'Tipp'), 2);
  assert.equal(L.naechsteFolge([{ serie: { name: 'Tipp', nr: 4 } }], 'Tipp'), 1);
});

test('Kommentar-Helfer: das Stichwort zählt nur als ganzes Wort', () => {
  assert.equal(L.enthaeltStichwort('Danke, sehr informativ!', 'INFO'), false);
  assert.equal(L.enthaeltStichwort('INFO bitte', 'INFO'), true);
  assert.equal(L.enthaeltStichwort('Gern die Info!', 'INFO'), true);
  assert.equal(L.enthaeltStichwort('Checkliste?', 'CHECK'), false);
  const e = { angebote: 'Checkliste', kontaktweg: 'Kommentar-Stichwort', kontaktStichwort: 'INFO' };
  assert.ok(!L.buildReplyPrompt({ kommentar: 'Danke, sehr informativ!', post: 'x', profil: {}, einstellungen: e }).includes('"nachricht"'));
});

test('Kommentar-Helfer: die Nachricht verspricht das Angebot des gewählten Posts, nie ein anderes', () => {
  const e = { angebote: 'Checkliste Citrix\n20 Minuten Kurz-Check', kontaktweg: 'Kommentar-Stichwort', kontaktStichwort: 'INFO' };
  const zweites = L.buildReplyPrompt({ kommentar: 'INFO', post: 'x', profil: {}, einstellungen: e, angebot: '20 Minuten Kurz-Check' });
  assert.ok(zweites.includes('«20 Minuten Kurz-Check»') && !zweites.includes('«Checkliste Citrix»'));
  // Ohne gewählten Post und mit mehreren Angeboten nennt der Auftrag keines, statt zu raten
  const offen = L.buildReplyPrompt({ kommentar: 'INFO', post: 'x', profil: {}, einstellungen: e });
  assert.ok(offen.includes('"nachricht"') && !offen.includes('«Checkliste Citrix»') && !offen.includes('«20 Minuten Kurz-Check»'));
  // Ein Angebot, das nicht in den Einstellungen steht, wird nicht übernommen
  assert.ok(!L.buildReplyPrompt({ kommentar: 'INFO', post: 'x', profil: {}, einstellungen: e, angebot: 'Gratis-Server' }).includes('Gratis-Server'));
  // Mit nur einem Angebot ist klar, welches gemeint ist
  assert.ok(L.buildReplyPrompt({ kommentar: 'INFO', post: 'x', profil: {}, einstellungen: { ...e, angebote: 'Checkliste Citrix' } }).includes('«Checkliste Citrix»'));
});

test('das offene Ergebnis bleibt nach dem Neuladen dasselbe Objekt wie in der Liste und übernimmt Termin, gepostet und Ergebnis', () => {
  const offen = { id: 'a', titel: 'Alt', varianten: [{ text: 'lokal geändert' }] };
  const frisch = [{ id: 'b' }, { id: 'a', titel: 'Alt', varianten: [{ text: 'vom Server' }], geplant: '2027-01-04', gepostet: true, ergebnis: { variante: 0 } }];
  const liste = L.offenesErgebnisAbgleichen(frisch, offen);
  assert.equal(liste[1], offen);
  assert.deepEqual([offen.geplant, offen.gepostet, offen.ergebnis], ['2027-01-04', true, { variante: 0 }]);
  assert.equal(offen.varianten[0].text, 'lokal geändert');
  // Ein Termin, der auf dem Server entfernt wurde, verschwindet auch im offenen Ergebnis
  L.offenesErgebnisAbgleichen([{ id: 'a' }], offen);
  assert.equal('geplant' in offen, false);
  assert.deepEqual(L.offenesErgebnisAbgleichen(frisch, null), frisch);
});

test('ein Termin gilt erst als vollständiges Datum ab heute, nicht während das Jahr getippt wird', () => {
  assert.equal(L.gueltigerTermin('2026-12-20', '2026-12-18'), '2026-12-20');
  assert.equal(L.gueltigerTermin('2026-12-18', '2026-12-18'), '2026-12-18');
  assert.equal(L.gueltigerTermin('0002-12-20', '2026-12-18'), null);
  assert.equal(L.gueltigerTermin('2026-12-17', '2026-12-18'), null);
  assert.equal(L.gueltigerTermin('', '2026-12-18'), null);
  assert.equal(L.gueltigerTermin('20261-12-20', '2026-12-18'), null);
  assert.equal(L.gueltigerTermin('2030-01-01', '2026-12-18'), null, 'mehr als zwei Jahre voraus ist ein Tippfehler');
});

test('lokalerTag nimmt das Datum der Ortszeit, nicht der Weltzeit', () => {
  const d = new Date(2027, 0, 1, 0, 30); // 1.1.2027, 0:30 Ortszeit
  assert.equal(L.lokalerTag(d), '2027-01-01');
  assert.equal(L.lokalerTag(new Date(2026, 11, 9, 23, 59)), '2026-12-09');
});

// Befund 2 der vierten Prüfung: Quellen-Links nur, wenn die Websuche sie wirklich geliefert hat
test('quellenAusAntwort sammelt die Adressen der Suchtreffer und der Zitate', () => {
  const q = L.quellenAusAntwort([
    { type: 'server_tool_use', name: 'web_search' },
    { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://www.heise.de/news/a.html', title: 'A' }, { type: 'web_search_result', url: 'javascript:alert(1)' }] },
    { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'max_uses_exceeded' } },
    { type: 'text', text: 'x', citations: [{ type: 'web_search_result_location', url: 'https://golem.de/b' }] },
    { type: 'text', text: 'y' },
  ]);
  assert.deepEqual(q, ['https://www.heise.de/news/a.html', 'https://golem.de/b']);
  assert.deepEqual(L.quellenAusAntwort(null), []);
});

test('parseTopics mit Suchtreffern behält nur Themen, deren Link in den Treffern vorkommt', () => {
  const themen = { themen: [
    { titel: 'Belegt', quelle_titel: 'Heise', quelle_url: 'https://heise.de/news/a.html/' },
    { titel: 'Erfunden', quelle_titel: 'Blog', quelle_url: 'https://erfunden.example/x' },
    { titel: 'Ohne Link', quelle_titel: 'Irgendwo' },
    { titel: 'Mit Anker', quelle_url: 'https://golem.de/b#abschnitt' },
  ] };
  const r = L.parseTopics(themen, ['https://www.heise.de/news/a.html', 'https://golem.de/b']);
  assert.deepEqual(r.map((t) => t.titel), ['Belegt', 'Mit Anker']);
  assert.equal(r[0].quelle_url, 'https://heise.de/news/a.html/');
  // keine Treffer: kein Thema gilt als belegt
  assert.throws(() => L.parseTopics(themen, []), /belegt/);
  // ohne Liste (Suche nicht möglich): wie bisher
  assert.equal(L.parseTopics(themen).length, 4);
});

// Befund 3 der vierten Prüfung: Vor der PIN zeigt die Docker-Version nicht «in diesem Browser»
test('speicherOrt: verbunden zählt der Ort, gesperrt hinter der PIN auch, sonst der Browser', () => {
  assert.equal(L.speicherOrt({ remote: true, ort: 'server' }), 'server');
  assert.equal(L.speicherOrt({ remote: true, ort: '' }), 'claude');
  assert.equal(L.speicherOrt({ remote: false, ort: 'server', gesperrt: true }), 'server');
  assert.equal(L.speicherOrt({ remote: false, ort: 'server', gesperrt: false }), 'browser');
  assert.equal(L.speicherOrt({ remote: false, ort: '', gesperrt: true }), 'browser');
});

// Befund 5 der vierten Prüfung: die Prüfung läuft bei jedem Post, darum ohne Fehlalarm bei CVE und eigenen Angaben
test('findeVertrauliches meldet CVE-Nummern nicht als Ticket und übergeht Angaben der Firma', () => {
  assert.deepEqual(L.findeVertrauliches('Patch für CVE-2026-12345 und ISO-27001 jetzt einspielen.'), []);
  assert.deepEqual(L.findeVertrauliches('Ticket INC123456 und OPS-42 offen.').map((f) => f.stelle), ['INC123456', 'OPS-42']);
  const funde = L.findeVertrauliches('Schreib an info@flexunite.ch oder an max@kunde.ch', 'Kontakt: info@flexunite.ch');
  assert.deepEqual(funde.map((f) => f.stelle), ['max@kunde.ch']);
});

test('vertraulichHinweis passt den Satz an die Herkunft des Posts an', () => {
  const f = [{ grund: 'IP-Adresse', stelle: '10.0.0.1' }];
  assert.match(L.vertraulichHinweis(f, true), /^Aus der Notiz ist etwas Vertrauliches im Text geblieben: IP-Adresse «10\.0\.0\.1»/);
  assert.match(L.vertraulichHinweis(f, false), /^Im Text steht etwas, das vertraulich sein könnte: IP-Adresse «10\.0\.0\.1»/);
  assert.equal(L.vertraulichHinweis([], false), '');
});
