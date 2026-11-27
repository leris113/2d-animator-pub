import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_GROUPS: {
  title: string;
  items: { key: string; label: string }[];
}[] = [
  {
    title: 'Drawing Tools',
    items: [
      { key: 'B', label: 'Brush / Pen' },
      { key: 'E', label: 'Eraser' },
      { key: 'G', label: 'Fill Bucket' },
      { key: 'L', label: 'Shapes (Line / Box / Oval)' },
      { key: 'V', label: 'Lasso Select & Transform' },
      { key: 'I', label: 'Eyedropper' },
      { key: 'T', label: 'Text Tool' },
      { key: '[ / ]', label: 'Decrease / Increase Brush Size' },
    ],
  },
  {
    title: 'Playback & Timeline',
    items: [
      { key: 'Space', label: 'Play / Pause (or Hold + Drag to Pan)' },
      { key: ', / .', label: 'Previous / Next Frame' },
      { key: '← / →', label: 'Previous / Next Frame' },
      { key: 'N', label: 'Add Blank Frame' },
      { key: 'D', label: 'Duplicate Current Frame' },
      { key: 'K', label: 'Add / Update Layer Keyframe' },
      { key: 'M', label: 'Drop Timeline Marker' },
      { key: 'O', label: 'Toggle Onion Skin' },
    ],
  },
  {
    title: 'Canvas & Editing',
    items: [
      { key: 'Ctrl+Z', label: 'Undo' },
      { key: 'Ctrl+Shift+Z', label: 'Redo' },
      { key: 'Scroll', label: 'Zoom In / Out' },
      { key: '0', label: 'Fit Canvas to Viewport' },
      { key: 'H', label: 'Pan Tool' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[600px] bg-[#1B1D22] border border-[#303440] rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#2A2D36] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#F5F7FA]">
            Keyboard Shortcuts
          </h2>
          <button
            onClick={onClose}
            aria-label="Close shortcuts"
            className="p-1.5 rounded-md text-[#8D95A5] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-6 max-h-[70vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#9BA3B4]">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={`${group.title}-${item.key}`}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-[#D4D9E3]">{item.label}</span>
                    <kbd className="font-mono text-[11px] text-[#EEF0F4] bg-[#141518] border border-[#2E323D] px-1.5 py-0.5 rounded shrink-0">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
