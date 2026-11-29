import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Upload,
  Maximize2,
  Film,
  Languages,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import {
  RecutProjectData,
  COLOR_LUTS,
  SCENE_IMAGES,
  SubtitleMode,
  AspectRatioMode,
  DEFAULT_COPYRIGHT_SHIELD,
} from '../types';

interface CinemaMonitorProps {
  project: RecutProjectData;
  currentTime: number;
  isPlaying: boolean;
  onTimeChange: (sec: number) => void;
  onTogglePlay: () => void;
  onSubtitleModeChange: (mode: SubtitleMode) => void;
  onAspectRatioChange: (ratio: AspectRatioMode) => void;
  onLutChange: (lutId: string) => void;
  onQuickActivateCopyrightShield: () => void;
  customVideoUrl: string | null;
  onUploadCustomVideo: (url: string, fileName: string) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

export const CinemaMonitor: React.FC<CinemaMonitorProps> = ({
  project,
  currentTime,
  isPlaying,
  onTimeChange,
  onTogglePlay,
  onSubtitleModeChange,
  onAspectRatioChange,
  onLutChange,
  onQuickActivateCopyrightShield,
  customVideoUrl,
  onUploadCustomVideo,
  canvasRef,
}) => {
  const [isMuted, setIsMuted] = useState(false);
  const [subtitleYOffset, setSubtitleYOffset] = useState<number>(85);
  const [showSafeGuides, setShowSafeGuides] = useState<boolean>(false);
  const [autoIntroSlateEnabled, setAutoIntroSlateEnabled] =
    useState<boolean>(true);
  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;
  const partLabelMy = project.activePartLabelMy || 'အပိုင်း (၁)';
  const partLabelEn = project.activePartLabelEn || 'PART 01';

  const totalDuration =
    project.scenes.length > 0
      ? Math.max(...project.scenes.map((s) => s.endSec), 12)
      : 24;

  const activeLut =
    COLOR_LUTS.find((l) => l.id === project.colorLut) || COLOR_LUTS[0];

  // Adjust internal canvas resolution dynamically for TikTok 9:16 vs YouTube 16:9
  const canvasWidth = project.aspectRatio === '9:16' ? 720 : 1280;
  const canvasHeight = project.aspectRatio === '9:16' ? 1280 : 720;

  // Preload generated cinema stills
  useEffect(() => {
    Object.entries(SCENE_IMAGES).forEach(([key, url]) => {
      if (!loadedImagesRef.current[key]) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = url;
        img.onload = () => {
          loadedImagesRef.current[key] = img;
        };
      }
    });
  }, []);

