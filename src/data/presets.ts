import {
  CameraKeyframe,
  ColorThemeId,
  LogoAsset,
  StudioSettings,
} from '../types/logoGrid';
import { parseSvgDocument } from '../utils/svgParser';

export interface ThemePalette {
  id: ColorThemeId;
  label: string;
  swatchHex: string;
  ground: string;
  guides: string;
  outline: string;
  fill: string;
  points: string;
}

export const COLOR_THEMES: Record<ColorThemeId, ThemePalette> = {
  black: {
    id: 'black',
    label: 'Obsidian Black',
    swatchHex: '#141414',
    ground: '#F7F7F7',
    guides: '#B5B5B2',
    outline: '#141414',
    fill: '#141414',
    points: '#141414',
  },
  orange: {
    id: 'orange',
    label: 'Studio Orange',
    swatchHex: '#EA580C',
    ground: '#FFF1E6',
    guides: '#E29D78',
    outline: '#EA580C',
    fill: '#EA580C',
    points: '#EA580C',
  },
  green: {
    id: 'green',
    label: 'Forest Green',
    swatchHex: '#0F7B43',
    ground: '#EEFBF3',
    guides: '#86C7A3',
    outline: '#0F7B43',
    fill: '#0F7B43',
    points: '#0F7B43',
  },
  charcoal: {
    id: 'charcoal',
    label: 'Warm Slate',
    swatchHex: '#4A4A48',
    ground: '#F2F2F0',
    guides: '#A8A8A3',
    outline: '#4A4A48',
    fill: '#4A4A48',
    points: '#4A4A48',
  },
  burgundy: {
    id: 'burgundy',
    label: 'Deep Burgundy',
    swatchHex: '#6E1F2A',
    ground: '#FDF2F4',
    guides: '#C98A94',
    outline: '#6E1F2A',
    fill: '#6E1F2A',
    points: '#6E1F2A',
  },
  lime: {
    id: 'lime',
    label: 'Acid Lime',
    swatchHex: '#D2F88E',
    ground: '#D2F88E',
    guides: '#84A942',
    outline: '#141414',
    fill: '#141414',
    points: '#141414',
  },
  cobalt: {
    id: 'cobalt',
    label: 'Cobalt Blueprint',
    swatchHex: '#1D56E8',
    ground: '#081229',
    guides: '#2B4C8C',
    outline: '#FFFFFF',
    fill: '#1D56E8',
    points: '#60A5FA',
  },
  cream: {
    id: 'cream',
    label: 'Warm Paper',
    swatchHex: '#D6C7B2',
    ground: '#F6F1E7',
    guides: '#B8ADA0',
    outline: '#1C1917',
    fill: '#1C1917',
    points: '#EA580C',
  },
};

const META_SVG = `<svg viewBox="0 0 1000 680" xmlns="http://www.w3.org/2000/svg">
  <path d="M 500 255 C 425 145, 325 95, 235 95 C 115 95, 45 205, 45 355 C 45 495, 125 585, 235 585 C 320 585, 395 525, 470 400 L 500 350 L 530 400 C 605 525, 680 585, 765 585 C 875 585, 955 495, 955 355 C 955 205, 885 95, 765 95 C 675 95, 575 145, 500 255 Z M 238 485 C 168 485, 135 425, 135 350 C 135 255, 182 190, 248 190 C 312 190, 378 242, 442 338 C 382 435, 312 485, 238 485 Z M 762 485 C 688 485, 618 435, 558 338 C 622 242, 688 190, 752 190 C 818 190, 865 255, 865 350 C 865 425, 832 485, 762 485 Z" />
</svg>`;

const TESLA_SVG = `<svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg">
  <path d="M 500 910 L 625 270 C 745 272, 820 295, 865 340 C 885 295, 905 245, 905 245 C 790 192, 650 175, 500 175 C 350 175, 210 192, 95 245 C 95 245, 115 295, 135 340 C 180 295, 255 272, 375 270 L 500 910 Z M 500 105 C 665 105, 815 130, 935 185 C 952 152, 962 125, 962 125 C 825 68, 668 45, 500 45 C 332 45, 175 68, 38 125 C 38 125, 48 152, 65 185 C 185 130, 335 105, 500 105 Z" />
</svg>`;

const APPLE_SVG = `<svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg">
  <path d="M 625 215 C 670 160, 700 88, 690 15 C 622 20, 538 62, 490 118 C 448 166, 412 240, 425 310 C 502 316, 578 270, 625 215 Z M 788 535 C 786 408, 892 345, 898 340 C 838 252, 745 240, 712 236 C 632 228, 555 284, 515 284 C 475 284, 412 238, 345 240 C 258 242, 176 292, 132 368 C 40 528, 108 765, 196 892 C 240 955, 292 1025, 362 1022 C 430 1018, 456 978, 536 978 C 616 978, 638 1022, 710 1020 C 782 1018, 828 958, 870 895 C 922 820, 942 746, 944 742 C 940 738, 790 680, 788 535 Z" />
</svg>`;

