// Verschlüsselt den Anthropic-Schlüssel, bevor er im OneDrive landet. Jedes Gerät legt dort seine eigene Kopie ab. Der Geräteschlüssel (AES-GCM, 256 Bit) entsteht
// im Browser von Teams, lässt sich nicht auslesen und bleibt auf diesem Gerät (IndexedDB). Die Datei im OneDrive
// allein nützt darum niemandem: keinem Admin, keinem synchronisierten Gerät, keiner Kopie.
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const neuerGeraeteschluessel = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

export async function verschluessle(geraeteschluessel, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const daten = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, geraeteschluessel, new TextEncoder().encode(text));
  return { v: 1, iv: b64(iv), daten: b64(daten) };
}

// Fingerabdruck (SHA-256) des Anthropic-Schlüssels. Daran erkennt ein Gerät, ob die Kopien der anderen Geräte
// denselben Schlüssel enthalten, ohne sie lesen zu können. Aus dem Fingerabdruck lässt sich der Schlüssel nicht gewinnen.
export async function fingerabdruck(text) {
  return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

// null, wenn die Datei von einem anderen Gerät stammt oder verändert wurde
export async function entschluessle(geraeteschluessel, datei) {
  try {
    const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(datei.iv) }, geraeteschluessel, bytes(datei.daten));
    return new TextDecoder().decode(klar);
  } catch { return null; }
}

// Holt den Geräteschlüssel aus IndexedDB oder legt ihn beim ersten Mal an. Nur im Browser.
export function geraeteschluesselAusIndexedDb(name = 'linkedin-post-generator') {
  let offen = null;
  const anfrage = (r) => new Promise((ok, nein) => { r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
  return () => offen || (offen = (async () => {
    const o = indexedDB.open(name, 1);
    o.onupgradeneeded = () => o.result.createObjectStore('tresor');
    const db = await anfrage(o);
    const vorhanden = await anfrage(db.transaction('tresor').objectStore('tresor').get('geraet'));
    if (vorhanden) return vorhanden;
    const neu = await neuerGeraeteschluessel();
    await anfrage(db.transaction('tresor', 'readwrite').objectStore('tresor').put(neu, 'geraet'));
    return neu;
  })().catch((e) => { offen = null; throw e; }));
}
