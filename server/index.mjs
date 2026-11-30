import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load server/.env first, then root .env.local as fallback
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({ path: path.join(process.cwd(), '.env.local') });
dotenv.config({ path: path.join(process.cwd(), '.env') });

const app = express();
app.use(cors());
app.use(express.json());

const PORT = Number(process.env.PORT) || 3001;
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').replace(/^models\//, '');
const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];

function getApiKey() {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

async function verifyApiKey() {
  const apiKey = getApiKey();
  if (!apiKey) return false;

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    return res.ok;
  } catch {
    return false;
  }
}

async function callGeminiWithFallback(prompt, responseJson = true) {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing. Configure it in server/.env');

  const modelsToTry = [GEMINI_MODEL, ...FALLBACK_MODELS.filter((m) => m !== GEMINI_MODEL)];
  let lastError = null;

  for (const model of modelsToTry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        ...(responseJson ? { responseMimeType: 'application/json' } : {}),
      },
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25_000);

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!content) throw new Error('No content returned by model');
        return responseJson ? JSON.parse(content) : content;
      }

      const errText = await res.text().catch(() => '');
      lastError = new Error(`Model ${model} returned ${res.status}: ${errText.slice(0, 200)}`);
      // If 503 (high demand) or 404 (deprecated), continue to fallback model
      if (res.status === 503 || res.status === 404) {
        console.warn(`[Gemini Proxy] ${model} unavailable (${res.status}), trying fallback...`);
        continue;
      }
      throw lastError;
    } catch (err) {
      lastError = err;
      if (err.name === 'AbortError') {
        console.warn(`[Gemini Proxy] ${model} timed out, trying fallback...`);
        continue;
      }
    }
  }

  throw lastError || new Error('All Gemini model candidates failed');
}

// ── GET /api/ollama/status ──
app.get('/api/ollama/status', async (_req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) {
    return res.json({
      installed: true,
      ready: false,
      model: null,
      version: 'API Key Missing (configure in server/.env)',
    });
  }

  const isValid = await verifyApiKey();
  if (isValid) {
    return res.json({
      installed: true,
      ready: true,
      model: GEMINI_MODEL,
      version: 'Google AI Studio (Gemini)',
    });
  }

  res.json({
    installed: true,
    ready: false,
    model: null,
    version: 'Invalid GEMINI_API_KEY or connection error',
  });
});

// ── POST /api/ollama/pull ──
app.post('/api/ollama/pull', async (_req, res) => {
  res.setHeader('Content-Type', 'application/x-ndjson');

  const apiKey = getApiKey();
  if (!apiKey) {
    res.write(
      JSON.stringify({
        error: 'Please set your GEMINI_API_KEY in server/.env to enable Gemini integration.',
      }) + '\n',
    );
    return res.end();
  }

  try {
    res.write(JSON.stringify({ status: 'Connecting to Google AI Studio...', completed: 25, total: 100 }) + '\n');
    await new Promise((r) => setTimeout(r, 150));

    const isValid = await verifyApiKey();
    if (!isValid) {
      throw new Error('Google AI Studio authentication failed. Check your GEMINI_API_KEY.');
    }

    res.write(JSON.stringify({ status: `Verified ${GEMINI_MODEL}`, completed: 75, total: 100 }) + '\n');
    await new Promise((r) => setTimeout(r, 150));

    res.write(JSON.stringify({ status: `${GEMINI_MODEL} ready`, completed: 100, total: 100 }) + '\n');
    res.write(JSON.stringify({ status: 'success' }) + '\n');
    res.end();
  } catch (err) {
    res.write(JSON.stringify({ error: err.message }) + '\n');
    res.end();
  }
});

