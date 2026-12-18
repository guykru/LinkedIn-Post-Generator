import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { MODELL } from './model';
import { mitFortsetzung, pruefeEnde, type Nachricht } from './antwort';
import type { Ki } from './typen';

/** KI-Zugang mit dem Schlüssel einer Firma. Der Schlüssel bleibt in diesem Objekt und wird nie protokolliert. */
export function kiMitSchluessel(schluessel: string): Ki {
  const client = new Anthropic({ apiKey: schluessel, maxRetries: 1, timeout: 280_000 });
  return {
    async text({ prompt, maxTokens, websuche }) {
      // Gestreamt, damit lange Antworten nicht an einer Zeitgrenze scheitern. Pausierte Suchen werden fortgesetzt.
      return mitFortsetzung(async (messages, container) => {
        const strom = client.messages.stream({
          model: MODELL,
          max_tokens: maxTokens,
          messages: messages as Anthropic.MessageParam[],
          ...(container ? { container } : {}),
          ...(websuche ? { tools: [{ type: 'web_search_20260318' as const, name: 'web_search' as const, max_uses: 8 }] } : {}),
        });
        return (await strom.finalMessage()) as unknown as Nachricht;
      }, prompt);
    },
    async *strom({ prompt, maxTokens }) {
      const strom = client.messages.stream({ model: MODELL, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] });
      for await (const e of strom) {
        if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') yield e.delta.text;
      }
      // Ein abgeschnittener Text wird nicht gespeichert
      pruefeEnde((await strom.finalMessage()).stop_reason);
    },
    async pruefen() {
      await client.models.retrieve(MODELL);
    },
  };
}
