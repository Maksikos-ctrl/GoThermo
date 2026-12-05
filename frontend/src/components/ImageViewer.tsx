import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';

interface ImageViewerProps {
  src: string;
  name?: string;
  caption?: string;
  onDownload: () => void;
  onClose: () => void;
}

// Full-screen picture view: clicking a photo in a chat opens it here instead of
// saving it; the file is only downloaded from the Download button.
export const ImageViewer: React.FC<ImageViewerProps> = ({ src, name, caption, onDownload, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const button: React.CSSProperties = {
    background: 'rgba(255,255,255,0.12)',
    border: 'none',
    color: '#fff',
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={name ? `Photo ${name}` : 'Photo'}
      data-testid="image-viewer"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.88)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10001,
      }}
    >
      <div
        style={{ position: 'absolute', top: '16px', right: '16px', display: 'flex', gap: '10px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" aria-label="Download" title="Download" data-testid="image-viewer-download" onClick={onDownload} style={button}>
          <Download size={20} />
        </button>
        <button type="button" aria-label="Close" title="Close (Esc)" data-testid="image-viewer-close" onClick={onClose} style={button}>
          <X size={22} />
        </button>
      </div>
      <img
        src={src}
        alt={name || 'photo'}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '92vw', maxHeight: '82vh', objectFit: 'contain', borderRadius: '6px', cursor: 'default' }}
      />
      {(name || caption) && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ marginTop: '12px', color: '#dbdee1', fontSize: '13px', textAlign: 'center', maxWidth: '90vw' }}
        >
          {name}
          {name && caption ? ' · ' : ''}
          {caption}
        </div>
      )}
    </div>,
    document.body
  );
};
