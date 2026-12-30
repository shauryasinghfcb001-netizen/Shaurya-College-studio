# Contributing to Shaurya Collage Studio

Thanks for contributing! Here is how to get set up, follow repo conventions, and verify your changes.

## Local Setup

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. (Optional) Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to test the AI Reference-to-Blueprint endpoint.
3. Start the full-stack dev server:
   ```bash
   npm run dev
   ```

## Checks Before Opening a Pull Request

Run all three checks after your final edit:

```bash
# 1. Unit tests for pure layout, validation & canvas math
npx tsx --test src/utils/blueprintGenerators.test.ts src/utils/canvasMath.test.ts

# 2. TypeScript type-checking
npm run lint

# 3. Production Vite build
npm run build
```

## Coding Conventions

- **Keep pure logic decoupled:** Put geometry, parametric generators, validators, and filter builders inside `src/utils/` without DOM/React dependencies so they stay easy to test with `node:test`.
- **Single renderer source of truth:** Always update `src/utils/canvasRenderer.ts` for any visual change affecting collage frames, grading, decor, or message typography so live preview, PNG export, and video export stay identical.
- **Privacy & security boundaries:**
  - Never send user-uploaded collage photos to backend routes.
  - Never import `@google/genai` or access `process.env.GEMINI_API_KEY` in client code under `src/`.
  - Never import `.jpg`/binary assets inside `server.ts` or modules imported by `server.ts`.
- **Accessibility:** Use native `<button>`, `<input>`, and `<label>` elements with clear visible labels or `aria-label` attributes, and keep `focus-visible` outlines intact.
- **Docs in sync:** If you modify `/api/blueprint/analyze`, environment variables, or collage schema types, update `README.md`, `PROJECT.md`, and `ARCHITECTURE.md` accordingly.
