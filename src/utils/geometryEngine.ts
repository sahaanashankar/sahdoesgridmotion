import {
  AnchorNode,
  BezierSubPath,
  ConstructionGeometry,
  GuideLine,
  OsculatingCircle,
  PenCheckItem,
  PenCheckReport,
  Point,
  ReachMode,
} from '../types/logoGrid';

/**
 * Evaluates a point on a cubic Bezier segment at parameter t in [0, 1].
 */
export function evalCubicPoint(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t: number
): Point {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: mt3 * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t3 * p3.x,
    y: mt3 * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t3 * p3.y,
  };
}

/**
 * First derivative B'(t) of a cubic Bezier segment.
 */
export function evalCubicDerivative1(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t: number
): Point {
  const mt = 1 - t;
  const a = 3 * mt * mt;
  const b = 6 * mt * t;
  const c = 3 * t * t;
  return {
    x: a * (p1.x - p0.x) + b * (p2.x - p1.x) + c * (p3.x - p2.x),
    y: a * (p1.y - p0.y) + b * (p2.y - p1.y) + c * (p3.y - p2.y),
  };
}

/**
 * Second derivative B''(t) of a cubic Bezier segment.
 */
export function evalCubicDerivative2(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t: number
): Point {
  const mt = 1 - t;
  return {
    x: 6 * mt * (p2.x - 2 * p1.x + p0.x) + 6 * t * (p3.x - 2 * p2.x + p1.x),
    y: 6 * mt * (p2.y - 2 * p1.y + p0.y) + 6 * t * (p3.y - 2 * p2.y + p1.y),
  };
}

/**
 * Transforms normalized 1000x1000 subpaths into artboard pixel coordinates.
 */
export function transformSubPathsToArtboard(
  subPaths: BezierSubPath[],
  artboardWidth: number,
  artboardHeight: number,
  markScalePercent: number
): BezierSubPath[] {
  const minDim = Math.min(artboardWidth, artboardHeight);
  const scale = (minDim * (markScalePercent / 100)) / 720;
  const cx = artboardWidth / 2;
  const cy = artHCenter(artboardHeight);

  return subPaths.map((sp) => ({
    ...sp,
    nodes: sp.nodes.map((n) => ({
      ...n,
      x: cx + (n.x - 500) * scale,
      y: cy + (n.y - 500) * scale,
      handleIn: {
        x: cx + (n.handleIn.x - 500) * scale,
        y: cy + (n.handleIn.y - 500) * scale,
      },
      handleOut: {
        x: cx + (n.handleOut.x - 500) * scale,
        y: cy + (n.handleOut.y - 500) * scale,
      },
    })),
  }));
}

function artHCenter(artboardHeight: number): number {
  return artboardHeight / 2;
}

/**
 * Clips an infinite line passing through (px, py) with direction (dx, dy) to a bounding rectangle.
 */
function clipLineToBox(
  px: number,
  py: number,
  dx: number,
  dy: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): { x1: number; y1: number; x2: number; y2: number } | null {
  const len = Math.hypot(dx, dy);
  if (len < 1e-5) return null;
  const ux = dx / len;
  const uy = dy / len;

  const tValues: number[] = [];
  if (Math.abs(ux) > 1e-6) {
    const tLeft = (minX - px) / ux;
    const yLeft = py + tLeft * uy;
    if (yLeft >= minY - 0.5 && yLeft <= maxY + 0.5) tValues.push(tLeft);

    const tRight = (maxX - px) / ux;
    const yRight = py + tRight * uy;
    if (yRight >= minY - 0.5 && yRight <= maxY + 0.5) tValues.push(tRight);
  }
  if (Math.abs(uy) > 1e-6) {
    const tTop = (minY - py) / uy;
    const xTop = px + tTop * ux;
    if (xTop >= minX - 0.5 && xTop <= maxX + 0.5) tValues.push(tTop);

    const tBottom = (maxY - py) / uy;
    const xBottom = px + tBottom * ux;
    if (xBottom >= minX - 0.5 && xBottom <= maxX + 0.5) tValues.push(tBottom);
  }

  if (tValues.length < 2) return null;
  tValues.sort((a, b) => a - b);
  const tMin = tValues[0];
  const tMax = tValues[tValues.length - 1];
  if (Math.abs(tMax - tMin) < 1) return null;

  return {
    x1: px + tMin * ux,
    y1: py + tMin * uy,
    x2: px + tMax * ux,
    y2: py + tMax * uy,
  };
}

