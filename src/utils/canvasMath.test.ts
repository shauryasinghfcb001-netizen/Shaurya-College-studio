import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCoverDrawRect,
  computeZoomToFit,
  fitAllSlotsToPhotos,
  fitSlotToPhotoAspect,
  getInkColorForBackground,
  getRevealTiming,
  getSlotRevealProgress,
  hitTestSlot,
  swapSlotPhotos,
} from './canvasMath';
import type { BlueprintSlot } from '../types/collage';
import { buildFilmicBwLut, buildGradingFilter } from './grading';

test('computeZoomToFit fits poster inside container while preserving aspect ratio', () => {
  const fit = computeZoomToFit(1000, 800, 2000, 3000, 40);
  assert.ok(fit.width <= 920);
  assert.ok(fit.height <= 720);
  const ratio = fit.width / fit.height;
  assert.ok(Math.abs(ratio - 2 / 3) < 0.01);
});

test('hitTestSlot accurately detects points inside rotated frame', () => {
  const slot = { x: 0.5, y: 0.5, w: 0.2, h: 0.2, tilt: 0 };
  assert.equal(hitTestSlot(500, 500, slot, 1000, 1000), true);
  assert.equal(hitTestSlot(200, 200, slot, 1000, 1000), false);

  const rotated = { x: 0.5, y: 0.5, w: 0.3, h: 0.1, tilt: 90 };
  // Point directly above center should hit when rotated 90 degrees
  assert.equal(hitTestSlot(500, 380, rotated, 1000, 1000), true);
  // Point to the right outside thin width should miss
  assert.equal(hitTestSlot(620, 500, rotated, 1000, 1000), false);
});

test('computeCoverDrawRect fills frame and biases tall portraits upward to protect faces', () => {
  const base = computeCoverDrawRect(1600, 800, 200, 200, 1, 0, 0);
  assert.equal(base.dh, 200);
  assert.equal(base.dw, 400);
  assert.equal(base.dx, -200);

  const portraitSmart = computeCoverDrawRect(800, 1600, 200, 200, 1, 0, 0, true);
  const portraitCenter = computeCoverDrawRect(800, 1600, 200, 200, 1, 0, 0, false);
  assert.ok(portraitSmart.dy > portraitCenter.dy, 'smart crop should shift tall image downward to show upper third/head');

  const zoomedLeft = computeCoverDrawRect(1000, 1000, 200, 200, 2, 1, 0);
  assert.equal(zoomedLeft.dw, 400);
  assert.equal(zoomedLeft.dx, -100);
});

test('buildFilmicBwLut lifts pure blacks and rolls off top highlights monotonically', () => {
  const lut = buildFilmicBwLut(100, 100);
  assert.equal(lut.length, 256);
  assert.ok(lut[0] >= 12 && lut[0] <= 24, `expected lifted shadow toe, got ${lut[0]}`);
  assert.ok(lut[255] >= 240 && lut[255] <= 252, `expected soft highlight shoulder, got ${lut[255]}`);
  assert.ok(lut[200] > lut[128] && lut[128] > lut[40]);
});

test('ink color adapts automatically to dark and light canvas backgrounds', () => {
  assert.equal(getInkColorForBackground('#111111'), '#EAEAE6');
  assert.equal(getInkColorForBackground('#FAF9F6'), '#1F1F23');
  assert.equal(getInkColorForBackground('#E2E2E2'), '#1F1F23');
});

test('reveal timing and slot progress interpolate smoothly from 0 to 1', () => {
  const timing = getRevealTiming(10, 'medium');
  assert.ok(timing.totalMs > 2000);
  assert.equal(getSlotRevealProgress(2, 10, 0, timing.slotDurationMs, timing.staggerMs), 0);
  assert.equal(getSlotRevealProgress(0, 10, timing.totalMs, timing.slotDurationMs, timing.staggerMs), 1);
  const mid = getSlotRevealProgress(0, 10, timing.slotDurationMs / 2, timing.slotDurationMs, timing.staggerMs);
  assert.ok(mid > 0 && mid < 1);
});

test('buildGradingFilter generates expected CSS filter strings', () => {
  assert.ok(
    buildGradingFilter({ preset: 'bw-neutral', contrast: 100, brightness: 100, grain: false }).includes('grayscale(100%)')
  );
  assert.ok(
    buildGradingFilter({ preset: 'warm-film', contrast: 100, brightness: 100, grain: false }).includes('sepia(')
  );
  assert.equal(
    buildGradingFilter({ preset: 'original', contrast: 100, brightness: 100, grain: false }),
    'contrast(100%) brightness(100%)'
  );
});

