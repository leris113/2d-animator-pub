import {
  AnimationFrame,
  BrushPreset,
  LayerMeta,
  Point,
  ShapeType,
} from '../types/animation';
import { renderFlipaClipBrushStroke } from './brushRenderer';

/**
 * Loads a data URL into an HTMLImageElement.
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Generates a unique short ID.
 */
export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Converts hex color (#RRGGBB) to [r, g, b].
 */
export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Converts RGB to #RRGGBB hex.
 */
export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Converts HSV (h: 0-360, s: 0-1, v: 0-1) to hex.
 */
export function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Converts hex to HSV (h: 0-360, s: 0-1, v: 0-1).
 */
export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const [rRaw, gRaw, bRaw] = hexToRgb(hex);
  const r = rRaw / 255;
  const g = gRaw / 255;
  const b = bRaw / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

/**
 * Renders a smooth stroke from a list of points onto a 2D context
 * using the 40-brush FlipaClip stroke engine.
 */
export function drawStrokeOnContext(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  options: {
    color: string;
    size: number;
    opacity: number;
    preset: BrushPreset;
    hardness?: number;
    spacing?: number;
    jitter?: number;
    isEraser?: boolean;
    eraserHardness?: number;
  }
): void {
  renderFlipaClipBrushStroke(ctx, points, options);
}

/**
 * Draws a geometric shape (line, rect, ellipse, arrow) on a canvas context.
 */
export function drawShapeOnContext(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  options: {
    shapeType: ShapeType;
    color: string;
    strokeWidth: number;
    filled: boolean;
    opacity: number;
    constrain?: boolean;
  }
): void {
  const { shapeType, color, strokeWidth, filled, opacity, constrain = false } = options;
  let ex = end.x;
  let ey = end.y;

  if (constrain) {
    const dx = ex - start.x;
    const dy = ey - start.y;
    if (shapeType === 'line' || shapeType === 'arrow') {
      const angle = Math.atan2(dy, dx);
      const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const dist = Math.hypot(dx, dy);
      ex = start.x + Math.cos(snapped) * dist;
      ey = start.y + Math.sin(snapped) * dist;
    } else {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      ex = start.x + Math.sign(dx || 1) * side;
      ey = start.y + Math.sign(dy || 1) * side;
    }
  }

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (shapeType === 'line') {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  } else if (shapeType === 'arrow') {
    const angle = Math.atan2(ey - start.y, ex - start.x);
    const headLen = Math.max(14, strokeWidth * 3.5);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(
      ex - headLen * Math.cos(angle - Math.PI / 6),
      ey - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(ex, ey);
    ctx.lineTo(
      ex - headLen * Math.cos(angle + Math.PI / 6),
      ey - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  } else if (shapeType === 'rect') {
    const x = Math.min(start.x, ex);
    const y = Math.min(start.y, ey);
    const w = Math.abs(ex - start.x);
    const h = Math.abs(ey - start.y);
    if (filled) {
      ctx.fillRect(x, y, w, h);
    } else {
      ctx.strokeRect(x, y, w, h);
    }
  } else if (shapeType === 'ellipse') {
    const cx = (start.x + ex) * 0.5;
    const cy = (start.y + ey) * 0.5;
    const rx = Math.abs(ex - start.x) * 0.5;
    const ry = Math.abs(ey - start.y) * 0.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    if (filled) ctx.fill();
    else ctx.stroke();
  }

  ctx.restore();
}

/**
 * High-speed scanline flood fill on a 2D canvas context.
 * Uses a 1px anti-alias bleed expansion so hand-drawn line art fills cleanly without white halos.
 */
export function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  fillOpacity: number,
  tolerance = 36
): boolean {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return false;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  const [fr, fg, fb] = hexToRgb(fillHex);
  const fa = Math.round(Math.max(0, Math.min(1, fillOpacity)) * 255);

  const startIdx = (sy * width + sx) * 4;
  const tr = data[startIdx];
  const tg = data[startIdx + 1];
  const tb = data[startIdx + 2];
  const ta = data[startIdx + 3];

  // If clicking on virtually identical color, no-op
  if (
    Math.abs(tr - fr) <= 2 &&
    Math.abs(tg - fg) <= 2 &&
    Math.abs(tb - fb) <= 2 &&
    Math.abs(ta - fa) <= 2
  ) {
    return false;
  }

  const visited = new Uint8Array(width * height);
  const tolSq = tolerance * tolerance * 3.2;

  const matchesTarget = (pixelOffset: number): boolean => {
    const i = pixelOffset * 4;
    const dr = data[i] - tr;
    const dg = data[i + 1] - tg;
    const db = data[i + 2] - tb;
    const da = data[i + 3] - ta;
    // Special case: transparent background region
    if (ta < 20) {
      return data[i + 3] <= Math.max(24, tolerance * 2.2);
    }
    return dr * dr + dg * dg + db * db + da * da <= tolSq;
  };

  const stack: number[] = [sx, sy];
  const filledPixels: number[] = [];

  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;

    let rowOffset = y * width;
    while (x >= 0 && !visited[rowOffset + x] && matchesTarget(rowOffset + x)) {
      x--;
    }
    x++;

    let spanAbove = false;
    let spanBelow = false;

    while (x < width && !visited[rowOffset + x] && matchesTarget(rowOffset + x)) {
      const pIdx = rowOffset + x;
      visited[pIdx] = 1;
      filledPixels.push(pIdx);

      const dIdx = pIdx * 4;
      data[dIdx] = fr;
      data[dIdx + 1] = fg;
      data[dIdx + 2] = fb;
      data[dIdx + 3] = fa;

      if (y > 0) {
        const upIdx = pIdx - width;
        const upMatch = !visited[upIdx] && matchesTarget(upIdx);
        if (!spanAbove && upMatch) {
          stack.push(x, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }

      if (y < height - 1) {
        const downIdx = pIdx + width;
        const downMatch = !visited[downIdx] && matchesTarget(downIdx);
        if (!spanBelow && downMatch) {
          stack.push(x, y + 1);
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }

      x++;
    }
  }

  if (filledPixels.length === 0) return false;

  // Soft 1-pixel fringe expansion into semi-transparent anti-aliased stroke edges
  for (let k = 0; k < filledPixels.length; k++) {
    const p = filledPixels[k];
    const px = p % width;
    const py = (p - px) / width;
    const neighbors = [
      px > 0 ? p - 1 : -1,
      px < width - 1 ? p + 1 : -1,
      py > 0 ? p - width : -1,
      py < height - 1 ? p + width : -1,
    ];
    for (const n of neighbors) {
      if (n >= 0 && !visited[n]) {
        const ni = n * 4;
        const na = data[ni + 3];
        // Blend behind semi-transparent anti-aliased edge pixels
        if (na > 0 && na < 220) {
          const alphaNorm = na / 255;
          data[ni] = Math.round(data[ni] * alphaNorm + fr * (1 - alphaNorm));
          data[ni + 1] = Math.round(data[ni + 1] * alphaNorm + fg * (1 - alphaNorm));
          data[ni + 2] = Math.round(data[ni + 2] * alphaNorm + fb * (1 - alphaNorm));
          data[ni + 3] = Math.min(255, Math.max(na, fa));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return true;
}

/**
 * Flood fill using a separate reference canvas (e.g. all visible layers + vector outlines)
 * to determine region boundaries while writing pixels onto targetCtx.
 */
export function floodFillWithReference(
  targetCtx: CanvasRenderingContext2D,
  referenceCtx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  fillOpacity: number,
  tolerance = 36
): boolean {
  const width = targetCtx.canvas.width;
  const height = targetCtx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return false;

  const refData = referenceCtx.getImageData(0, 0, width, height).data;
  const targetImg = targetCtx.getImageData(0, 0, width, height);
  const tData = targetImg.data;

  const [fr, fg, fb] = hexToRgb(fillHex);
  const fa = Math.round(Math.max(0, Math.min(1, fillOpacity)) * 255);

  const startIdx = (sy * width + sx) * 4;
  const tr = refData[startIdx];
  const tg = refData[startIdx + 1];
  const tb = refData[startIdx + 2];
  const ta = refData[startIdx + 3];

  const visited = new Uint8Array(width * height);
  const tolSq = tolerance * tolerance * 3.2;

  const matchesRef = (pixelOffset: number): boolean => {
    const i = pixelOffset * 4;
    if (ta < 20) {
      return refData[i + 3] <= Math.max(24, tolerance * 2.2);
    }
    const dr = refData[i] - tr;
    const dg = refData[i + 1] - tg;
    const db = refData[i + 2] - tb;
    const da = refData[i + 3] - ta;
    return dr * dr + dg * dg + db * db + da * da <= tolSq;
  };

  const stack: number[] = [sx, sy];
  let filledCount = 0;

  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    const rowOffset = y * width;

    while (x >= 0 && !visited[rowOffset + x] && matchesRef(rowOffset + x)) {
      x--;
    }
    x++;

    let spanAbove = false;
    let spanBelow = false;

    while (x < width && !visited[rowOffset + x] && matchesRef(rowOffset + x)) {
      const pIdx = rowOffset + x;
      visited[pIdx] = 1;
      filledCount++;

      const dIdx = pIdx * 4;
      tData[dIdx] = fr;
      tData[dIdx + 1] = fg;
      tData[dIdx + 2] = fb;
      tData[dIdx + 3] = fa;

      if (y > 0) {
        const upIdx = pIdx - width;
        const upMatch = !visited[upIdx] && matchesRef(upIdx);
        if (!spanAbove && upMatch) {
          stack.push(x, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }
      if (y < height - 1) {
        const downIdx = pIdx + width;
        const downMatch = !visited[downIdx] && matchesRef(downIdx);
        if (!spanBelow && downMatch) {
          stack.push(x, y + 1);
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }
      x++;
    }
  }

  if (filledCount === 0) return false;
  targetCtx.putImageData(targetImg, 0, 0);
  return true;
}

/**
 * Renders an array of editable VectorStrokes onto a 2D context,
 * dynamically resolving Linked Color Swatches.
 */
export function renderVectorStrokesOnContext(
  ctx: CanvasRenderingContext2D,
  strokes: import('../types/animation').VectorStroke[] | undefined,
  layerId: string,
  linkedSwatches?: import('../types/animation').LinkedSwatch[]
): void {
  if (!strokes || strokes.length === 0) return;
  for (const s of strokes) {
    if (s.layerId !== layerId) continue;
    let resolvedColor = s.color;
    if (s.swatchId && linkedSwatches) {
      const found = linkedSwatches.find((sw) => sw.id === s.swatchId);
      if (found) resolvedColor = found.hex;
    }
    renderFlipaClipBrushStroke(ctx, s.points, {
      color: resolvedColor,
      size: s.size,
      opacity: s.opacity,
      preset: s.preset,
      hardness: s.hardness,
      spacing: s.spacing,
      jitter: s.jitter,
    });
  }
}

/**
 * Resolves a layer's raster image URL at a given frame, falling back to frame 0
 * when the layer has `holdAcrossFrames` enabled (ideal for static backgrounds & references).
 */
export function resolveLayerImageUrl(
  frame: AnimationFrame,
  layer: LayerMeta,
  fallbackFrame0?: AnimationFrame
): string | undefined {
  return (
    frame.layers[layer.id] ||
    (layer.holdAcrossFrames && fallbackFrame0 ? fallbackFrame0.layers[layer.id] : undefined)
  );
}

/**
 * Draws a layer image into stage coordinates (0..stageW, 0..stageH).
 * Supports overscan images (larger than stage) by centering them so the
 * 2.5D multiplane camera can pan/zoom to reveal off-stage artwork cleanly.
 */
export function drawLayerImageCentered(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  stageW: number,
  stageH: number,
  pixelEffect?: boolean
): void {
  const isOverscan =
    img.naturalWidth > stageW + 2 || img.naturalHeight > stageH + 2;
  const dx = isOverscan ? (stageW - img.naturalWidth) / 2 : 0;
  const dy = isOverscan ? (stageH - img.naturalHeight) / 2 : 0;
  const dw = isOverscan ? img.naturalWidth : stageW;
  const dh = isOverscan ? img.naturalHeight : stageH;

  if (pixelEffect) {
    const block = Math.max(4, Math.round(stageW / 160));
    const pw = Math.max(16, Math.round(dw / block));
    const ph = Math.max(16, Math.round(dh / block));
    const pix = document.createElement('canvas');
    pix.width = pw;
    pix.height = ph;
    const pctx = pix.getContext('2d')!;
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(img, 0, 0, pw, ph);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pix, dx, dy, dw, dh);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }
}

/**
 * Composites all visible layers of a single frame (raster + vector strokes) onto a target canvas.
 */
export async function compositeFrameToCanvas(
  canvas: HTMLCanvasElement,
  frame: AnimationFrame,
  layers: LayerMeta[],
  backgroundColor: string,
  includeBackground = true,
  linkedSwatches?: import('../types/animation').LinkedSwatch[],
  options?: {
    fallbackFrame0?: AnimationFrame;
    skipExcludedFromExport?: boolean;
    stageWidth?: number;
    stageHeight?: number;
  }
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const stageW = options?.stageWidth ?? canvas.width;
  const stageH = options?.stageHeight ?? canvas.height;
  const scaleX = canvas.width / stageW;
  const scaleY = canvas.height / stageH;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (includeBackground) {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.save();
  if (scaleX !== 1 || scaleY !== 1) {
    ctx.scale(scaleX, scaleY);
  }

  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    if (options?.skipExcludedFromExport && layer.excludeFromExport) continue;
    const dataUrl = resolveLayerImageUrl(frame, layer, options?.fallbackFrame0);
    const hasVectors = frame.vectorStrokes?.some((s) => s.layerId === layer.id);
    if (!dataUrl && !hasVectors) continue;

    ctx.save();
    ctx.globalAlpha = layer.opacity;

    if (dataUrl) {
      try {
        const img = await loadImage(dataUrl);
        drawLayerImageCentered(ctx, img, stageW, stageH, layer.pixelEffect);
      } catch {
        // Skip corrupt image silently
      }
    }

    if (hasVectors) {
      renderVectorStrokesOnContext(ctx, frame.vectorStrokes, layer.id, linkedSwatches);
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Composites an entire project at an exact exposure timeline frame,
 * evaluating Frame Holds, Layer Keyframe Transforms, 2.5D Multiplane Camera + DOF Blur,
 * Dynamic 2D Lighting & Auto-Shading, Linked Swatches, Vector Strokes, Symbols, and Atmosphere FX.
 * Skips layers marked `excludeFromExport` (such as rotoscope reference layers).
 */
export async function compositeProjectAtTimelineFrame(
  canvas: HTMLCanvasElement,
  project: import('../types/animation').AnimationProject,
  timelineFrame: number,
  includeBackground = true
): Promise<void> {
  const {
    resolveTimelineFrameToCel,
    evaluateLayerTransform,
    evaluateCameraTransform,
    evaluateLayerMultiplane,
    evaluateSymbolFrameIndex,
  } = await import('./animationEngine');
  const { renderLayerAutoShading, renderSceneLightingOverlay } = await import(
    './lightingEngine'
  );
  const { renderAtmosphereEffects } = await import('./atmosphereEngine');

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const scaleX = canvas.width / project.width;
  const scaleY = canvas.height / project.height;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (includeBackground) {
    ctx.fillStyle = project.backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const { celIndex } = resolveTimelineFrameToCel(project.frames, timelineFrame);
  const frame = project.frames[celIndex];
  if (!frame) return;

  const fallbackFrame0 = project.frames[0];
  const cam = evaluateCameraTransform(project.camera, timelineFrame);
  const lightingEnabled = Boolean(project.lighting?.enabled);

  ctx.save();
  ctx.scale(scaleX, scaleY);

  // Reusable layer buffer for lighting auto-shading & pixel effect
  const layerBuf = document.createElement('canvas');
  layerBuf.width = project.width;
  layerBuf.height = project.height;
  const lbCtx = layerBuf.getContext('2d');

  // Draw all visible layers with 2.5D Multiplane Parallax + DOF Blur + Keyframe Tweens + Auto-Shading
  for (const layer of project.layers) {
    if (!layer.visible || layer.excludeFromExport) continue;
    const tf = evaluateLayerTransform(layer.keyframes, layer.opacity, timelineFrame);
    if (tf.opacity <= 0) continue;

    const dataUrl = resolveLayerImageUrl(frame, layer, fallbackFrame0);
    const hasVectors = frame.vectorStrokes?.some((s) => s.layerId === layer.id);
    if (!dataUrl && !hasVectors) continue;

    const mp = evaluateLayerMultiplane(project.camera, cam, layer.zDepth ?? 0);

    // Render layer artwork onto layerBuf first if auto-shading is active on this layer
    const shadeThisLayer = lightingEnabled && layer.receiveLighting !== false && lbCtx;
    const drawTarget = shadeThisLayer ? lbCtx : ctx;

    if (shadeThisLayer) {
      lbCtx.clearRect(0, 0, project.width, project.height);
    }

    drawTarget.save();
    if (!shadeThisLayer) {
      drawTarget.globalAlpha = Math.max(0, Math.min(1, tf.opacity));
      if (mp.blurPx > 0.1) {
        drawTarget.filter = `blur(${mp.blurPx}px)`;
      }
    }

    // Apply per-layer 2.5D Multiplane Camera transform
    if (project.camera?.enabled) {
      drawTarget.translate(project.width / 2, project.height / 2);
      drawTarget.scale(mp.camZoom, mp.camZoom);
      drawTarget.rotate((-mp.camRotation * Math.PI) / 180);
      drawTarget.translate(-project.width / 2 - mp.camX, -project.height / 2 - mp.camY);
    }

    // Apply layer keyframe transform
    drawTarget.translate(project.width / 2 + tf.x, project.height / 2 + tf.y);
    drawTarget.rotate((tf.rotation * Math.PI) / 180);
    drawTarget.scale(tf.scale, tf.scale);
    drawTarget.translate(-project.width / 2, -project.height / 2);

    if (dataUrl) {
      try {
        const img = await loadImage(dataUrl);
        drawLayerImageCentered(
          drawTarget,
          img,
          project.width,
          project.height,
          layer.pixelEffect
        );
      } catch {
        // skip
      }
    }

    if (hasVectors) {
      renderVectorStrokesOnContext(
        drawTarget,
        frame.vectorStrokes,
        layer.id,
        project.linkedSwatches
      );
    }

    drawTarget.restore();

    if (shadeThisLayer && project.lighting) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, tf.opacity));
      if (mp.blurPx > 0.1) {
        ctx.filter = `blur(${mp.blurPx}px)`;
      }
      // Draw base layer artwork then cast shadows + auto-rim highlights
      ctx.drawImage(layerBuf, 0, 0);
      renderLayerAutoShading(ctx, layerBuf, project.lighting, timelineFrame);
      ctx.restore();
    }
  }

  // Draw Nested Reusable Symbol Instances (at Midground Z=0)
  if (project.symbolInstances && project.symbols) {
    const midMp = evaluateLayerMultiplane(project.camera, cam, 0);
    ctx.save();
    if (project.camera?.enabled) {
      ctx.translate(project.width / 2, project.height / 2);
      ctx.scale(midMp.camZoom, midMp.camZoom);
      ctx.rotate((-midMp.camRotation * Math.PI) / 180);
      ctx.translate(-project.width / 2 - midMp.camX, -project.height / 2 - midMp.camY);
    }
    if (midMp.blurPx > 0.1) {
      ctx.filter = `blur(${midMp.blurPx}px)`;
    }
    for (const inst of project.symbolInstances) {
      if (!inst.visible || timelineFrame < inst.startFrame) continue;
      const sym = project.symbols.find((s) => s.id === inst.symbolId);
      if (!sym || sym.frames.length === 0) continue;
      const localIdx = evaluateSymbolFrameIndex(inst, sym, timelineFrame);
      const symFrame = sym.frames[localIdx];
      if (!symFrame?.imageDataUrl) continue;

      try {
        const img = await loadImage(symFrame.imageDataUrl);
        ctx.save();
        ctx.globalAlpha = inst.opacity;
        ctx.translate(project.width / 2 + inst.x, project.height / 2 + inst.y);
        ctx.rotate((inst.rotation * Math.PI) / 180);
        ctx.scale(inst.scale, inst.scale);
        ctx.drawImage(img, -sym.width / 2, -sym.height / 2, sym.width, sym.height);
        ctx.restore();
      } catch {
        // skip
      }
    }
    ctx.restore();
  }

  // Global Dynamic 2D Lighting Ambient & Volumetric Pass
  if (lightingEnabled && project.lighting) {
    renderSceneLightingOverlay(
      ctx,
      project.width,
      project.height,
      project.lighting,
      timelineFrame
    );
  }

  // Environment & Atmosphere Generators (Fog, Dust, Rain, God Rays)
  if (project.atmosphere && project.atmosphere.length > 0) {
    renderAtmosphereEffects(
      ctx,
      project.width,
      project.height,
      project.atmosphere,
      timelineFrame,
      project.fps
    );
  }

  ctx.restore();
}

/**
 * Generates a small crisp thumbnail data URL for the timeline filmstrip.
 */
export async function generateFrameThumbnail(
  frame: AnimationFrame,
  layers: LayerMeta[],
  width: number,
  height: number,
  backgroundColor: string,
  maxThumbWidth = 180,
  linkedSwatches?: import('../types/animation').LinkedSwatch[],
  fallbackFrame0?: AnimationFrame
): Promise<string> {
  const scale = Math.min(1, maxThumbWidth / width);
  const tw = Math.max(40, Math.round(width * scale));
  const th = Math.max(30, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;

  await compositeFrameToCanvas(
    canvas,
    frame,
    layers,
    backgroundColor,
    true,
    linkedSwatches,
    {
      fallbackFrame0,
      stageWidth: width,
      stageHeight: height,
    }
  );
  return canvas.toDataURL('image/jpeg', 0.82);
}

/**
 * Renders a frame's visible layers tinted in a solid onion-skin hue (e.g. pastel rose or sky blue).
 */
export async function renderTintedFrameToContext(
  targetCtx: CanvasRenderingContext2D,
  frame: AnimationFrame,
  layers: LayerMeta[],
  width: number,
  height: number,
  tintColor: string | null,
  alpha: number,
  linkedSwatches?: import('../types/animation').LinkedSwatch[],
  fallbackFrame0?: AnimationFrame
): Promise<void> {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const octx = off.getContext('2d');
  if (!octx) return;

  let hasAnyArtwork = false;
  for (const layer of layers) {
    if (!layer.visible || layer.role === 'reference') continue;
    const url = resolveLayerImageUrl(frame, layer, fallbackFrame0);
    const hasVectors = frame.vectorStrokes?.some((s) => s.layerId === layer.id);
    if (!url && !hasVectors) continue;

    octx.save();
    octx.globalAlpha = layer.opacity;
    if (url) {
      try {
        const img = await loadImage(url);
        drawLayerImageCentered(octx, img, width, height, false);
        hasAnyArtwork = true;
      } catch {
        // skip
      }
    }
    if (hasVectors) {
      renderVectorStrokesOnContext(octx, frame.vectorStrokes, layer.id, linkedSwatches);
      hasAnyArtwork = true;
    }
    octx.restore();
  }

  if (!hasAnyArtwork) return;

  if (tintColor) {
    octx.save();
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = tintColor;
    octx.fillRect(0, 0, width, height);
    octx.restore();
  }

  targetCtx.save();
  targetCtx.globalAlpha = alpha;
  targetCtx.drawImage(off, 0, 0);
  targetCtx.restore();
}
