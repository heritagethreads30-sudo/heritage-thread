'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useCart } from '@/lib/cart';

export default function Header() {
  const { count } = useCart();
  const [authed, setAuthed] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuthed(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setAuthed(!!s));
    return () => sub.subscription.unsubscribe();
  }, []);
  return (
    <header className="flex flex-wrap items-center justify-between gap-y-3 px-5 py-4 border-b border-white/10">
      <Link href="/" className="font-display tracking-[0.2em] text-sm">HERITAGE THREAD</Link>
      <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/70" aria-label="Main">
        <Link href="/shop">Shop</Link>
        <Link href="/shop?category=men">Men</Link>
        <Link href="/shop?category=women">Women</Link>
        <Link href="/#coming-soon">Coming soon</Link>
        <Link href={authed ? '/account' : '/login'}>{authed ? 'Account' : 'Log in'}</Link>
        <Link href="/cart" aria-label={`Cart, ${count} items`}>Cart{count > 0 ? ` (${count})` : ''}</Link>
      </nav>
    </header>
  );
}
