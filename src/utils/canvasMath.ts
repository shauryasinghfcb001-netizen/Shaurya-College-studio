import type { BlueprintSlot, MessageConfig } from '../types/collage';

export interface FitRect {
  width: number;
  height: number;
  scale: number;
}

/**
 * Calculates the zoom-to-fit pixel size for a poster inside a viewport box.
 */
export function computeZoomToFit(
  containerWidth: number,
  containerHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  paddingPx = 48
): FitRect {
  const availW = Math.max(120, containerWidth - paddingPx * 2);
  const availH = Math.max(120, containerHeight - paddingPx * 2);
  const scale = Math.min(availW / canvasWidth, availH / canvasHeight);
  return {
    width: Math.round(canvasWidth * scale),
    height: Math.round(canvasHeight * scale),
    scale,
  };
}

/**
 * Inverse-rotates a point in pixel space into a slot's local frame coordinates
 * and tests if it lies inside [-halfW, halfW] x [-halfH, halfH].
 */
export function hitTestSlot(
  px: number,
  py: number,
  slot: Pick<BlueprintSlot, 'x' | 'y' | 'w' | 'h' | 'tilt'>,
  canvasWidth: number,
  canvasHeight: number
): boolean {
  const cx = slot.x * canvasWidth;
  const cy = slot.y * canvasHeight;
  const dx = px - cx;
  const dy = py - cy;
  const rad = (-slot.tilt * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;
  const halfW = (slot.w * canvasWidth) / 2;
  const halfH = (slot.h * canvasHeight) / 2;
  return Math.abs(localX) <= halfW && Math.abs(localY) <= halfH;
}

/** Finds the topmost slot (highest zIndex) under normalized coordinates */
export function findTopSlotAtPoint(
  normX: number,
  normY: number,
  slots: BlueprintSlot[],
  canvasWidth: number,
  canvasHeight: number
): BlueprintSlot | null {
  const sorted = [...slots].sort((a, b) => b.zIndex - a.zIndex);
  const px = normX * canvasWidth;
  const py = normY * canvasHeight;
  for (const slot of sorted) {
    if (hitTestSlot(px, py, slot, canvasWidth, canvasHeight)) {
      return slot;
    }
  }
  return null;
}

/** Simple bounding box hit-test for the draggable custom message */
export function hitTestMessage(
  normX: number,
  normY: number,
  message: MessageConfig,
  canvasWidth: number,
  canvasHeight: number
): boolean {
  if (!message.enabled || !message.text.trim()) return false;
  const fontSizePx = message.fontSize * canvasWidth;
  const lines = message.text.split('\n');
  const maxChars = Math.max(...lines.map((l) => l.length), 4);
  const estW = Math.max(fontSizePx * 2.2, maxChars * fontSizePx * 0.56);
  const estH = Math.max(fontSizePx * 1.4, lines.length * fontSizePx * 1.25);

  const px = normX * canvasWidth;
  const py = normY * canvasHeight;
  const cx = message.x * canvasWidth;
  const cy = message.y * canvasHeight;
  const dx = px - cx;
  const dy = py - cy;
  const rad = (-message.tilt * Math.PI) / 180;
  const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
  const localY = dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(localX) <= estW / 2 + 12 && Math.abs(localY) <= estH / 2 + 10;
}

export interface CoverDrawRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Computes object-cover draw rectangle inside a centered local slot frame
 * ([-frameW/2, frameW/2], [-frameH/2, frameH/2]) with zoom & normalized pan.
 * When `smartBias` is enabled and no vertical pan offset has been manually set,
 * tall portraits are weighted slightly upward (~32% from top) so heads and faces
 * remain comfortably framed.
 */
export function computeCoverDrawRect(
  imgWidth: number,
  imgHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  smartBias = true
): CoverDrawRect {
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const safeZoom = Math.min(4, Math.max(1, zoom));

  const imgAspect = safeImgW / safeImgH;
  const frameAspect = frameWidth / Math.max(1, frameHeight);

  let baseW: number;
  let baseH: number;
  if (imgAspect > frameAspect) {
    baseH = frameHeight;
    baseW = frameHeight * imgAspect;
  } else {
    baseW = frameWidth;
    baseH = frameWidth / imgAspect;
  }

  const dw = baseW * safeZoom;
  const dh = baseH * safeZoom;
  const maxShiftX = Math.max(0, (dw - frameWidth) / 2);
  const maxShiftY = Math.max(0, (dh - frameHeight) / 2);

  // Subtle upward weight when cropping vertically so group/portrait heads stay visible
  const portraitOverflow = dh > frameHeight + 1;
  const defaultBiasY = smartBias && portraitOverflow && offsetY === 0 ? 0.36 : 0;

  const clampedX = Math.min(1, Math.max(-1, offsetX));
  const clampedY = Math.min(1, Math.max(-1, offsetY === 0 ? defaultBiasY : offsetY));

  const dx = -dw / 2 + clampedX * maxShiftX;
  const dy = -dh / 2 + clampedY * maxShiftY;

  return { dx, dy, dw, dh };
}

/** Returns relative luminance (0 = black, 1 = white) for any #RRGGBB hex color */
export function getHexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getInkColorForBackground(bgHex: string): string {
  return getHexLuminance(bgHex) < 0.42 ? '#EAEAE6' : '#1F1F23';
}

export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3);
}

