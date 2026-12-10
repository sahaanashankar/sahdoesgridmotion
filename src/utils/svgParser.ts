import { AnchorNode, BezierSubPath, Point } from '../types/logoGrid';

let nodeCounter = 0;
function nextId(prefix = 'node'): string {
  nodeCounter += 1;
  return `${prefix}-${nodeCounter}`;
}

/**
 * Convert an SVG arc (x1, y1) -> (x2, y2) into one or more Cubic Bezier segments.
 */
function arcToCubicCurves(
  x1: number,
  y1: number,
  rxInput: number,
  ryInput: number,
  angleDeg: number,
  largeArcFlag: number,
  sweepFlag: number,
  x2: number,
  y2: number
): Array<{ cp1: Point; cp2: Point; end: Point }> {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxInput);
  let ry = Math.abs(ryInput);
  if (rx === 0 || ry === 0) {
    return [{ cp1: { x: x1, y: y1 }, cp2: { x: x2, y: y2 }, end: { x: x2, y: y2 } }];
  }

  const phi = (angleDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  let rxSq = rx * rx;
  let rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;

  const radCheck = x1pSq / rxSq + y1pSq / rySq;
  if (radCheck > 1) {
    const scale = Math.sqrt(radCheck);
    rx *= scale;
    ry *= scale;
    rxSq = rx * rx;
    rySq = ry * ry;
  }

  const sign = largeArcFlag === sweepFlag ? -1 : 1;
  const num = Math.max(0, rxSq * rySq - rxSq * y1pSq - rySq * x1pSq);
  const den = rxSq * y1pSq + rySq * x1pSq;
  const coef = sign * Math.sqrt(den === 0 ? 0 : num / den);

  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vectorAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.sqrt(ux * ux + uy * uy) * Math.sqrt(vx * vx + vy * vy);
    const ang = Math.acos(Math.min(1, Math.max(-1, len === 0 ? 1 : dot / len)));
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };

  const theta1 = vectorAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vectorAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );

  if (!sweepFlag && dTheta > 0) dTheta -= 2 * Math.PI;
  else if (sweepFlag && dTheta < 0) dTheta += 2 * Math.PI;

  const segments = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const delta = dTheta / segments;
  const alpha = (4 / 3) * Math.tan(delta / 4);

  const curves: Array<{ cp1: Point; cp2: Point; end: Point }> = [];
  let t = theta1;

  for (let i = 0; i < segments; i++) {
    const cosT1 = Math.cos(t);
    const sinT1 = Math.sin(t);
    const cosT2 = Math.cos(t + delta);
    const sinT2 = Math.sin(t + delta);

    const p1x = cx + rx * cosT1 * cosPhi - ry * sinT1 * sinPhi;
    const p1y = cy + rx * cosT1 * sinPhi + ry * sinT1 * cosPhi;

    const p2x = cx + rx * cosT2 * cosPhi - ry * sinT2 * sinPhi;
    const p2y = cy + rx * cosT2 * sinPhi + ry * sinT2 * cosPhi;

    const dx1 = -rx * sinT1 * cosPhi - ry * cosT1 * sinPhi;
    const dy1 = -rx * sinT1 * sinPhi + ry * cosT1 * cosPhi;

    const dx2v = -rx * sinT2 * cosPhi - ry * cosT2 * sinPhi;
    const dy2v = -rx * sinT2 * sinPhi + ry * cosT2 * cosPhi;

    curves.push({
      cp1: { x: p1x + alpha * dx1, y: p1y + alpha * dy1 },
      cp2: { x: p2x - alpha * dx2v, y: p2y - alpha * dy2v },
      end: { x: p2x, y: p2y },
    });

    t += delta;
  }

  return curves;
}

/**
 * Parses an SVG path `d` attribute into an array of BezierSubPaths.
 */
