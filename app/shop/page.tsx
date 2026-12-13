'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ProductCard from '@/components/ProductCard';
import { loadCatalogue, inCategory, CATEGORIES, Product, Img } from '@/lib/supabase';

function Shop() {
  const cat = useSearchParams().get('category') ?? 'all';
  const [data, setData] = useState<{ products: Product[]; images: Img[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { loadCatalogue().then(r => (r.error ? setFailed(true) : setData(r))); }, []);
  const list = (data?.products ?? []).filter(p => p.display_status !== 'coming_soon' && inCategory(p, cat));
  const tabs: [string, string][] = [['all', 'All'], ...CATEGORIES.map(([v, l]) => [v, l] as [string, string])];
  return (
    <div className="px-5 py-10 max-w-6xl mx-auto">
      <h1 className="font-display text-2xl tracking-widest mb-6">Shop</h1>
      <nav className="flex flex-wrap gap-2 mb-10" aria-label="Categories">
        {tabs.map(([v, l]) => (
          <Link key={v} href={v === 'all' ? '/shop' : `/shop?category=${v}`} aria-current={cat === v ? 'page' : undefined}
            className={`px-4 py-1 text-xs border ${cat === v ? 'bg-white text-black' : 'border-white/30'}`}>{l}</Link>))}
      </nav>
      {failed && <p className="text-white/60">The shop could not load. Check your connection and try again.</p>}
      {!data && !failed && <p className="text-white/50">Loading…</p>}
      {data && (list.length
        ? <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-10">
            {list.map(p => <ProductCard key={p.id} p={p} images={data.images.filter(i => i.product_id === p.id)} />)}</div>
        : <p className="text-white/50">No pieces in this category yet.</p>)}
    </div>
  );
}
export default function Page() { return <Suspense fallback={null}><Shop /></Suspense>; }
