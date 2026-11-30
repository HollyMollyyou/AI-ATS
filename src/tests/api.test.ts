import { afterEach, describe, expect, it, vi } from 'vitest';

async function api(enabled: boolean) {
  vi.resetModules();
  vi.stubEnv('VITE_API_ENABLED', String(enabled));
  return import('../services/api');
}
const json = (value: unknown) =>
  new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('honest service states', () => {
  it('does not send requests when integrations are disabled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = await api(false);
    await expect(service.fetchJobs(['React'], 'Developer')).rejects.toThrow('isn’t connected');
    await expect(service.fetchLearningVideos(['Docker'])).rejects.toThrow('isn’t connected');
    await expect(service.checkAiConnection()).rejects.toThrow('isn’t connected');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('rejects an HTML fallback instead of treating it as successful data', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }),
        ),
    );
    const service = await api(true);
    await expect(service.checkAiConnection()).rejects.toThrow('unexpected response');
  });
  it('does not accept malformed or contradictory model states', async () => {
    const service = await api(true);
    for (const state of [
      null,
      { ready: 'yes' },
      { ready: true, model: null },
      { ready: true, model: '   ' },
      {},
    ]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(state)));
      await expect(service.checkAiConnection()).rejects.toThrow('invalid status');
    }
  });
  it('only consumes videos with real-provider URL shapes and complete metadata', async () => {
    const valid = {
      id: 'backend-video',
      title: 'Backend-supplied title',
      channel: 'Backend-supplied channel',
      thumbnailUrl: 'https://i.ytimg.com/vi/backend-video/hqdefault.jpg',
      youtubeUrl: 'https://www.youtube.com/watch?v=backend-video',
      skill: 'Docker',
      durationSeconds: 600,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        json({
          videos: [
            valid,
            { ...valid, id: 'invalid-host', youtubeUrl: 'https://example.com/watch' },
            { ...valid, id: 'no-title', title: undefined },
          ],
        }),
      ),
    );
    const service = await api(true);
    const result = await service.fetchLearningVideos(['Docker']);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(valid);
  });
});

describe('AI analysis path', () => {
  const validAnalysis = {
    mode: 'local', // a stale/mislabeling server must not make AI output look local
    createdAt: new Date().toISOString(),
    resume: { name: 'cv.pdf', size: 1234, pages: 2, words: 500 },
    target: null,
    scores: {
      readiness: 70,
      parseability: 80,
      skillMatch: null,
      experienceMatch: null,
      jobFit: null,
    },
    skills: [],
    comparison: [],
    checks: [],
    recommendations: [],
    experienceYears: null,
    requiredYears: null,
  };
  const file = { name: 'cv.pdf', size: 1234, pages: 2 };

  it('coerces mode to ai for a complete payload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ analysis: validAnalysis })));
    const service = await api(true);
    const result = await service.analyzeResumeWithAI('resume text', file, null);
    expect(result.mode).toBe('ai');
  });

  it('rejects an incomplete payload so the caller falls back to local checks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ analysis: { ...validAnalysis, checks: undefined } })),
    );
    const service = await api(true);
    await expect(service.analyzeResumeWithAI('resume text', file, null)).rejects.toThrow(
      'incomplete',
    );
  });

  it('rejects a non-numeric readiness score', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          json({ analysis: { ...validAnalysis, scores: { ...validAnalysis.scores, readiness: 'high' } } }),
        ),
    );
    const service = await api(true);
    await expect(service.analyzeResumeWithAI('resume text', file, null)).rejects.toThrow(
      'incomplete',
    );
  });
});
