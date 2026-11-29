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
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  RecutProjectData,
  COLOR_LUTS,
  SCENE_IMAGES,
  SubtitleMode,
  AspectRatioMode,
  DEFAULT_COPYRIGHT_SHIELD,
  cleanDisplayMovieTitle,
  formatCinemaTimecode,
} from '../types';
import {
  drawCineCutLogoWatermark,
  preloadAppLogoImage,
} from '../utils/logoWatermark';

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
  customVideoName?: string | null;
  onUploadCustomVideo: (file: File) => void;
  onClearCustomVideo?: () => void;
  onDetectedVideoDuration?: (durSec: number) => void;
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
  customVideoName,
  onUploadCustomVideo,
  onClearCustomVideo,
  onDetectedVideoDuration,
  canvasRef,
}) => {
  const [isMuted, setIsMuted] = useState(false);
  const [subtitleYOffset, setSubtitleYOffset] = useState<number>(85);
  const [showSafeGuides, setShowSafeGuides] = useState<boolean>(false);
  const [autoIntroSlateEnabled, setAutoIntroSlateEnabled] =
    useState<boolean>(true);
  const [logoReadyTick, setLogoReadyTick] = useState<number>(0);
  const [videoReadyTick, setVideoReadyTick] = useState<number>(0);
  const [uploadedVideoDuration, setUploadedVideoDuration] = useState<number>(0);

  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;
  const partLabelMy = project.activePartLabelMy || 'အပိုင်း (၁)';
  const partLabelEn = project.activePartLabelEn || 'PART 01';
  const cleanMovieTitle = cleanDisplayMovieTitle(project.title);

  const totalDuration =
    project.scenes.length > 0
      ? Math.max(...project.scenes.map((s) => s.endSec), 12)
      : 24;

  const activeLut =
    COLOR_LUTS.find((l) => l.id === project.colorLut) || COLOR_LUTS[0];

  const canvasWidth = project.aspectRatio === '9:16' ? 720 : 1280;
  const canvasHeight = project.aspectRatio === '9:16' ? 1280 : 720;

  // Preload generated cinema stills & official CineCut Studio Logo
  useEffect(() => {
    Object.entries(SCENE_IMAGES).forEach(([key, url]) => {
      if (!loadedImagesRef.current[key]) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = url;
        img.onload = () => {
          loadedImagesRef.current[key] = img;
          setLogoReadyTick((t) => t + 1);
        };
      }
    });

    logoImgRef.current = preloadAppLogoImage(() => {
      setLogoReadyTick((t) => t + 1);
    });
  }, []);

  // Get current active episode slice start/end in the source movie
  const getEpisodeSliceBounds = (vidDur: number): { start: number; end: number } => {
    const activeEp = (project.episodes || []).find(
      (e) => e.partNumber === (project.activePartNumber || 1)
    );
    if (
      activeEp &&
      typeof activeEp.sourceStartSec === 'number' &&
      typeof activeEp.sourceEndSec === 'number'
    ) {
      const start = activeEp.sourceStartSec;
      const end =
        vidDur && Number.isFinite(vidDur) && vidDur > 0
          ? Math.min(activeEp.sourceEndSec, vidDur)
          : activeEp.sourceEndSec;
      return { start, end: Math.max(start + 1, end) };
    }

    const cutSec = Math.max(30, (project.partDurationMin || 3) * 60);
    const partIdx = Math.max((project.activePartNumber || 1) - 1, 0);
    if (!vidDur || !Number.isFinite(vidDur) || vidDur <= 0) {
      return { start: partIdx * cutSec, end: (partIdx + 1) * cutSec };
    }
    const sliceStart = Math.min(partIdx * cutSec, Math.max(0, vidDur - cutSec));
    const sliceEnd = Math.min(sliceStart + cutSec, vidDur);
    return { start: sliceStart, end: Math.max(sliceStart + 1, sliceEnd) };
  };

  // Calculate exact 1:1 video playback timestamp for the current episode part
  const getMappedVideoTime = (timelineSec: number, vidDur: number): number => {
    const { start, end } = getEpisodeSliceBounds(vidDur);
    return Math.min(start + timelineSec, Math.max(start, end - 0.05));
  };

  // Sync custom uploaded video element with timeline currentTime & Copyright Shield speed ramp
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid || !customVideoUrl) return;
    vid.muted = isMuted;
    vid.playbackRate = shield.enabled ? shield.speedCadenceRamp : 1.0;

    const vidDur =
      vid.duration && Number.isFinite(vid.duration)
        ? vid.duration
        : uploadedVideoDuration;
    const targetVideoSec = getMappedVideoTime(currentTime, vidDur);

    // When playing natively, only re-seek if drift exceeds 1.2s (user scrubbed or switched parts)
    // When paused, seek immediately on any 0.04s change for frame-accurate scrubbing
    const driftThreshold = isPlaying ? 1.2 : 0.04;
    if (Math.abs(vid.currentTime - targetVideoSec) > driftThreshold) {
      try {
        vid.currentTime = targetVideoSec;
      } catch {
        // ignore seek errors before metadata is ready
      }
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
    uploadedVideoDuration,
    project.activePartNumber,
    project.partDurationMin,
    project.episodes,
    shield.enabled,
    shield.speedCadenceRamp,
  ]);

  // 60fps real-time video frame pump & timeline clock driver while playing an uploaded movie
  useEffect(() => {
    if (!isPlaying || !customVideoUrl) return;
    let rafId: number;

    const pump = () => {
      const vid = videoElRef.current;
      if (vid && vid.readyState >= 2) {
        const vidDur =
          vid.duration && Number.isFinite(vid.duration)
            ? vid.duration
            : uploadedVideoDuration;
        const { start, end } = getEpisodeSliceBounds(vidDur);
        const relSec = Math.max(0, vid.currentTime - start);
        if (vid.currentTime >= end - 0.08 || relSec >= totalDuration) {
          vid.pause();
          try {
            vid.currentTime = start;
          } catch {
            // ignore
          }
          onTimeChange(0);
          onTogglePlay();
          return;
        }
        onTimeChange(relSec);
        setVideoReadyTick((t) => (t + 1) % 1000000);
      }
      rafId = requestAnimationFrame(pump);
    };

    rafId = requestAnimationFrame(pump);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    customVideoUrl,
    uploadedVideoDuration,
    totalDuration,
    project.activePartNumber,
    project.partDurationMin,
    project.episodes,
  ]);

  // Render clean cinema frame (uploaded video OR scene still + LUT + Anti-Copyright Visual Transforms + Auto Episode Intro Slate + Official Logo Watermark + Burned-in Myanmar/English Subtitles)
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
    if (customVideoUrl && vid && vid.readyState >= 2 && vid.videoWidth > 0) {
      const vidRatio = vid.videoWidth / Math.max(vid.videoHeight, 1);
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

    // Subtle anti-hash cinema border
    if (shield.enabled && shield.ambientFrameBorder) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, width - 6, height - 6);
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

    // 1. AUTO BRAND LOGO WATERMARK IN TOP-RIGHT OF EVERY VIDEO
    drawCineCutLogoWatermark(
      ctx,
      width,
      logoImgRef.current,
      shield.channelWatermark || 'CineCut'
    );

    // 2. AUTO EPISODE PART INTRO SLATE ("အပိုင်း (၁)") AT VIDEO START
    if (autoIntroSlateEnabled) {
      const badgeW = project.aspectRatio === '9:16' ? 140 : 150;
      const badgeH = 40;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.94)';
      ctx.beginPath();
      ctx.roundRect(20, 22, badgeW, badgeH, 8);
      ctx.fill();

      ctx.font = '700 18px "Padauk", "Outfit", sans-serif';
      ctx.fillStyle = '#0B0F17';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(partLabelMy, 20 + badgeW / 2, 22 + badgeH / 2);

      // Opening Intro Title Card during the first 3.5 seconds of the video
      if (currentTime <= 3.5) {
        const bannerW = Math.min(width * 0.82, 680);
        const bannerH = project.aspectRatio === '9:16' ? 165 : 145;
        const bannerX = (width - bannerW) / 2;
        const bannerY = height * 0.24;

        ctx.fillStyle = 'rgba(11, 15, 23, 0.86)';
        ctx.beginPath();
        ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 12);
        ctx.fill();

        ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.font = `700 ${project.aspectRatio === '9:16' ? 36 : 40}px "Padauk", "Outfit", sans-serif`;
        ctx.fillStyle = '#FBBF24';
        ctx.fillText(
          `${partLabelMy} · ${partLabelEn}`,
          width / 2,
          bannerY + bannerH * 0.42
        );

        ctx.font = `600 ${project.aspectRatio === '9:16' ? 18 : 20}px "Plus Jakarta Sans", "Padauk", sans-serif`;
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(
          cleanMovieTitle,
          width / 2,
          bannerY + bannerH * 0.76,
          bannerW * 0.9
        );
      }
    }

    // 3. Draw Burned-In Bilingual Subtitles (Myanmar Unicode + English)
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
    cleanMovieTitle,
    logoReadyTick,
    videoReadyTick,
    canvasRef,
    shield,
  ]);

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onUploadCustomVideo(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden shadow-2xl">
      {/* Monitor Top Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800/80 bg-[#0D1320]">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-100 flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-amber-400" />
            Program Monitor
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-myanmar text-amber-400 font-semibold">
            {partLabelMy}
          </span>
          {customVideoUrl && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-medium">
                <CheckCircle2 className="w-3 h-3" />
                {customVideoName || 'Custom Video Loaded'}
                {onClearCustomVideo && (
                  <button
                    type="button"
                    onClick={onClearCustomVideo}
                    className="ml-1 text-slate-400 hover:text-rose-400"
                    title="Unload custom video"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            </>
          )}
        </div>

        {/* Auto Intro Slate + Copyright Shield + Subtitles + Frame Ratio */}
        <div className="flex flex-wrap items-center gap-2">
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

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v"
            onChange={handleVideoFileChange}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0 font-myanmar"
          >
            <Upload className="w-3.5 h-3.5" />
            Video အသစ်ထည့်ရန်
          </button>
        </div>
      </div>

      {customVideoUrl && (
        <video
          ref={videoElRef}
          src={customVideoUrl}
          className="fixed -left-[9999px] top-0 w-4 h-4 opacity-0 pointer-events-none"
          preload="auto"
          playsInline
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.duration && Number.isFinite(v.duration) && v.duration > 0) {
              setUploadedVideoDuration(v.duration);
              onDetectedVideoDuration?.(v.duration);
            }
            setVideoReadyTick((t) => t + 1);
          }}
          onDurationChange={(e) => {
            const v = e.currentTarget;
            if (v.duration && Number.isFinite(v.duration) && v.duration > 0) {
              setUploadedVideoDuration(v.duration);
              onDetectedVideoDuration?.(v.duration);
            }
          }}
          onLoadedData={() => setVideoReadyTick((t) => t + 1)}
          onCanPlay={() => setVideoReadyTick((t) => t + 1)}
          onSeeked={() => setVideoReadyTick((t) => t + 1)}
          onTimeUpdate={() => setVideoReadyTick((t) => t + 1)}
        />
      )}

      {/* Main Clean Video Canvas Viewport */}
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

          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono tabular-nums text-slate-300 pl-1">
            <span className="text-amber-400 font-semibold">
              {formatCinemaTimecode(currentTime)} ({currentTime.toFixed(1)}s)
            </span>
            <span>/</span>
            <span className="text-slate-400">
              {formatCinemaTimecode(totalDuration)} ({totalDuration.toFixed(0)}s)
            </span>
            {customVideoUrl && uploadedVideoDuration > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300 text-[11px]">
                Movie: {formatCinemaTimecode(getMappedVideoTime(currentTime, uploadedVideoDuration), uploadedVideoDuration >= 3600)} / {formatCinemaTimecode(uploadedVideoDuration, uploadedVideoDuration >= 3600)}
              </span>
            )}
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
