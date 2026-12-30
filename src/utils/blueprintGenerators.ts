import type { AspectRatioKey, BlueprintShape, BlueprintSlot } from '../types/collage';

export interface BlueprintParams {
  shape: BlueprintShape;
  count: number;
  /** Gap/spacing slider from 0 (tight/overlapping) to 100 (airy) */
  gap: number;
  /** Micro-tilt amplitude in degrees from 0 to 15 (editorial default ~2.5) */
  tilt: number;
  /** Seed for deterministic organic micro-variation */
  seed?: number;
  aspectRatio: AspectRatioKey;
}

export interface BlueprintLayoutResult {
  slots: BlueprintSlot[];
  suggestedMessagePos: { x: number; y: number };
  suggestedCrescentPos: { x: number; y: number };
}

/** Deterministic PRNG (Mulberry32) so layouts are reproducible and testable */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function ratioFactor(aspectRatio: AspectRatioKey): number {
  return aspectRatio === '2:3' ? 2 / 3 : 9 / 16;
}

function frameSize(
  normW: number,
  frameAspect: number,
  canvasRatio: number
): { w: number; h: number } {
  const normH = (normW * canvasRatio) / frameAspect;
  return { w: normW, h: normH };
}

function keepInBounds(
  slot: Omit<BlueprintSlot, 'photo'>,
  margin = 0.04
): Omit<BlueprintSlot, 'photo'> {
  const w = clamp(slot.w, 0.06, 0.48);
  const h = clamp(slot.h, 0.05, 0.42);
  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const x = clamp(slot.x, margin + halfW, 1 - margin - halfW);
  const y = clamp(slot.y, margin + halfH, 1 - margin - halfH);
  return { ...slot, x, y, w, h, tilt: clamp(slot.tilt, -45, 45) };
}

/**
 * Curated asymmetric left-to-bottom editorial C-curve cluster templates
 * (strictly controlled micro-tilts in -2.5°..+1.5° and varied print proportions
 * framing a quiet, deliberate upper-right/mid-right pocket — never a giant empty hole).
 */
const C_CURVE_EDITORIAL_ANCHORS: Array<{
  x: number;
  y: number;
  w: number;
  aspect: number;
  tilt: number;
}> = [
  // Upper-left crown tucking inward toward center-top
  { x: 0.41, y: 0.135, w: 0.22, aspect: 1.25, tilt: -1.4 },
  { x: 0.215, y: 0.165, w: 0.195, aspect: 0.85, tilt: 1.1 },
  { x: 0.625, y: 0.155, w: 0.20, aspect: 1.18, tilt: 0.8 },
  // Left spine — tight asymmetric gallery cluster hugging the left arc
  { x: 0.165, y: 0.305, w: 0.205, aspect: 0.86, tilt: -2.1 },
  { x: 0.355, y: 0.29, w: 0.185, aspect: 1.05, tilt: 1.2 },
  { x: 0.145, y: 0.445, w: 0.19, aspect: 0.78, tilt: -0.9 },
  { x: 0.325, y: 0.435, w: 0.18, aspect: 0.92, tilt: 0.7 },
  // Sweeping mid-lower bend tightening inward
  { x: 0.17, y: 0.59, w: 0.21, aspect: 1.08, tilt: -2.3 },
  { x: 0.37, y: 0.575, w: 0.195, aspect: 1.18, tilt: 1.0 },
  { x: 0.215, y: 0.725, w: 0.205, aspect: 0.96, tilt: -1.2 },
  { x: 0.415, y: 0.705, w: 0.205, aspect: 1.22, tilt: 0.6 },
  // Bottom-arc anchor sweep across the base
  { x: 0.615, y: 0.68, w: 0.195, aspect: 1.02, tilt: -1.6 },
  { x: 0.80, y: 0.645, w: 0.19, aspect: 0.86, tilt: 1.3 },
  { x: 0.275, y: 0.855, w: 0.215, aspect: 1.28, tilt: 0.9 },
  { x: 0.495, y: 0.84, w: 0.225, aspect: 1.15, tilt: -1.8 },
  { x: 0.705, y: 0.815, w: 0.215, aspect: 1.18, tilt: 1.1 },
  // Outer counterbalance prints softening the cluster silhouette
  { x: 0.845, y: 0.775, w: 0.155, aspect: 0.82, tilt: -2.0 },
  { x: 0.545, y: 0.28, w: 0.155, aspect: 0.94, tilt: -1.5 },
  // Extra slots (19–20+) extending gently along the outer perimeter
  { x: 0.805, y: 0.195, w: 0.165, aspect: 0.85, tilt: -2.2 },
  { x: 0.635, y: 0.89, w: 0.16, aspect: 1.35, tilt: 0.5 },
];

