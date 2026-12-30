# ARCHITECTURE.md — Technical Architecture

This document outlines how **Shaurya Collage Studio** is structured across the React client, Canvas 2D rendering pipeline, and Express + Gemini backend.

## 1. High-Level Diagram

```text
┌────────────────────────────────────────────────────────────────┐
│                        Browser (Client)                        │
│                                                                │
│  TopToolbar ──┐                                                │
│               ├──► App.tsx (State) ──► CanvasStage (Preview)   │
│  Inspector  ──┘          │                   │                 │
│                          │                   ▼                 │
│                          │         canvasRenderer.ts (2D)      │
│                          │          ├── botanicals.ts          │
│                          │          ├── crescent.ts            │
│                          │          ├── grading.ts             │
│                          │          └── canvasMath.ts          │
│                          │                   │                 │
│                          ├──► exportHelpers.ts                 │
│                          │     ├── PNG (2000×3000 / 1080×1920) │
│                          │     └── Video (MediaRecorder)       │
│                          │                                     │
│                          └──► imageLoader.ts (Local FileReader)│
└──────────────────────────────┬─────────────────────────────────┘
                               │ POST /api/blueprint/analyze
                               │ (optional reference image + text)
                               ▼
┌────────────────────────────────────────────────────────────────┐
│                   Express Server (server.ts)                   │
│                                                                │
│  1. Validate payload type, MIME allowlist & 7 MB size limit    │
│  2. Call @google/genai ai.interactions.create (gemini-helium)  │
│     with store: false & structured JSON response_format        │
│  3. Sanitize output via blueprintValidation.ts                 │
│  4. Return normalized JSON blueprint (or clear HTTP error)     │
│                                                                │
│  Dev: mounts Vite middleware  |  Prod: serves dist/            │
└────────────────────────────────────────────────────────────────┘
```

## 2. Rendering Pipeline Parity

All visual outputs funnel through `renderCollageCanvas()` in `src/utils/canvasRenderer.ts`:

1. **Background Fill:** Solid hex color (`#E2E2E2`, `#FAF9F6`, `#111111`, or custom).
2. **Corner Botanicals:** Procedural cubic-Bézier stems, leaves, and blossoms (`botanicals.ts`), ink auto-selected via `getInkColorForBackground()` luminance check.
3. **Crescent Moon Emblem:** Exact circle-circle intersection geometry (`crescent.ts`) with subtle inner fill and hairline contour.
4. **Photo Slots (sorted by `zIndex`):**
   - Optional reveal animation transform (`easeOutCubic` opacity + lift + scale).
   - If photo loaded: soft editorial shadow, clipped frame rectangle, CSS `ctx.filter` grading (`grading.ts`), cover-crop draw rect (`computeCoverDrawRect()`), hairline print border.
   - If empty and `showWireframes` is true: dashed architectural frame, corner tick marks, and tabular slot numeral.
5. **Custom Message:** Rendered last so typography remains razor sharp over frames and emblems (`Cormorant Garamond` italic/regular or `Plus Jakarta Sans`).

### Interactive Overlay (Design vs. Fill Mode)
`CanvasStage.tsx` positions a lightweight pointer-interaction layer directly over the canvas using percentage CSS coordinates matching the normalized `[0..1]` model:
- **Unlocked (`design`)**: Move slots, resize via 4 rotated-aware corner handles, rotate via top knob, delete button (`Delete`/`Backspace` shortcut also supported), and drag the custom message.
- **Locked (`fill`)**: Slot geometry is immutable; dragging inside a populated frame updates `offsetX`/`offsetY`, and floating buttons adjust `zoom` (`100%–300%`) or clear the slot photo.

## 3. Server API Contract

### `POST /api/blueprint/analyze`

Analyzes a reference collage screenshot and/or text description and returns an editable wireframe blueprint.

**Request Body (JSON, max 12 MB JSON payload):**

```json
{
  "description": "Soft arch of 12 overlapping vintage prints",
  "imageBase64": "data:image/png;base64,...",
  "mimeType": "image/png",
  "aspectRatio": "2:3"
}
```

- At least one of `description` or `imageBase64` is required.
- Allowed `mimeType`: `image/png`, `image/jpeg`, `image/jpg`, `image/webp`.
- Estimated decoded image size must be `<= 7 MB`.

**Success Response (`200 OK`):**

```json
{
  "title": "Curved Arch Gallery",
  "backgroundHex": "#E2E2E2",
  "recommendedGrading": "bw-neutral",
  "messageSuggestion": { "x": 0.5, "y": 0.56 },
  "slots": [
    { "x": 0.22, "y": 0.68, "w": 0.18, "h": 0.15, "tilt": -3.5 }
  ]
}
```

**Error Responses:**
- `400`: Missing input, unsupported MIME type, or oversized/malformed image.
- `429`: Gemini API quota exceeded.
- `502`: Empty or unparseable model output.
- `503`: Missing or invalid `GEMINI_API_KEY` on server.
- `500`: Unexpected upstream/server error.

## 4. Validation & Sanitization

`src/utils/blueprintValidation.ts` is shared directly between `server.ts` and unit tests:
- Caps slot count at `30` (rejects empty `slots` arrays).
- Clamps `w` to `[0.08, 0.5]`, `h` to `[0.06, 0.45]`, `x`/`y` inside safe canvas margins, and `tilt` to `[-35, 35]`.
- Normalizes 3-digit and 6-digit hex codes with `#E2E2E2` fallback.
- Validates `recommendedGrading` against the known preset allowlist.

## 5. Testing Strategy

Pure domain logic is decoupled from React and tested with Node's built-in test runner via `tsx`:

```bash
npx tsx --test src/utils/blueprintGenerators.test.ts src/utils/canvasMath.test.ts
```

Covered behaviors:
- Parametric slot counts (`6–30`), clamping, bounds integrity, and zero-tilt determinism across all 5 shapes.
- AI JSON sanitization and rejection of malformed inputs.
- Zoom-to-fit aspect ratio preservation.
- Rotated frame inverse-transform hit-testing.
- Cover-crop pan/zoom math.
- Background luminance auto-contrast.
- Reveal timing & easing bounds.
- Grading CSS filter string generation.
