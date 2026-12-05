import React, { useRef, useState, useEffect } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  SlidersHorizontal,
  RotateCcw,
  Grid,
  Minus,
  Square,
  Circle,
  MoveUpRight,
  FlipHorizontal2,
  FlipVertical2,
  RotateCw,
  Copy,
  Check,
  X,
  Link2,
  Spline,
  LassoSelect,
  Sun,
  Layers as LayersIcon,
  ImagePlus,
  Film,
  Pin,
  FileOutput,
  Droplet,
} from 'lucide-react';
import {
  ANIMATOR_SWATCHES,
  BackdropTexturePreset,
  BlurBrushMode,
  EyeComfortMode,
  EyeComfortSettings,
  LayerMeta,
  LayerRole,
  LinkedSwatch,
  ShapeType,
  TextureAsset,
  ToolId,
  ToolSettings,
} from '../types/animation';
import { getBrushDefinition } from '../utils/brushCatalog';
import { getBrushPreviewDataUrl } from '../utils/brushRenderer';
import { hexToHsv, hsvToHex } from '../utils/canvasUtils';
import { BACKDROP_TEXTURE_PRESETS } from '../utils/backdropTextures';

interface RightPanelProps {
  width?: number;
  activeTool: ToolId;
  toolSettings: ToolSettings;
  onUpdateToolSettings: (patch: Partial<ToolSettings>) => void;
  totalCelFrames: number;
  textures: TextureAsset[];
  activeColor: string;
  activeSwatchId?: string;
  linkedSwatches: LinkedSwatch[];
  recentColors: string[];
  onChangeColor: (hex: string) => void;
  onSelectLinkedSwatch: (swatch: LinkedSwatch) => void;
  onUpdateLinkedSwatchHex: (swatchId: string, hex: string) => void;
  onAddLinkedSwatch: (hex: string) => void;
  backgroundColor: string;
  onChangeBackgroundColor: (hex: string) => void;
  eyeComfort: EyeComfortSettings;
  onUpdateEyeComfort: (patch: Partial<EyeComfortSettings>) => void;
  layers: LayerMeta[];
  activeLayerId: string;
  onSelectLayer: (layerId: string) => void;
  onAddLayer: (role?: LayerRole) => void;
  onImportReferenceImage: (file: File) => void;
  onOpenRotoscopeModal: () => void;
  onDeleteLayer: (layerId: string) => void;
  onToggleLayerVisibility: (layerId: string) => void;
  onToggleLayerLock: (layerId: string) => void;
  onToggleLayerHoldAll: (layerId: string) => void;
  onToggleLayerExcludeExport: (layerId: string) => void;
  onChangeLayerOpacity: (layerId: string, opacity: number) => void;
  onChangeLayerZDepth: (layerId: string, zDepth: number) => void;
  onToggleLayerLighting: (layerId: string) => void;
  onToggleLayerPixelEffect: (layerId: string) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onOpenBrushLibrary: () => void;
  hasActiveSelection: boolean;
  onSelectionAction: (
    action: 'flipH' | 'flipV' | 'rotate90' | 'duplicate' | 'delete' | 'commit'
  ) => void;
}

const PAPER_SWATCHES = ['#FFFFFF', '#FBF7EE', '#F1F5F9', '#1E2128', '#0D0E12'];

const BLUR_MODES: { id: BlurBrushMode; label: string; hint: string }[] = [
  { id: 'gaussian', label: 'Gaussian', hint: 'Smooth optical softening' },
  { id: 'bokeh', label: 'Bokeh', hint: 'Luminous out-of-focus discs' },
  { id: 'chrome', label: 'Chrome', hint: 'Metallic specular sheen' },
  { id: 'motion', label: 'Motion', hint: 'Directional speed streaks' },
  { id: 'smudge', label: 'Smudge', hint: 'Soft finger-blend drag' },
];

