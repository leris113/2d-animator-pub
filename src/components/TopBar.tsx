import React, { useState, useRef, useEffect } from 'react';
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Layers,
  Grid3X3,
  FolderOpen,
  FilePlus2,
  Download,
  Keyboard,
  SlidersHorizontal,
  Settings,
  Expand,
  Eye,
  Wand2,
} from 'lucide-react';
import { AdjustmentId, GridStyle, OnionSkinSettings } from '../types/animation';
import { ADJUSTMENT_MENU_ITEMS } from '../utils/adjustmentsEngine';

interface TopBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  gridStyle: GridStyle;
  onChangeGridStyle: (style: GridStyle) => void;
  onionSkin: OnionSkinSettings;
  onChangeOnionSkin: (next: OnionSkinSettings) => void;
  overscanEnabled: boolean;
  onToggleOverscan: () => void;
  activeAdjustmentId: AdjustmentId | null;
  onSelectAdjustment: (id: AdjustmentId) => void;
  zenMode: boolean;
  onToggleZenMode: () => void;
  onOpenProjectSettings: () => void;
  onOpenProjects: () => void;
  onNewProject: () => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  isDesktopInstalled?: boolean;
  isPWAInstallable?: boolean;
  onClickInstallDesktop?: () => void;
}

const GRID_OPTIONS: { id: GridStyle; label: string }[] = [
  { id: 'none', label: 'No Grid' },
  { id: 'square', label: 'Square Grid' },
  { id: 'rule-of-thirds', label: 'Rule of Thirds' },
  { id: 'animation-field', label: 'Animation Field' },
  { id: 'perspective-1pt', label: '1-Point Perspective' },
  { id: 'perspective-2pt', label: '2-Point Perspective' },
];

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  onRenameProject,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  gridStyle,
  onChangeGridStyle,
  onionSkin,
  onChangeOnionSkin,
  overscanEnabled,
  onToggleOverscan,
  activeAdjustmentId,
  onSelectAdjustment,
  zenMode,
  onToggleZenMode,
  onOpenProjectSettings,
  onOpenProjects,
  onNewProject,
  onOpenExport,
  onOpenShortcuts,
  isDesktopInstalled = false,
  isPWAInstallable = false,
  onClickInstallDesktop,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(projectName);
  const [openMenu, setOpenMenu] = useState<'onion' | 'grid' | 'adjustments' | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftTitle(projectName);
  }, [projectName]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenu(null);
      }
    };
    if (openMenu) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [openMenu]);

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== projectName) {
      onRenameProject(trimmed);
    } else {
      setDraftTitle(projectName);
    }
  };

  return (
    <header className="h-12 shrink-0 bg-[#1B1D22] border-b border-[#2A2D36] px-4 flex items-center justify-between gap-6 z-30">
      {/* Zone 1: Brand & Project Title */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-6 h-6 rounded-md bg-[#F05438] flex items-center justify-center shrink-0">
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="2.5"
                y="3.5"
                width="8"
                height="9.5"
                rx="1.5"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                opacity="0.55"
              />
              <rect
                x="5.5"
                y="2"
                width="8"
                height="10.5"
                rx="1.5"
                fill="#FFFFFF"
              />
            </svg>
          </div>
          <span className="text-[15px] font-bold tracking-tight text-[#F5F7FA] whitespace-nowrap">
            FlipDesk
          </span>
        </div>

        <span className="text-[#3A3E4A] select-none">/</span>

        <button
          onClick={onNewProject}
          title="Start a new project"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#252832] hover:bg-[#303442] text-xs font-medium text-[#EEF0F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5 text-[#F05438]" />
          <span>New Project</span>
        </button>

        <button
          onClick={onOpenProjects}
          title="Browse saved projects"
          className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium text-[#A6AEBC] hover:text-[#F5F7FA] hover:bg-[#262932] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Projects</span>
        </button>

        {editingTitle ? (
          <input
            autoFocus
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setDraftTitle(projectName);
                setEditingTitle(false);
              }
            }}
            className="bg-[#141518] border border-[#F05438] rounded px-2 py-0.5 text-sm font-medium text-[#F5F7FA] outline-none w-48"
          />
        ) : (
          <button
            onClick={() => setEditingTitle(true)}
            title="Click to rename project"
            className="text-sm font-medium text-[#E4E7EE] hover:text-white px-2 py-1 rounded-md hover:bg-[#262932] transition-colors truncate max-w-[200px] cursor-text"
          >
            {projectName}
          </button>
        )}
      </div>

      {/* Zone 2: Studio Viewport Controls */}
      <div
        ref={menuContainerRef}
        className="flex items-center gap-1.5 shrink-0"
      >
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 pr-2 border-r border-[#2A2D36]">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md text-[#B8BFCC] hover:text-white hover:bg-[#262932] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="p-1.5 rounded-md text-[#B8BFCC] hover:text-white hover:bg-[#262932] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-0.5 px-2 border-r border-[#2A2D36]">
          <button
            onClick={onZoomOut}
            title="Zoom Out (-)"
            className="p-1.5 rounded-md text-[#B8BFCC] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={onResetZoom}
            title="Fit Canvas to Screen (0)"
            className="px-2 py-1 rounded-md text-xs font-mono tabular-nums text-[#D2D7E0] hover:text-white hover:bg-[#262932] transition-colors min-w-[54px] text-center cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={onZoomIn}
            title="Zoom In (+)"
            className="p-1.5 rounded-md text-[#B8BFCC] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={onResetZoom}
            title="Reset View (0)"
            className="p-1.5 rounded-md text-[#B8BFCC] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Onion Skin Toggle & Popover */}
        <div className="relative flex items-center pl-1">
          <div className="flex items-center rounded-md bg-[#23262E] p-0.5 border border-[#2F333E]">
            <button
              onClick={() =>
                onChangeOnionSkin({ ...onionSkin, enabled: !onionSkin.enabled })
              }
              title="Toggle Onion Skin (O)"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                onionSkin.enabled
                  ? 'bg-[#F05438]/18 text-[#FF8770]'
                  : 'text-[#A6AEBC] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Onion Skin</span>
            </button>
            <button
              onClick={() =>
                setOpenMenu(openMenu === 'onion' ? null : 'onion')
              }
              title="Onion Skin Settings"
              className={`p-1 rounded text-[#9BA3B4] hover:text-white hover:bg-[#2E323D] transition-colors cursor-pointer ${
                openMenu === 'onion' ? 'bg-[#2E323D] text-white' : ''
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          {openMenu === 'onion' && (
            <div className="absolute top-full left-0 mt-2 w-64 bg-[#1E2027] border border-[#323642] rounded-lg shadow-2xl p-4 space-y-3.5 z-50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#EEF0F4]">
                  Onion Skin Settings
                </span>
                <button
                  onClick={() =>
                    onChangeOnionSkin({
                      ...onionSkin,
                      enabled: !onionSkin.enabled,
                    })
                  }
                  className={`text-xs font-medium px-2 py-0.5 rounded cursor-pointer ${
                    onionSkin.enabled
                      ? 'bg-[#F05438] text-white'
                      : 'bg-[#2C303A] text-[#A6AEBC]'
                  }`}
                >
                  {onionSkin.enabled ? 'On' : 'Off'}
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#A6AEBC]">
                  <span>Previous Frames</span>
                  <span className="font-mono tabular-nums text-[#E4E7EE]">
                    {onionSkin.prevFrames}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={onionSkin.prevFrames}
                  onChange={(e) =>
                    onChangeOnionSkin({
                      ...onionSkin,
                      prevFrames: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#A6AEBC]">
                  <span>Next Frames</span>
                  <span className="font-mono tabular-nums text-[#E4E7EE]">
                    {onionSkin.nextFrames}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={1}
                  value={onionSkin.nextFrames}
                  onChange={(e) =>
                    onChangeOnionSkin({
                      ...onionSkin,
                      nextFrames: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#A6AEBC]">
                  <span>Opacity</span>
                  <span className="font-mono tabular-nums text-[#E4E7EE]">
                    {Math.round(onionSkin.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={Math.round(onionSkin.opacity * 100)}
                  onChange={(e) =>
                    onChangeOnionSkin({
                      ...onionSkin,
                      opacity: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-[#2D313B]">
                <span className="text-xs text-[#A6AEBC]">Red / Blue Tint</span>
                <button
                  onClick={() =>
                    onChangeOnionSkin({
                      ...onionSkin,
                      tinted: !onionSkin.tinted,
                    })
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    onionSkin.tinted
                      ? 'bg-[#2C313E] text-white'
                      : 'bg-[#17191E] text-[#8B93A3]'
                  }`}
                >
                  {onionSkin.tinted ? 'Tinted' : 'Original'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Grid Menu */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'grid' ? null : 'grid')}
            title="Canvas Guides & Grid"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              gridStyle !== 'none'
                ? 'bg-[#282C36] text-white'
                : 'text-[#A6AEBC] hover:text-white hover:bg-[#262932]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>Grid</span>
          </button>

          {openMenu === 'grid' && (
            <div className="absolute top-full right-0 mt-2 w-44 bg-[#1E2027] border border-[#323642] rounded-lg shadow-2xl p-1.5 z-50">
              {GRID_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    onChangeGridStyle(opt.id);
                    setOpenMenu(null);
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                    gridStyle === opt.id
                      ? 'bg-[#F05438] text-white'
                      : 'text-[#C5CBD6] hover:bg-[#2A2E38] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {/* Adjustments Icon & FlipDesk Studio Menu */}
        <div className="relative">
          <button
            onClick={() =>
              setOpenMenu(openMenu === 'adjustments' ? null : 'adjustments')
            }
            title="Layer Adjustments & Filters (Color, Blur, FX, Liquify)"
            aria-label="Adjustments"
            aria-expanded={openMenu === 'adjustments'}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeAdjustmentId || openMenu === 'adjustments'
                ? 'bg-[#F05438] text-white shadow-sm'
                : 'text-[#A6AEBC] hover:text-white hover:bg-[#262932]'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Adjust</span>
          </button>

          {openMenu === 'adjustments' && (
            <div className="absolute top-full right-0 mt-2 w-60 max-h-[75vh] overflow-y-auto bg-[#1B1D22] border border-[#323642] rounded-lg shadow-2xl p-2 z-50">
              <div className="px-2 pt-0.5 pb-2 mb-1 border-b border-[#2A2D36] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F5F7FA]">
                  Layer Adjustments
                </span>
                <span className="text-[10px] text-[#7D8596]">Active Layer</span>
              </div>

              {(['Color', 'Blur', 'Effects', 'Warp & Stamp'] as const).map(
                (group, gIdx) => {
                  const items = ADJUSTMENT_MENU_ITEMS.filter(
                    (it) => it.group === group
                  );
                  return (
                    <div
                      key={group}
                      className={
                        gIdx > 0 ? 'mt-1.5 pt-1.5 border-t border-[#262932]' : ''
                      }
                    >
                      <div className="px-2 py-1 text-[10px] font-medium text-[#7D8596]">
                        {group}
                      </div>
                      <div className="space-y-0.5">
                        {items.map((item) => {
                          const isCurrent = activeAdjustmentId === item.id;
                          return (
                            <button
                              key={item.id}
                              onClick={() => {
                                onSelectAdjustment(item.id);
                                setOpenMenu(null);
                              }}
                              title={item.description}
                              className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#F05438] text-white'
                                  : 'text-[#D4D9E2] hover:bg-[#262932] hover:text-white'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </div>

        {/* Extended Stage / Overscan Toggle */}
        <button
          onClick={onToggleOverscan}
          title="Extended Stage (Overscan): Draw outside the camera frame so the 2.5D camera can pan and reveal it (X)"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            overscanEnabled
              ? 'bg-[#F05438]/20 text-[#FF8770] border border-[#F05438]/50'
              : 'text-[#A6AEBC] hover:text-white hover:bg-[#262932]'
          }`}
        >
          <Expand className="w-3.5 h-3.5" />
          <span>Overscan</span>
        </button>

        {/* Zen Mode Toggle */}
        <button
          onClick={onToggleZenMode}
          title="Zen Mode: Hide panels & toolbars for calm, distraction-free drawing (Z)"
          className={`p-1.5 rounded-md transition-colors cursor-pointer ${
            zenMode
              ? 'bg-[#2A9D8F]/25 text-[#6EE7D8]'
              : 'text-[#9BA3B4] hover:text-white hover:bg-[#262932]'
          }`}
        >
          <Eye className="w-4 h-4" />
        </button>
      </div>

      {/* Zone 3: Project Settings, Shortcuts & Export CTA */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenProjectSettings}
          title="Project & Canvas Settings (Canvas Size, Eye-Comfort, Background Textures)"
          aria-label="Project Settings"
          className="p-1.5 rounded-md text-[#B8BFCC] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          onClick={onOpenShortcuts}
          title="Adjustable Keyboard Shortcuts (?)"
          aria-label="Keyboard Shortcuts"
          className="p-1.5 rounded-md text-[#9BA3B4] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
        >
          <Keyboard className="w-4 h-4" />
        </button>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#F05438] hover:bg-[#E0462A] active:scale-[0.98] text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
