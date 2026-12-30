# Shaurya Collage Studio

An editorial photo collage studio that runs directly in the browser. Design parametric layouts, generate editable wireframes from reference screenshots using Gemini Vision, customize typography and fine-line botanical decor, batch-grade photos, and export crisp high-resolution posters or reveal videos — with **zero backend storage** for your personal photos.

## Features

- **Unlock -> Customize -> Lock Workflow**
  - **Unlocked (Design Mode):** Drag, resize, rotate/tilt, arrow-nudge, add, delete, or individually lock/unlock any photo frame or the custom message layer directly on the canvas.
  - **Locked (Fill Mode):** Freeze the blueprint so you can upload photos (multi-select, drag-and-drop, or `Ctrl/Cmd+V` paste), swap frames, and pan/zoom inside each frame without shifting the layout.
- **Two Ways to Build a Blueprint**
  - **Parametric Shape Generators:** Switch between an asymmetric editorial `C-Curve` (default 18-frame left-to-bottom cluster with controlled `-2.5°` to `+1.5°` micro-tilts), `Heart`, `Arch`, `Spiral`, and `Grid` with live sliders for photo count (`6–30`), gap/spacing, and micro-tilt.
  - **AI Reference-to-Blueprint (Gemini Vision):** Attach a reference screenshot or type a short layout description to receive a validated JSON blueprint of normalized slots, background hex color, and recommended grading style.
- **Toggleable Message & Editorial Decor**
  - Optional custom message layer with toggle switch, multi-line text input, font styles (`Script` italic Cormorant Garamond, `Serif` Cormorant Garamond, `Sans` Plus Jakarta Sans), font size, ink color presets/picker, drag-to-reposition, and per-layer lock toggle.
  - Ultra-thin architectural hairline crescent emblem with toggle, size, and opacity controls.
  - Asymmetric, tapering fine-line edge botanical branches with independent density (`None`, `Minimal`, `Balanced`, `Lush`), scale, and opacity controls.
- **Canvas, Grading & Aspect Ratios**
  - Background presets (`#E2E2E2` Flat Light Gray, `#FAF9F6` Milk White, `#111111` Charcoal) plus custom hex color picker.
  - Batch photo grading presets (`Filmic B&W` with lifted-shadow S-curve LUT, `Warm Film`, `Soft Sepia`, `Original Color`), subtle film grain toggle, smart upper-third portrait-aware cover cropping, and global contrast/brightness sliders.
  - Aspect ratio switcher: `2:3` (`2000 × 3000 px` poster/print) and `9:16` (`1080 × 1920 px` phone/reel).
- **Exports & Reveal Animation**
  - **High-Resolution PNG Export** rendered directly through the shared Canvas 2D renderer.
  - **Reveal Animation Preview (`Play Reveal`)** animating frames into place sequentially.
  - **Video Export (`Export Video`)** recording the reveal animation via `MediaRecorder` to MP4 or WebM depending on browser codec support.

## Privacy First

- All uploaded, dropped, and pasted user photos are read locally via `FileReader` and kept strictly in browser memory.
- No database, cloud bucket, or backend photo storage is used.
- The only network API call is the optional **AI Reference Layout** feature (`POST /api/blueprint/analyze`), which sends the attached reference image and/or text prompt to the server-side Gemini endpoint and uses stateless `store: false` processing.

## Quick Start

### Prerequisites

- Node.js `>= 20` (Node `22+` recommended)
- npm

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and add your Gemini API key if you want to use the optional AI Reference Layout feature:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI layouts | Server-side key used by `/api/blueprint/analyze`. Never exposed to the client. |
| `APP_URL` | Optional | Public URL where the app is hosted. |
| `PORT` | Optional | HTTP server port (defaults to `3000`). |

### Development

```bash
npm run dev
```

Starts the Express server (`server.ts`) with Vite middleware mounted at `http://localhost:3000`.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start dev server (`tsx server.ts`) |
| `npm run build` | Build production client bundle into `dist/` |
| `npm run start` | Run production server (`node server.ts`) |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npx tsx --test src/utils/blueprintGenerators.test.ts src/utils/canvasMath.test.ts` | Run unit tests |

## Project Structure

```text
.
├── server.ts                          # Express server + /api/blueprint/analyze (Gemini Vision)
├── index.html                         # HTML shell & Google Fonts
├── metadata.json                      # App metadata & capabilities
├── vite.config.ts                     # Vite + Tailwind v4 + asset copy plugin
├── src/
│   ├── App.tsx                        # Root state orchestrator
│   ├── index.css                      # Tailwind v4 theme & custom slider styles
│   ├── main.tsx                       # React entry point
│   ├── assets/images/                 # Bundled local sample editorial photos
│   ├── components/
│   │   ├── TopToolbar.tsx             # Compact mode/ratio/upload/export toolbar
│   │   ├── CanvasStage.tsx            # Zoom-to-fit interactive Canvas 2D stage
│   │   ├── InspectorSidebar.tsx       # Collapsible right studio inspector
│   │   ├── CollapsibleSection.tsx     # Accessible disclosure section
│   │   └── ToggleSwitch.tsx           # Accessible switch control
│   ├── types/
│   │   └── collage.ts                 # Shared TypeScript interfaces & presets
│   └── utils/
│       ├── blueprintGenerators.ts     # Parametric layout math (C-Curve, Heart, Arch, Spiral, Grid)
│       ├── blueprintValidation.ts     # AI JSON output sanitizer & bounds clamper
│       ├── botanicals.ts              # Fine-line corner floral Canvas 2D artwork
│       ├── crescent.ts                # Geometric crescent moon emblem renderer
│       ├── canvasMath.ts              # Hit-testing, cover-crop pan/zoom, luminance, reveal easing
│       ├── canvasRenderer.ts          # Authoritative Canvas 2D compositor
│       ├── exportHelpers.ts           # Full-res PNG & MediaRecorder video export
│       ├── grading.ts                 # Canvas filter builder for batch grading
│       ├── imageLoader.ts             # Client-side image caching & FileReader helper
│       ├── blueprintGenerators.test.ts
│       └── canvasMath.test.ts
├── PROJECT.md                         # Full product context & specs
├── ARCHITECTURE.md                    # Technical architecture & API contract
└── CONTRIBUTING.md                    # Development conventions & PR checklist
```

## License

Apache-2.0
