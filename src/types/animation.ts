import type { BrushPreset } from '../utils/brushCatalog';
export type { BrushPreset };

export type ToolId =
  | 'brush'
  | 'eraser'
  | 'blur'
  | 'bucket'
  | 'shape'
  | 'select'
  | 'eyedropper'
  | 'text'
  | 'pan';

export type BlurBrushMode = 'gaussian' | 'bokeh' | 'chrome' | 'motion' | 'smudge';

export type LayerRole =
  | 'background'
  | 'sketch'
  | 'lineart'
  | 'paint'
  | 'fx'
  | 'reference';

export type EyeComfortMode = 'slate' | 'taupe' | 'dark-auto-invert' | 'paper';

export type BackdropTexturePreset =
  | 'none'
  | 'cold-press'
  | 'sketchbook'
  | 'canvas-weave'
  | 'film-grain'
  | 'blueprint';

export interface EyeComfortSettings {
  mode: EyeComfortMode;
  autoInvertInkColor: '#E4E9F2' | '#B8D4F5';
  textureEnabled: boolean;
  texturePreset: BackdropTexturePreset;
  textureOpacity: number; // 0.05 to 0.75
  pastelOnionSkin: boolean;
}

export type ShapeType = 'line' | 'rect' | 'ellipse' | 'arrow';

export type GridStyle =
  | 'none'
  | 'square'
  | 'rule-of-thirds'
  | 'animation-field'
  | 'perspective-1pt'
  | 'perspective-2pt';

export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

export type SymbolLoopMode = 'loop' | 'pingpong' | 'once';

export type LightType = 'point' | 'directional' | 'spot';

export type AtmosphereType = 'fog' | 'dust' | 'rain' | 'godrays';

export interface Point {
  x: number;
  y: number;
  pressure?: number;
}

export interface LinkedSwatch {
  id: string;
  name: string;
  hex: string;
}

export interface VectorStroke {
  id: string;
  layerId: string;
  preset: BrushPreset;
  size: number;
  opacity: number;
  hardness: number;
  spacing: number;
  jitter: number;
  /** If set, dynamically resolves hex from project.linkedSwatches */
  swatchId?: string;
  color: string;
  /** Editable control points (post-draw node editing) */
  points: Point[];
}

export interface LayerKeyframe {
  frame: number; // Exposure timeline frame index (0-based)
  x: number;
  y: number;
  scale: number; // 1 = 100%
  rotation: number; // degrees
  opacity: number; // 0 to 1
  easing: EasingType;
}

export interface CameraKeyframe {
  frame: number;
  x: number; // pan offset X in canvas px
  y: number; // pan offset Y in canvas px
  zoom: number; // 1 = 100%
  rotation: number; // degrees
  easing: EasingType;
}

export interface CameraTrack {
  enabled: boolean;
  keyframes: CameraKeyframe[];
  /** 2.5D Multiplane parallax & Depth-of-Field settings */
  multiplaneEnabled?: boolean;
  /** Focal plane Z-depth (-100 Sky .. 0 Midground .. +100 Foreground) */
  focusDepth?: number;
  /** Max Depth-of-Field blur in pixels for layers far from focusDepth */
  dofStrength?: number;
}

export interface LightKeyframe {
  frame: number;
  x: number;
  y: number;
  color: string;
  intensity: number; // 0 to 2
  radius: number; // px
  angle: number; // degrees (directional & spotlight)
  coneAngle: number; // degrees (spotlight spread)
  easing: EasingType;
}

export interface SceneLight {
  id: string;
  name: string;
  type: LightType;
  enabled: boolean;
  x: number; // Canvas coordinates (0..width)
  y: number; // Canvas coordinates (0..height)
  color: string;
  intensity: number; // 0 to 2
  radius: number; // 80 to 1400 px
  falloff: number; // 0.5 to 3.0
  angle: number; // degrees
  coneAngle: number; // degrees (15 to 120)
  castRimLight: boolean;
  castShadow: boolean;
  keyframes?: LightKeyframe[];
}

export interface LightingSettings {
  enabled: boolean;
  ambientColor: string;
  ambientIntensity: number; // 0 to 1 (1 = fully lit, 0.25 = moody dark scene)
  rimStrength: number; // 0 to 1.5
  shadowStrength: number; // 0 to 1
  shadowLength: number; // 4 to 60 px
  lights: SceneLight[];
}

