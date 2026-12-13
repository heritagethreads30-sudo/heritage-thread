'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

const input = 'w-full bg-black border border-white/25 px-3 py-2 text-sm';
const label = 'block text-xs text-white/60 mt-4 mb-1';

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' && session) {
        setHasRecoverySession(true);
        setChecking(false);
      } else if (session) {
        setHasRecoverySession(true);
        setChecking(false);
      }
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      setHasRecoverySession(!!data.session && !error);
      setChecking(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    if (password.length < 8) return setMessage('Use at least 8 characters for your new password.');
    if (password !== confirm) return setMessage('The passwords do not match.');

    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMessage(error.message);

    setComplete(true);
    await supabase.auth.signOut();
  };

  return (
    <div className="max-w-md mx-auto px-5 py-12">
      <p className="text-xs tracking-[0.25em] text-white/50 mb-3">HERITAGE THREAD</p>
      <h1 className="font-display text-2xl tracking-widest">Reset password</h1>

      {checking ? <p className="mt-6 text-sm text-white/60">Checking your recovery link…</p> : null}

      {!checking && complete && <div className="mt-6 border border-white/20 p-4">
        <p className="text-sm">Your password has been updated successfully.</p>
        <Link href="/login" className="mt-5 inline-block bg-white text-black px-6 py-3 font-display text-xs tracking-widest">Go to login</Link>
      </div>}

      {!checking && !complete && !hasRecoverySession && <div className="mt-6">
        <p className="text-sm text-white/70">This password recovery link is missing, expired or has already been used.</p>
        <Link href="/login" className="mt-5 inline-block border border-white/40 px-5 py-3 text-sm underline">Return to login and request another link</Link>
      </div>}

      {!checking && !complete && hasRecoverySession && <form onSubmit={submit} className="mt-6">
        <p className="text-sm text-white/60">Choose a new password for your account.</p>
        <label className={label} htmlFor="new-password">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" minLength={8} required className={input}
          value={password} onChange={e => setPassword(e.target.value)} />
        <label className={label} htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required className={input}
          value={confirm} onChange={e => setConfirm(e.target.value)} />
        {message && <p role="alert" className="mt-4 border border-white/25 p-3 text-sm text-white/80">{message}</p>}
        <button type="submit" disabled={busy} className="mt-6 bg-white text-black px-7 py-3 font-display text-xs tracking-widest disabled:opacity-50">
          {busy ? 'Saving…' : 'Save new password'}
        </button>
      </form>}
    </div>
  );
}
