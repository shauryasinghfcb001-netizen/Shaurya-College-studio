import { useState, type ChangeEvent } from 'react';
import {
  Plus,
  Shuffle,
  Images,
  Trash2,
  RotateCcw,
  Sparkles,
  Upload,
  Play,
  Square,
  Download,
  Film,
  X,
  Lock,
  Unlock,
  ArrowLeftRight,
  Maximize2,
} from 'lucide-react';
import type {
  AspectRatioKey,
  BlueprintShape,
  DecorConfig,
  FloralDensity,
  GradingConfig,
  MessageConfig,
  MessageFontStyle,
  RevealSpeed,
  StudioMode,
} from '../types/collage';
import {
  BACKGROUND_PRESETS,
  CANVAS_DIMENSIONS,
  MESSAGE_COLOR_PRESETS,
} from '../types/collage';
import { GRADING_PRESETS } from '../utils/grading';
import { formatVideoSize } from '../utils/exportHelpers';
import { CollapsibleSection } from './CollapsibleSection';
import { ToggleSwitch } from './ToggleSwitch';

interface InspectorSidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  aspectRatio: AspectRatioKey;
  onAspectRatioChange: (ratio: AspectRatioKey) => void;
  shape: BlueprintShape;
  onSelectShape: (shape: BlueprintShape) => void;
  photoCount: number;
  onPhotoCountChange: (count: number) => void;
  gap: number;
  onGapChange: (gap: number) => void;
  tilt: number;
  onTiltChange: (tilt: number) => void;
  onAddSlot: () => void;
  onShuffleTilt: () => void;
  onLoadSamples: () => void;
  onClearPhotos: () => void;
  onFilesSelected: (files: FileList) => void;
  filledCount: number;
  slotCount: number;
  swapActive: boolean;
  onToggleSwapMode: () => void;
  autoFitAspect: boolean;
  onToggleAutoFitAspect: (enabled: boolean) => void;
  onFitAllSlots: () => void;
  // AI Reference-to-Blueprint
  onGenerateAiBlueprint: (payload: {
    description: string;
    imageBase64?: string;
    mimeType?: string;
  }) => Promise<void>;
  isAnalyzingAi: boolean;
  aiError: string | null;
  lastAiTitle: string | null;
  // Message
  message: MessageConfig;
  onUpdateMessage: (patch: Partial<MessageConfig>) => void;
  onResetMessagePos: () => void;
  // Decor
  decor: DecorConfig;
  onUpdateDecor: (patch: Partial<DecorConfig>) => void;
  onUpdateCrescent: (patch: Partial<DecorConfig['crescent']>) => void;
  // Grading & Canvas
  backgroundColor: string;
  onBackgroundColorChange: (hex: string) => void;
  grading: GradingConfig;
  onUpdateGrading: (patch: Partial<GradingConfig>) => void;
  onResetGrading: () => void;
  // Export & Reveal
  revealSpeed: RevealSpeed;
  onRevealSpeedChange: (speed: RevealSpeed) => void;
  isPlayingReveal: boolean;
  onToggleReveal: () => void;
  onExportPng: () => void;
  isExportingPng: boolean;
  onExportVideo: () => void;
  isExportingVideo: boolean;
  videoProgress: number;
  lastExportedVideo: { format: string; filename: string; url: string; sizeBytes: number } | null;
  exportFeedback: string | null;
}

const SHAPE_OPTIONS: Array<{ id: BlueprintShape; label: string }> = [
  { id: 'c-curve', label: 'C-Curve' },
  { id: 'heart', label: 'Heart' },
  { id: 'arch', label: 'Arch' },
  { id: 'spiral', label: 'Spiral' },
  { id: 'grid', label: 'Grid' },
];

const FLORAL_OPTIONS: Array<{ id: FloralDensity; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'lush', label: 'Lush' },
];

const FONT_STYLE_OPTIONS: Array<{ id: MessageFontStyle; label: string }> = [
  { id: 'script', label: 'Script' },
  { id: 'serif', label: 'Serif' },
  { id: 'sans', label: 'Sans' },
];

