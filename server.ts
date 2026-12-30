import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { sanitizeBlueprintAnalysis } from './src/utils/blueprintValidation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE_BYTES = 7 * 1024 * 1024; // ~7 MB raw image limit
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const BLUEPRINT_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short editorial name for this layout composition (2-4 words).',
    },
    backgroundHex: {
      type: 'string',
      description: 'Dominant background hex color matching the reference mood, e.g. #E2E2E2, #FAF9F6, or #111111.',
    },
    recommendedGrading: {
      type: 'string',
      enum: ['bw-neutral', 'warm-film', 'soft-sepia', 'original'],
      description: 'Recommended photo color grading preset.',
    },
    messageSuggestion: {
      type: 'object',
      properties: {
        x: { type: 'number', description: 'Normalized center X (0.12 to 0.88) for optional caption.' },
        y: { type: 'number', description: 'Normalized center Y (0.1 to 0.9) for optional caption.' },
      },
      required: ['x', 'y'],
    },
    slots: {
      type: 'array',
      description: 'Normalized collage frame slots ordered harmoniously for reveal animation.',
      items: {
        type: 'object',
        properties: {
          x: { type: 'number', description: 'Center X coordinate normalized 0..1.' },
          y: { type: 'number', description: 'Center Y coordinate normalized 0..1.' },
          w: { type: 'number', description: 'Slot width normalized 0.08..0.48.' },
          h: { type: 'number', description: 'Slot height normalized 0.06..0.42.' },
          tilt: { type: 'number', description: 'Subtle rotation in degrees (-30..30).' },
        },
        required: ['x', 'y', 'w', 'h', 'tilt'],
      },
    },
  },
  required: ['title', 'backgroundHex', 'recommendedGrading', 'slots'],
} as const;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getSafeErrorStatusAndMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : 'Unable to analyze blueprint.';
  const lower = msg.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('not configured')) {
    return {
      status: 503,
      message: 'Gemini API key is missing or invalid. Please check your secret configuration.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please try again shortly or upgrade your key tier.',
    };
  }
  return { status: 500, message: msg };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/blueprint/analyze', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        description?: unknown;
        imageBase64?: unknown;
        mimeType?: unknown;
        aspectRatio?: unknown;
      };

      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 500) : '';
      const imageBase64 =
        typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType =
        typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const aspectRatio = body.aspectRatio === '9:16' ? '9:16' : '2:3';

      if (!description && !imageBase64) {
        res.status(400).json({
          error: 'Please upload a reference screenshot or describe the layout shape.',
        });
        return;
      }

      const contentBlocks: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      if (imageBase64) {
        if (!ALLOWED_MIME_TYPES.has(mimeType)) {
          res.status(400).json({ error: 'Unsupported reference image format. Use PNG, JPEG, or WebP.' });
          return;
        }
        const stripped = imageBase64.includes(',') ? imageBase64.split(',').pop() || '' : imageBase64;
        const estimatedBytes = Math.ceil((stripped.length * 3) / 4);
        if (estimatedBytes > MAX_IMAGE_BYTES || stripped.length < 16) {
          res.status(400).json({ error: 'Reference image must be valid and under 7 MB.' });
          return;
        }
        contentBlocks.push({
          type: 'image',
          mime_type: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
          data: stripped,
        });
      }

      const promptParts = [
        `Design an editorial photo collage blueprint for a ${aspectRatio} vertical poster canvas.`,
        imageBase64
          ? 'Analyze the attached reference collage layout carefully: extract the spatial rhythm, approximate photo slot count (between 6 and 24), normalized center positions (x, y), widths (w), heights (h), and subtle tilts (degrees).'
          : 'Create an art-directed, balanced arrangement of 8 to 18 photo slots matching the user description.',
        'Ensure slots stay nicely within [0.06..0.94], form a visually cohesive silhouette, leave harmonious breathing room for an optional message (suggest its x, y), and choose an editorial backgroundHex (#E2E2E2, #FAF9F6, #111111, or a subtle matching neutral) and recommendedGrading.',
      ];

      if (description) {
        promptParts.push(`User direction: "${description}"`);
      }

      contentBlocks.push({
        type: 'text',
        text: promptParts.join(' '),
      });

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a senior editorial art director and layout architect. Return strictly valid JSON matching the requested schema. Coordinate space: (0,0) top-left, (1,1) bottom-right, with x/y representing the CENTER of each photo slot.',
        input: contentBlocks,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: BLUEPRINT_SCHEMA as unknown as Record<string, unknown>,
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Could not parse layout JSON returned by Gemini.' });
        return;
      }

      const blueprint = sanitizeBlueprintAnalysis(parsed);
      res.json(blueprint);
    } catch (err) {
      const { status, message } = getSafeErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shaurya Collage Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
