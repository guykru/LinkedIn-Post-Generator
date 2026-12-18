// Verwahrt den Anthropic-API-Schlüssel. Ein in der App gespeicherter Schlüssel hat Vorrang vor dem aus der Umgebung (.env).
import { readFile, rename, rm, writeFile } from 'node:fs/promises';

export async function oeffneSchluessel({ datei, umgebung = '', neuerClient }) {
  const ausEnv = umgebung.trim();
  const ki = { client: null, quelle: null, speichern, entfernen };
  function nimm(schluessel, quelle) {
    ki.client = schluessel ? neuerClient(schluessel) : null;
    ki.quelle = schluessel ? quelle : null;
  }
  // Prüft den Schlüssel zuerst mit einer kostenlosen Anfrage. Scheitert sie, bleibt der bisherige in Kraft.
  async function speichern(eingabe) {
    const schluessel = eingabe.trim();
    const client = neuerClient(schluessel);
    await client.models.list();
    const neu = datei + '.neu';
    await rm(neu, { force: true });
    await writeFile(neu, schluessel, { mode: 0o600 });
    await rename(neu, datei);
    ki.client = client; ki.quelle = 'app';
  }
  async function entfernen() {
    await rm(datei, { force: true });
    nimm(ausEnv, 'env');
  }
  let gespeichert = '';
  try { gespeichert = (await readFile(datei, 'utf8')).trim(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (gespeichert) nimm(gespeichert, 'app'); else nimm(ausEnv, 'env');
  return ki;
}
