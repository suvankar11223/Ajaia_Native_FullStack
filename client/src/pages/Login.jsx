import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/auth';

export default function Login() {
  const { user, login, signup, loading } = useAuth();
  const { state } = useLocation();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  if (loading) return <main className="loading-state" role="status">Checking your session…</main>;
  if (user) return <Navigate to={/^\/document\/[a-f0-9-]+$|^\/shared$/i.test(state?.from || '') ? state.from : '/'} replace />;

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error, data } = await (register ? signup : login)(
        String(form.get('email')).trim(),
        String(form.get('password')),
      );
      if (error) {
        setError(error.message === 'Invalid login credentials'
          ? 'That email and password do not match.'
          : error.message);
      } else if (register && !data.session) {
        setMessage('Your account is ready. Check your email to finish signing in.');
      } else {
        setMessage(register ? 'Your account is ready.' : 'Welcome back.');
      }
    } catch (error) {
      setError(error.message || 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <a href="/" className="brand" aria-label="Draftzi home">
          <span className="brand-mark" aria-hidden="true">D</span>
          <span>Draftzi</span>
        </a>
        <h1 className="login-title" id="login-title">{register ? 'Create your account' : 'Welcome back'}</h1>
        <p className="login-copy">{register ? 'A quiet place to write, organize, and share.' : 'Sign in to return to your documents.'}</p>
        <form className="login-form" onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="email">Email</label>
            <input
              className="text-input"
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
          </div>
          <div className="form-field">
            <label htmlFor="password">Password</label>
            <input
              className="text-input"
              id="password"
              name="password"
              type="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={6}
              placeholder="At least 6 characters"
              required
            />
          </div>
          {error && <p className="inline-error" role="alert">{error}</p>}
          {message && <p className="inline-success" role="status">{message}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <p className="login-toggle">
          {register ? 'Already have an account? ' : 'New to Draftzi? '}
          <button type="button" className="text-link" onClick={() => { setRegister(!register); setError(''); setMessage(''); }}>
            {register ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </section>
    </main>
  );
}