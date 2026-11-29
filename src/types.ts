import logoEmblemUrl from './assets/images/cinecut_studio_logo_emblem_1795932552018.jpg';
import sceneNoirUrl from './assets/images/cinema_scene_noir_rain_1795930013496.jpg';
import scenePagodaUrl from './assets/images/cinema_scene_golden_pagoda_1795930014900.jpg';
import sceneScifiUrl from './assets/images/cinema_scene_scifi_horizon_1795930016236.jpg';
import sceneAlleyUrl from './assets/images/cinema_scene_cyber_alley_1795930020899.jpg';

export type VisualKey = 'noir' | 'pagoda' | 'scifi' | 'alley';

export type SubtitleMode = 'bilingual' | 'myanmar' | 'english';
export type AspectRatioMode = '16:9' | '2.39:1' | '9:16' | '4:3';
export type ExportResolution = '4K' | '2K' | '1080p';

export interface SceneClip {
  id: string;
  title: string;
  startSec: number;
  endSec: number;
  visualKey: VisualKey;
  cameraMotion: 'zoom-in' | 'pan-right' | 'zoom-out' | 'dramatic-push';
  aiNote: string;
  mirrorFlip?: boolean;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  speaker: string;
  textMy: string;
  textEn: string;
}

export interface ColorLutPreset {
  id: string;
  name: string;
  nameMy: string;
  contrast: number;
  saturation: number;
  sepia: number;
  hueRotate: number;
  brightness: number;
  tintOverlay: string;
}

export interface CopyrightShieldConfig {
  enabled: boolean;
  targetPlatform: 'tiktok' | 'youtube' | 'facebook' | 'universal';
  horizontalMirror: boolean;
  dynamicZoomJitter: boolean;
  speedCadenceRamp: number;
  colorMatrixShift: boolean;
  ambientFrameBorder: boolean;
  audioPitchShiftSemitones: number;
  bgmDuckingDb: number;
  channelWatermark: string;
  fairUseDisclaimerOverlay: boolean;
  maxContinuousClipSec: number;
}

export interface EpisodePart {
  partNumber: number;
  partLabelMy: string; // e.g., "အပိုင်း (၁)"
  partLabelEn: string; // e.g., "PART 01"
  episodeTitleMy: string;
  episodeTitleEn: string;
  coverHookMy: string;
  coverHookEn: string;
  durationLabel: string; // e.g., "03:00 (180s)"
  sourceTimeRange: string; // e.g., "00:00 – 03:00" or "01:00:00 – 01:03:00"
  sourceStartSec?: number; // exact start second in source movie file
  sourceEndSec?: number; // exact end second in source movie file
  clipDurationSec?: number; // duration of this cut part in seconds (e.g., 180)
  visualKey: VisualKey;
  tiktokFrameSize: string; // "1080 × 1920 (9:16 Vertical)"
  youtubeFrameSize: string; // "3840 × 2160 (16:9 4K UHD)"
  copyrightSafeApplied: boolean;
  subtitles: SubtitleCue[];
  scenes: SceneClip[];
}

export interface RecutProjectData {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  genre: string;
  aspectRatio: AspectRatioMode;
  colorLut: string;
  subtitleMode: SubtitleMode;
  recutSummaryMy: string;
  recutSummaryEn: string;
  scenes: SceneClip[];
  subtitles: SubtitleCue[];
  resolution: ExportResolution;
  status: 'draft' | 'synced' | 'exported';
  updatedAtIso: string;
  isOfflineCached?: boolean;
  copyrightShield?: CopyrightShieldConfig;
  activePartNumber?: number;
  activePartLabelMy?: string;
  activePartLabelEn?: string;
  activePartStartSec?: number;
  activePartEndSec?: number;
  partDurationMin?: number;
  sourceVideoDurationSec?: number;
  episodes?: EpisodePart[];
}

export const DEFAULT_COPYRIGHT_SHIELD: CopyrightShieldConfig = {
  enabled: true,
  targetPlatform: 'universal',
  horizontalMirror: true,
  dynamicZoomJitter: true,
  speedCadenceRamp: 1.04,
  colorMatrixShift: true,
  ambientFrameBorder: true,
  audioPitchShiftSemitones: 0.45,
  bgmDuckingDb: -18,
  channelWatermark: '@CineCutMyanmar',
  fairUseDisclaimerOverlay: true,
  maxContinuousClipSec: 4.0,
};

export const MYANMAR_DIGITS = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];

export function toMyanmarNumber(num: number): string {
  return String(num)
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0) - 48;
      return code >= 0 && code <= 9 ? MYANMAR_DIGITS[code] : ch;
    })
    .join('');
}

/**
 * Formats seconds into MM:SS or HH:MM:SS (when >= 1 hour or forceHours is true)
 */
export function formatCinemaTimecode(
  totalSeconds: number,
  forceHours = false
): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0 || forceHours) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

/**
 * Formats total seconds into natural Myanmar + English duration description
 * e.g. "01:15:20 (၁ နာရီ ၁၅ မိနစ် ၂၀ စက္ကန့်)"
 */
