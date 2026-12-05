// Voice messages and video circles are ordinary file messages. The kind and the
// length live in the file name, so the server and older clients need no change:
//   voice-1733400000-12s.webm   a voice message, 12 seconds
//   circle-1733400000-34s.mp4   a video circle, 34 seconds
// Anything else (a song, a clip from the gallery) stays a normal attachment.

export type RecordKind = 'voice' | 'circle';

export const MAX_VOICE_SECONDS = 5 * 60;
export const MAX_CIRCLE_SECONDS = 60;

export const maxSecondsFor = (kind: RecordKind): number =>
  kind === 'voice' ? MAX_VOICE_SECONDS : MAX_CIRCLE_SECONDS;

const NAME_RE = /^(voice|circle)-\d+(?:-(\d+)s)?\.[a-z0-9]+$/i;

export interface MediaInfo {
  kind: RecordKind;
  seconds: number | null;
}

// Tells whether a file message is a recorded voice message / circle.
export function mediaInfo(fileName?: string, mimeType?: string): MediaInfo | null {
  const m = NAME_RE.exec(fileName || '');
  if (!m) return null;
  const kind = m[1].toLowerCase() as RecordKind;
  const mime = (mimeType || '').toLowerCase();
  if (kind === 'voice' && !mime.startsWith('audio/')) return null;
  if (kind === 'circle' && !mime.startsWith('video/')) return null;
  return { kind, seconds: m[2] ? parseInt(m[2], 10) : null };
}

// "audio/webm;codecs=opus" -> "webm"; "video/mp4" -> "mp4"
export function extensionForMime(mime: string): string {
  const sub = (mime.split(';')[0].split('/')[1] || 'webm').toLowerCase();
  if (sub === 'x-m4a') return 'm4a';
  return sub.replace(/[^a-z0-9]/g, '') || 'webm';
}

export function recordingFileName(kind: RecordKind, mime: string, seconds: number, now = Date.now()): string {
  const secs = Math.max(1, Math.round(seconds));
  return `${kind}-${Math.floor(now / 1000)}-${secs}s.${extensionForMime(mime)}`;
}

// The browser decides which formats it can record: Chrome and Firefox do
// webm, Safari does mp4. Returns '' when nothing is known (let the browser pick).
export function pickRecorderMime(
  kind: RecordKind,
  isSupported: (mime: string) => boolean = m =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
): string {
  const candidates =
    kind === 'voice'
      ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
      : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return candidates.find(isSupported) ?? '';
}

export function canRecord(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

// 75 -> "1:15", 7 -> "0:07"
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function recordErrorText(err: unknown, kind: RecordKind): string {
  const name = (err as { name?: string } | null)?.name;
  const what = kind === 'voice' ? 'microphone' : 'camera';
  if (name === 'NotAllowedError' || name === 'SecurityError') return `Allow access to the ${what} to record`;
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return `No ${what} found`;
  return `Could not start the ${what}`;
}
