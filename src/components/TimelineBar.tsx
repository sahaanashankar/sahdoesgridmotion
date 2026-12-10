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
  cameraKeyframes: CameraKeyframe[];
  selectedKeyframeId: string | null;
  onSelectKeyframe: (id: string) => void;
  onMoveKeyframeProgress: (id: string, nextProgress: number) => void;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  isPlaying,
  onTogglePlay,
  onRestart,
  progress,
  onSeekProgress,
  currentTimeSec,
  totalDurationSec,
  cameraKeyframes,
  selectedKeyframeId,
  onSelectKeyframe,
  onMoveKeyframeProgress,
}) => {
  const cameraTrackRef = useRef<HTMLDivElement | null>(null);
  const [draggingKeyId, setDraggingKeyId] = useState<string | null>(null);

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

  const progressPercent = Math.max(0, Math.min(100, progress * 100));

  return (
    <div className="h-[68px] bg-white border-t border-[#E5E5E5] px-4 py-2.5 flex flex-col justify-between select-none shrink-0 z-10">
      {/* Row 1: Play/Pause, Rewind, Scrubber, Time Readout */}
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

        {/* Main Scrubber Input */}
        <div className="flex-1 flex items-center">
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={progress}
            onChange={(e) => onSeekProgress(parseFloat(e.target.value))}
            style={{
              background: `linear-gradient(to right, #171717 0%, #171717 ${progressPercent}%, #E0E0E0 ${progressPercent}%, #E0E0E0 100%)`,
              height: '2px',
            }}
            className="studio-slider w-full"
          />
        </div>

        {/* Tabular Time Readout */}
        <div className="w-[82px] text-right text-[11px] font-mono tabular-nums text-[#737373] shrink-0">
          {currentTimeSec.toFixed(2)} / {totalDurationSec.toFixed(2)} s
        </div>
      </div>

      {/* Row 2: Camera Keyframes Diamond Track */}
      <div className="flex items-center gap-3 h-[18px]">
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
              Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))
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

        {/* Right spacer matching time readout width */}
        <div className="w-[82px] shrink-0" />
      </div>
    </div>
  );
};
