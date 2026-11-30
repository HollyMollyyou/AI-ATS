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
app.use(express.json({ limit: '10mb' }));

const PORT = Number(process.env.PORT) || 3001;
const LLM_PROVIDER = (process.env.LLM_PROVIDER || 'ollama').toLowerCase();
const OLLAMA_HOST = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
const OLLAMA_MODEL = process.env.VITE_OLLAMA_MODEL || process.env.OLLAMA_MODEL || 'llama3.2:3b';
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

// ── OLLAMA STATUS CHECK ──
async function checkOllamaStatus(targetModel = OLLAMA_MODEL) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${OLLAMA_HOST}/api/tags`, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) {
      return {
        installed: true,
        ready: false,
        model: null,
        version: `Ollama returned HTTP ${res.status}`,
      };
    }

    const data = await res.json();
    const models = Array.isArray(data.models) ? data.models : [];
    const modelLower = (targetModel || '').toLowerCase();
    const baseTarget = modelLower.split(':')[0];

    const matched = models.find((m) => {
      const name = (m.name || '').toLowerCase();
      return name === modelLower || name.split(':')[0] === baseTarget || name.startsWith(baseTarget);
    });

    if (matched) {
      return {
        installed: true,
        ready: true,
        model: matched.name,
        version: `Ollama (Local: ${matched.name})`,
        availableModels: models.map((m) => m.name),
      };
    }

    return {
      installed: true,
      ready: false,
      model: null,
      version: `Ollama running, but model "${targetModel}" is not installed yet`,
      availableModels: models.map((m) => m.name),
    };
  } catch (_err) {
    return {
      installed: false,
      ready: false,
      model: null,
      version: `Cannot connect to Ollama at ${OLLAMA_HOST}. Start Ollama with 'ollama serve'`,
    };
  }
}

// ── CALL OLLAMA GENERATE ──
async function callOllama(prompt, responseJson = true, model = OLLAMA_MODEL) {
  const controller = new AbortController();
  // 60-second timeout for local Ollama execution
  const timeout = setTimeout(() => controller.abort(), 60_000);

  try {
    const payload = {
      model,
      prompt,
      stream: false,
      format: responseJson ? 'json' : undefined,
      options: {
        temperature: 0.3,
        num_ctx: 8192,
      },
    };

    const res = await fetch(`${OLLAMA_HOST}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Ollama HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }

    const data = await res.json();
    const rawResponse = data.response;
    if (!rawResponse) throw new Error('Ollama returned empty response content');

    if (!responseJson) return rawResponse;

    let cleaned = rawResponse.trim();
    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    return JSON.parse(cleaned);
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ── CALL GEMINI WITH FALLBACK ──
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

// ── UNIFIED AI CALL (OLLAMA FIRST, OPTIONAL GEMINI FALLBACK) ──
async function callAI(prompt, responseJson = true) {
  if (LLM_PROVIDER === 'gemini') {
    return await callGeminiWithFallback(prompt, responseJson);
  }

  // Default provider is Ollama
  try {
    return await callOllama(prompt, responseJson, OLLAMA_MODEL);
  } catch (ollamaErr) {
    console.warn(`[Ollama] Failed: ${ollamaErr.message}`);
    // If Gemini API key is configured and available, fallback gracefully
    if (getApiKey()) {
      console.warn(`[Ollama] Falling back to Gemini...`);
      return await callGeminiWithFallback(prompt, responseJson);
    }
    throw new Error(`Ollama request failed: ${ollamaErr.message}. Make sure 'ollama serve' is running and model '${OLLAMA_MODEL}' is pulled.`);
  }
}

// ── GET /api/ollama/status ──
app.get('/api/ollama/status', async (req, res) => {
  const targetModel = req.query.model || OLLAMA_MODEL;

  if (LLM_PROVIDER === 'gemini') {
    const apiKey = getApiKey();
    if (!apiKey) {
      return res.json({
        installed: true,
        ready: false,
        model: null,
        version: 'Gemini API Key Missing (configure in server/.env)',
      });
    }
    const isValid = await verifyApiKey();
    return res.json({
      installed: true,
      ready: isValid,
      model: isValid ? GEMINI_MODEL : null,
      version: isValid ? 'Google AI Studio (Gemini)' : 'Invalid GEMINI_API_KEY',
    });
  }

  // Check native Ollama instance
  const status = await checkOllamaStatus(targetModel);
  res.json(status);
});