export function formatDurationHumanMy(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const parts: string[] = [];
  if (hrs > 0) parts.push(`${toMyanmarNumber(hrs)} နာရီ`);
  if (mins > 0) parts.push(`${toMyanmarNumber(mins)} မိနစ်`);
  if (secs > 0 || parts.length === 0) parts.push(`${toMyanmarNumber(secs)} စက္ကန့်`);
  return `${formatCinemaTimecode(safe, hrs > 0)} (${parts.join(' ')})`;
}

export const APP_LOGO_IMAGE = logoEmblemUrl;

export function cleanDisplayMovieTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*[—–-]\s*(Director Recut|Heritage Recut|Movie Recut|Recut).*$/i, '')
    .trim();
}

export const SCENE_IMAGES: Record<VisualKey, string> = {
  noir: sceneNoirUrl,
  pagoda: scenePagodaUrl,
  scifi: sceneScifiUrl,
  alley: sceneAlleyUrl,
};

export const COLOR_LUTS: ColorLutPreset[] = [
  {
    id: 'kodak-2383',
    name: 'Kodak 2383 Print Film',
    nameMy: 'ရုပ်ရှင်ဖလင်ရောင်စဉ်',
    contrast: 1.12,
    saturation: 1.08,
    sepia: 0.08,
    hueRotate: 0,
    brightness: 1.0,
    tintOverlay: 'rgba(245, 158, 11, 0.06)',
  },
  {
    id: 'yangon-neon-noir',
    name: 'Yangon Rain Noir',
    nameMy: 'ရန်ကုန်ညမိုးရိပ်',
    contrast: 1.24,
    saturation: 0.92,
    sepia: 0.0,
    hueRotate: -8,
    brightness: 0.96,
    tintOverlay: 'rgba(14, 165, 233, 0.09)',
  },
  {
    id: 'bagan-golden-hour',
    name: 'Bagan Golden Anamorphic',
    nameMy: 'ပုဂံရွှေရောင်နေဝင်ချိန်',
    contrast: 1.08,
    saturation: 1.22,
    sepia: 0.18,
    hueRotate: 4,
    brightness: 1.04,
    tintOverlay: 'rgba(251, 191, 36, 0.10)',
  },
  {
    id: 'bleach-bypass',
    name: 'Silver Bleach Bypass',
    nameMy: 'ငွေရောင်အမှောင်ရုပ်ရှင်',
    contrast: 1.32,
    saturation: 0.55,
    sepia: 0.04,
    hueRotate: 0,
    brightness: 0.95,
    tintOverlay: 'rgba(148, 163, 184, 0.08)',
  },
  {
    id: 'shield-fairuse-grade',
    name: 'Anti-ContentID Matrix Grade',
    nameMy: 'မူပိုင်ခွင့်ကာကွယ်ရေး အရောင်စနစ်',
    contrast: 1.16,
    saturation: 1.14,
    sepia: 0.05,
    hueRotate: 7,
    brightness: 1.03,
    tintOverlay: 'rgba(16, 185, 129, 0.07)',
  },
];

