import React, { useState, useRef, useEffect } from 'react';
import { Flag, ListChecks, MessageSquareReply, SmilePlus, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { Message } from '../types';
import { Avatar } from './Avatar';
import { gifUrlOf } from './gifUrl';
import { LinkPreview } from './LinkPreview';
import { MessageText } from './MessageText';
import { ReportMenu } from './ReportMenu';
import { DecisionMenu } from './DecisionMenu';
import { EmojiPicker } from './EmojiPicker';
import { ImageViewer } from './ImageViewer';
import { CircleMessage, VoiceMessage } from './MediaPlayers';
import { mediaInfo } from './voiceMessage';
import { api } from '../services/api'; 
import { formatLastReply, replyLabel } from './threadState';
import { useThreadUnread } from './threadExtras';


interface MessageItemProps {
  message: Message;
  currentUser: string;
  onAddReaction: (messageId: string, emoji: string) => void;
  onEditMessage: (messageId: string, newText: string) => void;
  onDeleteMessage: (messageId: string) => void;
  knownUsernames?: string[];
  // Same author as the message right above, a few minutes apart: no avatar/name repeated.
  isGrouped?: boolean;
  // Threads: when given, the toolbar gets a Reply button and a message that has
  // replies shows "N replies". Left out inside the thread panel itself.
  onOpenThread?: (message: Message) => void;
  // Pins: when given, the toolbar gets a Pin / Unpin button; a pinned message shows a small pin.
  isPinned?: boolean;
  onTogglePin?: (message: Message) => void;
  // Reports: when given, other people's messages get a Report button.
  onReport?: (message: Message, reason: string) => void;
  // Decisions: when given, the toolbar gets a button that adds the message to the Decisions list.
  onMarkDecision?: (message: Message, kind: 'decision' | 'task') => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  currentUser,
  onAddReaction,
  onEditMessage,
  onDeleteMessage,
  knownUsernames = [], 
  isGrouped = false,
  onOpenThread,
  isPinned = false,
  onTogglePin,
  onReport,
  onMarkDecision,
}) => {
  const [reportOpen, setReportOpen] = useState(false);
  const [markOpen, setMarkOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  const unreadReplies = useThreadUnread(message.id);
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false); 
  const [editText, setEditText] = useState(message.text); 
  const editInputRef = useRef<HTMLTextAreaElement>(null);

  const isOwnMessage = message.user === currentUser; 


  const mentionsCurrentUser = new RegExp(`(?:^|\\s)@${escapeRegex(currentUser)}(?:\\s|$|[.,!?])`).test(message.text);

  useEffect(() => {
    if (isEditing) {
      editInputRef.current?.focus();
      editInputRef.current?.setSelectionRange(editText.length, editText.length);
    }
  }, [isEditing]);

  const handleMouseEnter = () => {
    setTimeout(() => setIsHovered(true), 50);
  };

  const handleMouseLeave = () => {
    setTimeout(() => setIsHovered(false), 100);
  };

  const hasUserReacted = (emoji: string) => {
    return message.reactions?.[emoji]?.includes(currentUser) || false;
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };


  const saveEdit = () => {
    const trimmed = editText.trim();
    if (trimmed && trimmed !== message.text) {
      onEditMessage(message.id, trimmed);
    }
    setIsEditing(false);
  };

  
  const cancelEdit = () => {
    setEditText(message.text);
    setIsEditing(false);
  };

 
  const handleDeleteClick = () => {
    onDeleteMessage(message.id);
  };

  // A message that has just arrived slides in; the whole history does not.
  const isFresh = Date.now() - new Date(message.timestamp).getTime() < 3000;
  const grouped = isGrouped && !message.isCall && !message.isPost;

  return (
    <div 
      className={`message ${message.isPost ? 'post-message' : ''} ${isOwnMessage ? 'my-message' : ''} ${mentionsCurrentUser ? 'mentions-me' : ''} ${message.isCall ? 'is-call' : ''} ${grouped ? 'grouped' : ''} ${isFresh ? 'msg-enter' : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {!message.isCall && (
        grouped ? (
          <div className="msg-gutter" title={new Date(message.timestamp).toLocaleString()}>
            {formatTime(message.timestamp).replace(/\s?[AP]M$/i, '')}
          </div>
        ) : (
          <Avatar username={message.user} className="msg-avatar" />
        )
      )}
      <div className={`msg-main${isPinned && grouped ? ' pin-host' : ''}`}>
      {isPinned && grouped && <Pin size={12} className="pin-mark pin-mark-grouped" aria-label="Pinned" />}
      {!message.isCall && !grouped && (
        <div className="message-header">
          <span className="message-user">{message.user}</span>
          <span className="message-time">{formatTime(message.timestamp)}</span>
          {isPinned && <Pin size={12} className="pin-mark" aria-label="Pinned" />}
          {message.isPost && <span className="post-badge">📌 Post</span>}
          {message.isEdited && <span className="edited-badge" style={{ fontSize: '11px', color: '#8a8f98', marginLeft: '6px' }}>(edited)</span>}
        </div>
      )}

      {message.isCall ? (
        <CallLogBubble message={message} isOwnMessage={isOwnMessage} />
      ) : isEditing ? (
      
        <div className="edit-message-form">
          <textarea
            ref={editInputRef}
            className="edit-message-textarea"
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                saveEdit();
              } else if (e.key === 'Escape') {
                cancelEdit();
              }
            }}
            rows={2}
            style={{ width: '100%', resize: 'vertical' }}
          />
          <div className="edit-message-actions" style={{ marginTop: '4px', display: 'flex', gap: '8px' }}>
            <button onClick={saveEdit} className="edit-save-btn">Save</button>
            <button onClick={cancelEdit} className="edit-cancel-btn">Cancel</button>
            <span style={{ fontSize: '11px', color: '#8a8f98', alignSelf: 'center' }}>
              Enter to save · Esc to cancel
            </span>
          </div>
        </div>
      ) : message.isFile ? (
       
        <FileAttachment message={message} />
      ) : (
        <>
          <div className="message-text"><MessageText text={message.text} knownUsernames={knownUsernames} currentUser={currentUser} /></div>
          {!gifUrlOf(message.text) && <LinkPreview text={message.text} />}
        </>
      )}
      
      {!message.isCall && (
      <div className="message-footer">
        {message.reactions && Object.entries(message.reactions).some(([_, users]) => users.length > 0) && (
          <div className="reactions">
            {Object.entries(message.reactions).map(([emoji, users]) => (
              users.length > 0 && (
                <button
                  key={emoji}
                  className={`reaction ${hasUserReacted(emoji) ? 'reacted' : ''}`}
                  onClick={() => onAddReaction(message.id, emoji)}
                  title={users.join(', ')}
                >
                  {emoji} <span className="reaction-count">{users.length}</span>
                </button>
              )
            ))}
          </div>
        )}

        {reactOpen && (
          <div className="react-picker-host">
            <EmojiPicker
              onPick={emoji => {
                setReactOpen(false);
                onAddReaction(message.id, emoji);
              }}
              onClose={() => setReactOpen(false)}
            />
          </div>
        )}

        {markOpen && onMarkDecision && (
          <DecisionMenu
            onPick={kind => {
              setMarkOpen(false);
              onMarkDecision(message, kind);
            }}
            onClose={() => setMarkOpen(false)}
          />
        )}

        {reportOpen && onReport && (
          <ReportMenu
            onPick={reason => {
              setReportOpen(false);
              onReport(message, reason);
            }}
            onClose={() => setReportOpen(false)}
          />
        )}

        {isHovered && !isEditing && (
          <div className="message-hover-actions" style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <button
              className="quick-reaction-btn"
              onClick={() => setReactOpen(true)}
              title="More reactions"
              aria-label="More reactions"
            >
              <SmilePlus size={14} />
            </button>

            {onTogglePin && !message.isCall && (
              <button
                className="quick-reaction-btn"
                onClick={() => onTogglePin(message)}
                title={isPinned ? 'Unpin message' : 'Pin message'}
                aria-label={isPinned ? 'Unpin message' : 'Pin message'}
              >
                {isPinned ? <PinOff size={14} /> : <Pin size={14} />}
              </button>
            )}

            {onMarkDecision && !message.isCall && (
              <button
                className="quick-reaction-btn"
                onClick={() => setMarkOpen(true)}
                title="Add to decisions"
                aria-label="Add to decisions"
              >
                <ListChecks size={14} />
              </button>
            )}

            {onReport && !isOwnMessage && !message.isCall && (
              <button
                className="quick-reaction-btn"
                onClick={() => setReportOpen(true)}
                title="Report message"
                aria-label="Report message"
              >
                <Flag size={14} />
              </button>
            )}

            {onOpenThread && !message.isCall && (
              <button
                className="quick-reaction-btn"
                onClick={() => onOpenThread(message)}
                title="Reply in thread"
                aria-label="Reply in thread"
              >
                <MessageSquareReply size={14} />
              </button>
            )}

            {isOwnMessage && (
              <>
                <button
                  className="quick-reaction-btn"
                  onClick={() => setIsEditing(true)}
                  title="Edit message"
                  aria-label="Edit message"
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="quick-reaction-btn"
                  onClick={handleDeleteClick}
                  title="Delete message"
                  aria-label="Delete message"
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </div>
        )}
      </div>
      )}

      {onOpenThread && !message.isCall && (message.replyCount ?? 0) > 0 && (
        <button
          type="button"
          className={'thread-summary' + (unreadReplies > 0 ? ' has-unread' : '')}
          onClick={() => onOpenThread(message)}
          title="Open thread"
        >
          <span className="thread-summary-avatars">
            {(message.replyUsers ?? []).map(u => (
              <Avatar key={u} username={u} className="thread-summary-avatar" title={u} />
            ))}
          </span>
          <span className="thread-summary-count">{replyLabel(message.replyCount ?? 0)}</span>
          <span className="thread-summary-time">{formatLastReply(message.lastReplyAt)}</span>
          {unreadReplies > 0 && <span className="thread-summary-unread">{unreadReplies} new</span>}
        </button>
      )}
      </div>
    </div>
  );
};

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatCallDuration(totalSeconds?: number): string {
  const s = Math.max(0, totalSeconds || 0);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function CallLogBubble({ message, isOwnMessage }: { message: Message; isOwnMessage: boolean }) {
  const status = message.callStatus;
  const isDeclinedOrCancelled = status === 'declined' || status === 'cancelled';

  let label: string;
  if (status === 'completed') {
    label = `Audio call · ${formatCallDuration(message.callDuration)}`;
  } else if (status === 'declined') {
    label = isOwnMessage ? 'Call declined' : 'You declined the call';
  } else if (status === 'cancelled') {
    label = isOwnMessage ? 'Call cancelled' : 'Missed call';
  } else {
    label = 'Call ended';
  }

  return (
    <div
      className="call-log-bubble"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '10px',
        background: 'var(--bg-secondary, #2b2d31)',
        border: `1px solid ${isDeclinedOrCancelled ? 'rgba(218,55,60,0.35)' : 'var(--border-color, #3f4147)'}`,
        borderRadius: '10px',
        padding: '10px 16px',
        marginTop: '2px',
      }}
    >
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '30px',
          height: '30px',
          borderRadius: '50%',
          background: isDeclinedOrCancelled ? '#da373c' : '#23a55a',
          fontSize: '15px',
          flexShrink: 0,
        }}
      >
        {isDeclinedOrCancelled ? '✕' : '📞'}
      </span>
      <span
        style={{
          color: isDeclinedOrCancelled ? '#da373c' : 'var(--text-primary, #f2f3f5)',
          fontSize: '14px',
          fontWeight: 600,
        }}
      >
        {label}
      </span>
      <span style={{ color: '#8a8f98', fontSize: '12px' }}>
        {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </span>
    </div>
  );
}


function FileAttachment({ message }: { message: Message }) {
  const kind = mediaInfo(message.fileName, message.mimeType)?.kind;
  if (kind === 'voice') return <VoiceMessage message={message} />;
  if (kind === 'circle') return <CircleMessage message={message} />;
  return <FileAttachmentBase message={message} />;
}

function FileAttachmentBase({ message }: { message: Message }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(false);
  const [viewing, setViewing] = useState(false);

  const isImage = (message.mimeType || '').startsWith('image/');

  const formatSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  
  useEffect(() => {
    if (isImage && message.fileId && !dataUrl) {
      setIsLoading(true);
      api.files.getData(message.fileId)
        .then((url: string) => setDataUrl(url))
        .catch(() => setError(true))
        .finally(() => setIsLoading(false));
    }
  }, [isImage, message.fileId]);

  const handleDownload = async () => {
    if (!message.fileId) return;

    
    const isNativeWails =
      !!(window as any).chrome?.webview || !!(window as any).webkit?.messageHandlers;

    if (isNativeWails) {
      try {
        await api.files.saveToDisk(message.fileId);
        return;
      } catch (nativeErr) {
        console.warn('Native save failed, falling back to blob download:', nativeErr);
       
      }
    }

    try {
      let url = dataUrl;
      if (!url) {
        setIsLoading(true);
        url = await api.files.getData(message.fileId);
        setDataUrl(url);
        setIsLoading(false);
      }

     
      const response = await fetch(url as string);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = message.fileName || 'file';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (e) {
      console.error('Download failed:', e);
      setError(true);
      setIsLoading(false);
    }
  };

  if (isImage) {
    return (
      <div className="message-file-attachment">
        {isLoading && !dataUrl && (
          <div style={{ color: '#8a8f98', fontSize: '13px', padding: '8px 0' }}>Loading image...</div>
        )}
        {error && (
          <div style={{ color: '#da373c', fontSize: '13px' }}>Failed to load image</div>
        )}
        {dataUrl && (
          <img
            src={dataUrl}
            alt={message.fileName}
            onClick={() => setViewing(true)}
            style={{
              maxWidth: 'min(320px, 100%)',
              maxHeight: '320px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'block',
            }}
            title={`${message.fileName} (${formatSize(message.fileSize)}) — click to open`}
          />
        )}
        {viewing && dataUrl && (
          <ImageViewer
            src={dataUrl}
            name={message.fileName}
            caption={formatSize(message.fileSize)}
            onDownload={handleDownload}
            onClose={() => setViewing(false)}
          />
        )}
      </div>
    );
  }


  return (
    <div
      onClick={handleDownload}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '10px',
        background: 'var(--bg-secondary, #2b2d31)',
        border: '1px solid var(--border-color, #3f4147)',
        borderRadius: '8px',
        padding: '10px 14px',
        cursor: 'pointer',
        maxWidth: '320px',
      }}
    >
      <span style={{ fontSize: '22px' }}>📄</span>
      <div style={{ overflow: 'hidden' }}>
        <div style={{ color: 'var(--text-primary, #f2f3f5)', fontSize: '14px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {message.fileName}
        </div>
        <div style={{ color: '#8a8f98', fontSize: '12px' }}>
          {isLoading ? 'Loading...' : `${formatSize(message.fileSize)} · Click to download`}
        </div>
      </div>
    </div>
  );
}