export interface TextureAsset {
  id: string;
  name: string;
  dataUrl: string;
  builtIn?: boolean;
}

export interface PerspectiveGridConfig {
  /** Horizon line Y as fraction 0.1..0.9 of canvas height */
  horizonY: number;
  /** Left / Primary vanishing point X as fraction -0.5..1.5 of canvas width */
  vp1X: number;
  /** Right vanishing point X for 2-pt perspective as fraction 0.1..1.5 */
  vp2X: number;
}

export interface PerspectiveProjectionState {
  active: boolean;
  textureId: string;
  /** Four corner points [TL, TR, BR, BL] in canvas coordinates */
  corners: [Point, Point, Point, Point];
  tileX: number;
  tileY: number;
  opacity: number;
  blendMode: 'source-over' | 'multiply' | 'overlay';
}

export interface AtmosphereEffect {
  id: string;
  type: AtmosphereType;
  enabled: boolean;
  opacity: number; // 0.05 to 1
  density: number; // 0.1 to 1
  speed: number; // 0.1 to 4
  windAngle: number; // -85 to 85 degrees
  color: string;
  scale: number; // 0.5 to 2.5
}

export interface LayerMeta {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 1
  role?: LayerRole;
  /** If true, layer is visible on stage for sketching/rotoscoping but skipped in final exports */
  excludeFromExport?: boolean;
  /** If true, frame 0 artwork persists across all frames unless overridden */
  holdAcrossFrames?: boolean;
  pixelEffect?: boolean;
  /** 2.5D Multiplane depth: -100 (distant sky) .. 0 (midground) .. +100 (foreground) */
  zDepth?: number;
  /** Whether dynamic 2D lighting casts rim highlights & shadows onto this layer */
  receiveLighting?: boolean;
  keyframes?: LayerKeyframe[];
}

export interface AnimationFrame {
  id: string;
  /** Exposure duration in timeline frames (1 = normal, 2 = on 2s, etc.) */
  hold?: number;
  /** Map of layerId -> PNG data URL (transparent raster artwork & fills) */
  layers: Record<string, string>;
  /** Editable vector strokes on this frame (support post-draw control point editing & linked swatches) */
  vectorStrokes?: VectorStroke[];
  /** Cached composited thumbnail data URL for the filmstrip */
  thumbnail?: string;
}

export interface SymbolFrame {
  id: string;
  /** Composited transparent PNG data URL for fast nested playback */
  imageDataUrl: string;
}

export interface SymbolDefinition {
  id: string;
  name: string;
  width: number;
  height: number;
  frames: SymbolFrame[];
  preview?: string;
}

export interface SymbolInstance {
  id: string;
  symbolId: string;
  name: string;
  x: number; // Center offset from canvas center
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  startFrame: number;
  frameOffset: number;
  loopMode: SymbolLoopMode;
  visible: boolean;
}

export interface TimelineMarker {
  id: string;
  frame: number; // Timeline exposure frame index
  label: string;
  color: string;
}

export interface AudioTrackMeta {
  id: string;
  name: string;
  blobKey: string;
  durationSec: number;
  volume: number;
  muted: boolean;
  peaks: number[]; // Normalized 0..1 waveform peaks
}

export interface OnionSkinSettings {
  enabled: boolean;
  prevFrames: number; // 1 to 3
  nextFrames: number; // 0 to 2
  opacity: number; // 0.1 to 0.6
  tinted: boolean; // true = red prev / blue next, false = original colors
}

