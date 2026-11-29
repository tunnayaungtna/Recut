/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signOut,
  collection,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  query,
  where,
  onSnapshot,
  OperationType,
  handleFirestoreError,
} from './firebase';
import {
  INITIAL_PROJECTS,
  INITIAL_EPISODES,
  RecutProjectData,
  EpisodePart,
  SceneClip,
  SubtitleCue,
  SubtitleMode,
  AspectRatioMode,
  ExportResolution,
  VisualKey,
  DEFAULT_COPYRIGHT_SHIELD,
  APP_LOGO_IMAGE,
  cleanDisplayMovieTitle,
  toMyanmarNumber,
  formatCinemaTimecode,
  formatDurationHumanMy,
  calculateAutoPartCount,
  buildEpisodePartsForMovie,
} from './types';
import {
  getAllOfflineProjects,
  saveProjectToOfflineVault,
  removeOfflineProject,
} from './utils/offlineVault';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';
import { CinemaMonitor } from './components/CinemaMonitor';
import { TimelineEditor } from './components/TimelineEditor';
import { SubtitleStudioPanel } from './components/SubtitleStudioPanel';
import { AiRecutLabPanel } from './components/AiRecutLabPanel';
import { CopyrightShieldPanel } from './components/CopyrightShieldPanel';
import { AutoEpisodeFactoryPanel } from './components/AutoEpisodeFactoryPanel';
import { CloudOfflineExportPanel } from './components/CloudOfflineExportPanel';
import {
  KeyboardShortcutManager,
  ShortcutActionId,
  ShortcutBinding,
  loadSavedShortcuts,
} from './components/KeyboardShortcutManager';
import { generateProjectAudioWaveform } from './utils/audioWaveform';
import {
  Cloud,
  HardDrive,
  Wand2,
  Film,
  Languages,
  CheckCircle2,
  Plus,
  ShieldCheck,
  Zap,
  Layers,
  Keyboard,
  Upload,
} from 'lucide-react';

type ActiveWorkspaceTab =
  | 'studio'
  | 'auto-episodes'
  | 'copyright-shield'
  | 'subtitles'
  | 'ai-lab'
  | 'vault'
  | 'export';