  // Sync custom uploaded video element with timeline currentTime & Copyright Shield speed ramp
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid || !customVideoUrl) return;
    vid.muted = isMuted;
    vid.playbackRate = shield.enabled ? shield.speedCadenceRamp : 1.0;
    if (Math.abs(vid.currentTime - currentTime) > 0.35) {
      vid.currentTime = currentTime % (vid.duration || totalDuration);
    }
    if (isPlaying && vid.paused) {
      vid.play().catch(() => {});
    } else if (!isPlaying && !vid.paused) {
      vid.pause();
    }
  }, [
    currentTime,
    isPlaying,
    customVideoUrl,
    isMuted,
    totalDuration,
    shield.enabled,
    shield.speedCadenceRamp,
  ]);

  // Render composite frame (scene + LUT + Anti-Copyright Visual Transforms + Auto Episode Intro Slate + Burned-in Myanmar/English Subtitles)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    const activeScene =
      project.scenes.find(
        (s) => currentTime >= s.startSec && currentTime <= s.endSec
      ) || project.scenes[project.scenes.length - 1];

    const activeCue = project.subtitles.find(
      (c) => currentTime >= c.startSec && currentTime <= c.endSec
    );

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    const extraContrast = shield.enabled && shield.colorMatrixShift ? 0.05 : 0;
    const extraHue = shield.enabled && shield.colorMatrixShift ? 6 : 0;

    ctx.filter = `contrast(${activeLut.contrast + extraContrast}) saturate(${activeLut.saturation}) sepia(${activeLut.sepia}) hue-rotate(${activeLut.hueRotate + extraHue}deg) brightness(${activeLut.brightness})`;

    const shouldMirror =
      (shield.enabled && shield.horizontalMirror) || activeScene?.mirrorFlip;
    const zoomJitterFactor =
      shield.enabled && shield.dynamicZoomJitter ? 1.07 : 1.0;

    ctx.save();
    if (shouldMirror) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const vid = videoElRef.current;
    if (customVideoUrl && vid && vid.readyState >= 2) {
      // Aspect-fill center crop for 9:16 TikTok or 16:9 YouTube
      const vidRatio = (vid.videoWidth || 1280) / (vid.videoHeight || 720);
      const targetRatio = width / height;
      let drawW = width * zoomJitterFactor;
      let drawH = height * zoomJitterFactor;
      if (vidRatio > targetRatio) {
        drawW = drawH * vidRatio;
      } else {
        drawH = drawW / vidRatio;
      }
      ctx.drawImage(
        vid,
        (width - drawW) / 2,
        (height - drawH) / 2,
        drawW,
        drawH
      );
    } else if (activeScene) {
      const img = loadedImagesRef.current[activeScene.visualKey];
      if (img && img.complete && img.naturalWidth > 0) {
        const duration = Math.max(activeScene.endSec - activeScene.startSec, 1);
        const progress = Math.min(
          Math.max((currentTime - activeScene.startSec) / duration, 0),
          1
        );

        let scale = 1.04 * zoomJitterFactor;
        let offsetX = 0;
        let offsetY = 0;

        if (activeScene.cameraMotion === 'zoom-in') {
          scale = (1.0 + progress * 0.12) * zoomJitterFactor;
        } else if (activeScene.cameraMotion === 'zoom-out') {
          scale = (1.12 - progress * 0.1) * zoomJitterFactor;
        } else if (activeScene.cameraMotion === 'pan-right') {
          scale = 1.08 * zoomJitterFactor;
          offsetX = (0.5 - progress) * (width * 0.06);
        } else if (activeScene.cameraMotion === 'dramatic-push') {
          scale = (1.02 + progress * 0.15) * zoomJitterFactor;
          offsetY = -progress * (height * 0.03);
        }

        // Aspect-fill calculation so 16:9 source images fill 9:16 vertical TikTok frame without distortion
        const imgRatio = img.naturalWidth / img.naturalHeight;
        const targetRatio = width / height;
        let baseW = width;
        let baseH = height;
        if (imgRatio > targetRatio) {
          baseW = height * imgRatio;
        } else {
          baseH = width / imgRatio;
        }

        const drawW = baseW * scale;
        const drawH = baseH * scale;
        const drawX = (width - drawW) / 2 + offsetX;
        const drawY = (height - drawH) / 2 + offsetY;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      } else {
        const grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, '#0F172A');
        grad.addColorStop(1, '#1E293B');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }
    }
    ctx.restore();

    ctx.filter = 'none';

    // Apply LUT subtle color tint overlay
    ctx.fillStyle = activeLut.tintOverlay;
    ctx.fillRect(0, 0, width, height);

    // Anti-ContentID Ambient Cinema Frame Border
    if (shield.enabled && shield.ambientFrameBorder) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, width - 10, height - 10);
    }

    // Anamorphic letterbox bars if 2.39:1 is active
    if (project.aspectRatio === '2.39:1') {
      const barHeight = Math.round(height * 0.12);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, barHeight);
      ctx.fillRect(0, height - barHeight, width, barHeight);
    }

    // Bottom contrast scrim for cinema subtitle legibility
    const scrimGrad = ctx.createLinearGradient(0, height * 0.58, 0, height);
    scrimGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    scrimGrad.addColorStop(1, 'rgba(0, 0, 0, 0.88)');
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, height * 0.58, width, height * 0.42);

    // Safe title/action guides if toggled
    if (showSafeGuides) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
    }

    // AUTO EPISODE PART INTRO SLATE ("အပိုင်း (၁) / PART 01") AT VIDEO START
    if (autoIntroSlateEnabled) {
      // Persistent Top-Left Episode Badge throughout the video
      const badgeW = project.aspectRatio === '9:16' ? 210 : 220;
      const badgeH = 44;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
      ctx.fillRect(20, 20, badgeW, badgeH);
      ctx.font = '700 20px "Padauk", "Outfit", sans-serif';
      ctx.fillStyle = '#0B0F17';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `${partLabelMy} · ${partLabelEn}`,
        20 + badgeW / 2,
        20 + badgeH / 2
      );

      // Large Cinematic Opening Intro Banner during the first 3.5 seconds of the video
      if (currentTime <= 3.5) {
        const bannerW = Math.min(width * 0.84, 720);
        const bannerH = project.aspectRatio === '9:16' ? 175 : 150;
        const bannerX = (width - bannerW) / 2;
        const bannerY = height * 0.24;

        ctx.fillStyle = 'rgba(11, 15, 23, 0.86)';
        ctx.fillRect(bannerX, bannerY, bannerW, bannerH);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 3;
        ctx.strokeRect(bannerX, bannerY, bannerW, bannerH);

        // Top Gold Accent Strip
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(bannerX, bannerY, bannerW, 8);

        ctx.textAlign = 'center';
        ctx.font = `700 ${project.aspectRatio === '9:16' ? 38 : 42}px "Padauk", "Outfit", sans-serif`;
        ctx.fillStyle = '#FBBF24';
        ctx.fillText(
          `${partLabelMy} — ${partLabelEn}`,
          width / 2,
          bannerY + bannerH * 0.42
        );

        ctx.font = `600 ${project.aspectRatio === '9:16' ? 18 : 20}px "Plus Jakarta Sans", "Padauk", sans-serif`;
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(
          project.title,
          width / 2,
          bannerY + bannerH * 0.76,
          bannerW * 0.9
        );
      }
    }

    // Draw Burned-In Bilingual Subtitles (Myanmar Unicode + English)
    if (activeCue) {
      const baseY = (height * subtitleYOffset) / 100;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const showMy =
        project.subtitleMode === 'bilingual' ||
        project.subtitleMode === 'myanmar';
      const showEn =
        project.subtitleMode === 'bilingual' ||
        project.subtitleMode === 'english';

      const myFontSize =
        project.aspectRatio === '9:16'
          ? Math.round(width * 0.048)
          : Math.round(height * 0.044);
      const enFontSize =
        project.aspectRatio === '9:16'
          ? Math.round(width * 0.036)
          : Math.round(height * 0.033);

      if (showMy && activeCue.textMy) {
        ctx.font = `700 ${myFontSize}px "Padauk", "Plus Jakarta Sans", sans-serif`;
        const myY = showEn ? baseY - enFontSize * 0.9 : baseY;

        ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
        ctx.shadowBlur = 8;
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
        ctx.strokeText(activeCue.textMy, width / 2, myY, width * 0.9);

        ctx.fillStyle = '#FBBF24';
        ctx.fillText(activeCue.textMy, width / 2, myY, width * 0.9);
      }

      if (showEn && activeCue.textEn) {
        ctx.font = `600 ${enFontSize}px "Plus Jakarta Sans", sans-serif`;
        const enY = showMy ? baseY + myFontSize * 0.7 : baseY;

        ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
        ctx.shadowBlur = 6;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
        ctx.strokeText(activeCue.textEn, width / 2, enY, width * 0.9);

        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(activeCue.textEn, width / 2, enY, width * 0.9);
      }
    }

    // Top-Right Anti-Copyright Watermark & Frame Spec HUD
    ctx.shadowBlur = 0;
    const frameTag =
      project.aspectRatio === '9:16'
        ? 'TikTok 9:16'
        : `YouTube ${project.aspectRatio}`;
    const wmText = shield.enabled
      ? `SHIELD ON · ${frameTag}`
      : `${frameTag} · ${project.resolution}`;
    ctx.fillStyle = 'rgba(11, 15, 23, 0.82)';
    ctx.fillRect(width - 250, 20, 230, 36);
    ctx.strokeStyle = shield.enabled
      ? 'rgba(16, 185, 129, 0.5)'
      : 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(width - 250, 20, 230, 36);

    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillStyle = shield.enabled ? '#34D399' : '#F8FAFC';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(wmText, width - 32, 38);

    ctx.restore();
  }, [
    currentTime,
    project,
    activeLut,
    customVideoUrl,
    subtitleYOffset,
    showSafeGuides,
    autoIntroSlateEnabled,
    partLabelMy,
    partLabelEn,
    canvasRef,
    shield,
  ]);

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUploadCustomVideo(url, file.name);
  };

  return (
    <div className="flex flex-col bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden shadow-2xl">
      {/* Monitor Top Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800/80 bg-[#0D1320]">
        <div className="flex items-center gap-2.5 text-xs text-slate-400">
          <span className="font-semibold text-slate-100 flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-amber-400" />
            Program Monitor
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-myanmar text-amber-400 font-semibold">
            {partLabelMy} ({partLabelEn})
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-slate-300">
            {project.aspectRatio === '9:16'
              ? 'TikTok 9:16 Vertical'
              : 'YouTube 16:9 Wide'}
          </span>
        </div>

        {/* Auto Intro Slate + Copyright Shield + Subtitles + Frame Ratio */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle Auto Episode Intro Slate */}
          <button
            onClick={() => setAutoIntroSlateEnabled(!autoIntroSlateEnabled)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 font-myanmar ${
              autoIntroSlateEnabled
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-800/90 border-slate-700 text-slate-400'
            }`}
            title="Auto-burn အပိုင်း (၁)/(၂) Intro Title Slate at video start"
          >
            <Layers className="w-3.5 h-3.5" />
            {autoIntroSlateEnabled
              ? `Intro: ${partLabelMy} ON`
              : 'Intro Slate OFF'}
          </button>

          {/* One-Click Anti-Copyright Shield Toggle */}
          <button
            onClick={onQuickActivateCopyrightShield}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              shield.enabled
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:border-amber-500/50 hover:text-amber-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {shield.enabled ? 'Copyright Safe: ON' : 'Copyright Safe'}
          </button>

          {/* Bilingual Track Selector */}
          <div
            className="flex items-center bg-[#0B0F17] p-0.5 rounded-lg border border-slate-800"
            role="group"
            aria-label="Subtitle Language Track"
          >
            {(
              [
                { id: 'bilingual', label: 'MY + EN' },
                { id: 'myanmar', label: 'မြန်မာ' },
                { id: 'english', label: 'EN' },
              ] as { id: SubtitleMode; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => onSubtitleModeChange(tab.id)}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 font-myanmar ${
                  project.subtitleMode === tab.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Dedicated TikTok 9:16 vs YouTube 16:9 Frame Switcher */}
          <div className="flex items-center bg-[#0B0F17] p-0.5 rounded-lg border border-slate-800">
            <button
              onClick={() => onAspectRatioChange('9:16')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                project.aspectRatio === '9:16'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              TikTok 9:16
            </button>
            <button
              onClick={() => onAspectRatioChange('16:9')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                project.aspectRatio === '16:9'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              YouTube 16:9
            </button>
          </div>

          {/* Import Custom Local Video File */}
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            onChange={handleVideoFileChange}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            Import Movie
          </button>
        </div>
      </div>

      {/* Hidden HTML5 Video Element for Custom User Footage */}
      {customVideoUrl && (
        <video
          ref={videoElRef}
          src={customVideoUrl}
          className="hidden"
          playsInline
          crossOrigin="anonymous"
        />
      )}

      {/* Main 16:9 YouTube / 9:16 TikTok Vertical Canvas Viewport */}
      <div className="relative bg-[#05070B] flex items-center justify-center p-3.5 min-h-[290px] lg:min-h-[370px]">
        <div
          className={`relative w-full overflow-hidden rounded-lg border border-slate-800/90 shadow-2xl ${
            project.aspectRatio === '9:16'
              ? 'max-w-[235px] aspect-[9/16]'
              : 'max-w-[830px] aspect-video'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            className="w-full h-full object-contain bg-black block"
          />
        </div>
      </div>

      {/* Transport & Color Grade LUT Bar */}
      <div className="px-4 py-3 bg-[#0D1320] border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onTogglePlay}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors shrink-0"
            aria-label={isPlaying ? 'Pause Playback' : 'Start Playback'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={() => onTimeChange(0)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors shrink-0"
            title="Return to 00:00 (Preview Intro Slate)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setIsMuted(!isMuted)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors shrink-0"
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            )}
          </button>

          <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-300 pl-1">
            <span className="text-amber-400 font-semibold">
              {currentTime.toFixed(1)}s
            </span>
            <span>/</span>
            <span className="text-slate-500">{totalDuration.toFixed(1)}s</span>
          </div>
        </div>

        <div className="flex-1 min-w-[160px] max-w-md flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.1}
            value={currentTime}
            onChange={(e) => onTimeChange(parseFloat(e.target.value))}
            className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400 whitespace-nowrap">
              Color LUT:
            </span>
            <select
              value={project.colorLut}
              onChange={(e) => onLutChange(e.target.value)}
              className="bg-[#0B0F17] border border-slate-700 text-xs text-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500"
            >
              {COLOR_LUTS.map((lut) => (
                <option key={lut.id} value={lut.id}>
                  {lut.name} ({lut.nameMy})
                </option>
              ))}
            </select>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <Languages className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-xs text-slate-400 whitespace-nowrap">
              Sub Y:
            </span>
            <input
              type="range"
              min={68}
              max={92}
              value={subtitleYOffset}
              onChange={(e) => setSubtitleYOffset(Number(e.target.value))}
              className="w-16 accent-amber-500 h-1 bg-slate-800 rounded cursor-pointer"
            />
          </div>

          <button
            onClick={() => setShowSafeGuides(!showSafeGuides)}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showSafeGuides
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5 inline mr-1" />
            Safe Area
          </button>
        </div>
      </div>
    </div>
  );
};
