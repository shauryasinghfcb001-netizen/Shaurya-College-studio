import type { CrescentConfig } from '../types/collage';

/**
 * Renders an ultra-thin, refined architectural hairline crescent moon.
 * No stars, no cartoon blob fill — pure minimalist editorial geometry.
 */
export function drawCrescentEmblem(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  crescent: CrescentConfig,
  inkColor: string
): void {
  if (!crescent.enabled) return;

  const cx = crescent.x * width;
  const cy = crescent.y * height;
  const r = (crescent.size * width) / 2;
  // Ultra-thin hairline stroke matching fine engraving / editorial stationery
  const strokeWidth = Math.max(0.8, width * 0.00095);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.42);
  ctx.globalAlpha = Math.min(0.95, Math.max(0.08, crescent.opacity));
  ctx.strokeStyle = inkColor;
  ctx.fillStyle = inkColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Exact circle-circle intersection for a slender, aristocratic waxing crescent
  const ix = r * 0.32;
  const iy = -r * 0.02;
  const ir = r * 0.88;

  const d = Math.hypot(ix, iy);
  const a = (r * r - ir * ir + d * d) / (2 * d);
  const hSq = Math.max(0, r * r - a * a);
  const h = Math.sqrt(hSq);
  const px = (a * ix) / d;
  const py = (a * iy) / d;
  const p1x = px + (h * (-iy)) / d;
  const p1y = py + (h * ix) / d;
  const p2x = px - (h * (-iy)) / d;
  const p2y = py - (h * ix) / d;

  const outerA1 = Math.atan2(p1y, p1x);
  const outerA2 = Math.atan2(p2y, p2x);
  const innerA1 = Math.atan2(p1y - iy, p1x - ix);
  const innerA2 = Math.atan2(p2y - iy, p2x - ix);

  // Pure hairline crescent contour (no chunky fill or cartoon stars)
  ctx.beginPath();
  ctx.arc(0, 0, r, outerA1, outerA2, false);
  ctx.arc(ix, iy, ir, innerA2, innerA1, true);
  ctx.closePath();

  // Whisper-thin translucent tint for gentle depth against paper
  ctx.save();
  ctx.globalAlpha *= 0.045;
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = strokeWidth;
  ctx.stroke();

  ctx.restore();
}
