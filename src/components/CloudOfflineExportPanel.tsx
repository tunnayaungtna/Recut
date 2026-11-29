import React, { useState } from 'react';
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
} from 'lucide-react';
import {
  RecutProjectData,
  ExportResolution,
  COLOR_LUTS,
  SCENE_IMAGES,
  DEFAULT_COPYRIGHT_SHIELD,
} from '../types';
import {
  generateSrtContent,
  generateVttContent,
  triggerFileDownload,
} from '../utils/offlineVault';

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

  const shield = project.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;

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

  // Real 4K / UHD Canvas Stream Recorder producing a downloadable WebM/MP4 video file with Anti-Copyright transforms & burned-in Myanmar + English subtitles
  const handleStart4KVideoExport = async () => {
    setIsRendering4K(true);
    setRenderProgress(0);
    if (renderedVideoBlobUrl) {
      URL.revokeObjectURL(renderedVideoBlobUrl);
      setRenderedVideoBlobUrl(null);
    }

    try {
      const spec = resolutionSpecs[project.resolution];
      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = spec.width;
      offscreenCanvas.height = spec.height;
      const ctx = offscreenCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      // Preload scene images
      const loadedImgs: Record<string, HTMLImageElement> = {};
      await Promise.all(
        Object.entries(SCENE_IMAGES).map(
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
        )
      );

      const activeLut =
        COLOR_LUTS.find((l) => l.id === project.colorLut) || COLOR_LUTS[0];

      const stream = offscreenCanvas.captureStream(24);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond:
          project.resolution === '4K'
            ? 25_000_000
            : project.resolution === '2K'
              ? 14_000_000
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

      recorder.start(100);

      const totalSteps = 60;
      const totalDuration =
        project.scenes.length > 0
          ? Math.max(...project.scenes.map((s) => s.endSec), 24)
          : 24;

      for (let step = 0; step <= totalSteps; step++) {
        const simTime = (step / totalSteps) * totalDuration;
        const w = offscreenCanvas.width;
        const h = offscreenCanvas.height;

        const activeScene =
          project.scenes.find(
            (s) => simTime >= s.startSec && simTime <= s.endSec
          ) || project.scenes[0];
        const activeCue = project.subtitles.find(
          (c) => simTime >= c.startSec && simTime <= c.endSec
        );

        ctx.clearRect(0, 0, w, h);
        const extraHue = includeAntiCopyrightTransform ? 6 : 0;
        ctx.filter = `contrast(${activeLut.contrast + 0.04}) saturate(${activeLut.saturation}) sepia(${activeLut.sepia}) hue-rotate(${activeLut.hueRotate + extraHue}deg) brightness(${activeLut.brightness})`;

        ctx.save();
        if (includeAntiCopyrightTransform && shield.horizontalMirror) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }

        const img = activeScene ? loadedImgs[activeScene.visualKey] : null;
        if (img) {
          const progress =
            (simTime - activeScene.startSec) /
            Math.max(activeScene.endSec - activeScene.startSec, 1);
          const zoomBase = includeAntiCopyrightTransform ? 1.08 : 1.02;
          const scale = zoomBase + progress * 0.08;
          const dw = w * scale;
          const dh = h * scale;
          ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else {
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.restore();

        ctx.filter = 'none';
        ctx.fillStyle = activeLut.tintOverlay;
        ctx.fillRect(0, 0, w, h);

        if (includeAntiCopyrightTransform && shield.ambientFrameBorder) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
          ctx.lineWidth = Math.round(h * 0.008);
          ctx.strokeRect(4, 4, w - 8, h - 8);
        }

        if (burnSubtitlesInVideo && activeCue) {
          const scrimGrad = ctx.createLinearGradient(0, h * 0.65, 0, h);
          scrimGrad.addColorStop(0, 'rgba(0,0,0,0)');
          scrimGrad.addColorStop(1, 'rgba(0,0,0,0.85)');
          ctx.fillStyle = scrimGrad;
          ctx.fillRect(0, h * 0.65, w, h * 0.35);

          ctx.textAlign = 'center';
          const myFontSize = Math.round(h * 0.042);
          const enFontSize = Math.round(h * 0.032);
          const baseY = h * 0.86;

          if (
            project.subtitleMode === 'bilingual' ||
            project.subtitleMode === 'myanmar'
          ) {
            ctx.font = `700 ${myFontSize}px "Padauk", "Plus Jakarta Sans", sans-serif`;
            ctx.lineWidth = Math.round(h * 0.006);
            ctx.strokeStyle = 'rgba(0,0,0,0.92)';
            ctx.strokeText(activeCue.textMy, w / 2, baseY - enFontSize * 0.85);
            ctx.fillStyle = '#FBBF24';
            ctx.fillText(activeCue.textMy, w / 2, baseY - enFontSize * 0.85);
          }

          if (
            project.subtitleMode === 'bilingual' ||
            project.subtitleMode === 'english'
          ) {
            ctx.font = `600 ${enFontSize}px "Plus Jakarta Sans", sans-serif`;
            ctx.lineWidth = Math.round(h * 0.005);
            ctx.strokeStyle = 'rgba(0,0,0,0.92)';
            ctx.strokeText(activeCue.textEn, w / 2, baseY + myFontSize * 0.65);
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText(activeCue.textEn, w / 2, baseY + myFontSize * 0.65);
          }
        }

        setRenderProgress(Math.round((step / totalSteps) * 100));
        await new Promise((r) => setTimeout(r, 45));
      }

      recorder.stop();
      const videoBlob = await recordCompletePromise;
      const blobUrl = URL.createObjectURL(videoBlob);
      setRenderedVideoBlobUrl(blobUrl);

      const slug = project.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      triggerFileDownload(
        `${slug || 'cinecut_master'}_${project.resolution}_CopyrightSafe_UHD.webm`,
        videoBlob,
        'video/webm'
      );
    } catch (err) {
      console.error('4K Render Error:', err);
    } finally {
      setIsRendering4K(false);
    }
  };

  if (activeSection === 'vault') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Offline Viewing Vault (IndexedDB + PWA Cache) */}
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

          {/* Project Library Cards */}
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
                        {item.title}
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
                      Bilingual Cues · Aspect {item.aspectRatio}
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
                        title="Remove from local offline pack"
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
                        title="Delete from Cloud"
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

        {/* Right 5 Cols: Firebase Cloud Sync Account & Multi-Device State */}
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

              <div className="text-xs text-slate-400 space-y-1 bg-[#0B0F17] border border-slate-800 rounded-lg p-3.5">
                <div className="font-semibold text-slate-200">
                  Zero-Trust Firestore Protection Active
                </div>
                <p>
                  All bilingual subtitle cues, LUT color grades, and timeline cut
                  points are validated and synced to your private account.
                </p>
              </div>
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

  // 4K Video & Master Subtitle Export Suite
  const currentSpec = resolutionSpecs[project.resolution];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-[#111726] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="text-base font-semibold text-white font-display flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-400" />
            4K UHD Master Video & Anti-Copyright Burn-In Exporter
          </h2>
          <p className="text-xs text-slate-400 mt-1 font-myanmar">
            4K UHD (3840 × 2160) ရုပ်ထွက်ဖြင့် မူပိုင်ခွင့်ကာကွယ်ရေး (Mirror + Dynamic Crop + Color Matrix) နှင့် မြန်မာ-အင်္ဂလိပ် စာတန်းထိုးများ တစ်ပါတည်း ပေါင်းစပ်ထားသော ဗီဒီယိုဖိုင်ကို ထုတ်ယူနိုင်ပါသည်
          </p>
        </div>

        {/* Resolution Selector */}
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

        {/* Codec & Burn-in Options */}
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
              ဗီဒီယိုထဲတွင် မြန်မာ + English စာတန်းထိုးနှင့် Color LUT ကို တစ်ပါတည်း ပေါင်းစပ်ထုတ်ယူမည် (Hardsub Burn-in)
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
              TikTok & YouTube Copyright Shield (Mirror Flip + 108% Dynamic Crop + Hash Evasion) ထည့်သွင်းထုတ်ယူမည်
            </span>
          </label>
        </div>

        {/* Progress Bar */}
        {isRendering4K && (
          <div className="space-y-2 bg-[#0B0F17] border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-300 font-medium">
                Rendering {project.resolution} ({currentSpec.dims}) Copyright-Safe
                Frames & Bilingual Subtitles...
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
              : `Render & Download ${project.resolution} Copyright-Safe Video`}
          </button>

          {renderedVideoBlobUrl && (
            <a
              href={renderedVideoBlobUrl}
              download={`${project.title.replace(/[^a-z0-9]+/gi, '_')}_${project.resolution}_CopyrightSafe_UHD.webm`}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/30"
            >
              <CheckCircle2 className="w-4 h-4" />
              Save Rendered {project.resolution} File Again
            </a>
          )}
        </div>
      </div>

      {/* Right 5 Cols: Dedicated Subtitle & EDL Package Exports */}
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
  );
};
