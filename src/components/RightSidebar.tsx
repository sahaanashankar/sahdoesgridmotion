import React from 'react';
import { ArrowLeftRight, ChevronDown, RotateCcw, Sparkles } from 'lucide-react';
import { COLOR_THEMES } from '../data/presets';
import {
  AnchorShape,
  AspectRatioId,
  CameraKeyframe,
  CanvasMode,
  ColorThemeId,
  GuideDraw,
  GuideOrder,
  HandleShape,
  LineDashStyle,
  PenCheckReport,
  PenToolPreset,
  ReachMode,
  SnapMode,
  StudioSettings,
} from '../types/logoGrid';

interface RightSidebarProps {
  settings: StudioSettings;
  onUpdateSettings: <K extends keyof StudioSettings>(
    key: K,
    value: StudioSettings[K]
  ) => void;
  onSelectColorTheme: (themeId: ColorThemeId) => void;
  cameraKeyframes: CameraKeyframe[];
  activeCameraKey: CameraKeyframe;
  onUpdateActiveCameraKey: (patch: Partial<CameraKeyframe>) => void;
  onAddCameraKey: () => void;
  onDeleteCameraKey: () => void;
  onResetCameraKeys: () => void;
  penCheck: PenCheckReport;
  onAutoOptimizeGeometry: () => void;
}

const SquareToggle: React.FC<{
  label: string;
  active: boolean;
  onClick: () => void;
}> = ({ label, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`h-[26px] px-2.5 bg-[#EFEFEF] hover:bg-[#E5E5E5] text-[11px] flex items-center gap-1.5 transition-colors whitespace-nowrap ${
      active ? 'text-[#171717] font-medium' : 'text-[#8E8E8E]'
    }`}
  >
    <span
      className={`w-[5.5px] h-[5.5px] shrink-0 ${
        active ? 'bg-[#171717]' : 'bg-[#C4C4C4]'
      }`}
    />
    <span>{label}</span>
  </button>
);

const StudioSliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step, displayValue, onChange }) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div className="mb-2.5">
      <div className="text-[11px] text-[#525252] mb-1">{label}</div>
      <div className="flex items-center gap-2.5">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          style={{
            background: `linear-gradient(to right, #171717 0%, #171717 ${pct}%, #D9D9D9 ${pct}%, #D9D9D9 100%)`,
            height: '2px',
          }}
          className="studio-slider flex-1"
        />
        <span className="min-w-[42px] h-[22px] px-1.5 bg-[#EFEFEF] text-[#171717] text-[11px] font-mono tabular-nums flex items-center justify-center shrink-0">
          {displayValue}
        </span>
      </div>
    </div>
  );
};

function StudioSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (val: T) => void;
}) {
  return (
    <div className="mb-2.5">
      <div className="text-[11px] text-[#525252] mb-1">{label}</div>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className="w-full h-[28px] pl-2.5 pr-7 bg-[#EFEFEF] hover:bg-[#E5E5E5] text-[#171717] text-[11px] font-medium appearance-none outline-none cursor-pointer transition-colors"
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-[#525252] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>
    </div>
  );
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  settings,
  onUpdateSettings,
  onSelectColorTheme,
  cameraKeyframes,
  activeCameraKey,
  onUpdateActiveCameraKey,
  onAddCameraKey,
  onDeleteCameraKey,
  onResetCameraKeys,
  penCheck,
  onAutoOptimizeGeometry,
}) => {
  const themeOrder: ColorThemeId[] = [
    'black',
    'orange',
    'green',
    'charcoal',
    'burgundy',
    'lime',
    'cobalt',
    'cream',
  ];

  const handleInvertColors = () => {
    const prevBg = settings.customGroundColor;
    const prevFill = settings.customFillColor;
    onUpdateSettings('customGroundColor', prevFill);
    onUpdateSettings('customFillColor', prevBg);
    onUpdateSettings('customOutlineColor', prevBg);
    onUpdateSettings('customPointsColor', prevBg);
  };

  return (
    <aside className="w-[288px] h-full bg-white border-l border-[#E5E5E5] flex flex-col select-none shrink-0 z-10 overflow-y-auto studio-scroll">
      {/* Contextual Top Block: Pen tool Mode */}
      {settings.motionMode === 'pen-tool' && (
        <div className="p-3.5 border-b border-[#ECECEC] bg-[#FAFAFA]">
          <div className="text-[12px] font-semibold text-[#171717]">
            Pen tool Sub-Style
          </div>
          <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
            Pick a motion preset below, then customize any color in Section 1.
          </p>

          <div className="grid grid-cols-4 gap-1 mb-2.5">
            {(
              [
                { id: 'outline', label: 'Outline' },
                { id: 'twist', label: 'Twist' },
                { id: 'lime', label: 'Lime' },
                { id: 'blueprint', label: 'Blueprint' },
              ] as Array<{ id: PenToolPreset; label: string }>
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onUpdateSettings('penToolPreset', preset.id)}
                className={`h-[26px] px-1.5 text-[11px] font-medium transition-colors truncate ${
                  settings.penToolPreset === preset.id
                    ? 'bg-[#171717] text-white'
                    : 'bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#262626]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <SquareToggle
              label="show construction grid"
              active={settings.penToolGrid}
              onClick={() =>
                onUpdateSettings('penToolGrid', !settings.penToolGrid)
              }
            />
            <SquareToggle
              label="always filled"
              active={settings.penToolFill}
              onClick={() =>
                onUpdateSettings('penToolFill', !settings.penToolFill)
              }
            />
          </div>
        </div>
      )}

      {/* Contextual Top Block: Clean Mode */}
      {settings.motionMode === 'clean' && (
        <div className="p-3.5 border-b border-[#ECECEC] bg-[#FAFAFA]">
          <div className="text-[12px] font-semibold text-[#171717]">
            Clean Blueprint Options
          </div>
          <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
            Toggle 16u/8u dimension bars and circle ratio callout badges.
          </p>

          <div className="flex flex-wrap gap-1.5">
            <SquareToggle
              label="show 16u / ratio sizes"
              active={settings.cleanSizes}
              onClick={() =>
                onUpdateSettings('cleanSizes', !settings.cleanSizes)
              }
            />
          </div>
        </div>
      )}

      {/* GROUP 1: Unified Color & Theme Studio */}
      <div className="p-3.5 border-b border-[#ECECEC]">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[#171717]">
            1. Color & Theme Studio
          </span>
          <span className="text-[10.5px] font-medium px-1.5 py-0.5 bg-[#F2F2F2] text-[#525252]">
            {COLOR_THEMES[settings.colorTheme]?.label || 'Custom'}
          </span>
        </div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Click a preset theme or customize each canvas element color directly.
        </p>

        {/* 8 Studio Theme Swatches */}
        <div className="grid grid-cols-8 gap-1 mb-3">
          {themeOrder.map((themeId) => {
            const theme = COLOR_THEMES[themeId];
            const isSelected = settings.colorTheme === themeId;
            return (
              <button
                key={themeId}
                type="button"
                onClick={() => onSelectColorTheme(themeId)}
                title={theme.label}
                className={`h-[24px] p-[2px] transition-all ${
                  isSelected
                    ? 'border-[1.5px] border-[#171717] scale-105'
                    : 'border border-[#E5E5E5] hover:border-[#A3A3A3]'
                }`}
              >
                <span
                  className="block w-full h-full"
                  style={{ backgroundColor: theme.swatchHex }}
                />
              </button>
            );
          })}
        </div>

        {/* 5 Clearly Labeled Layer Color Rows with Hex Input + Swatch Picker */}
        <div className="space-y-1.5 mb-3">
          {(
            [
              {
                key: 'customGroundColor',
                title: 'Background',
                hint: 'Artboard surface',
                val: settings.customGroundColor,
              },
              {
                key: 'customFillColor',
                title: 'Logo Fill',
                hint: 'Solid mark & badges',
                val: settings.customFillColor,
              },
              {
                key: 'customOutlineColor',
                title: 'Outline & Hatch',
                hint: 'Path stroke & shading',
                val: settings.customOutlineColor,
              },
              {
                key: 'customGuidesColor',
                title: 'Grid & Guides',
                hint: 'Lines, circles & dots',
                val: settings.customGuidesColor,
              },
              {
                key: 'customPointsColor',
                title: 'Anchors & Handles',
                hint: 'Bezier nodes & levers',
                val: settings.customPointsColor,
              },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between py-1 px-2 bg-[#F8F8F8] hover:bg-[#F2F2F2] border border-[#ECECEC] transition-colors"
            >
              <div className="min-w-0 pr-2">
                <div className="text-[11px] font-medium text-[#171717] leading-tight">
                  {item.title}
                </div>
                <div className="text-[9.5px] text-[#737373] leading-tight">
                  {item.hint}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <input
                  type="text"
                  value={item.val.toUpperCase()}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    if (/^#[0-9A-Fa-f]{0,6}$/.test(v)) {
                      onUpdateSettings(item.key, v);
                    }
                  }}
                  maxLength={7}
                  aria-label={`${item.title} hex color`}
                  className="w-[60px] h-[22px] px-1.5 bg-white border border-[#DCDCDC] text-[10.5px] font-mono text-[#262626] uppercase text-center outline-none focus:border-[#171717]"
                />
                <label
                  className="w-[26px] h-[22px] p-[2px] bg-white border border-[#CCCCCC] hover:border-[#171717] cursor-pointer flex items-center justify-center transition-colors"
                  title={`Pick ${item.title} color`}
                >
                  <input
                    type="color"
                    value={
                      /^#[0-9A-Fa-f]{6}$/.test(item.val) ? item.val : '#141414'
                    }
                    onChange={(e) => onUpdateSettings(item.key, e.target.value)}
                    className="sr-only"
                  />
                  <span
                    className="block w-full h-full border border-black/10"
                    style={{ backgroundColor: item.val }}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        {/* Quick Color Actions: Invert BG/Mark + Reset Theme */}
        <div className="grid grid-cols-2 gap-1.5 mb-3">
          <button
            type="button"
            onClick={handleInvertColors}
            className="h-[28px] px-2 bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#171717] text-[11px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <ArrowLeftRight className="w-3 h-3 stroke-[2] shrink-0" />
            <span className="truncate">Swap BG/Mark</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectColorTheme(settings.colorTheme)}
            className="h-[28px] px-2 bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#171717] text-[11px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <RotateCcw className="w-3 h-3 stroke-[2] shrink-0" />
            <span className="truncate">Reset Theme</span>
          </button>
        </div>

        {/* Layer Opacity Controls */}
        <StudioSliderRow
          label="fill opacity"
          value={settings.fillAlpha}
          min={0}
          max={100}
          step={5}
          displayValue={`${settings.fillAlpha}%`}
          onChange={(v) => onUpdateSettings('fillAlpha', v)}
        />

        <StudioSliderRow
          label="guides opacity"
          value={settings.guideAlpha}
          min={10}
          max={100}
          step={5}
          displayValue={`${settings.guideAlpha}%`}
          onChange={(v) => onUpdateSettings('guideAlpha', v)}
        />
      </div>

      {/* GROUP 2: Smart Construction Grid */}
      <div className="p-3.5 border-b border-[#ECECEC]">
        <div className="text-[12px] font-semibold text-[#171717]">
          2. Smart Construction Grid
        </div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Key structural tangents and lobe circles extracted without clutter.
        </p>

        <div className="flex flex-wrap gap-1.5 mb-3.5">
          <SquareToggle
            label="circles"
            active={settings.gridCircles}
            onClick={() =>
              onUpdateSettings('gridCircles', !settings.gridCircles)
            }
          />
          <SquareToggle
            label="strong"
            active={settings.gridStrong}
            onClick={() => onUpdateSettings('gridStrong', !settings.gridStrong)}
          />
          <SquareToggle
            label="horizontals"
            active={settings.gridHorizontals}
            onClick={() =>
              onUpdateSettings('gridHorizontals', !settings.gridHorizontals)
            }
          />
          <SquareToggle
            label="verticals"
            active={settings.gridVerticals}
            onClick={() =>
              onUpdateSettings('gridVerticals', !settings.gridVerticals)
            }
          />
          <SquareToggle
            label="diagonals"
            active={settings.gridDiagonals}
            onClick={() =>
              onUpdateSettings('gridDiagonals', !settings.gridDiagonals)
            }
          />
          <SquareToggle
            label="tangents"
            active={settings.gridTangents}
            onClick={() =>
              onUpdateSettings('gridTangents', !settings.gridTangents)
            }
          />
          <SquareToggle
            label="dot grid"
            active={settings.gridDots}
            onClick={() => onUpdateSettings('gridDots', !settings.gridDots)}
          />
          <SquareToggle
            label="grid lines"
            active={settings.gridLines}
            onClick={() => onUpdateSettings('gridLines', !settings.gridLines)}
          />
          <SquareToggle
            label="hatch"
            active={settings.gridHatch}
            onClick={() => onUpdateSettings('gridHatch', !settings.gridHatch)}
          />
        </div>

        <StudioSliderRow
          label="circles count"
          value={settings.circlesDensity}
          min={0}
          max={100}
          step={5}
          displayValue={`${settings.circlesDensity}%`}
          onChange={(v) => onUpdateSettings('circlesDensity', v)}
        />

        <StudioSliderRow
          label="line spacing (merge)"
          value={settings.mergeTolerance}
          min={0.4}
          max={4.0}
          step={0.1}
          displayValue={`${settings.mergeTolerance.toFixed(1)}u`}
          onChange={(v) => onUpdateSettings('mergeTolerance', v)}
        />

        <StudioSliderRow
          label="hatch shade"
          value={settings.shadeOpacity}
          min={0}
          max={100}
          step={5}
          displayValue={`${settings.shadeOpacity}%`}
          onChange={(v) => onUpdateSettings('shadeOpacity', v)}
        />

        <StudioSelect<LineDashStyle>
          label="guide line style"
          value={settings.guideLineStyle}
          options={[
            { value: 'dash-dot', label: 'dash-dot' },
            { value: 'dashed', label: 'dashed' },
            { value: 'solid', label: 'solid' },
            { value: 'dotted', label: 'dotted' },
          ]}
          onChange={(v) => onUpdateSettings('guideLineStyle', v)}
        />

        <StudioSelect<ReachMode>
          label="guide reach"
          value={settings.reach}
          options={[
            { value: 'full-frame', label: 'full frame' },
            { value: 'overshoot', label: 'overshoot mark' },
            { value: 'local-bounds', label: 'local bounds' },
          ]}
          onChange={(v) => onUpdateSettings('reach', v)}
        />
      </div>

      {/* GROUP 3: Canvas Interaction, Layers & Timing */}
      <div className="p-3.5 border-b border-[#ECECEC]">
        <div className="text-[12px] font-semibold text-[#171717]">
          3. Canvas Mode & Layers
        </div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Switch to Edit/Pen to drag nodes directly on canvas, or toggle layers.
        </p>

        <div className="grid grid-cols-3 bg-[#EFEFEF] mb-3">
          {(
            [
              { id: 'play', label: 'Play' },
              { id: 'edit', label: 'Edit' },
              { id: 'pen', label: 'Pen' },
            ] as Array<{ id: CanvasMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onUpdateSettings('canvasMode', m.id)}
              className={`h-[28px] text-[11px] font-medium transition-colors ${
                settings.canvasMode === m.id
                  ? 'bg-[#171717] text-white'
                  : 'text-[#737373] hover:text-[#171717]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {settings.canvasMode !== 'play' && (
          <StudioSelect<SnapMode>
            label="node snapping"
            value={settings.snapMode}
            options={[
              { value: 'steps', label: 'snap to steps (12px)' },
              { value: 'grid', label: 'snap to grid (24px)' },
              { value: 'guides', label: 'snap to construction guides' },
              { value: 'off', label: 'freehand (off)' },
            ]}
            onChange={(v) => onUpdateSettings('snapMode', v)}
          />
        )}

        <div className="flex flex-wrap gap-1.5 mb-3.5">
          <SquareToggle
            label="guides"
            active={settings.layerGuides}
            onClick={() =>
              onUpdateSettings('layerGuides', !settings.layerGuides)
            }
          />
          <SquareToggle
            label="outline"
            active={settings.layerOutline}
            onClick={() =>
              onUpdateSettings('layerOutline', !settings.layerOutline)
            }
          />
          <SquareToggle
            label="fill"
            active={settings.layerFill}
            onClick={() => onUpdateSettings('layerFill', !settings.layerFill)}
          />
          <SquareToggle
            label="anchors"
            active={settings.layerAnchors}
            onClick={() =>
              onUpdateSettings('layerAnchors', !settings.layerAnchors)
            }
          />
          <SquareToggle
            label="handles"
            active={settings.layerHandles}
            onClick={() =>
              onUpdateSettings('layerHandles', !settings.layerHandles)
            }
          />
          <SquareToggle
            label="loop with reverse"
            active={settings.loopWithReverse}
            onClick={() =>
              onUpdateSettings('loopWithReverse', !settings.loopWithReverse)
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-2 mb-1">
          <StudioSelect<AnchorShape>
            label="anchor shape"
            value={settings.anchorShape}
            options={[
              { value: 'square', label: 'square' },
              { value: 'circle', label: 'circle' },
              { value: 'diamond', label: 'diamond' },
            ]}
            onChange={(v) => onUpdateSettings('anchorShape', v)}
          />
          <StudioSelect<HandleShape>
            label="handle tip"
            value={settings.handleShape}
            options={[
              { value: 'ring', label: 'ring' },
              { value: 'solid', label: 'solid' },
              { value: 'cross', label: 'cross' },
            ]}
            onChange={(v) => onUpdateSettings('handleShape', v)}
          />
        </div>

        <StudioSliderRow
          label="node & handle size"
          value={settings.nodeSize}
          min={2.5}
          max={9.0}
          step={0.5}
          displayValue={settings.nodeSize.toFixed(1)}
          onChange={(v) => onUpdateSettings('nodeSize', v)}
        />

        <StudioSliderRow
          label="outline weight"
          value={settings.outlineWidth}
          min={0.6}
          max={4.5}
          step={0.1}
          displayValue={settings.outlineWidth.toFixed(1)}
          onChange={(v) => onUpdateSettings('outlineWidth', v)}
        />

        <StudioSliderRow
          label="stagger delay"
          value={settings.stagger}
          min={0}
          max={2}
          step={0.05}
          displayValue={`${settings.stagger.toFixed(2)}×`}
          onChange={(v) => onUpdateSettings('stagger', v)}
        />

        <StudioSliderRow
          label="end hold"
          value={settings.hold}
          min={0}
          max={4}
          step={0.1}
          displayValue={`${settings.hold.toFixed(1)}s`}
          onChange={(v) => onUpdateSettings('hold', v)}
        />

        <div className="grid grid-cols-2 gap-2">
          <StudioSelect<GuideOrder>
            label="guide sequence"
            value={settings.guideOrder}
            options={[
              { value: 'rows-cols-diag', label: 'rows → cols' },
              { value: 'cols-rows-diag', label: 'cols → rows' },
              { value: 'diag-first', label: 'diagonals 1st' },
              { value: 'all-at-once', label: 'simultaneous' },
            ]}
            onChange={(v) => onUpdateSettings('guideOrder', v)}
          />
          <StudioSelect<GuideDraw>
            label="draw direction"
            value={settings.guideDraw}
            options={[
              { value: 'from-one-end', label: 'from one end' },
              { value: 'from-center', label: 'from center' },
              { value: 'both-ends', label: 'both ends' },
            ]}
            onChange={(v) => onUpdateSettings('guideDraw', v)}
          />
        </div>
      </div>

      {/* GROUP 4: Frame & Camera Rig */}
      <div className="p-3.5 border-b border-[#ECECEC]">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[#171717]">
            4. Frame & Camera Rig
          </span>
          <span className="text-[10.5px] font-mono text-[#8E8E8E]">
            {cameraKeyframes.length} keys
          </span>
        </div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Adjust artboard aspect ratio, mark size, or keyframe camera motion.
        </p>

        <StudioSelect<AspectRatioId>
          label="frame aspect ratio"
          value={settings.aspectRatio}
          options={[
            { value: '4:5', label: '4 : 5 portrait (1080 × 1350)' },
            { value: '1:1', label: '1 : 1 square (1080 × 1080)' },
            { value: '16:9', label: '16 : 9 landscape (1920 × 1080)' },
            { value: '9:16', label: '9 : 16 vertical (1080 × 1920)' },
            { value: '4:3', label: '4 : 3 standard (1440 × 1080)' },
            { value: 'custom', label: 'custom canvas size (W × H px)' },
          ]}
          onChange={(v) => {
            onUpdateSettings('aspectRatio', v);
            if (v === '4:5') {
              onUpdateSettings('customCanvasWidth', 1080);
              onUpdateSettings('customCanvasHeight', 1350);
            } else if (v === '1:1') {
              onUpdateSettings('customCanvasWidth', 1080);
              onUpdateSettings('customCanvasHeight', 1080);
            } else if (v === '16:9') {
              onUpdateSettings('customCanvasWidth', 1920);
              onUpdateSettings('customCanvasHeight', 1080);
            } else if (v === '9:16') {
              onUpdateSettings('customCanvasWidth', 1080);
              onUpdateSettings('customCanvasHeight', 1920);
            } else if (v === '4:3') {
              onUpdateSettings('customCanvasWidth', 1440);
              onUpdateSettings('customCanvasHeight', 1080);
            }
          }}
        />

        {/* Custom Canvas Dimensions (W × H px) */}
        <div className="mb-3 p-2 bg-[#F8F8F8] border border-[#ECECEC]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-[#171717]">
              custom canvas size (px)
            </span>
            <button
              type="button"
              onClick={() => {
                const w = settings.customCanvasWidth;
                const h = settings.customCanvasHeight;
                onUpdateSettings('aspectRatio', 'custom');
                onUpdateSettings('customCanvasWidth', h);
                onUpdateSettings('customCanvasHeight', w);
              }}
              title="Swap Width & Height"
              className="text-[10px] font-medium px-1.5 py-0.5 bg-[#EFEFEF] hover:bg-[#E2E2E2] text-[#171717] transition-colors"
            >
              ⇄ Swap W×H
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="block text-[9.5px] text-[#737373] mb-0.5">
                width (px)
              </label>
              <input
                type="number"
                min={200}
                max={4096}
                step={10}
                value={settings.customCanvasWidth}
                onChange={(e) => {
                  const val = Math.max(
                    200,
                    Math.min(4096, parseInt(e.target.value, 10) || 200)
                  );
                  onUpdateSettings('aspectRatio', 'custom');
                  onUpdateSettings('customCanvasWidth', val);
                }}
                className="w-full h-[26px] px-2 bg-white border border-[#DCDCDC] focus:border-[#171717] text-[11px] font-mono text-[#171717] outline-none"
              />
            </div>

            <div>
              <label className="block text-[9.5px] text-[#737373] mb-0.5">
                height (px)
              </label>
              <input
                type="number"
                min={200}
                max={4096}
                step={10}
                value={settings.customCanvasHeight}
                onChange={(e) => {
                  const val = Math.max(
                    200,
                    Math.min(4096, parseInt(e.target.value, 10) || 200)
                  );
                  onUpdateSettings('aspectRatio', 'custom');
                  onUpdateSettings('customCanvasHeight', val);
                }}
                className="w-full h-[26px] px-2 bg-white border border-[#DCDCDC] focus:border-[#171717] text-[11px] font-mono text-[#171717] outline-none"
              />
            </div>
          </div>
        </div>

        <StudioSliderRow
          label="mark scale"
          value={settings.markScale}
          min={25}
          max={90}
          step={1}
          displayValue={`${settings.markScale}%`}
          onChange={(v) => onUpdateSettings('markScale', v)}
        />

        <StudioSliderRow
          label="camera zoom"
          value={activeCameraKey.zoom}
          min={0.5}
          max={5.5}
          step={0.05}
          displayValue={`${activeCameraKey.zoom.toFixed(2)}×`}
          onChange={(v) => onUpdateActiveCameraKey({ zoom: v })}
        />

        <StudioSliderRow
          label="camera angle"
          value={activeCameraKey.angle}
          min={-180}
          max={180}
          step={1}
          displayValue={`${activeCameraKey.angle.toFixed(0)}°`}
          onChange={(v) => onUpdateActiveCameraKey({ angle: v })}
        />

        <StudioSliderRow
          label="pan left · right"
          value={activeCameraKey.panX}
          min={-100}
          max={100}
          step={1}
          displayValue={`${Math.round(activeCameraKey.panX)}%`}
          onChange={(v) => onUpdateActiveCameraKey({ panX: v })}
        />

        <StudioSliderRow
          label="pan up · down"
          value={activeCameraKey.panY}
          min={-100}
          max={100}
          step={1}
          displayValue={`${Math.round(activeCameraKey.panY)}%`}
          onChange={(v) => onUpdateActiveCameraKey({ panY: v })}
        />

        <div className="flex items-center justify-between px-1 pt-1">
          <button
            type="button"
            onClick={onAddCameraKey}
            className="text-[11px] text-[#171717] hover:underline font-medium"
          >
            + add key
          </button>
          <button
            type="button"
            onClick={onDeleteCameraKey}
            className="text-[11px] text-[#737373] hover:text-[#171717] hover:underline font-medium"
          >
            delete key
          </button>
          <button
            type="button"
            onClick={onResetCameraKeys}
            className="text-[11px] text-[#737373] hover:text-[#171717] hover:underline font-medium"
          >
            reset camera
          </button>
        </div>
      </div>

      {/* GROUP 5: Live Vector Linter (Pen Check) & Smart Auto-Fix */}
      <div className="p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[#171717]">
            5. Vector Audit (Pen Check)
          </span>
        </div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Checks curve extremes, handle balance, kinks, and redundant nodes.
        </p>

        {/* One-Click Smart Physics Auto-Clean Button */}
        {(penCheck.diagonalHandlesCount > 0 ||
          penCheck.nearSmoothKinksCount > 0 ||
          penCheck.redundantPointsCount > 0) && (
          <button
            type="button"
            onClick={onAutoOptimizeGeometry}
            className="w-full h-[30px] mb-3 bg-[#171717] hover:bg-[#2E2E2E] text-white text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Auto-Fix Kinks & Snap Handles</span>
          </button>
        )}

        <div className="space-y-2 mb-4">
          {penCheck.items.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-2 text-[11px] leading-relaxed"
            >
              <span
                className={`w-[5.5px] h-[5.5px] mt-[5px] shrink-0 ${
                  item.status === 'pass' ? 'bg-[#22A05B]' : 'bg-[#EA580C]'
                }`}
              />
              <p className="text-[#737373]">
                <span className="text-[#171717] font-medium">
                  {item.boldText}
                </span>{' '}
                {item.detailText}
              </p>
            </div>
          ))}
        </div>

        <ul className="space-y-1.5 pt-2.5 border-t border-[#ECECEC] text-[10.5px] leading-relaxed text-[#737373]">
          <li className="flex items-start gap-2">
            <span className="text-[#8E8E8E]">•</span>
            <span>
              <strong className="text-[#171717] font-medium">anchors</strong>{' '}
              set points;{' '}
              <strong className="text-[#171717] font-medium">handles</strong>{' '}
              set direction and pull.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-[#8E8E8E]">•</span>
            <span>
              put anchors at curve extremes so handles sit flat or upright.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-[#8E8E8E]">•</span>
            <span>
              for a circular arc, make each handle about 55% of the radius.
            </span>
          </li>
        </ul>
      </div>
    </aside>
  );
};
