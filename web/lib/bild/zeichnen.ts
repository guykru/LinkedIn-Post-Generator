// Bild zum Post (1200×1200) und Karussell-Folien (1080×1350). Aus dem Prototyp übernommen.
// Farben, Schrift und Platz des Logos kommen aus der Bildvorlage der Firma, die Vorgabe ist der flexunite-Look.
import { fotoAusschnitt, schriftfarbeAuf, wrapText, type Einstellungen, type Folie } from '@/lib/post-logic';

const BILD = { size: 1200, pad: 96 };
export const FOLIE = { w: 1080, h: 1350, pad: 88 };
const SCHRIFTEN: Record<string, string> = {
  'Schibsted Grotesk': '"Schibsted Grotesk", system-ui, sans-serif',
  Serif: 'Georgia, "Times New Roman", serif',
  Mono: 'ui-monospace, Consolas, "Courier New", monospace',
};

export type Serie = { name: string; nr: number } | null | undefined;
type Bildvorgaben = Pick<Einstellungen, 'bildAkzent' | 'bildGrund' | 'bildLogo' | 'bildSchrift' | 'signatur'>;
interface V { bg: string; green: string; white: string; font: string; marke: string; unten: boolean; rechts: boolean }

/** Die Schrift der Seite, damit die Wortmarke wie im Logo aussieht, auch wenn Next den Namen der Schrift ändert. */
function seitenschrift(): string {
  const f = typeof document !== 'undefined' ? getComputedStyle(document.body).fontFamily : '';
  return f || SCHRIFTEN['Schibsted Grotesk'];
}

function vorlage(e: Bildvorgaben): V {
  const marke = seitenschrift();
  return {
    bg: e.bildGrund, green: e.bildAkzent, white: schriftfarbeAuf(e.bildGrund),
    font: e.bildSchrift === 'Schibsted Grotesk' || !SCHRIFTEN[e.bildSchrift] ? marke : SCHRIFTEN[e.bildSchrift],
    marke, unten: e.bildLogo.startsWith('unten'), rechts: e.bildLogo.endsWith('rechts'),
  };
}

async function schriftenLaden(v: V, groessen: string[]) {
  try { await Promise.all(groessen.map((g) => document.fonts.load(`${g} ${v.marke}`))); } catch { /* Ersatzschrift */ }
}

function grund(ctx: CanvasRenderingContext2D, v: V, w: number, h: number, mx: number, my: number) {
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
  ctx.fillStyle = v.bg; ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * mx, h * my, 0, w * mx, h * my, w * 0.75);
  g.addColorStop(0, v.green + '24'); g.addColorStop(1, v.green + '00');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function zeichneX(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, v: V) {
  const u = s / 40;
  ctx.strokeStyle = v.green; ctx.fillStyle = v.green; ctx.lineWidth = 4.5 * u;
  ctx.beginPath(); ctx.moveTo(x + 7 * u, y + 9 * u); ctx.lineTo(x + 27 * u, y + 30 * u);
  ctx.moveTo(x + 34 * u, y + 5 * u); ctx.lineTo(x + 7 * u, y + 34 * u); ctx.stroke();
  for (const [rx, ry] of [[2, 4], [29, 0], [2, 29], [22, 25]]) ctx.fillRect(x + rx * u, y + ry * u, 10 * u, 10 * u);
}

/** Wortmarke fle + X + unite, y ist die Grundlinie. Mit rechts endet sie bei x. */
function zeichneLogo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, v: V, rechts: boolean) {
  ctx.font = `800 ${size}px ${v.marke}`; ctx.fillStyle = v.white; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const w1 = ctx.measureText('fle').width; const xs = size * 1.05;
  if (rechts) x -= w1 + xs + size * 0.04 + ctx.measureText('unite').width;
  ctx.fillText('fle', x, y);
  zeichneX(ctx, x + w1 + size * 0.03, y - xs * 0.86, xs, v);
  ctx.fillStyle = v.white; ctx.fillText('unite', x + w1 + xs + size * 0.04, y);
}

