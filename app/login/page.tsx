'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';

const inp = 'w-full rounded-lg bg-[#071010] border border-teal-100/15 px-4 py-3 text-sm outline-none focus:border-teal-300/70';
const lbl = 'block text-xs text-white/65 mt-4 mb-2';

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

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!active || !data.session) return;
      const { data: admin } = await supabase.rpc('is_admin');
      if (active && admin) window.location.replace('/admin');
    })();
    return () => { active = false; };
  }, []);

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

        const { data: adminCheck } = await supabase.rpc('is_admin');
        window.location.href = adminCheck ? '/admin' : safeNext;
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
      options: { redirectTo: window.location.origin + (safeNext === '/account' ? '/login?next=/account' : safeNext) },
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
    <div className="min-h-[78vh] flex items-center justify-center px-4 py-12">
      <div className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-teal-300/15 bg-[#071313] shadow-[0_30px_100px_rgba(0,0,0,.55)]">
        <div className="absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-teal-500/20 blur-[100px] pointer-events-none" />
        <div className="grid md:grid-cols-2 relative">
          <section className="p-7 sm:p-10 md:p-14">
            <p className="text-xs tracking-[.35em] text-teal-300 mb-10">HERITAGE THREAD</p>
            <p className="text-sm text-teal-300 mb-2">WELCOME BACK</p>
            <h1 className="font-display text-3xl sm:text-4xl tracking-tight mb-2">{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
            <p className="text-sm text-white/50 mb-7">{mode === 'login' ? 'Enter your details to continue.' : 'Join the Heritage Thread community.'}</p>

      <button
        type="button"
        onClick={google}
        disabled={busy}
        className="w-full rounded-lg border border-teal-100/20 px-5 py-3 text-sm hover:bg-white/5 disabled:opacity-50"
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
          className="mt-5 w-full rounded-lg bg-teal-400 text-[#041111] px-5 py-3 font-semibold text-xs tracking-[.2em] hover:bg-teal-300 disabled:opacity-50"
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
          </section>
          <aside className="hidden md:flex flex-col justify-between border-l border-teal-100/10 bg-gradient-to-br from-[#0b2927] via-[#071819] to-[#071010] p-10">
            <div><p className="text-xs tracking-[.3em] text-teal-300">THE CONTROL ROOM</p><h2 className="mt-3 text-3xl font-light">Manage the <span className="text-teal-300">details.</span></h2><p className="mt-3 max-w-xs text-sm leading-6 text-white/50">Products, orders and the people who make Heritage Thread.</p></div>
            <div className="rounded-xl border border-teal-100/10 bg-black/30 p-5 shadow-2xl">
              <div className="flex items-center justify-between"><span className="text-xs tracking-widest text-white/60">HERITAGE / ADMIN</span><span className="h-2 w-2 rounded-full bg-teal-300" /></div>
              <div className="mt-6 grid grid-cols-2 gap-3"><div className="rounded-lg bg-white/5 p-4"><p className="text-[10px] text-white/40">PRODUCTS</p><p className="mt-2 text-2xl">01</p></div><div className="rounded-lg bg-white/5 p-4"><p className="text-[10px] text-white/40">ORDERS</p><p className="mt-2 text-2xl">02</p></div></div>
              <div className="mt-3 rounded-lg bg-white/5 p-4"><div className="flex items-center justify-between text-xs text-white/50"><span>STORE STATUS</span><span className="text-teal-300">CONNECTED</span></div><div className="mt-4 h-1.5 rounded-full bg-white/10"><div className="h-full w-4/5 rounded-full bg-teal-300" /></div></div>
            </div>
            <p className="text-xs text-white/30">CRAFTED WITH INTENTION · HERITAGE THREAD</p>
          </aside>
        </div>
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
