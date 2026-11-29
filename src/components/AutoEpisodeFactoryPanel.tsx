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
  const [storySynopsis, setStorySynopsis] = useState<string>(
    project.recutSummaryMy
  );
  const [isRunningAllInOne, setIsRunningAllInOne] = useState<boolean>(false);
  const [renderingKey, setRenderingKey] = useState<string | null>(null);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(0);
  const [showAllPages, setShowAllPages] = useState<boolean>(false);
  const [editingPartNumber, setEditingPartNumber] = useState<number | null>(
    null
  );

  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const customVideoElRef = useRef<HTMLVideoElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const coverCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  // Per-episode captured frame canvas cache so each episode cover shows a real frame from its own timestamp
  const episodeFrameSnapshotsRef = useRef<Record<number, HTMLCanvasElement>>(
    {}
  );
  const cancelRenderRef = useRef<boolean>(false);

  const autoCalculatedParts = calculateAutoPartCount(
    effectiveVideoDuration,
    partDurationMin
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
    setTotalPartsCount(episodes.length);
    setPartsInputText(String(episodes.length));
    const maxPage = Math.max(
      0,
      Math.ceil(episodes.length / EPISODES_PER_PAGE) - 1
    );
    if (currentPage > maxPage) {
      setCurrentPage(0);
    }
  }, [episodes.length]);

  // Clear cached frame snapshots when a new video file is uploaded
  useEffect(() => {
    episodeFrameSnapshotsRef.current = {};
    setCurrentPage(0);
  }, [customVideoUrl]);

  // Preload cinema scene assets + official brand logo
  useEffect(() => {
    logoImgRef.current = preloadAppLogoImage(() => {
      drawAllVisibleEpisodeCovers();
    });

    Object.entries(SCENE_IMAGES).forEach(([key, url]) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      img.onload = () => {
        loadedImagesRef.current[key] = img;
        drawAllVisibleEpisodeCovers();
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

        const start = ep.sourceStartSec ?? (ep.partNumber - 1) * partDurationMin * 60;
        const end = ep.sourceEndSec ?? ep.partNumber * partDurationMin * 60;
        // Pick a representative timestamp 25% into this episode slice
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

  // Change cut duration per episode (e.g., 1m, 2m, 3m, 5m, 10m) and automatically re-slice when a video is loaded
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
    const targetCount = calculateAutoPartCount(
      effectiveVideoDuration,
      partDurationMin
    );
    handleInstantApplyCustomPartCount(targetCount);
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
      sourceVideoDurationSec: effectiveVideoDuration,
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

  // 1-Click Auto-Cut All Parts (calculates true count for 1hr+ movies & stays on this tab!)
  const handleRunAllInOneAutoCutPipeline = async () => {
    const parsedInput = Math.floor(
      Number(partsInputText) || totalPartsCount || 4
    );
    // If a real 1hr+ video is loaded and the input box still says 4, automatically use the true calculated count!
    const desiredCount =
      effectiveVideoDuration > 0 &&
      parsedInput <= 4 &&
      autoCalculatedParts > 4
        ? autoCalculatedParts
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
      sourceVideoDurationSec: effectiveVideoDuration,
      overridePartCount: desiredCount,
      aiRawOverrides: rawList,
    });

    onUpdateProjectEpisodesAndLoadPart(
      builtEpisodes,
      builtEpisodes[0],
      undefined,
      false
    );
    setStatusMessage(
      `All-in-One Auto-Cut Complete: "${activeTitle}" ${
        effectiveVideoDuration > 0
          ? `[စုစုပေါင်းကြာချိန် ${formatDurationHumanMy(effectiveVideoDuration)}] `
          : ''
      }ကို တစ်ပိုင်းလျှင် ${toMyanmarNumber(partDurationMin)} မိနစ်စီဖြင့် စုစုပေါင်း (${toMyanmarNumber(builtEpisodes.length)}) ပိုင်း [အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(builtEpisodes.length)}) အထိ] Logo Watermark, MY+EN စာတန်းထိုး, Copyright Shield နှင့် Auto Video Cover များပါ တစ်ခါတည်း ထုတ်ပေးပြီးပါပြီ!`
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

  // Real Seek-Verified Episode Video Renderer for any Episode Part in TikTok 9:16 OR YouTube 16:9
  const handleRenderEpisodeVideo = async (
    ep: EpisodePart,
    format: 'tiktok' | 'youtube'
  ) => {
    const key = `${ep.partNumber}_${format}`;
    setRenderingKey(key);
    setRenderProgress(0);
    cancelRenderRef.current = false;

    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = format === 'tiktok' ? 1080 : 1920;
      offscreen.height = format === 'tiktok' ? 1920 : 1080;
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');

      const activeLut =
        COLOR_LUTS.find((l) => l.id === project.colorLut) || COLOR_LUTS[0];
      const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;

      const stream = offscreen.captureStream(24);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 14_000_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start(100);

      const vid = customVideoElRef.current;
      const hasUploadedVid =
        Boolean(customVideoUrl) &&
        vid &&
        vid.readyState >= 1 &&
        vid.videoWidth > 0;
      const vidTotalDur =
        hasUploadedVid && vid.duration && Number.isFinite(vid.duration)
          ? vid.duration
          : effectiveVideoDuration || 180;

      // Exact start & end seconds for this episode part inside the uploaded 1hr+ movie
      const sliceStart =
        typeof ep.sourceStartSec === 'number'
          ? ep.sourceStartSec
          : (ep.partNumber - 1) * partDurationMin * 60;
      const sliceEnd =
        typeof ep.sourceEndSec === 'number'
          ? Math.min(ep.sourceEndSec, vidTotalDur)
          : Math.min(ep.partNumber * partDurationMin * 60, vidTotalDur);
      const sliceDur = Math.max(12, sliceEnd - sliceStart);

      const epTimelineDur =
        ep.scenes.length > 0
          ? Math.max(...ep.scenes.map((s) => s.endSec), 12)
          : sliceDur;

      const totalSteps = 60;

      for (let step = 0; step <= totalSteps; step++) {
        if (cancelRenderRef.current) break;

        const ratio = step / totalSteps;
        const simTime = ratio * epTimelineDur;
        const w = offscreen.width;
        const h = offscreen.height;

        if (hasUploadedVid && vid) {
          const targetVidTime = Math.min(
            sliceStart + ratio * sliceDur,
            Math.max(0, vidTotalDur - 0.08)
          );
          await seekVideoElementTo(vid, targetVidTime, 400);
        }

        const activeScene =
          ep.scenes.find(
            (s) => simTime >= s.startSec && simTime <= s.endSec
          ) || ep.scenes[0];
        const activeCue =
          ep.subtitles.find(
            (c) => simTime >= c.startSec && simTime <= c.endSec
          ) ||
          ep.subtitles[
            Math.min(
              Math.floor(ratio * ep.subtitles.length),
              Math.max(0, ep.subtitles.length - 1)
            )
          ];

        ctx.clearRect(0, 0, w, h);
        ctx.filter = `contrast(${activeLut.contrast + 0.05}) saturate(${activeLut.saturation}) hue-rotate(${activeLut.hueRotate + 6}deg)`;

        ctx.save();
        if (shield.horizontalMirror || activeScene?.mirrorFlip) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }

        if (hasUploadedVid && vid && vid.videoWidth > 0) {
          const vidRatio = vid.videoWidth / Math.max(vid.videoHeight, 1);
          const targetRatio = w / h;
          let baseW = w;
          let baseH = h;
          if (vidRatio > targetRatio) {
            baseW = h * vidRatio;
          } else {
            baseH = w / vidRatio;
          }
          const scale = 1.07 + ratio * 0.04;
          const dw = baseW * scale;
          const dh = baseH * scale;
          ctx.drawImage(vid, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else {
          const img = loadedImagesRef.current[activeScene?.visualKey || ep.visualKey];
          if (img && img.complete && img.naturalWidth > 0) {
            const imgRatio = img.naturalWidth / img.naturalHeight;
            const targetRatio = w / h;
            let baseW = w;
            let baseH = h;
            if (imgRatio > targetRatio) {
              baseW = h * imgRatio;
            } else {
              baseH = w / imgRatio;
            }
            const scale = 1.08 + ratio * 0.08;
            const dw = baseW * scale;
            const dh = baseH * scale;
            ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
          } else {
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(0, 0, w, h);
          }
        }
        ctx.restore();
        ctx.filter = 'none';

        // 1. Official Brand Logo Watermark in Top-Right
        drawCineCutLogoWatermark(
          ctx,
          w,
          logoImgRef.current,
          shield.channelWatermark || 'CineCut'
        );

        // 2. Top-Left Clean Episode Part Badge ("အပိုင်း (၁)")
        ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
        ctx.beginPath();
        ctx.roundRect(28, 28, 195, 50, 10);
        ctx.fill();
        ctx.font = '700 23px "Padauk", "Outfit", sans-serif';
        ctx.fillStyle = '#0B0F17';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ep.partLabelMy, 28 + 97.5, 28 + 25);

        // 3. Auto Opening Intro Slate during first 15% of clip
        if (ratio <= 0.15) {
          const bw = w * 0.84;
          const bh = format === 'tiktok' ? 215 : 178;
          const bx = (w - bw) / 2;
          const by = h * 0.24;

          ctx.fillStyle = 'rgba(11, 15, 23, 0.88)';
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 14);
          ctx.fill();

          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 3.5;
          ctx.stroke();

          ctx.font = '700 42px "Padauk", "Outfit", sans-serif';
          ctx.fillStyle = '#FBBF24';
          ctx.fillText(
            `${ep.partLabelMy} — ${ep.episodeTitleMy}`,
            w / 2,
            by + bh * 0.4,
            bw * 0.9
          );

          ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(
            `${cleanMovieTitle} (${ep.sourceTimeRange})`,
            w / 2,
            by + bh * 0.76,
            bw * 0.9
          );
        }

        // 4. Bottom Contrast Scrim & Bilingual Subtitles (Myanmar + English)
        const scrim = ctx.createLinearGradient(0, h * 0.62, 0, h);
        scrim.addColorStop(0, 'rgba(0,0,0,0)');
        scrim.addColorStop(1, 'rgba(0,0,0,0.88)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, h * 0.62, w, h * 0.38);

        if (activeCue) {
          const baseY = h * 0.85;
          const mySize = format === 'tiktok' ? 44 : 42;
          const enSize = format === 'tiktok' ? 32 : 30;

          ctx.font = `700 ${mySize}px "Padauk", sans-serif`;
          ctx.lineWidth = 6;
          ctx.strokeStyle = 'rgba(0,0,0,0.95)';
          ctx.strokeText(
            activeCue.textMy,
            w / 2,
            baseY - enSize * 0.9,
            w * 0.9
          );
          ctx.fillStyle = '#FBBF24';
          ctx.fillText(activeCue.textMy, w / 2, baseY - enSize * 0.9, w * 0.9);

          ctx.font = `600 ${enSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.lineWidth = 5;
          ctx.strokeText(
            activeCue.textEn,
            w / 2,
            baseY + mySize * 0.7,
            w * 0.9
          );
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(activeCue.textEn, w / 2, baseY + mySize * 0.7, w * 0.9);
        }

        setRenderProgress(Math.round(ratio * 100));
        await new Promise((r) => setTimeout(r, 40));
      }

      recorder.stop();
      const videoBlob = await donePromise;
      triggerFileDownload(
        `Part_${ep.partNumber}_${format === 'tiktok' ? 'TikTok_9x16' : 'YouTube_16x9'}.webm`,
        videoBlob,
        'video/webm'
      );
    } catch (err) {
      console.error('Episode export error:', err);
    } finally {
      setRenderingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden Video Decoder for Custom Uploaded Video */}
      {customVideoUrl && (
        <video
          ref={customVideoElRef}
          src={customVideoUrl}
          className="hidden"
          preload="auto"
          playsInline
          muted
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.duration && Number.isFinite(v.duration) && v.duration > 0) {
              onDetectedVideoDuration?.(v.duration);
            }
          }}
          onDurationChange={(e) => {
            const v = e.currentTarget;
            if (v.duration && Number.isFinite(v.duration) && v.duration > 0) {
              onDetectedVideoDuration?.(v.duration);
            }
          }}
          onLoadedData={() => {
            drawAllVisibleEpisodeCovers();
          }}
        />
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
                Video အရှည်အတိုင်း ၃ မိနစ်စီ အပိုင်းအားလုံး အလိုအလျောက်
                တွက်ချက်ဖြတ်တောက်ပေးသည်
              </span>
            </div>
            <h2 className="text-xl font-bold text-white font-display tracking-tight">
              ၁ နာရီ၊ ၂ နာရီကျော် ရုပ်ရှင်ကားကြီးများကို ၃ မိနစ်စီ (သို့မဟုတ်
              စိတ်ကြိုက်မိနစ်) အပိုင်းအားလုံး အလိုအလျောက် ဖြတ်တောက်သည့်စနစ်
            </h2>
            <p className="text-xs text-slate-300 font-myanmar leading-relaxed">
              ရုပ်ရှင် Video ဖိုင်ထည့်လိုက်သည်နှင့် Video ၏ စုစုပေါင်းကြာချိန်
              (ဥပမာ ၁ နာရီ = မိနစ် ၆၀ ဆိုလျှင် ၃ မိနစ်စီ{' '}
              <strong>အပိုင်း ၂၀ ပိုင်း</strong>၊ ၁ နာရီခွဲ ဆိုလျှင်{' '}
              <strong>အပိုင်း ၃၀ ပိုင်း</strong>) ကို အလိုအလျောက် တွက်ချက်၍{' '}
              <strong>အပိုင်း (၁) မှ အဆုံးအထိ</strong> တစ်ခါတည်း ပိုင်းဖြတ်ပေးပါသည်။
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

            {effectiveVideoDuration > 0 && (
              <button
                type="button"
                onClick={handleAutoSliceByVideoDuration}
                className="inline-flex items-center gap-1.5 px-4 py-3.5 text-xs font-bold bg-sky-500 text-slate-950 rounded-xl hover:bg-sky-400 transition-colors shadow-lg whitespace-nowrap shrink-0 font-myanmar"
              >
                <Clock className="w-4 h-4" />
                Video အရှည်အတိုင်း ({toMyanmarNumber(autoCalculatedParts)}) ပိုင်း
                Auto ဖြတ်မည်
              </button>
            )}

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
                    effectiveVideoDuration > 0 &&
                    totalPartsCount <= 4 &&
                    autoCalculatedParts > 4
                      ? autoCalculatedParts
                      : totalPartsCount
                  }) Parts`}
            </button>
          </div>
        </div>

        {/* Dedicated Video File Dropzone / Live Duration & Auto-Part Math Breakdown */}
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
                    {effectiveVideoDuration > 0 ? (
                      <>
                        <span className="px-2.5 py-0.5 text-xs font-mono font-bold bg-slate-900 border border-amber-500/50 text-amber-300 rounded">
                          စုစုပေါင်းကြာချိန်:{' '}
                          {formatDurationHumanMy(effectiveVideoDuration)}
                        </span>
                        <span className="px-2.5 py-0.5 text-xs font-myanmar font-bold bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded">
                          {toMyanmarNumber(partDurationMin)} မိနစ်စီ × စုစုပေါင်း (
                          {toMyanmarNumber(episodes.length)}) ပိုင်း ဖြတ်ထားပြီး
                        </span>
                      </>
                    ) : (
                      <span className="px-2 py-0.5 text-xs font-myanmar bg-amber-500/20 text-amber-300 rounded">
                        Video အရှည်ကို ဖတ်ရှုနေပါသည်...
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 font-myanmar">
                    အောက်တွင် <strong>အပိုင်း (၁)</strong> မှ{' '}
                    <strong>
                      အပိုင်း ({toMyanmarNumber(episodes.length)})
                    </strong>{' '}
                    အထိ တစ်ပိုင်းချင်းစီအတွက် Preview ကြည့်ရှုခြင်း၊ စာတန်းထိုးပြင်ခြင်း၊
                    TikTok (9:16) / YouTube (16:9) Video နှင့် Cover ပုံများ
                    Download ထုတ်ယူခြင်း ပြုလုပ်နိုင်ပါပြီ။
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
                    ၃ မိနစ်စီ အပိုင်းအားလုံး အလိုအလျောက် တွက်ချက်ဖြတ်တောက်ပေးပါမည်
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

        {/* Pipeline Configuration Strip — Movie Title, Cut Duration per Part (auto-recalculates parts!) & Custom Part Count */}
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

          {/* Cut Duration per Part (Custom Minutes) — Changing this automatically recalculates part count for 1hr+ videos */}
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

              {[10, 20, 25, 30, 40, 50].map((presetCount) => (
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

      {renderingKey && (
        <div className="bg-[#131B2E] border border-amber-500/60 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-amber-300 font-semibold font-myanmar">
              ရွေးချယ်ထားသော အပိုင်း၏ Video ဖိုင်ကို Logo Watermark, Intro Slate
              နှင့် မြန်မာ+English စာတန်းထိုးများဖြင့် ထုတ်လုပ်နေပါသည်...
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
                className="px-2.5 py-1 text-xs font-semibold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400"
              >
                ရသလောက် ချက်ချင်း သိမ်းဆည်းမည် (Save Now)
              </button>
            </div>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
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
          const isLoadedInMonitor =
            project.activePartNumber === ep.partNumber;
          const isEditingThisPart = editingPartNumber === ep.partNumber;

          return (
            <div
              key={ep.partNumber}
              className={`bg-[#111726] border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                isLoadedInMonitor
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
                  <div className="rounded-lg overflow-hidden border border-slate-800 aspect-video bg-black">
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
                  <div className="rounded-lg overflow-hidden border border-slate-800 aspect-[9/16] max-h-[195px] mx-auto bg-black">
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
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      onUpdateProjectEpisodesAndLoadPart(
                        episodes,
                        ep,
                        '9:16',
                        true
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Preview TikTok (9:16)
                  </button>

                  <button
                    onClick={() =>
                      onUpdateProjectEpisodesAndLoadPart(
                        episodes,
                        ep,
                        '16:9',
                        true
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/40 rounded-lg hover:bg-sky-500/25 transition-colors whitespace-nowrap"
                  >
                    <Film className="w-3 h-3" />
                    Preview YouTube (16:9)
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
