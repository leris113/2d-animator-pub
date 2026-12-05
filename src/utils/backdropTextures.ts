/**
 * Procedural Background / Paper Grain Texture Generator for FlipDesk's
 * non-destructive Eye-Comfort Workspace.
 */
import { BackdropTexturePreset, EyeComfortMode } from '../types/animation';

export interface BackdropTexturePresetDef {
  id: BackdropTexturePreset;
  label: string;
  description: string;
}

export const BACKDROP_TEXTURE_PRESETS: BackdropTexturePresetDef[] = [
  { id: 'none', label: 'None (Smooth)', description: 'Clean solid backdrop with zero texture' },
  { id: 'cold-press', label: 'Cold-Press Paper', description: 'Subtle organic watercolor tooth' },
  { id: 'sketchbook', label: 'Sketchbook Grain', description: 'Fine graphite-friendly paper fiber' },
  { id: 'canvas-weave', label: 'Canvas Weave', description: 'Woven linen painter texture' },
  { id: 'film-grain', label: 'Cel Film Grain', description: 'Warm analog animation stock' },
  { id: 'blueprint', label: 'Studio Grid Paper', description: 'Subtle drafting graph paper' },
];

export const EYE_COMFORT_BACKDROPS: Record<
  EyeComfortMode,
  { label: string; hex: string; description: string }
> = {
  slate: {
    label: 'Slate Gray',
    hex: '#4A4E54',
    description: 'Low-glare neutral mid-tone (zero eye strain)',
  },
  taupe: {
    label: 'Warm Taupe',
    hex: '#524C46',
    description: 'Warm sensory-friendly studio paper',
  },
  'dark-auto-invert': {
    label: 'Dark-Room Ink',
    hex: '#1E1E22',
    description: 'Charcoal canvas that shows black ink as soft light ink (exports true black)',
  },
  paper: {
    label: 'Paper Backdrop',
    hex: '#FFFFFF',
    description: 'Uses the project’s paper backdrop color directly',
  },
};

const tileCache = new Map<BackdropTexturePreset, string>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a cached, seamless 256x256 PNG overlay tile for the selected
 * background texture preset.
 */
export function getBackdropTextureDataUrl(
  preset: BackdropTexturePreset
): string | null {
  if (preset === 'none' || typeof document === 'undefined') return null;
  const cached = tileCache.get(preset);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (preset === 'cold-press') {
    const rng = mulberry32(711);
    for (let i = 0; i < 4200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 0.8 + rng() * 2.4;
      const light = rng() > 0.5;
      ctx.fillStyle = light
        ? `rgba(255,255,255,${(0.06 + rng() * 0.1).toFixed(3)})`
        : `rgba(0,0,0,${(0.06 + rng() * 0.1).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset === 'sketchbook') {
    const rng = mulberry32(822);
    for (let i = 0; i < 5200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const len = 1 + rng() * 5;
      ctx.fillStyle =
        rng() > 0.45
          ? `rgba(255,255,255,${(0.04 + rng() * 0.08).toFixed(3)})`
          : `rgba(0,0,0,${(0.05 + rng() * 0.09).toFixed(3)})`;
      ctx.fillRect(x, y, len, 1);
    }
  } else if (preset === 'canvas-weave') {
    const step = 8;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = alt ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
        ctx.fillStyle = alt ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(x, y, step, 1);
        ctx.fillRect(x, y, 1, step);
      }
    }
  } else if (preset === 'film-grain') {
    const rng = mulberry32(933);
    for (let i = 0; i < 9000; i++) {
      const x = Math.floor(rng() * size);
      const y = Math.floor(rng() * size);
      const bright = rng() > 0.5;
      ctx.fillStyle = bright
        ? `rgba(255,248,235,${(0.05 + rng() * 0.11).toFixed(3)})`
        : `rgba(18,16,22,${(0.05 + rng() * 0.11).toFixed(3)})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  } else if (preset === 'blueprint') {
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i + 0.5, 0);
      ctx.lineTo(i + 0.5, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i + 0.5);
      ctx.lineTo(size, i + 0.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(0.5, 0);
    ctx.lineTo(0.5, size);
    ctx.moveTo(0, 0.5);
    ctx.lineTo(size, 0.5);
    ctx.stroke();
  }

  const url = canvas.toDataURL('image/png');
  tileCache.set(preset, url);
  return url;
}
