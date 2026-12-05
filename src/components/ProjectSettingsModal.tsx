import React, { useState } from 'react';
import {
  X,
  ArrowLeftRight,
  Eye,
  Maximize2,
  Sliders,
  Sparkles,
  Check,
} from 'lucide-react';
import {
  AnimationProject,
  BackdropTexturePreset,
  CANVAS_PRESETS,
  EyeComfortMode,
  EyeComfortSettings,
  FPS_OPTIONS,
} from '../types/animation';
import {
  BACKDROP_TEXTURE_PRESETS,
  EYE_COMFORT_BACKDROPS,
} from '../utils/backdropTextures';

interface ProjectSettingsModalProps {
  project: AnimationProject;
  eyeComfort: EyeComfortSettings;
  onClose: () => void;
  onApplyProjectSettings: (opts: {
    name: string;
    width: number;
    height: number;
    fps: number;
    backgroundColor: string;
    overscanEnabled: boolean;
    resizeMode: 'center' | 'scale';
  }) => void;
  onUpdateEyeComfort: (patch: Partial<EyeComfortSettings>) => void;
}

const EXPORT_PAPER_COLORS = [
  { hex: '#FFFFFF', label: 'Pure White' },
  { hex: '#FBF7EE', label: 'Warm Paper' },
  { hex: '#F1F5F9', label: 'Cool Slate' },
  { hex: '#141518', label: 'Chalkboard' },
];

