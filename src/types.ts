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
  sourceTimeRange: string; // e.g., "00:00 – 03:00"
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
      'မိုးသည်းထန်သော ရန်ကုန်ညတစ်ညတွင် ပျောက်ဆုံးသွားသော ရှေးဟောင်းပုဂံရွှေပေလွှာ၏ လျှို့ဝှက်ချက်ကို စုံထောက်ဦးကျော်ဇော လိုက်လံဖော်ထုတ်သည့် ၃ မိနစ်စီ အပိုင်းလိုက် ရုပ်ရှင်အကျဉ်းချုပ်။',
    recutSummaryEn:
      'On a rain-drenched night in Yangon, Detective Kyaw Zaw uncovers the conspiracy behind a vanished Bagan golden manuscript.',
    resolution: '4K',
    status: 'synced',
    updatedAtIso: '2026-11-28T20:15:00Z',
    isOfflineCached: true,
    copyrightShield: { ...DEFAULT_COPYRIGHT_SHIELD, enabled: true },
    activePartNumber: 1,
    activePartLabelMy: 'အပိုင်း (၁)',
    activePartLabelEn: 'PART 01',
    episodes: INITIAL_EPISODES,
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
    episodes: INITIAL_EPISODES,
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
