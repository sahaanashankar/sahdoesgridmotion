export interface Point {
  x: number;
  y: number;
}

export interface AnchorNode {
  id: string;
  x: number;
  y: number;
  handleIn: Point; // Absolute coordinates in 1000x1000 normalized space
  handleOut: Point; // Absolute coordinates in 1000x1000 normalized space
  type: 'corner' | 'smooth' | 'symmetric';
}

export interface BezierSubPath {
  id: string;
  closed: boolean;
  nodes: AnchorNode[];
  isHole?: boolean;
}

export interface LogoAsset {
  id: string;
  name: string;
  shortLabel?: string;
  svgRaw: string;
  paths: BezierSubPath[];
  isCustom?: boolean;
}

export interface GuideLine {
  id: string;
  kind: 'horizontal' | 'vertical' | 'diagonal' | 'tangent';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  anchorOrigin: Point;
  angleDeg: number;
  priority: number;
}

export interface OsculatingCircle {
  id: string;
  cx: number;
  cy: number;
  r: number;
  contactPoint: Point;
  ratioLabel: string; // e.g. "0.5x", "0.6x", "0.4x", "1.0x"
  importance: number; // 0..1 ranking for the circles % slider
}

export interface ConstructionGeometry {
  horizontals: GuideLine[];
  verticals: GuideLine[];
  diagonals: GuideLine[];
  tangents: GuideLine[];
  circles: OsculatingCircle[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
    cx: number;
    cy: number;
  };
}

export interface PenCheckItem {
  id: string;
  status: 'pass' | 'warn';
  boldText: string;
  detailText?: string;
}

export interface PenCheckReport {
  diagonalHandlesCount: number;
  unbalancedHandlesCount: number;
  nearSmoothKinksCount: number;
  redundantPointsCount: number;
  openPathsCount: number;
  items: PenCheckItem[];
}

export type MotionMode =
  | 'default'
  | 'lines-circle'
  | 'pen'
  | 'measure'
  | 'pen-tool'
  | 'clean';

export type PenToolPreset = 'twist' | 'lime' | 'blueprint' | 'outline';

export type ColorThemeId =
  | 'black'
  | 'orange'
  | 'green'
  | 'charcoal'
  | 'burgundy'
  | 'lime'
  | 'cobalt'
  | 'cream';

export type CanvasMode = 'play' | 'edit' | 'pen';

export type SnapMode = 'steps' | 'grid' | 'guides' | 'off';

export type GuideOrder =
  | 'rows-cols-diag'
  | 'cols-rows-diag'
  | 'diag-first'
  | 'all-at-once';

export type GuideDraw = 'from-one-end' | 'from-center' | 'both-ends';

export type AspectRatioId = '4:5' | '1:1' | '16:9' | '9:16' | '4:3' | 'custom';

export type ReachMode = 'full-frame' | 'local-bounds' | 'overshoot';

export type AnchorShape = 'square' | 'circle' | 'diamond';
export type HandleShape = 'ring' | 'solid' | 'cross';
export type FillStyle = 'solid' | 'hatch' | 'none';
export type LineDashStyle = 'dash-dot' | 'dashed' | 'solid' | 'dotted';
export type CircleDashStyle = 'dashed' | 'solid' | 'dotted';

export interface CameraKeyframe {
  id: string;
  progress: number; // 0..1 along total timeline
  zoom: number; // e.g. 1.0 to 8.0
  angle: number; // degrees -180..180
  panX: number; // percentage -200..200
  panY: number; // percentage -200..200
}

export interface StudioSettings {
  // Left Sidebar
  motionMode: MotionMode;
  duration: number; // 0.20 .. 3.00 (default 0.80)
  targetDurationSec: number | null; // null = auto, or exact total duration in seconds (2..30s)
  trimEndProgress: number; // 0.15 .. 1.00 draggable timeline end-cut marker (default 1.00)

  // Contextual: Pen tool mode settings
  penToolPreset: PenToolPreset;
  penToolBg: string;
  penToolAnchors: string;
  penToolGrid: boolean;
  penToolFill: boolean;

  // Contextual: Clean mode settings
  cleanBg: string;
  cleanShape: string;
  cleanLines: string;
  cleanSizes: boolean;

  // Right Sidebar - Color
  colorTheme: ColorThemeId;

  // Right Sidebar - Grid
  gridCircles: boolean;
  gridStrong: boolean;
  gridHorizontals: boolean;
  gridVerticals: boolean;
  gridDiagonals: boolean;
  gridTangents: boolean;
  gridDots: boolean;
  gridLines: boolean;
  gridHatch: boolean;
  circlesDensity: number; // 0..100 (default 60)
  shadeOpacity: number; // 0..100 (default 20)

  // Right Sidebar - More
  moreExpanded: boolean;
  canvasMode: CanvasMode;
  snapMode: SnapMode;

  // Layers
  layerTrace: boolean;
  layerGuides: boolean;
  layerAnchors: boolean;
  layerHandles: boolean;
  layerOutline: boolean;
  layerFill: boolean;
  loopWithReverse: boolean;

  // Timing
  stagger: number; // 0.00..2.00 (default 1.00)
  hold: number; // 0.0..5.0s (default 1.6)
  guideOrder: GuideOrder;
  guideDraw: GuideDraw;

  // Frame
  aspectRatio: AspectRatioId;
  customCanvasWidth: number; // e.g. 1200
  customCanvasHeight: number; // e.g. 1500
  markScale: number; // 20..95% (default 62)

  // Construction
  reach: ReachMode;
  mergeTolerance: number; // 0.0..5.0u (default 1.0)

  // Colours and nodes
  customGroundColor: string;
  customGuidesColor: string;
  customOutlineColor: string;
  customFillColor: string;
  customPointsColor: string;
  anchorShape: AnchorShape;
  handleShape: HandleShape;
  fillStyle: FillStyle;
  guideLineStyle: LineDashStyle;
  circleLineStyle: CircleDashStyle;
  outlineOnNodes: boolean;
  fillAlpha: number; // 0..100 (default 100)
  guideAlpha: number; // 0..100 (default 85)
  guideLineWidth: number; // 0.2..4.0 (default 0.80)
  outlineWidth: number; // 0.4..6.0 (default 1.6)
  nodeSize: number; // 2.0..12.0 (default 5.0)
}
