/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasStage } from './components/CanvasStage';
import { ExportModal } from './components/ExportModal';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { TimelineBar } from './components/TimelineBar';
import { TopBar } from './components/TopBar';
import {
  COLOR_THEMES,
  DEFAULT_CAMERA_KEYFRAMES,
  DEFAULT_STUDIO_SETTINGS,
  getInitialPresets,
} from './data/presets';
import {
  BezierSubPath,
  CameraKeyframe,
  ColorThemeId,
  LogoAsset,
  MotionMode,
  StudioSettings,
} from './types/logoGrid';
import {
  autoOptimizeSubPaths,
  computePenCheck,
  extractConstructionGeometry,
  transformSubPathsToArtboard,
} from './utils/geometryEngine';
import { parseSvgDocument } from './utils/svgParser';

const BASE_MODE_DURATIONS: Record<MotionMode, number> = {
  default: 7.04,
  'lines-circle': 7.96,
  pen: 5.86,
  measure: 4.37,
  'pen-tool': 4.1,
  clean: 4.22,
};

const PEN_TOOL_PRESET_DURATIONS: Record<string, number> = {
  outline: 4.1,
  twist: 3.2,
  lime: 4.46,
  blueprint: 3.2,
};

export default function App() {
  const [presets, setPresets] = useState<LogoAsset[]>(() => getInitialPresets());
  const [activeLogoId, setActiveLogoId] = useState<string>('meta');
  const [leftSidebarOpen, setLeftSidebarOpen] = useState<boolean>(true);
  const [settings, setSettings] = useState<StudioSettings>(
    DEFAULT_STUDIO_SETTINGS
  );

  // Camera Keyframes state
  const [cameraKeyframes, setCameraKeyframes] = useState<CameraKeyframe[]>(
    DEFAULT_CAMERA_KEYFRAMES
  );
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(
    DEFAULT_CAMERA_KEYFRAMES[0].id
  );

  // Timeline playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [progress, setProgress] = useState<number>(0.0);
  const playDirectionRef = useRef<1 | -1>(1);

  // Export Modal state
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const [recordingProgress, setRecordingProgress] = useState<number>(0);

  // Center Viewport measurement for responsive Artboard sizing
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewportDims, setViewportDims] = useState<{
    width: number;
    height: number;
  }>({ width: 880, height: 740 });

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportDims({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute Artboard pixel dimensions from viewportDims + settings.aspectRatio / customCanvasWidth / customCanvasHeight
  const artboardSize = useMemo(() => {
    const availW = Math.max(320, viewportDims.width - 96);
    const availH = Math.max(320, viewportDims.height - 96);

    let ratioWH = 4 / 5;
    if (settings.aspectRatio === '1:1') ratioWH = 1;
    else if (settings.aspectRatio === '16:9') ratioWH = 16 / 9;
    else if (settings.aspectRatio === '9:16') ratioWH = 9 / 16;
    else if (settings.aspectRatio === '4:3') ratioWH = 4 / 3;
    else if (settings.aspectRatio === 'custom') {
      ratioWH =
        Math.max(200, settings.customCanvasWidth) /
        Math.max(200, settings.customCanvasHeight);
    }

    let w = availH * ratioWH;
    let h = availH;
    if (w > availW) {
      w = availW;
      h = availW / ratioWH;
    }

    return {
      width: Math.round(w),
      height: Math.round(h),
    };
  }, [
    viewportDims,
    settings.aspectRatio,
    settings.customCanvasWidth,
    settings.customCanvasHeight,
  ]);

  // Active Logo Asset
  const activeLogo = useMemo(() => {
    return presets.find((p) => p.id === activeLogoId) || presets[0];
  }, [presets, activeLogoId]);

  // Transform active logo's normalized 1000x1000 paths to artboard coordinates
  const artboardPaths = useMemo(() => {
    return transformSubPathsToArtboard(
      activeLogo.paths,
      artboardSize.width,
      artboardSize.height,
      settings.markScale
    );
  }, [
    activeLogo.paths,
    artboardSize.width,
    artboardSize.height,
    settings.markScale,
  ]);

  // Extract geometric construction lines and osculating circles
  const constructionGeometry = useMemo(() => {
    return extractConstructionGeometry(
      artboardPaths,
      artboardSize.width,
      artboardSize.height,
      settings.mergeTolerance,
      settings.circlesDensity,
      settings.reach
    );
  }, [
    artboardPaths,
    artboardSize.width,
    artboardSize.height,
    settings.mergeTolerance,
    settings.circlesDensity,
    settings.reach,
  ]);

  // Compute live Pen Check diagnostics
  const penCheckReport = useMemo(() => {
    return computePenCheck(activeLogo.paths);
  }, [activeLogo.paths]);

  // Compute Total Duration in seconds matching reference videos or user preset
  const totalDurationSec = useMemo(() => {
    if (settings.targetDurationSec !== null) {
      return Math.max(1.5, settings.targetDurationSec);
    }
    const base =
      settings.motionMode === 'pen-tool'
        ? PEN_TOOL_PRESET_DURATIONS[settings.penToolPreset] || 4.1
        : BASE_MODE_DURATIONS[settings.motionMode] || 7.04;
    const speedScale = settings.duration / 0.8;
    const holdDelta = (settings.hold - 1.6) * 0.45;
    const staggerDelta = (settings.stagger - 1.0) * 0.6;
    return Math.max(1.8, base * speedScale + holdDelta + staggerDelta);
  }, [
    settings.targetDurationSec,
    settings.motionMode,
    settings.penToolPreset,
    settings.duration,
    settings.hold,
    settings.stagger,
  ]);

  const currentTimeSec = progress * totalDurationSec;

  // Timeline Animation Loop
  useEffect(() => {
    if (!isPlaying || settings.canvasMode !== 'play' || isRecordingVideo) {
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    const endLimit = Math.max(0.15, Math.min(1, settings.trimEndProgress));

    const tick = (now: number) => {
      const dtSec = Math.min(0.06, (now - lastTs) / 1000);
      lastTs = now;

      setProgress((prev) => {
        const delta = (dtSec / totalDurationSec) * playDirectionRef.current;
        let next = prev + delta;

        if (next >= endLimit) {
          if (settings.loopWithReverse) {
            playDirectionRef.current = -1;
            next = endLimit - (next - endLimit);
          } else {
            next = 0;
          }
        } else if (next <= 0) {
          playDirectionRef.current = 1;
          next = Math.abs(next);
        }

        return Math.max(0, Math.min(endLimit, next));
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    settings.canvasMode,
    settings.loopWithReverse,
    settings.trimEndProgress,
    totalDurationSec,
    isRecordingVideo,
  ]);

  // Update a single setting and sync contextual preset colors / playhead
  const handleUpdateSettings = useCallback(
    <K extends keyof StudioSettings>(key: K, value: StudioSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        const theme = COLOR_THEMES[next.colorTheme] || COLOR_THEMES.orange;

        if (key === 'motionMode') {
          const mode = value as MotionMode;
          if (mode === 'measure') {
            next.customGroundColor =
              next.colorTheme === 'black' ? '#141414' : theme.swatchHex;
            next.customGuidesColor =
              next.colorTheme === 'black'
                ? '#525252'
                : next.colorTheme === 'green'
                  ? '#053B1E'
                  : next.colorTheme === 'burgundy'
                    ? '#380B12'
                    : '#6B2404';
            next.customOutlineColor =
              next.colorTheme === 'black' ? '#FFFFFF' : theme.ground;
            next.customFillColor =
              next.colorTheme === 'black' ? '#FFFFFF' : theme.ground;
            next.customPointsColor =
              next.colorTheme === 'black' ? '#FFFFFF' : theme.ground;
          } else if (mode === 'pen-tool') {
            if (next.penToolPreset === 'outline') {
              next.customGroundColor = '#D2F88E';
              next.customFillColor = '#141414';
              next.customOutlineColor = '#141414';
              next.customPointsColor = '#141414';
              next.customGuidesColor = '#84A942';
            } else if (next.penToolPreset === 'twist') {
              next.customGroundColor = '#0A0A0A';
              next.customFillColor = '#FFFFFF';
              next.customOutlineColor = '#FFFFFF';
              next.customPointsColor = '#6EE748';
              next.customGuidesColor = '#404040';
            } else if (next.penToolPreset === 'lime') {
              next.customGroundColor = '#0D0D0D';
              next.customFillColor = '#FFFFFF';
              next.customOutlineColor = '#E5E5E5';
              next.customPointsColor = '#CEF728';
              next.customGuidesColor = '#333333';
            } else if (next.penToolPreset === 'blueprint') {
              next.customGroundColor = '#071330';
              next.customFillColor = '#FFFFFF';
              next.customOutlineColor = '#1D56E8';
              next.customPointsColor = '#1D56E8';
              next.customGuidesColor = '#1E3A8A';
            }
            next.penToolBg = next.customGroundColor;
            next.penToolAnchors = next.customPointsColor;
          } else if (mode === 'clean') {
            next.customGroundColor = next.cleanBg || '#000000';
            next.customFillColor = next.cleanShape || '#1D56E8';
            next.customOutlineColor = next.cleanLines || '#FFFFFF';
            next.customPointsColor = next.cleanLines || '#FFFFFF';
            next.customGuidesColor = '#4A4A4A';
          } else {
            next.customGroundColor = theme.ground;
            next.customGuidesColor = theme.guides;
            next.customOutlineColor = theme.outline;
            next.customFillColor = theme.fill;
            next.customPointsColor = theme.points;
          }
        } else if (key === 'penToolPreset') {
          if (value === 'outline') {
            next.customGroundColor = '#D2F88E';
            next.customFillColor = '#141414';
            next.customOutlineColor = '#141414';
            next.customPointsColor = '#141414';
            next.customGuidesColor = '#84A942';
          } else if (value === 'twist') {
            next.customGroundColor = '#0A0A0A';
            next.customFillColor = '#FFFFFF';
            next.customOutlineColor = '#FFFFFF';
            next.customPointsColor = '#6EE748';
            next.customGuidesColor = '#404040';
          } else if (value === 'lime') {
            next.customGroundColor = '#0D0D0D';
            next.customFillColor = '#FFFFFF';
            next.customOutlineColor = '#E5E5E5';
            next.customPointsColor = '#CEF728';
            next.customGuidesColor = '#333333';
          } else if (value === 'blueprint') {
            next.customGroundColor = '#071330';
            next.customFillColor = '#FFFFFF';
            next.customOutlineColor = '#1D56E8';
            next.customPointsColor = '#1D56E8';
            next.customGuidesColor = '#1E3A8A';
          }
          next.penToolBg = next.customGroundColor;
          next.penToolAnchors = next.customPointsColor;
        } else if (key === 'customGroundColor') {
          next.penToolBg = String(value);
          next.cleanBg = String(value);
        } else if (key === 'customFillColor') {
          next.cleanShape = String(value);
        } else if (key === 'customOutlineColor') {
          next.cleanLines = String(value);
        } else if (key === 'customPointsColor') {
          next.penToolAnchors = String(value);
        }

        return next;
      });

      if (key === 'motionMode' || key === 'penToolPreset') {
        playDirectionRef.current = 1;
        setProgress(0);
        setIsPlaying(true);
      }
    },
    []
  );

  // Select a Color Theme swatch and sync the 5 custom node/surface colors across any active mode
  const handleSelectColorTheme = useCallback((themeId: ColorThemeId) => {
    const palette = COLOR_THEMES[themeId];
    setSettings((prev) => {
      if (prev.motionMode === 'measure') {
        const bg = themeId === 'black' ? '#141414' : palette.swatchHex;
        const fg = themeId === 'black' ? '#FFFFFF' : palette.ground;
        const guides =
          themeId === 'black'
            ? '#525252'
            : themeId === 'green'
              ? '#053B1E'
              : themeId === 'burgundy'
                ? '#380B12'
                : '#6B2404';
        return {
          ...prev,
          colorTheme: themeId,
          customGroundColor: bg,
          customGuidesColor: guides,
          customOutlineColor: fg,
          customFillColor: fg,
          customPointsColor: fg,
        };
      }
      return {
        ...prev,
        colorTheme: themeId,
        customGroundColor: palette.ground,
        customGuidesColor: palette.guides,
        customOutlineColor: palette.outline,
        customFillColor: palette.fill,
        customPointsColor: palette.points,
        penToolBg: palette.ground,
        penToolAnchors: palette.points,
        cleanBg: palette.ground,
        cleanShape: palette.fill,
        cleanLines: palette.outline,
      };
    });
  }, []);

  // Update active logo's normalized paths (when dragging anchors/handles in Edit or Pen mode)
  const handleUpdateNormalizedPaths = useCallback(
    (nextPaths: BezierSubPath[]) => {
      setPresets((prev) =>
        prev.map((item) =>
          item.id === activeLogo.id ? { ...item, paths: nextPaths } : item
        )
      );
    },
    [activeLogo.id]
  );

  // Smart Physics Auto-Clean Handler
  const handleAutoOptimizeGeometry = useCallback(() => {
    setPresets((prev) =>
      prev.map((item) =>
        item.id === activeLogo.id
          ? { ...item, paths: autoOptimizeSubPaths(item.paths) }
          : item
      )
    );
  }, [activeLogo.id]);

  // Reset Studio Handler
  const handleResetStudio = useCallback(() => {
    setPresets(getInitialPresets());
    setSettings(DEFAULT_STUDIO_SETTINGS);
    setCameraKeyframes(DEFAULT_CAMERA_KEYFRAMES);
    setSelectedKeyframeId(DEFAULT_CAMERA_KEYFRAMES[0].id);
    playDirectionRef.current = 1;
    setProgress(0);
    setIsPlaying(true);
  }, []);

  // Handle Multi-File Custom SVG Upload (Unlimited library slots)
  const handleUploadSvgFiles = useCallback(
    (files: FileList | File[], targetSlotIndex?: number) => {
      const fileArray = Array.from(files).filter(
        (f) =>
          f.name.toLowerCase().endsWith('.svg') || f.type === 'image/svg+xml'
      );
      if (fileArray.length === 0) return;

      fileArray.forEach((file, fileIdx) => {
        const reader = new FileReader();
        reader.onload = () => {
          const svgText = String(reader.result || '');
          const parsedPaths = parseSvgDocument(svgText);
          if (parsedPaths.length === 0) return;

          const cleanName =
            file.name.replace(/\.svg$/i, '').slice(0, 24) || 'Custom Logo';
          const newAsset: LogoAsset = {
            id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: cleanName,
            svgRaw: svgText,
            paths: parsedPaths,
            isCustom: true,
          };

          setPresets((prev) => {
            const next = [...prev];
            if (
              fileIdx === 0 &&
              typeof targetSlotIndex === 'number' &&
              targetSlotIndex < next.length
            ) {
              next[targetSlotIndex] = newAsset;
            } else {
              next.push(newAsset);
            }
            return next;
          });

          setActiveLogoId(newAsset.id);
          setProgress(0);
          playDirectionRef.current = 1;
          setIsPlaying(true);
        };
        reader.readAsText(file);
      });
    },
    []
  );

  // Handle adding a custom SVG directly from pasted SVG / path code
  const handleAddSvgFromCode = useCallback(
    (name: string, svgCode: string): boolean => {
      const parsedPaths = parseSvgDocument(svgCode);
      if (parsedPaths.length === 0) return false;

      const newAsset: LogoAsset = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.slice(0, 24) || 'Pasted SVG',
        svgRaw: svgCode,
        paths: parsedPaths,
        isCustom: true,
      };

      setPresets((prev) => [...prev, newAsset]);
      setActiveLogoId(newAsset.id);
      setProgress(0);
      playDirectionRef.current = 1;
      setIsPlaying(true);
      return true;
    },
    []
  );

  const handleRemoveCustomLogo = useCallback(
    (id: string) => {
      setPresets((prev) => {
        const filtered = prev.filter((p) => p.id !== id);
        if (activeLogoId === id && filtered.length > 0) {
          setActiveLogoId(filtered[0].id);
        }
        return filtered;
      });
    },
    [activeLogoId]
  );

  // Camera Keyframe Handlers
  const activeCameraKey = useMemo(() => {
    return (
      cameraKeyframes.find((k) => k.id === selectedKeyframeId) ||
      cameraKeyframes[0] || {
        id: 'default',
        progress: 0,
        zoom: 1,
        angle: 0,
        panX: 0,
        panY: 0,
      }
    );
  }, [cameraKeyframes, selectedKeyframeId]);

  const handleUpdateActiveCameraKey = useCallback(
    (patch: Partial<CameraKeyframe>) => {
      setCameraKeyframes((prev) =>
        prev.map((kf) =>
          kf.id === activeCameraKey.id ? { ...kf, ...patch } : kf
        )
      );
    },
    [activeCameraKey.id]
  );

  const handleMoveKeyframeProgress = useCallback(
    (id: string, nextProgress: number) => {
      setCameraKeyframes((prev) =>
        prev.map((kf) =>
          kf.id === id ? { ...kf, progress: nextProgress } : kf
        )
      );
    },
    []
  );

  const handleAddCameraKey = useCallback(() => {
    const newKey: CameraKeyframe = {
      id: `cam-${Date.now()}`,
      progress: Number(progress.toFixed(3)),
      zoom: activeCameraKey.zoom,
      angle: activeCameraKey.angle,
      panX: activeCameraKey.panX,
      panY: activeCameraKey.panY,
    };
    setCameraKeyframes((prev) =>
      [...prev, newKey].sort((a, b) => a.progress - b.progress)
    );
    setSelectedKeyframeId(newKey.id);
  }, [progress, activeCameraKey]);

  const handleDeleteCameraKey = useCallback(() => {
    if (cameraKeyframes.length <= 1) return;
    setCameraKeyframes((prev) => {
      const next = prev.filter((k) => k.id !== activeCameraKey.id);
      setSelectedKeyframeId(next[0]?.id || null);
      return next;
    });
  }, [cameraKeyframes.length, activeCameraKey.id]);

  const handleResetCameraKeys = useCallback(() => {
    setCameraKeyframes(DEFAULT_CAMERA_KEYFRAMES);
    setSelectedKeyframeId(DEFAULT_CAMERA_KEYFRAMES[0].id);
  }, []);

  // Export Handlers
  const handleExportPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${activeLogo.name.toLowerCase().replace(/\s+/g, '-')}-grid.png`;
    a.click();
    setExportModalOpen(false);
  }, [activeLogo.name]);

  const handleExportSvg = useCallback(() => {
    const { width: w, height: h } = artboardSize;
    const theme = COLOR_THEMES[settings.colorTheme] || COLOR_THEMES.orange;
    const bgColor = settings.customGroundColor || theme.ground;
    const guidesColor = settings.customGuidesColor || theme.guides;
    const fillColor = settings.customFillColor || theme.fill;
    const outlineColor = settings.customOutlineColor || theme.outline;

    const outW = settings.customCanvasWidth || w;
    const outH = settings.customCanvasHeight || h;
    const svgLines: string[] = [];
    svgLines.push(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${outW}" height="${outH}">`
    );
    svgLines.push(`<rect width="${w}" height="${h}" fill="${bgColor}" />`);

    if (settings.layerGuides) {
      const dashAttr =
        settings.guideLineStyle === 'dash-dot'
          ? 'stroke-dasharray="6 3 1.5 3"'
          : settings.guideLineStyle === 'dashed'
            ? 'stroke-dasharray="5 4"'
            : settings.guideLineStyle === 'dotted'
              ? 'stroke-dasharray="1.5 3.5"'
              : '';
      const allGuides = [
        ...(settings.gridHorizontals ? constructionGeometry.horizontals : []),
        ...(settings.gridVerticals ? constructionGeometry.verticals : []),
        ...(settings.gridDiagonals ? constructionGeometry.diagonals : []),
        ...(settings.gridTangents ? constructionGeometry.tangents : []),
      ];
      svgLines.push(
        `<g stroke="${guidesColor}" stroke-opacity="${(settings.guideAlpha / 100).toFixed(2)}" stroke-width="${settings.guideLineWidth}" ${dashAttr}>`
      );
      for (const g of allGuides) {
        svgLines.push(
          `<line x1="${g.x1.toFixed(1)}" y1="${g.y1.toFixed(1)}" x2="${g.x2.toFixed(1)}" y2="${g.y2.toFixed(1)}" />`
        );
      }
      svgLines.push(`</g>`);
    }

    if (settings.layerGuides && settings.gridCircles) {
      const circleDash =
        settings.circleLineStyle === 'dashed'
          ? 'stroke-dasharray="4 3"'
          : settings.circleLineStyle === 'dotted'
            ? 'stroke-dasharray="1.5 3"'
            : '';
      svgLines.push(
        `<g fill="none" stroke="${guidesColor}" stroke-opacity="${(settings.guideAlpha / 100).toFixed(2)}" stroke-width="${settings.guideLineWidth}" ${circleDash}>`
      );
      for (const c of constructionGeometry.circles) {
        svgLines.push(
          `<circle cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${c.r.toFixed(1)}" />`
        );
      }
      svgLines.push(`</g>`);
    }

    const dParts: string[] = [];
    for (const sp of artboardPaths) {
      if (sp.nodes.length === 0) continue;
      dParts.push(`M ${sp.nodes[0].x.toFixed(2)} ${sp.nodes[0].y.toFixed(2)}`);
      for (let i = 0; i < sp.nodes.length; i++) {
        const curr = sp.nodes[i];
        const next = sp.nodes[(i + 1) % sp.nodes.length];
        if (i === sp.nodes.length - 1 && !sp.closed) break;
        dParts.push(
          `C ${curr.handleOut.x.toFixed(2)} ${curr.handleOut.y.toFixed(2)}, ${next.handleIn.x.toFixed(2)} ${next.handleIn.y.toFixed(2)}, ${next.x.toFixed(2)} ${next.y.toFixed(2)}`
        );
      }
      if (sp.closed) dParts.push('Z');
    }

    svgLines.push(
      `<path d="${dParts.join(' ')}" fill="${settings.layerFill && settings.fillStyle !== 'none' ? fillColor : 'none'}" fill-opacity="${(settings.fillAlpha / 100).toFixed(2)}" fill-rule="evenodd" stroke="${settings.layerOutline ? outlineColor : 'none'}" stroke-width="${settings.outlineWidth}" />`
    );

    svgLines.push(`</svg>`);
    const blob = new Blob([svgLines.join('\n')], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeLogo.name.toLowerCase().replace(/\s+/g, '-')}-blueprint.svg`;
    a.click();
    URL.revokeObjectURL(url);
    setExportModalOpen(false);
  }, [
    artboardSize,
    settings,
    constructionGeometry,
    artboardPaths,
    activeLogo.name,
  ]);

  const handleExportVideo = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || isRecordingVideo) return;

    setIsRecordingVideo(true);
    setRecordingProgress(0);
    setProgress(0);

    const stream = canvas.captureStream(60);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 8_000_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeLogo.name.toLowerCase().replace(/\s+/g, '-')}-${settings.motionMode}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setIsRecordingVideo(false);
      setExportModalOpen(false);
      setIsPlaying(true);
    };

    recorder.start();

    const startTime = performance.now();
    const endLimit = Math.max(0.15, Math.min(1, settings.trimEndProgress));
    const recordDurationMs = totalDurationSec * endLimit * 1000;

    const stepRecord = (now: number) => {
      const elapsed = now - startTime;
      const normalizedRecordP = Math.min(1, elapsed / recordDurationMs);
      const p = normalizedRecordP * endLimit;
      setProgress(p);
      setRecordingProgress(normalizedRecordP * 100);

      if (normalizedRecordP < 1) {
        requestAnimationFrame(stepRecord);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(stepRecord);
  }, [
    isRecordingVideo,
    totalDurationSec,
    activeLogo.name,
    settings.motionMode,
    settings.trimEndProgress,
  ]);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#F5F5F5] text-[#171717] overflow-hidden">
      {/* Top Studio Header */}
      <TopBar
        leftSidebarOpen={leftSidebarOpen}
        onToggleLeftSidebar={() => setLeftSidebarOpen((prev) => !prev)}
        onAutoOptimizeGeometry={handleAutoOptimizeGeometry}
        onResetStudio={handleResetStudio}
        onOpenExportModal={() => setExportModalOpen(true)}
      />

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar: Example Presets, SVG Upload, Motion Modes, Duration */}
        <LeftSidebar
          isOpen={leftSidebarOpen}
          presets={presets}
          activeLogoId={activeLogo.id}
          onSelectLogo={(id) => {
            setActiveLogoId(id);
            playDirectionRef.current = 1;
            setProgress(0);
          }}
          onUploadSvgFiles={handleUploadSvgFiles}
          onAddSvgFromCode={handleAddSvgFromCode}
          onRemoveCustomLogo={handleRemoveCustomLogo}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          totalDurationSec={totalDurationSec}
        />

        {/* Center Viewport: Artboard Canvas + Bottom Timeline & Camera Keyframe Track */}
        <main className="flex-1 flex flex-col min-w-0 h-full bg-[#F4F4F4]">
          <div
            ref={stageContainerRef}
            className="flex-1 min-h-0 flex items-center justify-center relative overflow-hidden"
          >
            <CanvasStage
              logoName={activeLogo.name}
              artboardPaths={artboardPaths}
              normalizedPaths={activeLogo.paths}
              onUpdateNormalizedPaths={handleUpdateNormalizedPaths}
              geometry={constructionGeometry}
              settings={settings}
              cameraKeyframes={cameraKeyframes}
              selectedKeyframeId={selectedKeyframeId}
              progress={progress}
              currentTimeSec={currentTimeSec}
              totalDurationSec={totalDurationSec}
              canvasRef={canvasRef}
              artboardSize={artboardSize}
            />
          </div>

          <TimelineBar
            isPlaying={isPlaying && settings.canvasMode === 'play'}
            onTogglePlay={() => {
              if (settings.canvasMode !== 'play') {
                handleUpdateSettings('canvasMode', 'play');
                setIsPlaying(true);
              } else {
                setIsPlaying((prev) => !prev);
              }
            }}
            onRestart={() => {
              playDirectionRef.current = 1;
              setProgress(0);
              setIsPlaying(true);
            }}
            progress={progress}
            onSeekProgress={(nextP) => {
              setProgress(nextP);
            }}
            currentTimeSec={currentTimeSec}
            totalDurationSec={totalDurationSec}
            targetDurationSec={settings.targetDurationSec}
            onSelectTargetDuration={(sec) =>
              handleUpdateSettings('targetDurationSec', sec)
            }
            trimEndProgress={settings.trimEndProgress}
            onChangeTrimEndProgress={(nextEnd) => {
              handleUpdateSettings('trimEndProgress', nextEnd);
              if (progress > nextEnd) {
                setProgress(nextEnd);
              }
            }}
            cameraKeyframes={cameraKeyframes}
            selectedKeyframeId={selectedKeyframeId}
            onSelectKeyframe={setSelectedKeyframeId}
            onMoveKeyframeProgress={handleMoveKeyframeProgress}
          />
        </main>

        {/* Right Sidebar: 5 Clearly Organized Inspector Groups */}
        <RightSidebar
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onSelectColorTheme={handleSelectColorTheme}
          cameraKeyframes={cameraKeyframes}
          activeCameraKey={activeCameraKey}
          onUpdateActiveCameraKey={handleUpdateActiveCameraKey}
          onAddCameraKey={handleAddCameraKey}
          onDeleteCameraKey={handleDeleteCameraKey}
          onResetCameraKeys={handleResetCameraKeys}
          penCheck={penCheckReport}
          onAutoOptimizeGeometry={handleAutoOptimizeGeometry}
        />
      </div>

      {/* Multi-Format Export Modal */}
      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        logoName={activeLogo.name}
        isRecordingVideo={isRecordingVideo}
        recordingProgress={recordingProgress}
        onExportVideo={handleExportVideo}
        onExportSvg={handleExportSvg}
        onExportPng={handleExportPng}
      />
    </div>
  );
}