/** Calculates per-slot reveal progress [0..1] during animation playback */
export function getSlotRevealProgress(
  slotOrderIndex: number,
  totalSlots: number,
  elapsedMs: number,
  slotDurationMs: number,
  staggerMs: number
): number {
  if (totalSlots <= 0) return 1;
  const startMs = slotOrderIndex * staggerMs;
  const raw = (elapsedMs - startMs) / Math.max(1, slotDurationMs);
  return easeOutCubic(raw);
}

export function getRevealTiming(
  totalSlots: number,
  speed: 'slow' | 'medium' | 'fast'
): { staggerMs: number; slotDurationMs: number; holdMs: number; totalMs: number } {
  const map = {
    slow: { staggerMs: 360, slotDurationMs: 560, holdMs: 1200 },
    medium: { staggerMs: 220, slotDurationMs: 420, holdMs: 1000 },
    fast: { staggerMs: 130, slotDurationMs: 280, holdMs: 800 },
  };
  const cfg = map[speed];
  const totalMs =
    Math.max(0, totalSlots - 1) * cfg.staggerMs + cfg.slotDurationMs + cfg.holdMs;
  return { ...cfg, totalMs };
}

/**
 * Fits a single slot's frame proportions (w, h) to its placed photo's natural
 * aspect ratio so 16:9 landscapes, 9:16 portraits, and standard photos stay
 * completely uncropped while preserving visual area and keeping the silhouette
 * inside canvas margins.
 */
