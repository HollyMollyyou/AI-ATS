import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Analysis, JobDescription } from '../types';
import { createSampleAnalysis, SAMPLE_RESUME_TEXT, SAMPLE_TARGET } from '../data/demo';
import { navigate } from './navigation';
import {
  clearPersistedWorkspace,
  loadPersistedWorkspace,
  saveWorkspaceState,
} from './persistence';

interface WorkspaceState {
  file: File | null;
  setFile: (file: File | null) => void;
  resumeText: string;
  setResumeText: (text: string) => void;
  target: JobDescription;
  setTarget: (target: JobDescription) => void;
  analysis: Analysis | null;
  setAnalysis: (analysis: Analysis) => void;
  isSample: boolean;
  loadSample: () => void;
  clearWorkspace: () => void;
  /** Whether the user agreed (this tab) to send resume text to the AI analysis service. */
  aiConsent: boolean;
  setAiConsent: (granted: boolean) => void;
}

const WorkspaceContext = createContext<WorkspaceState | null>(null);
const emptyTarget: JobDescription = { title: '', company: '', text: '' };

function sampleSession() {
  try {
    return sessionStorage.getItem('ats-buddy:sample') === 'true';
  } catch {
    return false;
  }
}

function setSampleSession(enabled: boolean) {
  try {
    if (enabled) sessionStorage.setItem('ats-buddy:sample', 'true');
    else sessionStorage.removeItem('ats-buddy:sample');
  } catch {
    /* Storage is optional. Resume contents are never persisted. */
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  // Decide once at mount: a workspace restored from this tab's session storage
  // wins over the sample fixture; the sample fixture wins over an empty start.
  const [initial] = useState(() => {
    const persisted = loadPersistedWorkspace();
    if (persisted) return { kind: 'persisted', persisted } as const;
    if (sampleSession()) return { kind: 'sample' } as const;
    return { kind: 'empty' } as const;
  });
  const [file, updateFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState(() =>
    initial.kind === 'persisted'
      ? initial.persisted.resumeText
      : initial.kind === 'sample'
        ? SAMPLE_RESUME_TEXT
        : '',
  );
  const [target, setTarget] = useState<JobDescription>(() =>
    initial.kind === 'persisted'
      ? initial.persisted.target
      : initial.kind === 'sample'
        ? SAMPLE_TARGET
        : emptyTarget,
  );
  const [analysis, updateAnalysis] = useState<Analysis | null>(() =>
    initial.kind === 'persisted'
      ? initial.persisted.analysis
      : initial.kind === 'sample'
        ? createSampleAnalysis()
        : null,
  );
  const [isSample, setIsSample] = useState(initial.kind === 'sample');
  const [aiConsent, setAiConsent] = useState(false);

  // Best-effort persistence; sample workspaces are fixtures, not user data,
  // so they are never written over the user's real workspace.
  useEffect(() => {
    if (isSample) {
      clearPersistedWorkspace();
      return;
    }
    saveWorkspaceState({ resumeText, target, analysis });
  }, [resumeText, target, analysis, isSample]);

  const setFile = (nextFile: File | null) => {
    updateFile(nextFile);
    setResumeText('');
    if (isSample && nextFile) setTarget(emptyTarget);
    setIsSample(false);
    setSampleSession(false);
  };
  const setAnalysis = (nextAnalysis: Analysis) => {
    updateAnalysis(nextAnalysis);
    setIsSample(nextAnalysis.mode === 'sample');
    setSampleSession(nextAnalysis.mode === 'sample');
    if (nextAnalysis.mode === 'sample') clearPersistedWorkspace();
  };
  const loadSample = () => {
    updateFile(null);
    clearPersistedWorkspace();
    setResumeText(SAMPLE_RESUME_TEXT);
    setTarget(SAMPLE_TARGET);
    setAnalysis(createSampleAnalysis());
    navigate('/dashboard');
  };
  const clearWorkspace = () => {
    updateFile(null);
    clearPersistedWorkspace();
    setResumeText('');
    setTarget(emptyTarget);
    updateAnalysis(null);
    setIsSample(false);
    setSampleSession(false);
    setAiConsent(false);
    navigate('/upload');
  };
  return (
    <WorkspaceContext.Provider
      value={{
        file,
        setFile,
        resumeText,
        setResumeText,
        target,
        setTarget,
        analysis,
        setAnalysis,
        isSample,
        loadSample,
        clearWorkspace,
        aiConsent,
        setAiConsent,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('WorkspaceProvider is missing.');
  return context;
}
