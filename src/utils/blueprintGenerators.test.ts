import test from 'node:test';
import assert from 'node:assert/strict';
import { generateBlueprint } from './blueprintGenerators';
import { sanitizeBlueprintAnalysis } from './blueprintValidation';
import type { BlueprintShape } from '../types/collage';

const SHAPES: BlueprintShape[] = ['c-curve', 'heart', 'arch', 'spiral', 'grid'];

test('parametric generators honor requested photo count (6 to 30) and bounds', () => {
  for (const shape of SHAPES) {
    for (const count of [6, 14, 30]) {
      const result = generateBlueprint({
        shape,
        count,
        gap: 30,
        tilt: 6,
        seed: 101,
        aspectRatio: '2:3',
      });
      assert.equal(result.slots.length, count, `${shape} should produce ${count} slots`);
      for (const s of result.slots) {
        assert.ok(s.x >= 0 && s.x <= 1, `${shape} x out of bounds: ${s.x}`);
        assert.ok(s.y >= 0 && s.y <= 1, `${shape} y out of bounds: ${s.y}`);
        assert.ok(s.w > 0 && s.w <= 0.5, `${shape} w out of bounds: ${s.w}`);
        assert.ok(s.h > 0 && s.h <= 0.5, `${shape} h out of bounds: ${s.h}`);
        assert.ok(s.tilt >= -45 && s.tilt <= 45, `${shape} tilt out of bounds: ${s.tilt}`);
      }
    }
  }
});

test('parametric generators clamp out-of-range counts cleanly', () => {
  const low = generateBlueprint({
    shape: 'heart',
    count: 2,
    gap: 20,
    tilt: 4,
    aspectRatio: '9:16',
  });
  const high = generateBlueprint({
    shape: 'grid',
    count: 99,
    gap: 20,
    tilt: 4,
    aspectRatio: '9:16',
  });
  assert.equal(low.slots.length, 6);
  assert.equal(high.slots.length, 30);
});

test('zero tilt produces strictly zero-degree frames on editorial grid', () => {
  const res = generateBlueprint({
    shape: 'grid',
    count: 9,
    gap: 25,
    tilt: 0,
    seed: 7,
    aspectRatio: '2:3',
  });
  for (const s of res.slots) {
    assert.equal(s.tilt, 0);
  }
});

test('default C-Curve 18-frame editorial cluster keeps micro-tilts in -2.5°..+1.5°', () => {
  const res = generateBlueprint({
    shape: 'c-curve',
    count: 18,
    gap: 24,
    tilt: 2.5,
    seed: 4219,
    aspectRatio: '2:3',
  });
  assert.equal(res.slots.length, 18);
  for (const s of res.slots) {
    assert.ok(s.tilt >= -2.5 && s.tilt <= 1.5, `tilt ${s.tilt} outside [-2.5, 1.5]`);
  }
});

test('sanitizeBlueprintAnalysis clamps values and validates hex/grading', () => {
  const sanitized = sanitizeBlueprintAnalysis({
    title: 'Curved Gallery',
    backgroundHex: '#fff',
    recommendedGrading: 'warm-film',
    slots: [
      { x: -1, y: 2, w: 0.9, h: 0.01, tilt: 90 },
      { x: 0.5, y: 0.5, w: 0.2, h: 0.16, tilt: -5 },
    ],
    messageSuggestion: { x: 0.5, y: 0.85 },
  });

  assert.equal(sanitized.title, 'Curved Gallery');
  assert.equal(sanitized.backgroundHex, '#FFFFFF');
  assert.equal(sanitized.recommendedGrading, 'warm-film');
  assert.equal(sanitized.slots.length, 2);
  assert.equal(sanitized.slots[0].w, 0.5);
  assert.equal(sanitized.slots[0].h, 0.06);
  assert.equal(sanitized.slots[0].tilt, 35);
  assert.deepEqual(sanitized.messageSuggestion, { x: 0.5, y: 0.85 });
});

test('sanitizeBlueprintAnalysis rejects invalid or empty slot arrays', () => {
  assert.throws(() => sanitizeBlueprintAnalysis({ slots: [] }));
  assert.throws(() => sanitizeBlueprintAnalysis(null));
});
