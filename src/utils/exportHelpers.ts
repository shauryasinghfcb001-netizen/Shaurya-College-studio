import type {
  AspectRatioKey,
  BlueprintSlot,
  DecorConfig,
  GradingConfig,
  MessageConfig,
  RevealSpeed,
} from '../types/collage';
import { CANVAS_DIMENSIONS } from '../types/collage';
import { getRevealTiming } from './canvasMath';
import { renderCollageCanvas } from './canvasRenderer';
import { loadImageElement } from './imageLoader';

export interface ExportCollagePayload {
  slots: BlueprintSlot[];
  aspectRatio: AspectRatioKey;
  backgroundColor: string;
  grading: GradingConfig;
  message: MessageConfig;
  decor: DecorConfig;
}

async function ensureFontsAndImages(slots: BlueprintSlot[]): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font ready rejects
    }
  }
  const uniqueUrls = new Set<string>();
  for (const s of slots) {
    if (s.photo?.src) uniqueUrls.add(s.photo.src);
  }
  await Promise.all(
    Array.from(uniqueUrls).map((url) =>
      loadImageElement(url).catch(() => null)
    )
  );
}

function triggerDownload(blob: Blob, filename: string, revokeDelayMs = 15_000): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (revokeDelayMs > 0) {
    setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);
  }
  return url;
}

export interface ExportedVideoResult {
  format: string;
  filename: string;
  url: string;
  sizeBytes: number;
}

export function formatVideoSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function exportHighResPng(payload: ExportCollagePayload): Promise<void> {
  await ensureFontsAndImages(payload.slots);
  const dims = CANVAS_DIMENSIONS[payload.aspectRatio];
  const offscreen = document.createElement('canvas');
  offscreen.width = dims.width;
  offscreen.height = dims.height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas for PNG export.');
  }

  renderCollageCanvas({
    ctx,
    width: dims.width,
    height: dims.height,
    slots: payload.slots,
    backgroundColor: payload.backgroundColor,
    grading: payload.grading,
    message: payload.message,
    decor: payload.decor,
    showWireframes: payload.slots.every((s) => !s.photo),
    reveal: null,
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to encode PNG file.'));
    }, 'image/png');
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const ratioSlug = payload.aspectRatio.replace(':', 'x');
  triggerDownload(blob, `shaurya-collage-${ratioSlug}-${stamp}.png`, 10_000);
}

function pickSupportedVideoMimeType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export async function exportRevealVideo(
  payload: ExportCollagePayload,
  speed: RevealSpeed,
  onProgress?: (pct: number) => void
): Promise<ExportedVideoResult> {
  await ensureFontsAndImages(payload.slots);
  const { mimeType, ext } = pickSupportedVideoMimeType();

  // Record at balanced HD dimensions for smooth encoding
  const baseDims = CANVAS_DIMENSIONS[payload.aspectRatio];
  const videoScale = payload.aspectRatio === '2:3' ? 0.54 : 1.0; // 1080x1620 or 1080x1920
  const width = Math.round(baseDims.width * videoScale);
  const height = Math.round(baseDims.height * videoScale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize video canvas.');
  }
  if (typeof canvas.captureStream !== 'function') {
    throw new Error('This browser does not support canvas video capture.');
  }

  const fps = 30;
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType, videoBitsPerSecond: 6_000_000 } : { videoBitsPerSecond: 6_000_000 }
  );

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const timing = getRevealTiming(payload.slots.length, speed);
  const showWireframes = payload.slots.every((s) => !s.photo);

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    };
    recorder.onerror = () => {
      reject(new Error('Video recording encountered an error.'));
    };
  });

  // Paint initial background frame before starting recorder
  renderCollageCanvas({
    ctx,
    width,
    height,
    slots: payload.slots,
    backgroundColor: payload.backgroundColor,
    grading: payload.grading,
    message: payload.message,
    decor: payload.decor,
    showWireframes,
    reveal: { elapsedMs: 0, staggerMs: timing.staggerMs, slotDurationMs: timing.slotDurationMs },
  });

  // Use 250ms timeslices so data chunks flush steadily during playback
  recorder.start(250);

  const startTs = performance.now();
  await new Promise<void>((resolve) => {
    const tick = (now: number) => {
      const elapsed = now - startTs;
      const clampedElapsed = Math.min(elapsed, timing.totalMs);
      renderCollageCanvas({
        ctx,
        width,
        height,
        slots: payload.slots,
        backgroundColor: payload.backgroundColor,
        grading: payload.grading,
        message: payload.message,
        decor: payload.decor,
        showWireframes,
        reveal: {
          elapsedMs: clampedElapsed,
          staggerMs: timing.staggerMs,
          slotDurationMs: timing.slotDurationMs,
        },
      });
      onProgress?.(Math.min(100, Math.round((clampedElapsed / timing.totalMs) * 100)));

      if (elapsed < timing.totalMs) {
        requestAnimationFrame(tick);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(tick);
  });

  if (typeof recorder.requestData === 'function' && recorder.state === 'recording') {
    try {
      recorder.requestData();
    } catch {
      // Safe to proceed straight to stop
    }
  }
  recorder.stop();
  const blob = await stopped;
  stream.getTracks().forEach((t) => t.stop());

  if (!blob || blob.size === 0) {
    throw new Error('Recorded video was empty. Try a slower speed or a different browser.');
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const ratioSlug = payload.aspectRatio.replace(':', 'x');
  const filename = `shaurya-collage-reveal-${ratioSlug}-${stamp}.${ext}`;
  // Keep URL alive for the caller's manual save link (caller revokes on replace/unmount)
  const url = triggerDownload(blob, filename, 0);
  return {
    format: ext.toUpperCase(),
    filename,
    url,
    sizeBytes: blob.size,
  };
}

