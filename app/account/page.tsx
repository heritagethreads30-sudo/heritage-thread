'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase, naira } from '@/lib/supabase';

type Order = { id: string; order_number: string; status: string; payment_status: string; total_amount: number; created_at: string;
  order_items: { id: string; product_name: string; color: string | null; size: string | null; quantity: number; unit_price: number }[] };
const inp = 'w-full bg-black border border-white/25 px-3 py-2 text-sm';
const lbl = 'block text-xs text-white/60 mt-3 mb-1';

export default function Account() {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading');
  const [email, setEmail] = useState('');
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return setState('out');
      const { data: admin } = await supabase.rpc('is_admin');
      if (admin) { window.location.replace('/admin'); return; }
      const { data: blocked } = await supabase.rpc('is_blocked');
      if (blocked) { await supabase.auth.signOut(); setMsg('This account is restricted. Please contact Heritage Thread for assistance.'); setState('out'); return; }
      const uid = data.session.user.id;
      setEmail(data.session.user.email ?? ''); setState('in');
      const { data: pr } = await supabase.from('profiles').select('full_name,phone').eq('id', uid).maybeSingle();
      setName(pr?.full_name ?? ''); setPhone(pr?.phone ?? '');
      const { data: os } = await supabase.from('orders').select('*, order_items(*)').eq('user_id', uid).order('created_at', { ascending: false });
      setOrders((os ?? []) as Order[]);
    })();
  }, []);

  const save = async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const { error } = await supabase.from('profiles').update({ full_name: name, phone }).eq('id', data.session.user.id);
    setMsg(error ? error.message : 'Saved.');
  };
  const logout = async () => { await supabase.auth.signOut(); window.location.href = '/'; };

  if (state === 'loading') return <p className="p-8 text-white/50">Loading…</p>;
  if (state === 'out') return <p className="p-8 text-white/70">{msg || <>Please <Link href="/login?next=/account" className="underline">log in</Link> to see your account.</>}</p>;
  return (
    <div className="max-w-2xl mx-auto px-5 py-10">
      <div className="flex justify-between items-center"><h1 className="font-display text-2xl tracking-widest">My account</h1>
        <button className="text-sm underline" onClick={logout}>Log out</button></div>
      <p className="text-sm text-white/50 mt-1">{email}</p>
      <label className={lbl} htmlFor="n">Full name</label><input id="n" className={inp} value={name} onChange={e => setName(e.target.value)} />
      <label className={lbl} htmlFor="p">Phone</label><input id="p" className={inp} value={phone} onChange={e => setPhone(e.target.value)} />
      <button className="mt-4 border border-white/40 px-5 py-2 text-sm" onClick={save}>Save details</button>
      {msg && <p role="status" className="mt-2 text-sm text-white/70">{msg}</p>}
      <h2 className="font-display text-sm tracking-widest mt-12 mb-4">My orders</h2>
      {orders.length === 0 ? <p className="text-white/50 text-sm">No orders yet.</p> : orders.map(o => (
        <div key={o.id} className="border border-white/15 p-4 mb-3 text-sm">
          <div className="flex justify-between"><strong>{o.order_number}</strong><span>{naira(Number(o.total_amount))}</span></div>
          <p className="text-white/50 text-xs mt-1">{new Date(o.created_at).toLocaleDateString('en-NG', { dateStyle: 'medium' })} · {o.status} · payment {o.payment_status}</p>
          <ul className="mt-2 text-white/70">{o.order_items.map(i => <li key={i.id}>{i.quantity} × {i.product_name} {[i.color, i.size].filter(Boolean).join(' · ')}</li>)}</ul>
        </div>))}
    </div>);
}
