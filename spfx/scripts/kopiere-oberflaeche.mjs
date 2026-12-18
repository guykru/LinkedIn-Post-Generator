// Holt die Oberfläche aus prototype/ in die SharePoint-App, damit beide dieselben Dateien benutzen.
import { mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';

const quelle = new URL('../../prototype/', import.meta.url);
const ziel = new URL('../src/oberflaeche/', import.meta.url);
mkdirSync(ziel, { recursive: true });
for (const datei of ['app.js', 'logic.js', 'style.css', 'claude-auftrag.js', 'kosten.js', 'pfade.js', 'index.html']) copyFileSync(new URL(datei, quelle), new URL(datei, ziel));
writeFileSync(new URL('package.json', ziel), '{"type":"module"}\n');

// Hülle (Seitenleiste und Hauptbereich) und Gestaltung als Text, damit das Webpart sie ohne eigene Loader einsetzen kann
const html = readFileSync(new URL('index.html', quelle), 'utf8');
const anfang = html.indexOf('<div class="shell">');
const ende = html.indexOf('<script', anfang);
if (anfang < 0 || ende < 0) throw new Error('index.html: Hülle nicht gefunden');
// Die Schrift reist im Paket mit (als data:-Adresse), damit beim Öffnen keine Anfrage an Google geht
const schrift = readFileSync(new URL('schrift/schibsted-grotesk.woff2', quelle)).toString('base64');
const fontFace = readFileSync(new URL('schrift.css', quelle), 'utf8').replace('url("schrift/schibsted-grotesk.woff2")', `url("data:font/woff2;base64,${schrift}")`);
if (!fontFace.includes('data:font/woff2')) throw new Error('schrift.css: Adresse der Schrift nicht gefunden');
const css = fontFace + '\n' + readFileSync(new URL('style.css', quelle), 'utf8');
writeFileSync(new URL('huelle.js', ziel), `export const HUELLE = ${JSON.stringify(html.slice(anfang, ende).trim())};\nexport const STIL = ${JSON.stringify(css)};\n`);
