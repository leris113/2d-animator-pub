/**
 * Pure TypeScript GIF89a Animated GIF Encoder with 256-color palette quantization
 * and LZW compression. Zero external dependencies, fast client-side export.
 */

class ByteWriter {
  private chunks: number[] = [];

  writeByte(b: number): void {
    this.chunks.push(b & 0xff);
  }

  writeShort(s: number): void {
    this.chunks.push(s & 0xff, (s >> 8) & 0xff);
  }

  writeString(str: string): void {
    for (let i = 0; i < str.length; i++) {
      this.chunks.push(str.charCodeAt(i) & 0xff);
    }
  }

  writeBytes(arr: Uint8Array | number[]): void {
    for (let i = 0; i < arr.length; i++) {
      this.chunks.push(arr[i] & 0xff);
    }
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.chunks);
  }
}

/**
 * Builds a clean 256-color palette combining a 6x6x6 web-safe cube (216 colors)
 * + 40 evenly distributed grayscale & animation ink tones, then maps RGBA pixels to indices.
 * Very fast and preserves crisp flat animation colors without flicker between frames.
 */
function buildGlobalPalette(): Uint8Array {
  const palette = new Uint8Array(256 * 3);
  let idx = 0;

  // 6x6x6 RGB color cube (216 colors)
  const steps = [0, 51, 102, 153, 204, 255];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette[idx++] = steps[r];
        palette[idx++] = steps[g];
        palette[idx++] = steps[b];
      }
    }
  }

  // Remaining 40 slots: smooth grayscale ramp + studio accents
  const extraColors: [number, number, number][] = [
    [20, 21, 24],
    [36, 38, 45],
    [240, 84, 56],
    [230, 57, 70],
    [42, 111, 219],
    [244, 162, 97],
    [233, 196, 106],
    [42, 157, 143],
    [58, 134, 255],
    [131, 56, 236],
    [255, 107, 157],
    [245, 242, 235],
  ];

  for (const [r, g, b] of extraColors) {
    palette[idx++] = r;
    palette[idx++] = g;
    palette[idx++] = b;
  }

  const remaining = 256 - 216 - extraColors.length;
  for (let i = 0; i < remaining; i++) {
    const v = Math.round((i / Math.max(1, remaining - 1)) * 255);
    palette[idx++] = v;
    palette[idx++] = v;
    palette[idx++] = v;
  }

  return palette;
}

function quantizeFrame(
  rgba: Uint8ClampedArray,
  palette: Uint8Array,
  cache: Map<number, number>
): Uint8Array {
  const pixelCount = rgba.length / 4;
  const indexed = new Uint8Array(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];

    // Quantize lookup key to 5 bits per channel for fast O(1) cache hits
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let bestIdx = cache.get(key);

    if (bestIdx === undefined) {
      let bestDist = Infinity;
      bestIdx = 0;
      for (let p = 0; p < 256; p++) {
        const po = p * 3;
        const dr = r - palette[po];
        const dg = g - palette[po + 1];
        const db = b - palette[po + 2];
        const dist = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = p;
          if (dist === 0) break;
        }
      }
      cache.set(key, bestIdx);
    }

    indexed[i] = bestIdx;
  }

  return indexed;
}

/**
 * Standard GIF LZW encoder writing variable-width codes packed into sub-blocks.
 */
function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const maxCodeLimit = 4096;

  const out: number[] = [];
  const subBlock: number[] = [];

  let curByte = 0;
  let curBit = 0;

  const flushSubBlock = () => {
    if (subBlock.length > 0) {
      out.push(subBlock.length);
      for (let i = 0; i < subBlock.length; i++) out.push(subBlock[i]);
      subBlock.length = 0;
    }
  };

  const emitCode = (code: number, size: number) => {
    curByte |= code << curBit;
    curBit += size;
    while (curBit >= 8) {
      subBlock.push(curByte & 0xff);
      if (subBlock.length === 255) flushSubBlock();
      curByte >>= 8;
      curBit -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  // Dictionary maps (prefix << 8 | suffix) -> code
  let dict = new Int32Array(maxCodeLimit * 256).fill(-1);

  const resetDict = () => {
    dict.fill(-1);
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emitCode(clearCode, codeSize);

  if (indices.length > 0) {
    let prefix = indices[0];

    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const existing = dict[key];

      if (existing !== -1) {
        prefix = existing;
      } else {
        emitCode(prefix, codeSize);

        if (nextCode < maxCodeLimit) {
          dict[key] = nextCode++;
          if (nextCode > 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitCode(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }

    emitCode(prefix, codeSize);
  }

  emitCode(eoiCode, codeSize);

  if (curBit > 0) {
    subBlock.push(curByte & 0xff);
  }
  flushSubBlock();
  out.push(0); // Block terminator

  return new Uint8Array(out);
}

/**
 * Encodes an array of ImageData frames into a looping Animated GIF Blob.
 */
export async function encodeAnimatedGif(
  frames: ImageData[],
  width: number,
  height: number,
  fps: number,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const writer = new ByteWriter();
  const palette = buildGlobalPalette();
  const colorCache = new Map<number, number>();
  const delayCentiseconds = Math.max(2, Math.round(100 / Math.max(1, fps)));

  // Header
  writer.writeString('GIF89a');

  // Logical Screen Descriptor
  writer.writeShort(width);
  writer.writeShort(height);
  writer.writeByte(0xf7); // Global Color Table Flag=1, Color Res=7, Sort=0, Size=7 (256 colors)
  writer.writeByte(0); // Background Color Index
  writer.writeByte(0); // Pixel Aspect Ratio

  // Global Color Table (256 * 3 bytes)
  writer.writeBytes(palette);

  // NETSCAPE 2.0 Application Extension for infinite looping
  writer.writeBytes([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00,
  ]);

  const minCodeSize = 8;

  for (let i = 0; i < frames.length; i++) {
    // Graphic Control Extension
    writer.writeByte(0x21);
    writer.writeByte(0xf9);
    writer.writeByte(0x04);
    writer.writeByte(0x04); // Disposal method: Do not dispose
    writer.writeShort(delayCentiseconds);
    writer.writeByte(0x00); // Transparent color index (unused)
    writer.writeByte(0x00);

    // Image Descriptor
    writer.writeByte(0x2c);
    writer.writeShort(0);
    writer.writeShort(0);
    writer.writeShort(width);
    writer.writeShort(height);
    writer.writeByte(0x00); // No local color table

    // LZW Minimum Code Size
    writer.writeByte(minCodeSize);

    const indexed = quantizeFrame(frames[i].data, palette, colorCache);
    const lzwData = lzwEncode(indexed, minCodeSize);
    writer.writeBytes(lzwData);

    onProgress?.(Math.round(((i + 1) / frames.length) * 100));
    // Yield briefly to keep UI responsive during multi-frame encoding
    await new Promise((r) => setTimeout(r, 0));
  }

  // GIF Trailer
  writer.writeByte(0x3b);

  const bytes = writer.toUint8Array();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
}