export interface ToolSettings {
  brushPreset: BrushPreset;
  brushSize: number;
  brushOpacity: number; // 0.05 to 1
  brushSmoothing: number; // 0 to 1
  brushHardness: number; // 0.1 to 1
  brushSpacing: number; // 0.08 to 2.0
  brushJitter: number; // 0 to 1
  /** When false, disables live stabilizer lag and post-stroke path simplification (raw 1:1 lines) */
  strokeCorrection: boolean;
  /** When true, brush strokes are saved as editable vector strokes linked to swatches */
  vectorStrokeMode: boolean;
  /** Optional active seamless texture ID for textured brush strokes */
  activeTextureId?: string;
  textureScale: number; // 0.25 to 3
  textureOpacity: number; // 0.1 to 1
  eraserSize: number;
  eraserHardness: number; // 0.2 to 1
  blurMode: BlurBrushMode;
  blurSize: number;
  blurStrength: number; // 0.1 to 1
  bucketTolerance: number; // 0 to 100
  bucketUseAllLayers: boolean;
  bucketMultiFrame: boolean;
  bucketRangeStart: number; // 1-based cel index
  bucketRangeEnd: number; // 1-based cel index
  selectMode: 'lasso' | 'nodes';
  shapeType: ShapeType;
  shapeFilled: boolean;
  shapeStrokeWidth: number;
  textSize: number;
  textBold: boolean;
}

export type AdjustmentId =
  | 'hsb'
  | 'color-balance'
  | 'curves'
  | 'gradient-map'
  | 'gaussian-blur'
  | 'motion-blur'
  | 'perspective-blur'
  | 'noise'
  | 'sharpen'
  | 'bloom'
  | 'glitch'
  | 'halftone'
  | 'chromatic-aberration'
  | 'liquify'
  | 'clone';

export type LiquifyMode = 'push' | 'twirl' | 'pinch' | 'expand';

export type GradientMapPresetId =
  | 'sunset'
  | 'noir'
  | 'sepia'
  | 'teal-amber'
  | 'rose-slate'
  | 'neon-dusk';

export interface AdjustmentParams {
  // HSB
  hue: number; // -180 to 180
  saturation: number; // -100 to 100
  brightness: number; // -100 to 100
  // Color Balance
  redCyan: number; // -100 to 100
  greenMagenta: number; // -100 to 100
  blueYellow: number; // -100 to 100
  // Curves
  shadows: number; // -50 to 50
  midtones: number; // -50 to 50
  highlights: number; // -50 to 50
  contrast: number; // -60 to 60
  // Gradient Map
  gradientPreset: GradientMapPresetId;
  gradientIntensity: number; // 0 to 100
  // Blurs
  blurRadius: number; // 0 to 40
  motionDistance: number; // 0 to 60
  motionAngle: number; // 0 to 360
  perspectiveStrength: number; // 0 to 50
  perspectiveCenterX: number; // 0 to 100 (%)
  perspectiveCenterY: number; // 0 to 100 (%)
  // Noise / Sharpen / Bloom
  noiseAmount: number; // 0 to 100
  noiseMonochrome: boolean;
  sharpenAmount: number; // 0 to 100
  bloomThreshold: number; // 10 to 95
  bloomRadius: number; // 2 to 36
  bloomIntensity: number; // 0 to 100
  // Glitch / Halftone / Chromatic
  glitchShift: number; // 0 to 60
  glitchRgb: number; // 0 to 30
  glitchDensity: number; // 5 to 100
  halftoneSize: number; // 3 to 18
  halftoneAngle: number; // 0 to 90
  halftoneContrast: number; // 0 to 100
  chromaOffset: number; // 0 to 30
  chromaAngle: number; // 0 to 360
  // Liquify (interactive on-canvas warp)
  liquifyMode: LiquifyMode;
  liquifySize: number; // 20 to 200
  liquifyStrength: number; // 10 to 100
  // Clone Offset Stamp
  cloneOffsetX: number; // -300 to 300
  cloneOffsetY: number; // -300 to 300
  cloneOpacity: number; // 10 to 100
}

export interface ActiveAdjustmentSession {
  id: AdjustmentId;
  params: AdjustmentParams;
}

export interface AnimationProject {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  backgroundColor: string;
  layers: LayerMeta[];
  frames: AnimationFrame[];
  linkedSwatches?: LinkedSwatch[];
  camera?: CameraTrack;
  lighting?: LightingSettings;
  textures?: TextureAsset[];
  atmosphere?: AtmosphereEffect[];
  perspectiveGrid?: PerspectiveGridConfig;
  symbols?: SymbolDefinition[];
  symbolInstances?: SymbolInstance[];
  markers?: TimelineMarker[];
  audioTrack?: AudioTrackMeta | null;
  eyeComfort?: EyeComfortSettings;
  overscanEnabled?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  updatedAt: number;
  preview?: string;
}