export default function App() {
  const [activeTab, setActiveTab] =
    useState<ActiveWorkspaceTab>('auto-episodes');
  const [projects, setProjects] = useState<RecutProjectData[]>(INITIAL_PROJECTS);
  const [activeProjectId, setActiveProjectId] = useState<string>(
    INITIAL_PROJECTS[0].id
  );
  const [offlineCachedIds, setOfflineCachedIds] = useState<string[]>([
    INITIAL_PROJECTS[0].id,
    INITIAL_PROJECTS[1].id,
  ]);

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedCueId, setSelectedCueId] = useState<string | null>(null);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [customVideoName, setCustomVideoName] = useState<string | null>(null);
  const [customVideoDuration, setCustomVideoDuration] = useState<number>(0);

  // Firebase Auth & Cloud Sync states
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  // Keyboard Shortcut Manager state
  const [isShortcutModalOpen, setIsShortcutModalOpen] =
    useState<boolean>(false);
  const [shortcutsEnabled, setShortcutsEnabled] = useState<boolean>(true);
  const [shortcutBindings, setShortcutBindings] = useState<ShortcutBinding[]>(
    () => loadSavedShortcuts()
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const globalVideoInputRef = useRef<HTMLInputElement | null>(null);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0];

  const shield = activeProject.copyrightShield || DEFAULT_COPYRIGHT_SHIELD;
  const activeEpisodes =
    activeProject.episodes && activeProject.episodes.length > 0
      ? activeProject.episodes
      : INITIAL_EPISODES;

  const totalDuration =
    activeProject.scenes.length > 0
      ? Math.max(...activeProject.scenes.map((s) => s.endSec), 12)
      : 24;

  const showNotice = (msg: string) => {
    setToastNotice(msg);
    setTimeout(() => setToastNotice(null), 4200);
  };

  // Load offline cached projects from IndexedDB on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const stored = await getAllOfflineProjects();
        if (!mounted) return;
        if (stored.length === 0) {
          for (const initProj of INITIAL_PROJECTS) {
            await saveProjectToOfflineVault(initProj);
          }
          setOfflineCachedIds(INITIAL_PROJECTS.map((p) => p.id));
        } else {
          setOfflineCachedIds(stored.map((p) => p.id));
          setProjects((prev) => {
            const map = new Map<string, RecutProjectData>();
            prev.forEach((p) => map.set(p.id, p));
            stored.forEach((p) => {
              const effectiveDur =
                p.sourceVideoDurationSec && p.sourceVideoDurationSec > 720
                  ? p.sourceVideoDurationSec
                  : 3600;
              const effectiveEpisodes =
                p.episodes && p.episodes.length > 4
                  ? p.episodes
                  : buildEpisodePartsForMovie({
                      movieTitle: p.title,
                      partDurationMin: p.partDurationMin || 3,
                      sourceVideoDurationSec: effectiveDur,
                    });
              map.set(p.id, {
                ...p,
                isOfflineCached: true,
                partDurationMin: p.partDurationMin || 3,
                sourceVideoDurationSec: effectiveDur,
                episodes: effectiveEpisodes,
              });
            });
            return Array.from(map.values());
          });
        }
      } catch (e) {
        console.warn('IndexedDB initialization warning:', e);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Firestore real-time cloud projects subscription for authenticated user
  useEffect(() => {
    if (!isAuthReady || !currentUser) return;

    const path = 'recut_projects';
    const q = query(
      collection(db, path),
      where('ownerId', '==', currentUser.uid)
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const cloudList: RecutProjectData[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          try {
            const parsedScenes = JSON.parse(d.scenesJson || '[]') as SceneClip[];
            const parsedSubtitles = JSON.parse(
              d.subtitlesJson || '[]'
            ) as SubtitleCue[];
            cloudList.push({
              id: docSnap.id,
              ownerId: d.ownerId,
              ownerName: d.ownerName,
              title: d.title,
              genre: d.genre,
              aspectRatio: d.aspectRatio,
              colorLut: d.colorLut,
              subtitleMode: d.subtitleMode,
              recutSummaryMy: d.recutSummaryMy,
              recutSummaryEn: d.recutSummaryEn,
              scenes: parsedScenes,
              subtitles: parsedSubtitles,
              resolution: d.resolution,
              status: d.status,
              updatedAtIso: new Date().toISOString(),
              copyrightShield: { ...DEFAULT_COPYRIGHT_SHIELD, enabled: true },
              activePartNumber: 1,
              activePartLabelMy: 'အပိုင်း (၁)',
              activePartLabelEn: 'PART 01',
              partDurationMin: 3,
              sourceVideoDurationSec: 3600,
              episodes: buildEpisodePartsForMovie({
                movieTitle: d.title || 'Movie Recut',
                partDurationMin: 3,
                sourceVideoDurationSec: 3600,
              }),
            });
          } catch (err) {
            console.warn('Failed to parse cloud project JSON:', err);
          }
        });

        if (cloudList.length > 0) {
          setProjects((prev) => {
            const map = new Map<string, RecutProjectData>();
            prev.forEach((p) => map.set(p.id, p));
            cloudList.forEach((p) => map.set(p.id, p));
            return Array.from(map.values());
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, [isAuthReady, currentUser]);

  // Playback RAF Loop (for synthetic scene stills or when no custom video is driving the clock)
  useEffect(() => {
    if (!isPlaying) return;
    if (customVideoUrl && activeTab === 'studio') return;
    let lastTime = performance.now();
    let frameId: number;
    const speedFactor = shield.enabled ? shield.speedCadenceRamp : 1.0;

    const tick = (now: number) => {
      const deltaSec = ((now - lastTime) / 1000) * speedFactor;
      lastTime = now;
      setCurrentTime((prev) => {
        const next = prev + deltaSec;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [
    isPlaying,
    totalDuration,
    shield.enabled,
    shield.speedCadenceRamp,
    customVideoUrl,
    activeTab,
  ]);

  const updateActiveProject = (
    updater: (proj: RecutProjectData) => RecutProjectData
  ) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== activeProject.id) return p;
        const next = updater(p);
        // Keep active episode inside episodes array synchronized when scenes/subtitles change
        if (next.episodes && next.episodes.length > 0 && next.activePartNumber) {
          next.episodes = next.episodes.map((ep) =>
            ep.partNumber === next.activePartNumber
              ? {
                  ...ep,
                  scenes: next.scenes,
                  subtitles: next.subtitles,
                }
              : ep
          );
        }
        return next;
      })
    );
  };

  // Load a specific episode part into the Program Monitor & Timeline (only switch to 'studio' when navigateToStudio is true)
  const handleLoadEpisodePartIntoMonitor = (
    allEps: EpisodePart[],
    ep: EpisodePart,
    targetAspect?: AspectRatioMode,
    navigateToStudio = false
  ) => {
    updateActiveProject((p) => ({
      ...p,
      episodes: allEps,
      activePartNumber: ep.partNumber,
      activePartLabelMy: ep.partLabelMy,
      activePartLabelEn: ep.partLabelEn,
      activePartStartSec: ep.sourceStartSec ?? 0,
      activePartEndSec: ep.sourceEndSec ?? (ep.clipDurationSec || 180),
      scenes: ep.scenes,
      subtitles: ep.subtitles,
      aspectRatio: targetAspect || p.aspectRatio,
      copyrightShield: { ...DEFAULT_COPYRIGHT_SHIELD, enabled: true },
    }));
    setCurrentTime(0);
    setIsPlaying(false);
    if (navigateToStudio) {
      setActiveTab('studio');
      showNotice(
        `${ep.partLabelMy} (${ep.sourceTimeRange}) ကို Recut Studio Monitor ထဲသို့ ထည့်သွင်းပြီးပါပြီ။ Play နှိပ်၍ ကြည့်ရှုနိုင်ပါသည်။`
      );
    }
  };

  // Instant 1-Click All-in-One Anti-Copyright Shield Activator from anywhere in Studio
  const handleInstantOneClickCopyrightShield = () => {
    const currentlyEnabled = shield.enabled;
    if (currentlyEnabled) {
      updateActiveProject((p) => ({
        ...p,
        copyrightShield: { ...shield, enabled: false },
      }));
      showNotice('Copyright Shield paused — showing raw original frame.');
      return;
    }

    const segmentedScenes: SceneClip[] = [];
    activeProject.scenes.forEach((sc, idx) => {
      const dur = sc.endSec - sc.startSec;
      if (dur <= 4.5) {
        segmentedScenes.push({
          ...sc,
          mirrorFlip: idx % 2 === 0,
          aiNote: `Shield Safe (${dur.toFixed(1)}s) · Mirror + 107% Crop`,
        });
      } else {
        const mid = Number((sc.startSec + dur / 2).toFixed(1));
        segmentedScenes.push(
          {
            ...sc,
            id: `${sc.id}_a`,
            title: `${sc.title} [A]`,
            endSec: mid,
            mirrorFlip: true,
            cameraMotion: 'zoom-in',
            aiNote: 'Auto-Split <4s · Mirrored Hash Evasion',
          },
          {
            ...sc,
            id: `${sc.id}_b`,
            title: `${sc.title} [B]`,
            startSec: mid,
            mirrorFlip: false,
            cameraMotion: 'dramatic-push',
            aiNote: 'Auto-Split <4s · 107% Dynamic Crop',
          }
        );
      }
    });

    updateActiveProject((p) => ({
      ...p,
      colorLut: 'shield-fairuse-grade',
      scenes: segmentedScenes,
      copyrightShield: {
        ...DEFAULT_COPYRIGHT_SHIELD,
        enabled: true,
      },
    }));

    showNotice(
      '1-Click Copyright Shield Activated: Mirror Flip + 107% Dynamic Crop + 1.04x Speed + Pitch Shift + <4s Fair-Use Cuts applied!'
    );
  };

  // Timeline Split at Playhead (or snapped audio peak)
  const handleSplitSceneAtPlayhead = (overrideSplitSec?: number) => {
    const splitTime =
      typeof overrideSplitSec === 'number' ? overrideSplitSec : currentTime;

    const targetScene = activeProject.scenes.find(
      (s) => splitTime > s.startSec + 0.5 && splitTime < s.endSec - 0.5
    );
    if (!targetScene) {
      showNotice(
        'Move the playhead at least 0.5s inside a scene clip to split it.'
      );
      return;
    }

    const splitPoint = Number(splitTime.toFixed(2));
    const firstHalf: SceneClip = {
      ...targetScene,
      endSec: splitPoint,
    };
    const secondHalf: SceneClip = {
      ...targetScene,
      id: `sc_${Date.now()}`,
      title: `${targetScene.title} (Part B)`,
      startSec: splitPoint,
      cameraMotion:
        targetScene.cameraMotion === 'zoom-in' ? 'dramatic-push' : 'zoom-in',
    };

    const nextScenes: SceneClip[] = [];
    activeProject.scenes.forEach((s) => {
      if (s.id === targetScene.id) {
        nextScenes.push(firstHalf, secondHalf);
      } else {
        nextScenes.push(s);
      }
    });

    updateActiveProject((p) => ({ ...p, scenes: nextScenes }));
    showNotice(`Razor Split "${targetScene.title}" at ${splitPoint}s`);
  };

  // Execute any NLE Keyboard Shortcut Action
  const executeShortcutAction = (actionId: ShortcutActionId) => {
    const FRAME_STEP = 1 / 24; // 1 frame at 24fps (~0.0417s)

    switch (actionId) {
      case 'PLAY_PAUSE': {
        if (activeTab !== 'studio') setActiveTab('studio');
        setIsPlaying((prev) => {
          const next = !prev;
          showNotice(
            next
              ? `[Space] Playing Monitor at ${currentTime.toFixed(2)}s`
              : `[Space] Paused Monitor at ${currentTime.toFixed(2)}s`
          );
          return next;
        });
        break;
      }
      case 'SPLIT_CLIP': {
        if (activeTab !== 'studio' && activeTab !== 'subtitles') {
          setActiveTab('studio');
        }
        handleSplitSceneAtPlayhead();
        break;
      }
      case 'PREV_FRAME': {
        setIsPlaying(false);
        setCurrentTime((prev) => {
          const next = Math.max(0, Number((prev - FRAME_STEP).toFixed(3)));
          showNotice(`[←] Previous Frame: ${next.toFixed(2)}s (-1f)`);
          return next;
        });
        break;
      }
      case 'NEXT_FRAME': {
        setIsPlaying(false);
        setCurrentTime((prev) => {
          const next = Math.min(
            totalDuration,
            Number((prev + FRAME_STEP).toFixed(3))
          );
          showNotice(`[→] Next Frame: ${next.toFixed(2)}s (+1f)`);
          return next;
        });
        break;
      }
      case 'STEP_BACK_1S': {
        setCurrentTime((prev) => {
          const next = Math.max(0, Number((prev - 1.0).toFixed(2)));
          showNotice(`[-1.0s] Playhead at ${next.toFixed(2)}s`);
          return next;
        });
        break;
      }
      case 'STEP_FORWARD_1S': {
        setCurrentTime((prev) => {
          const next = Math.min(totalDuration, Number((prev + 1.0).toFixed(2)));
          showNotice(`[+1.0s] Playhead at ${next.toFixed(2)}s`);
          return next;
        });
        break;
      }
      case 'JUMP_NEXT_PEAK': {
        const { peaks } = generateProjectAudioWaveform(activeProject, 180);
        const nextPeak =
          peaks.find((p) => p.timeSec > currentTime + 0.12) || peaks[0];
        if (nextPeak) {
          setIsPlaying(false);
          setCurrentTime(nextPeak.timeSec);
          showNotice(
            `[Peak Snap] Aligned to ${nextPeak.label} at ${nextPeak.timeSec.toFixed(2)}s (${nextPeak.dbLabel})`
          );
        }
        break;
      }
      case 'TOGGLE_SHIELD': {
        handleInstantOneClickCopyrightShield();
        break;
      }
      case 'TOGGLE_SHORTCUT_MODAL': {
        setIsShortcutModalOpen((prev) => !prev);
        break;
      }
    }
  };

  // Global NLE Keyboard Shortcut Listener
  useEffect(() => {
    if (!shortcutsEnabled) return;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Do not trigger when user is typing in an input, textarea, select, or contentEditable
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Also support '?' to toggle the shortcut modal
      if (e.key === '?') {
        e.preventDefault();
        setIsShortcutModalOpen((prev) => !prev);
        return;
      }

      const matched = shortcutBindings.find(
        (b) =>
          b.keyCode === e.code ||
          (b.keyCode === 'Space' && e.key === ' ')
      );

      if (matched) {
        e.preventDefault();
        executeShortcutAction(matched.id);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  });

  const handleAddScene = (visualKey: VisualKey) => {
    const startSec = totalDuration;
    const endSec = startSec + 4;
    const titles: Record<VisualKey, string> = {
      noir: 'Neo-Noir Rain Street Cut',
      pagoda: 'Bagan Sunrise Anamorphic Cut',
      alley: 'Yangon Lantern Night Market Cut',
      scifi: 'Twilight Planet Horizon Cut',
    };
    const newScene: SceneClip = {
      id: `sc_${Date.now()}`,
      title: `${String(activeProject.scenes.length + 1).padStart(2, '0')}. ${titles[visualKey]}`,
      startSec,
      endSec,
      visualKey,
      cameraMotion: 'zoom-in',
      aiNote: 'Fair-Use 4.0s Safe Cut',
    };
    updateActiveProject((p) => ({
      ...p,
      scenes: [...p.scenes, newScene],
    }));
    showNotice(`Added 4.0s "${titles[visualKey]}" scene clip to timeline.`);
  };

  const handleDeleteScene = (sceneId: string) => {
    if (activeProject.scenes.length <= 1) return;
    const filtered = activeProject.scenes.filter((s) => s.id !== sceneId);
    let cursor = 0;
    const repacked = filtered.map((s) => {
      const dur = Math.max(2, s.endSec - s.startSec);
      const item = { ...s, startSec: cursor, endSec: cursor + dur };
      cursor += dur;
      return item;
    });
    updateActiveProject((p) => ({ ...p, scenes: repacked }));
    if (currentTime > cursor) setCurrentTime(0);
  };

  const handleCreateNewBlankProject = () => {
    const newId = `proj_${Date.now()}`;
    const newProj: RecutProjectData = {
      ...INITIAL_PROJECTS[0],
      id: newId,
      ownerId: currentUser?.uid || 'local_studio',
      ownerName: currentUser?.displayName || 'Cinema Editor',
      title: `New Myanmar-English Recut #${projects.length + 1}`,
      status: 'draft',
      updatedAtIso: new Date().toISOString(),
    };
    setProjects((prev) => [newProj, ...prev]);
    setActiveProjectId(newId);
    setCurrentTime(0);
    showNotice(
      'ပရောဂျက်အသစ် ဖန်တီးပြီးပါပြီ။ "Video အသစ်ထည့်ရန်" ကိုနှိပ်၍ ဗီဒီယိုဖိုင် ရွေးချယ်နိုင်ပါသည်။'
    );
  };

  // Synchronize detected real video duration from any <video> element and auto-slice into 3-min (or custom min) episodes
  const applyVideoDurationAndSliceEpisodes = (
    detectedDurationSec: number,
    videoTitleOverride?: string,
    fileNameOverride?: string,
    customPartDurationMin?: number
  ) => {
    const safeDur =
      detectedDurationSec > 0 && Number.isFinite(detectedDurationSec)
        ? detectedDurationSec
        : 180;
    setCustomVideoDuration(safeDur);

    const activePartMin =
      customPartDurationMin || activeProject.partDurationMin || 3;
    const targetTitle =
      videoTitleOverride ||
      cleanDisplayMovieTitle(activeProject.title) ||
      'Uploaded Movie Recut';
    const displayFileName =
      fileNameOverride || customVideoName || `${targetTitle}.mp4`;

    const updatedEpisodes = buildEpisodePartsForMovie({
      movieTitle: targetTitle,
      partDurationMin: activePartMin,
      sourceVideoDurationSec: safeDur,
    });

    const partCount = updatedEpisodes.length;
    const firstEp = updatedEpisodes[0];
    const durationDesc = formatDurationHumanMy(safeDur);

    updateActiveProject((p) => ({
      ...p,
      title: targetTitle,
      partDurationMin: activePartMin,
      sourceVideoDurationSec: safeDur,
      recutSummaryMy: `"${targetTitle}" [စုစုပေါင်းကြာချိန် ${durationDesc}] ကို တစ်ပိုင်းလျှင် ${toMyanmarNumber(activePartMin)} မိနစ်စီဖြင့် စုစုပေါင်း အပိုင်း (${toMyanmarNumber(partCount)}) ပိုင်း [အပိုင်း (၁) မှ အပိုင်း (${toMyanmarNumber(partCount)}) အထိ] အလိုအလျောက် ပိုင်းဖြတ်ပြီး မြန်မာ + English စာတန်းထိုးနှင့် Copyright Shield ထည့်သွင်းထားပါသည်။`,
      recutSummaryEn: `Full movie "${displayFileName}" (${formatCinemaTimecode(safeDur, safeDur >= 3600)}) automatically recut into ${partCount} sequential ${activePartMin}-minute episodes.`,
      episodes: updatedEpisodes,
      activePartNumber: 1,
      activePartLabelMy: firstEp.partLabelMy,
      activePartLabelEn: firstEp.partLabelEn,
      activePartStartSec: firstEp.sourceStartSec ?? 0,
      activePartEndSec: firstEp.sourceEndSec ?? (firstEp.clipDurationSec || 180),
      scenes: firstEp.scenes,
      subtitles: firstEp.subtitles,
      copyrightShield: { ...DEFAULT_COPYRIGHT_SHIELD, enabled: true },
    }));

    showNotice(
      `"${displayFileName}" (${durationDesc}) ကို တစ်ပိုင်းလျှင် ${toMyanmarNumber(activePartMin)} မိနစ်စီဖြင့် စုစုပေါင်း အပိုင်း (${toMyanmarNumber(partCount)}) ပိုင်း အလိုအလျောက် ဖြတ်တောက်ပေးပြီးပါပြီ!`
    );
  };

  // Upload any custom video file (including 1hr, 2hr, 3hr+ full movies) and automatically split into accurate episodes
  const handleUploadCustomVideoFile = (file: File) => {
    if (customVideoUrl) {
      try {
        URL.revokeObjectURL(customVideoUrl);
      } catch {
        // ignore
      }
    }

    const url = URL.createObjectURL(file);
    const cleanedTitle =
      file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim() || 'Uploaded Movie Recut';

    // Immediately estimate duration from file size (or default to 1 hour = 3600s for full movie recuts)
    // so the user immediately gets 20+ parts instead of being stuck on 4 parts while metadata probes
    const sizeEstimatedSec =
      file.size > 20 * 1024 * 1024
        ? Math.max(3600, Math.min(14400, Math.round(file.size / (210 * 1024))))
        : 3600;

    setCustomVideoUrl(url);
    setCustomVideoName(file.name);
    setCurrentTime(0);
    setIsPlaying(false);

    // Apply initial slice right away so the UI immediately reflects 20+ parts
    applyVideoDurationAndSliceEpisodes(
      sizeEstimatedSec,
      cleanedTitle,
      file.name
    );

    // Probe real video duration by attaching an offscreen <video> element to the DOM and calling .load()
    const probeVideo = document.createElement('video');
    probeVideo.preload = 'metadata';
    probeVideo.muted = true;
    probeVideo.playsInline = true;
    probeVideo.style.cssText =
      'position:fixed;left:-9999px;top:0;width:4px;height:4px;opacity:0;pointer-events:none;';
    document.body.appendChild(probeVideo);

    let appliedRealDuration = false;

    const cleanupProbe = () => {
      try {
        probeVideo.removeAttribute('src');
        probeVideo.load();
        probeVideo.remove();
      } catch {
        // ignore
      }
    };

    const tryApplyProbedDuration = () => {
      const dur = probeVideo.duration;
      if (dur && Number.isFinite(dur) && dur > 0) {
        if (!appliedRealDuration) {
          appliedRealDuration = true;
          applyVideoDurationAndSliceEpisodes(dur, cleanedTitle, file.name);
          cleanupProbe();
        }
      }
    };

    probeVideo.onloadedmetadata = tryApplyProbedDuration;
    probeVideo.ondurationchange = tryApplyProbedDuration;
    probeVideo.onloadeddata = tryApplyProbedDuration;
    probeVideo.oncanplay = tryApplyProbedDuration;

    probeVideo.onerror = () => {
      cleanupProbe();
    };

    probeVideo.src = url;
    try {
      probeVideo.load();
    } catch {
      // ignore
    }

    setTimeout(() => {
      if (!appliedRealDuration) {
        tryApplyProbedDuration();
        cleanupProbe();
      }
    }, 8000);
  };

  const handleClearCustomVideo = () => {
    if (customVideoUrl) {
      try {
        URL.revokeObjectURL(customVideoUrl);
      } catch {
        // ignore
      }
    }
    setCustomVideoUrl(null);
    setCustomVideoName(null);
    setCustomVideoDuration(0);
    updateActiveProject((p) => ({
      ...p,
      sourceVideoDurationSec: 0,
      episodes: INITIAL_EPISODES,
      activePartNumber: 1,
      activePartLabelMy: INITIAL_EPISODES[0].partLabelMy,
      activePartLabelEn: INITIAL_EPISODES[0].partLabelEn,
      activePartStartSec: 0,
      activePartEndSec: 180,
      scenes: INITIAL_EPISODES[0].scenes,
      subtitles: INITIAL_EPISODES[0].subtitles,
    }));
    showNotice('ဖိုင်ကို ဖယ်ရှားပြီး မူလ နမူနာပရောဂျက်သို့ ပြန်လည်ပြောင်းလဲထားပါသည်။');
  };

  // Offline Vault handlers
  const handleSaveOffline = async (proj: RecutProjectData) => {
    try {
      await saveProjectToOfflineVault(proj);
      setOfflineCachedIds((prev) =>
        prev.includes(proj.id) ? prev : [...prev, proj.id]
      );
      showNotice(
        `"${proj.title}" saved to Offline Viewing Vault (IndexedDB + PWA Cache).`
      );
    } catch (e) {
      console.error('Offline save error:', e);
    }
  };

  const handleRemoveOffline = async (projectId: string) => {
    try {
      await removeOfflineProject(projectId);
      setOfflineCachedIds((prev) => prev.filter((id) => id !== projectId));
      showNotice('Removed project from local offline cache.');
    } catch (e) {
      console.error('Offline remove error:', e);
    }
  };

  // Firebase Cloud Sync handlers
  const handleSignInGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showNotice('Signed in with Google. Cloud Sync enabled.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showNotice(`Google Sign-In note: ${msg}`);
    }
  };

  const handleSignOutGoogle = async () => {
    await signOut(auth);
    showNotice('Signed out of Cloud Sync.');
  };

  const handleSyncActiveProjectToCloud = async () => {
    if (!currentUser) {
      setActiveTab('vault');
      showNotice('Please sign in with Google to sync your project to Cloud.');
      return;
    }

    setIsSyncingCloud(true);
    const sanitizedId = activeProject.id
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);
    const path = `recut_projects/${sanitizedId}`;

    try {
      const payload = {
        ownerId: currentUser.uid,
        ownerName: (currentUser.displayName || 'Cinema Editor').slice(0, 100),
        title: activeProject.title.slice(0, 160),
        genre: activeProject.genre.slice(0, 80),
        aspectRatio: activeProject.aspectRatio,
        colorLut: activeProject.colorLut.slice(0, 60),
        subtitleMode: activeProject.subtitleMode,
        recutSummaryMy: activeProject.recutSummaryMy.slice(0, 3000),
        recutSummaryEn: activeProject.recutSummaryEn.slice(0, 3000),
        scenesJson: JSON.stringify(activeProject.scenes).slice(0, 25000),
        subtitlesJson: JSON.stringify(activeProject.subtitles).slice(0, 45000),
        resolution: activeProject.resolution,
        status: 'synced' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'recut_projects', sanitizedId), payload);
      updateActiveProject((p) => ({
        ...p,
        id: sanitizedId,
        ownerId: currentUser.uid,
        status: 'synced',
      }));
      showNotice('Synced bilingual project & timeline cuts to Firebase Cloud.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleDeleteCloudProject = async (projectId: string) => {
    if (!currentUser) return;
    const path = `recut_projects/${projectId}`;
    try {
      await deleteDoc(doc(db, 'recut_projects', projectId));
      setProjects((prev) =>
        prev.length > 1 ? prev.filter((p) => p.id !== projectId) : prev
      );
      showNotice('Deleted project from Firebase Cloud.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="flex items-center justify-between gap-8 px-6 py-3.5 border-b border-slate-800/90 bg-[#0D1320]">
          {/* Zone 1: Brand Logo & Wordmark */}
          <a
            href="#auto-episodes"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('auto-episodes');
            }}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-full overflow-hidden border border-amber-400/80 bg-[#0B0F17] flex items-center justify-center shrink-0 shadow-md">
              <img
                src={APP_LOGO_IMAGE}
                alt="CineCut Studio Logo"
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-cover object-top scale-125"
              />
            </span>
            <span>CineCut Studio</span>
          </a>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <a
              href="#auto-episodes"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('auto-episodes');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'auto-episodes'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Auto 3-Min Parts
            </a>
            <a
              href="#studio"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('studio');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'studio'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Recut Studio
            </a>
            <a
              href="#copyright-shield"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('copyright-shield');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'copyright-shield'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Copyright Shield
            </a>
            <a
              href="#subtitles"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('subtitles');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'subtitles'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Subtitles
            </a>
            <a
              href="#vault"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('vault');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'vault'
                  ? 'text-amber-400 underline underline-offset-8 decoration-2'
                  : ''
              }`}
            >
              Offline & Cloud
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setActiveTab('export')}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Export 4K Video
            </button>
          </div>
        </header>

        {/* Secondary Studio Project Context & Quick Episode Part Switcher Bar */}
        <div className="bg-[#111726] border-b border-slate-800/80 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={activeProject.id}
              onChange={(e) => {
                setActiveProjectId(e.target.value);
                setCurrentTime(0);
                setIsPlaying(false);
              }}
              className="bg-[#0B0F17] border border-slate-700 text-xs font-semibold text-white rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {cleanDisplayMovieTitle(p.title)} ({p.resolution} UHD)
                </option>
              ))}
            </select>

            {/* Quick Episode Part Selector: supports unlimited parts with horizontal scroll */}
            <div className="flex items-center gap-1 bg-[#0B0F17] p-0.5 rounded-lg border border-slate-800 overflow-x-auto max-w-md">
              {activeEpisodes.map((ep) => {
                const isSelectedPart =
                  (activeProject.activePartNumber || 1) === ep.partNumber;
                return (
                  <button
                    key={ep.partNumber}
                    onClick={() =>
                      handleLoadEpisodePartIntoMonitor(activeEpisodes, ep)
                    }
                    className={`px-2.5 py-1 text-xs font-myanmar rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      isSelectedPart
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title={`Load ${ep.partLabelMy} (${ep.durationLabel})`}
                  >
                    {ep.partLabelMy}
                  </button>
                );
              })}
            </div>

            <button
              onClick={handleCreateNewBlankProject}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              New Recut
            </button>

            <input
              ref={globalVideoInputRef}
              type="file"
              accept="video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  handleUploadCustomVideoFile(file);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => globalVideoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0 font-myanmar shadow"
            >
              <Upload className="w-3.5 h-3.5" />
              Video အသစ်ထည့်ရန်
            </button>
          </div>

          {/* Right Quick Actions: All-in-One 3-Min Auto-Cut + Copyright Shield + AI Lab + Offline + Cloud */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveTab('auto-episodes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 font-myanmar ${
                activeTab === 'auto-episodes'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              3-Min Auto-Cut & Covers
            </button>

            <button
              onClick={handleInstantOneClickCopyrightShield}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                shield.enabled
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              {shield.enabled
                ? 'Copyright Shield: ON'
                : '1-Click Copyright Safe'}
            </button>

            <button
              onClick={() => setActiveTab('ai-lab')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-400" />
              AI Lab
            </button>

            <button
              onClick={() => setIsShortcutModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Open Keyboard Shortcut Manager (Space, S, ←/→, P)"
            >
              <Keyboard className="w-3.5 h-3.5 text-amber-400" />
              Shortcuts [K]
            </button>

            <PWAInstallButton />

            <button
              onClick={() => handleSaveOffline(activeProject)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
              Save Offline
            </button>

            <button
              onClick={handleSyncActiveProjectToCloud}
              disabled={isSyncingCloud}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Cloud className="w-3.5 h-3.5 text-sky-400" />
              {currentUser ? 'Cloud Sync' : 'Connect Cloud'}
            </button>
          </div>
        </div>

        {/* Mobile Workspace Mode Switcher */}
        <div className="flex md:hidden items-center gap-1 px-4 py-2 bg-[#0D1320] border-b border-slate-800 overflow-x-auto">
          {(
            [
              {
                id: 'auto-episodes',
                label: '3-Min Auto-Cut',
                icon: Layers,
              },
              { id: 'studio', label: 'Recut Studio', icon: Film },
              {
                id: 'copyright-shield',
                label: 'Copyright Shield',
                icon: ShieldCheck,
              },
              { id: 'subtitles', label: 'MY/EN Subtitles', icon: Languages },
              { id: 'ai-lab', label: 'AI Edit Lab', icon: Wand2 },
              { id: 'vault', label: 'Offline & Cloud', icon: HardDrive },
              { id: 'export', label: '4K Export', icon: Cloud },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Notification Toast */}
        {toastNotice && (
          <div className="fixed top-16 right-6 z-50 flex items-center gap-2 bg-[#131B2E] border border-amber-500/60 text-amber-200 px-4 py-2.5 rounded-xl shadow-2xl text-xs font-medium max-w-md">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{toastNotice}</span>
          </div>
        )}

        {/* Main Studio Workspace Content */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
          {activeTab === 'auto-episodes' && (
            <AutoEpisodeFactoryPanel
              project={activeProject}
              customVideoUrl={customVideoUrl}
              customVideoName={customVideoName}
              customVideoDuration={customVideoDuration}
              onUploadCustomVideo={handleUploadCustomVideoFile}
              onClearCustomVideo={handleClearCustomVideo}
              onDetectedVideoDuration={(dur) => {
                if (dur > 0 && Math.abs(dur - customVideoDuration) > 2) {
                  applyVideoDurationAndSliceEpisodes(dur);
                }
              }}
              onManualSetVideoDuration={(manualDurSec, customPartMin) => {
                applyVideoDurationAndSliceEpisodes(
                  manualDurSec,
                  undefined,
                  undefined,
                  customPartMin
                );
              }}
              onChangePartDurationMin={(newMin) => {
                const baseDur =
                  customVideoDuration > 0
                    ? customVideoDuration
                    : activeProject.sourceVideoDurationSec || 0;
                if (baseDur > 0) {
                  applyVideoDurationAndSliceEpisodes(
                    baseDur,
                    undefined,
                    undefined,
                    newMin
                  );
                } else {
                  updateActiveProject((p) => ({
                    ...p,
                    partDurationMin: newMin,
                  }));
                }
              }}
              onUpdateMovieTitle={(newTitle) =>
                updateActiveProject((p) => ({ ...p, title: newTitle }))
              }
              onUpdateProjectEpisodesAndLoadPart={
                handleLoadEpisodePartIntoMonitor
              }
            />
          )}

          {activeTab === 'studio' && (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Left 7 Columns: Program Monitor */}
                <div className="xl:col-span-7">
                  <CinemaMonitor
                    project={activeProject}
                    currentTime={currentTime}
                    isPlaying={isPlaying}
                    onTimeChange={setCurrentTime}
                    onTogglePlay={() => setIsPlaying(!isPlaying)}
                    onSubtitleModeChange={(mode: SubtitleMode) =>
                      updateActiveProject((p) => ({ ...p, subtitleMode: mode }))
                    }
                    onAspectRatioChange={(ratio: AspectRatioMode) =>
                      updateActiveProject((p) => ({ ...p, aspectRatio: ratio }))
                    }
                    onLutChange={(lutId: string) =>
                      updateActiveProject((p) => ({ ...p, colorLut: lutId }))
                    }
                    onQuickActivateCopyrightShield={
                      handleInstantOneClickCopyrightShield
                    }
                    customVideoUrl={customVideoUrl}
                    customVideoName={customVideoName}
                    onUploadCustomVideo={handleUploadCustomVideoFile}
                    onClearCustomVideo={handleClearCustomVideo}
                    onDetectedVideoDuration={(dur) => {
                      if (dur > 0 && Math.abs(dur - customVideoDuration) > 2) {
                        applyVideoDurationAndSliceEpisodes(dur);
                      }
                    }}
                    canvasRef={canvasRef}
                  />
                </div>

                {/* Right 5 Columns: Dual-Language Myanmar & English Subtitle Studio */}
                <div className="xl:col-span-5">
                  <SubtitleStudioPanel
                    project={activeProject}
                    currentTime={currentTime}
                    selectedCueId={selectedCueId}
                    onUpdateSubtitles={(cues) =>
                      updateActiveProject((p) => ({ ...p, subtitles: cues }))
                    }
                    onJumpToTime={(sec) => setCurrentTime(sec)}
                  />
                </div>
              </div>

              {/* Bottom Full-Width Multi-Track NLE Timeline */}
              <TimelineEditor
                project={activeProject}
                currentTime={currentTime}
                onTimeChange={setCurrentTime}
                onSplitSceneAtPlayhead={handleSplitSceneAtPlayhead}
                onAddScene={handleAddScene}
                onDeleteScene={handleDeleteScene}
                onSelectCueId={(id) => setSelectedCueId(id)}
              />
            </>
          )}

          {activeTab === 'copyright-shield' && (
            <CopyrightShieldPanel
              project={activeProject}
              onUpdateShieldAndProject={(updates) => {
                updateActiveProject((p) => ({
                  ...p,
                  copyrightShield: updates.copyrightShield,
                  scenes: updates.scenes || p.scenes,
                  subtitles: updates.subtitles || p.subtitles,
                  aspectRatio: updates.aspectRatio || p.aspectRatio,
                  colorLut: updates.colorLut || p.colorLut,
                }));
              }}
            />
          )}

          {activeTab === 'subtitles' && (
            <div className="space-y-5">
              <SubtitleStudioPanel
                project={activeProject}
                currentTime={currentTime}
                selectedCueId={selectedCueId}
                onUpdateSubtitles={(cues) =>
                  updateActiveProject((p) => ({ ...p, subtitles: cues }))
                }
                onJumpToTime={(sec) => {
                  setCurrentTime(sec);
                }}
              />
              <TimelineEditor
                project={activeProject}
                currentTime={currentTime}
                onTimeChange={setCurrentTime}
                onSplitSceneAtPlayhead={handleSplitSceneAtPlayhead}
                onAddScene={handleAddScene}
                onDeleteScene={handleDeleteScene}
                onSelectCueId={(id) => setSelectedCueId(id)}
              />
            </div>
          )}

          {activeTab === 'ai-lab' && (
            <AiRecutLabPanel
              project={activeProject}
              customVideoName={customVideoName}
              onUploadCustomVideo={handleUploadCustomVideoFile}
              onApplyGeneratedRecut={(generated) => {
                updateActiveProject((p) => ({
                  ...p,
                  title: generated.title,
                  genre: generated.genre,
                  recutSummaryMy: generated.recutSummaryMy,
                  recutSummaryEn: generated.recutSummaryEn,
                  scenes: generated.scenes,
                  subtitles: generated.subtitles,
                }));
                setCurrentTime(0);
              }}
            />
          )}

          {(activeTab === 'vault' || activeTab === 'export') && (
            <CloudOfflineExportPanel
              activeSection={activeTab === 'vault' ? 'vault' : 'export'}
              project={activeProject}
              allProjects={projects}
              offlineCachedIds={offlineCachedIds}
              currentUser={currentUser}
              isSyncingCloud={isSyncingCloud}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onSyncProjectToCloud={handleSyncActiveProjectToCloud}
              onSaveProjectOffline={handleSaveOffline}
              onRemoveProjectOffline={handleRemoveOffline}
              onSelectProject={(proj) => {
                setActiveProjectId(proj.id);
                setCurrentTime(0);
                setActiveTab('studio');
              }}
              onDeleteCloudProject={handleDeleteCloudProject}
              onChangeResolution={(res: ExportResolution) =>
                updateActiveProject((p) => ({ ...p, resolution: res }))
              }
              customVideoUrl={customVideoUrl}
            />
          )}
        </main>

        <KeyboardShortcutManager
          isOpen={isShortcutModalOpen}
          onClose={() => setIsShortcutModalOpen(false)}
          bindings={shortcutBindings}
          shortcutsEnabled={shortcutsEnabled}
          onToggleShortcutsEnabled={setShortcutsEnabled}
          onUpdateBindings={setShortcutBindings}
          onExecuteAction={executeShortcutAction}
        />

        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
