# PROJECT.md — Shaurya Collage Studio

This document captures the full product context, design decisions, user workflows, data contracts, and engineering invariants for **Shaurya Collage Studio**. It is intended for developers, collaborators, and maintainers picking up the repository from GitHub.

## 1. Product Vision

**Shaurya Collage Studio** is a minimalist, privacy-first web application for designing, filling, grading, and animating editorial photo collages directly in the browser. It avoids cloud photo storage completely: user photographs remain inside local browser memory from import through final export.

## 2. Core User Workflows

### Workflow A: Unlock -> Customize -> Lock
1. The app opens in **Unlocked (Design Mode)** showing an editable C-Curve wireframe on a `2:3` poster canvas.
2. Users switch parametric shapes, drag/resize/rotate individual frames, reposition the custom message, add new slots, or delete unwanted slots.
3. Users toggle to **Locked (Fill Mode)** so the wireframe freezes cleanly. Now dragging inside a frame pans the placed photo, and zooming/replacing/removing photos never shifts the underlying blueprint.

### Workflow B: Parametric & AI Reference Blueprints
- **Parametric Generators:** Deterministic seeded math produces five silhouettes (`C-Curve`, `Heart`, `Arch`, `Spiral`, `Grid`) across `6–30` slots with live `Gap / Spacing` and `Micro-Tilt` controls. Existing uploaded photos are preserved in slot order whenever parameters change.
- **AI Reference-to-Blueprint:** Users attach a reference image (PNG/JPEG/WebP, max 7 MB) and/or enter a short shape description. The Express endpoint (`POST /api/blueprint/analyze`) calls Gemini Vision (`gemini-helium`) via the Interactions API with a strict JSON schema. Returned coordinates, dimensions, tilts, hex color, and grading preset are sanitized server-side before rendering as an editable wireframe.

### Workflow C: Optional Message & Editorial Decor
Every decorative element has an independent toggle so users can export anything from an ornate poetic poster to a completely bare photographic grid:
- **Custom Message:** ON/OFF switch, text area (placeholder `"Love you all,"`), font style (`Script`, `Serif`, `Sans`), size slider, ink swatches + custom color picker, drag-to-reposition when Unlocked, and reset position button.
- **Crescent Moon Emblem:** ON/OFF toggle, size slider, and opacity slider. Drawn geometrically with fine-line ink automatically contrasted against the background luminance.
- **Corner Botanicals:** Procedural fine-line olive/floral sprigs drawn directly on Canvas 2D with four density levels (`None`, `Minimal`, `Balanced`, `Lush`).

### Workflow D: Grading, Aspect Ratio & Export
- **Canvas Background:** Flat Light Gray (`#E2E2E2`), Milk White (`#FAF9F6`), Charcoal (`#111111`), plus custom hex picker. Switching across the dark/light luminance threshold auto-adjusts default message ink contrast so text stays readable.
- **Batch Photo Grading:** `Neutral B&W` (high-contrast monochrome), `Warm Film`, `Soft Sepia`, and `Original Color`, paired with global `Contrast` and `Brightness` sliders.
- **Aspect Ratios:** `2:3` (`2000 × 3000 px`) and `9:16` (`1080 × 1920 px`).
- **Exports & Animation:**
  - `Export PNG` renders at full target resolution (`2000 × 3000` or `1080 × 1920`).
  - `Play Reveal` animates slots easing onto the canvas sequentially on screen (`Slow`, `Medium`, `Fast`).
  - `Export Video` captures the same reveal animation via `canvas.captureStream(30)` + `MediaRecorder` and downloads `.mp4` or `.webm` based on codec availability.

## 3. Coordinate System & Data Model

All layout geometry uses **normalized center-based coordinates** so every layout scales identically across responsive preview sizes, `2:3`/`9:16` exports, and AI Vision outputs:

- `(0, 0)` is the top-left corner of the poster; `(1, 1)` is bottom-right.
- `slot.x`, `slot.y`: normalized **center** of the photo frame (`[0..1]`).
- `slot.w`, `slot.h`: normalized width relative to canvas width and height relative to canvas height.
- `slot.tilt`: rotation in degrees around `(slot.x, slot.y)`, clamped to `[-45, 45]`.
- `slot.zIndex`: integer stacking order (also controls sequential order in Reveal animations).
- `slot.photo`: `null` or `{ src, name, naturalWidth, naturalHeight, zoom, offsetX, offsetY }`.

See `src/types/collage.ts` for full TypeScript definitions.

## 4. Design System

- **Aesthetic:** Editorial print studio / Swiss contact-sheet precision.
- **Studio Palette:**
  - Workspace background: `#EAEAE8` (cool archival stone).
  - Structural surfaces: `#FFFFFF` toolbar & inspector with `1px solid #DFDFDB` hairlines.
  - Primary ink & CTA: `#18181B`.
  - Muted ink: `#52525B` / `#71717A`.
  - Active selection blueprint accent: `#2563EB` (reserved for transform outlines & handles).
- **Typography:**
  - UI & Controls: `Plus Jakarta Sans`
  - Editorial Message (Script italic & Serif): `Cormorant Garamond`
  - Coordinates, ratios, slider readouts: `IBM Plex Mono` (`tabular-nums`)
- **Responsive Layout:**
  - Desktop (`>= 1024px`): Full-viewport `h-screen` three-part studio (`TopToolbar` + centered zoom-to-fit `CanvasStage` + `320px` right `InspectorSidebar`).
  - Mobile (`< 1024px`): Compact toolbar with slide-over `InspectorSidebar` drawer containing mode, ratio, and upload controls.

## 5. Bundled Sample Photography

Five locally stored editorial photographs live in `src/assets/images/` and are referenced solely through the optional **Sample Photos** button (`SAMPLE_PHOTOS` in `src/types/collage.ts`). Vite's `copy-unbundled-src-assets` plugin in `vite.config.ts` copies `src/assets/` into `dist/src/assets/` during production builds.

## 6. Key Engineering Invariants

1. **Single Authoritative Renderer:** `src/utils/canvasRenderer.ts` powers the on-screen preview, full-res PNG export, live reveal preview, and `MediaRecorder` video export so output always matches preview pixel-for-pixel.
2. **Zero Backend Photo Storage:** Uploaded user photos stay in browser memory (`FileReader` data URLs).
3. **Server-Side Secret Boundary:** `GEMINI_API_KEY` is read exclusively in `server.ts` and never sent to or bundled in the client.
4. **Honest Error Handling:** Failed AI requests or export errors surface clear inline error feedback instead of silently returning fake placeholder layouts.
5. **Deterministic Core Logic:** Layout generation, AI JSON sanitization, rotated hit-testing, cover-crop math, luminance, grading filters, and reveal easing live in pure modules covered by `node:test`.

## 7. Potential Future Enhancements

- Undo/redo history stack for slot transforms and layout changes.
- Export/import `.json` blueprint templates so users can save and share custom layouts without photos.
- Per-slot photo adjustment overrides (individual B&W/color toggle or custom border mat).
- Snap-to-center and smart alignment guides while dragging in Design Mode.
- Direct drag-reorder of slot `zIndex` layers inside the inspector.
