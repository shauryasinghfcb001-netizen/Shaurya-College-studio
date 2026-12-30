import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasStage } from './components/CanvasStage';
import { InspectorSidebar } from './components/InspectorSidebar';
import { TopToolbar } from './components/TopToolbar';
import {
  CANVAS_DIMENSIONS,
  SAMPLE_PHOTOS,
  type AspectRatioKey,
  type BlueprintAnalysisResult,
  type BlueprintShape,
  type BlueprintSlot,
  type DecorConfig,
  type GradingConfig,
  type MessageConfig,
  type PhotoCropState,
  type RevealSpeed,
  type StudioMode,
} from './types/collage';
import { generateBlueprint } from './utils/blueprintGenerators';
import {
  fitAllSlotsToPhotos,
  fitSlotToPhotoAspect,
  getHexLuminance,
  swapSlotPhotos,
} from './utils/canvasMath';
import {
  exportHighResPng,
  exportRevealVideo,
  formatVideoSize,
  type ExportedVideoResult,
} from './utils/exportHelpers';
import { fileToLocalPhoto, loadImageElement } from './utils/imageLoader';

const INITIAL_SHAPE: BlueprintShape = 'c-curve';
const INITIAL_COUNT = 18;
const INITIAL_GAP = 24;
const INITIAL_TILT = 2.5;
const INITIAL_RATIO: AspectRatioKey = '2:3';

const INITIAL_LAYOUT = generateBlueprint({
  shape: INITIAL_SHAPE,
  count: INITIAL_COUNT,
  gap: INITIAL_GAP,
  tilt: INITIAL_TILT,
  seed: 4219,
  aspectRatio: INITIAL_RATIO,
});