// ── POST /api/ollama/pull ──
app.post('/api/ollama/pull', async (req, res) => {
  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const modelToPull = req.body?.model || OLLAMA_MODEL;

  if (LLM_PROVIDER === 'gemini') {
    const apiKey = getApiKey();
    if (!apiKey) {
      res.write(JSON.stringify({ error: 'Please set GEMINI_API_KEY in server/.env' }) + '\n');
      return res.end();
    }
    try {
      res.write(JSON.stringify({ status: 'Connecting to Google AI Studio...', completed: 25, total: 100 }) + '\n');
      const isValid = await verifyApiKey();
      if (!isValid) throw new Error('Google AI Studio authentication failed');
      res.write(JSON.stringify({ status: `Verified ${GEMINI_MODEL}`, completed: 100, total: 100 }) + '\n');
      res.write(JSON.stringify({ status: 'success' }) + '\n');
      return res.end();
    } catch (err) {
      res.write(JSON.stringify({ error: err.message }) + '\n');
      return res.end();
    }
  }

  // Native Ollama model pull stream
  try {
    res.write(JSON.stringify({ status: `Contacting Ollama to pull ${modelToPull}...`, completed: 0, total: 100 }) + '\n');

    const ollamaRes = await fetch(`${OLLAMA_HOST}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: modelToPull, stream: true }),
    });

    if (!ollamaRes.ok || !ollamaRes.body) {
      const errorText = await ollamaRes.text().catch(() => '');
      throw new Error(`Ollama pull error (${ollamaRes.status}): ${errorText || 'Check if Ollama is running'}`);
    }

    // Stream native Ollama ndjson events directly to frontend
    for await (const chunk of ollamaRes.body) {
      res.write(chunk);
    }
    res.end();
  } catch (err) {
    res.write(JSON.stringify({ error: err.message }) + '\n');
    res.end();
  }
});

// ── JSEARCH API (Live job aggregator inspired by sanidhyy/jobs-react-native) ──
async function fetchJSearchJobs(title, skills = []) {
  const rapidApiKey = process.env.RAPID_API_KEY?.trim();
  if (!rapidApiKey) return null;

  // Keep query clean and focused for 1-2s response time from RapidAPI
  const primaryTitle = (title || 'Software Developer').trim();
  const topSkill = skills[0] ? ` ${skills[0]}` : '';
  const searchQuery = `${primaryTitle}${topSkill}`;
  const url = `https://jsearch.p.rapidapi.com/search-v2?query=${encodeURIComponent(searchQuery)}&page=1&num_pages=1`;

  const controller = new AbortController();
  // 25-second timeout for reliable network fetch
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-RapidAPI-Key': rapidApiKey,
        'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      console.warn(`[JSearch API] HTTP ${res.status}: ${await res.text().catch(() => '')}`);
      return null;
    }

    const data = await res.json();
    const rawJobs = Array.isArray(data.data?.jobs)
      ? data.data.jobs
      : Array.isArray(data.data)
        ? data.data
        : Array.isArray(data.jobs)
          ? data.jobs
          : [];

    if (rawJobs.length === 0) return null;

    return rawJobs.slice(0, 10).map((j, idx) => {
      // Determine work type
      const isRemote = Boolean(j.job_is_remote);
      const titleLower = (j.job_title || '').toLowerCase();
      const descLower = (j.job_description || '').toLowerCase();
      let workType = 'On-site';
      if (isRemote || titleLower.includes('remote') || descLower.includes('remote')) {
        workType = 'Remote';
      } else if (titleLower.includes('hybrid') || descLower.includes('hybrid')) {
        workType = 'Hybrid';
      }

      // Employment type
      let employment = 'Full-time';
      const empType = (j.job_employment_type || '').toUpperCase();
      if (empType === 'PARTTIME') employment = 'Part-time';
      else if (empType === 'CONTRACTOR' || empType === 'CONTRACT') employment = 'Contract';

      // Location
      const locParts = [j.job_city, j.job_state, j.job_country].filter(Boolean);
      const location = j.job_location && j.job_location !== 'Anywhere'
        ? String(j.job_location)
        : locParts.length
          ? locParts.join(', ')
          : isRemote
            ? 'Remote, US'
            : 'United States';

      // Salary formatting
      let salary = typeof j.job_salary_string === 'string' && j.job_salary_string.trim()
        ? j.job_salary_string.trim()
        : null;
      if (!salary && j.job_min_salary && j.job_max_salary) {
        const currency = j.job_salary_currency === 'USD' ? '$' : (j.job_salary_currency ? `${j.job_salary_currency} ` : '$');
        const minK = Math.round(j.job_min_salary > 1000 ? j.job_min_salary / 1000 : j.job_min_salary);
        const maxK = Math.round(j.job_max_salary > 1000 ? j.job_max_salary / 1000 : j.job_max_salary);
        salary = `${currency}${minK}k – ${currency}${maxK}k`;
      }

      // Highlighted skills / qualifications
      const qualifications = Array.isArray(j.job_highlights?.Qualifications) ? j.job_highlights.Qualifications : [];
      const extractedSkills = [];
      skills.forEach((skill) => {
        if (
          descLower.includes(skill.toLowerCase()) ||
          qualifications.some((q) => q.toLowerCase().includes(skill.toLowerCase()))
        ) {
          extractedSkills.push(skill);
        }
      });
      const finalSkills =
        extractedSkills.length >= 2
          ? extractedSkills.slice(0, 5)
          : [...new Set([...extractedSkills, ...skills.slice(0, 3), 'Problem Solving'])].slice(0, 5);

      // Compute match score against candidate's profile
      let match = 72;
      if (skills.length > 0) {
        const matchedCount = extractedSkills.length;
        const ratio = matchedCount / skills.length;
        match = Math.min(98, Math.max(65, Math.round(65 + ratio * 30 + (isRemote ? 3 : 0))));
      }

      // Real, valid apply URL from Indeed, LinkedIn, or Google for Jobs
      let applyUrl = j.job_apply_link || j.apply_options?.[0]?.apply_link || j.job_google_link;
      const companyName = String(j.employer_name || 'Tech Company').trim();
      const jobTitle = String(j.job_title || primaryTitle).trim();

      if (!applyUrl || typeof applyUrl !== 'string' || !applyUrl.startsWith('https://') || applyUrl.includes('linked.in/5555')) {
        applyUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(`${companyName} ${jobTitle}`)}`;
      }

      return {
        id: String(j.job_id || `jsearch-${idx + 1}`),
        title: jobTitle,
        company: companyName,
        location,
        workType,
        employment,
        salary,
        match,
        source: j.job_publisher ? `${j.job_publisher} (Live)` : 'Indeed / LinkedIn (Live)',
        url: applyUrl,
        description: String(j.job_description || 'View position qualifications and apply online.').slice(0, 320) + '...',
        skills: finalSkills,
      };
    });
  } catch (err) {
    clearTimeout(timeout);
    console.warn(`[JSearch API] Request error: ${err.message}`);
    return null;
  }
}

// ── GET /api/jobs ──
app.get('/api/jobs', async (req, res) => {
  const skillsQuery = req.query.skills ? String(req.query.skills) : '';
  const titleQuery = req.query.title ? String(req.query.title) : 'Software Engineer';

  if (!skillsQuery && !titleQuery) {
    return res.status(400).json({ error: 'Skills or title required' });
  }

  const candidateSkills = skillsQuery
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  // 1. If RapidAPI JSearch is configured (from sanidhyy/jobs-react-native), query real live listings
  if (process.env.RAPID_API_KEY) {
    try {
      const liveJobs = await fetchJSearchJobs(titleQuery, candidateSkills);
      if (liveJobs && liveJobs.length > 0) {
        return res.json({ jobs: liveJobs });
      }
    } catch (jSearchErr) {
      console.warn('[JSearch] Live search failed, falling back to AI generator:', jSearchErr.message);
    }
  }

  // 2. Fallback to Local AI / Ollama or Gemini generator
  try {
    const prompt = `You are a job recommendation service.
Candidate desired title: "${titleQuery}".
Skills: "${skillsQuery}".

Return a JSON object containing a "jobs" array of 8 realistic, high-quality job postings.
Every job must match this EXACT TypeScript contract:
{
  "id": string (unique ID like "job-1"),
  "title": string,
  "company": string,
  "location": string,
  "workType": "Remote" | "Hybrid" | "On-site",
  "employment": "Full-time" | "Part-time" | "Contract",
  "salary": string (e.g. "$120k – $150k") or null,
  "match": integer between 65 and 98,
  "source": "Ollama Local Engine",
  "url": "https://www.linkedin.com/jobs",
  "description": string (2-3 concise sentences describing responsibilities),
  "skills": array of strings (3 to 6 key skills)
}
Ensure url is an HTTPS URL. Ensure workType is strictly "Remote", "Hybrid", or "On-site".`;

    const result = await callAI(prompt, true);
    if (!result || !Array.isArray(result.jobs)) {
      throw new Error('Invalid format returned by AI');
    }

    const sanitizedJobs = result.jobs.map((j, idx) => {
      const company = String(j.company || 'Tech Company').trim();
      const jobTitle = String(j.title || 'Software Developer').trim();

      // Ensure url is NEVER a fabricated / false dummy link like 'linked.in/5555' or 'example.com'
      let validUrl = typeof j.url === 'string' && j.url.startsWith('https://') ? j.url : '';
      if (
        !validUrl ||
        validUrl.includes('5555') ||
        validUrl.includes('example.com') ||
        validUrl.includes('linked.in') ||
        validUrl.endsWith('/jobs') ||
        validUrl.endsWith('/jobs/')
      ) {
        validUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(`${company} ${jobTitle}`.trim())}`;
      }

      return {
        id: String(j.id || `job-${idx + 1}`),
        title: jobTitle,
        company,
        location: String(j.location || 'Remote, US'),
        workType: ['Remote', 'Hybrid', 'On-site'].includes(j.workType) ? j.workType : 'Remote',
        employment: String(j.employment || 'Full-time'),
        salary: typeof j.salary === 'string' ? j.salary : null,
        match: Math.max(0, Math.min(100, Math.round(Number(j.match) || 85))),
        source: j.source || 'Curated Matching',
        url: validUrl,
        description: String(j.description || 'Exciting opportunity working with modern stack and great team.'),
        skills: Array.isArray(j.skills) ? j.skills.map(String) : ['React', 'TypeScript'],
      };
    });

    res.json({ jobs: sanitizedJobs });
  } catch (err) {
    console.error('[AI ATS Proxy] Jobs error:', err.message);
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

    const result = await callAI(prompt, true);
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
    console.error('[AI ATS Proxy] Learning videos error:', err.message);
    res.status(502).json({ error: `Could not load learning videos: ${err.message}` });
  }
});

