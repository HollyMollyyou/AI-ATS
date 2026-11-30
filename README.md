# ATS Buddy

A little clarity for your next career move. A complete, responsive React 19 + TypeScript frontend for private resume-readiness checks, role alignment, job discovery, and skill-gap analysis.

## Initial workspace audit

The supplied workspace contained the three design-reference images in `uploads/`, but **no existing application source, package.json, routes, dependencies, Git history, or API contracts**. There was no existing implementation to preserve or safely modify. This project is therefore a new, self-contained frontend built around the requested flow. It does not claim to have migrated an unavailable codebase.

## Run

Requires Node.js **22.13 or newer** (for the current PDF.js version).

```sh
npm install
npm run dev
```

The development server binds to `0.0.0.0:5173` for the workspace preview. To produce and serve a production build:

```sh
npm run build
npm run preview
```

All fonts are self-hosted. Their SIL Open Font Licenses are included in `public/fonts/`. There are no runtime font-CDN, analytics, or tracking requests.

## The product flow

| Route               | Screen                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| `#/`                | Minimal landing page with a staggered, element-by-element fade-out                                        |
| `#/upload`          | PDF/DOCX selection, drag-and-drop, validation, optional AI analysis connection                            |
| `#/job-description` | Target role, company, description, or general-readiness analysis                                          |
| `#/dashboard`       | Readiness, parseability, skill and experience alignment, job fit, recommendations                         |
| `#/jobs`            | Source-ready job recommendations with search, filtering, sorting, pagination, and lightweight saved roles |
| `#/skills`          | Derived distribution, skill comparison, and backend-ready YouTube learning panel                          |

The landing page stays separate from the application shell. Every subsequent screen follows the supplied `#Main` / `#navbar` / `#curved` structure: a charcoal outer frame, a compact icon rail, and a rounded cream workspace. The desktop rail is 10% wide with a 75px minimum, and the cream canvas is 95dvh tall with 2.5dvh vertical insets and 16px corners. Content scrolls inside the canvas while the rail stays fixed. Onboarding keeps its visible progress indicator and centered upload/role forms inside this same frame. There is no full-width sidebar, collapsing navigation, mobile drawer, or bottom-navigation bar.

Use **Take a look inside** on the landing page or **Explore a sample report** on the upload page to explore all workspace screens without supplying a resume.

## What works without a backend

- PDF and DOCX file selection, drag-and-drop, extension/signature validation, and a 10 MB size limit.
- Real local text extraction using PDF.js and Mammoth. PDF workers are bundled locally and loaded only when needed.
- Text-based readiness checks and recognized-skill comparison against the supplied job description.
- Separate general-readiness mode. Job-specific metrics are **not assessed**, rather than fabricated, when no target role is supplied.
- Experience comparison only when both documents explicitly state comparable years of experience.
- Skill percentages derived from the comparison, with rounding that always totals 100%.
- Actionable recommendations, an inspectable weighted checklist, score explanations, and a downloadable text report.
- Functional job search, multi-field filters, sorting, pagination, saved-for-this-visit roles, detail previews, and target-role selection using clearly labeled sample data.
- Empty, loading, error, and ready UI states for optional integrations.
- Minimal transparent-track scrollbars for vertical and horizontal overflow, keyboard-accessible scrolling regions, and reduced-motion support.

### Honest limits

These are **indicative text-based checks**, not a score from an ATS vendor, a verification of skill proficiency, or a prediction of a hiring outcome. The skill dictionary is intentionally bounded (~98 recognized skills across development, design, data, marketing, sales, operations, product and finance) with synonyms for common tools (e.g. PostgreSQL/psql, circleci, pl/sql). Negation-aware matching: a skill the resume explicitly disclaims ("no Docker", "without Kubernetes") does not count as present. When a resume states no years of experience, career span can be estimated from employment date ranges (an estimate of career length, not of relevant experience). International phone patterns (10–15 digits) pass the phone check; validity and format aren't verified. Unknown roles, rare synonyms, negated statements with unusual phrasing, complex layouts, and unusual section headings may need manual review. Parseability is a text-extraction heuristic, not a simulation of a vendor's parser.