function serienZeile(ctx: CanvasRenderingContext2D, v: V, serie: NonNullable<Serie>, x: number, y: number, size: number) {
  ctx.fillStyle = v.green; ctx.fillRect(x, y - size * 0.72, size * 0.72, size * 0.72);
  ctx.font = `700 ${size}px ${v.font}`; ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${serie.name}, Folge ${serie.nr}`, x + size * 1.15, y);
}

/** foto: eigenes Foto als Grund, quadratisch aus der Mitte, abgedunkelt in der Grundfarbe */
export async function zeichneBild(canvas: HTMLCanvasElement, zeile: string, e: Bildvorgaben, serie?: Serie, foto?: ImageBitmap | null): Promise<void> {
  const S = BILD.size, P = BILD.pad; const v = vorlage(e);
  await schriftenLaden(v, ['900 96px', '800 56px']);
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  grund(ctx, v, S, S, 0.55, 0.5);
  const aus = foto ? fotoAusschnitt(foto.width, foto.height) : null;
  if (foto && aus) {
    ctx.drawImage(foto, aus.sx, aus.sy, aus.sw, aus.sh, 0, 0, S, S);
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, v.bg + 'B3'); g.addColorStop(0.5, v.bg + '99'); g.addColorStop(1, v.bg + 'E6');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  }
  zeichneLogo(ctx, v.rechts ? S - P : P, v.unten ? S - P : P + 50, 60, v, v.rechts);
  // Schlagzeile: grösste Schrift, mit der sie in höchstens sechs Zeilen passt
  let size = 112; let lines: string[] = [];
  for (; size >= 56; size -= 8) {
    ctx.font = `900 ${size}px ${v.font}`;
    lines = wrapText(zeile, S - 2 * P, (t) => ctx.measureText(t).width);
    if (lines.length <= 6 && lines.every((t) => ctx.measureText(t).width <= S - 2 * P)) break;
  }
  const lh = size * 1.12; const blockH = lines.length * lh;
  let y = Math.max(P + (v.unten ? 90 : 170), (S - blockH) / 2 + size * 0.2 - (v.unten ? 40 : 0));
  if (serie) serienZeile(ctx, v, serie, P, y - 34, 34);
  ctx.fillStyle = v.white; ctx.textBaseline = 'alphabetic'; ctx.font = `900 ${size}px ${v.font}`;
  for (const t of lines.slice(0, 7)) { ctx.fillText(t, P, y + size * 0.8); y += lh; }
  // Knotenlinie, das Motiv aus dem Logo: gegenüber vom Logo
  const by = v.unten ? P - 14 : S - P - 14; ctx.fillStyle = v.green; ctx.fillRect(P, by, 28, 28);
  ctx.fillRect(P + 28, by + 11, S - 2 * P - 56, 6); ctx.fillRect(S - P - 28, by, 28, 28);
}

export async function zeichneFolie(canvas: HTMLCanvasElement, folie: Folie, i: number, n: number, e: Bildvorgaben, serie?: Serie): Promise<void> {
  const { w: W, h: H, pad: P } = FOLIE; const v = vorlage(e);
  await schriftenLaden(v, ['900 96px', '800 48px', '500 44px']);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const breit = W - 2 * P; const erste = i === 0;
  grund(ctx, v, W, H, 0.6, 0.42);
  zeichneLogo(ctx, v.rechts ? W - P : P, P + 40, 46, v, v.rechts);
  ctx.font = `600 34px ${v.font}`; ctx.fillStyle = v.white; ctx.globalAlpha = 0.55; ctx.textAlign = v.rechts ? 'left' : 'right';
  ctx.fillText(`${i + 1} / ${n}`, v.rechts ? P : W - P, P + 40); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  let size = erste ? 124 : 88; let titel: string[] = [];
  for (; size >= 52; size -= 6) {
    ctx.font = `900 ${size}px ${v.font}`;
    titel = wrapText(folie.titel, breit, (t) => ctx.measureText(t).width);
    if (titel.length <= 5 && titel.every((t) => ctx.measureText(t).width <= breit)) break;
  }
  ctx.font = `500 44px ${v.font}`;
  const text = wrapText(folie.text, breit, (t) => ctx.measureText(t).width).slice(0, 9);
  const hoehe = titel.length * size * 1.1 + (text.length ? 44 + text.length * 62 : 0);
  let y = Math.max(P + 150, erste ? (H - hoehe) / 2 - 20 : P + 210);
  if (!erste) { ctx.fillStyle = v.green; ctx.fillRect(P, y - 56, 28, 28); } else if (serie) serienZeile(ctx, v, serie, P, y - 40, 32);
  ctx.fillStyle = v.white; ctx.font = `900 ${size}px ${v.font}`;
  for (const t of titel) { ctx.fillText(t, P, y + size * 0.82); y += size * 1.1; }
  y += 44; ctx.font = `500 44px ${v.font}`; ctx.globalAlpha = 0.8;
  for (const t of text) { ctx.fillText(t, P, y + 36); y += 62; }
  ctx.globalAlpha = 1;
  // Knotenlinie unten: ein Knoten je Folie, gefüllt bis zur aktuellen
  const by = H - P - 14; const schritt = n > 1 ? (breit - 28) / (n - 1) : 0;
  ctx.fillStyle = v.white; ctx.globalAlpha = 0.18; ctx.fillRect(P + 14, by + 11, breit - 28, 6); ctx.globalAlpha = 1;
  ctx.fillStyle = v.green; ctx.fillRect(P + 14, by + 11, schritt * i, 6);
  for (let k = 0; k < n; k++) {
    const x = P + schritt * k;
    ctx.fillStyle = k <= i ? v.green : v.bg; ctx.fillRect(x, by, 28, 28);
    if (k > i) { ctx.strokeStyle = v.white; ctx.globalAlpha = 0.35; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, by + 1.5, 25, 25); ctx.globalAlpha = 1; }
  }
  if (i === n - 1 && e.signatur) {
    ctx.font = `700 38px ${v.font}`; ctx.fillStyle = v.green;
    ctx.fillText(wrapText(e.signatur, breit, (t) => ctx.measureText(t).width)[0] || '', P, by - 44);
  }
}
