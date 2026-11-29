import { RecutProjectData, SubtitleCue } from '../types';

const DB_NAME = 'CineCutOfflineVaultDB';
const DB_VERSION = 1;
const STORE_NAME = 'offline_projects';

function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveProjectToOfflineVault(project: RecutProjectData): Promise<void> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({
      ...project,
      isOfflineCached: true,
      updatedAtIso: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllOfflineProjects(): Promise<RecutProjectData[]> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as RecutProjectData[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineProject(id: string): Promise<void> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Format seconds into SRT timestamp: HH:MM:SS,mmm
function formatSrtTime(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const ms = Math.round((sec - Math.floor(sec)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

// Format seconds into WebVTT timestamp: HH:MM:SS.mmm
function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(',', '.');
}

export function generateSrtContent(
  cues: SubtitleCue[],
  mode: 'bilingual' | 'myanmar' | 'english'
): string {
  return cues
    .map((cue, index) => {
      const timeLine = `${formatSrtTime(cue.startSec)} --> ${formatSrtTime(cue.endSec)}`;
      let textBlock = '';
      if (mode === 'bilingual') {
        textBlock = `${cue.textMy}\n${cue.textEn}`;
      } else if (mode === 'myanmar') {
        textBlock = cue.textMy;
      } else {
        textBlock = cue.textEn;
      }
      return `${index + 1}\n${timeLine}\n${textBlock}\n`;
    })
    .join('\n');
}

export function generateVttContent(
  cues: SubtitleCue[],
  mode: 'bilingual' | 'myanmar' | 'english'
): string {
  const body = cues
    .map((cue, index) => {
      const timeLine = `${formatVttTime(cue.startSec)} --> ${formatVttTime(cue.endSec)}`;
      let textBlock = '';
      if (mode === 'bilingual') {
        textBlock = `${cue.textMy}\n${cue.textEn}`;
      } else if (mode === 'myanmar') {
        textBlock = cue.textMy;
      } else {
        textBlock = cue.textEn;
      }
      return `${index + 1}\n${timeLine}\n${textBlock}\n`;
    })
    .join('\n');
  return `WEBVTT\n\n${body}`;
}

export function triggerFileDownload(filename: string, content: string | Blob, mimeType: string) {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
