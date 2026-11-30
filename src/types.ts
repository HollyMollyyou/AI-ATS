export type Route = '/' | '/upload' | '/job-description' | '/dashboard' | '/jobs' | '/skills';
export type SkillStatus = 'matched' | 'partial' | 'missing';
export type SkillCategory = 'Development' | 'Design' | 'Tools & workflow' | 'Data' | 'Professional';

export interface Skill {
  id: string;
  name: string;
  category: SkillCategory;
  evidence?: string;
}

export interface SkillComparison {
  id: string;
  required: string;
  existing: string | null;
  status: SkillStatus;
  category: SkillCategory;
  detail: string;
}

export interface JobDescription {
  title: string;
  company: string;
  text: string;
}

export interface ResumeCheck {
  id: string;
  label: string;
  passed: boolean;
  weight: number;
  description: string;
}

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  priority: 'High priority' | 'Worth improving' | 'Fine-tuning';
  detail: string;
}

export interface Analysis {
  /** Who produced this analysis: the sample fixture, in-browser heuristics, or the connected AI service. */
  mode: 'sample' | 'local' | 'ai';
  /** Which AI service produced it (mode 'ai' only). Absent in older persisted reports. */
  provider?: AiProvider;
  /** Model identifier reported by that service (mode 'ai' only). */
  model?: string;
  createdAt: string;
  resume: { name: string; size: number; pages: number; words: number };
  target: JobDescription | null;
  scores: {
    readiness: number;
    parseability: number;
    skillMatch: number | null;
    experienceMatch: number | null;
    jobFit: number | null;
  };
  skills: Skill[];
  comparison: SkillComparison[];
  checks: ResumeCheck[];
  recommendations: Recommendation[];
  experienceYears: number | null;
  requiredYears: number | null;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  monogram: string;
  location: string;
  workType: 'Remote' | 'Hybrid' | 'On-site';
  employment: string;
  salary: string | null;
  match: number;
  source: string;
  url: string | null;
  description: string;
  skills: string[];
  postedAt?: string;
}

export interface LearningVideo {
  id: string;
  title: string;
  channel: string;
  /** Absent when the recommendation is a search link rather than a specific video. */
  thumbnailUrl?: string;
  youtubeUrl: string;
  durationSeconds?: number;
  skill: string;
}

export type AiProvider = 'ollama' | 'gemini';

export interface AiStatus {
  ready: boolean;
  model: string | null;
  /** Which service would analyse the resume. Null when not connected. */
  provider: AiProvider | null;
  /** Human-readable detail: what is connected, or why it is not. */
  detail?: string;
}
