'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { supabase, naira } from '@/lib/supabase';
import { useCart } from '@/lib/cart';

const inp = 'w-full bg-black border border-white/25 px-3 py-2 text-sm';
const lbl = 'block text-xs text-white/60 mt-3 mb-1';

// Supabase may store the WhatsApp number as 080..., +23480..., or 23480...
// wa.me requires digits only, with the country code and without the leading +.
function normaliseWhatsAppNumber(value: string) {
  let digits = value.replace(/\\D/g, '');
  if (digits.startsWith('0')) digits = `234${digits.slice(1)}`;
  return digits;
}

export default function Checkout() {
  const { items, subtotal, clear, ready } = useCart();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [f, setF] = useState({ name: '', phone: '', state: '', city: '', address: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{
    order_number: string;
    total: number;
    subtotal?: number;
    delivery_fee?: number;
    customer: typeof f;
  } | null>(null);
  const requestId = useRef<string | null>(null);
  const [wa, setWa] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setAuthed(!!data.session);
      if (data.session) {
        const { data: pr } = await supabase.from('profiles').select('full_name,phone').eq('id', data.session.user.id).maybeSingle();
        if (pr) setF(cur => ({ ...cur, name: cur.name || pr.full_name || '', phone: cur.phone || pr.phone || '' }));
      }
    });
    supabase.from('site_settings').select('value').eq('key', 'whatsapp_number').maybeSingle().then(r => setWa(r.data?.value ?? ''));
  }, []);
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });

  const place = async () => {
    setErr('');
    if (!f.name.trim() || !f.phone.trim() || !f.state.trim() || !f.city.trim() || !f.address.trim()) return setErr('Please fill in every field except delivery notes.');
    setBusy(true);
    if (!requestId.current) {
      try {
        requestId.current = sessionStorage.getItem('heritage-checkout-request-id') || crypto.randomUUID();
        sessionStorage.setItem('heritage-checkout-request-id', requestId.current);
      } catch {
        requestId.current = crypto.randomUUID();
      }
    }
    try {
      const { data, error } = await supabase.rpc('place_order', {
        p_items: items.map(i => ({ variant_id: i.variant_id, qty: i.qty, request_id: requestId.current })),
        p_name: f.name, p_phone: f.phone, p_state: f.state, p_city: f.city, p_address: f.address, p_instructions: f.notes,
      });
      if (error) {
        if (error.code === 'PGRST202' || /schema cache|could not find the function/i.test(error.message)) {
          setErr('Checkout is not fully configured in Supabase yet. The place_order database migration must be applied and the API schema refreshed. Your cart has been kept.');
          return;
        }
        setErr(error.message);
        return;
      }
      if (!data?.order_number || data.total == null) {
        setErr('Supabase did not return a complete order confirmation. Your cart has been kept; retrying will not create a duplicate order.');
        return;
      }
      setDone({
        order_number: data.order_number,
        total: Number(data.total),
        subtotal: Number(data.subtotal ?? data.total),
        delivery_fee: Number(data.delivery_fee ?? 0),
        customer: { ...f },
      });
      clear();
      requestId.current = null;
      try { sessionStorage.removeItem('heritage-checkout-request-id'); } catch { /* ignore unavailable session storage */ }
    } catch (error: any) {
      setErr(error?.message || 'We could not reach the checkout service. Your cart has been kept; please retry when your connection is stable.');
    } finally {
      setBusy(false);
    }
  };

  if (!ready || authed === null) return <p className="p-8 text-white/50">Loading…</p>;
  if (done) return (
    <div className="max-w-xl mx-auto px-5 py-12">
      <h1 className="font-display text-2xl tracking-widest">Order placed</h1>
      <p className="mt-4">Your order number is <strong>{done.order_number}</strong>.</p>
      <div className="mt-4 border border-white/15 p-4 text-sm space-y-2">
        <p className="flex justify-between"><span>Items</span><span>{naira(done.subtotal ?? done.total)}</span></p>
        <p className="flex justify-between"><span>Delivery</span><span>{naira(done.delivery_fee ?? 0)}</span></p>
        <p className="flex justify-between border-t border-white/15 pt-2 font-semibold"><span>Total</span><span>{naira(done.total)}</span></p>
      </div>
      <p className="mt-2 text-white/60 text-sm">
        Continue to WhatsApp to send your order details to Heritage Thread. WhatsApp will open with the message ready; you must press Send to deliver it.
      </p>
      {(() => {
        const whatsappNumber = normaliseWhatsAppNumber(wa);
        const message = [
          'Hello Heritage Thread, I have placed an order.',
          `Order number: ${done.order_number}`,
          `Name: ${done.customer.name}`,
          `Phone: ${done.customer.phone}`,
          `Delivery address: ${done.customer.address}, ${done.customer.city}, ${done.customer.state}`,
          done.customer.notes ? `Delivery notes: ${done.customer.notes}` : '',
          `Order total: ${naira(done.total)}`,
          '',
          'Please confirm my order and delivery details.',
        ].filter(Boolean).join('\n');

        return whatsappNumber.length >= 10 ? (
          <a
            className="mt-6 inline-block bg-white text-black px-6 py-3 font-display text-xs tracking-widest"
            href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Confirm on WhatsApp
          </a>
        ) : (
          <p role="alert" className="mt-4 text-sm text-white/70 border border-white/25 p-3">
            WhatsApp confirmation is not configured correctly. Please contact the store and provide your order number.
          </p>
        );
      })()}
      <p className="mt-6"><Link href="/account" className="underline text-sm">View my orders</Link></p>
    </div>);
  if (items.length === 0) return <p className="p-8 text-white/60">Your cart is empty. <Link href="/shop" className="underline">Continue shopping</Link></p>;
  if (!authed) return (
    <div className="max-w-md mx-auto px-5 py-12">
      <h1 className="font-display text-2xl tracking-widest">Checkout</h1>
      <p className="mt-4 text-white/70">Please log in or create an account to place your order. Your cart is saved.</p>
      <Link href="/login?next=/checkout" className="mt-6 inline-block bg-white text-black px-6 py-3 font-display text-xs tracking-widest">Log in or register</Link>
    </div>);

  return (
    <div className="max-w-xl mx-auto px-5 py-10">
      <h1 className="font-display text-2xl tracking-widest">Checkout</h1>
      <ul className="mt-6 text-sm divide-y divide-white/10">
        {items.map(i => <li key={i.variant_id} className="flex justify-between py-2">
          <span>{i.qty} × {i.name} <span className="text-white/50">{[i.color, i.size].filter(Boolean).join(' · ')}</span></span><span>{naira(i.price * i.qty)}</span></li>)}
      </ul>
      <p className="mt-3 flex justify-between"><span>Subtotal</span><span>{naira(subtotal)}</span></p>
      <label className={lbl} htmlFor="fn">Full name</label><input id="fn" className={inp} value={f.name} onChange={e => set('name', e.target.value)} autoComplete="name" />
      <label className={lbl} htmlFor="ph">Phone number</label><input id="ph" className={inp} value={f.phone} onChange={e => set('phone', e.target.value)} autoComplete="tel" inputMode="tel" />
      <label className={lbl} htmlFor="st">State</label><input id="st" className={inp} value={f.state} onChange={e => set('state', e.target.value)} />
      <label className={lbl} htmlFor="ci">City</label><input id="ci" className={inp} value={f.city} onChange={e => set('city', e.target.value)} />
      <label className={lbl} htmlFor="ad">Delivery address</label><textarea id="ad" rows={2} className={inp} value={f.address} onChange={e => set('address', e.target.value)} />
      <label className={lbl} htmlFor="nt">Delivery notes (optional)</label><textarea id="nt" rows={2} className={inp} value={f.notes} onChange={e => set('notes', e.target.value)} />
      {err && <p role="alert" className="mt-4 text-sm text-white border border-white/40 p-3">{err}</p>}
      <button onClick={place} disabled={busy} className="mt-6 bg-white text-black px-8 py-3 font-display text-xs tracking-widest disabled:opacity-50">{busy ? 'Placing order…' : 'Place order'}</button>
    </div>);
}
