/**
 * Texture Import, Seamless Procedural Tile Generator & Perspective-Aware
 * Projective Surface Mapping Engine for FlipDesk.
 */

import { PerspectiveGridConfig, Point, TextureAsset } from '../types/animation';

const textureImageCache = new Map<string, HTMLImageElement>();
let builtInTexturesCache: TextureAsset[] | null = null;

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
 * Generates high-craft, 100% seamless built-in 256x256 texture tiles
 * (Watercolor Paper, Concrete, Brick Wall, Woven Fabric, Foliage Canopy).
 */
export function getBuiltInTextures(): TextureAsset[] {
  if (builtInTexturesCache) return builtInTexturesCache;
  if (typeof document === 'undefined') return [];

  const size = 256;

  // 1. Cold-Press Watercolor Paper
  const paper = document.createElement('canvas');
  paper.width = size;
  paper.height = size;
  const pctx = paper.getContext('2d')!;
  pctx.fillStyle = '#F5F0E6';
  pctx.fillRect(0, 0, size, size);
  const prng = mulberry32(101);
  for (let i = 0; i < 6500; i++) {
    const x = prng() * size;
    const y = prng() * size;
    const r = 0.6 + prng() * 2.1;
    const dark = prng() > 0.48;
    pctx.fillStyle = dark
      ? `rgba(120, 106, 86, ${(0.03 + prng() * 0.08).toFixed(3)})`
      : `rgba(255, 255, 255, ${(0.08 + prng() * 0.14).toFixed(3)})`;
    // Wrap seamlessly at edges
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox >= -r && x + ox <= size + r && y + oy >= -r && y + oy <= size + r) {
          pctx.beginPath();
          pctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          pctx.fill();
        }
      }
    }
  }

  // 2. Architectural Concrete
  const concrete = document.createElement('canvas');
  concrete.width = size;
  concrete.height = size;
  const cctx = concrete.getContext('2d')!;
  cctx.fillStyle = '#8F959E';
  cctx.fillRect(0, 0, size, size);
  const crng = mulberry32(202);
  for (let i = 0; i < 420; i++) {
    const x = crng() * size;
    const y = crng() * size;
    const r = 6 + crng() * 26;
    const shade = Math.round(115 + crng() * 52);
    cctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.12)`;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        cctx.beginPath();
        cctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        cctx.fill();
      }
    }
  }
  for (let i = 0; i < 4500; i++) {
    const x = Math.floor(crng() * size);
    const y = Math.floor(crng() * size);
    const v = crng() > 0.5 ? 60 : 210;
    cctx.fillStyle = `rgba(${v},${v},${v},0.12)`;
    cctx.fillRect(x, y, 2, 2);
  }

  // 3. Masonry Brick Wall (great for Perspective-Aware Wall Projection!)
  const brick = document.createElement('canvas');
  brick.width = size;
  brick.height = size;
  const bctx = brick.getContext('2d')!;
  bctx.fillStyle = '#CFC8BC'; // Mortar
  bctx.fillRect(0, 0, size, size);
  const brng = mulberry32(303);
  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? bw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset + 2.5;
      const by = r * bh + 2.5;
      const red = Math.round(158 + (brng() - 0.5) * 34);
      const green = Math.round(74 + (brng() - 0.5) * 20);
      const blue = Math.round(58 + (brng() - 0.5) * 16);
      bctx.fillStyle = `rgb(${red},${green},${blue})`;
      bctx.fillRect(bx, by, bw - 5, bh - 5);
      // Subtle highlight top edge & shadow bottom edge
      bctx.fillStyle = 'rgba(255,235,215,0.16)';
      bctx.fillRect(bx, by, bw - 5, 3);
      bctx.fillStyle = 'rgba(30,12,8,0.22)';
      bctx.fillRect(bx, by + bh - 8, bw - 5, 3);
    }
  }
  for (let i = 0; i < 1800; i++) {
    bctx.fillStyle = brng() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    bctx.fillRect(brng() * size, brng() * size, 2, 2);
  }

  // 4. Woven Linen Fabric
  const fabric = document.createElement('canvas');
  fabric.width = size;
  fabric.height = size;
  const fctx = fabric.getContext('2d')!;
  fctx.fillStyle = '#D9CFC1';
  fctx.fillRect(0, 0, size, size);
  const thread = 8;
  for (let y = 0; y < size; y += thread) {
    for (let x = 0; x < size; x += thread) {
      const over = ((x / thread + y / thread) % 2) === 0;
      fctx.fillStyle = over ? '#E6DEC8' : '#C5B8A5';
      fctx.fillRect(x, y, thread - 1, thread - 1);
      fctx.fillStyle = over ? 'rgba(255,255,255,0.2)' : 'rgba(60,48,36,0.12)';
      if (over) fctx.fillRect(x, y + 1, thread - 1, 2);
      else fctx.fillRect(x + 1, y, 2, thread - 1);
    }
  }

  // 5. Stylized Foliage Canopy
  const foliage = document.createElement('canvas');
  foliage.width = size;
  foliage.height = size;
  const lctx = foliage.getContext('2d')!;
  lctx.fillStyle = '#2B593F';
  lctx.fillRect(0, 0, size, size);
  const lrng = mulberry32(505);
  const leafColors = ['#234D36', '#326B49', '#3F8256', '#569E67', '#7BB672'];
  for (let i = 0; i < 260; i++) {
    const x = lrng() * size;
    const y = lrng() * size;
    const rx = 7 + lrng() * 11;
    const ry = 4 + lrng() * 6;
    const ang = lrng() * Math.PI * 2;
    const color = leafColors[Math.floor(lrng() * leafColors.length)];
    lctx.fillStyle = color;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        lctx.save();
        lctx.translate(x + ox, y + oy);
        lctx.rotate(ang);
        lctx.beginPath();
        lctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        lctx.fill();
        lctx.restore();
      }
    }
  }

  builtInTexturesCache = [
    { id: 'tex_paper', name: 'Paper Grain', dataUrl: paper.toDataURL('image/png'), builtIn: true },
    { id: 'tex_brick', name: 'Brick Wall', dataUrl: brick.toDataURL('image/png'), builtIn: true },
    { id: 'tex_concrete', name: 'Concrete', dataUrl: concrete.toDataURL('image/png'), builtIn: true },
    { id: 'tex_fabric', name: 'Woven Fabric', dataUrl: fabric.toDataURL('image/png'), builtIn: true },
    { id: 'tex_foliage', name: 'Foliage', dataUrl: foliage.toDataURL('image/png'), builtIn: true },
  ];

  // Warm image cache
  for (const t of builtInTexturesCache) {
    loadTextureImage(t.dataUrl);
  }

  return builtInTexturesCache;
}

/**
 * Converts an uploaded custom image File into a seamless mirrored 2x2 tileable texture data URL
 * (max 512x512) so any photo (concrete, fabric, paper, foliage) tiles cleanly with zero hard seams.
 */
export function importSeamlessTextureFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const tileHalf = Math.min(256, Math.max(64, Math.min(img.width, img.height)));
        const out = document.createElement('canvas');
        out.width = tileHalf * 2;
        out.height = tileHalf * 2;
        const ctx = out.getContext('2d')!;

        // Mirror-tile 2x2 so horizontal and vertical edges match seamlessly
        // Top-Left (normal)
        ctx.drawImage(img, 0, 0, tileHalf, tileHalf);
        // Top-Right (flip H)
        ctx.save();
        ctx.translate(tileHalf * 2, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, tileHalf, tileHalf);
        ctx.restore();
        // Bottom-Left (flip V)
        ctx.save();
        ctx.translate(0, tileHalf * 2);
        ctx.scale(1, -1);
        ctx.drawImage(img, 0, 0, tileHalf, tileHalf);
        ctx.restore();
        // Bottom-Right (flip H + V)
        ctx.save();
        ctx.translate(tileHalf * 2, tileHalf * 2);
        ctx.scale(-1, -1);
        ctx.drawImage(img, 0, 0, tileHalf, tileHalf);
        ctx.restore();

        const dataUrl = out.toDataURL('image/jpeg', 0.88);
        loadTextureImage(dataUrl);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function loadTextureImage(dataUrl: string): Promise<HTMLImageElement> {
  const existing = textureImageCache.get(dataUrl);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      textureImageCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}

export function getCachedTextureImage(dataUrl: string): HTMLImageElement | null {
  const existing = textureImageCache.get(dataUrl);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  // Trigger async load for next stroke
  if (!existing) {
    loadTextureImage(dataUrl).catch(() => {});
  }
  return null;
}

/**
 * Builds a repeating seamless CanvasPattern scaled by textureScale.
 */
export function createScaledTexturePattern(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  scale = 1
): CanvasPattern | null {
  const s = Math.max(0.2, Math.min(4, scale));
  const tw = Math.max(16, Math.round(img.naturalWidth * s));
  const th = Math.max(16, Math.round(img.naturalHeight * s));
  const tile = document.createElement('canvas');
  tile.width = tw;
  tile.height = th;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  tctx.drawImage(img, 0, 0, tw, th);
  return ctx.createPattern(tile, 'repeat');
}

/**
 * Solves 2D projective homography mapping unit square [0,1]^2 -> quad [p0, p1, p2, p3]
 * (TL, TR, BR, BL) so brick/tile lines recede accurately toward perspective vanishing points.
 */
function computeUnitSquareToQuadHomography(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point
): [number, number, number, number, number, number, number, number] {
  const x0 = p0.x, y0 = p0.y;
  const x1 = p1.x, y1 = p1.y;
  const x2 = p2.x, y2 = p2.y;
  const x3 = p3.x, y3 = p3.y;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;

  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) {
    // Degenerate affine fallback
    return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0];
  }

  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;

  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  const f = y0;

  return [a, b, c, d, e, f, g, h];
}

function projectUV(
  H: [number, number, number, number, number, number, number, number],
  u: number,
  v: number
): Point {
  const denom = H[6] * u + H[7] * v + 1;
  const inv = Math.abs(denom) > 1e-6 ? 1 / denom : 1;
  return {
    x: (H[0] * u + H[1] * v + H[2]) * inv,
    y: (H[3] * u + H[4] * v + H[5]) * inv,
  };
}

/**
 * Draws a textured triangle onto ctx via an exact affine transform from source texture coords
 * (sx0, sy0, sx1, sy1, sx2, sy2) to destination canvas coords (dx0, dy0, dx1, dy1, dx2, dy2).
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number
): void {
  const denom = sx0 * (sy2 - sy1) - sx1 * sy2 + sx2 * sy1 + (sx1 - sx2) * sy0;
  if (Math.abs(denom) < 1e-4) return;

  const m11 = -(sy0 * (dx2 - dx1) - sy1 * dx2 + sy2 * dx1 + (sy1 - sy2) * dx0) / denom;
  const m12 = (sy1 * dy2 + sy0 * (dy1 - dy2) - sy2 * dy1 + (sy2 - sy1) * dy0) / denom;
  const m21 = (sx0 * (dx2 - dx1) - sx1 * dx2 + sx2 * dx1 + (sx1 - sx2) * dx0) / denom;
  const m22 = -(sx1 * dy2 + sx0 * (dy1 - dy2) - sx2 * dy1 + (sx2 - sx1) * dy0) / denom;
  const dx =
    (sx0 * (sy2 * dx1 - sy1 * dx2) +
      sy0 * (sx1 * dx2 - sx2 * dx1) +
      (sx2 * sy1 - sx1 * sy2) * dx0) /
    denom;
  const dy =
    (sx0 * (sy2 * dy1 - sy1 * dy2) +
      sy0 * (sx1 * dy2 - sx2 * dy1) +
      (sx2 * sy1 - sx1 * sy2) * dy0) /
    denom;

  // Slightly expand clip triangle by 0.6px from centroid to eliminate sub-pixel seam hairlines
  const cx = (dx0 + dx1 + dx2) / 3;
  const cy = (dy0 + dy1 + dy2) / 3;
  const expand = (px: number, py: number): [number, number] => {
    const vx = px - cx;
    const vy = py - cy;
    const len = Math.hypot(vx, vy) || 1;
    return [px + (vx / len) * 0.55, py + (vy / len) * 0.55];
  };
  const [e0x, e0y] = expand(dx0, dy0);
  const [e1x, e1y] = expand(dx1, dy1);
  const [e2x, e2y] = expand(dx2, dy2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(e0x, e0y);
  ctx.lineTo(e1x, e1y);
  ctx.lineTo(e2x, e2y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(source, 0, 0);
  ctx.restore();
}

/**
 * Perspective-Aware Projective Texture Mapper:
 * Warps and tiles a texture onto an arbitrary 4-corner quad [TL, TR, BR, BL] using
 * true homography subdivision so lines converge accurately toward the vanishing point.
 */
export function renderPerspectiveTextureQuad(
  ctx: CanvasRenderingContext2D,
  texImg: HTMLImageElement,
  corners: [Point, Point, Point, Point],
  tileX = 3,
  tileY = 2,
  opacity = 0.9,
  blendMode: 'source-over' | 'multiply' | 'overlay' = 'source-over',
  subdivisions = 12
): void {
  // Prepare a cleanly tiled source sheet matching tileX x tileY repeats
  const srcW = Math.min(1024, Math.max(128, Math.round(tileX * 192)));
  const srcH = Math.min(1024, Math.max(128, Math.round(tileY * 192)));
  const tiled = document.createElement('canvas');
  tiled.width = srcW;
  tiled.height = srcH;
  const tctx = tiled.getContext('2d');
  if (!tctx) return;

  const cellW = srcW / Math.max(0.25, tileX);
  const cellH = srcH / Math.max(0.25, tileY);
  const cols = Math.ceil(tileX) + 1;
  const rows = Math.ceil(tileY) + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      tctx.drawImage(texImg, c * cellW, r * cellH, cellW, cellH);
    }
  }

  const H = computeUnitSquareToQuadHomography(
    corners[0],
    corners[1],
    corners[2],
    corners[3]
  );

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));
  ctx.globalCompositeOperation = blendMode;

  const steps = Math.max(4, Math.min(20, subdivisions));
  for (let iy = 0; iy < steps; iy++) {
    const v0 = iy / steps;
    const v1 = (iy + 1) / steps;
    const sy0 = v0 * srcH;
    const sy1 = v1 * srcH;
    for (let ix = 0; ix < steps; ix++) {
      const u0 = ix / steps;
      const u1 = (ix + 1) / steps;
      const sx0 = u0 * srcW;
      const sx1 = u1 * srcW;

      const p00 = projectUV(H, u0, v0);
      const p10 = projectUV(H, u1, v0);
      const p11 = projectUV(H, u1, v1);
      const p01 = projectUV(H, u0, v1);

      drawTexturedTriangle(
        ctx,
        tiled,
        sx0, sy0, sx1, sy0, sx1, sy1,
        p00.x, p00.y, p10.x, p10.y, p11.x, p11.y
      );
      drawTexturedTriangle(
        ctx,
        tiled,
        sx0, sy0, sx1, sy1, sx0, sy1,
        p00.x, p00.y, p11.x, p11.y, p01.x, p01.y
      );
    }
  }

  ctx.restore();
}

/**
 * Generates perspective-aligned quad presets (Left Receding Wall, Right Receding Wall, Floor Plane)
 * snapped mathematically to the active perspective grid's vanishing point(s) and horizon line!
 */
export function buildPerspectivePresetQuad(
  preset: 'left-wall' | 'right-wall' | 'floor',
  width: number,
  height: number,
  grid: PerspectiveGridConfig,
  isTwoPoint: boolean
): [Point, Point, Point, Point] {
  const hy = grid.horizonY * height;
  const vpL = { x: grid.vp1X * width, y: hy };
  const vpR = { x: (isTwoPoint ? grid.vp2X : grid.vp1X) * width, y: hy };

  const lerpPt = (a: Point, b: Point, t: number): Point => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });

  if (preset === 'left-wall') {
    const targetVP = isTwoPoint ? vpR : vpL;
    const nearTop = { x: width * 0.08, y: height * 0.14 };
    const nearBot = { x: width * 0.08, y: height * 0.88 };
    const farTop = lerpPt(nearTop, targetVP, 0.56);
    const farBot = lerpPt(nearBot, targetVP, 0.56);
    return [nearTop, farTop, farBot, nearBot];
  }

  if (preset === 'right-wall') {
    const targetVP = vpL;
    const nearTop = { x: width * 0.92, y: height * 0.14 };
    const nearBot = { x: width * 0.92, y: height * 0.88 };
    const farTop = lerpPt(nearTop, targetVP, 0.56);
    const farBot = lerpPt(nearBot, targetVP, 0.56);
    return [farTop, nearTop, nearBot, farBot];
  }

  // Floor plane receding toward primary vanishing point
  const centerVP = isTwoPoint
    ? { x: (vpL.x + vpR.x) * 0.5, y: hy }
    : vpL;
  const nearBL = { x: width * 0.08, y: height * 0.94 };
  const nearBR = { x: width * 0.92, y: height * 0.94 };
  const farTL = lerpPt(nearBL, centerVP, 0.62);
  const farTR = lerpPt(nearBR, centerVP, 0.62);
  return [farTL, farTR, nearBR, nearBL];
}