// ── POST /api/resume/analyze ──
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

Evaluate this specific resume realistically:
1. "readiness": Integer 0-100 reflecting overall ATS readiness (contact info, clear sections, impact metrics, formatting).
2. "parseability": Integer 0-100 reflecting how cleanly and reliably an ATS parser extracts data from this text.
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
8. "recommendations": Array of 3 to 4 actionable, highly personalized recommendations tailored directly to what this candidate needs to improve:
   { "id": "slug", "title": "...", "description": "...", "priority": "High priority" | "Worth improving" | "Fine-tuning", "detail": "..." }

Return ONLY the JSON object matching this schema.`;

    const data = await callAI(prompt, true);

    const clamp = (val, min, max, fallback) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
    };

    const checks =
      Array.isArray(data.checks) && data.checks.length === 10
        ? data.checks.map((c) => ({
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

    const comparison = Array.isArray(data.comparison)
      ? data.comparison.map((c) => ({
          id: String(c.id || Math.random().toString(36).slice(2)),
          required: String(c.required),
          existing: c.existing ? String(c.existing) : null,
          status: ['matched', 'partial', 'missing'].includes(c.status) ? c.status : 'missing',
          category: ['Development', 'Design', 'Tools & workflow', 'Data', 'Professional'].includes(c.category)
            ? c.category
            : 'Development',
          detail: String(c.detail || ''),
        }))
      : [];

    const skillMatch = comparison.length
      ? Math.round(
          (comparison.reduce((sum, c) => sum + (c.status === 'matched' ? 1 : c.status === 'partial' ? 0.5 : 0), 0) /
            comparison.length) *
            100,
        )
      : null;

    const expYears =
      typeof data.experienceYears === 'number' && Number.isFinite(data.experienceYears)
        ? Math.max(0, Math.round(data.experienceYears))
        : null;
    const reqYears =
      typeof data.requiredYears === 'number' && Number.isFinite(data.requiredYears)
        ? Math.max(0, Math.round(data.requiredYears))
        : null;
    const expMatch = reqYears && expYears ? Math.min(100, Math.round((expYears / reqYears) * 100)) : null;
    const jobFit =
      skillMatch !== null ? Math.round(expMatch !== null ? skillMatch * 0.8 + expMatch * 0.2 : skillMatch) : null;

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
      skills: Array.isArray(data.skills)
        ? data.skills.map((s) => ({
            id: String(s.id || s.name?.toLowerCase().replace(/[^a-z0-9]/g, '-')),
            name: String(s.name),
            category: ['Development', 'Design', 'Tools & workflow', 'Data', 'Professional'].includes(s.category)
              ? s.category
              : 'Development',
          }))
        : [],
      comparison,
      checks: checks.length
        ? checks
        : [
            { id: 'text', label: 'Readable resume text', passed: true, weight: 18, description: 'Selectable text could be extracted.' },
            { id: 'email', label: 'Email address included', passed: true, weight: 10, description: 'A recognizable email is present.' },
            { id: 'experience', label: 'Clear experience section', passed: true, weight: 14, description: 'Experience section identified.' },
            { id: 'skills', label: 'Dedicated skills section', passed: true, weight: 12, description: 'Skills section identified.' },
          ],
      recommendations: Array.isArray(data.recommendations)
        ? data.recommendations.map((r) => ({
            id: String(r.id || Math.random().toString(36).slice(2)),
            title: String(r.title),
            description: String(r.description),
            priority: ['High priority', 'Worth improving', 'Fine-tuning'].includes(r.priority) ? r.priority : 'Worth improving',
            detail: String(r.detail),
          }))
        : [],
      experienceYears: expYears,
      requiredYears: reqYears,
    };

    res.json({ analysis });
  } catch (err) {
    console.error('[AI ATS Proxy] Resume analysis error:', err.message);
    res.status(502).json({ error: `AI analysis failed: ${err.message}` });
  }
});

// ── GET /api/health ──
app.get('/api/health', async (_req, res) => {
  const ollama = await checkOllamaStatus();
  res.json({
    status: 'ok',
    provider: LLM_PROVIDER,
    ollama: {
      host: OLLAMA_HOST,
      model: OLLAMA_MODEL,
      ready: ollama.ready,
      installed: ollama.installed,
      version: ollama.version,
    },
    rapidApiConfigured: !!process.env.RAPID_API_KEY,
    geminiConfigured: !!getApiKey(),
    port: PORT,
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`  ATS Buddy Local AI Backend Proxy`);
  console.log(`  Listening on: http://127.0.0.1:${PORT}`);
  console.log(`  Provider: ${LLM_PROVIDER.toUpperCase()}`);
  console.log(`  Ollama Host: ${OLLAMA_HOST}`);
  console.log(`  Ollama Model: ${OLLAMA_MODEL}`);
  console.log(`  JSearch (RapidAPI): ${process.env.RAPID_API_KEY ? '✓ Configured (Live jobs enabled)' : '✗ Not set (using AI generator)'}`);
  console.log(`======================================================\n`);
});
