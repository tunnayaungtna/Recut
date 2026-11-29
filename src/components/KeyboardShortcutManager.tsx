import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  X,
  RotateCcw,
  Play,
  Scissors,
  SkipBack,
  SkipForward,
  Activity,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

export type ShortcutActionId =
  | 'PLAY_PAUSE'
  | 'SPLIT_CLIP'
  | 'PREV_FRAME'
  | 'NEXT_FRAME'
  | 'STEP_BACK_1S'
  | 'STEP_FORWARD_1S'
  | 'JUMP_NEXT_PEAK'
  | 'TOGGLE_SHIELD'
  | 'TOGGLE_SHORTCUT_MODAL';

export interface ShortcutBinding {
  id: ShortcutActionId;
  labelEn: string;
  labelMy: string;
  description: string;
  keyCode: string; // e.g., 'Space', 'KeyS', 'ArrowLeft', 'ArrowRight'
  displayKey: string; // e.g., 'Space', 'S', '←', '→'
  category: 'Transport' | 'Editing' | 'Audio & Shield';
}

export const DEFAULT_SHORTCUT_BINDINGS: ShortcutBinding[] = [
  {
    id: 'PLAY_PAUSE',
    labelEn: 'Play / Pause',
    labelMy: 'ဗီဒီယို ဖွင့်/ရပ်',
    description: 'Toggle Program Monitor playback at current playhead position',
    keyCode: 'Space',
    displayKey: 'Space',
    category: 'Transport',
  },
  {
    id: 'SPLIT_CLIP',
    labelEn: 'Split Clip at Playhead',
    labelMy: 'ဗီဒီယို အပိုင်းဖြတ်ရန် (Razor Split)',
    description: 'Razor-split the active scene clip at current playhead or snapped audio peak',
    keyCode: 'KeyS',
    displayKey: 'S',
    category: 'Editing',
  },
  {
    id: 'PREV_FRAME',
    labelEn: 'Previous Frame (-1f)',
    labelMy: 'ရှေ့ ၁ ဖရိမ် ပြန်ဆုတ်ရန်',
    description: 'Step playhead backward by exactly 1 cinema frame (1/24s = 0.042s)',
    keyCode: 'ArrowLeft',
    displayKey: '← Left Arrow',
    category: 'Transport',
  },
  {
    id: 'NEXT_FRAME',
    labelEn: 'Next Frame (+1f)',
    labelMy: 'နောက် ၁ ဖရိမ် ရှေ့တိုးရန်',
    description: 'Step playhead forward by exactly 1 cinema frame (1/24s = 0.042s)',
    keyCode: 'ArrowRight',
    displayKey: '→ Right Arrow',
    category: 'Transport',
  },
  {
    id: 'STEP_BACK_1S',
    labelEn: 'Rewind 1 Second',
    labelMy: '၁ စက္ကန့် ပြန်ဆုတ်ရန်',
    description: 'Jump playhead backward by 1.0 second',
    keyCode: 'KeyJ',
    displayKey: 'J',
    category: 'Transport',
  },
  {
    id: 'STEP_FORWARD_1S',
    labelEn: 'Fast-Forward 1 Second',
    labelMy: '၁ စက္ကန့် ရှေ့တိုးရန်',
    description: 'Jump playhead forward by 1.0 second',
    keyCode: 'KeyL',
    displayKey: 'L',
    category: 'Transport',
  },
  {
    id: 'JUMP_NEXT_PEAK',
    labelEn: 'Snap to Next Audio Peak',
    labelMy: 'အသံလှိုင်း အမြင့်ဆုံးနေရာသို့ ရွှေ့ရန်',
    description: 'Align playhead with the next dialogue/score transient peak on Track A1',
    keyCode: 'KeyP',
    displayKey: 'P',
    category: 'Audio & Shield',
  },
  {
    id: 'TOGGLE_SHIELD',
    labelEn: 'Toggle 1-Click Copyright Shield',
    labelMy: 'မူပိုင်ခွင့်ကာကွယ်ရေး ဖွင့်/ပိတ်',
    description: 'Enable or pause Mirror Flip, 107% Dynamic Crop & Speed Ramp protection',
    keyCode: 'KeyD',
    displayKey: 'D',
    category: 'Audio & Shield',
  },
  {
    id: 'TOGGLE_SHORTCUT_MODAL',
    labelEn: 'Keyboard Shortcut Manager',
    labelMy: 'ကီးဘုတ်ဖြတ်လမ်းများ စီမံရန်',
    description: 'Open or close this Keyboard Shortcut Manager window',
    keyCode: 'KeyK',
    displayKey: 'K',
    category: 'Editing',
  },
];

