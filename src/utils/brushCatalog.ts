export type BrushPreset =
  | 'pen'
  | 'sketch'
  | 'airbrush'
  | 'airbrush_darker'
  | 'crayon'
  | 'pencil'
  | 'brush'
  | 'highlighter'
  | 'pixel'
  | 'ink'
  | 'spray'
  | 'stipple'
  | 'rough_pen'
  | 'calligraphy'
  | 'halftone'
  | 'halftone_right_hatch'
  | 'halftone_left_hatch'
  | 'gradient'
  | 'mosaic'
  | 'sparkles'
  | 'leaves'
  | 'hair'
  | 'fur'
  | '3d_brush'
  | '3d_candy_cane'
  | 'grunge'
  | 'sprinkles'
  | 'dots'
  | 'squares'
  | 'dash'
  | 'gear'
  | 'grain'
  | 'heartbeat'
  | 'pen_choppy'
  | 'pen_soft'
  | 'pencil_6b'
  | 'pencil_h'
  | 'pencil_hb'
  | 'saw'
  | 'static';

export type BrushCategory =
  | 'all'
  | 'pens'
  | 'pencils'
  | 'paint'
  | 'patterns'
  | 'fx';

export interface BrushDefinition {
  id: BrushPreset;
  name: string;
  category: Exclude<BrushCategory, 'all'>;
  description: string;
  defaultSize: number;
  defaultOpacity: number;
  defaultHardness: number;
  defaultSpacing: number;
  defaultJitter: number;
}

export const BRUSH_CATEGORIES: { id: BrushCategory; label: string }[] = [
  { id: 'all', label: 'All (40)' },
  { id: 'pens', label: 'Pens & Ink' },
  { id: 'pencils', label: 'Pencils' },
  { id: 'paint', label: 'Paint & Air' },
  { id: 'patterns', label: 'Halftone & Pattern' },
  { id: 'fx', label: 'Nature, 3D & FX' },
];

