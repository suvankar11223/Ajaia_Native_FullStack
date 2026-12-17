import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check } from 'lucide-react';
import { toast } from 'sonner';
import { documentsApi, sharesKey } from '../lib/api';
import { useAuth } from '../context/auth';
import Dialog from './Dialog';

function initials(email) {
  return email?.trim()?.[0]?.toUpperCase() || '?';
}

function shareErrorMessage(message, email) {
  if (message.includes('valid email')) return 'Enter a valid email address.';
  if (message.includes('No registered user')) return 'No Draftzi account uses that email yet.';
  if (message.includes('already shared')) return `${email} already has access.`;
  if (message.includes('Too many')) return 'Too many attempts. Try again in a minute.';
  if (message.includes('own this document')) return 'You already own this document.';
  if (message.includes('Document not found')) return 'This document is no longer available.';
  return message || 'Unable to update sharing. Try again.';
}

export default function Sharing({ id, userId, title, close }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = sharesKey(userId, id);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const members = useQuery({
    queryKey,
    queryFn: ({ signal }) => documentsApi.shares(id, signal),
  });

  const change = useMutation({
    mutationFn: ({ address, shareId }) => shareId
      ? documentsApi.revoke(id, shareId)
      : documentsApi.share(id, address),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey });
      if (variables.shareId) {
        toast.success('Access removed.');
      } else {
        toast.success(`Shared with ${variables.address}.`);
        setEmail('');
      }
      setError('');
    },
    onError: (failure, variables) => {
      setError(shareErrorMessage(failure.message, variables.address));
    },
  });

  function submit(event) {
    event.preventDefault();
    setError('');
    change.mutate({ address: email.trim() });
  }

  return (
    <Dialog title={`Share "${title}"`} close={close} busy={change.isPending}>
      <p className="dialog-subtitle">Invite people by the email they signed up with.</p>
      <form className="dialog-form" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="share-email">Email address</label>
        <input
          className="text-input"
          id="share-email"
          type="email"
          autoComplete="email"
          placeholder="email@address.com"
          value={email}
          aria-describedby={error ? 'share-error' : undefined}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <button type="submit" className="btn btn-primary" disabled={change.isPending}>
          {change.isPending ? 'Sharing…' : 'Share'}
        </button>
      </form>
      {error && <p className="inline-error" id="share-error" role="alert"><AlertCircle size={16} />{error}</p>}

      <div className="people-list">
        <div className="person-row">
          <span className="avatar" aria-hidden="true">{initials(user?.email)}</span>
          <span className="person-email">{user?.email}</span>
          <span className="person-role">You · Owner</span>
        </div>
        {members.isPending && <p className="dialog-subtitle" role="status">Loading people…</p>}
        {members.isError && <p className="inline-error" role="alert"><AlertCircle size={16} />{members.error.message}</p>}
        {members.data?.map((member, index) => (
          <div className="person-row" key={member.id}>
            <span className={`avatar${index % 2 ? ' avatar-sage' : ''}`} aria-hidden="true">{initials(member.email)}</span>
            <span className="person-email">{member.email}</span>
            <button
              type="button"
              className="remove-share"
              disabled={change.isPending}
              onClick={() => { setError(''); change.mutate({ shareId: member.id }); }}
            >
              Remove
            </button>
          </div>
        ))}
        {!members.isPending && !members.isError && !members.data?.length && (
          <p className="dialog-subtitle">No collaborators yet.</p>
        )}
      </div>
      <p className="dialog-note">
        <Check size={14} aria-hidden="true" /> Collaborators can edit content. Only you can rename or delete.
      </p>
    </Dialog>
  );
}
