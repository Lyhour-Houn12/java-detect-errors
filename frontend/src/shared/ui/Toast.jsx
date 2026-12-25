import { useEffect } from 'react';
import Icon from './Icon.jsx';

/** A short message in the corner. `toast` is {text, isError, action: {label, run}, time}. */
export default function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, toast.time ?? 4000);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  return (
    <div className="toasts" role="status">
      {toast && (
        <div className={toast.isError ? 'toast error' : 'toast'}>
          {!toast.isError && <Icon name="check" />}
          {toast.text}
          {toast.action && (
            <button className="link" onClick={toast.action.run}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
