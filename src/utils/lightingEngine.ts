/**
 * Dynamic 2D Lighting & Auto-Shading Engine for FlipDesk
 *
 * Renders:
 * 1. Soft directional/point cast shadows derived automatically from flat 2D layer silhouettes
 * 2. Automatic 2D Normal/Rim-Light edge highlights along light-facing character silhouettes
 * 3. Directional/radial surface tone gradients masked cleanly onto character layers
 * 4. Global ambient tint + volumetric Point, Directional/Sun, and Spotlight overlays
 */

import { LightingSettings, SceneLight } from '../types/animation';
import { evaluateLightAtFrame, EvaluatedLight } from './animationEngine';
import { hexToRgb } from './canvasUtils';

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

/**
 * Computes normalized light direction vector (from subject center toward light)
 * and attenuation factor for a given light at canvas coordinates (cx, cy).
 */
function computeLightVector(
  light: SceneLight,
  ev: EvaluatedLight,
  cx: number,
  cy: number
): { dx: number; dy: number; attenuation: number } {
  if (light.type === 'directional') {
    const rad = (ev.angle * Math.PI) / 180;
    // Direction vector pointing FROM subject TOWARD sun source
    return {
      dx: -Math.cos(rad),
      dy: -Math.sin(rad),
      attenuation: Math.max(0, ev.intensity),
    };
  }

  const vx = ev.x - cx;
  const vy = ev.y - cy;
  const dist = Math.hypot(vx, vy) || 1;
  const dx = vx / dist;
  const dy = vy / dist;
  const normDist = Math.min(1, dist / Math.max(60, ev.radius * 1.4));
  let attenuation =
    Math.pow(Math.max(0, 1 - normDist), Math.max(0.5, light.falloff)) *
    ev.intensity;

  if (light.type === 'spot') {
    const aimRad = (ev.angle * Math.PI) / 180;
    // Light-to-subject direction
    const l2sX = -dx;
    const l2sY = -dy;
    const dot = l2sX * Math.cos(aimRad) + l2sY * Math.sin(aimRad);
    const halfConeCos = Math.cos(((ev.coneAngle * 0.5) * Math.PI) / 180);
    if (dot < halfConeCos) {
      attenuation *= Math.max(0, (dot - (halfConeCos - 0.18)) / 0.18);
    }
  }

  return { dx, dy, attenuation: Math.max(0, Math.min(2, attenuation)) };
}

/**
 * Renders automatic cast shadows, volumetric surface tone shading, and silhouette rim highlights
 * directly from a flat 2D layer canvas onto targetCtx.
 */
