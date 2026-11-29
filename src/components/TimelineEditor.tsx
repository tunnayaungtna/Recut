import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Scissors,
  Trash2,
  Film,
  Languages,
  Activity,
  Magnet,
  SkipForward,
  Volume2,
} from 'lucide-react';
import { RecutProjectData, SceneClip, VisualKey, formatCinemaTimecode } from '../types';
import {
  generateProjectAudioWaveform,
  snapTimeToNearestAudioPeak,
  AudioPeakPoint,
} from '../utils/audioWaveform';

interface TimelineEditorProps {
  project: RecutProjectData;
  currentTime: number;
  onTimeChange: (sec: number) => void;
  onSplitSceneAtPlayhead: (overrideSplitSec?: number) => void;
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
  const [snapToPeaks, setSnapToPeaks] = useState<boolean>(true);
  const [hoverInfo, setHoverInfo] = useState<{
    timeSec: number;
    dbLabel: string;
    peakLabel: string | null;
    leftPct: number;
  } | null>(null);

  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const { totalDuration, samples, peaks, sceneBoundaries } = useMemo(
    () => generateProjectAudioWaveform(project, 180),
    [project]
  );

  const playheadPercent = Math.min(
    Math.max((currentTime / totalDuration) * 100, 0),
    100
  );

  // Compute current instantaneous dBFS at playhead
  const currentSampleIndex = Math.min(
    Math.floor((currentTime / totalDuration) * samples.length),
    samples.length - 1
  );
  const currentSample = samples[Math.max(0, currentSampleIndex)] || {
    amplitude: 0.45,
    isPeak: false,
  };
  const currentDb = (-18 * (1 - currentSample.amplitude) - 0.8).toFixed(1);

  // Check if playhead is currently aligned with an audio peak
  const activeAlignedPeak: AudioPeakPoint | undefined = peaks.find(
    (p) => Math.abs(p.timeSec - currentTime) <= 0.16
  );

  // Draw High-Precision Dual-Layer Stereo Audio Waveform & Peak Markers on HTML5 Canvas
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(rect.width, 640);
    const h = Math.max(rect.height, 76);

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const midY = h / 2;

    // Subtle horizontal dB reference grid lines (-6dB, 0dB center, -6dB)
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    [0.22, 0.5, 0.78].forEach((ratio) => {
      ctx.beginPath();
      ctx.moveTo(0, h * ratio);
      ctx.lineTo(w, h * ratio);
      ctx.stroke();
    });

    // Draw Scene Transition Alignment Guides on the waveform
    sceneBoundaries.forEach((boundarySec) => {
      const x = (boundarySec / totalDuration) * w;
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.restore();
    });

    // Draw mirrored stereo waveform bars (Peak outer envelope + RMS inner core)
    const barStep = w / samples.length;
    const barWidth = Math.max(barStep * 0.66, 1.8);

    samples.forEach((sample, idx) => {
      const x = idx * barStep;
      const isPassed = sample.timeSec <= currentTime;
      const halfPeakHeight = sample.amplitude * (h * 0.45);
      const halfRmsHeight = sample.rms * (h * 0.42);

      // Outer Peak Envelope
      if (sample.isPeak) {
        ctx.fillStyle = isPassed
          ? 'rgba(251, 191, 36, 0.92)'
          : 'rgba(245, 158, 11, 0.55)';
      } else if (sample.isActiveDialogue) {
        ctx.fillStyle = isPassed
          ? 'rgba(45, 212, 191, 0.85)'
          : 'rgba(45, 212, 191, 0.35)';
      } else {
        ctx.fillStyle = isPassed
          ? 'rgba(56, 189, 248, 0.65)'
          : 'rgba(71, 85, 105, 0.55)';
      }

      ctx.beginPath();
      ctx.roundRect(
        x,
        midY - halfPeakHeight,
        barWidth,
        halfPeakHeight * 2,
        1.5
      );
      ctx.fill();

      // Inner High-Density RMS Energy Core
      ctx.fillStyle = isPassed
        ? 'rgba(16, 185, 129, 0.9)'
        : 'rgba(100, 116, 139, 0.45)';
      ctx.fillRect(x, midY - halfRmsHeight, barWidth, halfRmsHeight * 2);
    });

