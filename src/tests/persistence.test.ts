import { describe, expect, it } from 'vitest';
import {
  clearPersistedWorkspace,
  loadPersistedWorkspace,
  loadSavedJobs,
  saveSavedJobs,
  saveWorkspaceState,
  type StorageLike,
} from '../lib/persistence';
import type { Analysis } from '../types';
import { createSampleAnalysis } from '../data/demo';

function makeStorage(): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    dump: () => Object.fromEntries(map),
  };
}

const target = { title: 'Frontend Developer', company: 'Acme', text: 'React and TypeScript' };

describe('tab-scoped workspace persistence', () => {
  it('round-trips resume text, target and analysis', () => {
    const storage = makeStorage();
    const analysis: Analysis = createSampleAnalysis();
    saveWorkspaceState({ resumeText: 'Experienced React developer…', target, analysis }, storage);
    const restored = loadPersistedWorkspace(storage);
    expect(restored?.resumeText).toBe('Experienced React developer…');
    expect(restored?.target).toEqual(target);
    expect(restored?.analysis?.mode).toBe('sample');
  });
  it('restores even without an analysis on hand', () => {
    const storage = makeStorage();
    saveWorkspaceState({ resumeText: 'plain text', target, analysis: null }, storage);
    expect(loadPersistedWorkspace(storage)).toMatchObject({
      resumeText: 'plain text',
      analysis: null,
    });
  });
  it('rejects corrupt payloads and wipes the keys', () => {
    const storage = makeStorage();
    storage.setItem('ats-buddy:resume-text', '"text"');
    storage.setItem('ats-buddy:target', 'not json');
    expect(loadPersistedWorkspace(storage)).toBeNull();
    expect(storage.getItem('ats-buddy:resume-text')).toBeNull();
  });
  it('rejects structurally invalid analysis objects', () => {
    const storage = makeStorage();
    saveWorkspaceState({ resumeText: 'text', target, analysis: null }, storage);
    storage.setItem(
      'ats-buddy:analysis',
      JSON.stringify({ mode: 'ai', createdAt: 'now', resume: {}, scores: {} }),
    );
    expect(loadPersistedWorkspace(storage)).toBeNull();
  });
  it('refuses to persist absurdly large resume text', () => {
    const storage = makeStorage();
    const ok = saveWorkspaceState(
      { resumeText: 'x'.repeat(500_001), target, analysis: null },
      storage,
    );
    expect(ok).toBe(false);
    expect(storage.getItem('ats-buddy:resume-text')).toBeNull();
  });
  it('clear wipes everything it wrote', () => {
    const storage = makeStorage();
    saveWorkspaceState({ resumeText: 'text', target, analysis: createSampleAnalysis() }, storage);
    clearPersistedWorkspace(storage);
    expect(storage.dump()).toEqual({});
  });
  it('round-trips saved job ids and caps noise', () => {
    const storage = makeStorage();
    saveSavedJobs(new Set(['job-1', 'job-2']), storage);
    expect([...loadSavedJobs(storage)].sort()).toEqual(['job-1', 'job-2']);
    storage.setItem('ats-buddy:saved-jobs', JSON.stringify([42, 'ok-id', null]));
    expect([...loadSavedJobs(storage)]).toEqual(['ok-id']);
    storage.setItem('ats-buddy:saved-jobs', 'not json');
    expect(loadSavedJobs(storage).size).toBe(0);
  });
});
