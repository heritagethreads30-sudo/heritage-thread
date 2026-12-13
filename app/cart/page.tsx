'use client';
import Link from 'next/link';
import { useCart } from '@/lib/cart';
import { naira } from '@/lib/supabase';

export default function Cart() {
  const { items, subtotal, setQty, remove, ready } = useCart();
  if (!ready) return <p className="p-8 text-white/50">Loading…</p>;
  return (
    <div className="max-w-3xl mx-auto px-5 py-10">
      <h1 className="font-display text-2xl tracking-widest mb-8">Your cart</h1>
      {items.length === 0 ? <p className="text-white/60">Your cart is empty. <Link href="/shop" className="underline">Continue shopping</Link></p> : <>
        <ul className="divide-y divide-white/10">
          {items.map(i => (
            <li key={i.variant_id} className="flex gap-4 py-4">
              <div className="h-24 w-20 shrink-0 bg-white/5 grid place-items-center overflow-hidden">
                {i.image ? <img src={i.image} alt={i.name} className="h-full w-full object-contain" /> : null}</div>
              <div className="flex-1 text-sm">
                <p className="font-display text-xs tracking-wider uppercase">{i.name}</p>
                <p className="text-white/60 mt-1">{[i.color, i.size && `Size ${i.size}`].filter(Boolean).join(' · ')}</p>
                <p className="mt-1">{naira(i.price)}</p>
                <div className="mt-2 flex items-center gap-3">
                  <button aria-label="Decrease quantity" className="border border-white/30 px-2" onClick={() => setQty(i.variant_id, i.qty - 1)}>−</button>
                  <span aria-live="polite">{i.qty}</span>
                  <button aria-label="Increase quantity" className="border border-white/30 px-2" onClick={() => setQty(i.variant_id, i.qty + 1)}>+</button>
                  <button className="ml-4 text-xs underline text-white/60" onClick={() => remove(i.variant_id)}>Remove</button>
                </div>
              </div>
              <p className="text-sm">{naira(i.price * i.qty)}</p>
            </li>))}
        </ul>
        <div className="mt-6 flex justify-between text-lg"><span>Subtotal</span><span>{naira(subtotal)}</span></div>
        <p className="mt-1 text-xs text-white/40">Delivery is confirmed after you order. Final prices and stock are checked when you place the order.</p>
        <Link href="/checkout" className="mt-6 inline-block bg-white text-black px-8 py-3 font-display text-xs tracking-widest">Checkout</Link>
      </>}
    </div>
  );
}
