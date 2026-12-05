/**
 * Real-Time Blur & Optical FX Brush Engine for FlipDesk.
 * Supports:
 * - Gaussian Blur (smooth localized optical blur)
 * - Bokeh (creamy lens bokeh bloom + aperture highlight discs)
 * - Chrome (chromatic aberration RGB prism split + metallic specular sheen)
 * - Motion Blur (directional velocity-aligned smear along stroke)
 * - Smudge (painterly pixel-pulling blend)
 */
import { BlurBrushMode } from '../types/animation';

export interface BlurDabOptions {
  mode: BlurBrushMode;
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  size: number;
  strength: number; // 0.1 to 1
}

/**
 * Applies a single feathered FX brush dab onto `ctx` at `(x, y)`.
 * Operates strictly on a tight padded ROI for 60–120 FPS responsiveness.
 */
export function applyBlurBrushDab(
  ctx: CanvasRenderingContext2D,
  opts: BlurDabOptions
): void {
  const { mode, x, y, prevX, prevY, size, strength } = opts;
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const r = Math.max(4, size * 0.5);
  const str = Math.max(0.08, Math.min(1, strength));
  const pad = Math.ceil(r * 0.65) + 16;

  const rx0 = Math.max(0, Math.floor(x - r - pad));
  const ry0 = Math.max(0, Math.floor(y - r - pad));
  const rx1 = Math.min(cw, Math.ceil(x + r + pad));
  const ry1 = Math.min(ch, Math.ceil(y + r + pad));
  const rw = rx1 - rx0;
  const rh = ry1 - ry0;
  if (rw < 4 || rh < 4) return;

  const lx = x - rx0;
  const ly = y - ry0;

  // Scratch canvas for processed ROI
  const src = document.createElement('canvas');
  src.width = rw;
  src.height = rh;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  if (!sctx) return;
  sctx.drawImage(ctx.canvas, rx0, ry0, rw, rh, 0, 0, rw, rh);

  const fx = document.createElement('canvas');
  fx.width = rw;
  fx.height = rh;
  const fctx = fx.getContext('2d', { willReadFrequently: true });
  if (!fctx) return;

  if (mode === 'gaussian') {
    const blurPx = Math.max(1.5, r * 0.24 * str + 1.5);
    fctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    fctx.drawImage(src, 0, 0);
    fctx.filter = 'none';
  } else if (mode === 'bokeh') {
    // 1. Creamy optical defocus base
    const baseBlur = Math.max(2, r * 0.28 * str + 2);
    fctx.filter = `blur(${baseBlur.toFixed(1)}px)`;
    fctx.drawImage(src, 0, 0);
    fctx.filter = 'none';

    // 2. Sample bright / colorful pixels inside the brush circle and stamp soft circular bokeh discs
    const data = sctx.getImageData(0, 0, rw, rh).data;
    const discRadius = Math.max(3, r * (0.14 + str * 0.14));
    const step = Math.max(4, Math.floor(discRadius * 0.95));

    fctx.save();
    fctx.globalCompositeOperation = 'lighter';
    for (let py = Math.max(0, Math.floor(ly - r)); py < Math.min(rh, Math.ceil(ly + r)); py += step) {
      for (let px = Math.max(0, Math.floor(lx - r)); px < Math.min(rw, Math.ceil(lx + r)); px += step) {
        const d = Math.hypot(px - lx, py - ly);
        if (d > r * 0.85) continue;
        const idx = (py * rw + px) * 4;
        const a = data[idx + 3];
        if (a < 30) continue;
        const cr = data[idx];
        const cg = data[idx + 1];
        const cb = data[idx + 2];
        const lum = (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255;
        if (lum < 0.28) continue;

        const falloff = 1 - d / r;
        const alpha = Math.min(0.45, lum * str * falloff * 0.36);
        const grad = fctx.createRadialGradient(px, py, discRadius * 0.2, px, py, discRadius);
        grad.addColorStop(0, `rgba(${cr},${cg},${cb},${(alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(0.78, `rgba(${Math.min(255, cr + 28)},${Math.min(255, cg + 28)},${Math.min(255, cb + 28)},${alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        fctx.fillStyle = grad;
        fctx.beginPath();
        fctx.arc(px, py, discRadius, 0, Math.PI * 2);
        fctx.fill();
      }
    }
    fctx.restore();
  } else if (mode === 'chrome') {
    // Chromatic Aberration + Glossy Chrome Metallic Specular Response
    const shift = Math.max(1.5, Math.round(r * 0.14 * str + 1.5));
    const srcData = sctx.getImageData(0, 0, rw, rh);
    const out = fctx.createImageData(rw, rh);
    const sd = srcData.data;
    const od = out.data;

    for (let py = 0; py < rh; py++) {
      for (let px = 0; px < rw; px++) {
        const i = (py * rw + px) * 4;
        const rx = Math.max(0, Math.min(rw - 1, px - shift));
        const bx = Math.max(0, Math.min(rw - 1, px + shift));
        const ri = (py * rw + rx) * 4;
        const bi = (py * rw + bx) * 4;

        const a = Math.max(sd[i + 3], Math.round((sd[ri + 3] + sd[bi + 3]) * 0.5));
        if (a === 0) continue;

        // Metallic S-curve chrome sheen + RGB prism separation
        const rVal = sd[ri];
        const gVal = sd[i + 1];
        const bVal = sd[bi + 2];
        const luma = (rVal * 0.3 + gVal * 0.59 + bVal * 0.11) / 255;
        const chromeBoost = Math.sin(luma * Math.PI * 2.2) * 32 * str;

        od[i] = Math.max(0, Math.min(255, Math.round(rVal + chromeBoost)));
        od[i + 1] = Math.max(0, Math.min(255, Math.round(gVal + chromeBoost * 1.1)));
        od[i + 2] = Math.max(0, Math.min(255, Math.round(bVal + chromeBoost * 1.25)));
        od[i + 3] = a;
      }
    }
    fctx.putImageData(out, 0, 0);
    // Subtle specular bloom pass
    const bloom = document.createElement('canvas');
    bloom.width = rw;
    bloom.height = rh;
    const bctx = bloom.getContext('2d')!;
    bctx.filter = `blur(${Math.max(1, shift * 0.65).toFixed(1)}px)`;
    bctx.drawImage(fx, 0, 0);
    fctx.save();
    fctx.globalAlpha = 0.45 * str;
    fctx.globalCompositeOperation = 'screen';
    fctx.drawImage(bloom, 0, 0);
    fctx.restore();
  } else if (mode === 'motion') {
    // Directional multi-tap smear aligned with pointer movement vector
    const dx = prevX !== undefined ? x - prevX : 1;
    const dy = prevY !== undefined ? y - prevY : 0;
    const mag = Math.hypot(dx, dy);
    const ux = mag > 0.2 ? dx / mag : 1;
    const uy = mag > 0.2 ? dy / mag : 0;
    const dist = Math.max(4, r * 0.45 * str);
    const taps = 9;

    fctx.save();
    for (let t = 0; t < taps; t++) {
      const frac = (t / (taps - 1)) - 0.5;
      fctx.globalAlpha = 1 / taps;
      fctx.drawImage(src, frac * ux * dist, frac * uy * dist);
    }
    fctx.restore();
  } else if (mode === 'smudge') {
    // Pull pixels from previous pointer position forward into current position
    const dx = prevX !== undefined ? x - prevX : 0;
    const dy = prevY !== undefined ? y - prevY : 0;
    const shiftX = Math.max(-r * 0.5, Math.min(r * 0.5, dx));
    const shiftY = Math.max(-r * 0.5, Math.min(r * 0.5, dy));
    fctx.filter = `blur(${Math.max(0.8, r * 0.06).toFixed(1)}px)`;
    fctx.drawImage(src, shiftX, shiftY);
    fctx.filter = 'none';
  }

  // Feather-mask the processed ROI into a circular brush dab
  const mask = document.createElement('canvas');
  mask.width = rw;
  mask.height = rh;
  const mctx = mask.getContext('2d');
  if (!mctx) return;

  mctx.drawImage(fx, 0, 0);
  mctx.globalCompositeOperation = 'destination-in';
  const radGrad = mctx.createRadialGradient(lx, ly, r * 0.15, lx, ly, r);
  const blendAlpha = mode === 'smudge' ? Math.min(0.85, 0.35 + str * 0.5) : Math.min(0.95, 0.38 + str * 0.55);
  radGrad.addColorStop(0, `rgba(0,0,0,${blendAlpha.toFixed(3)})`);
  radGrad.addColorStop(0.65, `rgba(0,0,0,${(blendAlpha * 0.72).toFixed(3)})`);
  radGrad.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = radGrad;
  mctx.fillRect(0, 0, rw, rh);

  // For gaussian/bokeh/chrome/motion, blend cleanly over target pixels inside feathered circle
  ctx.save();
  ctx.drawImage(mask, rx0, ry0);
  ctx.restore();
}
