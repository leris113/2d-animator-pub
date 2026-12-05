import React, { useState, useRef } from 'react';
import {
  X,
  Plus,
  Trash2,
  Upload,
  Sparkles,
  Film,
} from 'lucide-react';
import {
  AnimationProject,
  CANVAS_PRESETS,
  FPS_OPTIONS,
  ProjectSummary,
} from '../types/animation';

interface ProjectsModalProps {
  currentProjectId: string;
  savedProjects: ProjectSummary[];
  initialView?: 'library' | 'new';
  onClose: () => void;
  onCreateProject: (opts: {
    name: string;
    width: number;
    height: number;
    fps: number;
    backgroundColor: string;
    frameCount: number;
  }) => void;
  onOpenProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onLoadStarterDemo: () => void;
  onImportProjectFile: (project: AnimationProject) => void;
}

const NEW_PAPER_COLORS = [
  { hex: '#FFFFFF', label: 'White' },
  { hex: '#FBF7EE', label: 'Warm Paper' },
  { hex: '#F1F5F9', label: 'Cool Slate' },
  { hex: '#141518', label: 'Dark Chalkboard' },
];

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  currentProjectId,
  savedProjects,
  initialView = 'library',
  onClose,
  onCreateProject,
  onOpenProject,
  onDeleteProject,
  onLoadStarterDemo,
  onImportProjectFile,
}) => {
  const [view, setView] = useState<'library' | 'new'>(initialView);
  const [name, setName] = useState('Untitled Flipbook');
  const [presetId, setPresetId] = useState(CANVAS_PRESETS[0].id);
  const [customWidth, setCustomWidth] = useState(CANVAS_PRESETS[0].width);
  const [customHeight, setCustomHeight] = useState(CANVAS_PRESETS[0].height);
  const [fps, setFps] = useState(12);
  const [frameCount, setFrameCount] = useState(1);
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clampDim = (v: number) => Math.max(256, Math.min(3840, Math.round(v / 2) * 2));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateProject({
      name: name.trim() || 'Untitled Flipbook',
      width: clampDim(customWidth || 1280),
      height: clampDim(customHeight || 720),
      fps,
      backgroundColor: bgColor,
      frameCount,
    });
    onClose();
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AnimationProject;
      if (
        !parsed ||
        typeof parsed.width !== 'number' ||
        !Array.isArray(parsed.frames) ||
        !Array.isArray(parsed.layers)
      ) {
        throw new Error('Invalid FlipDesk project file.');
      }
      onImportProjectFile(parsed);
      onClose();
    } catch {
      setImportError('Could not read that file. Please choose a valid .flipdesk.json export.');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] max-h-[82vh] bg-[#1B1D22] border border-[#303440] rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#2A2D36] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-[#F5F7FA]">Projects</h2>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141518] border border-[#262932]">
              <button
                onClick={() => setView('library')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  view === 'library'
                    ? 'bg-[#282C36] text-white'
                    : 'text-[#8B93A3] hover:text-white'
                }`}
              >
                Saved ({savedProjects.length})
              </button>
              <button
                onClick={() => setView('new')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  view === 'new'
                    ? 'bg-[#282C36] text-white'
                    : 'text-[#8B93A3] hover:text-white'
                }`}
              >
                New Project
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close projects modal"
            className="p-1.5 rounded-md text-[#8D95A5] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {view === 'library' ? (
            <div className="space-y-4">
              {/* Quick Actions Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setView('new')}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#F05438] hover:bg-[#E0462A] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Blank Flipbook</span>
                  </button>
                  <button
                    onClick={() => {
                      onLoadStarterDemo();
                      onClose();
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#252832] hover:bg-[#303442] text-xs font-medium text-[#E4E7EE] transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#F4A261]" />
                    <span>Load Bouncing Ball Demo</span>
                  </button>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.flipdesk.json"
                    onChange={handleFileImport}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#323642] hover:bg-[#252832] text-xs font-medium text-[#C5CBD6] transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import File</span>
                  </button>
                </div>
              </div>

              {importError && (
                <div className="px-3 py-2 rounded-md bg-[#2D1A1C] border border-[#5B272B] text-xs text-[#FCA5A5]">
                  {importError}
                </div>
              )}

              {/* Saved Projects Grid */}
              {savedProjects.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-[#2E323D] rounded-lg">
                  <Film className="w-8 h-8 text-[#525868] mx-auto mb-2" />
                  <p className="text-sm font-medium text-[#C8CED9]">
                    No saved projects yet
                  </p>
                  <p className="text-xs text-[#7E8696] mt-1">
                    Your work saves automatically to this browser.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {savedProjects.map((proj) => {
                    const isCurrent = proj.id === currentProjectId;
                    return (
                      <div
                        key={proj.id}
                        onClick={() => {
                          onOpenProject(proj.id);
                          onClose();
                        }}
                        className={`group rounded-lg border overflow-hidden transition-colors cursor-pointer ${
                          isCurrent
                            ? 'border-[#F05438] bg-[#22252E]'
                            : 'border-[#2D313C] bg-[#16181D] hover:border-[#495062]'
                        }`}
                      >
                        <div className="aspect-video bg-white relative overflow-hidden">
                          {proj.preview ? (
                            <img
                              src={proj.preview}
                              alt={proj.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <div className="w-full h-full bg-white" />
                          )}
                        </div>
                        <div className="p-2.5 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#EEF0F4] truncate">
                              {proj.name}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-[#858D9E] mt-0.5">
                              {proj.frameCount}f · {proj.fps} fps
                            </div>
                          </div>
                          {!isCurrent && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteProject(proj.id);
                              }}
                              title="Delete project"
                              className="p-1 rounded text-[#788092] hover:text-[#FF8573] hover:bg-[#312124] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreate} className="space-y-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#C5CBD6]">
                  Project Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Animation"
                  className="w-full bg-[#141518] border border-[#2F333E] rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-[#F05438]"
                />
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-[#C5CBD6]">
                  Canvas Size (Preset or Custom)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {CANVAS_PRESETS.map((preset) => {
                    const selected =
                      preset.id === presetId &&
                      customWidth === preset.width &&
                      customHeight === preset.height;
                    return (
                      <button
                        type="button"
                        key={preset.id}
                        onClick={() => {
                          setPresetId(preset.id);
                          setCustomWidth(preset.width);
                          setCustomHeight(preset.height);
                        }}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#262A34] border-[#F05438] text-white'
                            : 'bg-[#141518] border-[#2A2D36] text-[#A6AEBC] hover:border-[#424756]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{preset.ratio}</div>
                        <div className="text-[11px] text-[#8F97A7] mt-0.5 truncate">
                          {preset.label}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[#6F7787] mt-1">
                          {preset.width}×{preset.height}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <div className="flex-1">
                    <label className="block text-[11px] text-[#8E96A8] mb-1">
                      Width (px)
                    </label>
                    <input
                      type="number"
                      min={256}
                      max={3840}
                      step={2}
                      value={customWidth}
                      onChange={(e) => {
                        setPresetId('custom');
                        setCustomWidth(Number(e.target.value));
                      }}
                      className="w-full bg-[#141518] border border-[#2F333E] rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-[#F05438]"
                    />
                  </div>
                  <div className="pt-5 text-xs text-[#6F7787]">×</div>
                  <div className="flex-1">
                    <label className="block text-[11px] text-[#8E96A8] mb-1">
                      Height (px)
                    </label>
                    <input
                      type="number"
                      min={256}
                      max={3840}
                      step={2}
                      value={customHeight}
                      onChange={(e) => {
                        setPresetId('custom');
                        setCustomHeight(Number(e.target.value));
                      }}
                      className="w-full bg-[#141518] border border-[#2F333E] rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-[#F05438]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#C5CBD6]">
                    Frame Rate (FPS)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {FPS_OPTIONS.map((f) => (
                      <button
                        type="button"
                        key={f}
                        onClick={() => setFps(f)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                          fps === f
                            ? 'bg-[#F05438] text-white font-semibold'
                            : 'bg-[#141518] border border-[#2A2D36] text-[#A6AEBC] hover:text-white'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#C5CBD6]">
                    Starting Frames
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 3, 6, 12].map((count) => (
                      <button
                        type="button"
                        key={count}
                        onClick={() => setFrameCount(count)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                          frameCount === count
                            ? 'bg-[#F05438] text-white font-semibold'
                            : 'bg-[#141518] border border-[#2A2D36] text-[#A6AEBC] hover:text-white'
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#C5CBD6]">
                    Paper Backdrop
                  </label>
                  <div className="flex items-center gap-2">
                    {NEW_PAPER_COLORS.map((p) => (
                      <button
                        type="button"
                        key={p.hex}
                        onClick={() => setBgColor(p.hex)}
                        title={p.label}
                        className={`w-8 h-8 rounded-md border-2 transition-transform cursor-pointer ${
                          bgColor === p.hex
                            ? 'border-[#F05438] scale-105'
                            : 'border-[#383D4B]'
                        }`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#2A2D36]">
                <button
                  type="button"
                  onClick={() => setView('library')}
                  className="px-4 py-2 rounded-md text-xs font-medium text-[#A6AEBC] hover:text-white hover:bg-[#262932] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-[#F05438] hover:bg-[#E0462A] text-white text-xs font-semibold cursor-pointer"
                >
                  Create Project
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
