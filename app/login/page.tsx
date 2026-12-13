'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';

const inp = 'w-full bg-black border border-white/25 px-3 py-2 text-sm';
const lbl = 'block text-xs text-white/60 mt-3 mb-1';

function Login() {
  const next = useSearchParams().get('next') || '/account';
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/account';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [showCreateAccount, setShowCreateAccount] = useState(false);
  const [busy, setBusy] = useState(false);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setMsg('');
    setShowCreateAccount(false);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !pw) {
      setMsg('Enter your email and password.');
      return;
    }

    if (mode === 'register') {
      if (!name.trim()) {
        setMsg('Enter your full name.');
        return;
      }
      if (pw.length < 8) {
        setMsg('Use a password of at least 8 characters.');
        return;
      }
    }

    setBusy(true);
    setMsg('');
    setShowCreateAccount(false);

    try {
      if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: pw,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: window.location.origin + safeNext,
          },
        });

        if (error) {
          setMsg('We could not create the account. Check the details and try again, or log in if you may already have an account.');
          return;
        }

        if (data.session) {
          window.location.href = safeNext;
        } else {
          setMsg('Account created. Check your email to confirm it, then log in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: pw,
        });

        if (error) {
          // Supabase intentionally uses a generic invalid-credentials response
          // so the login page cannot reveal whether an email is registered.
          if (error.code === 'invalid_credentials' || error.message.toLowerCase().includes('invalid login credentials')) {
            setMsg("We couldn't sign you in. Check your email and password. If you haven't created an account yet, you can register below.");
            setShowCreateAccount(true);
          } else {
            setMsg('We could not sign you in right now. Please try again.');
          }
          return;
        }

        window.location.href = safeNext;
      }
    } catch {
      setMsg('Something went wrong. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    if (busy) return;
    setBusy(true);
    setMsg('');

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + safeNext },
    });

    if (error) {
      setMsg('Google sign-in could not be started. Please try again.');
      setBusy(false);
    }
  };

  const reset = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setMsg('Enter your email first.');
      return;
    }
    if (busy) return;

    setBusy(true);
    setMsg('');
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin + '/reset-password',
    });
    setMsg(
      error
        ? 'We could not send the recovery email right now. Please try again.'
        : 'If that email has an account, a password recovery link is on its way. Open it on this device to choose a new password.'
    );
    setBusy(false);
  };

  return (
    <div className="max-w-sm mx-auto px-5 py-12">
      <h1 className="font-display text-2xl tracking-widest mb-6">
        {mode === 'login' ? 'Log in' : 'Create account'}
      </h1>

      <button
        type="button"
        onClick={google}
        disabled={busy}
        className="w-full border border-white/40 px-5 py-2 text-sm disabled:opacity-50"
      >
        Continue with Google
      </button>

      <form onSubmit={submit}>
        {mode === 'register' && (
          <>
            <label className={lbl} htmlFor="nm">Full name</label>
            <input
              id="nm"
              className={inp}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </>
        )}

        <label className={lbl} htmlFor="em">Email</label>
        <input
          id="em"
          type="email"
          className={inp}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />

        <label className={lbl} htmlFor="pw">Password</label>
        <input
          id="pw"
          type="password"
          className={inp}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          minLength={mode === 'register' ? 8 : undefined}
          required
        />

        <button
          type="submit"
          disabled={busy}
          className="mt-5 w-full bg-white text-black px-5 py-3 font-display text-xs tracking-widest disabled:opacity-50"
        >
          {busy ? 'PLEASE WAIT…' : mode === 'login' ? 'Log in' : 'Register'}
        </button>
      </form>

      {msg && (
        <div role="status" aria-live="polite" className="mt-4 text-sm text-white/80">
          <p>{msg}</p>
          {showCreateAccount && (
            <button
              type="button"
              className="mt-3 underline text-white"
              onClick={() => switchMode('register')}
            >
              Create a Heritage Thread account
            </button>
          )}
        </div>
      )}

      <div className="mt-6 flex justify-between text-sm text-white/60">
        <button
          type="button"
          className="underline"
          onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
        >
          {mode === 'login' ? 'Create an account' : 'I already have an account'}
        </button>
        {mode === 'login' && (
          <button type="button" className="underline" onClick={reset} disabled={busy}>
            Forgot password?
          </button>
        )}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Login />
    </Suspense>
  );
}
