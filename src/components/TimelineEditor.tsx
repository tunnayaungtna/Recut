import React from 'react';
import {
  Scissors,
  Plus,
  Trash2,
  Film,
  Languages,
  Activity,
} from 'lucide-react';
import { RecutProjectData, SceneClip, VisualKey } from '../types';

interface TimelineEditorProps {
  project: RecutProjectData;
  currentTime: number;
  onTimeChange: (sec: number) => void;
  onSplitSceneAtPlayhead: () => void;
  onAddScene: (visualKey: VisualKey) => void;
  onDeleteScene: (sceneId: string) => void;
  onSelectCueId?: (cueId: string) => void;
}

export const TimelineEditor: React.FC<TimelineEditorProps> = ({
  project,
  currentTime,
  onTimeChange,
  onSplitSceneAtPlayhead,
  onAddScene,
  onDeleteScene,
  onSelectCueId,
}) => {
  const totalDuration =
    project.scenes.length > 0
      ? Math.max(...project.scenes.map((s) => s.endSec), 24)
      : 24;

  const playheadPercent = Math.min(
    Math.max((currentTime / totalDuration) * 100, 0),
    100
  );

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.min(Math.max(clickX / rect.width, 0), 1);
    onTimeChange(Number((ratio * totalDuration).toFixed(1)));
  };

  // Deterministic audio waveform bars for V1/A1 dialogue pacing
  const waveformBars = Array.from({ length: 64 }, (_, i) => {
    const val = Math.sin(i * 0.65) * 0.4 + Math.cos(i * 1.3) * 0.35 + 0.5;
    return Math.min(Math.max(Math.round(val * 100), 18), 96);
  });

  return (
    <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col">
      {/* NLE Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0D1320] border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-slate-200">
            Multi-Track NLE Timeline
          </span>
          <span className="text-xs text-slate-500">·</span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {project.scenes.length} Scenes · {project.subtitles.length} Bilingual Cues
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onSplitSceneAtPlayhead}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/40 rounded-lg hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
            title="Split active scene clip at playhead position"
          >
            <Scissors className="w-3.5 h-3.5" />
            Razor Split at {currentTime.toFixed(1)}s
          </button>

          <div className="flex items-center gap-1">
            {(
              [
                { key: 'noir', label: '+ Noir' },
                { key: 'pagoda', label: '+ Bagan' },
                { key: 'alley', label: '+ Yangon' },
                { key: 'scifi', label: '+ Horizon' },
              ] as { key: VisualKey; label: string }[]
            ).map((btn) => (
              <button
                key={btn.key}
                onClick={() => onAddScene(btn.key)}
                className="px-2.5 py-1 text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700/80 transition-colors whitespace-nowrap shrink-0"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Timecode Ruler & Tracks Container */}
      <div className="p-4 space-y-2.5 relative select-none">
        {/* Timecode Ruler */}
        <div
          onClick={handleTrackClick}
          className="relative h-6 bg-[#0B0F17] border border-slate-800 rounded-md cursor-pointer flex items-center justify-between px-2 text-[11px] font-mono tabular-nums text-slate-500"
        >
          {Array.from({ length: 7 }, (_, i) => {
            const sec = Math.round((totalDuration / 6) * i);
            return (
              <span key={i} className="relative z-10">
                00:{String(sec).padStart(2, '0')}s
              </span>
            );
          })}
          {/* Playhead Needle on Ruler */}
          <div
            style={{ left: `${playheadPercent}%` }}
            className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-20 pointer-events-none"
          >
            <div className="w-2.5 h-2.5 -ml-1 bg-amber-400 rotate-45 transform origin-center" />
          </div>
        </div>

        {/* Track V1: Video Recut Scene Clips */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span className="font-mono flex items-center gap-1.5 text-slate-300">
              <Film className="w-3 h-3 text-amber-400" />
              V1 · Cinema Recut Clips
            </span>
            <span className="font-mono tabular-nums">
              Total {totalDuration.toFixed(1)}s
            </span>
          </div>
          <div
            onClick={handleTrackClick}
            className="relative h-14 bg-[#0B0F17] border border-slate-800 rounded-lg overflow-hidden cursor-pointer flex"
          >
            {project.scenes.map((scene: SceneClip) => {
              const leftPct = (scene.startSec / totalDuration) * 100;
              const widthPct =
                ((scene.endSec - scene.startSec) / totalDuration) * 100;
              const isCurrent =
                currentTime >= scene.startSec && currentTime <= scene.endSec;

              return (
                <div
                  key={scene.id}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`absolute top-1 bottom-1 rounded-md border px-2.5 py-1 flex flex-col justify-between overflow-hidden transition-colors ${
                    isCurrent
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-800/75 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">
                      {scene.title}
                    </span>
                    {project.scenes.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteScene(scene.id);
                        }}
                        className="text-slate-400 hover:text-rose-400 p-0.5 rounded"
                        title="Remove scene clip"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
                    <span className="truncate">{scene.aiNote}</span>
                    <span className="shrink-0 ml-1">
                      {scene.startSec.toFixed(1)}s–{scene.endSec.toFixed(1)}s
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Playhead Line */}
            <div
              style={{ left: `${playheadPercent}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-20 pointer-events-none"
            />
          </div>
        </div>

        {/* Track S1: Myanmar + English Bilingual Subtitle Cues */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span className="font-mono flex items-center gap-1.5 text-slate-300">
              <Languages className="w-3 h-3 text-sky-400" />
              S1 · မြန်မာ + English Subtitle Cues
            </span>
            <span className="font-myanmar text-slate-400">
              စာတန်းထိုး အချိန်ညှိလမ်းကြောင်း
            </span>
          </div>
          <div
            onClick={handleTrackClick}
            className="relative h-14 bg-[#0B0F17] border border-slate-800 rounded-lg overflow-hidden cursor-pointer"
          >
            {project.subtitles.map((cue) => {
              const leftPct = (cue.startSec / totalDuration) * 100;
              const widthPct =
                ((cue.endSec - cue.startSec) / totalDuration) * 100;
              const isCurrent =
                currentTime >= cue.startSec && currentTime <= cue.endSec;

              return (
                <div
                  key={cue.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTimeChange(cue.startSec + 0.05);
                    onSelectCueId?.(cue.id);
                  }}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`absolute top-1 bottom-1 rounded-md border px-2 py-1 flex flex-col justify-center overflow-hidden transition-colors ${
                    isCurrent
                      ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                      : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <p className="text-[11px] font-myanmar font-semibold text-amber-300 truncate leading-tight">
                    {cue.textMy}
                  </p>
                  <p className="text-[10px] text-slate-300 truncate leading-tight">
                    {cue.textEn}
                  </p>
                </div>
              );
            })}

            {/* Playhead Line */}
            <div
              style={{ left: `${playheadPercent}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-20 pointer-events-none"
            />
          </div>
        </div>

        {/* Track A1: Bilingual Voiceover & Cinema Audio Transient Waveform */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span className="font-mono flex items-center gap-1.5 text-slate-300">
              <Activity className="w-3 h-3 text-emerald-400" />
              A1 · Master Voiceover & Score Transients (48kHz PCM)
            </span>
            <span className="font-mono tabular-nums text-emerald-400">
              -14.0 LUFS Normalized
            </span>
          </div>
          <div
            onClick={handleTrackClick}
            className="relative h-10 bg-[#0B0F17] border border-slate-800 rounded-lg px-2 flex items-center justify-between gap-0.5 cursor-pointer overflow-hidden"
          >
            {waveformBars.map((barHeight, idx) => {
              const barTime = (idx / waveformBars.length) * totalDuration;
              const isPassed = barTime <= currentTime;
              return (
                <div
                  key={idx}
                  style={{ height: `${barHeight}%` }}
                  className={`flex-1 rounded-full transition-colors ${
                    isPassed ? 'bg-emerald-400/80' : 'bg-slate-700/70'
                  }`}
                />
              );
            })}
            <div
              style={{ left: `${playheadPercent}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 z-20 pointer-events-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
