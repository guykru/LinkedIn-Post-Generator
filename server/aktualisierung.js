// Zeigt laufende und neueste Version und bittet den Rechner um ein Update.
// Der Container kann sich nicht selbst neu bauen. Er legt nur die leere Datei «anfrage» ab, die Arbeit macht aktualisieren.ps1
// auf dem Rechner und schreibt das Ergebnis nach «stand.json».
import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const LISTE = 'https://api.github.com/repos/guykru/linkedin-post-generator/commits?sha=main&per_page=50';
const HOECHSTDAUER = 15 * 60_000;

const kurz = (sha) => sha.slice(0, 7);
const alsVersion = (c) => ({ version: kurz(c.sha), titel: c.commit.message.split('\n')[0], datum: c.commit.committer.date });

export async function oeffneAktualisierung({ ordner, fetch = globalThis.fetch, jetzt = Date.now }) {
  const anfrage = join(ordner, 'anfrage');
  let commits = null, geholt = -Infinity;

  async function holeCommits() {
    if (jetzt() - geholt < 60_000) return commits;
    geholt = jetzt();
    try {
      const res = await fetch(LISTE, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'linkedin-post-generator' }, signal: AbortSignal.timeout(10_000) });
      commits = res.ok ? await res.json() : null;
    } catch { commits = null; }
    return commits;
  }
  async function liesStand() {
    try { return JSON.parse((await readFile(join(ordner, 'stand.json'), 'utf8')).replace(/^\ufeff/, '')); } catch { return null; }
  }
  async function status() {
    const [stand, liste, angefordert] = await Promise.all([liesStand(), holeCommits(), access(anfrage).then(() => true, () => false)]);
    const stelle = stand && liste ? liste.findIndex((c) => c.sha === stand.version) : -1;
    return {
      eingerichtet: !!stand,
      laufend: stand && (stelle >= 0 ? alsVersion(liste[stelle]) : { version: kurz(stand.version), titel: null, datum: null }),
      neueste: liste?.length ? alsVersion(liste[0]) : null,
      // null heisst: kein Vergleich möglich, etwa weil GitHub einen eben erst erschienenen Stand noch nicht meldet
      neu: stelle >= 0 ? stelle > 0 : null,
      neuerungen: stelle >= 0 ? liste.slice(0, stelle).map((c) => alsVersion(c).titel) : null,
      angefordert,
      laeuft: !!stand?.laeuft && jetzt() - Date.parse(stand.zeit) < HOECHSTDAUER,
      letzter: stand && !stand.laeuft ? { ok: stand.ok, meldung: stand.meldung, zeit: stand.zeit } : null,
    };
  }
  async function anfordern() {
    await writeFile(anfrage, '');
    return status();
  }
  return { status, anfordern };
}