    // Draw Transient Peak Diamond Markers along the top ridge
    peaks.forEach((peak) => {
      const px = (peak.timeSec / totalDuration) * w;
      const isNearPlayhead = Math.abs(peak.timeSec - currentTime) <= 0.16;

      ctx.save();
      ctx.translate(px, 9);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle =
        peak.kind === 'scene-impact'
          ? '#F43F5E'
          : isNearPlayhead
            ? '#FBBF24'
            : '#2DD4BF';
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    });

    ctx.restore();
  }, [samples, peaks, sceneBoundaries, currentTime, totalDuration]);

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.min(Math.max(clickX / rect.width, 0), 1);
    const rawTime = Number((ratio * totalDuration).toFixed(2));

    if (snapToPeaks) {
      const { snappedTime } = snapTimeToNearestAudioPeak(
        rawTime,
        peaks,
        sceneBoundaries,
        0.32
      );
      onTimeChange(snappedTime);
    } else {
      onTimeChange(rawTime);
    }
  };

  const handleWaveformMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    const ratio = relX / rect.width;
    const hoverTime = Number((ratio * totalDuration).toFixed(2));
    const idx = Math.min(
      Math.floor(ratio * samples.length),
      samples.length - 1
    );
    const sample = samples[Math.max(0, idx)];
    const dbVal = sample
      ? `${(-18 * (1 - sample.amplitude) - 0.8).toFixed(1)} dBFS`
      : '-14.0 dBFS';

    const nearbyPeak = peaks.find((p) => Math.abs(p.timeSec - hoverTime) <= 0.28);

    setHoverInfo({
      timeSec: nearbyPeak && snapToPeaks ? nearbyPeak.timeSec : hoverTime,
      dbLabel: nearbyPeak ? nearbyPeak.dbLabel : dbVal,
      peakLabel: nearbyPeak ? nearbyPeak.label : null,
      leftPct: ratio * 100,
    });
  };

  const handleJumpToNextPeak = () => {
    const nextPeak =
      peaks.find((p) => p.timeSec > currentTime + 0.12) || peaks[0];
    if (nextPeak) {
      onTimeChange(nextPeak.timeSec);
    }
  };

  const handleSplitAtNearestPeak = () => {
    const { snappedTime } = snapTimeToNearestAudioPeak(
      currentTime,
      peaks,
      sceneBoundaries,
      0.6
    );
    onTimeChange(snappedTime);
    onSplitSceneAtPlayhead(snappedTime);
  };

  return (
    <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden flex flex-col">
      {/* NLE Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0D1320] border-b border-slate-800/80">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-200">
            Multi-Track NLE Timeline & Audio Peak Aligner
          </span>
          <span className="text-xs text-slate-500">·</span>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {project.scenes.length} Scenes · {project.subtitles.length} Cues ·{' '}
            {peaks.length} Audio Peaks
          </span>
          {activeAlignedPeak && (
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded">
              PEAK LOCKED ({activeAlignedPeak.dbLabel})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Snap to Audio Peaks Toggle */}
          <button
            onClick={() => setSnapToPeaks(!snapToPeaks)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              snapToPeaks
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
            title="Snap playhead and cuts to audio peaks and scene transitions"
          >
            <Magnet className="w-3.5 h-3.5" />
            Peak Snap: {snapToPeaks ? 'ON' : 'OFF'}
          </button>

          {/* Jump to Next Audio Peak */}
          <button
            onClick={handleJumpToNextPeak}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-800/90 hover:bg-slate-700 text-teal-300 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            title="Jump playhead to next audio transient peak (Hotkey: P)"
          >
            <SkipForward className="w-3.5 h-3.5" />
            Next Peak [P]
          </button>

          {/* Split Clip at Playhead / Peak */}
          <button
            onClick={
              snapToPeaks
                ? handleSplitAtNearestPeak
                : () => onSplitSceneAtPlayhead()
            }
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/40 rounded-lg hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
            title="Split active scene clip at playhead or nearest audio peak (Hotkey: S)"
          >
            <Scissors className="w-3.5 h-3.5" />
            Razor Split [S] ({currentTime.toFixed(2)}s)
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
                {formatCinemaTimecode(sec)}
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
              V1 · Cinema Recut Clips (Scene Transitions Aligned with A1 Peaks)
            </span>
            <span className="font-mono tabular-nums">
              Total {formatCinemaTimecode(totalDuration)} ({totalDuration.toFixed(1)}s) · 24.00 fps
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
              စာတန်းထိုးနှင့် အသံလှိုင်း ချိန်ညှိလမ်းကြောင်း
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

        {/* Track A1: High-Precision Interactive Audio Waveform & Transient Peak Aligner */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
            <span className="font-mono flex items-center gap-1.5 text-slate-300">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              A1 · 48kHz Stereo Master Waveform & Transient Peak Markers
            </span>

            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
              <span className="flex items-center gap-1 text-teal-300">
                <span className="inline-block w-2 h-2 rotate-45 bg-teal-400" />
                Dialogue Peak
              </span>
              <span className="flex items-center gap-1 text-rose-400">
                <span className="inline-block w-2 h-2 rotate-45 bg-rose-500" />
                Scene Impact
              </span>
              <span className="flex items-center gap-1 text-emerald-400">
                <Volume2 className="w-3 h-3" />
                Live: {currentDb} dBFS
              </span>
            </div>
          </div>

          <div
            onClick={handleTrackClick}
            onMouseMove={handleWaveformMouseMove}
            onMouseLeave={() => setHoverInfo(null)}
            className="relative h-20 bg-[#0B0F17] border border-slate-800 rounded-lg cursor-pointer overflow-hidden group"
          >
            {/* HTML5 Canvas Stereo Waveform */}
            <canvas
              ref={waveformCanvasRef}
              className="w-full h-full block"
            />

            {/* Clickable Peak Badges for 1-click alignment */}
            {peaks.map((peak) => {
              const leftPct = (peak.timeSec / totalDuration) * 100;
              return (
                <button
                  key={peak.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTimeChange(peak.timeSec);
                  }}
                  style={{ left: `${leftPct}%` }}
                  className="absolute top-0 bottom-0 -ml-1.5 w-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-end pb-1"
                  title={`${peak.label} at ${peak.timeSec.toFixed(2)}s (${peak.dbLabel}) — Click to align playhead`}
                >
                  <span className="px-1 py-0.2 text-[9px] font-mono bg-slate-950/90 border border-amber-400/60 text-amber-300 rounded whitespace-nowrap">
                    {peak.timeSec.toFixed(1)}s
                  </span>
                </button>
              );
            })}

            {/* Hover Inspection Tooltip & Guide Line */}
            {hoverInfo && (
              <>
                <div
                  style={{ left: `${hoverInfo.leftPct}%` }}
                  className="absolute top-0 bottom-0 w-px bg-teal-400/60 pointer-events-none z-10"
                />
                <div
                  style={{
                    left: `${Math.min(Math.max(hoverInfo.leftPct, 8), 88)}%`,
                  }}
                  className="absolute top-1.5 -translate-x-1/2 z-30 pointer-events-none bg-slate-950/95 border border-slate-700 px-2 py-0.5 rounded text-[10px] font-mono tabular-nums text-slate-200 whitespace-nowrap shadow-lg"
                >
                  {hoverInfo.timeSec.toFixed(2)}s · {hoverInfo.dbLabel}
                  {hoverInfo.peakLabel ? ` · ${hoverInfo.peakLabel}` : ''}
                </div>
              </>
            )}

            {/* Playhead Line */}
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