const MASTERCARD_SVG = `<svg viewBox="0 0 1000 680" xmlns="http://www.w3.org/2000/svg">
  <path d="M 355 90 C 217 90, 105 202, 105 340 C 105 478, 217 590, 355 590 C 412 590, 464 570, 500 536 C 445 488, 410 418, 410 340 C 410 262, 445 192, 500 144 C 464 110, 412 90, 355 90 Z M 645 90 C 588 90, 536 110, 500 144 C 555 192, 590 262, 590 340 C 590 418, 555 488, 500 536 C 536 570, 588 590, 645 590 C 783 590, 895 478, 895 340 C 895 202, 783 90, 645 90 Z M 500 165 C 455 210, 430 272, 430 340 C 430 408, 455 470, 500 515 C 545 470, 570 408, 570 340 C 570 272, 545 210, 500 165 Z" />
</svg>`;

const SPOTIFY_SVG = `<svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg">
  <path d="M 500 80 C 268 80, 80 268, 80 500 C 80 732, 268 920, 500 920 C 732 920, 920 732, 920 500 C 920 268, 732 80, 500 80 Z M 692 686 C 684 700, 666 705, 652 696 C 542 628, 404 612, 240 650 C 224 654, 208 644, 204 628 C 200 612, 210 596, 226 592 C 406 550, 558 568, 682 644 C 696 652, 700 672, 692 686 Z M 744 568 C 734 585, 712 590, 695 580 C 568 502, 376 480, 226 525 C 206 531, 186 520, 180 500 C 174 480, 185 460, 205 454 C 376 402, 588 426, 734 516 C 750 526, 755 548, 744 568 Z M 750 444 C 598 354, 348 346, 204 390 C 180 397, 156 384, 149 360 C 142 336, 155 312, 179 305 C 344 255, 620 265, 795 368 C 816 380, 823 408, 810 429 C 798 450, 770 456, 750 444 Z" />
</svg>`;

const JANUARY_SVG = `<svg viewBox="0 0 1200 420" xmlns="http://www.w3.org/2000/svg">
  <path d="M 45 275 L 88 275 C 88 308, 102 325, 122 325 C 142 325, 154 308, 154 272 L 154 205 L 154 110 L 204 110 L 204 275 C 204 338, 168 372, 120 372 C 72 372, 42 336, 45 275 Z M 212 368 L 248 185 L 264 110 L 328 110 L 372 368 L 322 368 L 310 295 L 266 295 L 254 368 L 212 368 Z M 274 252 L 304 252 L 290 162 L 274 252 Z M 382 368 L 382 110 L 446 110 L 498 258 L 538 110 L 588 110 L 552 368 L 498 368 L 434 202 L 434 368 L 382 368 Z M 602 110 L 654 110 L 654 268 C 654 304, 672 324, 698 324 C 724 324, 742 304, 742 268 L 742 195 L 742 110 L 794 110 L 794 272 C 794 335, 754 372, 698 372 C 642 372, 602 335, 602 272 L 602 110 Z M 798 368 L 842 110 L 908 110 L 952 368 L 902 368 L 890 295 L 852 295 L 840 368 L 798 368 Z M 860 252 L 884 252 L 872 162 L 860 252 Z M 962 368 L 962 110 L 1045 110 C 1092 110, 1122 138, 1122 182 C 1122 216, 1102 242, 1072 252 L 1118 368 L 1064 368 L 1024 260 L 1012 260 L 1012 368 L 962 368 Z M 1012 218 L 1040 218 C 1060 218, 1072 204, 1072 184 C 1072 164, 1060 152, 1040 152 L 1012 152 L 1012 218 Z M 1125 110 L 1175 110 L 1205 198 L 1235 110 L 1285 110 L 1230 258 L 1230 368 L 1180 368 L 1180 258 L 1125 110 Z" />
</svg>`;

