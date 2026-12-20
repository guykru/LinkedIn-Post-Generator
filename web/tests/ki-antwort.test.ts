import { expect, test } from 'vitest';
import { KiAbbruch, mitFortsetzung, pruefeEnde } from '@/lib/ai/antwort';

type N = Parameters<Parameters<typeof mitFortsetzung>[0]> extends never ? never : Awaited<ReturnType<Parameters<typeof mitFortsetzung>[0]>>;
const text = (t: string, stop_reason = 'end_turn'): N => ({ content: [{ type: 'text', text: t }], stop_reason });

function folge(...antworten: N[]) {
  const anfragen: unknown[][] = [];
  return { anfragen, rufe: async (messages: unknown[]) => { anfragen.push(structuredClone(messages)); return antworten.shift()!; } };
}

test('vollständige Antwort: der Text kommt zurück', async () => {
  const f = folge(text('Hallo'));
  expect(await mitFortsetzung(f.rufe, 'Auftrag')).toBe('Hallo');
  expect(f.anfragen[0]).toEqual([{ role: 'user', content: 'Auftrag' }]);
});

test('pausierte Websuche wird fortgesetzt, nur der Text nach dem letzten Suchschritt zählt', async () => {
  const f = folge(
    { content: [{ type: 'text', text: 'Ich suche mal.' }, { type: 'server_tool_use' }], stop_reason: 'pause_turn' },
    { content: [{ type: 'web_search_tool_result' }, { type: 'text', text: '{"themen":[]}' }], stop_reason: 'end_turn' },
  );
  expect(await mitFortsetzung(f.rufe, 'Suche')).toBe('{"themen":[]}');
  expect(f.anfragen[1]).toHaveLength(2);
  expect((f.anfragen[1][1] as { role: string }).role).toBe('assistant');
});

test('abgeschnittene Antwort und Ablehnung werden zu eigenen Fehlern', async () => {
  await expect(mitFortsetzung(folge(text('{"varianten":[', 'max_tokens')).rufe, 'x')).rejects.toMatchObject({ grund: 'zu_lang' });
  await expect(mitFortsetzung(folge(text('', 'refusal')).rufe, 'x')).rejects.toMatchObject({ grund: 'abgelehnt' });
  await expect(mitFortsetzung(folge(text('', 'refusal')).rufe, 'x')).rejects.toBeInstanceOf(KiAbbruch);
});

test('eine Suche, die nie fertig wird, endet nach fünf Fortsetzungen', async () => {
  const pause = (): N => ({ content: [{ type: 'server_tool_use' }], stop_reason: 'pause_turn' });
  const f = folge(pause(), pause(), pause(), pause(), pause(), pause(), pause());
  await expect(mitFortsetzung(f.rufe, 'x')).rejects.toMatchObject({ grund: 'suche_zu_lang' });
  expect(f.anfragen).toHaveLength(6);
});

test('pruefeEnde: ein Strom, der bei der Obergrenze endet, gilt als unvollständig', () => {
  expect(() => pruefeEnde('max_tokens')).toThrow(KiAbbruch);
  expect(() => pruefeEnde('end_turn')).not.toThrow();
});

test('die Adressen der Suchtreffer aller Runden landen in quellen', async () => {
  const f = folge(
    { content: [{ type: 'server_tool_use' }, { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://a.ch/1' }] } as never], stop_reason: 'pause_turn' },
    { content: [{ type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://b.ch/2' }] } as never, { type: 'text', text: '{}' }], stop_reason: 'end_turn' },
  );
  const quellen: string[] = [];
  expect(await mitFortsetzung(f.rufe, 'Suche', quellen)).toBe('{}');
  expect(quellen).toEqual(['https://a.ch/1', 'https://b.ch/2']);
});
