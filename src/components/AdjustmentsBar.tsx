import React from 'react';
import { Check, RotateCcw, Wand2, X } from 'lucide-react';
import {
  ActiveAdjustmentSession,
  AdjustmentParams,
  GradientMapPresetId,
  LiquifyMode,
} from '../types/animation';
import {
  ADJUSTMENT_MENU_ITEMS,
  GRADIENT_MAP_PRESETS,
  buildCurvesLut,
} from '../utils/adjustmentsEngine';

interface AdjustmentsBarProps {
  session: ActiveAdjustmentSession;
  layerName: string;
  onUpdateParams: (patch: Partial<AdjustmentParams>) => void;
  onReset: () => void;
  onCancel: () => void;
  onApply: () => void;
}

const AdjSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', onChange }) => (
  <div className="flex flex-col gap-1 min-w-[126px] flex-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[#9BA3B4]">{label}</span>
      <span className="font-mono tabular-nums text-[#EEF0F4]">
        {value > 0 && min < 0 ? `+${value}` : value}
        {unit}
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

export const AdjustmentsBar: React.FC<AdjustmentsBarProps> = ({
  session,
  layerName,
  onUpdateParams,
  onReset,
  onCancel,
  onApply,
}) => {
  const { id, params } = session;
  const meta = ADJUSTMENT_MENU_ITEMS.find((item) => item.id === id);

  const renderCurvesPreview = () => {
    const lut = buildCurvesLut(params);
    const pts: string[] = [];
    for (let i = 0; i <= 32; i++) {
      const idx = Math.min(255, Math.round((i / 32) * 255));
      const x = (i / 32) * 76;
      const y = 44 - (lut[idx] / 255) * 40;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return (
      <svg
        width="76"
        height="46"
        viewBox="0 0 76 46"
        className="shrink-0 rounded bg-[#141518] border border-[#2A2D36]"
        aria-hidden="true"
      >
        <line
          x1="0"
          y1="44"
          x2="76"
          y2="4"
          stroke="#2E323D"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
        <polyline
          fill="none"
          stroke="#F05438"
          strokeWidth="1.75"
          points={pts.join(' ')}
        />
      </svg>
    );
  };

  return (
    <div
      className="absolute top-3 left-1/2 -translate-x-1/2 z-30 w-[min(94%,740px)] bg-[#1B1D22]/96 backdrop-blur-md border border-[#323642] rounded-xl shadow-2xl px-4 py-3 space-y-2.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-[#2A2D36]">
        <div className="flex items-center gap-2 min-w-0">
          <Wand2 className="w-3.5 h-3.5 text-[#F05438] shrink-0" />
          <span className="text-xs font-semibold text-[#F5F7FA] truncate">
            {meta?.label || 'Adjustment'}
          </span>
          <span className="text-[#4B5160]" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] text-[#9BA3B4] truncate">
            Layer: {layerName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onReset}
            title="Reset parameters"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#A6AEBC] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#23262E] hover:bg-[#2E323D] text-[11px] font-medium text-[#D2D7E0] transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            onClick={onApply}
            className="flex items-center gap-1 px-3 py-1 rounded-md bg-[#F05438] hover:bg-[#E0462A] text-[11px] font-semibold text-white transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply</span>
          </button>
        </div>
      </div>

      {/* Controls per Adjustment */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        {id === 'hsb' && (
          <>
            <AdjSlider
              label="Hue"
              value={params.hue}
              min={-180}
              max={180}
              unit="°"
              onChange={(hue) => onUpdateParams({ hue })}
            />
            <AdjSlider
              label="Saturation"
              value={params.saturation}
              min={-100}
              max={100}
              unit="%"
              onChange={(saturation) => onUpdateParams({ saturation })}
            />
            <AdjSlider
              label="Brightness"
              value={params.brightness}
              min={-100}
              max={100}
              unit="%"
              onChange={(brightness) => onUpdateParams({ brightness })}
            />
          </>
        )}

        {id === 'color-balance' && (
          <>
            <AdjSlider
              label="Cyan / Red"
              value={params.redCyan}
              min={-100}
              max={100}
              onChange={(redCyan) => onUpdateParams({ redCyan })}
            />
            <AdjSlider
              label="Magenta / Green"
              value={params.greenMagenta}
              min={-100}
              max={100}
              onChange={(greenMagenta) => onUpdateParams({ greenMagenta })}
            />
            <AdjSlider
              label="Yellow / Blue"
              value={params.blueYellow}
              min={-100}
              max={100}
              onChange={(blueYellow) => onUpdateParams({ blueYellow })}
            />
          </>
        )}

        {id === 'curves' && (
          <>
            {renderCurvesPreview()}
            <AdjSlider
              label="Shadows"
              value={params.shadows}
              min={-50}
              max={50}
              onChange={(shadows) => onUpdateParams({ shadows })}
            />
            <AdjSlider
              label="Midtones"
              value={params.midtones}
              min={-50}
              max={50}
              onChange={(midtones) => onUpdateParams({ midtones })}
            />
            <AdjSlider
              label="Highlights"
              value={params.highlights}
              min={-50}
              max={50}
              onChange={(highlights) => onUpdateParams({ highlights })}
            />
            <AdjSlider
              label="Contrast"
              value={params.contrast}
              min={-60}
              max={60}
              onChange={(contrast) => onUpdateParams({ contrast })}
            />
          </>
        )}

        {id === 'gradient-map' && (
          <>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(Object.keys(GRADIENT_MAP_PRESETS) as GradientMapPresetId[]).map(
                (presetKey) => {
                  const preset = GRADIENT_MAP_PRESETS[presetKey];
                  const active = params.gradientPreset === presetKey;
                  const gradientCss = `linear-gradient(90deg, ${preset.stops
                    .map((s) => `rgb(${s[0]},${s[1]},${s[2]})`)
                    .join(', ')})`;
                  return (
                    <button
                      type="button"
                      key={presetKey}
                      onClick={() => onUpdateParams({ gradientPreset: presetKey })}
                      className={`flex flex-col items-start gap-1 px-2 py-1 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#262A34] border-[#F05438] text-white'
                          : 'bg-[#141518] border-[#2A2D36] text-[#9BA3B4] hover:border-[#424756]'
                      }`}
                    >
                      <span
                        className="w-12 h-2 rounded-sm"
                        style={{ background: gradientCss }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                }
              )}
            </div>
            <AdjSlider
              label="Intensity"
              value={params.gradientIntensity}
              min={0}
              max={100}
              unit="%"
              onChange={(gradientIntensity) => onUpdateParams({ gradientIntensity })}
            />
          </>
        )}

        {id === 'gaussian-blur' && (
          <AdjSlider
            label="Blur Radius"
            value={params.blurRadius}
            min={0}
            max={40}
            step={0.5}
            unit="px"
            onChange={(blurRadius) => onUpdateParams({ blurRadius })}
          />
        )}

        {id === 'motion-blur' && (
          <>
            <AdjSlider
              label="Distance"
              value={params.motionDistance}
              min={0}
              max={60}
              unit="px"
              onChange={(motionDistance) => onUpdateParams({ motionDistance })}
            />
            <AdjSlider
              label="Direction Angle"
              value={params.motionAngle}
              min={0}
              max={360}
              unit="°"
              onChange={(motionAngle) => onUpdateParams({ motionAngle })}
            />
          </>
        )}

        {id === 'perspective-blur' && (
          <>
            <AdjSlider
              label="Zoom Blur"
              value={params.perspectiveStrength}
              min={0}
              max={50}
              unit="%"
              onChange={(perspectiveStrength) =>
                onUpdateParams({ perspectiveStrength })
              }
            />
            <AdjSlider
              label="Focal X"
              value={params.perspectiveCenterX}
              min={0}
              max={100}
              unit="%"
              onChange={(perspectiveCenterX) =>
                onUpdateParams({ perspectiveCenterX })
              }
            />
            <AdjSlider
              label="Focal Y"
              value={params.perspectiveCenterY}
              min={0}
              max={100}
              unit="%"
              onChange={(perspectiveCenterY) =>
                onUpdateParams({ perspectiveCenterY })
              }
            />
          </>
        )}

        {id === 'noise' && (
          <>
            <AdjSlider
              label="Grain Amount"
              value={params.noiseAmount}
              min={0}
              max={100}
              unit="%"
              onChange={(noiseAmount) => onUpdateParams({ noiseAmount })}
            />
            <button
              type="button"
              onClick={() =>
                onUpdateParams({ noiseMonochrome: !params.noiseMonochrome })
              }
              className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                params.noiseMonochrome
                  ? 'bg-[#262A34] border-[#F05438]/60 text-white'
                  : 'bg-[#141518] border-[#2A2D36] text-[#9BA3B4] hover:text-white'
              }`}
            >
              {params.noiseMonochrome ? 'Monochrome Grain' : 'Color Grain'}
            </button>
          </>
        )}

        {id === 'sharpen' && (
          <AdjSlider
            label="Sharpen Strength"
            value={params.sharpenAmount}
            min={0}
            max={100}
            unit="%"
            onChange={(sharpenAmount) => onUpdateParams({ sharpenAmount })}
          />
        )}

        {id === 'bloom' && (
          <>
            <AdjSlider
              label="Threshold"
              value={params.bloomThreshold}
              min={10}
              max={95}
              unit="%"
              onChange={(bloomThreshold) => onUpdateParams({ bloomThreshold })}
            />
            <AdjSlider
              label="Glow Radius"
              value={params.bloomRadius}
              min={2}
              max={36}
              unit="px"
              onChange={(bloomRadius) => onUpdateParams({ bloomRadius })}
            />
            <AdjSlider
              label="Intensity"
              value={params.bloomIntensity}
              min={0}
              max={100}
              unit="%"
              onChange={(bloomIntensity) => onUpdateParams({ bloomIntensity })}
            />
          </>
        )}

        {id === 'glitch' && (
          <>
            <AdjSlider
              label="Slice Shift"
              value={params.glitchShift}
              min={0}
              max={60}
              unit="px"
              onChange={(glitchShift) => onUpdateParams({ glitchShift })}
            />
            <AdjSlider
              label="RGB Split"
              value={params.glitchRgb}
              min={0}
              max={30}
              unit="px"
              onChange={(glitchRgb) => onUpdateParams({ glitchRgb })}
            />
            <AdjSlider
              label="Band Density"
              value={params.glitchDensity}
              min={5}
              max={100}
              unit="%"
              onChange={(glitchDensity) => onUpdateParams({ glitchDensity })}
            />
          </>
        )}

        {id === 'halftone' && (
          <>
            <AdjSlider
              label="Dot Size"
              value={params.halftoneSize}
              min={3}
              max={18}
              unit="px"
              onChange={(halftoneSize) => onUpdateParams({ halftoneSize })}
            />
            <AdjSlider
              label="Screen Angle"
              value={params.halftoneAngle}
              min={0}
              max={90}
              unit="°"
              onChange={(halftoneAngle) => onUpdateParams({ halftoneAngle })}
            />
            <AdjSlider
              label="Contrast"
              value={params.halftoneContrast}
              min={0}
              max={100}
              unit="%"
              onChange={(halftoneContrast) => onUpdateParams({ halftoneContrast })}
            />
          </>
        )}

        {id === 'chromatic-aberration' && (
          <>
            <AdjSlider
              label="Shift Distance"
              value={params.chromaOffset}
              min={0}
              max={30}
              unit="px"
              onChange={(chromaOffset) => onUpdateParams({ chromaOffset })}
            />
            <AdjSlider
              label="Prism Angle"
              value={params.chromaAngle}
              min={0}
              max={360}
              unit="°"
              onChange={(chromaAngle) => onUpdateParams({ chromaAngle })}
            />
          </>
        )}

        {id === 'liquify' && (
          <>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141518] border border-[#2A2D36]">
              {(
                [
                  { id: 'push', label: 'Push' },
                  { id: 'twirl', label: 'Twirl' },
                  { id: 'pinch', label: 'Pinch' },
                  { id: 'expand', label: 'Expand' },
                ] as { id: LiquifyMode; label: string }[]
              ).map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => onUpdateParams({ liquifyMode: m.id })}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    params.liquifyMode === m.id
                      ? 'bg-[#F05438] text-white'
                      : 'text-[#9BA3B4] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <AdjSlider
              label="Brush Size"
              value={params.liquifySize}
              min={20}
              max={200}
              unit="px"
              onChange={(liquifySize) => onUpdateParams({ liquifySize })}
            />
            <AdjSlider
              label="Strength"
              value={params.liquifyStrength}
              min={10}
              max={100}
              unit="%"
              onChange={(liquifyStrength) => onUpdateParams({ liquifyStrength })}
            />
            <span className="text-[11px] text-[#8B93A3]">
              Drag directly on canvas to sculpt pixels
            </span>
          </>
        )}

        {id === 'clone' && (
          <>
            <AdjSlider
              label="Offset X"
              value={params.cloneOffsetX}
              min={-300}
              max={300}
              unit="px"
              onChange={(cloneOffsetX) => onUpdateParams({ cloneOffsetX })}
            />
            <AdjSlider
              label="Offset Y"
              value={params.cloneOffsetY}
              min={-300}
              max={300}
              unit="px"
              onChange={(cloneOffsetY) => onUpdateParams({ cloneOffsetY })}
            />
            <AdjSlider
              label="Stamp Opacity"
              value={params.cloneOpacity}
              min={10}
              max={100}
              unit="%"
              onChange={(cloneOpacity) => onUpdateParams({ cloneOpacity })}
            />
          </>
        )}
      </div>
    </div>
  );
};