const STORAGE_KEY = 'cinecut_keyboard_shortcuts_v1';

export function loadSavedShortcuts(): ShortcutBinding[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SHORTCUT_BINDINGS;
    const parsed = JSON.parse(raw) as ShortcutBinding[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_SHORTCUT_BINDINGS;
    }
    return DEFAULT_SHORTCUT_BINDINGS.map((def) => {
      const match = parsed.find((p) => p.id === def.id);
      return match
        ? { ...def, keyCode: match.keyCode, displayKey: match.displayKey }
        : def;
    });
  } catch {
    return DEFAULT_SHORTCUT_BINDINGS;
  }
}

export function formatKeyEventDisplay(e: KeyboardEvent): {
  code: string;
  label: string;
} {
  if (e.code === 'Space' || e.key === ' ') {
    return { code: 'Space', label: 'Space' };
  }
  if (e.code === 'ArrowLeft') {
    return { code: 'ArrowLeft', label: '← Left Arrow' };
  }
  if (e.code === 'ArrowRight') {
    return { code: 'ArrowRight', label: '→ Right Arrow' };
  }
  if (e.code === 'ArrowUp') {
    return { code: 'ArrowUp', label: '↑ Up Arrow' };
  }
  if (e.code === 'ArrowDown') {
    return { code: 'ArrowDown', label: '↓ Down Arrow' };
  }
  if (e.code.startsWith('Key')) {
    return { code: e.code, label: e.code.replace('Key', '').toUpperCase() };
  }
  if (e.code.startsWith('Digit')) {
    return { code: e.code, label: e.code.replace('Digit', '') };
  }
  return { code: e.code, label: e.key.toUpperCase() };
}

interface KeyboardShortcutManagerProps {
  isOpen: boolean;
  onClose: () => void;
  bindings: ShortcutBinding[];
  shortcutsEnabled: boolean;
  onToggleShortcutsEnabled: (enabled: boolean) => void;
  onUpdateBindings: (next: ShortcutBinding[]) => void;
  onExecuteAction: (actionId: ShortcutActionId) => void;
}

export const KeyboardShortcutManager: React.FC<
  KeyboardShortcutManagerProps
