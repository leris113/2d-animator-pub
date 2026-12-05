import React from 'react';
import {
  Brush,
  Eraser,
  Droplet,
  PaintBucket,
  Shapes,
  LassoSelect,
  Pipette,
  Type,
  Hand,
  Trash2,
} from 'lucide-react';
import { ToolId } from '../types/animation';
import {
  ShortcutActionId,
  ShortcutMap,
  formatShortcutLabel,
} from '../utils/shortcuts';

interface ToolRailProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  activeColor: string;
  onClearActiveLayer: () => void;
  shortcuts: ShortcutMap;
}

const TOOLS: {
  id: ToolId;
  label: string;
  shortcutAction: ShortcutActionId;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'brush', label: 'Brush', shortcutAction: 'tool.brush', icon: Brush },
  { id: 'eraser', label: 'Eraser', shortcutAction: 'tool.eraser', icon: Eraser },
  { id: 'blur', label: 'Blur & FX Brush', shortcutAction: 'tool.blur', icon: Droplet },
  { id: 'bucket', label: 'Fill Bucket', shortcutAction: 'tool.bucket', icon: PaintBucket },
  { id: 'shape', label: 'Shapes', shortcutAction: 'tool.shape', icon: Shapes },
  { id: 'select', label: 'Select & Transform', shortcutAction: 'tool.select', icon: LassoSelect },
  { id: 'eyedropper', label: 'Eyedropper', shortcutAction: 'tool.eyedropper', icon: Pipette },
  { id: 'text', label: 'Text', shortcutAction: 'tool.text', icon: Type },
  { id: 'pan', label: 'Pan Canvas', shortcutAction: 'tool.pan', icon: Hand },
];

export const ToolRail: React.FC<ToolRailProps> = ({
  activeTool,
  onSelectTool,
  activeColor,
  onClearActiveLayer,
  shortcuts,
}) => {
  return (
    <aside className="w-14 shrink-0 bg-[#1B1D22] border-r border-[#2A2D36] flex flex-col items-center justify-between py-3 z-20">
      <div className="flex flex-col items-center gap-1.5">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          const keyLabel = formatShortcutLabel(shortcuts[tool.shortcutAction]);
          return (
            <button
              key={tool.id}
              onClick={() => onSelectTool(tool.id)}
              title={`${tool.label} (${keyLabel})`}
              aria-label={`${tool.label} (${keyLabel})`}
              aria-pressed={isActive}
              className={`group relative w-10 h-10 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#F05438] text-white shadow-sm'
                  : 'text-[#9CA4B4] hover:text-white hover:bg-[#262932]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-2.5 px-2.5 py-1 rounded-md bg-[#111216] border border-[#2F333E] text-[11px] font-medium text-[#EEF0F4] whitespace-nowrap shadow-xl z-50 flex items-center gap-2">
                <span>{tool.label}</span>
                <kbd className="font-mono text-[10px] text-[#9BA3B4] bg-[#22252D] px-1 py-0.5 rounded">
                  {keyLabel}
                </kbd>
              </span>
            </button>
          );
        })}
      </div>

      {/* Bottom: Active Color Indicator + Clear Active Layer */}
      <div className="flex flex-col items-center gap-2.5 pt-3 border-t border-[#2A2D36]">
        <div
          title={`Active Color: ${activeColor}`}
          className="w-7 h-7 rounded-full border-2 border-[#3C414E] shadow-inner"
          style={{ backgroundColor: activeColor }}
        />
        <button
          onClick={onClearActiveLayer}
          title="Clear Active Layer on This Frame"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#8B93A3] hover:text-[#FF7B66] hover:bg-[#262932] transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
