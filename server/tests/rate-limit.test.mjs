import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import app from '../index.mjs';

// Rate limiting for /api/resume/analyze (20 requests per 15 minutes per IP).
// Runs in its own process so the counters are isolated.

const realFetch = globalThis.fetch.bind(globalThis);
let server;
let base;

before(async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  // Model calls fail fast (no valid key behaviour), which is fine — only the
  // 429 vs non-429 distinction matters here.
  globalThis.fetch = async (url, options) => {
    const u = String(url);
    if (u.includes('generativelanguage.googleapis.com')) {
      return { ok: false, status: 400, json: async () => ({}), text: async () => 'bad key' };
    }
    return realFetch(url, options);
  };
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.GEMINI_API_KEY;
  await new Promise((resolve) => server.close(resolve));
});

it('allows 20 AI requests then throttles with 429 and Retry-After', async () => {
  const statuses = [];
  for (let i = 0; i < 21; i += 1) {
    const res = await fetch(`${base}/api/resume/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: `resume attempt ${i} with enough text to pass validation` }),
    });
    statuses.push(res.status);
    if (res.status === 429) {
      assert.ok(res.headers.get('retry-after'));
      const body = await res.json();
      assert.match(body.error, /Too many requests/);
    }
  }
  const first429 = statuses.indexOf(429);
  assert.equal(
    first429,
    20,
    `expected the 21st request to be throttled, got: ${statuses.join(',')}`,
  );
});
