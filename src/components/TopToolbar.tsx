import type { ChangeEvent } from 'react';
import {
  Lock,
  Unlock,
  Upload,
  Play,
  Square,
  Download,
  Film,
  SlidersHorizontal,
} from 'lucide-react';
import type { AspectRatioKey, StudioMode } from '../types/collage';

interface TopToolbarProps {
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  aspectRatio: AspectRatioKey;
  onAspectRatioChange: (ratio: AspectRatioKey) => void;
  onFilesSelected: (files: FileList) => void;
  isPlayingReveal: boolean;
  onToggleReveal: () => void;
  onExportPng: () => void;
  isExportingPng: boolean;
  onExportVideo: () => void;
  isExportingVideo: boolean;
  videoProgress: number;
  onToggleMobileInspector: () => void;
}

export function TopToolbar({
  mode,
  onModeChange,
  aspectRatio,
  onAspectRatioChange,
  onFilesSelected,
  isPlayingReveal,
  onToggleReveal,
  onExportPng,
  isExportingPng,
  onExportVideo,
  isExportingVideo,
  videoProgress,
  onToggleMobileInspector,
}: TopToolbarProps) {
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <header className="h-14 shrink-0 bg-white border-b border-[#DFDFDB] px-4 lg:px-5 flex items-center justify-between gap-4 z-30">
      {/* Zone 1: Brand Wordmark */}
      <div className="flex items-center gap-3 shrink-0 min-w-0">
        <span className="text-[15px] font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0">
          Shaurya Collage Studio
        </span>
      </div>

      {/* Zone 2: Studio Controls (Mode, Upload, Ratio) */}
      <div className="hidden md:flex items-center gap-3 shrink-0">
        {/* Unlock / Lock Segmented Toggle */}
        <div
          role="group"
          aria-label="Workspace mode"
          className="flex items-center gap-0.5 p-0.5 bg-[#F1F1EE] rounded-lg border border-[#E4E4DF]"
        >
          <button
            type="button"
            aria-pressed={mode === 'design'}
            onClick={() => onModeChange('design')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
              mode === 'design'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
            Unlocked
          </button>
          <button
            type="button"
            aria-pressed={mode === 'fill'}
            onClick={() => onModeChange('fill')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
              mode === 'fill'
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            Locked
          </button>
        </div>

        {/* Aspect Ratio Switcher */}
        <div
          role="group"
          aria-label="Canvas aspect ratio"
          className="flex items-center gap-0.5 p-0.5 bg-[#F1F1EE] rounded-lg border border-[#E4E4DF]"
        >
          {(['2:3', '9:16'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              aria-pressed={aspectRatio === ratio}
              onClick={() => onAspectRatioChange(ratio)}
              className={`px-2.5 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                aspectRatio === ratio
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {ratio}
            </button>
          ))}
        </div>

        {/* Native label-wrapped file upload */}
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4CF] rounded-lg hover:bg-[#F7F7F5] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-within:outline-2 focus-within:outline-[#2563EB]">
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Upload Photos</span>
          <input
            type="file"
            multiple
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      {/* Zone 3: Reveal & Export Actions + Mobile Inspector Button */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleReveal}
          disabled={isExportingVideo}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4CF] rounded-lg hover:bg-[#F7F7F5] disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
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
          onClick={onExportVideo}
          disabled={isExportingVideo || isExportingPng}
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4CF] rounded-lg hover:bg-[#F7F7F5] disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          {isExportingVideo ? `Saving Video ${videoProgress}%` : 'Download Video'}
        </button>

        <button
          type="button"
          onClick={onExportPng}
          disabled={isExportingPng || isExportingVideo}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {isExportingPng ? 'Exporting…' : 'Export PNG'}
        </button>

        <button
          type="button"
          aria-label="Toggle studio inspector"
          onClick={onToggleMobileInspector}
          className="lg:hidden inline-flex items-center justify-center w-8 h-8 text-[#18181B] bg-white border border-[#D4D4CF] rounded-lg hover:bg-[#F7F7F5] transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
