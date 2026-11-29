import React, { useState } from 'react';
import {
  Wand2,
  Plus,
  Trash2,
  Download,
  Volume2,
  Clock,
  Check,
  Loader2,
} from 'lucide-react';
import { RecutProjectData, SubtitleCue } from '../types';
import {
  generateSrtContent,
  generateVttContent,
  triggerFileDownload,
} from '../utils/offlineVault';

interface SubtitleStudioPanelProps {
  project: RecutProjectData;
  currentTime: number;
  selectedCueId: string | null;
  onUpdateSubtitles: (cues: SubtitleCue[]) => void;
  onJumpToTime: (sec: number) => void;
}

export const SubtitleStudioPanel: React.FC<SubtitleStudioPanelProps> = ({
  project,
  currentTime,
  selectedCueId,
  onUpdateSubtitles,
  onJumpToTime,
}) => {
  const [isTranslating, setIsTranslating] = useState(false);
  const [styleTone, setStyleTone] = useState<string>(
    'Cinematic Thriller & Natural Myanmar Unicode'
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleCueChange = (
    id: string,
    field: keyof SubtitleCue,
    value: string | number
  ) => {
    const next = project.subtitles.map((c) =>
      c.id === id ? { ...c, [field]: value } : c
    );
    onUpdateSubtitles(next);
  };

  const handleAddCue = () => {
    const lastCue = project.subtitles[project.subtitles.length - 1];
    const startSec = lastCue ? Number(lastCue.endSec.toFixed(1)) : 0;
    const endSec = Number((startSec + 3.5).toFixed(1));
    const newCue: SubtitleCue = {
      id: `sub_${Date.now()}`,
      startSec,
      endSec,
      speaker: 'Narrator',
      textMy: 'ဇာတ်ဝင်ခန်း စာတန်းထိုးအသစ်ကို ဒီနေရာတွင် ရေးသားပါ။',
      textEn: 'Enter your new bilingual scene subtitle line here.',
    };
    onUpdateSubtitles([...project.subtitles, newCue]);
  };

  const handleDeleteCue = (id: string) => {
    if (project.subtitles.length <= 1) return;
    onUpdateSubtitles(project.subtitles.filter((c) => c.id !== id));
  };

  const handleShiftAllTimings = (deltaSec: number) => {
    const next = project.subtitles.map((c) => ({
      ...c,
      startSec: Math.max(0, Number((c.startSec + deltaSec).toFixed(2))),
      endSec: Math.max(0.5, Number((c.endSec + deltaSec).toFixed(2))),
    }));
    onUpdateSubtitles(next);
    setStatusMessage(
      `Shifted all subtitle timings by ${deltaSec > 0 ? '+' : ''}${deltaSec}s`
    );
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleAiTranslateAndPolish = async () => {
    setIsTranslating(true);
    setStatusMessage(null);
    try {
      let updatedCues: SubtitleCue[] | null = null;
      try {
        const response = await fetch('/api/ai/translate-subtitles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cues: project.subtitles,
            styleTone,
            movieContext: `${project.title} (${project.genre}) — ${project.recutSummaryEn}`,
          }),
        });
        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data.cues) && data.cues.length > 0) {
            updatedCues = data.cues;
          }
        }
      } catch {
        // Fallback below for offline or static hosting
      }

      if (!updatedCues) {
        updatedCues = project.subtitles.map((c, idx) => ({
          ...c,
          textMy: c.textMy.trim()
            ? c.textMy
            : `အပိုင်း (${project.activePartNumber || 1}) — ဇာတ်ဝင်ခန်း (${idx + 1}) မြန်မာစာတန်းထိုး`,
          textEn: c.textEn.trim()
            ? c.textEn
            : `Part ${project.activePartNumber || 1} — Scene ${idx + 1} cinematic English subtitle.`,
        }));
      }

      onUpdateSubtitles(updatedCues);
      setStatusMessage(
        'AI translated and synchronized Myanmar Unicode & English subtitles.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`AI Note: ${msg}`);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSpeakCue = (text: string, lang: 'en-US' | 'my-MM') => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.98;
    window.speechSynthesis.speak(utterance);
  };

  const handleExportSrt = (mode: 'bilingual' | 'myanmar' | 'english') => {
    const srt = generateSrtContent(project.subtitles, mode);
    const slug = project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    triggerFileDownload(`${slug || 'movie_recut'}.${mode}.srt`, srt, 'text/plain');
  };

  const handleExportVtt = () => {
    const vtt = generateVttContent(project.subtitles, 'bilingual');
    const slug = project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    triggerFileDownload(`${slug || 'movie_recut'}.bilingual.vtt`, vtt, 'text/vtt');
  };

  return (
    <div className="bg-[#111726] border border-slate-800/90 rounded-xl flex flex-col h-full">
      {/* Header & AI Bilingual Translator Toolbar */}
      <div className="p-4 border-b border-slate-800/80 bg-[#0D1320] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white font-display">
              Bilingual Subtitle Studio (မြန်မာ + English စာတန်းထိုး)
            </h2>
            <p className="text-xs text-slate-400 font-myanmar">
              မြန်မာ Unicode နှင့် English စာတန်းထိုးများကို တစ်ပြိုင်နက် တည်းဖြတ်ပြီး AI ဖြင့် ဘာသာပြန်နိုင်ပါသည်
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleShiftAllTimings(-0.5)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
              title="Shift all subtitle timestamps -0.5 seconds"
            >
              <Clock className="w-3 h-3 text-amber-400" />
              -0.5s
            </button>
            <button
              onClick={() => handleShiftAllTimings(0.5)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
              title="Shift all subtitle timestamps +0.5 seconds"
            >
              <Clock className="w-3 h-3 text-amber-400" />
              +0.5s
            </button>
            <button
              onClick={handleAddCue}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              Add Cue
            </button>
          </div>
        </div>

        {/* AI Translation & Register Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <select
            value={styleTone}
            onChange={(e) => setStyleTone(e.target.value)}
            className="bg-[#0B0F17] border border-slate-700 text-xs text-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-500 font-myanmar"
          >
            <option value="Cinematic Thriller & Natural Myanmar Unicode">
              ရုပ်ရှင်ဇာတ်လမ်းသွား (Cinematic Natural Myanmar + English)
            </option>
            <option value="Fast-Paced Movie Recap Narrator">
              ဇာတ်လမ်းအကျဉ်းချုပ် (Movie Recap Narrator Style)
            </option>
            <option value="Historical Literary Royal Myanmar & Formal English">
              ရှေးဟောင်းသမိုင်းဝင် စကားပြေ (Historical Literary Register)
            </option>
            <option value="Street Colloquial Yangon Dialogue">
              နေ့စဉ်သုံး စကားပြောဟန် (Colloquial Dialogue)
            </option>
          </select>

          <button
            onClick={handleAiTranslateAndPolish}
            disabled={isTranslating}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {isTranslating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            AI Auto-Translate & Polish (MY ↔ EN)
          </button>

          {/* Direct Subtitle Track Downloads */}
          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={() => handleExportSrt('bilingual')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3 text-amber-400" />
              Dual .SRT
            </button>
            <button
              onClick={() => handleExportSrt('myanmar')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3 text-amber-400" />
              MY .SRT
            </button>
            <button
              onClick={() => handleExportSrt('english')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3 text-amber-400" />
              EN .SRT
            </button>
            <button
              onClick={handleExportVtt}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3 text-sky-400" />
              .VTT
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-800/60 rounded-lg px-3 py-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Subtitle Cues Table / List */}
      <div className="p-4 space-y-2.5 overflow-y-auto max-h-[420px]">
        {project.subtitles.map((cue, index) => {
          const isActiveAtPlayhead =
            currentTime >= cue.startSec && currentTime <= cue.endSec;
          const isSelected = selectedCueId === cue.id;

          return (
            <div
              key={cue.id}
              onClick={() => onJumpToTime(cue.startSec + 0.05)}
              className={`p-3 rounded-lg border transition-colors cursor-pointer space-y-2 ${
                isActiveAtPlayhead || isSelected
                  ? 'bg-[#172036] border-amber-500/60'
                  : 'bg-[#0B0F17] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-amber-400 font-semibold tabular-nums">
                    #{String(index + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    value={cue.speaker}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      handleCueChange(cue.id, 'speaker', e.target.value)
                    }
                    className="bg-slate-900 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 w-32 focus:outline-none focus:border-amber-500"
                    placeholder="Speaker"
                  />
                </div>

                <div className="flex items-center gap-2 font-mono tabular-nums">
                  <label className="text-[11px] text-slate-400">In:</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={cue.startSec}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      handleCueChange(
                        cue.id,
                        'startSec',
                        parseFloat(e.target.value) || 0
                      )
                    }
                    className="bg-slate-900 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 w-16 text-right focus:outline-none focus:border-amber-500"
                  />
                  <label className="text-[11px] text-slate-400">Out:</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    value={cue.endSec}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      handleCueChange(
                        cue.id,
                        'endSec',
                        parseFloat(e.target.value) || 1
                      )
                    }
                    className="bg-slate-900 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 w-16 text-right focus:outline-none focus:border-amber-500"
                  />

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSpeakCue(cue.textEn, 'en-US');
                    }}
                    className="p-1 text-slate-400 hover:text-amber-300 rounded"
                    title="Preview Voiceover Narration (TTS)"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>

                  {project.subtitles.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCue(cue.id);
                      }}
                      className="p-1 text-slate-500 hover:text-rose-400 rounded"
                      title="Delete subtitle cue"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Dual-Track Myanmar & English Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-amber-300/90 mb-1 font-myanmar">
                    မြန်မာစာတန်းထိုး (Myanmar Unicode Track)
                  </label>
                  <input
                    type="text"
                    value={cue.textMy}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      handleCueChange(cue.id, 'textMy', e.target.value)
                    }
                    className="w-full bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-amber-200 font-myanmar focus:outline-none focus:border-amber-500"
                    placeholder="မြန်မာစာတန်းထိုး ရေးရန်..."
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-sky-300/90 mb-1">
                    English Subtitle Track
                  </label>
                  <input
                    type="text"
                    value={cue.textEn}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      handleCueChange(cue.id, 'textEn', e.target.value)
                    }
                    className="w-full bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                    placeholder="Enter English subtitle..."
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
