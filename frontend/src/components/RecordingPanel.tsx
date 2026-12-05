import React, { useEffect, useRef, useState } from 'react';
import { Trash2, SendHorizontal, Pause, Play } from 'lucide-react';
import {
  RecordKind,
  formatDuration,
  maxSecondsFor,
  pickRecorderMime,
  recordErrorText,
} from './voiceMessage';
import '../styles/voice.css';

export interface RecordingResult {
  blob: Blob;
  mime: string; // without codecs, e.g. "audio/webm"
  seconds: number;
}

interface RecordingPanelProps {
  kind: RecordKind;
  onCancel: () => void;
  onDone: (result: RecordingResult) => void;
  onError: (text: string) => void;
}

// Replaces the text box while a voice message / circle is being recorded.
// It opens the microphone (and camera), records until Send, Cancel or the time
// limit, and always releases the devices again.
export const RecordingPanel: React.FC<RecordingPanelProps> = ({ kind, onCancel, onDone, onError }) => {
  const [seconds, setSeconds] = useState(0);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  // Recorded time = time before the last pause + time since the last resume.
  const elapsedBeforeRef = useRef(0);
  const resumedAtRef = useRef(0);
  const pausedRef = useRef(false);
  const elapsed = () =>
    (elapsedBeforeRef.current + (pausedRef.current ? 0 : Date.now() - resumedAtRef.current)) / 1000;
  const sendRef = useRef(false); // true: Send was pressed, false: Cancel / unmount
  const doneRef = useRef(false);
  const cbRef = useRef({ onCancel, onDone, onError });
  cbRef.current = { onCancel, onDone, onError };

  const release = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  };

  const finish = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
    else release();
  };

  useEffect(() => {
    let cancelled = false;
    const mimeWanted = pickRecorderMime(kind);

    (async () => {
      let stream: MediaStream;
      try {
        stream =
          kind === 'voice'
            ? await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true },
              })
            : await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true },
                video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
              });
      } catch (err) {
        if (!cancelled) {
          cbRef.current.onError(recordErrorText(err, kind));
          cbRef.current.onCancel();
        }
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      streamRef.current = stream;

      if (kind === 'circle' && videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play?.()?.catch?.(() => {});
      }

      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream, {
          ...(mimeWanted ? { mimeType: mimeWanted } : {}),
          audioBitsPerSecond: 32000,
          ...(kind === 'circle' ? { videoBitsPerSecond: 800000 } : {}),
        });
      } catch (err) {
        release();
        cbRef.current.onError(recordErrorText(err, kind));
        cbRef.current.onCancel();
        return;
      }
      recorderRef.current = rec;
      rec.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        release();
        if (doneRef.current) return;
        doneRef.current = true;
        if (!sendRef.current) return;
        const type = (rec.mimeType || mimeWanted || (kind === 'voice' ? 'audio/webm' : 'video/webm'))
          .split(';')[0];
        const blob = new Blob(chunksRef.current, { type });
        const secs = elapsed();
        if (blob.size === 0) {
          cbRef.current.onError('Nothing was recorded');
          cbRef.current.onCancel();
          return;
        }
        cbRef.current.onDone({ blob, mime: type, seconds: secs });
      };
      elapsedBeforeRef.current = 0;
      resumedAtRef.current = Date.now();
      rec.start(250);
      setReady(true);
    })();

    return () => {
      cancelled = true;
      sendRef.current = false;
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') rec.stop();
      release();
    };
  }, [kind]);

  useEffect(() => {
    if (!ready) return;
    const limit = maxSecondsFor(kind);
    const timer = setInterval(() => {
      const s = Math.floor(elapsed());
      setSeconds(s);
      if (s >= limit) {
        sendRef.current = true;
        finish();
      }
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, kind]);

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!ready || !rec) return;
    if (pausedRef.current) {
      rec.resume();
      resumedAtRef.current = Date.now();
      pausedRef.current = false;
      setPaused(false);
    } else if (rec.state === 'recording') {
      rec.pause();
      elapsedBeforeRef.current += Date.now() - resumedAtRef.current;
      pausedRef.current = true;
      setPaused(true);
      setSeconds(Math.floor(elapsed()));
    }
  };

  const send = () => {
    if (!ready) return;
    sendRef.current = true;
    finish();
  };

  // Esc discards, Enter sends: the same as the two buttons.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
      else if (e.key === 'Enter') { e.preventDefault(); send(); }
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); togglePause(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const limit = maxSecondsFor(kind);
  const timer = (
    <div className={`recording-timer${paused ? ' is-paused' : ''}`} aria-live="off">
      <span className="recording-dot" />
      <span data-testid="recording-time">{formatDuration(seconds)}</span>
      <span className="recording-limit"> / {formatDuration(limit)}</span>
    </div>
  );
  const cancelBtn = (
    <button
      type="button"
      className="recording-cancel"
      onClick={onCancel}
      title="Cancel (Esc)"
      aria-label="Cancel recording"
    >
      <Trash2 size={20} />
    </button>
  );
  const pauseBtn = (
    <button
      type="button"
      className="recording-pause"
      onClick={togglePause}
      disabled={!ready}
      title={paused ? 'Resume' : 'Pause'}
      aria-label={paused ? 'Resume recording' : 'Pause recording'}
    >
      {paused ? <Play size={20} /> : <Pause size={20} />}
    </button>
  );
  const sendBtn = (
    <button
      type="button"
      className="recording-send"
      onClick={send}
      disabled={!ready}
      title="Send (Enter)"
      aria-label="Send recording"
    >
      <SendHorizontal size={22} />
    </button>
  );

  if (kind === 'circle') {
    // A full-screen layer, so the buttons are always on screen whatever the
    // size of the window or the keyboard.
    const RING = 2 * Math.PI * 48;
    return (
      <div className={`recording-overlay${paused ? ' is-paused' : ''}`} role="dialog" aria-label="Recording video message">
        <div className="recording-body">
          <div className="recording-stage">
            <div className="recording-circle">
              <video ref={videoRef} muted playsInline data-testid="recording-preview" />
            </div>
            <svg className="recording-ring" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50" cy="50" r="48" fill="none" strokeWidth="2.2"
                strokeDasharray={RING}
                strokeDashoffset={RING * (1 - Math.min(1, seconds / limit))}
                transform="rotate(-90 50 50)"
              />
            </svg>
          </div>
          <div className="recording-side">
            {sendBtn}
            {pauseBtn}
            {cancelBtn}
          </div>
        </div>
        {timer}
        <div className="recording-hint">Enter — send · Esc — cancel · Space — pause</div>
      </div>
    );
  }

  return (
    <div className={`recording-panel recording-voice${paused ? ' is-paused' : ''}`} role="group" aria-label="Recording">
      {cancelBtn}
      {timer}
      <div className="recording-wave" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => (
          <i key={i} style={{ animationDelay: `${(i % 8) * 0.11}s` }} />
        ))}
      </div>
      {pauseBtn}
      {sendBtn}
    </div>
  );
};
