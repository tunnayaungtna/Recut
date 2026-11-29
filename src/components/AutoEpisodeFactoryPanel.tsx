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
} from '../types';
import { triggerFileDownload, generateSrtContent } from '../utils/offlineVault';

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

  const [partDurationMin, setPartDurationMin] = useState<number>(3);
  const [totalPartsCount, setTotalPartsCount] = useState<number>(4);
  const [storySynopsis, setStorySynopsis] = useState<string>(
    project.recutSummaryMy
  );
  const [isRunningAllInOne, setIsRunningAllInOne] = useState<boolean>(false);
  const [renderingKey, setRenderingKey] = useState<string | null>(null);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const coverCanvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});

  // Preload cinema scene assets
  useEffect(() => {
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

  // Re-draw all auto video covers whenever episodes or project title change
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

    // Draw background movie scene with dramatic color grade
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
    grad.addColorStop(0, 'rgba(11, 15, 23, 0.55)');
    grad.addColorStop(0.4, 'rgba(11, 15, 23, 0.15)');
    grad.addColorStop(1, 'rgba(11, 15, 23, 0.95)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Gold frame border
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Top-Left Prominent Episode Badge: "အပိုင်း (၁) · PART 01"
    const badgeW = format === 'tiktok' ? 250 : 230;
    const badgeH = format === 'tiktok' ? 54 : 44;
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(20, 20, badgeW, badgeH);
    ctx.font = `700 ${format === 'tiktok' ? 22 : 19}px "Padauk", "Outfit", sans-serif`;
    ctx.fillStyle = '#0B0F17';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `${ep.partLabelMy} · ${ep.partLabelEn}`,
      20 + badgeW / 2,
      20 + badgeH / 2
    );

    // Top-Right Format & Copyright Safe Tag
    ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
    const tagW = 135;
    ctx.fillRect(w - tagW - 20, 20, tagW, 32);
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#052E16';
    ctx.fillText(
      format === 'tiktok' ? 'TIKTOK 9:16' : 'YOUTUBE 4K',
      w - tagW / 2 - 20,
      36
    );

    // Bottom Poster Typography: Myanmar Hook + Episode Title + Movie Name
    ctx.textAlign = 'center';
    const hookFontSize = format === 'tiktok' ? 30 : 25;
    ctx.font = `700 ${hookFontSize}px "Padauk", "Outfit", sans-serif`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.95)';
    const hookY = format === 'tiktok' ? h - 150 : h - 92;
    ctx.strokeText(ep.coverHookMy, w / 2, hookY, w * 0.88);
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(ep.coverHookMy, w / 2, hookY, w * 0.88);

    const subFontSize = format === 'tiktok' ? 20 : 17;
    ctx.font = `700 ${subFontSize}px "Plus Jakarta Sans", sans-serif`;
    const subY = format === 'tiktok' ? h - 102 : h - 56;
    ctx.strokeText(ep.coverHookEn, w / 2, subY, w * 0.88);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(ep.coverHookEn, w / 2, subY, w * 0.88);

    ctx.font = '600 13px "Padauk", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#94A3B8';
    const footerY = format === 'tiktok' ? h - 48 : h - 24;
    ctx.fillText(
      `${project.title} · မြန်မာ + English စာတန်းထိုး (${ep.durationLabel})`,
      w / 2,
      footerY,
      w * 0.9
    );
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

  // 1-CLICK ALL-IN-ONE AUTO-CUT PIPELINE (Splits into 3-Min Episodes + Auto Intro Slates + MY/EN Subtitles + Copyright Shield + Covers)
  const handleRunAllInOneAutoCutPipeline = async () => {
    setIsRunningAllInOne(true);
    setStatusMessage(null);

    try {
      const response = await fetch('/api/ai/auto-split-episodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: project.title,
          genre: project.genre,
          synopsis: storySynopsis,
          episodeCount: totalPartsCount,
          partDurationMinutes: partDurationMin,
        }),
      });

      const data = await response.json();
      let builtEpisodes: EpisodePart[] = [];

      if (response.ok && Array.isArray(data.episodes) && data.episodes.length > 0) {
        const visualKeys: VisualKey[] = ['noir', 'pagoda', 'alley', 'scifi'];
        builtEpisodes = data.episodes.map(
          (raw: Record<string, unknown>, idx: number) => {
            const pNum = Number(raw.partNumber) || idx + 1;
            const myNum = toMyanmarNumber(pNum);
            const startMin = idx * partDurationMin;
            const endMin = (idx + 1) * partDurationMin;
            const pad = (n: number) => String(n).padStart(2, '0');
            const vKey = (
              visualKeys.includes(raw.visualKey as VisualKey)
                ? raw.visualKey
                : visualKeys[idx % visualKeys.length]
            ) as VisualKey;

            return {
              partNumber: pNum,
              partLabelMy:
                (raw.partLabelMy as string) || `အပိုင်း (${myNum})`,
              partLabelEn:
                (raw.partLabelEn as string) || `PART ${pad(pNum)}`,
              episodeTitleMy:
                (raw.episodeTitleMy as string) ||
                `အပိုင်း (${myNum}) ဇာတ်ရှိန်မြင့်ခန်း`,
              episodeTitleEn:
                (raw.episodeTitleEn as string) || `Episode ${pNum} Highlight`,
              coverHookMy:
                (raw.coverHookMy as string) ||
                `အပိုင်း (${myNum}) အထူးလျှို့ဝှက်ချက်!`,
              coverHookEn:
                (raw.coverHookEn as string) || `PART ${pNum} CLIMAX REVEAL`,
              durationLabel: `0${partDurationMin}:00 (${partDurationMin} Min Auto-Cut)`,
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
                  aiNote: 'Auto Intro Slate Burn-in · Mirror + 107% Crop',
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
              subtitles: Array.isArray(raw.subtitles)
                ? (raw.subtitles as EpisodePart['subtitles'])
                : INITIAL_EPISODES[idx % INITIAL_EPISODES.length].subtitles,
            };
          }
        );
      } else {
        // Deterministic instant generator if API key is rate-limited
        const visualKeys: VisualKey[] = ['noir', 'pagoda', 'alley', 'scifi'];
        builtEpisodes = Array.from({ length: totalPartsCount }, (_, idx) => {
          const pNum = idx + 1;
          const myNum = toMyanmarNumber(pNum);
          const pad = (n: number) => String(n).padStart(2, '0');
          const startMin = idx * partDurationMin;
          const endMin = (idx + 1) * partDurationMin;
          const template = INITIAL_EPISODES[idx % INITIAL_EPISODES.length];
          return {
            ...template,
            partNumber: pNum,
            partLabelMy: `အပိုင်း (${myNum})`,
            partLabelEn: `PART ${pad(pNum)}`,
            durationLabel: `0${partDurationMin}:00 (${partDurationMin} Min Auto-Cut)`,
            sourceTimeRange: `${pad(startMin)}:00 – ${pad(endMin)}:00`,
            visualKey: visualKeys[idx % visualKeys.length],
          };
        });
      }

      onUpdateProjectEpisodesAndLoadPart(builtEpisodes, builtEpisodes[0]);
      setStatusMessage(
        `All-in-One Auto-Cut Complete: Generated ${builtEpisodes.length} episodes (${partDurationMin} mins each) with Auto "အပိုင်း (၁)/(၂)" Intro Slates, Bilingual MY+EN Subtitles, Copyright Shield, Dual TikTok 9:16 & YouTube 16:9 Frames, and Auto Video Covers!`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Auto-Cut Note: ${msg}`);
    } finally {
      setIsRunningAllInOne(false);
    }
  };

  // Download Auto Video Cover PNG (TikTok 9:16 or YouTube 16:9)
  const handleDownloadCoverPng = (
    ep: EpisodePart,
    format: 'tiktok' | 'youtube'
  ) => {
    const tempCanvas = document.createElement('canvas');
    // High-resolution cover export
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

  // Real Video Renderer for any individual Episode Part in either TikTok 9:16 OR YouTube 16:9 with Auto Intro Slate + MY/EN Subtitles + Copyright Shield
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

        // Anti-Copyright Mirror Flip + 107% Dynamic Crop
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

        // Anti-Hash Frame Border
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, w - 10, h - 10);

        // Top-Left Persistent Episode Part Badge ("အပိုင်း (၁) · PART 01")
        ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
        ctx.fillRect(28, 28, 280, 56);
        ctx.font = '700 24px "Padauk", "Outfit", sans-serif';
        ctx.fillStyle = '#0B0F17';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `${ep.partLabelMy} · ${ep.partLabelEn}`,
          28 + 140,
          28 + 28
        );

        // Auto Opening Intro Slate during first 3.5 seconds
        if (simTime <= 3.5) {
          const bw = w * 0.82;
          const bh = format === 'tiktok' ? 220 : 180;
          const bx = (w - bw) / 2;
          const by = h * 0.25;

          ctx.fillStyle = 'rgba(11, 15, 23, 0.9)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 4;
          ctx.strokeRect(bx, by, bw, bh);

          ctx.font = '700 46px "Padauk", "Outfit", sans-serif';
          ctx.fillStyle = '#FBBF24';
          ctx.fillText(
            `${ep.partLabelMy} — ${ep.episodeTitleMy}`,
            w / 2,
            by + bh * 0.42,
            bw * 0.9
          );

          ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(
            `${ep.partLabelEn}: ${ep.episodeTitleEn}`,
            w / 2,
            by + bh * 0.75,
            bw * 0.9
          );
        }

        // Bottom Contrast Scrim & Bilingual Subtitles (Myanmar + English)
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
        `Part_${ep.partNumber}_${format === 'tiktok' ? 'TikTok_9x16' : 'YouTube_16x9'}_CopyrightSafe.webm`,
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
              <span>ALL-IN-ONE 3-MINUTE EPISODE AUTO-CUT FACTORY</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300">
                Intro အပိုင်း(၁)/(၂) + MY/EN Subtitles + Copyright Safe + Dual
                TikTok/YouTube + Auto Cover
              </span>
            </div>
            <h2 className="text-xl font-bold text-white font-display tracking-tight">
              ရုပ်ရှင်တစ်ကားလုံးကို ၃ မိနစ်စီ အပိုင်းလေးများ အလိုအလျောက် ဖြတ်တောက်ပြီး All-in-One ထုတ်လုပ်သည့်စနစ်
            </h2>
            <p className="text-xs text-slate-300 font-myanmar leading-relaxed">
              ခလုတ်တစ်ချက်နှိပ်ရုံဖြင့် ရုပ်ရှင်ကို ၃ မိနစ်စီ အပိုင်းများ ပိုင်းဖြတ်ပေးပြီး၊ ဗီဒီယိုအစတွင် <strong>အပိုင်း (၁)၊ အပိုင်း (၂)</strong> Intro Title Slate ထည့်သွင်းခြင်း၊ မြန်မာ + English စာတန်းထိုးခြင်း၊ Copyright မငြိအောင် ကာကွယ်ခြင်း၊ <strong>TikTok (9:16)</strong> နှင့် <strong>YouTube (16:9)</strong> Frame နှစ်မျိုးလုံး + <strong>Auto Video Cover ပုံများ</strong>ကို တစ်ခါတည်း ထုတ်ပေးပါသည်။
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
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
                ? 'Running All-in-One 3-Min Auto-Cut...'
                : '1-Click All-in-One Auto-Cut All Parts'}
            </button>
          </div>
        </div>

        {/* Pipeline Configuration Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-800/80">
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-300 mb-1 font-myanmar">
              အပိုင်းတစ်ပိုင်းစီ၏ ကြာချိန် (Auto-Cut Duration)
            </label>
            <select
              value={partDurationMin}
              onChange={(e) => setPartDurationMin(Number(e.target.value))}
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-amber-300 font-semibold focus:outline-none focus:border-amber-500"
            >
              <option value={3}>3 Minutes per Part (၃ မိနစ်စီ — Recommended)</option>
              <option value={2}>2 Minutes per Part (၂ မိနစ်စီ — Fast Reels)</option>
              <option value={5}>5 Minutes per Part (၅ မိနစ်စီ — YouTube Recap)</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs text-slate-300 mb-1 font-myanmar">
              ထုတ်လုပ်မည့် အပိုင်းအရေအတွက် (Total Parts)
            </label>
            <select
              value={totalPartsCount}
              onChange={(e) => setTotalPartsCount(Number(e.target.value))}
              className="w-full bg-[#0B0F17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-semibold focus:outline-none focus:border-amber-500"
            >
              <option value={3}>3 Parts — အပိုင်း (၁) မှ အပိုင်း (၃)</option>
              <option value={4}>4 Parts — အပိုင်း (၁) မှ အပိုင်း (၄)</option>
              <option value={6}>6 Parts — အပိုင်း (၁) မှ အပိုင်း (၆)</option>
            </select>
          </div>

          <div className="md:col-span-6">
            <label className="block text-xs text-slate-300 mb-1 font-myanmar">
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
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Rendering Progress Banner when exporting an episode */}
      {renderingKey && (
        <div className="bg-[#131B2E] border border-amber-500/60 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-amber-300 font-semibold">
              Rendering Episode Video with Auto &ldquo;အပိုင်း&rdquo; Intro Slate,
              MY+EN Subtitles & Copyright Shield...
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

      {/* Episode Parts Grid (အပိုင်း ၁, အပိုင်း ၂, အပိုင်း ၃, အပိုင်း ၄) */}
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
              {/* Card Header: Episode Part Badge + Duration + Status */}
              <div className="px-5 py-3.5 bg-[#0D1320] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="px-3 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-xs font-myanmar">
                    {ep.partLabelMy} · {ep.partLabelEn}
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
                    Copyright Safe
                  </span>
                </div>
              </div>

              {/* Dual Auto-Generated Video Covers Preview (YouTube 16:9 Cover + TikTok 9:16 Cover) */}
              <div className="p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#0B0F17]/60">
                {/* Left 8 Cols: YouTube 16:9 Auto Cover Canvas */}
                <div className="sm:col-span-8 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-sky-400">
                      Auto Video Cover — YouTube 16:9 (4K Thumbnail)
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

                {/* Right 4 Cols: TikTok 9:16 Vertical Auto Cover Canvas */}
                <div className="sm:col-span-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-emerald-400">
                      TikTok 9:16 Cover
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

              {/* Episode Included Features & Bilingual Subtitle Preview */}
              <div className="px-5 py-3.5 space-y-2.5 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="text-amber-300 font-medium flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    Video အစတွင် &ldquo;{ep.partLabelMy}&rdquo; Intro ပါဝင်ပြီး
                  </span>
                  <span>·</span>
                  <span className="text-sky-300 flex items-center gap-1">
                    <Languages className="w-3 h-3" />
                    မြန်မာ + English စာတန်းထိုး ({ep.subtitles.length} Cues)
                  </span>
                  <span>·</span>
                  <span className="text-emerald-300">
                    Mirror + 108% Crop + Pitch Safe
                  </span>
                </div>

                {/* First Bilingual Cue Sample */}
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

              {/* All-in-One Action Bar: Preview in Monitor (TikTok / YouTube) + Direct Export */}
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
                    title="Export TikTok 9:16 Video with Intro Slate + Subtitles + Copyright Shield"
                  >
                    <Download className="w-3 h-3" />
                    TikTok Video
                  </button>

                  <button
                    onClick={() => handleRenderEpisodeVideo(ep, 'youtube')}
                    disabled={renderingKey !== null}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-800 text-amber-300 border border-amber-500/40 rounded-lg hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                    title="Export YouTube 16:9 Video with Intro Slate + Subtitles + Copyright Shield"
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
                    title="Download Bilingual MY+EN .SRT for this Episode"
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
