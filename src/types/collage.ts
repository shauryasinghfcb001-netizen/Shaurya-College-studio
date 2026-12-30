export type StudioMode = 'design' | 'fill';

export type AspectRatioKey = '2:3' | '9:16';

export type BlueprintShape = 'c-curve' | 'heart' | 'arch' | 'spiral' | 'grid';

export type GradingPreset = 'bw-neutral' | 'warm-film' | 'soft-sepia' | 'original';

export type MessageFontStyle = 'script' | 'serif' | 'sans';

export type FloralDensity = 'none' | 'minimal' | 'balanced' | 'lush';

export type RevealSpeed = 'slow' | 'medium' | 'fast';

export interface PhotoCropState {
  src: string;
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  zoom: number; // 1.0 to 3.0
  offsetX: number; // -1 to 1 normalized pan within overflow
  offsetY: number; // -1 to 1 normalized pan within overflow
  isSample?: boolean;
}

export interface BlueprintSlot {
  id: string;
  /** Center X in normalized canvas coordinates [0..1] */
  x: number;
  /** Center Y in normalized canvas coordinates [0..1] */
  y: number;
  /** Width in normalized canvas width [0..1] */
  w: number;
  /** Height in normalized canvas height [0..1] */
  h: number;
  /** Rotation in degrees (-45..45) */
  tilt: number;
  /** Drawing order */
  zIndex: number;
  /** Optional photo placed inside this slot (always stays local in browser) */
  photo: PhotoCropState | null;
  /** Optional individual frame lock so it stays pinned even in Design Mode */
  locked?: boolean;
}

export interface MessageConfig {
  enabled: boolean;
  text: string;
  fontStyle: MessageFontStyle;
  /** Font size relative to canvas width (e.g. 0.052 = 5.2% of width) */
  fontSize: number;
  color: string;
  /** Center X normalized [0..1] */
  x: number;
  /** Center Y normalized [0..1] */
  y: number;
  tilt: number;
  /** Optional individual text lock */
  locked?: boolean;
}

export interface CrescentConfig {
  enabled: boolean;
  /** Center X normalized [0..1] */
  x: number;
  /** Center Y normalized [0..1] */
  y: number;
  /** Diameter relative to canvas width */
  size: number;
  opacity: number;
}

export interface DecorConfig {
  crescent: CrescentConfig;
  floralDensity: FloralDensity;
  /** Independent botanical scale multiplier (0.6 to 1.5) */
  floralScale: number;
  /** Independent botanical opacity (0.15 to 0.9) */
  floralOpacity: number;
}

export interface GradingConfig {
  preset: GradingPreset;
  /** Contrast multiplier percentage: 50 to 160 (100 = neutral for preset) */
  contrast: number;
  /** Brightness multiplier percentage: 60 to 140 (100 = neutral for preset) */
  brightness: number;
  /** Subtle analog film grain overlay */
  grain: boolean;
}

export interface CanvasDimensions {
  width: number;
  height: number;
  label: string;
}

export const CANVAS_DIMENSIONS: Record<AspectRatioKey, CanvasDimensions> = {
  '2:3': { width: 2000, height: 3000, label: '2000 × 3000' },
  '9:16': { width: 1080, height: 1920, label: '1080 × 1920' },
};

export interface BlueprintAnalysisSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
}

export interface BlueprintAnalysisResult {
  title: string;
  slots: BlueprintAnalysisSlot[];
  backgroundHex: string;
  recommendedGrading: GradingPreset;
  messageSuggestion?: {
    x: number;
    y: number;
  };
}

export interface SamplePhotoAsset {
  id: string;
  src: string;
  name: string;
}

export const SAMPLE_PHOTOS: SamplePhotoAsset[] = [
  {
    id: 'sample-coffee',
    src: '/src/assets/images/sample_coffee_morning_1798630576761.jpg',
    name: 'Morning espresso',
  },
  {
    id: 'sample-coast',
    src: '/src/assets/images/sample_coastal_horizon_1798630575442.jpg',
    name: 'Coastal horizon',
  },
  {
    id: 'sample-olive',
    src: '/src/assets/images/sample_botanical_shadow_1798630574549.jpg',
    name: 'Olive shadow',
  },
  {
    id: 'sample-street',
    src: '/src/assets/images/sample_editorial_street_1798630574163.jpg',
    name: 'Stone archway',
  },
  {
    id: 'sample-still',
    src: '/src/assets/images/sample_studio_still_life_1798630575268.jpg',
    name: 'Ceramic still life',
  },
];

export const BACKGROUND_PRESETS = [
  { id: 'light-gray', label: 'Flat Light Gray', hex: '#E2E2E2' },
  { id: 'milk-white', label: 'Milk White', hex: '#FAF9F6' },
  { id: 'charcoal', label: 'Charcoal', hex: '#111111' },
] as const;

export const MESSAGE_COLOR_PRESETS = [
  { label: 'Charcoal', hex: '#18181B' },
  { label: 'Graphite', hex: '#52525B' },
  { label: 'Milk White', hex: '#FAF9F6' },
  { label: 'Warm Clay', hex: '#7C5E4A' },
] as const;