export function parseSvgPathData(d: string): BezierSubPath[] {
  const subPaths: BezierSubPath[] = [];
  const tokenRegex = /([a-zA-Z])|([-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?)/g;
  const tokens: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(d)) !== null) {
    tokens.push(match[0]);
  }

  let idx = 0;
  let currentSubPath: BezierSubPath | null = null;
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;
  let lastCmd = '';
  let lastCtrlX = 0;
  let lastCtrlY = 0;

  const isCommand = (t: string) => /^[a-zA-Z]$/.test(t);
  const readNum = (): number => {
    if (idx >= tokens.length) return 0;
    return parseFloat(tokens[idx++]);
  };

  const ensureSubPath = (x: number, y: number) => {
    if (!currentSubPath) {
      currentSubPath = {
        id: nextId('subpath'),
        closed: false,
        nodes: [
          {
            id: nextId('anchor'),
            x,
            y,
            handleIn: { x, y },
            handleOut: { x, y },
            type: 'corner',
          },
        ],
      };
      subPaths.push(currentSubPath);
    }
  };

  const addCubicSegment = (cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number) => {
    ensureSubPath(curX, curY);
    const nodes = currentSubPath!.nodes;
    const prevNode = nodes[nodes.length - 1];
    prevNode.handleOut = { x: cp1x, y: cp1y };

    // Determine if prevNode is smooth
    const inDx = prevNode.x - prevNode.handleIn.x;
    const inDy = prevNode.y - prevNode.handleIn.y;
    const outDx = prevNode.handleOut.x - prevNode.x;
    const outDy = prevNode.handleOut.y - prevNode.y;
    const inLen = Math.hypot(inDx, inDy);
    const outLen = Math.hypot(outDx, outDy);
    if (inLen > 0.5 && outLen > 0.5) {
      const dot = (inDx * outDx + inDy * outDy) / (inLen * outLen);
      if (dot > 0.96) prevNode.type = 'smooth';
    }

    nodes.push({
      id: nextId('anchor'),
      x,
      y,
      handleIn: { x: cp2x, y: cp2y },
      handleOut: { x, y },
      type: Math.hypot(x - cp2x, y - cp2y) > 0.5 ? 'smooth' : 'corner',
    });

    curX = x;
    curY = y;
  };

  while (idx < tokens.length) {
    let cmd = tokens[idx];
    if (isCommand(cmd)) {
      idx++;
    } else {
      // Implicit repeat command
      if (lastCmd === 'M') cmd = 'L';
      else if (lastCmd === 'm') cmd = 'l';
      else cmd = lastCmd;
    }

    switch (cmd) {
      case 'M':
      case 'm': {
        const rx = readNum();
        const ry = readNum();
        curX = cmd === 'm' ? curX + rx : rx;
        curY = cmd === 'm' ? curY + ry : ry;
        startX = curX;
        startY = curY;
        currentSubPath = {
          id: nextId('subpath'),
          closed: false,
          nodes: [
            {
              id: nextId('anchor'),
              x: curX,
              y: curY,
              handleIn: { x: curX, y: curY },
              handleOut: { x: curX, y: curY },
              type: 'corner',
            },
          ],
        };
        subPaths.push(currentSubPath);
        lastCtrlX = curX;
        lastCtrlY = curY;
        break;
      }

      case 'L':
      case 'l': {
        const rx = readNum();
        const ry = readNum();
        const nx = cmd === 'l' ? curX + rx : rx;
        const ny = cmd === 'l' ? curY + ry : ry;
        addCubicSegment(curX, curY, nx, ny, nx, ny);
        lastCtrlX = nx;
        lastCtrlY = ny;
        break;
      }

      case 'H':
      case 'h': {
        const rx = readNum();
        const nx = cmd === 'h' ? curX + rx : rx;
        addCubicSegment(curX, curY, nx, curY, nx, curY);
        lastCtrlX = nx;
        lastCtrlY = curY;
        break;
      }

      case 'V':
      case 'v': {
        const ry = readNum();
        const ny = cmd === 'v' ? curY + ry : ry;
        addCubicSegment(curX, curY, curX, ny, curX, ny);
        lastCtrlX = curX;
        lastCtrlY = ny;
        break;
      }

      case 'C':
      case 'c': {
        const x1 = readNum();
        const y1 = readNum();
        const x2 = readNum();
        const y2 = readNum();
        const x = readNum();
        const y = readNum();
        const cp1x = cmd === 'c' ? curX + x1 : x1;
        const cp1y = cmd === 'c' ? curY + y1 : y1;
        const cp2x = cmd === 'c' ? curX + x2 : x2;
        const cp2y = cmd === 'c' ? curY + y2 : y2;
        const nx = cmd === 'c' ? curX + x : x;
        const ny = cmd === 'c' ? curY + y : y;
        addCubicSegment(cp1x, cp1y, cp2x, cp2y, nx, ny);
        lastCtrlX = cp2x;
        lastCtrlY = cp2y;
        break;
      }

      case 'S':
      case 's': {
        const x2 = readNum();
        const y2 = readNum();
        const x = readNum();
        const y = readNum();
        const hasPrevCubic = ['C', 'c', 'S', 's'].includes(lastCmd);
        const cp1x = hasPrevCubic ? 2 * curX - lastCtrlX : curX;
        const cp1y = hasPrevCubic ? 2 * curY - lastCtrlY : curY;
        const cp2x = cmd === 's' ? curX + x2 : x2;
        const cp2y = cmd === 's' ? curY + y2 : y2;
        const nx = cmd === 's' ? curX + x : x;
        const ny = cmd === 's' ? curY + y : y;
        addCubicSegment(cp1x, cp1y, cp2x, cp2y, nx, ny);
        lastCtrlX = cp2x;
        lastCtrlY = cp2y;
        break;
      }

      case 'Q':
      case 'q': {
        const x1 = readNum();
        const y1 = readNum();
        const x = readNum();
        const y = readNum();
        const qx = cmd === 'q' ? curX + x1 : x1;
        const qy = cmd === 'q' ? curY + y1 : y1;
        const nx = cmd === 'q' ? curX + x : x;
        const ny = cmd === 'q' ? curY + y : y;
        const cp1x = curX + (2 / 3) * (qx - curX);
        const cp1y = curY + (2 / 3) * (qy - curY);
        const cp2x = nx + (2 / 3) * (qx - nx);
        const cp2y = ny + (2 / 3) * (qy - ny);
        addCubicSegment(cp1x, cp1y, cp2x, cp2y, nx, ny);
        lastCtrlX = qx;
        lastCtrlY = qy;
        break;
      }

      case 'T':
      case 't': {
        const x = readNum();
        const y = readNum();
        const hasPrevQuad = ['Q', 'q', 'T', 't'].includes(lastCmd);
        const qx = hasPrevQuad ? 2 * curX - lastCtrlX : curX;
        const qy = hasPrevQuad ? 2 * curY - lastCtrlY : curY;
        const nx = cmd === 't' ? curX + x : x;
        const ny = cmd === 't' ? curY + y : y;
        const cp1x = curX + (2 / 3) * (qx - curX);
        const cp1y = curY + (2 / 3) * (qy - curY);
        const cp2x = nx + (2 / 3) * (qx - nx);
        const cp2y = ny + (2 / 3) * (qy - ny);
        addCubicSegment(cp1x, cp1y, cp2x, cp2y, nx, ny);
        lastCtrlX = qx;
        lastCtrlY = qy;
        break;
      }

      case 'A':
      case 'a': {
        const rx = readNum();
        const ry = readNum();
        const rot = readNum();
        const large = readNum();
        const sweep = readNum();
        const x = readNum();
        const y = readNum();
        const nx = cmd === 'a' ? curX + x : x;
        const ny = cmd === 'a' ? curY + y : y;
        const curves = arcToCubicCurves(curX, curY, rx, ry, rot, large, sweep, nx, ny);
        for (const c of curves) {
          addCubicSegment(c.cp1.x, c.cp1.y, c.cp2.x, c.cp2.y, c.end.x, c.end.y);
        }
        lastCtrlX = curX;
        lastCtrlY = curY;
        break;
      }

      case 'Z':
      case 'z': {
        if (currentSubPath && currentSubPath.nodes.length > 1) {
          currentSubPath.closed = true;
          const nodes = currentSubPath.nodes;
          const first = nodes[0];
          const last = nodes[nodes.length - 1];
          // Merge last node into first node if they share virtually the same position
          if (Math.hypot(first.x - last.x, first.y - last.y) < 1.5 && nodes.length > 2) {
            first.handleIn = { ...last.handleIn };
            nodes.pop();
          }
          // Check smoothness at first node
          const inDx = first.x - first.handleIn.x;
          const inDy = first.y - first.handleIn.y;
          const outDx = first.handleOut.x - first.x;
          const outDy = first.handleOut.y - first.y;
          const inLen = Math.hypot(inDx, inDy);
          const outLen = Math.hypot(outDx, outDy);
          if (inLen > 0.5 && outLen > 0.5) {
            const dot = (inDx * outDx + inDy * outDy) / (inLen * outLen);
            if (dot > 0.96) first.type = 'smooth';
          }
        }
        curX = startX;
        curY = startY;
        lastCtrlX = curX;
        lastCtrlY = curY;
        break;
      }

      default:
        idx++;
        break;
    }

    lastCmd = cmd;
  }

  return subPaths.filter((sp) => sp.nodes.length >= 2);
}

