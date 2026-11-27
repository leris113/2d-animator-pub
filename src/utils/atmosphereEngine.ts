/**
 * Deterministic Environment & Atmosphere Overlay Generators for FlipDesk:
 * - Drifting Fog (layered soft mist clouds drifting with wind)
 * - Dust Motes (bokeh floating particles with gentle curl currents & twinkle)
 * - Rain (depth-layered wind-angled streaks + subtle ground splashes)
 * - God Rays (animated diagonal volumetric light shafts)
 *
 * All animations are deterministic functions of (timelineFrame / fps) so
 * scrubbing, playback, and GIF/WebM/PNG exports match identically.
 */

import { AtmosphereEffect } from '../types/animation';
import { hexToRgb } from './canvasUtils';

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function wrap(val: number, max: number): number {
  return ((val % max) + max) % max;
}

export function renderAtmosphereEffects(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effects: AtmosphereEffect[] | undefined,
  timelineFrame: number,
  fps: number
): void {
  if (!effects || effects.length === 0) return;
  const timeSec = timelineFrame / Math.max(1, fps);

  for (const fx of effects) {
    if (!fx.enabled || fx.opacity <= 0.01) continue;
    switch (fx.type) {
      case 'fog':
        renderDriftingFog(ctx, width, height, fx, timeSec);
        break;
      case 'godrays':
        renderGodRays(ctx, width, height, fx, timeSec);
        break;
      case 'dust':
        renderDustMotes(ctx, width, height, fx, timeSec);
        break;
      case 'rain':
        renderRain(ctx, width, height, fx, timeSec);
        break;
    }
  }
}

