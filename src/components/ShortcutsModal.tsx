import React, { useState, useEffect } from 'react';
import { X, RotateCcw, Keyboard } from 'lucide-react';
import {
  ShortcutActionId,
  ShortcutMap,
  SHORTCUT_DEFINITIONS,
  formatShortcutLabel,
  normalizeKeyboardEventToBinding,
} from '../utils/shortcuts';

interface ShortcutsModalProps {
  shortcuts: ShortcutMap;
  onChangeShortcut: (action: ShortcutActionId, binding: string) => void;
  onResetShortcuts: () => void;
  onClose: () => void;
}

const GROUPS = ['Drawing Tools', 'Playback & Timeline', 'Canvas & Workspace'] as const;

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  shortcuts,
  onChangeShortcut,
  onResetShortcuts,
  onClose,
}) => {
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [conflictNote, setConflictNote] = useState<string | null>(null);

  useEffect(() => {
    if (!recordingId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        setConflictNote(null);
        return;
      }
      const binding = normalizeKeyboardEventToBinding(e);
      if (!binding) return;

      const existing = SHORTCUT_DEFINITIONS.find(
        (d) => d.id !== recordingId && shortcuts[d.id] === binding
      );
      if (existing) {
        setConflictNote(
          `Assigned "${formatShortcutLabel(binding)}" (note: also used by ${existing.label}).`
        );
      } else {
        setConflictNote(null);
      }
      onChangeShortcut(recordingId, binding);
      setRecordingId(null);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recordingId, shortcuts, onChangeShortcut]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[660px] bg-[#1B1D22] border border-[#303440] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[84vh]"
      >
        <div className="px-5 py-3.5 border-b border-[#2A2D36] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#F05438]" />
            <div>
              <h2 className="text-base font-semibold text-[#F5F7FA]">
                Adjustable Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-[#8A92A4]">
                Click any keycap to rebind it. Press Esc to cancel.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetShortcuts();
                setConflictNote(null);
                setRecordingId(null);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#252832] hover:bg-[#303442] text-xs font-medium text-[#C5CBD6] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shortcuts"
              className="p-1.5 rounded-md text-[#8D95A5] hover:text-white hover:bg-[#262932] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {conflictNote && (
          <div className="px-5 py-2 bg-[#2B2418] border-b border-[#4A3B1E] text-xs text-[#F4C97A]">
            {conflictNote}
          </div>
        )}

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-6 overflow-y-auto">
          {GROUPS.map((group) => {
            const defs = SHORTCUT_DEFINITIONS.filter((d) => d.group === group);
            return (
              <div key={group} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8E96A8]">
                  {group}
                </h3>
                <div className="space-y-1.5">
                  {defs.map((def) => {
                    const isRecording = recordingId === def.id;
                    const current = shortcuts[def.id];
                    return (
                      <div
                        key={def.id}
                        className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#232630] last:border-b-0"
                      >
                        <span className="text-[#D4D9E3] truncate">{def.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setRecordingId(isRecording ? null : def.id)
                          }
                          className={`font-mono text-[11px] px-2 py-0.5 rounded border shrink-0 transition-colors cursor-pointer ${
                            isRecording
                              ? 'bg-[#F05438] border-[#F05438] text-white animate-pulse'
                              : 'bg-[#141518] border-[#2E323D] text-[#EEF0F4] hover:border-[#F05438]'
                          }`}
                        >
                          {isRecording ? 'Press key…' : formatShortcutLabel(current)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Fixed System Shortcuts Reference */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8E96A8]">
              System &amp; Navigation
            </h3>
            <div className="space-y-1.5 text-xs text-[#9BA3B4]">
              <div className="flex items-center justify-between py-1 border-b border-[#232630]">
                <span>Undo / Redo</span>
                <kbd className="font-mono text-[11px] text-[#C5CBD6] bg-[#141518] border border-[#2E323D] px-1.5 py-0.5 rounded">
                  Ctrl+Z / Ctrl+Shift+Z
                </kbd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#232630]">
                <span>Previous / Next Frame</span>
                <kbd className="font-mono text-[11px] text-[#C5CBD6] bg-[#141518] border border-[#2E323D] px-1.5 py-0.5 rounded">
                  ← / →
                </kbd>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Zoom In / Out</span>
                <kbd className="font-mono text-[11px] text-[#C5CBD6] bg-[#141518] border border-[#2E323D] px-1.5 py-0.5 rounded">
                  Scroll Wheel
                </kbd>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
