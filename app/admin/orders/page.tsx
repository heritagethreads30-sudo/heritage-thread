'use client';
import { useEffect, useState } from 'react';
import { supabase, naira } from '@/lib/supabase';

type Order = { id: string; order_number: string; status: string; payment_status: string; total_amount: number; created_at: string;
  customer_name: string; customer_phone: string; delivery_state: string; delivery_city: string; delivery_address: string; delivery_instructions: string | null;
  order_items: { id: string; product_name: string; color: string | null; size: string | null; quantity: number; unit_price: number }[] };
const STATUS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const PAY = ['unpaid', 'pending', 'paid', 'refunded'];
const sel = 'bg-black border border-white/25 px-2 py-1 text-sm';

export default function AdminOrders() {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading');
  const [orders, setOrders] = useState<Order[]>([]);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const { data, error } = await supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
    if (error) setMsg(error.message); else setOrders((data ?? []) as Order[]);
  };
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return setState('out');
      const { data: ok } = await supabase.rpc('is_admin');
      if (!ok) return setState('out');
      setState('in'); load();
    })();
  }, []);

  const update = async (id: string, patch: { status?: string; payment_status?: string }) => {
    const { error } = await supabase.from('orders').update(patch).eq('id', id);
    setMsg(error ? `Could not update: ${error.message}` : 'Updated.');
    load();
  };

  if (state === 'loading') return <p className="p-8 text-white/50">Loading…</p>;
  if (state === 'out') return <p className="p-8 text-white/70">Administrators only. <a href="/admin" className="underline">Go to admin login</a></p>;
  return (
    <div className="max-w-3xl mx-auto p-6">
      <div className="flex justify-between"><h1 className="font-display tracking-widest">Orders</h1><a href="/admin" className="text-sm underline">Products</a></div>
      {msg && <p role="status" className="mt-3 text-sm text-white/70">{msg}</p>}
      {orders.length === 0 && <p className="mt-6 text-white/50 text-sm">No orders yet.</p>}
      {orders.map(o => (
        <div key={o.id} className="border border-white/15 p-4 mt-4 text-sm">
          <div className="flex justify-between"><strong>{o.order_number}</strong><span>{naira(Number(o.total_amount))}</span></div>
          <p className="text-white/50 text-xs">{new Date(o.created_at).toLocaleString('en-NG')}</p>
          <p className="mt-2">{o.customer_name} · {o.customer_phone}</p>
          <p className="text-white/70">{o.delivery_address}, {o.delivery_city}, {o.delivery_state}</p>
          {o.delivery_instructions && <p className="text-white/50">Notes: {o.delivery_instructions}</p>}
          <ul className="mt-2 text-white/70">{o.order_items.map(i => <li key={i.id}>{i.quantity} × {i.product_name} {[i.color, i.size].filter(Boolean).join(' · ')} — {naira(Number(i.unit_price))}</li>)}</ul>
          <div className="mt-3 flex gap-3 flex-wrap">
            <label className="text-xs text-white/60">Status <select className={sel} value={o.status} onChange={e => update(o.id, { status: e.target.value })}>{STATUS.map(s => <option key={s}>{s}</option>)}</select></label>
            <label className="text-xs text-white/60">Payment <select className={sel} value={o.payment_status} onChange={e => update(o.id, { payment_status: e.target.value })}>{PAY.map(s => <option key={s}>{s}</option>)}</select></label>
          </div>
        </div>))}
    </div>);
}
