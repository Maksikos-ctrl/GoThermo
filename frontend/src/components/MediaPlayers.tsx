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

const SPEEDS = [1, 1.5, 2];

export function VoiceMessage({ message }: { message: Message }) {
  const info = mediaInfo(message.fileName, message.mimeType);
  const { ref, src, failed } = useFileData(message.fileId);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [realDuration, setRealDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  const total = info?.seconds ?? (realDuration || 0);
  const progress = total > 0 ? Math.min(1, position / total) : 0;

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
        <div
          className="voice-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div className="voice-fill" style={{ width: `${progress * 100}%` }} />
        </div>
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
          onTimeUpdate={e => setPosition(e.currentTarget.currentTime)}
          onLoadedMetadata={e => {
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

  const total = info?.seconds ?? (realDuration || 0);
  const progress = total > 0 ? Math.min(1, position / total) : 0;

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
            onTimeUpdate={e => setPosition(e.currentTarget.currentTime)}
            onLoadedMetadata={e => {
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
      <span className="circle-time">
        {failed ? 'Could not load' : formatDuration(playing || position > 0 ? position : total)}
      </span>
    </div>
  );
}