> = ({
  isOpen,
  onClose,
  bindings,
  shortcutsEnabled,
  onToggleShortcutsEnabled,
  onUpdateBindings,
  onExecuteAction,
}) => {
  const [rebindingId, setRebindingId] = useState<ShortcutActionId | null>(null);
  const [filterCategory, setFilterCategory] = useState<
    'ALL' | 'Transport' | 'Editing' | 'Audio & Shield'
  >('ALL');

  useEffect(() => {
    if (!rebindingId) return;

    const handleCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRebindingId(null);
        return;
      }

      const { code, label } = formatKeyEventDisplay(e);
      const updated = bindings.map((b) =>
        b.id === rebindingId ? { ...b, keyCode: code, displayKey: label } : b
      );
      onUpdateBindings(updated);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }
      setRebindingId(null);
    };

    window.addEventListener('keydown', handleCaptureKey, { capture: true });
    return () =>
      window.removeEventListener('keydown', handleCaptureKey, {
        capture: true,
      });
  }, [rebindingId, bindings, onUpdateBindings]);

  if (!isOpen) return null;

  const handleResetDefaults = () => {
    onUpdateBindings(DEFAULT_SHORTCUT_BINDINGS);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setRebindingId(null);
  };

  const filteredBindings =
    filterCategory === 'ALL'
      ? bindings
      : bindings.filter((b) => b.category === filterCategory);

  const getActionIcon = (id: ShortcutActionId) => {
    switch (id) {
      case 'PLAY_PAUSE':
        return <Play className="w-3.5 h-3.5 text-amber-400" />;
      case 'SPLIT_CLIP':
        return <Scissors className="w-3.5 h-3.5 text-rose-400" />;
      case 'PREV_FRAME':
      case 'STEP_BACK_1S':
        return <SkipBack className="w-3.5 h-3.5 text-sky-400" />;
      case 'NEXT_FRAME':
      case 'STEP_FORWARD_1S':
        return <SkipForward className="w-3.5 h-3.5 text-sky-400" />;
      case 'JUMP_NEXT_PEAK':
        return <Activity className="w-3.5 h-3.5 text-emerald-400" />;
      case 'TOGGLE_SHIELD':
        return <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />;
      default:
        return <Keyboard className="w-3.5 h-3.5 text-amber-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#111726] border border-slate-700/90 rounded-xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0D1320] border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white font-display">
                NLE Keyboard Shortcut Manager (ကီးဘုတ်ဖြတ်လမ်း စီမံခန့်ခွဲမှု)
              </h2>
              <p className="text-[11px] text-slate-400">
                Customize frame-accurate transport, razor split, and audio peak
                snapping hotkeys
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg bg-slate-800/80 hover:bg-slate-700 transition-colors"
            title="Close Shortcut Manager"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Toolbar: Global Toggle, Category Filter & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#0B0F17] border-b border-slate-800/80">
          <div className="flex items-center gap-1.5">
            {(
              ['ALL', 'Transport', 'Editing', 'Audio & Shield'] as const
            ).map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCategory(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  filterCategory === cat
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {cat === 'ALL' ? 'All Shortcuts' : cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={shortcutsEnabled}
                onChange={(e) => onToggleShortcutsEnabled(e.target.checked)}
                className="accent-amber-500 w-3.5 h-3.5 rounded"
              />
              <span>Enable Hotkeys</span>
            </label>

            <button
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 border border-slate-700 rounded-md transition-colors"
            >
              <RotateCcw className="w-3 h-3 text-amber-400" />
              Reset Defaults
            </button>
          </div>
        </div>

        {/* Shortcut List */}
        <div className="p-5 overflow-y-auto space-y-2.5 flex-1">
          {filteredBindings.map((item) => {
            const isListening = rebindingId === item.id;
            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                  isListening
                    ? 'bg-amber-500/15 border-amber-400'
                    : 'bg-[#0B0F17] border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start gap-3 max-w-md">
                  <div className="mt-0.5 p-2 rounded-lg bg-[#131B2E] border border-slate-800">
                    {getActionIcon(item.id)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">
                        {item.labelEn}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-xs font-myanmar text-amber-300">
                        {item.labelMy}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setRebindingId(isListening ? null : item.id)
                    }
                    className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border transition-colors min-w-[110px] text-center ${
                      isListening
                        ? 'bg-amber-500 text-slate-950 border-amber-300 animate-pulse'
                        : 'bg-[#131B2E] text-amber-300 border-slate-700 hover:border-amber-500/60'
                    }`}
                    title="Click to customize key binding"
                  >
                    {isListening ? 'Press any key...' : item.displayKey}
                  </button>

                  <button
                    onClick={() => onExecuteAction(item.id)}
                    className="px-2.5 py-1.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors"
                    title="Trigger this action immediately"
                  >
                    Run
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Tip */}
        <div className="px-5 py-3 bg-[#0D1320] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Hotkeys automatically pause while typing in subtitle or script text
            fields.
          </span>
          <span className="font-mono text-slate-300">
            Space = Play/Pause · S = Split Clip · ←/→ = ±1 Frame
          </span>
        </div>
      </div>
    </div>
  );
};
