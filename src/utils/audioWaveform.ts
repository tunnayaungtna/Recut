import { RecutProjectData } from '../types';

export interface AudioPeakPoint {
  id: string;
  timeSec: number;
  amplitude: number; // 0.0 to 1.0
  dbLabel: string; // e.g. "-2.1 dBFS"
  kind: 'dialogue-transient' | 'scene-impact' | 'cadence-accent';
  label: string;
}

export interface WaveformSample {
  timeSec: number;
  amplitude: number; // 0.12 to 1.0
  rms: number; // 0.08 to 0.78
  isPeak: boolean;
  isSceneBoundary: boolean;
  isActiveDialogue: boolean;
}

/**
 * Generates deterministic high-density audio waveform samples and transient peak points
 * synchronized with the project's scenes and bilingual subtitle dialogue cues.
 */
export function generateProjectAudioWaveform(
  project: RecutProjectData,
  sampleCount = 160
): {
  totalDuration: number;
  samples: WaveformSample[];
  peaks: AudioPeakPoint[];
  sceneBoundaries: number[];
} {
  const totalDuration =
    project.scenes.length > 0
      ? Math.max(...project.scenes.map((s) => s.endSec), 12)
      : 24;

  const sceneBoundaries: number[] = [];
  project.scenes.forEach((sc) => {
    if (sc.startSec > 0.1 && !sceneBoundaries.includes(sc.startSec)) {
      sceneBoundaries.push(Number(sc.startSec.toFixed(2)));
    }
  });

  // Seed hash from project id so each project has a distinct realistic waveform profile
  let seed = 0;
  for (let i = 0; i < project.id.length; i++) {
    seed = (seed * 31 + project.id.charCodeAt(i)) % 9973;
  }

  const samples: WaveformSample[] = [];
  const peaks: AudioPeakPoint[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const timeSec = Number(((i / sampleCount) * totalDuration).toFixed(2));

    // Check if inside an active dialogue subtitle cue
    const activeCue = project.subtitles.find(
      (c) => timeSec >= c.startSec && timeSec <= c.endSec
    );

    // Check proximity to scene boundary (impact riser / hit)
    const nearBoundary = sceneBoundaries.some(
      (b) => Math.abs(timeSec - b) <= totalDuration / sampleCount
    );

    // Check proximity to dialogue onset (first 0.35s of a subtitle cue)
    const isDialogueOnset = project.subtitles.some(
      (c) => Math.abs(timeSec - (c.startSec + 0.25)) <= totalDuration / sampleCount
    );

    // Multi-harmonic synthesis for realistic dialogue + cinema score envelope
    const h1 = Math.sin(i * 0.55 + seed * 0.1) * 0.24;
    const h2 = Math.cos(i * 1.35 + seed * 0.05) * 0.19;
    const h3 = Math.sin(i * 2.75) * 0.14;
    const dialogueBoost = activeCue ? 0.26 : -0.08;
    const transientBoost = nearBoundary ? 0.34 : isDialogueOnset ? 0.28 : 0;

    const rawAmp = 0.44 + h1 + h2 + h3 + dialogueBoost + transientBoost;
    const amplitude = Math.min(Math.max(Number(rawAmp.toFixed(3)), 0.12), 0.98);
    const rms = Math.min(Math.max(Number((amplitude * 0.68).toFixed(3)), 0.08), 0.78);

    const isPeak = amplitude >= 0.82 || nearBoundary || isDialogueOnset;

    samples.push({
      timeSec,
      amplitude,
      rms,
      isPeak,
      isSceneBoundary: nearBoundary,
      isActiveDialogue: Boolean(activeCue),
    });
  }

  // Extract well-spaced peak markers (minimum 1.1s apart) for snapping & visual markers
  let lastPeakTime = -2;
  samples.forEach((s, idx) => {
    if (s.isPeak && s.timeSec - lastPeakTime >= 1.1 && s.timeSec > 0.3 && s.timeSec < totalDuration - 0.3) {
      lastPeakTime = s.timeSec;
      const dbVal = (-18 * (1 - s.amplitude) - 0.8).toFixed(1);
      const kind: AudioPeakPoint['kind'] = s.isSceneBoundary
        ? 'scene-impact'
        : s.isActiveDialogue
          ? 'dialogue-transient'
          : 'cadence-accent';

      peaks.push({
        id: `peak_${idx}`,
        timeSec: s.timeSec,
        amplitude: s.amplitude,
        dbLabel: `${dbVal} dBFS`,
        kind,
        label: s.isSceneBoundary
          ? 'Scene Transition Impact Peak'
          : s.isActiveDialogue
            ? 'Dialogue Onset Transient'
            : 'Score Rhythm Peak',
      });
    }
  });

  return {
    totalDuration,
    samples,
    peaks,
    sceneBoundaries,
  };
}

/**
 * Finds the nearest audio peak or scene boundary within `snapThresholdSec`.
 */
export function snapTimeToNearestAudioPeak(
  targetTimeSec: number,
  peaks: AudioPeakPoint[],
  sceneBoundaries: number[],
  snapThresholdSec = 0.35
): { snappedTime: number; snappedPeak: AudioPeakPoint | null; snappedBoundary: boolean } {
  let closestPeak: AudioPeakPoint | null = null;
  let minDiff = snapThresholdSec;

  for (const peak of peaks) {
    const diff = Math.abs(peak.timeSec - targetTimeSec);
    if (diff <= minDiff) {
      minDiff = diff;
      closestPeak = peak;
    }
  }

  if (closestPeak) {
    return {
      snappedTime: closestPeak.timeSec,
      snappedPeak: closestPeak,
      snappedBoundary: closestPeak.kind === 'scene-impact',
    };
  }

  for (const b of sceneBoundaries) {
    if (Math.abs(b - targetTimeSec) <= snapThresholdSec) {
      return {
        snappedTime: b,
        snappedPeak: null,
        snappedBoundary: true,
      };
    }
  }

  return {
    snappedTime: Number(targetTimeSec.toFixed(2)),
    snappedPeak: null,
    snappedBoundary: false,
  };
}
