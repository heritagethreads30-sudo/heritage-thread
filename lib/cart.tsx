'use client';
import { createContext, useContext, useEffect, useState } from 'react';

export type CartItem = { variant_id: string; product_id: string; name: string; color: string | null; size: string | null;
  price: number; image: string | null; qty: number };
type Ctx = { items: CartItem[]; count: number; subtotal: number; ready: boolean;
  add: (i: Omit<CartItem, 'qty'>) => void; setQty: (id: string, q: number) => void; remove: (id: string) => void; clear: () => void };

const CartCtx = createContext<Ctx | null>(null);
const KEY = 'heritage-cart-v1';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setItems(JSON.parse(raw)); } catch { /* storage unavailable */ }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ignore */ }
  }, [items, ready]);

  const add: Ctx['add'] = i => setItems(cur => {
    const hit = cur.find(c => c.variant_id === i.variant_id);
    return hit ? cur.map(c => (c.variant_id === i.variant_id ? { ...c, qty: Math.min(c.qty + 1, 20) } : c)) : [...cur, { ...i, qty: 1 }];
  });
  const setQty: Ctx['setQty'] = (id, q) => setItems(cur => cur.map(c => (c.variant_id === id ? { ...c, qty: Math.max(1, Math.min(q, 20)) } : c)));
  const remove: Ctx['remove'] = id => setItems(cur => cur.filter(c => c.variant_id !== id));
  const clear = () => setItems([]);
  const count = items.reduce((n, c) => n + c.qty, 0);
  const subtotal = items.reduce((n, c) => n + c.qty * c.price, 0);
  return <CartCtx.Provider value={{ items, count, subtotal, ready, add, setQty, remove, clear }}>{children}</CartCtx.Provider>;
}
export function useCart() {
  const c = useContext(CartCtx);
  if (!c) throw new Error('useCart must be used inside CartProvider');
  return c;
}
