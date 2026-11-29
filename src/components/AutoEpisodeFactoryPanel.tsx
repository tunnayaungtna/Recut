import React, { useEffect, useRef, useState } from 'react';
import {
  Zap,
  Film,
  ShieldCheck,
  Download,
  Image as ImageIcon,
  CheckCircle2,
  Loader2,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Layers,
  Sparkles,
  Languages,
  Plus,
  Minus,
  Trash2,
  Upload,
  Video,
  X,
  Clock,
  Edit3,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  RecutProjectData,
  EpisodePart,
  INITIAL_EPISODES,
  SCENE_IMAGES,
  COLOR_LUTS,
  DEFAULT_COPYRIGHT_SHIELD,
  toMyanmarNumber,
  AspectRatioMode,
  cleanDisplayMovieTitle,
  formatCinemaTimecode,
  formatDurationHumanMy,
  calculateAutoPartCount,
  buildEpisodePartsForMovie,
} from '../types';
import { triggerFileDownload, generateSrtContent } from '../utils/offlineVault';
import {
  drawCineCutLogoWatermark,
  preloadAppLogoImage,
} from '../utils/logoWatermark';

interface AutoEpisodeFactoryPanelProps {
  project: RecutProjectData;
  customVideoUrl: string | null;
  customVideoName: string | null;
  customVideoDuration: number;
  onUploadCustomVideo: (file: File) => void;
  onClearCustomVideo: () => void;
  onDetectedVideoDuration?: (durSec: number) => void;
  onManualSetVideoDuration?: (durSec: number, customPartMin?: number) => void;
  onChangePartDurationMin?: (newMin: number) => void;
  onUpdateMovieTitle: (newTitle: string) => void;
  onUpdateProjectEpisodesAndLoadPart: (
    episodes: EpisodePart[],
    selectedPart: EpisodePart,
    targetAspect?: AspectRatioMode,
    navigateToStudio?: boolean
  ) => void;
}

const EPISODES_PER_PAGE = 12;

export const AutoEpisodeFactoryPanel: React.FC<
  AutoEpisodeFactoryPanelProps