export function generateBlueprint(params: BlueprintParams): BlueprintLayoutResult {
  const count = Math.round(clamp(params.count, 6, 30));
  const gapNorm = clamp(params.gap, 0, 100) / 100;
  const tiltAmp = clamp(params.tilt, 0, 15);
  const rand = createSeededRandom(params.seed ?? 4219);
  const canvasRatio = ratioFactor(params.aspectRatio);
  const isTall = params.aspectRatio === '9:16';

  /** Scales subtle editorial tilt within [-2.5, +1.5] when tiltAmp <= 2.5, or proportionally higher if user raises slider */
  const makeEditorialTilt = (index: number, rawAnchorTilt = 0): number => {
    if (tiltAmp <= 0.01) return 0;
    const scale = tiltAmp / 2.5;
    const jitter = (rand() - 0.5) * 1.1;
    const base = rawAnchorTilt !== 0 ? rawAnchorTilt : ((index % 3 === 0 ? -1.4 : index % 3 === 1 ? 0.9 : -0.6) + jitter * 0.6);
    const val = base * scale;
    // Clamp tighter for authentic editorial print restraint at default slider values
    const minT = tiltAmp <= 2.5 ? -2.5 : -tiltAmp;
    const maxT = tiltAmp <= 2.5 ? 1.5 : tiltAmp;
    return Number(clamp(val, minT, maxT).toFixed(2));
  };

  let rawSlots: Omit<BlueprintSlot, 'photo'>[] = [];
  let suggestedMessagePos = { x: 0.685, y: 0.445 };
  let suggestedCrescentPos = { x: 0.685, y: 0.375 };

  if (params.shape === 'c-curve') {
    // True asymmetric editorial left-to-bottom arc cluster with deliberate upper-right negative-space pocket
    // Gap slider subtly breathes frames outward/inward without collapsing into a hollow donut
    const spread = 1 + (gapNorm - 0.24) * 0.14;
    const scaleBase = isTall ? 0.96 : 1.0;
    const sizeShrink = gapNorm * 0.12 + Math.max(0, count - 18) * 0.012;
    const pocketX = 0.695;
    const pocketY = 0.44;

    if (count <= C_CURVE_EDITORIAL_ANCHORS.length) {
      // Select a harmonious subset that always anchors the left spine & bottom sweep
      const chosen =
        count >= 17
          ? C_CURVE_EDITORIAL_ANCHORS.slice(0, count)
          : Array.from({ length: count }, (_, i) => {
              const idx = Math.round((i / Math.max(1, count - 1)) * (16 - 0));
              return C_CURVE_EDITORIAL_ANCHORS[Math.min(C_CURVE_EDITORIAL_ANCHORS.length - 1, idx)];
            });

      const countBoost = count < 14 ? clamp(1.18 - count * 0.012, 1.0, 1.15) : 1.0;

      chosen.forEach((a, i) => {
        // Push subtly away from pocket center as gap increases
        const dx = a.x - pocketX;
        const dy = a.y - pocketY;
        const cx = pocketX + dx * spread;
        const cy = pocketY + dy * (isTall ? spread * 0.96 : spread);
        const w = a.w * scaleBase * countBoost * (1 - sizeShrink);
        const { w: fw, h: fh } = frameSize(w, a.aspect, canvasRatio);

        rawSlots.push(
          keepInBounds(
            {
              id: `slot-${i + 1}`,
              x: cx,
              y: isTall ? cy * 0.94 + 0.03 : cy,
              w: fw,
              h: fh,
              tilt: makeEditorialTilt(i, a.tilt),
              zIndex: i + 1,
            },
            0.032
          )
        );
      });
    } else {
      // 21–30 frames: blend the 20 curated anchors with tight secondary edge-arc prints
      const anchorCount = C_CURVE_EDITORIAL_ANCHORS.length;
      const extraCount = count - anchorCount;
      const shrinkExtra = clamp(1 - extraCount * 0.025 - gapNorm * 0.1, 0.62, 0.92);

      C_CURVE_EDITORIAL_ANCHORS.forEach((a, i) => {
        const { w: fw, h: fh } = frameSize(a.w * shrinkExtra * scaleBase, a.aspect, canvasRatio);
        rawSlots.push(
          keepInBounds(
            {
              id: `slot-${i + 1}`,
              x: a.x,
              y: a.y,
              w: fw,
              h: fh,
              tilt: makeEditorialTilt(i, a.tilt),
              zIndex: i + 1,
            },
            0.032
          )
        );
      });

      for (let j = 0; j < extraCount; j++) {
        const t = extraCount === 1 ? 0.5 : j / (extraCount - 1);
        // Trace tightly along the outer left-bottom spine
        const angle = Math.PI * (0.62 + t * 0.72);
        const rx = 0.42;
        const ry = 0.41;
        const ex = 0.56 + Math.cos(angle) * rx;
        const ey = 0.52 + Math.sin(angle) * ry;
        const { w: fw, h: fh } = frameSize(0.145 * shrinkExtra * scaleBase, j % 2 === 0 ? 0.88 : 1.15, canvasRatio);
        rawSlots.push(
          keepInBounds(
            {
              id: `slot-${anchorCount + j + 1}`,
              x: ex,
              y: ey,
              w: fw,
              h: fh,
              tilt: makeEditorialTilt(anchorCount + j),
              zIndex: anchorCount + j + 1,
            },
            0.032
          )
        );
      }
    }

    // Tuck message & hairline crescent gently into the balanced right-side pocket
    suggestedMessagePos = { x: isTall ? 0.695 : 0.70, y: isTall ? 0.455 : 0.465 };
    suggestedCrescentPos = { x: isTall ? 0.695 : 0.70, y: isTall ? 0.39 : 0.395 };
  } else if (params.shape === 'heart') {
    // Arc-length resampled heart silhouette with crisp spacing and open interior basin
    const scaleX = isTall ? 0.0245 : 0.0235;
    const scaleY = isTall ? 0.0155 : 0.0185;
    const cx = 0.5;
    const cy = isTall ? 0.48 : 0.47;
    const baseScale = clamp(1.12 - count * 0.018, 0.48, 0.92);
    const gapScale = 1.04 - gapNorm * 0.34;
    const slotW = (isTall ? 0.165 : 0.16) * baseScale * gapScale;

    const samples = 720;
    const pts: Array<{ x: number; y: number; s: number; t: number }> = [];
    let cumLen = 0;
    for (let k = 0; k <= samples; k++) {
      const t = (k / samples) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      );
      const x = cx + hx * scaleX;
      const y = cy + hy * scaleY;
      if (k > 0) {
        const prev = pts[k - 1];
        cumLen += Math.hypot(x - prev.x, (y - prev.y) / canvasRatio);
      }
      pts.push({ x, y, s: cumLen, t });
    }
    const totalLen = cumLen;

    for (let i = 0; i < count; i++) {
      const targetS = (i / count) * totalLen;
      let idx = 0;
      while (idx < pts.length - 1 && pts[idx + 1].s < targetS) {
        idx++;
      }
      const p0 = pts[idx];
      const p1 = pts[Math.min(pts.length - 1, idx + 1)];
      const seg = Math.max(1e-6, p1.s - p0.s);
      const f = clamp((targetS - p0.s) / seg, 0, 1);
      const x = p0.x + (p1.x - p0.x) * f;
      const y = p0.y + (p1.y - p0.y) * f;
      const aspect = i % 3 === 0 ? 0.86 : i % 3 === 1 ? 1.12 : 1.0;
      const { w, h } = frameSize(slotW * (i % 5 === 0 ? 1.04 : 0.96), aspect, canvasRatio);
      rawSlots.push(
        keepInBounds({
          id: `slot-${i + 1}`,
          x,
          y,
          w,
          h,
          tilt: makeEditorialTilt(i),
          zIndex: i + 1,
        })
      );
    }
    suggestedMessagePos = { x: 0.5, y: isTall ? 0.565 : 0.575 };
    suggestedCrescentPos = { x: 0.5, y: isTall ? 0.5 : 0.505 };
  } else if (params.shape === 'arch') {
    const cx = 0.5;
    const archTopY = isTall ? 0.22 : 0.2;
    const archBottomY = isTall ? 0.83 : 0.84;
    const radiusX = isTall ? 0.34 : 0.335;
    const radiusY = isTall ? 0.2 : 0.23;
    const straightHeight = archBottomY - (archTopY + radiusY);
    const arcLen = Math.PI * ((radiusX + radiusY) / 2);
    const totalLen = straightHeight * 2 + arcLen;

    const baseScale = clamp(1.16 - count * 0.017, 0.52, 0.96);
    const gapScale = 1.06 - gapNorm * 0.34;
    const slotW = (isTall ? 0.19 : 0.185) * baseScale * gapScale;

    for (let i = 0; i < count; i++) {
      const dist = (count === 1 ? 0.5 : i / (count - 1)) * totalLen;
      let x = cx;
      let y = archBottomY;

      if (dist <= straightHeight) {
        const p = dist / Math.max(straightHeight, 0.001);
        x = cx - radiusX;
        y = archBottomY - p * straightHeight;
      } else if (dist <= straightHeight + arcLen) {
        const p = (dist - straightHeight) / Math.max(arcLen, 0.001);
        const angle = Math.PI + p * Math.PI;
        x = cx + Math.cos(angle) * radiusX;
        y = archTopY + radiusY + Math.sin(angle) * radiusY;
      } else {
        const p = (dist - straightHeight - arcLen) / Math.max(straightHeight, 0.001);
        x = cx + radiusX;
        y = archTopY + radiusY + p * straightHeight;
      }

      const aspect = i % 3 === 0 ? 0.82 : i % 3 === 1 ? 1.12 : 0.95;
      const { w, h } = frameSize(slotW, aspect, canvasRatio);
      rawSlots.push(
        keepInBounds({
          id: `slot-${i + 1}`,
          x,
          y,
          w,
          h,
          tilt: makeEditorialTilt(i),
          zIndex: i + 1,
        })
      );
    }
    suggestedMessagePos = { x: 0.5, y: 0.56 };
    suggestedCrescentPos = { x: 0.5, y: 0.48 };
  } else if (params.shape === 'spiral') {
    const cx = 0.5;
    const cy = 0.5;
    const maxRx = isTall ? 0.35 : 0.34;
    const maxRy = isTall ? 0.37 : 0.36;
    const turns = 2.0 + count * 0.03;
    const baseScale = clamp(1.12 - count * 0.015, 0.48, 0.92);
    const gapScale = 1.06 - gapNorm * 0.32;
    const slotW = (isTall ? 0.185 : 0.175) * baseScale * gapScale;

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1);
      const rNorm = Math.pow(0.16 + 0.84 * t, 0.92);
      const angle = t * turns * Math.PI * 2 - Math.PI * 0.55;
      const x = cx + Math.cos(angle) * maxRx * rNorm;
      const y = cy + Math.sin(angle) * maxRy * rNorm;
      const scalePulse = 0.9 + 0.2 * (1 - t * 0.3);
      const aspect = i % 2 === 0 ? 0.86 : 1.14;
      const { w, h } = frameSize(slotW * scalePulse, aspect, canvasRatio);
      rawSlots.push(
        keepInBounds({
          id: `slot-${i + 1}`,
          x,
          y,
          w,
          h,
          tilt: makeEditorialTilt(i),
          zIndex: i + 1,
        })
      );
    }
    suggestedMessagePos = { x: 0.5, y: 0.9 };
    suggestedCrescentPos = { x: 0.5, y: 0.095 };
  } else {
    // Editorial Grid: tight Swiss print gutters with crisp 90° edges
    const cols = isTall
      ? clamp(Math.round(Math.sqrt(count * 0.62)), 2, 4)
      : clamp(Math.round(Math.sqrt(count * 0.82)), 2, 5);
    const rows = Math.ceil(count / cols);
    const padX = isTall ? 0.065 : 0.065;
    const padTop = isTall ? 0.09 : 0.085;
    const padBottom = isTall ? 0.145 : 0.13;
    const availW = 1 - padX * 2;
    const availH = 1 - padTop - padBottom;
    const gapX = 0.005 + gapNorm * 0.028;
    const gapY = gapX * canvasRatio;
    const cellW = (availW - gapX * (cols - 1)) / cols;
    const cellH = (availH - gapY * (rows - 1)) / rows;

    let idx = 0;
    for (let r = 0; r < rows && idx < count; r++) {
      const itemsInRow = r === rows - 1 ? count - idx : cols;
      const rowTotalW = itemsInRow * cellW + (itemsInRow - 1) * gapX;
      const startX = (1 - rowTotalW) / 2;
      for (let c = 0; c < itemsInRow && idx < count; c++) {
        const x = startX + c * (cellW + gapX) + cellW / 2;
        const y = padTop + r * (cellH + gapY) + cellH / 2;
        rawSlots.push(
          keepInBounds(
            {
              id: `slot-${idx + 1}`,
              x,
              y,
              w: cellW,
              h: cellH,
              tilt: makeEditorialTilt(idx),
              zIndex: idx + 1,
            },
            0.032
          )
        );
        idx++;
      }
    }
    suggestedMessagePos = { x: 0.5, y: 0.92 };
    suggestedCrescentPos = { x: 0.5, y: 0.055 };
  }

  return {
    slots: rawSlots.map((slot) => ({ ...slot, photo: null, locked: false })),
    suggestedMessagePos,
    suggestedCrescentPos,
  };
}
