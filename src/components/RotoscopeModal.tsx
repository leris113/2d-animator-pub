import React, { useState, useRef, useEffect } from 'react';
import { X, Film, Upload, Loader2 } from 'lucide-react';

interface RotoscopeModalProps {
  projectWidth: number;
  projectHeight: number;
  projectFps: number;
  onClose: () => void;
  onImportVideoFrames: (opts: {
    layerName: string;
    frameDataUrls: string[];
    opacity: number;
  }) => void;
}

export const RotoscopeModal: React.FC<RotoscopeModalProps> = ({
  projectWidth,
  projectHeight,
  projectFps,
  onClose,
  onImportVideoFrames,
}) => {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [duration, setDuration] = useState(0);
  const [videoSize, setVideoSize] = useState<{ w: number; h: number } | null>(null);
  const [startSec, setStartSec] = useState(0);
  const [frameCount, setFrameCount] = useState(16);
  const lockedFps = Math.max(1, projectFps);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [opacity, setOpacity] = useState(0.45);
  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setFileName(file.name.replace(/\.[^.]+$/, ''));
  };

  const handleLoadedMetadata = () => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    const dur = Number.isFinite(vid.duration) ? vid.duration : 2;
    setDuration(dur);
    setVideoSize({ w: vid.videoWidth, h: vid.videoHeight });
    setStartSec(0);
    const ideal = Math.max(4, Math.min(120, Math.floor(dur * lockedFps)));
    setFrameCount(ideal);
  };

  const handleExtract = async () => {
    if (!videoUrl) return;
    setExtracting(true);
    setError(null);
    setProgress(0);

    try {
      const video = document.createElement('video');
      video.src = videoUrl;
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';

      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error('Could not decode video file.'));
      });

      const canvas = document.createElement('canvas');
      canvas.width = projectWidth;
      canvas.height = projectHeight;
      const ctx = canvas.getContext('2d')!;

      const vw = video.videoWidth || projectWidth;
      const vh = video.videoHeight || projectHeight;
      const scale =
        fitMode === 'cover'
          ? Math.max(projectWidth / vw, projectHeight / vh)
          : Math.min(projectWidth / vw, projectHeight / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const dx = (projectWidth - dw) / 2;
      const dy = (projectHeight - dh) / 2;

      const safeCount = Math.max(1, Math.min(120, Math.round(frameCount)));
      const stepSec = 1 / lockedFps;
      const maxDur = Math.max(0.05, video.duration - 0.02);
      const extracted: string[] = [];

      for (let i = 0; i < safeCount; i++) {
        const targetTime = Math.min(maxDur, startSec + i * stepSec);
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          video.currentTime = targetTime;
        });

        ctx.clearRect(0, 0, projectWidth, projectHeight);
        ctx.drawImage(video, dx, dy, dw, dh);
        extracted.push(canvas.toDataURL('image/jpeg', 0.82));
        setProgress(Math.round(((i + 1) / safeCount) * 100));
      }

      onImportVideoFrames({
        layerName: `Ref: ${fileName || 'Rotoscope Video'}`.slice(0, 26),
        frameDataUrls: extracted,
        opacity,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to extract video frames. Try an MP4 or WebM clip.'
      );
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[580px] bg-[#1B1D22] border border-[#303440] rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#2A2D36] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#F05438]" />
            <h2 className="text-base font-semibold text-[#F5F7FA]">
              Import Video for Rotoscoping
            </h2>
          </div>
          <button
            onClick={onClose}
            disabled={extracting}
            aria-label="Close rotoscope modal"
            className="p-1.5 rounded-md text-[#8D95A5] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {!videoUrl ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-10 px-4 rounded-lg border-2 border-dashed border-[#343948] hover:border-[#F05438] bg-[#141518] flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-7 h-7 text-[#8C95A8]" />
              <div className="text-sm font-medium text-[#EEF0F4]">
                Choose a reference video (.mp4, .webm, .mov)
              </div>
              <div className="text-xs text-[#7E8698]">
                Frames are extracted locally onto a locked Reference layer (excluded from final export).
              </div>
            </button>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg overflow-hidden bg-black border border-[#2C303C] relative">
                <video
                  ref={previewVideoRef}
                  src={videoUrl}
                  controls
                  muted
                  onLoadedMetadata={handleLoadedMetadata}
                  className="w-full max-h-[210px] object-contain"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-[#9BA3B4]">
                <span className="truncate font-medium text-[#E4E7EE]">
                  {fileName}
                </span>
                <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                  {videoSize && (
                    <span>
                      {videoSize.w}×{videoSize.h}
                    </span>
                  )}
                  <span>{duration.toFixed(1)}s</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[#F05438] hover:underline font-sans cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[#141518] border border-[#282C36]">
                <div>
                  <label className="block text-[11px] text-[#8E96A8] mb-1">
                    Start Time (sec)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, Number((duration - 0.1).toFixed(1)))}
                    step={0.1}
                    value={startSec}
                    onChange={(e) => setStartSec(Math.max(0, Number(e.target.value)))}
                    className="w-full bg-[#1B1D22] border border-[#2F333E] rounded px-2 py-1 text-xs font-mono tabular-nums text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#8E96A8] mb-1">
                    Frames to Extract
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={frameCount}
                    onChange={(e) =>
                      setFrameCount(Math.max(1, Math.min(120, Number(e.target.value))))
                    }
                    className="w-full bg-[#1B1D22] border border-[#2F333E] rounded px-2 py-1 text-xs font-mono tabular-nums text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#8E96A8] mb-1">
                    Frame Rate (Forced)
                  </label>
                  <div
                    title="Rotoscope extraction is locked to match your project frame rate 1:1"
                    className="w-full bg-[#1B1D22]/70 border border-[#2F333E] rounded px-2 py-1 text-xs font-mono tabular-nums text-[#EEF0F4] flex items-center justify-between"
                  >
                    <span>{lockedFps} fps</span>
                    <span className="text-[10px] font-sans text-[#F05438]">
                      Project FPS
                    </span>
                  </div>
                </div>

                <div className="col-span-2 sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#242832]">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[#8E96A8]">Fit:</span>
                    {(['contain', 'cover'] as const).map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => setFitMode(m)}
                        className={`px-2 py-1 rounded text-[11px] capitalize cursor-pointer ${
                          fitMode === m
                            ? 'bg-[#2A2F3D] text-white border border-[#F05438]'
                            : 'bg-[#1B1D22] text-[#8E96A8] border border-[#2C303C]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#8E96A8]">Ref Opacity</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={opacity}
                      onChange={(e) => setOpacity(parseFloat(e.target.value))}
                      className="w-24 accent-[#F05438]"
                    />
                    <span className="font-mono tabular-nums text-[#C5CBD6] w-8 text-right">
                      {Math.round(opacity * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-md bg-[#2D1A1C] border border-[#5B272B] text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          {extracting && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#C5CBD6]">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F05438]" />
                  Extracting rotoscope frames...
                </span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#262932] overflow-hidden">
                <div
                  className="h-full bg-[#F05438] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#2A2D36] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={extracting}
              className="px-4 py-2 rounded-md text-xs font-medium text-[#A6AEBC] hover:text-white hover:bg-[#262932] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!videoUrl || extracting}
              onClick={handleExtract}
              className="px-4 py-2 rounded-md bg-[#F05438] hover:bg-[#E0462A] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
            >
              {extracting ? 'Extracting…' : 'Import Reference Layer'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
