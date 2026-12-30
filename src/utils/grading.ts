import type { GradingConfig, GradingPreset } from '../types/collage';

export const GRADING_PRESETS: Array<{
  id: GradingPreset;
  label: string;
  description: string;
}> = [
  { id: 'bw-neutral', label: 'Filmic B&W', description: 'Lifted shadows, soft S-curve' },
  { id: 'warm-film', label: 'Warm Film', description: 'Subtle amber analog tone' },
  { id: 'soft-sepia', label: 'Soft Sepia', description: 'Muted archival warmth' },
  { id: 'original', label: 'Original Color', description: 'Unfiltered natural tone' },
];

/**
 * Generates a 256-entry filmic S-curve luminance lookup table (LUT).
 * Lifts pure blacks gently (no crushed faces), adds creamy midtone separation,
 * and rolls off top highlights like darkroom Tri-X / HP5 silver gelatin paper.
 */
export function buildFilmicBwLut(
  contrastPct = 100,
  brightnessPct = 100
): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const contrastFactor = Math.min(1.6, Math.max(0.5, contrastPct / 100));
  const brightOffset = (Math.min(150, Math.max(55, brightnessPct)) - 100) / 160;
  const shadowLift = 16; // soft darkroom toe so deep shadows never crush to #000000
  const highlightCeil = 246; // gentle matte paper shoulder

  // Sigmoid strength shaped gently around neutral contrast=1.0
  const k = 3.2 * contrastFactor;
  const sigmoid = (x: number) => 1 / (1 + Math.exp(-k * (x - 0.5)));
  const s0 = sigmoid(0);
  const s1 = sigmoid(1);

  for (let i = 0; i < 256; i++) {
    const x = Math.min(1, Math.max(0, i / 255 + brightOffset));
    const norm = (sigmoid(x) - s0) / Math.max(1e-6, s1 - s0);
    // Blend 68% filmic S-curve + 32% linear so skin tones stay natural and open
    const smooth = norm * 0.68 + x * 0.32;
    const mapped = shadowLift + smooth * (highlightCeil - shadowLift);
    lut[i] = Math.round(Math.min(255, Math.max(0, mapped)));
  }
  return lut;
}

/**
 * Applies filmic S-curve B&W pixel grading onto ImageData using ITU-R BT.709
 * perceived luminance weights (skin-flattering green/red balance).
 */
export function applyFilmicBwToPixels(
  data: Uint8ClampedArray,
  lut: Uint8ClampedArray
): void {
  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.26 * data[i] + 0.63 * data[i + 1] + 0.11 * data[i + 2]);
    const v = lut[lum < 0 ? 0 : lum > 255 ? 255 : lum];
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }
}

/** Fallback / companion CSS filter string for non-LUT presets */
export function buildGradingFilter(grading: GradingConfig): string {
  const contrastMult = Math.min(180, Math.max(40, grading.contrast)) / 100;
  const brightMult = Math.min(160, Math.max(50, grading.brightness)) / 100;

  switch (grading.preset) {
    case 'bw-neutral': {
      // Slightly lifted shadow brightness with restrained contrast when fallback filter is used
      const c = Math.round(108 * contrastMult);
      const b = Math.round(106 * brightMult);
      return `grayscale(100%) contrast(${c}%) brightness(${b}%)`;
    }
    case 'warm-film': {
      const c = Math.round(104 * contrastMult);
      const b = Math.round(104 * brightMult);
      return `sepia(20%) saturate(90%) contrast(${c}%) brightness(${b}%)`;
    }
    case 'soft-sepia': {
      const c = Math.round(102 * contrastMult);
      const b = Math.round(104 * brightMult);
      return `grayscale(28%) sepia(48%) contrast(${c}%) brightness(${b}%)`;
    }
    case 'original':
    default: {
      const c = Math.round(100 * contrastMult);
      const b = Math.round(100 * brightMult);
      return `contrast(${c}%) brightness(${b}%)`;
    }
  }
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;

/** Creates a lightweight tileable monochrome silver-halide grain canvas once per session */
export function getGrainTileCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;

  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const d = img.data;
  // Deterministic Mulberry32 noise so grain looks consistent between preview and export
  let seed = 918273;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < d.length; i += 4) {
    // Triangular distribution for finer organic film grain instead of harsh uniform static
    const n = (rand() + rand()) * 0.5;
    const v = Math.round(128 + (n - 0.5) * 90);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  cachedGrainCanvas = canvas;
  return canvas;
}