Scanned/image-only and password-protected PDFs need a readable/unlocked version. Files with more than 40 PDF pages are rejected. DOCX layout and page counts are not evaluated. The model panel manages connection/download status; built-in analysis does not depend on, or pretend to use, an LLM.

Sample companies and vacancies are fictional. Sample match scores are illustrative and are not presented as results for an uploaded resume. The backend never fabricates videos — it returns real YouTube search links. AI-suggested roles are labelled as illustrative and are never presented as live vacancies or real ATS scores.

## Optional backend integrations

Integrations default to **disabled**. A real backend is included in `server/` (an Express proxy with two interchangeable AI providers: **local Ollama** — private, offline-friendly — and **Google AI Studio (Gemini)**). To enable it end-to-end:

1. **Backend:** `npm --prefix server install`, then create `server/.env` from `server/.env.example` and set `GEMINI_API_KEY` (https://aistudio.google.com/app/apikey). `PORT` defaults to **3001**.
2. **Frontend:** copy `.env.example` to `.env.local` and set:

```dotenv
VITE_API_ENABLED=true
VITE_API_BASE_PATH=/api
BACKEND_PROXY_TARGET=http://127.0.0.1:3001
VITE_GITHUB_URL=
```

3. **Run both** in two terminals: `npm run dev` (frontend, proxies `/api` → `BACKEND_PROXY_TARGET`) and `npm run server` (or `npm run server:dev` for auto-reload). The dev server proxies `/api` only when `BACKEND_PROXY_TARGET` is set; the same proxy is configured for `vite preview`, so a backend-enabled build can be served locally with `npm run preview` as well.
4. Restart the Vite dev server after changing `.env.local` — `VITE_*` values are baked in at startup. To use integrations from a production build, rebuild with the same `.env.local`; in a production deployment, also configure your web server/CDN to proxy `/api` to the backend.

The backend itself applies an Origin allowlist (local dev/preview ports are allowed by default; set `CORS_ORIGIN` for anything else), a 120-requests-per-15-minutes per-IP limit for `/api` (stricter for `/api/resume/analyze`), and a small JSON body limit. Set `CORS_ORIGIN` in `server/.env` for deployed frontends.

`BACKEND_PROXY_TARGET` is consumed by the Vite dev server and by `vite preview`. Browser requests use a relative `/api` path. In production, configure your web server to proxy `/api` to the real backend. Do not put API keys, provider credentials, or private tokens in `VITE_*` variables or frontend code.

### Running the AI bits locally with Ollama (optional)

The backend can analyse resumes with a model running entirely on your machine — no API key, no upload, works offline:

```bash
# 1. Install Ollama (https://ollama.com/download) and pull a model once:
ollama pull qwen3:4b
# 2. Tell the backend to use it (or just start it — see below):
echo 'OLLAMA_MODEL=qwen3:4b' >> server/.env   # optional but recommended: pins the model
npm run server
```

Provider selection is controlled by `AI_PROVIDER` in `server/.env` (default **auto**): with `auto`, a configured `OLLAMA_MODEL` is preferred; otherwise Gemini is used when a key is set; otherwise the server probes Ollama and uses the first installed non-embedding model. `AI_PROVIDER=ollama` forces Ollama, `AI_PROVIDER=gemini` forces Gemini. `OLLAMA_BASE_URL` defaults to `http://127.0.0.1:11434` (where the Ollama app listens). The backend talks to Ollama server-side; the browser never does, and no key is involved. The resume text only ever goes to your own machine in this mode.

Honest caveats: small local models are far less capable than hosted frontier models — treat AI output as indicative, not authoritative. The response is validated structurally; if the model returns unusable output, the analysis fails and the app falls back to the local checks and tells you so. JSON mode is requested (`format: 'json'`), qwen3 models are called with thinking disabled, and a 16k context window is requested so a full resume fits.

The frontend adapter is isolated in `src/services/api.ts`. The following are **new, documented integration contracts**, not claims about an existing backend.

### Job recommendations

`GET /api/jobs?skills=React%2CTypeScript&title=Frontend+Developer`

```ts
{
  jobs: Array<{
    id: string;
    title: string;
    company: string;
    location: string;
    workType: 'Remote' | 'Hybrid' | 'On-site';
    employment: string;
    salary: string | null;
    match: number; // finite 0–100, computed by your actual service
    source: string; // legitimate original provider
    url: string; // HTTPS original listing
    description: string;
    skills: string[];
    postedAt?: string;
  }>;
}
```

The bundled backend (`server/index.mjs`) has no licensed job-board provider wired up, so it returns **AI-suggested, illustrative role archetypes — not live openings**. Employer is always shown as “Various employers”, salaries are never invented, fit scores are labelled estimates, and every job URL is a live LinkedIn search results page built server-side. The UI labels the whole section as AI-generated suggestions. To show genuine vacancies, wire a licensed provider (e.g. the LinkedIn, Indeed, or Adzuna API) into `/api/jobs` and return the actual provider and original listing URL. The frontend rejects malformed jobs, out-of-range scores, and non-HTTPS listing URLs. No application is ever submitted from ATS Buddy. The local sample dataset is kept separately in `src/data/demo.ts` and explicitly labeled in the UI.

### YouTube learning

`GET /api/learning/videos?skills=Docker%2CCI%2FCD`

```ts
{
  videos: Array<{
    id: string;
    title: string;
    channel: string;
    thumbnailUrl?: string; // actual HTTPS ytimg.com / youtube.com thumbnail, if a real video
    youtubeUrl: string; // actual HTTPS youtube.com / youtu.be URL or search results page
    durationSeconds?: number; // only for real videos with known duration
    skill: string;
  }>;
}
```

The bundled backend (`server/index.mjs`) has no video-search provider configured, so it returns deterministic **YouTube search links** — one per requested skill — and never fabricates video IDs, thumbnails, channels, or durations. To surface real curated videos, wire a real provider (e.g. the YouTube Data API) into `/api/learning/videos`, keep credentials on the server, and return actual metadata; the frontend validates URL hosts and shows a true unavailable/empty/error state otherwise. There is no mark-as-learned or completion-tracking feature.

### AI analysis (Ollama or Gemini)

`GET /api/ai/status`

```ts
{
  ready: boolean;          // true only when the selected provider is reachable/configured
  model: string | null;    // model identifier when ready
  provider: 'ollama' | 'gemini' | null;  // which service would analyse the resume
  detail?: string;         // what is connected, or why not
}
```

For Gemini, the check verifies the configured key against Google's models endpoint — there is nothing to download; the model is hosted by Google. For Ollama, the check calls `GET /api/tags` on `OLLAMA_BASE_URL` and needs the model to be installed on the machine running the server (`ollama pull qwen3:4b`). `/api/ollama/status` remains as a deprecated alias with identical behavior. This endpoint never claims a model was installed or downloaded by this app. Clicking the check button in the UI simply re-checks the connection.

When connected, the app can use the connected provider for resume analysis — only after you accept the explicit consent dialog (see Privacy). The built-in browser checks work without any of this. Analysis produced by an AI service is labeled **AI** in the Shell badge (with the provider, e.g. “AI · local Ollama”), the Dashboard disclaimer and exported reports; browser heuristic analysis is labeled local, sample data is labeled sample. If the AI call fails, the app falls back to the local checks and tells you so.

### Documentation URL

No GitHub project URL was supplied. Set `VITE_GITHUB_URL` to the actual HTTPS GitHub repository. Alternatively, View Docs opens a small configuration dialog where a repository link can be saved only in the current browser. No repository URL is invented.

## CI

`.github/workflows/ci.yml` runs on pushes to `main` and on pull requests: format check, unit tests (Vitest, 43 tests), backend tests (Node test runner against the real Express app with Gemini and Ollama mocked, 22 tests) and a production build. Playwright E2E (`npm run test:e2e`) stays a local pre-merge step and is not part of CI.

## Privacy and storage

Resume files and extracted text stay in this tab's memory and are never uploaded by the app. A refresh restores them for the current tab session — your resume text, target role, report and saved jobs are kept in session storage (never the raw file, never on a server) and are wiped when the tab closes or you use Clear workspace. The AI consent choice is never persisted. UI preferences and a documentation link may be stored in localStorage; only the fact that a sample workspace was opened may be stored in sessionStorage.

When explicitly enabled, optional job/learning services receive recognized skill names and a role title, **not the resume file**. AI resume analysis is the one exception: it runs only after you accept an explicit consent dialog, and then sends the extracted resume text (up to about 15,000 characters) plus the target role details to the analysis service connected to this app — a local Ollama model on the same machine (nothing leaves it) or Google AI Studio (Gemini), whose own privacy terms apply. You can always keep analysis local instead, even after enabling services. Connected services have their own privacy requirements. The privacy dialog explains this behavior, and clearing a workspace requires confirmation.

## Design foundation

- Reference-led frame: charcoal `#202020` surrounds the application and forms the icon rail. The inset workspace is cream `#f6efda`, with white `#ffffff` cards, charcoal typography, and restrained sand/sage state indicators.
- Active navigation uses a dark-gray `#353535` surface, cream icon, and a 4px cream indicator at the left edge. The configurable GitHub control stays at the bottom of the rail, including on mobile.
- Semantic tokens keep forms, dialogs, tables, empty states, and tooltips readable on the cream surface. Container-based layouts respond to the actual remaining workspace width rather than shrinking desktop components.
- Self-hosted DM Sans and DM Mono, reusable color/radius/motion tokens, consistent controls, and clear hierarchy.
- Custom SVG score rings and data-derived donut chart; no chart or animation library.
- Landing elements disappear independently in a short staggered opacity-only sequence. There is no button expansion, full-screen morph overlay, or animated logo repositioning. Reduced-motion users enter the workspace immediately.
- Transparent scrollbar tracks, slim rounded thumbs, no arrows, Firefox-compatible colors, and touch/keyboard scrolling without page-wide horizontal overflow.

## Project structure

```text
src/
  components/       Shared UI, shell, onboarding frame, charts, AI analysis panel, learning
  pages/            All six screens
  lib/              Resume extraction, heuristic analysis, skill dictionary,
                    navigation, transient workspace state, utilities
  services/api.ts   Optional integration boundary and response checks
  data/demo.ts      Explicitly separated sample fixtures
  styles/           Foundation, journey, workspace, page and responsive styles
  tests/            Unit tests for checks, comparisons, validation and services
tests/
  application.spec.ts    End-to-end browser flows and responsive checks
  accessibility.spec.ts Automated desktop/mobile WCAG checks
  theme.spec.ts         Frame geometry, rail, and surface checks
  layout.spec.ts        Inner scrolling and narrow-canvas tooltip checks
  fixtures/             Synthetic PDF and DOCX files, not personal resumes
```

## Quality checks

```sh
npm test                  # 29 unit tests
npx playwright install chromium
npx playwright install-deps chromium  # Linux, if browser libraries are missing
npm run test:e2e           # Functional, responsive, and accessibility tests
npm run build             # Strict TypeScript and production build
npm audit                 # Dependency advisories
npm run format:check
```

The browser suite exercises real PDF and DOCX extraction, malformed-file errors, upload removal and drag-and-drop, both analysis modes, score explanations, text export, job-table interactions, skill filtering, and unavailable services. Layout checks verify the staggered landing exit, reduced-motion behavior, the 95dvh cream frame, icon-rail geometry and active indicator, the anchored GitHub control, internal scrolling, and tooltip placement on narrow screens. Its responsive sweep covers all six routes at 320, 390, 600, 768, 1024, 1280, and 1440 pixels. Automated axe checks cover all six screens at desktop and mobile sizes; they complement, rather than replace, manual accessibility review.
