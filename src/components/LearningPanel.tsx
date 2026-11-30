import { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronDown, Play, RefreshCw, Youtube } from 'lucide-react';
import type { LearningVideo, SkillComparison } from '../types';
import { fetchLearningVideos, servicesEnabled } from '../services/api';
import { errorMessage } from '../lib/utils';
import { Button, Skeleton } from './ui';

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0');
  return hours
    ? `${hours}:${minutes.toString().padStart(2, '0')}:${remainder}`
    : `${minutes}:${remainder}`;
}

export function LearningPanel({
  gaps,
  selected,
  onSelect,
}: {
  gaps: SkillComparison[];
  selected: string;
  onSelect: (skill: string) => void;
}) {
  const [videos, setVideos] = useState<LearningVideo[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>(
    servicesEnabled ? 'loading' : 'unavailable',
  );
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const skillsKey = gaps.map((skill) => skill.required).join('|');
  const [connectionAttempted, setConnectionAttempted] = useState(false);
  useEffect(() => {
    if (!skillsKey) {
      setVideos([]);
      setStatus('ready');
      return;
    }
    if (!servicesEnabled) {
      setStatus('unavailable');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError('');
    fetchLearningVideos(selected ? [selected] : skillsKey.split('|'), controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setVideos(result);
          setStatus('ready');
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(err));
          setStatus('error');
        }
      });
    return () => controller.abort();
  }, [skillsKey, selected, retry]);
  const visibleSkills = selected ? [selected] : gaps.map((skill) => skill.required);
  return (
    <aside className="learning-panel panel" aria-labelledby="learning-title">
      <div className="learning-header">
        <div className="learning-youtube-mark">
          <Youtube size={22} strokeWidth={1.4} />
          <span>LEARN A LITTLE. GO A LITTLE FURTHER.</span>
        </div>
        <h2 id="learning-title">Recommended learning</h2>
        <p>Turn a gap into your next strength.</p>
      </div>
      {gaps.length > 0 && (
        <div className="learning-skill-select">
          <label htmlFor="learning-skill">LEARNING FOR</label>
          <div>
            <select
              id="learning-skill"
              value={selected}
              onChange={(event) => onSelect(event.target.value)}
            >
              <option value="">All growth areas</option>
              {gaps.map((skill) => (
                <option key={skill.id} value={skill.required}>
                  {skill.required}
                </option>
              ))}
            </select>
            <ChevronDown size={13} />
          </div>
        </div>
      )}
      {status === 'loading' ? (
        <div className="learning-skeletons" role="status" aria-label="Finding learning videos">
          {[1, 2].map((item) => (
            <div key={item}>
              <Skeleton className="video-skeleton-thumb" />
              <Skeleton />
              <Skeleton className="video-skeleton-line" />
            </div>
          ))}
        </div>
      ) : videos.length > 0 && status === 'ready' ? (
        <div className="learning-video-list">
          <p className="learning-search-note">
            Search-based starting points, not specific playable videos.
          </p>
          {videos.map((video) => (
            <VideoCard key={video.id} video={video} />
          ))}
        </div>
      ) : (
        <div className="learning-empty">
          <div className="learning-illustration" aria-hidden="true">
            <span className="learning-book">
              <BookOpen size={55} strokeWidth={1} />
            </span>
            <span className="learning-play">
              <Play size={14} fill="currentColor" />
            </span>
            <span className="learning-small-star">✳</span>
          </div>
          <span className="connection-status">
            <span className="status-dot" />
            {status === 'unavailable'
              ? 'Learning service not connected'
              : status === 'error'
                ? 'Connection interrupted'
                : 'A little space for possibility'}
          </span>
          <h3>
            {gaps.length ? (
              <>
                Good skills start with
                <br />a little curiosity.
              </>
            ) : (
              <>
                Keep building on
                <br />
                what you know.
              </>
            )}
          </h3>
          <p>
            {status === 'unavailable'
              ? 'Video recommendations will appear here when a learning service is connected. This app never invents videos.'
              : error ||
                (gaps.length
                  ? 'No videos came back for these skills. Try another growth area or explore YouTube directly.'
                  : 'No missing or partial terms were detected. That’s a keyword signal, not a complete assessment of your skills.')}
          </p>
          {gaps.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setConnectionAttempted(true);
                setRetry((value) => value + 1);
              }}
            >
              <RefreshCw size={13} />
              Try connection
            </Button>
          )}
          {connectionAttempted && !servicesEnabled && (
            <p className="learning-connection-note" role="status">
              Still not connected. Enable the learning API on the backend to load real videos.
            </p>
          )}
        </div>
      )}
      {gaps.length > 0 && (
        <div className="learning-search">
          <span>PREFER TO EXPLORE FOR YOURSELF?</span>
          <p>Search YouTube for a place to start.</p>
          <div>
            {visibleSkills.slice(0, 4).map((skill) => (
              <a
                key={skill}
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${skill} tutorial for beginners`)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {skill}
                <ArrowUpRight size={12} />
              </a>
            ))}
          </div>
          <span className="learning-search-note">
            Search links, not curated video recommendations.
          </span>
        </div>
      )}
    </aside>
  );
}

function VideoCard({ video }: { video: LearningVideo }) {
  const [broken, setBroken] = useState(!video.thumbnailUrl);
  return (
    <article className="learning-video">
      <a
        className="video-thumbnail"
        href={video.youtubeUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${video.title} on YouTube`}
      >
        {broken || !video.thumbnailUrl ? (
          <Youtube size={36} strokeWidth={1} />
        ) : (
          <img src={video.thumbnailUrl} alt="" loading="lazy" onError={() => setBroken(true)} />
        )}
        <span className="video-play">
          <Play size={17} fill="currentColor" />
        </span>
        {video.durationSeconds !== undefined && (
          <span className="video-duration">{formatDuration(video.durationSeconds)}</span>
        )}
      </a>
      <span className="video-skill-label">{video.skill}</span>
      <h3>
        <a href={video.youtubeUrl} target="_blank" rel="noopener noreferrer">
          {video.title}
        </a>
      </h3>
      <p>{video.channel}</p>
      <a
        className="video-watch-link"
        href={video.youtubeUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open on YouTube <ArrowUpRight size={12} />
      </a>
    </article>
  );
}
