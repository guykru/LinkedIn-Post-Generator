// Machbarkeitstest (Task 1 im Bauplan Stufe 1b): prüft im eigenen Mandanten, ob Claude, OneDrive und die Schrift erreichbar sind.
import { Version } from '@microsoft/sp-core-library';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';

export default class PostGeneratorWebPart extends BaseClientSideWebPart<Record<string, never>> {
  public render(): void {
    this.domElement.innerHTML = `
      <div style="font-family:sans-serif;padding:16px;max-width:640px">
        <h2>LinkedIn Post Generator: Machbarkeitstest</h2>
        <p>Anthropic-API-Schlüssel (wird nicht gespeichert):</p>
        <input type="password" data-id="schluessel" style="width:100%;padding:6px" autocomplete="off">
        <p>
          <button data-id="claude">Claude testen</button>
          <button data-id="onedrive">OneDrive testen</button>
          <button data-id="schrift">Schrift testen</button>
        </p>
        <pre data-id="ausgabe" style="white-space:pre-wrap;background:#f3f3f3;padding:8px"></pre>
      </div>`;
    const el = (id: string): HTMLElement => this.domElement.querySelector(`[data-id="${id}"]`) as HTMLElement;
    const melde = (text: string): void => { el('ausgabe').textContent += text + '\n'; };
    el('claude').addEventListener('click', () => { this.testeClaude((el('schluessel') as HTMLInputElement).value.trim()).then(melde, (e) => melde('Claude: FEHLER ' + String(e))); });
    el('onedrive').addEventListener('click', () => { this.testeOneDrive().then(melde, (e) => melde('OneDrive: FEHLER ' + String(e && (e.statusCode || e.message) || e))); });
    el('schrift').addEventListener('click', () => { this.testeSchrift().then(melde, (e) => melde('Schrift: FEHLER ' + String(e))); });
  }

  private async testeClaude(schluessel: string): Promise<string> {
    if (!schluessel) return 'Claude: bitte zuerst den Schlüssel eingeben';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': schluessel,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: 'claude-fable-5-2', max_tokens: 50, messages: [{ role: 'user', content: 'Antworte nur mit: Verbindung steht' }] }),
    });
    const o = await res.json();
    return `Claude: Status ${res.status}, ${o.content ? o.content.map((b: { text?: string }) => b.text || '').join('') : JSON.stringify(o.error)}`;
  }

  private async testeOneDrive(): Promise<string> {
    const graph = await this.context.msGraphClientFactory.getClient('3');
    const pfad = '/me/drive/special/approot:/linkedin-post-generator/test.json:/content';
    const wert = { zeit: new Date().toISOString() };
    await graph.api(pfad).put(JSON.stringify(wert));
    const zurueck = await graph.api(pfad).get();
    return 'OneDrive: geschrieben und gelesen ' + JSON.stringify(zurueck);
  }

  private async testeSchrift(): Promise<string> {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;700&display=swap';
    document.head.appendChild(link);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await document.fonts.load('16px "Schibsted Grotesk"');
    return 'Schrift: ' + (document.fonts.check('16px "Schibsted Grotesk"') ? 'geladen' : 'NICHT geladen');
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }
}