/**
 * Smart structural geometry extractor:
 * Avoids crowded line spam by identifying only true geometric extrema, outer bounds,
 * primary symmetry axes, dominant diagonal inflection tangents, and primary lobe circles.
 */
export function extractConstructionGeometry(
  artboardPaths: BezierSubPath[],
  artboardWidth: number,
  artboardHeight: number,
  mergeToleranceUnits: number,
  circlesDensityPercent: number,
  reach: ReachMode
): ConstructionGeometry {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const rawHorizontals: Array<{ y: number; xOrigin: number; weight: number }> = [];
  const rawVerticals: Array<{ x: number; yOrigin: number; weight: number }> = [];
  const rawDiagonals: Array<{
    px: number;
    py: number;
    dx: number;
    dy: number;
    angle: number;
    weight: number;
  }> = [];
  const rawTangents: Array<{
    px: number;
    py: number;
    dx: number;
    dy: number;
    angle: number;
    weight: number;
  }> = [];
  const candidateCircles: OsculatingCircle[] = [];

  for (const sp of artboardPaths) {
    const nCount = sp.nodes.length;
    for (let i = 0; i < nCount; i++) {
      const curr = sp.nodes[i];
      const next = sp.nodes[(i + 1) % nCount];

      minX = Math.min(minX, curr.x);
      minY = Math.min(minY, curr.y);
      maxX = Math.max(maxX, curr.x);
      maxY = Math.max(maxY, curr.y);

      // Only add anchor horizontal/vertical if its handle sits flat/upright (true curve extreme)
      const outDx = curr.handleOut.x - curr.x;
      const outDy = curr.handleOut.y - curr.y;
      const inDx = curr.handleIn.x - curr.x;
      const inDy = curr.handleIn.y - curr.y;
      const outLen = Math.hypot(outDx, outDy);
      const inLen = Math.hypot(inDx, inDy);

      if (
        (outLen > 3 && Math.abs(outDy) < 2.5) ||
        (inLen > 3 && Math.abs(inDy) < 2.5)
      ) {
        rawHorizontals.push({ y: curr.y, xOrigin: curr.x, weight: 8 });
      }
      if (
        (outLen > 3 && Math.abs(outDx) < 2.5) ||
        (inLen > 3 && Math.abs(inDx) < 2.5)
      ) {
        rawVerticals.push({ x: curr.x, yOrigin: curr.y, weight: 8 });
      }

      if (i === nCount - 1 && !sp.closed) continue;

      const p0 = { x: curr.x, y: curr.y };
      const p1 = curr.handleOut;
      const p2 = next.handleIn;
      const p3 = { x: next.x, y: next.y };

      const segDist = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      if (segDist < 4) continue;

      const hOutLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const hInLen = Math.hypot(p2.x - p3.x, p2.y - p3.y);
      const isStraight = hOutLen < 1.5 && hInLen < 1.5;

      if (isStraight) {
        const dx = p3.x - p0.x;
        const dy = p3.y - p0.y;
        const ang = ((Math.atan2(dy, dx) * 180) / Math.PI + 180) % 180;
        if (Math.abs(dy) < 1.5 && segDist > 20) {
          rawHorizontals.push({ y: p0.y, xOrigin: (p0.x + p3.x) / 2, weight: segDist * 0.2 });
        } else if (Math.abs(dx) < 1.5 && segDist > 20) {
          rawVerticals.push({ x: p0.x, yOrigin: (p0.y + p3.y) / 2, weight: segDist * 0.2 });
        } else if ((ang > 12 && ang < 78) || (ang > 102 && ang < 168)) {
          rawDiagonals.push({
            px: (p0.x + p3.x) / 2,
            py: (p0.y + p3.y) / 2,
            dx,
            dy,
            angle: ang,
            weight: segDist * 1.4,
          });
        }
      } else {
        // Sample cubic curve for true extrema, inflection diagonals, and dominant lobe circles
        const sampleSteps = [0.25, 0.5, 0.75];
        let bestScore = 0;
        let bestCircle: OsculatingCircle | null = null;

        for (const t of sampleSteps) {
          const pt = evalCubicPoint(p0, p1, p2, p3, t);
          minX = Math.min(minX, pt.x);
          minY = Math.min(minY, pt.y);
          maxX = Math.max(maxX, pt.x);
          maxY = Math.max(maxY, pt.y);

          const d1 = evalCubicDerivative1(p0, p1, p2, p3, t);
          const d2 = evalCubicDerivative2(p0, p1, p2, p3, t);

          // True horizontal or vertical curve extremum
          if (Math.abs(d1.y) < 5 && Math.abs(d1.x) > 22) {
            rawHorizontals.push({ y: pt.y, xOrigin: pt.x, weight: 6 });
          }
          if (Math.abs(d1.x) < 5 && Math.abs(d1.y) > 22) {
            rawVerticals.push({ x: pt.x, yOrigin: pt.y, weight: 6 });
          }

          // Inflection / midpoint tangent
          if (t === 0.5) {
            const ang = ((Math.atan2(d1.y, d1.x) * 180) / Math.PI + 180) % 180;
            if ((ang > 20 && ang < 75) || (ang > 105 && ang < 160)) {
              rawDiagonals.push({
                px: pt.x,
                py: pt.y,
                dx: d1.x,
                dy: d1.y,
                angle: ang,
                weight: segDist,
              });
              rawTangents.push({
                px: pt.x,
                py: pt.y,
                dx: d1.x,
                dy: d1.y,
                angle: ang,
                weight: segDist,
              });
            }
          }

          // Osculating circle at peak curvature
          const cross = d1.x * d2.y - d1.y * d2.x;
          const speedSq = d1.x * d1.x + d1.y * d1.y;
          const speed = Math.sqrt(speedSq);
          if (speed > 1e-3 && Math.abs(cross) > 1e-3) {
            const radius = (speedSq * speed) / Math.abs(cross);
            const minAllowedR = Math.min(artboardWidth, artboardHeight) * 0.032;
            const maxAllowedR = Math.min(artboardWidth, artboardHeight) * 0.28;

            if (radius >= minAllowedR && radius <= maxAllowedR) {
              const sign = cross > 0 ? 1 : -1;
              const nx = (-d1.y / speed) * sign;
              const ny = (d1.x / speed) * sign;
              const cx = pt.x + nx * radius;
              const cy = pt.y + ny * radius;
              const score = (segDist * radius) / (1 + Math.abs(t - 0.5));

              if (score > bestScore) {
                bestScore = score;
                bestCircle = {
                  id: `circle-${sp.id}-${i}`,
                  cx,
                  cy,
                  r: radius,
                  contactPoint: pt,
                  ratioLabel: '1.0x',
                  importance: score,
                };
              }
            }
          }
        }

        if (bestCircle) {
          candidateCircles.push(bestCircle);
        }
      }
    }
  }

  if (!isFinite(minX)) {
    minX = artboardWidth * 0.25;
    minY = artboardHeight * 0.25;
    maxX = artboardWidth * 0.75;
    maxY = artboardHeight * 0.75;
  }

  const bounds = {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };

  // Always guarantee the 2 outer Horizontal bounding tangents and 2 outer Vertical bounding tangents + center axis
  rawHorizontals.push(
    { y: bounds.minY, xOrigin: bounds.cx, weight: 100 },
    { y: bounds.maxY, xOrigin: bounds.cx, weight: 100 }
  );
  rawVerticals.push(
    { x: bounds.minX, yOrigin: bounds.cy, weight: 100 },
    { x: bounds.maxX, yOrigin: bounds.cy, weight: 100 },
    { x: bounds.cx, yOrigin: bounds.cy, weight: 90 }
  );

  // Determine clipping box based on ReachMode
  let clipMinX = 0;
  let clipMinY = 0;
  let clipMaxX = artboardWidth;
  let clipMaxY = artboardHeight;

  if (reach === 'local-bounds') {
    const pad = Math.min(artboardWidth, artboardHeight) * 0.04;
    clipMinX = Math.max(0, bounds.minX - pad);
    clipMinY = Math.max(0, bounds.minY - pad);
    clipMaxX = Math.min(artboardWidth, bounds.maxX + pad);
    clipMaxY = Math.min(artboardHeight, bounds.maxY + pad);
  } else if (reach === 'overshoot') {
    const pad = Math.min(artboardWidth, artboardHeight) * 0.14;
    clipMinX = Math.max(0, bounds.minX - pad);
    clipMinY = Math.max(0, bounds.minY - pad);
    clipMaxX = Math.min(artboardWidth, bounds.maxX + pad);
    clipMaxY = Math.min(artboardHeight, bounds.maxY + pad);
  }

  // Enforce generous minimum spacing so horizontal and vertical lines NEVER look crowded!
  const minHSpacing = Math.max(
    bounds.height * 0.22,
    Math.max(18, mergeToleranceUnits * 24)
  );
  const minVSpacing = Math.max(
    bounds.width * 0.20,
    Math.max(18, mergeToleranceUnits * 24)
  );

  // Select top-weighted Horizontals that respect minHSpacing (max 4 lines)
  rawHorizontals.sort((a, b) => b.weight - a.weight);
  const chosenH: Array<{ y: number; xOrigin: number; weight: number }> = [];
  for (const h of rawHorizontals) {
    if (chosenH.length >= 4) break;
    if (chosenH.every((ex) => Math.abs(ex.y - h.y) >= minHSpacing)) {
      chosenH.push(h);
    }
  }
  chosenH.sort((a, b) => a.y - b.y);

  const horizontals: GuideLine[] = chosenH.map((h, idx) => ({
    id: `h-${idx}`,
    kind: 'horizontal',
    x1: clipMinX,
    y1: h.y,
    x2: clipMaxX,
    y2: h.y,
    anchorOrigin: { x: h.xOrigin, y: h.y },
    angleDeg: 0,
    priority: h.weight,
  }));

  // Select top-weighted Verticals that respect minVSpacing (max 5 lines)
  rawVerticals.sort((a, b) => b.weight - a.weight);
  const chosenV: Array<{ x: number; yOrigin: number; weight: number }> = [];
  for (const v of rawVerticals) {
    if (chosenV.length >= 5) break;
    if (chosenV.every((ex) => Math.abs(ex.x - v.x) >= minVSpacing)) {
      chosenV.push(v);
    }
  }
  chosenV.sort((a, b) => a.x - b.x);

  const verticals: GuideLine[] = chosenV.map((v, idx) => ({
    id: `v-${idx}`,
    kind: 'vertical',
    x1: v.x,
    y1: clipMinY,
    x2: v.x,
    y2: clipMaxY,
    anchorOrigin: { x: v.x, y: v.yOrigin },
    angleDeg: 90,
    priority: v.weight,
  }));

  // Cluster Diagonals (keep only the 2 to 4 dominant structural diagonals)
  rawDiagonals.sort((a, b) => b.weight - a.weight);
  const diagonals: GuideLine[] = [];
  for (const d of rawDiagonals) {
    const clipped = clipLineToBox(
      d.px,
      d.py,
      d.dx,
      d.dy,
      clipMinX,
      clipMinY,
      clipMaxX,
      clipMaxY
    );
    if (!clipped) continue;

    const isDuplicate = diagonals.some((existing) => {
      const angDiff = Math.abs(existing.angleDeg - d.angle);
      if (angDiff > 8 && Math.abs(angDiff - 180) > 8) return false;
      const ldx = existing.x2 - existing.x1;
      const ldy = existing.y2 - existing.y1;
      const llen = Math.hypot(ldx, ldy);
      if (llen < 1) return false;
      const dist =
        Math.abs((d.px - existing.x1) * ldy - (d.py - existing.y1) * ldx) /
        llen;
      return dist <= Math.max(36, mergeToleranceUnits * 28);
    });

    if (!isDuplicate && diagonals.length < 4) {
      diagonals.push({
        id: `d-${diagonals.length}`,
        kind: 'diagonal',
        x1: clipped.x1,
        y1: clipped.y1,
        x2: clipped.x2,
        y2: clipped.y2,
        anchorOrigin: { x: d.px, y: d.py },
        angleDeg: d.angle,
        priority: d.weight,
      });
    }
  }

  // Cluster Tangents (max 4 clean tangents)
  rawTangents.sort((a, b) => b.weight - a.weight);
  const tangents: GuideLine[] = [];
  for (const t of rawTangents) {
    const clipped = clipLineToBox(
      t.px,
      t.py,
      t.dx,
      t.dy,
      clipMinX,
      clipMinY,
      clipMaxX,
      clipMaxY
    );
    if (!clipped) continue;
    if (tangents.length < 4) {
      tangents.push({
        id: `t-${tangents.length}`,
        kind: 'tangent',
        x1: clipped.x1,
        y1: clipped.y1,
        x2: clipped.x2,
        y2: clipped.y2,
        anchorOrigin: { x: t.px, y: t.py },
        angleDeg: t.angle,
        priority: t.weight,
      });
    }
  }

  // Deduplicate and rank Osculating Circles so only primary lobe circles appear (max 6)
  const dedupedCircles: OsculatingCircle[] = [];
  candidateCircles.sort((a, b) => b.importance - a.importance);

  const minCircleCenterDist = Math.min(bounds.width, bounds.height) * 0.14;
  for (const c of candidateCircles) {
    // Ensure circle stays reasonably within or near the mark's bounding envelope
    if (
      c.cx - c.r < bounds.minX - bounds.width * 0.22 ||
      c.cx + c.r > bounds.maxX + bounds.width * 0.22 ||
      c.cy - c.r < bounds.minY - bounds.height * 0.22 ||
      c.cy + c.r > bounds.maxY + bounds.height * 0.22
    ) {
      continue;
    }

    const exists = dedupedCircles.some(
      (ex) =>
        Math.hypot(ex.cx - c.cx, ex.cy - c.cy) < minCircleCenterDist &&
        Math.abs(ex.r - c.r) < Math.max(ex.r, c.r) * 0.35
    );
    if (!exists && dedupedCircles.length < 6) {
      dedupedCircles.push(c);
    }
  }

  const maxR = dedupedCircles.reduce((m, c) => Math.max(m, c.r), 1);
  const maxCirclesToKeep = Math.max(
    0,
    Math.ceil((dedupedCircles.length * circlesDensityPercent) / 100)
  );
  const finalCircles = dedupedCircles
    .slice(0, maxCirclesToKeep)
    .map((c, idx) => {
      const rawRatio = c.r / maxR;
      const snapped = Math.max(0.2, Math.round(rawRatio * 10) / 10);
      return {
        ...c,
        ratioLabel: `${snapped.toFixed(1)}x`,
        importance: 1 - idx / Math.max(1, dedupedCircles.length),
      };
    });

  return {
    horizontals,
    verticals,
    diagonals,
    tangents,
    circles: finalCircles,
    bounds,
  };
}