const RW_SVG = `<svg viewBox="0 0 1000 720" xmlns="http://www.w3.org/2000/svg">
  <path d="M 96 140 L 96 168 L 142 168 C 156 168, 164 176, 164 192 L 164 532 C 164 548, 156 556, 142 556 L 96 556 L 96 584 L 304 584 L 304 556 L 258 556 C 244 556, 236 548, 236 532 L 236 384 L 306 384 C 350 384, 378 412, 378 462 L 378 516 C 378 570, 416 604, 470 604 C 524 604, 562 570, 562 516 L 562 462 L 642 234 L 728 494 L 748 494 L 858 168 L 902 168 L 902 140 L 442 140 L 442 168 L 468 168 L 514 462 L 514 514 C 514 542, 496 558, 470 558 C 444 558, 426 542, 426 514 L 426 462 C 426 410, 400 378, 358 366 C 414 352, 452 312, 452 258 C 452 190, 398 140, 316 140 L 96 140 Z M 236 172 L 310 172 C 356 172, 384 206, 384 260 C 384 314, 356 350, 310 350 L 236 350 L 236 172 Z M 482 184 L 622 184 L 552 418 L 482 184 Z M 674 168 L 824 168 L 748 418 L 674 168 Z" />
</svg>`;

export function getInitialPresets(): LogoAsset[] {
  return [
    {
      id: 'meta',
      name: 'Meta',
      svgRaw: META_SVG,
      paths: parseSvgDocument(META_SVG),
    },
    {
      id: 'tesla',
      name: 'Tesla',
      svgRaw: TESLA_SVG,
      paths: parseSvgDocument(TESLA_SVG),
    },
    {
      id: 'apple',
      name: 'Apple',
      svgRaw: APPLE_SVG,
      paths: parseSvgDocument(APPLE_SVG),
    },
    {
      id: 'mastercard',
      name: 'Mastercard',
      svgRaw: MASTERCARD_SVG,
      paths: parseSvgDocument(MASTERCARD_SVG),
    },
    {
      id: 'spotify',
      name: 'Spotify',
      svgRaw: SPOTIFY_SVG,
      paths: parseSvgDocument(SPOTIFY_SVG),
    },
    {
      id: 'january',
      name: 'January Logo Exp',
      shortLabel: 'JANUARY',
      svgRaw: JANUARY_SVG,
      paths: parseSvgDocument(JANUARY_SVG),
    },
    {
      id: 'rw',
      name: 'Rootwork Secondary Mark',
      shortLabel: 'RW',
      svgRaw: RW_SVG,
      paths: parseSvgDocument(RW_SVG),
      isCustom: true,
    },
  ];
}

export const DEFAULT_CAMERA_KEYFRAMES: CameraKeyframe[] = [
  { id: 'cam-0', progress: 0.0, zoom: 1.0, angle: 0.0, panX: 0, panY: 0 },
  { id: 'cam-1', progress: 0.36, zoom: 1.0, angle: 0.0, panX: 0, panY: 0 },
  { id: 'cam-2', progress: 0.68, zoom: 1.0, angle: 0.0, panX: 0, panY: 0 },
  { id: 'cam-3', progress: 1.0, zoom: 1.0, angle: 0.0, panX: 0, panY: 0 },
];

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  motionMode: 'default',
  duration: 0.80,
  targetDurationSec: null,
  trimEndProgress: 1.0,

  penToolPreset: 'outline',
  penToolBg: '#D2F88E',
  penToolAnchors: '#141414',
  penToolGrid: false,
  penToolFill: false,

  cleanBg: '#000000',
  cleanShape: '#1D56E8',
  cleanLines: '#FFFFFF',
  cleanSizes: true,

  colorTheme: 'orange',

  gridCircles: true,
  gridStrong: true,
  gridHorizontals: true,
  gridVerticals: true,
  gridDiagonals: true,
  gridTangents: false,
  gridDots: true,
  gridLines: false,
  gridHatch: true,
  circlesDensity: 60,
  shadeOpacity: 20,

  moreExpanded: true,
  canvasMode: 'play',
  snapMode: 'steps',

  layerTrace: true,
  layerGuides: true,
  layerAnchors: true,
  layerHandles: true,
  layerOutline: true,
  layerFill: true,
  loopWithReverse: true,

  stagger: 1.0,
  hold: 1.6,
  guideOrder: 'rows-cols-diag',
  guideDraw: 'from-one-end',

  aspectRatio: '4:5',
  customCanvasWidth: 1080,
  customCanvasHeight: 1350,
  markScale: 62,

  reach: 'full-frame',
  mergeTolerance: 1.0,

  customGroundColor: '#FFF1E6',
  customGuidesColor: '#E29D78',
  customOutlineColor: '#EA580C',
  customFillColor: '#EA580C',
  customPointsColor: '#EA580C',
  anchorShape: 'square',
  handleShape: 'ring',
  fillStyle: 'solid',
  guideLineStyle: 'dash-dot',
  circleLineStyle: 'dashed',
  outlineOnNodes: false,
  fillAlpha: 100,
  guideAlpha: 85,
  guideLineWidth: 0.80,
  outlineWidth: 1.6,
  nodeSize: 5.0,
};
