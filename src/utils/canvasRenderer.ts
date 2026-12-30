import type {
  BlueprintSlot,
  DecorConfig,
  GradingConfig,
  MessageConfig,
} from '../types/collage';
import { drawCornerBotanicals } from './botanicals';
import {
  computeCoverDrawRect,
  getHexLuminance,
  getInkColorForBackground,
  getSlotRevealProgress,
} from './canvasMath';
import { drawCrescentEmblem } from './crescent';
import {
  applyFilmicBwToPixels,
  buildFilmicBwLut,
  buildGradingFilter,
  getGrainTileCanvas,
} from './grading';
import { getCachedImage } from './imageLoader';

export interface RenderCollageOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  slots: BlueprintSlot[];
  backgroundColor: string;
  grading: GradingConfig;
  message: MessageConfig;
  decor: DecorConfig;
  /** When true, show faint numbered drafting wireframes for empty slots */
  showWireframes: boolean;
  /** Optional active reveal animation state */
  reveal?: {
    elapsedMs: number;
    staggerMs: number;
    slotDurationMs: number;
  } | null;
}

// Fast bounded offscreen cache for LUT-graded filmic B&W images so preview stays 60fps
const lutImageCache = new Map<string, HTMLCanvasElement>();
const MAX_LUT_CACHE = 48;

function getFilmicBwSource(
  img: HTMLImageElement,
  srcKey: string,
  contrast: number,
  brightness: number,
  highRes: boolean
): HTMLCanvasElement | HTMLImageElement {
  const maxDim = highRes ? 1600 : 720;
  const cacheKey = `${srcKey}|${contrast}|${brightness}|${maxDim}`;
  const cached = lutImageCache.get(cacheKey);
  if (cached) return cached;

  const iw = img.naturalWidth || 800;
  const ih = img.naturalHeight || 800;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const tw = Math.max(1, Math.round(iw * scale));
  const th = Math.max(1, Math.round(ih * scale));

  const off = document.createElement('canvas');
  off.width = tw;
  off.height = th;
  const octx = off.getContext('2d', { willReadFrequently: true });
  if (!octx) return img;

  try {
    octx.drawImage(img, 0, 0, tw, th);
    const imageData = octx.getImageData(0, 0, tw, th);
    const lut = buildFilmicBwLut(contrast, brightness);
    applyFilmicBwToPixels(imageData.data, lut);
    octx.putImageData(imageData, 0, 0);

    if (lutImageCache.size >= MAX_LUT_CACHE) {
      const firstKey = lutImageCache.keys().next().value;
      if (firstKey) lutImageCache.delete(firstKey);
    }
    lutImageCache.set(cacheKey, off);
    return off;
  } catch {
    // Fallback cleanly if canvas pixel read is blocked by CORS
    return img;
  }
}

function getMessageFontFamily(style: MessageConfig['fontStyle']): {
  family: string;
  fontStyle: string;
  weight: string;
  letterSpacing: string;
} {
  if (style === 'script') {
    return {
      family: '"Cormorant Garamond", Georgia, serif',
      fontStyle: 'italic',
      weight: '400',
      letterSpacing: '-0.012em',
    };
  }
  if (style === 'serif') {
    return {
      family: '"Cormorant Garamond", Georgia, serif',
      fontStyle: 'normal',
      weight: '400',
      letterSpacing: '0.01em',
    };
  }
  return {
    family: '"Plus Jakarta Sans", system-ui, sans-serif',
    fontStyle: 'normal',
    weight: '400',
    letterSpacing: '0.01em',
  };
}

/**
 * Authoritative Canvas 2D renderer shared identically by live preview,
 * high-resolution PNG export, reveal animation playback, and video recording.
 */