function renderDriftingFog(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fx: AtmosphereEffect,
  timeSec: number
): void {
  const windRad = (fx.windAngle * Math.PI) / 180;
  const vx = Math.cos(windRad) * 68 * fx.speed;
  const vy = Math.sin(windRad) * 24 * fx.speed;
  const puffCount = Math.max(6, Math.round(8 + fx.density * 20));
  const spanW = width * 1.6;
  const spanH = height * 1.4;

  ctx.save();
  for (let i = 0; i < puffCount; i++) {
    const seedX = hash01(i * 13.7 + 1) * spanW;
    const seedY = hash01(i * 29.3 + 2) * spanH;
    const depth = 0.45 + hash01(i * 41.1 + 3) * 0.9;
    const radius = (130 + hash01(i * 53.9 + 4) * 210) * fx.scale * (width / 1280);

    const x = wrap(seedX + timeSec * vx * depth, spanW) - width * 0.3;
    const y =
      wrap(
        seedY + timeSec * vy * depth + Math.sin(timeSec * 0.6 + i) * 18,
        spanH
      ) -
      height * 0.2;

    const alpha = fx.opacity * (0.22 + hash01(i * 71.3) * 0.28);
    const grad = ctx.createRadialGradient(x, y, radius * 0.1, x, y, radius);
    grad.addColorStop(0, rgba(fx.color, alpha));
    grad.addColorStop(0.55, rgba(fx.color, alpha * 0.48));
    grad.addColorStop(1, rgba(fx.color, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 1.55, radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderDustMotes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fx: AtmosphereEffect,
  timeSec: number
): void {
  const windRad = (fx.windAngle * Math.PI) / 180;
  const vx = Math.cos(windRad) * 42 * fx.speed;
  const vy = Math.sin(windRad) * 32 * fx.speed - 8 * fx.speed;
  const count = Math.max(18, Math.round(24 + fx.density * 130));
  const pad = 40;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const sx = hash01(i * 17.3 + 5) * (width + pad * 2);
    const sy = hash01(i * 31.7 + 9) * (height + pad * 2);
    const depth = 0.35 + hash01(i * 47.9 + 11) * 0.85;
    const phase = hash01(i * 67.1) * Math.PI * 2;
    const r = (1.6 + hash01(i * 83.3) * 4.4) * fx.scale * depth;

    const x =
      wrap(sx + timeSec * vx * depth + Math.sin(timeSec * 0.9 + phase) * 16, width + pad * 2) -
      pad;
    const y =
      wrap(sy + timeSec * vy * depth + Math.cos(timeSec * 0.7 + phase) * 12, height + pad * 2) -
      pad;

    const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 2.4 + phase * 2);
    const alpha = fx.opacity * twinkle * (0.4 + depth * 0.55);

    const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
    grad.addColorStop(0, rgba(fx.color, alpha));
    grad.addColorStop(0.5, rgba(fx.color, alpha * 0.4));
    grad.addColorStop(1, rgba(fx.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderRain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fx: AtmosphereEffect,
  timeSec: number
): void {
  // windAngle = 0 means straight down; negative leans left-to-right, positive right-to-left
  const tiltRad = (fx.windAngle * Math.PI) / 180;
  const fallSpeed = 760 * fx.speed * (height / 720);
  const dxPerSec = Math.sin(tiltRad) * fallSpeed;
  const dyPerSec = Math.cos(tiltRad) * fallSpeed;
  const dropCount = Math.max(40, Math.round(50 + fx.density * 260));
  const spanW = width * 1.4;
  const spanH = height * 1.3;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < dropCount; i++) {
    const depth = 0.4 + hash01(i * 19.7 + 3) * 0.85;
    const sx = hash01(i * 23.1 + 7) * spanW;
    const sy = hash01(i * 37.9 + 13) * spanH;

    const x = wrap(sx + timeSec * dxPerSec * depth, spanW) - width * 0.2;
    const y = wrap(sy + timeSec * dyPerSec * depth, spanH) - height * 0.15;

    const len = (18 + hash01(i * 59.3) * 28) * fx.scale * depth;
    const ex = x + Math.sin(tiltRad) * len;
    const ey = y + Math.cos(tiltRad) * len;

    ctx.strokeStyle = rgba(fx.color, fx.opacity * (0.28 + depth * 0.58));
    ctx.lineWidth = Math.max(0.8, 1.8 * depth * fx.scale);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Subtle ground splash ellipses near bottom of frame
    if (y > height * 0.86 && hash01(i * 97.1) > 0.72) {
      const splashPhase = wrap(timeSec * 3.5 + hash01(i * 11.3), 1);
      const sr = (3 + splashPhase * 12) * fx.scale * depth;
      ctx.strokeStyle = rgba(fx.color, fx.opacity * (1 - splashPhase) * 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(ex, height * (0.89 + hash01(i * 101.7) * 0.08), sr, sr * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function renderGodRays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fx: AtmosphereEffect,
  timeSec: number
): void {
  const rayCount = Math.max(3, Math.round(3 + fx.density * 8));
  const angleRad = ((90 - fx.windAngle) * Math.PI) / 180;
  const dirX = Math.cos(angleRad);
  const dirY = Math.sin(angleRad);
  const perpX = -dirY;
  const perpY = dirX;
  const length = Math.hypot(width, height) * 1.25;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  for (let i = 0; i < rayCount; i++) {
    const t = (i + 0.5) / rayCount;
    const drift = Math.sin(timeSec * fx.speed * 0.65 + i * 1.7) * (width * 0.06);
    const originX = width * (0.05 + t * 0.9) + drift - dirX * (height * 0.25);
    const originY = -height * 0.15;

    const topHalfW = (22 + hash01(i * 29.1) * 34) * fx.scale;
    const botHalfW = topHalfW * (2.6 + hash01(i * 43.7) * 1.8);

    const shimmer = 0.58 + 0.42 * Math.sin(timeSec * fx.speed * 1.2 + i * 2.3);
    const alpha = fx.opacity * shimmer * (0.28 + hash01(i * 61.9) * 0.25);

    const endX = originX + dirX * length;
    const endY = originY + dirY * length;

    const grad = ctx.createLinearGradient(originX, originY, endX, endY);
    grad.addColorStop(0, rgba(fx.color, alpha));
    grad.addColorStop(0.55, rgba(fx.color, alpha * 0.45));
    grad.addColorStop(1, rgba(fx.color, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(originX - perpX * topHalfW, originY - perpY * topHalfW);
    ctx.lineTo(originX + perpX * topHalfW, originY + perpY * topHalfW);
    ctx.lineTo(endX + perpX * botHalfW, endY + perpY * botHalfW);
    ctx.lineTo(endX - perpX * botHalfW, endY - perpY * botHalfW);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
