// Holt die Oberfläche aus prototype/ in die SharePoint-App, damit beide dieselben Dateien benutzen.
import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';

const quelle = new URL('../../prototype/', import.meta.url);
const ziel = new URL('../src/oberflaeche/', import.meta.url);
mkdirSync(ziel, { recursive: true });
for (const datei of ['app.js', 'logic.js', 'style.css', 'claude-auftrag.js', 'pfade.js', 'index.html']) copyFileSync(new URL(datei, quelle), new URL(datei, ziel));
writeFileSync(new URL('package.json', ziel), '{"type":"module"}\n');