export function renderLayerAutoShading(
  targetCtx: CanvasRenderingContext2D,
  layerCanvas: HTMLCanvasElement,
  lighting: LightingSettings,
  timelineFrame: number
): void {
  if (!lighting.enabled) return;
  const activeLights = lighting.lights.filter((l) => l.enabled);
  if (activeLights.length === 0) return;

  const w = layerCanvas.width;
  const h = layerCanvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;

  // Reusable scratch canvas for silhouette masking
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const sctx = scratch.getContext('2d');
  if (!sctx) return;

  // 1. Cast Soft Shadows away from each shadow-casting light
  if (lighting.shadowStrength > 0.01) {
    for (const light of activeLights) {
      if (!light.castShadow) continue;
      const ev = evaluateLightAtFrame(light, timelineFrame);
      const { dx, dy, attenuation } = computeLightVector(light, ev, cx, cy);
      if (attenuation <= 0.04) continue;

      const offsetDist = lighting.shadowLength * Math.min(1.4, 0.65 + attenuation * 0.45);
      const sx = -dx * offsetDist;
      const sy = -dy * offsetDist;

      sctx.clearRect(0, 0, w, h);
      sctx.globalCompositeOperation = 'source-over';
      sctx.drawImage(layerCanvas, 0, 0);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = lighting.ambientColor || '#0D1322';
      sctx.fillRect(0, 0, w, h);

      targetCtx.save();
      targetCtx.globalAlpha = Math.min(
        0.75,
        lighting.shadowStrength * Math.min(1, attenuation)
      );
      targetCtx.filter = `blur(${Math.max(3, Math.round(lighting.shadowLength * 0.35))}px)`;
      targetCtx.drawImage(scratch, sx, sy);
      targetCtx.restore();
    }
  }

  // 2. Surface Tone Shading & 2D Normal Rim-Light Highlights (clipped to layer alpha)
  for (const light of activeLights) {
    const ev = evaluateLightAtFrame(light, timelineFrame);
    const { dx, dy, attenuation } = computeLightVector(light, ev, cx, cy);
    if (attenuation <= 0.04) continue;

    // 2a. Soft volumetric surface tone wash across the silhouette
    sctx.clearRect(0, 0, w, h);
    sctx.globalCompositeOperation = 'source-over';
    sctx.drawImage(layerCanvas, 0, 0);
    sctx.globalCompositeOperation = 'source-in';

    if (light.type === 'directional') {
      const span = Math.max(w, h) * 0.55;
      const grad = sctx.createLinearGradient(
        cx + dx * span,
        cy + dy * span,
        cx - dx * span,
        cy - dy * span
      );
      grad.addColorStop(0, rgba(ev.color, Math.min(0.42, 0.24 * attenuation)));
      grad.addColorStop(0.55, rgba(ev.color, 0));
      grad.addColorStop(1, rgba(lighting.ambientColor, Math.min(0.36, 0.22 * (1 - lighting.ambientIntensity + 0.3))));
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, w, h);
    } else {
      const grad = sctx.createRadialGradient(
        ev.x,
        ev.y,
        4,
        ev.x,
        ev.y,
        Math.max(60, ev.radius)
      );
      grad.addColorStop(0, rgba(ev.color, Math.min(0.55, 0.34 * attenuation)));
      grad.addColorStop(0.65, rgba(ev.color, Math.min(0.16, 0.1 * attenuation)));
      grad.addColorStop(1, rgba(ev.color, 0));
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, w, h);
    }

    targetCtx.save();
    targetCtx.globalCompositeOperation = 'source-over';
    targetCtx.drawImage(scratch, 0, 0);
    targetCtx.restore();

    // 2b. Auto-Generated Silhouette Rim Highlight (Edge-Normal Shader)
    if (light.castRimLight && lighting.rimStrength > 0.02) {
      const rimThickness = Math.max(3, Math.min(18, Math.round(4 + lighting.rimStrength * 7)));
      // Offset silhouette opposite the light direction, then subtract it from original silhouette
      // leaving ONLY the crisp outer rim facing the light source!
      sctx.clearRect(0, 0, w, h);
      sctx.globalCompositeOperation = 'source-over';
      sctx.drawImage(layerCanvas, 0, 0);
      sctx.globalCompositeOperation = 'destination-out';
      sctx.drawImage(layerCanvas, -dx * rimThickness, -dy * rimThickness);
      sctx.globalCompositeOperation = 'source-in';

      if (light.type === 'point' || light.type === 'spot') {
        const rimGrad = sctx.createRadialGradient(
          ev.x,
          ev.y,
          4,
          ev.x,
          ev.y,
          Math.max(80, ev.radius * 1.25)
        );
        rimGrad.addColorStop(0, rgba(ev.color, 1));
        rimGrad.addColorStop(0.75, rgba(ev.color, 0.5));
        rimGrad.addColorStop(1, rgba(ev.color, 0.05));
        sctx.fillStyle = rimGrad;
      } else {
        sctx.fillStyle = ev.color;
      }
      sctx.fillRect(0, 0, w, h);

      targetCtx.save();
      targetCtx.globalCompositeOperation = 'screen';
      targetCtx.globalAlpha = Math.min(1, lighting.rimStrength * 0.72 * Math.min(1.3, attenuation));
      targetCtx.filter = 'blur(1.2px)';
      targetCtx.drawImage(scratch, 0, 0);
      targetCtx.restore();
    }
  }
}

/**
 * Renders the global scene lighting atmosphere pass:
 * - Ambient shadow/tint veil carved open by active lights (multiply)
 * - Additive Point / Sun / Spotlight volumetric light cones & blooms (screen)
 */