export function renderCollageCanvas(opts: RenderCollageOptions): void {
  const {
    ctx,
    width,
    height,
    slots,
    backgroundColor,
    grading,
    message,
    decor,
    showWireframes,
    reveal,
  } = opts;

  const isDarkBg = getHexLuminance(backgroundColor) < 0.42;
  const inkColor = getInkColorForBackground(backgroundColor);
  const filterString = buildGradingFilter(grading);
  const useFilmicLut = grading.preset === 'bw-neutral';
  const highRes = width >= 1400;
  const grainCanvas = grading.grain ? getGrainTileCanvas() : null;
  const grainPattern = grainCanvas ? ctx.createPattern(grainCanvas, 'repeat') : null;

  // 1. Solid archival matte background
  ctx.save();
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // 2. Asymmetric organic botanical branches along canvas edges
  if (decor.floralDensity !== 'none') {
    drawCornerBotanicals(
      ctx,
      width,
      height,
      decor.floralDensity,
      inkColor,
      decor.floralScale,
      decor.floralOpacity
    );
  }

  // 3. Ultra-thin architectural hairline crescent emblem tucked beside the message
  if (decor.crescent.enabled) {
    const crescentFade = reveal ? Math.min(1, reveal.elapsedMs / 520) : 1;
    ctx.save();
    ctx.globalAlpha = crescentFade;
    drawCrescentEmblem(ctx, width, height, decor.crescent, inkColor);
    ctx.restore();
  }

  // 4. Sort and render crisp 90° borderless photo frames
  const sortedSlots = [...slots].sort((a, b) => a.zIndex - b.zIndex);
  const totalSlots = sortedSlots.length;

  sortedSlots.forEach((slot, orderIdx) => {
    const progress = reveal
      ? getSlotRevealProgress(
          orderIdx,
          totalSlots,
          reveal.elapsedMs,
          reveal.slotDurationMs,
          reveal.staggerMs
        )
      : 1;

    if (progress <= 0.001) return;

    const cx = slot.x * width;
    const cy = slot.y * height;
    const frameW = slot.w * width;
    const frameH = slot.h * height;
    const rad = (slot.tilt * Math.PI) / 180;

    const revealLiftY = reveal ? (1 - progress) * height * 0.018 : 0;
    const revealScale = reveal ? 0.95 + 0.05 * progress : 1;

    ctx.save();
    ctx.globalAlpha = progress;
    ctx.translate(cx, cy + revealLiftY);
    ctx.rotate(rad);
    ctx.scale(revealScale, revealScale);

    const img = slot.photo ? getCachedImage(slot.photo.src) : null;

    if (img && slot.photo) {
      // Very restrained editorial contact shadow solely to separate subtle overlaps
      ctx.save();
      ctx.shadowColor = isDarkBg ? 'rgba(0, 0, 0, 0.42)' : 'rgba(18, 18, 22, 0.14)';
      ctx.shadowBlur = Math.max(5, width * 0.009);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(2, width * 0.0028);
      ctx.fillStyle = isDarkBg ? '#1F1F23' : '#EAEAE8';
      ctx.fillRect(-frameW / 2, -frameH / 2, frameW, frameH);
      ctx.restore();

      // Clip sharply at crisp 90° borderless edges
      ctx.save();
      ctx.beginPath();
      ctx.rect(-frameW / 2, -frameH / 2, frameW, frameH);
      ctx.clip();

      const drawRect = computeCoverDrawRect(
        img.naturalWidth || slot.photo.naturalWidth,
        img.naturalHeight || slot.photo.naturalHeight,
        frameW,
        frameH,
        slot.photo.zoom,
        slot.photo.offsetX,
        slot.photo.offsetY,
        true
      );

      if (useFilmicLut) {
        const gradedSource = getFilmicBwSource(
          img,
          slot.photo.src,
          grading.contrast,
          grading.brightness,
          highRes
        );
        if (gradedSource === img) {
          try {
            ctx.filter = filterString;
          } catch {
            ctx.filter = 'none';
          }
        }
        ctx.drawImage(gradedSource, drawRect.dx, drawRect.dy, drawRect.dw, drawRect.dh);
        ctx.filter = 'none';
      } else {
        try {
          ctx.filter = filterString;
        } catch {
          ctx.filter = 'none';
        }
        ctx.drawImage(img, drawRect.dx, drawRect.dy, drawRect.dw, drawRect.dh);
        ctx.filter = 'none';
      }

      // Subtle analog silver-halide grain overlay when enabled
      if (grainPattern) {
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = grainPattern;
        ctx.fillRect(-frameW / 2, -frameH / 2, frameW, frameH);
        ctx.restore();
      }

      ctx.restore();
    } else if (showWireframes) {
      // Minimalist borderless-edge drafting wireframe slot
      ctx.save();
      ctx.fillStyle = isDarkBg ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.54)';
      ctx.fillRect(-frameW / 2, -frameH / 2, frameW, frameH);

      ctx.strokeStyle = isDarkBg ? 'rgba(234, 234, 230, 0.34)' : 'rgba(24, 24, 27, 0.26)';
      ctx.lineWidth = Math.max(0.8, width * 0.00085);
      ctx.strokeRect(-frameW / 2, -frameH / 2, frameW, frameH);

      // Subtle slot index numeral
      const labelSize = Math.max(11, Math.min(frameW, frameH) * 0.15);
      ctx.font = `400 ${labelSize}px "IBM Plex Mono", monospace`;
      ctx.fillStyle = isDarkBg ? 'rgba(234, 234, 230, 0.55)' : 'rgba(24, 24, 27, 0.44)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const idxText = String(orderIdx + 1).padStart(2, '0');
      ctx.fillText(idxText, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  });

  // 5. Refined editorial custom message tucked cleanly inside negative space
  if (message.enabled && message.text.trim().length > 0) {
    const msgFade = reveal
      ? Math.min(
          1,
          Math.max(
            0,
            (reveal.elapsedMs - Math.max(0, totalSlots - 2) * reveal.staggerMs * 0.55) / 520
          )
        )
      : 1;

    if (msgFade > 0.01) {
      const { family, fontStyle, weight, letterSpacing } = getMessageFontFamily(message.fontStyle);
      const fontSizePx = message.fontSize * width;
      const lineHeight = fontSizePx * 1.18;
      const lines = message.text.split('\n');

      ctx.save();
      ctx.globalAlpha = msgFade;
      ctx.translate(message.x * width, message.y * height);
      ctx.rotate((message.tilt * Math.PI) / 180);
      ctx.font = `${fontStyle} ${weight} ${fontSizePx}px ${family}`;
      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = letterSpacing;
      }
      ctx.fillStyle = message.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const totalH = (lines.length - 1) * lineHeight;
      lines.forEach((line, i) => {
        ctx.fillText(line, 0, i * lineHeight - totalH / 2);
      });
      ctx.restore();
    }
  }
}
