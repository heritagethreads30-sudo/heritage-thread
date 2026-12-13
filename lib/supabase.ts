import { createClient } from '@supabase/supabase-js';
export const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

export type Angle = 'front' | 'back' | 'side';
export type Product = {
  id: string; name: string; description: string | null; category: string | null;
  release_status: 'available' | 'coming_soon';
  display_status: 'available' | 'coming_soon' | 'out_of_stock';   // out_of_stock is worked out from stock
  release_date: string | null; release_description: string | null; price: number | null;
  is_featured: boolean | null; is_new_arrival: boolean | null; model_url: string | null; default_view: Angle;
};
export type Variant = { id: string; product_id: string; size: string | null; color: string | null; in_stock: boolean };
export type Img = { id: string; product_id: string; image_url: string; alt_text: string | null; is_primary: boolean | null;
  sort_order: number | null; color: string | null; angle: Angle | null };

export const naira = (n: number | null) => (n == null ? '' : '₦' + n.toLocaleString('en-NG'));

export async function loadCatalogue() {
  const [p, v, i] = await Promise.all([
    supabase.from('public_products').select('*').order('created_at'),
    supabase.from('public_variants').select('*'),
    supabase.from('public_product_images').select('*').order('sort_order'),
  ]);
  return { products: (p.data ?? []) as Product[], variants: (v.data ?? []) as Variant[], images: (i.data ?? []) as Img[],
           error: p.error ?? v.error ?? i.error };
}
export const coverImage = (imgs: Img[]) =>
  imgs.find(i => i.is_primary) ?? imgs.find(i => (i.angle ?? 'front') === 'front') ?? imgs[0];

export const CATEGORIES = [['men', 'Men'], ['women', 'Women'], ['unisex', 'Unisex'], ['accessories', 'Accessories']] as const;
// Unisex pieces appear under both Men and Women.
export const inCategory = (p: Product, cat: string) =>
  !cat || cat === 'all' || p.category === cat || (p.category === 'unisex' && (cat === 'men' || cat === 'women'));
