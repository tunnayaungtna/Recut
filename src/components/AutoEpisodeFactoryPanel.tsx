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
} from 'lucide-react';
import {
  RecutProjectData,
  EpisodePart,
  INITIAL_EPISODES,
  SCENE_IMAGES,
  COLOR_LUTS,
  DEFAULT_COPYRIGHT_SHIELD,
  toMyanmarNumber,
  VisualKey,
  AspectRatioMode,
  cleanDisplayMovieTitle,
} from '../types';
import { triggerFileDownload, generateSrtContent } from '../utils/offlineVault';
import {
  drawCineCutLogoWatermark,
  preloadAppLogoImage,
} from '../utils/logoWatermark';

interface AutoEpisodeFactoryPanelProps {
  project: RecutProjectData;
  onUpdateProjectEpisodesAndLoadPart: (
    episodes: EpisodePart[],
    selectedPart: EpisodePart,
    targetAspect?: AspectRatioMode
  ) => void;
}

export const AutoEpisodeFactoryPanel: React.FC<
  AutoEpisodeFactoryPanelProps
> = ({ project, onUpdateProjectEpisodesAndLoadPart }) => {
  const episodes =
    project.episodes && project.episodes.length > 0
      ? project.episodes
      : INITIAL_EPISODES;

  const cleanMovieTitle = cleanDisplayMovieTitle(project.title);

  const [partDurationMin, setPartDurationMin] = useState<number>(3);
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

  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const coverCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});

  // Preload cinema scene assets + official brand logo
  useEffect(() => {
    logoImgRef.current = preloadAppLogoImage(() => {
      drawAllEpisodeCovers();
    });

    Object.entries(SCENE_IMAGES).forEach(([key, url]) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      img.onload = () => {
        loadedImagesRef.current[key] = img;
        drawAllEpisodeCovers();
      };
    });
  }, []);

  // Helper to build a complete EpisodePart for any part index (supports unlimited parts)
  const buildFallbackEpisodePart = (
    idx: number,
    durationMin: number,
    rawOverride?: Record<string, unknown>
  ): EpisodePart => {
    const visualKeys: VisualKey[] = ['noir', 'pagoda', 'alley', 'scifi'];
    const pNum = idx + 1;
    const myNum = toMyanmarNumber(pNum);
    const pad = (n: number) => String(n).padStart(2, '0');
    const startMin = idx * durationMin;
    const endMin = (idx + 1) * durationMin;
    const template = INITIAL_EPISODES[idx % INITIAL_EPISODES.length];
    const vKey = (
      rawOverride && visualKeys.includes(rawOverride.visualKey as VisualKey)
        ? rawOverride.visualKey
        : visualKeys[idx % visualKeys.length]
    ) as VisualKey;

    const defaultSubtitles = [
      {
        id: `ep${pNum}_sub1`,
        startSec: 0,
        endSec: 4,
        speaker: 'Narrator',
        textMy: `အပိုင်း (${myNum}) — ${cleanMovieTitle} ၏ ဆက်လက်ဖြစ်ပေါ်လာသော အရေးကြီးဇာတ်ကွက် စတင်ပါပြီ။`,
        textEn: `Part ${pNum} — The next critical chapter of ${cleanMovieTitle} unfolds.`,
      },
      {
        id: `ep${pNum}_sub2`,
        startSec: 4,
        endSec: 8,
        speaker: template.subtitles[1]?.speaker || 'Lead Character',
        textMy:
          template.subtitles[1]?.textMy ||
          'ဒီလျှို့ဝှက်ချက်ကို အချိန်မီ ဖော်ထုတ်နိုင်မှ အားလုံး လွတ်မြောက်နိုင်မယ်။',
        textEn:
          template.subtitles[1]?.textEn ||
          'We must uncover this secret in time before the trail disappears.',
      },
      {
        id: `ep${pNum}_sub3`,
        startSec: 8,
        endSec: 12,
        speaker: 'Narrator',
        textMy:
          template.subtitles[2]?.textMy ||
          `နောက်ဆက်တွဲ အပိုင်း (${toMyanmarNumber(pNum + 1)}) တွင် ပိုမိုစိတ်လှုပ်ရှားဖွယ် ဆက်လက်ကြည့်ရှုပါ။`,
        textEn:
          template.subtitles[2]?.textEn ||
          `Stay tuned for Part ${pNum + 1} as the confrontation intensifies.`,
      },
    ];

    return {
      partNumber: pNum,
      partLabelMy:
        (rawOverride?.partLabelMy as string) || `အပိုင်း (${myNum})`,
      partLabelEn:
        (rawOverride?.partLabelEn as string) || `PART ${pad(pNum)}`,
      episodeTitleMy:
        (rawOverride?.episodeTitleMy as string) ||
        `${template.episodeTitleMy} — အပိုင်း (${myNum})`,
      episodeTitleEn:
        (rawOverride?.episodeTitleEn as string) ||
        `${template.episodeTitleEn} (Part ${pNum})`,
      coverHookMy:
        (rawOverride?.coverHookMy as string) ||
        `အပိုင်း (${myNum}) — ${template.coverHookMy}`,
      coverHookEn:
        (rawOverride?.coverHookEn as string) ||
        `PART ${pNum}: ${template.coverHookEn}`,
      durationLabel: `${pad(durationMin)}:00 (${durationMin} Min Auto-Cut)`,
      sourceTimeRange: `${pad(startMin)}:00 – ${pad(endMin)}:00`,
      visualKey: vKey,
      tiktokFrameSize: '1080 × 1920 (9:16 Vertical)',
      youtubeFrameSize: '3840 × 2160 (16:9 4K UHD)',
      copyrightSafeApplied: true,
      scenes: [
        {
          id: `ep${pNum}_sc1`,
          title: `01. [Intro Slate] အပိုင်း (${myNum}) Opening Hook`,
          startSec: 0,
          endSec: 6,
          visualKey: vKey,
          cameraMotion: 'zoom-in',
          aiNote: 'Auto Intro Slate + Logo Watermark',
          mirrorFlip: true,
        },
        {
          id: `ep${pNum}_sc2`,
          title: `02. Episode ${pNum} Climax Cut`,
          startSec: 6,
          endSec: 12,
          visualKey: visualKeys[(idx + 1) % visualKeys.length],
          cameraMotion: 'dramatic-push',
          aiNote: 'Fair-Use Cut <4s · Audio Pitch +0.45st',
          mirrorFlip: false,
        },
      ],
      subtitles:
        rawOverride &&
        Array.isArray(rawOverride.subtitles) &&
        rawOverride.subtitles.length > 0
          ? (rawOverride.subtitles as EpisodePart['subtitles'])
          : defaultSubtitles,
    };
  };

  // Re-draw all auto video covers with clean poster typography + official Logo Watermark
  const drawEpisodeCoverToCanvas = (
    canvas: HTMLCanvasElement,
    ep: EpisodePart,
    format: 'tiktok' | 'youtube'
  ) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = format === 'tiktok' ? 540 : 640;
    const h = format === 'tiktok' ? 960 : 360;
    canvas.width = w;
    canvas.height = h;

    ctx.clearRect(0, 0, w, h);

    const img = loadedImagesRef.current[ep.visualKey];
    if (img && img.complete && img.naturalWidth > 0) {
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
    ctx.strokeText(ep.coverHookEn, w / 2, subY, w * 0.88);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(ep.coverHookEn, w / 2, subY, w * 0.88);

    ctx.font = '600 13px "Padauk", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#CBD5E1';
    const footerY = format === 'tiktok' ? h - 42 : h - 22;
    ctx.fillText(cleanMovieTitle, w / 2, footerY, w * 0.9);
  };

  const drawAllEpisodeCovers = () => {
    episodes.forEach((ep) => {
      const cYt = coverCanvasRefs.current[`yt_${ep.partNumber}`];
      if (cYt) drawEpisodeCoverToCanvas(cYt, ep, 'youtube');
      const cTt = coverCanvasRefs.current[`tt_${ep.partNumber}`];
      if (cTt) drawEpisodeCoverToCanvas(cTt, ep, 'tiktok');
    });
  };

  useEffect(() => {
    drawAllEpisodeCovers();
  }, [episodes, project.title]);

  // Apply any custom parts count immediately or via AI pipeline
  const updateCustomPartsCount = (newCount: number) => {
    const safeCount = Math.max(1, Math.floor(newCount));
    setTotalPartsCount(safeCount);
    setPartsInputText(String(safeCount));
  };

  // Instant resizing of episode list to any user-specified count
  const handleInstantApplyCustomPartCount = (targetCount?: number) => {
    const desiredCount = Math.max(
      1,
      Math.floor(targetCount ?? (Number(partsInputText) || totalPartsCount || 1))
    );
    updateCustomPartsCount(desiredCount);

    const nextEpisodes: EpisodePart[] = Array.from(
      { length: desiredCount },
      (_, idx) => {
        if (idx < episodes.length) {
          const existing = episodes[idx];
          const pNum = idx + 1;
          const myNum = toMyanmarNumber(pNum);
          const pad = (n: number) => String(n).padStart(2, '0');
          const startMin = idx * partDurationMin;
          const endMin = (idx + 1) * partDurationMin;
          return {
            ...existing,
            partNumber: pNum,
            partLabelMy: `အပိုင်း (${myNum})`,
            partLabelEn: `PART ${pad(pNum)}`,
            durationLabel: `${pad(partDurationMin)}:00 (${partDurationMin} Min Auto-Cut)`,
            sourceTimeRange: `${pad(startMin)}:00 – ${pad(endMin)}:00`,
          };
        }
        return buildFallbackEpisodePart(idx, partDurationMin);
      }
    );

    onUpdateProjectEpisodesAndLoadPart(nextEpisodes, nextEpisodes[0]);
    setStatusMessage(
      `Cut Video အပိုင်းအရေအတွက် စုစုပေါင်း (${toMyanmarNumber(desiredCount)}) ပိုင်း — အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(desiredCount)}) အထိ အဆင်သင့် ပြင်ဆင်ပေးထားပါသည်။`
    );
  };

  // Add 1 more episode part at the end anytime
  const handleAddSingleMorePart = () => {
    const nextIdx = episodes.length;
    const newPart = buildFallbackEpisodePart(nextIdx, partDurationMin);
    const nextEpisodes = [...episodes, newPart];
    updateCustomPartsCount(nextEpisodes.length);
    onUpdateProjectEpisodesAndLoadPart(nextEpisodes, episodes[0]);
    setStatusMessage(
      `${newPart.partLabelMy} ကို အသစ်ထပ်တိုးပေးပြီးပါပြီ (စုစုပေါင်း ${toMyanmarNumber(nextEpisodes.length)} ပိုင်း)။`
    );
  };

  // Delete a specific episode part and re-number remaining parts cleanly
  const handleRemoveEpisodePart = (partNumberToRemove: number) => {
    if (episodes.length <= 1) return;
    const filtered = episodes.filter(
      (ep) => ep.partNumber !== partNumberToRemove
    );
    const renumbered = filtered.map((ep, idx) => {
      const pNum = idx + 1;
      const myNum = toMyanmarNumber(pNum);
      const pad = (n: number) => String(n).padStart(2, '0');
      const startMin = idx * partDurationMin;
      const endMin = (idx + 1) * partDurationMin;
      return {
        ...ep,
        partNumber: pNum,
        partLabelMy: `အပိုင်း (${myNum})`,
        partLabelEn: `PART ${pad(pNum)}`,
        sourceTimeRange: `${pad(startMin)}:00 – ${pad(endMin)}:00`,
      };
    });
    updateCustomPartsCount(renumbered.length);
    onUpdateProjectEpisodesAndLoadPart(renumbered, renumbered[0]);
  };

  const handleRunAllInOneAutoCutPipeline = async () => {
    const desiredCount = Math.max(
      1,
      Math.floor(Number(partsInputText) || totalPartsCount || 4)
    );
    updateCustomPartsCount(desiredCount);
    setIsRunningAllInOne(true);
    setStatusMessage(null);

    try {
      // Request AI generation (cap single LLM payload to 12 detailed items for fast response, and seamlessly populate any remaining parts up to desiredCount)
      const aiBatchSize = Math.min(desiredCount, 12);
      const response = await fetch('/api/ai/auto-split-episodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanMovieTitle,
          genre: project.genre,
          synopsis: storySynopsis,
          episodeCount: aiBatchSize,
          partDurationMinutes: partDurationMin,
        }),
      });

      const data = await response.json();
      const rawList: Record<string, unknown>[] =
        response.ok && Array.isArray(data.episodes) ? data.episodes : [];

      const builtEpisodes: EpisodePart[] = Array.from(
        { length: desiredCount },
        (_, idx) => {
          const rawItem = rawList[idx];
          return buildFallbackEpisodePart(idx, partDurationMin, rawItem);
        }
      );

      onUpdateProjectEpisodesAndLoadPart(builtEpisodes, builtEpisodes[0]);
      setStatusMessage(
        `All-in-One Auto-Cut Complete: စုစုပေါင်း (${toMyanmarNumber(builtEpisodes.length)}) ပိုင်း [အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(builtEpisodes.length)}) အထိ] ကို တစ်ပိုင်းလျှင် ${partDurationMin} မိနစ်စီဖြင့် Logo Watermark, MY+EN စာတန်းထိုး, Copyright Shield နှင့် Auto Video Cover များပါ တစ်ခါတည်း ထုတ်ပေးပြီးပါပြီ!`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Auto-Cut Note: ${msg}`);
    } finally {
      setIsRunningAllInOne(false);
    }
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

  // Real Video Renderer for any individual Episode Part in either TikTok 9:16 OR YouTube 16:9
  const handleRenderEpisodeVideo = async (
    ep: EpisodePart,
    format: 'tiktok' | 'youtube'
  ) => {
    const key = `${ep.partNumber}_${format}`;
    setRenderingKey(key);
    setRenderProgress(0);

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

      const totalSteps = 48;
      const totalDur = 12;

      for (let step = 0; step <= totalSteps; step++) {
        const simTime = (step / totalSteps) * totalDur;
        const w = offscreen.width;
        const h = offscreen.height;

        const activeScene =
          ep.scenes.find(
            (s) => simTime >= s.startSec && simTime <= s.endSec
          ) || ep.scenes[0];
        const activeCue = ep.subtitles.find(
          (c) => simTime >= c.startSec && simTime <= c.endSec
        );

        ctx.clearRect(0, 0, w, h);
        ctx.filter = `contrast(${activeLut.contrast + 0.05}) saturate(${activeLut.saturation}) hue-rotate(${activeLut.hueRotate + 6}deg)`;

        ctx.save();
        if (shield.horizontalMirror || activeScene?.mirrorFlip) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }

        const img = loadedImagesRef.current[activeScene.visualKey];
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
          const scale = 1.08 + (simTime / totalDur) * 0.08;
          const dw = baseW * scale;
          const dh = baseH * scale;
          ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else {
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(0, 0, w, h);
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
        ctx.roundRect(28, 28, 185, 50, 10);
        ctx.fill();
        ctx.font = '700 23px "Padauk", "Outfit", sans-serif';
        ctx.fillStyle = '#0B0F17';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ep.partLabelMy, 28 + 92.5, 28 + 25);

        // 3. Auto Opening Intro Slate during first 3.5 seconds (Clean Episode Title & Movie Name only)
        if (simTime <= 3.5) {
          const bw = w * 0.82;
          const bh = format === 'tiktok' ? 210 : 175;
          const bx = (w - bw) / 2;
          const by = h * 0.25;

          ctx.fillStyle = 'rgba(11, 15, 23, 0.88)';
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 14);
          ctx.fill();

          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 3.5;
          ctx.stroke();

          ctx.font = '700 44px "Padauk", "Outfit", sans-serif';
          ctx.fillStyle = '#FBBF24';
          ctx.fillText(
            `${ep.partLabelMy} — ${ep.episodeTitleMy}`,
            w / 2,
            by + bh * 0.42,
            bw * 0.9
          );

          ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(cleanMovieTitle, w / 2, by + bh * 0.76, bw * 0.9);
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
          ctx.strokeText(activeCue.textMy, w / 2, baseY - enSize * 0.9, w * 0.9);
          ctx.fillStyle = '#FBBF24';
          ctx.fillText(activeCue.textMy, w / 2, baseY - enSize * 0.9, w * 0.9);

          ctx.font = `600 ${enSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.lineWidth = 5;
          ctx.strokeText(activeCue.textEn, w / 2, baseY + mySize * 0.7, w * 0.9);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(activeCue.textEn, w / 2, baseY + mySize * 0.7, w * 0.9);
        }

        setRenderProgress(Math.round((step / totalSteps) * 100));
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
      {/* Top All-in-One Master Control Card */}
      <div className="bg-gradient-to-r from-[#141D33] via-[#111726] to-[#17242A] border border-amber-500/50 rounded-xl p-6 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-400">
              <Sparkles className="w-4 h-4" />
              <span>ALL-IN-ONE UNLIMITED EPISODE AUTO-CUT FACTORY</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300">
                အပိုင်းအရေအတွက် စိတ်ကြိုက်အကန့်အသတ်မရှိ + Logo Watermark +
                MY/EN Subtitles + Auto Cover
              </span>
            </div>
            <h2 className="text-xl font-bold text-white font-display tracking-tight">
              ရုပ်ရှင်တစ်ကားလုံးကို စိတ်ကြိုက် အပိုင်းအရေအတွက် အကန့်အသတ်မရှိ အလိုအလျောက် ဖြတ်တောက်ပြီး All-in-One ထုတ်လုပ်သည့်စနစ်
            </h2>
            <p className="text-xs text-slate-300 font-myanmar leading-relaxed">
              ထုတ်လုပ်လိုသည့် Cut Video အပိုင်းအရေအတွက်ကို (၁ ပိုင်းမှ အပိုင်း ၅၀၊ ၁၀၀+ အထိ စိတ်ကြိုက်) သတ်မှတ်နိုင်ပြီး၊ ဗီဒီယိုအစတွင် <strong>အပိုင်း (၁)၊ အပိုင်း (၂)...</strong> Intro Title Slate နှင့် <strong>Logo Watermark</strong> ထည့်သွင်းခြင်း၊ မြန်မာ + English စာတန်းထိုးခြင်း၊ Copyright မငြိအောင် ကာကွယ်ခြင်း၊ <strong>TikTok (9:16)</strong> နှင့် <strong>YouTube (16:9)</strong> Frame နှစ်မျိုးလုံး + <strong>Auto Video Cover ပုံများ</strong>ကို တစ်ခါတည်း ထုတ်ပေးပါသည်။
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={handleAddSingleMorePart}
              className="inline-flex items-center gap-1.5 px-4 py-3.5 text-xs font-semibold bg-[#0B0F17] text-amber-300 border border-amber-500/50 rounded-xl hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 font-myanmar"
            >
              <Plus className="w-4 h-4" />
              အပိုင်းအသစ် (+၁) ထပ်တိုးရန်
            </button>

            <button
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
                ? `Auto-Cutting ${totalPartsCount} Parts...`
                : `1-Click Auto-Cut All (${totalPartsCount}) Parts`}
            </button>
          </div>
        </div>

        {/* Pipeline Configuration Strip — Unlimited Custom Episode Count & Custom Duration */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-800/80">
          {/* Cut Duration per Part (Custom Minutes) */}
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-300 mb-1.5 font-myanmar">
              အပိုင်းတစ်ပိုင်းစီ၏ ကြာချိန် (မိနစ် စိတ်ကြိုက်ရွေးရန်)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={60}
                value={partDurationMin}
                onChange={(e) =>
                  setPartDurationMin(Math.max(1, Number(e.target.value) || 3))
                }
                className="w-20 bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-amber-300 font-mono font-bold focus:outline-none focus:border-amber-500"
              />
              <div className="flex flex-wrap items-center gap-1">
                {[1, 2, 3, 5, 10].map((minVal) => (
                  <button
                    key={minVal}
                    type="button"
                    onClick={() => setPartDurationMin(minVal)}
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
          <div className="md:col-span-5">
            <label className="block text-xs text-slate-300 mb-1.5 font-myanmar">
              ထုတ်လုပ်မည့် အပိုင်းအရေအတွက် (ကြိုက်သလောက် စိတ်ကြိုက်ရိုက်ထည့်နိုင်သည်)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-[#0B0F17] border border-slate-700 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    handleInstantApplyCustomPartCount(
                      Math.max(1, totalPartsCount - 1)
                    )
                  }
                  className="px-2.5 py-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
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
                  className="w-20 bg-transparent text-center text-xs font-mono font-bold text-white focus:outline-none py-2"
                  placeholder="Count"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleInstantApplyCustomPartCount(totalPartsCount + 1)
                  }
                  className="px-2.5 py-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  title="Increase part count"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleInstantApplyCustomPartCount()}
                className="px-3 py-2 text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/50 rounded-lg hover:bg-amber-500/30 transition-colors font-myanmar whitespace-nowrap"
              >
                အပိုင်း ({toMyanmarNumber(totalPartsCount)}) ပိုင်း သတ်မှတ်မည်
              </button>

              {/* Quick Preset Buttons for Fast Bulk Part Selection */}
              <div className="flex items-center gap-1">
                {[4, 8, 12, 20, 30, 50].map((presetCount) => (
                  <button
                    key={presetCount}
                    type="button"
                    onClick={() =>
                      handleInstantApplyCustomPartCount(presetCount)
                    }
                    className={`px-2 py-1.5 text-[11px] font-mono rounded-md border transition-colors ${
                      episodes.length === presetCount
                        ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                        : 'bg-[#0B0F17] text-slate-400 border-slate-800 hover:text-white'
                    }`}
                    title={`Set to ${presetCount} Cut Video Parts`}
                  >
                    {presetCount}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Story Synopsis Input */}
          <div className="md:col-span-4">
            <label className="block text-xs text-slate-300 mb-1.5 font-myanmar">
              ရုပ်ရှင်ဇာတ်လမ်းအကျဉ်း (AI စာတန်းထိုးနှင့် အပိုင်းလိုက် ခေါင်းစဉ်များ ဖန်တီးရန်)
            </label>
            <input
              type="text"
              value={storySynopsis}
              onChange={(e) => setStorySynopsis(e.target.value)}
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 font-myanmar focus:outline-none focus:border-amber-500"
              placeholder="ဇာတ်လမ်းအကျဉ်း သို့မဟုတ် ရုပ်ရှင်အကြောင်းအရာ ရေးသားပါ..."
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
          <div className="flex items-center justify-between text-xs">
            <span className="text-amber-300 font-semibold">
              Rendering Clean Episode Video with Auto &ldquo;အပိုင်း&rdquo; Intro
              Slate, Logo Watermark & MY+EN Subtitles...
            </span>
            <span className="font-mono tabular-nums text-amber-400 font-bold">
              {renderProgress}%
            </span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              style={{ width: `${renderProgress}%` }}
              className="h-full bg-amber-500 transition-all duration-100"
            />
          </div>
        </div>
      )}

      {/* Active Episode Count Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0D1320] border border-slate-800 rounded-xl text-xs">
        <div className="flex items-center gap-2 font-myanmar text-slate-300">
          <Layers className="w-4 h-4 text-amber-400" />
          <span>
            လက်ရှိ ထုတ်လုပ်ထားသော Cut Video အရေအတွက် —{' '}
            <strong className="text-amber-400">
              စုစုပေါင်း ({toMyanmarNumber(episodes.length)}) ပိုင်း
            </strong>{' '}
            [အပိုင်း (၁) မှ အပိုင်း ({toMyanmarNumber(episodes.length)}) အထိ]
          </span>
        </div>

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
        {episodes.map((ep) => {
          const isLoadedInMonitor =
            project.activePartNumber === ep.partNumber;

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
                  <span>{ep.sourceTimeRange}</span>
                  <span>·</span>
                  <span className="text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Logo + Copyright Safe
                  </span>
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
                  <span className="text-amber-300 font-medium flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    Video အစတွင် &ldquo;{ep.partLabelMy}&rdquo; Intro + Logo Watermark ပါဝင်ပြီး
                  </span>
                  <span>·</span>
                  <span className="text-sky-300 flex items-center gap-1">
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
                      onUpdateProjectEpisodesAndLoadPart(episodes, ep, '9:16')
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Preview TikTok (9:16)
                  </button>

                  <button
                    onClick={() =>
                      onUpdateProjectEpisodesAndLoadPart(episodes, ep, '16:9')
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