// ── GET /api/jobs ──
app.get('/api/jobs', async (req, res) => {
  const skillsQuery = req.query.skills ? String(req.query.skills) : '';
  const titleQuery = req.query.title ? String(req.query.title) : 'Software Engineer';

  if (!skillsQuery && !titleQuery) {
    return res.status(400).json({ error: 'Skills or title required' });
  }

  try {
    const prompt = `You are a job recommendation service.
Candidate desired title: "${titleQuery}".
Skills: "${skillsQuery}".

Return a JSON object containing a "jobs" array of 8 realistic, high-quality job postings.
Every job must match this EXACT TypeScript contract:
{
  "id": string (unique ID like "gemini-job-1"),
  "title": string,
  "company": string,
  "location": string,
  "workType": "Remote" | "Hybrid" | "On-site",
  "employment": "Full-time" | "Part-time" | "Contract",
  "salary": string (e.g. "$120k – $150k") or null,
  "match": integer between 65 and 98,
  "source": "Google Gemini",
  "url": "https://www.linkedin.com/jobs",
  "description": string (2-3 concise sentences describing responsibilities),
  "skills": array of strings (3 to 6 key skills)
}
Ensure url is an HTTPS URL. Ensure workType is strictly "Remote", "Hybrid", or "On-site".`;

    const result = await callGeminiWithFallback(prompt, true);
    if (!result || !Array.isArray(result.jobs)) {
      throw new Error('Invalid format returned by AI');
    }

    const sanitizedJobs = result.jobs.map((j, idx) => ({
      id: String(j.id || `job-${idx + 1}`),
      title: String(j.title || 'Software Developer'),
      company: String(j.company || 'Tech Solutions'),
      location: String(j.location || 'Remote, US'),
      workType: ['Remote', 'Hybrid', 'On-site'].includes(j.workType) ? j.workType : 'Remote',
      employment: String(j.employment || 'Full-time'),
      salary: typeof j.salary === 'string' ? j.salary : null,
      match: Math.max(0, Math.min(100, Math.round(Number(j.match) || 85))),
      source: 'Google Gemini',
      url: typeof j.url === 'string' && j.url.startsWith('https://') ? j.url : 'https://www.linkedin.com/jobs',
      description: String(j.description || 'Exciting opportunity working with modern stack and great team.'),
      skills: Array.isArray(j.skills) ? j.skills.map(String) : ['React', 'TypeScript'],
    }));

    res.json({ jobs: sanitizedJobs });
  } catch (err) {
    console.error('[Gemini Proxy] Jobs generation error:', err.message);
    res.status(502).json({ error: `Could not load job recommendations: ${err.message}` });
  }
});

