import type { Analysis, AiStatus, Job, JobDescription, LearningVideo } from '../types';
import { safeExternalUrl } from '../lib/utils';

export const servicesEnabled = import.meta.env.VITE_API_ENABLED === 'true';
const configuredBase = import.meta.env.VITE_API_BASE_PATH || '/api';
const API_BASE = /^\/(?!\/)[a-zA-Z0-9/._-]*$/.test(configuredBase)
  ? configuredBase.replace(/\/$/, '')
  : '/api';
export class ServiceUnavailableError extends Error {
  constructor(service: string) {
    super(`${service} isn’t connected yet. Your resume and local analysis are still available.`);
    this.name = 'ServiceUnavailableError';
  }
}

async function request<T>(
  path: string,
  service: string,
  options?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  if (!servicesEnabled) throw new ServiceUnavailableError(service);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options?.timeoutMs ?? 30_000);
  const onAbort = () => controller.abort();
  options?.signal?.addEventListener('abort', onAbort, { once: true });
  if (options?.signal?.aborted) controller.abort();
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...options?.headers },
    });
    if (!response.ok)
      throw new Error(
        `${service} couldn’t complete the request (${response.status}). Please try again later.`,
      );
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw new Error(
        `${service} returned an unexpected response. Please check the backend connection.`,
      );
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError')
      throw new Error(`${service} took too long to respond. Please try again.`);
    if (error instanceof TypeError)
      throw new Error(`${service} couldn’t be reached. Check your connection and try again.`);
    throw error;
  } finally {
    clearTimeout(timeout);
    options?.signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchJobs(
  skills: string[],
  title: string,
  signal?: AbortSignal,
): Promise<Job[]> {
  const params = new URLSearchParams({ skills: skills.join(','), title });
  const data = await request<{ jobs: Job[] }>(`/jobs?${params}`, 'Job recommendations', { signal });
  if (!Array.isArray(data.jobs)) throw new Error('The job service returned an invalid response.');
  return data.jobs
    .filter(
      (job) =>
        typeof job.id === 'string' &&
        typeof job.title === 'string' &&
        typeof job.company === 'string' &&
        typeof job.location === 'string' &&
        typeof job.source === 'string' &&
        typeof job.employment === 'string' &&
        ['Remote', 'Hybrid', 'On-site'].includes(job.workType) &&
        typeof job.match === 'number' &&
        Number.isFinite(job.match) &&
        job.match >= 0 &&
        job.match <= 100 &&
        safeExternalUrl(job.url),
    )
    .map((job) => ({
      ...job,
      monogram: job.company.slice(0, 1),
      salary: typeof job.salary === 'string' ? job.salary : null,
      description: typeof job.description === 'string' ? job.description : '',
      skills: Array.isArray(job.skills)
        ? job.skills.filter((skill): skill is string => typeof skill === 'string')
        : [],
      url: safeExternalUrl(job.url),
    }));
}

export async function fetchLearningVideos(
  skills: string[],
  signal?: AbortSignal,
): Promise<LearningVideo[]> {
  const params = new URLSearchParams({ skills: skills.join(',') });
  const data = await request<{ videos: LearningVideo[] }>(
    `/learning/videos?${params}`,
    'Learning recommendations',
    { signal },
  );
  if (!Array.isArray(data.videos))
    throw new Error('The learning service returned an invalid response.');
  return data.videos
    .filter(
      (video) =>
        typeof video.id === 'string' &&
        typeof video.title === 'string' &&
        typeof video.channel === 'string' &&
        typeof video.skill === 'string' &&
        safeExternalUrl(video.youtubeUrl, ['youtube.com', 'youtu.be']) &&
        // Thumbnails are optional — search-link recommendations have none.
        (video.thumbnailUrl === undefined ||
          safeExternalUrl(video.thumbnailUrl, ['ytimg.com', 'youtube.com'])),
    )
    .map((video) => ({
      ...video,
      durationSeconds:
        typeof video.durationSeconds === 'number' &&
        Number.isFinite(video.durationSeconds) &&
        video.durationSeconds > 0
          ? video.durationSeconds
          : undefined,
    }));
}

export async function analyzeResumeWithAI(
  text: string,
  file: { name: string; size: number; pages: number },
  target: JobDescription | null,
  signal?: AbortSignal,
): Promise<Analysis> {
  const words = text.trim().split(/\s+/).length;
  const payload = {
    text,
    file: { ...file, words },
    target,
  };
  const data = await request<{ analysis: Analysis }>('/resume/analyze', 'AI Resume Analysis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
    // Must exceed the backend's per-request deadline (~50s across its fallback chain).
    timeoutMs: 60_000,
  });
  const analysis = data?.analysis;
  if (
    !analysis ||
    typeof analysis !== 'object' ||
    typeof analysis.createdAt !== 'string' ||
    !analysis.resume ||
    typeof analysis.resume.name !== 'string' ||
    typeof analysis.scores?.readiness !== 'number' ||
    !Array.isArray(analysis.skills) ||
    !Array.isArray(analysis.comparison) ||
    !Array.isArray(analysis.checks) ||
    !Array.isArray(analysis.recommendations)
  ) {
    // Incomplete payload — callers fall back to the local heuristics.
    throw new Error('AI Resume Analysis returned an incomplete result.');
  }
  // The connected service produced this — never let it masquerade as local or sample.
  return { ...analysis, mode: 'ai' };
}

export async function checkAiConnection(): Promise<AiStatus> {
  const result = await request<AiStatus>('/ai/status', 'AI analysis');
  const provider = result?.provider ?? null;
  if (
    !result ||
    typeof result.ready !== 'boolean' ||
    (result.model !== null && typeof result.model !== 'string') ||
    (result.ready && !result.model?.trim()) ||
    (provider !== null && provider !== 'ollama' && provider !== 'gemini') ||
    (result.ready && provider === null)
  )
    throw new Error('AI analysis returned an invalid status.');
  return { ...result, provider };
}
