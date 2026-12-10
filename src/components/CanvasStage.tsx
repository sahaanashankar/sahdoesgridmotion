import React, { useEffect, useState } from 'react';
import { COLOR_THEMES } from '../data/presets';
import {
  AnchorNode,
  AspectRatioId,
  BezierSubPath,
  CameraKeyframe,
  ConstructionGeometry,
  GuideLine,
  OsculatingCircle,
  Point,
  StudioSettings,
} from '../types/logoGrid';

interface CanvasStageProps {
  logoName: string;
  artboardPaths: BezierSubPath[];
  normalizedPaths: BezierSubPath[];
  onUpdateNormalizedPaths: (next: BezierSubPath[]) => void;
  geometry: ConstructionGeometry;
  settings: StudioSettings;
  cameraKeyframes: CameraKeyframe[];
  selectedKeyframeId: string | null;
  progress: number; // 0..1
  currentTimeSec: number;
  totalDurationSec: number;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  artboardSize: { width: number; height: number };
}

const ASPECT_RATIO_LABELS: Record<AspectRatioId, string> = {
  '4:5': '4 : 5',
  '1:1': '1 : 1',
  '16:9': '16 : 9',
  '9:16': '9 : 16',
  '4:3': '4 : 3',
  custom: 'Custom',
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Critically damped spring-like easing for natural physical handle tension
 */
function easeSpringTension(t: number): number {
  const c = clamp01(t);
  if (c === 0 || c === 1) return c;
  return 1 - Math.exp(-6.5 * c) * Math.cos(3.2 * c);
}

/**
 * Smooth C1/C2 Catmull-Rom spline evaluation across 4 scalar values
 */
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`;
  }
  const r = parseInt(clean.substring(0, 2), 16) || 0;
  const g = parseInt(clean.substring(2, 4), 16) || 0;
  const b = parseInt(clean.substring(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`;
}

/**
 * Interpolates user camera keyframes at current timeline progress (0..1).
 */