/**
 * Normalizes an array of BezierSubPaths so their bounding box fits cleanly centered
 * inside a 1000x1000 canonical coordinate system (spanning roughly 760u of the 1000u box).
 */
export function normalizeSubPaths(subPaths: BezierSubPath[], targetSpan = 720): BezierSubPath[] {
  if (subPaths.length === 0) return [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const sp of subPaths) {
    for (const n of sp.nodes) {
      minX = Math.min(minX, n.x, n.handleIn.x, n.handleOut.x);
      minY = Math.min(minY, n.y, n.handleIn.y, n.handleOut.y);
      maxX = Math.max(maxX, n.x, n.handleIn.x, n.handleOut.x);
      maxY = Math.max(maxY, n.y, n.handleIn.y, n.handleOut.y);
    }
  }

  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const scale = targetSpan / Math.max(width, height);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return subPaths.map((sp) => ({
    ...sp,
    nodes: sp.nodes.map((n) => ({
      ...n,
      x: 500 + (n.x - cx) * scale,
      y: 500 + (n.y - cy) * scale,
      handleIn: {
        x: 500 + (n.handleIn.x - cx) * scale,
        y: 500 + (n.handleIn.y - cy) * scale,
      },
      handleOut: {
        x: 500 + (n.handleOut.x - cx) * scale,
        y: 500 + (n.handleOut.y - cy) * scale,
      },
    })),
  }));
}