export const INITIAL_EPISODES: EpisodePart[] = [
  {
    partNumber: 1,
    partLabelMy: 'အပိုင်း (၁)',
    partLabelEn: 'PART 01',
    episodeTitleMy: 'မိုးညရဲ့ လျှို့ဝှက်ဖုန်းခေါ်ဆိုမှု',
    episodeTitleEn: 'The Midnight Rain Call',
    coverHookMy: 'ညသန်းခေါင်မှာ ပျောက်ဆုံးသွားတဲ့ လျှို့ဝှက်ချက်!',
    coverHookEn: 'THE VANISHED MANUSCRIPT',
    durationLabel: '03:00 (3 Min Auto-Cut)',
    sourceTimeRange: '00:00 – 03:00',
    visualKey: 'noir',
    tiktokFrameSize: '1080 × 1920 (9:16 Vertical)',
    youtubeFrameSize: '3840 × 2160 (16:9 4K UHD)',
    copyrightSafeApplied: true,
    scenes: [
      {
        id: 'ep1_sc1',
        title: '01. [Intro Slate] အပိုင်း (၁) Opening Hook',
        startSec: 0,
        endSec: 6,
        visualKey: 'noir',
        cameraMotion: 'zoom-in',
        aiNote: 'Auto Intro Slate Burn-in · Mirror + 107% Crop',
        mirrorFlip: true,
      },
      {
        id: 'ep1_sc2',
        title: '02. Clue in the Rain',
        startSec: 6,
        endSec: 12,
        visualKey: 'alley',
        cameraMotion: 'dramatic-push',
        aiNote: 'Fair-Use Cut <4s · Audio Pitch +0.45st',
        mirrorFlip: false,
      },
    ],
    subtitles: [
      {
        id: 'ep1_sub1',
        startSec: 0,
        endSec: 4,
        speaker: 'Narrator',
        textMy: 'အပိုင်း (၁) — မိုးသည်းထန်တဲ့ ညတစ်ညမှာ စုံထောက်ဦးကျော်ဇောဆီ ထူးဆန်းတဲ့ ဖုန်းဝင်လာခဲ့တယ်။',
        textEn: 'Part 1 — On a stormy midnight, Detective Kyaw Zaw received a mysterious call.',
      },
      {
        id: 'ep1_sub2',
        startSec: 4,
        endSec: 8,
        speaker: 'Det. Kyaw Zaw',
        textMy: 'ဒီအမှုဟာ သာမန်ပျောက်ဆုံးမှု မဟုတ်ဘူး၊ ရှေးဟောင်းသမိုင်းနဲ့ ဆက်စပ်နေတယ်။',
        textEn: 'This is no ordinary disappearance—it connects to ancient history.',
      },
      {
        id: 'ep1_sub3',
        startSec: 8,
        endSec: 12,
        speaker: 'Narrator',
        textMy: 'သက်သေခံပစ္စည်းက ရန်ကုန်ညဈေးတန်းထဲမှာ ပုန်းကွယ်နေခဲ့တယ်။',
        textEn: 'The key evidence lay hidden inside the Yangon night market.',
      },
    ],
  },
  {
    partNumber: 2,
    partLabelMy: 'အပိုင်း (၂)',
    partLabelEn: 'PART 02',
    episodeTitleMy: 'ပုဂံရွှေပေလွှာ၏ သဲလွန်စ',
    episodeTitleEn: 'Clue of the Bagan Golden Scroll',
    coverHookMy: 'နှစ်တစ်ထောင် ရွှေပေလွှာရဲ့ လျှို့ဝှက်ကုဒ်!',
    coverHookEn: 'SECRET OF THE GOLDEN SCROLL',
    durationLabel: '03:00 (3 Min Auto-Cut)',
    sourceTimeRange: '03:00 – 06:00',
    visualKey: 'pagoda',
    tiktokFrameSize: '1080 × 1920 (9:16 Vertical)',
    youtubeFrameSize: '3840 × 2160 (16:9 4K UHD)',
    copyrightSafeApplied: true,
    scenes: [
      {
        id: 'ep2_sc1',
        title: '01. [Intro Slate] အပိုင်း (၂) Bagan Dawn',
        startSec: 0,
        endSec: 6,
        visualKey: 'pagoda',
        cameraMotion: 'pan-right',
        aiNote: 'Auto Intro Slate Burn-in · Golden LUT',
        mirrorFlip: true,
      },
      {
        id: 'ep2_sc2',
        title: '02. Deciphering the Inscription',
        startSec: 6,
        endSec: 12,
        visualKey: 'noir',
        cameraMotion: 'zoom-out',
        aiNote: 'Fair-Use Cut · BGM Ducked -20dB',
        mirrorFlip: false,
      },
    ],
    subtitles: [
      {
        id: 'ep2_sub1',
        startSec: 0,
        endSec: 4,
        speaker: 'Narrator',
        textMy: 'အပိုင်း (၂) — ပုဂံခေတ်က ရွှေပေလွှာပေါ်မှာ လျှို့ဝှက်မြေပုံတစ်ခု ရေးထွင်းထားခဲ့တယ်။',
        textEn: 'Part 2 — A hidden map was engraved upon the ancient Bagan golden scroll.',
      },
      {
        id: 'ep2_sub2',
        startSec: 4,
        endSec: 8,
        speaker: 'Historian May',
        textMy: 'ဒီစာလုံးတွေကို ဖတ်နိုင်တဲ့သူ ဒီခေတ်မှာ သုံးယောက်ပဲ ရှိတော့တယ်။',
        textEn: 'Only three people alive today can decipher these royal inscriptions.',
      },
      {
        id: 'ep2_sub3',
        startSec: 8,
        endSec: 12,
        speaker: 'Narrator',
        textMy: 'ဒါပေမဲ့ သူတို့နောက်ကို အမှောင်ဂိုဏ်းက ထပ်ကြပ်မကွာ လိုက်နေခဲ့ပြီ။',
        textEn: 'Yet the shadow syndicate was already closing in behind them.',
      },
    ],
  },
  {
    partNumber: 3,
    partLabelMy: 'အပိုင်း (၃)',
    partLabelEn: 'PART 03',
    episodeTitleMy: 'ညဈေးတန်းမှ အသက်လုတိုက်ပွဲ',
    episodeTitleEn: 'Pursuit Through the Night Market',
    coverHookMy: 'လူအုပ်ကြားထဲက အသက်လုထွက်ပြေးမှု!',
    coverHookEn: 'AMBUSH IN THE NIGHT MARKET',
    durationLabel: '03:00 (3 Min Auto-Cut)',
    sourceTimeRange: '06:00 – 09:00',
    visualKey: 'alley',
    tiktokFrameSize: '1080 × 1920 (9:16 Vertical)',
    youtubeFrameSize: '3840 × 2160 (16:9 4K UHD)',
    copyrightSafeApplied: true,
    scenes: [
      {
        id: 'ep3_sc1',
        title: '01. [Intro Slate] အပိုင်း (၃) Lantern Chase',
        startSec: 0,
        endSec: 6,
        visualKey: 'alley',
        cameraMotion: 'dramatic-push',
        aiNote: 'Auto Intro Slate Burn-in · 1.05x Speed Ramp',
        mirrorFlip: true,
      },
      {
        id: 'ep3_sc2',
        title: '02. Rooftop Standoff',
        startSec: 6,
        endSec: 12,
        visualKey: 'noir',
        cameraMotion: 'zoom-in',
        aiNote: 'Fair-Use Cut · Dynamic 108% Crop',
        mirrorFlip: false,
      },
    ],
    subtitles: [
      {
        id: 'ep3_sub1',
        startSec: 0,
        endSec: 4,
        speaker: 'Narrator',
        textMy: 'အပိုင်း (၃) — မီးပုံးနီတွေ ထွန်းထားတဲ့ ညဈေးတန်းမှာ သူတို့ ပိတ်မိသွားခဲ့တယ်။',
        textEn: 'Part 3 — Under the glowing red lanterns of the night market, the trap was sprung.',
      },
      {
        id: 'ep3_sub2',
        startSec: 4,
        endSec: 8,
        speaker: 'Det. Kyaw Zaw',
        textMy: 'ရွှေပေလွှာကို ယူပြီး အနောက်ဘက်လမ်းကြားကနေ အမြန်ဆုံး ထွက်သွားပါ!',
        textEn: 'Take the golden scroll and escape through the back alley immediately!',
      },
      {
        id: 'ep3_sub3',
        startSec: 8,
        endSec: 12,
        speaker: 'Narrator',
        textMy: 'မိုးရေထဲက သေနတ်သံတစ်ချက်က ညတစ်ညလုံးကို တုန်လှုပ်သွားစေခဲ့တယ်။',
        textEn: 'A single gunshot through the rain shattered the silence of the night.',
      },
    ],
  },
  {
    partNumber: 4,
    partLabelMy: 'အပိုင်း (၄)',
    partLabelEn: 'PART 04',
    episodeTitleMy: 'နောက်ဆုံးတံခါးပေါက်နှင့် အမှန်တရား (ဇာတ်သိမ်း)',
    episodeTitleEn: 'The Final Horizon (Finale)',
    coverHookMy: 'ဘယ်သူမှ မထင်ထားတဲ့ ဇာတ်သိမ်းလှည့်ကွက်!',
    coverHookEn: 'THE FINAL TWIST REVEALED',
    durationLabel: '03:00 (3 Min Auto-Cut)',
    sourceTimeRange: '09:00 – 12:00',
    visualKey: 'scifi',
    tiktokFrameSize: '1080 × 1920 (9:16 Vertical)',
    youtubeFrameSize: '3840 × 2160 (16:9 4K UHD)',
    copyrightSafeApplied: true,
    scenes: [
      {
        id: 'ep4_sc1',
        title: '01. [Intro Slate] အပိုင်း (၄) Finale Reveal',
        startSec: 0,
        endSec: 6,
        visualKey: 'scifi',
        cameraMotion: 'zoom-out',
        aiNote: 'Auto Intro Slate Burn-in · Finale Cut',
        mirrorFlip: true,
      },
      {
        id: 'ep4_sc2',
        title: '02. Dawn over the Golden Plain',
        startSec: 6,
        endSec: 12,
        visualKey: 'pagoda',
        cameraMotion: 'pan-right',
        aiNote: 'Epilogue Fair-Use Cut · Bilingual Credits',
        mirrorFlip: false,
      },
    ],
    subtitles: [
      {
        id: 'ep4_sub1',
        startSec: 0,
        endSec: 4,
        speaker: 'Narrator',
        textMy: 'အပိုင်း (၄) ဇာတ်သိမ်း — နောက်ဆုံးတံခါးပေါက် ပွင့်သွားတဲ့အခါ အမှန်တရားတစ်ခုလုံး ပေါ်ထွက်လာခဲ့တယ်။',
        textEn: 'Part 4 Finale — When the final vault opened, the entire conspiracy stood revealed.',
      },
      {
        id: 'ep4_sub2',
        startSec: 4,
        endSec: 8,
        speaker: 'Det. Kyaw Zaw',
        textMy: 'သမိုင်းရဲ့ အမွေအနှစ်ဆိုတာ တစ်ဦးတစ်ယောက်တည်း ပိုင်ဆိုင်ရမယ့်အရာ မဟုတ်ဘူး။',
        textEn: 'The heritage of history belongs to the people, never to a single shadow syndicate.',
      },
      {
        id: 'ep4_sub3',
        startSec: 8,
        endSec: 12,
        speaker: 'Narrator',
        textMy: 'နေရောင်ခြည် အသစ်နဲ့အတူ ဒီဇာတ်လမ်းဟာ သမိုင်းတွင်ကျန်ရစ်ခဲ့ပါတော့တယ်။',
        textEn: 'With the rising dawn, their story became etched into legend forever.',
      },
    ],
  },
];

