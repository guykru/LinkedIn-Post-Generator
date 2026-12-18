// Zugriffsschutz mit PIN für den Betrieb im eigenen Netz. Schützt vor neugierigen Blicken, nicht vor Angreifern:
// Die Verbindung ist http und damit unverschlüsselt.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';

const GUELTIG = 30 * 86_400_000;
const PAUSE = 15 * 60_000;
const VERSUCHE = 5;
// Für alle Geräte zusammen. Hinter Docker Desktop sehen oft alle Geräte gleich aus, dann greift sonst nur die Sperre pro Gerät
// nicht richtig, und eine richtige Anmeldung löschte auch die Fehlversuche der anderen.
const GESAMT = 30;
const STUNDE = 3_600_000;
export const PIN_FORM = /^\d{4,12}$/;

const gleich = (a, b) => a.length === b.length && timingSafeEqual(a, b);

// Höchstens so lang dauert eine Sperre, auch wenn sie sich immer wieder verdoppelt
const LAENGSTE_PAUSE = 24 * 3_600_000;

export async function oeffnePin({ datei, jetzt = Date.now, log = console.error }) {
  let stand = null; // { salz, hash, geheimnis } als hex
  let defekt = false;
  try {
    stand = JSON.parse(await readFile(datei, 'utf8'));
    if (!stand || !['salz', 'hash', 'geheimnis'].every((k) => typeof stand[k] === 'string')) throw new SyntaxError('Form');
  } catch (e) {
    if (e.code === 'ENOENT') stand = null;
    else if (e instanceof SyntaxError) {
      // Lieber niemanden hereinlassen als den Schutz still abschalten
      stand = null; defekt = true;
      log('Die PIN-Datei ist beschädigt. Zugriffe aus dem Netz bleiben gesperrt, bis auf dem Rechner eine neue PIN festgelegt ist.');
    } else throw e;
  }
  // Fehlversuche je Gerät: { fehler: [Zeitpunkte], sperren: Anzahl bisheriger Sperren, bis: Ende der laufenden Sperre }
  let geraete = new Map();
  // Zeitpunkte aller Fehlversuche der letzten Stunde, über alle Geräte. Eine richtige Anmeldung setzt sie nicht zurück.
  let alleFehler = [];

  const hash = (pin, salz) => scryptSync(pin, Buffer.from(salz, 'hex'), 32);
  const unterschrift = (ablauf) => createHmac('sha256', Buffer.from(stand.geheimnis, 'hex')).update(String(ablauf)).digest('hex');
  function aufraeumen(t) {
    for (const [k, g] of geraete) if (g.bis < t - LAENGSTE_PAUSE && g.fehler.every((z) => t - z >= PAUSE)) geraete.delete(k);
  }

  return {
    gesetzt: () => !!stand || defekt,
    defekt: () => defekt,
    async setze(pin) {
      const salz = randomBytes(16).toString('hex');
      stand = { salz, hash: hash(pin, salz).toString('hex'), geheimnis: randomBytes(32).toString('hex') };
      defekt = false;
      geraete = new Map(); alleFehler = [];
      await writeFile(datei + '.neu', JSON.stringify(stand), { mode: 0o600 });
      await rename(datei + '.neu', datei);
    },
    async entferne() { stand = null; defekt = false; geraete = new Map(); alleFehler = []; await rm(datei, { force: true }); },
    // Liefert { zeichen } bei Erfolg, sonst { gesperrt }: true heisst, für dieses Gerät läuft gerade eine Pause.
    // Jede weitere Sperre desselben Geräts dauert doppelt so lang, damit sich eine PIN nicht durchprobieren lässt.
    anmelden(pin, geraet = '') {
      const t = jetzt();
      aufraeumen(t);
      if (!stand) return { gesperrt: defekt };
      const g = geraete.get(geraet) || { fehler: [], sperren: 0, bis: 0 };
      geraete.set(geraet, g);
      alleFehler = alleFehler.filter((z) => t - z < STUNDE);
      if (g.bis > t || alleFehler.length >= GESAMT) return { gesperrt: true };
      g.fehler = g.fehler.filter((z) => t - z < PAUSE);
      if (typeof pin !== 'string' || !gleich(hash(pin, stand.salz), Buffer.from(stand.hash, 'hex'))) {
        g.fehler.push(t); alleFehler.push(t);
        if (g.fehler.length >= VERSUCHE) { g.bis = t + Math.min(LAENGSTE_PAUSE, PAUSE * 2 ** g.sperren); g.sperren++; g.fehler = []; }
        return { gesperrt: false };
      }
      geraete.delete(geraet);
      const ablauf = t + GUELTIG;
      return { zeichen: ablauf + '.' + unterschrift(ablauf), gesperrt: false };
    },
    gueltig(zeichen) {
      if (!stand || typeof zeichen !== 'string') return false;
      const [ablauf, sig, ...rest] = zeichen.split('.');
      if (rest.length || !/^\d+$/.test(ablauf) || !sig) return false;
      return Number(ablauf) > jetzt() && gleich(Buffer.from(sig), Buffer.from(unterschrift(ablauf)));
    },
    dauer: GUELTIG,
  };
}
