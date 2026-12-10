import React, { useRef, useState } from 'react';
import { Code, Plus, Upload, X } from 'lucide-react';
import { LogoAsset, MotionMode, StudioSettings } from '../types/logoGrid';
import { subPathsToSvgD } from '../utils/svgParser';

interface LeftSidebarProps {
  isOpen: boolean;
  presets: LogoAsset[];
  activeLogoId: string;
  onSelectLogo: (id: string) => void;
  onUploadSvgFiles: (files: FileList | File[], targetSlotIndex?: number) => void;
  onAddSvgFromCode: (name: string, svgCode: string) => boolean;
  onRemoveCustomLogo: (id: string) => void;
  settings: StudioSettings;
  totalDurationSec: number;
  onUpdateSettings: <K extends keyof StudioSettings>(
    key: K,
    value: StudioSettings[K]
  ) => void;
}

const MOTION_MODES: Array<{
  id: MotionMode;
  label: string;
  tooltip: string;
}> = [
  {
    id: 'default',
    label: 'Default',
    tooltip: 'Draws structural guides & circles first, then traces and fills the mark.',
  },
  {
    id: 'lines-circle',
    label: 'Lines/Circle',
    tooltip: 'Sweeps guides, dashed circles, and diagonal hatch shading before solid fill.',
  },
  {
    id: 'pen',
    label: 'Pen',
    tooltip: 'Plots rough polygon anchors first, then pulls Bézier handles into smooth curves.',
  },
  {
    id: 'measure',
    label: 'Measure',
    tooltip: 'Full-bleed architectural blueprint with rotating radius sweep hands & ratios.',
  },
  {
    id: 'pen-tool',
    label: 'Pen tool',
    tooltip: 'Smooth camera glide across focal curves as handles twist/tug into tension.',
  },
  {
    id: 'clean',
    label: 'Clean',
    tooltip: 'Presentation schematic with 16u/8u dimension bars and proportional circle badges.',
  },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  isOpen,
  presets,
  activeLogoId,
  onSelectLogo,
  onUploadSvgFiles,
  onAddSvgFromCode,
  onRemoveCustomLogo,
  settings,
  totalDurationSec,
  onUpdateSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetSlot, setTargetSlot] = useState<number | undefined>(undefined);
  const [isEditingExamples, setIsEditingExamples] = useState(false);
  const [hoveredMotion, setHoveredMotion] = useState<MotionMode | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Paste SVG code drawer state
  const [showPasteSvg, setShowPasteSvg] = useState(false);
  const [pasteName, setPasteName] = useState('');
  const [pasteCode, setPasteCode] = useState('');
  const [pasteError, setPasteError] = useState(false);

  if (!isOpen) return null;

  // Dynamic grid: always show all loaded logos + at least 1 empty '+' slot (rounded up to multiples of 3, minimum 9 slots)
  const minSlots = Math.max(9, Math.ceil((presets.length + 1) / 3) * 3);
  const slots = Array.from(
    { length: minSlots },
    (_, idx) => presets[idx] || null
  );

  const handleTriggerUpload = (slotIndex?: number) => {
    setTargetSlot(slotIndex);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadSvgFiles(e.target.files, targetSlot);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadSvgFiles(e.dataTransfer.files);
    }
  };

  const handlePasteSubmit = () => {
    const raw = pasteCode.trim();
    if (!raw) return;
    const normalizedSvg = raw.includes('<svg')
      ? raw
      : raw.includes('<path')
        ? `<svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg">${raw}</svg>`
        : `<svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg"><path d="${raw}" /></svg>`;
    const ok = onAddSvgFromCode(pasteName.trim() || 'Pasted SVG', normalizedSvg);
    if (ok) {
      setPasteName('');
      setPasteCode('');
      setPasteError(false);
      setShowPasteSvg(false);
    } else {
      setPasteError(true);
    }
  };

  const durationPercent = ((settings.duration - 0.2) / (2.5 - 0.2)) * 100;
  const customLengthVal = settings.targetDurationSec ?? Math.round(totalDurationSec);
  const customLengthPercent = Math.max(
    0,
    Math.min(100, ((customLengthVal - 2) / (30 - 2)) * 100)
  );
  const trimEndPercent = Math.max(
    0,
    Math.min(100, ((settings.trimEndProgress - 0.15) / (1 - 0.15)) * 100)
  );
  const effectiveEndSec = totalDurationSec * settings.trimEndProgress;

  const activeOrHoveredMode = hoveredMotion || settings.motionMode;
  const activeModeInfo = MOTION_MODES.find((m) => m.id === activeOrHoveredMode);

  const DURATION_PRESETS: Array<{ label: string; value: number | null }> = [
    { label: 'Auto', value: null },
    { label: '5s', value: 5 },
    { label: '10s', value: 10 },
    { label: '15s', value: 15 },
    { label: '20s', value: 20 },
    { label: '25s', value: 25 },
  ];

  return (
    <aside className="w-[248px] h-full bg-white border-r border-[#E5E5E5] flex flex-col select-none shrink-0 z-10 overflow-y-auto studio-scroll">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".svg,image/svg+xml"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Section 1: Example / Logo Source */}
      <div
        className={`p-3.5 border-b border-[#ECECEC] transition-colors ${
          isDraggingOver ? 'bg-[#FFF7ED]' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={handleDrop}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-semibold text-[#171717]">
              Example Library
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F2F2F2] text-[#737373]">
              {presets.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsEditingExamples((prev) => !prev)}
            className={`text-[11px] transition-colors ${
              isEditingExamples
                ? 'text-[#171717] font-semibold underline'
                : 'text-[#8E8E8E] hover:text-[#171717]'
            }`}
          >
            {isEditingExamples ? 'done' : 'edit'}
          </button>
        </div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Click any mark, drop multiple .svg files, or paste raw SVG code.
        </p>

        {/* Expandable 3-Column SVG Grid (no 9-slot limit) */}
        <div className="grid grid-cols-3 gap-1.5 mb-2 max-h-[236px] overflow-y-auto studio-scroll pr-0.5">
          {slots.map((preset, idx) => {
            if (!preset) {
              return (
                <button
                  key={`empty-slot-${idx}`}
                  type="button"
                  onClick={() => handleTriggerUpload(idx)}
                  title="Add custom SVG(s)"
                  className="aspect-square bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#737373] hover:text-[#171717] flex items-center justify-center transition-colors"
                >
                  <Plus className="w-4 h-4 stroke-[1.75]" />
                </button>
              );
            }

            const isActive = preset.id === activeLogoId;
            const pathD = subPathsToSvgD(preset.paths, 1, 0, 0);

            return (
              <div key={preset.id} className="relative group aspect-square">
                <button
                  type="button"
                  onClick={() => onSelectLogo(preset.id)}
                  title={preset.name}
                  className={`w-full h-full flex items-center justify-center p-2.5 transition-all ${
                    isActive
                      ? 'bg-white border-[1.5px] border-[#171717]'
                      : 'bg-[#EFEFEF] hover:bg-[#E5E5E5] border border-transparent'
                  }`}
                >
                  <svg
                    viewBox="0 0 1000 1000"
                    className="w-full h-full overflow-visible"
                  >
                    <path d={pathD} fill="#171717" fillRule="evenodd" />
                  </svg>
                </button>

                {isEditingExamples && presets.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveCustomLogo(preset.id);
                    }}
                    title={`Remove ${preset.name}`}
                    className="absolute -top-1 -right-1 w-4 h-4 bg-[#171717] text-white rounded-full flex items-center justify-center shadow"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Action Buttons: Multi-File Upload + Paste SVG Code */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleTriggerUpload()}
            className="h-[28px] px-2 bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#171717] text-[11px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Upload className="w-3 h-3 stroke-[2] shrink-0" />
            <span className="truncate">Upload SVG</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowPasteSvg((prev) => !prev);
              setPasteError(false);
            }}
            className={`h-[28px] px-2 text-[11px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              showPasteSvg
                ? 'bg-[#171717] text-white'
                : 'bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#171717]'
            }`}
          >
            <Code className="w-3 h-3 stroke-[2] shrink-0" />
            <span className="truncate">Paste SVG</span>
          </button>
        </div>

        {/* Inline Paste SVG Code Drawer */}
        {showPasteSvg && (
          <div className="mt-2 p-2.5 bg-[#F8F8F8] border border-[#E5E5E5] space-y-2">
            <input
              type="text"
              placeholder="Logo name (e.g. Acme Mark)"
              value={pasteName}
              onChange={(e) => setPasteName(e.target.value)}
              className="w-full h-[26px] px-2 bg-white border border-[#DCDCDC] focus:border-[#171717] text-[11px] text-[#171717] outline-none"
            />
            <textarea
              rows={3}
              placeholder="Paste <svg>...</svg> or path d='M...' here"
              value={pasteCode}
              onChange={(e) => {
                setPasteCode(e.target.value);
                setPasteError(false);
              }}
              className="w-full p-2 bg-white border border-[#DCDCDC] focus:border-[#171717] text-[10.5px] font-mono text-[#171717] outline-none resize-none"
            />
            {pasteError && (
              <div className="text-[10px] text-[#DC2626]">
                Could not parse valid vector paths from that SVG snippet.
              </div>
            )}
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowPasteSvg(false)}
                className="h-[24px] px-2 bg-[#EFEFEF] hover:bg-[#E2E2E2] text-[#525252] text-[10.5px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePasteSubmit}
                className="h-[24px] px-2.5 bg-[#171717] hover:bg-[#2E2E2E] text-white text-[10.5px] font-medium"
              >
                + Add to Library
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Motion Choreography */}
      <div className="p-3.5 border-b border-[#ECECEC]">
        <div className="text-[12px] font-semibold text-[#171717]">Motion</div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Choose how guides, Bézier handles, and camera physics execute.
        </p>

        <div className="grid grid-cols-3 gap-1.5 mb-2.5">
          {MOTION_MODES.map((mode) => {
            const isSelected = settings.motionMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onUpdateSettings('motionMode', mode.id)}
                onMouseEnter={() => setHoveredMotion(mode.id)}
                onMouseLeave={() => setHoveredMotion(null)}
                className={`h-[28px] px-1.5 text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                  isSelected
                    ? 'bg-[#171717] text-white'
                    : 'bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#262626]'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Helpful Info Box explaining the active/hovered Motion mode */}
        {activeModeInfo && (
          <div className="px-2.5 py-2 bg-[#F7F7F7] border border-[#E5E5E5] text-[10.5px] leading-relaxed text-[#525252]">
            <span className="font-semibold text-[#171717]">
              {activeModeInfo.label}:
            </span>{' '}
            {activeModeInfo.tooltip}
          </div>
        )}
      </div>

      {/* Section 3: Duration, Video Length Presets & End Point */}
      <div className="p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[#171717]">
            Duration & Video End
          </span>
          <span className="text-[10.5px] font-mono px-1.5 py-0.5 bg-[#F2F2F2] text-[#171717]">
            {effectiveEndSec.toFixed(1)}s
          </span>
        </div>
        <p className="text-[10.5px] text-[#737373] leading-snug mt-0.5 mb-2.5">
          Pick a preset video duration or drag where the video should end.
        </p>

        {/* Quick Video Duration Presets: Auto, 5s, 10s, 15s, 20s, 25s */}
        <div className="text-[11px] text-[#525252] mb-1">
          video length presets
        </div>
        <div className="grid grid-cols-6 gap-1 mb-3">
          {DURATION_PRESETS.map((preset) => {
            const isSelected = settings.targetDurationSec === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  onUpdateSettings('targetDurationSec', preset.value);
                  onUpdateSettings('trimEndProgress', 1.0);
                }}
                className={`h-[26px] text-[10.5px] font-medium transition-colors ${
                  isSelected
                    ? 'bg-[#171717] text-white'
                    : 'bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#262626]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Custom Total Length Slider (2s .. 30s) */}
        <div className="mb-3">
          <div className="flex items-center justify-between text-[11px] text-[#525252] mb-1">
            <span>total video length</span>
            {settings.targetDurationSec === null && (
              <span className="text-[10px] text-[#8E8E8E]">auto mode</span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={2}
              max={30}
              step={0.5}
              value={customLengthVal}
              onChange={(e) =>
                onUpdateSettings('targetDurationSec', parseFloat(e.target.value))
              }
              style={{
                background: `linear-gradient(to right, #171717 0%, #171717 ${customLengthPercent}%, #D9D9D9 ${customLengthPercent}%, #D9D9D9 100%)`,
                height: '2px',
              }}
              className="studio-slider flex-1"
            />
            <span className="min-w-[42px] h-[22px] px-1.5 bg-[#EFEFEF] text-[#171717] text-[11px] font-mono tabular-nums flex items-center justify-center shrink-0">
              {totalDurationSec.toFixed(1)}s
            </span>
          </div>
        </div>

        {/* End Trim Cut Point Slider (15% .. 100%) */}
        <div className="mb-3">
          <div className="flex items-center justify-between text-[11px] text-[#525252] mb-1">
            <span>end video at (trim handle)</span>
            {settings.trimEndProgress < 0.995 && (
              <button
                type="button"
                onClick={() => onUpdateSettings('trimEndProgress', 1.0)}
                className="text-[10px] text-[#EA580C] hover:underline font-medium"
              >
                reset 100%
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={0.15}
              max={1.0}
              step={0.01}
              value={settings.trimEndProgress}
              onChange={(e) =>
                onUpdateSettings('trimEndProgress', parseFloat(e.target.value))
              }
              style={{
                background: `linear-gradient(to right, #EA580C 0%, #EA580C ${trimEndPercent}%, #D9D9D9 ${trimEndPercent}%, #D9D9D9 100%)`,
                height: '2px',
              }}
              className="studio-slider flex-1"
            />
            <span className="min-w-[42px] h-[22px] px-1.5 bg-[#EFEFEF] text-[#171717] text-[11px] font-mono tabular-nums flex items-center justify-center shrink-0">
              {effectiveEndSec.toFixed(1)}s
            </span>
          </div>
        </div>

        {/* Pace Scale (when in Auto mode) */}
        <div>
          <div className="text-[11px] text-[#525252] mb-1">
            animation pace scale
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={0.2}
              max={2.5}
              step={0.05}
              value={settings.duration}
              onChange={(e) => {
                onUpdateSettings('targetDurationSec', null);
                onUpdateSettings('duration', parseFloat(e.target.value));
              }}
              style={{
                background: `linear-gradient(to right, #171717 0%, #171717 ${durationPercent}%, #D9D9D9 ${durationPercent}%, #D9D9D9 100%)`,
                height: '2px',
              }}
              className="studio-slider flex-1"
            />
            <span className="min-w-[42px] h-[22px] px-1.5 bg-[#EFEFEF] text-[#171717] text-[11px] font-mono tabular-nums flex items-center justify-center shrink-0">
              {settings.duration.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
};
