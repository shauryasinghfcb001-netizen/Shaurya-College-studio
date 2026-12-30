import type { FloralDensity } from '../types/collage';

interface OrganicLeaf {
  t: number; // position along stem [0..1]
  side: -1 | 1;
  len: number;
  width: number;
  angleOffset: number;
  droop?: number;
}

/**
 * Draws an organic tapering botanical branch whose stroke narrows naturally
 * from root to tip (zero stiff uniform-weight vector stamp feel).
 */
function drawTaperingBranch(
  ctx: CanvasRenderingContext2D,
  pts: [number, number, number, number, number, number, number, number],
  baseStroke: number,
  leaves: OrganicLeaf[]
): void {
  const [x0, y0, c1x, c1y, c2x, c2y, x3, y3] = pts;

  const pt = (t: number) => {
    const mt = 1 - t;
    return {
      x: mt * mt * mt * x0 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x3,
      y: mt * mt * mt * y0 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y3,
    };
  };

  const tan = (t: number) => {
    const mt = 1 - t;
    const dx =
      3 * mt * mt * (c1x - x0) +
      6 * mt * t * (c2x - c1x) +
      3 * t * t * (x3 - c2x);
    const dy =
      3 * mt * mt * (c1y - y0) +
      6 * mt * t * (c2y - c1y) +
      3 * t * t * (y3 - c2y);
    return Math.atan2(dy, dx);
  };

  // Render tapered stem in smooth micro-segments
  const steps = 22;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const p0 = pt(t0);
    const p1 = pt(t1);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineWidth = Math.max(0.55, baseStroke * (1 - t0 * 0.7));
    ctx.stroke();
  }

  // Slender botanical leaves with slight individual curve & delicate petiole
  for (const lf of leaves) {
    const base = pt(lf.t);
    const angle = tan(lf.t) + lf.side * lf.angleOffset;
    const droop = (lf.droop ?? 0.08) * lf.side;

    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.rotate(angle);

    const petiole = lf.len * 0.16;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(petiole, 0);
    ctx.lineWidth = Math.max(0.5, baseStroke * 0.55);
    ctx.stroke();

    const tipX = lf.len;
    const tipY = lf.len * droop;
    const midX = petiole + (lf.len - petiole) * 0.45;
    const w = lf.width;

    // Asymmetric hand-inked leaf contour
    ctx.beginPath();
    ctx.moveTo(petiole, 0);
    ctx.quadraticCurveTo(midX, -w * 1.1, tipX, tipY);
    ctx.quadraticCurveTo(midX * 1.04, w * 0.88, petiole, 0);
    ctx.lineWidth = Math.max(0.5, baseStroke * 0.65);
    ctx.stroke();

    // Whisper-thin midrib vein stopping short of tip
    ctx.beginPath();
    ctx.moveTo(petiole, 0);
    ctx.quadraticCurveTo(midX, tipY * 0.25, tipX * 0.82, tipY * 0.72);
    ctx.lineWidth = Math.max(0.4, baseStroke * 0.36);
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Draws wispy seed-head/grass filament tapering gently inward from an edge.
 */
function drawDelicateSeedStalk(
  ctx: CanvasRenderingContext2D,
  pts: [number, number, number, number, number, number, number, number],
  baseStroke: number,
  pods: number
): void {
  const [x0, y0, c1x, c1y, c2x, c2y, x3, y3] = pts;
  const pt = (t: number) => {
    const mt = 1 - t;
    return {
      x: mt * mt * mt * x0 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x3,
      y: mt * mt * mt * y0 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y3,
    };
  };
  const tan = (t: number) => {
    const mt = 1 - t;
    const dx =
      3 * mt * mt * (c1x - x0) +
      6 * mt * t * (c2x - c1x) +
      3 * t * t * (x3 - c2x);
    const dy =
      3 * mt * mt * (c1y - y0) +
      6 * mt * t * (c2y - c1y) +
      3 * t * t * (y3 - c2y);
    return Math.atan2(dy, dx);
  };

  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x3, y3);
  ctx.lineWidth = Math.max(0.45, baseStroke * 0.55);
  ctx.stroke();

  for (let i = 0; i < pods; i++) {
    const t = 0.42 + (i / Math.max(1, pods - 1)) * 0.54;
    const p = pt(t);
    const a = tan(t);
    const side = i % 2 === 0 ? 1 : -1;
    const stemLen = baseStroke * (7 + (1 - t) * 9);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a + side * 0.58);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(stemLen, 0);
    ctx.lineWidth = Math.max(0.4, baseStroke * 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(stemLen + baseStroke * 1.4, 0, baseStroke * 1.6, baseStroke * 0.72, 0, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(0.4, baseStroke * 0.48);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Renders distinct, non-mirrored, organically tapering botanical branches along
 * the canvas edges — zero repeated corner clip-art stamps.
 */
export function drawCornerBotanicals(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  density: FloralDensity,
  inkColor: string,
  scale = 1,
  opacity = 0.42
): void {
  if (density === 'none') return;

  const u = width * 0.14 * Math.min(1.6, Math.max(0.55, scale));
  const stroke = Math.max(0.75, width * 0.00105 * Math.min(1.3, Math.max(0.7, scale)));

  ctx.save();
  ctx.strokeStyle = inkColor;
  ctx.fillStyle = inkColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(0.92, Math.max(0.08, opacity));

  // Branch A: Top-right cascading long olive bough sweeping delicately inward along right pocket
  drawTaperingBranch(
    ctx,
    [width + u * 0.08, -u * 0.06, width - u * 0.58, u * 0.42, width - u * 0.72, u * 1.12, width - u * 1.24, u * 1.56],
    stroke,
    [
      { t: 0.16, side: 1, len: u * 0.42, width: u * 0.088, angleOffset: 0.56, droop: 0.12 },
      { t: 0.29, side: -1, len: u * 0.46, width: u * 0.095, angleOffset: 0.52, droop: -0.08 },
      { t: 0.44, side: 1, len: u * 0.39, width: u * 0.082, angleOffset: 0.48, droop: 0.1 },
      { t: 0.61, side: -1, len: u * 0.36, width: u * 0.072, angleOffset: 0.46, droop: -0.1 },
      { t: 0.77, side: 1, len: u * 0.28, width: u * 0.056, angleOffset: 0.42, droop: 0.06 },
      { t: 0.91, side: -1, len: u * 0.21, width: u * 0.044, angleOffset: 0.34, droop: -0.04 },
    ]
  );

  if (density === 'minimal') {
    // Whispering secondary fine stem near bottom-right for asymmetric balance
    drawDelicateSeedStalk(
      ctx,
      [width + u * 0.04, height - u * 0.12, width - u * 0.28, height - u * 0.34, width - u * 0.48, height - u * 0.58, width - u * 0.66, height - u * 0.92],
      stroke,
      4
    );
    ctx.restore();
    return;
  }

  // Branch B (Balanced & Lush): Slender lower-right sweeping branch curling gracefully upward
  drawTaperingBranch(
    ctx,
    [width + u * 0.05, height + u * 0.06, width - u * 0.34, height - u * 0.52, width - u * 0.76, height - u * 0.58, width - u * 1.12, height - u * 0.98],
    stroke * 0.92,
    [
      { t: 0.22, side: -1, len: u * 0.38, width: u * 0.076, angleOffset: 0.58, droop: -0.12 },
      { t: 0.39, side: 1, len: u * 0.34, width: u * 0.068, angleOffset: 0.54, droop: 0.1 },
      { t: 0.58, side: -1, len: u * 0.31, width: u * 0.06, angleOffset: 0.5, droop: -0.08 },
      { t: 0.78, side: 1, len: u * 0.23, width: u * 0.046, angleOffset: 0.4, droop: 0.08 },
    ]
  );

  // Top-left whisper-light meadow stalk (completely distinct silhouette from right branches)
  drawDelicateSeedStalk(
    ctx,
    [-u * 0.05, u * 0.42, u * 0.24, u * 0.28, u * 0.48, u * 0.22, u * 0.78, u * 0.06],
    stroke * 0.95,
    5
  );

  if (density === 'lush') {
    // Additional tapering upper-right secondary bough hugging top edge
    drawTaperingBranch(
      ctx,
      [width - u * 0.35, -u * 0.04, width - u * 0.92, u * 0.12, width - u * 1.48, u * 0.08, width - u * 2.02, u * 0.36],
      stroke * 0.85,
      [
        { t: 0.2, side: 1, len: u * 0.32, width: u * 0.064, angleOffset: 0.52 },
        { t: 0.42, side: -1, len: u * 0.28, width: u * 0.058, angleOffset: 0.48 },
        { t: 0.65, side: 1, len: u * 0.25, width: u * 0.05, angleOffset: 0.44 },
        { t: 0.86, side: -1, len: u * 0.19, width: u * 0.038, angleOffset: 0.36 },
      ]
    );

    // Delicate lower-left rising branch framing bottom edge
    drawDelicateSeedStalk(
      ctx,
      [-u * 0.04, height - u * 0.32, u * 0.26, height - u * 0.24, u * 0.56, height - u * 0.18, u * 0.96, height - u * 0.06],
      stroke * 0.9,
      6
    );
    drawTaperingBranch(
      ctx,
      [width - u * 0.02, u * 0.82, width - u * 0.24, u * 1.24, width - u * 0.42, u * 1.66, width - u * 0.58, u * 2.18],
      stroke * 0.72,
      [
        { t: 0.3, side: -1, len: u * 0.26, width: u * 0.05, angleOffset: 0.5 },
        { t: 0.58, side: 1, len: u * 0.22, width: u * 0.044, angleOffset: 0.44 },
        { t: 0.84, side: -1, len: u * 0.17, width: u * 0.034, angleOffset: 0.38 },
      ]
    );
  }

  ctx.restore();
}