export const BRUSH_CATALOG: BrushDefinition[] = [
  {
    id: 'pen',
    name: 'Pen',
    category: 'pens',
    description: 'Solid, crisp lines on the canvas.',
    defaultSize: 8,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.15,
    defaultJitter: 0,
  },
  {
    id: 'sketch',
    name: 'Sketch',
    category: 'pencils',
    description: 'Rough preliminary multi-strand sketch lines.',
    defaultSize: 6,
    defaultOpacity: 0.7,
    defaultHardness: 0.85,
    defaultSpacing: 0.25,
    defaultJitter: 0.35,
  },
  {
    id: 'airbrush',
    name: 'Airbrush',
    category: 'paint',
    description: 'Smooth gradients, shading, and subtle color transitions.',
    defaultSize: 38,
    defaultOpacity: 0.45,
    defaultHardness: 0.2,
    defaultSpacing: 0.22,
    defaultJitter: 0,
  },
  {
    id: 'airbrush_darker',
    name: 'Airbrush (Darker)',
    category: 'paint',
    description: 'Rich, concentrated airbrush for deep shadows and accents.',
    defaultSize: 36,
    defaultOpacity: 0.72,
    defaultHardness: 0.35,
    defaultSpacing: 0.2,
    defaultJitter: 0,
  },
  {
    id: 'crayon',
    name: 'Crayon',
    category: 'paint',
    description: 'Traditional waxy paper texture with expressive grain.',
    defaultSize: 18,
    defaultOpacity: 0.9,
    defaultHardness: 0.75,
    defaultSpacing: 0.22,
    defaultJitter: 0.25,
  },
  {
    id: 'pencil',
    name: 'Pencil',
    category: 'pencils',
    description: 'Natural graphite grain similar to pencil on paper.',
    defaultSize: 7,
    defaultOpacity: 0.85,
    defaultHardness: 0.8,
    defaultSpacing: 0.2,
    defaultJitter: 0.15,
  },
  {
    id: 'brush',
    name: 'Brush',
    category: 'paint',
    description: 'Rounded strokes that fade in, solidify, and fade out.',
    defaultSize: 18,
    defaultOpacity: 0.95,
    defaultHardness: 0.85,
    defaultSpacing: 0.15,
    defaultJitter: 0,
  },
  {
    id: 'highlighter',
    name: 'Highlighter',
    category: 'paint',
    description: 'Square-shaped semi-transparent marker overlay.',
    defaultSize: 26,
    defaultOpacity: 0.42,
    defaultHardness: 1,
    defaultSpacing: 0.12,
    defaultJitter: 0,
  },
  {
    id: 'pixel',
    name: 'Pixel',
    category: 'patterns',
    description: 'Crisp retro pixel art blocks snapped to a grid.',
    defaultSize: 12,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.5,
    defaultJitter: 0,
  },
  {
    id: 'ink',
    name: 'Ink',
    category: 'pens',
    description: 'Dynamic, flowing lines like a brush dipped in ink.',
    defaultSize: 14,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.12,
    defaultJitter: 0.1,
  },
  {
    id: 'spray',
    name: 'Spray',
    category: 'paint',
    description: 'Splatters, speckles, and spray-paint mist.',
    defaultSize: 34,
    defaultOpacity: 0.8,
    defaultHardness: 0.9,
    defaultSpacing: 0.28,
    defaultJitter: 0.75,
  },
  {
    id: 'stipple',
    name: 'Stipple',
    category: 'patterns',
    description: 'Pen-and-ink stippled dots for tonal shading.',
    defaultSize: 22,
    defaultOpacity: 0.9,
    defaultHardness: 1,
    defaultSpacing: 0.35,
    defaultJitter: 0.65,
  },
  {
    id: 'rough_pen',
    name: 'Rough Pen',
    category: 'pens',
    description: 'Textured hand-drawn ink pen with organic tooth.',
    defaultSize: 9,
    defaultOpacity: 0.95,
    defaultHardness: 0.9,
    defaultSpacing: 0.2,
    defaultJitter: 0.3,
  },
  {
    id: 'calligraphy',
    name: 'Calligraphy',
    category: 'pens',
    description: 'Angled nib producing elegant thick and thin strokes.',
    defaultSize: 18,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.08,
    defaultJitter: 0,
  },
  {
    id: 'halftone',
    name: 'Halftone',
    category: 'patterns',
    description: 'Print-style halftone dot matrix shading.',
    defaultSize: 28,
    defaultOpacity: 0.95,
    defaultHardness: 1,
    defaultSpacing: 0.3,
    defaultJitter: 0,
  },
  {
    id: 'halftone_right_hatch',
    name: 'Halftone Right Hatch',
    category: 'patterns',
    description: 'Right-leaning diagonal hatch pattern with halftone dots.',
    defaultSize: 28,
    defaultOpacity: 0.92,
    defaultHardness: 1,
    defaultSpacing: 0.28,
    defaultJitter: 0,
  },
  {
    id: 'halftone_left_hatch',
    name: 'Halftone Left Hatch',
    category: 'patterns',
    description: 'Left-leaning diagonal hatch pattern with halftone dots.',
    defaultSize: 28,
    defaultOpacity: 0.92,
    defaultHardness: 1,
    defaultSpacing: 0.28,
    defaultJitter: 0,
  },
  {
    id: 'gradient',
    name: 'Gradient',
    category: 'paint',
    description: 'Smooth color and tone transitions along the stroke.',
    defaultSize: 26,
    defaultOpacity: 0.92,
    defaultHardness: 0.6,
    defaultSpacing: 0.14,
    defaultJitter: 0,
  },
  {
    id: 'mosaic',
    name: 'Mosaic',
    category: 'patterns',
    description: 'Tiled mosaic square pattern with subtle tonal variation.',
    defaultSize: 24,
    defaultOpacity: 0.95,
    defaultHardness: 1,
    defaultSpacing: 0.55,
    defaultJitter: 0.15,
  },
  {
    id: 'sparkles',
    name: 'Sparkles',
    category: 'fx',
    description: 'Twinkling four-point stars and shimmer flecks.',
    defaultSize: 26,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.85,
    defaultJitter: 0.65,
  },
  {
    id: 'leaves',
    name: 'Leaves',
    category: 'fx',
    description: 'Organic foliage leaves scattered along the path.',
    defaultSize: 24,
    defaultOpacity: 0.92,
    defaultHardness: 1,
    defaultSpacing: 0.85,
    defaultJitter: 0.45,
  },
  {
    id: 'hair',
    name: 'Hair',
    category: 'fx',
    description: 'Silky parallel hair strands following your curve.',
    defaultSize: 20,
    defaultOpacity: 0.85,
    defaultHardness: 0.95,
    defaultSpacing: 0.16,
    defaultJitter: 0.2,
  },
  {
    id: 'fur',
    name: 'Fur',
    category: 'fx',
    description: 'Textured creature fur tufts fanning along the stroke.',
    defaultSize: 24,
    defaultOpacity: 0.88,
    defaultHardness: 0.95,
    defaultSpacing: 0.4,
    defaultJitter: 0.5,
  },
  {
    id: '3d_brush',
    name: '3D Brush',
    category: 'fx',
    description: 'Shaded tubular 3D stroke with glossy lighting.',
    defaultSize: 24,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.12,
    defaultJitter: 0,
  },
  {
    id: '3d_candy_cane',
    name: '3D Candy Cane',
    category: 'fx',
    description: 'Three-dimensional red and white striped candy cane tube.',
    defaultSize: 24,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.12,
    defaultJitter: 0,
  },
  {
    id: 'grunge',
    name: 'Grunge',
    category: 'paint',
    description: 'Weathered, distressed, gritty texture stamps.',
    defaultSize: 30,
    defaultOpacity: 0.82,
    defaultHardness: 0.85,
    defaultSpacing: 0.55,
    defaultJitter: 0.6,
  },
  {
    id: 'sprinkles',
    name: 'Sprinkles',
    category: 'fx',
    description: 'Colorful dessert sprinkles scattered playfully.',
    defaultSize: 24,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.8,
    defaultJitter: 0.7,
  },
  {
    id: 'dots',
    name: 'Dots',
    category: 'patterns',
    description: 'Evenly spaced clean dot pattern along the stroke.',
    defaultSize: 14,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 1.35,
    defaultJitter: 0,
  },
  {
    id: 'squares',
    name: 'Squares',
    category: 'patterns',
    description: 'Geometric aligned square pattern along the stroke.',
    defaultSize: 16,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 1.35,
    defaultJitter: 0,
  },
  {
    id: 'dash',
    name: 'Dash',
    category: 'patterns',
    description: 'Crisp linear dashed segments following your path.',
    defaultSize: 8,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 1.6,
    defaultJitter: 0,
  },
  {
    id: 'gear',
    name: 'Gear',
    category: 'fx',
    description: 'Mechanical toothed cogwheel stamps with industrial flair.',
    defaultSize: 26,
    defaultOpacity: 0.95,
    defaultHardness: 1,
    defaultSpacing: 1.1,
    defaultJitter: 0.1,
  },
  {
    id: 'grain',
    name: 'Grain',
    category: 'paint',
    description: 'Tactile organic grain pen for nuanced traditional shading.',
    defaultSize: 16,
    defaultOpacity: 0.8,
    defaultHardness: 0.7,
    defaultSpacing: 0.25,
    defaultJitter: 0.4,
  },
  {
    id: 'heartbeat',
    name: 'Heartbeat',
    category: 'fx',
    description: 'Rhythmic ECG pulse wave oscillating along the line.',
    defaultSize: 18,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.4,
    defaultJitter: 0,
  },
  {
    id: 'pen_choppy',
    name: 'Pen Choppy',
    category: 'pens',
    description: 'Bold, fragmented edgy ink strokes with raw energy.',
    defaultSize: 10,
    defaultOpacity: 0.95,
    defaultHardness: 1,
    defaultSpacing: 0.45,
    defaultJitter: 0.45,
  },
  {
    id: 'pen_soft',
    name: 'Pen Soft',
    category: 'pens',
    description: 'Gentle feathered linework for soft shading and transitions.',
    defaultSize: 12,
    defaultOpacity: 0.85,
    defaultHardness: 0.45,
    defaultSpacing: 0.14,
    defaultJitter: 0,
  },
  {
    id: 'pencil_6b',
    name: 'Pencil 6B',
    category: 'pencils',
    description: 'Rich, dark, expressive soft graphite shading.',
    defaultSize: 12,
    defaultOpacity: 0.95,
    defaultHardness: 0.75,
    defaultSpacing: 0.18,
    defaultJitter: 0.25,
  },
  {
    id: 'pencil_h',
    name: 'Pencil H',
    category: 'pencils',
    description: 'Fine, crisp, light technical drafting pencil.',
    defaultSize: 4,
    defaultOpacity: 0.6,
    defaultHardness: 0.95,
    defaultSpacing: 0.18,
    defaultJitter: 0.08,
  },
  {
    id: 'pencil_hb',
    name: 'Pencil HB',
    category: 'pencils',
    description: 'Balanced classic pencil for crisp lines and shading.',
    defaultSize: 7,
    defaultOpacity: 0.82,
    defaultHardness: 0.85,
    defaultSpacing: 0.18,
    defaultJitter: 0.15,
  },
  {
    id: 'saw',
    name: 'Saw',
    category: 'fx',
    description: 'Rugged serrated sawtooth edge along your stroke.',
    defaultSize: 16,
    defaultOpacity: 1,
    defaultHardness: 1,
    defaultSpacing: 0.45,
    defaultJitter: 0,
  },
  {
    id: 'static',
    name: 'Static',
    category: 'fx',
    description: 'Crackling electric bolts and chaotic energy.',
    defaultSize: 16,
    defaultOpacity: 0.95,
    defaultHardness: 1,
    defaultSpacing: 0.35,
    defaultJitter: 0.65,
  },
];

export function getBrushDefinition(id: BrushPreset): BrushDefinition {
  return BRUSH_CATALOG.find((b) => b.id === id) || BRUSH_CATALOG[0];
}
