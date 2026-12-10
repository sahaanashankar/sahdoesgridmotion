import React, { useRef, useState } from 'react';
import { Pause, Play, SkipBack } from 'lucide-react';
import { CameraKeyframe } from '../types/logoGrid';

interface TimelineBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  progress: number; // 0..1
  onSeekProgress: (nextProgress: number) => void;
  currentTimeSec: number;
  totalDurationSec: number;
  targetDurationSec: number | null;
  onSelectTargetDuration: (sec: number | null) => void;
  trimEndProgress: number; // 0.15..1.0
  onChangeTrimEndProgress: (nextEndProgress: number) => void;
  cameraKeyframes: CameraKeyframe[];
  selectedKeyframeId: string | null;
  onSelectKeyframe: (id: string) => void;
  onMoveKeyframeProgress: (id: string, nextProgress: number) => void;
}

const TIMELINE_DURATION_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: 'Auto', value: null },
  { label: '5s', value: 5 },
  { label: '10s', value: 10 },
  { label: '15s', value: 15 },
  { label: '20s', value: 20 },
  { label: '25s', value: 25 },
];

export const TimelineBar: React.FC<TimelineBarProps> = ({
  isPlaying,
  onTogglePlay,
  onRestart,
  progress,
  onSeekProgress,
  currentTimeSec,
  totalDurationSec,
  targetDurationSec,
  onSelectTargetDuration,
  trimEndProgress,
  onChangeTrimEndProgress,
  cameraKeyframes,
  selectedKeyframeId,
  onSelectKeyframe,
  onMoveKeyframeProgress,
}) => {
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);
  const cameraTrackRef = useRef<HTMLDivElement | null>(null);
  const [draggingKeyId, setDraggingKeyId] = useState<string | null>(null);
  const [draggingTrimEnd, setDraggingTrimEnd] = useState<boolean>(false);

  const handleKeyPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    keyframe: CameraKeyframe
  ) => {
    e.stopPropagation();
    onSelectKeyframe(keyframe.id);
    onSeekProgress(keyframe.progress);
    setDraggingKeyId(keyframe.id);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleKeyPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingKeyId || !cameraTrackRef.current) return;
    const rect = cameraTrackRef.current.getBoundingClientRect();
    const raw = (e.clientX - rect.left) / Math.max(1, rect.width);
    const clamped = Math.max(0, Math.min(1, raw));
    onMoveKeyframeProgress(draggingKeyId, clamped);
    onSeekProgress(clamped);
  };

  const handleKeyPointerUp = () => {
    setDraggingKeyId(null);
  };

  const handleTrimPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setDraggingTrimEnd(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleTrimPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingTrimEnd || !scrubberTrackRef.current) return;
    const rect = scrubberTrackRef.current.getBoundingClientRect();
    const raw = (e.clientX - rect.left) / Math.max(1, rect.width);
    const clamped = Math.max(0.15, Math.min(1.0, raw));
    onChangeTrimEndProgress(Number(clamped.toFixed(3)));
    if (progress > clamped) {
      onSeekProgress(clamped);
    }
  };

  const handleTrimPointerUp = () => {
    setDraggingTrimEnd(false);
  };

  const progressPercent = Math.max(0, Math.min(100, progress * 100));
  const trimEndPercent = Math.max(15, Math.min(100, trimEndProgress * 100));
  const effectiveEndSec = totalDurationSec * trimEndProgress;

  return (
    <div className="h-[74px] bg-white border-t border-[#E5E5E5] px-4 py-2.5 flex flex-col justify-between select-none shrink-0 z-10">
      {/* Row 1: Play/Pause, Rewind, Scrubber + Draggable End-Cut Marker, Time Readout */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0 w-[62px]">
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
            className="w-[28px] h-[28px] bg-[#171717] hover:bg-[#2E2E2E] text-white flex items-center justify-center transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            title="Restart from beginning"
            className="w-[28px] h-[28px] bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#171717] flex items-center justify-center transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5 fill-current" />
          </button>
        </div>

        {/* Main Scrubber Track + Draggable Video End Marker */}
        <div
          ref={scrubberTrackRef}
          className="relative flex-1 h-[24px] flex items-center"
        >
          {/* Shaded Cut/Trim Region after trimEndProgress */}
          {trimEndProgress < 0.995 && (
            <div
              style={{
                left: `${trimEndPercent}%`,
                width: `${100 - trimEndPercent}%`,
              }}
              className="absolute top-1/2 -translate-y-1/2 h-[10px] bg-[#EA580C]/15 border-l border-[#EA580C] pointer-events-none"
            />
          )}

          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            onChange={(e) => {
              const nextVal = Math.min(
                trimEndProgress,
                parseFloat(e.target.value)
              );
              onSeekProgress(nextVal);
            }}
            style={{
              background: `linear-gradient(to right, #171717 0%, #171717 ${progressPercent}%, #D6D6D6 ${progressPercent}%, #D6D6D6 ${trimEndPercent}%, #F0F0F0 ${trimEndPercent}%, #F0F0F0 100%)`,
              height: '2px',
            }}
            className="studio-slider w-full"
          />

          {/* Draggable Video End Marker Handle (] END) */}
          <button
            type="button"
            onPointerDown={handleTrimPointerDown}
            onPointerMove={handleTrimPointerMove}
            onPointerUp={handleTrimPointerUp}
            style={{ left: `${trimEndPercent}%` }}
            title={`Drag to set where video ends (${effectiveEndSec.toFixed(1)}s)`}
            className="group absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[14px] h-[20px] flex items-center justify-center cursor-ew-resize z-20"
          >
            {/* End Bracket Handle Visual */}
            <span
              className={`w-[5px] h-[15px] border-r-[2.5px] border-t-[2px] border-b-[2px] transition-colors ${
                draggingTrimEnd || trimEndProgress < 0.995
                  ? 'border-[#EA580C]'
                  : 'border-[#525252] group-hover:border-[#EA580C]'
              }`}
            />

            {/* Floating End Time Badge on Hover or Drag */}
            <span
              className={`absolute -top-[22px] right-0 px-1.5 py-0.5 bg-[#171717] text-white text-[9.5px] font-mono whitespace-nowrap pointer-events-none transition-opacity ${
                draggingTrimEnd
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              End: {effectiveEndSec.toFixed(1)}s
            </span>
          </button>
        </div>

        {/* Tabular Time Readout */}
        <div className="min-w-[94px] text-right text-[11px] font-mono tabular-nums text-[#737373] shrink-0">
          {currentTimeSec.toFixed(2)} / {effectiveEndSec.toFixed(2)} s
        </div>
      </div>

      {/* Row 2: Camera Keyframes Track + Quick Duration Preset Pills (Auto, 5s, 10s, 15s, 20s, 25s) */}
      <div className="flex items-center gap-3 h-[20px]">
        <div className="w-[62px] text-[11px] text-[#8E8E8E] shrink-0">
          camera
        </div>

        <div
          ref={cameraTrackRef}
          onClick={(e) => {
            if (!cameraTrackRef.current) return;
            const rect = cameraTrackRef.current.getBoundingClientRect();
            const nextP = Math.max(
              0,
              Math.min(
                trimEndProgress,
                (e.clientX - rect.left) / Math.max(1, rect.width)
              )
            );
            onSeekProgress(nextP);
          }}
          className="relative flex-1 h-full flex items-center cursor-pointer"
        >
          {/* Horizontal Track Line */}
          <div className="w-full h-[1.5px] bg-[#E2E2E2]" />

          {/* Diamond Keyframe Markers */}
          {cameraKeyframes.map((kf) => {
            const isSelected = kf.id === selectedKeyframeId;
            return (
              <button
                key={kf.id}
                type="button"
                onPointerDown={(e) => handleKeyPointerDown(e, kf)}
                onPointerMove={handleKeyPointerMove}
                onPointerUp={handleKeyPointerUp}
                style={{ left: `${kf.progress * 100}%` }}
                title={`Camera Keyframe (${Math.round(kf.progress * 100)}%) — Zoom ${kf.zoom.toFixed(2)}x`}
                className={`absolute -translate-x-1/2 w-2.5 h-2.5 rotate-45 transition-transform ${
                  isSelected
                    ? 'bg-[#171717] scale-125 ring-2 ring-black/15'
                    : 'bg-[#A8A8A8] hover:bg-[#525252] hover:scale-110'
                }`}
              />
            );
          })}
        </div>

        {/* Quick Video Duration Presets right on Timeline Bar */}
        <div className="flex items-center gap-1 shrink-0">
          {TIMELINE_DURATION_PRESETS.map((preset) => {
            const isActive = targetDurationSec === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  onSelectTargetDuration(preset.value);
                  onChangeTrimEndProgress(1.0);
                }}
                title={
                  preset.value
                    ? `Set video duration to ${preset.value} seconds`
                    : 'Automatic duration based on mode & speed'
                }
                className={`h-[18px] px-1.5 text-[10px] font-mono transition-colors ${
                  isActive
                    ? 'bg-[#171717] text-white font-medium'
                    : 'bg-[#EFEFEF] hover:bg-[#E2E2E2] text-[#525252]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