/**
 * Smart Physics Auto-Optimizer:
 * Automatically snaps near-horizontal/vertical handles to true 0°/90° extremes,
 * aligns near-smooth kinks into collinear smooth points, and removes redundant collinear nodes.
 */
export function autoOptimizeSubPaths(
  subPaths: BezierSubPath[]
): BezierSubPath[] {
  return subPaths.map((sp) => {
    // 1. Remove redundant points in the middle of straight runs
    const filteredNodes = sp.nodes.filter((curr, i, arr) => {
      if (arr.length <= 3) return true;
      const prev = arr[(i - 1 + arr.length) % arr.length];
      const next = arr[(i + 1) % arr.length];
      const inLen = Math.hypot(
        curr.handleIn.x - curr.x,
        curr.handleIn.y - curr.y
      );
      const outLen = Math.hypot(
        curr.handleOut.x - curr.x,
        curr.handleOut.y - curr.y
      );
      if (inLen > 1.5 || outLen > 1.5) return true;
      const prevOut = Math.hypot(
        prev.handleOut.x - prev.x,
        prev.handleOut.y - prev.y
      );
      const nextIn = Math.hypot(
        next.handleIn.x - next.x,
        next.handleIn.y - next.y
      );
      if (prevOut > 1.5 || nextIn > 1.5) return true;

      const v1x = curr.x - prev.x;
      const v1y = curr.y - prev.y;
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 > 2 && l2 > 2) {
        const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);
        if (dot > 0.996) return false; // Remove redundant collinear node
      }
      return true;
    });

    // 2. Snap near-axis handles and smooth out accidental kinks
    const optimizedNodes: AnchorNode[] = filteredNodes.map((node) => {
      let hxIn = node.handleIn.x - node.x;
      let hyIn = node.handleIn.y - node.y;
      let hxOut = node.handleOut.x - node.x;
      let hyOut = node.handleOut.y - node.y;

      const snapToAxisIfClose = (dx: number, dy: number) => {
        const len = Math.hypot(dx, dy);
        if (len <= 2.0) return { dx, dy };
        const angDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        const absAng = Math.abs(angDeg);
        // Snap within 18 deg of horizontal or vertical
        if (absAng <= 18) return { dx: len, dy: 0 };
        if (absAng >= 162) return { dx: -len, dy: 0 };
        if (Math.abs(absAng - 90) <= 18) {
          return { dx: 0, dy: angDeg > 0 ? len : -len };
        }
        return { dx, dy };
      };

      const snappedIn = snapToAxisIfClose(hxIn, hyIn);
      const snappedOut = snapToAxisIfClose(hxOut, hyOut);
      hxIn = snappedIn.dx;
      hyIn = snappedIn.dy;
      hxOut = snappedOut.dx;
      hyOut = snappedOut.dy;

      // Fix near-smooth kinks by making nearly-opposite handles collinear
      const inLen = Math.hypot(hxIn, hyIn);
      const outLen = Math.hypot(hxOut, hyOut);
      if (inLen > 2.0 && outLen > 2.0) {
        const dot = (hxIn * hxOut + hyIn * hyOut) / (inLen * outLen);
        const angleBetween =
          (Math.acos(Math.min(1, Math.max(-1, dot))) * 180) / Math.PI;
        if (angleBetween >= 150 && angleBetween < 179.9) {
          // Align handleIn opposite to handleOut
          hxIn = -(hxOut / outLen) * inLen;
          hyIn = -(hyOut / outLen) * inLen;
        }
      }

      return {
        ...node,
        type: inLen > 2 && outLen > 2 ? 'smooth' : node.type,
        handleIn: { x: node.x + hxIn, y: node.y + hyIn },
        handleOut: { x: node.x + hxOut, y: node.y + hyOut },
      };
    });

    return {
      ...sp,
      nodes: optimizedNodes,
    };
  });
}