export function InspectorSidebar({
  isOpenMobile,
  onCloseMobile,
  mode,
  onModeChange,
  aspectRatio,
  onAspectRatioChange,
  shape,
  onSelectShape,
  photoCount,
  onPhotoCountChange,
  gap,
  onGapChange,
  tilt,
  onTiltChange,
  onAddSlot,
  onShuffleTilt,
  onLoadSamples,
  onClearPhotos,
  onFilesSelected,
  filledCount,
  slotCount,
  swapActive,
  onToggleSwapMode,
  autoFitAspect,
  onToggleAutoFitAspect,
  onFitAllSlots,
  onGenerateAiBlueprint,
  isAnalyzingAi,
  aiError,
  lastAiTitle,
  message,
  onUpdateMessage,
  onResetMessagePos,
  decor,
  onUpdateDecor,
  onUpdateCrescent,
  backgroundColor,
  onBackgroundColorChange,
  grading,
  onUpdateGrading,
  onResetGrading,
  revealSpeed,
  onRevealSpeedChange,
  isPlayingReveal,
  onToggleReveal,
  onExportPng,
  isExportingPng,
  onExportVideo,
  isExportingVideo,
  videoProgress,
  lastExportedVideo,
  exportFeedback,
}: InspectorSidebarProps) {
  const [aiPrompt, setAiPrompt] = useState('');
  const [refImageName, setRefImageName] = useState<string | null>(null);
  const [refImageData, setRefImageData] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);

  const handleReferenceFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRefImageData({
          base64: reader.result,
          mimeType: file.type || 'image/jpeg',
        });
        setRefImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRunAi = async () => {
    await onGenerateAiBlueprint({
      description: aiPrompt,
      imageBase64: refImageData?.base64,
      mimeType: refImageData?.mimeType,
    });
  };

  const handleLocalUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/25 z-40 lg:hidden"
        />
      )}

      <aside
        aria-label="Studio inspector"
        className={`fixed top-0 right-0 bottom-0 w-[320px] max-w-[90vw] bg-white border-l border-[#DFDFDB] flex flex-col z-50 transition-transform duration-200 lg:static lg:translate-x-0 lg:z-20 shrink-0 ${
          isOpenMobile ? 'translate-x-0 shadow-2xl' : 'translate-x-full'
        }`}
      >
        {/* Mobile Header inside Drawer */}
        <div className="flex lg:hidden items-center justify-between px-5 h-14 border-b border-[#E4E4DF] shrink-0">
          <span className="text-[13px] font-semibold text-[#18181B]">
            Inspector
          </span>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onCloseMobile}
            className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Inspector Body */}
        <div className="flex-1 overflow-y-auto studio-scroll">
          {/* Quick Mobile Controls (hidden on desktop toolbar) */}
          <div className="md:hidden px-5 py-4 border-b border-[#E4E4DF] space-y-3 bg-[#FAFAF8]">
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#ECECE8] rounded-lg">
              <button
                type="button"
                onClick={() => onModeChange('design')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === 'design' ? 'bg-white text-[#18181B] shadow-xs' : 'text-[#52525B]'
                }`}
              >
                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                Unlocked
              </button>
              <button
                type="button"
                onClick={() => onModeChange('fill')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === 'fill' ? 'bg-white text-[#18181B] shadow-xs' : 'text-[#52525B]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Locked
              </button>
            </div>
            <div className="flex items-center gap-2">
              {(['2:3', '9:16'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onAspectRatioChange(r)}
                  className={`flex-1 py-1.5 text-xs font-mono rounded-md border cursor-pointer ${
                    aspectRatio === r
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-white text-[#52525B] border-[#D4D4CF]'
                  }`}
                >
                  {r}
                </button>
              ))}
              <label className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium bg-white border border-[#D4D4CF] rounded-md cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Photos</span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleLocalUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* 1. Blueprint Section */}
          <CollapsibleSection
            title="Blueprint"
            meta={lastAiTitle || `${slotCount} slots`}
            defaultOpen
          >
            <div>
              <span className="block text-[11px] font-medium text-[#71717A] mb-2">
                Parametric Shape
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={shape === opt.id}
                    onClick={() => onSelectShape(opt.id)}
                    className={`py-1.5 px-2 text-xs font-medium rounded-md border transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                      shape === opt.id
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white text-[#3F3F46] border-[#E4E4DF] hover:border-[#A1A1AA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3 pt-1">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="slider-count" className="text-[#3F3F46] font-medium">
                    Photo Count
                  </label>
                  <span className="font-mono tabular-nums text-[#71717A]">
                    {photoCount}
                  </span>
                </div>
                <input
                  id="slider-count"
                  type="range"
                  min={6}
                  max={30}
                  step={1}
                  value={photoCount}
                  onChange={(e) => onPhotoCountChange(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="slider-gap" className="text-[#3F3F46] font-medium">
                    Gap / Spacing
                  </label>
                  <span className="font-mono tabular-nums text-[#71717A]">
                    {gap}%
                  </span>
                </div>
                <input
                  id="slider-gap"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={gap}
                  onChange={(e) => onGapChange(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="slider-tilt" className="text-[#3F3F46] font-medium">
                    Micro-Tilt
                  </label>
                  <span className="font-mono tabular-nums text-[#71717A]">
                    {tilt <= 2.5 && tilt > 0 ? '−2.5°/+1.5°' : `±${tilt}°`}
                  </span>
                </div>
                <input
                  id="slider-tilt"
                  type="range"
                  min={0}
                  max={15}
                  step={0.5}
                  value={tilt}
                  onChange={(e) => onTiltChange(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
            </div>

            {/* Frame & Sample Actions */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={onAddSlot}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium text-[#18181B] bg-[#F7F7F5] border border-[#E4E4DF] rounded-md hover:bg-[#ECECE8] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Slot
              </button>
              <button
                type="button"
                onClick={onShuffleTilt}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium text-[#18181B] bg-[#F7F7F5] border border-[#E4E4DF] rounded-md hover:bg-[#ECECE8] transition-colors cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                Shuffle Tilt
              </button>
              <button
                type="button"
                onClick={onLoadSamples}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4CF] rounded-md hover:bg-[#F7F7F5] transition-colors cursor-pointer"
              >
                <Images className="w-3.5 h-3.5" aria-hidden="true" />
                Sample Photos
              </button>
              <button
                type="button"
                onClick={onClearPhotos}
                disabled={filledCount === 0}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium text-[#52525B] bg-white border border-[#E4E4DF] rounded-md hover:text-[#18181B] hover:border-[#D4D4CF] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear Photos
              </button>
              <button
                type="button"
                aria-pressed={swapActive}
                onClick={onToggleSwapMode}
                disabled={filledCount === 0 || slotCount < 2}
                className={`col-span-2 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-40 ${
                  swapActive
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-[#18181B] border-[#D4D4CF] hover:bg-[#F7F7F5]'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                {swapActive ? 'Cancel Swap' : 'Swap / Replace Two Photos'}
              </button>
              <button
                type="button"
                onClick={onFitAllSlots}
                disabled={filledCount === 0}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium text-[#18181B] bg-[#F7F7F5] border border-[#D4D4CF] rounded-md hover:bg-[#ECECE8] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                Fit All Frames to Photo Ratio
              </button>
            </div>

            <div className="pt-1">
              <ToggleSwitch
                id="toggle-autofit-aspect"
                label="Auto-Fit 16:9 / 9:16 Photos"
                checked={autoFitAspect}
                onChange={onToggleAutoFitAspect}
              />
              <p className="mt-1 text-[11px] leading-snug text-[#71717A]">
                Adapts frame proportions automatically so faces and edges are never trimmed.
              </p>
            </div>

            {/* AI Reference-to-Blueprint */}
            <div className="pt-3 border-t border-[#ECECE8] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#18181B]">
                  AI Reference Layout
                </span>
                <span className="text-[11px] text-[#71717A]">Gemini Vision</span>
              </div>

              <label className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[#52525B] bg-[#F7F7F5] border border-dashed border-[#D4D4CF] rounded-md hover:border-[#18181B] hover:text-[#18181B] transition-colors cursor-pointer">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {refImageName ?? 'Attach reference screenshot'}
                  </span>
                </span>
                {refImageName && (
                  <button
                    type="button"
                    aria-label="Remove reference image"
                    onClick={(e) => {
                      e.preventDefault();
                      setRefImageData(null);
                      setRefImageName(null);
                    }}
                    className="p-0.5 hover:text-[#DC2626] shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleReferenceFile}
                  className="sr-only"
                />
              </label>

              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe layout (e.g., diagonal wave)"
                aria-label="Layout shape description"
                className="w-full px-3 py-2 text-xs text-[#18181B] placeholder:text-[#A1A1AA] bg-white border border-[#D4D4CF] rounded-md focus:outline-none focus:border-[#18181B]"
              />

              <button
                type="button"
                onClick={handleRunAi}
                disabled={isAnalyzingAi || (!aiPrompt.trim() && !refImageData)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-white bg-[#18181B] rounded-md hover:bg-[#27272A] disabled:opacity-45 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {isAnalyzingAi ? 'Analyzing Layout…' : 'Generate AI Blueprint'}
              </button>

              {aiError && (
                <p role="alert" className="text-[11px] leading-snug text-[#B91C1C]">
                  {aiError}
                </p>
              )}
            </div>
          </CollapsibleSection>

          {/* 2. Custom Message Section */}
          <CollapsibleSection
            title="Custom Message"
            meta={message.enabled ? 'On' : 'Off'}
            defaultOpen
          >
            <ToggleSwitch
              id="toggle-message"
              label="Show Message"
              checked={message.enabled}
              onChange={(enabled) => onUpdateMessage({ enabled })}
            />

            {message.enabled && (
              <div className="space-y-3 pt-1">
                <div>
                  <label
                    htmlFor="message-input"
                    className="block text-[11px] font-medium text-[#71717A] mb-1.5"
                  >
                    Message Text
                  </label>
                  <textarea
                    id="message-input"
                    rows={2}
                    value={message.text}
                    placeholder="Love you all,"
                    onChange={(e) => onUpdateMessage({ text: e.target.value })}
                    className="w-full px-3 py-2 text-xs text-[#18181B] placeholder:text-[#A1A1AA] bg-white border border-[#D4D4CF] rounded-md resize-none focus:outline-none focus:border-[#18181B]"
                  />
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-[#71717A] mb-1.5">
                    Font Style
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F1F1EE] rounded-md border border-[#E4E4DF]">
                    {FONT_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={message.fontStyle === opt.id}
                        onClick={() => onUpdateMessage({ fontStyle: opt.id })}
                        className={`py-1.5 text-xs font-medium rounded-[5px] transition-colors cursor-pointer ${
                          message.fontStyle === opt.id
                            ? 'bg-white text-[#18181B] shadow-xs'
                            : 'text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="slider-msg-size" className="text-[#3F3F46] font-medium">
                      Font Size
                    </label>
                    <span className="font-mono tabular-nums text-[#71717A]">
                      {Math.round(message.fontSize * 1000)}
                    </span>
                  </div>
                  <input
                    id="slider-msg-size"
                    type="range"
                    min={0.032}
                    max={0.14}
                    step={0.002}
                    value={message.fontSize}
                    onChange={(e) =>
                      onUpdateMessage({ fontSize: Number(e.target.value) })
                    }
                    className="studio-slider"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#71717A]">
                    Ink Color
                  </span>
                  <div className="flex items-center gap-1.5">
                    {MESSAGE_COLOR_PRESETS.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        aria-label={`Set message color to ${swatch.label}`}
                        onClick={() => onUpdateMessage({ color: swatch.hex })}
                        style={{ backgroundColor: swatch.hex }}
                        className={`w-5 h-5 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                          message.color.toUpperCase() === swatch.hex
                            ? 'border-[#2563EB] ring-1 ring-[#2563EB] ring-offset-1'
                            : 'border-[#D4D4CF]'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom message color"
                      value={message.color}
                      onChange={(e) => onUpdateMessage({ color: e.target.value })}
                      className="w-6 h-5 p-0 border border-[#D4D4CF] rounded cursor-pointer bg-transparent"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    onClick={onResetMessagePos}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Reset position
                  </button>
                  <button
                    type="button"
                    aria-pressed={Boolean(message.locked)}
                    onClick={() => onUpdateMessage({ locked: !message.locked })}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    {message.locked ? (
                      <>
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" aria-hidden="true" />
                        Unlocked
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </CollapsibleSection>

          {/* 3. Decor Section */}
          <CollapsibleSection title="Decor" defaultOpen>
            <ToggleSwitch
              id="toggle-crescent"
              label="Crescent Moon Emblem"
              checked={decor.crescent.enabled}
              onChange={(enabled) => onUpdateCrescent({ enabled })}
            />

            {decor.crescent.enabled && (
              <div className="space-y-2.5 pl-0.5">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="slider-moon-size" className="text-[#52525B]">
                      Emblem Size
                    </label>
                    <span className="font-mono tabular-nums text-[#71717A]">
                      {Math.round(decor.crescent.size * 100)}%
                    </span>
                  </div>
                  <input
                    id="slider-moon-size"
                    type="range"
                    min={0.08}
                    max={0.34}
                    step={0.01}
                    value={decor.crescent.size}
                    onChange={(e) =>
                      onUpdateCrescent({ size: Number(e.target.value) })
                    }
                    className="studio-slider"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="slider-moon-opacity" className="text-[#52525B]">
                      Emblem Opacity
                    </label>
                    <span className="font-mono tabular-nums text-[#71717A]">
                      {Math.round(decor.crescent.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="slider-moon-opacity"
                    type="range"
                    min={0.12}
                    max={0.95}
                    step={0.02}
                    value={decor.crescent.opacity}
                    onChange={(e) =>
                      onUpdateCrescent({ opacity: Number(e.target.value) })
                    }
                    className="studio-slider"
                  />
                </div>
              </div>
            )}

            <div className="pt-1 space-y-2.5">
              <div>
                <span className="block text-[11px] font-medium text-[#71717A] mb-2">
                  Edge Botanicals
                </span>
                <div className="grid grid-cols-4 gap-1 p-0.5 bg-[#F1F1EE] rounded-md border border-[#E4E4DF]">
                  {FLORAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={decor.floralDensity === opt.id}
                      onClick={() => onUpdateDecor({ floralDensity: opt.id })}
                      className={`py-1.5 text-[11px] font-medium rounded-[5px] transition-colors cursor-pointer ${
                        decor.floralDensity === opt.id
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {decor.floralDensity !== 'none' && (
                <>
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label htmlFor="slider-floral-scale" className="text-[#52525B]">
                        Branch Scale
                      </label>
                      <span className="font-mono tabular-nums text-[#71717A]">
                        {Math.round(decor.floralScale * 100)}%
                      </span>
                    </div>
                    <input
                      id="slider-floral-scale"
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.05}
                      value={decor.floralScale}
                      onChange={(e) =>
                        onUpdateDecor({ floralScale: Number(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label htmlFor="slider-floral-opacity" className="text-[#52525B]">
                        Branch Opacity
                      </label>
                      <span className="font-mono tabular-nums text-[#71717A]">
                        {Math.round(decor.floralOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      id="slider-floral-opacity"
                      type="range"
                      min={0.12}
                      max={0.85}
                      step={0.02}
                      value={decor.floralOpacity}
                      onChange={(e) =>
                        onUpdateDecor({ floralOpacity: Number(e.target.value) })
                      }
                      className="studio-slider"
                    />
                  </div>
                </>
              )}
            </div>
          </CollapsibleSection>

          {/* 4. Grading & Canvas Section */}
          <CollapsibleSection title="Grading" defaultOpen>
            <div>
              <span className="block text-[11px] font-medium text-[#71717A] mb-2">
                Canvas Background
              </span>
              <div className="flex items-center gap-2">
                {BACKGROUND_PRESETS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    aria-label={bg.label}
                    aria-pressed={backgroundColor.toUpperCase() === bg.hex}
                    onClick={() => onBackgroundColorChange(bg.hex)}
                    style={{ backgroundColor: bg.hex }}
                    title={bg.label}
                    className={`h-8 flex-1 rounded-md border transition-all cursor-pointer ${
                      backgroundColor.toUpperCase() === bg.hex
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB] ring-offset-1'
                        : 'border-[#D4D4CF] hover:border-[#71717A]'
                    }`}
                  />
                ))}
                <label className="relative flex items-center justify-center h-8 w-10 rounded-md border border-[#D4D4CF] overflow-hidden cursor-pointer shrink-0">
                  <span className="sr-only">Custom background hex color</span>
                  <input
                    type="color"
                    value={backgroundColor}
                    onChange={(e) => onBackgroundColorChange(e.target.value.toUpperCase())}
                    className="w-12 h-10 -m-1 cursor-pointer border-0"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono tabular-nums text-[#71717A]">
                <span>Active hex</span>
                <span>{backgroundColor.toUpperCase()}</span>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#71717A] mb-2">
                Batch Photo Grading
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {GRADING_PRESETS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={grading.preset === g.id}
                    onClick={() => onUpdateGrading({ preset: g.id })}
                    className={`py-1.5 px-2.5 text-xs font-medium rounded-md border text-left transition-colors cursor-pointer ${
                      grading.preset === g.id
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white text-[#3F3F46] border-[#E4E4DF] hover:border-[#A1A1AA]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="slider-contrast" className="text-[#3F3F46] font-medium">
                    Contrast
                  </label>
                  <span className="font-mono tabular-nums text-[#71717A]">
                    {grading.contrast}%
                  </span>
                </div>
                <input
                  id="slider-contrast"
                  type="range"
                  min={60}
                  max={160}
                  step={1}
                  value={grading.contrast}
                  onChange={(e) =>
                    onUpdateGrading({ contrast: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="slider-brightness" className="text-[#3F3F46] font-medium">
                    Brightness
                  </label>
                  <span className="font-mono tabular-nums text-[#71717A]">
                    {grading.brightness}%
                  </span>
                </div>
                <input
                  id="slider-brightness"
                  type="range"
                  min={65}
                  max={140}
                  step={1}
                  value={grading.brightness}
                  onChange={(e) =>
                    onUpdateGrading({ brightness: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>

              <ToggleSwitch
                id="toggle-film-grain"
                label="Subtle Film Grain"
                checked={grading.grain}
                onChange={(grain) => onUpdateGrading({ grain })}
              />

              <button
                type="button"
                onClick={onResetGrading}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Reset tone sliders
              </button>
            </div>
          </CollapsibleSection>

          {/* 5. Export Section */}
          <CollapsibleSection
            title="Export"
            meta={CANVAS_DIMENSIONS[aspectRatio].label}
            defaultOpen={false}
          >
            <div>
              <span className="block text-[11px] font-medium text-[#71717A] mb-2">
                Reveal Animation Speed
              </span>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F1F1EE] rounded-md border border-[#E4E4DF]">
                {(['slow', 'medium', 'fast'] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    aria-pressed={revealSpeed === spd}
                    onClick={() => onRevealSpeedChange(spd)}
                    className={`py-1.5 text-xs font-medium capitalize rounded-[5px] transition-colors cursor-pointer ${
                      revealSpeed === spd
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {spd}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onToggleReveal}
                disabled={isExportingVideo}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4CF] rounded-md hover:bg-[#F7F7F5] disabled:opacity-45 cursor-pointer"
              >
                {isPlayingReveal ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    Stop Reveal
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Play Reveal
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onExportPng}
                disabled={isExportingPng || isExportingVideo}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-white bg-[#18181B] rounded-md hover:bg-[#27272A] disabled:opacity-45 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {isExportingPng
                  ? 'Rendering PNG…'
                  : `Export PNG (${CANVAS_DIMENSIONS[aspectRatio].label})`}
              </button>

              <button
                type="button"
                onClick={onExportVideo}
                disabled={isExportingVideo || isExportingPng}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-[#18181B] bg-[#F7F7F5] border border-[#D4D4CF] rounded-md hover:bg-[#ECECE8] disabled:opacity-45 cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                {isExportingVideo
                  ? `Recording Video ${videoProgress}%`
                  : 'Download Reveal Video (MP4 / WebM)'}
              </button>

              {lastExportedVideo && (
                <a
                  href={lastExportedVideo.url}
                  download={lastExportedVideo.filename}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md hover:bg-[#DBEAFE] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Save {lastExportedVideo.format} ({formatVideoSize(lastExportedVideo.sizeBytes)})
                </a>
              )}
            </div>

            {exportFeedback && (
              <p className="text-[11px] text-[#52525B] leading-snug">
                {exportFeedback}
              </p>
            )}
          </CollapsibleSection>
        </div>
      </aside>
    </>
  );
}
