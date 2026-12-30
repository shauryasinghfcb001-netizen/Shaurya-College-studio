import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { RotateCw, Trash2, ZoomIn, ZoomOut, X, Move, Lock, Unlock, ArrowLeftRight, Maximize2 } from 'lucide-react';
import type {
  AspectRatioKey,
  BlueprintSlot,
  DecorConfig,
  GradingConfig,
  MessageConfig,
  RevealSpeed,
  StudioMode,
} from '../types/collage';
import { CANVAS_DIMENSIONS } from '../types/collage';
import {
  clamp,
} from '../utils/blueprintGenerators';
import {
  computeZoomToFit,
  findTopSlotAtPoint,
  getRevealTiming,
  hitTestMessage,
} from '../utils/canvasMath';
import { renderCollageCanvas } from '../utils/canvasRenderer';
import { formatVideoSize } from '../utils/exportHelpers';
import { loadImageElement } from '../utils/imageLoader';

type DragKind =
  | { type: 'move-slot'; slotId: string; startNormX: number; startNormY: number; origX: number; origY: number }
  | { type: 'resize-slot'; slotId: string; corner: 'nw' | 'ne' | 'sw' | 'se'; origSlot: BlueprintSlot; startPxX: number; startPxY: number }
  | { type: 'rotate-slot'; slotId: string; centerPxX: number; centerPxY: number }
  | { type: 'move-message'; startNormX: number; startNormY: number; origX: number; origY: number }
  | { type: 'pan-photo'; slotId: string; startPxX: number; startPxY: number; origOffsetX: number; origOffsetY: number };

interface CanvasStageProps {
  mode: StudioMode;
  aspectRatio: AspectRatioKey;
  slots: BlueprintSlot[];
  selectedSlotId: string | null;
  selectedMessage: boolean;
  onSelectSlot: (id: string | null) => void;
  onSelectMessage: (selected: boolean) => void;
  onUpdateSlot: (id: string, patch: Partial<BlueprintSlot>) => void;
  onUpdateSlotPhoto: (id: string, patch: Partial<NonNullable<BlueprintSlot['photo']>>) => void;
  onDeleteSlot: (id: string) => void;
  onClearSlotPhoto: (id: string) => void;
  onUpdateMessage: (patch: Partial<MessageConfig>) => void;
  onDropFiles: (files: FileList, targetSlotId?: string) => void;
  backgroundColor: string;
  grading: GradingConfig;
  message: MessageConfig;
  decor: DecorConfig;
  isPlayingReveal: boolean;
  revealSpeed: RevealSpeed;
  onRevealComplete: () => void;
  swapModeActive: boolean;
  swapSourceId: string | null;
  onStartSwap: (slotId: string) => void;
  onPickSwapSource: (slotId: string) => void;
  onCancelSwap: () => void;
  onSwapSlots: (idA: string, idB: string) => void;
  autoFitAspect: boolean;
  onFitSlotToPhoto: (slotId: string) => void;
  isExportingVideo: boolean;
  videoProgress: number;
  lastExportedVideo: { format: string; filename: string; url: string; sizeBytes: number } | null;
  onDismissExportedVideo: () => void;
}

