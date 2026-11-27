/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  AnimationFrame,
  AnimationProject,
  AtmosphereEffect,
  AudioTrackMeta,
  CameraKeyframe,
  CameraTrack,
  createDefaultLighting,
  DEFAULT_ATMOSPHERE,
  DEFAULT_LINKED_SWATCHES,
  DEFAULT_PERSPECTIVE_GRID,
  GridStyle,
  LayerKeyframe,
  LayerMeta,
  LightingSettings,
  LightKeyframe,
  LightType,
  LinkedSwatch,
  OnionSkinSettings,
  PerspectiveGridConfig,
  PerspectiveProjectionState,
  Point,
  ProjectSummary,
  SceneLight,
  SymbolDefinition,
  SymbolFrame,
  SymbolInstance,
  TextureAsset,
  TimelineMarker,
  ToolId,
  ToolSettings,
  VectorStroke,
} from './types/animation';
import {
  buildExposureMap,
  evaluateLayerTransform,
  evaluateLightAtFrame,
  getCelStartTimelineFrame,
  resolveTimelineFrameToCel,
} from './utils/animationEngine';
import { audioEngine, deleteAudioBlobFromDB } from './utils/audioEngine';
import {
  compositeFrameToCanvas,
  floodFillCanvas,
  floodFillWithReference,
  generateFrameThumbnail,
  loadImage,
  makeId,
} from './utils/canvasUtils';
import {
  buildPerspectivePresetQuad,
  createScaledTexturePattern,
  getBuiltInTextures,
  importSeamlessTextureFromFile,
  loadTextureImage,
  renderPerspectiveTextureQuad,
} from './utils/textureEngine';
import {
  createBlankProject,
  createStarterDemoProject,
} from './utils/starterDemo';
import {
  deleteProjectFromDB,
  getLastOpenedProjectId,
  listProjectsFromDB,
  loadProjectFromDB,
  saveProjectToDB,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { ToolRail } from './components/ToolRail';
import { CanvasStage, CanvasStageHandle } from './components/CanvasStage';
import { RightPanel } from './components/RightPanel';
import { Timeline } from './components/Timeline';
import { ExportModal } from './components/ExportModal';
import { ProjectsModal } from './components/ProjectsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { BrushLibraryModal } from './components/BrushLibraryModal';
import { DesktopAppModal } from './components/DesktopAppModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { usePWAInstall } from './hooks/usePWAInstall';
import { BrushDefinition } from './utils/brushCatalog';

interface HistorySnapshot {
  frames: AnimationFrame[];
  layers: LayerMeta[];
  timelineFrame: number;
  backgroundColor: string;
  linkedSwatches: LinkedSwatch[];
  camera: CameraTrack;
  lighting: LightingSettings;
  atmosphere: AtmosphereEffect[];
  perspectiveGrid: PerspectiveGridConfig;
  symbols: SymbolDefinition[];
  symbolInstances: SymbolInstance[];
  markers: TimelineMarker[];
}

const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  brushPreset: 'pen',
  brushSize: 8,
  brushOpacity: 1,
  brushSmoothing: 0.35,
  brushHardness: 1,
  brushSpacing: 0.15,
  brushJitter: 0,
  vectorStrokeMode: true,
  activeTextureId: undefined,
  textureScale: 1,
  textureOpacity: 0.9,
  eraserSize: 28,
  eraserHardness: 0.9,
  bucketTolerance: 36,
  bucketUseAllLayers: true,
  bucketMultiFrame: false,
  bucketRangeStart: 1,
  bucketRangeEnd: 12,
  shapeType: 'ellipse',
  shapeFilled: false,
  shapeStrokeWidth: 6,
  textSize: 42,
  textBold: true,
  selectMode: 'lasso',
};

const DEFAULT_ONION_SKIN: OnionSkinSettings = {
  enabled: true,
  prevFrames: 2,
  nextFrames: 1,
  opacity: 0.28,
  tinted: true,
};

const DEFAULT_CAMERA: CameraTrack = {
  enabled: false,
  keyframes: [],
  multiplaneEnabled: true,
  focusDepth: 0,
  dofStrength: 0,
};

const DEFAULT_PROJECTION: PerspectiveProjectionState = {
  active: false,
  textureId: 'tex_brick',
  corners: [
    { x: 160, y: 120 },
    { x: 640, y: 200 },
    { x: 640, y: 540 },
    { x: 160, y: 620 },
  ],
  tileX: 3,
  tileY: 2,
  opacity: 0.92,
  blendMode: 'source-over',
};

function computeFitZoom(canvasW: number, canvasH: number): number {
  const availW = Math.max(320, window.innerWidth - 56 - 272 - 72);
  const availH = Math.max(240, window.innerHeight - 48 - 196 - 64);
  const ratio = Math.min(availW / canvasW, availH / canvasH);
  return Math.max(0.25, Math.min(1.15, Number(ratio.toFixed(2))));
}

function normalizeProject(raw: AnimationProject): AnimationProject {
  return {
    ...raw,
    linkedSwatches:
      raw.linkedSwatches && raw.linkedSwatches.length > 0
        ? raw.linkedSwatches
        : DEFAULT_LINKED_SWATCHES.map((s) => ({ ...s })),
    camera: raw.camera
      ? {
          enabled: raw.camera.enabled,
          keyframes: [...(raw.camera.keyframes || [])],
          multiplaneEnabled: raw.camera.multiplaneEnabled ?? true,
          focusDepth: raw.camera.focusDepth ?? 0,
          dofStrength: raw.camera.dofStrength ?? 0,
        }
      : { ...DEFAULT_CAMERA, keyframes: [] },
    lighting: raw.lighting
      ? {
          ...createDefaultLighting(raw.width, raw.height),
          ...raw.lighting,
          lights: (raw.lighting.lights || []).map((l) => ({
            ...l,
            keyframes: l.keyframes ? [...l.keyframes] : [],
          })),
        }
      : createDefaultLighting(raw.width, raw.height),
    textures: raw.textures ? [...raw.textures] : [],
    atmosphere:
      raw.atmosphere && raw.atmosphere.length > 0
        ? raw.atmosphere.map((a) => ({ ...a }))
        : DEFAULT_ATMOSPHERE.map((a) => ({ ...a })),
    perspectiveGrid: raw.perspectiveGrid
      ? { ...DEFAULT_PERSPECTIVE_GRID, ...raw.perspectiveGrid }
      : { ...DEFAULT_PERSPECTIVE_GRID },
    symbols: raw.symbols ? [...raw.symbols] : [],
    symbolInstances: raw.symbolInstances ? [...raw.symbolInstances] : [],
    markers: raw.markers ? [...raw.markers] : [],
  };
}

function cloneSnapshot(
  proj: AnimationProject,
  timelineFrame: number
): HistorySnapshot {
  const lightingBase = proj.lighting || createDefaultLighting(proj.width, proj.height);
  return {
    frames: proj.frames.map((f) => ({
      id: f.id,
      layers: { ...f.layers },
      thumbnail: f.thumbnail,
      hold: f.hold,
      vectorStrokes: f.vectorStrokes
        ? f.vectorStrokes.map((s) => ({
            ...s,
            points: s.points.map((pt) => ({ ...pt })),
          }))
        : undefined,
    })),
    layers: proj.layers.map((l) => ({
      ...l,
      keyframes: l.keyframes ? l.keyframes.map((k) => ({ ...k })) : undefined,
    })),
    timelineFrame,
    backgroundColor: proj.backgroundColor,
    linkedSwatches: (proj.linkedSwatches || DEFAULT_LINKED_SWATCHES).map((s) => ({
      ...s,
    })),
    camera: proj.camera
      ? {
          enabled: proj.camera.enabled,
          keyframes: proj.camera.keyframes.map((k) => ({ ...k })),
          multiplaneEnabled: proj.camera.multiplaneEnabled ?? true,
          focusDepth: proj.camera.focusDepth ?? 0,
          dofStrength: proj.camera.dofStrength ?? 0,
        }
      : { ...DEFAULT_CAMERA, keyframes: [] },
    lighting: {
      ...lightingBase,
      lights: lightingBase.lights.map((l) => ({
        ...l,
        keyframes: l.keyframes ? l.keyframes.map((k) => ({ ...k })) : [],
      })),
    },
    atmosphere: (proj.atmosphere || DEFAULT_ATMOSPHERE).map((a) => ({ ...a })),
    perspectiveGrid: proj.perspectiveGrid
      ? { ...proj.perspectiveGrid }
      : { ...DEFAULT_PERSPECTIVE_GRID },
    symbols: (proj.symbols || []).map((s) => ({
      ...s,
      frames: s.frames.map((sf) => ({ ...sf })),
    })),
    symbolInstances: (proj.symbolInstances || []).map((inst) => ({ ...inst })),
    markers: (proj.markers || []).map((m) => ({ ...m })),
  };
}

