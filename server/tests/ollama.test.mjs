import { after, before, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

// NOTE: the app reads OLLAMA_MODEL / AI_PROVIDER at module load, so the
// environment must be set before the import — hence a dynamic import in before().
let app;

// Ollama (local model) provider path. The "Ollama server" is mocked via fetch;
// the Gemini endpoint must NEVER be called in these tests.

const realFetch = globalThis.fetch.bind(globalThis);
let server;
let base;
const calls = [];
let ollamaTags; // behaviour switch for /api/tags
let ollamaChat; // behaviour switch for /api/chat

const cannedAnalysis = {
  readiness: 50,
  parseability: 77,
  experienceYears: 6,
  requiredYears: 3,
  skills: [{ id: 'react', name: 'React', category: 'Development' }],
  comparison: [
    {
      id: 'react',
      required: 'React',
      existing: 'React',
      status: 'matched',
      category: 'Development',
      detail: 'Found in both.',
    },
  ],
  checks: [
    { id: 'text', label: 'Readable resume text', passed: true, weight: 18, description: 'd' },
    { id: 'email', label: 'Email address included', passed: true, weight: 10, description: 'd' },
    { id: 'phone', label: 'Phone number included', passed: true, weight: 6, description: 'd' },
    {
      id: 'experience',
      label: 'Clear experience section',
      passed: true,
      weight: 14,
      description: 'd',
    },
    {
      id: 'education',
      label: 'Education section present',
      passed: true,
      weight: 10,
      description: 'd',
    },
    { id: 'skills', label: 'Dedicated skills section', passed: true, weight: 12, description: 'd' },
    {
      id: 'projects',
      label: 'Projects or achievements',
      passed: true,
      weight: 8,
      description: 'd',
    },
    { id: 'impact', label: 'Measurable impact', passed: true, weight: 8, description: 'd' },
    { id: 'length', label: 'Focused resume length', passed: true, weight: 8, description: 'd' },
    {
      id: 'summary',
      label: 'Professional introduction',
      passed: true,
      weight: 6,
      description: 'd',
    },
  ],
  recommendations: [
    {
      id: 'impact',
      title: 'Add metrics',
      description: 'Quantify outcomes.',
      priority: 'High priority',
      detail: 'Use substantiated numbers.',
    },
  ],
};

const validResume =
  'Experienced frontend developer with 6 years of experience building React applications. ' +
  'Email dev@example.com, +1 555 123 4567. Experience. Education. Skills. Projects: improved conversion by 30%.';

before(async () => {
  // Force the Ollama path; make sure a Gemini key would not silently take over.
  process.env.AI_PROVIDER = 'ollama';
  process.env.OLLAMA_MODEL = 'qwen3:4b';
  delete process.env.GEMINI_API_KEY;
  ({ default: app } = await import('../index.mjs'));

  ollamaTags = { ok: true, body: { models: [{ name: 'qwen3:4b' }] } };
  ollamaChat = {
    ok: true,
    body: { message: { role: 'assistant', content: JSON.stringify(cannedAnalysis) } },
  };

  globalThis.fetch = mock.fn(async (url, options) => {
    const u = String(url);
    calls.push(u);
    if (u.includes('generativelanguage.googleapis.com')) {
      throw new Error(`Gemini must not be called in Ollama mode: ${u}`);
    }
    if (u.endsWith('/api/tags')) {
      return {
        ok: ollamaTags.ok,
        status: ollamaTags.ok ? 200 : 500,
        json: async () => ollamaTags.body,
        text: async () => JSON.stringify(ollamaTags.body),
      };
    }
    if (u.endsWith('/api/chat')) {
      return {
        ok: ollamaChat.ok,
        status: ollamaChat.ok ? 200 : 500,
        json: async () => ollamaChat.body,
        text: async () => JSON.stringify(ollamaChat.body).slice(0, 500),
      };
    }
    return realFetch(url, options);
  });

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.AI_PROVIDER;
  delete process.env.OLLAMA_MODEL;
  await new Promise((resolve) => server.close(resolve));
});

const post = (path, body) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('Ollama provider (forced)', () => {
  it('reports ready with provider ollama and the configured model', async () => {
    const res = await fetch(`${base}/api/ai/status`);
    const body = await res.json();
    assert.deepEqual(body, {
      ready: true,
      model: 'qwen3:4b',
      provider: 'ollama',
      detail: 'Local Ollama — resume text stays on this machine',
    });
  });

  it('runs analysis through Ollama in JSON mode; Gemini is never called', async () => {
    calls.length = 0;
    const res = await post('/api/resume/analyze', {
      text: validResume,
      file: { name: 'cv.pdf', size: 100, pages: 1 },
      target: { title: 'Frontend Developer', company: 'Acme', text: 'React, TypeScript' },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.analysis.mode, 'ai');
    assert.equal(body.analysis.provider, 'ollama');
    assert.equal(body.analysis.model, 'qwen3:4b');
    assert.equal(body.analysis.scores.readiness, 100); // all canned checks pass
    assert.ok(calls.some((u) => u.endsWith('/api/chat')));
    assert.ok(!calls.some((u) => u.includes('generativelanguage')));
  });

  it('passes think:false for qwen3 and a 16k context so long resumes fit', async () => {
    // Inspect the last /api/chat body recorded through the mock.
    const chatIdx = calls.lastIndexOf(calls.find((u) => u.endsWith('/api/chat')));
    assert.ok(chatIdx >= 0);
    // Re-issue and capture the payload this time via a fresh mock read.
    calls.length = 0;
    let captured;
    const baseMock = globalThis.fetch;
    globalThis.fetch = mock.fn(async (url, options) => {
      const u = String(url);
      if (u.endsWith('/api/chat')) {
        captured = JSON.parse(options.body);
        return baseMock(url, options);
      }
      return baseMock(url, options);
    });
    await post('/api/resume/analyze', { text: validResume });
    globalThis.fetch = baseMock;
    assert.equal(captured.format, 'json');
    assert.equal(captured.think, false);
    assert.equal(captured.options.num_ctx, 16384);
    assert.equal(captured.stream, false);
  });

  it('returns 502 when Ollama serves garbage JSON (frontend falls back to local)', async () => {
    ollamaChat = { ok: true, body: { message: { role: 'assistant', content: 'not json at all' } } };
    try {
      const res = await post('/api/resume/analyze', { text: validResume });
      assert.equal(res.status, 502);
    } finally {
      ollamaChat = {
        ok: true,
        body: { message: { role: 'assistant', content: JSON.stringify(cannedAnalysis) } },
      };
    }
  });

  it('reports not-ready with an actionable detail when Ollama is down', async () => {
    ollamaTags = { ok: false, body: {} };
    try {
      const res = await fetch(`${base}/api/ai/status`);
      const body = await res.json();
      assert.equal(body.ready, false);
      assert.equal(body.provider, null);
      assert.match(body.detail, /Ollama is not reachable/);
      const analyze = await post('/api/resume/analyze', { text: validResume });
      assert.equal(analyze.status, 502);
    } finally {
      ollamaTags = { ok: true, body: { models: [{ name: 'qwen3:4b' }] } };
    }
  });

  it('reports not-installed when OLLAMA_MODEL is absent from the model list', async () => {
    ollamaTags = { ok: true, body: { models: [{ name: 'some-other-model:latest' }] } };
    try {
      const res = await fetch(`${base}/api/ai/status`);
      const body = await res.json();
      assert.equal(body.ready, false);
      assert.match(body.detail, /not installed/);
    } finally {
      ollamaTags = { ok: true, body: { models: [{ name: 'qwen3:4b' }] } };
    }
  });
});