> = ({
  project,
  customVideoUrl,
  customVideoName,
  customVideoDuration,
  onUploadCustomVideo,
  onClearCustomVideo,
  onDetectedVideoDuration,
  onManualSetVideoDuration,
  onChangePartDurationMin,
  onUpdateMovieTitle,
  onUpdateProjectEpisodesAndLoadPart,
}) => {
  const episodes =
    project.episodes && project.episodes.length > 0
      ? project.episodes
      : INITIAL_EPISODES;

  const cleanMovieTitle = cleanDisplayMovieTitle(project.title);
  const effectiveVideoDuration =
    customVideoDuration > 0
      ? customVideoDuration
      : project.sourceVideoDurationSec || 0;

  const [movieTitleInput, setMovieTitleInput] =
    useState<string>(cleanMovieTitle);
  const [partDurationMin, setPartDurationMin] = useState<number>(
    project.partDurationMin || 3
  );
  const [totalPartsCount, setTotalPartsCount] = useState<number>(
    episodes.length || 4
  );
  const [partsInputText, setPartsInputText] = useState<string>(
    String(episodes.length || 4)
  );
  const [manualHoursInput, setManualHoursInput] = useState<number>(
    effectiveVideoDuration > 0 ? Math.floor(effectiveVideoDuration / 3600) : 1
  );
  const [manualMinutesInput, setManualMinutesInput] = useState<number>(
    effectiveVideoDuration > 0
      ? Math.floor((effectiveVideoDuration % 3600) / 60)
      : 15
  );
  const [storySynopsis, setStorySynopsis] = useState<string>(
    project.recutSummaryMy
  );
  const [isRunningAllInOne, setIsRunningAllInOne] = useState<boolean>(false);
  const [renderingKey, setRenderingKey] = useState<string | null>(null);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [exportClipLengthSec, setExportClipLengthSec] = useState<number>(30);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(0);
  const [showAllPages, setShowAllPages] = useState<boolean>(false);
  const [editingPartNumber, setEditingPartNumber] = useState<number | null>(
    null
  );

  // Live Inline Episode Video Player States
  const [playingPartNumber, setPlayingPartNumber] = useState<number>(
    project.activePartNumber || 1
  );
  const [isLivePlaying, setIsLivePlaying] = useState<boolean>(false);
  const [liveEpisodeTimeSec, setLiveEpisodeTimeSec] = useState<number>(0);
  const [liveAspectFormat, setLiveAspectFormat] = useState<'tiktok' | 'youtube'>(
    project.aspectRatio === '9:16' ? 'tiktok' : 'youtube'
  );
  const [isLiveMuted, setIsLiveMuted] = useState<boolean>(false);
  const [playerReadyTick, setPlayerReadyTick] = useState<number>(0);

  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const customVideoElRef = useRef<HTMLVideoElement | null>(null);
  const livePlayerVideoRef = useRef<HTMLVideoElement | null>(null);
  const livePlayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const livePlayerSectionRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const coverCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const episodeFrameSnapshotsRef = useRef<Record<number, HTMLCanvasElement>>(
    {}
  );
  const cancelRenderRef = useRef<boolean>(false);

  const autoCalculatedParts = calculateAutoPartCount(
    effectiveVideoDuration,
    partDurationMin
  );

  const activeLiveEpisode =
    episodes.find((e) => e.partNumber === playingPartNumber) || episodes[0];

  const activeLiveSliceStart =
    activeLiveEpisode?.sourceStartSec ??
    (activeLiveEpisode.partNumber - 1) * partDurationMin * 60;
  const activeLiveSliceEnd =
    activeLiveEpisode?.sourceEndSec ??
    activeLiveEpisode.partNumber * partDurationMin * 60;
  const activeLiveDurationSec = Math.max(
    12,
    activeLiveEpisode?.clipDurationSec ||
      activeLiveSliceEnd - activeLiveSliceStart ||
      partDurationMin * 60
  );

  useEffect(() => {
    setMovieTitleInput(cleanDisplayMovieTitle(project.title));
  }, [project.title]);

  useEffect(() => {
    if (project.partDurationMin && project.partDurationMin !== partDurationMin) {
      setPartDurationMin(project.partDurationMin);
    }
  }, [project.partDurationMin]);

  useEffect(() => {
    if (effectiveVideoDuration > 0) {
      setManualHoursInput(Math.floor(effectiveVideoDuration / 3600));
      setManualMinutesInput(Math.floor((effectiveVideoDuration % 3600) / 60));
    }
  }, [effectiveVideoDuration]);

  useEffect(() => {
    setTotalPartsCount(episodes.length);
    setPartsInputText(String(episodes.length));
    const maxPage = Math.max(
      0,
      Math.ceil(episodes.length / EPISODES_PER_PAGE) - 1
    );
    if (currentPage > maxPage) {
      setCurrentPage(0);
    }
    if (playingPartNumber > episodes.length) {
      setPlayingPartNumber(1);
    }
  }, [episodes.length]);

  // Clear cached frame snapshots when a new video file is uploaded
  useEffect(() => {
    episodeFrameSnapshotsRef.current = {};
    setCurrentPage(0);
    setPlayingPartNumber(1);
    setLiveEpisodeTimeSec(0);
    setIsLivePlaying(false);
  }, [customVideoUrl]);

  // Preload cinema scene assets + official brand logo
  useEffect(() => {
    logoImgRef.current = preloadAppLogoImage(() => {
      drawAllVisibleEpisodeCovers();
      setPlayerReadyTick((t) => t + 1);
    });

    Object.entries(SCENE_IMAGES).forEach(([key, url]) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      img.onload = () => {
        loadedImagesRef.current[key] = img;
        drawAllVisibleEpisodeCovers();
        setPlayerReadyTick((t) => t + 1);
      };
    });
  }, []);

  // Determine which episodes are currently visible in the paginated grid
  const totalPages = Math.max(
    1,
    Math.ceil(episodes.length / EPISODES_PER_PAGE)
  );
  const visibleEpisodes = showAllPages
    ? episodes
    : episodes.slice(
        currentPage * EPISODES_PER_PAGE,
        (currentPage + 1) * EPISODES_PER_PAGE
      );

  // Seek helper that waits for the HTML5 <video> element to finish decoding the frame at targetSec
  const seekVideoElementTo = (
    vid: HTMLVideoElement,
    targetSec: number,
    timeoutMs = 550
  ): Promise<void> => {
    return new Promise<void>((resolve) => {
      if (!vid || vid.readyState < 1) {
        resolve();
        return;
      }
      const clamped = Math.max(
        0,
        Math.min(
          targetSec,
          vid.duration && Number.isFinite(vid.duration)
            ? Math.max(0, vid.duration - 0.08)
            : targetSec
        )
      );
      if (Math.abs(vid.currentTime - clamped) < 0.04 && vid.readyState >= 2) {
        resolve();
        return;
      }
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        vid.removeEventListener('seeked', done);
        resolve();
      };
      vid.addEventListener('seeked', done);
      setTimeout(done, timeoutMs);
      try {
        vid.currentTime = clamped;
      } catch {
        done();
      }
    });
  };

  // Automatically capture unique video frames for visible episodes from their actual movie timestamps
  useEffect(() => {
    if (!customVideoUrl || renderingKey) return;
    const vid = customVideoElRef.current;
    if (!vid) return;

    let cancelled = false;

    const captureVisibleFrames = async () => {
      if (vid.readyState < 2 || vid.videoWidth === 0) return;

      for (const ep of visibleEpisodes) {
        if (cancelled || renderingKey) break;
        if (episodeFrameSnapshotsRef.current[ep.partNumber]) continue;

        const start =
          ep.sourceStartSec ?? (ep.partNumber - 1) * partDurationMin * 60;
        const end = ep.sourceEndSec ?? ep.partNumber * partDurationMin * 60;
        const sampleSec = start + Math.max(2, (end - start) * 0.25);

        await seekVideoElementTo(vid, sampleSec, 450);
        if (cancelled || renderingKey) break;

        if (vid.videoWidth > 0 && vid.videoHeight > 0) {
          const snapCanvas = document.createElement('canvas');
          snapCanvas.width = 480;
          snapCanvas.height = Math.round(
            480 * (vid.videoHeight / Math.max(vid.videoWidth, 1))
          );
          const sCtx = snapCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(vid, 0, 0, snapCanvas.width, snapCanvas.height);
            episodeFrameSnapshotsRef.current[ep.partNumber] = snapCanvas;
            const cYt = coverCanvasRefs.current[`yt_${ep.partNumber}`];
            if (cYt) drawEpisodeCoverToCanvas(cYt, ep, 'youtube');
            const cTt = coverCanvasRefs.current[`tt_${ep.partNumber}`];
            if (cTt) drawEpisodeCoverToCanvas(cTt, ep, 'tiktok');
          }
        }
      }
    };

    const timer = setTimeout(captureVisibleFrames, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    customVideoUrl,
    visibleEpisodes,
    currentPage,
    showAllPages,
    partDurationMin,
    renderingKey,
    playerReadyTick,
  ]);

  // Synchronize Live Episode Video Player with activeLiveEpisode & liveEpisodeTimeSec
  useEffect(() => {
    const vid = livePlayerVideoRef.current;
    if (!vid || !customVideoUrl) return;
    const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;
    vid.muted = isLiveMuted;
    vid.playbackRate = shield.enabled ? shield.speedCadenceRamp : 1.0;

    const vidDur =
      vid.duration && Number.isFinite(vid.duration) && vid.duration > 0
        ? vid.duration
        : effectiveVideoDuration;
    const clampedTarget =
      vidDur > 0
        ? Math.min(
            activeLiveSliceStart + liveEpisodeTimeSec,
            Math.max(0, vidDur - 0.05)
          )
        : activeLiveSliceStart + liveEpisodeTimeSec;

    const driftThreshold = isLivePlaying ? 1.2 : 0.04;
    if (Math.abs(vid.currentTime - clampedTarget) > driftThreshold) {
      try {
        vid.currentTime = clampedTarget;
      } catch {
        // ignore
      }
    }

    if (isLivePlaying && vid.paused) {
      vid.play().catch(() => {});
    } else if (!isLivePlaying && !vid.paused) {
      vid.pause();
    }
  }, [
    customVideoUrl,
    playingPartNumber,
    liveEpisodeTimeSec,
    isLivePlaying,
    isLiveMuted,
    activeLiveSliceStart,
    effectiveVideoDuration,
    project.copyrightShield,
  ]);

  // 60fpsPlayback Pump for Live Episode Video Player (works for both uploaded custom movies and synthetic scenes)
  useEffect(() => {
    if (!isLivePlaying) return;
    let rafId: number;
    let lastTime = performance.now();
    const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;
    const speedFactor = shield.enabled ? shield.speedCadenceRamp : 1.0;

    const tick = (now: number) => {
      const vid = livePlayerVideoRef.current;
      if (customVideoUrl && vid && vid.readyState >= 2) {
        const vidDur =
          vid.duration && Number.isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : effectiveVideoDuration;
        const effectiveSliceEnd =
          vidDur > 0
            ? Math.min(activeLiveSliceEnd, vidDur)
            : activeLiveSliceEnd;
        const relSec = Math.max(0, vid.currentTime - activeLiveSliceStart);

        if (
          vid.currentTime >= effectiveSliceEnd - 0.08 ||
          relSec >= activeLiveDurationSec
        ) {
          vid.pause();
          try {
            vid.currentTime = activeLiveSliceStart;
          } catch {
            // ignore
          }
          setLiveEpisodeTimeSec(0);
          setIsLivePlaying(false);
          return;
        }
        setLiveEpisodeTimeSec(relSec);
        setPlayerReadyTick((t) => (t + 1) % 1000000);
      } else {
        const deltaSec = ((now - lastTime) / 1000) * speedFactor;
        lastTime = now;
        setLiveEpisodeTimeSec((prev) => {
          const next = prev + deltaSec;
          if (next >= activeLiveDurationSec) {
            setIsLivePlaying(false);
            return 0;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isLivePlaying,
    customVideoUrl,
    activeLiveSliceStart,
    activeLiveSliceEnd,
    activeLiveDurationSec,
    effectiveVideoDuration,
    project.copyrightShield,
  ]);

  // Render a single composite cinema frame for an episode onto any canvas (used by both Live Player and Video Exporter)
  const renderEpisodeCompositeFrame = (
    canvas: HTMLCanvasElement,
    ep: EpisodePart,
    relSec: number,
    format: 'tiktok' | 'youtube',
    sourceVid: HTMLVideoElement | null
  ) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    const activeLut =
      COLOR_LUTS.find((l) => l.id === project.colorLut) || COLOR_LUTS[0];
    const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;

    const activeScene =
      ep.scenes.find((s) => relSec >= s.startSec && relSec <= s.endSec) ||
      ep.scenes[ep.scenes.length - 1] ||
      ep.scenes[0];

    const activeCue =
      ep.subtitles.find((c) => relSec >= c.startSec && relSec <= c.endSec) ||
      null;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    const extraContrast = shield.enabled && shield.colorMatrixShift ? 0.05 : 0;
    const extraHue = shield.enabled && shield.colorMatrixShift ? 6 : 0;

    ctx.filter = `contrast(${activeLut.contrast + extraContrast}) saturate(${activeLut.saturation}) sepia(${activeLut.sepia}) hue-rotate(${activeLut.hueRotate + extraHue}deg) brightness(${activeLut.brightness})`;

    const shouldMirror =
      (shield.enabled && shield.horizontalMirror) || activeScene?.mirrorFlip;
    const zoomJitterFactor =
      shield.enabled && shield.dynamicZoomJitter ? 1.07 : 1.0;

    ctx.save();
    if (shouldMirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }

    if (
      customVideoUrl &&
      sourceVid &&
      sourceVid.readyState >= 2 &&
      sourceVid.videoWidth > 0
    ) {
      const vidRatio =
        sourceVid.videoWidth / Math.max(sourceVid.videoHeight, 1);
      const targetRatio = w / h;
      let drawW = w * zoomJitterFactor;
      let drawH = h * zoomJitterFactor;
      if (vidRatio > targetRatio) {
        drawW = drawH * vidRatio;
      } else {
        drawH = drawW / vidRatio;
      }
      ctx.drawImage(
        sourceVid,
        (w - drawW) / 2,
        (h - drawH) / 2,
        drawW,
        drawH
      );
    } else {
      const img =
        loadedImagesRef.current[activeScene?.visualKey || ep.visualKey];
      if (img && img.complete && img.naturalWidth > 0) {
        const sceneDur = Math.max(
          (activeScene?.endSec || 10) - (activeScene?.startSec || 0),
          1
        );
        const progress = Math.min(
          Math.max((relSec - (activeScene?.startSec || 0)) / sceneDur, 0),
          1
        );
        const scale = (1.03 + progress * 0.09) * zoomJitterFactor;
        const imgRatio = img.naturalWidth / img.naturalHeight;
        const targetRatio = w / h;
        let baseW = w;
        let baseH = h;
        if (imgRatio > targetRatio) {
          baseW = h * imgRatio;
        } else {
          baseH = w / imgRatio;
        }
        const dw = baseW * scale;
        const dh = baseH * scale;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#0F172A');
        grad.addColorStop(1, '#1E293B');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
    ctx.filter = 'none';

    // Subtle LUT color tint
    ctx.fillStyle = activeLut.tintOverlay;
    ctx.fillRect(0, 0, w, h);

    // Subtle anti-hash cinema border
    if (shield.enabled && shield.ambientFrameBorder) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    }

    // Bottom contrast scrim for subtitles
    const scrim = ctx.createLinearGradient(0, h * 0.58, 0, h);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    // 1. Official Brand Logo Watermark in Top-Right
    drawCineCutLogoWatermark(
      ctx,
      w,
      logoImgRef.current,
      shield.channelWatermark || 'CineCut'
    );

    // 2. Top-Left Clean Episode Part Badge ("အပိုင်း (၁)")
    const badgeW = format === 'tiktok' ? 160 : 175;
    const badgeH = 44;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
    ctx.beginPath();
    ctx.roundRect(22, 22, badgeW, badgeH, 8);
    ctx.fill();

    ctx.font = '700 20px "Padauk", "Outfit", sans-serif';
    ctx.fillStyle = '#0B0F17';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ep.partLabelMy, 22 + badgeW / 2, 22 + badgeH / 2);

    // 3. Auto Opening Intro Slate during first 4.0 seconds of the episode
    if (relSec <= 4.0) {
      const bw = Math.min(w * 0.84, 720);
      const bh = format === 'tiktok' ? 175 : 152;
      const bx = (w - bw) / 2;
      const by = h * 0.23;

      ctx.fillStyle = 'rgba(11, 15, 23, 0.88)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 14);
      ctx.fill();

      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 ${format === 'tiktok' ? 34 : 38}px "Padauk", "Outfit", sans-serif`;
      ctx.fillStyle = '#FBBF24';
      ctx.fillText(
        `${ep.partLabelMy} — ${ep.episodeTitleMy}`,
        w / 2,
        by + bh * 0.42,
        bw * 0.92
      );

      ctx.font = `600 ${format === 'tiktok' ? 18 : 20}px "Plus Jakarta Sans", "Padauk", sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(
        `${cleanMovieTitle} (${ep.sourceTimeRange})`,
        w / 2,
        by + bh * 0.76,
        bw * 0.92
      );
    }

    // 4. Burned-in Bilingual Subtitles (Myanmar + English)
    if (activeCue) {
      const baseY = h * 0.85;
      const mySize =
        format === 'tiktok' ? Math.round(w * 0.048) : Math.round(h * 0.046);
      const enSize =
        format === 'tiktok' ? Math.round(w * 0.036) : Math.round(h * 0.034);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (activeCue.textMy) {
        ctx.font = `700 ${mySize}px "Padauk", sans-serif`;
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(0,0,0,0.95)';
        ctx.strokeText(
          activeCue.textMy,
          w / 2,
          baseY - enSize * 0.9,
          w * 0.92
        );
        ctx.fillStyle = '#FBBF24';
        ctx.fillText(activeCue.textMy, w / 2, baseY - enSize * 0.9, w * 0.92);
      }

      if (activeCue.textEn) {
        ctx.font = `600 ${enSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.95)';
        ctx.strokeText(activeCue.textEn, w / 2, baseY + mySize * 0.7, w * 0.92);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(activeCue.textEn, w / 2, baseY + mySize * 0.7, w * 0.92);
      }
    }

    ctx.restore();
  };

  // Repaint Live Episode Video Player canvas whenever time, episode, format, or video frame updates
  useEffect(() => {
    const canvas = livePlayerCanvasRef.current;
    if (!canvas || !activeLiveEpisode) return;
    renderEpisodeCompositeFrame(
      canvas,
      activeLiveEpisode,
      liveEpisodeTimeSec,
      liveAspectFormat,
      livePlayerVideoRef.current
    );
  }, [
    activeLiveEpisode,
    liveEpisodeTimeSec,
    liveAspectFormat,
    customVideoUrl,
    playerReadyTick,
    project.colorLut,
    project.copyrightShield,
    cleanMovieTitle,
  ]);

  // Draw auto video cover (uses episode's captured movie frame when available, live video frame, or cinema still)
  const drawEpisodeCoverToCanvas = (
    canvas: HTMLCanvasElement,
    ep: EpisodePart,
    format: 'tiktok' | 'youtube'
  ) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = format === 'tiktok' ? 540 : 640;
    const h = format === 'tiktok' ? 960 : 360;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    ctx.clearRect(0, 0, w, h);

    const capturedSnap = episodeFrameSnapshotsRef.current[ep.partNumber];
    const vid = customVideoElRef.current;
    const img = loadedImagesRef.current[ep.visualKey];

    if (customVideoUrl && capturedSnap && capturedSnap.width > 0) {
      const snapRatio = capturedSnap.width / Math.max(capturedSnap.height, 1);
      const targetRatio = w / h;
      let drawW = w * 1.08;
      let drawH = h * 1.08;
      if (snapRatio > targetRatio) {
        drawW = drawH * snapRatio;
      } else {
        drawH = drawW / snapRatio;
      }
      ctx.save();
      ctx.filter = 'contrast(1.15) saturate(1.12)';
      ctx.drawImage(
        capturedSnap,
        (w - drawW) / 2,
        (h - drawH) / 2,
        drawW,
        drawH
      );
      ctx.restore();
    } else if (
      customVideoUrl &&
      vid &&
      vid.readyState >= 2 &&
      vid.videoWidth > 0
    ) {
      const vidRatio = vid.videoWidth / Math.max(vid.videoHeight, 1);
      const targetRatio = w / h;
      let drawW = w * 1.08;
      let drawH = h * 1.08;
      if (vidRatio > targetRatio) {
        drawW = drawH * vidRatio;
      } else {
        drawH = drawW / vidRatio;
      }
      ctx.save();
      ctx.filter = 'contrast(1.15) saturate(1.12)';
      ctx.drawImage(vid, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      ctx.restore();
    } else if (img && img.complete && img.naturalWidth > 0) {
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const targetRatio = w / h;
      let drawW = w * 1.08;
      let drawH = h * 1.08;
      if (imgRatio > targetRatio) {
        drawW = drawH * imgRatio;
      } else {
        drawH = drawW / imgRatio;
      }
      ctx.save();
      ctx.filter = 'contrast(1.18) saturate(1.15)';
      ctx.drawImage(img, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      ctx.restore();
    } else {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0F172A');
      g.addColorStop(1, '#1E293B');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Dark cinema vignette gradient overlay for poster contrast
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(11, 15, 23, 0.5)');
    grad.addColorStop(0.4, 'rgba(11, 15, 23, 0.12)');
    grad.addColorStop(1, 'rgba(11, 15, 23, 0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle Gold Poster Border
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    // Top-Left Prominent Episode Badge: "အပိုင်း (၁)"
    const badgeW = format === 'tiktok' ? 165 : 155;
    const badgeH = format === 'tiktok' ? 46 : 40;
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(18, 18, badgeW, badgeH, 8);
    ctx.fill();

    ctx.font = `700 ${format === 'tiktok' ? 21 : 18}px "Padauk", "Outfit", sans-serif`;
    ctx.fillStyle = '#0B0F17';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ep.partLabelMy, 18 + badgeW / 2, 18 + badgeH / 2);

    // Top-Right Official Brand Logo Watermark
    drawCineCutLogoWatermark(
      ctx,
      w,
      logoImgRef.current,
      project.copyrightShield?.channelWatermark || 'CineCut'
    );

    // Bottom Poster Typography: Myanmar Hook + Episode Title + Clean Movie Name
    ctx.textAlign = 'center';
    const hookFontSize = format === 'tiktok' ? 28 : 24;
    ctx.font = `700 ${hookFontSize}px "Padauk", "Outfit", sans-serif`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.95)';
    const hookY = format === 'tiktok' ? h - 140 : h - 86;
    ctx.strokeText(ep.coverHookMy, w / 2, hookY, w * 0.88);
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(ep.coverHookMy, w / 2, hookY, w * 0.88);

    const subFontSize = format === 'tiktok' ? 19 : 16;
    ctx.font = `700 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
    const subY = format === 'tiktok' ? h - 94 : h - 52;
    ctx.strokeText(
      `${ep.partLabelEn} (${ep.sourceTimeRange})`,
      w / 2,
      subY,
      w * 0.88
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(
      `${ep.partLabelEn} (${ep.sourceTimeRange})`,
      w / 2,
      subY,
      w * 0.88
    );

    ctx.font = '600 13px "Padauk", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#CBD5E1';
    const footerY = format === 'tiktok' ? h - 42 : h - 22;
    ctx.fillText(cleanMovieTitle, w / 2, footerY, w * 0.9);
  };

  const drawAllVisibleEpisodeCovers = () => {
    visibleEpisodes.forEach((ep) => {
      const cYt = coverCanvasRefs.current[`yt_${ep.partNumber}`];
      if (cYt) drawEpisodeCoverToCanvas(cYt, ep, 'youtube');
      const cTt = coverCanvasRefs.current[`tt_${ep.partNumber}`];
      if (cTt) drawEpisodeCoverToCanvas(cTt, ep, 'tiktok');
    });
  };

  useEffect(() => {
    drawAllVisibleEpisodeCovers();
  }, [visibleEpisodes, project.title, customVideoUrl, currentPage, showAllPages]);

  const updateCustomPartsCount = (newCount: number) => {
    const safeCount = Math.max(1, Math.floor(newCount));
    setTotalPartsCount(safeCount);
    setPartsInputText(String(safeCount));
  };

  // Select and play any episode right inside the Live Episode Player on this tab
  const handleSelectAndPlayEpisodeHere = (
    ep: EpisodePart,
    format?: 'tiktok' | 'youtube',
    autoPlay = true
  ) => {
    setPlayingPartNumber(ep.partNumber);
    if (format) setLiveAspectFormat(format);
    setLiveEpisodeTimeSec(0);
    setIsLivePlaying(autoPlay);
    onUpdateProjectEpisodesAndLoadPart(
      episodes,
      ep,
      format === 'tiktok' ? '9:16' : format === 'youtube' ? '16:9' : undefined,
      false
    );
    livePlayerSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  };

  // Apply a manual movie duration in seconds (e.g. 1 hr = 3600s -> 20 parts of 3m)
  const handleApplyManualMovieDurationSec = (newTotalSec: number) => {
    const safeSec = Math.max(60, Math.round(newTotalSec));
    setManualHoursInput(Math.floor(safeSec / 3600));
    setManualMinutesInput(Math.floor((safeSec % 3600) / 60));
    episodeFrameSnapshotsRef.current = {};

    const calculatedParts = calculateAutoPartCount(safeSec, partDurationMin);
    updateCustomPartsCount(calculatedParts);

    if (onManualSetVideoDuration) {
      onManualSetVideoDuration(safeSec, partDurationMin);
    } else {
      const activeTitle = movieTitleInput.trim() || cleanMovieTitle;
      const nextEpisodes = buildEpisodePartsForMovie({
        movieTitle: activeTitle,
        partDurationMin,
        sourceVideoDurationSec: safeSec,
        overridePartCount: calculatedParts,
      });
      onUpdateProjectEpisodesAndLoadPart(
        nextEpisodes,
        nextEpisodes[0],
        undefined,
        false
      );
    }

    setPlayingPartNumber(1);
    setLiveEpisodeTimeSec(0);
    setStatusMessage(
      `ရုပ်ရှင် စုစုပေါင်းကြာချိန် ${formatDurationHumanMy(safeSec)} အပေါ်မူတည်၍ တစ်ပိုင်းလျှင် (${toMyanmarNumber(partDurationMin)}) မိနစ်စီဖြင့် စုစုပေါင်း အပိုင်း (${toMyanmarNumber(calculatedParts)}) ပိုင်း [အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(calculatedParts)}) အထိ] အလိုအလျောက် ဖြတ်တောက်ပေးပြီးပါပြီ!`
    );
  };

  // Change cut duration per episode (e.g., 1m, 2m, 3m, 5m, 10m) and automatically re-slice
  const handleChangePartDuration = (newMin: number) => {
    const safeMin = Math.max(1, Math.min(120, Math.round(newMin || 3)));
    setPartDurationMin(safeMin);
    episodeFrameSnapshotsRef.current = {};

    if (onChangePartDurationMin) {
      onChangePartDurationMin(safeMin);
    }

    const activeTitle = movieTitleInput.trim() || cleanMovieTitle;
    const nextCount =
      effectiveVideoDuration > 0
        ? calculateAutoPartCount(effectiveVideoDuration, safeMin)
        : totalPartsCount;

    updateCustomPartsCount(nextCount);

    const nextEpisodes = buildEpisodePartsForMovie({
      movieTitle: activeTitle,
      partDurationMin: safeMin,
      sourceVideoDurationSec: effectiveVideoDuration,
      overridePartCount: nextCount,
    });

    onUpdateProjectEpisodesAndLoadPart(
      nextEpisodes,
      nextEpisodes[0],
      undefined,
      false
    );

    setStatusMessage(
      effectiveVideoDuration > 0
        ? `Video စုစုပေါင်းကြာချိန် ${formatDurationHumanMy(effectiveVideoDuration)} ကို တစ်ပိုင်းလျှင် (${toMyanmarNumber(safeMin)}) မိနစ်စီဖြင့် စုစုပေါင်း (${toMyanmarNumber(nextEpisodes.length)}) ပိုင်း [အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(nextEpisodes.length)}) အထိ] အလိုအလျောက် ပြန်လည်ဖြတ်တောက်ပေးပြီးပါပြီ။`
        : `တစ်ပိုင်းစီ၏ ကြာချိန်ကို (${toMyanmarNumber(safeMin)}) မိနစ် သတ်မှတ်ပြီး စုစုပေါင်း (${toMyanmarNumber(nextEpisodes.length)}) ပိုင်း ပြင်ဆင်ပေးထားပါသည်။`
    );
  };

  // Auto-calculate and slice exact parts based on uploaded movie duration & partDurationMin
  const handleAutoSliceByVideoDuration = () => {
    const baseSec =
      effectiveVideoDuration > 0
        ? effectiveVideoDuration
        : manualHoursInput * 3600 + manualMinutesInput * 60 || 3600;
    handleApplyManualMovieDurationSec(baseSec);
  };

  // Instant resizing of episode list to any user-specified count (stays on Auto 3-Min Parts tab!)
  const handleInstantApplyCustomPartCount = (targetCount?: number) => {
    const desiredCount = Math.max(
      1,
      Math.floor(
        targetCount ?? (Number(partsInputText) || totalPartsCount || 1)
      )
    );
    updateCustomPartsCount(desiredCount);
    episodeFrameSnapshotsRef.current = {};

    const activeTitle = movieTitleInput.trim() || cleanMovieTitle;
    if (activeTitle && activeTitle !== cleanMovieTitle) {
      onUpdateMovieTitle(activeTitle);
    }

    const nextEpisodes = buildEpisodePartsForMovie({
      movieTitle: activeTitle,
      partDurationMin,
      sourceVideoDurationSec:
        effectiveVideoDuration > 0
          ? effectiveVideoDuration
          : desiredCount * partDurationMin * 60,
      overridePartCount: desiredCount,
    });

    onUpdateProjectEpisodesAndLoadPart(
      nextEpisodes,
      nextEpisodes[0],
      undefined,
      false
    );
    setStatusMessage(
      `Cut Video အပိုင်းအရေအတွက် စုစုပေါင်း (${toMyanmarNumber(desiredCount)}) ပိုင်း — အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(desiredCount)}) အထိ တစ်ပိုင်းလျှင် ${toMyanmarNumber(partDurationMin)} မိနစ်စီဖြင့် အဆင်သင့် ဖြတ်တောက်ပေးထားပါသည်။`
    );
  };

  // Add 1 more episode part at the end anytime
  const handleAddSingleMorePart = () => {
    const newTotal = episodes.length + 1;
    handleInstantApplyCustomPartCount(newTotal);
  };

  // Delete a specific episode part and re-number remaining parts cleanly
  const handleRemoveEpisodePart = (partNumberToRemove: number) => {
    if (episodes.length <= 1) return;
    const filtered = episodes.filter(
      (ep) => ep.partNumber !== partNumberToRemove
    );
    const activeTitle = movieTitleInput.trim() || cleanMovieTitle;
    const rebuilt = buildEpisodePartsForMovie({
      movieTitle: activeTitle,
      partDurationMin,
      sourceVideoDurationSec: effectiveVideoDuration,
      overridePartCount: filtered.length,
      aiRawOverrides: filtered.map((f) => ({
        episodeTitleMy: f.episodeTitleMy,
        episodeTitleEn: f.episodeTitleEn,
        coverHookMy: f.coverHookMy,
        coverHookEn: f.coverHookEn,
        visualKey: f.visualKey,
        subtitles: f.subtitles,
      })),
    });
    updateCustomPartsCount(rebuilt.length);
    onUpdateProjectEpisodesAndLoadPart(rebuilt, rebuilt[0], undefined, false);
  };

  // Update a single episode's title or hook inline
  const handleUpdateSingleEpisodeField = (
    partNum: number,
    field: 'episodeTitleMy' | 'coverHookMy',
    value: string
  ) => {
    const updated = episodes.map((ep) =>
      ep.partNumber === partNum ? { ...ep, [field]: value } : ep
    );
    const currentSelected =
      updated.find((e) => e.partNumber === project.activePartNumber) ||
      updated[0];
    onUpdateProjectEpisodesAndLoadPart(
      updated,
      currentSelected,
      undefined,
      false
    );
  };

  // Update a subtitle cue inside an episode inline
  const handleUpdateEpisodeSubtitleText = (
    partNum: number,
    cueIndex: number,
    lang: 'textMy' | 'textEn',
    value: string
  ) => {
    const updated = episodes.map((ep) => {
      if (ep.partNumber !== partNum) return ep;
      const nextSubs = ep.subtitles.map((c, idx) =>
        idx === cueIndex ? { ...c, [lang]: value } : c
      );
      return { ...ep, subtitles: nextSubs };
    });
    const currentSelected =
      updated.find((e) => e.partNumber === project.activePartNumber) ||
      updated[0];
    onUpdateProjectEpisodesAndLoadPart(
      updated,
      currentSelected,
      undefined,
      false
    );
  };

  // 1-Click Auto-Cut All Parts (calculates true count for 1hr+ movies & stays on this tab!)
  const handleRunAllInOneAutoCutPipeline = async () => {
    const manualEnteredSec =
      manualHoursInput * 3600 + manualMinutesInput * 60;
    const baseMovieSec =
      effectiveVideoDuration > 0
        ? effectiveVideoDuration
        : manualEnteredSec > 0
          ? manualEnteredSec
          : 3600;

    const trueAutoCount = calculateAutoPartCount(baseMovieSec, partDurationMin);
    const parsedInput = Math.floor(
      Number(partsInputText) || totalPartsCount || 20
    );
    const desiredCount =
      parsedInput <= 4 && trueAutoCount > 4
        ? trueAutoCount
        : Math.max(1, parsedInput);

    updateCustomPartsCount(desiredCount);
    episodeFrameSnapshotsRef.current = {};

    const activeTitle = movieTitleInput.trim() || cleanMovieTitle;
    if (activeTitle !== cleanMovieTitle) {
      onUpdateMovieTitle(activeTitle);
    }

    setIsRunningAllInOne(true);
    setStatusMessage(null);

    let rawList: Record<string, unknown>[] = [];
    try {
      const aiBatchSize = Math.min(desiredCount, 8);
      const response = await fetch('/api/ai/auto-split-episodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeTitle,
          genre: project.genre,
          synopsis: storySynopsis,
          episodeCount: aiBatchSize,
          partDurationMinutes: partDurationMin,
        }),
      });

      if (response.ok) {
        const text = await response.text();
        try {
          const data = JSON.parse(text);
          if (Array.isArray(data.episodes)) {
            rawList = data.episodes;
          }
        } catch {
          // non-JSON fallback
        }
      }
    } catch {
      // client-side fallback
    }

    const builtEpisodes = buildEpisodePartsForMovie({
      movieTitle: activeTitle,
      partDurationMin,
      sourceVideoDurationSec: baseMovieSec,
      overridePartCount: desiredCount,
      aiRawOverrides: rawList,
    });

    onUpdateProjectEpisodesAndLoadPart(
      builtEpisodes,
      builtEpisodes[0],
      undefined,
      false
    );
    setPlayingPartNumber(1);
    setLiveEpisodeTimeSec(0);
    setStatusMessage(
      `All-in-One Auto-Cut Complete: "${activeTitle}" [စုစုပေါင်းကြာချိန် ${formatDurationHumanMy(baseMovieSec)}] ကို တစ်ပိုင်းလျှင် ${toMyanmarNumber(partDurationMin)} မိနစ်စီဖြင့် စုစုပေါင်း (${toMyanmarNumber(builtEpisodes.length)}) ပိုင်း [အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(builtEpisodes.length)}) အထိ] Logo Watermark, MY+EN စာတန်းထိုး, Copyright Shield နှင့် Auto Video Cover များပါ တစ်ခါတည်း ထုတ်ပေးပြီးပါပြီ!`
    );
    setIsRunningAllInOne(false);
  };

  const handleDownloadCoverPng = (
    ep: EpisodePart,
    format: 'tiktok' | 'youtube'
  ) => {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = format === 'tiktok' ? 1080 : 1920;
    tempCanvas.height = format === 'tiktok' ? 1920 : 1080;
    drawEpisodeCoverToCanvas(tempCanvas, ep, format);
    tempCanvas.toBlob((blob) => {
      if (!blob) return;
      triggerFileDownload(
        `Part_${ep.partNumber}_${format.toUpperCase()}_Cover.png`,
        blob,
        'image/png'
      );
    }, 'image/png');
  };

  // Real-Time Playable Video + Audio Cut Recorder for any Episode Part in TikTok 9:16 OR YouTube 16:9
  const handleRenderEpisodeVideo = async (
    ep: EpisodePart,
    format: 'tiktok' | 'youtube'
  ) => {
    const key = `${ep.partNumber}_${format}`;
    setRenderingKey(key);
    setRenderProgress(0);
    cancelRenderRef.current = false;

    // Also switch the Live Episode Player to this episode & format so the user watches the live recording
    setPlayingPartNumber(ep.partNumber);
    setLiveAspectFormat(format);
    setIsLivePlaying(false);

    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = format === 'tiktok' ? 720 : 1280;
      offscreen.height = format === 'tiktok' ? 1280 : 720;

      const vid = livePlayerVideoRef.current;
      const hasUploadedVid =
        Boolean(customVideoUrl) &&
        vid &&
        vid.readyState >= 2 &&
        vid.videoWidth > 0;
      const vidTotalDur =
        hasUploadedVid && vid.duration && Number.isFinite(vid.duration)
          ? vid.duration
          : effectiveVideoDuration || 180;

      const sliceStart =
        typeof ep.sourceStartSec === 'number'
          ? ep.sourceStartSec
          : (ep.partNumber - 1) * partDurationMin * 60;
      const sliceEnd =
        typeof ep.sourceEndSec === 'number'
          ? Math.min(ep.sourceEndSec, vidTotalDur)
          : Math.min(ep.partNumber * partDurationMin * 60, vidTotalDur);
      const fullSliceDur = Math.max(10, sliceEnd - sliceStart);
      const recordDurationSec = Math.min(exportClipLengthSec, fullSliceDur);

      const canvasStream = offscreen.captureStream(30);

      // Attach real audio track from the playing video element if supported by the browser
      if (hasUploadedVid && vid) {
        try {
          const vidWithCapture = vid as HTMLVideoElement & {
            captureStream?: () => MediaStream;
            mozCaptureStream?: () => MediaStream;
          };
          const mediaStream =
            vidWithCapture.captureStream?.() ||
            vidWithCapture.mozCaptureStream?.();
          if (mediaStream) {
            mediaStream.getAudioTracks().forEach((track) => {
              canvasStream.addTrack(track);
            });
          }
        } catch {
          // Audio capture fallback if cross-origin or unsupported
        }
      }

      const mimeType = MediaRecorder.isTypeSupported(
        'video/webm;codecs=vp9,opus'
      )
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';

      const recorder = new MediaRecorder(canvasStream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      if (hasUploadedVid && vid) {
        const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;
        await seekVideoElementTo(vid, sliceStart, 800);
        vid.muted = isLiveMuted;
        vid.playbackRate = shield.enabled ? shield.speedCadenceRamp : 1.0;
        await vid.play().catch(() => {});
      }

      recorder.start(100);
      const startPerf = performance.now();

      await new Promise<void>((resolve) => {
        const pumpFrame = () => {
          if (cancelRenderRef.current) {
            resolve();
            return;
          }

          let elapsedSec = (performance.now() - startPerf) / 1000;
          if (hasUploadedVid && vid && !vid.paused) {
            elapsedSec = Math.max(0, vid.currentTime - sliceStart);
          }

          setLiveEpisodeTimeSec(elapsedSec);
          renderEpisodeCompositeFrame(
            offscreen,
            ep,
            elapsedSec,
            format,
            hasUploadedVid ? vid : null
          );
          if (livePlayerCanvasRef.current) {
            renderEpisodeCompositeFrame(
              livePlayerCanvasRef.current,
              ep,
              elapsedSec,
              format,
              hasUploadedVid ? vid : null
            );
          }

          const pct = Math.min(
            99,
            Math.round((elapsedSec / Math.max(1, recordDurationSec)) * 100)
          );
          setRenderProgress(pct);

          if (
            elapsedSec >= recordDurationSec ||
            (hasUploadedVid && vid && vid.currentTime >= sliceEnd - 0.08)
          ) {
            resolve();
            return;
          }

          requestAnimationFrame(pumpFrame);
        };

        requestAnimationFrame(pumpFrame);
      });

      if (hasUploadedVid && vid) {
        vid.pause();
      }

      setRenderProgress(100);
      recorder.stop();
      const videoBlob = await donePromise;
      triggerFileDownload(
        `Part_${ep.partNumber}_${format === 'tiktok' ? 'TikTok_9x16' : 'YouTube_16x9'}.webm`,
        videoBlob,
        'video/webm'
      );
      setStatusMessage(
        `${ep.partLabelMy} (${ep.sourceTimeRange}) ၏ ${format === 'tiktok' ? 'TikTok (9:16)' : 'YouTube (16:9)'} Cut Video ဖိုင်ကို အသံ + မြန်မာ/English စာတန်းထိုး + Logo Watermark အပြည့်အစုံဖြင့် Download ဆွဲပေးပြီးပါပြီ!`
      );
    } catch (err) {
      console.error('Episode export error:', err);
    } finally {
      setRenderingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Offscreen Video Decoders (NEVER display:none so hardware frame decoding stays active in Chrome/Safari) */}
      {customVideoUrl && (
        <>
          <video
            ref={customVideoElRef}
            src={customVideoUrl}
            className="fixed -left-[9999px] top-0 w-4 h-4 opacity-0 pointer-events-none"
            preload="auto"
            playsInline
            muted
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.duration && Number.isFinite(v.duration) && v.duration > 0) {
                onDetectedVideoDuration?.(v.duration);
                setPlayerReadyTick((t) => t + 1);
              }
            }}
            onDurationChange={(e) => {
              const v = e.currentTarget;
              if (v.duration && Number.isFinite(v.duration) && v.duration > 0) {
                onDetectedVideoDuration?.(v.duration);
              }
            }}
            onLoadedData={() => {
              setPlayerReadyTick((t) => t + 1);
              drawAllVisibleEpisodeCovers();
            }}
          />
          <video
            ref={livePlayerVideoRef}
            src={customVideoUrl}
            className="fixed -left-[9999px] top-6 w-4 h-4 opacity-0 pointer-events-none"
            preload="auto"
            playsInline
            onLoadedData={() => setPlayerReadyTick((t) => t + 1)}
            onCanPlay={() => setPlayerReadyTick((t) => t + 1)}
            onSeeked={() => setPlayerReadyTick((t) => t + 1)}
            onTimeUpdate={() => setPlayerReadyTick((t) => t + 1)}
          />
        </>
      )}

      {/* Top All-in-One Master Control Card + Direct Video File Importer */}
      <div className="bg-gradient-to-r from-[#141D33] via-[#111726] to-[#17242A] border border-amber-500/50 rounded-xl p-6 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-400">
              <Sparkles className="w-4 h-4" />
              <span>
                FULL MOVIE (1HR / 2HR / 3HR+) AUTO-EPISODE RECUT FACTORY
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300">
                Video အရှည်အတိုင်း ၃ မိနစ်စီ အပိုင်း ၂၀ မှ ၄၀+ အလိုအလျောက်
                ဖြတ်တောက်ပေးသည်
              </span>
            </div>
            <h2 className="text-xl font-bold text-white font-display tracking-tight">
              ၁ နာရီ၊ ၂ နာရီကျော် ရုပ်ရှင်ကားကြီးများကို ၃ မိနစ်စီ အပိုင်း
              (၂၀) မှ (၄၀)+ အလိုအလျောက် ဖြတ်တောက်ပြီး တိုက်ရိုက် ဖွင့်ကြည့် /
              Download ထုတ်သည့်စနစ်
            </h2>
            <p className="text-xs text-slate-300 font-myanmar leading-relaxed">
              ရုပ်ရှင် Video ဖိုင်ထည့်လိုက်သည်နှင့် Video ၏ စုစုပေါင်းကြာချိန်
              (ဥပမာ ၁ နာရီ = <strong>အပိုင်း ၂၀ ပိုင်း</strong>၊ ၁ နာရီ ၁၅ မိနစ်
              = <strong>အပိုင်း ၂၅ ပိုင်း</strong>၊ ၁ နာရီခွဲ ={' '}
              <strong>အပိုင်း ၃၀ ပိုင်း</strong>) ကို အလိုအလျောက် ပိုင်းဖြတ်ပေးပြီး
              အောက်ရှိ <strong>Live Episode Video Player</strong> တွင်
              တစ်ပိုင်းချင်းစီ အသံနှင့်တကွ ချက်ချင်း ဖွင့်ကြည့်နိုင်ပါသည်။
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-3.5 text-xs font-bold bg-emerald-500 text-slate-950 rounded-xl hover:bg-emerald-400 transition-colors shadow-lg whitespace-nowrap shrink-0 font-myanmar"
            >
              <Upload className="w-4 h-4" />
              Video အသစ် ရွေးထည့်ရန်
            </button>

            <button
              type="button"
              onClick={handleAutoSliceByVideoDuration}
              className="inline-flex items-center gap-1.5 px-4 py-3.5 text-xs font-bold bg-sky-500 text-slate-950 rounded-xl hover:bg-sky-400 transition-colors shadow-lg whitespace-nowrap shrink-0 font-myanmar"
            >
              <Clock className="w-4 h-4" />
              Video အရှည်အတိုင်း (
              {toMyanmarNumber(
                effectiveVideoDuration > 0
                  ? autoCalculatedParts
                  : calculateAutoPartCount(
                      manualHoursInput * 3600 + manualMinutesInput * 60 || 3600,
                      partDurationMin
                    )
              )}
              ) ပိုင်း Auto ဖြတ်မည်
            </button>

            <button
              type="button"
              onClick={handleRunAllInOneAutoCutPipeline}
              disabled={isRunningAllInOne}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 text-xs font-bold bg-amber-500 text-slate-950 rounded-xl hover:bg-amber-400 disabled:opacity-50 transition-colors shadow-xl whitespace-nowrap shrink-0"
            >
              {isRunningAllInOne ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4 fill-current" />
              )}
              {isRunningAllInOne
                ? `Auto-Cutting ${episodes.length} Parts...`
                : `1-Click Auto-Cut All (${
                    totalPartsCount <= 4 && autoCalculatedParts > 4
                      ? autoCalculatedParts
                      : totalPartsCount
                  }) Parts`}
            </button>
          </div>
        </div>

        {/* Dedicated Video File Dropzone */}
        <input
          ref={uploadInputRef}
          type="file"
          accept="video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadCustomVideo(file);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const file = e.dataTransfer.files?.[0];
            if (file) {
              onUploadCustomVideo(file);
            }
          }}
          className={`p-4 rounded-xl border-2 border-dashed transition-colors flex flex-wrap items-center justify-between gap-4 ${
            isDraggingFile
              ? 'border-amber-400 bg-amber-500/15'
              : customVideoUrl
                ? 'border-emerald-500/60 bg-emerald-950/30'
                : 'border-slate-700 bg-[#0B0F17]/90 hover:border-amber-500/60'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                customVideoUrl
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
              }`}
            >
              <Video className="w-5 h-5" />
            </div>

            <div>
              {customVideoUrl ? (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-emerald-300">
                      ထည့်သွင်းထားသော Video: {customVideoName}
                    </span>
                    <span className="px-2.5 py-0.5 text-xs font-mono font-bold bg-slate-900 border border-amber-500/50 text-amber-300 rounded">
                      စုစုပေါင်းကြာချိန်:{' '}
                      {formatDurationHumanMy(
                        effectiveVideoDuration || 3600
                      )}
                    </span>
                    <span className="px-2.5 py-0.5 text-xs font-myanmar font-bold bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded">
                      {toMyanmarNumber(partDurationMin)} မိနစ်စီ × စုစုပေါင်း (
                      {toMyanmarNumber(episodes.length)}) ပိုင်း ဖြတ်ထားပြီး
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 font-myanmar">
                    အောက်ရှိ <strong>Live Episode Video Player</strong> တွင်{' '}
                    <strong>အပိုင်း (၁)</strong> မှ{' '}
                    <strong>
                      အပိုင်း ({toMyanmarNumber(episodes.length)})
                    </strong>{' '}
                    အထိ တစ်ပိုင်းချင်းစီကို အသံနှင့်တကွ တိုက်ရိုက်ဖွင့်ကြည့်ခြင်းနှင့်
                    Video Download ဆွဲခြင်း ပြုလုပ်နိုင်ပါပြီ။
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-white font-myanmar">
                    ၁ နာရီ / ၂ နာရီကျော် ရုပ်ရှင် သို့မဟုတ် Video အသစ်ကို
                    ဒီနေရာတွင် ထည့်သွင်းပါ (MP4, MOV, MKV, WebM)
                  </div>
                  <p className="text-[11px] text-slate-400 font-myanmar">
                    &ldquo;Video အသစ် ရွေးထည့်ရန်&rdquo; ခလုတ်ကိုနှိပ်ပါ
                    (သို့မဟုတ်) Video ဖိုင်ကို ဒီအကွက်ထဲသို့ ဆွဲထည့်လိုက်သည်နှင့်
                    ၃ မိနစ်စီ အပိုင်း ၂၀ မှ ၄၀+ အလိုအလျောက် ဖြတ်တောက်ပေးပါမည်
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/50 rounded-lg hover:bg-amber-500/30 transition-colors font-myanmar whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {customVideoUrl
                ? 'အခြား Video အသစ် ပြောင်းထည့်ရန်'
                : 'စက်ထဲမှ Video ဖိုင် ရွေးရန်'}
            </button>

            {customVideoUrl && (
              <button
                type="button"
                onClick={onClearCustomVideo}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-slate-400 hover:text-rose-400 bg-slate-900 border border-slate-800 rounded-lg transition-colors"
                title="Remove custom video"
              >
                <X className="w-3.5 h-3.5" />
                ဖယ်ရှားရန်
              </button>
            )}
          </div>
        </div>

        {/* Movie Total Length Quick Selector & Manual Hours/Minutes Override Bar */}
        <div className="p-3.5 rounded-xl bg-[#0B0F17]/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-myanmar">
            <Clock className="w-4 h-4 text-amber-400" />
            <span className="text-slate-200 font-semibold">
              ရုပ်ရှင် စုစုပေါင်းကြာချိန် သတ်မှတ်ရန် (1-Click Movie Duration → Auto
              3-Min Parts):
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: '45 မိနစ် (15 ပိုင်း)', sec: 45 * 60 },
              { label: '1 နာရီ (20 ပိုင်း)', sec: 60 * 60 },
              { label: '1 နာရီ 15 မိနစ် (25 ပိုင်း)', sec: 75 * 60 },
              { label: '1 နာရီခွဲ (30 ပိုင်း)', sec: 90 * 60 },
              { label: '2 နာရီ (40 ပိုင်း)', sec: 120 * 60 },
            ].map((preset) => {
              const isSelectedDur =
                Math.abs((effectiveVideoDuration || 0) - preset.sec) < 90;
              return (
                <button
                  key={preset.sec}
                  type="button"
                  onClick={() => handleApplyManualMovieDurationSec(preset.sec)}
                  className={`px-2.5 py-1.5 text-xs font-myanmar rounded-lg border transition-colors ${
                    isSelectedDur
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                      : 'bg-[#111726] text-slate-300 border-slate-700 hover:border-amber-500/60 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}

            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800 text-xs">
              <input
                type="number"
                min={0}
                max={10}
                value={manualHoursInput}
                onChange={(e) =>
                  setManualHoursInput(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-12 bg-[#111726] border border-slate-700 rounded px-2 py-1 text-center font-mono text-amber-300 font-bold"
              />
              <span className="text-slate-400 font-myanmar">နာရီ</span>
              <input
                type="number"
                min={0}
                max={59}
                value={manualMinutesInput}
                onChange={(e) =>
                  setManualMinutesInput(
                    Math.max(0, Math.min(59, Number(e.target.value) || 0))
                  )
                }
                className="w-14 bg-[#111726] border border-slate-700 rounded px-2 py-1 text-center font-mono text-amber-300 font-bold"
              />
              <span className="text-slate-400 font-myanmar">မိနစ်</span>
              <button
                type="button"
                onClick={() =>
                  handleApplyManualMovieDurationSec(
                    Math.max(
                      60,
                      manualHoursInput * 3600 + manualMinutesInput * 60
                    )
                  )
                }
                className="px-2.5 py-1 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 font-myanmar"
              >
                အတည်ပြု၍ ဖြတ်မည်
              </button>
            </div>
          </div>
        </div>

        {/* Pipeline Configuration Strip — Movie Title, Cut Duration per Part & Custom Part Count */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-800/80">
          {/* Movie Title Input */}
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-300 mb-1.5 font-myanmar">
              ရုပ်ရှင်အမည် (Movie Title)
            </label>
            <input
              type="text"
              value={movieTitleInput}
              onChange={(e) => {
                setMovieTitleInput(e.target.value);
                onUpdateMovieTitle(e.target.value);
              }}
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-semibold focus:outline-none focus:border-amber-500"
              placeholder="ရုပ်ရှင်အမည် ရိုက်ထည့်ပါ..."
            />
          </div>

          {/* Cut Duration per Part (Custom Minutes) */}
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-300 mb-1.5 font-myanmar">
              တစ်ပိုင်းစီ၏ ကြာချိန် (မိနစ်) — ပြောင်းလျှင် အပိုင်းအရေအတွက် Auto
              တွက်ပေးသည်
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={120}
                value={partDurationMin}
                onChange={(e) =>
                  handleChangePartDuration(
                    Math.max(1, Number(e.target.value) || 3)
                  )
                }
                className="w-16 bg-[#0B0F17] border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-amber-300 font-mono font-bold focus:outline-none focus:border-amber-500"
              />
              <div className="flex items-center gap-1">
                {[1, 2, 3, 5, 10].map((minVal) => (
                  <button
                    key={minVal}
                    type="button"
                    onClick={() => handleChangePartDuration(minVal)}
                    className={`px-2 py-1.5 text-[11px] font-mono rounded-md border transition-colors ${
                      partDurationMin === minVal
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                        : 'bg-[#0B0F17] text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {minVal}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Unlimited Custom Total Parts Count Input + Quick Presets */}
          <div className="md:col-span-4">
            <label className="block text-xs text-slate-300 mb-1.5 font-myanmar">
              စုစုပေါင်း အပိုင်းအရေအတွက်{' '}
              {effectiveVideoDuration > 0
                ? `(Video အရှည်အရ Auto = ${toMyanmarNumber(autoCalculatedParts)} ပိုင်း)`
                : '(ကြိုက်သလောက် သတ်မှတ်နိုင်သည်)'}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center bg-[#0B0F17] border border-slate-700 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    handleInstantApplyCustomPartCount(
                      Math.max(1, totalPartsCount - 1)
                    )
                  }
                  className="px-2 py-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  title="Decrease part count"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={1}
                  value={partsInputText}
                  onChange={(e) => {
                    setPartsInputText(e.target.value);
                    const parsed = parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed) && parsed >= 1) {
                      setTotalPartsCount(parsed);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleInstantApplyCustomPartCount();
                    }
                  }}
                  className="w-16 bg-transparent text-center text-xs font-mono font-bold text-white focus:outline-none py-2"
                  placeholder="Count"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleInstantApplyCustomPartCount(totalPartsCount + 1)
                  }
                  className="px-2 py-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  title="Increase part count"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleInstantApplyCustomPartCount()}
                className="px-2.5 py-2 text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/50 rounded-lg hover:bg-amber-500/30 transition-colors font-myanmar whitespace-nowrap"
              >
                ({toMyanmarNumber(totalPartsCount)}) ပိုင်း ဖြတ်မည်
              </button>

              {[15, 20, 25, 30, 40, 50].map((presetCount) => (
                <button
                  key={presetCount}
                  type="button"
                  onClick={() => handleInstantApplyCustomPartCount(presetCount)}
                  className={`px-2 py-1.5 text-[11px] font-mono rounded-md border transition-colors ${
                    episodes.length === presetCount
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                      : 'bg-[#0B0F17] text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {presetCount}
                </button>
              ))}
            </div>
          </div>

          {/* Story Synopsis Input */}
          <div className="md:col-span-2">
            <label className="block text-xs text-slate-300 mb-1.5 font-myanmar">
              ဇာတ်လမ်းအကျဉ်း (AI စာတန်းထိုး)
            </label>
            <input
              type="text"
              value={storySynopsis}
              onChange={(e) => setStorySynopsis(e.target.value)}
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 font-myanmar focus:outline-none focus:border-amber-500"
              placeholder="ဇာတ်လမ်းအကျဉ်း ရေးသားပါ..."
            />
          </div>
        </div>

        {statusMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-700/70 text-xs text-emerald-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-myanmar">{statusMessage}</span>
          </div>
        )}
      </div>

      {/* LIVE PLAYABLE EPISODE VIDEO PLAYER & REAL-TIME CUT RECORDER */}
      {activeLiveEpisode && (
        <div
          ref={livePlayerSectionRef}
          className="bg-[#111726] border-2 border-amber-500/70 rounded-xl overflow-hidden shadow-2xl"
        >
          {/* Player Top Bar */}
          <div className="px-5 py-3 bg-[#0D1320] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-xs font-myanmar">
                <Play className="w-3.5 h-3.5 fill-current" />
                Live Episode Player: {activeLiveEpisode.partLabelMy}
              </span>
              <span className="text-xs font-bold text-white font-myanmar">
                {activeLiveEpisode.episodeTitleMy}
              </span>
              <span className="px-2.5 py-0.5 rounded bg-slate-900 border border-amber-500/40 text-amber-300 text-xs font-mono">
                Movie Slice: {activeLiveEpisode.sourceTimeRange}
              </span>
              <span className="text-xs text-emerald-400 font-myanmar">
                (စုစုပေါင်း {toMyanmarNumber(episodes.length)} ပိုင်းအနက် အပိုင်း{' '}
                {toMyanmarNumber(activeLiveEpisode.partNumber)})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={activeLiveEpisode.partNumber <= 1}
                onClick={() => {
                  const prevEp = episodes.find(
                    (e) => e.partNumber === activeLiveEpisode.partNumber - 1
                  );
                  if (prevEp) handleSelectAndPlayEpisodeHere(prevEp);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-myanmar bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg border border-slate-700"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                ယခင်အပိုင်း
              </button>

              <button
                type="button"
                disabled={activeLiveEpisode.partNumber >= episodes.length}
                onClick={() => {
                  const nextEp = episodes.find(
                    (e) => e.partNumber === activeLiveEpisode.partNumber + 1
                  );
                  if (nextEp) handleSelectAndPlayEpisodeHere(nextEp);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-myanmar bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg border border-slate-700"
              >
                နောက်အပိုင်း
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center bg-[#0B0F17] p-0.5 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setLiveAspectFormat('tiktok')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    liveAspectFormat === 'tiktok'
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  TikTok (9:16)
                </button>
                <button
                  type="button"
                  onClick={() => setLiveAspectFormat('youtube')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    liveAspectFormat === 'youtube'
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  YouTube (16:9)
                </button>
              </div>
            </div>
          </div>

          {/* Player Body: Left Live Video Canvas + Right Quick Episode Switcher & Export Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 items-start">
            {/* Left 7 Cols: Live Playable Video Canvas + Transport Controls */}
            <div className="lg:col-span-7 space-y-3">
              <div className="bg-[#05070B] rounded-xl border border-slate-800 p-3 flex items-center justify-center min-h-[280px] sm:min-h-[340px]">
                <div
                  className={`relative w-full overflow-hidden rounded-lg border border-slate-800 shadow-2xl ${
                    liveAspectFormat === 'tiktok'
                      ? 'max-w-[230px] aspect-[9/16]'
                      : 'max-w-[680px] aspect-video'
                  }`}
                >
                  <canvas
                    ref={livePlayerCanvasRef}
                    width={liveAspectFormat === 'tiktok' ? 720 : 1280}
                    height={liveAspectFormat === 'tiktok' ? 1280 : 720}
                    onClick={() => setIsLivePlaying(!isLivePlaying)}
                    className="w-full h-full object-contain bg-black block cursor-pointer"
                  />
                </div>
              </div>

              {/* Transport Scrubber Bar */}
              <div className="p-3 rounded-xl bg-[#0D1320] border border-slate-800 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsLivePlaying(!isLivePlaying)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 font-bold text-xs font-myanmar shrink-0"
                >
                  {isLivePlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      ခေတ္တရပ်မည်
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      {activeLiveEpisode.partLabelMy} ဖွင့်ကြည့်မည်
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLiveEpisodeTimeSec(0);
                    if (livePlayerVideoRef.current && customVideoUrl) {
                      try {
                        livePlayerVideoRef.current.currentTime =
                          activeLiveSliceStart;
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                  title="Restart Episode from 00:00"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsLiveMuted(!isLiveMuted)}
                  className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                  title={isLiveMuted ? 'Unmute Audio' : 'Mute Audio'}
                >
                  {isLiveMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </button>

                <div className="flex-1 min-w-[140px] flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={activeLiveDurationSec}
                    step={0.1}
                    value={liveEpisodeTimeSec}
                    onChange={(e) => {
                      const nextSec = parseFloat(e.target.value);
                      setLiveEpisodeTimeSec(nextSec);
                      if (livePlayerVideoRef.current && customVideoUrl) {
                        try {
                          livePlayerVideoRef.current.currentTime =
                            activeLiveSliceStart + nextSec;
                        } catch {
                          // ignore
                        }
                      }
                    }}
                    className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-300">
                  <span className="text-amber-400 font-bold">
                    {formatCinemaTimecode(liveEpisodeTimeSec)}
                  </span>{' '}
                  / {formatCinemaTimecode(activeLiveDurationSec)}
                  <span className="ml-2 text-emerald-300 text-[11px]">
                    (Movie:{' '}
                    {formatCinemaTimecode(
                      activeLiveSliceStart + liveEpisodeTimeSec,
                      (effectiveVideoDuration || 3600) >= 3600
                    )}
                    )
                  </span>
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Quick Episode Selector Matrix, Inline Subtitles & Real Video Cut Export */}
            <div className="lg:col-span-5 space-y-4">
              {/* Quick Episode Matrix Selector */}
              <div className="p-3.5 rounded-xl bg-[#0D1320] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-300 font-myanmar">
                    ဖွင့်ကြည့်လိုသော အပိုင်းကို နှိပ်ပါ (၁ မှ{' '}
                    {toMyanmarNumber(episodes.length)} အထိ):
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {episodes.length} Parts
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                  {episodes.map((epItem) => {
                    const isCurrent =
                      epItem.partNumber === activeLiveEpisode.partNumber;
                    return (
                      <button
                        key={epItem.partNumber}
                        type="button"
                        onClick={() => handleSelectAndPlayEpisodeHere(epItem)}
                        className={`px-2.5 py-1 text-xs font-myanmar rounded-md border transition-colors ${
                          isCurrent
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                            : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-amber-500/50 hover:text-white'
                        }`}
                      >
                        {epItem.partLabelMy}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Editable Myanmar & English Subtitles for This Episode */}
              <div className="p-3.5 rounded-xl bg-[#0D1320] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-sky-300 font-myanmar flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5" />
                    {activeLiveEpisode.partLabelMy} စာတန်းထိုးများ (တိုက်ရိုက်
                    ပြင်ဆင်နိုင်သည်):
                  </span>
                </div>
                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {activeLiveEpisode.subtitles.map((cue, cIdx) => (
                    <div
                      key={cue.id}
                      className="p-2 rounded-lg bg-[#0B0F17] border border-slate-800/90 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                        <span>
                          {formatCinemaTimecode(cue.startSec)} –{' '}
                          {formatCinemaTimecode(cue.endSec)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLiveEpisodeTimeSec(cue.startSec)}
                          className="text-amber-400 hover:underline font-myanmar"
                        >
                          ဒီနေရာသို့ ခုန်မည်
                        </button>
                      </div>
                      <input
                        type="text"
                        value={cue.textMy}
                        onChange={(e) =>
                          handleUpdateEpisodeSubtitleText(
                            activeLiveEpisode.partNumber,
                            cIdx,
                            'textMy',
                            e.target.value
                          )
                        }
                        className="w-full bg-[#111726] border border-slate-700 rounded px-2 py-1 text-xs text-amber-200 font-myanmar"
                      />
                      <input
                        type="text"
                        value={cue.textEn}
                        onChange={(e) =>
                          handleUpdateEpisodeSubtitleText(
                            activeLiveEpisode.partNumber,
                            cIdx,
                            'textEn',
                            e.target.value
                          )
                        }
                        className="w-full bg-[#111726] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-300"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Direct Real-Time Episode Video + Audio Cut Exporter */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-[#141D33] to-[#0D1320] border border-amber-500/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-300 font-myanmar">
                    {activeLiveEpisode.partLabelMy} Video Download ထုတ်မည့်
                    ကြာချိန်:
                  </span>
                  <div className="flex items-center gap-1">
                    {[
                      { label: '15s စမ်းသပ်', sec: 15 },
                      { label: '30s Short', sec: 30 },
                      { label: '60s (1m)', sec: 60 },
                      {
                        label: `အပြည့် (${partDurationMin}m)`,
                        sec: partDurationMin * 60,
                      },
                    ].map((opt) => (
                      <button
                        key={opt.sec}
                        type="button"
                        onClick={() => setExportClipLengthSec(opt.sec)}
                        className={`px-2 py-1 text-[11px] font-myanmar rounded border transition-colors ${
                          exportClipLengthSec === opt.sec
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                            : 'bg-[#0B0F17] text-slate-300 border-slate-700 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={renderingKey !== null}
                    onClick={() =>
                      handleRenderEpisodeVideo(activeLiveEpisode, 'tiktok')
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 disabled:opacity-50 font-myanmar shadow"
                  >
                    <Download className="w-3.5 h-3.5" />
                    TikTok (9:16) Video ထုတ်မည်
                  </button>
                  <button
                    type="button"
                    disabled={renderingKey !== null}
                    onClick={() =>
                      handleRenderEpisodeVideo(activeLiveEpisode, 'youtube')
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 disabled:opacity-50 font-myanmar shadow"
                  >
                    <Download className="w-3.5 h-3.5" />
                    YouTube (16:9) Video ထုတ်မည်
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {renderingKey && (
        <div className="bg-[#131B2E] border-2 border-amber-500 rounded-xl p-4 space-y-2 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-amber-300 font-semibold font-myanmar flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              ရွေးချယ်ထားသော အပိုင်း၏ Video နှင့် အသံကို Logo Watermark, Intro
              Slate, မြန်မာ+English စာတန်းထိုးများဖြင့် တိုက်ရိုက် ဖမ်းယူထုတ်လုပ်နေပါသည်...
            </span>
            <div className="flex items-center gap-3">
              <span className="font-mono tabular-nums text-amber-400 font-bold">
                {renderProgress}%
              </span>
              <button
                type="button"
                onClick={() => {
                  cancelRenderRef.current = true;
                }}
                className="px-3 py-1.5 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 font-myanmar shadow"
              >
                ရပ်ပြီး ယခုချက်ချင်း Download ဆွဲမည် (Stop & Save Now)
              </button>
            </div>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              style={{ width: `${renderProgress}%` }}
              className="h-full bg-amber-500 transition-all duration-100"
            />
          </div>
        </div>
      )}

      {/* Episode Range / Page Navigator Bar for 1hr+ Movies (20 to 60+ Parts) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#0D1320] border border-slate-800 rounded-xl text-xs">
        <div className="flex flex-wrap items-center gap-2 font-myanmar text-slate-300">
          <Layers className="w-4 h-4 text-amber-400" />
          <span>
            ထုတ်လုပ်ထားသော Cut Video အပိုင်းများ —{' '}
            <strong className="text-amber-400">
              စုစုပေါင်း ({toMyanmarNumber(episodes.length)}) ပိုင်း
            </strong>{' '}
            [အပိုင်း (၁) မှ အပိုင်း ({toMyanmarNumber(episodes.length)}) အထိ]
          </span>
        </div>

        {episodes.length > EPISODES_PER_PAGE && (
          <div className="flex flex-wrap items-center gap-1.5">
            {Array.from({ length: totalPages }, (_, pIdx) => {
              const rangeStart = pIdx * EPISODES_PER_PAGE + 1;
              const rangeEnd = Math.min(
                (pIdx + 1) * EPISODES_PER_PAGE,
                episodes.length
              );
              const isSelectedPage = !showAllPages && currentPage === pIdx;
              return (
                <button
                  key={pIdx}
                  type="button"
                  onClick={() => {
                    setShowAllPages(false);
                    setCurrentPage(pIdx);
                  }}
                  className={`px-2.5 py-1 text-xs font-myanmar rounded-lg border transition-colors ${
                    isSelectedPage
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                      : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  အပိုင်း ({toMyanmarNumber(rangeStart)} –{' '}
                  {toMyanmarNumber(rangeEnd)})
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowAllPages(!showAllPages)}
              className={`px-2.5 py-1 text-xs font-myanmar rounded-lg border transition-colors ${
                showAllPages
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                  : 'bg-[#0B0F17] text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/15'
              }`}
            >
              {showAllPages
                ? 'စာမျက်နှာအလိုက် ပြန်ပြမည်'
                : `အားလုံးပြမည် (${toMyanmarNumber(episodes.length)} ပိုင်းလုံး)`}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={handleAddSingleMorePart}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/40 rounded-lg hover:bg-amber-500/25 transition-colors font-myanmar"
        >
          <Plus className="w-3.5 h-3.5" />
          နောက်ထပ် အပိုင်း (+၁) ထပ်တိုးရန်
        </button>
      </div>

      {/* Episode Parts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {visibleEpisodes.map((ep) => {
          const isPlayingInLivePlayer =
            activeLiveEpisode?.partNumber === ep.partNumber;
          const isEditingThisPart = editingPartNumber === ep.partNumber;

          return (
            <div
              key={ep.partNumber}
              className={`bg-[#111726] border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                isPlayingInLivePlayer
                  ? 'border-amber-500 shadow-2xl'
                  : 'border-slate-800/90 hover:border-slate-700'
              }`}
            >
              <div className="px-5 py-3.5 bg-[#0D1320] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="px-3 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-xs font-myanmar">
                    {ep.partLabelMy}
                  </span>
                  <span className="text-xs font-semibold text-white font-myanmar">
                    {ep.episodeTitleMy}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-300">
                    {ep.sourceTimeRange}
                  </span>
                  <span>·</span>
                  <span className="text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {ep.durationLabel.split(' ')[0]}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingPartNumber(
                        isEditingThisPart ? null : ep.partNumber
                      )
                    }
                    className={`p-1 rounded transition-colors ${
                      isEditingThisPart
                        ? 'text-amber-400 bg-amber-500/15'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Edit Episode Title & Cover Hook"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {episodes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveEpisodePart(ep.partNumber)}
                      className="p-1 text-slate-500 hover:text-rose-400 rounded transition-colors"
                      title={`Remove ${ep.partLabelMy}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Optional Inline Editor for Episode Title & Cover Hook */}
              {isEditingThisPart && (
                <div className="px-5 py-3 bg-[#141D33] border-b border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-amber-300 mb-1 font-myanmar">
                      အပိုင်းခေါင်းစဉ် (Episode Title)
                    </label>
                    <input
                      type="text"
                      value={ep.episodeTitleMy}
                      onChange={(e) =>
                        handleUpdateSingleEpisodeField(
                          ep.partNumber,
                          'episodeTitleMy',
                          e.target.value
                        )
                      }
                      className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-myanmar"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-amber-300 mb-1 font-myanmar">
                      Cover ပုံပေါ်မှ စာသား (Cover Hook Text)
                    </label>
                    <input
                      type="text"
                      value={ep.coverHookMy}
                      onChange={(e) =>
                        handleUpdateSingleEpisodeField(
                          ep.partNumber,
                          'coverHookMy',
                          e.target.value
                        )
                      }
                      className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-myanmar"
                    />
                  </div>
                </div>
              )}

              {/* Dual Auto-Generated Video Covers Preview */}
              <div className="p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#0B0F17]/60">
                <div className="sm:col-span-8 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-sky-400">
                      Auto Video Cover — YouTube (16:9)
                    </span>
                    <button
                      onClick={() => handleDownloadCoverPng(ep, 'youtube')}
                      className="text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 font-medium"
                    >
                      <ImageIcon className="w-3 h-3" />
                      Save 16:9 Cover
                    </button>
                  </div>
                  <div
                    onClick={() =>
                      handleSelectAndPlayEpisodeHere(ep, 'youtube', true)
                    }
                    className="rounded-lg overflow-hidden border border-slate-800 aspect-video bg-black cursor-pointer group relative"
                    title={`Click to Play ${ep.partLabelMy} (16:9)`}
                  >
                    <canvas
                      ref={(el) => {
                        coverCanvasRefs.current[`yt_${ep.partNumber}`] = el;
                        if (el) drawEpisodeCoverToCanvas(el, ep, 'youtube');
                      }}
                      className="w-full h-full object-cover block"
                    />
                  </div>
                </div>

                <div className="sm:col-span-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-emerald-400">
                      TikTok Cover (9:16)
                    </span>
                    <button
                      onClick={() => handleDownloadCoverPng(ep, 'tiktok')}
                      className="text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 font-medium"
                    >
                      <ImageIcon className="w-3 h-3" />
                      Save 9:16
                    </button>
                  </div>
                  <div
                    onClick={() =>
                      handleSelectAndPlayEpisodeHere(ep, 'tiktok', true)
                    }
                    className="rounded-lg overflow-hidden border border-slate-800 aspect-[9/16] max-h-[195px] mx-auto bg-black cursor-pointer"
                    title={`Click to Play ${ep.partLabelMy} (9:16)`}
                  >
                    <canvas
                      ref={(el) => {
                        coverCanvasRefs.current[`tt_${ep.partNumber}`] = el;
                        if (el) drawEpisodeCoverToCanvas(el, ep, 'tiktok');
                      }}
                      className="w-full h-full object-cover block"
                    />
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 space-y-2.5 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="text-amber-300 font-medium flex items-center gap-1 font-myanmar">
                    <Layers className="w-3 h-3" />
                    Video အစတွင် &ldquo;{ep.partLabelMy}&rdquo; Intro + Logo
                    Watermark ပါဝင်ပြီး ({ep.sourceTimeRange})
                  </span>
                  <span>·</span>
                  <span className="text-sky-300 flex items-center gap-1 font-myanmar">
                    <Languages className="w-3 h-3" />
                    မြန်မာ + English စာတန်းထိုး ({ep.subtitles.length} Cues)
                  </span>
                </div>

                {ep.subtitles[0] && (
                  <div className="p-2.5 rounded-lg bg-[#0B0F17] border border-slate-800/90 space-y-0.5">
                    <p className="text-xs text-amber-200 font-myanmar truncate">
                      {ep.subtitles[0].textMy}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {ep.subtitles[0].textEn}
                    </p>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-[#0D1320] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectAndPlayEpisodeHere(ep, 'tiktok', true)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 transition-colors whitespace-nowrap font-myanmar"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Play TikTok (9:16)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSelectAndPlayEpisodeHere(ep, 'youtube', true)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-sky-500 text-slate-950 rounded-lg hover:bg-sky-400 transition-colors whitespace-nowrap font-myanmar"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Play YouTube (16:9)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProjectEpisodesAndLoadPart(
                        episodes,
                        ep,
                        '16:9',
                        true
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700 rounded-lg hover:text-white transition-colors whitespace-nowrap font-myanmar"
                    title="Open in Timeline Editor"
                  >
                    <Film className="w-3 h-3" />
                    Timeline
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleRenderEpisodeVideo(ep, 'tiktok')}
                    disabled={renderingKey !== null}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    TikTok Video
                  </button>

                  <button
                    onClick={() => handleRenderEpisodeVideo(ep, 'youtube')}
                    disabled={renderingKey !== null}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-800 text-amber-300 border border-amber-500/40 rounded-lg hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    YouTube Video
                  </button>

                  <button
                    onClick={() =>
                      triggerFileDownload(
                        `Part_${ep.partNumber}_Bilingual_MY_EN.srt`,
                        generateSrtContent(ep.subtitles, 'bilingual'),
                        'text/plain'
                      )
                    }
                    className="px-2.5 py-1.5 text-xs font-mono text-slate-300 hover:text-white bg-[#0B0F17] border border-slate-700 rounded-lg"
                  >
                    .SRT
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
