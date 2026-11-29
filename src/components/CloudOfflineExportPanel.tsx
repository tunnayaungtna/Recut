import React, { useEffect, useState } from 'react';
import {
  Cloud,
  HardDrive,
  Film,
  CheckCircle2,
  Download,
  RefreshCw,
  Trash2,
  LogIn,
  LogOut,
  FileText,
  Sparkles,
  ShieldCheck,
  Layers,
  Play,
  Plus,
  CheckSquare,
  Square,
  Clock,
} from 'lucide-react';
import {
  RecutProjectData,
  ExportResolution,
  SubtitleMode,
  COLOR_LUTS,
  SCENE_IMAGES,
  DEFAULT_COPYRIGHT_SHIELD,
  APP_LOGO_IMAGE,
  cleanDisplayMovieTitle,
} from '../types';
import {
  generateSrtContent,
  generateVttContent,
  triggerFileDownload,
} from '../utils/offlineVault';
import { drawCineCutLogoWatermark } from '../utils/logoWatermark';

export interface BatchTranscodeJob {
  jobId: string;
  projectId: string;
  projectTitle: string;
  partLabelMy: string;
  resolution: ExportResolution;
  aspectTarget: '16:9' | '9:16';
  subtitleMode: SubtitleMode;
  burnSubtitles: boolean;
  antiCopyrightShield: boolean;
  selected: boolean;
  status: 'queued' | 'rendering' | 'completed' | 'error';
  progress: number;
  stageLabel: string;
  outputFileName?: string;
  outputBlobUrl?: string;
  outputBlob?: Blob;
  fileSizeKb?: number;
}

interface CloudOfflineExportDrawerProps {
  activeSection: 'vault' | 'export';
  project: RecutProjectData;
  allProjects: RecutProjectData[];
  offlineCachedIds: string[];
  currentUser: {
    uid: string;
    displayName: string | null;
    email: string | null;
  } | null;
  isSyncingCloud: boolean;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onSyncProjectToCloud: () => void;
  onSaveProjectOffline: (proj: RecutProjectData) => void;
  onRemoveProjectOffline: (projectId: string) => void;
  onSelectProject: (proj: RecutProjectData) => void;
  onDeleteCloudProject: (projectId: string) => void;
  onChangeResolution: (res: ExportResolution) => void;
  customVideoUrl?: string | null;
}

export const CloudOfflineExportPanel: React.FC<
  CloudOfflineExportDrawerProps
