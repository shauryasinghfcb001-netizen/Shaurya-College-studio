import type { BlueprintAnalysisResult, BlueprintAnalysisSlot, GradingPreset } from '../types/collage';

const VALID_GRADINGS = new Set<GradingPreset>([
  'bw-neutral',
  'warm-film',
  'soft-sepia',
  'original',
]);

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeHex(input: unknown, fallback = '#E2E2E2'): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function sanitizeBlueprintAnalysis(raw: unknown): BlueprintAnalysisResult {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Blueprint response was empty or invalid.');
  }

  const obj = raw as Record<string, unknown>;
  const rawSlots = Array.isArray(obj.slots) ? obj.slots : [];

  const slots: BlueprintAnalysisSlot[] = rawSlots
    .slice(0, 30)
    .map((entry) => {
      const s = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const w = clampNum(s.w, 0.08, 0.5, 0.2);
      const h = clampNum(s.h, 0.06, 0.45, 0.16);
      const x = clampNum(s.x, 0.05 + w / 2, 0.95 - w / 2, 0.5);
      const y = clampNum(s.y, 0.05 + h / 2, 0.95 - h / 2, 0.5);
      const tilt = clampNum(s.tilt, -35, 35, 0);
      return {
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
        w: Number(w.toFixed(4)),
        h: Number(h.toFixed(4)),
        tilt: Number(tilt.toFixed(2)),
      };
    });

  if (slots.length < 1) {
    throw new Error('No layout slots were detected. Try a clearer reference image or shape prompt.');
  }

  const rawGrading = typeof obj.recommendedGrading === 'string' ? obj.recommendedGrading.trim() : '';
  const recommendedGrading: GradingPreset = VALID_GRADINGS.has(rawGrading as GradingPreset)
    ? (rawGrading as GradingPreset)
    : 'bw-neutral';

  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 64)
      : 'Custom Blueprint';

  let messageSuggestion: { x: number; y: number } | undefined;
  if (obj.messageSuggestion && typeof obj.messageSuggestion === 'object') {
    const m = obj.messageSuggestion as Record<string, unknown>;
    messageSuggestion = {
      x: Number(clampNum(m.x, 0.12, 0.88, 0.5).toFixed(4)),
      y: Number(clampNum(m.y, 0.1, 0.9, 0.5).toFixed(4)),
    };
  }

  return {
    title,
    slots,
    backgroundHex: normalizeHex(obj.backgroundHex, '#E2E2E2'),
    recommendedGrading,
    messageSuggestion,
  };
}