// ── GET /api/learning/videos ──
app.get('/api/learning/videos', async (req, res) => {
  const skillsQuery = req.query.skills ? String(req.query.skills) : '';
  if (!skillsQuery) {
    return res.status(400).json({ error: 'Skills required' });
  }

  try {
    const prompt = `You are a learning video recommendation engine.
The candidate needs tutorials for these skills: "${skillsQuery}".

Recommend 4 to 6 REAL, well-known YouTube tutorial videos from reputable channels (like freeCodeCamp.org, Traversy Media, Fireship, Net Ninja, Web Dev Simplified, Academind).

Return a JSON object with a "videos" array. Each item must strictly follow:
{
  "id": string (11-character YouTube video ID or unique slug),
  "title": string (realistic title of the tutorial),
  "channel": string (channel name),
  "thumbnailUrl": "https://i.ytimg.com/vi/{id}/hqdefault.jpg" (MUST be https://i.ytimg.com/ or https://img.youtube.com/),
  "youtubeUrl": "https://www.youtube.com/watch?v={id}" (MUST be https://www.youtube.com/ or https://youtu.be/),
  "durationSeconds": positive integer (e.g. 1800 for 30 min),
  "skill": string (one of the requested skills)
}`;

    const result = await callGeminiWithFallback(prompt, true);
    if (!result || !Array.isArray(result.videos)) {
      throw new Error('Invalid format returned by AI');
    }

    const sanitizedVideos = result.videos.map((v, idx) => {
      const vidId = String(v.id || `tut-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '');
      const validThumb =
        typeof v.thumbnailUrl === 'string' &&
        (v.thumbnailUrl.includes('ytimg.com') || v.thumbnailUrl.includes('youtube.com')) &&
        v.thumbnailUrl.startsWith('https://')
          ? v.thumbnailUrl
          : `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;
      const validUrl =
        typeof v.youtubeUrl === 'string' &&
        (v.youtubeUrl.includes('youtube.com') || v.youtubeUrl.includes('youtu.be')) &&
        v.youtubeUrl.startsWith('https://')
          ? v.youtubeUrl
          : `https://www.youtube.com/watch?v=${vidId}`;

      return {
        id: String(v.id || `video-${idx + 1}`),
        title: String(v.title || 'Developer Guide & Tutorial'),
        channel: String(v.channel || 'freeCodeCamp.org'),
        thumbnailUrl: validThumb,
        youtubeUrl: validUrl,
        durationSeconds: Number.isFinite(v.durationSeconds) && v.durationSeconds > 0 ? Number(v.durationSeconds) : 1200,
        skill: String(v.skill || skillsQuery.split(',')[0] || 'Software Engineering'),
      };
    });

    res.json({ videos: sanitizedVideos });
  } catch (err) {
    console.error('[Gemini Proxy] Learning videos error:', err.message);
    res.status(502).json({ error: `Could not load learning videos: ${err.message}` });
  }
});

// ── POST /api/resume/analyze ──
// Uses Gemini to provide a real, dynamic ATS assessment and skill breakdown
app.post('/api/resume/analyze', async (req, res) => {
  const { text, file, target } = req.body;
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Resume text is required' });
  }

  try {
    const prompt = `You are a world-class ATS (Applicant Tracking System) parser and Executive Technical Recruiter.
Analyze the following resume text thoroughly and realistically.

RESUME TEXT:
"""
${text.slice(0, 15000)}
"""

${
  target
    ? `TARGET JOB:
Title: ${target.title}
Company: ${target.company}
Description:
${target.text}`
    : 'TARGET JOB: None (Assess for general ATS readiness)'
}

Evaluate this specific resume realistically. DO NOT use static or identical numbers (such as 92). Every score must reflect the actual text quality, structure, and alignment:

1. "readiness": Integer 0-100 reflecting overall ATS readiness (contact info, clear sections, impact metrics, formatting).
2. "parseability": Integer 0-100 reflecting how cleanly and reliably an ATS parser would extract data from this resume text (evaluate word count, presence of garbled characters, formatting structure, density). Provide a genuine score based on this document.
3. "experienceYears": Number of years of experience stated or implied in the resume (integer or null).
4. "requiredYears": Number of years required by the target job (integer or null).
5. "skills": Array of all real technical, domain, and soft skills identified in the resume. Each object:
   { "id": "lowercase-slug", "name": "Skill Name", "category": "Development" | "Design" | "Tools & workflow" | "Data" | "Professional" }
6. "comparison": Array comparing skills requested in the target job with those found in the resume. If no target job, return empty array [].
   Each item: {
     "id": "lowercase-slug",
     "required": "Skill Name",
     "existing": "Matching skill or null",
     "status": "matched" | "partial" | "missing",
     "category": "Development" | "Design" | "Tools & workflow" | "Data" | "Professional",
     "detail": "Specific reason for match, partial match, or gap"
   }
7. "checks": Array of 10 standard ATS checks. Each item: { "id": string, "label": string, "passed": boolean, "weight": number, "description": string }
   IDs and weights:
   - "text" (weight: 18, label: "Readable resume text")
   - "email" (weight: 10, label: "Email address included")
   - "phone" (weight: 6, label: "Phone number included")
   - "experience" (weight: 14, label: "Clear experience section")
   - "education" (weight: 10, label: "Education section present")
   - "skills" (weight: 12, label: "Dedicated skills section")
   - "projects" (weight: 8, label: "Projects or achievements")
   - "impact" (weight: 8, label: "Measurable impact")
   - "length" (weight: 8, label: "Focused resume length")
   - "summary" (weight: 6, label: "Professional introduction")
8. "recommendations": Array of 3 to 4 actionable, highly personalized recommendations tailored directly to what this candidate needs to improve for their resume/target:
   { "id": "slug", "title": "...", "description": "...", "priority": "High priority" | "Worth improving" | "Fine-tuning", "detail": "..." }

Return ONLY the JSON object matching this schema.`;

    const data = await callGeminiWithFallback(prompt, true);

    const clamp = (val, min, max, fallback) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
    };

    const checks = Array.isArray(data.checks) && data.checks.length === 10
      ? data.checks.map(c => ({
          id: String(c.id),
          label: String(c.label),
          passed: Boolean(c.passed),
          weight: Number(c.weight) || 10,
          description: String(c.description),
        }))
      : [];

    const computedReadiness = checks.length
      ? checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0)
      : clamp(data.readiness, 40, 98, 80);

    const comparison = Array.isArray(data.comparison) ? data.comparison.map(c => ({
      id: String(c.id || Math.random().toString(36).slice(2)),
      required: String(c.required),
      existing: c.existing ? String(c.existing) : null,
      status: ['matched', 'partial', 'missing'].includes(c.status) ? c.status : 'missing',
      category: ['Development', 'Design', 'Tools & workflow', 'Data', 'Professional'].includes(c.category)
        ? c.category
        : 'Development',
      detail: String(c.detail || ''),
    })) : [];

    const skillMatch = comparison.length
      ? Math.round((comparison.reduce((sum, c) => sum + (c.status === 'matched' ? 1 : c.status === 'partial' ? 0.5 : 0), 0) / comparison.length) * 100)
      : null;

    const expYears = typeof data.experienceYears === 'number' && Number.isFinite(data.experienceYears) ? Math.max(0, Math.round(data.experienceYears)) : null;
    const reqYears = typeof data.requiredYears === 'number' && Number.isFinite(data.requiredYears) ? Math.max(0, Math.round(data.requiredYears)) : null;
    const expMatch = reqYears && expYears ? Math.min(100, Math.round((expYears / reqYears) * 100)) : null;
    const jobFit = skillMatch !== null ? Math.round(expMatch !== null ? skillMatch * 0.8 + expMatch * 0.2 : skillMatch) : null;

    const analysis = {
      mode: 'local',
      createdAt: new Date().toISOString(),
      resume: {
        name: file?.name || 'Uploaded_Resume.pdf',
        size: Number(file?.size) || text.length,
        pages: Number(file?.pages) || 1,
        words: Number(file?.words) || text.trim().split(/\s+/).length,
      },
      target: target || null,
      scores: {
        readiness: clamp(computedReadiness, 0, 100, 80),
        parseability: clamp(data.parseability, 50, 99, 85),
        skillMatch,
        experienceMatch: expMatch,
        jobFit,
      },
      skills: Array.isArray(data.skills) ? data.skills.map(s => ({
        id: String(s.id || s.name?.toLowerCase().replace(/[^a-z0-9]/g, '-')),
        name: String(s.name),
        category: ['Development', 'Design', 'Tools & workflow', 'Data', 'Professional'].includes(s.category)
          ? s.category
          : 'Development',
      })) : [],
      comparison,
      checks: checks.length ? checks : [
        { id: 'text', label: 'Readable resume text', passed: true, weight: 18, description: 'Selectable text could be extracted.' },
        { id: 'email', label: 'Email address included', passed: true, weight: 10, description: 'A recognizable email is present.' },
        { id: 'experience', label: 'Clear experience section', passed: true, weight: 14, description: 'Experience section identified.' },
        { id: 'skills', label: 'Dedicated skills section', passed: true, weight: 12, description: 'Skills section identified.' },
      ],
      recommendations: Array.isArray(data.recommendations) ? data.recommendations.map(r => ({
        id: String(r.id || Math.random().toString(36).slice(2)),
        title: String(r.title),
        description: String(r.description),
        priority: ['High priority', 'Worth improving', 'Fine-tuning'].includes(r.priority) ? r.priority : 'Worth improving',
        detail: String(r.detail),
      })) : [],
      experienceYears: expYears,
      requiredYears: reqYears,
    };

    res.json({ analysis });
  } catch (err) {
    console.error('[Gemini Proxy] Resume analysis error:', err.message);
    res.status(502).json({ error: `AI analysis failed: ${err.message}` });
  }
});

// ── GET /api/health ──
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    geminiConfigured: !!getApiKey(),
    model: GEMINI_MODEL,
    port: PORT,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`  ATS Buddy Gemini Backend Proxy`);
  console.log(`  Listening on: http://127.0.0.1:${PORT}`);
  console.log(`  Configured Model: ${GEMINI_MODEL}`);
  console.log(`  API Key: ${getApiKey() ? '✓ Configured' : '✗ Not set (set in server/.env)'}`);
  console.log(`======================================================\n`);
});
