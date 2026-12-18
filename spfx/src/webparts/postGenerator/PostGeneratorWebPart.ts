// LinkedIn Post Generator als SharePoint-Webpart und persönliche Teams-App.
// Zeichnet die Oberfläche aus prototype/ und setzt vorher die Laufzeit für Microsoft 365 ein:
// Claude mit dem Schlüssel der Person, Daten im App-Ordner ihres OneDrive.
import { Version } from '@microsoft/sp-core-library';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import type { MSGraphClientV3 } from '@microsoft/sp-http';
import Anthropic from '@anthropic-ai/sdk';
import { HUELLE, STIL } from '../../oberflaeche/huelle.js';
import { oeffneSpeicher } from '../../m365/speicher.js';
import { baueGraph } from '../../m365/graph.js';
import { baueLaufzeit } from '../../m365/laufzeit-m365.js';
import { geraeteschluesselAusIndexedDb } from '../../m365/tresor.js';

export default class PostGeneratorWebPart extends BaseClientSideWebPart<Record<string, never>> {
  private gestartet = false;

  public render(): void {
    if (this.gestartet) return;
    this.gestartet = true;
    // Gestaltung und Schrift (im Paket, ohne Anfrage an Google) einmal pro Seite
    if (!document.querySelector('style[data-post-generator]')) {
      const stil = document.createElement('style');
      stil.setAttribute('data-post-generator', '');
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
    const graph = baueGraph(client);
    const laufzeit = baueLaufzeit({
      speicher: oeffneSpeicher(graph, { geraeteschluessel: geraeteschluesselAusIndexedDb() }),
      neuerClient: (apiKey: string) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true }),
    });
    (window as unknown as { claude: unknown }).claude = laufzeit;
    await import(/* webpackChunkName: "oberflaeche" */ '../../oberflaeche/app.js');
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }
}
