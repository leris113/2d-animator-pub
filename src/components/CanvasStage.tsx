import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  useImperativeHandle,
  forwardRef,
} from 'react';
import {
  AnimationFrame,
  AtmosphereEffect,
  CameraTrack,
  GridStyle,
  LayerMeta,
  LightingSettings,
  LinkedSwatch,
  OnionSkinSettings,
  PerspectiveGridConfig,
  PerspectiveProjectionState,
  Point,
  SymbolDefinition,
  SymbolInstance,
  TextureAsset,
  ToolId,
  ToolSettings,
  VectorStroke,
} from '../types/animation';
import {
  evaluateCameraTransform,
  evaluateLayerMultiplane,
  evaluateLayerTransform,
  evaluateLightAtFrame,
  evaluateSymbolFrameIndex,
  resolveStrokeColor,
  simplifyPointsForNodes,
} from '../utils/animationEngine';
import { renderAtmosphereEffects } from '../utils/atmosphereEngine';
import {
  drawShapeOnContext,
  drawStrokeOnContext,
  loadImage,
  makeId,
  renderTintedFrameToContext,
  renderVectorStrokesOnContext,
  rgbToHex,
} from '../utils/canvasUtils';
import {
  renderLayerAutoShading,
  renderSceneLightingOverlay,
} from '../utils/lightingEngine';
import {
  createScaledTexturePattern,
  getCachedTextureImage,
  loadTextureImage,
  renderPerspectiveTextureQuad,
} from '../utils/textureEngine';

export interface CanvasStageHandle {
  performSelectionAction: (
    action: 'flipH' | 'flipV' | 'rotate90' | 'duplicate' | 'delete' | 'commit'
  ) => void;
  commitPendingOverlays: () => void;
}

interface FloatingSelection {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CanvasStageProps {
  width: number;
  height: number;
  fps: number;
  backgroundColor: string;
  layers: LayerMeta[];
  activeLayerId: string;
  frames: AnimationFrame[];
  currentFrameIndex: number;
  timelineFrame: number;
  isPlaying: boolean;
  activeTool: ToolId;
  toolSettings: ToolSettings;
  activeColor: string;
  activeSwatchId?: string;
  linkedSwatches: LinkedSwatch[];
  camera?: CameraTrack;
  lighting?: LightingSettings;
  selectedLightId: string | null;
  textures: TextureAsset[];
  atmosphere: AtmosphereEffect[];
  perspectiveGrid: PerspectiveGridConfig;
  perspectiveProjection: PerspectiveProjectionState;
  symbols: SymbolDefinition[];
  symbolInstances: SymbolInstance[];
  selectedSymbolInstanceId: string | null;
  onionSkin: OnionSkinSettings;
  gridStyle: GridStyle;
  zoom: number;
  pan: { x: number; y: number };
  onChangeZoom: (nextZoom: number) => void;
  onChangePan: (nextPan: { x: number; y: number }) => void;
  onCommitLayerImage: (layerId: string, dataUrl: string) => void;
  onAddVectorStroke: (stroke: VectorStroke) => void;
  onUpdateVectorStroke: (strokeId: string, points: Point[]) => void;
  onDeleteVectorStroke: (strokeId: string) => void;
  onBucketFill: (x: number, y: number) => void;
  onMoveSymbolInstance: (instanceId: string, x: number, y: number) => void;
  onSelectSymbolInstance: (instanceId: string | null) => void;
  onMoveLight: (lightId: string, x: number, y: number) => void;
  onSelectLight: (lightId: string | null) => void;
  onUpdatePerspectiveGrid: (patch: Partial<PerspectiveGridConfig>) => void;
  onUpdatePerspectiveProjection: (patch: Partial<PerspectiveProjectionState>) => void;
  onStampPerspectiveProjection: () => void;
  onSampleColor: (hex: string) => void;
  onSelectionStateChange: (hasSelection: boolean) => void;
}

export const CanvasStage = forwardRef<CanvasStageHandle, CanvasStageProps>(
  (
    {
      width,
      height,
      fps,
      backgroundColor,
      layers,
      activeLayerId,
      frames,
      currentFrameIndex,
      timelineFrame,
      isPlaying,
      activeTool,
      toolSettings,
      activeColor,
      activeSwatchId,
      linkedSwatches,
      camera,
      lighting,
      selectedLightId,
      textures,
      atmosphere,
      perspectiveGrid,
      perspectiveProjection,
      symbols,
      symbolInstances,
      selectedSymbolInstanceId,
      onionSkin,
      gridStyle,
      zoom,
      pan,
      onChangeZoom,
      onChangePan,
      onCommitLayerImage,
      onAddVectorStroke,
      onUpdateVectorStroke,
      onDeleteVectorStroke,
      onBucketFill,
      onMoveSymbolInstance,
      onSelectSymbolInstance,
      onMoveLight,
      onSelectLight,
      onUpdatePerspectiveGrid,
      onUpdatePerspectiveProjection,
      onStampPerspectiveProjection,
      onSampleColor,
      onSelectionStateChange,
    },
    ref
  ) => {
    const viewportRef = useRef<HTMLDivElement>(null);
    const activeCanvasRef = useRef<HTMLCanvasElement>(null);
    const vectorCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
    const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
    const onionCanvasRef = useRef<HTMLCanvasElement>(null);
    const lightingCanvasRef = useRef<HTMLCanvasElement>(null);
    const atmosphereCanvasRef = useRef<HTMLCanvasElement>(null);
    const projectionCanvasRef = useRef<HTMLCanvasElement>(null);

    // Drawing refs (kept in refs to avoid React re-renders during 120Hz strokes)
    const isDrawingRef = useRef(false);
    const pointsRef = useRef<Point[]>([]);
    const shapeStartRef = useRef<Point | null>(null);
    const isPanningRef = useRef(false);
    const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
    const spaceHeldRef = useRef(false);

    // Selection state
    const selectionRef = useRef<FloatingSelection | null>(null);
    const lassoPointsRef = useRef<Point[]>([]);
    const selectionDragModeRef = useRef<'none' | 'lasso' | 'move' | 'resize'>('none');
    const selectionDragStartRef = useRef<{
      px: number;
      py: number;
      sx: number;
      sy: number;
      sw: number;
      sh: number;
    } | null>(null);

    // Vector control-point editing state
    const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
    const draggingNodeRef = useRef<{
      strokeId: string;
      nodeIndex: number;
      draftPoints: Point[];
    } | null>(null);
    const [draftEditedStroke, setDraftEditedStroke] = useState<{
      strokeId: string;
      points: Point[];
    } | null>(null);

    // Symbol instance drag state
    const draggingSymbolRef = useRef<{
      id: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
    } | null>(null);

    // Draggable 2D Light gizmo state
    const draggingLightRef = useRef<{
      id: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
    } | null>(null);

    // Draggable Perspective Projection corner handle (0=TL, 1=TR, 2=BR, 3=BL)
    const draggingQuadCornerRef = useRef<number | null>(null);

    // Draggable Perspective Grid vanishing point handle ('vp1' | 'vp2' | 'horizon')
    const draggingVpRef = useRef<'vp1' | 'vp2' | 'horizon' | null>(null);

    // Live UI state
    const [spacePressed, setSpacePressed] = useState(false);
    const [cursorPos, setCursorPos] = useState<{ x: number; y: number; inside: boolean }>({
      x: 0,
      y: 0,
      inside: false,
    });
    const [textPlacement, setTextPlacement] = useState<{
      x: number;
      y: number;
      value: string;
    } | null>(null);
    const [lockedNotice, setLockedNotice] = useState(false);

    const currentFrame = frames[currentFrameIndex];
    const activeLayer = layers.find((l) => l.id === activeLayerId);
    const activeLayerIndex = layers.findIndex((l) => l.id === activeLayerId);

    const evaluatedCamera = evaluateCameraTransform(camera, timelineFrame);
    const applyCameraPreview = Boolean(camera?.enabled);

    const activeTexture = toolSettings.activeTextureId
      ? textures.find((t) => t.id === toolSettings.activeTextureId)
      : undefined;

    // Preload active texture image for instant brush strokes
    useEffect(() => {
      if (activeTexture?.dataUrl) {
        loadTextureImage(activeTexture.dataUrl).catch(() => {});
      }
    }, [activeTexture?.dataUrl]);

    // Render live Dynamic 2D Lighting + Auto-Shading (Rim Highlights & Soft Cast Shadows)
    useEffect(() => {
      const canvas = lightingCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      if (!lighting || !lighting.enabled || !currentFrame) return;

      let cancelled = false;
      const renderLighting = async () => {
        const layerBuf = document.createElement('canvas');
        layerBuf.width = width;
        layerBuf.height = height;
        const lbCtx = layerBuf.getContext('2d');
        if (!lbCtx) return;

        // Auto-shade each visible layer that receives lighting
        for (const layer of layers) {
          if (!layer.visible || layer.receiveLighting === false) continue;
          const tf = evaluateLayerTransform(layer.keyframes, layer.opacity, timelineFrame);
          if (tf.opacity <= 0) continue;

          const dataUrl = currentFrame.layers[layer.id];
          const hasVectors = currentFrame.vectorStrokes?.some(
            (s) => s.layerId === layer.id
          );
          if (!dataUrl && !hasVectors) continue;

          const mp = evaluateLayerMultiplane(camera, evaluatedCamera, layer.zDepth ?? 0);
          lbCtx.clearRect(0, 0, width, height);
          lbCtx.save();

          if (camera?.enabled) {
            lbCtx.translate(width / 2, height / 2);
            lbCtx.scale(mp.camZoom, mp.camZoom);
            lbCtx.rotate((-mp.camRotation * Math.PI) / 180);
            lbCtx.translate(-width / 2 - mp.camX, -height / 2 - mp.camY);
          }

          lbCtx.translate(width / 2 + tf.x, height / 2 + tf.y);
          lbCtx.rotate((tf.rotation * Math.PI) / 180);
          lbCtx.scale(tf.scale, tf.scale);
          lbCtx.translate(-width / 2, -height / 2);

          if (dataUrl) {
            try {
              const img = await loadImage(dataUrl);
              if (cancelled) return;
              lbCtx.drawImage(img, 0, 0, width, height);
            } catch {
              // skip
            }
          }
          if (hasVectors) {
            renderVectorStrokesOnContext(
              lbCtx,
              currentFrame.vectorStrokes,
              layer.id,
              linkedSwatches
            );
          }
          lbCtx.restore();

          if (cancelled) return;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, tf.opacity));
          if (mp.blurPx > 0.1) {
            ctx.filter = `blur(${mp.blurPx}px)`;
          }
          renderLayerAutoShading(ctx, layerBuf, lighting, timelineFrame);
          ctx.restore();
        }

        if (cancelled) return;
        renderSceneLightingOverlay(ctx, width, height, lighting, timelineFrame);
      };

      renderLighting();
      return () => {
        cancelled = true;
      };
    }, [
      lighting,
      layers,
      currentFrame,
      timelineFrame,
      width,
      height,
      camera,
      evaluatedCamera,
      linkedSwatches,
    ]);

