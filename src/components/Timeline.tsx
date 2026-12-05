import React, { useRef, useEffect, useState } from 'react';
import {
  Play,
  Pause,
  Repeat,
  SkipBack,
  SkipForward,
  Plus,
  CopyPlus,
  ClipboardCopy,
  ClipboardPaste,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Film,
  Sparkles,
  Box,
  Volume2,
  VolumeX,
  Video,
  Diamond,
  Flag,
  Upload,
  Eye,
  EyeOff,
  Sun,
  CloudRain,
  Image as ImageIcon,
  Wand2,
  Paintbrush,
} from 'lucide-react';
import {
  AnimationFrame,
  AtmosphereEffect,
  AudioTrackMeta,
  CameraKeyframe,
  CameraTrack,
  EasingType,
  FPS_OPTIONS,
  LayerKeyframe,
  LayerMeta,
  LightKeyframe,
  LightingSettings,
  LightType,
  PerspectiveProjectionState,
  SceneLight,
  SymbolDefinition,
  SymbolInstance,
  SymbolLoopMode,
  TextureAsset,
  TimelineMarker,
} from '../types/animation';
import {
  buildExposureMap,
  evaluateCameraTransform,
  evaluateLayerTransform,
  evaluateLightAtFrame,
} from '../utils/animationEngine';

export type DockTab =
  | 'frames'
  | 'motion'
  | 'lighting'
  | 'textures'
  | 'atmosphere'
  | 'symbols'
  | 'audio';

