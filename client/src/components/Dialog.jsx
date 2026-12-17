import { useEffect, useId, useRef } from 'react';

export default function Dialog({ title, close, busy = false, children }) {
  const dialog = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const node = dialog.current;
    if (!node.open) node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}
      onClick={(event) => { if (event.target === dialog.current && !busy) close(); }}
      className="dialog"
    >
      <header className="dialog-header">
        <h2 id={titleId} className="dialog-title">{title}</h2>
        <button type="button" className="btn btn-quiet" onClick={close} disabled={busy}>Close</button>
      </header>
      {children}
    </dialog>
  );
}