function interpolateCamera(
  keyframes: CameraKeyframe[],
  progress: number
): { zoom: number; angle: number; panX: number; panY: number } {
  if (keyframes.length === 0) {
    return { zoom: 1, angle: 0, panX: 0, panY: 0 };
  }
  const sorted = [...keyframes].sort((a, b) => a.progress - b.progress);
  if (progress <= sorted[0].progress) {
    return {
      zoom: sorted[0].zoom,
      angle: sorted[0].angle,
      panX: sorted[0].panX,
      panY: sorted[0].panY,
    };
  }
  const last = sorted[sorted.length - 1];
  if (progress >= last.progress) {
    return {
      zoom: last.zoom,
      angle: last.angle,
      panX: last.panX,
      panY: last.panY,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (progress >= k0.progress && progress <= k1.progress) {
      const span = Math.max(0.0001, k1.progress - k0.progress);
      const localT = easeInOutCubic((progress - k0.progress) / span);
      return {
        zoom: k0.zoom + (k1.zoom - k0.zoom) * localT,
        angle: k0.angle + (k1.angle - k0.angle) * localT,
        panX: k0.panX + (k1.panX - k0.panX) * localT,
        panY: k0.panY + (k1.panY - k0.panY) * localT,
      };
    }
  }

  return { zoom: 1, angle: 0, panX: 0, panY: 0 };
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  logoName,
  artboardPaths,
  normalizedPaths,
  onUpdateNormalizedPaths,
  geometry,
  settings,
  cameraKeyframes,
  progress,
  canvasRef,
  artboardSize,
}) => {
  const { width: artW, height: artH } = artboardSize;

  // Interactive Edit / Pen state
  const [dragTarget, setDragTarget] = useState<{
    subPathIdx: number;
    nodeIdx: number;
    part: 'anchor' | 'handleIn' | 'handleOut';
  } | null>(null);

  const [hoveredTarget, setHoveredTarget] = useState<{
    subPathIdx: number;
    nodeIdx: number;
    part: 'anchor' | 'handleIn' | 'handleOut';
  } | null>(null);

  const [penActiveSubPathIdx, setPenActiveSubPathIdx] = useState<number | null>(null);
  const [penDraggingHandle, setPenDraggingHandle] = useState<boolean>(false);

  useEffect(() => {
    if (settings.canvasMode !== 'pen') {
      setPenActiveSubPathIdx(null);
      setPenDraggingHandle(false);
    }
  }, [settings.canvasMode]);

  const artboardToNormalized = (pt: Point): Point => {
    const minDim = Math.min(artW, artH);
    const scale = (minDim * (settings.markScale / 100)) / 720;
    const cx = artW / 2;
    const cy = artH / 2;
    return {
      x: 500 + (pt.x - cx) / scale,
      y: 500 + (pt.y - cy) / scale,
    };
  };

  const applySnap = (pt: Point): Point => {
    if (settings.snapMode === 'off') return pt;
    if (settings.snapMode === 'steps' || settings.snapMode === 'grid') {
      const step = settings.snapMode === 'steps' ? 12 : 24;
      return {
        x: Math.round(pt.x / step) * step,
        y: Math.round(pt.y / step) * step,
      };
    }
    if (settings.snapMode === 'guides') {
      let sx = pt.x;
      let sy = pt.y;
      for (const h of geometry.horizontals) {
        if (Math.abs(pt.y - h.y1) < 8) sy = h.y1;
      }
      for (const v of geometry.verticals) {
        if (Math.abs(pt.x - v.x1) < 8) sx = v.x1;
      }
      return { x: sx, y: sy };
    }
    return pt;
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * artW,
      y: ((e.clientY - rect.top) / rect.height) * artH,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (settings.canvasMode === 'play') return;
    const pt = getCanvasPoint(e);

    if (settings.canvasMode === 'edit') {
      const hitRadius = Math.max(9, settings.nodeSize * 1.8);
      for (let sIdx = 0; sIdx < artboardPaths.length; sIdx++) {
        const sp = artboardPaths[sIdx];
        for (let nIdx = 0; nIdx < sp.nodes.length; nIdx++) {
          const node = sp.nodes[nIdx];
          if (Math.hypot(pt.x - node.handleOut.x, pt.y - node.handleOut.y) <= hitRadius) {
            setDragTarget({ subPathIdx: sIdx, nodeIdx: nIdx, part: 'handleOut' });
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
          if (Math.hypot(pt.x - node.handleIn.x, pt.y - node.handleIn.y) <= hitRadius) {
            setDragTarget({ subPathIdx: sIdx, nodeIdx: nIdx, part: 'handleIn' });
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
      }

      for (let sIdx = 0; sIdx < artboardPaths.length; sIdx++) {
        const sp = artboardPaths[sIdx];
        for (let nIdx = 0; nIdx < sp.nodes.length; nIdx++) {
          const node = sp.nodes[nIdx];
          if (Math.hypot(pt.x - node.x, pt.y - node.y) <= hitRadius) {
            setDragTarget({ subPathIdx: sIdx, nodeIdx: nIdx, part: 'anchor' });
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
      }
    } else if (settings.canvasMode === 'pen') {
      const snapped = applySnap(pt);
      const normPt = artboardToNormalized(snapped);
      const nextPaths = normalizedPaths.map((sp) => ({
        ...sp,
        nodes: sp.nodes.map((n) => ({
          ...n,
          handleIn: { ...n.handleIn },
          handleOut: { ...n.handleOut },
        })),
      }));

      if (penActiveSubPathIdx !== null && nextPaths[penActiveSubPathIdx]) {
        const activeSp = nextPaths[penActiveSubPathIdx];
        const firstArtNode = artboardPaths[penActiveSubPathIdx]?.nodes[0];
        if (
          activeSp.nodes.length >= 2 &&
          firstArtNode &&
          Math.hypot(pt.x - firstArtNode.x, pt.y - firstArtNode.y) < 14
        ) {
          activeSp.closed = true;
          onUpdateNormalizedPaths(nextPaths);
          setPenActiveSubPathIdx(null);
          setPenDraggingHandle(false);
          return;
        }

        activeSp.nodes.push({
          id: `pen-node-${Date.now()}`,
          x: normPt.x,
          y: normPt.y,
          handleIn: { ...normPt },
          handleOut: { ...normPt },
          type: 'corner',
        });
        onUpdateNormalizedPaths(nextPaths);
        setPenDraggingHandle(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        const newSp: BezierSubPath = {
          id: `pen-subpath-${Date.now()}`,
          closed: false,
          nodes: [
            {
              id: `pen-node-${Date.now()}`,
              x: normPt.x,
              y: normPt.y,
              handleIn: { ...normPt },
              handleOut: { ...normPt },
              type: 'corner',
            },
          ],
        };
        nextPaths.push(newSp);
        onUpdateNormalizedPaths(nextPaths);
        setPenActiveSubPathIdx(nextPaths.length - 1);
        setPenDraggingHandle(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);

    if (settings.canvasMode === 'edit') {
      if (dragTarget) {
        const snapped = applySnap(pt);
        const normPt = artboardToNormalized(snapped);
        const nextPaths = normalizedPaths.map((sp, sIdx) => {
          if (sIdx !== dragTarget.subPathIdx) return sp;
          return {
            ...sp,
            nodes: sp.nodes.map((node, nIdx) => {
              if (nIdx !== dragTarget.nodeIdx) return node;
              if (dragTarget.part === 'anchor') {
                const dx = normPt.x - node.x;
                const dy = normPt.y - node.y;
                return {
                  ...node,
                  x: normPt.x,
                  y: normPt.y,
                  handleIn: { x: node.handleIn.x + dx, y: node.handleIn.y + dy },
                  handleOut: { x: node.handleOut.x + dx, y: node.handleOut.y + dy },
                };
              } else if (dragTarget.part === 'handleOut') {
                const updated: AnchorNode = {
                  ...node,
                  handleOut: { x: normPt.x, y: normPt.y },
                };
                if (node.type === 'smooth' && !e.altKey) {
                  const ox = normPt.x - node.x;
                  const oy = normPt.y - node.y;
                  const oLen = Math.hypot(ox, oy);
                  const inLen = Math.hypot(node.handleIn.x - node.x, node.handleIn.y - node.y);
                  if (oLen > 0.5 && inLen > 0.5) {
                    updated.handleIn = {
                      x: node.x - (ox / oLen) * inLen,
                      y: node.y - (oy / oLen) * inLen,
                    };
                  }
                }
                return updated;
              } else {
                const updated: AnchorNode = {
                  ...node,
                  handleIn: { x: normPt.x, y: normPt.y },
                };
                if (node.type === 'smooth' && !e.altKey) {
                  const ix = normPt.x - node.x;
                  const iy = normPt.y - node.y;
                  const iLen = Math.hypot(ix, iy);
                  const outLen = Math.hypot(node.handleOut.x - node.x, node.handleOut.y - node.y);
                  if (iLen > 0.5 && outLen > 0.5) {
                    updated.handleOut = {
                      x: node.x - (ix / iLen) * outLen,
                      y: node.y - (iy / iLen) * outLen,
                    };
                  }
                }
                return updated;
              }
            }),
          };
        });
        onUpdateNormalizedPaths(nextPaths);
      } else {
        const hitRadius = Math.max(9, settings.nodeSize * 1.8);
        let found: typeof hoveredTarget = null;
        for (let sIdx = 0; sIdx < artboardPaths.length && !found; sIdx++) {
          const sp = artboardPaths[sIdx];
          for (let nIdx = 0; nIdx < sp.nodes.length; nIdx++) {
            const node = sp.nodes[nIdx];
            if (Math.hypot(pt.x - node.handleOut.x, pt.y - node.handleOut.y) <= hitRadius) {
              found = { subPathIdx: sIdx, nodeIdx: nIdx, part: 'handleOut' };
              break;
            }
            if (Math.hypot(pt.x - node.handleIn.x, pt.y - node.handleIn.y) <= hitRadius) {
              found = { subPathIdx: sIdx, nodeIdx: nIdx, part: 'handleIn' };
              break;
            }
            if (Math.hypot(pt.x - node.x, pt.y - node.y) <= hitRadius) {
              found = { subPathIdx: sIdx, nodeIdx: nIdx, part: 'anchor' };
              break;
            }
          }
        }
        setHoveredTarget(found);
      }
    } else if (
      settings.canvasMode === 'pen' &&
      penDraggingHandle &&
      penActiveSubPathIdx !== null
    ) {
      const snapped = applySnap(pt);
      const normPt = artboardToNormalized(snapped);
      const nextPaths = normalizedPaths.map((sp, idx) => {
        if (idx !== penActiveSubPathIdx) return sp;
        const nodes = [...sp.nodes];
        const lastIdx = nodes.length - 1;
        const last = nodes[lastIdx];
        const dx = normPt.x - last.x;
        const dy = normPt.y - last.y;
        nodes[lastIdx] = {
          ...last,
          type: Math.hypot(dx, dy) > 2 ? 'smooth' : 'corner',
          handleOut: { x: normPt.x, y: normPt.y },
          handleIn: { x: last.x - dx, y: last.y - dy },
        };
        return { ...sp, nodes };
      });
      onUpdateNormalizedPaths(nextPaths);
    }
  };

  const handlePointerUp = () => {
    setDragTarget(null);
    setPenDraggingHandle(false);
  };

  // Main High-DPI Canvas Render Effect
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== artW * dpr || canvas.height !== artH * dpr) {
      canvas.width = artW * dpr;
      canvas.height = artH * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Resolve Active Color Palette (Unified across all Motion Modes)
    const theme = COLOR_THEMES[settings.colorTheme] || COLOR_THEMES.orange;
    const bgColor = settings.customGroundColor || theme.ground;
    const guidesColor = settings.customGuidesColor || theme.guides;
    const outlineColor = settings.customOutlineColor || theme.outline;
    const fillColor = settings.customFillColor || theme.fill;
    const pointsColor = settings.customPointsColor || theme.points;

    // 2. Stage Choreography & Physics Parameters
    const isInteractiveEdit = settings.canvasMode !== 'play';
    const effectiveP = isInteractiveEdit ? 0.45 : progress;

    let guidesProg = 1;
    let guidesFadeOut = 1;
    let circlesProg = 1;
    let hatchProg = 0;
    let traceProg = 1;
    let handleTugProg = 1; // 0 = straight polygon, 1 = tensioned cubic curve
    let handleTwistRad = 0; // rotational handle twist in radians (for Pen tool "Twist" preset)
    let fillProg = 1;
    let nodesProg = 1;

    if (!isInteractiveEdit) {
      switch (settings.motionMode) {
        case 'default': {
          guidesProg = easeOutCubic((effectiveP - 0.0) / 0.28);
          circlesProg = easeInOutCubic((effectiveP - 0.14) / 0.28);
          traceProg = easeInOutCubic((effectiveP - 0.22) / 0.36);
          hatchProg =
            effectiveP < 0.72
              ? easeInOutCubic((effectiveP - 0.38) / 0.22)
              : 1 - easeInOutCubic((effectiveP - 0.72) / 0.12);
          fillProg = easeInOutCubic((effectiveP - 0.68) / 0.16);
          guidesFadeOut =
            effectiveP < 0.74
              ? 1
              : 1 - easeInOutCubic((effectiveP - 0.74) / 0.12);
          nodesProg =
            effectiveP > 0.02 && effectiveP < 0.35
              ? Math.sin(((effectiveP - 0.02) / 0.33) * Math.PI)
              : 0;
          handleTugProg = 1;
          break;
        }
        case 'lines-circle': {
          guidesProg = easeOutCubic(effectiveP / 0.18);
          circlesProg = easeInOutCubic((effectiveP - 0.12) / 0.24);
          traceProg =
            effectiveP < 0.64
              ? easeInOutCubic((effectiveP - 0.14) / 0.26)
              : 1 - easeInOutCubic((effectiveP - 0.64) / 0.12);
          guidesFadeOut =
            effectiveP < 0.44
              ? 1
              : 1 - easeInOutCubic((effectiveP - 0.44) / 0.16);
          hatchProg =
            effectiveP < 0.62
              ? easeInOutCubic((effectiveP - 0.38) / 0.16)
              : 1 - easeInOutCubic((effectiveP - 0.62) / 0.12);
          fillProg = easeInOutCubic((effectiveP - 0.58) / 0.16);
          nodesProg =
            effectiveP > 0.01 && effectiveP < 0.28
              ? 1 - easeInOutCubic((effectiveP - 0.18) / 0.1)
              : 0;
          handleTugProg = 1;
          break;
        }
        case 'pen': {
          guidesProg = 0;
          circlesProg = 0;
          nodesProg =
            effectiveP < 0.62
              ? easeOutCubic(effectiveP / 0.24)
              : 1 - easeInOutCubic((effectiveP - 0.62) / 0.1);
          traceProg =
            effectiveP < 0.64
              ? easeOutCubic((effectiveP - 0.02) / 0.24)
              : 1 - easeInOutCubic((effectiveP - 0.64) / 0.1);
          handleTugProg = easeSpringTension((effectiveP - 0.24) / 0.32);
          hatchProg =
            effectiveP < 0.6
              ? easeInOutCubic((effectiveP - 0.32) / 0.2)
              : 1 - easeInOutCubic((effectiveP - 0.6) / 0.12);
          fillProg = easeInOutCubic((effectiveP - 0.56) / 0.14);
          break;
        }
        case 'measure': {
          fillProg = 1;
          guidesProg = easeOutCubic(effectiveP / 0.28);
          circlesProg = easeInOutCubic((effectiveP - 0.08) / 0.48);
          guidesFadeOut =
            effectiveP < 0.72
              ? 1
              : 1 - easeInOutCubic((effectiveP - 0.72) / 0.14);
          traceProg = guidesFadeOut * easeOutCubic(effectiveP / 0.25);
          hatchProg = 0;
          nodesProg = 0;
          handleTugProg = 1;
          break;
        }
        case 'pen-tool': {
          // Exact 1:1 replication of Reference Pen tool clip:
          // Phase 1 (0.00..0.50): Camera glides zoomed-in (Left -> Lower U-Loop -> Upper Right) while pen progressively draws the contour and places anchor dots + active leading handle.
          // Phase 2 (0.48..0.74): Camera smoothly pulls out to 1.0x full frame; diagonal hatch lines (///) shade the interior while all anchor dots remain on the outline.
          // Phase 3 (0.73..1.00): Anchor dots and hatch lines resolve into the crisp solid filled mark.
          guidesProg = settings.penToolGrid ? 1 : 0;
          circlesProg = settings.penToolGrid ? 0.8 : 0;

          if (settings.penToolPreset === 'outline') {
            traceProg =
              effectiveP < 0.74
                ? clamp01(0.08 + easeInOutCubic(effectiveP / 0.48) * 0.92)
                : 1 - easeInOutCubic((effectiveP - 0.74) / 0.08);
            nodesProg =
              effectiveP < 0.73
                ? 1
                : 1 - easeInOutCubic((effectiveP - 0.73) / 0.08);
            handleTugProg = 1;
            hatchProg =
              effectiveP < 0.46
                ? 0
                : effectiveP < 0.72
                  ? easeInOutCubic((effectiveP - 0.46) / 0.12)
                  : 1 - easeInOutCubic((effectiveP - 0.72) / 0.08);
            fillProg = settings.penToolFill
              ? 1
              : easeInOutCubic((effectiveP - 0.71) / 0.10);
          } else if (settings.penToolPreset === 'lime') {
            traceProg =
              effectiveP < 0.74
                ? 1
                : 1 - easeInOutCubic((effectiveP - 0.74) / 0.1);
            nodesProg =
              effectiveP < 0.68
                ? 1
                : 1 - easeInOutCubic((effectiveP - 0.68) / 0.08);
            handleTugProg = easeSpringTension((effectiveP - 0.24) / 0.34);
            hatchProg = 0;
            fillProg = settings.penToolFill
              ? 1
              : easeInOutCubic((effectiveP - 0.66) / 0.12);
          } else if (settings.penToolPreset === 'twist') {
            traceProg =
              effectiveP < 0.74
                ? 1
                : 1 - easeInOutCubic((effectiveP - 0.74) / 0.1);
            nodesProg =
              effectiveP < 0.68
                ? 1
                : 1 - easeInOutCubic((effectiveP - 0.68) / 0.08);
            const twistT = easeInOutCubic(effectiveP / 0.54);
            handleTugProg = 0.35 + 0.65 * twistT;
            handleTwistRad = (1 - twistT) * 0.92;
            hatchProg = 0;
            fillProg = settings.penToolFill
              ? 1
              : easeInOutCubic((effectiveP - 0.66) / 0.12);
          } else {
            // Blueprint preset
            traceProg =
              effectiveP < 0.74
                ? 1
                : 1 - easeInOutCubic((effectiveP - 0.74) / 0.1);
            nodesProg =
              effectiveP < 0.68
                ? 1
                : 1 - easeInOutCubic((effectiveP - 0.68) / 0.08);
            handleTugProg = 0.22 + 0.78 * easeInOutCubic(effectiveP / 0.52);
            hatchProg = 0;
            fillProg = settings.penToolFill
              ? 1
              : easeInOutCubic((effectiveP - 0.66) / 0.12);
          }
          break;
        }
        case 'clean': {
          fillProg = 1;
          guidesProg = easeOutCubic((effectiveP - 0.02) / 0.26);
          circlesProg = easeInOutCubic((effectiveP - 0.12) / 0.34);
          guidesFadeOut =
            effectiveP < 0.76
              ? 1
              : 1 - easeInOutCubic((effectiveP - 0.76) / 0.12);
          traceProg = guidesFadeOut * easeOutCubic((effectiveP - 0.08) / 0.28);
          nodesProg =
            effectiveP > 0.05 && effectiveP < 0.78
              ? guidesFadeOut * easeOutCubic((effectiveP - 0.05) / 0.2)
              : 0;
          handleTugProg = 1;
          hatchProg = 0;
          break;
        }
      }
    }

    // 3. Fill Background Ground
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, artW, artH);

    // 4. Seamless Physics Camera Rig (World Focus Point + Zoom + Angle)
    const userCam = interpolateCamera(cameraKeyframes, effectiveP);
    let camZoom = userCam.zoom;
    let camAngle = userCam.angle;
    let focusX = artW / 2 - (userCam.panX / 100) * (artW * 0.45);
    let focusY = artH / 2 - (userCam.panY / 100) * (artH * 0.45);

    const hasCustomUserKeyframes = cameraKeyframes.some(
      (k) => k.zoom !== 1 || k.panX !== 0 || k.panY !== 0 || k.angle !== 0
    );

    if (
      settings.motionMode === 'pen-tool' &&
      !isInteractiveEdit &&
      !hasCustomUserKeyframes
    ) {
      // C2-continuous Catmull-Rom camera trajectory matching reference clip:
      // 1) Left stem & bowl -> 2) Lower-center U-loop & junction -> 3) Upper-right peaks -> 4) Pull back to 1.0x full frame
      const b = geometry.bounds;
      const wp0 = {
        x: b.minX + b.width * 0.26,
        y: b.minY + b.height * 0.40,
        z:
          settings.penToolPreset === 'twist' ||
          settings.penToolPreset === 'blueprint'
            ? 3.15
            : 2.85,
      };
      const wp1 = {
        x: b.minX + b.width * 0.45,
        y: b.maxY - b.height * 0.22,
        z:
          settings.penToolPreset === 'twist' ||
          settings.penToolPreset === 'blueprint'
            ? 3.05
            : 2.95,
      };
      const wp2 = {
        x: b.maxX - b.width * 0.24,
        y: b.minY + b.height * 0.32,
        z: 2.80,
      };
      const wp3 = {
        x: artW / 2,
        y: artH / 2,
        z: 1.0,
      };

      const camEndP = settings.penToolPreset === 'outline' ? 0.60 : 0.68;
      if (effectiveP >= camEndP) {
        focusX = wp3.x;
        focusY = wp3.y;
        camZoom = 1.0;
      } else {
        const u = easeInOutCubic(effectiveP / camEndP) * 3;
        const seg = Math.min(2, Math.floor(u));
        const localT = u - seg;
        const pts = [wp0, wp0, wp1, wp2, wp3, wp3];
        const p0 = pts[seg];
        const p1 = pts[seg + 1];
        const p2 = pts[seg + 2];
        const p3 = pts[seg + 3];

        focusX = catmullRom(p0.x, p1.x, p2.x, p3.x, localT);
        focusY = catmullRom(p0.y, p1.y, p2.y, p3.y, localT);
        camZoom = Math.max(1.0, catmullRom(p0.z, p1.z, p2.z, p3.z, localT));
      }
    }

    // Apply exact world-to-screen camera matrix around (focusX, focusY)
    ctx.translate(artW / 2, artH / 2);
    ctx.scale(camZoom, camZoom);
    ctx.rotate((camAngle * Math.PI) / 180);
    ctx.translate(-focusX, -focusY);

    // 5. Render Dot Matrix / Grid Lines / Blueprint Grid
    const step = 20;
    if (
      settings.motionMode === 'pen-tool' &&
      settings.penToolPreset === 'blueprint'
    ) {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.22)';
      ctx.lineWidth = 0.6 / Math.sqrt(camZoom);
      ctx.beginPath();
      for (let x = -artW * 0.5; x <= artW * 1.5; x += 14) {
        ctx.moveTo(x, -artH * 0.5);
        ctx.lineTo(x, artH * 1.5);
      }
      for (let y = -artH * 0.5; y <= artH * 1.5; y += 14) {
        ctx.moveTo(-artW * 0.5, y);
        ctx.lineTo(artW * 1.5, y);
      }
      ctx.stroke();
    } else {
      if (settings.gridLines) {
        const lineAlpha = settings.gridStrong ? 0.32 : 0.16;
        ctx.strokeStyle = hexToRgba(guidesColor, lineAlpha);
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (let x = step; x < artW; x += step) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, artH);
        }
        for (let y = step; y < artH; y += step) {
          ctx.moveTo(0, y);
          ctx.lineTo(artW, y);
        }
        ctx.stroke();
      }
      if (
        settings.gridDots &&
        (settings.motionMode === 'default' ||
          settings.motionMode === 'lines-circle' ||
          settings.motionMode === 'pen')
      ) {
        const dotAlpha = settings.gridStrong ? 0.42 : 0.22;
        ctx.fillStyle = hexToRgba(guidesColor, dotAlpha);
        for (let x = step / 2; x < artW; x += step) {
          for (let y = step / 2; y < artH; y += step) {
            ctx.fillRect(x - 0.85, y - 0.85, 1.7, 1.7);
          }
        }
      }
    }

    // Helper for computing rotated/tugged handle coordinates
    const getTransformedHandle = (
      anchor: Point,
      targetHandle: Point,
      tug: number,
      twistRad: number
    ): Point => {
      const dx = (targetHandle.x - anchor.x) * tug;
      const dy = (targetHandle.y - anchor.y) * tug;
      if (Math.abs(twistRad) < 1e-4) {
        return { x: anchor.x + dx, y: anchor.y + dy };
      }
      const cosA = Math.cos(twistRad);
      const sinA = Math.sin(twistRad);
      return {
        x: anchor.x + dx * cosA - dy * sinA,
        y: anchor.y + dx * sinA + dy * cosA,
      };
    };

    const buildLogoPath2D = (tug: number, twistRad: number): Path2D => {
      const path2d = new Path2D();
      for (const sp of artboardPaths) {
        if (sp.nodes.length === 0) continue;
        const first = sp.nodes[0];
        path2d.moveTo(first.x, first.y);
        for (let i = 0; i < sp.nodes.length; i++) {
          const curr = sp.nodes[i];
          const next = sp.nodes[(i + 1) % sp.nodes.length];
          if (i === sp.nodes.length - 1 && !sp.closed) break;
          const cp1 = getTransformedHandle(curr, curr.handleOut, tug, twistRad);
          const cp2 = getTransformedHandle(next, next.handleIn, tug, twistRad);
          path2d.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, next.x, next.y);
        }
        if (sp.closed) path2d.closePath();
      }
      return path2d;
    };

    const currentLogoPath = buildLogoPath2D(handleTugProg, handleTwistRad);

    // Compute per-subpath progressive trace window (0..1) so left-to-right features draw in sync with the camera
    const getSubPathLocalTrace = (sIdx: number): number => {
      if (isInteractiveEdit || traceProg >= 0.995) return traceProg;
      if (
        settings.motionMode === 'pen-tool' &&
        settings.penToolPreset === 'outline' &&
        artboardPaths.length > 1
      ) {
        const sp = artboardPaths[sIdx];
        const avgX =
          sp.nodes.reduce((acc, n) => acc + n.x, 0) /
          Math.max(1, sp.nodes.length);
        const relX = clamp01(
          (avgX - geometry.bounds.minX) / Math.max(1, geometry.bounds.width)
        );
        // Primary outer contour spans 0..0.95; smaller inner counters stagger left-to-right
        if (sIdx === 0) {
          return clamp01(traceProg / 0.94);
        }
        const startOffset = relX * 0.36;
        const span = 0.56;
        return clamp01((traceProg - startOffset) / span);
      }
      return traceProg;
    };

    // Special Blueprint Zoom-In Split Fill (Video 4 00:18..00:22)
    if (
      settings.motionMode === 'pen-tool' &&
      settings.penToolPreset === 'blueprint' &&
      effectiveP < 0.68
    ) {
      ctx.save();
      const invPath = new Path2D();
      invPath.rect(-artW, -artH, artW * 3, artH * 3);
      invPath.addPath(currentLogoPath);
      const whiteFade =
        effectiveP < 0.56
          ? 1
          : 1 - easeInOutCubic((effectiveP - 0.56) / 0.12);
      ctx.fillStyle = hexToRgba('#FFFFFF', whiteFade);
      ctx.fill(invPath, 'evenodd');
      ctx.restore();
    }

    // 6. Render Solid / Hatch Fill Layer
    const shouldRenderFill =
      settings.layerFill && settings.fillStyle !== 'none' && fillProg > 0.01;

    if (shouldRenderFill) {
      const effectiveFillAlpha = (settings.fillAlpha / 100) * fillProg;
      ctx.save();
      if (settings.fillStyle === 'solid') {
        ctx.fillStyle = hexToRgba(fillColor, effectiveFillAlpha);
        ctx.fill(currentLogoPath, 'evenodd');

        if (
          settings.motionMode === 'pen-tool' &&
          settings.penToolPreset === 'blueprint'
        ) {
          ctx.strokeStyle = 'rgba(30, 64, 175, 0.25)';
          ctx.lineWidth = 14;
          ctx.stroke(currentLogoPath);
        }
      } else if (settings.fillStyle === 'hatch') {
        ctx.clip(currentLogoPath, 'evenodd');
        ctx.strokeStyle = hexToRgba(fillColor, effectiveFillAlpha);
        ctx.lineWidth = 1.25;
        const spacing = 5.5;
        ctx.beginPath();
        for (let d = -artH; d < artW + artH; d += spacing) {
          ctx.moveTo(d, 0);
          ctx.lineTo(d - artH, artH);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Render Diagonal Hatch Shading inside logo
    const showHatch =
      (settings.gridHatch ||
        (settings.motionMode === 'pen-tool' &&
          settings.penToolPreset === 'outline')) &&
      hatchProg > 0.01 &&
      settings.shadeOpacity > 0;

    if (showHatch) {
      ctx.save();
      ctx.clip(currentLogoPath, 'evenodd');
      const baseShade =
        settings.motionMode === 'pen-tool'
          ? Math.max(0.55, (settings.shadeOpacity / 100) * 2.4)
          : (settings.shadeOpacity / 100) * 1.9;
      const hatchAlpha = clamp01(baseShade * hatchProg);
      ctx.strokeStyle = hexToRgba(outlineColor, hatchAlpha);
      ctx.lineWidth =
        settings.motionMode === 'pen-tool' ? 1.15 : 1.05;
      const spacing = 6.0;
      ctx.beginPath();
      for (let d = -artH; d < artW + artH; d += spacing) {
        ctx.moveTo(d, 0);
        ctx.lineTo(d - artH, artH);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 8. Render Uncluttered Construction Guide Lines
    if (
      settings.layerGuides &&
      guidesProg > 0.01 &&
      guidesFadeOut > 0.01
    ) {
      const orderedGuides: GuideLine[] = [];
      const hList = settings.gridHorizontals ? geometry.horizontals : [];
      const vList = settings.gridVerticals ? geometry.verticals : [];
      const dList = settings.gridDiagonals ? geometry.diagonals : [];
      const tList = settings.gridTangents ? geometry.tangents : [];

      if (settings.guideOrder === 'rows-cols-diag') {
        orderedGuides.push(...hList, ...vList, ...dList, ...tList);
      } else if (settings.guideOrder === 'cols-rows-diag') {
        orderedGuides.push(...vList, ...hList, ...dList, ...tList);
      } else if (settings.guideOrder === 'diag-first') {
        orderedGuides.push(...dList, ...tList, ...hList, ...vList);
      } else {
        orderedGuides.push(...hList, ...vList, ...dList, ...tList);
      }

      const baseGuideColor = guidesColor;
      const gAlpha =
        (settings.guideAlpha / 100) *
        (settings.gridStrong ? 0.9 : 0.55) *
        guidesFadeOut;

      ctx.save();
      ctx.strokeStyle = hexToRgba(baseGuideColor, gAlpha);
      ctx.lineWidth = settings.guideLineWidth;

      if (
        settings.motionMode === 'clean' ||
        settings.motionMode === 'measure'
      ) {
        ctx.setLineDash([]);
      } else if (settings.guideLineStyle === 'dash-dot') {
        ctx.setLineDash([6, 3, 1.5, 3]);
      } else if (settings.guideLineStyle === 'dashed') {
        ctx.setLineDash([5, 4]);
      } else if (settings.guideLineStyle === 'dotted') {
        ctx.setLineDash([1.5, 3.5]);
      } else {
        ctx.setLineDash([]);
      }

      const totalGuides = Math.max(1, orderedGuides.length);
      orderedGuides.forEach((g, idx) => {
        const staggerWeight =
          settings.guideOrder === 'all-at-once'
            ? 0
            : clamp01(settings.stagger * 0.45) * (idx / totalGuides);
        const lineT = easeOutCubic(
          (guidesProg - staggerWeight) / Math.max(0.15, 1 - staggerWeight)
        );
        if (lineT <= 0.01) return;

        let sx = g.x1;
        let sy = g.y1;
        let ex = g.x2;
        let ey = g.y2;

        if (settings.guideDraw === 'from-one-end') {
          ex = g.x1 + (g.x2 - g.x1) * lineT;
          ey = g.y1 + (g.y2 - g.y1) * lineT;
        } else if (settings.guideDraw === 'from-center') {
          const mx = (g.x1 + g.x2) / 2;
          const my = (g.y1 + g.y2) / 2;
          sx = mx + (g.x1 - mx) * lineT;
          sy = my + (g.y1 - my) * lineT;
          ex = mx + (g.x2 - mx) * lineT;
          ey = my + (g.y2 - my) * lineT;
        } else if (settings.guideDraw === 'both-ends') {
          const mx = (g.x1 + g.x2) / 2;
          const my = (g.y1 + g.y2) / 2;
          ctx.beginPath();
          ctx.moveTo(g.x1, g.y1);
          ctx.lineTo(g.x1 + (mx - g.x1) * lineT, g.y1 + (my - g.y1) * lineT);
          ctx.moveTo(g.x2, g.y2);
          ctx.lineTo(g.x2 + (mx - g.x2) * lineT, g.y2 + (my - g.y2) * lineT);
          ctx.stroke();
          return;
        }

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      });

      ctx.restore();
    }

    // 9. Render Osculating Circles + Rotating Radius Hands + Clean/Measure Ratio Badges
    if (
      settings.layerGuides &&
      settings.gridCircles &&
      circlesProg > 0.01 &&
      guidesFadeOut > 0.01
    ) {
      const circleStrokeColor =
        settings.motionMode === 'measure' || settings.motionMode === 'clean'
          ? outlineColor
          : guidesColor;

      const cAlpha =
        (settings.guideAlpha / 100) *
        (settings.gridStrong ? 0.95 : 0.65) *
        guidesFadeOut;

      ctx.save();
      ctx.strokeStyle = hexToRgba(circleStrokeColor, cAlpha);
      ctx.lineWidth =
        settings.motionMode === 'clean' || settings.motionMode === 'measure'
          ? Math.max(1.1, settings.guideLineWidth * 1.2)
          : settings.guideLineWidth * 1.05;

      if (
        settings.motionMode === 'clean' ||
        settings.motionMode === 'measure'
      ) {
        ctx.setLineDash([]);
      } else if (settings.circleLineStyle === 'dashed') {
        ctx.setLineDash([4, 3]);
      } else if (settings.circleLineStyle === 'dotted') {
        ctx.setLineDash([1.5, 3]);
      } else {
        ctx.setLineDash([]);
      }

      const cCount = Math.max(1, geometry.circles.length);
      geometry.circles.forEach((c: OsculatingCircle, idx: number) => {
        const delay = clamp01(settings.stagger * 0.3) * (idx / cCount);
        const cT = easeOutCubic(
          (circlesProg - delay) / Math.max(0.2, 1 - delay)
        );
        if (cT <= 0.01) return;

        const startAngle = -Math.PI / 2;
        const endAngle = startAngle + Math.PI * 2 * cT;

        ctx.beginPath();
        ctx.arc(c.cx, c.cy, c.r, startAngle, endAngle);
        ctx.stroke();

        if (
          settings.motionMode === 'measure' ||
          settings.motionMode === 'clean'
        ) {
          ctx.save();
          ctx.setLineDash([]);
          const handAngle = endAngle;
          const hx = c.cx + Math.cos(handAngle) * c.r;
          const hy = c.cy + Math.sin(handAngle) * c.r;

          ctx.strokeStyle = hexToRgba(circleStrokeColor, cAlpha * 0.75);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(c.cx, c.cy);
          ctx.lineTo(hx, hy);
          ctx.stroke();

          ctx.fillStyle = hexToRgba(circleStrokeColor, cAlpha);
          ctx.beginPath();
          ctx.arc(c.cx, c.cy, 1.8, 0, Math.PI * 2);
          ctx.fill();

          if (settings.motionMode === 'measure') {
            ctx.fillStyle = hexToRgba(circleStrokeColor, cAlpha * 0.95);
            ctx.font = '600 9.5px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(c.ratioLabel, c.cx, c.cy - 7);
          } else if (
            settings.motionMode === 'clean' &&
            settings.cleanSizes &&
            cT > 0.35
          ) {
            const badgeAngle = Math.atan2(
              c.contactPoint.y - c.cy,
              c.contactPoint.x - c.cx
            );
            const bx = c.cx + Math.cos(badgeAngle) * (c.r * 0.78);
            const by = c.cy + Math.sin(badgeAngle) * (c.r * 0.78);
            const bw = 26;
            const bh = 14;

            ctx.fillStyle = hexToRgba(fillColor, guidesFadeOut);
            ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh);

            ctx.fillStyle = hexToRgba('#FFFFFF', guidesFadeOut);
            ctx.font = '600 9px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(c.ratioLabel, bx, by + 0.5);
          }
          ctx.restore();
        }
      });
      ctx.restore();
    }

    // 9b. In Clean mode with "sizes" enabled, draw the Top (16u) and Left (8u) Dimension Bars
    if (
      settings.motionMode === 'clean' &&
      settings.layerGuides &&
      settings.cleanSizes &&
      circlesProg > 0.15 &&
      guidesFadeOut > 0.01
    ) {
      const dimT = easeOutCubic((circlesProg - 0.15) / 0.5) * guidesFadeOut;
      const b = geometry.bounds;
      const barThickness = 11;
      const topY = Math.max(16, b.minY - 22);
      const leftX = Math.max(16, b.minX - 22);

      const widthSpan = b.width * easeOutCubic(dimT);
      const heightSpan = b.height * easeOutCubic(dimT);
      const ratioUnits = Math.max(
        1,
        Math.round((b.height / Math.max(1, b.width)) * 16)
      );

      ctx.save();
      ctx.globalAlpha = guidesFadeOut;

      ctx.fillStyle = fillColor;
      ctx.fillRect(
        b.cx - widthSpan / 2,
        topY - barThickness / 2,
        widthSpan,
        barThickness
      );
      if (dimT > 0.45) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('16u', b.cx, topY + 0.5);
      }

      ctx.fillStyle = fillColor;
      ctx.fillRect(
        leftX - barThickness / 2,
        b.cy - heightSpan / 2,
        barThickness,
        heightSpan
      );
      if (dimT > 0.45) {
        ctx.save();
        ctx.translate(leftX, b.cy);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${ratioUnits}u`, 0, 0.5);
        ctx.restore();
      }

      ctx.restore();
    }

    // 10. Render Vector Trace / Outline Layer (Scaled inversely by camZoom so close-up strokes stay razor-sharp!)
    if ((settings.layerOutline || settings.layerTrace) && traceProg > 0.01) {
      ctx.save();
      ctx.strokeStyle = hexToRgba(outlineColor, 0.96);
      ctx.lineWidth = settings.outlineWidth / Math.pow(camZoom, 0.52);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (traceProg >= 0.995) {
        ctx.stroke(currentLogoPath);
      } else {
        artboardPaths.forEach((sp, sIdx) => {
          const nCount = sp.nodes.length;
          if (nCount < 2) return;
          const localTrace = getSubPathLocalTrace(sIdx);
          if (localTrace <= 0.005) return;

          const totalSegs = sp.closed ? nCount : nCount - 1;
          const activeSegFloat = localTrace * totalSegs;
          const fullSegs = Math.floor(activeSegFloat);
          const partialT = activeSegFloat - fullSegs;

          ctx.beginPath();
          ctx.moveTo(sp.nodes[0].x, sp.nodes[0].y);

          for (let i = 0; i < fullSegs; i++) {
            const curr = sp.nodes[i];
            const next = sp.nodes[(i + 1) % nCount];
            const cp1 = getTransformedHandle(
              curr,
              curr.handleOut,
              handleTugProg,
              handleTwistRad
            );
            const cp2 = getTransformedHandle(
              next,
              next.handleIn,
              handleTugProg,
              handleTwistRad
            );
            ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, next.x, next.y);
          }

          if (fullSegs < totalSegs && partialT > 0.01) {
            const curr = sp.nodes[fullSegs];
            const next = sp.nodes[(fullSegs + 1) % nCount];
            const p0 = { x: curr.x, y: curr.y };
            const p1 = getTransformedHandle(
              curr,
              curr.handleOut,
              handleTugProg,
              handleTwistRad
            );
            const p2 = getTransformedHandle(
              next,
              next.handleIn,
              handleTugProg,
              handleTwistRad
            );
            const p3 = { x: next.x, y: next.y };
            // Exact de Casteljau subdivision for smooth partial cubic curve
            const q0 = {
              x: p0.x + (p1.x - p0.x) * partialT,
              y: p0.y + (p1.y - p0.y) * partialT,
            };
            const q1 = {
              x: p1.x + (p2.x - p1.x) * partialT,
              y: p1.y + (p2.y - p1.y) * partialT,
            };
            const q2 = {
              x: p2.x + (p3.x - p2.x) * partialT,
              y: p2.y + (p3.y - p2.y) * partialT,
            };
            const r0 = {
              x: q0.x + (q1.x - q0.x) * partialT,
              y: q0.y + (q1.y - q0.y) * partialT,
            };
            const r1 = {
              x: q1.x + (q2.x - q1.x) * partialT,
              y: q1.y + (q2.y - q1.y) * partialT,
            };
            const tip = {
              x: r0.x + (r1.x - r0.x) * partialT,
              y: r0.y + (r1.y - r0.y) * partialT,
            };
            ctx.bezierCurveTo(q0.x, q0.y, r0.x, r0.y, tip.x, tip.y);
          } else if (sp.closed && fullSegs >= totalSegs) {
            ctx.closePath();
          }
          ctx.stroke();
        });
      }
      ctx.restore();
    }

    // 11. Render Handles & Anchors (Compensated for camZoom so nodes/handles look razor-sharp during Pen tool zoom!)
    const showNodes =
      isInteractiveEdit ||
      ((settings.layerAnchors || settings.layerHandles) &&
        nodesProg > 0.02 &&
        (settings.motionMode === 'pen' ||
          settings.motionMode === 'pen-tool' ||
          settings.motionMode === 'clean'));

    if (showNodes) {
      const zoomScaleComp = 1 / Math.pow(camZoom, 0.55);
      const nSize = settings.nodeSize * zoomScaleComp;
      ctx.save();

      // In Pen tool "twist" preset, draw subtle hairline crosshairs at the focal anchor
      if (
        settings.motionMode === 'pen-tool' &&
        settings.penToolPreset === 'twist' &&
        effectiveP < 0.64 &&
        artboardPaths[0]?.nodes[0]
      ) {
        const refNode = artboardPaths[0].nodes[0];
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 0.6 * zoomScaleComp;
        ctx.beginPath();
        ctx.moveTo(-artW, refNode.y);
        ctx.lineTo(artW * 2, refNode.y);
        ctx.moveTo(refNode.x, -artH);
        ctx.lineTo(refNode.x, artH * 2);
        ctx.stroke();
        ctx.restore();
      }

      artboardPaths.forEach((sp, sIdx) => {
        const nCount = sp.nodes.length;
        if (nCount === 0) return;

        const localTrace = getSubPathLocalTrace(sIdx);
        const totalSegs = sp.closed ? nCount : Math.max(1, nCount - 1);
        const activeSegFloat = localTrace * totalSegs;
        const fullSegs = Math.floor(activeSegFloat);

        sp.nodes.forEach((node, nIdx) => {
          if (!isInteractiveEdit) {
            if (
              settings.motionMode === 'pen-tool' &&
              settings.penToolPreset === 'outline'
            ) {
              // In Pen tool Outline mode, anchor dots appear progressively as the pen traces past each vertex!
              if (localTrace <= 0.01 || nIdx > fullSegs) return;
            } else {
              const appearThreshold =
                settings.motionMode === 'pen-tool'
                  ? 0
                  : (nIdx / Math.max(1, nCount)) * 0.72;
              if (nodesProg < appearThreshold) return;
            }
          }

          const handleExtend =
            settings.motionMode === 'pen-tool' &&
            settings.penToolPreset === 'lime'
              ? Math.max(0.78, handleTugProg)
              : handleTugProg;

          const hInPt = getTransformedHandle(
            node,
            node.handleIn,
            handleExtend,
            handleTwistRad
          );
          const hOutPt = getTransformedHandle(
            node,
            node.handleOut,
            handleExtend,
            handleTwistRad
          );

          // In Pen tool Outline mode, show the active pen handle on the leading anchor currently being drawn (matching 00:00 and 00:04 of reference clip)
          // and keep completed nodes as clean anchor dots (or show handles when in Edit mode / Twist / Lime / Blueprint)
          const isLeadingActiveNode =
            !isInteractiveEdit &&
            settings.motionMode === 'pen-tool' &&
            settings.penToolPreset === 'outline' &&
            localTrace < 0.98 &&
            nIdx === fullSegs;

          const shouldDrawHandlesForNode =
            isInteractiveEdit ||
            (settings.layerHandles &&
              handleExtend > 0.02 &&
              settings.motionMode !== 'clean' &&
              (settings.motionMode !== 'pen-tool' ||
                settings.penToolPreset !== 'outline' ||
                isLeadingActiveNode));

          if (shouldDrawHandlesForNode) {
            const drawSingleHandle = (
              hx: number,
              hy: number,
              isHovered: boolean
            ) => {
              if (Math.hypot(hx - node.x, hy - node.y) < 2) return;
              ctx.strokeStyle = isHovered
                ? '#EA580C'
                : hexToRgba(pointsColor, 0.88);
              ctx.lineWidth = (isHovered ? 1.5 : 0.9) * zoomScaleComp;
              ctx.beginPath();
              ctx.moveTo(node.x, node.y);
              ctx.lineTo(hx, hy);
              ctx.stroke();

              const hRadius = Math.max(1.8 * zoomScaleComp, nSize * 0.52);
              ctx.beginPath();
              if (
                settings.motionMode === 'pen-tool' &&
                settings.penToolPreset === 'twist'
              ) {
                ctx.fillStyle = pointsColor;
                ctx.fillRect(
                  hx - hRadius * 0.85,
                  hy - hRadius * 0.85,
                  hRadius * 1.7,
                  hRadius * 1.7
                );
              } else if (
                settings.motionMode === 'pen-tool' ||
                settings.handleShape === 'solid'
              ) {
                ctx.fillStyle = isHovered ? '#EA580C' : pointsColor;
                ctx.arc(hx, hy, hRadius * 0.85, 0, Math.PI * 2);
                ctx.fill();
              } else if (settings.handleShape === 'ring') {
                ctx.fillStyle = bgColor;
                ctx.arc(hx, hy, hRadius, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = isHovered ? '#EA580C' : pointsColor;
                ctx.lineWidth = 1.15 * zoomScaleComp;
                ctx.stroke();
              } else {
                ctx.strokeStyle = isHovered ? '#EA580C' : pointsColor;
                ctx.lineWidth = 1.25 * zoomScaleComp;
                ctx.moveTo(hx - hRadius, hy - hRadius);
                ctx.lineTo(hx + hRadius, hy + hRadius);
                ctx.moveTo(hx + hRadius, hy - hRadius);
                ctx.lineTo(hx - hRadius, hy + hRadius);
                ctx.stroke();
              }
            };

            const isInHovered =
              hoveredTarget?.subPathIdx === sIdx &&
              hoveredTarget?.nodeIdx === nIdx &&
              hoveredTarget?.part === 'handleIn';
            const isOutHovered =
              hoveredTarget?.subPathIdx === sIdx &&
              hoveredTarget?.nodeIdx === nIdx &&
              hoveredTarget?.part === 'handleOut';

            if (isLeadingActiveNode) {
              // If the leading node is a straight corner, synthesize a short directional pull handle toward the next vertex just like in the reference clip (00:00)
              const nextNode = sp.nodes[(nIdx + 1) % nCount];
              const outDist = Math.hypot(hOutPt.x - node.x, hOutPt.y - node.y);
              if (outDist > 3) {
                drawSingleHandle(hOutPt.x, hOutPt.y, false);
              } else if (nextNode) {
                const dx = nextNode.x - node.x;
                const dy = nextNode.y - node.y;
                const dLen = Math.hypot(dx, dy);
                if (dLen > 4) {
                  const pullLen = Math.min(26 * zoomScaleComp, dLen * 0.25);
                  drawSingleHandle(
                    node.x - (dx / dLen) * pullLen,
                    node.y - (dy / dLen) * pullLen,
                    false
                  );
                }
              }
            } else {
              drawSingleHandle(hInPt.x, hInPt.y, isInHovered);
              drawSingleHandle(hOutPt.x, hOutPt.y, isOutHovered);
            }
          }

          // Draw Anchor Node
          if (settings.layerAnchors || isInteractiveEdit) {
            const isAnchorHovered =
              hoveredTarget?.subPathIdx === sIdx &&
              hoveredTarget?.nodeIdx === nIdx &&
              hoveredTarget?.part === 'anchor';

            const half = isAnchorHovered ? nSize * 0.72 : nSize * 0.52;
            ctx.fillStyle = isAnchorHovered ? '#EA580C' : pointsColor;
            ctx.strokeStyle = settings.outlineOnNodes ? bgColor : pointsColor;
            ctx.lineWidth =
              (settings.outlineOnNodes ? 1.4 : 1.0) * zoomScaleComp;

            ctx.beginPath();
            const useCircleAnchor =
              settings.motionMode === 'clean' ||
              (settings.motionMode === 'pen-tool' &&
                settings.penToolPreset === 'outline') ||
              settings.anchorShape === 'circle';

            if (useCircleAnchor) {
              ctx.arc(node.x, node.y, half * 0.85, 0, Math.PI * 2);
            } else if (settings.anchorShape === 'diamond') {
              ctx.moveTo(node.x, node.y - half * 1.25);
              ctx.lineTo(node.x + half * 1.25, node.y);
              ctx.lineTo(node.x, node.y + half * 1.25);
              ctx.lineTo(node.x - half * 1.25, node.y);
              ctx.closePath();
            } else {
              ctx.rect(node.x - half, node.y - half, half * 2, half * 2);
            }
            ctx.fill();
            if (settings.outlineOnNodes) {
              ctx.stroke();
            }
          }
        });
      });

      ctx.restore();
    }

    ctx.restore();
  }, [
    artW,
    artH,
    artboardPaths,
    geometry,
    settings,
    cameraKeyframes,
    progress,
    hoveredTarget,
    canvasRef,
  ]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full h-full overflow-hidden select-none">
      <div
        className="relative flex flex-col items-end"
        style={{ width: artW, height: artH + 24 }}
      >
        {/* Top-Right Metadata Badges: [Logo Name] [Aspect Ratio / Custom Size] */}
        <div className="flex items-center gap-1.5 mb-1">
          <span className="px-2 py-0.5 text-[11px] font-medium bg-[#E8E8E8] text-[#171717] leading-tight">
            {logoName}
          </span>
          <span className="px-2 py-0.5 text-[11px] font-mono tabular-nums bg-[#E8E8E8] text-[#171717] leading-tight">
            {settings.aspectRatio === 'custom'
              ? `${settings.customCanvasWidth} × ${settings.customCanvasHeight} px`
              : ASPECT_RATIO_LABELS[settings.aspectRatio]}
          </span>
        </div>

        {/* High-DPI Canvas Artboard */}
        <div
          className="relative overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
          style={{ width: artW, height: artH }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{ width: artW, height: artH }}
            className={`block ${
              settings.canvasMode === 'pen'
                ? 'cursor-crosshair'
                : settings.canvasMode === 'edit'
                  ? hoveredTarget
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-default'
                  : 'cursor-pointer'
            }`}
          />

          {settings.canvasMode !== 'play' && (
            <div className="absolute bottom-2.5 left-2.5 flex items-center gap-2 px-2.5 py-1 bg-[#171717]/85 text-white text-[11px] pointer-events-none">
              <span className="font-medium capitalize">
                {settings.canvasMode} Mode
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-neutral-300">
                {settings.canvasMode === 'edit'
                  ? 'Drag anchors or handles to reshape curves'
                  : 'Click to place anchors, drag for smooth handles, click first point to close'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