export const ProjectSettingsModal: React.FC<ProjectSettingsModalProps> = ({
  project,
  eyeComfort,
  onClose,
  onApplyProjectSettings,
  onUpdateEyeComfort,
}) => {
  const [name, setName] = useState(project.name);
  const [width, setWidth] = useState(project.width);
  const [height, setHeight] = useState(project.height);
  const [fps, setFps] = useState(project.fps);
  const [bgColor, setBgColor] = useState(project.backgroundColor);
  const [overscanEnabled, setOverscanEnabled] = useState(
    Boolean(project.overscanEnabled)
  );
  const [resizeMode, setResizeMode] = useState<'center' | 'scale'>('center');

  const sizeChanged = width !== project.width || height !== project.height;

  const clampDim = (val: number) =>
    Math.max(256, Math.min(3840, Math.round(val / 2) * 2));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyProjectSettings({
      name: name.trim() || project.name,
      width: clampDim(width || project.width),
      height: clampDim(height || project.height),
      fps,
      backgroundColor: bgColor,
      overscanEnabled,
      resizeMode,
    });
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[700px] max-h-[86vh] bg-[#1B1D22] border border-[#303440] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#2A2D36] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#F05438]" />
            <h2 className="text-base font-semibold text-[#F5F7FA]">
              Project &amp; Canvas Settings
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close project settings"
            className="p-1.5 rounded-md text-[#8D95A5] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Canvas Dimensions & Project Identity */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3B4]">
                Canvas Size &amp; Stage
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-[#7C8496]">
                {clampDim(width)} × {clampDim(height)} px
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs text-[#C5CBD6]">Project Title</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#141518] border border-[#2F333E] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-[#F05438]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs text-[#C5CBD6]">Frame Rate (FPS)</label>
                <div className="flex items-center gap-1 flex-wrap">
                  {FPS_OPTIONS.map((f) => (
                    <button
                      type="button"
                      key={f}
                      onClick={() => setFps(f)}
                      className={`px-2.5 py-2 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                        fps === f
                          ? 'bg-[#F05438] text-white font-semibold'
                          : 'bg-[#141518] border border-[#2A2D36] text-[#A6AEBC] hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Canvas Presets */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {CANVAS_PRESETS.map((preset) => {
                const isSelected = width === preset.width && height === preset.height;
                return (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => {
                      setWidth(preset.width);
                      setHeight(preset.height);
                    }}
                    className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#262A34] border-[#F05438] text-white'
                        : 'bg-[#141518] border-[#2A2D36] text-[#A6AEBC] hover:border-[#424756]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate">{preset.label}</div>
                    <div className="text-[10px] font-mono tabular-nums text-[#7A8294] mt-0.5">
                      {preset.width}×{preset.height}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Width & Height Inputs */}
            <div className="flex flex-wrap items-end gap-2.5 p-3 rounded-lg bg-[#141518] border border-[#282C36]">
              <div className="flex-1 min-w-[110px]">
                <label className="block text-[11px] text-[#8E96A8] mb-1">
                  Custom Width (px)
                </label>
                <input
                  type="number"
                  min={256}
                  max={3840}
                  step={2}
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="w-full bg-[#1B1D22] border border-[#2F333E] rounded px-2.5 py-1.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#F05438]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  const prevW = width;
                  setWidth(height);
                  setHeight(prevW);
                }}
                title="Swap width and height"
                className="p-2 rounded-md bg-[#22252E] border border-[#303442] text-[#A6AEBC] hover:text-white cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>

              <div className="flex-1 min-w-[110px]">
                <label className="block text-[11px] text-[#8E96A8] mb-1">
                  Custom Height (px)
                </label>
                <input
                  type="number"
                  min={256}
                  max={3840}
                  step={2}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="w-full bg-[#1B1D22] border border-[#2F333E] rounded px-2.5 py-1.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#F05438]"
                />
              </div>

              {sizeChanged && (
                <div className="w-full pt-2 mt-1 border-t border-[#242832] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#9BA3B4]">Existing artwork handling:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setResizeMode('center')}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                        resizeMode === 'center'
                          ? 'bg-[#2B3040] text-white border border-[#F05438]'
                          : 'bg-[#1B1D22] text-[#8E96A8] border border-[#2B2F3A]'
                      }`}
                    >
                      Center (No Stretch)
                    </button>
                    <button
                      type="button"
                      onClick={() => setResizeMode('scale')}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                        resizeMode === 'scale'
                          ? 'bg-[#2B3040] text-white border border-[#F05438]'
                          : 'bg-[#1B1D22] text-[#8E96A8] border border-[#2B2F3A]'
                      }`}
                    >
                      Scale to Fit
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Extended Overscan Stage Toggle */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#141518] border border-[#282C36]">
              <div className="flex items-start gap-2.5">
                <Maximize2 className="w-4 h-4 text-[#F05438] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-[#EEF0F4]">
                    Extended Stage (Overscan Draw Area)
                  </div>
                  <p className="text-[11px] text-[#8B93A3] mt-0.5">
                    Draw 50% beyond every edge of the camera frame so the 2.5D Multiplane Camera can pan and reveal off-stage artwork.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOverscanEnabled((v) => !v)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                  overscanEnabled
                    ? 'bg-[#F05438] text-white'
                    : 'bg-[#252832] text-[#A6AEBC] hover:text-white'
                }`}
              >
                {overscanEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </section>

          {/* Eye-Comfort Workspace & Background Texture */}
          <section className="space-y-3.5 pt-4 border-t border-[#2A2D36]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#88AFC9]" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9BA3B4]">
                  Eye-Comfort Canvas &amp; Background Texture
                </h3>
              </div>
              <span className="text-[10px] text-[#7D8596]">
                Viewing only — exports render clean paper/transparent
              </span>
            </div>

            {/* Eye-Comfort Backdrop Modes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(EYE_COMFORT_BACKDROPS) as EyeComfortMode[]).map((mode) => {
                const info = EYE_COMFORT_BACKDROPS[mode];
                const selected = eyeComfort.mode === mode;
                const swatchBg = mode === 'paper' ? bgColor : info.hex;
                return (
                  <button
                    type="button"
                    key={mode}
                    onClick={() => onUpdateEyeComfort({ mode })}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#262A34] border-[#F05438] text-white'
                        : 'bg-[#141518] border-[#2A2D36] text-[#A6AEBC] hover:border-[#424756]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span
                        className="w-5 h-5 rounded border border-white/20"
                        style={{ backgroundColor: swatchBg }}
                      />
                      {selected && <Check className="w-3.5 h-3.5 text-[#F05438]" />}
                    </div>
                    <div className="text-xs font-semibold">{info.label}</div>
                    <div className="text-[10px] text-[#848C9E] mt-0.5 leading-snug">
                      {info.description}
                    </div>
                  </button>
                );
              })}
            </div>

            {eyeComfort.mode === 'dark-auto-invert' && (
              <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#141518] border border-[#282C36] text-xs">
                <span className="text-[#C5CBD6]">Auto-Invert Display Ink Tint</span>
                <div className="flex items-center gap-2">
                  {[
                    { hex: '#E4E9F2' as const, label: 'Soft Off-White' },
                    { hex: '#B8D4F5' as const, label: 'Pale Blue' },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.hex}
                      onClick={() =>
                        onUpdateEyeComfort({ autoInvertInkColor: opt.hex })
                      }
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                        eyeComfort.autoInvertInkColor === opt.hex
                          ? 'bg-[#252A36] border-[#F05438] text-white'
                          : 'bg-[#1B1D22] border-[#2D313C] text-[#9BA3B4]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: opt.hex }}
                      />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Background Texture Presets + Disable Option */}
            <div className="p-3 rounded-lg bg-[#141518] border border-[#282C36] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#E9C46A]" />
                  <span className="text-xs font-semibold text-[#EEF0F4]">
                    Background Surface Texture
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateEyeComfort({ textureEnabled: !eyeComfort.textureEnabled })
                  }
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    eyeComfort.textureEnabled
                      ? 'bg-[#2A9D8F] text-white'
                      : 'bg-[#252832] text-[#9BA3B4] hover:text-white'
                  }`}
                >
                  {eyeComfort.textureEnabled ? 'Texture Enabled' : 'Texture Disabled'}
                </button>
              </div>

              {eyeComfort.textureEnabled && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {BACKDROP_TEXTURE_PRESETS.filter((p) => p.id !== 'none').map((preset) => {
                      const active = eyeComfort.texturePreset === preset.id;
                      return (
                        <button
                          type="button"
                          key={preset.id}
                          onClick={() =>
                            onUpdateEyeComfort({
                              texturePreset: preset.id as BackdropTexturePreset,
                              textureEnabled: true,
                            })
                          }
                          className={`px-2.5 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#252A36] border-[#F05438] text-white'
                              : 'bg-[#1B1D22] border-[#2C303C] text-[#A6AEBC] hover:border-[#424756]'
                          }`}
                        >
                          <div className="text-xs font-medium">{preset.label}</div>
                          <div className="text-[10px] text-[#7F8799] truncate">
                            {preset.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[#8E96A8] shrink-0">
                      Texture Intensity
                    </span>
                    <input
                      type="range"
                      min={0.05}
                      max={0.7}
                      step={0.01}
                      value={eyeComfort.textureOpacity}
                      onChange={(e) =>
                        onUpdateEyeComfort({
                          textureOpacity: parseFloat(e.target.value),
                        })
                      }
                      className="flex-1 accent-[#F05438]"
                    />
                    <span className="text-[11px] font-mono tabular-nums text-[#C5CBD6] w-9 text-right">
                      {Math.round(eyeComfort.textureOpacity * 100)}%
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Export Paper Color & Pastel Onion Skin */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#141518] border border-[#282C36] space-y-2">
                <div className="text-xs font-medium text-[#C5CBD6]">
                  Export Paper Backdrop
                </div>
                <div className="flex items-center gap-2">
                  {EXPORT_PAPER_COLORS.map((p) => (
                    <button
                      type="button"
                      key={p.hex}
                      onClick={() => setBgColor(p.hex)}
                      title={p.label}
                      className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                        bgColor === p.hex
                          ? 'border-[#F05438] scale-105'
                          : 'border-[#383D4B]'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    title="Custom export paper color"
                    className="w-7 h-7 rounded bg-transparent cursor-pointer"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#141518] border border-[#282C36] flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-[#C5CBD6]">
                    Pastel Onion-Skin Tints
                  </div>
                  <div className="text-[10px] text-[#848C9E] mt-0.5">
                    Low-glare dusty rose &amp; slate blue
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateEyeComfort({
                      pastelOnionSkin: !eyeComfort.pastelOnionSkin,
                    })
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                    eyeComfort.pastelOnionSkin
                      ? 'bg-[#2A9D8F] text-white'
                      : 'bg-[#252832] text-[#9BA3B4]'
                  }`}
                >
                  {eyeComfort.pastelOnionSkin ? 'Pastel' : 'Classic'}
                </button>
              </div>
            </div>
          </section>

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-[#2A2D36] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md text-xs font-medium text-[#A6AEBC] hover:text-white hover:bg-[#262932] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-[#F05438] hover:bg-[#E0462A] text-white text-xs font-semibold cursor-pointer"
            >
              Apply Project Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