export default function App() {
  const [project, setProject] = useState<AnimationProject | null>(null);
  const [timelineFrame, setTimelineFrame] = useState(0);
  const [activeLayerId, setActiveLayerId] = useState('');
  const [activeTool, setActiveTool] = useState<ToolId>('brush');
  const [toolSettings, setToolSettings] = useState<ToolSettings>(
    DEFAULT_TOOL_SETTINGS
  );
  const [activeColor, setActiveColor] = useState(DEFAULT_LINKED_SWATCHES[0].hex);
  const [activeSwatchId, setActiveSwatchId] = useState<string | undefined>(
    DEFAULT_LINKED_SWATCHES[0].id
  );
  const [recentColors, setRecentColors] = useState<string[]>([
    '#141518',
    '#F05438',
    '#3A86FF',
    '#E9C46A',
  ]);
  const [onionSkin, setOnionSkin] =
    useState<OnionSkinSettings>(DEFAULT_ONION_SKIN);
  const [gridStyle, setGridStyle] = useState<GridStyle>('none');
  const [selectedSymbolInstanceId, setSelectedSymbolInstanceId] = useState<
    string | null
  >(null);
  const [selectedLightId, setSelectedLightId] = useState<string | null>(
    'light_key_1'
  );
  const [perspectiveProjection, setPerspectiveProjection] =
    useState<PerspectiveProjectionState>(DEFAULT_PROJECTION);

  // Viewport transform
  const [zoom, setZoom] = useState(0.7);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);

  // History stacks
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Clipboard & Selection
  const [copiedFrame, setCopiedFrame] = useState<AnimationFrame | null>(null);
  const [hasActiveSelection, setHasActiveSelection] = useState(false);

  // Modals & saved project list
  const [showExport, setShowExport] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [projectsModalView, setProjectsModalView] = useState<'library' | 'new'>(
    'library'
  );
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showBrushLibrary, setShowBrushLibrary] = useState(false);
  const [showDesktopInstall, setShowDesktopInstall] = useState(false);
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);

  // Windows Desktop / PWA install & standalone state
  const pwa = usePWAInstall();

  // Remember customized per-brush settings when switching between brushes
  const customBrushPrefsRef = useRef<
    Record<
      string,
      Pick<
        ToolSettings,
        'brushSize' | 'brushOpacity' | 'brushHardness' | 'brushSpacing' | 'brushJitter'
      >
    >
  >({});

  const stageRef = useRef<CanvasStageHandle>(null);
  const spaceDownTimeRef = useRef<number>(0);
  const pannedDuringSpaceRef = useRef<boolean>(false);
  const swatchThumbTimerRef = useRef<number | null>(null);
  const vectorThumbTimerRef = useRef<number | null>(null);

  // Derived Exposure Timeline & Active Cel
  const { totalExposureFrames } = useMemo(() => {
    if (!project) return { totalExposureFrames: 1 };
    return buildExposureMap(project.frames);
  }, [project]);

  const safeTimelineFrame = Math.max(
    0,
    Math.min(totalExposureFrames - 1, timelineFrame)
  );

  const currentFrameIndex = useMemo(() => {
    if (!project || project.frames.length === 0) return 0;
    return resolveTimelineFrameToCel(project.frames, safeTimelineFrame).celIndex;
  }, [project, safeTimelineFrame]);

  const linkedSwatches = useMemo(
    () => project?.linkedSwatches || DEFAULT_LINKED_SWATCHES,
    [project?.linkedSwatches]
  );

  const cameraTrack = useMemo(
    () => project?.camera || DEFAULT_CAMERA,
    [project?.camera]
  );

  const lightingSettings = useMemo(
    () =>
      project?.lighting ||
      createDefaultLighting(project?.width || 1280, project?.height || 720),
    [project?.lighting, project?.width, project?.height]
  );

  const allTextures = useMemo(
    () => [...getBuiltInTextures(), ...(project?.textures || [])],
    [project?.textures]
  );

  const atmosphereEffects = useMemo(
    () =>
      project?.atmosphere && project.atmosphere.length > 0
        ? project.atmosphere
        : DEFAULT_ATMOSPHERE,
    [project?.atmosphere]
  );

  const perspectiveGridConfig = useMemo(
    () => project?.perspectiveGrid || DEFAULT_PERSPECTIVE_GRID,
    [project?.perspectiveGrid]
  );

  const loadIntoWorkspace = useCallback((loaded: AnimationProject) => {
    const normalized = normalizeProject(loaded);
    setProject(normalized);
    setTimelineFrame(0);
    setActiveLayerId(normalized.layers[normalized.layers.length - 1]?.id || '');
    setSelectedSymbolInstanceId(null);
    setSelectedLightId(normalized.lighting?.lights[0]?.id || null);
    setPerspectiveProjection((prev) => ({ ...prev, active: false }));
    setUndoStack([]);
    setRedoStack([]);
    setIsPlaying(false);
    audioEngine.stopPlayback();
    setPan({ x: 0, y: 0 });
    setZoom(computeFitZoom(normalized.width, normalized.height));
    const firstSwatch = normalized.linkedSwatches?.[0];
    if (firstSwatch) {
      setActiveSwatchId(firstSwatch.id);
      setActiveColor(firstSwatch.hex.toUpperCase());
    }
    setToolSettings((prev) => ({
      ...prev,
      bucketRangeStart: 1,
      bucketRangeEnd: Math.max(1, normalized.frames.length),
    }));
  }, []);

  // Boot initial project (restore last session or create starter bouncing ball demo)
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const lastId = getLastOpenedProjectId();
      if (lastId) {
        const existing = await loadProjectFromDB(lastId);
        if (existing && mounted) {
          loadIntoWorkspace(existing);
          return;
        }
      }
      const demo = await createStarterDemoProject();
      const normalized = normalizeProject(demo);
      await saveProjectToDB(normalized);
      if (mounted) {
        loadIntoWorkspace(normalized);
      }
    };
    init();
    return () => {
      mounted = false;
      audioEngine.stopPlayback();
    };
  }, [loadIntoWorkspace]);

  // Handle opening .flipdesk.json files directly from Windows Explorer (PWA launchQueue + Electron IPC)
  useEffect(() => {
    const openParsedProject = async (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson) as AnimationProject;
        if (!parsed || !Array.isArray(parsed.frames) || !Array.isArray(parsed.layers)) {
          return;
        }
        const normalized = normalizeProject({
          ...parsed,
          id: parsed.id || makeId('proj'),
          updatedAt: Date.now(),
        });
        await saveProjectToDB(normalized);
        loadIntoWorkspace(normalized);
      } catch {
        // Ignore malformed external files gracefully
      }
    };

    if (window.launchQueue) {
      window.launchQueue.setConsumer(async (launchParams) => {
        if (!launchParams.files || launchParams.files.length === 0) return;
        try {
          const file = await launchParams.files[0].getFile();
          const text = await file.text();
          await openParsedProject(text);
        } catch {
          // Ignore unreadable launch file
        }
      });
    }

    const unsubscribeElectron = window.flipdeskDesktop?.onOpenProjectFile?.(
      ({ contents }) => {
        openParsedProject(contents);
      }
    );

    return () => {
      unsubscribeElectron?.();
    };
  }, [loadIntoWorkspace]);

  // Load project's audio blob into Web Audio Engine whenever blobKey changes
  const audioBlobKey = project?.audioTrack?.blobKey;
  useEffect(() => {
    if (audioBlobKey) {
      audioEngine.loadFromBlobKey(audioBlobKey);
    } else {
      audioEngine.clear();
    }
  }, [audioBlobKey]);

  // Keep live audio volume/mute in sync
  const audioVol = project?.audioTrack?.volume ?? 0.85;
  const audioMuted = project?.audioTrack?.muted ?? false;
  useEffect(() => {
    audioEngine.updateVolume(audioVol, audioMuted);
  }, [audioVol, audioMuted]);

  // Debounced autosave to IndexedDB
  useEffect(() => {
    if (!project) return;
    const timer = setTimeout(() => {
      saveProjectToDB(project);
    }, 600);
    return () => clearTimeout(timer);
  }, [project]);

  // Refresh saved projects list when opening ProjectsModal
  const refreshProjectsList = useCallback(async () => {
    const list = await listProjectsFromDB();
    setSavedProjects(list);
  }, []);

  useEffect(() => {
    if (showProjects) {
      refreshProjectsList();
    }
  }, [showProjects, refreshProjectsList]);

  // Refs for stable playback audio sync without restarting loop on every frame
  const audioTrackRef = useRef<AudioTrackMeta | null | undefined>(null);
  audioTrackRef.current = project?.audioTrack;
  const timelineFrameRef = useRef<number>(safeTimelineFrame);
  timelineFrameRef.current = safeTimelineFrame;

  // Accurate requestAnimationFrame playback loop over exposure timeline + Audio sync
  useEffect(() => {
    if (!isPlaying || !project || totalExposureFrames <= 1) {
      audioEngine.stopPlayback();
      return;
    }

    const fps = Math.max(1, project.fps);
    const track = audioTrackRef.current;
    if (track) {
      audioEngine.startPlayback(
        timelineFrameRef.current / fps,
        track.volume,
        track.muted
      );
    }

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    const frameInterval = 1000 / fps;

    const tick = (now: number) => {
      const delta = now - lastTime;
      lastTime = now;
      accumulator += delta;

      if (accumulator >= frameInterval) {
        const steps = Math.floor(accumulator / frameInterval);
        accumulator -= steps * frameInterval;
        setTimelineFrame((prev) => {
          const next = prev + steps;
          if (next >= totalExposureFrames) {
            if (isLooping) {
              const wrapped = next % totalExposureFrames;
              const liveTrack = audioTrackRef.current;
              if (liveTrack) {
                audioEngine.startPlayback(
                  wrapped / fps,
                  liveTrack.volume,
                  liveTrack.muted
                );
              }
              return wrapped;
            }
            setIsPlaying(false);
            audioEngine.stopPlayback();
            return totalExposureFrames - 1;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      audioEngine.stopPlayback();
    };
  }, [isPlaying, project?.fps, totalExposureFrames, isLooping]);

  // Push current state to undo stack before mutating
  const pushUndoSnapshot = useCallback(
    (proj: AnimationProject, tf: number) => {
      const snap = cloneSnapshot(proj, tf);
      setUndoStack((prev) => [...prev.slice(-39), snap]);
      setRedoStack([]);
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (!project || undoStack.length === 0) return;
    stageRef.current?.commitPendingOverlays();
    const prevSnap = undoStack[undoStack.length - 1];
    const currentSnap = cloneSnapshot(project, safeTimelineFrame);
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r.slice(-39), currentSnap]);
    setProject((p) =>
      p
        ? {
            ...p,
            frames: prevSnap.frames,
            layers: prevSnap.layers,
            backgroundColor: prevSnap.backgroundColor,
            linkedSwatches: prevSnap.linkedSwatches,
            camera: prevSnap.camera,
            lighting: prevSnap.lighting,
            atmosphere: prevSnap.atmosphere,
            perspectiveGrid: prevSnap.perspectiveGrid,
            symbols: prevSnap.symbols,
            symbolInstances: prevSnap.symbolInstances,
            markers: prevSnap.markers,
            updatedAt: Date.now(),
          }
        : p
    );
    const { totalExposureFrames: nextTotal } = buildExposureMap(prevSnap.frames);
    setTimelineFrame(Math.max(0, Math.min(prevSnap.timelineFrame, nextTotal - 1)));
    if (!prevSnap.layers.some((l) => l.id === activeLayerId)) {
      setActiveLayerId(prevSnap.layers[prevSnap.layers.length - 1]?.id || '');
    }
  }, [project, undoStack, safeTimelineFrame, activeLayerId]);

  const handleRedo = useCallback(() => {
    if (!project || redoStack.length === 0) return;
    stageRef.current?.commitPendingOverlays();
    const nextSnap = redoStack[redoStack.length - 1];
    const currentSnap = cloneSnapshot(project, safeTimelineFrame);
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s.slice(-39), currentSnap]);
    setProject((p) =>
      p
        ? {
            ...p,
            frames: nextSnap.frames,
            layers: nextSnap.layers,
            backgroundColor: nextSnap.backgroundColor,
            linkedSwatches: nextSnap.linkedSwatches,
            camera: nextSnap.camera,
            lighting: nextSnap.lighting,
            atmosphere: nextSnap.atmosphere,
            perspectiveGrid: nextSnap.perspectiveGrid,
            symbols: nextSnap.symbols,
            symbolInstances: nextSnap.symbolInstances,
            markers: nextSnap.markers,
            updatedAt: Date.now(),
          }
        : p
    );
    const { totalExposureFrames: nextTotal } = buildExposureMap(nextSnap.frames);
    setTimelineFrame(Math.max(0, Math.min(nextSnap.timelineFrame, nextTotal - 1)));
    if (!nextSnap.layers.some((l) => l.id === activeLayerId)) {
      setActiveLayerId(nextSnap.layers[nextSnap.layers.length - 1]?.id || '');
    }
  }, [project, redoStack, safeTimelineFrame, activeLayerId]);

  // Regenerate a single frame thumbnail asynchronously
  const updateFrameThumbnail = useCallback(
    async (
      frameId: string,
      frame: AnimationFrame,
      layers: LayerMeta[],
      w: number,
      h: number,
      bg: string,
      swatches?: LinkedSwatch[]
    ) => {
      const thumb = await generateFrameThumbnail(
        frame,
        layers,
        w,
        h,
        bg,
        180,
        swatches
      );
      setProject((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          frames: prev.frames.map((f) =>
            f.id === frameId ? { ...f, thumbnail: thumb } : f
          ),
        };
      });
    },
    []
  );

  // Regenerate all frame thumbnails
  const regenerateAllThumbnails = useCallback(
    async (
      proj: AnimationProject,
      nextLayers: LayerMeta[],
      nextBg: string,
      swatches?: LinkedSwatch[]
    ) => {
      const resolvedSwatches = swatches || proj.linkedSwatches;
      const updatedFrames = await Promise.all(
        proj.frames.map(async (f) => ({
          ...f,
          thumbnail: await generateFrameThumbnail(
            f,
            nextLayers,
            proj.width,
            proj.height,
            nextBg,
            180,
            resolvedSwatches
          ),
        }))
      );
      setProject((cur) =>
        cur && cur.id === proj.id ? { ...cur, frames: updatedFrames } : cur
      );
    },
    []
  );

  // Timeline selection with optional frame-by-frame audio scrubbing
  const handleSelectTimelineFrame = useCallback(
    (tf: number, scrubAudio = false) => {
      if (!project) return;
      stageRef.current?.commitPendingOverlays();
      setIsPlaying(false);
      const clamped = Math.max(0, Math.min(totalExposureFrames - 1, tf));
      setTimelineFrame(clamped);
      if (scrubAudio && project.audioTrack) {
        audioEngine.scrubAtTime(
          clamped / Math.max(1, project.fps),
          project.audioTrack.volume,
          project.audioTrack.muted
        );
      }
    },
    [project, totalExposureFrames]
  );

  const handleSelectCelFrame = useCallback(
    (celIndex: number) => {
      if (!project) return;
      const startTf = getCelStartTimelineFrame(project.frames, celIndex);
      handleSelectTimelineFrame(startTf, false);
    },
    [project, handleSelectTimelineFrame]
  );

  // Commit raster stroke/shape/text/selection change to active layer of active cel
  const handleCommitLayerImage = useCallback(
    (layerId: string, dataUrl: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);

      const targetFrame = project.frames[currentFrameIndex];
      if (!targetFrame) return;

      const updatedFrame: AnimationFrame = {
        ...targetFrame,
        layers: {
          ...targetFrame.layers,
          [layerId]: dataUrl,
        },
      };

      const nextFrames = project.frames.map((f, idx) =>
        idx === currentFrameIndex ? updatedFrame : f
      );

      setProject({
        ...project,
        frames: nextFrames,
        updatedAt: Date.now(),
      });

      updateFrameThumbnail(
        updatedFrame.id,
        updatedFrame,
        project.layers,
        project.width,
        project.height,
        project.backgroundColor,
        project.linkedSwatches
      );
    },
    [
      project,
      safeTimelineFrame,
      currentFrameIndex,
      pushUndoSnapshot,
      updateFrameThumbnail,
    ]
  );

  // Vector Stroke Handlers (Editable Post-Draw Vector Paths + Linked Swatch support)
  const handleAddVectorStroke = useCallback(
    (stroke: VectorStroke) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);

      const targetFrame = project.frames[currentFrameIndex];
      if (!targetFrame) return;

      const updatedFrame: AnimationFrame = {
        ...targetFrame,
        vectorStrokes: [...(targetFrame.vectorStrokes || []), stroke],
      };

      const nextFrames = project.frames.map((f, idx) =>
        idx === currentFrameIndex ? updatedFrame : f
      );

      setProject({
        ...project,
        frames: nextFrames,
        updatedAt: Date.now(),
      });

      updateFrameThumbnail(
        updatedFrame.id,
        updatedFrame,
        project.layers,
        project.width,
        project.height,
        project.backgroundColor,
        project.linkedSwatches
      );
    },
    [
      project,
      safeTimelineFrame,
      currentFrameIndex,
      pushUndoSnapshot,
      updateFrameThumbnail,
    ]
  );

  const handleUpdateVectorStroke = useCallback(
    (strokeId: string, points: Point[]) => {
      if (!project) return;
      const targetFrame = project.frames[currentFrameIndex];
      if (!targetFrame || !targetFrame.vectorStrokes) return;

      const updatedFrame: AnimationFrame = {
        ...targetFrame,
        vectorStrokes: targetFrame.vectorStrokes.map((s) =>
          s.id === strokeId ? { ...s, points } : s
        ),
      };

      const nextFrames = project.frames.map((f, idx) =>
        idx === currentFrameIndex ? updatedFrame : f
      );

      setProject({
        ...project,
        frames: nextFrames,
        updatedAt: Date.now(),
      });

      if (vectorThumbTimerRef.current) {
        window.clearTimeout(vectorThumbTimerRef.current);
      }
      vectorThumbTimerRef.current = window.setTimeout(() => {
        updateFrameThumbnail(
          updatedFrame.id,
          updatedFrame,
          project.layers,
          project.width,
          project.height,
          project.backgroundColor,
          project.linkedSwatches
        );
      }, 250);
    },
    [project, currentFrameIndex, updateFrameThumbnail]
  );

  const handleDeleteVectorStroke = useCallback(
    (strokeId: string) => {
      if (!project) return;
      const targetFrame = project.frames[currentFrameIndex];
      if (!targetFrame || !targetFrame.vectorStrokes) return;
      pushUndoSnapshot(project, safeTimelineFrame);

      const updatedFrame: AnimationFrame = {
        ...targetFrame,
        vectorStrokes: targetFrame.vectorStrokes.filter(
          (s) => s.id !== strokeId
        ),
      };

      const nextFrames = project.frames.map((f, idx) =>
        idx === currentFrameIndex ? updatedFrame : f
      );

      setProject({
        ...project,
        frames: nextFrames,
        updatedAt: Date.now(),
      });

      updateFrameThumbnail(
        updatedFrame.id,
        updatedFrame,
        project.layers,
        project.width,
        project.height,
        project.backgroundColor,
        project.linkedSwatches
      );
    },
    [
      project,
      safeTimelineFrame,
      currentFrameIndex,
      pushUndoSnapshot,
      updateFrameThumbnail,
    ]
  );

  // Multi-Frame Auto-Fill (Paint Bucket) with Sample-All-Layers support
  const handleBucketFill = useCallback(
    async (x: number, y: number) => {
      if (!project || !activeLayerId) return;
      const activeLayer = project.layers.find((l) => l.id === activeLayerId);
      if (!activeLayer || activeLayer.locked) return;

      const totalCels = project.frames.length;
      const startCel = toolSettings.bucketMultiFrame
        ? Math.max(0, Math.min(totalCels - 1, toolSettings.bucketRangeStart - 1))
        : currentFrameIndex;
      const endCel = toolSettings.bucketMultiFrame
        ? Math.max(startCel, Math.min(totalCels - 1, toolSettings.bucketRangeEnd - 1))
        : currentFrameIndex;

      const nextFrames = [...project.frames];
      const changedIndices: number[] = [];

      const targetCanvas = document.createElement('canvas');
      targetCanvas.width = project.width;
      targetCanvas.height = project.height;
      const tCtx = targetCanvas.getContext('2d', { willReadFrequently: true });
      if (!tCtx) return;

      const refCanvas = document.createElement('canvas');
      refCanvas.width = project.width;
      refCanvas.height = project.height;
      const rCtx = refCanvas.getContext('2d', { willReadFrequently: true });
      if (!rCtx) return;

      for (let i = startCel; i <= endCel; i++) {
        const frame = project.frames[i];
        tCtx.clearRect(0, 0, project.width, project.height);
        const existingUrl = frame.layers[activeLayerId];
        if (existingUrl) {
          try {
            const img = await loadImage(existingUrl);
            tCtx.drawImage(img, 0, 0, project.width, project.height);
          } catch {
            // skip
          }
        }

        const hasVectorsInFrame =
          (frame.vectorStrokes && frame.vectorStrokes.length > 0) || false;

        let changed = false;
        if (toolSettings.bucketUseAllLayers || hasVectorsInFrame) {
          const refLayers = toolSettings.bucketUseAllLayers
            ? project.layers
            : [activeLayer];
          await compositeFrameToCanvas(
            refCanvas,
            frame,
            refLayers,
            project.backgroundColor,
            false,
            project.linkedSwatches
          );
          changed = floodFillWithReference(
            tCtx,
            rCtx,
            x,
            y,
            activeColor,
            toolSettings.brushOpacity,
            toolSettings.bucketTolerance
          );
        } else {
          changed = floodFillCanvas(
            tCtx,
            x,
            y,
            activeColor,
            toolSettings.brushOpacity,
            toolSettings.bucketTolerance
          );
        }

        if (changed) {
          changedIndices.push(i);
          nextFrames[i] = {
            ...frame,
            layers: {
              ...frame.layers,
              [activeLayerId]: targetCanvas.toDataURL('image/png'),
            },
          };
        }
      }

      if (changedIndices.length === 0) return;

      pushUndoSnapshot(project, safeTimelineFrame);
      setProject({
        ...project,
        frames: nextFrames,
        updatedAt: Date.now(),
      });

      for (const idx of changedIndices) {
        const f = nextFrames[idx];
        updateFrameThumbnail(
          f.id,
          f,
          project.layers,
          project.width,
          project.height,
          project.backgroundColor,
          project.linkedSwatches
        );
      }
    },
    [
      project,
      activeLayerId,
      toolSettings.bucketMultiFrame,
      toolSettings.bucketRangeStart,
      toolSettings.bucketRangeEnd,
      toolSettings.bucketUseAllLayers,
      toolSettings.bucketTolerance,
      toolSettings.brushOpacity,
      currentFrameIndex,
      activeColor,
      safeTimelineFrame,
      pushUndoSnapshot,
      updateFrameThumbnail,
    ]
  );

  const handleClearActiveLayer = useCallback(() => {
    if (!project || !activeLayerId) return;
    const layer = project.layers.find((l) => l.id === activeLayerId);
    if (!layer || layer.locked) return;
    const targetFrame = project.frames[currentFrameIndex];
    if (!targetFrame) return;

    pushUndoSnapshot(project, safeTimelineFrame);
    const updatedFrame: AnimationFrame = {
      ...targetFrame,
      layers: {
        ...targetFrame.layers,
        [activeLayerId]: '',
      },
      vectorStrokes: targetFrame.vectorStrokes?.filter(
        (s) => s.layerId !== activeLayerId
      ),
    };
    const nextFrames = project.frames.map((f, idx) =>
      idx === currentFrameIndex ? updatedFrame : f
    );
    setProject({
      ...project,
      frames: nextFrames,
      updatedAt: Date.now(),
    });
    updateFrameThumbnail(
      updatedFrame.id,
      updatedFrame,
      project.layers,
      project.width,
      project.height,
      project.backgroundColor,
      project.linkedSwatches
    );
  }, [
    project,
    activeLayerId,
    currentFrameIndex,
    safeTimelineFrame,
    pushUndoSnapshot,
    updateFrameThumbnail,
  ]);

  // Standard Color change (unlinks activeSwatchId)
  const handleChangeColor = useCallback((hex: string) => {
    const normalized = hex.toUpperCase();
    setActiveSwatchId(undefined);
    setActiveColor(normalized);
    setRecentColors((prev) => {
      const filtered = prev.filter((c) => c.toUpperCase() !== normalized);
      return [normalized, ...filtered].slice(0, 6);
    });
  }, []);

  // Linked Color Swatches
  const handleSelectLinkedSwatch = useCallback((swatch: LinkedSwatch) => {
    setActiveSwatchId(swatch.id);
    setActiveColor(swatch.hex.toUpperCase());
  }, []);

  const handleUpdateLinkedSwatchHex = useCallback(
    (swatchId: string, hex: string) => {
      if (!project) return;
      const normalized = hex.toUpperCase();
      setActiveColor(normalized);
      const nextSwatches = (project.linkedSwatches || DEFAULT_LINKED_SWATCHES).map(
        (s) => (s.id === swatchId ? { ...s, hex: normalized } : s)
      );
      const updatedProject: AnimationProject = {
        ...project,
        linkedSwatches: nextSwatches,
        updatedAt: Date.now(),
      };
      setProject(updatedProject);

      if (swatchThumbTimerRef.current) {
        window.clearTimeout(swatchThumbTimerRef.current);
      }
      swatchThumbTimerRef.current = window.setTimeout(() => {
        regenerateAllThumbnails(
          updatedProject,
          updatedProject.layers,
          updatedProject.backgroundColor,
          nextSwatches
        );
      }, 320);
    },
    [project, regenerateAllThumbnails]
  );

  const handleAddLinkedSwatch = useCallback(
    (hex: string) => {
      if (!project) return;
      const normalized = hex.toUpperCase();
      const currentList = project.linkedSwatches || DEFAULT_LINKED_SWATCHES;
      const newSwatch: LinkedSwatch = {
        id: makeId('sw'),
        name: `Swatch ${currentList.length + 1}`,
        hex: normalized,
      };
      pushUndoSnapshot(project, safeTimelineFrame);
      setProject({
        ...project,
        linkedSwatches: [...currentList, newSwatch],
        updatedAt: Date.now(),
      });
      setActiveSwatchId(newSwatch.id);
      setActiveColor(normalized);
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  // Frame operations & Frame Holds
  const handleSetFrameHold = useCallback(
    (celIndex: number, hold: number) => {
      if (!project) return;
      const clamped = Math.max(1, Math.min(24, Math.round(hold)));
      const current = project.frames[celIndex];
      if (!current || (current.hold ?? 1) === clamped) return;

      const nextFrames = project.frames.map((f, idx) =>
        idx === celIndex ? { ...f, hold: clamped } : f
      );
      setProject({
        ...project,
        frames: nextFrames,
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleAddFrame = useCallback(async () => {
    if (!project) return;
    stageRef.current?.commitPendingOverlays();
    setIsPlaying(false);
    pushUndoSnapshot(project, safeTimelineFrame);

    const newFrame: AnimationFrame = {
      id: makeId('frame'),
      layers: {},
      hold: 1,
    };
    newFrame.thumbnail = await generateFrameThumbnail(
      newFrame,
      project.layers,
      project.width,
      project.height,
      project.backgroundColor,
      180,
      project.linkedSwatches
    );

    const insertAt = currentFrameIndex + 1;
    const nextFrames = [
      ...project.frames.slice(0, insertAt),
      newFrame,
      ...project.frames.slice(insertAt),
    ];

    setProject({ ...project, frames: nextFrames, updatedAt: Date.now() });
    setTimelineFrame(getCelStartTimelineFrame(nextFrames, insertAt));
    setToolSettings((s) => ({
      ...s,
      bucketRangeEnd: Math.max(s.bucketRangeEnd, nextFrames.length),
    }));
  }, [project, safeTimelineFrame, currentFrameIndex, pushUndoSnapshot]);

  const handleDuplicateFrame = useCallback(() => {
    if (!project) return;
    stageRef.current?.commitPendingOverlays();
    setIsPlaying(false);
    pushUndoSnapshot(project, safeTimelineFrame);

    const src = project.frames[currentFrameIndex];
    if (!src) return;

    const dup: AnimationFrame = {
      id: makeId('frame'),
      layers: { ...src.layers },
      thumbnail: src.thumbnail,
      hold: 1,
      vectorStrokes: src.vectorStrokes
        ? src.vectorStrokes.map((s) => ({
            ...s,
            id: makeId('vstroke'),
            points: s.points.map((pt) => ({ ...pt })),
          }))
        : undefined,
    };

    const insertAt = currentFrameIndex + 1;
    const nextFrames = [
      ...project.frames.slice(0, insertAt),
      dup,
      ...project.frames.slice(insertAt),
    ];

    setProject({ ...project, frames: nextFrames, updatedAt: Date.now() });
    setTimelineFrame(getCelStartTimelineFrame(nextFrames, insertAt));
  }, [project, safeTimelineFrame, currentFrameIndex, pushUndoSnapshot]);

  const handleCopyFrame = useCallback(() => {
    if (!project) return;
    const src = project.frames[currentFrameIndex];
    if (!src) return;
    setCopiedFrame({
      id: src.id,
      layers: { ...src.layers },
      thumbnail: src.thumbnail,
      hold: src.hold,
      vectorStrokes: src.vectorStrokes
        ? src.vectorStrokes.map((s) => ({
            ...s,
            points: s.points.map((pt) => ({ ...pt })),
          }))
        : undefined,
    });
  }, [project, currentFrameIndex]);

  const handlePasteFrame = useCallback(() => {
    if (!project || !copiedFrame) return;
    stageRef.current?.commitPendingOverlays();
    setIsPlaying(false);
    pushUndoSnapshot(project, safeTimelineFrame);

    const pasted: AnimationFrame = {
      id: makeId('frame'),
      layers: { ...copiedFrame.layers },
      thumbnail: copiedFrame.thumbnail,
      hold: copiedFrame.hold ?? 1,
      vectorStrokes: copiedFrame.vectorStrokes
        ? copiedFrame.vectorStrokes.map((s) => ({
            ...s,
            id: makeId('vstroke'),
            points: s.points.map((pt) => ({ ...pt })),
          }))
        : undefined,
    };
    const insertAt = currentFrameIndex + 1;
    const nextFrames = [
      ...project.frames.slice(0, insertAt),
      pasted,
      ...project.frames.slice(insertAt),
    ];

    setProject({ ...project, frames: nextFrames, updatedAt: Date.now() });
    setTimelineFrame(getCelStartTimelineFrame(nextFrames, insertAt));
  }, [project, copiedFrame, safeTimelineFrame, currentFrameIndex, pushUndoSnapshot]);

  const handleDeleteFrame = useCallback(() => {
    if (!project || project.frames.length <= 1) return;
    stageRef.current?.commitPendingOverlays();
    setIsPlaying(false);
    pushUndoSnapshot(project, safeTimelineFrame);

    const nextFrames = project.frames.filter((_, i) => i !== currentFrameIndex);
    const nextCel = Math.min(currentFrameIndex, nextFrames.length - 1);
    setProject({ ...project, frames: nextFrames, updatedAt: Date.now() });
    setTimelineFrame(getCelStartTimelineFrame(nextFrames, nextCel));
  }, [project, safeTimelineFrame, currentFrameIndex, pushUndoSnapshot]);

  const handleMoveFrame = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (
        !project ||
        fromIndex === toIndex ||
        toIndex < 0 ||
        toIndex >= project.frames.length
      ) {
        return;
      }
      stageRef.current?.commitPendingOverlays();
      pushUndoSnapshot(project, safeTimelineFrame);

      const nextFrames = [...project.frames];
      const [moved] = nextFrames.splice(fromIndex, 1);
      nextFrames.splice(toIndex, 0, moved);

      setProject({ ...project, frames: nextFrames, updatedAt: Date.now() });
      setTimelineFrame(getCelStartTimelineFrame(nextFrames, toIndex));
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  // Layer operations
  const handleAddLayer = useCallback(() => {
    if (!project || project.layers.length >= 5) return;
    pushUndoSnapshot(project, safeTimelineFrame);
    const newLayer: LayerMeta = {
      id: makeId('layer'),
      name: `Layer ${project.layers.length + 1}`,
      visible: true,
      locked: false,
      opacity: 1,
    };
    const nextLayers = [...project.layers, newLayer];
    setProject({ ...project, layers: nextLayers, updatedAt: Date.now() });
    setActiveLayerId(newLayer.id);
  }, [project, safeTimelineFrame, pushUndoSnapshot]);

  const handleDeleteLayer = useCallback(
    (layerId: string) => {
      if (!project || project.layers.length <= 1) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const nextLayers = project.layers.filter((l) => l.id !== layerId);
      const nextFrames = project.frames.map((f) => {
        const copy = { ...f.layers };
        delete copy[layerId];
        return {
          ...f,
          layers: copy,
          vectorStrokes: f.vectorStrokes?.filter((s) => s.layerId !== layerId),
        };
      });
      const updatedProj = {
        ...project,
        layers: nextLayers,
        frames: nextFrames,
        updatedAt: Date.now(),
      };
      setProject(updatedProj);
      if (activeLayerId === layerId) {
        setActiveLayerId(nextLayers[nextLayers.length - 1].id);
      }
      regenerateAllThumbnails(updatedProj, nextLayers, updatedProj.backgroundColor);
    },
    [
      project,
      safeTimelineFrame,
      activeLayerId,
      pushUndoSnapshot,
      regenerateAllThumbnails,
    ]
  );

  const handleToggleLayerVisibility = useCallback(
    (layerId: string) => {
      if (!project) return;
      const nextLayers = project.layers.map((l) =>
        l.id === layerId ? { ...l, visible: !l.visible } : l
      );
      const updated = { ...project, layers: nextLayers, updatedAt: Date.now() };
      setProject(updated);
      regenerateAllThumbnails(updated, nextLayers, updated.backgroundColor);
    },
    [project, regenerateAllThumbnails]
  );

  const handleToggleLayerLock = useCallback(
    (layerId: string) => {
      if (!project) return;
      const nextLayers = project.layers.map((l) =>
        l.id === layerId ? { ...l, locked: !l.locked } : l
      );
      setProject({ ...project, layers: nextLayers, updatedAt: Date.now() });
    },
    [project]
  );

  const handleChangeLayerOpacity = useCallback(
    (layerId: string, opacity: number) => {
      if (!project) return;
      const nextLayers = project.layers.map((l) =>
        l.id === layerId ? { ...l, opacity } : l
      );
      setProject({ ...project, layers: nextLayers, updatedAt: Date.now() });
    },
    [project]
  );

  const handleChangeLayerZDepth = useCallback(
    (layerId: string, zDepth: number) => {
      if (!project) return;
      const clamped = Math.max(-100, Math.min(100, Math.round(zDepth)));
      const nextLayers = project.layers.map((l) =>
        l.id === layerId ? { ...l, zDepth: clamped } : l
      );
      setProject({ ...project, layers: nextLayers, updatedAt: Date.now() });
    },
    [project]
  );

  const handleToggleLayerLighting = useCallback(
    (layerId: string) => {
      if (!project) return;
      const nextLayers = project.layers.map((l) =>
        l.id === layerId
          ? { ...l, receiveLighting: l.receiveLighting === false ? true : false }
          : l
      );
      setProject({ ...project, layers: nextLayers, updatedAt: Date.now() });
    },
    [project]
  );

  const handleToggleLayerPixelEffect = useCallback(
    (layerId: string) => {
      if (!project) return;
      const nextLayers = project.layers.map((l) =>
        l.id === layerId ? { ...l, pixelEffect: !l.pixelEffect } : l
      );
      const updated = { ...project, layers: nextLayers, updatedAt: Date.now() };
      setProject(updated);
      regenerateAllThumbnails(updated, nextLayers, updated.backgroundColor);
    },
    [project, regenerateAllThumbnails]
  );

  // Layer Keyframe Tweening Handlers
  const handleUpsertLayerKeyframe = useCallback(
    (kf: LayerKeyframe) => {
      if (!project || !activeLayerId) return;
      const nextLayers = project.layers.map((l) => {
        if (l.id !== activeLayerId) return l;
        const existing = l.keyframes || [];
        const filtered = existing.filter((k) => k.frame !== kf.frame);
        const sorted = [...filtered, kf].sort((a, b) => a.frame - b.frame);
        return { ...l, keyframes: sorted };
      });
      setProject({ ...project, layers: nextLayers, updatedAt: Date.now() });
    },
    [project, activeLayerId]
  );

  const handleDeleteLayerKeyframe = useCallback(
    (frame: number) => {
      if (!project || !activeLayerId) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const nextLayers = project.layers.map((l) => {
        if (l.id !== activeLayerId) return l;
        return {
          ...l,
          keyframes: (l.keyframes || []).filter((k) => k.frame !== frame),
        };
      });
      setProject({ ...project, layers: nextLayers, updatedAt: Date.now() });
    },
    [project, activeLayerId, safeTimelineFrame, pushUndoSnapshot]
  );

  // Dedicated Camera Layer & 2.5D Multiplane Handlers
  const handleToggleCameraEnabled = useCallback(() => {
    if (!project) return;
    const currentCam = project.camera || DEFAULT_CAMERA;
    setProject({
      ...project,
      camera: {
        ...currentCam,
        enabled: !currentCam.enabled,
      },
      updatedAt: Date.now(),
    });
  }, [project]);

  const handleUpdateCameraSettings = useCallback(
    (patch: Partial<CameraTrack>) => {
      if (!project) return;
      const currentCam = project.camera || DEFAULT_CAMERA;
      setProject({
        ...project,
        camera: {
          ...currentCam,
          ...patch,
        },
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleUpsertCameraKeyframe = useCallback(
    (kf: CameraKeyframe) => {
      if (!project) return;
      const currentCam = project.camera || DEFAULT_CAMERA;
      const filtered = currentCam.keyframes.filter((k) => k.frame !== kf.frame);
      const sorted = [...filtered, kf].sort((a, b) => a.frame - b.frame);
      setProject({
        ...project,
        camera: {
          ...currentCam,
          enabled: true,
          keyframes: sorted,
        },
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleDeleteCameraKeyframe = useCallback(
    (frame: number) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const currentCam = project.camera || DEFAULT_CAMERA;
      setProject({
        ...project,
        camera: {
          ...currentCam,
          keyframes: currentCam.keyframes.filter((k) => k.frame !== frame),
        },
        updatedAt: Date.now(),
      });
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  // Dynamic 2D Lighting & Auto-Shading Handlers
  const handleUpdateLighting = useCallback(
    (patch: Partial<LightingSettings>) => {
      if (!project) return;
      const cur = project.lighting || createDefaultLighting(project.width, project.height);
      setProject({
        ...project,
        lighting: { ...cur, ...patch },
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleAddLight = useCallback(
    (type: LightType) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const cur = project.lighting || createDefaultLighting(project.width, project.height);
      const idx = cur.lights.length + 1;
      const presets: Record<LightType, { name: string; color: string; radius: number; angle: number; coneAngle: number; x: number; y: number }> = {
        point: {
          name: `Point ${idx}`,
          color: '#FFB86B',
          radius: Math.round(Math.max(project.width, project.height) * 0.42),
          angle: 0,
          coneAngle: 60,
          x: Math.round(project.width * 0.52),
          y: Math.round(project.height * 0.35),
        },
        directional: {
          name: `Sun ${idx}`,
          color: '#FFE7B5',
          radius: Math.round(Math.max(project.width, project.height) * 0.6),
          angle: 40,
          coneAngle: 55,
          x: Math.round(project.width * 0.2),
          y: Math.round(project.height * 0.18),
        },
        spot: {
          name: `Spot ${idx}`,
          color: '#7DD3FC',
          radius: Math.round(Math.max(project.width, project.height) * 0.55),
          angle: 75,
          coneAngle: 42,
          x: Math.round(project.width * 0.72),
          y: Math.round(project.height * 0.16),
        },
      };
      const p = presets[type];
      const newLight: SceneLight = {
        id: makeId('light'),
        name: p.name,
        type,
        enabled: true,
        x: p.x,
        y: p.y,
        color: p.color,
        intensity: 1.0,
        radius: p.radius,
        falloff: 1.4,
        angle: p.angle,
        coneAngle: p.coneAngle,
        castRimLight: true,
        castShadow: true,
        keyframes: [],
      };
      setProject({
        ...project,
        lighting: {
          ...cur,
          enabled: true,
          lights: [...cur.lights, newLight],
        },
        updatedAt: Date.now(),
      });
      setSelectedLightId(newLight.id);
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  const handleUpdateLight = useCallback(
    (id: string, patch: Partial<SceneLight>) => {
      if (!project) return;
      const cur = project.lighting || createDefaultLighting(project.width, project.height);
      setProject({
        ...project,
        lighting: {
          ...cur,
          lights: cur.lights.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        },
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleMoveLight = useCallback(
    (lightId: string, x: number, y: number) => {
      setProject((prev) => {
        if (!prev) return prev;
        const cur = prev.lighting || createDefaultLighting(prev.width, prev.height);
        const rx = Math.round(x);
        const ry = Math.round(y);
        return {
          ...prev,
          lighting: {
            ...cur,
            lights: cur.lights.map((l) => {
              if (l.id !== lightId) return l;
              if (l.keyframes && l.keyframes.length > 0) {
                const evalNow = evaluateLightAtFrame(l, safeTimelineFrame);
                const existingAtFrame = l.keyframes.find(
                  (k) => k.frame === safeTimelineFrame
                );
                const nextKf: LightKeyframe = {
                  frame: safeTimelineFrame,
                  x: rx,
                  y: ry,
                  color: evalNow.color,
                  intensity: evalNow.intensity,
                  radius: evalNow.radius,
                  angle: evalNow.angle,
                  coneAngle: evalNow.coneAngle,
                  easing: existingAtFrame?.easing || 'easeInOut',
                };
                const sorted = [
                  ...l.keyframes.filter((k) => k.frame !== safeTimelineFrame),
                  nextKf,
                ].sort((a, b) => a.frame - b.frame);
                return { ...l, x: rx, y: ry, keyframes: sorted };
              }
              return { ...l, x: rx, y: ry };
            }),
          },
          updatedAt: Date.now(),
        };
      });
    },
    [safeTimelineFrame]
  );

  const handleDeleteLight = useCallback(
    (id: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const cur = project.lighting || createDefaultLighting(project.width, project.height);
      const nextLights = cur.lights.filter((l) => l.id !== id);
      setProject({
        ...project,
        lighting: { ...cur, lights: nextLights },
        updatedAt: Date.now(),
      });
      if (selectedLightId === id) {
        setSelectedLightId(nextLights[0]?.id || null);
      }
    },
    [project, safeTimelineFrame, selectedLightId, pushUndoSnapshot]
  );

  const handleUpsertLightKeyframe = useCallback(
    (lightId: string, kf: LightKeyframe) => {
      if (!project) return;
      const cur = project.lighting || createDefaultLighting(project.width, project.height);
      setProject({
        ...project,
        lighting: {
          ...cur,
          lights: cur.lights.map((l) => {
            if (l.id !== lightId) return l;
            const filtered = (l.keyframes || []).filter((k) => k.frame !== kf.frame);
            const sorted = [...filtered, kf].sort((a, b) => a.frame - b.frame);
            return {
              ...l,
              x: kf.x,
              y: kf.y,
              color: kf.color,
              intensity: kf.intensity,
              radius: kf.radius,
              angle: kf.angle,
              coneAngle: kf.coneAngle,
              keyframes: sorted,
            };
          }),
        },
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleDeleteLightKeyframe = useCallback(
    (lightId: string, frame: number) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const cur = project.lighting || createDefaultLighting(project.width, project.height);
      setProject({
        ...project,
        lighting: {
          ...cur,
          lights: cur.lights.map((l) =>
            l.id === lightId
              ? {
                  ...l,
                  keyframes: (l.keyframes || []).filter((k) => k.frame !== frame),
                }
              : l
          ),
        },
        updatedAt: Date.now(),
      });
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  // Texture Import, Seamless Brush, Tile Fill & Perspective Surface Mapping Handlers
  const handleImportTextureFile = useCallback(
    async (file: File) => {
      if (!project) return;
      try {
        const dataUrl = await importSeamlessTextureFromFile(file);
        const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 22) || 'Texture';
        const asset: TextureAsset = {
          id: makeId('tex'),
          name: baseName,
          dataUrl,
          builtIn: false,
        };
        setProject((prev) =>
          prev
            ? {
                ...prev,
                textures: [...(prev.textures || []), asset],
                updatedAt: Date.now(),
              }
            : prev
        );
        setToolSettings((prev) => ({ ...prev, activeTextureId: asset.id }));
        setActiveTool('brush');
      } catch {
        // Ignore invalid image uploads gracefully
      }
    },
    [project]
  );

  const handleSelectTextureBrush = useCallback((textureId: string | undefined) => {
    setToolSettings((prev) => ({
      ...prev,
      activeTextureId: textureId,
    }));
    if (textureId) {
      setActiveTool('brush');
    }
  }, []);

  const handleFillLayerWithTexture = useCallback(
    async (textureId: string) => {
      if (!project || !activeLayerId) return;
      const layer = project.layers.find((l) => l.id === activeLayerId);
      if (!layer || layer.locked) return;
      const tex = allTextures.find((t) => t.id === textureId);
      if (!tex) return;

      try {
        const img = await loadTextureImage(tex.dataUrl);
        const canvas = document.createElement('canvas');
        canvas.width = project.width;
        canvas.height = project.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const existingUrl = project.frames[currentFrameIndex]?.layers[activeLayerId];
        if (existingUrl) {
          try {
            const existingImg = await loadImage(existingUrl);
            ctx.drawImage(existingImg, 0, 0, project.width, project.height);
          } catch {
            // skip
          }
        }

        const pattern = createScaledTexturePattern(
          ctx,
          img,
          toolSettings.textureScale
        );
        if (!pattern) return;
        ctx.save();
        ctx.globalAlpha = toolSettings.textureOpacity;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, project.width, project.height);
        ctx.restore();

        handleCommitLayerImage(activeLayerId, canvas.toDataURL('image/png'));
      } catch {
        // ignore
      }
    },
    [
      project,
      activeLayerId,
      allTextures,
      currentFrameIndex,
      toolSettings.textureScale,
      toolSettings.textureOpacity,
      handleCommitLayerImage,
    ]
  );

  const handleUpdatePerspectiveGrid = useCallback(
    (patch: Partial<PerspectiveGridConfig>) => {
      setProject((prev) => {
        if (!prev) return prev;
        const cur = prev.perspectiveGrid || DEFAULT_PERSPECTIVE_GRID;
        return {
          ...prev,
          perspectiveGrid: { ...cur, ...patch },
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const handleStartPerspectiveProjection = useCallback(
    (textureId: string, preset: 'left-wall' | 'right-wall' | 'floor') => {
      if (!project) return;
      const isCurrentlyTwoPt = gridStyle === 'perspective-2pt';
      const isCurrentlyOnePt = gridStyle === 'perspective-1pt';
      const nextIsTwoPt = isCurrentlyOnePt ? false : true;
      if (!isCurrentlyOnePt && !isCurrentlyTwoPt) {
        setGridStyle('perspective-2pt');
      }
      const corners = buildPerspectivePresetQuad(
        preset,
        project.width,
        project.height,
        perspectiveGridConfig,
        nextIsTwoPt
      );
      setPerspectiveProjection((prev) => ({
        ...prev,
        active: true,
        textureId,
        corners,
      }));
    },
    [project, gridStyle, perspectiveGridConfig]
  );

  const handleUpdatePerspectiveProjection = useCallback(
    (patch: Partial<PerspectiveProjectionState>) => {
      setPerspectiveProjection((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleStampPerspectiveProjection = useCallback(async () => {
    if (!project || !activeLayerId || !perspectiveProjection.active) return;
    const layer = project.layers.find((l) => l.id === activeLayerId);
    if (!layer || layer.locked) return;
    const tex = allTextures.find((t) => t.id === perspectiveProjection.textureId);
    if (!tex) return;

    try {
      const img = await loadTextureImage(tex.dataUrl);
      const canvas = document.createElement('canvas');
      canvas.width = project.width;
      canvas.height = project.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const existingUrl = project.frames[currentFrameIndex]?.layers[activeLayerId];
      if (existingUrl) {
        try {
          const existingImg = await loadImage(existingUrl);
          ctx.drawImage(existingImg, 0, 0, project.width, project.height);
        } catch {
          // skip
        }
      }

      renderPerspectiveTextureQuad(
        ctx,
        img,
        perspectiveProjection.corners,
        perspectiveProjection.tileX,
        perspectiveProjection.tileY,
        perspectiveProjection.opacity,
        perspectiveProjection.blendMode,
        14
      );

      handleCommitLayerImage(activeLayerId, canvas.toDataURL('image/png'));
      setPerspectiveProjection((prev) => ({ ...prev, active: false }));
    } catch {
      // ignore
    }
  }, [
    project,
    activeLayerId,
    perspectiveProjection,
    allTextures,
    currentFrameIndex,
    handleCommitLayerImage,
  ]);

  // Environment & Atmosphere Generators Handler
  const handleUpdateAtmosphere = useCallback(
    (id: string, patch: Partial<AtmosphereEffect>) => {
      if (!project) return;
      const cur =
        project.atmosphere && project.atmosphere.length > 0
          ? project.atmosphere
          : DEFAULT_ATMOSPHERE;
      setProject({
        ...project,
        atmosphere: cur.map((fx) => (fx.id === id ? { ...fx, ...patch } : fx)),
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  // Reusable Symbols (Nested Loops) Handlers
  const handleCreateSymbolFromRange = useCallback(
    async (name: string, startCel: number, endCel: number) => {
      if (!project) return;
      const s = Math.max(0, Math.min(project.frames.length - 1, startCel));
      const e = Math.max(s, Math.min(project.frames.length - 1, endCel));

      const canvas = document.createElement('canvas');
      canvas.width = project.width;
      canvas.height = project.height;

      const symFrames: SymbolFrame[] = [];
      for (let i = s; i <= e; i++) {
        await compositeFrameToCanvas(
          canvas,
          project.frames[i],
          project.layers,
          project.backgroundColor,
          false,
          project.linkedSwatches
        );
        symFrames.push({
          id: makeId('sf'),
          imageDataUrl: canvas.toDataURL('image/png'),
        });
      }

      const newSymbol: SymbolDefinition = {
        id: makeId('sym'),
        name: name.trim() || `Symbol ${(project.symbols?.length || 0) + 1}`,
        width: project.width,
        height: project.height,
        frames: symFrames,
        preview: symFrames[0]?.imageDataUrl,
      };

      pushUndoSnapshot(project, safeTimelineFrame);
      setProject({
        ...project,
        symbols: [...(project.symbols || []), newSymbol],
        updatedAt: Date.now(),
      });
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  const handlePlaceSymbolInstance = useCallback(
    (symbolId: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const symDef = (project.symbols || []).find((s) => s.id === symbolId);
      const count = (project.symbolInstances || []).length;
      const offset = (count % 5) * 28;
      const newInstance: SymbolInstance = {
        id: makeId('sinst'),
        symbolId,
        name: symDef ? `${symDef.name} #${count + 1}` : `Symbol #${count + 1}`,
        x: offset,
        y: offset,
        scale: 0.65,
        rotation: 0,
        opacity: 1,
        startFrame: safeTimelineFrame,
        frameOffset: 0,
        loopMode: 'loop',
        visible: true,
      };
      setProject({
        ...project,
        symbolInstances: [...(project.symbolInstances || []), newInstance],
        updatedAt: Date.now(),
      });
      setSelectedSymbolInstanceId(newInstance.id);
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  const handleUpdateSymbolInstance = useCallback(
    (id: string, patch: Partial<SymbolInstance>) => {
      if (!project) return;
      setProject({
        ...project,
        symbolInstances: (project.symbolInstances || []).map((inst) =>
          inst.id === id ? { ...inst, ...patch } : inst
        ),
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleMoveSymbolInstance = useCallback(
    (id: string, x: number, y: number) => {
      setProject((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          symbolInstances: (prev.symbolInstances || []).map((inst) =>
            inst.id === id ? { ...inst, x, y } : inst
          ),
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const handleDeleteSymbolInstance = useCallback(
    (id: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      setProject({
        ...project,
        symbolInstances: (project.symbolInstances || []).filter(
          (inst) => inst.id !== id
        ),
        updatedAt: Date.now(),
      });
      if (selectedSymbolInstanceId === id) {
        setSelectedSymbolInstanceId(null);
      }
    },
    [project, safeTimelineFrame, selectedSymbolInstanceId, pushUndoSnapshot]
  );

  const handleDeleteSymbolDef = useCallback(
    (symbolId: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      setProject({
        ...project,
        symbols: (project.symbols || []).filter((s) => s.id !== symbolId),
        symbolInstances: (project.symbolInstances || []).filter(
          (inst) => inst.symbolId !== symbolId
        ),
        updatedAt: Date.now(),
      });
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  // Audio Track & Timeline Markers Handlers
  const handleUploadAudioFile = useCallback(
    async (file: File) => {
      if (!project) return;
      try {
        const blobKey = makeId('audio');
        const oldKey = project.audioTrack?.blobKey;
        const { durationSec, peaks } = await audioEngine.decodeFile(file, blobKey);
        if (oldKey) {
          deleteAudioBlobFromDB(oldKey);
        }
        const meta: AudioTrackMeta = {
          id: makeId('aud'),
          name: file.name,
          blobKey,
          durationSec,
          volume: 0.85,
          muted: false,
          peaks,
        };
        setProject((prev) =>
          prev
            ? {
                ...prev,
                audioTrack: meta,
                updatedAt: Date.now(),
              }
            : prev
        );
      } catch {
        // Ignore unsupported audio decode failures gracefully
      }
    },
    [project]
  );

  const handleUpdateAudioTrack = useCallback(
    (patch: Partial<AudioTrackMeta>) => {
      if (!project || !project.audioTrack) return;
      const nextTrack = { ...project.audioTrack, ...patch };
      audioEngine.updateVolume(nextTrack.volume, nextTrack.muted);
      setProject({
        ...project,
        audioTrack: nextTrack,
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleRemoveAudioTrack = useCallback(() => {
    if (!project) return;
    const oldKey = project.audioTrack?.blobKey;
    audioEngine.clear();
    if (oldKey) {
      deleteAudioBlobFromDB(oldKey);
    }
    setProject({
      ...project,
      audioTrack: null,
      updatedAt: Date.now(),
    });
  }, [project]);

  const handleAddMarker = useCallback(
    (label: string, color: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const newMarker: TimelineMarker = {
        id: makeId('mkr'),
        frame: safeTimelineFrame,
        label: label.trim() || `F${safeTimelineFrame + 1}`,
        color,
      };
      setProject({
        ...project,
        markers: [...(project.markers || []), newMarker],
        updatedAt: Date.now(),
      });
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  const handleDeleteMarker = useCallback(
    (id: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      setProject({
        ...project,
        markers: (project.markers || []).filter((m) => m.id !== id),
        updatedAt: Date.now(),
      });
    },
    [project, safeTimelineFrame, pushUndoSnapshot]
  );

  const handleSelectBrushPreset = useCallback((brush: BrushDefinition) => {
    setToolSettings((prev) => {
      customBrushPrefsRef.current[prev.brushPreset] = {
        brushSize: prev.brushSize,
        brushOpacity: prev.brushOpacity,
        brushHardness: prev.brushHardness,
        brushSpacing: prev.brushSpacing,
        brushJitter: prev.brushJitter,
      };
      const saved = customBrushPrefsRef.current[brush.id];
      return {
        ...prev,
        brushPreset: brush.id,
        brushSize: saved ? saved.brushSize : brush.defaultSize,
        brushOpacity: saved ? saved.brushOpacity : brush.defaultOpacity,
        brushHardness: saved ? saved.brushHardness : brush.defaultHardness,
        brushSpacing: saved ? saved.brushSpacing : brush.defaultSpacing,
        brushJitter: saved ? saved.brushJitter : brush.defaultJitter,
      };
    });
    setActiveTool('brush');
  }, []);

  const handleMoveLayer = useCallback(
    (layerId: string, direction: 'up' | 'down') => {
      if (!project) return;
      const idx = project.layers.findIndex((l) => l.id === layerId);
      if (idx === -1) return;
      const target = direction === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= project.layers.length) return;

      pushUndoSnapshot(project, safeTimelineFrame);
      const nextLayers = [...project.layers];
      const [moved] = nextLayers.splice(idx, 1);
      nextLayers.splice(target, 0, moved);
      const updated = { ...project, layers: nextLayers, updatedAt: Date.now() };
      setProject(updated);
      regenerateAllThumbnails(updated, nextLayers, updated.backgroundColor);
    },
    [project, safeTimelineFrame, pushUndoSnapshot, regenerateAllThumbnails]
  );

  const handleRenameLayer = useCallback(
    (layerId: string, name: string) => {
      if (!project) return;
      setProject({
        ...project,
        layers: project.layers.map((l) =>
          l.id === layerId ? { ...l, name } : l
        ),
        updatedAt: Date.now(),
      });
    },
    [project]
  );

  const handleChangeBackgroundColor = useCallback(
    (hex: string) => {
      if (!project) return;
      pushUndoSnapshot(project, safeTimelineFrame);
      const updated = {
        ...project,
        backgroundColor: hex,
        updatedAt: Date.now(),
      };
      setProject(updated);
      regenerateAllThumbnails(updated, updated.layers, hex);
    },
    [project, safeTimelineFrame, pushUndoSnapshot, regenerateAllThumbnails]
  );

  // Reset Zoom to Fit
  const handleResetZoom = useCallback(() => {
    if (!project) return;
    setPan({ x: 0, y: 0 });
    setZoom(computeFitZoom(project.width, project.height));
  }, [project]);

  const activeLayer = useMemo(
    () => project?.layers.find((l) => l.id === activeLayerId),
    [project?.layers, activeLayerId]
  );

  // Global Desktop Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;

      // Undo / Redo
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (
        showExport ||
        showProjects ||
        showShortcuts ||
        showBrushLibrary ||
        showDesktopInstall
      ) {
        if (e.key === 'Escape') {
          setShowExport(false);
          setShowProjects(false);
          setShowShortcuts(false);
          setShowBrushLibrary(false);
          setShowDesktopInstall(false);
        }
        return;
      }

      // Spacebar tap = Play/Pause; hold + drag = Pan
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        spaceDownTimeRef.current = performance.now();
        pannedDuringSpaceRef.current = false;
        return;
      }

      const key = e.key.toLowerCase();

      if (key === 'b') setActiveTool('brush');
      else if (key === 'e') setActiveTool('eraser');
      else if (key === 'g') setActiveTool('bucket');
      else if (key === 'l') setActiveTool('shape');
      else if (key === 'v') setActiveTool('select');
      else if (key === 'i') setActiveTool('eyedropper');
      else if (key === 't') setActiveTool('text');
      else if (key === 'h') setActiveTool('pan');
      else if (key === 'o') {
        setOnionSkin((prev) => ({ ...prev, enabled: !prev.enabled }));
      } else if (key === 'n') {
        handleAddFrame();
      } else if (key === 'd') {
        handleDuplicateFrame();
      } else if (key === 'k' && activeLayer) {
        // Quick-drop / stamp layer keyframe at current timeline frame
        const curTf = evaluateLayerTransform(
          activeLayer.keyframes,
          activeLayer.opacity,
          safeTimelineFrame
        );
        const existingKf = activeLayer.keyframes?.find(
          (k) => k.frame === safeTimelineFrame
        );
        handleUpsertLayerKeyframe({
          frame: safeTimelineFrame,
          x: curTf.x,
          y: curTf.y,
          scale: curTf.scale,
          rotation: curTf.rotation,
          opacity: curTf.opacity,
          easing: existingKf?.easing || 'easeInOut',
        });
      } else if (key === 'm') {
        // Quick-drop timestamp marker at current timeline frame
        handleAddMarker(`Beat ${safeTimelineFrame + 1}`, '#F05438');
      } else if (key === ',' || e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSelectTimelineFrame(Math.max(0, safeTimelineFrame - 1), true);
      } else if (key === '.' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleSelectTimelineFrame(
          Math.min(totalExposureFrames - 1, safeTimelineFrame + 1),
          true
        );
      } else if (key === '[') {
        setToolSettings((s) =>
          activeTool === 'eraser'
            ? { ...s, eraserSize: Math.max(4, s.eraserSize - 4) }
            : { ...s, brushSize: Math.max(1, s.brushSize - 2) }
        );
      } else if (key === ']') {
        setToolSettings((s) =>
          activeTool === 'eraser'
            ? { ...s, eraserSize: Math.min(120, s.eraserSize + 4) }
            : { ...s, brushSize: Math.min(80, s.brushSize + 2) }
        );
      } else if (key === '0') {
        handleResetZoom();
      } else if (key === '=' || key === '+') {
        setZoom((z) => Math.min(4, z * 1.15));
      } else if (key === '-') {
        setZoom((z) => Math.max(0.2, z / 1.15));
      } else if (e.key === '?') {
        setShowShortcuts(true);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (hasActiveSelection) {
          stageRef.current?.performSelectionAction('delete');
        }
      } else if (e.key === 'Enter' && hasActiveSelection) {
        stageRef.current?.performSelectionAction('commit');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        const heldMs = performance.now() - spaceDownTimeRef.current;
        if (!pannedDuringSpaceRef.current && heldMs < 350) {
          stageRef.current?.commitPendingOverlays();
          setIsPlaying((p) => !p);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTool,
    activeLayer,
    safeTimelineFrame,
    totalExposureFrames,
    handleAddFrame,
    handleDuplicateFrame,
    handleUpsertLayerKeyframe,
    handleAddMarker,
    handleSelectTimelineFrame,
    handleRedo,
    handleResetZoom,
    handleUndo,
    hasActiveSelection,
    showExport,
    showProjects,
    showShortcuts,
    showBrushLibrary,
    showDesktopInstall,
  ]);

  if (!project) {
    return (
      <div className="h-screen w-screen bg-[#141518] flex items-center justify-center">
        <div className="text-sm font-medium text-[#8D95A5]">
          Loading studio…
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#141518] text-[#EEF0F4] flex flex-col overflow-hidden">
      {/* Top Studio Bar */}
      <TopBar
        projectName={project.name}
        onRenameProject={(name) =>
          setProject({ ...project, name, updatedAt: Date.now() })
        }
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        zoom={zoom}
        onZoomIn={() => setZoom((z) => Math.min(4, z * 1.15))}
        onZoomOut={() => setZoom((z) => Math.max(0.2, z / 1.15))}
        onResetZoom={handleResetZoom}
        gridStyle={gridStyle}
        onChangeGridStyle={setGridStyle}
        onionSkin={onionSkin}
        onChangeOnionSkin={setOnionSkin}
        onOpenProjects={() => {
          setIsPlaying(false);
          setProjectsModalView('library');
          setShowProjects(true);
        }}
        onNewProject={() => {
          stageRef.current?.commitPendingOverlays();
          setIsPlaying(false);
          setProjectsModalView('new');
          setShowProjects(true);
        }}
        onOpenExport={() => {
          stageRef.current?.commitPendingOverlays();
          setIsPlaying(false);
          setShowExport(true);
        }}
        onOpenShortcuts={() => setShowShortcuts(true)}
        isDesktopInstalled={pwa.isInstalled}
        isPWAInstallable={pwa.isInstallable}
        onClickInstallDesktop={() => {
          setIsPlaying(false);
          if (pwa.isInstallable) {
            pwa.install();
          } else {
            setShowDesktopInstall(true);
          }
        }}
      />

      {/* Middle Workspace: Left Tool Rail + Center Canvas Stage + Right Properties/Layers */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <ToolRail
          activeTool={activeTool}
          onSelectTool={(t) => {
            setIsPlaying(false);
            if (t === 'brush' && activeTool === 'brush') {
              setShowBrushLibrary((v) => !v);
            } else {
              setActiveTool(t);
            }
          }}
          activeColor={activeColor}
          onClearActiveLayer={handleClearActiveLayer}
        />

        <CanvasStage
          ref={stageRef}
          width={project.width}
          height={project.height}
          fps={project.fps}
          backgroundColor={project.backgroundColor}
          layers={project.layers}
          activeLayerId={activeLayerId}
          frames={project.frames}
          currentFrameIndex={currentFrameIndex}
          timelineFrame={safeTimelineFrame}
          isPlaying={isPlaying}
          activeTool={activeTool}
          toolSettings={toolSettings}
          activeColor={activeColor}
          activeSwatchId={activeSwatchId}
          linkedSwatches={linkedSwatches}
          camera={cameraTrack}
          lighting={lightingSettings}
          selectedLightId={selectedLightId}
          textures={allTextures}
          atmosphere={atmosphereEffects}
          perspectiveGrid={perspectiveGridConfig}
          perspectiveProjection={perspectiveProjection}
          symbols={project.symbols || []}
          symbolInstances={project.symbolInstances || []}
          selectedSymbolInstanceId={selectedSymbolInstanceId}
          onionSkin={onionSkin}
          gridStyle={gridStyle}
          zoom={zoom}
          pan={pan}
          onChangeZoom={setZoom}
          onChangePan={(nextPan) => {
            pannedDuringSpaceRef.current = true;
            setPan(nextPan);
          }}
          onCommitLayerImage={handleCommitLayerImage}
          onAddVectorStroke={handleAddVectorStroke}
          onUpdateVectorStroke={handleUpdateVectorStroke}
          onDeleteVectorStroke={handleDeleteVectorStroke}
          onBucketFill={handleBucketFill}
          onMoveSymbolInstance={handleMoveSymbolInstance}
          onSelectSymbolInstance={setSelectedSymbolInstanceId}
          onMoveLight={handleMoveLight}
          onSelectLight={setSelectedLightId}
          onUpdatePerspectiveGrid={handleUpdatePerspectiveGrid}
          onUpdatePerspectiveProjection={handleUpdatePerspectiveProjection}
          onStampPerspectiveProjection={handleStampPerspectiveProjection}
          onSampleColor={(hex) => {
            handleChangeColor(hex);
            setActiveTool('brush');
          }}
          onSelectionStateChange={setHasActiveSelection}
        />

        <RightPanel
          activeTool={activeTool}
          toolSettings={toolSettings}
          onUpdateToolSettings={(patch) =>
            setToolSettings((prev) => ({ ...prev, ...patch }))
          }
          totalCelFrames={project.frames.length}
          textures={allTextures}
          activeColor={activeColor}
          activeSwatchId={activeSwatchId}
          linkedSwatches={linkedSwatches}
          recentColors={recentColors}
          onChangeColor={handleChangeColor}
          onSelectLinkedSwatch={handleSelectLinkedSwatch}
          onUpdateLinkedSwatchHex={handleUpdateLinkedSwatchHex}
          onAddLinkedSwatch={handleAddLinkedSwatch}
          backgroundColor={project.backgroundColor}
          onChangeBackgroundColor={handleChangeBackgroundColor}
          layers={project.layers}
          activeLayerId={activeLayerId}
          onSelectLayer={setActiveLayerId}
          onAddLayer={handleAddLayer}
          onDeleteLayer={handleDeleteLayer}
          onToggleLayerVisibility={handleToggleLayerVisibility}
          onToggleLayerLock={handleToggleLayerLock}
          onChangeLayerOpacity={handleChangeLayerOpacity}
          onChangeLayerZDepth={handleChangeLayerZDepth}
          onToggleLayerLighting={handleToggleLayerLighting}
          onToggleLayerPixelEffect={handleToggleLayerPixelEffect}
          onMoveLayer={handleMoveLayer}
          onRenameLayer={handleRenameLayer}
          onOpenBrushLibrary={() => {
            setIsPlaying(false);
            setShowBrushLibrary(true);
          }}
          hasActiveSelection={hasActiveSelection}
          onSelectionAction={(action) =>
            stageRef.current?.performSelectionAction(action)
          }
        />
      </div>

      {/* Collapsible Bottom Studio Dock: Frames · 2.5D Cam · Lights · Textures · FX · Symbols · Audio */}
      <Timeline
        frames={project.frames}
        currentFrameIndex={currentFrameIndex}
        timelineFrame={safeTimelineFrame}
        totalExposureFrames={totalExposureFrames}
        fps={project.fps}
        isPlaying={isPlaying}
        isLooping={isLooping}
        hasCopiedFrame={copiedFrame !== null}
        aspectRatio={project.width / project.height}
        activeLayer={activeLayer}
        camera={cameraTrack}
        lighting={lightingSettings}
        selectedLightId={selectedLightId}
        textures={allTextures}
        activeTextureId={toolSettings.activeTextureId}
        perspectiveProjection={perspectiveProjection}
        atmosphere={atmosphereEffects}
        symbols={project.symbols || []}
        symbolInstances={project.symbolInstances || []}
        selectedSymbolInstanceId={selectedSymbolInstanceId}
        audioTrack={project.audioTrack}
        markers={project.markers || []}
        onSelectTimelineFrame={handleSelectTimelineFrame}
        onSelectCelFrame={handleSelectCelFrame}
        onSetFrameHold={handleSetFrameHold}
        onTogglePlay={() => {
          stageRef.current?.commitPendingOverlays();
          setIsPlaying((p) => !p);
        }}
        onToggleLoop={() => setIsLooping((l) => !l)}
        onChangeFps={(fps) =>
          setProject({ ...project, fps, updatedAt: Date.now() })
        }
        onAddFrame={handleAddFrame}
        onDuplicateFrame={handleDuplicateFrame}
        onCopyFrame={handleCopyFrame}
        onPasteFrame={handlePasteFrame}
        onDeleteFrame={handleDeleteFrame}
        onMoveFrame={handleMoveFrame}
        onUpsertLayerKeyframe={handleUpsertLayerKeyframe}
        onDeleteLayerKeyframe={handleDeleteLayerKeyframe}
        onToggleCameraEnabled={handleToggleCameraEnabled}
        onUpdateCameraSettings={handleUpdateCameraSettings}
        onUpsertCameraKeyframe={handleUpsertCameraKeyframe}
        onDeleteCameraKeyframe={handleDeleteCameraKeyframe}
        onUpdateLighting={handleUpdateLighting}
        onAddLight={handleAddLight}
        onSelectLight={setSelectedLightId}
        onUpdateLight={handleUpdateLight}
        onDeleteLight={handleDeleteLight}
        onUpsertLightKeyframe={handleUpsertLightKeyframe}
        onDeleteLightKeyframe={handleDeleteLightKeyframe}
        onImportTextureFile={handleImportTextureFile}
        onSelectTextureBrush={handleSelectTextureBrush}
        onFillLayerWithTexture={handleFillLayerWithTexture}
        onStartPerspectiveProjection={handleStartPerspectiveProjection}
        onUpdatePerspectiveProjection={handleUpdatePerspectiveProjection}
        onStampPerspectiveProjection={handleStampPerspectiveProjection}
        onUpdateAtmosphere={handleUpdateAtmosphere}
        onCreateSymbolFromRange={handleCreateSymbolFromRange}
        onPlaceSymbolInstance={handlePlaceSymbolInstance}
        onUpdateSymbolInstance={handleUpdateSymbolInstance}
        onDeleteSymbolInstance={handleDeleteSymbolInstance}
        onDeleteSymbolDef={handleDeleteSymbolDef}
        onSelectSymbolInstance={setSelectedSymbolInstanceId}
        onUploadAudioFile={handleUploadAudioFile}
        onUpdateAudioTrack={handleUpdateAudioTrack}
        onRemoveAudioTrack={handleRemoveAudioTrack}
        onAddMarker={handleAddMarker}
        onDeleteMarker={handleDeleteMarker}
      />

      {/* Modals */}
      {showExport && (
        <ExportModal
          project={project}
          currentFrameIndex={currentFrameIndex}
          timelineFrame={safeTimelineFrame}
          onClose={() => setShowExport(false)}
        />
      )}

      {showProjects && (
        <ProjectsModal
          currentProjectId={project.id}
          savedProjects={savedProjects}
          initialView={projectsModalView}
          onClose={() => setShowProjects(false)}
          onCreateProject={async (opts) => {
            const fresh = normalizeProject(await createBlankProject(opts));
            await saveProjectToDB(fresh);
            loadIntoWorkspace(fresh);
          }}
          onOpenProject={async (id) => {
            const loaded = await loadProjectFromDB(id);
            if (loaded) loadIntoWorkspace(loaded);
          }}
          onDeleteProject={async (id) => {
            await deleteProjectFromDB(id);
            refreshProjectsList();
          }}
          onLoadStarterDemo={async () => {
            const demo = normalizeProject(await createStarterDemoProject());
            await saveProjectToDB(demo);
            loadIntoWorkspace(demo);
          }}
          onImportProjectFile={async (imported) => {
            const normalized = normalizeProject({
              ...imported,
              id: imported.id || makeId('proj'),
              updatedAt: Date.now(),
            });
            await saveProjectToDB(normalized);
            loadIntoWorkspace(normalized);
          }}
        />
      )}

      {showShortcuts && (
        <ShortcutsModal onClose={() => setShowShortcuts(false)} />
      )}

      {showBrushLibrary && (
        <BrushLibraryModal
          activePreset={toolSettings.brushPreset}
          onSelectBrush={handleSelectBrushPreset}
          onClose={() => setShowBrushLibrary(false)}
        />
      )}

      {showDesktopInstall && (
        <DesktopAppModal
          isInstallable={pwa.isInstallable}
          isIOS={pwa.isIOS}
          isInIframe={pwa.isInIframe}
          onInstallPWA={pwa.install}
          onClose={() => setShowDesktopInstall(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
