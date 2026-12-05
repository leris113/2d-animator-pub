import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  useImperativeHandle,
  forwardRef,
} from 'react';
import {
  ActiveAdjustmentSession,
  AdjustmentParams,
  AnimationFrame,
  AtmosphereEffect,
  CameraTrack,
  DEFAULT_EYE_COMFORT,
  EyeComfortSettings,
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
  EYE_COMFORT_BACKDROPS,
  getBackdropTextureDataUrl,
} from '../utils/backdropTextures';
import { applyBlurBrushDab } from '../utils/blurBrushEngine';
import {
  drawLayerImageCentered,
  drawShapeOnContext,
  drawStrokeOnContext,
  loadImage,
  makeId,
  renderTintedFrameToContext,
  renderVectorStrokesOnContext,
  resolveLayerImageUrl,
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
import {
  applyLiquifyDab,
  renderAdjustmentToCanvas,
} from '../utils/adjustmentsEngine';
import { AdjustmentsBar } from './AdjustmentsBar';

/**
 * Renders an inactive layer's raster PNG, preserving natural dimensions for
 * overscan artwork (so extended off-stage drawings extend outside the camera frame).
 */
const StageLayerImage: React.FC<{
  src: string;
  alt: string;
  stageWidth: number;
  stageHeight: number;
}> = ({ src, alt, stageWidth, stageHeight }) => {
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const isOverscan =
    nat !== null && (nat.w > stageWidth + 2 || nat.h > stageHeight + 2);
  const style: React.CSSProperties = isOverscan
    ? {
        left: (stageWidth - nat.w) / 2,
        top: (stageHeight - nat.h) / 2,
        width: nat.w,
        height: nat.h,
      }
    : { left: 0, top: 0, width: stageWidth, height: stageHeight };

  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      onLoad={(e) => {
        const img = e.currentTarget;
        setNat({ w: img.naturalWidth, h: img.naturalHeight });
      }}
      style={style}
      className="pointer-events-none absolute max-w-none"
    />
  );
};

export interface CanvasStageHandle {
  performSelectionAction: (
    action: 'flipH' | 'flipV' | 'rotate90' | 'duplicate' | 'delete' | 'commit'
  ) => void;
  commitPendingOverlays: () => void;
  applyActiveAdjustment: () => void;
  cancelActiveAdjustment: () => void;
  resetActiveAdjustment: () => void;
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
  eyeComfort?: EyeComfortSettings;
  overscanEnabled?: boolean;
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
  onCommitRasterAndClearVectors: (layerId: string, dataUrl: string) => void;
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
  activeAdjustment?: ActiveAdjustmentSession | null;
  onUpdateAdjustmentParams?: (patch: Partial<AdjustmentParams>) => void;
  onResetAdjustment?: () => void;
  onCancelAdjustment?: () => void;
  onApplyAdjustment?: () => void;
}