/**
 * Parses a full SVG document string (including <path>, <circle>, <ellipse>, <rect>, <polygon>, <polyline>)
 * into normalized BezierSubPaths.
 */
export function parseSvgDocument(svgText: string): BezierSubPath[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const allSubPaths: BezierSubPath[] = [];

  // 1. <path> elements
  doc.querySelectorAll('path').forEach((el) => {
    const d = el.getAttribute('d');
    if (d) {
      allSubPaths.push(...parseSvgPathData(d));
    }
  });

  // 2. <circle> elements
  doc.querySelectorAll('circle').forEach((el) => {
    const cx = parseFloat(el.getAttribute('cx') || '0');
    const cy = parseFloat(el.getAttribute('cy') || '0');
    const r = parseFloat(el.getAttribute('r') || '0');
    if (r > 0) {
      const k = 0.5522847498 * r;
      allSubPaths.push({
        id: nextId('circle'),
        closed: true,
        nodes: [
          { id: nextId(), x: cx, y: cy - r, handleIn: { x: cx - k, y: cy - r }, handleOut: { x: cx + k, y: cy - r }, type: 'smooth' },
          { id: nextId(), x: cx + r, y: cy, handleIn: { x: cx + r, y: cy - k }, handleOut: { x: cx + r, y: cy + k }, type: 'smooth' },
          { id: nextId(), x: cx, y: cy + r, handleIn: { x: cx + k, y: cy + r }, handleOut: { x: cx - k, y: cy + r }, type: 'smooth' },
          { id: nextId(), x: cx - r, y: cy, handleIn: { x: cx - r, y: cy + k }, handleOut: { x: cx - r, y: cy - k }, type: 'smooth' },
        ],
      });
    }
  });

  // 3. <rect> elements
  doc.querySelectorAll('rect').forEach((el) => {
    const x = parseFloat(el.getAttribute('x') || '0');
    const y = parseFloat(el.getAttribute('y') || '0');
    const w = parseFloat(el.getAttribute('width') || '0');
    const h = parseFloat(el.getAttribute('height') || '0');
    if (w > 0 && h > 0) {
      const d = `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
      allSubPaths.push(...parseSvgPathData(d));
    }
  });

  // 4. <polygon> and <polyline>
  doc.querySelectorAll('polygon, polyline').forEach((el) => {
    const pts = (el.getAttribute('points') || '').trim().split(/[\s,]+/);
    if (pts.length >= 4) {
      const coords: string[] = [];
      for (let i = 0; i < pts.length - 1; i += 2) {
        coords.push(`${i === 0 ? 'M' : 'L'} ${pts[i]} ${pts[i + 1]}`);
      }
      if (el.tagName.toLowerCase() === 'polygon') coords.push('Z');
      allSubPaths.push(...parseSvgPathData(coords.join(' ')));
    }
  });

  return normalizeSubPaths(allSubPaths);
}

/**
 * Converts BezierSubPath[] back to an SVG `d` string.
 */
export function subPathsToSvgD(subPaths: BezierSubPath[], scale = 1, offsetX = 0, offsetY = 0): string {
  const parts: string[] = [];
  const tx = (x: number) => ((x - 500) * scale + 500 + offsetX).toFixed(2);
  const ty = (y: number) => ((y - 500) * scale + 500 + offsetY).toFixed(2);

  for (const sp of subPaths) {
    if (sp.nodes.length === 0) continue;
    const first = sp.nodes[0];
    parts.push(`M ${tx(first.x)} ${ty(first.y)}`);
    for (let i = 0; i < sp.nodes.length; i++) {
      const curr = sp.nodes[i];
      const next = sp.nodes[(i + 1) % sp.nodes.length];
      if (i === sp.nodes.length - 1 && !sp.closed) break;
      parts.push(
        `C ${tx(curr.handleOut.x)} ${ty(curr.handleOut.y)}, ${tx(next.handleIn.x)} ${ty(next.handleIn.y)}, ${tx(next.x)} ${ty(next.y)}`
      );
    }
    if (sp.closed) parts.push('Z');
  }
  return parts.join(' ');
}
