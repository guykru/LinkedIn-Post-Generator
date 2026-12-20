import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { MODELL } from './model';
import { bucheVerbrauch, mitFortsetzung, pruefeEnde, type Nachricht, type Verbrauch } from './antwort';
import type { Ki } from './typen';

/**
 * Bucht den Verbrauch eines Stroms, der nicht regulär zu Ende kam: den letzten gemeldeten Stand, für die Ausgabe
 * mindestens eine Schätzung aus den schon gestreamten Zeichen. Ohne Meldung und ohne Text hat der Aufruf nichts gekostet.
 */
function abgebrochen(verbrauch: Verbrauch, strom: { currentMessage?: { usage?: unknown } | undefined }, zeichen: number) {
  const u = strom.currentMessage?.usage as Parameters<typeof bucheVerbrauch>[1];
  if (u || zeichen) bucheVerbrauch(verbrauch, u, zeichen);
}

/**
 * Lehnt Claude Fable 5.2 eine Anfrage aus Sicherheitsgründen ab, springt bei Anthropic ein Ausweichmodell ein, im
 * selben Aufruf. Wie in der Docker- und der Teams-Version. Bezahlt wird das Ausweichmodell zu seinem eigenen Preis.
 */
const AUSWEICH: Pick<Anthropic.Beta.MessageCreateParams, 'betas' | 'fallbacks'> = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };

/** KI-Zugang mit dem Schlüssel einer Firma. Der Schlüssel bleibt in diesem Objekt und wird nie protokolliert. */
export function kiMitSchluessel(schluessel: string): Ki {
  const client = new Anthropic({ apiKey: schluessel, maxRetries: 1, timeout: 280_000 });
  return {
    async text({ prompt, maxTokens, stufe, websuche, verbrauch, quellen }) {
      // Gestreamt, damit lange Antworten nicht an einer Zeitgrenze scheitern. Pausierte Suchen werden fortgesetzt,
      // der Verbrauch aller Runden wird summiert.
      return mitFortsetzung(async (messages, container) => {
        const strom = client.beta.messages.stream({
          ...AUSWEICH,
          model: MODELL,
          max_tokens: maxTokens,
          output_config: { effort: stufe },
          messages: messages as Anthropic.Beta.BetaMessageParam[],
          ...(container ? { container } : {}),
          ...(websuche ? { tools: [{ type: 'web_search_20260318' as const, name: 'web_search' as const, max_uses: 8 }] } : {}),
        });
        let zeichen = 0;
        strom.on('text', (t) => { zeichen += t.length; });
        let antwort: Anthropic.Beta.BetaMessage;
        try {
          antwort = await strom.finalMessage();
        } catch (e) {
          abgebrochen(verbrauch, strom, zeichen);
          throw e;
        }
        bucheVerbrauch(verbrauch, antwort.usage);
        return antwort as unknown as Nachricht;
      }, prompt, quellen);
    },
    async *strom({ prompt, maxTokens, stufe, verbrauch }) {
      const strom = client.beta.messages.stream({ ...AUSWEICH, model: MODELL, max_tokens: maxTokens, output_config: { effort: stufe }, messages: [{ role: 'user', content: prompt }] });
      // Fehler kommen über die Schleife unten an. So meldet ein Abbruch keinen unbehandelten Fehler.
      strom.done().catch(() => {});
      let zeichen = 0;
      let fertig = false;
      try {
        for await (const e of strom) {
          if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
            zeichen += e.delta.text.length;
            yield e.delta.text;
          }
        }
        const antwort = await strom.finalMessage();
        fertig = true;
        bucheVerbrauch(verbrauch, antwort.usage);
        // Ein abgeschnittener Text wird nicht gespeichert
        pruefeEnde(antwort.stop_reason);
      } finally {
        if (!fertig) {
          abgebrochen(verbrauch, strom, zeichen);
          strom.abort();
        }
      }
    },
    async pruefen() {
      await client.models.retrieve(MODELL);
    },
  };
}