export const CanvasStage = forwardRef<CanvasStageHandle, CanvasStageProps>(
  (
    {
      width,
      height,
      fps,
      backgroundColor,
      eyeComfort = DEFAULT_EYE_COMFORT,
      overscanEnabled = false,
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
      onCommitRasterAndClearVectors,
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
      activeAdjustment = null,
      onUpdateAdjustmentParams,
      onResetAdjustment,
      onCancelAdjustment,
      onApplyAdjustment,
    },
    ref
  ) => {
    const viewportRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const activeCanvasRef = useRef<HTMLCanvasElement>(null);
    const vectorCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
    const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
    const onionCanvasRef = useRef<HTMLCanvasElement>(null);
    const lightingCanvasRef = useRef<HTMLCanvasElement>(null);
    const atmosphereCanvasRef = useRef<HTMLCanvasElement>(null);
    const projectionCanvasRef = useRef<HTMLCanvasElement>(null);

    // Overscan extended buffer geometry (stage camera frame sits at [padX..padX+width, padY..padY+height])
    const padX = overscanEnabled ? Math.round(width * 0.5) : 0;
    const padY = overscanEnabled ? Math.round(height * 0.5) : 0;
    const bufW = width + padX * 2;
    const bufH = height + padY * 2;

    // Drawing refs (kept in refs to avoid React re-renders during 120Hz strokes)
    const isDrawingRef = useRef(false);
    const pointsRef = useRef<Point[]>([]);
    const flattenedVectorsRef = useRef(false);
    const lastBlurPtRef = useRef<Point | null>(null);
    const shapeStartRef = useRef<Point | null>(null);
    const isPanningRef = useRef(false);
    const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
    const spaceHeldRef = useRef(false);

    // Live Layer Adjustment snapshots (preserves untouched raster + vector state until Apply)
    const adjCombinedBaseRef = useRef<HTMLCanvasElement | null>(null);
    const adjRawRasterRef = useRef<HTMLCanvasElement | null>(null);
    const adjHadVectorsRef = useRef(false);
    const adjSessionKeyRef = useRef<string | null>(null);
    const lastLiquifyPtRef = useRef<Point | null>(null);
    const isLiquifyingRef = useRef(false);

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
    const textInputRef = useRef<HTMLInputElement>(null);
    const [lockedNotice, setLockedNotice] = useState(false);

    useEffect(() => {
      if (textPlacement) {
        const raf = requestAnimationFrame(() => {
          textInputRef.current?.focus();
        });
        return () => cancelAnimationFrame(raf);
      }
    }, [textPlacement?.x, textPlacement?.y]);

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

          const dataUrl = resolveLayerImageUrl(currentFrame, layer, frames[0]);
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
              drawLayerImageCentered(lbCtx, img, width, height, false);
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
        vctx.clearRect(0, 0, bufW, bufH);

        const strokes = currentFrame?.vectorStrokes;
        if (!strokes || strokes.length === 0) continue;

        const effectiveStrokes = draftEditedStroke
          ? strokes.map((s) =>
              s.id === draftEditedStroke.strokeId
                ? { ...s, points: draftEditedStroke.points }
                : s
            )
          : strokes;

        vctx.save();
        vctx.translate(padX, padY);
        renderVectorStrokesOnContext(vctx, effectiveStrokes, layer.id, linkedSwatches);
        vctx.restore();
      }
    }, [
      layers,
      currentFrame?.id,
      currentFrame?.vectorStrokes,
      linkedSwatches,
      draftEditedStroke,
      bufW,
      bufH,
      padX,
      padY,
    ]);

    // Redraw overlay canvas for active floating selection
    const renderSelectionOverlay = useCallback(() => {
      const overlay = overlayCanvasRef.current;
      if (!overlay) return;
      const octx = overlay.getContext('2d');
      if (!octx) return;
      octx.clearRect(0, 0, bufW, bufH);

      const sel = selectionRef.current;
      if (!sel) return;

      octx.save();
      octx.translate(padX, padY);
      octx.drawImage(sel.canvas, sel.x, sel.y, sel.width, sel.height);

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
    }, [bufW, bufH, padX, padY, zoom]);

    const commitActiveCanvasBuffer = useCallback(
      (canvas: HTMLCanvasElement) => {
        const dataUrl = canvas.toDataURL('image/png');
        if (flattenedVectorsRef.current) {
          flattenedVectorsRef.current = false;
          onCommitRasterAndClearVectors(activeLayerId, dataUrl);
        } else {
          onCommitLayerImage(activeLayerId, dataUrl);
        }
      },
      [activeLayerId, onCommitLayerImage, onCommitRasterAndClearVectors]
    );

    const commitFloatingSelection = useCallback(() => {
      const sel = selectionRef.current;
      const activeCanvas = activeCanvasRef.current;
      const overlay = overlayCanvasRef.current;
      if (!sel || !activeCanvas) return;

      const ctx = activeCanvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.translate(padX, padY);
        ctx.drawImage(sel.canvas, sel.x, sel.y, sel.width, sel.height);
        ctx.restore();
        commitActiveCanvasBuffer(activeCanvas);
      }
      selectionRef.current = null;
      onSelectionStateChange(false);
      if (overlay) {
        overlay.getContext('2d')?.clearRect(0, 0, bufW, bufH);
      }
    }, [bufH, bufW, commitActiveCanvasBuffer, onSelectionStateChange, padX, padY]);

    // Commit selection when switching tools
    useEffect(() => {
      if (activeTool !== 'select' && selectionRef.current) {
        commitFloatingSelection();
      }
    }, [activeTool, commitFloatingSelection]);

    // Sync active layer raster canvas whenever frame, layer, overscan, or raster dataUrl changes
    useEffect(() => {
      if (selectionRef.current) {
        selectionRef.current = null;
        onSelectionStateChange(false);
        overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, bufW, bufH);
      }
      flattenedVectorsRef.current = false;

      const canvas = activeCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dataUrl =
        currentFrame && activeLayer
          ? resolveLayerImageUrl(currentFrame, activeLayer, frames[0])
          : currentFrame?.layers[activeLayerId];
      let cancelled = false;

      if (!dataUrl) {
        ctx.clearRect(0, 0, bufW, bufH);
        return;
      }

      loadImage(dataUrl)
        .then((img) => {
          if (cancelled) return;
          ctx.clearRect(0, 0, bufW, bufH);
          const isImgOverscan =
            img.naturalWidth > width + 2 || img.naturalHeight > height + 2;
          const dx = isImgOverscan ? (bufW - img.naturalWidth) / 2 : padX;
          const dy = isImgOverscan ? (bufH - img.naturalHeight) / 2 : padY;
          const dw = isImgOverscan ? img.naturalWidth : width;
          const dh = isImgOverscan ? img.naturalHeight : height;
          ctx.drawImage(img, dx, dy, dw, dh);
        })
        .catch(() => {
          if (!cancelled) ctx.clearRect(0, 0, bufW, bufH);
        });

      return () => {
        cancelled = true;
      };
    }, [
      currentFrame?.id,
      currentFrame?.layers[activeLayerId],
      frames,
      activeLayer,
      activeLayerId,
      width,
      height,
      bufW,
      bufH,
      padX,
      padY,
      onSelectionStateChange,
    ]);

    // Render Onion Skin canvas (uses low-glare Pastel Tints when Eye-Comfort pastelOnionSkin is enabled)
    useEffect(() => {
      const onionCanvas = onionCanvasRef.current;
      if (!onionCanvas) return;
      const octx = onionCanvas.getContext('2d');
      if (!octx) return;

      octx.clearRect(0, 0, width, height);

      if (isPlaying || !onionSkin.enabled) return;

      let cancelled = false;
      const prevTint = eyeComfort.pastelOnionSkin ? '#C78B95' : '#E63946';
      const nextTint = eyeComfort.pastelOnionSkin ? '#88AFC9' : '#2A85FF';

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
            onionSkin.tinted ? prevTint : null,
            falloff,
            linkedSwatches,
            frames[0]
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
            onionSkin.tinted ? nextTint : null,
            falloff,
            linkedSwatches,
            frames[0]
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
      eyeComfort.pastelOnionSkin,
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

    // Live non-destructive Adjustment preview engine
    const restoreUntouchedAdjustmentLayer = useCallback(() => {
      const activeCanvas = activeCanvasRef.current;
      if (activeCanvas && adjRawRasterRef.current) {
        const actx = activeCanvas.getContext('2d');
        if (actx) {
          actx.clearRect(0, 0, bufW, bufH);
          actx.drawImage(adjRawRasterRef.current, 0, 0);
        }
      }
      // Restore active vector canvas if vectors were temporarily hidden
      if (adjHadVectorsRef.current) {
        const vCanvas = vectorCanvasRefs.current[activeLayerId];
        if (vCanvas) {
          const vctx = vCanvas.getContext('2d');
          if (vctx) {
            vctx.clearRect(0, 0, bufW, bufH);
            vctx.save();
            vctx.translate(padX, padY);
            renderVectorStrokesOnContext(
              vctx,
              currentFrame?.vectorStrokes,
              activeLayerId,
              linkedSwatches
            );
            vctx.restore();
          }
        }
      }
      adjCombinedBaseRef.current = null;
      adjRawRasterRef.current = null;
      adjHadVectorsRef.current = false;
      adjSessionKeyRef.current = null;
      isLiquifyingRef.current = false;
      lastLiquifyPtRef.current = null;
    }, [activeLayerId, bufH, bufW, currentFrame?.vectorStrokes, linkedSwatches, padX, padY]);

    useEffect(() => {
      const activeCanvas = activeCanvasRef.current;
      if (!activeAdjustment || !activeCanvas) {
        if (adjSessionKeyRef.current) {
          restoreUntouchedAdjustmentLayer();
        }
        return;
      }

      const sessionKey = `${activeAdjustment.id}:${currentFrame?.id || ''}:${activeLayerId}:${bufW}x${bufH}`;

      // Capture fresh untouched snapshot when opening a new adjustment session
      if (adjSessionKeyRef.current !== sessionKey) {
        if (adjSessionKeyRef.current) {
          restoreUntouchedAdjustmentLayer();
        }

        const rawSnap = document.createElement('canvas');
        rawSnap.width = bufW;
        rawSnap.height = bufH;
        rawSnap.getContext('2d')?.drawImage(activeCanvas, 0, 0);

        const combinedSnap = document.createElement('canvas');
        combinedSnap.width = bufW;
        combinedSnap.height = bufH;
        const cctx = combinedSnap.getContext('2d')!;
        cctx.drawImage(activeCanvas, 0, 0);

        const hasVectors = Boolean(
          currentFrame?.vectorStrokes?.some((s) => s.layerId === activeLayerId)
        );
        if (hasVectors) {
          cctx.save();
          cctx.translate(padX, padY);
          renderVectorStrokesOnContext(
            cctx,
            currentFrame?.vectorStrokes,
            activeLayerId,
            linkedSwatches
          );
          cctx.restore();
          const vCanvas = vectorCanvasRefs.current[activeLayerId];
          vCanvas?.getContext('2d')?.clearRect(0, 0, bufW, bufH);
        }

        adjRawRasterRef.current = rawSnap;
        adjCombinedBaseRef.current = combinedSnap;
        adjHadVectorsRef.current = hasVectors;
        adjSessionKeyRef.current = sessionKey;

        // Initial render into activeCanvas (including copying combined pixels for Liquify)
        renderAdjustmentToCanvas(
          combinedSnap,
          activeCanvas,
          activeAdjustment.id,
          activeAdjustment.params
        );
        return;
      }

      // Live parameter updates (Liquify updates interactively on pointer drag rather than resetting)
      if (activeAdjustment.id !== 'liquify' && adjCombinedBaseRef.current) {
        renderAdjustmentToCanvas(
          adjCombinedBaseRef.current,
          activeCanvas,
          activeAdjustment.id,
          activeAdjustment.params
        );
      }
    }, [
      activeAdjustment,
      activeLayerId,
      bufH,
      bufW,
      currentFrame?.id,
      currentFrame?.vectorStrokes,
      linkedSwatches,
      padX,
      padY,
      restoreUntouchedAdjustmentLayer,
    ]);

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
            overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, bufW, bufH);
            const activeCanvas = activeCanvasRef.current;
            if (activeCanvas) {
              commitActiveCanvasBuffer(activeCanvas);
            }
            return;
          }

          if (action === 'duplicate') {
            const activeCanvas = activeCanvasRef.current;
            if (activeCanvas) {
              const ctx = activeCanvas.getContext('2d');
              if (ctx) {
                ctx.save();
                ctx.translate(padX, padY);
                ctx.drawImage(sel.canvas, sel.x, sel.y, sel.width, sel.height);
                ctx.restore();
                commitActiveCanvasBuffer(activeCanvas);
              }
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
          if (textPlacement && textPlacement.value.trim()) {
            commitTextStamp();
          } else if (textPlacement) {
            setTextPlacement(null);
          }
        },
        applyActiveAdjustment: () => {
          const activeCanvas = activeCanvasRef.current;
          if (!activeCanvas || !adjSessionKeyRef.current) return;
          const dataUrl = activeCanvas.toDataURL('image/png');
          const hadVectors = adjHadVectorsRef.current;
          adjCombinedBaseRef.current = null;
          adjRawRasterRef.current = null;
          adjHadVectorsRef.current = false;
          adjSessionKeyRef.current = null;
          isLiquifyingRef.current = false;
          lastLiquifyPtRef.current = null;
          if (hadVectors) {
            onCommitRasterAndClearVectors(activeLayerId, dataUrl);
          } else {
            onCommitLayerImage(activeLayerId, dataUrl);
          }
        },
        cancelActiveAdjustment: () => {
          restoreUntouchedAdjustmentLayer();
        },
        resetActiveAdjustment: () => {
          const activeCanvas = activeCanvasRef.current;
          if (activeCanvas && adjCombinedBaseRef.current) {
            const actx = activeCanvas.getContext('2d');
            if (actx) {
              actx.clearRect(0, 0, bufW, bufH);
              actx.drawImage(adjCombinedBaseRef.current, 0, 0);
            }
          }
        },
      }),
      [
        activeLayerId,
        bufH,
        bufW,
        commitActiveCanvasBuffer,
        commitFloatingSelection,
        onCommitLayerImage,
        onCommitRasterAndClearVectors,
        onSelectionStateChange,
        padX,
        padY,
        renderSelectionOverlay,
        restoreUntouchedAdjustmentLayer,
        textPlacement,
        activeColor,
        toolSettings.brushOpacity,
        toolSettings.textBold,
        toolSettings.textSize,
      ]
    );

    // Flattens active layer's vector strokes into activeCanvasRef so pixel tools
    // (Eraser, Blur & FX Brush, Lasso Select) work seamlessly on all strokes!
    const flattenActiveVectorsToRaster = useCallback(() => {
      const hasActiveVectors = currentFrame?.vectorStrokes?.some(
        (s) => s.layerId === activeLayerId
      );
      if (!hasActiveVectors) return;
      const activeCanvas = activeCanvasRef.current;
      if (!activeCanvas) return;
      const actx = activeCanvas.getContext('2d');
      if (!actx) return;

      actx.save();
      actx.translate(padX, padY);
      renderVectorStrokesOnContext(
        actx,
        currentFrame?.vectorStrokes,
        activeLayerId,
        linkedSwatches
      );
      actx.restore();

      const vCanvas = vectorCanvasRefs.current[activeLayerId];
      if (vCanvas) {
        vCanvas.getContext('2d')?.clearRect(0, 0, bufW, bufH);
      }
      flattenedVectorsRef.current = true;
    }, [activeLayerId, bufH, bufW, currentFrame?.vectorStrokes, linkedSwatches, padX, padY]);

    // Map client screen coords -> stage camera-frame coordinates (can be negative or > width in Overscan mode)
    const clientToCanvas = (clientX: number, clientY: number): Point => {
      const stageEl = stageRef.current;
      if (!stageEl) return { x: 0, y: 0 };
      const rect = stageEl.getBoundingClientRect();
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
          tctx.drawImage(activeCanvasRef.current, -padX, -padY);
        } else if (currentFrame) {
          const url = resolveLayerImageUrl(currentFrame, layer, frames[0]);
          if (url) {
            try {
              const img = await loadImage(url);
              drawLayerImageCentered(tctx, img, width, height, false);
            } catch {
              // ignore
            }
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

      // Interactive Liquify adjustment mode: sculpt pixels directly on active canvas!
      if (activeAdjustment) {
        if (activeAdjustment.id === 'liquify' && activeCanvasRef.current) {
          e.currentTarget.setPointerCapture(e.pointerId);
          isLiquifyingRef.current = true;
          lastLiquifyPtRef.current = pt;
          applyLiquifyDab(activeCanvasRef.current, {
            mode: activeAdjustment.params.liquifyMode,
            x: pt.x + padX,
            y: pt.y + padY,
            prevX: pt.x + padX,
            prevY: pt.y + padY,
            size: activeAdjustment.params.liquifySize,
            strength: activeAdjustment.params.liquifyStrength / 100,
          });
        }
        return;
      }

      if (activeTool === 'text') {
        e.preventDefault();
        if (textPlacement && textPlacement.value.trim()) {
          commitTextStamp();
        }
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

      // Blur & FX Brush (Gaussian, Bokeh, Chrome, Motion, Smudge)
      if (activeTool === 'blur') {
        flattenActiveVectorsToRaster();
        isDrawingRef.current = true;
        lastBlurPtRef.current = pt;
        const ctx = activeCanvasRef.current?.getContext('2d');
        if (ctx) {
          applyBlurBrushDab(ctx, {
            mode: toolSettings.blurMode,
            x: pt.x + padX,
            y: pt.y + padY,
            prevX: pt.x + padX,
            prevY: pt.y + padY,
            size: toolSettings.blurSize,
            strength: toolSettings.blurStrength,
          });
        }
        return;
      }

      // Brush or Eraser
      isDrawingRef.current = true;
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.65;
      pointsRef.current = [{ x: pt.x, y: pt.y, pressure }];

      if (activeTool === 'eraser') {
        // Flatten vector strokes onto active raster buffer so Eraser erases EVERYTHING on the active layer!
        flattenActiveVectorsToRaster();
        const ctx = activeCanvasRef.current?.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.translate(padX, padY);
          drawStrokeOnContext(ctx, pointsRef.current, {
            color: '#000000',
            size: toolSettings.eraserSize,
            opacity: 1,
            preset: 'pen',
            isEraser: true,
            eraserHardness: toolSettings.eraserHardness,
          });
          ctx.restore();
        }
      } else {
        const octx = overlayCanvasRef.current?.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, bufW, bufH);
          octx.save();
          octx.translate(padX, padY);
          drawStrokeOnContext(octx, pointsRef.current, {
            color: activeColor,
            size: toolSettings.brushSize,
            opacity: toolSettings.brushOpacity,
            preset: toolSettings.brushPreset,
            hardness: toolSettings.brushHardness,
            spacing: toolSettings.brushSpacing,
            jitter: toolSettings.brushJitter,
          });
          octx.restore();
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

      // Interactive Liquify drag sculpting
      if (
        isLiquifyingRef.current &&
        activeAdjustment?.id === 'liquify' &&
        activeCanvasRef.current
      ) {
        const prevPt = lastLiquifyPtRef.current || pt;
        const dist = Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y);
        const step = Math.max(4, activeAdjustment.params.liquifySize * 0.16);
        if (dist >= step || activeAdjustment.params.liquifyMode !== 'push') {
          const steps = Math.min(6, Math.max(1, Math.ceil(dist / step)));
          let lx = prevPt.x;
          let ly = prevPt.y;
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const cx = prevPt.x + (pt.x - prevPt.x) * t;
            const cy = prevPt.y + (pt.y - prevPt.y) * t;
            applyLiquifyDab(activeCanvasRef.current, {
              mode: activeAdjustment.params.liquifyMode,
              x: cx + padX,
              y: cy + padY,
              prevX: lx + padX,
              prevY: ly + padY,
              size: activeAdjustment.params.liquifySize,
              strength: activeAdjustment.params.liquifyStrength / 100,
            });
            lx = cx;
            ly = cy;
          }
          lastLiquifyPtRef.current = pt;
        }
        return;
      }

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
            octx.clearRect(0, 0, bufW, bufH);
            octx.save();
            octx.translate(padX, padY);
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

      if (activeTool === 'blur') {
        const prevPt = lastBlurPtRef.current || pt;
        const dist = Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y);
        const step = Math.max(4, toolSettings.blurSize * 0.25);
        if (dist >= step) {
          const ctx = activeCanvasRef.current?.getContext('2d');
          if (ctx) {
            const count = Math.min(8, Math.ceil(dist / step));
            let lx = prevPt.x;
            let ly = prevPt.y;
            for (let s = 1; s <= count; s++) {
              const t = s / count;
              const cx = prevPt.x + (pt.x - prevPt.x) * t;
              const cy = prevPt.y + (pt.y - prevPt.y) * t;
              applyBlurBrushDab(ctx, {
                mode: toolSettings.blurMode,
                x: cx + padX,
                y: cy + padY,
                prevX: lx + padX,
                prevY: ly + padY,
                size: toolSettings.blurSize,
                strength: toolSettings.blurStrength,
              });
              lx = cx;
              ly = cy;
            }
          }
          lastBlurPtRef.current = pt;
        }
        return;
      }

      if (activeTool === 'shape' && shapeStartRef.current) {
        const octx = overlayCanvasRef.current?.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, bufW, bufH);
          octx.save();
          octx.translate(padX, padY);
          drawShapeOnContext(octx, shapeStartRef.current, pt, {
            shapeType: toolSettings.shapeType,
            color: activeColor,
            strokeWidth: toolSettings.shapeStrokeWidth,
            filled: toolSettings.shapeFilled,
            opacity: toolSettings.brushOpacity,
            constrain: e.shiftKey,
          });
          octx.restore();
        }
        return;
      }

      const prev = pointsRef.current[pointsRef.current.length - 1];
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.65;
      const smoothFactor =
        activeTool === 'brush'
          ? toolSettings.strokeCorrection
            ? toolSettings.brushSmoothing * 0.72
            : 0
          : 0.15;

      const nextPoint: Point = prev
        ? {
            x: prev.x * smoothFactor + pt.x * (1 - smoothFactor),
            y: prev.y * smoothFactor + pt.y * (1 - smoothFactor),
            pressure,
          }
        : { x: pt.x, y: pt.y, pressure };

      const minStep =
        activeTool === 'brush' && !toolSettings.strokeCorrection ? 0.5 : 1.2;
      if (prev && Math.hypot(nextPoint.x - prev.x, nextPoint.y - prev.y) < minStep) {
        return;
      }

      pointsRef.current.push(nextPoint);

      if (activeTool === 'eraser') {
        const ctx = activeCanvasRef.current?.getContext('2d');
        if (ctx) {
          const tail = pointsRef.current.slice(-3);
          ctx.save();
          ctx.translate(padX, padY);
          drawStrokeOnContext(ctx, tail, {
            color: '#000000',
            size: toolSettings.eraserSize,
            opacity: 1,
            preset: 'pen',
            isEraser: true,
            eraserHardness: toolSettings.eraserHardness,
          });
          ctx.restore();
        }
      } else {
        const octx = overlayCanvasRef.current?.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, bufW, bufH);
          octx.save();
          octx.translate(padX, padY);
          drawStrokeOnContext(octx, pointsRef.current, {
            color: activeColor,
            size: toolSettings.brushSize,
            opacity: toolSettings.brushOpacity,
            preset: toolSettings.brushPreset,
            hardness: toolSettings.brushHardness,
            spacing: toolSettings.brushSpacing,
            jitter: toolSettings.brushJitter,
          });
          octx.restore();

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
                octx.fillRect(0, 0, bufW, bufH);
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

      if (isLiquifyingRef.current) {
        isLiquifyingRef.current = false;
        lastLiquifyPtRef.current = null;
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
          octx?.clearRect(0, 0, bufW, bufH);

          if (pts.length < 4 || !activeCanvasRef.current) return;

          // Ensure vector strokes on active layer can also be lasso-lifted!
          flattenActiveVectorsToRaster();

          let minX = width + padX,
            minY = height + padY,
            maxX = -padX,
            maxY = -padY;
          for (const p of pts) {
            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x);
            maxY = Math.max(maxY, p.y);
          }
          const bx = Math.max(-padX, Math.floor(minX));
          const by = Math.max(-padY, Math.floor(minY));
          const bw = Math.min(width + padX - bx, Math.ceil(maxX - bx));
          const bh = Math.min(height + padY - by, Math.ceil(maxY - by));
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
          cctx.drawImage(activeCanvasRef.current, -(bx + padX), -(by + padY));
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
          actx.translate(padX, padY);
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

      if (activeTool === 'blur') {
        lastBlurPtRef.current = null;
        commitActiveCanvasBuffer(activeCanvas);
        return;
      }

      if (activeTool === 'shape' && shapeStartRef.current) {
        const endPt = clientToCanvas(e.clientX, e.clientY);
        const actx = activeCanvas.getContext('2d')!;
        actx.save();
        actx.translate(padX, padY);
        drawShapeOnContext(actx, shapeStartRef.current, endPt, {
          shapeType: toolSettings.shapeType,
          color: activeColor,
          strokeWidth: toolSettings.shapeStrokeWidth,
          filled: toolSettings.shapeFilled,
          opacity: toolSettings.brushOpacity,
          constrain: e.shiftKey,
        });
        actx.restore();
        overlayCanvas.getContext('2d')?.clearRect(0, 0, bufW, bufH);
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
            const texImg = getCachedTextureImage(activeTexture.dataUrl);
            if (texImg) {
              octx.clearRect(0, 0, bufW, bufH);
              octx.save();
              octx.translate(padX, padY);
              drawStrokeOnContext(octx, captured, {
                color: '#FFFFFF',
                size: toolSettings.brushSize,
                opacity: toolSettings.brushOpacity,
                preset: toolSettings.brushPreset,
                hardness: toolSettings.brushHardness,
                spacing: toolSettings.brushSpacing,
                jitter: toolSettings.brushJitter,
              });
              octx.restore();
              const pat = createScaledTexturePattern(
                octx,
                texImg,
                toolSettings.textureScale
              );
              if (pat) {
                octx.save();
                octx.globalCompositeOperation = 'source-in';
                octx.fillStyle = pat;
                octx.fillRect(0, 0, bufW, bufH);
                octx.restore();
              }
              actx.drawImage(overlayCanvas, 0, 0);
              octx.clearRect(0, 0, bufW, bufH);
              onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
              return;
            }
          }
        }

        octx?.clearRect(0, 0, bufW, bufH);

        if (toolSettings.vectorStrokeMode && captured.length > 0) {
          // Commit as editable VectorStroke; only simplify/correct when Stroke Correction is enabled
          const finalPoints = toolSettings.strokeCorrection
            ? simplifyPointsForNodes(
                captured,
                1.2 + toolSettings.brushSmoothing * 2.2
              )
            : captured;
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
            points: finalPoints,
          };
          onAddVectorStroke(stroke);
        } else {
          // Commit as raster pixels
          const actx = activeCanvas.getContext('2d')!;
          actx.save();
          actx.translate(padX, padY);
          drawStrokeOnContext(actx, captured, {
            color: activeColor,
            size: toolSettings.brushSize,
            opacity: toolSettings.brushOpacity,
            preset: toolSettings.brushPreset,
            hardness: toolSettings.brushHardness,
            spacing: toolSettings.brushSpacing,
            jitter: toolSettings.brushJitter,
          });
          actx.restore();
          onCommitLayerImage(activeLayerId, activeCanvas.toDataURL('image/png'));
        }
        return;
      }

      if (activeTool === 'eraser') {
        pointsRef.current = [];
        commitActiveCanvasBuffer(activeCanvas);
      }
    };

    const commitTextStamp = () => {
      if (!textPlacement) return;
      const text = textPlacement.value.trim();
      const activeCanvas = activeCanvasRef.current;
      if (text && activeCanvas) {
        const ctx = activeCanvas.getContext('2d')!;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.translate(padX, padY);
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
      (activeAdjustment?.id === 'liquify' ||
        (!activeAdjustment &&
          (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'blur')));

    const brushCursorDiameter =
      (activeAdjustment?.id === 'liquify'
        ? activeAdjustment.params.liquifySize
        : activeTool === 'eraser'
          ? toolSettings.eraserSize
          : activeTool === 'blur'
            ? toolSettings.blurSize
            : toolSettings.brushSize) * zoom;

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

    // Non-destructive Eye-Comfort virtual viewing backdrop & texture overlay
    const virtualBackdropColor =
      eyeComfort.mode === 'paper'
        ? backgroundColor
        : EYE_COMFORT_BACKDROPS[eyeComfort.mode].hex;

    const backdropTextureUrl =
      eyeComfort.textureEnabled && eyeComfort.texturePreset !== 'none'
        ? getBackdropTextureDataUrl(eyeComfort.texturePreset)
        : null;

    const darkRoomInvertFilter =
      eyeComfort.mode === 'dark-auto-invert'
        ? eyeComfort.autoInvertInkColor === '#B8D4F5'
          ? 'invert(0.88) hue-rotate(196deg) saturate(1.18) brightness(1.06)'
          : 'invert(0.89) hue-rotate(180deg) brightness(1.04)'
        : '';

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

        {/* Transformable Paper Sheet / Camera Stage Container */}
        <div
          ref={stageRef}
          style={{
            width,
            height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            backgroundColor: virtualBackdropColor,
          }}
          className={`relative shrink-0 shadow-[0_24px_64px_rgba(0,0,0,0.65)] ring-1 ring-white/15 ${
            overscanEnabled && !isPlaying ? 'overflow-visible' : 'overflow-hidden'
          }`}
        >
          {/* Extended Overscan Outer Stage Board (visible when Overscan is enabled so you can draw off-stage for 2.5D camera pans) */}
          {overscanEnabled && !isPlaying && (
            <div
              style={{
                left: -padX,
                top: -padY,
                width: bufW,
                height: bufH,
                backgroundColor: virtualBackdropColor,
                opacity: 0.55,
              }}
              className="pointer-events-none absolute border border-dashed border-[#5E667A]/60"
            />
          )}

          {/* Non-Destructive Background Surface Texture Overlay */}
          {backdropTextureUrl && (
            <div
              style={{
                left: overscanEnabled && !isPlaying ? -padX : 0,
                top: overscanEnabled && !isPlaying ? -padY : 0,
                width: overscanEnabled && !isPlaying ? bufW : width,
                height: overscanEnabled && !isPlaying ? bufH : height,
                backgroundImage: `url(${backdropTextureUrl})`,
                backgroundRepeat: 'repeat',
                opacity: eyeComfort.textureOpacity,
                mixBlendMode:
                  eyeComfort.mode === 'dark-auto-invert' ? 'screen' : 'multiply',
              }}
              className="pointer-events-none absolute"
            />
          )}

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

            {/* Multi-Layer Stack with 2.5D Multiplane Parallax, DOF Blur, Keyframe Tweening, Overscan & Eye-Comfort Auto-Invert */}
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

              const filters: string[] = [];
              if (mp.blurPx > 0.1) filters.push(`blur(${mp.blurPx}px)`);
              if (darkRoomInvertFilter && layer.role !== 'reference') {
                filters.push(darkRoomInvertFilter);
              }

              const layerTransformStyle: React.CSSProperties = {
                opacity: Math.max(0, Math.min(1, tf.opacity)),
                transform: combinedTransform,
                transformOrigin: 'center center',
                filter: filters.length > 0 ? filters.join(' ') : undefined,
                imageRendering: layer.pixelEffect ? 'pixelated' : 'auto',
              };

              const bufPosStyle: React.CSSProperties = {
                left: -padX,
                top: -padY,
                width: bufW,
                height: bufH,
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
                      width={bufW}
                      height={bufH}
                      style={bufPosStyle}
                      className="pointer-events-none absolute max-w-none"
                    />
                    <canvas
                      ref={(el) => {
                        vectorCanvasRefs.current[layer.id] = el;
                      }}
                      width={bufW}
                      height={bufH}
                      style={bufPosStyle}
                      className="pointer-events-none absolute max-w-none"
                    />
                    <canvas
                      ref={overlayCanvasRef}
                      width={bufW}
                      height={bufH}
                      style={bufPosStyle}
                      className="pointer-events-none absolute max-w-none"
                    />
                  </div>
                );
              }

              const dataUrl = currentFrame
                ? resolveLayerImageUrl(currentFrame, layer, frames[0])
                : undefined;
              return (
                <div
                  key={`${layer.id}-${idx}`}
                  style={layerTransformStyle}
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  {dataUrl && (
                    <StageLayerImage
                      src={dataUrl}
                      alt={layer.name}
                      stageWidth={width}
                      stageHeight={height}
                    />
                  )}
                  <canvas
                    ref={(el) => {
                      vectorCanvasRefs.current[layer.id] = el;
                    }}
                    width={bufW}
                    height={bufH}
                    style={bufPosStyle}
                    className="pointer-events-none absolute max-w-none"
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
                  width={bufW}
                  height={bufH}
                  className="hidden"
                />
                <canvas
                  ref={overlayCanvasRef}
                  width={bufW}
                  height={bufH}
                  className="hidden"
                />
              </>
            )}

            {/* Inline Text Tool Input */}
            {textPlacement && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: textPlacement.x,
                  top: textPlacement.y,
                }}
                className="absolute z-40 pointer-events-auto flex flex-col items-start gap-1.5"
              >
                <input
                  ref={textInputRef}
                  autoFocus
                  type="text"
                  value={textPlacement.value}
                  onChange={(e) =>
                    setTextPlacement({ ...textPlacement, value: e.target.value })
                  }
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTextStamp();
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setTextPlacement(null);
                    }
                  }}
                  placeholder="Type text..."
                  style={{
                    color: activeColor,
                    fontSize: `${toolSettings.textSize}px`,
                    fontWeight: toolSettings.textBold ? 700 : 500,
                    lineHeight: 1.1,
                    fontFamily: '"Plus Jakarta Sans", sans-serif',
                  }}
                  className="bg-[#141518]/45 border border-dashed border-[#F05438] rounded px-1.5 py-0.5 outline-none min-w-[160px] placeholder:text-white/40"
                />
                <div
                  style={{ transform: `scale(${Math.max(0.65, 1 / zoom)})`, transformOrigin: 'top left' }}
                  className="flex items-center gap-1 bg-[#1B1D22] border border-[#323642] rounded-md px-1.5 py-1 shadow-xl"
                >
                  <button
                    type="button"
                    onClick={commitTextStamp}
                    disabled={!textPlacement.value.trim()}
                    className="px-2 py-0.5 rounded bg-[#F05438] hover:bg-[#E0462A] disabled:opacity-40 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    Stamp (Enter)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextPlacement(null)}
                    className="px-2 py-0.5 rounded bg-[#262932] hover:bg-[#323642] text-[11px] text-[#C5CBD6] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Overscan Camera Safe Frame Indicator */}
          {overscanEnabled && !isPlaying && (
            <div className="pointer-events-none absolute inset-0 border-2 border-[#F05438]/85 z-20">
              <div className="absolute -top-7 left-0 px-2 py-0.5 rounded bg-[#141518]/90 border border-[#F05438]/50 text-[11px] font-mono text-[#FF9B87] tabular-nums whitespace-nowrap">
                Camera Frame · {width}×{height} · Overscan Extended Area Active
              </div>
            </div>
          )}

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

        {/* Floating Studio Layer Adjustments Control Bar */}
        {activeAdjustment &&
          onUpdateAdjustmentParams &&
          onResetAdjustment &&
          onCancelAdjustment &&
          onApplyAdjustment && (
            <AdjustmentsBar
              session={activeAdjustment}
              layerName={activeLayer?.name || 'Active Layer'}
              onUpdateParams={onUpdateAdjustmentParams}
              onReset={onResetAdjustment}
              onCancel={onCancelAdjustment}
              onApply={onApplyAdjustment}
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
