import React, { useState } from 'react';
import {
  X,
  Film,
  Image as ImageIcon,
  FileCode2,
  Grid2X2,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { AnimationProject } from '../types/animation';
import { buildExposureMap } from '../utils/animationEngine';
import {
  exportCurrentFrameAsPng,
  exportProjectAsGif,
  exportProjectAsJson,
  exportProjectAsSpriteSheet,
  exportProjectAsWebM,
} from '../utils/videoExporter';

interface ExportModalProps {
  project: AnimationProject;
  currentFrameIndex: number;
  timelineFrame?: number;
  onClose: () => void;
}

type ExportTab = 'gif' | 'webm' | 'spritesheet' | 'png' | 'project';

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  currentFrameIndex,
  timelineFrame,
  onClose,
}) => {
  const [tab, setTab] = useState<ExportTab>('gif');
  const [gifScale, setGifScale] = useState<number>(0.5);
  const [webmLoops, setWebmLoops] = useState<number>(2);
  const [transparentBg, setTransparentBg] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { totalExposureFrames } = buildExposureMap(project.frames);
  const activeExportFrame = timelineFrame ?? currentFrameIndex;
  const durationSec = (totalExposureFrames / Math.max(1, project.fps)).toFixed(2);

  const handleExport = async () => {
    setExporting(true);
    setProgress(0);
    setDoneMessage(null);
    setErrorMsg(null);

    try {
      if (tab === 'gif') {
        await exportProjectAsGif(project, gifScale, setProgress);
        setDoneMessage('Animated GIF downloaded.');
      } else if (tab === 'webm') {
        await exportProjectAsWebM(project, webmLoops, setProgress);
        setDoneMessage('WebM video downloaded.');
      } else if (tab === 'spritesheet') {
        await exportProjectAsSpriteSheet(project, 0.5, transparentBg);
        setProgress(100);
        setDoneMessage('PNG sprite sheet downloaded.');
      } else if (tab === 'png') {
        await exportCurrentFrameAsPng(project, activeExportFrame, transparentBg);
        setProgress(100);
        setDoneMessage(`Frame ${activeExportFrame + 1} PNG downloaded.`);
      } else if (tab === 'project') {
        exportProjectAsJson(project);
        setProgress(100);
        setDoneMessage('Editable project file downloaded.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Export failed. Please try again.'
      );
    } finally {
      setExporting(false);
    }
  };

  const tabs: {
    id: ExportTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'gif', label: 'Animated GIF', icon: Film },
    { id: 'webm', label: 'WebM Video', icon: Film },
    { id: 'spritesheet', label: 'Sprite Sheet', icon: Grid2X2 },
    { id: 'png', label: 'Current Frame', icon: ImageIcon },
    { id: 'project', label: 'Project Backup', icon: FileCode2 },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] bg-[#1B1D22] border border-[#303440] rounded-xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#2A2D36] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#F5F7FA]">
              Export Animation
            </h2>
            <p className="text-xs text-[#8D95A5] mt-0.5 font-mono tabular-nums">
              {project.width} × {project.height} · {totalExposureFrames} frames ·{' '}
              {project.fps} FPS · {durationSec}s
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 rounded-md text-[#8D95A5] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Selector */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#141518] border border-[#262932]">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setTab(t.id);
                    setDoneMessage(null);
                    setErrorMsg(null);
                  }}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#282C36] text-white'
                      : 'text-[#8B93A3] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate max-w-full">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Format Options */}
        <div className="p-5 space-y-4">
          {tab === 'gif' && (
            <div className="space-y-3">
              <p className="text-xs text-[#A6AEBC] leading-relaxed">
                Exports a looping GIF89a animation directly in your browser. Great for sharing on social feeds, chats, and portfolios.
              </p>
              <div className="flex items-center justify-between py-2 border-t border-[#262932]">
                <span className="text-xs font-medium text-[#D5DAE4]">
                  Output Resolution
                </span>
                <div className="flex items-center gap-1 bg-[#141518] p-1 rounded-md border border-[#262932]">
                  {[
                    { scale: 0.35, label: 'Compact' },
                    { scale: 0.5, label: 'Standard' },
                    { scale: 0.75, label: 'High' },
                  ].map((opt) => (
                    <button
                      key={opt.scale}
                      onClick={() => setGifScale(opt.scale)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                        gifScale === opt.scale
                          ? 'bg-[#F05438] text-white'
                          : 'text-[#9BA3B4] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-xs font-mono tabular-nums text-[#8B93A3]">
                Final size: {Math.round(project.width * gifScale)} ×{' '}
                {Math.round(project.height * gifScale)} px
              </div>
            </div>
          )}

          {tab === 'webm' && (
            <div className="space-y-3">
              <p className="text-xs text-[#A6AEBC] leading-relaxed">
                Records your full-resolution animation at {project.fps} FPS as a crisp WebM video file.
              </p>
              <div className="flex items-center justify-between py-2 border-t border-[#262932]">
                <span className="text-xs font-medium text-[#D5DAE4]">
                  Loop Cycles
                </span>
                <div className="flex items-center gap-1 bg-[#141518] p-1 rounded-md border border-[#262932]">
                  {[1, 2, 3, 5].map((count) => (
                    <button
                      key={count}
                      onClick={() => setWebmLoops(count)}
                      className={`px-3 py-1 rounded text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                        webmLoops === count
                          ? 'bg-[#F05438] text-white'
                          : 'text-[#9BA3B4] hover:text-white'
                      }`}
                    >
                      {count}×
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-xs font-mono tabular-nums text-[#8B93A3]">
                Video length:{' '}
                {(
                  (totalExposureFrames * webmLoops) /
                  Math.max(1, project.fps)
                ).toFixed(1)}
                s ({project.width} × {project.height})
              </div>
            </div>
          )}

          {(tab === 'spritesheet' || tab === 'png') && (
            <div className="space-y-3">
              <p className="text-xs text-[#A6AEBC] leading-relaxed">
                {tab === 'spritesheet'
                  ? 'Tiles all animation frames onto a single PNG sprite sheet for game engines like Godot, Unity, or Phaser.'
                  : `Exports timeline frame ${activeExportFrame + 1} at full ${project.width} × ${project.height} resolution.`}
              </p>
              <label className="flex items-center justify-between py-2 border-t border-[#262932] cursor-pointer">
                <span className="text-xs font-medium text-[#D5DAE4]">
                  Transparent Background
                </span>
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => setTransparentBg(e.target.checked)}
                  className="accent-[#F05438] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          )}

          {tab === 'project' && (
            <p className="text-xs text-[#A6AEBC] leading-relaxed">
              Saves a complete <span className="font-mono text-[#E4E7EE]">.flipdesk.json</span> file containing all layers, frames, canvas dimensions, and FPS settings so you can reopen it on any desktop browser.
            </p>
          )}

          {/* Progress Bar */}
          {exporting && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs text-[#A6AEBC]">
                <span>Rendering frames…</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#141518] overflow-hidden">
                <div
                  className="h-full bg-[#F05438] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {doneMessage && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-[#16271F] border border-[#244A37] text-xs text-[#6EE7B7]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{doneMessage}</span>
            </div>
          )}

          {errorMsg && (
            <div className="px-3 py-2 rounded-md bg-[#2D1A1C] border border-[#5B272B] text-xs text-[#FCA5A5]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[#16181D] border-t border-[#2A2D36] flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs font-medium text-[#A6AEBC] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#F05438] hover:bg-[#E0462A] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {exporting
                ? 'Exporting…'
                : tab === 'gif'
                  ? 'Download GIF'
                  : tab === 'webm'
                    ? 'Download WebM'
                    : tab === 'spritesheet'
                      ? 'Download Sprite Sheet'
                      : tab === 'png'
                        ? 'Download PNG'
                        : 'Save Project File'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