/**
 * Automatically calculates how many episode parts a movie of `totalVideoDurationSec`
 * should be split into given `partDurationMin` (e.g. 1 hour = 3600s at 3 min/part = 20 parts).
 */
export function calculateAutoPartCount(
  totalVideoDurationSec: number,
  partDurationMin = 3
): number {
  const cutSec = Math.max(30, Math.round((partDurationMin || 3) * 60));
  const effectiveDur =
    totalVideoDurationSec &&
    Number.isFinite(totalVideoDurationSec) &&
    totalVideoDurationSec > 0
      ? totalVideoDurationSec
      : 3600; // Default to 1-hour feature movie (20 parts of 3 min)
  if (effectiveDur <= cutSec) {
    return 1;
  }
  const fullParts = Math.floor(effectiveDur / cutSec);
  const remainderSec = effectiveDur - fullParts * cutSec;
  // If remainder is at least 15 seconds, create a final part for it; otherwise merge into last part
  return remainderSec >= 15 ? fullParts + 1 : Math.max(1, fullParts);
}

/**
 * Generates sequential EpisodePart objects for any movie duration (including 1hr, 2hr, 3hr+ feature films)
 * with exact sourceStartSec, sourceEndSec, full-duration scenes, and continuous bilingual subtitles.
 */
