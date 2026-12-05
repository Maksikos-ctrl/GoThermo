import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause } from 'lucide-react';
import { Message } from '../types';
import { api } from '../services/api';
import { formatDuration, mediaInfo } from './voiceMessage';
import '../styles/voice.css';

// Loads a file's data once its element scrolls into view (or at once where
// IntersectionObserver does not exist). A long chat of circles must not pull
// every video at the same time.
function useFileData(fileId?: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || !fileId || src) return;
    let alive = true;
    Promise.resolve(api.files.getData(fileId))
      .then((url: string) => { if (alive) setSrc(url); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [visible, fileId, src]);

  return { ref, src, failed };
}


// Recorded webm files have no length in their header, so the browser reports
// Infinity and refuses to seek. Jumping to the far end once makes it work the
// length out; then we go back to the start.
function fixUnknownDuration(el: HTMLMediaElement, fixing: { current: boolean }) {
  if (Number.isFinite(el.duration)) return;
  fixing.current = true;
  const done = () => {
    el.removeEventListener('timeupdate', done);
    el.currentTime = 0;
    fixing.current = false;
  };
  el.addEventListener('timeupdate', done);
  el.currentTime = 1e101;
}

const SEEK_STEP = 5;

// A progress bar you can press or drag to jump anywhere; arrow keys move by 5 s.
function SeekBar({
  progress, onSeek, onNudge, label,
}: {
  progress: number;
  onSeek: (fraction: number) => void;
  onNudge: (seconds: number) => void;
  label: string;
}) {
  const dragging = useRef(false);

  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width <= 0) return;
    onSeek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
  };

  return (
    <div
      className="seek"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      onPointerDown={e => {
        dragging.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        at(e);
      }}
      onPointerMove={e => { if (dragging.current) at(e); }}
      onPointerUp={e => {
        dragging.current = false;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }}
      onPointerCancel={() => { dragging.current = false; }}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); onNudge(-SEEK_STEP); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); onNudge(SEEK_STEP); }
      }}
    >
      <div className="seek-track">
        <div className="seek-fill" style={{ width: `${progress * 100}%` }} />
        <div className="seek-thumb" style={{ left: `${progress * 100}%` }} />
      </div>
    </div>
  );
}

// Seek helpers shared by the voice and circle players.
function useSeek(
  ref: React.RefObject<HTMLMediaElement>,
  total: number,
  setPosition: (s: number) => void,
) {
  const lengthOf = (el: HTMLMediaElement) => (Number.isFinite(el.duration) && el.duration > 0 ? el.duration : total);
  const seekTo = (fraction: number) => {
    const el = ref.current;
    if (!el) return;
    const len = lengthOf(el);
    if (!len) return;
    el.currentTime = fraction * len;
    setPosition(el.currentTime);
  };
  const nudge = (delta: number) => {
    const el = ref.current;
    if (!el) return;
    const len = lengthOf(el);
    const t = Math.min(len || Infinity, Math.max(0, el.currentTime + delta));
    el.currentTime = t;
    setPosition(t);
  };
  return { seekTo, nudge };
}

const SPEEDS = [1, 1.5, 2];

export function VoiceMessage({ message }: { message: Message }) {
  const info = mediaInfo(message.fileName, message.mimeType);
  const { ref, src, failed } = useFileData(message.fileId);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [realDuration, setRealDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const fixing = useRef(false);

  const total = info?.seconds ?? (realDuration || 0);
  const progress = total > 0 ? Math.min(1, position / total) : 0;
  const { seekTo, nudge } = useSeek(audioRef, total, setPosition);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      void Promise.resolve(a.play()).catch(() => setPlaying(false));
    } else {
      a.pause();
    }
  };

  const nextSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div className="voice-message" ref={ref} data-testid="voice-message">
      <button
        type="button"
        className="voice-play"
        onClick={toggle}
        disabled={!src}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
      >
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <div className="voice-body">
        <SeekBar progress={progress} onSeek={seekTo} onNudge={nudge} label="Seek voice message" />
        <div className="voice-meta">
          <span className="voice-time">
            {failed ? 'Could not load' : formatDuration(playing || position > 0 ? position : total)}
          </span>
          <button type="button" className="voice-speed" onClick={nextSpeed} title="Playback speed">
            {speed}x
          </button>
        </div>
      </div>
      {src && (
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setPosition(0); }}
          onTimeUpdate={e => { if (!fixing.current) setPosition(e.currentTarget.currentTime); }}
          onLoadedMetadata={e => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d)) setRealDuration(d);
            else fixUnknownDuration(e.currentTarget, fixing);
          }}
          onDurationChange={e => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d)) setRealDuration(d);
          }}
        />
      )}
    </div>
  );
}

const RING = 2 * Math.PI * 48;

export function CircleMessage({ message }: { message: Message }) {
  const info = mediaInfo(message.fileName, message.mimeType);
  const { ref, src, failed } = useFileData(message.fileId);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [realDuration, setRealDuration] = useState(0);
  const fixing = useRef(false);

  const total = info?.seconds ?? (realDuration || 0);
  const progress = total > 0 ? Math.min(1, position / total) : 0;
  const { seekTo, nudge } = useSeek(videoRef, total, setPosition);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.muted = false;
      void Promise.resolve(v.play()).catch(() => setPlaying(false));
    } else {
      v.pause();
    }
  };

  return (
    <div className="circle-message" ref={ref} data-testid="circle-message">
      <button
        type="button"
        className="circle-frame"
        onClick={toggle}
        disabled={!src}
        aria-label={playing ? 'Pause video message' : 'Play video message'}
      >
        {src && (
          <video
            ref={videoRef}
            src={src}
            playsInline
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => { setPlaying(false); setPosition(0); }}
            onTimeUpdate={e => { if (!fixing.current) setPosition(e.currentTarget.currentTime); }}
            onLoadedMetadata={e => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d)) setRealDuration(d);
              else fixUnknownDuration(e.currentTarget, fixing);
            }}
            onDurationChange={e => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d)) setRealDuration(d);
            }}
          />
        )}
        <svg className="circle-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle
            cx="50" cy="50" r="48"
            fill="none"
            strokeWidth="3"
            strokeDasharray={RING}
            strokeDashoffset={RING * (1 - progress)}
            transform="rotate(-90 50 50)"
          />
        </svg>
        {!playing && <span className="circle-play"><Play size={28} /></span>}
      </button>
      <div className="circle-meta">
        <span className="circle-time">
          {failed ? 'Could not load' : formatDuration(playing || position > 0 ? position : total)}
        </span>
        <SeekBar progress={progress} onSeek={seekTo} onNudge={nudge} label="Seek video message" />
      </div>
    </div>
  );
}