test('swapSlotPhotos exchanges photos, resets crop framing, and preserves slot geometry', () => {
  const slots: BlueprintSlot[] = [
    {
      id: 'a',
      x: 0.2,
      y: 0.3,
      w: 0.25,
      h: 0.2,
      tilt: -2,
      zIndex: 1,
      locked: true,
      photo: {
        src: 'photo-a.jpg',
        name: 'A',
        naturalWidth: 1000,
        naturalHeight: 800,
        zoom: 1.8,
        offsetX: 0.4,
        offsetY: -0.2,
      },
    },
    {
      id: 'b',
      x: 0.7,
      y: 0.6,
      w: 0.18,
      h: 0.26,
      tilt: 1.5,
      zIndex: 2,
      photo: {
        src: 'photo-b.jpg',
        name: 'B',
        naturalWidth: 800,
        naturalHeight: 1200,
        zoom: 1.4,
        offsetX: -0.3,
        offsetY: 0.5,
      },
    },
    {
      id: 'c',
      x: 0.5,
      y: 0.8,
      w: 0.2,
      h: 0.2,
      tilt: 0,
      zIndex: 3,
      photo: null,
    },
  ];

  const swapped = swapSlotPhotos(slots, 'a', 'b');
  assert.equal(swapped[0].photo?.src, 'photo-b.jpg');
  assert.equal(swapped[1].photo?.src, 'photo-a.jpg');
  assert.equal(swapped[0].photo?.zoom, 1);
  assert.equal(swapped[0].photo?.offsetX, 0);
  assert.equal(swapped[0].photo?.offsetY, 0);
  assert.equal(swapped[1].photo?.zoom, 1);
  assert.equal(swapped[0].x, 0.2);
  assert.equal(swapped[0].tilt, -2);
  assert.equal(swapped[0].locked, true);
  assert.equal(swapped[1].x, 0.7);
  assert.equal(swapped[1].tilt, 1.5);

  const movedToEmpty = swapSlotPhotos(slots, 'a', 'c');
  assert.equal(movedToEmpty[0].photo, null);
  assert.equal(movedToEmpty[2].photo?.src, 'photo-a.jpg');
  assert.equal(movedToEmpty[2].photo?.zoom, 1);

  assert.equal(swapSlotPhotos(slots, 'a', 'a'), slots);
  assert.equal(swapSlotPhotos(slots, 'a', 'missing'), slots);
});

test('fitSlotToPhotoAspect matches 16:9 and 9:16 ratios without trimming and respects canvas bounds', () => {
  const wideSlot: BlueprintSlot = {
    id: 'wide',
    x: 0.14,
    y: 0.22,
    w: 0.18,
    h: 0.14,
    tilt: -2,
    zIndex: 1,
    photo: {
      src: 'wide.jpg',
      name: '16x9',
      naturalWidth: 1600,
      naturalHeight: 900,
      zoom: 1.5,
      offsetX: 0.2,
      offsetY: -0.1,
    },
  };

  const fittedWide = fitSlotToPhotoAspect(wideSlot, 2000, 3000);
  const wideRatio = (fittedWide.w * 2000) / (fittedWide.h * 3000);
  assert.ok(Math.abs(wideRatio - 16 / 9) < 0.01, `expected 16:9 ratio, got ${wideRatio}`);
  assert.equal(fittedWide.photo?.zoom, 1);
  assert.equal(fittedWide.photo?.offsetX, 0);
  assert.ok(fittedWide.x - fittedWide.w / 2 >= 0.025, 'wide slot should stay inside left canvas margin');

  const tallSlot: BlueprintSlot = {
    id: 'tall',
    x: 0.5,
    y: 0.5,
    w: 0.2,
    h: 0.12,
    tilt: 1.5,
    zIndex: 2,
    photo: {
      src: 'tall.jpg',
      name: '9x16',
      naturalWidth: 900,
      naturalHeight: 1600,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    },
  };

  const fittedTall = fitSlotToPhotoAspect(tallSlot, 2000, 3000);
  const tallRatio = (fittedTall.w * 2000) / (fittedTall.h * 3000);
  assert.ok(Math.abs(tallRatio - 9 / 16) < 0.01, `expected 9:16 ratio, got ${tallRatio}`);
  assert.ok(fittedTall.h > tallSlot.h, 'tall portrait frame should expand vertically to avoid cropping');

  const lockedSlot: BlueprintSlot = { ...tallSlot, id: 'locked', locked: true };
  const batch = fitAllSlotsToPhotos([wideSlot, lockedSlot], 2000, 3000);
  assert.equal(batch[1].w, lockedSlot.w, 'locked slot must remain untouched during batch fit');
  assert.equal(batch[1].h, lockedSlot.h, 'locked slot must remain untouched during batch fit');

  // Auto-fit during swap keeps both photos matching their new frame orientations
  const swappedFitted = swapSlotPhotos([wideSlot, tallSlot], 'wide', 'tall', {
    width: 2000,
    height: 3000,
  });
  const ratio0 = (swappedFitted[0].w * 2000) / (swappedFitted[0].h * 3000);
  const ratio1 = (swappedFitted[1].w * 2000) / (swappedFitted[1].h * 3000);
  assert.ok(Math.abs(ratio0 - 9 / 16) < 0.01);
  assert.ok(Math.abs(ratio1 - 16 / 9) < 0.01);
});