/**
 * Performs live vector geometry auditing for the "pen check" section in the Right Sidebar.
 */
export function computePenCheck(subPaths: BezierSubPath[]): PenCheckReport {
  let diagonalHandlesCount = 0;
  let unbalancedHandlesCount = 0;
  let nearSmoothKinksCount = 0;
  let redundantPointsCount = 0;
  let openPathsCount = 0;

  const isAxisAligned = (dx: number, dy: number): boolean => {
    const ang = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI) % 90;
    return ang < 3.5 || ang > 86.5;
  };

  for (const sp of subPaths) {
    if (!sp.closed) openPathsCount += 1;
    const nodes = sp.nodes;
    const len = nodes.length;

    for (let i = 0; i < len; i++) {
      const prev: AnchorNode = nodes[(i - 1 + len) % len];
      const curr: AnchorNode = nodes[i];
      const next: AnchorNode = nodes[(i + 1) % len];

      const inDx = curr.handleIn.x - curr.x;
      const inDy = curr.handleIn.y - curr.y;
      const outDx = curr.handleOut.x - curr.x;
      const outDy = curr.handleOut.y - curr.y;

      const inLen = Math.hypot(inDx, inDy);
      const outLen = Math.hypot(outDx, outDy);

      if (inLen > 2.0 && !isAxisAligned(inDx, inDy)) {
        diagonalHandlesCount += 1;
      }
      if (outLen > 2.0 && !isAxisAligned(outDx, outDy)) {
        diagonalHandlesCount += 1;
      }

      if (inLen > 2.0 && outLen > 2.0) {
        const ratio = Math.max(inLen, outLen) / Math.min(inLen, outLen);
        if (ratio > 3.4) {
          unbalancedHandlesCount += 1;
        }

        const dot = (inDx * outDx + inDy * outDy) / (inLen * outLen);
        const angleBetweenDeg =
          (Math.acos(Math.min(1, Math.max(-1, dot))) * 180) / Math.PI;
        if (angleBetweenDeg >= 158 && angleBetweenDeg <= 177.5) {
          nearSmoothKinksCount += 1;
        }
      }

      if (len >= 3 && inLen <= 1.5 && outLen <= 1.5) {
        const prevOutLen = Math.hypot(
          prev.handleOut.x - prev.x,
          prev.handleOut.y - prev.y
        );
        const nextInLen = Math.hypot(
          next.handleIn.x - next.x,
          next.handleIn.y - next.y
        );
        if (prevOutLen <= 1.5 && nextInLen <= 1.5) {
          const v1x = curr.x - prev.x;
          const v1y = curr.y - prev.y;
          const v2x = next.x - curr.x;
          const v2y = next.y - curr.y;
          const l1 = Math.hypot(v1x, v1y);
          const l2 = Math.hypot(v2x, v2y);
          if (l1 > 2 && l2 > 2) {
            const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);
            if (dot > 0.996) {
              redundantPointsCount += 1;
            }
          }
        }
      }
    }
  }

  const items: PenCheckItem[] = [];

  if (diagonalHandlesCount > 0) {
    items.push({
      id: 'diagonal-handles',
      status: 'warn',
      boldText: `${diagonalHandlesCount} diagonal handle${diagonalHandlesCount === 1 ? '' : 's'}.`,
      detailText:
        "Move those anchors to the curve's extremes so handles run horizontal or vertical.",
    });
  } else {
    items.push({
      id: 'diagonal-handles',
      status: 'pass',
      boldText: 'All handles at curve extremes.',
    });
  }

  if (unbalancedHandlesCount > 0) {
    items.push({
      id: 'handle-balance',
      status: 'warn',
      boldText: `${unbalancedHandlesCount} uneven handle pair${unbalancedHandlesCount === 1 ? '' : 's'}.`,
      detailText: 'Share the pull more evenly between neighbouring handles.',
    });
  } else {
    items.push({
      id: 'handle-balance',
      status: 'pass',
      boldText: 'Handle lengths balanced.',
    });
  }

  if (nearSmoothKinksCount > 0) {
    items.push({
      id: 'kinks',
      status: 'warn',
      boldText: `${nearSmoothKinksCount} near-smooth kink${nearSmoothKinksCount === 1 ? '' : 's'}.`,
      detailText:
        'The two handles almost line up. Align them for a smooth point or break them on purpose.',
    });
  } else {
    items.push({
      id: 'kinks',
      status: 'pass',
      boldText: 'No accidental kinks.',
      detailText: 'Smooth points line up cleanly.',
    });
  }

  if (redundantPointsCount > 0) {
    items.push({
      id: 'redundant-points',
      status: 'warn',
      boldText: `${redundantPointsCount} redundant point${redundantPointsCount === 1 ? '' : 's'}`,
      detailText: 'in the middle of a straight run. Remove them.',
    });
  } else {
    items.push({
      id: 'redundant-points',
      status: 'pass',
      boldText: 'No redundant points on straight runs.',
    });
  }

  if (openPathsCount > 0) {
    items.push({
      id: 'path-closure',
      status: 'warn',
      boldText: `${openPathsCount} open path${openPathsCount === 1 ? '' : 's'}.`,
      detailText: 'Close shapes on the first anchor.',
    });
  } else {
    items.push({
      id: 'path-closure',
      status: 'pass',
      boldText: 'All paths closed.',
    });
  }

  return {
    diagonalHandlesCount,
    unbalancedHandlesCount,
    nearSmoothKinksCount,
    redundantPointsCount,
    openPathsCount,
    items,
  };
}