export function fitSlotToPhotoAspect(
  slot: BlueprintSlot,
  canvasWidth: number,
  canvasHeight: number,
  options?: {
    ignoreLock?: boolean;
    minAspect?: number;
    maxAspect?: number;
    minW?: number;
    maxW?: number;
    minH?: number;
    maxH?: number;
  }
): BlueprintSlot {
  if (!slot.photo) return slot;
  if (slot.locked && !options?.ignoreLock) return slot;

  const natW = Math.max(1, slot.photo.naturalWidth);
  const natH = Math.max(1, slot.photo.naturalHeight);
  const safeCanvasW = Math.max(1, canvasWidth);
  const safeCanvasH = Math.max(1, canvasHeight);

  const minAspect = options?.minAspect ?? 0.46;
  const maxAspect = options?.maxAspect ?? 2.25;
  const targetAspect = Math.min(maxAspect, Math.max(minAspect, natW / natH));

  const minWPx = (options?.minW ?? 0.11) * safeCanvasW;
  const maxWPx = (options?.maxW ?? 0.46) * safeCanvasW;
  const minHPx = (options?.minH ?? 0.088) * safeCanvasH;
  const maxHPx = (options?.maxH ?? 0.42) * safeCanvasH;

  const currWPx = Math.max(1, slot.w * safeCanvasW);
  const currHPx = Math.max(1, slot.h * safeCanvasH);
  const areaPx = currWPx * currHPx;

  let nextWPx = Math.sqrt(areaPx * targetAspect);
  let nextHPx = Math.sqrt(areaPx / targetAspect);

  // Enforce readable minimums while preserving the exact photo aspect ratio
  if (nextWPx < minWPx) {
    nextWPx = minWPx;
    nextHPx = nextWPx / targetAspect;
  }
  if (nextHPx < minHPx) {
    nextHPx = minHPx;
    nextWPx = nextHPx * targetAspect;
  }

  // Enforce upper bounds while preserving the exact photo aspect ratio
  if (nextWPx > maxWPx) {
    nextWPx = maxWPx;
    nextHPx = nextWPx / targetAspect;
  }
  if (nextHPx > maxHPx) {
    nextHPx = maxHPx;
    nextWPx = nextHPx * targetAspect;
  }

  const nextW = nextWPx / safeCanvasW;
  const nextH = nextHPx / safeCanvasH;

  // Keep rotated frame safely inside canvas margins
  const rad = (slot.tilt * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const rotHalfW = (absCos * nextWPx + absSin * nextHPx) / (2 * safeCanvasW);
  const rotHalfH = (absSin * nextWPx + absCos * nextHPx) / (2 * safeCanvasH);

  const marginX = 0.03;
  const marginY = 0.025;
  const minX = Math.min(0.5, marginX + rotHalfW);
  const maxX = Math.max(0.5, 1 - marginX - rotHalfW);
  const minY = Math.min(0.5, marginY + rotHalfH);
  const maxY = Math.max(0.5, 1 - marginY - rotHalfH);

  const nextX = Math.min(maxX, Math.max(minX, slot.x));
  const nextY = Math.min(maxY, Math.max(minY, slot.y));

  return {
    ...slot,
    x: nextX,
    y: nextY,
    w: nextW,
    h: nextH,
    photo: {
      ...slot.photo,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    },
  };
}

/** Applies smart aspect-ratio fitting to every unlocked filled slot in the layout */
export function fitAllSlotsToPhotos(
  slots: BlueprintSlot[],
  canvasWidth: number,
  canvasHeight: number
): BlueprintSlot[] {
  return slots.map((slot) => fitSlotToPhotoAspect(slot, canvasWidth, canvasHeight));
}

/**
 * Exchanges only the placed photos between two blueprint slots, preserving
 * every slot's geometry (x, y, w, h, tilt, zIndex, locked).
 * Resets zoom and pan offsets on swapped photos so smart cover cropping
 * frames each image cleanly inside its new slot aspect ratio.
 * When `autoFitCanvas` is provided, unlocked swapped frames also adapt their
 * proportions to match the newly placed photo's orientation.
 */
export function swapSlotPhotos(
  slots: BlueprintSlot[],
  idA: string,
  idB: string,
  autoFitCanvas?: { width: number; height: number } | null
): BlueprintSlot[] {
  if (idA === idB) return slots;
  const idxA = slots.findIndex((s) => s.id === idA);
  const idxB = slots.findIndex((s) => s.id === idB);
  if (idxA === -1 || idxB === -1) return slots;

  const photoA = slots[idxA].photo;
  const photoB = slots[idxB].photo;
  if (!photoA && !photoB) return slots;

  const resetCrop = (photo: BlueprintSlot['photo']) =>
    photo ? { ...photo, zoom: 1, offsetX: 0, offsetY: 0 } : null;

  return slots.map((slot, idx) => {
    if (idx === idxA) {
      const next = { ...slot, photo: resetCrop(photoB) };
      return autoFitCanvas && next.photo
        ? fitSlotToPhotoAspect(next, autoFitCanvas.width, autoFitCanvas.height)
        : next;
    }
    if (idx === idxB) {
      const next = { ...slot, photo: resetCrop(photoA) };
      return autoFitCanvas && next.photo
        ? fitSlotToPhotoAspect(next, autoFitCanvas.width, autoFitCanvas.height)
        : next;
    }
    return slot;
  });
}