export function CanvasStage({
  mode,
  aspectRatio,
  slots,
  selectedSlotId,
  selectedMessage,
  onSelectSlot,
  onSelectMessage,
  onUpdateSlot,
  onUpdateSlotPhoto,
  onDeleteSlot,
  onClearSlotPhoto,
  onUpdateMessage,
  onDropFiles,
  backgroundColor,
  grading,
  message,
  decor,
  isPlayingReveal,
  revealSpeed,
  onRevealComplete,
  swapModeActive,
  swapSourceId,
  onStartSwap,
  onPickSwapSource,
  onCancelSwap,
  onSwapSlots,
  autoFitAspect,
  onFitSlotToPhoto,
  isExportingVideo,
  videoProgress,
  lastExportedVideo,
  onDismissExportedVideo,
}: CanvasStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragKind | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 900, height: 760 });
  const [isDragOver, setIsDragOver] = useState(false);
  const [imageTick, setImageTick] = useState(0);

  const dims = CANVAS_DIMENSIONS[aspectRatio];
  const fit = computeZoomToFit(
    containerSize.width,
    containerSize.height - 36,
    dims.width,
    dims.height,
    28
  );

  // Measure viewport stage reliably via ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setContainerSize({ width: rect.width, height: rect.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Preload any slot image URLs so Canvas 2D paints immediately once loaded
  useEffect(() => {
    let active = true;
    const uniqueUrls = Array.from(
      new Set(slots.map((s) => s.photo?.src).filter((u): u is string => Boolean(u)))
    );
    if (uniqueUrls.length === 0) return;

    Promise.all(
      uniqueUrls.map((url) =>
        loadImageElement(url).catch(() => null)
      )
    ).then(() => {
      if (active) setImageTick((t) => t + 1);
    });

    return () => {
      active = false;
    };
  }, [slots]);

  // Trigger redraw when web fonts finish loading
  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setImageTick((t) => t + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Static paint when not animating
  useEffect(() => {
    if (isPlayingReveal) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const drawW = Math.max(1, Math.round(fit.width * dpr));
    const drawH = Math.max(1, Math.round(fit.height * dpr));
    if (canvas.width !== drawW || canvas.height !== drawH) {
      canvas.width = drawW;
      canvas.height = drawH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderCollageCanvas({
      ctx,
      width: drawW,
      height: drawH,
      slots,
      backgroundColor,
      grading,
      message,
      decor,
      showWireframes: true,
      reveal: null,
    });
  }, [
    isPlayingReveal,
    fit.width,
    fit.height,
    slots,
    backgroundColor,
    grading,
    message,
    decor,
    imageTick,
  ]);

  // Reveal Animation playback loop
  useEffect(() => {
    if (!isPlayingReveal) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const drawW = Math.max(1, Math.round(fit.width * dpr));
    const drawH = Math.max(1, Math.round(fit.height * dpr));
    if (canvas.width !== drawW || canvas.height !== drawH) {
      canvas.width = drawW;
      canvas.height = drawH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const timing = getRevealTiming(slots.length, revealSpeed);
    const startTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTs;
      renderCollageCanvas({
        ctx,
        width: drawW,
        height: drawH,
        slots,
        backgroundColor,
        grading,
        message,
        decor,
        showWireframes: slots.every((s) => !s.photo),
        reveal: {
          elapsedMs: elapsed,
          staggerMs: timing.staggerMs,
          slotDurationMs: timing.slotDurationMs,
        },
      });
      if (elapsed < timing.totalMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        onRevealComplete();
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlayingReveal,
    fit.width,
    fit.height,
    slots,
    backgroundColor,
    grading,
    message,
    decor,
    revealSpeed,
    onRevealComplete,
  ]);

  const getPointerCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { pxX: 0, pxY: 0, normX: 0, normY: 0 };
      const pxX = clientX - rect.left;
      const pxY = clientY - rect.top;
      return {
        pxX,
        pxY,
        normX: pxX / Math.max(1, rect.width),
        normY: pxY / Math.max(1, rect.height),
      };
    },
    []
  );

  // Global move/up listeners for smooth drag, resize, rotate, and photo pan
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const active = dragRef.current;
      if (!active) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pxX = e.clientX - rect.left;
      const pxY = e.clientY - rect.top;
      const normX = pxX / Math.max(1, rect.width);
      const normY = pxY / Math.max(1, rect.height);

      if (active.type === 'move-slot') {
        const dx = normX - active.startNormX;
        const dy = normY - active.startNormY;
        onUpdateSlot(active.slotId, {
          x: clamp(active.origX + dx, 0.06, 0.94),
          y: clamp(active.origY + dy, 0.05, 0.95),
        });
      } else if (active.type === 'resize-slot') {
        const { origSlot } = active;
        const rad = (-origSlot.tilt * Math.PI) / 180;
        const dx = pxX - active.startPxX;
        const dy = pxY - active.startPxY;
        const localDx = dx * Math.cos(rad) - dy * Math.sin(rad);
        const localDy = dx * Math.sin(rad) + dy * Math.cos(rad);
        const signX = active.corner.includes('e') ? 1 : -1;
        const signY = active.corner.includes('s') ? 1 : -1;
        const nextW = clamp(
          origSlot.w + (localDx * signX * 2) / Math.max(1, rect.width),
          0.07,
          0.62
        );
        const nextH = clamp(
          origSlot.h + (localDy * signY * 2) / Math.max(1, rect.height),
          0.05,
          0.56
        );
        onUpdateSlot(active.slotId, { w: nextW, h: nextH });
      } else if (active.type === 'rotate-slot') {
        const angleRad = Math.atan2(pxY - active.centerPxY, pxX - active.centerPxX);
        const deg = clamp((angleRad * 180) / Math.PI + 90, -45, 45);
        onUpdateSlot(active.slotId, { tilt: Number(deg.toFixed(1)) });
      } else if (active.type === 'move-message') {
        const dx = normX - active.startNormX;
        const dy = normY - active.startNormY;
        onUpdateMessage({
          x: clamp(active.origX + dx, 0.08, 0.92),
          y: clamp(active.origY + dy, 0.06, 0.94),
        });
      } else if (active.type === 'pan-photo') {
        const dx = (pxX - active.startPxX) / Math.max(1, rect.width * 0.14);
        const dy = (pxY - active.startPxY) / Math.max(1, rect.height * 0.14);
        onUpdateSlotPhoto(active.slotId, {
          offsetX: clamp(active.origOffsetX + dx, -1, 1),
          offsetY: clamp(active.origOffsetY + dy, -1, 1),
        });
      }
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onUpdateSlot, onUpdateSlotPhoto, onUpdateMessage]);

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isPlayingReveal) return;
    if (e.button !== 0) return;

    const { pxX, pxY, normX, normY } = getPointerCoords(e.clientX, e.clientY);

    // Handle active two-click Swap / Replace workflow first
    if (swapModeActive || swapSourceId) {
      const hitSlot = findTopSlotAtPoint(normX, normY, slots, fit.width, fit.height);
      if (!hitSlot) {
        onCancelSwap();
        return;
      }
      if (!swapSourceId) {
        onPickSwapSource(hitSlot.id);
        return;
      }
      if (hitSlot.id === swapSourceId) {
        onCancelSwap();
        return;
      }
      onSwapSlots(swapSourceId, hitSlot.id);
      return;
    }

    // In Design Mode, check custom message first so users can drag/lock it effortlessly
    if (mode === 'design' && hitTestMessage(normX, normY, message, fit.width, fit.height)) {
      onSelectSlot(null);
      onSelectMessage(true);
      if (!message.locked) {
        dragRef.current = {
          type: 'move-message',
          startNormX: normX,
          startNormY: normY,
          origX: message.x,
          origY: message.y,
        };
      }
      return;
    }

    const hitSlot = findTopSlotAtPoint(normX, normY, slots, fit.width, fit.height);
    if (!hitSlot) {
      onSelectSlot(null);
      onSelectMessage(false);
      return;
    }

    // Instant Shift+Click swap between currently selected frame and clicked frame
    if (e.shiftKey && selectedSlotId && hitSlot.id !== selectedSlotId) {
      onSwapSlots(selectedSlotId, hitSlot.id);
      return;
    }

    onSelectMessage(false);
    onSelectSlot(hitSlot.id);

    if (mode === 'design') {
      if (!hitSlot.locked) {
        dragRef.current = {
          type: 'move-slot',
          slotId: hitSlot.id,
          startNormX: normX,
          startNormY: normY,
          origX: hitSlot.x,
          origY: hitSlot.y,
        };
      }
    } else if (hitSlot.photo) {
      dragRef.current = {
        type: 'pan-photo',
        slotId: hitSlot.id,
        startPxX: pxX,
        startPxY: pxY,
        origOffsetX: hitSlot.photo.offsetX,
        origOffsetY: hitSlot.photo.offsetY,
      };
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => setIsDragOver(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;

    const { normX, normY } = getPointerCoords(e.clientX, e.clientY);
    const hitSlot = findTopSlotAtPoint(normX, normY, slots, fit.width, fit.height);
    onDropFiles(e.dataTransfer.files, hitSlot?.id);
  };

  const selectedSlot = selectedSlotId ? slots.find((s) => s.id === selectedSlotId) ?? null : null;
  const swapSourceSlot = swapSourceId ? slots.find((s) => s.id === swapSourceId) ?? null : null;
  const isSwapActive = swapModeActive || Boolean(swapSourceId);
  const swapDataState = swapSourceId ? 'armed' : swapModeActive ? 'pick' : 'false';
  const filledCount = slots.filter((s) => Boolean(s.photo)).length;
  const zoomPercent = Math.round(fit.scale * 100);

  return (
    <main
      ref={stageRef}
      data-testid="collage-stage"
      data-mode={mode}
      data-ratio={aspectRatio}
      data-slot-count={slots.length}
      data-filled-count={filledCount}
      data-playing={isPlayingReveal ? 'true' : 'false'}
      data-swap-active={swapDataState}
      data-autofit={autoFitAspect ? 'true' : 'false'}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center bg-[#EAEAE8] overflow-hidden select-none p-4"
    >
      {/* Subtle drag-drop cue */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-[#2563EB]/8 border-2 border-dashed border-[#2563EB]" />
      )}

      {/* Centered Poster Canvas Frame */}
      <div
        style={{ width: fit.width, height: fit.height }}
        className="relative shadow-[0_22px_50px_-14px_rgba(24,24,27,0.22),0_4px_12px_-2px_rgba(24,24,27,0.08)] transition-[width,height] duration-150"
      >
        <canvas
          ref={canvasRef}
          aria-label={`Collage canvas preview (${aspectRatio}, ${slots.length} slots, ${filledCount} filled)`}
          className="block w-full h-full"
        />

        {/* Interactive Overlay Layer */}
        {!isPlayingReveal && (
          <div
            onPointerDown={handleStagePointerDown}
            className={`absolute inset-0 ${
              isSwapActive
                ? 'cursor-pointer'
                : mode === 'design'
                  ? 'cursor-default'
                  : selectedSlot?.photo
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-pointer'
            }`}
          >
            {/* Active Swap Source Highlight */}
            {swapSourceSlot && (
              <div
                style={{
                  left: `${swapSourceSlot.x * 100}%`,
                  top: `${swapSourceSlot.y * 100}%`,
                  width: `${swapSourceSlot.w * 100}%`,
                  height: `${swapSourceSlot.h * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${swapSourceSlot.tilt}deg)`,
                }}
                className="pointer-events-none absolute border-2 border-dashed border-[#2563EB] bg-[#2563EB]/10 z-20"
              >
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="pointer-events-auto absolute -top-7 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 bg-[#2563EB] text-white text-[10px] font-medium rounded shadow-sm whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Swap from</span>
                  <button
                    type="button"
                    aria-label="Cancel swap"
                    onClick={onCancelSwap}
                    className="ml-0.5 p-0.5 hover:bg-white/20 rounded cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Active Slot Selection Handles (Design Mode) */}
            {selectedSlot && mode === 'design' && !swapSourceSlot && (
              <div
                style={{
                  left: `${selectedSlot.x * 100}%`,
                  top: `${selectedSlot.y * 100}%`,
                  width: `${selectedSlot.w * 100}%`,
                  height: `${selectedSlot.h * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${selectedSlot.tilt}deg)`,
                }}
                className={`pointer-events-none absolute border-2 ${
                  selectedSlot.locked ? 'border-[#71717A] border-dashed' : 'border-[#2563EB]'
                }`}
              >
                {!selectedSlot.locked && (
                  <>
                    {/* Rotate Knob */}
                    <button
                      type="button"
                      aria-label="Rotate selected slot"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          type: 'rotate-slot',
                          slotId: selectedSlot.id,
                          centerPxX: selectedSlot.x * fit.width,
                          centerPxY: selectedSlot.y * fit.height,
                        };
                      }}
                      className="pointer-events-auto absolute -top-7 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-white border border-[#2563EB] text-[#2563EB] flex items-center justify-center shadow-sm hover:bg-[#EFF6FF] cursor-grab"
                    >
                      <RotateCw className="w-2.5 h-2.5" aria-hidden="true" />
                    </button>
                    <div className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 w-px h-2.5 bg-[#2563EB]" />

                    {/* Corner Resize Handles */}
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                      const posClass =
                        corner === 'nw'
                          ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                          : corner === 'ne'
                            ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                            : corner === 'sw'
                              ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                              : '-bottom-1.5 -right-1.5 cursor-nwse-resize';
                      return (
                        <button
                          key={corner}
                          type="button"
                          aria-label={`Resize selected slot (${corner})`}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            const { pxX, pxY } = getPointerCoords(e.clientX, e.clientY);
                            dragRef.current = {
                              type: 'resize-slot',
                              slotId: selectedSlot.id,
                              corner,
                              origSlot: selectedSlot,
                              startPxX: pxX,
                              startPxY: pxY,
                            };
                          }}
                          className={`pointer-events-auto absolute w-3 h-3 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow-xs ${posClass}`}
                        />
                      );
                    })}
                  </>
                )}

                {/* Compact Per-Frame Action Bar (Fit + Swap + Lock/Unlock + Delete) */}
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="pointer-events-auto absolute -bottom-8 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#18181B] text-white rounded shadow-sm whitespace-nowrap"
                >
                  {selectedSlot.photo && !selectedSlot.locked && (
                    <button
                      type="button"
                      aria-label="Fit frame to photo aspect ratio"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFitSlotToPhoto(selectedSlot.id);
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium hover:bg-[#2563EB] rounded cursor-pointer"
                    >
                      <Maximize2 className="w-2.5 h-2.5" aria-hidden="true" />
                      Fit
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Swap photo with another frame"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartSwap(selectedSlot.id);
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium hover:bg-[#2563EB] rounded cursor-pointer"
                  >
                    <ArrowLeftRight className="w-2.5 h-2.5" aria-hidden="true" />
                    Swap
                  </button>
                  <button
                    type="button"
                    aria-label={selectedSlot.locked ? 'Unlock selected slot' : 'Lock selected slot'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateSlot(selectedSlot.id, { locked: !selectedSlot.locked });
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium hover:bg-white/15 rounded cursor-pointer"
                  >
                    {selectedSlot.locked ? (
                      <>
                        <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                        Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="w-2.5 h-2.5" aria-hidden="true" />
                        Lock
                      </>
                    )}
                  </button>
                  {!selectedSlot.locked && (
                    <button
                      type="button"
                      aria-label="Delete selected slot"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSlot(selectedSlot.id);
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium hover:bg-[#DC2626] rounded cursor-pointer"
                    >
                      <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Active Slot Frame Controls (Fill Mode) */}
            {selectedSlot && mode === 'fill' && !swapSourceSlot && (
              <div
                style={{
                  left: `${selectedSlot.x * 100}%`,
                  top: `${selectedSlot.y * 100}%`,
                  width: `${selectedSlot.w * 100}%`,
                  height: `${selectedSlot.h * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${selectedSlot.tilt}deg)`,
                }}
                className="pointer-events-none absolute border-2 border-[#18181B]/70"
              >
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="pointer-events-auto absolute -bottom-9 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-1 bg-[#18181B] text-white rounded-md shadow-md whitespace-nowrap"
                >
                  {selectedSlot.photo && !selectedSlot.locked && (
                    <button
                      type="button"
                      aria-label="Fit frame to photo aspect ratio"
                      onClick={() => onFitSlotToPhoto(selectedSlot.id)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium hover:bg-[#2563EB] rounded cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3" aria-hidden="true" />
                      Fit
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Swap photo with another frame"
                    onClick={() => onStartSwap(selectedSlot.id)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium hover:bg-[#2563EB] rounded cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                    Swap
                  </button>
                  {selectedSlot.photo && (
                    <>
                      <span aria-hidden="true" className="w-px h-3.5 bg-white/20 mx-0.5" />
                      <button
                        type="button"
                        aria-label="Zoom out photo"
                        onClick={() =>
                          onUpdateSlotPhoto(selectedSlot.id, {
                            zoom: clamp(selectedSlot.photo!.zoom - 0.15, 1, 3),
                          })
                        }
                        className="p-0.5 hover:bg-white/15 rounded cursor-pointer"
                      >
                        <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="text-[10px] font-mono tabular-nums px-1">
                        {Math.round(selectedSlot.photo.zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        aria-label="Zoom in photo"
                        onClick={() =>
                          onUpdateSlotPhoto(selectedSlot.id, {
                            zoom: clamp(selectedSlot.photo!.zoom + 0.15, 1, 3),
                          })
                        }
                        className="p-0.5 hover:bg-white/15 rounded cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove photo from slot"
                        onClick={() => onClearSlotPhoto(selectedSlot.id)}
                        className="ml-0.5 p-0.5 hover:bg-[#DC2626] rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Selected Custom Message Outline with Lock/Unlock toggle (Design Mode) */}
            {selectedMessage && mode === 'design' && message.enabled && message.text.trim() && (
              <div
                style={{
                  left: `${message.x * 100}%`,
                  top: `${message.y * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${message.tilt}deg)`,
                }}
                className={`pointer-events-none absolute px-3 py-1.5 border border-dashed rounded-sm ${
                  message.locked ? 'border-[#71717A]' : 'border-[#2563EB]'
                }`}
              >
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`pointer-events-auto absolute -top-6 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-1.5 py-0.5 text-white text-[10px] font-medium rounded whitespace-nowrap shadow-xs ${
                    message.locked ? 'bg-[#52525B]' : 'bg-[#2563EB]'
                  }`}
                >
                  <Move className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Message</span>
                  <button
                    type="button"
                    aria-label={message.locked ? 'Unlock message' : 'Lock message'}
                    onClick={() => onUpdateMessage({ locked: !message.locked })}
                    className="ml-0.5 p-0.5 hover:bg-white/20 rounded cursor-pointer"
                  >
                    {message.locked ? (
                      <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                    ) : (
                      <Unlock className="w-2.5 h-2.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quiet Unboxed Studio Metadata Bar Beneath Poster */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-[#52525B]">
        <span>{dims.label} px</span>
        <span aria-hidden="true">·</span>
        <span>{slots.length} slots</span>
        <span aria-hidden="true">·</span>
        <span>{filledCount} filled</span>
        <span aria-hidden="true">·</span>
        <span>{zoomPercent}% fit</span>
        <span aria-hidden="true" className="hidden sm:inline">
          ·
        </span>
        {isExportingVideo ? (
          <span className="font-sans font-medium text-[#18181B]">
            Recording reveal video… {videoProgress}%
          </span>
        ) : lastExportedVideo ? (
          <span className="inline-flex items-center gap-1.5 font-sans">
            <a
              href={lastExportedVideo.url}
              download={lastExportedVideo.filename}
              className="font-medium text-[#2563EB] underline underline-offset-2 hover:text-[#1D4ED8]"
            >
              Download {lastExportedVideo.format} ({formatVideoSize(lastExportedVideo.sizeBytes)})
            </a>
            <button
              type="button"
              aria-label="Dismiss video download link"
              onClick={onDismissExportedVideo}
              className="text-[#71717A] hover:text-[#18181B] cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </span>
        ) : isSwapActive ? (
          <>
            <span className="font-sans font-medium text-[#2563EB]">
              {swapSourceId
                ? 'Click a second frame to exchange photos'
                : 'Click the first frame to swap'}
            </span>
            <button
              type="button"
              onClick={onCancelSwap}
              className="font-sans text-[11px] font-medium text-[#18181B] underline underline-offset-2 hover:text-[#2563EB] cursor-pointer"
            >
              Cancel
            </button>
          </>
        ) : (
          <span className="font-sans text-[#71717A] hidden sm:inline">
            {mode === 'design'
              ? 'Drag frames or message · Shift+click two frames to swap'
              : 'Drop images, Ctrl+V paste, or Shift+click two frames to swap'}
          </span>
        )}
      </div>
    </main>
  );
}
