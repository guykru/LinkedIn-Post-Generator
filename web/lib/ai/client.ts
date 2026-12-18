import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { MODELL } from './model';
import type { Ki } from './typen';

/** KI-Zugang mit dem Schlüssel einer Firma. Der Schlüssel bleibt in diesem Objekt und wird nie protokolliert. */
export function kiMitSchluessel(schluessel: string): Ki {
  const client = new Anthropic({ apiKey: schluessel, maxRetries: 1, timeout: 110_000 });
  return {
    async text({ prompt, maxTokens, websuche }) {
      const antwort = await client.messages.create({
        model: MODELL,
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: prompt }],
        ...(websuche ? { tools: [{ type: 'web_search_20250305' as const, name: 'web_search' as const, max_uses: 5 }] } : {}),
      });
      return antwort.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    },
    async *strom({ prompt, maxTokens }) {
      const strom = client.messages.stream({ model: MODELL, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] });
      for await (const e of strom) {
        if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') yield e.delta.text;
      }
    },
    async pruefen() {
      await client.models.retrieve(MODELL);
    },
  };
}
