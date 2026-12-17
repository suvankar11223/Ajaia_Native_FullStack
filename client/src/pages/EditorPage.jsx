import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Check, Download, Share2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/auth';
import { documentKey, documentsApi, documentsKey, sharesKey } from '../lib/api';
import { createAutosave } from '../lib/autosave';
import { exportMarkdown } from '../lib/markdown';
import Editor from '../components/Editor';
import Dialog from '../components/Dialog';
import Sharing from '../components/Sharing';

function initials(email) {
  return email?.trim()?.[0]?.toUpperCase() || '?';
}

function relativeSavedTime(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(new Date(value));
}

function wordCount(html) {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
  return text ? text.split(/\s+/).length : 0;
}

function AvatarStack({ shares = [] }) {
  if (!shares.length) return null;
  const visible = shares.slice(0, 3);
  const label = `Shared with ${shares.map((share) => share.email).join(', ')}`;
  return (
    <div className="avatar-stack" role="group" aria-label={label} title={label}>
      {visible.map((share, index) => (
        <span className={`avatar${index % 2 ? ' avatar-sage' : ''}`} key={share.id || share.email} aria-hidden="true">
          {initials(share.email)}
        </span>
      ))}
      {shares.length > 3 && <span className="avatar" aria-hidden="true">+{shares.length - 3}</span>}
    </div>
  );
}

function DocumentWorkspace({ document, user }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const owner = document.owner_id === user.id;
  const storageKey = `draftzi-${document.id}-${user.id}`;
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState(document.updated_at);

  const controller = useMemo(() => createAutosave({
    document,
    canRename: owner,
    key: storageKey,
    online: () => navigator.onLine,
    storage: () => window.localStorage,
    save: async (patch) => {
      const saved = await documentsApi.update(document.id, patch);
      setLastSavedAt(saved.updated_at || new Date().toISOString());
      return saved;
    },
  }), [document, owner, storageKey]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);

  const shares = useQuery({
    queryKey: sharesKey(user.id, document.id),
    queryFn: ({ signal }) => documentsApi.shares(document.id, signal),
    enabled: owner,
  });

  useEffect(() => {
    controller.start();
    const connectionChanged = () => controller.connectionChanged();
    const flushBeforeClose = () => { controller.flush(); };
    window.addEventListener('online', connectionChanged);
    window.addEventListener('offline', connectionChanged);
    window.addEventListener('beforeunload', flushBeforeClose);
    return () => {
      controller.stop();
      window.removeEventListener('online', connectionChanged);
      window.removeEventListener('offline', connectionChanged);
      window.removeEventListener('beforeunload', flushBeforeClose);
    };
  }, [controller]);

  const remove = useMutation({
    mutationFn: () => documentsApi.delete(document.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: documentsKey(user.id) });
      queryClient.removeQueries({ queryKey: documentKey(user.id, document.id) });
      toast.success('Document deleted.');
      navigate('/');
    },
    onError: (error) => setDeleteError(error.message || 'Unable to delete this document. Try again.'),
  });

  const statusText = state.status === 'Saved'
    ? `Saved · ${relativeSavedTime(lastSavedAt)}`
    : state.status === 'Saving'
      ? 'Saving…'
      : state.status === 'Offline'
        ? 'Offline · changes kept on this device'
        : state.status === 'Conflict detected'
          ? 'This document changed elsewhere'
          : state.status === 'Save failed'
              ? state.retained ? 'Save failed · draft kept on this device' : 'Save failed · draft not stored'
            : state.status === 'Enter a document title'
              ? 'Add a title to save'
              : state.status;
  const statusClass = state.status === 'Saved' ? 'is-saved' :
    ['Conflict detected', 'Save failed', 'Enter a document title'].includes(state.status) ? 'is-error' : '';
  const savedDate = new Date(lastSavedAt);
  const today = new Date();
  const dateLabel = savedDate.toDateString() === today.toDateString()
    ? 'today'
    : new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(savedDate);
  const updatedLabel = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(savedDate);
  const meta = `Last edited ${dateLabel} at ${updatedLabel} · ${wordCount(state.content)} words`;

  function reloadLatest() {
    controller.discard();
    window.location.reload();
  }

  return (
    <main className="editor-page">
      <header className="editor-header">
        <div className="editor-heading">
          <Link to="/" className="icon-button" aria-label="Back to documents">
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="editor-title-wrap">
            {owner ? (
              <input
                className="editor-title"
                aria-label="Document title"
                maxLength={150}
                value={state.title}
                onChange={(event) => controller.change({ title: event.target.value })}
              />
            ) : <h1 className="editor-title">{state.title}</h1>}
            <div className={`save-status ${statusClass}`} role="status" aria-live="polite">
              {state.status === 'Saved' ? <Check size={14} aria-hidden="true" /> : state.status === 'Saving' ? null : <AlertCircle size={14} aria-hidden="true" />}
              <span>{statusText}</span>
            </div>
          </div>
        </div>
        <div className="editor-actions">
          <AvatarStack shares={shares.data} />
          <button type="button" className="btn btn-secondary" onClick={() => exportMarkdown(state.title, state.content)}>
            <Download size={16} aria-hidden="true" />
            <span>Export Markdown</span>
          </button>
          {owner && (
            <>
              <button type="button" className="btn btn-primary" onClick={() => setShareOpen(true)}>
                <Share2 size={16} aria-hidden="true" />
                <span>Share</span>
              </button>
              <button type="button" className="btn btn-danger-ghost" onClick={() => { setDeleteError(''); setDeleteOpen(true); }}>
                <Trash2 size={16} aria-hidden="true" />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      </header>

      {state.status === 'Conflict detected' && (
        <div className="conflict-banner" role="alert">
          <span>This document changed elsewhere. Reload to see the latest version.</span>
          <button type="button" className="btn btn-secondary" onClick={reloadLatest}>Reload</button>
        </div>
      )}
      <Editor
        content={state.content}
        onChange={(content) => controller.change({ content })}
        meta={meta}
      />

      {owner && shareOpen && (
        <Sharing
          id={document.id}
          userId={user.id}
          title={state.title}
          close={() => setShareOpen(false)}
        />
      )}
      {deleteOpen && (
        <Dialog title={`Delete "${state.title}"?`} close={() => setDeleteOpen(false)} busy={remove.isPending}>
          <p className="dialog-subtitle">This permanently removes the document for everyone it’s shared with.</p>
          {deleteError && <p className="inline-error" role="alert"><AlertCircle size={16} />{deleteError}</p>}
          <div className="dialog-form">
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteOpen(false)} disabled={remove.isPending}>Cancel</button>
            <button type="button" className="btn btn-danger-primary" onClick={() => remove.mutate()} disabled={remove.isPending}>
              {remove.isPending ? 'Deleting…' : 'Delete document'}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

export default function EditorPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const query = useQuery({
    queryKey: documentKey(user.id, id),
    queryFn: ({ signal }) => documentsApi.get(id, signal),
  });

  if (query.isPending) return <main className="loading-state" role="status">Opening your document…</main>;
  if (query.isError) {
    return (
      <main className="page-message">
        <div className="page-message-inner">
          <h1>Document unavailable</h1>
          <p>{query.error.message}</p>
          <Link className="btn btn-secondary" to="/">Back to documents</Link>
        </div>
      </main>
    );
  }

  return <DocumentWorkspace key={query.data.id} document={query.data} user={user} />;
}
