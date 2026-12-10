import React, { useState } from 'react';
import {
  Check,
  Download,
  Grid2x2,
  PanelLeft,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

interface TopBarProps {
  leftSidebarOpen: boolean;
  onToggleLeftSidebar: () => void;
  onAutoOptimizeGeometry: () => void;
  onResetStudio: () => void;
  onOpenExportModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  leftSidebarOpen,
  onToggleLeftSidebar,
  onAutoOptimizeGeometry,
  onResetStudio,
  onOpenExportModal,
}) => {
  const [optimizedFeedback, setOptimizedFeedback] = useState(false);

  const handleOptimizeClick = () => {
    onAutoOptimizeGeometry();
    setOptimizedFeedback(true);
    setTimeout(() => setOptimizedFeedback(false), 1800);
  };

  return (
    <header className="h-[46px] bg-white border-b border-[#E5E5E5] flex items-center justify-between select-none shrink-0 z-20">
      {/* Left Brand Cell matching Left Sidebar width (248px) */}
      <div className="w-[248px] h-full px-3.5 border-r border-[#E5E5E5] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 bg-[#171717] text-white rounded-[4px] flex items-center justify-center shrink-0">
            <Grid2x2 className="w-3.5 h-3.5 stroke-[2]" />
          </div>
          <span className="font-bold text-[14px] tracking-tight text-[#171717] whitespace-nowrap">
            Grid Motion
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleLeftSidebar}
          title={leftSidebarOpen ? 'Collapse left panel' : 'Expand left panel'}
          className="p-1 text-[#737373] hover:text-[#171717] rounded transition-colors"
        >
          <PanelLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Center / Right Bar: Purposeful Studio Actions Only */}
      <div className="flex-1 h-full px-4 flex items-center justify-between gap-4">
        <div className="hidden md:flex items-center gap-2 text-[11.5px] text-[#737373]">
          <span>Smart Vector Physics & Procedural Construction Grid</span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={handleOptimizeClick}
            title="Snap near-axis handles to true extremes, align kinks, and remove redundant points"
            className="h-[30px] px-3 bg-[#F0F0F0] hover:bg-[#E5E5E5] text-[#171717] text-[11.5px] font-medium rounded-[3px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {optimizedFeedback ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Curves Optimized</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Auto-Clean Curves</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onResetStudio}
            title="Reset all grid, timing, and camera settings to default"
            className="h-[30px] px-3 bg-[#F0F0F0] hover:bg-[#E5E5E5] text-[#171717] text-[11.5px] font-medium rounded-[3px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onOpenExportModal}
            className="h-[30px] px-3.5 bg-[#171717] hover:bg-[#2E2E2E] text-white text-[11.5px] font-medium rounded-[3px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>
    </header>
  );
};
