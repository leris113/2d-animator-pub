import { AnimationFrame, AnimationProject, LayerMeta } from '../types/animation';
import { generateFrameThumbnail, makeId } from './canvasUtils';

/**
 * Creates a clean blank project with 2 layers (Background + Animation) and 1 starter frame by default.
 */
export async function createBlankProject(options: {
  name: string;
  width: number;
  height: number;
  fps: number;
  backgroundColor: string;
  frameCount?: number;
}): Promise<AnimationProject> {
  const sketchId = makeId('layer');
  const inkId = makeId('layer');

  const layers: LayerMeta[] = [
    { id: sketchId, name: 'Background', visible: true, locked: false, opacity: 1 },
    { id: inkId, name: 'Animation', visible: true, locked: false, opacity: 1 },
  ];

  const totalFrames = Math.max(1, options.frameCount ?? 1);
  const frames: AnimationFrame[] = [];
  for (let i = 0; i < totalFrames; i++) {
    const frame: AnimationFrame = {
      id: makeId('frame'),
      layers: {},
    };
    frame.thumbnail = await generateFrameThumbnail(
      frame,
      layers,
      options.width,
      options.height,
      options.backgroundColor
    );
    frames.push(frame);
  }

  const now = Date.now();
  return {
    id: makeId('proj'),
    name: options.name.trim() || 'Untitled Flipbook',
    width: options.width,
    height: options.height,
    fps: options.fps,
    backgroundColor: options.backgroundColor,
    layers,
    frames,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Generates a charming, hand-drawn 12-frame classic "Bouncing Ball" squash-and-stretch
 * animation on 2 layers so users immediately experience onion skinning, layers, and playback.
 */
export async function createStarterDemoProject(): Promise<AnimationProject> {
  const width = 1280;
  const height = 720;
  const backgroundColor = '#FFFFFF';

  const bgLayerId = makeId('layer');
  const fgLayerId = makeId('layer');

  const layers: LayerMeta[] = [
    { id: bgLayerId, name: 'Stage & Shadow', visible: true, locked: false, opacity: 1 },
    { id: fgLayerId, name: 'Character Ball', visible: true, locked: false, opacity: 1 },
  ];

  const groundY = 585;
  const baseRadius = 72;

  // 12-frame parabolic bounce cycle with squash & stretch
  const keyPositions = [
    { y: 175, sx: 1.02, sy: 0.98, tilt: 0, impact: false }, // 0: Apex
    { y: 205, sx: 0.98, sy: 1.03, tilt: 0, impact: false }, // 1: Ease out top
    { y: 275, sx: 0.92, sy: 1.1, tilt: 0, impact: false },  // 2: Falling
    { y: 380, sx: 0.85, sy: 1.2, tilt: 0, impact: false },  // 3: Fast stretch
    { y: 495, sx: 0.82, sy: 1.24, tilt: 0, impact: false }, // 4: Just before hit
    { y: 545, sx: 1.32, sy: 0.66, tilt: 0, impact: true },  // 5: Impact squash!
    { y: 530, sx: 1.18, sy: 0.8, tilt: 0, impact: true },   // 6: Rebound push
    { y: 445, sx: 0.83, sy: 1.22, tilt: 0, impact: false }, // 7: Launch stretch
    { y: 330, sx: 0.89, sy: 1.14, tilt: 0, impact: false }, // 8: Rising
    { y: 245, sx: 0.95, sy: 1.06, tilt: 0, impact: false }, // 9: Slowing
    { y: 195, sx: 0.99, sy: 1.01, tilt: 0, impact: false }, // 10: Near apex
    { y: 178, sx: 1.03, sy: 0.97, tilt: 0, impact: false }, // 11: Hang time
  ];

  const frames: AnimationFrame[] = [];

  for (let i = 0; i < keyPositions.length; i++) {
    const k = keyPositions[i];
    const cx = width / 2;

    // Layer 1: Ground line + dynamic contact shadow
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = width;
    bgCanvas.height = height;
    const bctx = bgCanvas.getContext('2d')!;

    // Clean hand-drawn ground horizon line
    bctx.strokeStyle = '#1E222B';
    bctx.lineWidth = 4.5;
    bctx.lineCap = 'round';
    bctx.beginPath();
    bctx.moveTo(220, groundY);
    bctx.quadraticCurveTo(width / 2, groundY + 2, width - 220, groundY);
    bctx.stroke();

    // Subtle ground hatch ticks
    bctx.strokeStyle = '#9CA3AF';
    bctx.lineWidth = 2.5;
    for (let hx = 280; hx <= width - 280; hx += 95) {
      bctx.beginPath();
      bctx.moveTo(hx, groundY + 14);
      bctx.lineTo(hx + 22, groundY + 14);
      bctx.stroke();
    }

    // Dynamic shadow scales & darkens as ball approaches floor
    const heightNorm = Math.max(0, Math.min(1, (groundY - k.y) / 420));
    const shadowRx = (1 - heightNorm * 0.58) * (baseRadius * k.sx * 1.05);
    const shadowRy = Math.max(6, (1 - heightNorm * 0.5) * 16);
    const shadowAlpha = 0.08 + (1 - heightNorm) * 0.24;

    bctx.fillStyle = `rgba(20, 21, 24, ${shadowAlpha.toFixed(3)})`;
    bctx.beginPath();
    bctx.ellipse(cx, groundY + 2, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    bctx.fill();

    // Layer 2: Character Ball with expressive face & motion lines
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = width;
    fgCanvas.height = height;
    const fctx = fgCanvas.getContext('2d')!;

    const rx = baseRadius * k.sx;
    const ry = baseRadius * k.sy;
    const ballCy = k.impact ? groundY - ry + 2 : k.y;

    // Motion smear lines during high speed frames
    if (i === 3 || i === 4) {
      fctx.strokeStyle = '#94A3B8';
      fctx.lineWidth = 4;
      fctx.lineCap = 'round';
      fctx.beginPath();
      fctx.moveTo(cx - rx * 0.6, ballCy - ry - 18);
      fctx.lineTo(cx - rx * 0.6, ballCy - ry - 64);
      fctx.moveTo(cx + rx * 0.6, ballCy - ry - 26);
      fctx.lineTo(cx + rx * 0.6, ballCy - ry - 76);
      fctx.stroke();
    } else if (i === 7 || i === 8) {
      fctx.strokeStyle = '#94A3B8';
      fctx.lineWidth = 4;
      fctx.lineCap = 'round';
      fctx.beginPath();
      fctx.moveTo(cx - rx * 0.55, ballCy + ry + 14);
      fctx.lineTo(cx - rx * 0.55, ballCy + ry + 54);
      fctx.moveTo(cx + rx * 0.55, ballCy + ry + 18);
      fctx.lineTo(cx + rx * 0.55, ballCy + ry + 62);
      fctx.stroke();
    }

    // Impact burst lines on frame 5
    if (i === 5) {
      fctx.strokeStyle = '#F05438';
      fctx.lineWidth = 4.5;
      fctx.lineCap = 'round';
      const rays: [number, number, number, number][] = [
        [cx - rx - 16, groundY - 12, cx - rx - 48, groundY - 26],
        [cx - rx - 14, groundY - 36, cx - rx - 42, groundY - 58],
        [cx + rx + 16, groundY - 12, cx + rx + 48, groundY - 26],
        [cx + rx + 14, groundY - 36, cx + rx + 42, groundY - 58],
      ];
      for (const [x1, y1, x2, y2] of rays) {
        fctx.beginPath();
        fctx.moveTo(x1, y1);
        fctx.lineTo(x2, y2);
        fctx.stroke();
      }
    }

    // Ball body fill
    fctx.fillStyle = '#F05438';
    fctx.beginPath();
    fctx.ellipse(cx, ballCy, rx, ry, 0, 0, Math.PI * 2);
    fctx.fill();

    // Subtle specular highlight
    fctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    fctx.beginPath();
    fctx.ellipse(
      cx - rx * 0.34,
      ballCy - ry * 0.36,
      rx * 0.22,
      ry * 0.14,
      -0.45,
      0,
      Math.PI * 2
    );
    fctx.fill();

    // Crisp comic ink outline
    fctx.strokeStyle = '#141518';
    fctx.lineWidth = 6;
    fctx.beginPath();
    fctx.ellipse(cx, ballCy, rx, ry, 0, 0, Math.PI * 2);
    fctx.stroke();

    // Expressive eyes
    fctx.fillStyle = '#141518';
    fctx.strokeStyle = '#141518';
    fctx.lineWidth = 4.5;
    fctx.lineCap = 'round';
    const eyeY = ballCy - ry * 0.06;
    const eyeSpread = rx * 0.28;

    if (i === 5) {
      // Squinting > < eyes on impact!
      fctx.beginPath();
      fctx.moveTo(cx - eyeSpread - 10, eyeY - 7);
      fctx.lineTo(cx - eyeSpread + 6, eyeY);
      fctx.lineTo(cx - eyeSpread - 10, eyeY + 7);
      fctx.moveTo(cx + eyeSpread + 10, eyeY - 7);
      fctx.lineTo(cx + eyeSpread - 6, eyeY);
      fctx.lineTo(cx + eyeSpread + 10, eyeY + 7);
      fctx.stroke();
    } else {
      // Cheerful dot eyes
      fctx.beginPath();
      fctx.arc(cx - eyeSpread, eyeY, 6.5, 0, Math.PI * 2);
      fctx.arc(cx + eyeSpread, eyeY, 6.5, 0, Math.PI * 2);
      fctx.fill();

      // Little smile
      fctx.beginPath();
      fctx.arc(cx, eyeY + 10, 12, 0.15 * Math.PI, 0.85 * Math.PI);
      fctx.stroke();
    }

    const frame: AnimationFrame = {
      id: makeId('frame'),
      layers: {
        [bgLayerId]: bgCanvas.toDataURL('image/png'),
        [fgLayerId]: fgCanvas.toDataURL('image/png'),
      },
    };
    frame.thumbnail = await generateFrameThumbnail(
      frame,
      layers,
      width,
      height,
      backgroundColor
    );
    frames.push(frame);
  }

  const now = Date.now();
  return {
    id: makeId('proj'),
    name: 'Bouncing Ball Demo',
    width,
    height,
    fps: 12,
    backgroundColor,
    layers,
    frames,
    createdAt: now,
    updatedAt: now,
  };
}
