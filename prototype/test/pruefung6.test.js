// Befunde der sechsten Prüfung vom 1.1.2027
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

// ---------- Nr. 2: Export ohne Impressionen überschreibt keine Zahlen von Hand ----------
test('zahlenZuordnen: fehlt eine Zahl im Export, bleibt die von Hand eingetragene stehen', () => {
  const url = 'https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/';
  const entwurf = { id: 'a', varianten: [{}], gepostet: true, linkedinUrl: url, ergebnis: { variante: 1, reaktionen: 12, kommentare: 3, aufrufe: 840, interaktionen: 20 } };
  const id = L.linkedinPostId(url);
  const nurInteraktionen = L.zahlenZuordnen([entwurf], [{ id, url, datum: '', interaktionen: 31, impressionen: 0 }]).zugeordnet[0].ergebnis;
  assert.equal(nurInteraktionen.aufrufe, 840);
  assert.equal(nurInteraktionen.interaktionen, 31);
  const nurAufrufe = L.zahlenZuordnen([entwurf], [{ id, url, datum: '', interaktionen: 0, impressionen: 900 }]).zugeordnet[0].ergebnis;
  assert.equal(nurAufrufe.aufrufe, 900);
  assert.equal(nurAufrufe.interaktionen, 20);
  const ohneVorher = L.zahlenZuordnen([{ ...entwurf, ergebnis: undefined }], [{ id, url, datum: '', interaktionen: 5, impressionen: 0 }]).zugeordnet[0].ergebnis;
  assert.equal(ohneVorher.aufrufe, 0);
});

// ---------- Nr. 3: Hashtags stehen einmal am Ende, höchstens so viele wie erlaubt ----------
test('abschluss: Signatur nach den Hashtags wird umgestellt, die Grenze gilt', () => {
  const e = { signatur: 'Mehr auf flexunite.ch', hashtagsFest: '#flexunite', hashtagZahl: 3 };
  assert.equal(L.abschluss('Text.\n\n#Citrix #IT #Cloud\n\nMehr auf flexunite.ch', e), 'Text.\n\nMehr auf flexunite.ch\n\n#flexunite #Citrix #IT');
  assert.equal(L.abschluss('Text.\n\n#Citrix\n#IT\n\nMehr auf flexunite.ch\n\n#Cloud', e), 'Text.\n\nMehr auf flexunite.ch\n\n#flexunite #Cloud #Citrix');
});
test('abschluss: Hashtags am Ende der letzten Textzeile zählen zu den Hashtags', () => {
  const e = { hashtagsFest: '#flexunite', hashtagZahl: 2 };
  assert.equal(L.abschluss('Wie macht ihr das? #Citrix #IT', e), 'Wie macht ihr das?\n\n#flexunite #Citrix');
  assert.equal(L.abschluss('Montag lief alles. #Citrix', e), 'Montag lief alles.\n\n#flexunite #Citrix');
  assert.equal(L.abschluss('Text. #IT', { hashtagZahl: 0 }), 'Text.');
  // Ein Hashtag mitten im Satz ist Text und bleibt
  assert.equal(L.abschluss('Wir mögen #Citrix sehr.', e), 'Wir mögen #Citrix sehr.\n\n#flexunite');
  assert.equal(L.abschluss('Heute geht es um #Citrix', e), 'Heute geht es um #Citrix\n\n#flexunite');
});

// ---------- Nr. 4: bekannte Begriffe sind keine Ticketnummern ----------
test('findeVertrauliches: COVID-19, HTTP-500 und Jahreszahlen wie IT-2027 sind keine Ticketnummern', () => {
  const tickets = (t) => L.findeVertrauliches(t).filter((f) => f.grund === 'Ticketnummer').map((f) => f.stelle);
  assert.deepEqual(tickets('Seit COVID-19 arbeiten alle daheim. Der Server gab HTTP-500 zurück, geplant ist das für IT-2027 und KI-2026. WPA-3 und SARS-2 auch.'), []);
  assert.deepEqual(tickets('Ticket INC-4711, PROJ-2027 und IT-4711 sind offen.'), ['INC-4711', 'PROJ-2027', 'IT-4711']);
});