export interface CanvasPreset {
  id: string;
  label: string;
  ratio: string;
  width: number;
  height: number;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: 'hd-16-9', label: 'YouTube / HD', ratio: '16:9', width: 1280, height: 720 },
  { id: 'fhd-16-9', label: 'Full HD 1080p', ratio: '16:9', width: 1920, height: 1080 },
  { id: 'square-1-1', label: 'Square / Social', ratio: '1:1', width: 960, height: 960 },
  { id: 'vertical-9-16', label: 'Shorts / Reels', ratio: '9:16', width: 720, height: 1280 },
  { id: 'classic-4-3', label: 'Classic TV', ratio: '4:3', width: 1024, height: 768 },
];

export const DEFAULT_EYE_COMFORT: EyeComfortSettings = {
  mode: 'slate',
  autoInvertInkColor: '#E4E9F2',
  textureEnabled: true,
  texturePreset: 'cold-press',
  textureOpacity: 0.22,
  pastelOnionSkin: true,
};

export const FPS_OPTIONS = [6, 8, 12, 16, 24, 30];

export const DEFAULT_LINKED_SWATCHES: LinkedSwatch[] = [
  { id: 'sw_ink', name: 'Line Ink', hex: '#141518' },
  { id: 'sw_primary', name: 'Hero Color', hex: '#F05438' },
  { id: 'sw_accent', name: 'Accent Blue', hex: '#2A6FDB' },
  { id: 'sw_highlight', name: 'Highlight', hex: '#E9C46A' },
  { id: 'sw_shadow', name: 'Shadow', hex: '#4B5563' },
];

export const DEFAULT_PERSPECTIVE_GRID: PerspectiveGridConfig = {
  horizonY: 0.45,
  vp1X: 0.15,
  vp2X: 0.85,
};

export function createDefaultLighting(width = 1280, height = 720): LightingSettings {
  return {
    enabled: false,
    ambientColor: '#1E2538',
    ambientIntensity: 0.45,
    rimStrength: 0.85,
    shadowStrength: 0.38,
    shadowLength: 18,
    lights: [
      {
        id: 'light_key_1',
        name: 'Key Sun',
        type: 'directional',
        enabled: true,
        x: Math.round(width * 0.22),
        y: Math.round(height * 0.2),
        color: '#FFE4B5',
        intensity: 1.0,
        radius: Math.round(Math.max(width, height) * 0.55),
        falloff: 1.4,
        angle: 35,
        coneAngle: 45,
        castRimLight: true,
        castShadow: true,
        keyframes: [],
      },
    ],
  };
}

export const DEFAULT_ATMOSPHERE: AtmosphereEffect[] = [
  {
    id: 'atmo_fog',
    type: 'fog',
    enabled: false,
    opacity: 0.38,
    density: 0.55,
    speed: 0.7,
    windAngle: 0,
    color: '#DCE6F5',
    scale: 1.1,
  },
  {
    id: 'atmo_dust',
    type: 'dust',
    enabled: false,
    opacity: 0.7,
    density: 0.5,
    speed: 0.8,
    windAngle: 18,
    color: '#FFF3D1',
    scale: 1.0,
  },
  {
    id: 'atmo_rain',
    type: 'rain',
    enabled: false,
    opacity: 0.65,
    density: 0.65,
    speed: 2.2,
    windAngle: -16,
    color: '#B8D4F5',
    scale: 1.0,
  },
  {
    id: 'atmo_godrays',
    type: 'godrays',
    enabled: false,
    opacity: 0.42,
    density: 0.5,
    speed: 0.6,
    windAngle: 26,
    color: '#FFE7B3',
    scale: 1.2,
  },
];

export const ANIMATOR_SWATCHES = [
  '#141518', // Ink Black
  '#FFFFFF', // Paper White
  '#E63946', // Animation Red
  '#2A6FDB', // Sketch Blue
  '#F05438', // Vermilion
  '#F4A261', // Warm Ochre
  '#E9C46A', // Sun Yellow
  '#2A9D8F', // Studio Teal
  '#3A86FF', // Sky Blue
  '#8338EC', // Violet Ink
  '#FF6B9D', // Rose Pink
  '#6B7280', // Graphite Gray
];