interface TimelineProps {
  height?: number;
  frames: AnimationFrame[];
  currentFrameIndex: number;
  timelineFrame: number;
  totalExposureFrames: number;
  fps: number;
  isPlaying: boolean;
  isLooping: boolean;
  hasCopiedFrame: boolean;
  aspectRatio: number;
  activeLayer: LayerMeta | undefined;
  camera: CameraTrack;
  lighting: LightingSettings;
  selectedLightId: string | null;
  textures: TextureAsset[];
  activeTextureId?: string;
  perspectiveProjection: PerspectiveProjectionState;
  atmosphere: AtmosphereEffect[];
  symbols: SymbolDefinition[];
  symbolInstances: SymbolInstance[];
  selectedSymbolInstanceId: string | null;
  audioTrack: AudioTrackMeta | null | undefined;
  markers: TimelineMarker[];
  onSelectTimelineFrame: (tf: number, scrubAudio?: boolean) => void;
  onSelectCelFrame: (celIndex: number) => void;
  onSetFrameHold: (celIndex: number, hold: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onChangeFps: (fps: number) => void;
  onAddFrame: () => void;
  onDuplicateFrame: () => void;
  onCopyFrame: () => void;
  onPasteFrame: () => void;
  onDeleteFrame: () => void;
  onMoveFrame: (fromIndex: number, toIndex: number) => void;
  // Layer Keyframes
  onUpsertLayerKeyframe: (kf: LayerKeyframe) => void;
  onDeleteLayerKeyframe: (frame: number) => void;
  // Camera Layer & 2.5D Multiplane
  onToggleCameraEnabled: () => void;
  onUpdateCameraSettings: (patch: Partial<CameraTrack>) => void;
  onUpsertCameraKeyframe: (kf: CameraKeyframe) => void;
  onDeleteCameraKeyframe: (frame: number) => void;
  // Dynamic 2D Lighting
  onUpdateLighting: (patch: Partial<LightingSettings>) => void;
  onAddLight: (type: LightType) => void;
  onSelectLight: (id: string | null) => void;
  onUpdateLight: (id: string, patch: Partial<SceneLight>) => void;
  onDeleteLight: (id: string) => void;
  onUpsertLightKeyframe: (lightId: string, kf: LightKeyframe) => void;
  onDeleteLightKeyframe: (lightId: string, frame: number) => void;
  // Textures & Perspective Projection
  onImportTextureFile: (file: File) => void;
  onSelectTextureBrush: (textureId: string | undefined) => void;
  onFillLayerWithTexture: (textureId: string) => void;
  onStartPerspectiveProjection: (
    textureId: string,
    preset: 'left-wall' | 'right-wall' | 'floor'
  ) => void;
  onUpdatePerspectiveProjection: (
    patch: Partial<PerspectiveProjectionState>
  ) => void;
  onStampPerspectiveProjection: () => void;
  // Atmosphere FX
  onUpdateAtmosphere: (id: string, patch: Partial<AtmosphereEffect>) => void;
  // Symbols
  onCreateSymbolFromRange: (name: string, startCel: number, endCel: number) => void;
  onPlaceSymbolInstance: (symbolId: string) => void;
  onUpdateSymbolInstance: (id: string, patch: Partial<SymbolInstance>) => void;
  onDeleteSymbolInstance: (id: string) => void;
  onDeleteSymbolDef: (symbolId: string) => void;
  onSelectSymbolInstance: (id: string | null) => void;
  // Audio & Markers
  onUploadAudioFile: (file: File) => void;
  onUpdateAudioTrack: (patch: Partial<AudioTrackMeta>) => void;
  onRemoveAudioTrack: () => void;
  onAddMarker: (label: string, color: string) => void;
  onDeleteMarker: (id: string) => void;
}

const EASING_OPTIONS: { id: EasingType; label: string }[] = [
  { id: 'linear', label: 'Linear' },
  { id: 'easeIn', label: 'Ease-In' },
  { id: 'easeOut', label: 'Ease-Out' },
  { id: 'easeInOut', label: 'Ease-In-Out' },
];

const MARKER_COLORS = ['#F05438', '#3A86FF', '#2A9D8F', '#E9C46A', '#FF6B9D'];

function formatTimecode(frameIndex: number, fps: number): string {
  const totalSeconds = frameIndex / Math.max(1, fps);
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  const hundredths = Math.floor((totalSeconds - Math.floor(totalSeconds)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export const Timeline: React.FC<TimelineProps> = ({
  height = 190,
  frames,
  currentFrameIndex,
  timelineFrame,
  totalExposureFrames,
  fps,
  isPlaying,
  isLooping,
  hasCopiedFrame,
  aspectRatio,
  activeLayer,
  camera,
  lighting,
  selectedLightId,
  textures,
  activeTextureId,
  perspectiveProjection,
  atmosphere,
  symbols,
  symbolInstances,
  selectedSymbolInstanceId,
  audioTrack,
  markers,
  onSelectTimelineFrame,
  onSelectCelFrame,
  onSetFrameHold,
  onTogglePlay,
  onToggleLoop,
  onChangeFps,
  onAddFrame,
  onDuplicateFrame,
  onCopyFrame,
  onPasteFrame,
  onDeleteFrame,
  onMoveFrame,
  onUpsertLayerKeyframe,
  onDeleteLayerKeyframe,
  onToggleCameraEnabled,
  onUpdateCameraSettings,
  onUpsertCameraKeyframe,
  onDeleteCameraKeyframe,
  onUpdateLighting,
  onAddLight,
  onSelectLight,
  onUpdateLight,
  onDeleteLight,
  onUpsertLightKeyframe,
  onDeleteLightKeyframe,
  onImportTextureFile,
  onSelectTextureBrush,
  onFillLayerWithTexture,
  onStartPerspectiveProjection,
  onUpdatePerspectiveProjection,
  onStampPerspectiveProjection,
  onUpdateAtmosphere,
  onCreateSymbolFromRange,
  onPlaceSymbolInstance,
  onUpdateSymbolInstance,
  onDeleteSymbolInstance,
  onDeleteSymbolDef,
  onSelectSymbolInstance,
  onUploadAudioFile,
  onUpdateAudioTrack,
  onRemoveAudioTrack,
  onAddMarker,
  onDeleteMarker,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('frames');
  const [collapsed, setCollapsed] = useState(false);

  // Filmstrip refs & drag states
  const stripRef = useRef<HTMLDivElement>(null);
  const activeCardRef = useRef<HTMLDivElement>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Hold resize drag state
  const holdDragRef = useRef<{
    celIndex: number;
    startX: number;
    startHold: number;
  } | null>(null);

  // Symbol creator inputs
  const [symbolName, setSymbolName] = useState('Blink / Cycle');
  const [symStart, setSymStart] = useState(1);
  const [symEnd, setSymEnd] = useState(Math.max(1, frames.length));

  // Audio, Texture & Atmosphere inputs
  const audioInputRef = useRef<HTMLInputElement>(null);
  const textureInputRef = useRef<HTMLInputElement>(null);
  const waveformRef = useRef<HTMLDivElement>(null);
  const [markerLabel, setMarkerLabel] = useState('Beat / Cue');
  const [markerColor, setMarkerColor] = useState(MARKER_COLORS[0]);
  const [selectedTextureId, setSelectedTextureId] = useState<string>(
    textures[1]?.id || textures[0]?.id || 'tex_brick'
  );
  const [selectedAtmoId, setSelectedAtmoId] = useState<string>(
    atmosphere[0]?.id || 'atmo_fog'
  );

  useEffect(() => {
    setSymEnd((prev) => Math.min(Math.max(1, prev), frames.length));
  }, [frames.length]);

  useEffect(() => {
    if (activeTab === 'frames' && !collapsed) {
      activeCardRef.current?.scrollIntoView({
        behavior: isPlaying ? 'auto' : 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  }, [currentFrameIndex, isPlaying, activeTab, collapsed]);

  // Global pointer handlers for dragging right edge of a frame to extend Hold duration
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!holdDragRef.current) return;
      const { celIndex, startX, startHold } = holdDragRef.current;
      const deltaFrames = Math.round((e.clientX - startX) / 28);
      const nextHold = Math.max(1, Math.min(24, startHold + deltaFrames));
      onSetFrameHold(celIndex, nextHold);
    };
    const onUp = () => {
      holdDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [onSetFrameHold]);

  const handleStripWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (stripRef.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      stripRef.current.scrollLeft += e.deltaY;
    }
  };

  const { slots } = buildExposureMap(frames);
  const thumbHeight = Math.max(54, Math.min(180, height - 120));
  const baseThumbWidth = Math.max(
    66,
    Math.min(220, Math.round(thumbHeight * aspectRatio))
  );

  // Motion & Camera evaluated values at current timelineFrame
  const layerKfAtCurrent = activeLayer?.keyframes?.find(
    (k) => k.frame === timelineFrame
  );
  const evalLayer = evaluateLayerTransform(
    activeLayer?.keyframes,
    1,
    timelineFrame
  );
  const camKfAtCurrent = camera.keyframes.find((k) => k.frame === timelineFrame);
  const evalCam = evaluateCameraTransform(camera, timelineFrame);

  const scrubWaveformAtClientX = (clientX: number) => {
    const rect = waveformRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetFrame = Math.min(
      totalExposureFrames - 1,
      Math.max(0, Math.round(ratio * (totalExposureFrames - 1)))
    );
    onSelectTimelineFrame(targetFrame, true);
  };

  return (
    <footer
      style={{ height: collapsed ? 40 : height }}
      className="shrink-0 bg-[#1B1D22] border-t border-[#2A2D36] flex flex-col z-20"
    >
      {/* Top Transport + Collapsible Dock Tabs Bar */}
      <div className="h-10 shrink-0 px-3 border-b border-[#252831] flex items-center justify-between gap-3">
        {/* Left: Playback Transport */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause (Space)' : 'Play Animation (Space)'}
            className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#F05438] hover:bg-[#E0462A] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            onClick={onToggleLoop}
            title={isLooping ? 'Loop On' : 'Loop Off'}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              isLooping
                ? 'bg-[#282C36] text-[#EEF0F4]'
                : 'text-[#7E8696] hover:text-white hover:bg-[#252832]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() =>
              onSelectTimelineFrame(Math.max(0, timelineFrame - 1), true)
            }
            disabled={timelineFrame === 0}
            title="Previous Frame (,)"
            className="p-1.5 rounded-md text-[#B2B9C7] hover:text-white hover:bg-[#252832] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() =>
              onSelectTimelineFrame(
                Math.min(totalExposureFrames - 1, timelineFrame + 1),
                true
              )
            }
            disabled={timelineFrame >= totalExposureFrames - 1}
            title="Next Frame (.)"
            className="p-1.5 rounded-md text-[#B2B9C7] hover:text-white hover:bg-[#252832] disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-2 ml-1.5 text-xs font-mono tabular-nums text-[#C8CED9]">
            <span>
              {String(timelineFrame + 1).padStart(2, '0')}
              <span className="text-[#697080]">
                /{String(totalExposureFrames).padStart(2, '0')}
              </span>
            </span>
            <span className="text-[#4B5160]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#9BA3B4] hidden xl:inline">
              {formatTimecode(timelineFrame, fps)}
            </span>
          </div>

          <label className="flex items-center gap-1 ml-1 text-xs text-[#9BA3B4]">
            <select
              value={fps}
              onChange={(e) => onChangeFps(Number(e.target.value))}
              aria-label="Frames per second"
              className="bg-[#141518] border border-[#2F333E] rounded px-1.5 py-0.5 text-xs font-mono tabular-nums text-[#EEF0F4] focus:outline-none focus:border-[#F05438] cursor-pointer"
            >
              {FPS_OPTIONS.map((val) => (
                <option key={val} value={val}>
                  {val} fps
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Center: Dock Mode Tabs */}
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#141518] border border-[#262932] overflow-x-auto max-w-full">
          {(
            [
              { id: 'frames', label: 'Frames', icon: Film },
              { id: 'motion', label: '2.5D Cam', icon: Video },
              {
                id: 'lighting',
                label: lighting.enabled ? 'Lights ●' : 'Lights',
                icon: Sun,
              },
              { id: 'textures', label: 'Textures', icon: ImageIcon },
              {
                id: 'atmosphere',
                label: atmosphere.some((a) => a.enabled) ? 'FX ●' : 'FX',
                icon: CloudRain,
              },
              {
                id: 'symbols',
                label: `Symbols${symbols.length ? ` (${symbols.length})` : ''}`,
                icon: Box,
              },
              {
                id: 'audio',
                label: `Audio${markers.length ? ` · ${markers.length}` : ''}`,
                icon: Volume2,
              },
            ] as {
              id: DockTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }[]
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id && !collapsed;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setActiveTab(t.id);
                  setCollapsed(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#282C36] text-white'
                    : 'text-[#8F97A7] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Quick Frame & Keyframe Actions + Collapse Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onAddFrame}
            title="Insert Blank Frame (N)"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#252832] hover:bg-[#303442] text-xs font-medium text-[#EEF0F4] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Frame</span>
          </button>

          <button
            onClick={() => {
              onUpsertLayerKeyframe({
                frame: timelineFrame,
                x: Math.round(evalLayer.x),
                y: Math.round(evalLayer.y),
                scale: Number(evalLayer.scale.toFixed(2)),
                rotation: Math.round(evalLayer.rotation),
                opacity: Number(evalLayer.opacity.toFixed(2)),
                easing: layerKfAtCurrent?.easing || 'easeInOut',
              });
            }}
            title="Add or update a motion keyframe on the active layer at this frame (K)"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              layerKfAtCurrent
                ? 'bg-[#F4A261]/20 text-[#F4A261] border border-[#F4A261]/50 hover:bg-[#F4A261]/30'
                : 'bg-[#252832] hover:bg-[#303442] text-[#EEF0F4]'
            }`}
          >
            <Diamond className={`w-3 h-3 ${layerKfAtCurrent ? 'fill-[#F4A261]' : 'text-[#F4A261]'}`} />
            <span>{layerKfAtCurrent ? 'Keyed' : 'Keyframe'}</span>
          </button>

          <button
            onClick={onDuplicateFrame}
            title="Duplicate Frame (D)"
            className="p-1.5 rounded-md text-[#B8BFCC] hover:text-white hover:bg-[#252832] cursor-pointer"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onCopyFrame}
            title="Copy Frame"
            className="p-1.5 rounded-md text-[#A6AEBC] hover:text-white hover:bg-[#252832] cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onPasteFrame}
            disabled={!hasCopiedFrame}
            title="Paste Copied Frame"
            className="p-1.5 rounded-md text-[#A6AEBC] hover:text-white hover:bg-[#252832] disabled:opacity-30 cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onMoveFrame(currentFrameIndex, currentFrameIndex - 1)}
            disabled={currentFrameIndex === 0}
            title="Move Frame Earlier"
            className="p-1.5 rounded-md text-[#A6AEBC] hover:text-white hover:bg-[#252832] disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onMoveFrame(currentFrameIndex, currentFrameIndex + 1)}
            disabled={currentFrameIndex >= frames.length - 1}
            title="Move Frame Later"
            className="p-1.5 rounded-md text-[#A6AEBC] hover:text-white hover:bg-[#252832] disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onDeleteFrame}
            disabled={frames.length <= 1}
            title="Delete Frame"
            className="p-1.5 rounded-md text-[#A6AEBC] hover:text-[#FF7B66] hover:bg-[#2F2124] disabled:opacity-30 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-[#2A2D36] mx-0.5" />

          <button
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand Timeline Dock' : 'Collapse Dock for More Canvas Space'}
            className="p-1.5 rounded-md text-[#A6AEBC] hover:text-white hover:bg-[#252832] cursor-pointer"
          >
            {collapsed ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Dock Content */}
      {!collapsed && (
        <div className="flex-1 min-h-0 overflow-hidden">
          {/* TAB 1: FRAMES & DRAGGABLE FRAME HOLDS */}
          {activeTab === 'frames' && (
            <div
              ref={stripRef}
              onWheel={handleStripWheel}
              className="h-full px-4 py-2.5 flex items-center gap-2 overflow-x-auto overflow-y-hidden"
            >
              {slots.map((slot) => {
                const { celIndex, frame, startTimelineFrame, hold } = slot;
                const isActive = celIndex === currentFrameIndex;
                const isDragTarget = dragOverIndex === celIndex && dragIndex !== celIndex;
                const cardWidth = baseThumbWidth + (hold - 1) * 28;
                const frameMarkers = markers.filter(
                  (m) =>
                    m.frame >= startTimelineFrame &&
                    m.frame < startTimelineFrame + hold
                );
                const hasKeyframes =
                  activeLayer?.keyframes?.some(
                    (k) =>
                      k.frame >= startTimelineFrame &&
                      k.frame < startTimelineFrame + hold
                  ) ||
                  camera.keyframes.some(
                    (k) =>
                      k.frame >= startTimelineFrame &&
                      k.frame < startTimelineFrame + hold
                  );

                return (
                  <div
                    key={frame.id}
                    ref={isActive ? activeCardRef : undefined}
                    style={{ width: cardWidth }}
                    className="relative shrink-0 flex flex-col"
                  >
                    {/* Tiny marker & keyframe indicator strip above card */}
                    <div className="h-4 flex items-center gap-1 px-0.5 mb-0.5">
                      {frameMarkers.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => onSelectTimelineFrame(m.frame, true)}
                          title={`${m.label} (f${m.frame + 1})`}
                          className="flex items-center gap-0.5 text-[9px] font-medium px-1 rounded truncate max-w-[72px] text-white cursor-pointer"
                          style={{ backgroundColor: m.color }}
                        >
                          <Flag className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{m.label}</span>
                        </button>
                      ))}
                      {hasKeyframes && (
                        <Diamond className="w-2.5 h-2.5 text-[#F4A261] fill-[#F4A261] shrink-0" />
                      )}
                    </div>

                    {/* Frame Card with Draggable Right Hold Edge */}
                    <div
                      draggable
                      onDragStart={() => setDragIndex(celIndex)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverIndex(celIndex);
                      }}
                      onDragLeave={() => setDragOverIndex(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragIndex !== null && dragIndex !== celIndex) {
                          onMoveFrame(dragIndex, celIndex);
                        }
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onClick={() => onSelectCelFrame(celIndex)}
                      className={`group relative flex flex-col rounded-md overflow-hidden transition-all cursor-pointer select-none ${
                        isActive
                          ? 'ring-2 ring-[#F05438] shadow-[0_0_0_3px_rgba(240,84,56,0.16)]'
                          : 'ring-1 ring-[#313542] hover:ring-[#52586B]'
                      } ${isDragTarget ? 'translate-x-1 ring-2 ring-white' : ''}`}
                    >
                      <div className="flex items-stretch bg-white" style={{ height: thumbHeight }}>
                        <div
                          style={{ width: baseThumbWidth }}
                          className="h-full shrink-0 overflow-hidden bg-white"
                        >
                          {frame.thumbnail ? (
                            <img
                              src={frame.thumbnail}
                              alt={`Cel ${celIndex + 1}`}
                              draggable={false}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <div className="w-full h-full bg-white" />
                          )}
                        </div>

                        {/* Visual Hold Exposure Extension Bars */}
                        {hold > 1 && (
                          <div className="flex-1 bg-[#22252E] border-l border-[#303440] flex items-center justify-center relative overflow-hidden">
                            <div
                              className="absolute inset-0 opacity-30"
                              style={{
                                backgroundImage:
                                  'repeating-linear-gradient(90deg, transparent, transparent 27px, #687082 27px, #687082 28px)',
                              }}
                            />
                            <span className="relative text-[10px] font-mono tabular-nums text-[#C8CED9] bg-[#141518]/80 px-1.5 py-0.5 rounded">
                              ×{hold}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Frame Footer with Frame Number + Hold Controls */}
                      <div
                        className={`w-full px-1.5 py-0.5 flex items-center justify-between text-[10px] font-mono tabular-nums ${
                          isActive
                            ? 'bg-[#F05438] text-white font-semibold'
                            : 'bg-[#141518] text-[#9098A8]'
                        }`}
                      >
                        <span>
                          {String(startTimelineFrame + 1).padStart(2, '0')}
                          {hold > 1 ? `–${String(startTimelineFrame + hold).padStart(2, '0')}` : ''}
                        </span>
                        <span className="opacity-85">
                          {hold > 1 ? `${hold}f hold` : '1f'}
                        </span>
                      </div>

                      {/* Draggable Right Edge Handle for Frame Holds */}
                      <div
                        title="Drag right edge to extend Frame Hold duration"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          holdDragRef.current = {
                            celIndex,
                            startX: e.clientX,
                            startHold: hold,
                          };
                        }}
                        className="absolute top-0 right-0 bottom-0 w-2.5 cursor-ew-resize hover:bg-[#F05438]/60 transition-colors flex items-center justify-center group/handle"
                      >
                        <div className="w-0.5 h-6 rounded-full bg-white/40 group-hover/handle:bg-white" />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Quick Append Frame Card */}
              <button
                onClick={onAddFrame}
                title="Add New Frame (N)"
                style={{ width: 82, height: thumbHeight + 22 }}
                className="mt-4 shrink-0 rounded-md border border-dashed border-[#383D4B] hover:border-[#F05438] hover:bg-[#23262F] text-[#858D9E] hover:text-white flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <span className="text-[11px] font-medium">Add</span>
              </button>
            </div>
          )}

          {/* TAB 2: KEYFRAME TWEENING, EASING & DEDICATED CAMERA LAYER */}
          {activeTab === 'motion' && (
            <div className="h-full px-4 py-2.5 grid grid-cols-2 gap-4 overflow-y-auto">
              {/* Left Column: Active Layer Keyframe Tweening */}
              <div className="bg-[#15171C] border border-[#282B34] rounded-lg p-3 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Diamond className="w-3.5 h-3.5 text-[#F4A261] shrink-0" />
                    <span className="text-xs font-semibold text-[#EEF0F4] truncate">
                      Layer Tween: {activeLayer?.name || 'None'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() =>
                        onUpsertLayerKeyframe({
                          frame: timelineFrame,
                          x: Math.round(evalLayer.x),
                          y: Math.round(evalLayer.y),
                          scale: Number(evalLayer.scale.toFixed(2)),
                          rotation: Math.round(evalLayer.rotation),
                          opacity: Number(evalLayer.opacity.toFixed(2)),
                          easing: layerKfAtCurrent?.easing || 'easeInOut',
                        })
                      }
                      className="px-2.5 py-1 rounded bg-[#F05438] hover:bg-[#E0462A] text-[11px] font-semibold text-white cursor-pointer"
                    >
                      {layerKfAtCurrent ? 'Update Keyframe' : '+ Set Keyframe (K)'}
                    </button>
                    {layerKfAtCurrent && (
                      <button
                        onClick={() => onDeleteLayerKeyframe(timelineFrame)}
                        className="px-2 py-1 rounded bg-[#2D1D20] hover:bg-[#3F252A] text-[11px] text-[#FF8A7A] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  <CompactNumberControl
                    label="Pos X"
                    value={Math.round(evalLayer.x)}
                    min={-800}
                    max={800}
                    step={5}
                    onChange={(v) =>
                      onUpsertLayerKeyframe({
                        frame: timelineFrame,
                        x: v,
                        y: evalLayer.y,
                        scale: evalLayer.scale,
                        rotation: evalLayer.rotation,
                        opacity: evalLayer.opacity,
                        easing: layerKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Pos Y"
                    value={Math.round(evalLayer.y)}
                    min={-600}
                    max={600}
                    step={5}
                    onChange={(v) =>
                      onUpsertLayerKeyframe({
                        frame: timelineFrame,
                        x: evalLayer.x,
                        y: v,
                        scale: evalLayer.scale,
                        rotation: evalLayer.rotation,
                        opacity: evalLayer.opacity,
                        easing: layerKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Scale %"
                    value={Math.round(evalLayer.scale * 100)}
                    min={10}
                    max={300}
                    step={5}
                    onChange={(v) =>
                      onUpsertLayerKeyframe({
                        frame: timelineFrame,
                        x: evalLayer.x,
                        y: evalLayer.y,
                        scale: v / 100,
                        rotation: evalLayer.rotation,
                        opacity: evalLayer.opacity,
                        easing: layerKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Rotate°"
                    value={Math.round(evalLayer.rotation)}
                    min={-360}
                    max={360}
                    step={5}
                    onChange={(v) =>
                      onUpsertLayerKeyframe({
                        frame: timelineFrame,
                        x: evalLayer.x,
                        y: evalLayer.y,
                        scale: evalLayer.scale,
                        rotation: v,
                        opacity: evalLayer.opacity,
                        easing: layerKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Opacity%"
                    value={Math.round(evalLayer.opacity * 100)}
                    min={0}
                    max={100}
                    step={5}
                    onChange={(v) =>
                      onUpsertLayerKeyframe({
                        frame: timelineFrame,
                        x: evalLayer.x,
                        y: evalLayer.y,
                        scale: evalLayer.scale,
                        rotation: evalLayer.rotation,
                        opacity: v / 100,
                        easing: layerKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                </div>

                {/* Easing Selector + Keyframe Diamonds Strip */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#242730]">
                  <div className="flex items-center gap-1">
                    {EASING_OPTIONS.map((ez) => {
                      const active =
                        (layerKfAtCurrent?.easing || 'easeInOut') === ez.id;
                      return (
                        <button
                          key={ez.id}
                          onClick={() =>
                            onUpsertLayerKeyframe({
                              frame: timelineFrame,
                              x: evalLayer.x,
                              y: evalLayer.y,
                              scale: evalLayer.scale,
                              rotation: evalLayer.rotation,
                              opacity: evalLayer.opacity,
                              easing: ez.id,
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                            active
                              ? 'bg-[#2E3340] text-white'
                              : 'text-[#838B9B] hover:text-white'
                          }`}
                        >
                          {ez.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto">
                    {(activeLayer?.keyframes || []).map((k) => (
                      <button
                        key={k.frame}
                        onClick={() => onSelectTimelineFrame(k.frame)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums cursor-pointer ${
                          k.frame === timelineFrame
                            ? 'bg-[#F4A261] text-[#141518] font-semibold'
                            : 'bg-[#23262F] text-[#B8BFCC] hover:text-white'
                        }`}
                      >
                        ◆f{k.frame + 1}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: 2.5D Multiplane Global Camera Layer */}
              <div className="bg-[#15171C] border border-[#282B34] rounded-lg p-3 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-[#3A86FF]" />
                    <span className="text-xs font-semibold text-[#EEF0F4]">
                      2.5D Multiplane Camera
                    </span>
                    <button
                      onClick={onToggleCameraEnabled}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        camera.enabled
                          ? 'bg-[#3A86FF] text-white'
                          : 'bg-[#252832] text-[#8F97A7]'
                      }`}
                    >
                      {camera.enabled ? 'Active' : 'Off'}
                    </button>
                    <button
                      onClick={() =>
                        onUpdateCameraSettings({
                          multiplaneEnabled: camera.multiplaneEnabled === false,
                        })
                      }
                      title="Enable Z-depth parallax between Sky, Midground, and Foreground layers"
                      className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                        camera.multiplaneEnabled !== false
                          ? 'bg-[#23324A] text-[#9CC2FF]'
                          : 'bg-[#252832] text-[#8F97A7]'
                      }`}
                    >
                      Parallax {camera.multiplaneEnabled !== false ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        onUpsertCameraKeyframe({
                          frame: timelineFrame,
                          x: Math.round(evalCam.x),
                          y: Math.round(evalCam.y),
                          zoom: Number(evalCam.zoom.toFixed(2)),
                          rotation: Math.round(evalCam.rotation),
                          easing: camKfAtCurrent?.easing || 'easeInOut',
                        })
                      }
                      className="px-2.5 py-1 rounded bg-[#3A86FF] hover:bg-[#2B76EE] text-[11px] font-semibold text-white cursor-pointer"
                    >
                      {camKfAtCurrent ? 'Update Cam' : '+ Cam Key'}
                    </button>
                    {camKfAtCurrent && (
                      <button
                        onClick={() => onDeleteCameraKeyframe(timelineFrame)}
                        className="px-2 py-1 rounded bg-[#2D1D20] hover:bg-[#3F252A] text-[11px] text-[#FF8A7A] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-6 gap-2">
                  <CompactNumberControl
                    label="Pan X"
                    value={Math.round(evalCam.x)}
                    min={-600}
                    max={600}
                    step={5}
                    onChange={(v) =>
                      onUpsertCameraKeyframe({
                        frame: timelineFrame,
                        x: v,
                        y: evalCam.y,
                        zoom: evalCam.zoom,
                        rotation: evalCam.rotation,
                        easing: camKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Pan Y"
                    value={Math.round(evalCam.y)}
                    min={-400}
                    max={400}
                    step={5}
                    onChange={(v) =>
                      onUpsertCameraKeyframe({
                        frame: timelineFrame,
                        x: evalCam.x,
                        y: v,
                        zoom: evalCam.zoom,
                        rotation: evalCam.rotation,
                        easing: camKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Zoom%"
                    value={Math.round(evalCam.zoom * 100)}
                    min={40}
                    max={300}
                    step={5}
                    onChange={(v) =>
                      onUpsertCameraKeyframe({
                        frame: timelineFrame,
                        x: evalCam.x,
                        y: evalCam.y,
                        zoom: v / 100,
                        rotation: evalCam.rotation,
                        easing: camKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Tilt°"
                    value={Math.round(evalCam.rotation)}
                    min={-180}
                    max={180}
                    step={2}
                    onChange={(v) =>
                      onUpsertCameraKeyframe({
                        frame: timelineFrame,
                        x: evalCam.x,
                        y: evalCam.y,
                        zoom: evalCam.zoom,
                        rotation: v,
                        easing: camKfAtCurrent?.easing || 'easeInOut',
                      })
                    }
                  />
                  <CompactNumberControl
                    label="Focus Z"
                    value={camera.focusDepth ?? 0}
                    min={-100}
                    max={100}
                    step={5}
                    onChange={(v) => onUpdateCameraSettings({ focusDepth: v })}
                  />
                  <CompactNumberControl
                    label="DOF px"
                    value={camera.dofStrength ?? 0}
                    min={0}
                    max={12}
                    step={1}
                    onChange={(v) => onUpdateCameraSettings({ dofStrength: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#242730]">
                  <div className="flex items-center gap-1">
                    {EASING_OPTIONS.map((ez) => {
                      const active =
                        (camKfAtCurrent?.easing || 'easeInOut') === ez.id;
                      return (
                        <button
                          key={ez.id}
                          onClick={() =>
                            onUpsertCameraKeyframe({
                              frame: timelineFrame,
                              x: evalCam.x,
                              y: evalCam.y,
                              zoom: evalCam.zoom,
                              rotation: evalCam.rotation,
                              easing: ez.id,
                            })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                            active
                              ? 'bg-[#2E3340] text-white'
                              : 'text-[#838B9B] hover:text-white'
                          }`}
                        >
                          {ez.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto">
                    {camera.keyframes.map((k) => (
                      <button
                        key={k.frame}
                        onClick={() => onSelectTimelineFrame(k.frame)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums cursor-pointer ${
                          k.frame === timelineFrame
                            ? 'bg-[#3A86FF] text-white font-semibold'
                            : 'bg-[#23262F] text-[#B8BFCC] hover:text-white'
                        }`}
                      >
                        ◆f{k.frame + 1}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: REUSABLE SYMBOLS (NESTED LOOPS) */}
          {activeTab === 'symbols' && (
            <div className="h-full px-4 py-2.5 grid grid-cols-12 gap-3 overflow-hidden">
              {/* Convert Frames to Symbol */}
              <div className="col-span-4 bg-[#15171C] border border-[#282B34] rounded-lg p-3 flex flex-col justify-between">
                <div className="text-xs font-semibold text-[#EEF0F4]">
                  Convert Frames to Symbol
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={symbolName}
                    onChange={(e) => setSymbolName(e.target.value)}
                    placeholder="Symbol name"
                    className="flex-1 min-w-0 bg-[#1B1D22] border border-[#2F333E] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-[#F05438]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={frames.length}
                    value={symStart}
                    onChange={(e) =>
                      setSymStart(Math.max(1, Math.min(frames.length, Number(e.target.value) || 1)))
                    }
                    title="Start cel frame"
                    className="w-12 bg-[#1B1D22] border border-[#2F333E] rounded px-1.5 py-1 text-xs font-mono tabular-nums text-white"
                  />
                  <span className="text-[11px] text-[#7E8696]">to</span>
                  <input
                    type="number"
                    min={1}
                    max={frames.length}
                    value={symEnd}
                    onChange={(e) =>
                      setSymEnd(Math.max(1, Math.min(frames.length, Number(e.target.value) || 1)))
                    }
                    title="End cel frame"
                    className="w-12 bg-[#1B1D22] border border-[#2F333E] rounded px-1.5 py-1 text-xs font-mono tabular-nums text-white"
                  />
                </div>
                <button
                  onClick={() =>
                    onCreateSymbolFromRange(
                      symbolName.trim() || `Symbol ${symbols.length + 1}`,
                      Math.min(symStart, symEnd) - 1,
                      Math.max(symStart, symEnd) - 1
                    )
                  }
                  className="w-full py-1.5 rounded bg-[#F05438] hover:bg-[#E0462A] text-white text-xs font-semibold cursor-pointer"
                >
                  Save as Reusable Symbol
                </button>
              </div>

              {/* Saved Symbol Library */}
              <div className="col-span-4 bg-[#15171C] border border-[#282B34] rounded-lg p-2.5 flex flex-col overflow-hidden">
                <div className="text-xs font-semibold text-[#EEF0F4] mb-1.5">
                  Symbol Library ({symbols.length})
                </div>
                <div className="flex-1 overflow-y-auto space-y-1.5">
                  {symbols.length === 0 ? (
                    <div className="text-[11px] text-[#7E8696] py-4 text-center">
                      Convert a walk cycle or blink into a Symbol to reuse and loop it anywhere.
                    </div>
                  ) : (
                    symbols.map((sym) => (
                      <div
                        key={sym.id}
                        className="flex items-center gap-2 p-1.5 rounded bg-[#1C1F26] border border-[#2B2F3A]"
                      >
                        <div className="w-12 h-8 rounded bg-white/90 overflow-hidden shrink-0">
                          {sym.preview && (
                            <img
                              src={sym.preview}
                              alt={sym.name}
                              className="w-full h-full object-contain"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[#EEF0F4] truncate">
                            {sym.name}
                          </div>
                          <div className="text-[10px] font-mono text-[#858D9E]">
                            {sym.frames.length}f loop
                          </div>
                        </div>
                        <button
                          onClick={() => onPlaceSymbolInstance(sym.id)}
                          className="px-2 py-1 rounded bg-[#3A86FF] hover:bg-[#2B76EE] text-[11px] font-semibold text-white cursor-pointer shrink-0"
                        >
                          + Place
                        </button>
                        <button
                          onClick={() => onDeleteSymbolDef(sym.id)}
                          title="Delete symbol"
                          className="p-1 text-[#7E8696] hover:text-[#FF8573] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Active Stage Instances (Nested Loops) */}
              <div className="col-span-4 bg-[#15171C] border border-[#282B34] rounded-lg p-2.5 flex flex-col overflow-hidden">
                <div className="text-xs font-semibold text-[#EEF0F4] mb-1.5">
                  On Stage ({symbolInstances.length})
                </div>
                <div className="flex-1 overflow-y-auto space-y-1.5">
                  {symbolInstances.length === 0 ? (
                    <div className="text-[11px] text-[#7E8696] py-4 text-center">
                      Click “+ Place” on any symbol to drop a nested loop onto your scene.
                    </div>
                  ) : (
                    symbolInstances.map((inst) => {
                      const isSel = inst.id === selectedSymbolInstanceId;
                      return (
                        <div
                          key={inst.id}
                          onClick={() => onSelectSymbolInstance(inst.id)}
                          className={`p-1.5 rounded border text-xs space-y-1 cursor-pointer ${
                            isSel
                              ? 'bg-[#252A36] border-[#3A86FF]'
                              : 'bg-[#1C1F26] border-[#2B2F3A]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-medium text-[#EEF0F4] truncate">
                              {inst.name}
                            </span>
                            <div className="flex items-center gap-1">
                              <select
                                value={inst.loopMode}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  onUpdateSymbolInstance(inst.id, {
                                    loopMode: e.target.value as SymbolLoopMode,
                                  })
                                }
                                className="bg-[#141518] border border-[#2F333E] rounded px-1 py-0.5 text-[10px] text-[#D2D7E0]"
                              >
                                <option value="loop">Loop</option>
                                <option value="pingpong">Ping-Pong</option>
                                <option value="once">Play Once</option>
                              </select>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateSymbolInstance(inst.id, {
                                    visible: !inst.visible,
                                  });
                                }}
                                className="p-0.5 text-[#9BA3B4] hover:text-white cursor-pointer"
                              >
                                {inst.visible ? (
                                  <Eye className="w-3 h-3" />
                                ) : (
                                  <EyeOff className="w-3 h-3" />
                                )}
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteSymbolInstance(inst.id);
                                }}
                                className="p-0.5 text-[#9BA3B4] hover:text-[#FF8573] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] font-mono text-[#9BA3B4]">
                            <span>Scale</span>
                            <input
                              type="range"
                              min={20}
                              max={200}
                              value={Math.round(inst.scale * 100)}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                onUpdateSymbolInstance(inst.id, {
                                  scale: Number(e.target.value) / 100,
                                })
                              }
                              className="flex-1 studio-slider"
                            />
                            <span>{Math.round(inst.scale * 100)}%</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AUDIO SCRUBBING WAVEFORM & TIMESTAMP MARKERS */}
          {activeTab === 'audio' && (
            <div className="h-full px-4 py-2.5 flex flex-col gap-2.5 overflow-hidden">
              <div className="flex items-center justify-between gap-3">
                {/* Audio Upload & Volume */}
                <div className="flex items-center gap-2">
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadAudioFile(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    onClick={() => audioInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#252832] hover:bg-[#313542] text-xs font-medium text-[#EEF0F4] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{audioTrack ? 'Replace Audio' : 'Import MP3 / WAV'}</span>
                  </button>

                  {audioTrack && (
                    <>
                      <span className="text-xs text-[#C5CBD6] truncate max-w-[160px]">
                        {audioTrack.name}
                      </span>
                      <button
                        onClick={() =>
                          onUpdateAudioTrack({ muted: !audioTrack.muted })
                        }
                        className="p-1 rounded text-[#A6AEBC] hover:text-white cursor-pointer"
                      >
                        {audioTrack.muted ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#F05438]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(audioTrack.volume * 100)}
                        onChange={(e) =>
                          onUpdateAudioTrack({
                            volume: Number(e.target.value) / 100,
                          })
                        }
                        className="w-20 studio-slider"
                      />
                      <button
                        onClick={onRemoveAudioTrack}
                        title="Remove audio track"
                        className="p-1 rounded text-[#8B93A3] hover:text-[#FF8573] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>

                {/* Add Timestamp Marker Controls */}
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1">
                    {MARKER_COLORS.map((c) => (
                      <button
                        key={c}
                        onClick={() => setMarkerColor(c)}
                        className={`w-3.5 h-3.5 rounded-full cursor-pointer ${
                          markerColor === c ? 'ring-2 ring-white' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <input
                    value={markerLabel}
                    onChange={(e) => setMarkerLabel(e.target.value)}
                    placeholder="Marker cue..."
                    className="w-32 bg-[#141518] border border-[#2F333E] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-[#F05438]"
                  />
                  <button
                    onClick={() =>
                      onAddMarker(markerLabel.trim() || `Cue f${timelineFrame + 1}`, markerColor)
                    }
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#F05438] hover:bg-[#E0462A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Drop Marker (M)</span>
                  </button>
                </div>
              </div>

              {/* Interactive Audio Waveform Scrubber + Markers Bar */}
              <div
                ref={waveformRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrubWaveformAtClientX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (e.buttons !== 1) return;
                  scrubWaveformAtClientX(e.clientX);
                }}
                className="relative flex-1 rounded-lg bg-[#141518] border border-[#2A2D36] overflow-hidden cursor-ew-resize select-none"
              >
                {/* Waveform Bars */}
                {audioTrack && audioTrack.peaks.length > 0 ? (
                  <div className="absolute inset-0 flex items-center gap-[2px] px-2">
                    {audioTrack.peaks.map((pk, idx) => (
                      <div
                        key={idx}
                        className="flex-1 bg-[#2A9D8F]/75 rounded-full"
                        style={{ height: `${Math.max(8, pk * 84)}%` }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-[#6E7687]">
                    Import an MP3/WAV track to visualize the waveform and drag here to scrub audio frame-by-frame
                  </div>
                )}

                {/* Marker Flags along timeline */}
                {markers.map((m) => {
                  const pct =
                    totalExposureFrames > 1
                      ? (m.frame / (totalExposureFrames - 1)) * 100
                      : 0;
                  return (
                    <div
                      key={m.id}
                      style={{ left: `${pct}%` }}
                      className="absolute top-0 bottom-0 flex flex-col items-start z-10 pointer-events-auto"
                    >
                      <div
                        className="w-0.5 h-full opacity-75"
                        style={{ backgroundColor: m.color }}
                      />
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTimelineFrame(m.frame, true);
                        }}
                        className="absolute top-1 left-1 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-white shadow cursor-pointer whitespace-nowrap"
                        style={{ backgroundColor: m.color }}
                      >
                        <span>
                          {m.label} (f{m.frame + 1})
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteMarker(m.id);
                          }}
                          className="opacity-80 hover:opacity-100 ml-0.5 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Live Playhead Scrub Line */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#F05438] z-20"
                  style={{
                    left: `${
                      totalExposureFrames > 1
                        ? (timelineFrame / (totalExposureFrames - 1)) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* TAB: DYNAMIC 2D LIGHTING & AUTO-SHADING ENGINE */}
          {activeTab === 'lighting' && (() => {
            const activeLight =
              lighting.lights.find((l) => l.id === selectedLightId) ||
              lighting.lights[0] ||
              null;
            const evalLight = activeLight
              ? evaluateLightAtFrame(activeLight, timelineFrame)
              : null;
            const lightKfAtCurrent = activeLight?.keyframes?.find(
              (k) => k.frame === timelineFrame
            );

            return (
              <div className="h-full px-4 py-2.5 grid grid-cols-12 gap-3 overflow-y-auto">
                {/* Global Scene Lighting & Auto-Shading Controls */}
                <div className="col-span-4 bg-[#15171C] border border-[#282B34] rounded-lg p-2.5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-[#F4A261]" />
                      <span className="text-xs font-semibold text-[#EEF0F4]">
                        2D Lighting & Rim Shader
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        onUpdateLighting({ enabled: !lighting.enabled })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        lighting.enabled
                          ? 'bg-[#F05438] text-white'
                          : 'bg-[#252832] text-[#8F97A7]'
                      }`}
                    >
                      {lighting.enabled ? 'Active' : 'Off'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <CompactNumberControl
                      label="Ambient%"
                      value={Math.round(lighting.ambientIntensity * 100)}
                      min={10}
                      max={100}
                      step={5}
                      onChange={(v) =>
                        onUpdateLighting({ ambientIntensity: v / 100 })
                      }
                    />
                    <CompactNumberControl
                      label="Rim%"
                      value={Math.round(lighting.rimStrength * 100)}
                      min={0}
                      max={150}
                      step={5}
                      onChange={(v) =>
                        onUpdateLighting({ rimStrength: v / 100 })
                      }
                    />
                    <CompactNumberControl
                      label="Shadow px"
                      value={lighting.shadowLength}
                      min={4}
                      max={60}
                      step={2}
                      onChange={(v) => onUpdateLighting({ shadowLength: v })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#242730]">
                    <div className="flex items-center gap-1">
                      {(['point', 'directional', 'spot'] as LightType[]).map(
                        (lt) => (
                          <button
                            key={lt}
                            onClick={() => onAddLight(lt)}
                            className="px-2 py-0.5 rounded bg-[#23262F] hover:bg-[#303542] text-[10px] font-medium text-[#D5DAE4] cursor-pointer"
                          >
                            + {lt === 'directional' ? 'Sun' : lt === 'spot' ? 'Spot' : 'Point'}
                          </button>
                        )
                      )}
                    </div>
                    <label className="flex items-center gap-1 text-[10px] text-[#9BA3B4]">
                      <span>Mood</span>
                      <input
                        type="color"
                        value={lighting.ambientColor}
                        onChange={(e) =>
                          onUpdateLighting({ ambientColor: e.target.value })
                        }
                        className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {/* Light List & Selected Light Inspector + Keyframes */}
                <div className="col-span-8 bg-[#15171C] border border-[#282B34] rounded-lg p-2.5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      {lighting.lights.map((l) => {
                        const sel = activeLight?.id === l.id;
                        return (
                          <button
                            key={l.id}
                            onClick={() => onSelectLight(l.id)}
                            className={`flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap cursor-pointer border ${
                              sel
                                ? 'bg-[#282C36] border-[#F4A261]/70 text-white'
                                : 'bg-[#1A1D24] border-[#292D38] text-[#9BA3B4] hover:text-white'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: l.color }}
                            />
                            <span>{l.name}</span>
                            {l.keyframes && l.keyframes.length > 0 && (
                              <span className="text-[9px] font-mono text-[#F4A261]">
                                ◆{l.keyframes.length}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {activeLight && evalLight && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() =>
                            onUpsertLightKeyframe(activeLight.id, {
                              frame: timelineFrame,
                              x: Math.round(evalLight.x),
                              y: Math.round(evalLight.y),
                              color: evalLight.color,
                              intensity: Number(evalLight.intensity.toFixed(2)),
                              radius: Math.round(evalLight.radius),
                              angle: Math.round(evalLight.angle),
                              coneAngle: Math.round(evalLight.coneAngle),
                              easing: lightKfAtCurrent?.easing || 'easeInOut',
                            })
                          }
                          className="px-2 py-1 rounded bg-[#F05438] hover:bg-[#E0462A] text-[10px] font-semibold text-white cursor-pointer"
                        >
                          {lightKfAtCurrent ? 'Update Key' : '+ Light Key'}
                        </button>
                        {lightKfAtCurrent && (
                          <button
                            onClick={() =>
                              onDeleteLightKeyframe(activeLight.id, timelineFrame)
                            }
                            className="px-2 py-1 rounded bg-[#2D1D20] text-[10px] text-[#FF8A7A] cursor-pointer"
                          >
                            Del Key
                          </button>
                        )}
                        {lighting.lights.length > 1 && (
                          <button
                            onClick={() => onDeleteLight(activeLight.id)}
                            title="Delete light"
                            className="p-1 rounded text-[#8F97A7] hover:text-[#FF7B66] hover:bg-[#2D1D20] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {activeLight && evalLight ? (
                    <>
                      <div className="grid grid-cols-6 gap-2 items-center">
                        <label className="flex flex-col gap-1">
                          <span className="text-[10px] text-[#8F97A7]">Color</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={evalLight.color}
                              onChange={(e) => {
                                const c = e.target.value;
                                if (activeLight.keyframes?.length) {
                                  onUpsertLightKeyframe(activeLight.id, {
                                    frame: timelineFrame,
                                    x: evalLight.x,
                                    y: evalLight.y,
                                    color: c,
                                    intensity: evalLight.intensity,
                                    radius: evalLight.radius,
                                    angle: evalLight.angle,
                                    coneAngle: evalLight.coneAngle,
                                    easing: lightKfAtCurrent?.easing || 'easeInOut',
                                  });
                                } else {
                                  onUpdateLight(activeLight.id, { color: c });
                                }
                              }}
                              className="w-6 h-5 rounded bg-transparent border-0 cursor-pointer"
                            />
                            <span className="text-[10px] font-mono text-[#C5CBD6]">
                              {evalLight.color}
                            </span>
                          </div>
                        </label>
                        <CompactNumberControl
                          label="Power%"
                          value={Math.round(evalLight.intensity * 100)}
                          min={0}
                          max={200}
                          step={5}
                          onChange={(v) => {
                            if (activeLight.keyframes?.length) {
                              onUpsertLightKeyframe(activeLight.id, {
                                frame: timelineFrame,
                                x: evalLight.x,
                                y: evalLight.y,
                                color: evalLight.color,
                                intensity: v / 100,
                                radius: evalLight.radius,
                                angle: evalLight.angle,
                                coneAngle: evalLight.coneAngle,
                                easing: lightKfAtCurrent?.easing || 'easeInOut',
                              });
                            } else {
                              onUpdateLight(activeLight.id, { intensity: v / 100 });
                            }
                          }}
                        />
                        <CompactNumberControl
                          label="Radius"
                          value={Math.round(evalLight.radius)}
                          min={80}
                          max={1400}
                          step={20}
                          onChange={(v) => {
                            if (activeLight.keyframes?.length) {
                              onUpsertLightKeyframe(activeLight.id, {
                                frame: timelineFrame,
                                x: evalLight.x,
                                y: evalLight.y,
                                color: evalLight.color,
                                intensity: evalLight.intensity,
                                radius: v,
                                angle: evalLight.angle,
                                coneAngle: evalLight.coneAngle,
                                easing: lightKfAtCurrent?.easing || 'easeInOut',
                              });
                            } else {
                              onUpdateLight(activeLight.id, { radius: v });
                            }
                          }}
                        />
                        <CompactNumberControl
                          label="Angle°"
                          value={Math.round(evalLight.angle)}
                          min={0}
                          max={360}
                          step={5}
                          onChange={(v) => {
                            if (activeLight.keyframes?.length) {
                              onUpsertLightKeyframe(activeLight.id, {
                                frame: timelineFrame,
                                x: evalLight.x,
                                y: evalLight.y,
                                color: evalLight.color,
                                intensity: evalLight.intensity,
                                radius: evalLight.radius,
                                angle: v,
                                coneAngle: evalLight.coneAngle,
                                easing: lightKfAtCurrent?.easing || 'easeInOut',
                              });
                            } else {
                              onUpdateLight(activeLight.id, { angle: v });
                            }
                          }}
                        />
                        <CompactNumberControl
                          label={activeLight.type === 'spot' ? 'Cone°' : 'Falloff'}
                          value={
                            activeLight.type === 'spot'
                              ? Math.round(evalLight.coneAngle)
                              : Math.round(activeLight.falloff * 10)
                          }
                          min={activeLight.type === 'spot' ? 15 : 5}
                          max={activeLight.type === 'spot' ? 120 : 30}
                          step={activeLight.type === 'spot' ? 5 : 1}
                          onChange={(v) => {
                            if (activeLight.type === 'spot') {
                              if (activeLight.keyframes?.length) {
                                onUpsertLightKeyframe(activeLight.id, {
                                  frame: timelineFrame,
                                  x: evalLight.x,
                                  y: evalLight.y,
                                  color: evalLight.color,
                                  intensity: evalLight.intensity,
                                  radius: evalLight.radius,
                                  angle: evalLight.angle,
                                  coneAngle: v,
                                  easing: lightKfAtCurrent?.easing || 'easeInOut',
                                });
                              } else {
                                onUpdateLight(activeLight.id, { coneAngle: v });
                              }
                            } else {
                              onUpdateLight(activeLight.id, { falloff: v / 10 });
                            }
                          }}
                        />
                        <div className="flex items-center gap-1 justify-end">
                          <button
                            onClick={() =>
                              onUpdateLight(activeLight.id, {
                                castRimLight: !activeLight.castRimLight,
                              })
                            }
                            className={`px-1.5 py-1 rounded text-[10px] font-medium cursor-pointer ${
                              activeLight.castRimLight
                                ? 'bg-[#352C1F] text-[#F4A261]'
                                : 'bg-[#20232B] text-[#6F7787]'
                            }`}
                          >
                            Rim
                          </button>
                          <button
                            onClick={() =>
                              onUpdateLight(activeLight.id, {
                                castShadow: !activeLight.castShadow,
                              })
                            }
                            className={`px-1.5 py-1 rounded text-[10px] font-medium cursor-pointer ${
                              activeLight.castShadow
                                ? 'bg-[#242C3D] text-[#9CC2FF]'
                                : 'bg-[#20232B] text-[#6F7787]'
                            }`}
                          >
                            Shad
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#242730]">
                        <span className="text-[10px] text-[#7E8696]">
                          Drag light gizmos directly on canvas to reposition shadows & rim highlights
                        </span>
                        <div className="flex items-center gap-1 overflow-x-auto">
                          {(activeLight.keyframes || []).map((k) => (
                            <button
                              key={k.frame}
                              onClick={() => onSelectTimelineFrame(k.frame)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums cursor-pointer ${
                                k.frame === timelineFrame
                                  ? 'bg-[#F4A261] text-[#141518] font-semibold'
                                  : 'bg-[#23262F] text-[#B8BFCC] hover:text-white'
                              }`}
                            >
                              ◆f{k.frame + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#7E8696]">
                      Add a Point, Sun, or Spotlight source to illuminate your 2D layers.
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB: TEXTURE IMPORT & PERSPECTIVE-AWARE SURFACE MAPPING */}
          {activeTab === 'textures' && (() => {
            const currentTex =
              textures.find((t) => t.id === selectedTextureId) || textures[0];

            return (
              <div className="h-full px-4 py-2.5 grid grid-cols-12 gap-3 overflow-y-auto">
                {/* Left: Texture Library + Seamless Custom Import */}
                <div className="col-span-6 bg-[#15171C] border border-[#282B34] rounded-lg p-2.5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#EEF0F4]">
                      Seamless Texture Library
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={textureInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onImportTextureFile(file);
                          e.target.value = '';
                        }}
                      />
                      <button
                        onClick={() => textureInputRef.current?.click()}
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#252832] hover:bg-[#313644] text-[11px] font-medium text-[#EEF0F4] cursor-pointer"
                      >
                        <Upload className="w-3 h-3 text-[#F05438]" />
                        <span>Import Texture</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {textures.map((tex) => {
                      const isSel = currentTex?.id === tex.id;
                      const isBrush = activeTextureId === tex.id;
                      return (
                        <button
                          key={tex.id}
                          onClick={() => setSelectedTextureId(tex.id)}
                          className={`group shrink-0 w-[86px] flex flex-col items-center gap-1 p-1 rounded-md border transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-[#242834] border-[#F05438]'
                              : 'bg-[#191C23] border-[#2A2E39] hover:border-[#3E4454]'
                          }`}
                        >
                          <div className="relative w-full h-11 rounded overflow-hidden">
                            <img
                              src={tex.dataUrl}
                              alt={tex.name}
                              className="w-full h-full object-cover"
                            />
                            {isBrush && (
                              <span className="absolute top-0.5 right-0.5 px-1 rounded bg-[#3A86FF] text-[8px] font-semibold text-white">
                                Brush
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#D5DAE4] truncate max-w-full">
                            {tex.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {currentTex && (
                    <div className="flex items-center gap-2 pt-1 border-t border-[#242730]">
                      <button
                        onClick={() =>
                          onSelectTextureBrush(
                            activeTextureId === currentTex.id
                              ? undefined
                              : currentTex.id
                          )
                        }
                        className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          activeTextureId === currentTex.id
                            ? 'bg-[#3A86FF] text-white'
                            : 'bg-[#252832] hover:bg-[#313644] text-[#EEF0F4]'
                        }`}
                      >
                        <Paintbrush className="w-3 h-3" />
                        <span>
                          {activeTextureId === currentTex.id
                            ? 'Texture Brush Active'
                            : 'Use as Tiling Brush'}
                        </span>
                      </button>
                      <button
                        onClick={() => onFillLayerWithTexture(currentTex.id)}
                        className="px-2.5 py-1 rounded bg-[#252832] hover:bg-[#313644] text-[11px] font-medium text-[#D5DAE4] cursor-pointer"
                      >
                        Tile Fill Active Layer
                      </button>
                    </div>
                  )}
                </div>

                {/* Right: Perspective-Aware Texture Projection */}
                <div className="col-span-6 bg-[#15171C] border border-[#282B34] rounded-lg p-2.5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-[#F05438]" />
                      <span className="text-xs font-semibold text-[#EEF0F4]">
                        Perspective-Aware Surface Projection
                      </span>
                    </div>
                    {perspectiveProjection.active && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={onStampPerspectiveProjection}
                          className="px-2.5 py-1 rounded bg-[#F05438] hover:bg-[#E0462A] text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Stamp to Layer
                        </button>
                        <button
                          onClick={() =>
                            onUpdatePerspectiveProjection({ active: false })
                          }
                          className="px-2 py-1 rounded bg-[#252832] text-[11px] text-[#9BA3B4] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>

                  {currentTex && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-[#8F97A7]">
                        Snap to Grid:
                      </span>
                      {(
                        [
                          { id: 'left-wall', label: 'Left Receding Wall' },
                          { id: 'right-wall', label: 'Right Receding Wall' },
                          { id: 'floor', label: 'Receding Floor' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          onClick={() =>
                            onStartPerspectiveProjection(
                              currentTex.id,
                              preset.id
                            )
                          }
                          className="px-2 py-1 rounded bg-[#23262F] hover:bg-[#303542] text-[11px] font-medium text-[#E4E7EE] cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 items-end">
                    <CompactNumberControl
                      label="Tile X"
                      value={perspectiveProjection.tileX}
                      min={1}
                      max={10}
                      step={1}
                      onChange={(v) =>
                        onUpdatePerspectiveProjection({ tileX: v })
                      }
                    />
                    <CompactNumberControl
                      label="Tile Y"
                      value={perspectiveProjection.tileY}
                      min={1}
                      max={10}
                      step={1}
                      onChange={(v) =>
                        onUpdatePerspectiveProjection({ tileY: v })
                      }
                    />
                    <CompactNumberControl
                      label="Opacity%"
                      value={Math.round(perspectiveProjection.opacity * 100)}
                      min={10}
                      max={100}
                      step={5}
                      onChange={(v) =>
                        onUpdatePerspectiveProjection({ opacity: v / 100 })
                      }
                    />
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] text-[#8F97A7]">Blend</span>
                      <select
                        value={perspectiveProjection.blendMode}
                        onChange={(e) =>
                          onUpdatePerspectiveProjection({
                            blendMode: e.target.value as
                              | 'source-over'
                              | 'multiply'
                              | 'overlay',
                          })
                        }
                        className="bg-[#141518] border border-[#2F333E] rounded px-1.5 py-0.5 text-[11px] text-[#EEF0F4] cursor-pointer"
                      >
                        <option value="source-over">Normal</option>
                        <option value="multiply">Multiply</option>
                        <option value="overlay">Overlay</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB: ENVIRONMENT & ATMOSPHERE GENERATORS */}
          {activeTab === 'atmosphere' && (() => {
            const activeFx =
              atmosphere.find((a) => a.id === selectedAtmoId) || atmosphere[0];
            const labels: Record<string, string> = {
              fog: 'Drifting Fog',
              dust: 'Dust Motes',
              rain: 'Rain & Splashes',
              godrays: 'God Rays',
            };

            return (
              <div className="h-full px-4 py-2.5 grid grid-cols-12 gap-3 overflow-y-auto">
                {/* Left: 4 Built-In Animatable Atmospheric Overlays */}
                <div className="col-span-5 grid grid-cols-2 gap-2">
                  {atmosphere.map((fx) => {
                    const isSel = activeFx?.id === fx.id;
                    return (
                      <div
                        key={fx.id}
                        onClick={() => setSelectedAtmoId(fx.id)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                          isSel
                            ? 'bg-[#222631] border-[#F05438]/75'
                            : 'bg-[#15171C] border-[#282B34] hover:border-[#3A3F4E]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#EEF0F4] truncate">
                            {labels[fx.type] || fx.type}
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-[#8F97A7]">
                            {Math.round(fx.opacity * 100)}% · Wind {fx.windAngle}°
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateAtmosphere(fx.id, { enabled: !fx.enabled });
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                            fx.enabled
                              ? 'bg-[#F05438] text-white'
                              : 'bg-[#252832] text-[#8F97A7]'
                          }`}
                        >
                          {fx.enabled ? 'On' : 'Off'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Right: Selected Atmosphere Parameters */}
                {activeFx && (
                  <div className="col-span-7 bg-[#15171C] border border-[#282B34] rounded-lg p-3 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CloudRain className="w-3.5 h-3.5 text-[#7FB3FF]" />
                        <span className="text-xs font-semibold text-[#EEF0F4]">
                          {labels[activeFx.type] || activeFx.type} Controls
                        </span>
                      </div>
                      <label className="flex items-center gap-1.5 text-[11px] text-[#9BA3B4]">
                        <span>Tint</span>
                        <input
                          type="color"
                          value={activeFx.color}
                          onChange={(e) =>
                            onUpdateAtmosphere(activeFx.id, {
                              color: e.target.value,
                            })
                          }
                          className="w-6 h-5 rounded bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-5 gap-2.5">
                      <CompactNumberControl
                        label="Opacity%"
                        value={Math.round(activeFx.opacity * 100)}
                        min={5}
                        max={100}
                        step={5}
                        onChange={(v) =>
                          onUpdateAtmosphere(activeFx.id, {
                            opacity: v / 100,
                            enabled: true,
                          })
                        }
                      />
                      <CompactNumberControl
                        label="Density%"
                        value={Math.round(activeFx.density * 100)}
                        min={10}
                        max={100}
                        step={5}
                        onChange={(v) =>
                          onUpdateAtmosphere(activeFx.id, {
                            density: v / 100,
                            enabled: true,
                          })
                        }
                      />
                      <CompactNumberControl
                        label="Speed"
                        value={Math.round(activeFx.speed * 10)}
                        min={1}
                        max={40}
                        step={1}
                        onChange={(v) =>
                          onUpdateAtmosphere(activeFx.id, {
                            speed: v / 10,
                            enabled: true,
                          })
                        }
                      />
                      <CompactNumberControl
                        label="Wind°"
                        value={activeFx.windAngle}
                        min={-85}
                        max={85}
                        step={5}
                        onChange={(v) =>
                          onUpdateAtmosphere(activeFx.id, {
                            windAngle: v,
                            enabled: true,
                          })
                        }
                      />
                      <CompactNumberControl
                        label="Scale%"
                        value={Math.round(activeFx.scale * 100)}
                        min={50}
                        max={250}
                        step={10}
                        onChange={(v) =>
                          onUpdateAtmosphere(activeFx.id, {
                            scale: v / 100,
                            enabled: true,
                          })
                        }
                      />
                    </div>

                    <div className="text-[10px] text-[#7E8696]">
                      Animates deterministically with timeline playback & bakes directly into GIF, WebM, and PNG exports.
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </footer>
  );
};

interface CompactNumberControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}

const CompactNumberControl: React.FC<CompactNumberControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
}) => (
  <label className="flex flex-col gap-1">
    <span className="text-[10px] text-[#8F97A7] flex items-center justify-between">
      <span>{label}</span>
      <span className="font-mono tabular-nums text-[#E4E7EE]">{value}</span>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full studio-slider"
    />
  </label>
);
