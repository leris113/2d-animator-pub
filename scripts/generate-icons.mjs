/**
 * Pure-Node generator for crisp, anti-aliased FlipDesk PNG & Windows ICO icons.
 * Produces:
 *   - public/pwa-192x192.png (any)
 *   - public/pwa-512x512.png (any)
 *   - public/pwa-maskable-512x512.png (maskable with safe-zone padding)
 *   - public/apple-touch-icon.png (180x180)
 *   - public/favicon.ico (32x32 + 256x256 embedded PNGs)
 *   - electron/icon.png (512x512)
 *   - electron/icon.ico (Windows app/installer icon)
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// CRC32 table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  );
}

function blendPixel(buf, idx, r, g, b, a) {
  if (a <= 0) return;
  const sa = Math.min(1, Math.max(0, a));
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) / outA);
  buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) / outA);
  buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function renderFlipDeskIcon(size, { maskable = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 512;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Full-bleed dark studio background for maskable icons, rounded vermilion badge for standard icons
      if (maskable) {
        buf[idx] = 27;
        buf[idx + 1] = 29;
        buf[idx + 2] = 34;
        buf[idx + 3] = 255;
      }

      // Coordinate space mapped to 512x512 virtual design canvas
      // Maskable shrinks artwork into central 74% safe zone
      const scale = maskable ? 0.74 : 1.0;
      const vx = ((x + 0.5) / size - 0.5) / scale * 512 + 256;
      const vy = ((y + 0.5) / size - 0.5) / scale * 512 + 256;
      const aa = 1.15 / (s * scale);

      // Vermilion rounded square background (#F05438)
      const bgD = sdRoundedRect(vx, vy, 256, 256, 236, 236, 98);
      if (bgD < aa) {
        const alpha = Math.min(1, Math.max(0, 0.5 - bgD / (aa * 2)));
        // Subtle vertical studio sheen
        const t = Math.max(0, Math.min(1, vy / 512));
        const r = Math.round(245 - t * 18);
        const g = Math.round(92 - t * 22);
        const b = Math.round(62 - t * 16);
        blendPixel(buf, idx, r, g, b, alpha);
      }

      // Back flipbook page outline (white @ 58% opacity)
      const backD = sdRoundedRect(vx, vy, 214, 262, 102, 126, 30);
      const backStroke = Math.abs(backD) - 15;
      if (backStroke < aa) {
        const alpha = Math.min(1, Math.max(0, 0.5 - backStroke / (aa * 2))) * 0.58;
        blendPixel(buf, idx, 255, 255, 255, alpha);
      }

      // Front flipbook page solid white
      const frontD = sdRoundedRect(vx, vy, 298, 236, 102, 136, 32);
      if (frontD < aa) {
        const alpha = Math.min(1, Math.max(0, 0.5 - frontD / (aa * 2)));
        blendPixel(buf, idx, 255, 255, 255, alpha);
      }

      // Vermilion bouncing ball keyframe mark on front page
      const ballD = Math.hypot(vx - 298, vy - 236) - 34;
      if (ballD < aa) {
        const alpha = Math.min(1, Math.max(0, 0.5 - ballD / (aa * 2)));
        blendPixel(buf, idx, 240, 84, 56, alpha);
      }
    }
  }

  return encodePNG(size, size, buf);
}

/**
 * Packages multiple PNG buffers into a valid Windows .ICO container.
 */
function encodeICO(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirBuffers = [];
  let offset = 6 + entries.length * 16;
  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirBuffers.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...entries.map((e) => e.png)]);
}

const publicDir = path.resolve('public');
const electronDir = path.resolve('electron');
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(electronDir, { recursive: true });

const png32 = renderFlipDeskIcon(32);
const png64 = renderFlipDeskIcon(64);
const png180 = renderFlipDeskIcon(180);
const png192 = renderFlipDeskIcon(192);
const png256 = renderFlipDeskIcon(256);
const png512 = renderFlipDeskIcon(512);
const pngMaskable512 = renderFlipDeskIcon(512, { maskable: true });

const icoBuf = encodeICO([
  { size: 32, png: png32 },
  { size: 64, png: png64 },
  { size: 256, png: png256 },
]);

fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), png180);
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), png192);
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), png512);
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), pngMaskable512);
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuf);
fs.writeFileSync(path.join(electronDir, 'icon.png'), png512);
fs.writeFileSync(path.join(electronDir, 'icon.ico'), icoBuf);

console.log('Generated FlipDesk PWA & Windows desktop icons successfully.');