export function renderSceneLightingOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lighting: LightingSettings | undefined,
  timelineFrame: number
): void {
  if (!lighting || !lighting.enabled) return;
  const activeLights = lighting.lights.filter((l) => l.enabled);

  // 1. Ambient darkness / mood mask carved by light pools
  const darkness = Math.max(0, Math.min(0.88, 1 - lighting.ambientIntensity));
  if (darkness > 0.02) {
    const mask = document.createElement('canvas');
    mask.width = width;
    mask.height = height;
    const mctx = mask.getContext('2d');
    if (mctx) {
      mctx.fillStyle = rgba(lighting.ambientColor || '#151B2E', darkness);
      mctx.fillRect(0, 0, width, height);

      // Punch out ambient shadow where lights illuminate the scene
      mctx.globalCompositeOperation = 'destination-out';
      for (const light of activeLights) {
        const ev = evaluateLightAtFrame(light, timelineFrame);
        if (ev.intensity <= 0.02) continue;

        if (light.type === 'point') {
          const r = Math.max(40, ev.radius);
          const grad = mctx.createRadialGradient(ev.x, ev.y, 0, ev.x, ev.y, r);
          grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, ev.intensity * 0.92)})`);
          grad.addColorStop(0.55, `rgba(0,0,0,${Math.min(0.75, ev.intensity * 0.45)})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          mctx.fillStyle = grad;
          mctx.beginPath();
          mctx.arc(ev.x, ev.y, r, 0, Math.PI * 2);
          mctx.fill();
        } else if (light.type === 'spot') {
          drawSpotCone(mctx, ev, `rgba(0,0,0,${Math.min(1, ev.intensity * 0.95)})`, 'rgba(0,0,0,0)');
        } else if (light.type === 'directional') {
          const rad = (ev.angle * Math.PI) / 180;
          const dx = Math.cos(rad);
          const dy = Math.sin(rad);
          const diag = Math.hypot(width, height) * 0.65;
          const grad = mctx.createLinearGradient(
            width * 0.5 - dx * diag,
            height * 0.5 - dy * diag,
            width * 0.5 + dx * diag,
            height * 0.5 + dy * diag
          );
          grad.addColorStop(0, `rgba(0,0,0,${Math.min(0.9, ev.intensity * 0.72)})`);
          grad.addColorStop(0.65, `rgba(0,0,0,${Math.min(0.35, ev.intensity * 0.25)})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          mctx.fillStyle = grad;
          mctx.fillRect(0, 0, width, height);
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(mask, 0, 0);
      ctx.restore();
    }
  }

  // 2. Additive Colored Light Blooms & Spotlight Beams
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const light of activeLights) {
    const ev = evaluateLightAtFrame(light, timelineFrame);
    if (ev.intensity <= 0.02) continue;

    if (light.type === 'point') {
      const r = Math.max(40, ev.radius);
      const grad = ctx.createRadialGradient(ev.x, ev.y, 0, ev.x, ev.y, r);
      grad.addColorStop(0, rgba(ev.color, Math.min(0.55, ev.intensity * 0.38)));
      grad.addColorStop(0.45, rgba(ev.color, Math.min(0.24, ev.intensity * 0.16)));
      grad.addColorStop(1, rgba(ev.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ev.x, ev.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (light.type === 'spot') {
      drawSpotCone(
        ctx,
        ev,
        rgba(ev.color, Math.min(0.55, ev.intensity * 0.36)),
        rgba(ev.color, 0)
      );
    } else if (light.type === 'directional') {
      const rad = (ev.angle * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const diag = Math.hypot(width, height) * 0.65;
      const grad = ctx.createLinearGradient(
        width * 0.5 - dx * diag,
        height * 0.5 - dy * diag,
        width * 0.5 + dx * diag,
        height * 0.5 + dy * diag
      );
      grad.addColorStop(0, rgba(ev.color, Math.min(0.35, ev.intensity * 0.24)));
      grad.addColorStop(0.55, rgba(ev.color, Math.min(0.1, ev.intensity * 0.06)));
      grad.addColorStop(1, rgba(ev.color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }
  ctx.restore();
}

function drawSpotCone(
  ctx: CanvasRenderingContext2D,
  ev: EvaluatedLight,
  innerColor: string,
  outerColor: string
): void {
  const rad = (ev.angle * Math.PI) / 180;
  const halfCone = ((ev.coneAngle * 0.5) * Math.PI) / 180;
  const r = Math.max(80, ev.radius);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ev.x, ev.y);
  ctx.arc(ev.x, ev.y, r, rad - halfCone, rad + halfCone);
  ctx.closePath();

  const grad = ctx.createRadialGradient(ev.x, ev.y, 6, ev.x, ev.y, r);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.65, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}
