// Dünne Hülle um MSGraphClientV3 in der Form, die speicher.js erwartet: { get(url), put(url, body), delete(url) }.
// Dateiinhalte immer als Text holen: OneDrive liefert JSON-Dateien oft als application/octet-stream,
// dann gäbe der Graph-Client sonst einen Stream statt eines Objekts zurück.
export function baueGraph(client) {
  return {
    async get(url) {
      if (url.endsWith(':/content')) {
        const text = await client.api(url).responseType('text').get();
        return JSON.parse(text);
      }
      return client.api(url).get();
    },
    put: (url, body) => client.api(url).header('Content-Type', 'application/json').put(body),
    delete: (url) => client.api(url).delete(),
  };
}
