import { FileText, FolderOpen, LogOut } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/auth';
import { useState } from 'react';

export default function Sidebar() {
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signOut() {
    setBusy(true);
    setError('');
    try {
      const response = await logout();
      if (response.error) setError('Unable to sign out. Try again.');
    } catch {
      setError('Unable to sign out. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const initials = user?.email?.slice(0, 1).toUpperCase() || 'D';

  return (
    <aside className="sidebar">
      <Link to="/" className="brand" aria-label="Draftzi home">
        <span className="brand-mark" aria-hidden="true">D</span>
        <span>Draftzi</span>
      </Link>
      <nav className="sidebar-nav" aria-label="Primary navigation">
        <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}>
          <FileText size={17} aria-hidden="true" />
          <span>My Documents</span>
        </NavLink>
        <NavLink to="/shared" className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}>
          <FolderOpen size={17} aria-hidden="true" />
          <span>Shared With Me</span>
        </NavLink>
      </nav>
      <div className="sidebar-footer">
        {error && <p className="sidebar-error" role="alert">{error}</p>}
        <div className="user-chip" title={user?.email || 'Signed in'}>
          <span className="user-avatar" aria-hidden="true">{initials}</span>
          <span className="user-email">{user?.email}</span>
        </div>
        <button type="button" onClick={signOut} disabled={busy} className="btn btn-quiet">
          <LogOut size={16} aria-hidden="true" />
          <span>{busy ? 'Signing out…' : 'Sign out'}</span>
        </button>
      </div>
    </aside>
  );
}