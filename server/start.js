import Anthropic from '@anthropic-ai/sdk';
import { createApp } from './server.js';
import { oeffneAktualisierung } from './aktualisierung.js';
import { oeffneDaten } from './daten.js';
import { oeffneSchluessel } from './schluessel.js';

const ki = await oeffneSchluessel({
  datei: process.env.SCHLUESSEL_DATEI || '/data/schluessel',
  umgebung: process.env.ANTHROPIC_API_KEY,
  neuerClient: (apiKey) => new Anthropic({ apiKey }),
});
const { oeffentlich, verwaltung } = createApp({
  ki,
  daten: oeffneDaten(process.env.DATEN_DATEI || '/data/daten.db'),
  aktualisierung: await oeffneAktualisierung({ ordner: process.env.BETRIEB_ORDNER || '/betrieb' }),
  hosts: (process.env.HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean),
  teams: process.env.TEAMS === '1',
  maxProStunde: Number(process.env.MAX_PRO_STUNDE) || 60,
});
oeffentlich.listen(8080, () => console.log(`Server läuft, KI ${ki.client ? 'bereit' : 'ohne Schlüssel'}`));
// Dieser Anschluss darf nur auf dem Rechner selbst erreichbar sein, siehe docker-compose.yml
verwaltung.listen(8081);
process.on('SIGTERM', () => { for (const s of [oeffentlich, verwaltung]) { s.close(); s.closeAllConnections(); } });
