'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import ProductCard from '@/components/ProductCard';
import { loadCatalogue, Product, Img } from '@/lib/supabase';

export default function Home() {
  const [data, setData] = useState<{ products: Product[]; images: Img[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { loadCatalogue().then(r => (r.error ? setFailed(true) : setData(r))); }, []);

  const grid = (list: Product[]) => (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-10">
      {list.map(p => <ProductCard key={p.id} p={p} images={data!.images.filter(i => i.product_id === p.id)} />)}
    </div>
  );
  const shop = data?.products.filter(p => p.display_status !== 'coming_soon') ?? [];
  const featured = shop.filter(p => p.is_featured);
  const latest = shop.slice(-8).reverse();
  const soon = data?.products.filter(p => p.display_status === 'coming_soon') ?? [];

  return (
    <div>
      <section className="px-5 py-20 md:py-32 text-center" style={{ background: 'radial-gradient(ellipse at center, rgba(255,255,255,.10), transparent 65%)' }}>
        <h1 className="font-display text-4xl md:text-7xl tracking-[0.18em]">HERITAGE THREAD</h1>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/shop?category=men" className="border border-white px-8 py-3 font-display text-xs tracking-widest hover:bg-white hover:text-black transition-colors">MEN</Link>
          <Link href="/shop?category=women" className="border border-white px-8 py-3 font-display text-xs tracking-widest hover:bg-white hover:text-black transition-colors">WOMEN</Link>
          <Link href="/shop" className="bg-white text-black px-8 py-3 font-display text-xs tracking-widest">SHOP ALL</Link>
        </div>
      </section>
      <div className="px-5 max-w-6xl mx-auto">
        {failed && <p className="text-white/60">The shop could not load. Check your connection and try again.</p>}
        {!data && !failed && <p className="text-white/50">Loading the collection…</p>}
        {data && (<>
          {featured.length > 0 && <><h2 className="font-display text-sm tracking-widest mb-6">Featured</h2>{grid(featured)}</>}
          <h2 className="font-display text-sm tracking-widest mt-16 mb-6">Latest pieces</h2>
          {latest.length ? grid(latest) : <p className="text-white/50">No pieces are on sale yet.</p>}
          <h2 id="coming-soon" className="font-display text-sm tracking-widest mt-20 mb-6">Coming soon</h2>
          {soon.length ? grid(soon) : <p className="text-white/50">Nothing announced right now.</p>}
        </>)}
      </div>
    </div>
  );
}
