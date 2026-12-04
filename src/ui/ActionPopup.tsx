import { useEffect } from 'react';

/** A short popup for the result of an action: green for success, red for failure. Tap it, or wait, to dismiss. */
export function ActionPopup({ kind, message, onClose }: { kind: 'success' | 'error' | 'info'; message: string; onClose: () => void }) {
  useEffect(() => {
    const ms = kind === 'error' ? 9000 : kind === 'info' ? 6000 : 4500;
    const id = window.setTimeout(onClose, ms);
    return () => window.clearTimeout(id);
  }, [message, kind]);
  return (
    <div className={`action-popup ${kind}`} role={kind === 'error' ? 'alert' : 'status'} onClick={onClose}>
      <span className="action-popup-icon" aria-hidden="true">{kind === 'error' ? '✕' : kind === 'success' ? '✓' : '•'}</span>
      <span className="action-popup-text">{message}</span>
      <button type="button" className="action-popup-x" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); onClose(); }}>×</button>
    </div>
  );
}