export function buildEpisodePartsForMovie(params: {
  movieTitle: string;
  partDurationMin: number;
  sourceVideoDurationSec: number;
  overridePartCount?: number;
  aiRawOverrides?: Record<string, unknown>[];
}): EpisodePart[] {
  const {
    movieTitle,
    partDurationMin = 3,
    sourceVideoDurationSec = 0,
    overridePartCount,
    aiRawOverrides = [],
  } = params;

  const cleanTitle = cleanDisplayMovieTitle(movieTitle) || 'Movie Recut';
  const cutSec = Math.max(30, Math.round(partDurationMin * 60));
  const hasRealVideo =
    sourceVideoDurationSec > 0 && Number.isFinite(sourceVideoDurationSec);
  const autoCount = calculateAutoPartCount(sourceVideoDurationSec, partDurationMin);
  const totalCount = Math.max(
    1,
    Math.floor(overridePartCount && overridePartCount >= 1 ? overridePartCount : autoCount)
  );
  const forceHoursFormat = hasRealVideo && sourceVideoDurationSec >= 3600;
  const visualKeys: VisualKey[] = ['noir', 'pagoda', 'alley', 'scifi'];
  const pad = (n: number) => String(n).padStart(2, '0');

  const bilingualNarrativeTemplates = [
    {
      speaker: 'Narrator',
      my: 'ဒီအပိုင်းမှာတော့ ဘယ်သူမှ မထင်မှတ်ထားတဲ့ အဖြစ်အပျက်တစ်ခု စတင်ပေါ်ပေါက်လာခဲ့ပါတယ်။',
      en: 'In this segment, an unexpected turn of events begins to unfold.',
    },
    {
      speaker: 'Lead Character',
      my: 'ဒီလျှို့ဝှက်ချက်ရဲ့ နောက်ကွယ်မှာ ဘယ်သူတွေ ရှိနေလဲဆိုတာ အခုချက်ချင်း ဖော်ထုတ်ရမယ်။',
      en: 'We must uncover who is truly behind this conspiracy right now.',
    },
    {
      speaker: 'Narrator',
      my: 'အချိန်က တဖြည်းဖြည်း ကုန်ဆုံးလာသလို အန္တရာယ်ကလည်း ပိုမိုနီးကပ်လာခဲ့ပြီ။',
      en: 'As time runs out, the danger closes in from every direction.',
    },
    {
      speaker: 'Supporting Lead',
      my: 'သက်သေခံအချက်အလက် အားလုံးက ဒီနေရာတစ်ခုတည်းကိုပဲ ညွှန်ပြနေတယ်။',
      en: 'Every single piece of evidence points directly to this location.',
    },
    {
      speaker: 'Narrator',
      my: 'သူတို့ရဲ့ ဆုံးဖြတ်ချက်တစ်ချက်က အားလုံးရဲ့ ကံကြမ္မာကို ပြောင်းလဲသွားစေခဲ့တယ်။',
      en: 'One decisive move alters the fate of everyone involved.',
    },
    {
      speaker: 'Lead Character',
      my: 'နောက်ဆုတ်လို့ မရတော့ဘူး၊ အမှန်တရားပေါ်တဲ့အထိ ဆက်သွားကြမယ်။',
      en: 'There is no turning back now—we press on until the truth is exposed.',
    },
  ];

  return Array.from({ length: totalCount }, (_, idx) => {
    const pNum = idx + 1;
    const myNum = toMyanmarNumber(pNum);
    const rawOverride = aiRawOverrides[idx];
    const template = INITIAL_EPISODES[idx % INITIAL_EPISODES.length];
    const vKey = (
      rawOverride && visualKeys.includes(rawOverride.visualKey as VisualKey)
        ? rawOverride.visualKey
        : visualKeys[idx % visualKeys.length]
    ) as VisualKey;

    let startSec = idx * cutSec;
    let endSec = (idx + 1) * cutSec;

    if (hasRealVideo) {
      if (idx * cutSec < sourceVideoDurationSec) {
        startSec = idx * cutSec;
        if (idx === totalCount - 1 && totalCount === autoCount) {
          endSec = Math.round(sourceVideoDurationSec);
        } else {
          endSec = Math.min((idx + 1) * cutSec, Math.round(sourceVideoDurationSec));
        }
      } else {
        // Fallback if user manually entered a part count much larger than duration / cutSec
        const sliceSec = sourceVideoDurationSec / totalCount;
        startSec = Math.round(idx * sliceSec);
        endSec =
          idx === totalCount - 1
            ? Math.round(sourceVideoDurationSec)
            : Math.round((idx + 1) * sliceSec);
      }
    }

    const actualClipSec = Math.max(12, Math.round(endSec - startSec));
    const actualClipMinLabel = formatCinemaTimecode(actualClipSec, false);
    const sourceRangeLabel = `${formatCinemaTimecode(startSec, forceHoursFormat)} – ${formatCinemaTimecode(endSec, forceHoursFormat)}`;

    // Build timeline scenes spanning the full episode clip duration (e.g., 180s for a 3-min cut)
    const timelineSpanSec = hasRealVideo ? actualClipSec : 12;
    const sceneCount = timelineSpanSec >= 60 ? 4 : 2;
    const sceneStep = Number((timelineSpanSec / sceneCount).toFixed(1));

    const scenes: SceneClip[] = Array.from({ length: sceneCount }, (__, sIdx) => {
      const sStart = Number((sIdx * sceneStep).toFixed(1));
      const sEnd =
        sIdx === sceneCount - 1
          ? timelineSpanSec
          : Number(((sIdx + 1) * sceneStep).toFixed(1));
      const motions: SceneClip['cameraMotion'][] = [
        'zoom-in',
        'pan-right',
        'dramatic-push',
        'zoom-out',
      ];
      return {
        id: `ep${pNum}_sc${sIdx + 1}`,
        title:
          sIdx === 0
            ? `01. [Intro Slate] အပိုင်း (${myNum}) Opening Hook`
            : `${pad(sIdx + 1)}. အပိုင်း (${myNum}) Scene Cut #${sIdx + 1} (${formatCinemaTimecode(startSec + sStart)}–${formatCinemaTimecode(startSec + sEnd)})`,
        startSec: sStart,
        endSec: sEnd,
        visualKey: visualKeys[(idx + sIdx) % visualKeys.length],
        cameraMotion: motions[sIdx % motions.length],
        aiNote:
          sIdx === 0
            ? 'Auto Intro Slate + Logo Watermark + Mirror Safe'
            : 'Fair-Use Transform · 107% Dynamic Crop + Pitch Shift',
        mirrorFlip: sIdx % 2 === 0,
      };
    });

    // Build bilingual subtitles spanning the full episode duration
    let subtitles: SubtitleCue[];
    if (
      rawOverride &&
      Array.isArray(rawOverride.subtitles) &&
      rawOverride.subtitles.length > 0 &&
      !hasRealVideo
    ) {
      subtitles = rawOverride.subtitles as SubtitleCue[];
    } else {
      const cueCount = timelineSpanSec >= 60 ? Math.min(12, Math.max(6, Math.round(timelineSpanSec / 20))) : 3;
      const cueDur = Number((timelineSpanSec / cueCount).toFixed(1));

      subtitles = Array.from({ length: cueCount }, (__, cIdx) => {
        const cStart = Number((cIdx * cueDur).toFixed(1));
        const cEnd =
          cIdx === cueCount - 1
            ? timelineSpanSec
            : Number(((cIdx + 1) * cueDur).toFixed(1));

        if (cIdx === 0) {
          return {
            id: `ep${pNum}_sub1`,
            startSec: cStart,
            endSec: cEnd,
            speaker: 'Narrator',
            textMy: `အပိုင်း (${myNum}) — "${cleanTitle}" (${sourceRangeLabel}) ဇာတ်ဝင်ခန်း စတင်ပါပြီ။`,
            textEn: `Part ${pNum} — "${cleanTitle}" (${sourceRangeLabel}) key sequence begins.`,
          };
        }

        if (cIdx === cueCount - 1) {
          return {
            id: `ep${pNum}_sub${cIdx + 1}`,
            startSec: cStart,
            endSec: cEnd,
            speaker: 'Narrator',
            textMy:
              pNum < totalCount
                ? `နောက်ဆက်တွဲ အပိုင်း (${toMyanmarNumber(pNum + 1)}) ကို ဆက်လက်စောင့်မျှော် ကြည့်ရှုပါ။`
                : `အပိုင်း (${myNum}) — "${cleanTitle}" ဇာတ်သိမ်းပိုင်း ပြီးဆုံးပါပြီ။`,
            textEn:
              pNum < totalCount
                ? `Continue to Part ${pNum + 1} for the next dramatic chapter.`
                : `Part ${pNum} Finale — "${cleanTitle}" concludes.`,
          };
        }

        const tpl =
          bilingualNarrativeTemplates[
            (idx + cIdx) % bilingualNarrativeTemplates.length
          ];
        return {
          id: `ep${pNum}_sub${cIdx + 1}`,
          startSec: cStart,
          endSec: cEnd,
          speaker: tpl.speaker,
          textMy: tpl.my,
          textEn: tpl.en,
        };
      });
    }

    return {
      partNumber: pNum,
      partLabelMy:
        (rawOverride?.partLabelMy as string) || `အပိုင်း (${myNum})`,
      partLabelEn:
        (rawOverride?.partLabelEn as string) || `PART ${pad(pNum)}`,
      episodeTitleMy:
        (rawOverride?.episodeTitleMy as string) ||
        `${cleanTitle} — အပိုင်း (${myNum})`,
      episodeTitleEn:
        (rawOverride?.episodeTitleEn as string) ||
        `${cleanTitle} (Part ${pNum})`,
      coverHookMy:
        (rawOverride?.coverHookMy as string) ||
        `အပိုင်း (${myNum}) — ${template.coverHookMy}`,
      coverHookEn:
        (rawOverride?.coverHookEn as string) ||
        `PART ${pNum}: ${template.coverHookEn}`,
      durationLabel: `${actualClipMinLabel} (${Math.max(1, Math.round(actualClipSec / 60))} Min Auto-Cut)`,
      sourceTimeRange: sourceRangeLabel,
      sourceStartSec: startSec,
      sourceEndSec: endSec,
      clipDurationSec: actualClipSec,
      visualKey: vKey,
      tiktokFrameSize: '1080 × 1920 (9:16 Vertical)',
      youtubeFrameSize: '3840 × 2160 (16:9 4K UHD)',
      copyrightSafeApplied: true,
      scenes,
      subtitles,
    };
  });
}