export const RightPanel: React.FC<RightPanelProps> = ({
  width = 272,
  activeTool,
  toolSettings,
  onUpdateToolSettings,
  totalCelFrames,
  textures,
  activeColor,
  activeSwatchId,
  linkedSwatches,
  recentColors,
  onChangeColor,
  onSelectLinkedSwatch,
  onUpdateLinkedSwatchHex,
  onAddLinkedSwatch,
  backgroundColor,
  onChangeBackgroundColor,
  eyeComfort,
  onUpdateEyeComfort,
  layers,
  activeLayerId,
  onSelectLayer,
  onAddLayer,
  onImportReferenceImage,
  onOpenRotoscopeModal,
  onDeleteLayer,
  onToggleLayerVisibility,
  onToggleLayerLock,
  onToggleLayerHoldAll,
  onToggleLayerExcludeExport,
  onChangeLayerOpacity,
  onChangeLayerZDepth,
  onToggleLayerLighting,
  onToggleLayerPixelEffect,
  onMoveLayer,
  onRenameLayer,
  onOpenBrushLibrary,
  hasActiveSelection,
  onSelectionAction,
}) => {
  const [hsv, setHsv] = useState(() => hexToHsv(activeColor));
  const [hexInput, setHexInput] = useState(activeColor);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [layerNameDraft, setLayerNameDraft] = useState('');
  const [showBrushSettings, setShowBrushSettings] = useState(false);
  const svBoxRef = useRef<HTMLDivElement>(null);
  const refImageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHexInput(activeColor);
    const parsed = hexToHsv(activeColor);
    setHsv((prev) => ({
      h: parsed.s === 0 ? prev.h : parsed.h,
      s: parsed.s,
      v: parsed.v,
    }));
  }, [activeColor]);

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const rect = svBoxRef.current?.getBoundingClientRect();
    if (!rect) return;
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const next = { h: hsv.h, s, v };
    setHsv(next);
    const nextHex = hsvToHex(next.h, next.s, next.v);
    if (activeSwatchId) {
      onUpdateLinkedSwatchHex(activeSwatchId, nextHex);
    } else {
      onChangeColor(nextHex);
    }
  };

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateSvFromPointer(e.clientX, e.clientY);
  };

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const displayLayers = [...layers].reverse();
  const activeLinkedSwatch = linkedSwatches.find((s) => s.id === activeSwatchId);

  return (
    <aside
      style={{ width }}
      className="shrink-0 bg-[#1B1D22] border-l border-[#2A2D36] flex flex-col overflow-hidden z-20"
    >
      <div className="flex-1 overflow-y-auto divide-y divide-[#2A2D36]">
        {/* Section 1: Contextual Tool Properties */}
        <section className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#EEF0F4]">
              {activeTool === 'brush' && 'Brush Options'}
              {activeTool === 'eraser' && 'Eraser Settings'}
              {activeTool === 'blur' && 'Blur & FX Brush'}
              {activeTool === 'bucket' && 'Fill Bucket'}
              {activeTool === 'shape' && 'Shape Tool'}
              {activeTool === 'select' && 'Select & Vector Edit'}
              {activeTool === 'eyedropper' && 'Eyedropper'}
              {activeTool === 'text' && 'Text Tool'}
              {activeTool === 'pan' && 'Pan Canvas'}
            </h2>
            {activeTool === 'brush' && (
              <button
                onClick={() => setShowBrushSettings((v) => !v)}
                className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  showBrushSettings
                    ? 'bg-[#F05438]/18 text-[#FF8770]'
                    : 'text-[#9BA3B4] hover:text-white hover:bg-[#252832]'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Settings</span>
              </button>
            )}
          </div>

          {activeTool === 'brush' &&
            (() => {
              const activeDef = getBrushDefinition(toolSettings.brushPreset);
              const previewUrl = getBrushPreviewDataUrl(toolSettings.brushPreset);
              return (
                <>
                  {/* Clickable Brush Stroke Card */}
                  <button
                    onClick={onOpenBrushLibrary}
                    title="Click to browse all 40 FlipaClip brushes"
                    className="w-full rounded-lg bg-[#141518] border border-[#2C303A] hover:border-[#F05438] p-2.5 text-left transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-[#F1F3F7] truncate">
                        {activeDef.name}
                      </span>
                      <span className="flex items-center gap-0.5 text-[11px] text-[#9BA3B4] group-hover:text-white shrink-0">
                        <span>All 40</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <div className="h-8 w-full rounded bg-[#1B1D22] border border-[#252831] flex items-center justify-center overflow-hidden">
                      {previewUrl && (
                        <img
                          src={previewUrl}
                          alt={activeDef.name}
                          draggable={false}
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                  </button>

                  {/* Vector Mode Toggle (enables Post-Draw Node Editing + Live Linked Swatches) */}
                  <button
                    onClick={() =>
                      onUpdateToolSettings({
                        vectorStrokeMode: !toolSettings.vectorStrokeMode,
                      })
                    }
                    title="Save strokes as editable vector paths linked to dynamic swatches"
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#16181D] border border-[#262932] hover:border-[#363B48] text-xs transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 text-[#A9B1C0]">
                      <Spline className="w-3.5 h-3.5" />
                      <span>Vector Strokes</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        toolSettings.vectorStrokeMode
                          ? 'text-[#3A86FF]'
                          : 'text-[#6F7787]'
                      }`}
                    >
                      {toolSettings.vectorStrokeMode ? 'On' : 'Raster'}
                    </span>
                  </button>

                  {/* Stroke Correction / Auto-Smooth Toggle */}
                  <button
                    onClick={() =>
                      onUpdateToolSettings({
                        strokeCorrection: !toolSettings.strokeCorrection,
                      })
                    }
                    title="When Off, disables live stabilizer lag and post-stroke path smoothing for exact 1:1 raw strokes"
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#16181D] border border-[#262932] hover:border-[#363B48] text-xs transition-colors cursor-pointer"
                  >
                    <span className="text-[#A9B1C0]">Stroke Correction</span>
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        toolSettings.strokeCorrection
                          ? 'text-[#F05438]'
                          : 'text-[#6F7787]'
                      }`}
                    >
                      {toolSettings.strokeCorrection ? 'On · Smooth' : 'Off · Raw'}
                    </span>
                  </button>

                  <SliderRow
                    label="Size"
                    valueDisplay={`${toolSettings.brushSize}px`}
                    min={1}
                    max={80}
                    step={1}
                    value={toolSettings.brushSize}
                    onChange={(v) => onUpdateToolSettings({ brushSize: v })}
                  />

                  <SliderRow
                    label="Opacity"
                    valueDisplay={`${Math.round(toolSettings.brushOpacity * 100)}%`}
                    min={5}
                    max={100}
                    step={5}
                    value={Math.round(toolSettings.brushOpacity * 100)}
                    onChange={(v) =>
                      onUpdateToolSettings({ brushOpacity: v / 100 })
                    }
                  />

                  {showBrushSettings && (
                    <div className="pt-2.5 mt-1 border-t border-[#262932] space-y-3">
                      <SliderRow
                        label="Hardness"
                        valueDisplay={`${Math.round(toolSettings.brushHardness * 100)}%`}
                        min={10}
                        max={100}
                        step={5}
                        value={Math.round(toolSettings.brushHardness * 100)}
                        onChange={(v) =>
                          onUpdateToolSettings({ brushHardness: v / 100 })
                        }
                      />
                      <SliderRow
                        label="Spacing"
                        valueDisplay={`${Math.round(toolSettings.brushSpacing * 100)}%`}
                        min={8}
                        max={200}
                        step={4}
                        value={Math.round(toolSettings.brushSpacing * 100)}
                        onChange={(v) =>
                          onUpdateToolSettings({ brushSpacing: v / 100 })
                        }
                      />
                      <SliderRow
                        label="Scatter / Jitter"
                        valueDisplay={`${Math.round(toolSettings.brushJitter * 100)}%`}
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round(toolSettings.brushJitter * 100)}
                        onChange={(v) =>
                          onUpdateToolSettings({ brushJitter: v / 100 })
                        }
                      />
                      <SliderRow
                        label="Stabilizer"
                        valueDisplay={
                          toolSettings.strokeCorrection
                            ? `${Math.round(toolSettings.brushSmoothing * 100)}%`
                            : 'Off'
                        }
                        min={0}
                        max={90}
                        step={5}
                        value={
                          toolSettings.strokeCorrection
                            ? Math.round(toolSettings.brushSmoothing * 100)
                            : 0
                        }
                        onChange={(v) =>
                          onUpdateToolSettings({
                            brushSmoothing: v / 100,
                            strokeCorrection: v > 0,
                          })
                        }
                      />
                      <button
                        onClick={() =>
                          onUpdateToolSettings({
                            brushSize: activeDef.defaultSize,
                            brushOpacity: activeDef.defaultOpacity,
                            brushHardness: activeDef.defaultHardness,
                            brushSpacing: activeDef.defaultSpacing,
                            brushJitter: activeDef.defaultJitter,
                            brushSmoothing: 0.35,
                            strokeCorrection: false,
                          })
                        }
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#23262E] hover:bg-[#2C303A] text-[11px] font-medium text-[#C5CBD6] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset {activeDef.name} Defaults</span>
                      </button>
                    </div>
                  )}

                  {/* Active Seamless Texture Brush Indicator */}
                  {toolSettings.activeTextureId && (() => {
                    const activeTex = textures.find(
                      (t) => t.id === toolSettings.activeTextureId
                    );
                    if (!activeTex) return null;
                    return (
                      <div className="p-2 rounded-md bg-[#141518] border border-[#3A86FF]/45 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={activeTex.dataUrl}
                              alt={activeTex.name}
                              className="w-6 h-6 rounded object-cover border border-[#353945] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-[#EEF0F4] truncate">
                                Texture: {activeTex.name}
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() =>
                              onUpdateToolSettings({ activeTextureId: undefined })
                            }
                            title="Return to solid color brush"
                            className="text-[11px] text-[#9BA3B4] hover:text-white px-1.5 py-0.5 rounded bg-[#23262E] cursor-pointer shrink-0"
                          >
                            Clear
                          </button>
                        </div>
                        <SliderRow
                          label="Tile Scale"
                          valueDisplay={`${Math.round(toolSettings.textureScale * 100)}%`}
                          min={25}
                          max={250}
                          step={5}
                          value={Math.round(toolSettings.textureScale * 100)}
                          onChange={(v) =>
                            onUpdateToolSettings({ textureScale: v / 100 })
                          }
                        />
                      </div>
                    );
                  })()}
                </>
              );
            })()}

          {activeTool === 'eraser' && (
            <>
              <SliderRow
                label="Size"
                valueDisplay={`${toolSettings.eraserSize}px`}
                min={4}
                max={120}
                step={1}
                value={toolSettings.eraserSize}
                onChange={(v) => onUpdateToolSettings({ eraserSize: v })}
              />
              <SliderRow
                label="Hardness"
                valueDisplay={`${Math.round(toolSettings.eraserHardness * 100)}%`}
                min={20}
                max={100}
                step={5}
                value={Math.round(toolSettings.eraserHardness * 100)}
                onChange={(v) =>
                  onUpdateToolSettings({ eraserHardness: v / 100 })
                }
              />
              <p className="text-[11px] text-[#838B9B] leading-snug">
                Works seamlessly on both raster paint and vector brush strokes.
              </p>
            </>
          )}

          {activeTool === 'blur' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#141518] border border-[#262932]">
                {BLUR_MODES.map((m) => {
                  const active = toolSettings.blurMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => onUpdateToolSettings({ blurMode: m.id })}
                      title={m.hint}
                      className={`py-1.5 px-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F05438] text-white'
                          : 'text-[#8F97A7] hover:text-white hover:bg-[#23262F]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#8E96A8]">
                <Droplet className="w-3 h-3 text-[#7FB3FF] shrink-0" />
                <span>
                  {BLUR_MODES.find((m) => m.id === toolSettings.blurMode)?.hint}
                </span>
              </div>
              <SliderRow
                label="Brush Size"
                valueDisplay={`${toolSettings.blurSize}px`}
                min={10}
                max={140}
                step={2}
                value={toolSettings.blurSize}
                onChange={(v) => onUpdateToolSettings({ blurSize: v })}
              />
              <SliderRow
                label="Effect Strength"
                valueDisplay={`${Math.round(toolSettings.blurStrength * 100)}%`}
                min={10}
                max={100}
                step={5}
                value={Math.round(toolSettings.blurStrength * 100)}
                onChange={(v) =>
                  onUpdateToolSettings({ blurStrength: v / 100 })
                }
              />
            </div>
          )}

          {activeTool === 'bucket' && (
            <div className="space-y-3">
              <SliderRow
                label="Tolerance"
                valueDisplay={`${toolSettings.bucketTolerance}`}
                min={0}
                max={100}
                step={2}
                value={toolSettings.bucketTolerance}
                onChange={(v) => onUpdateToolSettings({ bucketTolerance: v })}
              />
              <SliderRow
                label="Opacity"
                valueDisplay={`${Math.round(toolSettings.brushOpacity * 100)}%`}
                min={10}
                max={100}
                step={5}
                value={Math.round(toolSettings.brushOpacity * 100)}
                onChange={(v) =>
                  onUpdateToolSettings({ brushOpacity: v / 100 })
                }
              />

              {/* Reference All Layers Toggle */}
              <button
                onClick={() =>
                  onUpdateToolSettings({
                    bucketUseAllLayers: !toolSettings.bucketUseAllLayers,
                  })
                }
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#16181D] border border-[#262932] hover:border-[#363B48] text-xs cursor-pointer"
              >
                <span className="text-[#A9B1C0]">Sample All Layers</span>
                <span
                  className={`font-mono text-[11px] font-medium ${
                    toolSettings.bucketUseAllLayers
                      ? 'text-[#F05438]'
                      : 'text-[#6F7787]'
                  }`}
                >
                  {toolSettings.bucketUseAllLayers ? 'On' : 'Off'}
                </span>
              </button>

              {/* Multi-Frame Auto-Fill */}
              <div className="p-2.5 rounded-lg bg-[#141518] border border-[#262932] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#E4E7EE]">
                    Multi-Frame Auto-Fill
                  </span>
                  <button
                    onClick={() =>
                      onUpdateToolSettings({
                        bucketMultiFrame: !toolSettings.bucketMultiFrame,
                        bucketRangeStart: 1,
                        bucketRangeEnd: totalCelFrames,
                      })
                    }
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                      toolSettings.bucketMultiFrame
                        ? 'bg-[#F05438] text-white'
                        : 'bg-[#252832] text-[#9BA3B4]'
                    }`}
                  >
                    {toolSettings.bucketMultiFrame ? 'On' : 'Off'}
                  </button>
                </div>

                {toolSettings.bucketMultiFrame && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <label className="flex-1 text-[11px] text-[#8D95A5]">
                        From
                        <input
                          type="number"
                          min={1}
                          max={totalCelFrames}
                          value={toolSettings.bucketRangeStart}
                          onChange={(e) =>
                            onUpdateToolSettings({
                              bucketRangeStart: Math.max(
                                1,
                                Math.min(totalCelFrames, Number(e.target.value) || 1)
                              ),
                            })
                          }
                          className="mt-1 w-full bg-[#1B1D22] border border-[#2F333E] rounded px-2 py-1 text-xs font-mono tabular-nums text-white"
                        />
                      </label>
                      <label className="flex-1 text-[11px] text-[#8D95A5]">
                        To
                        <input
                          type="number"
                          min={1}
                          max={totalCelFrames}
                          value={Math.min(toolSettings.bucketRangeEnd, totalCelFrames)}
                          onChange={(e) =>
                            onUpdateToolSettings({
                              bucketRangeEnd: Math.max(
                                1,
                                Math.min(totalCelFrames, Number(e.target.value) || 1)
                              ),
                            })
                          }
                          className="mt-1 w-full bg-[#1B1D22] border border-[#2F333E] rounded px-2 py-1 text-xs font-mono tabular-nums text-white"
                        />
                      </label>
                      <button
                        onClick={() =>
                          onUpdateToolSettings({
                            bucketRangeStart: 1,
                            bucketRangeEnd: totalCelFrames,
                          })
                        }
                        className="mt-4 px-2 py-1 rounded bg-[#252832] hover:bg-[#323643] text-[11px] text-[#D2D7E0] cursor-pointer"
                      >
                        All
                      </button>
                    </div>
                    <p className="text-[11px] text-[#7E8696] leading-snug">
                      Click once on canvas to pour color at the same X/Y across frames{' '}
                      {toolSettings.bucketRangeStart}–
                      {Math.min(toolSettings.bucketRangeEnd, totalCelFrames)}.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTool === 'shape' && (
            <>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#141518] border border-[#262932]">
                {(
                  [
                    { id: 'line', label: 'Line', icon: Minus },
                    { id: 'arrow', label: 'Arrow', icon: MoveUpRight },
                    { id: 'rect', label: 'Box', icon: Square },
                    { id: 'ellipse', label: 'Oval', icon: Circle },
                  ] as {
                    id: ShapeType;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }[]
                ).map((s) => {
                  const Icon = s.icon;
                  const active = toolSettings.shapeType === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => onUpdateToolSettings({ shapeType: s.id })}
                      title={s.label}
                      className={`py-1.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#282C36] text-white'
                          : 'text-[#8F97A7] hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>

              {(toolSettings.shapeType === 'rect' ||
                toolSettings.shapeType === 'ellipse') && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#141518] border border-[#262932]">
                  <button
                    onClick={() => onUpdateToolSettings({ shapeFilled: false })}
                    className={`py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      !toolSettings.shapeFilled
                        ? 'bg-[#282C36] text-white'
                        : 'text-[#8F97A7] hover:text-white'
                    }`}
                  >
                    Outline
                  </button>
                  <button
                    onClick={() => onUpdateToolSettings({ shapeFilled: true })}
                    className={`py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      toolSettings.shapeFilled
                        ? 'bg-[#282C36] text-white'
                        : 'text-[#8F97A7] hover:text-white'
                    }`}
                  >
                    Solid Fill
                  </button>
                </div>
              )}

              <SliderRow
                label="Stroke Width"
                valueDisplay={`${toolSettings.shapeStrokeWidth}px`}
                min={1}
                max={40}
                step={1}
                value={toolSettings.shapeStrokeWidth}
                onChange={(v) => onUpdateToolSettings({ shapeStrokeWidth: v })}
              />
              <p className="text-[11px] text-[#838B9B]">
                Hold Shift while dragging to lock squares, circles, or 45° angles.
              </p>
            </>
          )}

          {activeTool === 'select' && (
            <div className="space-y-3">
              {/* Switch between Lasso Pixel Transform and Vector Control Point Editing */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#141518] border border-[#262932]">
                <button
                  onClick={() => onUpdateToolSettings({ selectMode: 'lasso' })}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                    toolSettings.selectMode === 'lasso'
                      ? 'bg-[#282C36] text-white'
                      : 'text-[#8F97A7] hover:text-white'
                  }`}
                >
                  <LassoSelect className="w-3.5 h-3.5" />
                  <span>Lasso</span>
                </button>
                <button
                  onClick={() => onUpdateToolSettings({ selectMode: 'nodes' })}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                    toolSettings.selectMode === 'nodes'
                      ? 'bg-[#3A86FF] text-white'
                      : 'text-[#8F97A7] hover:text-white'
                  }`}
                >
                  <Spline className="w-3.5 h-3.5" />
                  <span>Edit Points</span>
                </button>
              </div>

              {toolSettings.selectMode === 'nodes' ? (
                <p className="text-xs text-[#8D95A5] leading-relaxed">
                  Click any vector stroke on the active layer to reveal its control points. Drag points to reshape or press Delete to remove the stroke.
                </p>
              ) : hasActiveSelection ? (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => onSelectionAction('flipH')}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#252832] hover:bg-[#2F3340] text-xs font-medium text-[#E4E7EE] transition-colors cursor-pointer"
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Flip H</span>
                    </button>
                    <button
                      onClick={() => onSelectionAction('flipV')}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#252832] hover:bg-[#2F3340] text-xs font-medium text-[#E4E7EE] transition-colors cursor-pointer"
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span>Flip V</span>
                    </button>
                    <button
                      onClick={() => onSelectionAction('rotate90')}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#252832] hover:bg-[#2F3340] text-xs font-medium text-[#E4E7EE] transition-colors cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Rotate 90°</span>
                    </button>
                    <button
                      onClick={() => onSelectionAction('duplicate')}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#252832] hover:bg-[#2F3340] text-xs font-medium text-[#E4E7EE] transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Stamp Copy</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => onSelectionAction('commit')}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#F05438] hover:bg-[#E0462A] text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Place</span>
                    </button>
                    <button
                      onClick={() => onSelectionAction('delete')}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#2A1E20] hover:bg-[#3A2528] text-xs font-medium text-[#FF8A7A] transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-[#8D95A5] leading-relaxed">
                  Drag around raster artwork to lift, scale, or flip it—or drag placed Symbol instances directly on the stage.
                </p>
              )}
            </div>
          )}

          {activeTool === 'text' && (
            <>
              <SliderRow
                label="Font Size"
                valueDisplay={`${toolSettings.textSize}px`}
                min={14}
                max={140}
                step={2}
                value={toolSettings.textSize}
                onChange={(v) => onUpdateToolSettings({ textSize: v })}
              />
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#141518] border border-[#262932]">
                <button
                  onClick={() => onUpdateToolSettings({ textBold: false })}
                  className={`py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    !toolSettings.textBold
                      ? 'bg-[#282C36] text-white'
                      : 'text-[#8F97A7] hover:text-white'
                  }`}
                >
                  Regular
                </button>
                <button
                  onClick={() => onUpdateToolSettings({ textBold: true })}
                  className={`py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    toolSettings.textBold
                      ? 'bg-[#282C36] text-white'
                      : 'text-[#8F97A7] hover:text-white'
                  }`}
                >
                  Bold
                </button>
              </div>
              <p className="text-[11px] text-[#838B9B]">
                Click anywhere on the canvas to type, then press Enter to stamp.
              </p>
            </>
          )}

          {activeTool === 'eyedropper' && (
            <p className="text-xs text-[#8D95A5] leading-relaxed">
              Click any pixel on the canvas to sample its exact color and jump right back to your brush.
            </p>
          )}

          {activeTool === 'pan' && (
            <p className="text-xs text-[#8D95A5] leading-relaxed">
              Drag to move around the paper. Hold Spacebar with any tool active to pan temporarily.
            </p>
          )}
        </section>

        {/* Section 2: Linked Color Swatches & Color Picker */}
        <section className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#EEF0F4]">
              {activeLinkedSwatch ? `Linked: ${activeLinkedSwatch.name}` : 'Color'}
            </h2>
            <div className="flex items-center gap-1.5">
              <div
                className="w-4 h-4 rounded border border-[#3C414E]"
                style={{ backgroundColor: activeColor }}
              />
              <input
                type="text"
                value={hexInput}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setHexInput(val);
                  if (/^#[0-9A-F]{6}$/.test(val)) {
                    if (activeSwatchId) {
                      onUpdateLinkedSwatchHex(activeSwatchId, val);
                    } else {
                      onChangeColor(val);
                    }
                  }
                }}
                onBlur={() => setHexInput(activeColor)}
                aria-label="Hex color code"
                className="w-[72px] bg-[#141518] border border-[#2C303A] rounded px-1.5 py-0.5 text-[11px] font-mono text-[#D6DBE5] uppercase focus:outline-none focus:border-[#F05438]"
              />
            </div>
          </div>

          {/* Linked Swatches Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[11px] text-[#9BA3B4]">
                <Link2 className="w-3 h-3 text-[#3A86FF]" />
                <span>Linked Swatches</span>
              </span>
              <button
                onClick={() => onAddLinkedSwatch(activeColor)}
                title="Save current color as a new Linked Swatch"
                className="text-[11px] text-[#9BA3B4] hover:text-white cursor-pointer"
              >
                + Add
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {linkedSwatches.map((sw) => {
                const isSelected = sw.id === activeSwatchId;
                return (
                  <button
                    key={sw.id}
                    onClick={() => onSelectLinkedSwatch(sw)}
                    title={`${sw.name} (${sw.hex}) — editing updates all linked strokes across every frame`}
                    className={`relative w-6 h-6 rounded-md border transition-transform hover:scale-105 cursor-pointer ${
                      isSelected
                        ? 'border-white ring-2 ring-[#3A86FF]'
                        : 'border-[#383D4B]'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  >
                    <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#3A86FF] border border-[#1B1D22]" />
                  </button>
                );
              })}
            </div>
            {activeLinkedSwatch && (
              <p className="text-[10px] text-[#7FB3FF]">
                Adjusting color below live-updates all frames linked to “{activeLinkedSwatch.name}”.
              </p>
            )}
          </div>

          {/* Saturation / Value Picker */}
          <div
            ref={svBoxRef}
            onPointerDown={handleSvPointerDown}
            onPointerMove={handleSvPointerMove}
            className="relative h-24 w-full rounded-md overflow-hidden cursor-crosshair border border-[#2F333E] touch-none"
            style={{
              backgroundColor: hsvToHex(hsv.h, 1, 1),
              backgroundImage:
                'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)',
            }}
          >
            <div
              className="pointer-events-none absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)]"
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
              }}
            />
          </div>

          {/* Hue Slider */}
          <input
            type="range"
            min={0}
            max={359}
            value={Math.round(hsv.h)}
            onChange={(e) => {
              const nextH = Number(e.target.value);
              setHsv((prev) => ({ ...prev, h: nextH }));
              const nextHex = hsvToHex(nextH, hsv.s || 0.85, hsv.v || 0.85);
              if (activeSwatchId) {
                onUpdateLinkedSwatchHex(activeSwatchId, nextHex);
              } else {
                onChangeColor(nextHex);
              }
            }}
            aria-label="Hue"
            className="w-full h-2.5 rounded-full appearance-none cursor-pointer"
            style={{
              background:
                'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
          />

          {/* Standard Swatches (unbinds linked swatch so you can pick freely) */}
          <div className="grid grid-cols-6 gap-1.5">
            {ANIMATOR_SWATCHES.map((swatch) => {
              const selected =
                !activeSwatchId &&
                activeColor.toUpperCase() === swatch.toUpperCase();
              return (
                <button
                  key={swatch}
                  onClick={() => onChangeColor(swatch)}
                  title={swatch}
                  className={`h-5 rounded border transition-transform hover:scale-105 cursor-pointer ${
                    selected
                      ? 'border-white ring-1 ring-[#F05438]'
                      : 'border-[#313542]'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              );
            })}
          </div>

          {/* Recent Colors */}
          {recentColors.length > 0 && (
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-[#7E8696] mr-1">Recent</span>
              {recentColors.slice(0, 6).map((c) => (
                <button
                  key={c}
                  onClick={() => onChangeColor(c)}
                  title={c}
                  className="w-4 h-4 rounded-sm border border-[#323642] cursor-pointer"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}

          {/* Eye-Comfort Canvas & Background Texture Quick Controls */}
          <div className="pt-2.5 border-t border-[#252831] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#C5CBD6]">
                Eye-Comfort Backdrop
              </span>
              <div className="flex items-center gap-1">
                {PAPER_SWATCHES.map((bg) => (
                  <button
                    key={bg}
                    onClick={() => onChangeBackgroundColor(bg)}
                    title={`Export Paper: ${bg}`}
                    className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                      backgroundColor.toUpperCase() === bg
                        ? 'border-[#F05438] scale-110'
                        : 'border-[#3C414E]'
                    }`}
                    style={{ backgroundColor: bg }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'slate', label: 'Slate' },
                  { id: 'taupe', label: 'Taupe' },
                  { id: 'dark-auto-invert', label: 'Dark Ink' },
                  { id: 'paper', label: 'Paper' },
                ] as { id: EyeComfortMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => onUpdateEyeComfort({ mode: m.id })}
                  className={`py-1 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                    eyeComfort.mode === m.id
                      ? 'bg-[#2C313E] text-white border border-[#F05438]/70'
                      : 'bg-[#141518] text-[#8E96A8] border border-[#262932] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Background Texture Selector + Disable Toggle */}
            <div className="flex items-center gap-1.5">
              <select
                value={eyeComfort.textureEnabled ? eyeComfort.texturePreset : 'none'}
                onChange={(e) => {
                  const val = e.target.value as BackdropTexturePreset;
                  if (val === 'none') {
                    onUpdateEyeComfort({ textureEnabled: false, texturePreset: 'none' });
                  } else {
                    onUpdateEyeComfort({ textureEnabled: true, texturePreset: val });
                  }
                }}
                aria-label="Canvas background texture"
                className="flex-1 min-w-0 bg-[#141518] border border-[#2B2F3A] rounded px-2 py-1 text-[11px] text-[#D2D7E0] focus:outline-none focus:border-[#F05438] cursor-pointer"
              >
                {BACKDROP_TEXTURE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    Tex: {p.label}
                  </option>
                ))}
              </select>
              <button
                onClick={() =>
                  onUpdateEyeComfort({
                    textureEnabled: !eyeComfort.textureEnabled,
                    texturePreset:
                      !eyeComfort.textureEnabled && eyeComfort.texturePreset === 'none'
                        ? 'cold-press'
                        : eyeComfort.texturePreset,
                  })
                }
                title="Toggle background surface texture on or off"
                className={`px-2 py-1 rounded text-[10px] font-semibold shrink-0 cursor-pointer ${
                  eyeComfort.textureEnabled && eyeComfort.texturePreset !== 'none'
                    ? 'bg-[#2A9D8F]/25 text-[#7CE5D7] border border-[#2A9D8F]/40'
                    : 'bg-[#23262E] text-[#8B93A3] hover:text-white'
                }`}
              >
                {eyeComfort.textureEnabled && eyeComfort.texturePreset !== 'none'
                  ? 'On'
                  : 'Off'}
              </button>
            </div>
          </div>
        </section>

        {/* Section 3: Layers Stack (Up to 12 Layers + Roles + Reference Import) */}
        <section className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#EEF0F4]">
              Layers
              <span className="ml-1.5 font-mono text-[11px] font-normal text-[#7E8696] tabular-nums">
                {layers.length}/12
              </span>
            </h2>
            <button
              onClick={() => onAddLayer('paint')}
              disabled={layers.length >= 12}
              title="Add New Layer (max 12)"
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#252832] hover:bg-[#2F3340] disabled:opacity-35 disabled:pointer-events-none text-[11px] font-medium text-[#E4E7EE] transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>

          {/* Quick Layer Role Presets */}
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { role: 'background', label: '+ BG' },
                { role: 'sketch', label: '+ Sketch' },
                { role: 'paint', label: '+ Paint' },
                { role: 'fx', label: '+ FX' },
              ] as { role: LayerRole; label: string }[]
            ).map((preset) => (
              <button
                key={preset.role}
                disabled={layers.length >= 12}
                onClick={() => onAddLayer(preset.role)}
                className="py-1 rounded bg-[#141518] border border-[#272B35] hover:border-[#424756] hover:text-white disabled:opacity-30 text-[10px] font-medium text-[#9BA3B4] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Import Reference Image & Video Rotoscope Buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            <input
              ref={refImageInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportReferenceImage(file);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              disabled={layers.length >= 12}
              onClick={() => refImageInputRef.current?.click()}
              title="Import a reference image onto a locked, semi-transparent layer"
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#16181D] border border-[#2B303C] hover:border-[#F05438]/70 hover:text-white disabled:opacity-35 text-[11px] font-medium text-[#C5CBD6] transition-colors cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#7FB3FF]" />
              <span>Ref Image</span>
            </button>
            <button
              disabled={layers.length >= 12}
              onClick={onOpenRotoscopeModal}
              title="Import a video clip as frame-by-frame reference for rotoscoping"
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#16181D] border border-[#2B303C] hover:border-[#F05438]/70 hover:text-white disabled:opacity-35 text-[11px] font-medium text-[#C5CBD6] transition-colors cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-[#F4A261]" />
              <span>Rotoscope</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {displayLayers.map((layer) => {
              const isSelected = layer.id === activeLayerId;
              const actualIndex = layers.findIndex((l) => l.id === layer.id);
              const isTop = actualIndex === layers.length - 1;
              const isBottom = actualIndex === 0;
              const kfCount = layer.keyframes?.length || 0;

              return (
                <div
                  key={layer.id}
                  onClick={() => onSelectLayer(layer.id)}
                  className={`group flex items-center gap-1.5 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#262A34] border-[#F05438]/70 text-white'
                      : 'bg-[#16181D] border-[#262932] text-[#A9B1C0] hover:border-[#353945]'
                  }`}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerVisibility(layer.id);
                    }}
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                    className={`p-1 rounded hover:bg-[#323643] cursor-pointer ${
                      layer.visible ? 'text-[#C8CED9]' : 'text-[#555B6A]'
                    }`}
                  >
                    {layer.visible ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {editingLayerId === layer.id ? (
                    <input
                      autoFocus
                      value={layerNameDraft}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setLayerNameDraft(e.target.value)}
                      onBlur={() => {
                        if (layerNameDraft.trim()) {
                          onRenameLayer(layer.id, layerNameDraft.trim());
                        }
                        setEditingLayerId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (layerNameDraft.trim()) {
                            onRenameLayer(layer.id, layerNameDraft.trim());
                          }
                          setEditingLayerId(null);
                        }
                      }}
                      className="flex-1 min-w-0 bg-[#141518] border border-[#F05438] rounded px-1.5 py-0.5 text-xs text-white outline-none"
                    />
                  ) : (
                    <span
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingLayerId(layer.id);
                        setLayerNameDraft(layer.name);
                      }}
                      title="Double-click to rename"
                      className="flex-1 min-w-0 text-xs font-medium truncate"
                    >
                      {layer.name}
                      {layer.role === 'reference' && (
                        <span className="ml-1 text-[9px] uppercase tracking-wide text-[#9CC2FF]">
                          ref
                        </span>
                      )}
                      {layer.holdAcrossFrames && (
                        <span className="ml-1 text-[9px] text-[#7CE5D7]">
                          hold
                        </span>
                      )}
                      {kfCount > 0 && (
                        <span className="ml-1.5 text-[10px] font-mono text-[#F4A261]">
                          ◆{kfCount}
                        </span>
                      )}
                      {(layer.zDepth ?? 0) !== 0 && (
                        <span className="ml-1.5 text-[10px] font-mono tabular-nums text-[#7FB3FF]">
                          Z{(layer.zDepth ?? 0) > 0 ? `+${layer.zDepth}` : layer.zDepth}
                        </span>
                      )}
                    </span>
                  )}

                  <div className="flex items-center gap-0.5 opacity-75 group-hover:opacity-100">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, 'up');
                      }}
                      disabled={isTop}
                      title="Move Layer Up"
                      className="p-0.5 rounded hover:bg-[#323643] disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, 'down');
                      }}
                      disabled={isBottom}
                      title="Move Layer Down"
                      className="p-0.5 rounded hover:bg-[#323643] disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLayerLock(layer.id);
                      }}
                      title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                      className={`p-0.5 rounded hover:bg-[#323643] cursor-pointer ${
                        layer.locked ? 'text-[#F05438]' : ''
                      }`}
                    >
                      {layer.locked ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                    </button>
                    {layers.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLayer(layer.id);
                        }}
                        title="Delete layer"
                        className="p-0.5 rounded hover:bg-[#3A2528] hover:text-[#FF8573] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {activeLayer && (
            <div className="pt-1 space-y-2.5">
              <SliderRow
                label="Layer Opacity"
                valueDisplay={`${Math.round(activeLayer.opacity * 100)}%`}
                min={0}
                max={100}
                step={5}
                value={Math.round(activeLayer.opacity * 100)}
                onChange={(v) =>
                  onChangeLayerOpacity(activeLayer.id, v / 100)
                }
              />

              {/* 2.5D Multiplane Z-Depth Control */}
              <div className="p-2.5 rounded-lg bg-[#141518] border border-[#262932] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-[#C5CBD6] font-medium">
                    <LayersIcon className="w-3.5 h-3.5 text-[#3A86FF]" />
                    <span>2.5D Z-Depth</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-[#7FB3FF]">
                    {(activeLayer.zDepth ?? 0) > 0
                      ? `+${activeLayer.zDepth}`
                      : activeLayer.zDepth ?? 0}
                  </span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={5}
                  value={activeLayer.zDepth ?? 0}
                  onChange={(e) =>
                    onChangeLayerZDepth(activeLayer.id, Number(e.target.value))
                  }
                  className="w-full studio-slider"
                />
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { label: 'Sky', z: -80 },
                    { label: 'BG', z: -40 },
                    { label: 'Mid', z: 0 },
                    { label: 'FG', z: 45 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      onClick={() => onChangeLayerZDepth(activeLayer.id, p.z)}
                      className={`py-1 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                        (activeLayer.zDepth ?? 0) === p.z
                          ? 'bg-[#2A3955] text-[#9CC2FF]'
                          : 'bg-[#1D2028] text-[#9BA3B4] hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onToggleLayerLighting(activeLayer.id)}
                  title="Cast 2D rim highlights & shadows onto this layer when Lighting is enabled"
                  className="flex items-center justify-between px-2 py-1.5 rounded-md bg-[#16181D] border border-[#262932] hover:border-[#363B48] text-[11px] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1 text-[#A9B1C0]">
                    <Sun className="w-3 h-3" />
                    <span>Lit</span>
                  </span>
                  <span
                    className={`font-mono font-medium ${
                      activeLayer.receiveLighting !== false
                        ? 'text-[#F4A261]'
                        : 'text-[#6F7787]'
                    }`}
                  >
                    {activeLayer.receiveLighting !== false ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  onClick={() => onToggleLayerPixelEffect(activeLayer.id)}
                  title="Crisp pixelated rendering for retro pixel-art animations"
                  className="flex items-center justify-between px-2 py-1.5 rounded-md bg-[#16181D] border border-[#262932] hover:border-[#363B48] text-[11px] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1 text-[#A9B1C0]">
                    <Grid className="w-3 h-3" />
                    <span>Pixel</span>
                  </span>
                  <span
                    className={`font-mono font-medium ${
                      activeLayer.pixelEffect ? 'text-[#F05438]' : 'text-[#6F7787]'
                    }`}
                  >
                    {activeLayer.pixelEffect ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  onClick={() => onToggleLayerHoldAll(activeLayer.id)}
                  title="Keep Frame 1 artwork visible across every frame automatically (ideal for static backgrounds & references)"
                  className="flex items-center justify-between px-2 py-1.5 rounded-md bg-[#16181D] border border-[#262932] hover:border-[#363B48] text-[11px] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1 text-[#A9B1C0]">
                    <Pin className="w-3 h-3" />
                    <span>Hold All</span>
                  </span>
                  <span
                    className={`font-mono font-medium ${
                      activeLayer.holdAcrossFrames ? 'text-[#7CE5D7]' : 'text-[#6F7787]'
                    }`}
                  >
                    {activeLayer.holdAcrossFrames ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  onClick={() => onToggleLayerExcludeExport(activeLayer.id)}
                  title="Reference-only layers stay visible while drawing but are automatically excluded from exports"
                  className="flex items-center justify-between px-2 py-1.5 rounded-md bg-[#16181D] border border-[#262932] hover:border-[#363B48] text-[11px] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1 text-[#A9B1C0]">
                    <FileOutput className="w-3 h-3" />
                    <span>Export</span>
                  </span>
                  <span
                    className={`font-mono font-medium ${
                      activeLayer.excludeFromExport ? 'text-[#9CC2FF]' : 'text-[#6EE7B7]'
                    }`}
                  >
                    {activeLayer.excludeFromExport ? 'Ref' : 'Yes'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};

interface SliderRowProps {
  label: string;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="text-[#9BA3B4]">{label}</span>
      <span className="font-mono tabular-nums text-[#E4E7EE]">
        {valueDisplay}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full studio-slider"
    />
  </div>
);
