// Ersatz für die Claude-Laufzeit (window.claude), wenn die Seite auf einem eigenen Server läuft.
(() => {
  const fehler = (code, message) => Object.assign(new Error(message), { code });

  async function sample(prompt, { onText, webSearch, modelTier } = {}) {
    let res;
    try {
      res = await fetch('api/sample', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, webSearch: !!webSearch, modelTier }) });
    } catch { throw fehler('keine_verbindung', 'Der Server ist nicht erreichbar. Läuft das Surface, und bist du im selben Netz?'); }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let rest = '', text = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
        const zeilen = rest.split('\n');
        rest = zeilen.pop();
        for (const zeile of zeilen.filter(Boolean)) {
          const o = JSON.parse(zeile);
          if (o.error) throw fehler(o.error.code, o.error.message);
          if (o.delta) { text += o.delta; if (onText) onText({ text }); }
          if (typeof o.text === 'string') return Array.isArray(o.quellen) ? { text: o.text, quellen: o.quellen } : { text: o.text };
        }
        if (done) break;
      }
    } catch (e) { if (e.code) throw e; }
    throw fehler('unterbrochen', 'Die Verbindung zum Server wurde unterbrochen. Versuche es noch einmal.');
  }
  sample.limits = async () => ({ webSearch: true });

  async function frage(pfad, method, body, kopf = {}) {
    let o;
    try {
      const res = await fetch(pfad, { method, headers: body ? { 'content-type': 'application/json', ...kopf } : {}, body: body && JSON.stringify(body) });
      o = await res.json();
    } catch { throw fehler('keine_verbindung', 'Der Server ist nicht erreichbar.'); }
    if (o.error) throw fehler(o.error.code, o.error.message);
    return o;
  }
  // Gibt es nur beim Betrieb auf dem eigenen Server. Der Schlüssel selbst kommt nie zurück in den Browser.
  const einstellungen = {
    status: () => frage('api/schluessel', 'GET'),
    speichern: (wert) => frage('api/schluessel', 'PUT', { schluessel: wert }),
    entfernen: () => frage('api/schluessel', 'DELETE'),
    version: () => frage('api/aktualisierung', 'GET'),
    aktualisieren: () => frage('api/aktualisierung', 'POST'),
    verbrauch: () => frage('api/verbrauch', 'GET'),
    setzeKi: (wert) => frage('api/verbrauch', 'PUT', wert),
    pin: {
      status: () => frage('api/pin', 'GET'),
      anmelden: (pin) => frage('api/pin', 'POST', { pin }),
      setzen: (pin) => frage('api/pin', 'PUT', { pin }),
      entfernen: () => frage('api/pin', 'DELETE'),
    },
  };

  // Gleiche Form wie der Speicher in Claude, damit die App beide gleich benutzen kann
  const daten = (method, pfad, wert) => frage('api/daten/' + pfad, method, wert);
  const db = {
    doc: (pfad) => ({
      async get() { const { wert } = await daten('GET', pfad); return { exists: wert !== null, data: () => wert }; },
      set: (wert) => daten('PUT', pfad, wert),
      // Legt nur an, was es noch nicht gibt. true, wenn dieses Gerät das erste war.
      anlegen: async (wert) => !!(await frage('api/daten/' + pfad, 'PUT', wert, { 'if-none-match': '*' })).neu,
      delete: () => daten('DELETE', pfad),
    }),
    collection: (pfad) => ({
      async get() { const { werte } = await daten('GET', pfad); return { docs: werte.map((w) => ({ data: () => w })) }; },
    }),
  };
  // Ohne Anmeldung gibt es nur einen gemeinsamen Benutzer
  const user = { id: async () => 'lokal' };

  const downloads = {
    async save({ filename, data }) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    },
  };

  // Über http gibt der Browser die Zwischenablage nicht frei, deshalb der ältere Weg über ein Textfeld.
  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) {
      const feld = document.createElement('textarea');
      feld.value = text; feld.style.position = 'fixed'; feld.style.opacity = '0';
      document.body.append(feld); feld.select();
      const ok = document.execCommand('copy');
      feld.remove();
      if (!ok) throw new Error('Kopieren nicht möglich');
    } } });
  }

  const angebot = { sample, downloads, db, user };
  window.claude = { einstellungen, use: async (name) => angebot[name] || null };
})();
