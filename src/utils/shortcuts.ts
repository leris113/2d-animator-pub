/**
 * Customizable Keyboard Shortcuts System for FlipDesk.
 * Supports full user rebinding, conflict resolution, and localStorage persistence.
 */

export type ShortcutActionId =
  | 'tool.brush'
  | 'tool.eraser'
  | 'tool.blur'
  | 'tool.bucket'
  | 'tool.shape'
  | 'tool.select'
  | 'tool.eyedropper'
  | 'tool.text'
  | 'tool.pan'
  | 'brush.smaller'
  | 'brush.larger'
  | 'timeline.prevFrame'
  | 'timeline.nextFrame'
  | 'timeline.addFrame'
  | 'timeline.duplicateFrame'
  | 'timeline.addKeyframe'
  | 'timeline.addMarker'
  | 'view.onionSkin'
  | 'view.overscan'
  | 'view.zenMode'
  | 'view.resetZoom'
  | 'view.zoomIn'
  | 'view.zoomOut';

export type ShortcutMap = Record<ShortcutActionId, string>;

export interface ShortcutDefinition {
  id: ShortcutActionId;
  label: string;
  group: 'Drawing Tools' | 'Playback & Timeline' | 'Canvas & View';
  defaultKey: string;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  // Drawing Tools
  { id: 'tool.brush', label: 'Brush / Pen', group: 'Drawing Tools', defaultKey: 'b' },
  { id: 'tool.eraser', label: 'Eraser', group: 'Drawing Tools', defaultKey: 'e' },
  { id: 'tool.blur', label: 'Blur & FX Brush', group: 'Drawing Tools', defaultKey: 'u' },
  { id: 'tool.bucket', label: 'Fill Bucket', group: 'Drawing Tools', defaultKey: 'g' },
  { id: 'tool.shape', label: 'Shapes (Line / Box / Oval)', group: 'Drawing Tools', defaultKey: 'l' },
  { id: 'tool.select', label: 'Select & Edit Points', group: 'Drawing Tools', defaultKey: 'v' },
  { id: 'tool.eyedropper', label: 'Eyedropper', group: 'Drawing Tools', defaultKey: 'i' },
  { id: 'tool.text', label: 'Text Tool', group: 'Drawing Tools', defaultKey: 't' },
  { id: 'tool.pan', label: 'Pan Canvas', group: 'Drawing Tools', defaultKey: 'h' },
  { id: 'brush.smaller', label: 'Decrease Brush / Eraser Size', group: 'Drawing Tools', defaultKey: '[' },
  { id: 'brush.larger', label: 'Increase Brush / Eraser Size', group: 'Drawing Tools', defaultKey: ']' },

  // Playback & Timeline
  { id: 'timeline.prevFrame', label: 'Previous Frame', group: 'Playback & Timeline', defaultKey: ',' },
  { id: 'timeline.nextFrame', label: 'Next Frame', group: 'Playback & Timeline', defaultKey: '.' },
  { id: 'timeline.addFrame', label: 'Add Blank Frame', group: 'Playback & Timeline', defaultKey: 'n' },
  { id: 'timeline.duplicateFrame', label: 'Duplicate Current Frame', group: 'Playback & Timeline', defaultKey: 'd' },
  { id: 'timeline.addKeyframe', label: 'Add / Update Keyframe', group: 'Playback & Timeline', defaultKey: 'k' },
  { id: 'timeline.addMarker', label: 'Drop Timeline Marker', group: 'Playback & Timeline', defaultKey: 'm' },
  { id: 'view.onionSkin', label: 'Toggle Onion Skin', group: 'Playback & Timeline', defaultKey: 'o' },

  // Canvas & View
  { id: 'view.overscan', label: 'Toggle Extended Stage (Overscan)', group: 'Canvas & View', defaultKey: 'x' },
  { id: 'view.zenMode', label: 'Toggle Zen Mode', group: 'Canvas & View', defaultKey: 'f' },
  { id: 'view.resetZoom', label: 'Fit Canvas to Viewport', group: 'Canvas & View', defaultKey: '0' },
  { id: 'view.zoomIn', label: 'Zoom In', group: 'Canvas & View', defaultKey: '=' },
  { id: 'view.zoomOut', label: 'Zoom Out', group: 'Canvas & View', defaultKey: '-' },
];

export const DEFAULT_SHORTCUTS: ShortcutMap = SHORTCUT_DEFINITIONS.reduce(
  (acc, def) => {
    acc[def.id] = def.defaultKey;
    return acc;
  },
  {} as ShortcutMap
);

const STORAGE_KEY = 'flipdesk_custom_shortcuts_v1';

export function loadShortcuts(): ShortcutMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHORTCUTS };
    const parsed = JSON.parse(raw) as Partial<ShortcutMap>;
    return { ...DEFAULT_SHORTCUTS, ...parsed };
  } catch {
    return { ...DEFAULT_SHORTCUTS };
  }
}

export function saveShortcuts(map: ShortcutMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeKeyboardEventToBinding(e: KeyboardEvent): string | null {
  const ignored = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'Escape'];
  if (ignored.includes(e.key)) return null;

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('ctrl');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey && e.key.length > 1) parts.push('shift');

  const keyNorm =
    e.key === ' '
      ? 'space'
      : e.key.length === 1
        ? e.key.toLowerCase()
        : e.key.toLowerCase();

  parts.push(keyNorm);
  return parts.join('+');
}

export function matchesShortcutEvent(e: KeyboardEvent, binding: string): boolean {
  if (!binding) return false;
  const parts = binding.toLowerCase().split('+');
  const keyTarget = parts[parts.length - 1];
  const needCtrl = parts.includes('ctrl');
  const needAlt = parts.includes('alt');
  const needShift = parts.includes('shift');

  if ((e.ctrlKey || e.metaKey) !== needCtrl) return false;
  if (e.altKey !== needAlt) return false;
  if (needShift && !e.shiftKey) return false;

  const pressed = e.key === ' ' ? 'space' : e.key.toLowerCase();
  if (keyTarget === '=' && pressed === '+') return true;
  return pressed === keyTarget;
}

export function formatShortcutLabel(binding: string): string {
  if (!binding) return '—';
  return binding
    .split('+')
    .map((part) => {
      if (part === 'ctrl') return 'Ctrl';
      if (part === 'alt') return 'Alt';
      if (part === 'shift') return 'Shift';
      if (part === 'arrowleft') return '←';
      if (part === 'arrowright') return '→';
      if (part === 'arrowup') return '↑';
      if (part === 'arrowdown') return '↓';
      if (part === 'space') return 'Space';
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join('+');
}
