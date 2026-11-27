import { AnimationProject } from '../types/animation';
import { buildExposureMap } from './animationEngine';
import { compositeProjectAtTimelineFrame } from './canvasUtils';
import { encodeAnimatedGif } from './gifEncoder';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'flipdesk-animation'
  );
}

/**
 * Exports the entire animation (respecting Frame Holds, Keyframes, Camera,
 * Linked Swatches, and Symbols) as a looping Animated GIF.
 */
export async function exportProjectAsGif(
  project: AnimationProject,
  scale = 0.5,
  onProgress?: (pct: number) => void
): Promise<void> {
  const w = Math.max(64, Math.round(project.width * scale));
  const h = Math.max(64, Math.round(project.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not initialize canvas context');

  const { totalExposureFrames } = buildExposureMap(project.frames);
  const frameDataList: ImageData[] = [];

  for (let t = 0; t < totalExposureFrames; t++) {
    await compositeProjectAtTimelineFrame(canvas, project, t, true);
    frameDataList.push(ctx.getImageData(0, 0, w, h));
    onProgress?.(Math.round(((t + 1) / totalExposureFrames) * 35));
  }

  const blob = await encodeAnimatedGif(frameDataList, w, h, project.fps, (p) => {
    onProgress?.(35 + Math.round(p * 0.65));
  });

  triggerDownload(blob, `${sanitizeFilename(project.name)}.gif`);
}

/**
 * Exports the animation as a WebM video using MediaRecorder at exact FPS.
 */
export async function exportProjectAsWebM(
  project: AnimationProject,
  loops = 1,
  onProgress?: (pct: number) => void
): Promise<void> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = project.width;
  canvas.height = project.height;

  const { totalExposureFrames } = buildExposureMap(project.frames);

  const renderedFrames: HTMLCanvasElement[] = [];
  for (let t = 0; t < totalExposureFrames; t++) {
    const fc = document.createElement('canvas');
    fc.width = project.width;
    fc.height = project.height;
    await compositeProjectAtTimelineFrame(fc, project, t, true);
    renderedFrames.push(fc);
    onProgress?.(Math.round(((t + 1) / totalExposureFrames) * 30));
  }

  const mimeTypes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const selectedMime =
    mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const stream = canvas.captureStream(project.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 5_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const recordingFinished = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: selectedMime }));
    recorder.onerror = () => reject(new Error('Failed to encode WebM video.'));
  });

  const ctx = canvas.getContext('2d')!;
  const totalSteps = renderedFrames.length * Math.max(1, loops);
  const frameDurationMs = 1000 / Math.max(1, project.fps);

  ctx.drawImage(renderedFrames[0], 0, 0);
  recorder.start();

  for (let step = 0; step < totalSteps; step++) {
    const frameCanvas = renderedFrames[step % renderedFrames.length];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(frameCanvas, 0, 0);
    onProgress?.(30 + Math.round(((step + 1) / totalSteps) * 68));
    await new Promise((r) => setTimeout(r, frameDurationMs));
  }

  recorder.stop();
  const blob = await recordingFinished;
  onProgress?.(100);
  triggerDownload(blob, `${sanitizeFilename(project.name)}.webm`);
}

/**
 * Exports all exposure frames tiled horizontally into a PNG Sprite Sheet.
 */
export async function exportProjectAsSpriteSheet(
  project: AnimationProject,
  scale = 0.5,
  transparentBg = false
): Promise<void> {
  const { totalExposureFrames } = buildExposureMap(project.frames);
  const fw = Math.max(64, Math.round(project.width * scale));
  const fh = Math.max(64, Math.round(project.height * scale));
  const cols = Math.min(totalExposureFrames, 8);
  const rows = Math.ceil(totalExposureFrames / cols);

  const sheet = document.createElement('canvas');
  sheet.width = fw * cols;
  sheet.height = fh * rows;
  const sctx = sheet.getContext('2d');
  if (!sctx) return;

  const temp = document.createElement('canvas');
  temp.width = fw;
  temp.height = fh;

  for (let t = 0; t < totalExposureFrames; t++) {
    await compositeProjectAtTimelineFrame(temp, project, t, !transparentBg);
    const col = t % cols;
    const row = Math.floor(t / cols);
    sctx.drawImage(temp, col * fw, row * fh);
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    sheet.toBlob(resolve, 'image/png')
  );
  if (blob) {
    triggerDownload(blob, `${sanitizeFilename(project.name)}-spritesheet.png`);
  }
}

/**
 * Exports the current timeline frame as a crisp full-resolution PNG.
 */
export async function exportCurrentFrameAsPng(
  project: AnimationProject,
  timelineFrame: number,
  transparentBg = false
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = project.width;
  canvas.height = project.height;

  await compositeProjectAtTimelineFrame(
    canvas,
    project,
    timelineFrame,
    !transparentBg
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (blob) {
    const num = String(timelineFrame + 1).padStart(2, '0');
    triggerDownload(blob, `${sanitizeFilename(project.name)}-frame-${num}.png`);
  }
}

/**
 * Exports the full editable project as a .flipdesk.json file.
 */
export function exportProjectAsJson(project: AnimationProject): void {
  const payload = JSON.stringify(project);
  const blob = new Blob([payload], { type: 'application/json' });
  triggerDownload(blob, `${sanitizeFilename(project.name)}.flipdesk.json`);
}
