// Speicher im App-Ordner des OneDrive der angemeldeten Person (Microsoft Graph, Recht Files.ReadWrite.AppFolder).
// Gleiche Form wie der Speicher in Claude und auf dem Server, damit app.js alle gleich benutzen kann.
import { ENTWUERFE, IDEEN_LISTE, pruefungFuer } from '../oberflaeche/pfade.js';
import { entschluessle, fingerabdruck, verschluessle } from './tresor.js';

const fehler = (code, message) => Object.assign(new Error(message), { code });
const GRUPPE = 5;
const KOPIEN = 10; // höchstens so viele Geräte mit eigener Kopie des Anthropic-Schlüssels
const FREIGABE = 'Die Verwaltung muss im SharePoint Admin Center unter API-Zugriff die Berechtigung Files.ReadWrite.AppFolder bestätigen.';

// graph: { get(url), put(url, body), delete(url) }, Fehler tragen statusCode
// geraeteschluessel: () => Promise<CryptoKey>. Ohne ihn liegt der Anthropic-Schlüssel lesbar im OneDrive (nur in Tests).
/** @param {any} graph @param {{ ordner?: string, geraeteschluessel?: (() => Promise<CryptoKey>) | null }} [optionen] */
export function oeffneSpeicher(graph, { ordner = 'linkedin-post-generator', geraeteschluessel = null } = {}) {
  const url = (name, rest = 'content') => `/me/drive/special/approot:/${encodeURIComponent(ordner)}/${name.split('/').map(encodeURIComponent).join('/')}:/${rest}`;
  const ORDNER = { [ENTWUERFE]: 'entwuerfe', [IDEEN_LISTE]: 'ideen' };
  const dateiname = (pfad) => {
    const liste = Object.keys(ORDNER).find((l) => pfad.startsWith(l + '/'));
    return (liste ? ORDNER[liste] + '/' + pfad.slice(liste.length + 1) : pfad.replaceAll('/', '~')) + '.json';
  };

  async function rufe(fn, { fehltErlaubt = false } = {}) {
    try { return await fn(); } catch (e) {
      const status = e && e.statusCode;
      if (status === 404 && fehltErlaubt) return null;
      if (status === 401 || status === 403) throw fehler('keine_freigabe', FREIGABE);
      throw fehler('keine_verbindung', 'OneDrive ist gerade nicht erreichbar. Versuche es noch einmal.');
    }
  }
  const lies = (name) => rufe(() => graph.get(url(name)), { fehltErlaubt: true });
  const schreibe = (name, wert) => rufe(() => graph.put(url(name), JSON.stringify(wert)));
  const loesche = (name) => rufe(() => graph.delete(url(name)), { fehltErlaubt: true });

  const db = {
    doc(pfad) {
      const pruefe = pruefungFuer(pfad);
      return {
        async get() {
          if (!pruefe) throw fehler('ungueltig', 'Diese Daten gibt es nicht.');
          const wert = await lies(dateiname(pfad));
          return { exists: wert !== null, data: () => wert };
        },
        async set(wert) {
          if (!pruefe || !pruefe(wert)) throw fehler('ungueltig', 'Diese Daten lassen sich so nicht speichern.');
          await schreibe(dateiname(pfad), wert);
        },
        // Legt nur an, was es noch nicht gibt. true, wenn dieses Gerät das erste war.
        async anlegen(wert) {
          if (!pruefe || !pruefe(wert)) throw fehler('ungueltig', 'Diese Daten lassen sich so nicht speichern.');
          const name = dateiname(pfad);
          if (await lies(name) !== null) return false;
          return rufe(async () => {
            try { await graph.put(url(name) + '?@microsoft.graph.conflictBehavior=fail', JSON.stringify(wert)); return true; } catch (e) {
              if (e && (e.statusCode === 409 || e.statusCode === 412)) return false;
              throw e;
            }
          });
        },
        async delete() {
          if (!pruefe) throw fehler('ungueltig', 'Diese Daten gibt es nicht.');
          await loesche(dateiname(pfad));
        },
      };
    },
    collection(pfad) {
      return {
        async get() {
          const ablage = ORDNER[pfad];
          if (!ablage) throw fehler('ungueltig', 'Diese Daten gibt es nicht.');
          // Graph liefert die Liste seitenweise (rund 200 Einträge). Alle Seiten holen, sonst fehlen ältere Entwürfe.
          const namen = [];
          let seite = await rufe(() => graph.get(url(ablage, 'children')), { fehltErlaubt: true });
          for (let n = 0; seite && n < 100; n++) {
            namen.push(...(seite.value || []).map((k) => k.name).filter((x) => /^[\w-]{1,40}\.json$/.test(x)));
            const weiter = seite['@odata.nextLink'];
            seite = weiter ? await rufe(() => graph.get(weiter)) : null;
          }
          // In kleinen Gruppen, damit Microsoft nicht bremst. Eine unlesbare Datei fehlt nur selbst, statt alles zu verhindern.
          const werte = []; let uebersprungen = 0;
          for (let i = 0; i < namen.length; i += GRUPPE) {
            const teil = await Promise.allSettled(namen.slice(i, i + GRUPPE).map((n) => lies(ablage + '/' + n)));
            for (const r of teil) {
              if (r.status === 'fulfilled') { if (r.value && typeof r.value === 'object') werte.push(r.value); }
              else if (r.reason && r.reason.code === 'keine_freigabe') throw r.reason;
              else uebersprungen++;
            }
          }
          return { docs: werte.map((w) => ({ data: () => w })), uebersprungen };
        },
      };
    },
  };

  const datei = (name) => ({ lies: () => lies(name), setze: (wert) => schreibe(name, wert) });
  // schluessel.json: { v: 2, kopien: [{ iv, daten, fp, zeit }] }, eine verschlüsselte Kopie je Gerät. Jedes Gerät
  // erkennt seine eigene daran, dass sein Geräteschlüssel sie öffnet. fp ist der Fingerabdruck des Anthropic-Schlüssels.
  const kopienAus = (o) => {
    if (!o) return [];
    if (o.v === 2 && Array.isArray(o.kopien)) return o.kopien.filter((k) => k && typeof k.iv === 'string' && typeof k.daten === 'string');
    if (o.v === 1) return [{ iv: o.iv, daten: o.daten }];
    return [];
  };
  // Liest die eigene Kopie. Ergebnis: { wert, kopien, eigene } (eigene = Index oder -1)
  async function eigeneKopie(o) {
    const kopien = kopienAus(o);
    const k = await geraeteschluessel();
    for (let i = 0; i < kopien.length; i++) {
      const wert = await entschluessle(k, kopien[i]);
      if (wert !== null) return { wert, kopien, eigene: i };
    }
    return { wert: null, kopien, eigene: -1 };
  }
  async function schreibeKopie(wert, kopien, eigene) {
    const fp = await fingerabdruck(wert);
    // Andere Geräte behalten ihre Kopie nur, wenn sie denselben Schlüssel enthält. Ein neuer Schlüssel gilt sonst
    // nur hier, und die anderen Geräte fragen einmal danach.
    const andere = kopien.filter((k, i) => i !== eigene && k.fp === fp);
    const neu = { ...(await verschluessle(await geraeteschluessel(), wert)), fp, zeit: Date.now() };
    delete neu.v;
    const alle = [...andere, neu].sort((x, y) => (x.zeit || 0) - (y.zeit || 0)).slice(-KOPIEN);
    await schreibe('schluessel.json', { v: 2, kopien: alle });
  }
  const schluessel = {
    async lies() {
      const o = await lies('schluessel.json');
      if (!o) return null;
      if (typeof o.schluessel === 'string') {
        // Von früher noch lesbar gespeichert: gleich verschlüsseln
        if (geraeteschluessel) await schreibeKopie(o.schluessel, [], -1);
        return o.schluessel;
      }
      if (!geraeteschluessel) return null;
      const { wert, kopien, eigene } = await eigeneKopie(o);
      // Kopie aus der Zeit mit nur einem Gerät: in die neue Form bringen, damit sie neben anderen Geräten bestehen bleibt
      if (wert !== null && !kopien[eigene].fp) await schreibeKopie(wert, kopien, eigene);
      return wert;
    },
    // true, wenn ein Schlüssel da ist, aber nur auf anderen Geräten verschlüsselt wurde
    async anderesGeraet() {
      const o = await lies('schluessel.json');
      if (!geraeteschluessel || !kopienAus(o).length) return false;
      return (await eigeneKopie(o)).wert === null;
    },
    async setze(wert) {
      if (!geraeteschluessel) return schreibe('schluessel.json', { schluessel: wert });
      const { kopien, eigene } = await eigeneKopie(await lies('schluessel.json'));
      await schreibeKopie(wert, kopien, eigene);
    },
    // Entfernt den Schlüssel auf allen Geräten
    loesche: () => loesche('schluessel.json'),
  };
  // Modell und Monatslimit, und der Verbrauch je Monat und Modell (für die Kostenbremse)
  return { db, schluessel, ki: datei('ki.json'), verbrauch: datei('verbrauch.json') };
}