export default function App() {
  const [mode, setMode] = useState<StudioMode>('design');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioKey>(INITIAL_RATIO);
  const [shape, setShape] = useState<BlueprintShape>(INITIAL_SHAPE);
  const [photoCount, setPhotoCount] = useState<number>(INITIAL_COUNT);
  const [gap, setGap] = useState<number>(INITIAL_GAP);
  const [tilt, setTilt] = useState<number>(INITIAL_TILT);
  const [layoutSeed, setLayoutSeed] = useState<number>(4219);
  const [slots, setSlots] = useState<BlueprintSlot[]>(INITIAL_LAYOUT.slots);
  const [lastAiTitle, setLastAiTitle] = useState<string | null>(null);

  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<boolean>(false);
  const [swapModeActive, setSwapModeActive] = useState<boolean>(false);
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [autoFitAspect, setAutoFitAspect] = useState<boolean>(true);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState<boolean>(false);

  const [backgroundColor, setBackgroundColor] = useState<string>('#E2E2E2');
  const [grading, setGrading] = useState<GradingConfig>({
    preset: 'bw-neutral',
    contrast: 100,
    brightness: 100,
    grain: true,
  });

  const [message, setMessage] = useState<MessageConfig>({
    enabled: true,
    text: 'Love you all,',
    fontStyle: 'script',
    fontSize: 0.052,
    color: '#18181B',
    x: INITIAL_LAYOUT.suggestedMessagePos.x,
    y: INITIAL_LAYOUT.suggestedMessagePos.y,
    tilt: 0,
    locked: false,
  });

  const [decor, setDecor] = useState<DecorConfig>({
    crescent: {
      enabled: true,
      x: INITIAL_LAYOUT.suggestedCrescentPos.x,
      y: INITIAL_LAYOUT.suggestedCrescentPos.y,
      size: 0.115,
      opacity: 0.48,
    },
    floralDensity: 'balanced',
    floralScale: 1,
    floralOpacity: 0.36,
  });

  const [isAnalyzingAi, setIsAnalyzingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [isPlayingReveal, setIsPlayingReveal] = useState<boolean>(false);
  const [revealSpeed, setRevealSpeed] = useState<RevealSpeed>('medium');
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [lastExportedVideo, setLastExportedVideo] = useState<ExportedVideoResult | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const videoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrlRef.current) {
        URL.revokeObjectURL(videoUrlRef.current);
      }
    };
  }, []);

  const slotCounterRef = useRef<number>(INITIAL_COUNT + 1);
  const slotsRef = useRef<BlueprintSlot[]>(slots);
  slotsRef.current = slots;

  /** Regenerates parametric layout while preserving any local photos already placed */
  const rebuildParametricLayout = useCallback(
    (next: {
      shape?: BlueprintShape;
      count?: number;
      gap?: number;
      tilt?: number;
      seed?: number;
      aspectRatio?: AspectRatioKey;
      repositionMessage?: boolean;
    }) => {
      const targetShape = next.shape ?? shape;
      const targetCount = next.count ?? photoCount;
      const targetGap = next.gap ?? gap;
      const targetTilt = next.tilt ?? tilt;
      const targetSeed = next.seed ?? layoutSeed;
      const targetRatio = next.aspectRatio ?? aspectRatio;

      const result = generateBlueprint({
        shape: targetShape,
        count: targetCount,
        gap: targetGap,
        tilt: targetTilt,
        seed: targetSeed,
        aspectRatio: targetRatio,
      });

      const existingPhotos = slotsRef.current
        .map((s) => s.photo)
        .filter((p): p is PhotoCropState => Boolean(p));

      const mergedSlots = result.slots.map((slot, idx) => ({
        ...slot,
        photo: existingPhotos[idx] ?? null,
      }));
      const targetDims = CANVAS_DIMENSIONS[targetRatio];

      setSlots(
        autoFitAspect
          ? fitAllSlotsToPhotos(mergedSlots, targetDims.width, targetDims.height)
          : mergedSlots
      );
      setLastAiTitle(null);
      setAiError(null);
      if (next.repositionMessage) {
        setMessage((prev) => ({
          ...prev,
          x: result.suggestedMessagePos.x,
          y: result.suggestedMessagePos.y,
        }));
        setDecor((prev) => ({
          ...prev,
          crescent: {
            ...prev.crescent,
            x: result.suggestedCrescentPos.x,
            y: result.suggestedCrescentPos.y,
          },
        }));
      }
    },
    [shape, photoCount, gap, tilt, layoutSeed, aspectRatio, autoFitAspect]
  );

  const handleSelectShape = (nextShape: BlueprintShape) => {
    setShape(nextShape);
    setSelectedSlotId(null);
    setSelectedMessage(false);
    setSwapModeActive(false);
    setSwapSourceId(null);
    rebuildParametricLayout({ shape: nextShape, repositionMessage: true });
  };

  const handlePhotoCountChange = (count: number) => {
    setPhotoCount(count);
    rebuildParametricLayout({ count });
  };

  const handleGapChange = (nextGap: number) => {
    setGap(nextGap);
    rebuildParametricLayout({ gap: nextGap });
  };

  const handleTiltChange = (nextTilt: number) => {
    setTilt(nextTilt);
    rebuildParametricLayout({ tilt: nextTilt });
  };

  const handleShuffleTilt = () => {
    const nextSeed = (layoutSeed * 1664525 + 1013904223) >>> 0;
    setLayoutSeed(nextSeed);
    rebuildParametricLayout({ seed: nextSeed });
  };

  const handleAspectRatioChange = (nextRatio: AspectRatioKey) => {
    setAspectRatio(nextRatio);
    rebuildParametricLayout({ aspectRatio: nextRatio, repositionMessage: true });
  };

  const handleAddSlot = () => {
    const nextId = `slot-custom-${slotCounterRef.current++}`;
    setSlots((prev) => {
      const maxZ = prev.reduce((m, s) => Math.max(m, s.zIndex), 0);
      const jitterX = ((prev.length % 5) - 2) * 0.03;
      const jitterY = ((prev.length % 3) - 1) * 0.03;
      const newSlot: BlueprintSlot = {
        id: nextId,
        x: 0.5 + jitterX,
        y: 0.5 + jitterY,
        w: 0.19,
        h: aspectRatio === '2:3' ? 0.16 : 0.14,
        tilt: 0,
        zIndex: maxZ + 1,
        photo: null,
      };
      return [...prev, newSlot];
    });
    setSelectedSlotId(nextId);
    setSelectedMessage(false);
    setMode('design');
  };

  const handleUpdateSlot = useCallback((id: string, patch: Partial<BlueprintSlot>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const handleUpdateSlotPhoto = useCallback(
    (id: string, patch: Partial<PhotoCropState>) => {
      setSlots((prev) =>
        prev.map((s) =>
          s.id === id && s.photo ? { ...s, photo: { ...s.photo, ...patch } } : s
        )
      );
    },
    []
  );

  const handleDeleteSlot = useCallback((id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
    setSelectedSlotId((curr) => (curr === id ? null : curr));
    setSwapSourceId((curr) => {
      if (curr === id) {
        setSwapModeActive(false);
        return null;
      }
      return curr;
    });
  }, []);

  const handleClearSlotPhoto = useCallback((id: string) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, photo: null } : s))
    );
  }, []);

  const handleClearPhotos = () => {
    setSlots((prev) => prev.map((s) => ({ ...s, photo: null })));
    setSwapModeActive(false);
    setSwapSourceId(null);
  };

  const handleStartSwap = useCallback((id: string) => {
    setSelectedMessage(false);
    setSwapModeActive(true);
    setSwapSourceId((curr) => {
      if (curr === id) {
        setSwapModeActive(false);
        return null;
      }
      return id;
    });
  }, []);

  const handlePickSwapSource = useCallback((id: string) => {
    setSelectedSlotId(id);
    setSelectedMessage(false);
    setSwapModeActive(true);
    setSwapSourceId(id);
  }, []);

  const handleCancelSwap = useCallback(() => {
    setSwapModeActive(false);
    setSwapSourceId(null);
  }, []);

  const handleSwapPhotos = useCallback(
    (idA: string, idB: string) => {
      const dims = CANVAS_DIMENSIONS[aspectRatio];
      setSlots((prev) =>
        swapSlotPhotos(
          prev,
          idA,
          idB,
          autoFitAspect ? { width: dims.width, height: dims.height } : null
        )
      );
      setSelectedSlotId(idB);
      setSelectedMessage(false);
      setSwapModeActive(false);
      setSwapSourceId(null);
    },
    [aspectRatio, autoFitAspect]
  );

  const handleFitAllSlots = useCallback(() => {
    const dims = CANVAS_DIMENSIONS[aspectRatio];
    setSlots((prev) => fitAllSlotsToPhotos(prev, dims.width, dims.height));
  }, [aspectRatio]);

  const handleFitSlotToPhoto = useCallback(
    (id: string) => {
      const dims = CANVAS_DIMENSIONS[aspectRatio];
      setSlots((prev) =>
        prev.map((slot) =>
          slot.id === id
            ? fitSlotToPhotoAspect(slot, dims.width, dims.height, { ignoreLock: true })
            : slot
        )
      );
    },
    [aspectRatio]
  );

  const handleToggleAutoFitAspect = useCallback(
    (enabled: boolean) => {
      setAutoFitAspect(enabled);
      if (enabled) {
        const dims = CANVAS_DIMENSIONS[aspectRatio];
        setSlots((prev) => fitAllSlotsToPhotos(prev, dims.width, dims.height));
      }
    },
    [aspectRatio]
  );

  const handleToggleSwapMode = useCallback(() => {
    if (swapModeActive || swapSourceId) {
      setSwapModeActive(false);
      setSwapSourceId(null);
      return;
    }
    setSelectedMessage(false);
    setSwapModeActive(true);
    if (selectedSlotId) {
      setSwapSourceId(selectedSlotId);
    }
  }, [swapModeActive, swapSourceId, selectedSlotId]);

  const handleUpdateMessage = useCallback((patch: Partial<MessageConfig>) => {
    setMessage((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetMessagePos = () => {
    const refLayout = generateBlueprint({
      shape,
      count: photoCount,
      gap,
      tilt,
      seed: layoutSeed,
      aspectRatio,
    });
    setMessage((prev) => ({
      ...prev,
      x: refLayout.suggestedMessagePos.x,
      y: refLayout.suggestedMessagePos.y,
      tilt: 0,
    }));
  };

  const handleBackgroundColorChange = (hex: string) => {
    setBackgroundColor(hex);
    // Keep custom message legible automatically if switching between dark/light poles
    const isDark = getHexLuminance(hex) < 0.42;
    setMessage((prev) => {
      const msgIsDark = getHexLuminance(prev.color) < 0.42;
      if (isDark && msgIsDark) return { ...prev, color: '#FAF9F6' };
      if (!isDark && !msgIsDark) return { ...prev, color: '#18181B' };
      return prev;
    });
  };

  /** Places uploaded or dropped local image files privately inside slots */
  const handlePlaceFiles = useCallback(
    async (files: FileList | File[], targetSlotId?: string) => {
      const imageFiles = Array.from(files).filter((f) =>
        f.type.startsWith('image/')
      );
      if (imageFiles.length === 0) return;

      const loaded = await Promise.all(
        imageFiles.map((file) => fileToLocalPhoto(file).catch(() => null))
      );
      const validPhotos = loaded.filter(
        (p): p is NonNullable<typeof p> => Boolean(p)
      );
      if (validPhotos.length === 0) return;

      setSlots((prev) => {
        const dims = CANVAS_DIMENSIONS[aspectRatio];
        const next = prev.map((s) => ({ ...s }));
        let photoIdx = 0;

        const applyPhoto = (index: number, photo: Omit<PhotoCropState, 'zoom' | 'offsetX' | 'offsetY'>) => {
          const placed: BlueprintSlot = {
            ...next[index],
            photo: {
              ...photo,
              zoom: 1,
              offsetX: 0,
              offsetY: 0,
            },
          };
          next[index] = autoFitAspect
            ? fitSlotToPhotoAspect(placed, dims.width, dims.height)
            : placed;
        };

        if (targetSlotId) {
          const targetIdx = next.findIndex((s) => s.id === targetSlotId);
          if (targetIdx !== -1 && photoIdx < validPhotos.length) {
            applyPhoto(targetIdx, validPhotos[photoIdx++]);
          }
        }

        // Fill remaining empty slots in order
        for (let i = 0; i < next.length && photoIdx < validPhotos.length; i++) {
          if (!next[i].photo) {
            applyPhoto(i, validPhotos[photoIdx++]);
          }
        }

        // If all slots were already full and no explicit target, cycle over from start
        if (photoIdx < validPhotos.length && !targetSlotId) {
          for (let i = 0; i < next.length && photoIdx < validPhotos.length; i++) {
            applyPhoto(i, validPhotos[photoIdx++]);
          }
        }

        return next;
      });
    },
    [aspectRatio, autoFitAspect]
  );

  /** Loads the 5 bundled editorial sample photos across all blueprint slots */
  const handleLoadSamples = async () => {
    const loaded = await Promise.all(
      SAMPLE_PHOTOS.map(async (item) => {
        try {
          const img = await loadImageElement(item.src);
          return {
            src: item.src,
            name: item.name,
            naturalWidth: img.naturalWidth || 1000,
            naturalHeight: img.naturalHeight || 1000,
            isSample: true,
          };
        } catch {
          return null;
        }
      })
    );
    const valid = loaded.filter((x): x is NonNullable<typeof x> => Boolean(x));
    if (valid.length === 0) return;

    const dims = CANVAS_DIMENSIONS[aspectRatio];
    setSlots((prev) =>
      prev.map((slot, idx) => {
        const asset = valid[idx % valid.length];
        const placed: BlueprintSlot = {
          ...slot,
          photo: {
            src: asset.src,
            name: asset.name,
            naturalWidth: asset.naturalWidth,
            naturalHeight: asset.naturalHeight,
            zoom: 1,
            offsetX: 0,
            offsetY: 0,
            isSample: true,
          },
        };
        return autoFitAspect
          ? fitSlotToPhotoAspect(placed, dims.width, dims.height)
          : placed;
      })
    );
  };

  /** Calls server-side Gemini Vision route to convert a screenshot/prompt into an editable wireframe */
  const handleGenerateAiBlueprint = async (payload: {
    description: string;
    imageBase64?: string;
    mimeType?: string;
  }) => {
    setIsAnalyzingAi(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/blueprint/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: payload.description,
          imageBase64: payload.imageBase64,
          mimeType: payload.mimeType,
          aspectRatio,
        }),
      });
      const data = (await resp.json()) as BlueprintAnalysisResult & {
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate AI blueprint.');
      }

      const existingPhotos = slotsRef.current
        .map((s) => s.photo)
        .filter((p): p is PhotoCropState => Boolean(p));

      const nextSlots: BlueprintSlot[] = data.slots.map((s, idx) => ({
        id: `ai-slot-${idx + 1}`,
        x: s.x,
        y: s.y,
        w: s.w,
        h: s.h,
        tilt: s.tilt,
        zIndex: idx + 1,
        photo: existingPhotos[idx] ?? null,
      }));

      const dims = CANVAS_DIMENSIONS[aspectRatio];
      setSlots(
        autoFitAspect
          ? fitAllSlotsToPhotos(nextSlots, dims.width, dims.height)
          : nextSlots
      );
      setPhotoCount(Math.min(30, Math.max(6, nextSlots.length)));
      setLastAiTitle(data.title);
      handleBackgroundColorChange(data.backgroundHex);
      setGrading((prev) => ({ ...prev, preset: data.recommendedGrading }));
      if (data.messageSuggestion) {
        setMessage((prev) => ({
          ...prev,
          x: data.messageSuggestion!.x,
          y: data.messageSuggestion!.y,
        }));
        setDecor((prev) => ({
          ...prev,
          crescent: {
            ...prev.crescent,
            x: data.messageSuggestion!.x,
            y: Math.max(0.1, data.messageSuggestion!.y - 0.08),
          },
        }));
      }
      setSelectedSlotId(null);
      setSwapModeActive(false);
      setSwapSourceId(null);
      setMode('design');
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to analyze layout right now.'
      );
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  // Global clipboard paste (Ctrl/Cmd+V) for images
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void handlePlaceFiles(files, selectedSlotId ?? undefined);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handlePlaceFiles, selectedSlotId]);

  // Keyboard Delete/Backspace and Arrow-key nudging for unlocked selected layer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (mode === 'design' && selectedSlotId) {
        const activeSlot = slotsRef.current.find((s) => s.id === selectedSlotId);
        if (activeSlot && !activeSlot.locked) {
          const step = e.shiftKey ? 0.015 : 0.004;
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            handleDeleteSlot(selectedSlotId);
            return;
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handleUpdateSlot(selectedSlotId, { x: Math.max(0.05, activeSlot.x - step) });
            return;
          }
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            handleUpdateSlot(selectedSlotId, { x: Math.min(0.95, activeSlot.x + step) });
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            handleUpdateSlot(selectedSlotId, { y: Math.max(0.04, activeSlot.y - step) });
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            handleUpdateSlot(selectedSlotId, { y: Math.min(0.96, activeSlot.y + step) });
            return;
          }
        }
      }
      if (mode === 'design' && selectedMessage && !message.locked) {
        const step = e.shiftKey ? 0.015 : 0.004;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleUpdateMessage({ x: Math.max(0.08, message.x - step) });
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleUpdateMessage({ x: Math.min(0.92, message.x + step) });
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleUpdateMessage({ y: Math.max(0.06, message.y - step) });
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleUpdateMessage({ y: Math.min(0.94, message.y + step) });
          return;
        }
      }
      if (e.key === 'Escape') {
        setSelectedSlotId(null);
        setSelectedMessage(false);
        setSwapModeActive(false);
        setSwapSourceId(null);
        if (isPlayingReveal) setIsPlayingReveal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    selectedSlotId,
    selectedMessage,
    message.locked,
    message.x,
    message.y,
    handleDeleteSlot,
    handleUpdateSlot,
    handleUpdateMessage,
    isPlayingReveal,
  ]);

  const handleToggleReveal = () => {
    setSelectedSlotId(null);
    setSelectedMessage(false);
    setSwapModeActive(false);
    setSwapSourceId(null);
    setIsPlayingReveal((prev) => !prev);
  };

  const handleRevealComplete = useCallback(() => {
    setIsPlayingReveal(false);
  }, []);

  const handleExportPng = async () => {
    setIsExportingPng(true);
    setExportFeedback(null);
    try {
      await exportHighResPng({
        slots,
        aspectRatio,
        backgroundColor,
        grading,
        message,
        decor,
      });
      setExportFeedback('High-resolution PNG saved to your device.');
    } catch (err) {
      setExportFeedback(
        err instanceof Error ? err.message : 'PNG export failed.'
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleExportVideo = async () => {
    setIsExportingVideo(true);
    setIsPlayingReveal(false);
    setVideoProgress(0);
    setExportFeedback(null);
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
      setLastExportedVideo(null);
    }
    try {
      const result = await exportRevealVideo(
        {
          slots,
          aspectRatio,
          backgroundColor,
          grading,
          message,
          decor,
        },
        revealSpeed,
        (pct) => setVideoProgress(pct)
      );
      videoUrlRef.current = result.url;
      setLastExportedVideo(result);
      setExportFeedback(
        `Reveal video ready as ${result.format} (${formatVideoSize(result.sizeBytes)}).`
      );
    } catch (err) {
      setExportFeedback(
        err instanceof Error ? err.message : 'Video export failed.'
      );
    } finally {
      setIsExportingVideo(false);
      setVideoProgress(0);
    }
  };

  const handleDismissExportedVideo = useCallback(() => {
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setLastExportedVideo(null);
  }, []);

  const filledCount = slots.filter((s) => Boolean(s.photo)).length;

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-[#EAEAE8] text-[#18181B]">
      <TopToolbar
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          if (nextMode === 'fill') setSelectedMessage(false);
        }}
        aspectRatio={aspectRatio}
        onAspectRatioChange={handleAspectRatioChange}
        onFilesSelected={(files) => void handlePlaceFiles(files, selectedSlotId ?? undefined)}
        isPlayingReveal={isPlayingReveal}
        onToggleReveal={handleToggleReveal}
        onExportPng={() => void handleExportPng()}
        isExportingPng={isExportingPng}
        onExportVideo={() => void handleExportVideo()}
        isExportingVideo={isExportingVideo}
        videoProgress={videoProgress}
        onToggleMobileInspector={() => setMobileInspectorOpen((v) => !v)}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <CanvasStage
          mode={mode}
          aspectRatio={aspectRatio}
          slots={slots}
          selectedSlotId={selectedSlotId}
          selectedMessage={selectedMessage}
          onSelectSlot={setSelectedSlotId}
          onSelectMessage={setSelectedMessage}
          onUpdateSlot={handleUpdateSlot}
          onUpdateSlotPhoto={handleUpdateSlotPhoto}
          onDeleteSlot={handleDeleteSlot}
          onClearSlotPhoto={handleClearSlotPhoto}
          onUpdateMessage={handleUpdateMessage}
          onDropFiles={(files, targetId) => void handlePlaceFiles(files, targetId)}
          backgroundColor={backgroundColor}
          grading={grading}
          message={message}
          decor={decor}
          isPlayingReveal={isPlayingReveal}
          revealSpeed={revealSpeed}
          onRevealComplete={handleRevealComplete}
          swapModeActive={swapModeActive}
          swapSourceId={swapSourceId}
          onStartSwap={handleStartSwap}
          onPickSwapSource={handlePickSwapSource}
          onCancelSwap={handleCancelSwap}
          onSwapSlots={handleSwapPhotos}
          autoFitAspect={autoFitAspect}
          onFitSlotToPhoto={handleFitSlotToPhoto}
          isExportingVideo={isExportingVideo}
          videoProgress={videoProgress}
          lastExportedVideo={lastExportedVideo}
          onDismissExportedVideo={handleDismissExportedVideo}
        />

        <InspectorSidebar
          isOpenMobile={mobileInspectorOpen}
          onCloseMobile={() => setMobileInspectorOpen(false)}
          mode={mode}
          onModeChange={(nextMode) => {
            setMode(nextMode);
            if (nextMode === 'fill') setSelectedMessage(false);
          }}
          aspectRatio={aspectRatio}
          onAspectRatioChange={handleAspectRatioChange}
          shape={shape}
          onSelectShape={handleSelectShape}
          photoCount={photoCount}
          onPhotoCountChange={handlePhotoCountChange}
          gap={gap}
          onGapChange={handleGapChange}
          tilt={tilt}
          onTiltChange={handleTiltChange}
          onAddSlot={handleAddSlot}
          onShuffleTilt={handleShuffleTilt}
          onLoadSamples={() => void handleLoadSamples()}
          onClearPhotos={handleClearPhotos}
          onFilesSelected={(files) => void handlePlaceFiles(files, selectedSlotId ?? undefined)}
          filledCount={filledCount}
          slotCount={slots.length}
          swapActive={swapModeActive || Boolean(swapSourceId)}
          onToggleSwapMode={handleToggleSwapMode}
          autoFitAspect={autoFitAspect}
          onToggleAutoFitAspect={handleToggleAutoFitAspect}
          onFitAllSlots={handleFitAllSlots}
          onGenerateAiBlueprint={handleGenerateAiBlueprint}
          isAnalyzingAi={isAnalyzingAi}
          aiError={aiError}
          lastAiTitle={lastAiTitle}
          message={message}
          onUpdateMessage={handleUpdateMessage}
          onResetMessagePos={handleResetMessagePos}
          decor={decor}
          onUpdateDecor={(patch) => setDecor((prev) => ({ ...prev, ...patch }))}
          onUpdateCrescent={(patch) =>
            setDecor((prev) => ({ ...prev, crescent: { ...prev.crescent, ...patch } }))
          }
          backgroundColor={backgroundColor}
          onBackgroundColorChange={handleBackgroundColorChange}
          grading={grading}
          onUpdateGrading={(patch) => setGrading((prev) => ({ ...prev, ...patch }))}
          onResetGrading={() =>
            setGrading((prev) => ({ ...prev, contrast: 100, brightness: 100 }))
          }
          revealSpeed={revealSpeed}
          onRevealSpeedChange={setRevealSpeed}
          isPlayingReveal={isPlayingReveal}
          onToggleReveal={handleToggleReveal}
          onExportPng={() => void handleExportPng()}
          isExportingPng={isExportingPng}
          onExportVideo={() => void handleExportVideo()}
          isExportingVideo={isExportingVideo}
          videoProgress={videoProgress}
          lastExportedVideo={lastExportedVideo}
          exportFeedback={exportFeedback}
        />
      </div>
    </div>
  );
}
