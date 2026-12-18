// LinkedIn Post Generator als SharePoint-Webpart und persönliche Teams-App.
// Zeichnet die Oberfläche aus prototype/ und setzt vorher die Laufzeit für Microsoft 365 ein:
// Claude mit dem Schlüssel der Person, Daten im App-Ordner ihres OneDrive.
import { Version } from '@microsoft/sp-core-library';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import type { MSGraphClientV3 } from '@microsoft/sp-http';
import Anthropic from '@anthropic-ai/sdk';
import { HUELLE, STIL } from '../../oberflaeche/huelle.js';
import { oeffneSpeicher } from '../../m365/speicher.js';
import { baueLaufzeit } from '../../m365/laufzeit-m365.js';

const SCHRIFT = 'https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;600;700;800;900&display=swap';

// Graph liefert Dateiinhalte je nach Antwort als Objekt, Text oder Blob
async function alsJson(wert: unknown): Promise<unknown> {
  if (typeof Blob !== 'undefined' && wert instanceof Blob) return JSON.parse(await wert.text());
  if (typeof wert === 'string') return JSON.parse(wert);
  return wert;
}

export default class PostGeneratorWebPart extends BaseClientSideWebPart<Record<string, never>> {
  private gestartet = false;

  public render(): void {
    if (this.gestartet) return;
    this.gestartet = true;
    if (!document.querySelector('link[data-post-generator]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = SCHRIFT; link.setAttribute('data-post-generator', '');
      document.head.appendChild(link);
      const stil = document.createElement('style');
      stil.textContent = STIL;
      document.head.appendChild(stil);
    }
    this.domElement.innerHTML = HUELLE;
    this.starte().catch((e: Error) => {
      this.domElement.textContent = 'Die App konnte nicht starten: ' + (e && e.message ? e.message : String(e));
    });
  }

  private async starte(): Promise<void> {
    const client: MSGraphClientV3 = await this.context.msGraphClientFactory.getClient('3');
    const graph = {
      get: async (url: string) => alsJson(await client.api(url).get()),
      put: (url: string, body: string) => client.api(url).header('Content-Type', 'application/json').put(body),
      delete: (url: string) => client.api(url).delete(),
    };
    const laufzeit = baueLaufzeit({
      speicher: oeffneSpeicher(graph),
      neuerClient: (apiKey: string) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true }),
    });
    (window as unknown as { claude: unknown }).claude = laufzeit;
    await import(/* webpackChunkName: "oberflaeche" */ '../../oberflaeche/app.js');
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }
}
