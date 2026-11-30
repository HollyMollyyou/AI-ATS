import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, RefreshCw, Sparkles } from 'lucide-react';
import type { AiStatus } from '../types';
import { checkAiConnection, servicesEnabled } from '../services/api';
import { cn, errorMessage } from '../lib/utils';
import { InfoTip } from './ui';

export function AiPanel() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [checking, setChecking] = useState(servicesEnabled);
  const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    if (servicesEnabled) void refresh();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const refresh = async () => {
    setChecking(true);
    setError('');
    try {
      const result = await checkAiConnection();
      if (alive.current) setStatus(result);
    } catch (err) {
      if (alive.current) setError(errorMessage(err));
    } finally {
      if (alive.current) setChecking(false);
    }
  };
  return (
    <section className="ai-panel" aria-labelledby="ai-panel-title">
      <div className="ai-panel-heading">
        <span className="ai-panel-icon">
          <Sparkles size={20} strokeWidth={1.5} />
        </span>
        <div>
          <h2 id="ai-panel-title">
            AI ANALYSIS <span className="ai-panel-optional">OPTIONAL</span>{' '}
            <InfoTip label="About AI analysis">
              Optional. The built-in browser checks work without it. When connected, resume analysis
              can use the AI service this server is configured with — Google AI Studio (Gemini), or
              the Ollama model running on the same machine as the server. Always only when you
              explicitly consent. For Ollama, nothing leaves that machine; for Gemini, nothing is
              downloaded either — the model is hosted by Google.
            </InfoTip>
          </h2>
          <p>
            {checking
              ? 'Checking the connection…'
              : status?.ready
                ? `${status.model} · ${status.provider === 'ollama' ? 'local Ollama' : 'Google AI Studio'} · ready when you consent`
                : 'Not connected — the local checks still work.'}
          </p>
        </div>
      </div>
      <div className="ai-panel-bottom">
        <span className={cn('connection-status', status?.ready && 'is-ready')}>
          <span className="status-dot" />
          {checking
            ? 'Checking'
            : status?.ready
              ? status.provider === 'ollama'
                ? 'Ollama connected'
                : 'Gemini connected'
              : 'Not connected'}
        </span>
        <div className="ai-panel-actions">
          {status?.ready && (
            <span className="ai-panel-ready">
              <Check size={14} />
              Ready
            </span>
          )}
          <button
            className="icon-button"
            aria-label="Check AI connection"
            disabled={checking}
            onClick={refresh}
          >
            <RefreshCw size={14} className={checking ? 'spin' : ''} />
          </button>
        </div>
      </div>
      {(error || (status && !status.ready && status.detail)) && (
        <div className="ai-error" role="alert">
          <p>{error || status?.detail}</p>
          <div className="ai-error-links">
            <a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">
              Use a local model with Ollama <ArrowUpRight size={12} />
            </a>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
            >
              Get a Gemini API key <ArrowUpRight size={12} />
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