    // Render live Environment & Atmosphere FX overlay (Fog, Dust, Rain, God Rays)
    useEffect(() => {
      const canvas = atmosphereCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      if (!atmosphere || !atmosphere.some((fx) => fx.enabled)) return;
      renderAtmosphereEffects(ctx, width, height, atmosphere, timelineFrame, fps);
    }, [atmosphere, timelineFrame, fps, width, height]);

    // Render live Perspective-Aware Projected Texture Quad preview
    useEffect(() => {
      const canvas = projectionCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      if (!perspectiveProjection.active || isPlaying) return;
      const tex = textures.find((t) => t.id === perspectiveProjection.textureId);
      if (!tex) return;

      let cancelled = false;
      loadTextureImage(tex.dataUrl)
        .then((img) => {
          if (cancelled) return;
          ctx.clearRect(0, 0, width, height);
          renderPerspectiveTextureQuad(
            ctx,
            img,
            perspectiveProjection.corners,
            perspectiveProjection.tileX,
            perspectiveProjection.tileY,
            perspectiveProjection.opacity,
            perspectiveProjection.blendMode,
            10
          );
        })
        .catch(() => {});

      return () => {
        cancelled = true;
      };
    }, [perspectiveProjection, textures, width, height, isPlaying]);

    // Track Spacebar for instant temporary panning
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (
          e.code === 'Space' &&
          !e.repeat &&
          !(e.target instanceof HTMLInputElement) &&
          !(e.target instanceof HTMLTextAreaElement)
        ) {
          spaceHeldRef.current = true;
          setSpacePressed(true);
        }
        if (
          (e.key === 'Delete' || e.key === 'Backspace') &&
          selectedStrokeId &&
          activeTool === 'select' &&
          toolSettings.selectMode === 'nodes' &&
          !(e.target instanceof HTMLInputElement) &&
          !(e.target instanceof HTMLTextAreaElement)
        ) {
          onDeleteVectorStroke(selectedStrokeId);
          setSelectedStrokeId(null);
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          spaceHeldRef.current = false;
          setSpacePressed(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }, [activeTool, onDeleteVectorStroke, selectedStrokeId, toolSettings.selectMode]);

    // Clear selected vector stroke when changing frame or mode
    useEffect(() => {
      setSelectedStrokeId(null);
      setDraftEditedStroke(null);
    }, [currentFrame?.id, activeLayerId, activeTool, toolSettings.selectMode]);

    // Redraw vector stroke canvases for every visible layer (reacts instantaneously to Linked Swatch edits & node drags!)
    useEffect(() => {
      for (const layer of layers) {
        const vCanvas = vectorCanvasRefs.current[layer.id];
        if (!vCanvas) continue;
        const vctx = vCanvas.getContext('2d');
        if (!vctx) continue;
        vctx.clearRect(0, 0, width, height);

        const strokes = currentFrame?.vectorStrokes;
        if (!strokes || strokes.length === 0) continue;

        const effectiveStrokes = draftEditedStroke
          ? strokes.map((s) =>
              s.id === draftEditedStroke.strokeId
                ? { ...s, points: draftEditedStroke.points }
                : s
            )
          : strokes;

        renderVectorStrokesOnContext(vctx, effectiveStrokes, layer.id, linkedSwatches);
      }
    }, [
      layers,
      currentFrame?.id,
      currentFrame?.vectorStrokes,
      linkedSwatches,
      draftEditedStroke,
      width,
      height,
    ]);

    // Redraw overlay canvas for active floating selection
    const renderSelectionOverlay = useCallback(() => {
      const overlay = overlayCanvasRef.current;
      if (!overlay) return;
      const octx = overlay.getContext('2d');
      if (!octx) return;
      octx.clearRect(0, 0, width, height);

      const sel = selectionRef.current;
      if (!sel) return;

      octx.drawImage(sel.canvas, sel.x, sel.y, sel.width, sel.height);

      octx.save();
      octx.strokeStyle = '#F05438';
      octx.lineWidth = Math.max(1.5, 2 / zoom);
      octx.setLineDash([6 / zoom, 4 / zoom]);
      octx.strokeRect(sel.x, sel.y, sel.width, sel.height);
      octx.setLineDash([]);

      const handleSize = Math.max(10, 12 / zoom);
      octx.fillStyle = '#FFFFFF';
      octx.strokeStyle = '#F05438';
      octx.lineWidth = Math.max(1.5, 2 / zoom);
      octx.fillRect(
        sel.x + sel.width - handleSize / 2,
        sel.y + sel.height - handleSize / 2,
        handleSize,
        handleSize
      );
      octx.strokeRect(
        sel.x + sel.width - handleSize / 2,
        sel.y + sel.height - handleSize / 2,
        handleSize,
        handleSize
      );
      octx.restore();
    }, [width, height, zoom]);

