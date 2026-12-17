import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, FileText, Lock, Plus, Search, Upload, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth';
import { documentsApi, documentsKey } from '../lib/api';

function relativeTime(value) {
  const updated = new Date(value);
  if (Number.isNaN(updated.getTime())) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - updated.getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    ...(updated.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  }).format(updated);
}

export default function Dashboard({ shared = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInput = useRef(null);
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const queryClient = useQueryClient();
  const queryKey = documentsKey(user.id);
  const list = useQuery({ queryKey, queryFn: documentsApi.list });
  const create = useMutation({
    mutationFn: (file) => file ? documentsApi.import(file) : documentsApi.create({}),
    onSuccess: (doc) => {
      queryClient.invalidateQueries({ queryKey });
      navigate('/document/' + doc.id);
    },
  });
  const documents = useMemo(
    () => shared ? list.data?.shared ?? [] : list.data?.owned ?? [],
    [list.data?.owned, list.data?.shared, shared],
  );
  const filteredDocuments = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    return [...documents]
      .filter((document) => !query || document.title.toLocaleLowerCase().includes(query))
      .sort((a, b) => sortBy === 'title'
        ? a.title.localeCompare(b.title)
        : new Date(b.updated_at) - new Date(a.updated_at));
  }, [documents, searchText, sortBy]);

  const newestDocument = [...documents].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))[0];
  const pageTitle = shared ? 'Shared With Me' : 'My Documents';
  const subtitle = `${documents.length} ${documents.length === 1 ? 'document' : 'documents'}${
    newestDocument ? ` · Last edited ${relativeTime(newestDocument.updated_at)}` : ''
  }`;

  function chooseFile(event) {
    const file = event.target.files?.[0];
    if (file) create.mutate(file);
    event.target.value = '';
  }

  return (
    <section aria-labelledby="library-title">
      <header className="dashboard-header">
        <div>
          <span className="eyebrow">Library</span>
          <h1 className="page-title" id="library-title">{pageTitle}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        {!shared && (
          <div className="header-actions">
            <input
              ref={fileInput}
              className="visually-hidden"
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              aria-label="Choose a TXT or Markdown document to import"
              onChange={chooseFile}
            />
            <button type="button" className="btn btn-secondary" disabled={create.isPending} onClick={() => fileInput.current?.click()}>
              <Upload size={16} aria-hidden="true" />
              <span>Import TXT or Markdown</span>
            </button>
            <button type="button" className="btn btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
              <Plus size={17} aria-hidden="true" />
              <span>{create.isPending ? 'Creating…' : 'New document'}</span>
            </button>
          </div>
        )}
      </header>

      <div className="library-tools">
        <label className="search-field">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search documents"
            placeholder="Search documents"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </label>
        <label>
          <span className="visually-hidden">Sort documents</span>
          <select className="sort-control" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="recent">Recently edited</option>
            <option value="title">Title</option>
          </select>
        </label>
      </div>

      {create.isError && <p className="inline-error" role="alert"><AlertCircle size={16} />{create.error.message}</p>}
      {list.isError && (
        <div className="inline-error" role="alert">
          <AlertCircle size={16} />
          <span>{list.error.message} <button type="button" className="text-link" onClick={() => list.refetch()}>Try again</button></span>
        </div>
      )}
      {list.isPending ? (
        <p className="loading-state" role="status">Loading your documents…</p>
      ) : list.isSuccess && (
        <div className="document-grid">
          {filteredDocuments.map((document) => {
            const isShared = shared || document.owner_id !== user.id;
            return (
              <Link className="document-card" to={`/document/${document.id}`} key={document.id}>
                <div className="card-top">
                  <FileText size={19} strokeWidth={1.75} aria-hidden="true" />
                  <span className="access-tag">
                    {isShared ? <Users size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
                    {isShared ? 'Shared with you' : 'Private'}
                  </span>
                </div>
                <h2>{document.title}</h2>
                <p className="card-snippet">{document.preview || 'Open to continue writing.'}</p>
                <div className="card-footer">
                  <time className="card-date" dateTime={document.updated_at}>Edited {relativeTime(document.updated_at)}</time>
                </div>
              </Link>
            );
          })}
          {filteredDocuments.length === 0 && (
            <div className="empty-state">
              <h2>{documents.length === 0 ? 'Nothing here yet' : 'No matching documents'}</h2>
              <p>{documents.length === 0
                ? shared ? 'Documents shared with you will appear here.' : 'Create a document or import a TXT or Markdown file to begin.'
                : 'Try a different title or clear your search.'}</p>
            </div>
          )}
          {!shared && (
            <button type="button" className="new-document-tile" disabled={create.isPending} onClick={() => create.mutate()}>
              <span className="new-document-icon"><Plus size={20} aria-hidden="true" /></span>
              <span className="new-document-title">New document</span>
              <span className="new-document-hint">Start with a blank page</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}