import React, { useEffect, useRef, useState } from 'react';
import { Trash2, SendHorizontal } from 'lucide-react';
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
  const videoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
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
        const secs = (Date.now() - startedAtRef.current) / 1000;
        if (blob.size === 0) {
          cbRef.current.onError('Nothing was recorded');
          cbRef.current.onCancel();
          return;
        }
        cbRef.current.onDone({ blob, mime: type, seconds: secs });
      };
      startedAtRef.current = Date.now();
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
      const s = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setSeconds(s);
      if (s >= limit) {
        sendRef.current = true;
        finish();
      }
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, kind]);

  const send = () => {
    if (!ready) return;
    sendRef.current = true;
    finish();
  };

  return (
    <div className={`recording-panel recording-${kind}`} role="group" aria-label="Recording">
      {kind === 'circle' && (
        <div className="recording-circle">
          <video ref={videoRef} muted playsInline data-testid="recording-preview" />
        </div>
      )}
      <div className="recording-bar">
        <button
          type="button"
          className="recording-cancel"
          onClick={onCancel}
          title="Cancel"
          aria-label="Cancel recording"
        >
          <Trash2 size={20} />
        </button>
        <div className="recording-timer" aria-live="off">
          <span className="recording-dot" />
          <span data-testid="recording-time">{formatDuration(seconds)}</span>
          <span className="recording-limit"> / {formatDuration(maxSecondsFor(kind))}</span>
        </div>
        <button
          type="button"
          className="send-button recording-send"
          onClick={send}
          disabled={!ready}
          title="Send"
          aria-label="Send recording"
        >
          <SendHorizontal size={18} />
        </button>
      </div>
    </div>
  );
};