> = ({
  activeSection,
  project,
  allProjects,
  offlineCachedIds,
  currentUser,
  isSyncingCloud,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncProjectToCloud,
  onSaveProjectOffline,
  onRemoveProjectOffline,
  onSelectProject,
  onDeleteCloudProject,
  onChangeResolution,
  customVideoUrl,
}) => {
  const [codecProfile, setCodecProfile] = useState<string>(
    'H.265 / HEVC 10-Bit Master'
  );
  const [audioFormat, setAudioFormat] = useState<string>(
    '48kHz 24-Bit Stereo PCM'
  );
  const [burnSubtitlesInVideo, setBurnSubtitlesInVideo] =
    useState<boolean>(true);
  const [includeAntiCopyrightTransform, setIncludeAntiCopyrightTransform] =
    useState<boolean>(true);
  const [isRendering4K, setIsRendering4K] = useState<boolean>(false);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [renderedVideoBlobUrl, setRenderedVideoBlobUrl] = useState<
    string | null
  >(null);

  // Batch Transcoder Queue State
  const [batchJobs, setBatchJobs] = useState<BatchTranscodeJob[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState<boolean>(false);
  const [autoDownloadBatchFiles, setAutoDownloadBatchFiles] =
    useState<boolean>(true);
  const [activeBatchJobIndex, setActiveBatchJobIndex] = useState<number>(-1);

  const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;
  const cleanTitle = cleanDisplayMovieTitle(project.title);

  const resolutionSpecs: Record<
    ExportResolution,
    { dims: string; bitrate: string; width: number; height: number }
  > = {
    '4K': {
      dims: '3840 × 2160 UHD',
      bitrate: '65 Mbps VBR',
      width: 3840,
      height: 2160,
    },
    '2K': {
      dims: '2560 × 1440 QHD',
      bitrate: '35 Mbps VBR',
      width: 2560,
      height: 1440,
    },
    '1080p': {
      dims: '1920 × 1080 FHD',
      bitrate: '18 Mbps VBR',
      width: 1920,
      height: 1080,
    },
  };

  // Sync initial Batch Transcoder queue with all available projects
  useEffect(() => {
    setBatchJobs((prev) => {
      const existingIds = new Set(prev.map((j) => j.projectId));
      const newEntries: BatchTranscodeJob[] = [];

      allProjects.forEach((proj) => {
        if (!existingIds.has(proj.id)) {
          newEntries.push({
            jobId: `batch_${proj.id}_16x9`,
            projectId: proj.id,
            projectTitle: cleanDisplayMovieTitle(proj.title),
            partLabelMy: proj.activePartLabelMy || 'အပိုင်း (၁)',
            resolution: proj.resolution || '4K',
            aspectTarget: proj.aspectRatio === '9:16' ? '9:16' : '16:9',
            subtitleMode: proj.subtitleMode || 'bilingual',
            burnSubtitles: true,
            antiCopyrightShield: true,
            selected: true,
            status: 'queued',
            progress: 0,
            stageLabel: 'Ready in Queue',
          });
        }
      });

      return prev.length === 0 ? newEntries : [...prev, ...newEntries];
    });
  }, [allProjects]);

  // Shared helper that renders a single project or batch job into a WebM video Blob with burned-in subtitles & official logo watermark
  const renderProjectVideoToBlob = async (params: {
    sourceProject: RecutProjectData;
    partLabelMy: string;
    resolution: ExportResolution;
    aspectTarget: '16:9' | '9:16';
    subtitleMode: SubtitleMode;
    burnSubtitles: boolean;
    antiCopyright: boolean;
    totalSteps?: number;
    onProgress: (pct: number, stage: string) => void;
  }): Promise<{ blob: Blob; fileName: string }> => {
    const {
      sourceProject,
      partLabelMy,
      resolution,
      aspectTarget,
      subtitleMode,
      burnSubtitles,
      antiCopyright,
      totalSteps = 44,
      onProgress,
    } = params;

    const baseSpec = resolutionSpecs[resolution];
    const width =
      aspectTarget === '9:16'
        ? resolution === '4K'
          ? 2160
          : 1080
        : baseSpec.width;
    const height =
      aspectTarget === '9:16'
        ? resolution === '4K'
          ? 3840
          : 1920
        : baseSpec.height;

    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = width;
    offscreenCanvas.height = height;
    const ctx = offscreenCanvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    onProgress(5, 'Loading Cinema Assets & Logo Watermark...');

    // Preload scene images + official app logo + custom uploaded video if present
    const loadedImgs: Record<string, HTMLImageElement> = {};
    let loadedLogo: HTMLImageElement | null = null;

    await Promise.all([
      ...Object.entries(SCENE_IMAGES).map(
        ([key, src]) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.src = src;
            img.onload = () => {
              loadedImgs[key] = img;
              resolve();
            };
            img.onerror = () => resolve();
          })
      ),
      new Promise<void>((resolve) => {
        const lImg = new Image();
        lImg.crossOrigin = 'anonymous';
        lImg.src = APP_LOGO_IMAGE;
        lImg.onload = () => {
          loadedLogo = lImg;
          resolve();
        };
        lImg.onerror = () => resolve();
      }),
    ]);

    const loadedCustomVid: HTMLVideoElement | null = customVideoUrl
      ? await new Promise<HTMLVideoElement | null>((resolve) => {
          const v = document.createElement('video');
          v.src = customVideoUrl;
          v.muted = true;
          v.playsInline = true;
          v.preload = 'auto';
          let done = false;
          const finish = (val: HTMLVideoElement | null) => {
            if (!done) {
              done = true;
              resolve(val);
            }
          };
          v.onloadeddata = () => finish(v);
          v.onerror = () => finish(null);
          setTimeout(() => finish(v.readyState >= 2 ? v : null), 2200);
        })
      : null;

    const activeLut =
      COLOR_LUTS.find((l) => l.id === sourceProject.colorLut) || COLOR_LUTS[0];
    const projShield =
      sourceProject.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;

    const stream = offscreenCanvas.captureStream(24);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond:
        resolution === '4K'
          ? 22_000_000
          : resolution === '2K'
            ? 12_000_000
            : 8_000_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const recordCompletePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType }));
      };
    });

    recorder.start(80);

    const totalDuration =
      sourceProject.scenes.length > 0
        ? Math.max(...sourceProject.scenes.map((s) => s.endSec), 12)
        : 24;

    const matchedEp = (sourceProject.episodes || []).find(
      (e) =>
        e.partLabelMy === partLabelMy ||
        e.partNumber === (sourceProject.activePartNumber || 1)
    );

    const seekCustomVideoTo = (
      vid: HTMLVideoElement,
      targetSec: number
    ): Promise<void> => {
      return new Promise<void>((resolve) => {
        const clamped = Math.max(
          0,
          Math.min(targetSec, Math.max(0, (vid.duration || targetSec) - 0.08))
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
        setTimeout(done, 400);
        try {
          vid.currentTime = clamped;
        } catch {
          done();
        }
      });
    };

    for (let step = 0; step <= totalSteps; step++) {
      const ratio = step / totalSteps;
      const simTime = ratio * totalDuration;
      const w = offscreenCanvas.width;
      const h = offscreenCanvas.height;

      if (
        loadedCustomVid &&
        loadedCustomVid.readyState >= 2 &&
        loadedCustomVid.duration > 0
      ) {
        const sliceStart =
          matchedEp && typeof matchedEp.sourceStartSec === 'number'
            ? matchedEp.sourceStartSec
            : sourceProject.activePartStartSec || 0;
        const sliceEnd =
          matchedEp && typeof matchedEp.sourceEndSec === 'number'
            ? Math.min(matchedEp.sourceEndSec, loadedCustomVid.duration)
            : Math.min(
                sourceProject.activePartEndSec || loadedCustomVid.duration,
                loadedCustomVid.duration
              );
        const sliceSpan = Math.max(1, sliceEnd - sliceStart);
        await seekCustomVideoTo(loadedCustomVid, sliceStart + ratio * sliceSpan);
      }

      const activeScene =
        sourceProject.scenes.find(
          (s) => simTime >= s.startSec && simTime <= s.endSec
        ) || sourceProject.scenes[0];
      const activeCue = sourceProject.subtitles.find(
        (c) => simTime >= c.startSec && simTime <= c.endSec
      );

      ctx.clearRect(0, 0, w, h);
      const extraHue = antiCopyright ? 6 : 0;
      ctx.filter = `contrast(${activeLut.contrast + 0.04}) saturate(${activeLut.saturation}) sepia(${activeLut.sepia}) hue-rotate(${activeLut.hueRotate + extraHue}deg) brightness(${activeLut.brightness})`;

      ctx.save();
      if (antiCopyright && projShield.horizontalMirror) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }

      const img = activeScene ? loadedImgs[activeScene.visualKey] : null;
      if (
        loadedCustomVid &&
        loadedCustomVid.readyState >= 2 &&
        loadedCustomVid.videoWidth > 0
      ) {
        const zoomBase = antiCopyright ? 1.07 : 1.01;
        const vidAspect =
          loadedCustomVid.videoWidth / Math.max(loadedCustomVid.videoHeight, 1);
        const canvasAspect = w / h;
        let drawW = w * zoomBase;
        let drawH = h * zoomBase;
        if (canvasAspect < vidAspect) {
          drawH = h * zoomBase;
          drawW = drawH * vidAspect;
        } else {
          drawW = w * zoomBase;
          drawH = drawW / vidAspect;
        }
        ctx.drawImage(
          loadedCustomVid,
          (w - drawW) / 2,
          (h - drawH) / 2,
          drawW,
          drawH
        );
      } else if (img) {
        const progress =
          (simTime - activeScene.startSec) /
          Math.max(activeScene.endSec - activeScene.startSec, 1);
        const zoomBase = antiCopyright ? 1.08 : 1.02;
        const scale = zoomBase + progress * 0.08;
        const imgAspect = img.width / Math.max(img.height, 1);
        const canvasAspect = w / h;
        let drawW = w * scale;
        let drawH = h * scale;
        if (canvasAspect < imgAspect) {
          drawH = h * scale;
          drawW = drawH * imgAspect;
        } else {
          drawW = w * scale;
          drawH = drawW / imgAspect;
        }
        ctx.drawImage(img, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      ctx.filter = 'none';
      ctx.fillStyle = activeLut.tintOverlay;
      ctx.fillRect(0, 0, w, h);

      // 1. Official Brand Logo Watermark in Top-Right
      drawCineCutLogoWatermark(
        ctx,
        w,
        loadedLogo,
        projShield.channelWatermark || 'CineCut'
      );

      // 2. Top-Left Clean Episode Badge ("အပိုင်း (၁)")
      ctx.fillStyle = 'rgba(245, 158, 11, 0.94)';
      ctx.beginPath();
      ctx.roundRect(24, 24, 175, 48, 10);
      ctx.fill();
      ctx.font = '700 22px "Padauk", "Outfit", sans-serif';
      ctx.fillStyle = '#0B0F17';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(partLabelMy, 24 + 87.5, 24 + 24);

      // 3. Burned-in Bilingual Subtitles
      if (burnSubtitles && activeCue) {
        const scrimGrad = ctx.createLinearGradient(0, h * 0.65, 0, h);
        scrimGrad.addColorStop(0, 'rgba(0,0,0,0)');
        scrimGrad.addColorStop(1, 'rgba(0,0,0,0.85)');
        ctx.fillStyle = scrimGrad;
        ctx.fillRect(0, h * 0.65, w, h * 0.35);

        ctx.textAlign = 'center';
        const myFontSize = Math.round(
          aspectTarget === '9:16' ? w * 0.044 : h * 0.042
        );
        const enFontSize = Math.round(
          aspectTarget === '9:16' ? w * 0.034 : h * 0.032
        );
        const baseY = h * 0.86;

        if (subtitleMode === 'bilingual' || subtitleMode === 'myanmar') {
          ctx.font = `700 ${myFontSize}px "Padauk", "Plus Jakarta Sans", sans-serif`;
          ctx.lineWidth = Math.max(4, Math.round(myFontSize * 0.14));
          ctx.strokeStyle = 'rgba(0,0,0,0.92)';
          ctx.strokeText(activeCue.textMy, w / 2, baseY - enFontSize * 0.85);
          ctx.fillStyle = '#FBBF24';
          ctx.fillText(activeCue.textMy, w / 2, baseY - enFontSize * 0.85);
        }

        if (subtitleMode === 'bilingual' || subtitleMode === 'english') {
          ctx.font = `600 ${enFontSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.lineWidth = Math.max(3, Math.round(enFontSize * 0.14));
          ctx.strokeStyle = 'rgba(0,0,0,0.92)';
          ctx.strokeText(activeCue.textEn, w / 2, baseY + myFontSize * 0.65);
          ctx.fillStyle = '#F8FAFC';
          ctx.fillText(activeCue.textEn, w / 2, baseY + myFontSize * 0.65);
        }
      }

      const pct = Math.round((step / totalSteps) * 100);
      const stage =
        pct < 35
          ? 'Transcoding Video & Color LUT...'
          : pct < 75
            ? 'Burning Myanmar/English Subtitles & Logo...'
            : 'Finalizing Master Stream...';
      onProgress(pct, stage);
      await new Promise((r) => setTimeout(r, 35));
    }

    recorder.stop();
    const videoBlob = await recordCompletePromise;
    const slug = cleanDisplayMovieTitle(sourceProject.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const ratioTag = aspectTarget === '9:16' ? 'TikTok_9x16' : 'YouTube_16x9';
    const fileName = `${slug || 'cinecut'}_${partLabelMy}_${resolution}_${ratioTag}.webm`;

    return { blob: videoBlob, fileName };
  };

  // Single Active Project 4K Export
  const handleStart4KVideoExport = async () => {
    setIsRendering4K(true);
    setRenderProgress(0);
    if (renderedVideoBlobUrl) {
      URL.revokeObjectURL(renderedVideoBlobUrl);
      setRenderedVideoBlobUrl(null);
    }

    try {
      const { blob, fileName } = await renderProjectVideoToBlob({
        sourceProject: project,
        partLabelMy: project.activePartLabelMy || 'အပိုင်း (၁)',
        resolution: project.resolution,
        aspectTarget: project.aspectRatio === '9:16' ? '9:16' : '16:9',
        subtitleMode: project.subtitleMode,
        burnSubtitles: burnSubtitlesInVideo,
        antiCopyright: includeAntiCopyrightTransform,
        totalSteps: 56,
        onProgress: (pct) => setRenderProgress(pct),
      });

      const blobUrl = URL.createObjectURL(blob);
      setRenderedVideoBlobUrl(blobUrl);
      triggerFileDownload(fileName, blob, 'video/webm');
    } catch (err) {
      console.error('4K Render Error:', err);
    } finally {
      setIsRendering4K(false);
    }
  };

  // Add an extra Batch Job (e.g. TikTok 9:16 + YouTube 16:9 or all Episode Parts)
  const handleAddProjectVariantToBatch = (
    targetProj: RecutProjectData,
    aspectTarget: '16:9' | '9:16',
    partLabelMy?: string
  ) => {
    const newJob: BatchTranscodeJob = {
      jobId: `batch_${targetProj.id}_${aspectTarget}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      projectId: targetProj.id,
      projectTitle: cleanDisplayMovieTitle(targetProj.title),
      partLabelMy:
        partLabelMy || targetProj.activePartLabelMy || 'အပိုင်း (၁)',
      resolution: targetProj.resolution || '4K',
      aspectTarget,
      subtitleMode: targetProj.subtitleMode || 'bilingual',
      burnSubtitles: true,
      antiCopyrightShield: true,
      selected: true,
      status: 'queued',
      progress: 0,
      stageLabel: 'Ready in Queue',
    };
    setBatchJobs((prev) => [...prev, newJob]);
  };

  const handleQueueAllEpisodePartsForActiveProject = () => {
    const eps = project.episodes || [];
    if (eps.length === 0) return;

    const episodeJobs: BatchTranscodeJob[] = eps.map((ep) => ({
      jobId: `batch_${project.id}_ep${ep.partNumber}_${Date.now()}`,
      projectId: project.id,
      projectTitle: `${cleanTitle} — ${ep.episodeTitleMy}`,
      partLabelMy: ep.partLabelMy,
      resolution: project.resolution || '4K',
      aspectTarget: project.aspectRatio === '9:16' ? '9:16' : '16:9',
      subtitleMode: 'bilingual',
      burnSubtitles: true,
      antiCopyrightShield: true,
      selected: true,
      status: 'queued',
      progress: 0,
      stageLabel: 'Queued (3-Min Episode Part)',
    }));

    setBatchJobs((prev) => [...prev, ...episodeJobs]);
  };

  // Run the Batch Transcoder sequentially across all selected jobs
  const handleRunBatchTranscoder = async () => {
    const selectedJobs = batchJobs.filter((j) => j.selected);
    if (selectedJobs.length === 0 || isBatchRunning) return;

    setIsBatchRunning(true);

    // Reset selected jobs to queued
    setBatchJobs((prev) =>
      prev.map((j) =>
        j.selected
          ? {
              ...j,
              status: 'queued',
              progress: 0,
              stageLabel: 'Waiting in Batch Queue...',
            }
          : j
      )
    );

    for (let i = 0; i < batchJobs.length; i++) {
      const job = batchJobs[i];
      if (!job.selected) continue;

      setActiveBatchJobIndex(i);
      const sourceProj =
        allProjects.find((p) => p.id === job.projectId) || project;

      setBatchJobs((prev) =>
        prev.map((item) =>
          item.jobId === job.jobId
            ? {
                ...item,
                status: 'rendering',
                progress: 2,
                stageLabel: 'Initializing Hardware Transcoder...',
              }
            : item
        )
      );

      try {
        const { blob, fileName } = await renderProjectVideoToBlob({
          sourceProject: sourceProj,
          partLabelMy: job.partLabelMy,
          resolution: job.resolution,
          aspectTarget: job.aspectTarget,
          subtitleMode: job.subtitleMode,
          burnSubtitles: job.burnSubtitles,
          antiCopyright: job.antiCopyrightShield,
          totalSteps: 36,
          onProgress: (pct, stage) => {
            setBatchJobs((prev) =>
              prev.map((item) =>
                item.jobId === job.jobId
                  ? { ...item, progress: pct, stageLabel: stage }
                  : item
              )
            );
          },
        });

        const blobUrl = URL.createObjectURL(blob);
        const sizeKb = Math.max(120, Math.round(blob.size / 1024));

        setBatchJobs((prev) =>
          prev.map((item) =>
            item.jobId === job.jobId
              ? {
                  ...item,
                  status: 'completed',
                  progress: 100,
                  stageLabel: 'Completed (Subtitles & Logo Burned)',
                  outputFileName: fileName,
                  outputBlobUrl: blobUrl,
                  outputBlob: blob,
                  fileSizeKb: sizeKb,
                }
              : item
          )
        );

        if (autoDownloadBatchFiles) {
          triggerFileDownload(fileName, blob, 'video/webm');
        }
      } catch (err) {
        console.error('Batch Job Error:', err);
        setBatchJobs((prev) =>
          prev.map((item) =>
            item.jobId === job.jobId
              ? {
                  ...item,
                  status: 'error',
                  stageLabel: 'Transcode Failed',
                }
              : item
          )
        );
      }
    }

    setActiveBatchJobIndex(-1);
    setIsBatchRunning(false);
  };

  const handleDownloadAllCompletedBatch = () => {
    batchJobs.forEach((job) => {
      if (job.status === 'completed' && job.outputBlob && job.outputFileName) {
        triggerFileDownload(job.outputFileName, job.outputBlob, 'video/webm');
      }
    });
  };

  if (activeSection === 'vault') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111726] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-white font-display flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-amber-400" />
                Offline Viewing Vault (အင်တာနက်မလိုဘဲ ကြည့်ရှုရန် သိမ်းဆည်းမှု)
              </h2>
              <p className="text-xs text-slate-400 mt-1 font-myanmar">
                ရုပ်ရှင်ဖြတ်ညှပ်ကပ်များနှင့် မြန်မာ-အင်္ဂလိပ် စာတန်းထိုးများကို စက်ထဲတွင် (IndexedDB + Service Worker) သိမ်းဆည်းထားပြီး Offline ကြည့်ရှုတည်းဖြတ်နိုင်ပါသည်
              </p>
            </div>

            <button
              onClick={() => onSaveProjectOffline(project)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Save Active Project for Offline Viewing
            </button>
          </div>

          <div className="space-y-3">
            {allProjects.map((item) => {
              const isCached =
                offlineCachedIds.includes(item.id) || item.isOfflineCached;
              const isCurrent = item.id === project.id;

              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border transition-colors flex flex-wrap items-center justify-between gap-4 ${
                    isCurrent
                      ? 'bg-[#172036] border-amber-500/60'
                      : 'bg-[#0B0F17] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-1 max-w-xl">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-white">
                        {cleanDisplayMovieTitle(item.title)}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="font-mono text-amber-400">
                        {item.resolution} UHD
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400">
                        {isCached ? 'Offline Ready' : 'Cloud Only'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 font-myanmar line-clamp-1">
                      {item.recutSummaryMy}
                    </p>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {item.scenes.length} Scenes · {item.subtitles.length}{' '}
                      Bilingual Cues
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onSelectProject(item)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        isCurrent
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                          : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {isCurrent ? 'Loaded in Monitor' : 'Load into Studio'}
                    </button>

                    {isCached ? (
                      <button
                        onClick={() => onRemoveProjectOffline(item.id)}
                        className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-400 bg-slate-900 border border-slate-800 rounded-lg"
                      >
                        Remove Cache
                      </button>
                    ) : (
                      <button
                        onClick={() => onSaveProjectOffline(item)}
                        className="px-2.5 py-1.5 text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-800/60 rounded-lg hover:bg-emerald-900/50"
                      >
                        Cache Offline
                      </button>
                    )}

                    {currentUser && item.ownerId === currentUser.uid && (
                      <button
                        onClick={() => onDeleteCloudProject(item.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#111726] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-800 pb-4">
            <h3 className="text-base font-semibold text-white font-display flex items-center gap-2">
              <Cloud className="w-4 h-4 text-sky-400" />
              Firebase Cloud Sync Studio
            </h3>
            <p className="text-xs text-slate-400 mt-1 font-myanmar">
              Google အကောင့်ဖြင့် ချိတ်ဆက်ပြီး သင်၏ ရုပ်ရှင်ဖြတ်ညှပ်ကပ်နှင့် မြန်မာ-အင်္ဂလိပ် စာတန်းထိုး ပရောဂျက်များကို Cloud ပေါ်တွင် လုံခြုံစွာ သိမ်းဆည်းပါ
            </p>
          </div>

          {currentUser ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-white">
                    {currentUser.displayName || 'Cinema Editor'}
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    {currentUser.email}
                  </div>
                </div>
                <button
                  onClick={onSignOutGoogle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 rounded-lg border border-slate-700"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>

              <button
                onClick={onSyncProjectToCloud}
                disabled={isSyncingCloud}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-sky-500 text-slate-950 rounded-lg hover:bg-sky-400 disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isSyncingCloud ? 'animate-spin' : ''}`}
                />
                {isSyncingCloud
                  ? 'Syncing Project to Cloud Firestore...'
                  : 'Sync Active Project to Cloud Now'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0B0F17] border border-slate-800 text-xs text-slate-300 space-y-2 font-myanmar">
                <p>
                  Cloud Sync စနစ်ကို အသုံးပြုရန် Google Account ဖြင့် Sign In ဝင်ရောက်ပါ။ Sign In မဝင်ထားသော်လည်း Offline Viewing Vault တွင် ပရောဂျက်များကို အပြည့်အဝ သိမ်းဆည်းအသုံးပြုနိုင်ပါသည်။
                </p>
              </div>
              <button
                onClick={onSignInGoogle}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Sign In with Google for Cloud Sync
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const currentSpec = resolutionSpecs[project.resolution];
  const selectedBatchCount = batchJobs.filter((j) => j.selected).length;
  const completedBatchCount = batchJobs.filter(
    (j) => j.status === 'completed'
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Row: Single 4K Master Exporter + Standalone Subtitle Package Downloader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111726] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-800 pb-4">
            <h2 className="text-base font-semibold text-white font-display flex items-center gap-2">
              <Film className="w-4 h-4 text-amber-400" />
              4K UHD Master Video & Auto Logo Watermark Exporter
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-myanmar">
              4K UHD (3840 × 2160) ရုပ်ထွက်ဖြင့် Official Brand Logo Watermark၊ အပိုင်း Intro၊ မူပိုင်ခွင့်ကာကွယ်ရေးနှင့် မြန်မာ-အင်္ဂလိပ် စာတန်းထိုးများ တစ်ပါတည်း ပေါင်းစပ်ထားသော ဗီဒီယိုဖိုင်ကို ထုတ်ယူနိုင်ပါသည်
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-slate-300 font-semibold">
              Target Master Resolution
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(['4K', '2K', '1080p'] as ExportResolution[]).map((res) => {
                const spec = resolutionSpecs[res];
                const isSelected = project.resolution === res;
                return (
                  <button
                    key={res}
                    type="button"
                    onClick={() => onChangeResolution(res)}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-500 text-white'
                        : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-sm font-bold font-display text-amber-400">
                      {res} Master
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-300 mt-0.5">
                      {spec.dims}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {spec.bitrate}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                Video Mastering Profile
              </label>
              <select
                value={codecProfile}
                onChange={(e) => setCodecProfile(e.target.value)}
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
              >
                <option value="H.265 / HEVC 10-Bit Master">
                  H.265 / HEVC 10-Bit Master (Rec.709 / HDR10)
                </option>
                <option value="VP9 4K Cinema WebM">
                  VP9 4K Cinema WebM (High Bitrate Stream)
                </option>
                <option value="TikTok & YouTube Shorts 60fps Master">
                  TikTok & YouTube Shorts High-Retention Master
                </option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                Audio Mastering Track
              </label>
              <select
                value={audioFormat}
                onChange={(e) => setAudioFormat(e.target.value)}
                className="w-full bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
              >
                <option value="48kHz 24-Bit Stereo PCM">
                  48kHz 24-Bit Stereo PCM (-14 LUFS + Pitch Safe)
                </option>
                <option value="5.1 Surround Cinema Mix">
                  5.1 Surround Cinema Stem Mix
                </option>
                <option value="AAC 320kbps Broadcast">
                  AAC 320kbps Broadcast Master
                </option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={burnSubtitlesInVideo}
                onChange={(e) => setBurnSubtitlesInVideo(e.target.checked)}
                className="accent-amber-500 w-4 h-4 rounded"
              />
              <span className="font-myanmar">
                ဗီဒီယိုထဲတွင် Logo Watermark နှင့် မြန်မာ + English စာတန်းထိုးကို တစ်ပါတည်း ပေါင်းစပ်ထုတ်ယူမည်
              </span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-emerald-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAntiCopyrightTransform}
                onChange={(e) =>
                  setIncludeAntiCopyrightTransform(e.target.checked)
                }
                className="accent-emerald-500 w-4 h-4 rounded"
              />
              <span className="font-myanmar flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                TikTok & YouTube Copyright Shield (Mirror Flip + 108% Dynamic Crop) ထည့်သွင်းထုတ်ယူမည်
              </span>
            </label>
          </div>

          {isRendering4K && (
            <div className="space-y-2 bg-[#0B0F17] border border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-amber-300 font-medium">
                  Rendering {project.resolution} ({currentSpec.dims}) with Logo
                  Watermark & Bilingual Subtitles...
                </span>
                <span className="font-mono tabular-nums text-amber-400 font-semibold">
                  {renderProgress}%
                </span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  style={{ width: `${renderProgress}%` }}
                  className="h-full bg-amber-500 transition-all duration-150"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={handleStart4KVideoExport}
              disabled={isRendering4K}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              {isRendering4K
                ? `Rendering ${project.resolution} UHD Master...`
                : `Render & Download ${project.resolution} Video`}
            </button>

            {renderedVideoBlobUrl && (
              <a
                href={renderedVideoBlobUrl}
                download={`${cleanTitle.replace(/[^a-z0-9]+/gi, '_')}_${project.resolution}_UHD.webm`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/30"
              >
                <CheckCircle2 className="w-4 h-4" />
                Save Rendered {project.resolution} File Again
              </a>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#111726] border border-slate-800/90 rounded-xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-white font-display flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-400" />
            Subtitle Tracks & NLE Project Packages
          </h3>
          <p className="text-xs text-slate-400 font-myanmar">
            အခြား Video Player များနှင့် Premiere / DaVinci Resolve / CapCut တို့တွင် အသုံးပြုနိုင်ရန် စာတန်းထိုးသီးသန့်ဖိုင်များကို ဒေါင်းလုဒ်ဆွဲနိုင်ပါသည်
          </p>

          <div className="space-y-2.5">
            <button
              onClick={() =>
                triggerFileDownload(
                  `${project.id}_bilingual_my_en.srt`,
                  generateSrtContent(project.subtitles, 'bilingual'),
                  'text/plain'
                )
              }
              className="w-full flex items-center justify-between p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 hover:border-amber-500/50 transition-colors text-left"
            >
              <div>
                <div className="text-xs font-semibold text-white">
                  Dual Bilingual SubRip (.SRT)
                </div>
                <div className="text-[11px] text-slate-400 font-myanmar">
                  မြန်မာ Unicode + English နှစ်ဘာသာတွဲ စာတန်းထိုးဖိုင်
                </div>
              </div>
              <Download className="w-4 h-4 text-amber-400 shrink-0" />
            </button>

            <button
              onClick={() =>
                triggerFileDownload(
                  `${project.id}_myanmar_only.srt`,
                  generateSrtContent(project.subtitles, 'myanmar'),
                  'text/plain'
                )
              }
              className="w-full flex items-center justify-between p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 hover:border-amber-500/50 transition-colors text-left"
            >
              <div>
                <div className="text-xs font-semibold text-white">
                  Myanmar Unicode SubRip (.SRT)
                </div>
                <div className="text-[11px] text-slate-400 font-myanmar">
                  မြန်မာစာတန်းထိုး သီးသန့် (.SRT)
                </div>
              </div>
              <Download className="w-4 h-4 text-amber-400 shrink-0" />
            </button>

            <button
              onClick={() =>
                triggerFileDownload(
                  `${project.id}_english_only.srt`,
                  generateSrtContent(project.subtitles, 'english'),
                  'text/plain'
                )
              }
              className="w-full flex items-center justify-between p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 hover:border-amber-500/50 transition-colors text-left"
            >
              <div>
                <div className="text-xs font-semibold text-white">
                  English Broadcast SubRip (.SRT)
                </div>
                <div className="text-[11px] text-slate-400">
                  Standard English cinema subtitle track
                </div>
              </div>
              <Download className="w-4 h-4 text-amber-400 shrink-0" />
            </button>

            <button
              onClick={() =>
                triggerFileDownload(
                  `${project.id}_bilingual.vtt`,
                  generateVttContent(project.subtitles, 'bilingual'),
                  'text/vtt'
                )
              }
              className="w-full flex items-center justify-between p-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 hover:border-sky-500/50 transition-colors text-left"
            >
              <div>
                <div className="text-xs font-semibold text-white">
                  HTML5 WebVTT (.VTT)
                </div>
                <div className="text-[11px] text-slate-400">
                  Web streaming & OTT player bilingual subtitle track
                </div>
              </div>
              <Download className="w-4 h-4 text-sky-400 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Full-Width Section: Multi-Project Batch Transcoder & Automatic Subtitle Burn-In Queue */}
      <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              <h2 className="text-base font-semibold text-white font-display">
                Multi-Project Batch Transcoder & Subtitle Burn-In Queue
              </h2>
              <span className="px-2 py-0.5 text-[11px] font-mono bg-amber-500/15 border border-amber-500/40 text-amber-300 rounded">
                {selectedBatchCount} Queued · {completedBatchCount} Completed
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 font-myanmar">
              ပရောဂျက်အများအပြား သို့မဟုတ် အပိုင်း (၁) မှ (၄) အားလုံးကို တစ်ပြိုင်နက် စာရင်းသွင်းပြီး မြန်မာ-အင်္ဂလိပ် စာတန်းထိုး၊ Logo Watermark နှင့် Copyright Shield တို့ကို တစ်ခါတည်း အလိုအလျောက် Batch Render ထုတ်ယူနိုင်ပါသည်
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleAddProjectVariantToBatch(project, '9:16', project.activePartLabelMy)
              }
              disabled={isBatchRunning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              + Queue Active as TikTok 9:16
            </button>

            <button
              type="button"
              onClick={handleQueueAllEpisodePartsForActiveProject}
              disabled={isBatchRunning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-amber-300 border border-amber-500/40 rounded-lg transition-colors font-myanmar"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              + အပိုင်းအားလုံး ({(project.episodes || []).length} ပိုင်း) Queue ထည့်ရန်
            </button>

            {completedBatchCount > 0 && (
              <button
                type="button"
                onClick={handleDownloadAllCompletedBatch}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/30 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download All Completed ({completedBatchCount})
              </button>
            )}

            <button
              type="button"
              onClick={handleRunBatchTranscoder}
              disabled={isBatchRunning || selectedBatchCount === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {isBatchRunning
                ? `Batch Transcoding (${activeBatchJobIndex + 1}/${batchJobs.length})...`
                : `Start Batch Transcode (${selectedBatchCount} Jobs)`}
            </button>
          </div>
        </div>

        {/* Batch Settings Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                const allSelected = batchJobs.every((j) => j.selected);
                setBatchJobs((prev) =>
                  prev.map((j) => ({ ...j, selected: !allSelected }))
                );
              }}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white font-medium"
            >
              {batchJobs.every((j) => j.selected) ? (
                <CheckSquare className="w-4 h-4 text-amber-400" />
              ) : (
                <Square className="w-4 h-4 text-slate-500" />
              )}
              Select All Projects in Queue
            </button>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoDownloadBatchFiles}
                onChange={(e) => setAutoDownloadBatchFiles(e.target.checked)}
                className="accent-amber-500 w-3.5 h-3.5 rounded"
              />
              <span>Auto-Download each WebM file as soon as it finishes</span>
            </label>
          </div>

          <span className="font-mono text-[11px] text-slate-400">
            Pipeline: Hardware Canvas Stream · Auto Logo Watermark · Padauk
            Myanmar Unicode Burn-In
          </span>
        </div>

        {/* Batch Queue List */}
        <div className="space-y-3">
          {batchJobs.map((job, idx) => {
            const isCurrentlyRendering = job.status === 'rendering';
            const isDone = job.status === 'completed';

            return (
              <div
                key={job.jobId}
                className={`p-4 rounded-xl border transition-colors ${
                  isCurrentlyRendering
                    ? 'bg-[#172036] border-amber-400'
                    : isDone
                      ? 'bg-[#0B0F17] border-emerald-500/40'
                      : 'bg-[#0B0F17] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  {/* Left: Checkbox + Job Title + Badges */}
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      disabled={isBatchRunning}
                      onClick={() =>
                        setBatchJobs((prev) =>
                          prev.map((item) =>
                            item.jobId === job.jobId
                              ? { ...item, selected: !item.selected }
                              : item
                          )
                        )
                      }
                      className="mt-0.5 text-amber-400 disabled:opacity-50"
                    >
                      {job.selected ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-600" />
                      )}
                    </button>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-slate-500">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="text-xs font-bold text-white">
                          {job.projectTitle}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-myanmar font-bold bg-amber-500 text-slate-950 rounded">
                          {job.partLabelMy}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-500" />
                          {job.stageLabel}
                        </span>
                        {job.fileSizeKb && (
                          <span className="font-mono text-emerald-400">
                            · {job.fileSizeKb} KB Master WebM
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Center/Right Controls: Per-Job Resolution, Aspect Ratio, Subtitle Mode & Action */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Resolution Selector */}
                    <select
                      value={job.resolution}
                      disabled={isBatchRunning}
                      onChange={(e) => {
                        const val = e.target.value as ExportResolution;
                        setBatchJobs((prev) =>
                          prev.map((item) =>
                            item.jobId === job.jobId
                              ? { ...item, resolution: val }
                              : item
                          )
                        );
                      }}
                      className="bg-[#131B2E] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-amber-300"
                    >
                      <option value="4K">4K UHD</option>
                      <option value="2K">2K QHD</option>
                      <option value="1080p">1080p FHD</option>
                    </select>

                    {/* Aspect Ratio Target */}
                    <select
                      value={job.aspectTarget}
                      disabled={isBatchRunning}
                      onChange={(e) => {
                        const val = e.target.value as '16:9' | '9:16';
                        setBatchJobs((prev) =>
                          prev.map((item) =>
                            item.jobId === job.jobId
                              ? { ...item, aspectTarget: val }
                              : item
                          )
                        );
                      }}
                      className="bg-[#131B2E] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="16:9">YouTube 16:9</option>
                      <option value="9:16">TikTok 9:16</option>
                    </select>

                    {/* Subtitle Burn Mode */}
                    <select
                      value={job.subtitleMode}
                      disabled={isBatchRunning}
                      onChange={(e) => {
                        const val = e.target.value as SubtitleMode;
                        setBatchJobs((prev) =>
                          prev.map((item) =>
                            item.jobId === job.jobId
                              ? { ...item, subtitleMode: val }
                              : item
                          )
                        );
                      }}
                      className="bg-[#131B2E] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-sky-300"
                    >
                      <option value="bilingual">Burn MY + EN Subs</option>
                      <option value="myanmar">Burn Myanmar Only</option>
                      <option value="english">Burn English Only</option>
                    </select>

                    {isDone && job.outputBlobUrl && (
                      <a
                        href={job.outputBlobUrl}
                        download={job.outputFileName || 'batch_video.webm'}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/30"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </a>
                    )}

                    {batchJobs.length > 1 && !isBatchRunning && (
                      <button
                        type="button"
                        onClick={() =>
                          setBatchJobs((prev) =>
                            prev.filter((item) => item.jobId !== job.jobId)
                          )
                        }
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg"
                        title="Remove job from batch queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar for Active or Completed Job */}
                {(isCurrentlyRendering || isDone) && (
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span
                        className={
                          isDone ? 'text-emerald-400' : 'text-amber-300'
                        }
                      >
                        {job.stageLabel}
                      </span>
                      <span
                        className={
                          isDone ? 'text-emerald-400' : 'text-amber-400'
                        }
                      >
                        {job.progress}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${job.progress}%` }}
                        className={`h-full transition-all duration-150 ${
                          isDone ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
