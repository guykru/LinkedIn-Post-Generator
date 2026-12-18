// Zugriffsschutz mit PIN für den Betrieb im eigenen Netz. Schützt vor neugierigen Blicken, nicht vor Angreifern:
// Die Verbindung ist http und damit unverschlüsselt.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';

const GUELTIG = 30 * 86_400_000;
const PAUSE = 15 * 60_000;
const VERSUCHE = 5;
export const PIN_FORM = /^\d{4,12}$/;

const gleich = (a, b) => a.length === b.length && timingSafeEqual(a, b);

export async function oeffnePin({ datei, jetzt = Date.now }) {
  let stand = null; // { salz, hash, geheimnis } als hex
  try { stand = JSON.parse(await readFile(datei, 'utf8')); } catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; }
  let fehlversuche = [];

  const hash = (pin, salz) => scryptSync(pin, Buffer.from(salz, 'hex'), 32);
  const unterschrift = (ablauf) => createHmac('sha256', Buffer.from(stand.geheimnis, 'hex')).update(String(ablauf)).digest('hex');

  return {
    gesetzt: () => !!stand,
    async setze(pin) {
      const salz = randomBytes(16).toString('hex');
      stand = { salz, hash: hash(pin, salz).toString('hex'), geheimnis: randomBytes(32).toString('hex') };
      fehlversuche = [];
      await writeFile(datei + '.neu', JSON.stringify(stand), { mode: 0o600 });
      await rename(datei + '.neu', datei);
    },
    async entferne() { stand = null; fehlversuche = []; await rm(datei, { force: true }); },
    // Liefert { zeichen } bei Erfolg, sonst { gesperrt }: true heisst, es läuft gerade eine Pause
    anmelden(pin) {
      const t = jetzt();
      fehlversuche = fehlversuche.filter((z) => t - z < PAUSE);
      if (!stand || fehlversuche.length >= VERSUCHE) return { gesperrt: !!stand };
      if (typeof pin !== 'string' || !gleich(hash(pin, stand.salz), Buffer.from(stand.hash, 'hex'))) { fehlversuche.push(t); return { gesperrt: false }; }
      fehlversuche = [];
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