    const commitFloatingSelection = useCallback(() => {
      const sel = selectionRef.current;
      const activeCanvas = activeCanvasRef.current;
      const overlay = overlayCanvasRef.current;
      if (!sel || !activeCanvas) return;

      const ctx = activeCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(sel.canvas, sel.x, sel.y, sel.width, sel.height);
        onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
      }
      selectionRef.current = null;
      onSelectionStateChange(false);
      if (overlay) {
        overlay.getContext('2d')?.clearRect(0, 0, width, height);
      }
    }, [activeLayerId, height, onCommitLayerImage, onSelectionStateChange, width]);

    // Commit selection when switching tools
    useEffect(() => {
      if (activeTool !== 'select' && selectionRef.current) {
        commitFloatingSelection();
      }
    }, [activeTool, commitFloatingSelection]);

    // Sync active layer raster canvas whenever frame, layer, or raster dataUrl changes
    useEffect(() => {
      if (selectionRef.current) {
        selectionRef.current = null;
        onSelectionStateChange(false);
        overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, width, height);
      }

      const canvas = activeCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dataUrl = currentFrame?.layers[activeLayerId];
      let cancelled = false;

      if (!dataUrl) {
        ctx.clearRect(0, 0, width, height);
        return;
      }

      loadImage(dataUrl)
        .then((img) => {
          if (cancelled) return;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
        })
        .catch(() => {
          if (!cancelled) ctx.clearRect(0, 0, width, height);
        });

      return () => {
        cancelled = true;
      };
    }, [
      currentFrame?.id,
      currentFrame?.layers[activeLayerId],
      activeLayerId,
      width,
      height,
      onSelectionStateChange,
    ]);

    // Render Onion Skin canvas (includes both raster & linked-swatch vector strokes!)
    useEffect(() => {
      const onionCanvas = onionCanvasRef.current;
      if (!onionCanvas) return;
      const octx = onionCanvas.getContext('2d');
      if (!octx) return;

      octx.clearRect(0, 0, width, height);

      if (isPlaying || !onionSkin.enabled) return;

      let cancelled = false;

      const drawOnionFrames = async () => {
        const temp = document.createElement('canvas');
        temp.width = width;
        temp.height = height;
        const tctx = temp.getContext('2d')!;

        for (let step = onionSkin.prevFrames; step >= 1; step--) {
          const idx = currentFrameIndex - step;
          if (idx < 0 || idx >= frames.length) continue;
          const falloff = onionSkin.opacity / Math.pow(1.65, step - 1);
          await renderTintedFrameToContext(
            tctx,
            frames[idx],
            layers,
            width,
            height,
            onionSkin.tinted ? '#E63946' : null,
            falloff,
            linkedSwatches
          );
        }

        for (let step = onionSkin.nextFrames; step >= 1; step--) {
          const idx = currentFrameIndex + step;
          if (idx < 0 || idx >= frames.length) continue;
          const falloff = onionSkin.opacity / Math.pow(1.65, step - 1);
          await renderTintedFrameToContext(
            tctx,
            frames[idx],
            layers,
            width,
            height,
            onionSkin.tinted ? '#2A85FF' : null,
            falloff,
            linkedSwatches
          );
        }

        if (!cancelled) {
          octx.clearRect(0, 0, width, height);
          octx.drawImage(temp, 0, 0);
        }
      };

      drawOnionFrames();
      return () => {
        cancelled = true;
      };
    }, [
      currentFrameIndex,
      frames,
      layers,
      onionSkin,
      isPlaying,
      linkedSwatches,
      width,
      height,
    ]);

    useEffect(() => {
      if (selectionRef.current) {
        renderSelectionOverlay();
      }
    }, [zoom, renderSelectionOverlay]);

    useImperativeHandle(
      ref,
      () => ({
        performSelectionAction: (action) => {
          const sel = selectionRef.current;
          if (!sel) return;

          if (action === 'commit') {
            commitFloatingSelection();
            return;
          }

          if (action === 'delete') {
            selectionRef.current = null;
            onSelectionStateChange(false);
            overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, width, height);
            const activeCanvas = activeCanvasRef.current;
            if (activeCanvas) {
              onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
            }
            return;
          }

          if (action === 'duplicate') {
            const activeCanvas = activeCanvasRef.current;
            if (activeCanvas) {
              const ctx = activeCanvas.getContext('2d');
              ctx?.drawImage(sel.canvas, sel.x, sel.y, sel.width, sel.height);
              onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
            }
            sel.x += 20;
            sel.y += 20;
            renderSelectionOverlay();
            return;
          }

          if (action === 'flipH' || action === 'flipV') {
            const flipped = document.createElement('canvas');
            flipped.width = sel.canvas.width;
            flipped.height = sel.canvas.height;
            const fctx = flipped.getContext('2d')!;
            fctx.save();
            if (action === 'flipH') {
              fctx.translate(flipped.width, 0);
              fctx.scale(-1, 1);
            } else {
              fctx.translate(0, flipped.height);
              fctx.scale(1, -1);
            }
            fctx.drawImage(sel.canvas, 0, 0);
            fctx.restore();
            sel.canvas = flipped;
            renderSelectionOverlay();
            return;
          }

          if (action === 'rotate90') {
            const rot = document.createElement('canvas');
            rot.width = sel.canvas.height;
            rot.height = sel.canvas.width;
            const rctx = rot.getContext('2d')!;
            rctx.translate(rot.width / 2, rot.height / 2);
            rctx.rotate(Math.PI / 2);
            rctx.drawImage(sel.canvas, -sel.canvas.width / 2, -sel.canvas.height / 2);
            const cx = sel.x + sel.width / 2;
            const cy = sel.y + sel.height / 2;
            const newW = sel.height;
            const newH = sel.width;
            sel.canvas = rot;
            sel.width = newW;
            sel.height = newH;
            sel.x = cx - newW / 2;
            sel.y = cy - newH / 2;
            renderSelectionOverlay();
          }
        },
        commitPendingOverlays: () => {
          if (selectionRef.current) {
            commitFloatingSelection();
          }
        },
      }),
      [
        activeLayerId,
        commitFloatingSelection,
        height,
        onCommitLayerImage,
        onSelectionStateChange,
        renderSelectionOverlay,
        width,
      ]
    );

    // Map client screen coords -> internal canvas pixel coordinates
    const clientToCanvas = (clientX: number, clientY: number): Point => {
      const canvas = activeCanvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * width,
        y: ((clientY - rect.top) / rect.height) * height,
      };
    };

    const showLockedToast = () => {
      setLockedNotice(true);
      setTimeout(() => setLockedNotice(false), 1800);
    };

    const sampleCompositeColor = async (pt: Point) => {
      const temp = document.createElement('canvas');
      temp.width = width;
      temp.height = height;
      const tctx = temp.getContext('2d', { willReadFrequently: true })!;
      tctx.fillStyle = backgroundColor;
      tctx.fillRect(0, 0, width, height);

      for (const layer of layers) {
        if (!layer.visible) continue;
        tctx.save();
        tctx.globalAlpha = layer.opacity;
        if (layer.id === activeLayerId && activeCanvasRef.current) {
          tctx.drawImage(activeCanvasRef.current, 0, 0);
        } else if (currentFrame?.layers[layer.id]) {
          try {
            const img = await loadImage(currentFrame.layers[layer.id]);
            tctx.drawImage(img, 0, 0, width, height);
          } catch {
            // ignore
          }
        }
        renderVectorStrokesOnContext(
          tctx,
          currentFrame?.vectorStrokes,
          layer.id,
          linkedSwatches
        );
        tctx.restore();
      }

      const px = Math.max(0, Math.min(width - 1, Math.floor(pt.x)));
      const py = Math.max(0, Math.min(height - 1, Math.floor(pt.y)));
      const d = tctx.getImageData(px, py, 1, 1).data;
      onSampleColor(rgbToHex(d[0], d[1], d[2]));
    };

    // Hit-test vector strokes on the active layer for Post-Draw Control Point Editing
    const hitTestVectorStroke = (pt: Point): VectorStroke | null => {
      const strokes = (currentFrame?.vectorStrokes || []).filter(
        (s) => s.layerId === activeLayerId
      );
      const hitRadius = Math.max(14, 16 / zoom);
      for (let i = strokes.length - 1; i >= 0; i--) {
        const s = strokes[i];
        for (const p of s.points) {
          if (Math.hypot(p.x - pt.x, p.y - pt.y) <= hitRadius + s.size * 0.5) {
            return s;
          }
        }
      }
      return null;
    };

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
        const factor = e.deltaY < 0 ? 1.1 : 0.91;
        const nextZoom = Math.max(0.2, Math.min(4, zoom * factor));
        onChangeZoom(nextZoom);
      }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (isPlaying) return;

      // Middle click or Space held or Pan tool -> Pan viewport
      if (e.button === 1 || spaceHeldRef.current || activeTool === 'pan') {
        e.currentTarget.setPointerCapture(e.pointerId);
        isPanningRef.current = true;
        panStartRef.current = {
          x: e.clientX,
          y: e.clientY,
          origX: pan.x,
          origY: pan.y,
        };
        return;
      }

      if (e.button !== 0) return;

      const pt = clientToCanvas(e.clientX, e.clientY);

      if (activeTool === 'eyedropper') {
        sampleCompositeColor(pt);
        return;
      }

      // Guard locked or hidden layer
      if (!activeLayer || activeLayer.locked || !activeLayer.visible) {
        showLockedToast();
        return;
      }

      if (activeTool === 'text') {
        setTextPlacement({ x: pt.x, y: pt.y, value: '' });
        return;
      }

      // Fill Bucket (supports Single-Frame, Reference All-Layers, and Multi-Frame Auto-Fill!)
      if (activeTool === 'bucket') {
        onBucketFill(pt.x, pt.y);
        return;
      }

      // Select tool -> Node Edit mode (post-draw vector control points!)
      if (activeTool === 'select' && toolSettings.selectMode === 'nodes') {
        const activeStrokes = (currentFrame?.vectorStrokes || []).filter(
          (s) => s.layerId === activeLayerId
        );
        const currentSelected = activeStrokes.find((s) => s.id === selectedStrokeId);

        // First check if grabbing a control point of currently selected stroke
        if (currentSelected) {
          const grabR = Math.max(12, 14 / zoom);
          for (let idx = 0; idx < currentSelected.points.length; idx++) {
            const np = currentSelected.points[idx];
            if (Math.hypot(np.x - pt.x, np.y - pt.y) <= grabR) {
              e.currentTarget.setPointerCapture(e.pointerId);
              const copy = currentSelected.points.map((p) => ({ ...p }));
              draggingNodeRef.current = {
                strokeId: currentSelected.id,
                nodeIndex: idx,
                draftPoints: copy,
              };
              setDraftEditedStroke({ strokeId: currentSelected.id, points: copy });
              return;
            }
          }
        }

        // Otherwise hit-test any vector stroke on the active layer
        const hit = hitTestVectorStroke(pt);
        setSelectedStrokeId(hit ? hit.id : null);
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);

      // Select / Lasso tool
      if (activeTool === 'select') {
        const sel = selectionRef.current;
        if (sel) {
          const handleRadius = Math.max(14, 16 / zoom);
          const nearResize =
            Math.abs(pt.x - (sel.x + sel.width)) <= handleRadius &&
            Math.abs(pt.y - (sel.y + sel.height)) <= handleRadius;
          const insideBox =
            pt.x >= sel.x &&
            pt.x <= sel.x + sel.width &&
            pt.y >= sel.y &&
            pt.y <= sel.y + sel.height;

          if (nearResize) {
            selectionDragModeRef.current = 'resize';
            selectionDragStartRef.current = {
              px: pt.x,
              py: pt.y,
              sx: sel.x,
              sy: sel.y,
              sw: sel.width,
              sh: sel.height,
            };
            return;
          }
          if (insideBox) {
            selectionDragModeRef.current = 'move';
            selectionDragStartRef.current = {
              px: pt.x,
              py: pt.y,
              sx: sel.x,
              sy: sel.y,
              sw: sel.width,
              sh: sel.height,
            };
            return;
          }
          commitFloatingSelection();
        }

        selectionDragModeRef.current = 'lasso';
        lassoPointsRef.current = [pt];
        return;
      }

      // Shape tool
      if (activeTool === 'shape') {
        isDrawingRef.current = true;
        shapeStartRef.current = pt;
        return;
      }

      // Brush or Eraser
      isDrawingRef.current = true;
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.65;
      pointsRef.current = [{ x: pt.x, y: pt.y, pressure }];

      if (activeTool === 'eraser') {
        const ctx = activeCanvasRef.current?.getContext('2d');
        if (ctx) {
          drawStrokeOnContext(ctx, pointsRef.current, {
            color: '#000000',
            size: toolSettings.eraserSize,
            opacity: 1,
            preset: 'pen',
            isEraser: true,
            eraserHardness: toolSettings.eraserHardness,
          });
        }
      } else {
        const octx = overlayCanvasRef.current?.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, width, height);
          drawStrokeOnContext(octx, pointsRef.current, {
            color: activeColor,
            size: toolSettings.brushSize,
            opacity: toolSettings.brushOpacity,
            preset: toolSettings.brushPreset,
            hardness: toolSettings.brushHardness,
            spacing: toolSettings.brushSpacing,
            jitter: toolSettings.brushJitter,
          });
        }
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const vpRect = viewportRef.current?.getBoundingClientRect();
      if (vpRect) {
        setCursorPos({
          x: e.clientX - vpRect.left,
          y: e.clientY - vpRect.top,
          inside: true,
        });
      }

      // Dragging a 2D Light Source Gizmo directly on stage
      if (draggingLightRef.current) {
        const d = draggingLightRef.current;
        const dx = (e.clientX - d.startClientX) / zoom;
        const dy = (e.clientY - d.startClientY) / zoom;
        onMoveLight(
          d.id,
          Math.max(-200, Math.min(width + 200, Math.round(d.origX + dx))),
          Math.max(-200, Math.min(height + 200, Math.round(d.origY + dy)))
        );
        return;
      }

      // Dragging a Perspective Projection Quad Corner
      if (draggingQuadCornerRef.current !== null) {
        const pt = clientToCanvas(e.clientX, e.clientY);
        const cornerIdx = draggingQuadCornerRef.current;
        const nextCorners: [Point, Point, Point, Point] = [
          ...perspectiveProjection.corners,
        ] as [Point, Point, Point, Point];
        nextCorners[cornerIdx] = {
          x: Math.round(pt.x),
          y: Math.round(pt.y),
        };
        onUpdatePerspectiveProjection({ corners: nextCorners });
        return;
      }

      // Dragging a Perspective Grid Vanishing Point or Horizon
      if (draggingVpRef.current) {
        const pt = clientToCanvas(e.clientX, e.clientY);
        const mode = draggingVpRef.current;
        if (mode === 'vp1') {
          onUpdatePerspectiveGrid({
            vp1X: Math.max(-0.4, Math.min(1.4, Number((pt.x / width).toFixed(3)))),
            horizonY: Math.max(0.1, Math.min(0.9, Number((pt.y / height).toFixed(3)))),
          });
        } else if (mode === 'vp2') {
          onUpdatePerspectiveGrid({
            vp2X: Math.max(-0.4, Math.min(1.4, Number((pt.x / width).toFixed(3)))),
            horizonY: Math.max(0.1, Math.min(0.9, Number((pt.y / height).toFixed(3)))),
          });
        } else if (mode === 'horizon') {
          onUpdatePerspectiveGrid({
            horizonY: Math.max(0.1, Math.min(0.9, Number((pt.y / height).toFixed(3)))),
          });
        }
        return;
      }

      // Dragging a Symbol Instance directly on stage
      if (draggingSymbolRef.current) {
        const d = draggingSymbolRef.current;
        const dx = (e.clientX - d.startClientX) / zoom;
        const dy = (e.clientY - d.startClientY) / zoom;
        onMoveSymbolInstance(d.id, Math.round(d.origX + dx), Math.round(d.origY + dy));
        return;
      }

      if (isPanningRef.current && panStartRef.current) {
        onChangePan({
          x: panStartRef.current.origX + (e.clientX - panStartRef.current.x),
          y: panStartRef.current.origY + (e.clientY - panStartRef.current.y),
        });
        return;
      }

      const pt = clientToCanvas(e.clientX, e.clientY);

      // Dragging a Vector Control Point
      if (draggingNodeRef.current) {
        const drag = draggingNodeRef.current;
        const nextPoints = drag.draftPoints.map((p, idx) =>
          idx === drag.nodeIndex ? { ...p, x: pt.x, y: pt.y } : p
        );
        drag.draftPoints = nextPoints;
        setDraftEditedStroke({ strokeId: drag.strokeId, points: nextPoints });
        return;
      }

      // Selection drag/resize/lasso
      if (activeTool === 'select' && selectionDragModeRef.current !== 'none') {
        const mode = selectionDragModeRef.current;
        if (mode === 'move' && selectionRef.current && selectionDragStartRef.current) {
          const st = selectionDragStartRef.current;
          selectionRef.current.x = st.sx + (pt.x - st.px);
          selectionRef.current.y = st.sy + (pt.y - st.py);
          renderSelectionOverlay();
          return;
        }
        if (mode === 'resize' && selectionRef.current && selectionDragStartRef.current) {
          const st = selectionDragStartRef.current;
          selectionRef.current.width = Math.max(16, st.sw + (pt.x - st.px));
          selectionRef.current.height = Math.max(16, st.sh + (pt.y - st.py));
          renderSelectionOverlay();
          return;
        }
        if (mode === 'lasso') {
          lassoPointsRef.current.push(pt);
          const octx = overlayCanvasRef.current?.getContext('2d');
          if (octx && lassoPointsRef.current.length > 1) {
            octx.clearRect(0, 0, width, height);
            octx.save();
            octx.strokeStyle = '#F05438';
            octx.fillStyle = 'rgba(240, 84, 56, 0.08)';
            octx.lineWidth = Math.max(1.5, 2 / zoom);
            octx.setLineDash([6 / zoom, 4 / zoom]);
            octx.beginPath();
            octx.moveTo(lassoPointsRef.current[0].x, lassoPointsRef.current[0].y);
            for (let i = 1; i < lassoPointsRef.current.length; i++) {
              octx.lineTo(lassoPointsRef.current[i].x, lassoPointsRef.current[i].y);
            }
            octx.closePath();
            octx.fill();
            octx.stroke();
            octx.restore();
          }
          return;
        }
      }

      if (!isDrawingRef.current) return;

      if (activeTool === 'shape' && shapeStartRef.current) {
        const octx = overlayCanvasRef.current?.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, width, height);
          drawShapeOnContext(octx, shapeStartRef.current, pt, {
            shapeType: toolSettings.shapeType,
            color: activeColor,
            strokeWidth: toolSettings.shapeStrokeWidth,
            filled: toolSettings.shapeFilled,
            opacity: toolSettings.brushOpacity,
            constrain: e.shiftKey,
          });
        }
        return;
      }

      const prev = pointsRef.current[pointsRef.current.length - 1];
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.65;
      const smoothFactor =
        activeTool === 'brush' ? toolSettings.brushSmoothing * 0.72 : 0.15;

      const nextPoint: Point = prev
        ? {
            x: prev.x * smoothFactor + pt.x * (1 - smoothFactor),
            y: prev.y * smoothFactor + pt.y * (1 - smoothFactor),
            pressure,
          }
        : { x: pt.x, y: pt.y, pressure };

      if (prev && Math.hypot(nextPoint.x - prev.x, nextPoint.y - prev.y) < 1.2) {
        return;
      }

      pointsRef.current.push(nextPoint);

      if (activeTool === 'eraser') {
        const ctx = activeCanvasRef.current?.getContext('2d');
        if (ctx) {
          const tail = pointsRef.current.slice(-3);
          drawStrokeOnContext(ctx, tail, {
            color: '#000000',
            size: toolSettings.eraserSize,
            opacity: 1,
            preset: 'pen',
            isEraser: true,
            eraserHardness: toolSettings.eraserHardness,
          });
        }
      } else {
        const octx = overlayCanvasRef.current?.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, width, height);
          drawStrokeOnContext(octx, pointsRef.current, {
            color: activeColor,
            size: toolSettings.brushSize,
            opacity: toolSettings.brushOpacity,
            preset: toolSettings.brushPreset,
            hardness: toolSettings.brushHardness,
            spacing: toolSettings.brushSpacing,
            jitter: toolSettings.brushJitter,
          });

          // If a Seamless Texture Brush is active, mask the live stroke with the tiled texture!
          if (activeTexture) {
            const texImg = getCachedTextureImage(activeTexture.dataUrl);
            if (texImg) {
              const pat = createScaledTexturePattern(
                octx,
                texImg,
                toolSettings.textureScale
              );
              if (pat) {
                octx.save();
                octx.globalCompositeOperation = 'source-in';
                octx.fillStyle = pat;
                octx.fillRect(0, 0, width, height);
                octx.restore();
              }
            }
          }
        }
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (draggingLightRef.current) {
        draggingLightRef.current = null;
        return;
      }
      if (draggingQuadCornerRef.current !== null) {
        draggingQuadCornerRef.current = null;
        return;
      }
      if (draggingVpRef.current) {
        draggingVpRef.current = null;
        return;
      }
      if (draggingSymbolRef.current) {
        draggingSymbolRef.current = null;
        return;
      }

      if (isPanningRef.current) {
        isPanningRef.current = false;
        panStartRef.current = null;
        return;
      }

      // Finish Vector Node drag
      if (draggingNodeRef.current) {
        const { strokeId, draftPoints } = draggingNodeRef.current;
        draggingNodeRef.current = null;
        setDraftEditedStroke(null);
        onUpdateVectorStroke(strokeId, draftPoints);
        return;
      }

      // Finish Selection Lasso or Drag
      if (activeTool === 'select' && selectionDragModeRef.current !== 'none') {
        const mode = selectionDragModeRef.current;
        selectionDragModeRef.current = 'none';
        selectionDragStartRef.current = null;

        if (mode === 'lasso') {
          const pts = lassoPointsRef.current;
          lassoPointsRef.current = [];
          const octx = overlayCanvasRef.current?.getContext('2d');
          octx?.clearRect(0, 0, width, height);

          if (pts.length < 4 || !activeCanvasRef.current) return;

          let minX = width,
            minY = height,
            maxX = 0,
            maxY = 0;
          for (const p of pts) {
            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x);
            maxY = Math.max(maxY, p.y);
          }
          const bx = Math.max(0, Math.floor(minX));
          const by = Math.max(0, Math.floor(minY));
          const bw = Math.min(width - bx, Math.ceil(maxX - bx));
          const bh = Math.min(height - by, Math.ceil(maxY - by));
          if (bw < 6 || bh < 6) return;

          const cutCanvas = document.createElement('canvas');
          cutCanvas.width = bw;
          cutCanvas.height = bh;
          const cctx = cutCanvas.getContext('2d')!;
          cctx.save();
          cctx.beginPath();
          cctx.moveTo(pts[0].x - bx, pts[0].y - by);
          for (let i = 1; i < pts.length; i++) {
            cctx.lineTo(pts[i].x - bx, pts[i].y - by);
          }
          cctx.closePath();
          cctx.clip();
          cctx.drawImage(activeCanvasRef.current, -bx, -by);
          cctx.restore();

          const checkData = cctx.getImageData(0, 0, bw, bh).data;
          let hasPixels = false;
          for (let i = 3; i < checkData.length; i += 4) {
            if (checkData[i] > 5) {
              hasPixels = true;
              break;
            }
          }
          if (!hasPixels) return;

          const actx = activeCanvasRef.current.getContext('2d')!;
          actx.save();
          actx.globalCompositeOperation = 'destination-out';
          actx.beginPath();
          actx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            actx.lineTo(pts[i].x, pts[i].y);
          }
          actx.closePath();
          actx.fill();
          actx.restore();

          selectionRef.current = {
            canvas: cutCanvas,
            x: bx,
            y: by,
            width: bw,
            height: bh,
          };
          onSelectionStateChange(true);
          renderSelectionOverlay();
        }
        return;
      }

      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;

      const activeCanvas = activeCanvasRef.current;
      const overlayCanvas = overlayCanvasRef.current;
      if (!activeCanvas || !overlayCanvas) return;

      if (activeTool === 'shape' && shapeStartRef.current) {
        const endPt = clientToCanvas(e.clientX, e.clientY);
        const actx = activeCanvas.getContext('2d')!;
        drawShapeOnContext(actx, shapeStartRef.current, endPt, {
          shapeType: toolSettings.shapeType,
          color: activeColor,
          strokeWidth: toolSettings.shapeStrokeWidth,
          filled: toolSettings.shapeFilled,
          opacity: toolSettings.brushOpacity,
          constrain: e.shiftKey,
        });
        overlayCanvas.getContext('2d')?.clearRect(0, 0, width, height);
        shapeStartRef.current = null;
        onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
        return;
      }

      if (activeTool === 'brush') {
        const captured = [...pointsRef.current];
        const octx = overlayCanvas.getContext('2d');
        pointsRef.current = [];

        // If Seamless Texture Brush is active, stamp textured stroke onto raster layer
        if (activeTexture && captured.length > 0) {
          const actx = activeCanvas.getContext('2d')!;
          if (octx) {
            // Re-ensure texture mask on overlay then composite onto activeCanvas
            const texImg = getCachedTextureImage(activeTexture.dataUrl);
            if (texImg) {
              octx.clearRect(0, 0, width, height);
              drawStrokeOnContext(octx, captured, {
                color: '#FFFFFF',
                size: toolSettings.brushSize,
                opacity: toolSettings.brushOpacity,
                preset: toolSettings.brushPreset,
                hardness: toolSettings.brushHardness,
                spacing: toolSettings.brushSpacing,
                jitter: toolSettings.brushJitter,
              });
              const pat = createScaledTexturePattern(
                octx,
                texImg,
                toolSettings.textureScale
              );
              if (pat) {
                octx.save();
                octx.globalCompositeOperation = 'source-in';
                octx.fillStyle = pat;
                octx.fillRect(0, 0, width, height);
                octx.restore();
              }
              actx.drawImage(overlayCanvas, 0, 0);
              octx.clearRect(0, 0, width, height);
              onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
              return;
            }
          }
        }

        octx?.clearRect(0, 0, width, height);

        if (toolSettings.vectorStrokeMode && captured.length > 0) {
          // Commit as editable VectorStroke linked to active Linked Swatch
          const simplified = simplifyPointsForNodes(captured, 3.0);
          const stroke: VectorStroke = {
            id: makeId('vec'),
            layerId: activeLayerId,
            preset: toolSettings.brushPreset,
            size: toolSettings.brushSize,
            opacity: toolSettings.brushOpacity,
            hardness: toolSettings.brushHardness,
            spacing: toolSettings.brushSpacing,
            jitter: toolSettings.brushJitter,
            swatchId: activeSwatchId,
            color: activeColor,
            points: simplified,
          };
          onAddVectorStroke(stroke);
        } else {
          // Commit as raster pixels
          const actx = activeCanvas.getContext('2d')!;
          drawStrokeOnContext(actx, captured, {
            color: activeColor,
            size: toolSettings.brushSize,
            opacity: toolSettings.brushOpacity,
            preset: toolSettings.brushPreset,
            hardness: toolSettings.brushHardness,
            spacing: toolSettings.brushSpacing,
            jitter: toolSettings.brushJitter,
          });
          onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
        }
        return;
      }

      if (activeTool === 'eraser') {
        pointsRef.current = [];
        onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
      }
    };

    const commitTextStamp = () => {
      if (!textPlacement) return;
      const text = textPlacement.value.trim();
      const activeCanvas = activeCanvasRef.current;
      if (text && activeCanvas) {
        const ctx = activeCanvas.getContext('2d')!;
        ctx.save();
        ctx.fillStyle = activeColor;
        ctx.globalAlpha = toolSettings.brushOpacity;
        ctx.font = `${toolSettings.textBold ? '700' : '500'} ${toolSettings.textSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(text, textPlacement.x, textPlacement.y);
        ctx.restore();
        onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
      }
      setTextPlacement(null);
    };

    const showBrushCursor =
      cursorPos.inside &&
      !isPlaying &&
      !spacePressed &&
      (activeTool === 'brush' || activeTool === 'eraser');

    const brushCursorDiameter =
      (activeTool === 'eraser' ? toolSettings.eraserSize : toolSettings.brushSize) * zoom;

    const stageCursorClass =
      spacePressed || activeTool === 'pan'
        ? 'cursor-grab active:cursor-grabbing'
        : showBrushCursor
          ? 'cursor-none'
          : activeTool === 'eyedropper' || activeTool === 'bucket' || activeTool === 'shape'
            ? 'cursor-crosshair'
            : activeTool === 'text'
              ? 'cursor-text'
              : 'cursor-default';

    // Selected vector stroke for control point overlay
    const selectedVectorStroke =
      !isPlaying && activeTool === 'select' && toolSettings.selectMode === 'nodes'
        ? (currentFrame?.vectorStrokes || []).find(
            (s) => s.id === selectedStrokeId && s.layerId === activeLayerId
          )
        : undefined;

    const activeNodePoints =
      draftEditedStroke && selectedVectorStroke?.id === draftEditedStroke.strokeId
        ? draftEditedStroke.points
        : selectedVectorStroke?.points;

    return (
      <main
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setCursorPos((prev) => ({ ...prev, inside: false }))}
        className={`relative flex-1 bg-[#141518] overflow-hidden flex items-center justify-center touch-none ${stageCursorClass}`}
      >
        {/* Subtle studio drafting mat dot grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage: 'radial-gradient(#4A5060 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        {/* Transformable Paper Sheet Container */}
        <div
          style={{
            width,
            height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            backgroundColor,
          }}
          className="relative shrink-0 shadow-[0_24px_64px_rgba(0,0,0,0.65)] ring-1 ring-white/10 overflow-hidden"
        >
          {/* Scene Viewport Container (Per-Layer 2.5D Multiplane Camera + Parallax + DOF Blur) */}
          <div className="relative w-full h-full">
            {/* Onion Skin Canvas (at active layer's multiplane transform) */}
            {(() => {
              const activeMp = evaluateLayerMultiplane(
                camera,
                evaluatedCamera,
                activeLayer?.zDepth ?? 0
              );
              const onionCamStyle: React.CSSProperties = applyCameraPreview
                ? {
                    transform: `scale(${activeMp.camZoom}) rotate(${-activeMp.camRotation}deg) translate(${-activeMp.camX}px, ${-activeMp.camY}px)`,
                    transformOrigin: 'center center',
                  }
                : {};
              return (
                <canvas
                  ref={onionCanvasRef}
                  width={width}
                  height={height}
                  style={onionCamStyle}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                />
              );
            })()}

            {/* Multi-Layer Stack with 2.5D Multiplane Parallax, DOF Blur, Keyframe Tweening & Vector Strokes */}
            {layers.map((layer, idx) => {
              if (!layer.visible) return null;
              const isActive = layer.id === activeLayerId;
              const tf = evaluateLayerTransform(
                layer.keyframes,
                layer.opacity,
                timelineFrame
              );
              const mp = evaluateLayerMultiplane(
                camera,
                evaluatedCamera,
                layer.zDepth ?? 0
              );

              const camPart = applyCameraPreview
                ? `scale(${mp.camZoom}) rotate(${-mp.camRotation}deg) translate(${-mp.camX}px, ${-mp.camY}px) `
                : '';
              const layerPart =
                tf.x !== 0 || tf.y !== 0 || tf.scale !== 1 || tf.rotation !== 0
                  ? `translate(${tf.x}px, ${tf.y}px) rotate(${tf.rotation}deg) scale(${tf.scale})`
                  : '';
              const combinedTransform = (camPart + layerPart).trim() || undefined;

              const layerTransformStyle: React.CSSProperties = {
                opacity: Math.max(0, Math.min(1, tf.opacity)),
                transform: combinedTransform,
                transformOrigin: 'center center',
                filter: mp.blurPx > 0.1 ? `blur(${mp.blurPx}px)` : undefined,
                imageRendering: layer.pixelEffect ? 'pixelated' : 'auto',
              };

              if (isActive) {
                return (
                  <div
                    key={layer.id}
                    style={layerTransformStyle}
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  >
                    <canvas
                      ref={activeCanvasRef}
                      width={width}
                      height={height}
                      className="pointer-events-none absolute inset-0 w-full h-full"
                    />
                    <canvas
                      ref={(el) => {
                        vectorCanvasRefs.current[layer.id] = el;
                      }}
                      width={width}
                      height={height}
                      className="pointer-events-none absolute inset-0 w-full h-full"
                    />
                    <canvas
                      ref={overlayCanvasRef}
                      width={width}
                      height={height}
                      className="pointer-events-none absolute inset-0 w-full h-full"
                    />
                  </div>
                );
              }

              const dataUrl = currentFrame?.layers[layer.id];
              return (
                <div
                  key={`${layer.id}-${idx}`}
                  style={layerTransformStyle}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  {dataUrl && (
                    <img
                      src={dataUrl}
                      alt={layer.name}
                      draggable={false}
                      className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    />
                  )}
                  <canvas
                    ref={(el) => {
                      vectorCanvasRefs.current[layer.id] = el;
                    }}
                    width={width}
                    height={height}
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  />
                </div>
              );
            })}

            {/* Reusable Nested Symbol Instances (Midground Z=0) */}
            {(() => {
              const midMp = evaluateLayerMultiplane(camera, evaluatedCamera, 0);
              return (
                <div
                  style={{
                    transform: applyCameraPreview
                      ? `scale(${midMp.camZoom}) rotate(${-midMp.camRotation}deg) translate(${-midMp.camX}px, ${-midMp.camY}px)`
                      : undefined,
                    transformOrigin: 'center center',
                    filter: midMp.blurPx > 0.1 ? `blur(${midMp.blurPx}px)` : undefined,
                  }}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  {symbolInstances.map((inst) => {
                    if (!inst.visible || timelineFrame < inst.startFrame) return null;
                    const sym = symbols.find((s) => s.id === inst.symbolId);
                    if (!sym || sym.frames.length === 0) return null;
                    const localIdx = evaluateSymbolFrameIndex(inst, sym, timelineFrame);
                    const symFrame = sym.frames[localIdx];
                    if (!symFrame?.imageDataUrl) return null;
                    const isSelected = inst.id === selectedSymbolInstanceId && !isPlaying;

                    return (
                      <div
                        key={inst.id}
                        onPointerDown={(e) => {
                          if (isPlaying || activeTool !== 'select') return;
                          e.stopPropagation();
                          onSelectSymbolInstance(inst.id);
                          draggingSymbolRef.current = {
                            id: inst.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: inst.x,
                            origY: inst.y,
                          };
                        }}
                        style={{
                          width: sym.width,
                          height: sym.height,
                          left: width / 2 - sym.width / 2 + inst.x,
                          top: height / 2 - sym.height / 2 + inst.y,
                          opacity: inst.opacity,
                          transform: `rotate(${inst.rotation}deg) scale(${inst.scale})`,
                          transformOrigin: 'center center',
                        }}
                        className={`absolute ${
                          activeTool === 'select' && !isPlaying
                            ? 'cursor-move pointer-events-auto'
                            : 'pointer-events-none'
                        } ${
                          isSelected
                            ? 'ring-2 ring-[#3A86FF] ring-dashed'
                            : ''
                        }`}
                      >
                        <img
                          src={symFrame.imageDataUrl}
                          alt={inst.name}
                          draggable={false}
                          className="w-full h-full object-contain pointer-events-none"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Dynamic 2D Lighting & Auto-Shading Live Canvas Overlay */}
            <canvas
              ref={lightingCanvasRef}
              width={width}
              height={height}
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
            />

            {/* Environment & Atmosphere Generators Live Canvas Overlay (Fog, Dust, Rain, God Rays) */}
            <canvas
              ref={atmosphereCanvasRef}
              width={width}
              height={height}
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
            />

            {/* Perspective-Aware Texture Projection Live Preview Canvas */}
            <canvas
              ref={projectionCanvasRef}
              width={width}
              height={height}
              className="pointer-events-none absolute inset-0 w-full h-full z-15"
            />

            {/* Interactive 4-Corner Perspective Projection Handles */}
            {perspectiveProjection.active && !isPlaying && (
              <>
                <svg
                  width={width}
                  height={height}
                  viewBox={`0 0 ${width} ${height}`}
                  className="pointer-events-none absolute inset-0 w-full h-full z-20"
                >
                  <polygon
                    fill="none"
                    stroke="#F05438"
                    strokeWidth={Math.max(1.8, 2 / zoom)}
                    strokeDasharray={`${8 / zoom} ${4 / zoom}`}
                    points={perspectiveProjection.corners
                      .map((c) => `${c.x},${c.y}`)
                      .join(' ')}
                  />
                </svg>
                {perspectiveProjection.corners.map((corner, idx) => (
                  <div
                    key={idx}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      draggingQuadCornerRef.current = idx;
                    }}
                    title="Drag corner to warp texture in perspective"
                    style={{
                      left: corner.x,
                      top: corner.y,
                      width: Math.max(16, 18 / zoom),
                      height: Math.max(16, 18 / zoom),
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F05438] border-2 border-white shadow-lg cursor-grab active:cursor-grabbing z-30 pointer-events-auto flex items-center justify-center text-[9px] font-mono font-bold text-white"
                  >
                    {idx + 1}
                  </div>
                ))}
                {/* Floating Stamp / Cancel Bar anchored near quad center */}
                {(() => {
                  const avgX =
                    perspectiveProjection.corners.reduce((a, c) => a + c.x, 0) / 4;
                  const maxY = Math.max(
                    ...perspectiveProjection.corners.map((c) => c.y)
                  );
                  return (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      style={{
                        left: Math.max(120, Math.min(width - 120, avgX)),
                        top: Math.min(height - 38, maxY + 26),
                        transform: `translate(-50%, 0) scale(${Math.max(0.75, Math.min(1.4, 1 / zoom))})`,
                        transformOrigin: 'top center',
                      }}
                      className="absolute flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1B1D22]/95 border border-[#3A3E4A] shadow-2xl z-30 pointer-events-auto"
                    >
                      <button
                        onClick={onStampPerspectiveProjection}
                        className="px-2.5 py-1 rounded bg-[#F05438] hover:bg-[#E0462A] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Stamp Texture
                      </button>
                      <button
                        onClick={() =>
                          onUpdatePerspectiveProjection({ active: false })
                        }
                        className="px-2 py-1 rounded bg-[#262932] hover:bg-[#323642] text-[#C5CBD6] text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  );
                })()}
              </>
            )}

            {/* Draggable 2D Light Source Gizmos */}
            {lighting?.enabled && !isPlaying && (
              <>
                {lighting.lights.map((light) => {
                  if (!light.enabled) return null;
                  const ev = evaluateLightAtFrame(light, timelineFrame);
                  const isSel = light.id === selectedLightId;
                  const rad = (ev.angle * Math.PI) / 180;
                  const arrowLen = Math.max(36, 48 / zoom);

                  return (
                    <div
                      key={light.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectLight(light.id);
                        draggingLightRef.current = {
                          id: light.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: ev.x,
                          origY: ev.y,
                        };
                      }}
                      title={`${light.name} (${light.type}) — Drag to reposition light`}
                      style={{
                        left: ev.x,
                        top: ev.y,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-auto cursor-grab active:cursor-grabbing"
                    >
                      {/* Light Direction Arrow for Sun & Spotlight */}
                      {(light.type === 'directional' || light.type === 'spot') && (
                        <svg
                          width={arrowLen * 2.4}
                          height={arrowLen * 2.4}
                          viewBox={`${-arrowLen * 1.2} ${-arrowLen * 1.2} ${arrowLen * 2.4} ${arrowLen * 2.4}`}
                          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
                        >
                          <line
                            x1={0}
                            y1={0}
                            x2={Math.cos(rad) * arrowLen}
                            y2={Math.sin(rad) * arrowLen}
                            stroke={ev.color}
                            strokeWidth={Math.max(2, 2.2 / zoom)}
                            strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                          />
                          <circle
                            cx={Math.cos(rad) * arrowLen}
                            cy={Math.sin(rad) * arrowLen}
                            r={Math.max(3.5, 4 / zoom)}
                            fill={ev.color}
                          />
                        </svg>
                      )}
                      {/* Light Bulb / Source Core */}
                      <div
                        style={{
                          width: Math.max(22, 26 / zoom),
                          height: Math.max(22, 26 / zoom),
                          backgroundColor: ev.color,
                          boxShadow: isSel
                            ? `0 0 0 3px #FFFFFF, 0 0 22px ${ev.color}`
                            : `0 0 0 2px rgba(20,21,24,0.85), 0 0 14px ${ev.color}`,
                        }}
                        className="rounded-full flex items-center justify-center text-[10px] font-bold text-[#141518]"
                      >
                        {light.type === 'directional'
                          ? '☀'
                          : light.type === 'spot'
                            ? '◈'
                            : '●'}
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {/* Vector Control Points Overlay (Post-Draw Node Editing) */}
            {selectedVectorStroke && activeNodePoints && (
              <svg
                width={width}
                height={height}
                viewBox={`0 0 ${width} ${height}`}
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
              >
                <polyline
                  fill="none"
                  stroke="#3A86FF"
                  strokeWidth={Math.max(1.5, 1.8 / zoom)}
                  strokeDasharray={`${5 / zoom} ${4 / zoom}`}
                  points={activeNodePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                />
                {activeNodePoints.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r={Math.max(4.5, 6 / zoom)}
                    fill="#FFFFFF"
                    stroke={resolveStrokeColor(selectedVectorStroke, linkedSwatches)}
                    strokeWidth={Math.max(2, 2.2 / zoom)}
                  />
                ))}
              </svg>
            )}

            {/* Hidden Active Canvas fallback if active layer is hidden */}
            {activeLayerIndex !== -1 && !activeLayer?.visible && (
              <>
                <canvas
                  ref={activeCanvasRef}
                  width={width}
                  height={height}
                  className="hidden"
                />
                <canvas
                  ref={overlayCanvasRef}
                  width={width}
                  height={height}
                  className="hidden"
                />
              </>
            )}

            {/* Inline Text Tool Input */}
            {textPlacement && (
              <input
                autoFocus
                value={textPlacement.value}
                onChange={(e) =>
                  setTextPlacement({ ...textPlacement, value: e.target.value })
                }
                onBlur={commitTextStamp}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTextStamp();
                  if (e.key === 'Escape') setTextPlacement(null);
                }}
                placeholder="Type text..."
                style={{
                  left: textPlacement.x,
                  top: textPlacement.y,
                  color: activeColor,
                  fontSize: `${toolSettings.textSize}px`,
                  fontWeight: toolSettings.textBold ? 700 : 500,
                  lineHeight: 1.1,
                }}
                className="absolute bg-transparent border border-dashed border-[#F05438] px-1 outline-none min-w-[120px] z-30"
              />
            )}
          </div>

          {/* Camera Layer Active Frame Indicator */}
          {applyCameraPreview && !isPlaying && (
            <div className="pointer-events-none absolute inset-0 border-2 border-[#3A86FF]/75 z-20">
              <div className="absolute top-2.5 left-3 px-2 py-0.5 rounded bg-[#141518]/85 text-[11px] font-mono text-[#7FB3FF] tabular-nums">
                2.5D Camera · {Math.round(evaluatedCamera.zoom * 100)}% · X:{Math.round(evaluatedCamera.x)} Y:{Math.round(evaluatedCamera.y)}
                {(camera?.dofStrength ?? 0) > 0 && ` · DOF:${camera?.dofStrength}px`}
              </div>
            </div>
          )}

          {/* Optional Canvas Grid & Interactive Perspective Grid Overlay */}
          {gridStyle !== 'none' && !isPlaying && (
            <>
              <svg
                width={width}
                height={height}
                viewBox={`0 0 ${width} ${height}`}
                className="pointer-events-none absolute inset-0 w-full h-full z-15"
              >
                {gridStyle === 'square' && (
                  <>
                    <defs>
                      <pattern
                        id="flipdesk-sq-grid"
                        width="64"
                        height="64"
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d="M 64 0 L 0 0 0 64"
                          fill="none"
                          stroke="rgba(100,116,139,0.22)"
                          strokeWidth="1"
                        />
                      </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill="url(#flipdesk-sq-grid)" />
                  </>
                )}

                {gridStyle === 'rule-of-thirds' && (
                  <g stroke="rgba(240,84,56,0.35)" strokeWidth="1.5">
                    <line x1={width / 3} y1={0} x2={width / 3} y2={height} />
                    <line x1={(width * 2) / 3} y1={0} x2={(width * 2) / 3} y2={height} />
                    <line x1={0} y1={height / 3} x2={width} y2={height / 3} />
                    <line x1={0} y1={(height * 2) / 3} x2={width} y2={(height * 2) / 3} />
                  </g>
                )}

                {gridStyle === 'animation-field' && (
                  <g stroke="rgba(42,111,219,0.3)" strokeWidth="1.25" fill="none">
                    <line x1={width / 2} y1={0} x2={width / 2} y2={height} />
                    <line x1={0} y1={height / 2} x2={width} y2={height / 2} />
                    <rect
                      x={width * 0.05}
                      y={height * 0.05}
                      width={width * 0.9}
                      height={height * 0.9}
                      strokeDasharray="8 6"
                    />
                    <rect
                      x={width * 0.1}
                      y={height * 0.1}
                      width={width * 0.8}
                      height={height * 0.8}
                    />
                  </g>
                )}

                {(gridStyle === 'perspective-1pt' || gridStyle === 'perspective-2pt') && (() => {
                  const hy = perspectiveGrid.horizonY * height;
                  const vp1x =
                    gridStyle === 'perspective-1pt'
                      ? perspectiveGrid.vp1X * width
                      : perspectiveGrid.vp1X * width;
                  const vp2x = perspectiveGrid.vp2X * width;
                  const rayCount = 16;
                  const maxR = Math.hypot(width, height) * 1.6;
                  return (
                    <g>
                      {/* Horizon Line */}
                      <line
                        x1={0}
                        y1={hy}
                        x2={width}
                        y2={hy}
                        stroke="rgba(58, 134, 255, 0.72)"
                        strokeWidth={Math.max(1.5, 1.8 / zoom)}
                        strokeDasharray="8 5"
                      />
                      {/* Rays from VP1 */}
                      {Array.from({ length: rayCount }).map((_, i) => {
                        const ang = (i / rayCount) * Math.PI * 2;
                        return (
                          <line
                            key={`vp1-${i}`}
                            x1={vp1x}
                            y1={hy}
                            x2={vp1x + Math.cos(ang) * maxR}
                            y2={hy + Math.sin(ang) * maxR}
                            stroke="rgba(58, 134, 255, 0.28)"
                            strokeWidth={1}
                          />
                        );
                      })}
                      {/* Rays from VP2 in 2-Point Perspective */}
                      {gridStyle === 'perspective-2pt' &&
                        Array.from({ length: rayCount }).map((_, i) => {
                          const ang = (i / rayCount) * Math.PI * 2;
                          return (
                            <line
                              key={`vp2-${i}`}
                              x1={vp2x}
                              y1={hy}
                              x2={vp2x + Math.cos(ang) * maxR}
                              y2={hy + Math.sin(ang) * maxR}
                              stroke="rgba(240, 84, 56, 0.28)"
                              strokeWidth={1}
                            />
                          );
                        })}
                    </g>
                  );
                })()}
              </svg>

              {/* Draggable Vanishing Point Handles */}
              {(gridStyle === 'perspective-1pt' || gridStyle === 'perspective-2pt') && (
                <>
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      draggingVpRef.current = 'vp1';
                    }}
                    title="Drag Vanishing Point 1 (also moves horizon)"
                    style={{
                      left: perspectiveGrid.vp1X * width,
                      top: perspectiveGrid.horizonY * height,
                      width: Math.max(16, 18 / zoom),
                      height: Math.max(16, 18 / zoom),
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#3A86FF] border-2 border-white shadow-lg cursor-grab active:cursor-grabbing z-25 pointer-events-auto flex items-center justify-center text-[8px] font-mono font-bold text-white"
                  >
                    VP1
                  </div>
                  {gridStyle === 'perspective-2pt' && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        draggingVpRef.current = 'vp2';
                      }}
                      title="Drag Vanishing Point 2 (also moves horizon)"
                      style={{
                        left: perspectiveGrid.vp2X * width,
                        top: perspectiveGrid.horizonY * height,
                        width: Math.max(16, 18 / zoom),
                        height: Math.max(16, 18 / zoom),
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F05438] border-2 border-white shadow-lg cursor-grab active:cursor-grabbing z-25 pointer-events-auto flex items-center justify-center text-[8px] font-mono font-bold text-white"
                    >
                      VP2
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* Custom Live Brush / Eraser Ring Cursor */}
        {showBrushCursor && (
          <div
            className="pointer-events-none absolute rounded-full border border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.75)] -translate-x-1/2 -translate-y-1/2 z-40"
            style={{
              left: cursorPos.x,
              top: cursorPos.y,
              width: Math.max(6, brushCursorDiameter),
              height: Math.max(6, brushCursorDiameter),
            }}
          />
        )}

        {/* Subtle Locked / Hidden Layer Toast */}
        {lockedNotice && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-md bg-[#1B1D22] border border-[#3A3E4A] text-xs font-medium text-[#EEF0F4] shadow-xl z-40">
            Active layer is locked or hidden — unlock or show it in Layers to draw.
          </div>
        )}
      </main>
    );
  }
);

CanvasStage.displayName = 'CanvasStage';
