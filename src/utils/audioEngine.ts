/**
 * Web Audio API engine for FlipDesk:
 * - Persists audio Blobs in IndexedDB
 * - Decodes MP3/WAV/OGG into an AudioBuffer
 * - Computes normalized waveform peaks for timeline visualization
 * - Supports synchronized playback AND crisp frame-by-frame audio scrubbing grains
 */

const AUDIO_DB_NAME = 'flipdesk_audio_db';
const AUDIO_STORE = 'audio_blobs';

function openAudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(AUDIO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(AUDIO_STORE)) {
        req.result.createObjectStore(AUDIO_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAudioBlobToDB(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      tx.objectStore(AUDIO_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function loadAudioBlobFromDB(key: string): Promise<Blob | null> {
  try {
    const db = await openAudioDB();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, 'readonly');
      const req = tx.objectStore(AUDIO_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteAudioBlobFromDB(key: string): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, 'readwrite');
      tx.objectStore(AUDIO_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private activeKey: string | null = null;
  private playbackSource: AudioBufferSourceNode | null = null;
  private playbackGain: GainNode | null = null;
  private lastScrubTime = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async decodeFile(
    file: File,
    blobKey: string
  ): Promise<{ durationSec: number; peaks: number[] }> {
    const ctx = this.ensureContext();
    const arrayBuf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    this.buffer = decoded;
    this.activeKey = blobKey;
    await saveAudioBlobToDB(blobKey, file);
    const peaks = this.computePeaks(decoded, 240);
    return { durationSec: decoded.duration, peaks };
  }

  async loadFromBlobKey(blobKey: string): Promise<boolean> {
    if (this.activeKey === blobKey && this.buffer) return true;
    const blob = await loadAudioBlobFromDB(blobKey);
    if (!blob) {
      this.clear();
      return false;
    }
    try {
      const ctx = this.ensureContext();
      const arrayBuf = await blob.arrayBuffer();
      this.buffer = await ctx.decodeAudioData(arrayBuf.slice(0));
      this.activeKey = blobKey;
      return true;
    } catch {
      this.clear();
      return false;
    }
  }

  clear(): void {
    this.stopPlayback();
    this.buffer = null;
    this.activeKey = null;
  }

  private computePeaks(buffer: AudioBuffer, bucketCount: number): number[] {
    const channel = buffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channel.length / bucketCount));
    const peaks: number[] = [];
    let maxPeak = 0.001;

    for (let i = 0; i < bucketCount; i++) {
      const start = i * blockSize;
      let peak = 0;
      const step = Math.max(1, Math.floor(blockSize / 64));
      for (let j = 0; j < blockSize && start + j < channel.length; j += step) {
        const abs = Math.abs(channel[start + j]);
        if (abs > peak) peak = abs;
      }
      peaks.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }

    return peaks.map((p) => Number((p / maxPeak).toFixed(3)));
  }

  /**
   * Starts continuous synchronized audio playback from a timeline time offset.
   */
  startPlayback(offsetSec: number, volume: number, muted: boolean): void {
    this.stopPlayback();
    if (!this.buffer || muted || offsetSec >= this.buffer.duration) return;
    const ctx = this.ensureContext();
    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume));
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0, Math.max(0, offsetSec));
    this.playbackSource = source;
    this.playbackGain = gain;
  }

  updateVolume(volume: number, muted: boolean): void {
    if (this.playbackGain) {
      this.playbackGain.gain.value = muted ? 0 : Math.max(0, Math.min(1, volume));
    }
  }

  stopPlayback(): void {
    if (this.playbackSource) {
      try {
        this.playbackSource.stop();
        this.playbackSource.disconnect();
      } catch {
        // already stopped
      }
      this.playbackSource = null;
      this.playbackGain = null;
    }
  }

  /**
   * Plays a short windowed 65ms audio grain at the scrubbed frame timestamp
   * for responsive frame-by-frame lip-sync scrubbing.
   */
  scrubAtTime(timeSec: number, volume: number, muted: boolean): void {
    if (!this.buffer || muted) return;
    const now = performance.now();
    if (now - this.lastScrubTime < 45) return;
    this.lastScrubTime = now;

    if (timeSec < 0 || timeSec >= this.buffer.duration) return;

    const ctx = this.ensureContext();
    const source = ctx.createBufferSource();
    source.buffer = this.buffer;

    const gain = ctx.createGain();
    const vol = Math.max(0, Math.min(1, volume));
    const grainDur = Math.min(0.068, Math.max(0.015, this.buffer.duration - timeSec));

    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.008);
    gain.gain.setValueAtTime(vol, ctx.currentTime + Math.max(0.01, grainDur - 0.015));
    gain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + grainDur);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime, timeSec, grainDur);
  }
}

export const audioEngine = new StudioAudioEngine();
