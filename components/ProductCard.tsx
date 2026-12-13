'use client';
import Link from 'next/link';
import { useRef } from 'react';
import { Product, Img, coverImage, naira } from '@/lib/supabase';

export default function ProductCard({ p, images }: { p: Product; images: Img[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const cover = coverImage(images);
  const soon = p.display_status === 'coming_soon';
  const sold = p.display_status === 'out_of_stock';
  // Pointer tilt: a visual effect on a flat photo, not a 3D model.
  const move = (e: React.PointerEvent) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(700px) rotateY(${x * 12}deg) rotateX(${-y * 12}deg) scale(1.03)`;
  };
  const reset = () => { if (ref.current) ref.current.style.transform = ''; };
  return (
    <Link href={`/product?id=${p.id}`} className="block">
      <div className="relative aspect-[4/5] flex items-center justify-center"
           style={{ background: 'radial-gradient(closest-side, rgba(255,255,255,.14), transparent 75%)' }}>
        {soon && <span className="absolute top-2 left-2 z-10 border border-white px-2 py-1 font-display text-[10px] tracking-widest bg-black">COMING SOON</span>}
        {sold && <span className="absolute top-2 left-2 z-10 border border-white/50 px-2 py-1 font-display text-[10px] tracking-widest bg-black text-white/70">OUT OF STOCK</span>}
        <div ref={ref} onPointerMove={move} onPointerLeave={reset} className="w-[85%] transition-transform duration-200 ease-out"
             style={{ filter: 'drop-shadow(0 24px 24px rgba(0,0,0,.9))' }}>
          {cover ? <img src={cover.image_url} alt={cover.alt_text ?? p.name} loading="lazy" className="w-full h-auto object-contain" />
                 : <div className="aspect-square grid place-items-center text-white/40 text-xs">Image to be added</div>}
        </div>
      </div>
      <h3 className="mt-3 text-center font-display text-xs tracking-wider uppercase">{p.name}</h3>
      {p.display_status !== 'coming_soon' && p.price != null && <p className="text-center text-sm text-white/60 mt-1">{naira(p.price)}</p>}
    </Link>
  );
}
