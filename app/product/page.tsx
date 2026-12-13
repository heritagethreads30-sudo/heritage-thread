'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCart } from '@/lib/cart';
import { supabase, loadCatalogue, naira, Angle, Img, Product, Variant } from '@/lib/supabase';

function Detail() {
  const id = useSearchParams().get('id');
  const [p, setP] = useState<Product | null>(null);
  const [vars, setVars] = useState<Variant[]>([]);
  const [imgs, setImgs] = useState<Img[]>([]);
  const [wa, setWa] = useState('');
  const [colour, setColour] = useState('');
  const [size, setSize] = useState('');
  const [view, setView] = useState<Angle>('front');
  const [zoom, setZoom] = useState(false);
  const [done, setDone] = useState(false);
  const [added, setAdded] = useState(false);
  const { add } = useCart();

  useEffect(() => {
    loadCatalogue().then(r => {
      const found = r.products.find(x => x.id === id) ?? null;
      const vs = r.variants.filter(v => v.product_id === found?.id);
      const is = r.images.filter(i => i.product_id === found?.id);
      setP(found); setVars(vs); setImgs(is); setView(found?.default_view ?? 'front');
      setColour([...vs.map(v => v.color), ...is.map(i => i.color)].find(Boolean) ?? '');
      setDone(true);
    });
    supabase.from('site_settings').select('value').eq('key', 'whatsapp_number').maybeSingle().then(r => setWa(r.data?.value ?? ''));
  }, [id]);

  if (!done) return <p className="p-8 text-white/50">Loading…</p>;
  if (!p) return <p className="p-8 text-white/60">This piece could not be found.</p>;

  const colours = Array.from(new Set([...vars.map(v => v.color), ...imgs.map(i => i.color)].filter(Boolean))) as string[];
  const sizes = vars.filter(v => (v.color ?? '') === colour || !colour);
  const chosen = sizes.find(v => (v.size ?? '') === size);
  const pool = imgs.filter(i => !i.color || i.color === colour);
  const angles = Array.from(new Set(pool.map(i => i.angle ?? 'front'))) as Angle[];
  const shown = pool.find(i => (i.angle ?? 'front') === view) ?? pool.find(i => i.is_primary) ?? pool[0];
  const soon = p.display_status === 'coming_soon';
  const sold = p.display_status === 'out_of_stock';
  const canBuy = p.display_status === 'available' && !!chosen?.in_stock && p.price != null;
  const addToCart = () => {
    if (!chosen) return;
    add({ variant_id: chosen.id, product_id: p.id, name: p.name, color: chosen.color, size: chosen.size, price: p.price ?? 0, image: shown?.image_url ?? null });
    setAdded(true); setTimeout(() => setAdded(false), 2000);
  };
  const msg = encodeURIComponent(`Hello Heritage Thread, I want to order: ${p.name}${colour ? `, ${colour}` : ''}${size ? `, size ${size}` : ''}`);
  const btn = (on: boolean, off = false) => `px-3 py-1 text-xs border ${on ? 'bg-white text-black' : 'border-white/30'} ${off ? 'line-through opacity-50' : ''}`;

  return (
    <div className="max-w-5xl mx-auto px-5 py-8 grid md:grid-cols-2 gap-10">
      <div>
        <div className="relative aspect-[4/5] overflow-hidden grid place-items-center cursor-zoom-in" onClick={() => setZoom(z => !z)}
             style={{ background: 'radial-gradient(closest-side, rgba(255,255,255,.14), transparent 75%)' }}>
          {shown ? <img src={shown.image_url} alt={shown.alt_text ?? `${p.name} ${colour} ${view}`}
                        className={`w-[88%] object-contain transition-transform duration-300 ${zoom ? 'scale-[1.8]' : ''}`}
                        style={{ filter: 'drop-shadow(0 24px 24px rgba(0,0,0,.9))' }} />
                 : <span className="text-white/40 text-sm">Image to be added</span>}
        </div>
        <p className="text-xs text-white/40 mt-2">Tap the image to zoom. Photo view.</p>
        {angles.length > 1 && <div className="flex gap-2 mt-3">
          {angles.map(a => <button key={a} onClick={() => setView(a)} aria-pressed={view === a} className={btn(view === a)}>{a}</button>)}
        </div>}
      </div>
      <div>
        <h1 className="font-display text-xl tracking-wider">{p.name}</h1>
        {soon && <p className="mt-4 border border-white p-3 font-display text-xs tracking-wider">COMING SOON — THIS PIECE HAS NOT BEEN RELEASED YET.</p>}
        {soon && p.release_date && <p className="mt-3 text-sm text-white/70">Expected release: {new Date(p.release_date).toLocaleDateString('en-NG', { dateStyle: 'long' })}</p>}
        {soon && p.release_description && <p className="mt-3 text-white/80">{p.release_description}</p>}
        {p.description && <p className="mt-4 text-white/70">{p.description}</p>}
        {!soon && p.price != null && <p className="mt-4 text-lg">{naira(p.price)}</p>}
        {colours.length > 0 && <div className="mt-6"><p className="text-xs text-white/60 mb-2">Colour</p>
          <div className="flex gap-2 flex-wrap" role="group" aria-label="Colour">
            {colours.map(c => <button key={c} onClick={() => { setColour(c); setSize(''); }} aria-pressed={c === colour} className={btn(c === colour)}>{c}</button>)}
          </div></div>}
        {!soon && sizes.some(v => v.size) && <div className="mt-5"><p className="text-xs text-white/60 mb-2">Size</p>
          <div className="flex gap-2 flex-wrap" role="group" aria-label="Size">
            {sizes.filter(v => v.size).map(v => <button key={v.id} onClick={() => setSize(v.size!)} aria-pressed={v.size === size}
              className={btn(v.size === size, !v.in_stock)} aria-label={`${v.size}${v.in_stock ? '' : ', out of stock'}`}>{v.size}</button>)}
          </div></div>}
        {sold && <p className="mt-6 text-white/60">Out of stock.</p>}
        {p.display_status === 'available' && chosen && !chosen.in_stock && <p className="mt-6 text-white/60">This size is out of stock.</p>}
        {p.display_status === 'available' && !chosen && sizes.some(v => v.size) && <p className="mt-6 text-white/50 text-sm">Choose a size to order.</p>}
        {canBuy && <div className="mt-6 flex flex-wrap items-center gap-4">
          <button onClick={addToCart} className="bg-white text-black px-6 py-3 font-display text-xs tracking-widest">{added ? 'Added ✓' : 'Add to cart'}</button>
          <Link href="/cart" className="underline text-sm">View cart</Link>
          {wa && <a className="underline text-sm text-white/70" href={`https://wa.me/${wa}?text=${msg}`}>Ask on WhatsApp</a>}
        </div>}
      </div>
    </div>
  );
}
export default function Page() { return <Suspense fallback={null}><Detail /></Suspense>; }
