import React from 'react';
import {
  FileCode2,
  Film,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  logoName: string;
  isRecordingVideo: boolean;
  recordingProgress: number; // 0..100
  onExportVideo: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  logoName,
  isRecordingVideo,
  recordingProgress,
  onExportVideo,
  onExportSvg,
  onExportPng,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-[420px] bg-white border border-[#E5E5E5] shadow-xl p-5">
        <div className="flex items-center justify-between pb-3.5 border-b border-[#ECECEC]">
          <div>
            <h2 className="text-[14px] font-semibold text-[#171717]">
              Download {logoName}
            </h2>
            <p className="text-[11px] text-[#737373] mt-0.5">
              Export motion recording, vector construction grid, or high-res frame
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isRecordingVideo}
            className="p-1 text-[#737373] hover:text-[#171717] disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-2.5">
          {/* Option 1: Animated WebM Video */}
          <button
            type="button"
            onClick={onExportVideo}
            disabled={isRecordingVideo}
            className="w-full p-3.5 bg-[#F7F7F7] hover:bg-[#EFEFEF] disabled:opacity-70 border border-[#E5E5E5] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-[#171717] text-white flex items-center justify-center shrink-0">
                {isRecordingVideo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Film className="w-4 h-4" />
                )}
              </div>
              <div>
                <div className="text-[12px] font-semibold text-[#171717]">
                  {isRecordingVideo
                    ? `Recording Timeline (${Math.round(recordingProgress)}%)...`
                    : 'Animated Timeline Video (.webm)'}
                </div>
                <div className="text-[11px] text-[#737373]">
                  60fps full construction sequence with camera keyframes
                </div>
              </div>
            </div>
            <span className="text-[11px] font-mono text-[#525252]">60 FPS</span>
          </button>

          {/* Option 2: Vector Blueprint SVG */}
          <button
            type="button"
            onClick={onExportSvg}
            disabled={isRecordingVideo}
            className="w-full p-3.5 bg-[#F7F7F7] hover:bg-[#EFEFEF] disabled:opacity-50 border border-[#E5E5E5] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-[#EFEFEF] text-[#171717] border border-[#D4D4D4] flex items-center justify-center shrink-0">
                <FileCode2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[12px] font-semibold text-[#171717]">
                  Vector Blueprint (.svg)
                </div>
                <div className="text-[11px] text-[#737373]">
                  Editable SVG with construction lines, circles, nodes, and mark
                </div>
              </div>
            </div>
            <span className="text-[11px] font-mono text-[#525252]">SVG</span>
          </button>

          {/* Option 3: High-Res PNG */}
          <button
            type="button"
            onClick={onExportPng}
            disabled={isRecordingVideo}
            className="w-full p-3.5 bg-[#F7F7F7] hover:bg-[#EFEFEF] disabled:opacity-50 border border-[#E5E5E5] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-[#EFEFEF] text-[#171717] border border-[#D4D4D4] flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[12px] font-semibold text-[#171717]">
                  High-Resolution Frame (.png)
                </div>
                <div className="text-[11px] text-[#737373]">
                  2× Retina raster snapshot of the current canvas frame
                </div>
              </div>
            </div>
            <span className="text-[11px] font-mono text-[#525252]">2× PNG</span>
          </button>
        </div>

        <div className="pt-3 border-t border-[#ECECEC] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isRecordingVideo}
            className="h-[28px] px-3 bg-[#EFEFEF] hover:bg-[#E4E4E4] text-[#171717] text-[11px] font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
