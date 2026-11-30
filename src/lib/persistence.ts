import type { Analysis, JobDescription } from '../types';

/**
 * Tab-scoped persistence for the workspace.
 *
 * Only session storage is used — data survives a refresh but is wiped when the
 * tab closes, and never leaves the device. Nothing here is "an account" or
 * "history"; Clear workspace wipes it immediately. The raw File object cannot
 * be restored (browser handles aren't serializable), so the extracted text is
 * what comes back after a refresh.
 */
export interface PersistedWorkspace {
  resumeText: string;
  target: JobDescription;
  analysis: Analysis | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEYS = {
  resumeText: 'ats-buddy:resume-text',
  target: 'ats-buddy:target',
  analysis: 'ats-buddy:analysis',
  savedJobs: 'ats-buddy:saved-jobs',
} as const;

/** Resume text beyond this is not persisted — the extracted text cap is 500k. */
const MAX_RESUME_TEXT = 500_000;
const MAX_SAVED_JOBS = 200;
const MAX_STRING = 25_000;

function defaultStorage(): StorageLike | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    // Storage can throw in private modes — treat as unavailable.
    return null;
  }
}

function asString(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.length <= max ? value : null;
}

function isValidTarget(value: unknown): value is JobDescription {
  if (!value || typeof value !== 'object') return false;
  const target = value as JobDescription;
  return (
    typeof target.title === 'string' &&
    target.title.length <= 120 &&
    typeof target.company === 'string' &&
    target.company.length <= 120 &&
    asString(target.text, MAX_STRING) !== null
  );
}

const SKILL_CATEGORIES = ['Development', 'Design', 'Tools & workflow', 'Data', 'Professional'];

function isValidAnalysis(value: unknown): value is Analysis {
  if (!value || typeof value !== 'object') return false;
  const analysis = value as Analysis;
  const scores = analysis.scores;
  if (
    !['sample', 'local', 'ai'].includes(analysis.mode) ||
    typeof analysis.createdAt !== 'string' ||
    !analysis.resume ||
    typeof analysis.resume.name !== 'string' ||
    typeof analysis.resume.size !== 'number' ||
    typeof analysis.resume.pages !== 'number' ||
    typeof analysis.resume.words !== 'number' ||
    !scores ||
    typeof scores.readiness !== 'number' ||
    typeof scores.parseability !== 'number' ||
    !Array.isArray(analysis.skills) ||
    !Array.isArray(analysis.comparison) ||
    !Array.isArray(analysis.checks) ||
    !Array.isArray(analysis.recommendations) ||
    !Array.isArray(analysis.skills) ||
    (analysis.target !== null && !isValidTarget(analysis.target))
  ) {
    return false;
  }
  return analysis.skills.every(
    (skill) =>
      skill &&
      typeof skill.id === 'string' &&
      typeof skill.name === 'string' &&
      SKILL_CATEGORIES.includes(skill.category),
  );
}

export function saveWorkspaceState(
  state: PersistedWorkspace,
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    if (state.resumeText.length > MAX_RESUME_TEXT) return false;
    const analysisJson = state.analysis ? JSON.stringify(state.analysis) : null;
    if (analysisJson && analysisJson.length > 2_000_000) return false;
    storage.setItem(KEYS.resumeText, JSON.stringify(state.resumeText));
    storage.setItem(KEYS.target, JSON.stringify(state.target));
    if (analysisJson) storage.setItem(KEYS.analysis, analysisJson);
    else storage.removeItem(KEYS.analysis);
    return true;
  } catch {
    // Quota or serialization trouble — persistence is best-effort.
    return false;
  }
}

export function loadPersistedWorkspace(
  storage: StorageLike | null = defaultStorage(),
): PersistedWorkspace | null {
  if (!storage) return null;
  try {
    const rawText = storage.getItem(KEYS.resumeText);
    const rawTarget = storage.getItem(KEYS.target);
    if (!rawText || !rawTarget) return null;
    const resumeText = JSON.parse(rawText) as unknown;
    const target = JSON.parse(rawTarget) as unknown;
    if (asString(resumeText, MAX_RESUME_TEXT) === null) throw new Error('resume too large');
    if (!isValidTarget(target)) throw new Error('target invalid');
    let analysis: Analysis | null = null;
    const rawAnalysis = storage.getItem(KEYS.analysis);
    if (rawAnalysis) {
      const parsed = JSON.parse(rawAnalysis) as unknown;
      if (!isValidAnalysis(parsed)) throw new Error('analysis invalid');
      analysis = parsed;
    }
    return { resumeText: resumeText as string, target, analysis };
  } catch {
    // Corrupt or outdated payload — wipe and start clean rather than crash.
    clearPersistedWorkspace(storage);
    return null;
  }
}

export function clearPersistedWorkspace(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(KEYS.resumeText);
    storage.removeItem(KEYS.target);
    storage.removeItem(KEYS.analysis);
  } catch {
    /* best effort */
  }
}

export function loadSavedJobs(storage: StorageLike | null = defaultStorage()): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(KEYS.savedJobs);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed
        .filter((id): id is string => typeof id === 'string' && id.length <= 128)
        .slice(0, MAX_SAVED_JOBS),
    );
  } catch {
    return new Set();
  }
}

export function saveSavedJobs(
  ids: Set<string>,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(KEYS.savedJobs, JSON.stringify([...ids].slice(0, MAX_SAVED_JOBS)));
  } catch {
    /* best effort */
  }
}
