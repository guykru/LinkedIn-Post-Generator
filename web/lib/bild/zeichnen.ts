// Bild zum Post: 1200×1200, flexunite-Logo, Schlagzeile, Knotenlinie. Aus dem Prototyp übernommen.
import { wrapText } from '@/lib/post-logic';

const BILD = { size: 1200, pad: 96, bg: '#050705', glow: '#1a2a0c', green: '#8FDC3C', white: '#ffffff' };

function schriftfamilie(): string {
  const f = typeof document !== 'undefined' ? getComputedStyle(document.body).fontFamily : '';
  return f || 'system-ui, sans-serif';
}

function zeichneX(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const u = s / 40;
  ctx.strokeStyle = BILD.green; ctx.fillStyle = BILD.green; ctx.lineWidth = 4.5 * u;
  ctx.beginPath(); ctx.moveTo(x + 7 * u, y + 9 * u); ctx.lineTo(x + 27 * u, y + 30 * u);
  ctx.moveTo(x + 34 * u, y + 5 * u); ctx.lineTo(x + 7 * u, y + 34 * u); ctx.stroke();
  for (const [rx, ry] of [[2, 4], [29, 0], [2, 29], [22, 25]]) ctx.fillRect(x + rx * u, y + ry * u, 10 * u, 10 * u);
}

function zeichneLogo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, font: string) {
  ctx.font = `800 ${size}px ${font}`; ctx.fillStyle = BILD.white; ctx.textBaseline = 'alphabetic';
  ctx.fillText('fle', x, y);
  const w1 = ctx.measureText('fle').width; const xs = size * 1.05;
  zeichneX(ctx, x + w1 + size * 0.03, y - xs * 0.86, xs);
  ctx.fillStyle = BILD.white; ctx.fillText('unite', x + w1 + xs + size * 0.04, y);
}

export async function zeichneBild(canvas: HTMLCanvasElement, zeile: string): Promise<void> {
  const S = BILD.size, P = BILD.pad;
  const font = schriftfamilie();
  try { await Promise.all([document.fonts.load(`900 96px ${font}`), document.fonts.load(`800 56px ${font}`)]); } catch { /* Ersatzschrift */ }
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = BILD.bg; ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S * 0.55, S * 0.5, 0, S * 0.55, S * 0.5, S * 0.7);
  g.addColorStop(0, BILD.glow); g.addColorStop(1, 'rgba(5,7,5,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  zeichneLogo(ctx, P, P + 50, 60, font);
  // Schlagzeile: grösste Schrift, mit der sie in höchstens sechs Zeilen passt
  let size = 112; let lines: string[] = [];
  for (; size >= 56; size -= 8) {
    ctx.font = `900 ${size}px ${font}`;
    lines = wrapText(zeile, S - 2 * P, (t) => ctx.measureText(t).width);
    if (lines.length <= 6 && lines.every((t) => ctx.measureText(t).width <= S - 2 * P)) break;
  }
  const lh = size * 1.12; const blockH = lines.length * lh;
  let y = Math.max(P + 170, (S - blockH) / 2 + size * 0.2);
  ctx.fillStyle = BILD.white; ctx.textBaseline = 'alphabetic';
  for (const t of lines.slice(0, 7)) { ctx.fillText(t, P, y + size * 0.8); y += lh; }
  const by = S - P - 14; ctx.fillStyle = BILD.green; ctx.fillRect(P, by, 28, 28);
  ctx.fillRect(P + 28, by + 11, S - 2 * P - 56, 6); ctx.fillRect(S - P - 28, by, 28, 28);
}