export const INITIAL_PROJECTS: RecutProjectData[] = [
  {
    id: 'proj_midnight_yangon_recut',
    ownerId: 'local_studio',
    ownerName: 'U Aung Min (Chief Editor)',
    title: 'Midnight Shadows of Yangon',
    genre: 'Neo-Noir Mystery · Thriller',
    aspectRatio: '16:9',
    colorLut: 'kodak-2383',
    subtitleMode: 'bilingual',
    recutSummaryMy:
      'မိုးသည်းထန်သော ရန်ကုန်ညတစ်ညတွင် ပျောက်ဆုံးသွားသော ရှေးဟောင်းပုဂံရွှေပေလွှာ၏ လျှို့ဝှက်ချက်ကို စုံထောက်ဦးကျော်ဇော လိုက်လံဖော်ထုတ်သည့် ၁ နာရီစာ ရုပ်ရှင်ကားကြီး — ၃ မိနစ်စီ အပိုင်း (၂၀) ပိုင်း အလိုအလျောက် ဖြတ်တောက်ထားသော ရုပ်ရှင်အကျဉ်းချုပ်။',
    recutSummaryEn:
      'On a rain-drenched night in Yangon, Detective Kyaw Zaw uncovers the conspiracy behind a vanished Bagan golden manuscript (1-Hour Movie Recut into 20 × 3-Min Episodes).',
    resolution: '4K',
    status: 'synced',
    updatedAtIso: '2026-11-28T20:15:00Z',
    isOfflineCached: true,
    copyrightShield: { ...DEFAULT_COPYRIGHT_SHIELD, enabled: true },
    activePartNumber: 1,
    activePartLabelMy: 'အပိုင်း (၁)',
    activePartLabelEn: 'PART 01',
    partDurationMin: 3,
    sourceVideoDurationSec: 3600,
    episodes: buildEpisodePartsForMovie({
      movieTitle: 'Midnight Shadows of Yangon',
      partDurationMin: 3,
      sourceVideoDurationSec: 3600,
    }),
    scenes: [
      {
        id: 'sc_1',
        title: '01. Rain over Pansodan Street',
        startSec: 0,
        endSec: 6,
        visualKey: 'noir',
        cameraMotion: 'zoom-in',
        aiNote: 'Opening Cold Hook · Peak audio transients aligned at 01.4s',
      },
      {
        id: 'sc_2',
        title: '02. The Ancient Bagan Prophecy',
        startSec: 6,
        endSec: 12,
        visualKey: 'pagoda',
        cameraMotion: 'pan-right',
        aiNote: 'Flashback Transition · J-Cut voiceover lead-in',
      },
      {
        id: 'sc_3',
        title: '03. Night Market Pursuit',
        startSec: 12,
        endSec: 18,
        visualKey: 'alley',
        cameraMotion: 'dramatic-push',
        aiNote: 'High-Tension Action Cut · 120 BPM rhythm match',
      },
      {
        id: 'sc_4',
        title: '04. Beyond the Twilight Horizon',
        startSec: 18,
        endSec: 24,
        visualKey: 'scifi',
        cameraMotion: 'zoom-out',
        aiNote: 'Cliffhanger Ending · Hold 1.5s for bilingual title card',
      },
    ],
    subtitles: [
      {
        id: 'sub_1',
        startSec: 0.0,
        endSec: 3.8,
        speaker: 'Narrator',
        textMy: 'အပိုင်း (၁) — မိုးရေစက်တွေကြားက ဒီမြို့ရဲ့ အမှောင်ထဲမှာ အမှန်တရားဟာ အမြဲတမ်း ပုန်းကွယ်နေတတ်တယ်။',
        textEn: 'Part 1 — Beneath the rain of this city, the truth always hides in the shadows.',
      },
      {
        id: 'sub_2',
        startSec: 3.8,
        endSec: 6.2,
        speaker: 'Det. Kyaw Zaw',
        textMy: 'ညဉ့်နက်သန်းခေါင် ဖုန်းခေါ်ဆိုမှုတစ်ခုက အရာအားလုံးကို ပြောင်းလဲပစ်ခဲ့တယ်။',
        textEn: 'A single midnight phone call changed everything we knew.',
      },
      {
        id: 'sub_3',
        startSec: 6.2,
        endSec: 10.0,
        speaker: 'Historian May',
        textMy: 'ပုဂံခေတ်က ပျောက်ဆုံးသွားတဲ့ ရွှေပေလွှာဟာ ဒဏ္ဍာရီသက်သက် မဟုတ်ခဲ့ဘူး။',
        textEn: 'The lost golden manuscript of Bagan was never just a legend.',
      },
      {
        id: 'sub_4',
        startSec: 10.0,
        endSec: 14.0,
        speaker: 'Narrator',
        textMy: 'သူတို့ လိုက်ရှာနေတဲ့ သက်သေက ရန်ကုန်ညဈေးတန်းရဲ့ လူအုပ်ကြားထဲမှာ ရှိနေခဲ့တယ်။',
        textEn: 'The witness they hunted was hiding deep inside the Yangon night market.',
      },
      {
        id: 'sub_5',
        startSec: 14.0,
        endSec: 18.5,
        speaker: 'Det. Kyaw Zaw',
        textMy: 'အချိန်မရှိတော့ဘူး၊ မနက်မလင်းခင် ဒီလျှို့ဝှက်ချက်ကို ဖော်ထုတ်မှဖြစ်မယ်။',
        textEn: 'We are out of time—we must expose this secret before dawn breaks.',
      },
      {
        id: 'sub_6',
        startSec: 18.5,
        endSec: 24.0,
        speaker: 'Narrator',
        textMy: 'နောက်ဆုံးတံခါးပေါက် ပွင့်သွားတဲ့အခါ... ကမ္ဘာသစ်တစ်ခုက သူတို့ကို စောင့်ကြိုနေခဲ့တယ်။',
        textEn: 'And when the final door opened... a new horizon awaited them.',
      },
    ],
  },
  {
    id: 'proj_bagan_chronicles_recut',
    ownerId: 'local_studio',
    ownerName: 'Daw Thiri (Lead Colorist)',
    title: 'Echoes of the Golden Dynasty',
    genre: 'Historical Epic · Documentary',
    aspectRatio: '2.39:1',
    colorLut: 'bagan-golden-hour',
    subtitleMode: 'bilingual',
    recutSummaryMy:
      'နှစ်ပေါင်းထောင်ချီ တည်တံ့ခဲ့သော ပုဂံရှေးဟောင်းယဉ်ကျေးမှုနှင့် ဗိသုကာလက်ရာများကို ခေတ်မီ 4K ရုပ်ထွက်ဖြင့် ပြန်လည်ဆန်းသစ်ထားသော သမိုင်းမှတ်တမ်း။',
    recutSummaryEn:
      'An anamorphic 4K restoration chronicling a thousand years of Bagan temple architecture and royal inscriptions.',
    resolution: '4K',
    status: 'exported',
    updatedAtIso: '2026-11-27T14:40:00Z',
    isOfflineCached: true,
    copyrightShield: { ...DEFAULT_COPYRIGHT_SHIELD, enabled: true },
    activePartNumber: 1,
    activePartLabelMy: 'အပိုင်း (၁)',
    activePartLabelEn: 'PART 01',
    partDurationMin: 3,
    sourceVideoDurationSec: 3600,
    episodes: buildEpisodePartsForMovie({
      movieTitle: 'Echoes of the Golden Dynasty',
      partDurationMin: 3,
      sourceVideoDurationSec: 3600,
    }),
    scenes: [
      {
        id: 'sc_b1',
        title: '01. Sunrise over Old Bagan',
        startSec: 0,
        endSec: 8,
        visualKey: 'pagoda',
        cameraMotion: 'pan-right',
        aiNote: 'Golden Hour LUT · Wide anamorphic establishing frame',
      },
      {
        id: 'sc_b2',
        title: '02. Lanterns of the Living City',
        startSec: 8,
        endSec: 16,
        visualKey: 'alley',
        cameraMotion: 'zoom-in',
        aiNote: 'Cultural Continuity · Warm tungsten highlight roll-off',
      },
      {
        id: 'sc_b3',
        title: '03. The Eternal Sky',
        startSec: 16,
        endSec: 24,
        visualKey: 'scifi',
        cameraMotion: 'zoom-out',
        aiNote: 'Cosmic Epilogue · Slow dissolve to credits',
      },
    ],
    subtitles: [
      {
        id: 'sub_b1',
        startSec: 0,
        endSec: 8,
        speaker: 'Narrator',
        textMy: 'အပိုင်း (၁) — မြူခိုးတွေကြားက ပေါ်ထွက်လာတဲ့ စေတီပုထိုးတွေဟာ ရာစုနှစ်ပေါင်းများစွာရဲ့ သက်သေပါပဲ။',
        textEn: 'Part 1 — Rising through the morning mist, these temples stand witness to centuries.',
      },
      {
        id: 'sub_b2',
        startSec: 8,
        endSec: 16,
        speaker: 'Narrator',
        textMy: 'အတိတ်ရဲ့ အနုပညာနဲ့ ပစ္စုပ္ပန်ရဲ့ ရှင်သန်မှုဟာ တစ်သားတည်း ဆက်စပ်နေပါတယ်။',
        textEn: 'The artistry of the past and the pulse of the present remain intertwined.',
      },
      {
        id: 'sub_b3',
        startSec: 16,
        endSec: 24,
        speaker: 'Narrator',
        textMy: 'သမိုင်းဆိုတာ ကျောက်စာတွေပေါ်မှာတင်မကဘဲ ကျွန်ုပ်တို့ရဲ့ နှလုံးသားထဲမှာ ရှင်သန်နေတယ်။',
        textEn: 'History lives not only upon stone inscriptions, but within our hearts.',
      },
    ],
  },
];
