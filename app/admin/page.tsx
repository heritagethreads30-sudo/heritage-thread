'use client';
import { useEffect, useState } from 'react';
import { supabase, CATEGORIES } from '@/lib/supabase';
import dynamic from 'next/dynamic';

// Load the browser-based image processor only on the client.
const ProductImageProcessor = dynamic(
  () => import('@/components/ProductImageProcessor'),
  {
    ssr: false,
    loading: () => <p className="text-xs text-white/50">Loading image tools…</p>,
  }
);

type V = { id?: string; size: string; color: string; stock: string; sku: string };
type I = { id?: string; image_url: string; color: string; angle: string; is_primary: boolean; sort_order: string };
type P = { id?: string; name: string; description: string; category: string; price: string; release_status: string;
  release_date: string; release_description: string; model_url: string; default_view: string;
  is_featured: boolean; is_new_arrival: boolean; variants: V[]; images: I[] };
const blankV = (): V => ({ size: '', color: '', stock: '0', sku: '' });
const blankI = (): I => ({ image_url: '', color: '', angle: 'front', is_primary: false, sort_order: '0' });
const blankP = (): P => ({ name: '', description: '', category: '', price: '', release_status: 'hidden', release_date: '',
  release_description: '', model_url: '', default_view: 'front', is_featured: false, is_new_arrival: false, variants: [blankV()], images: [blankI()] });
const inp = 'w-full bg-black border border-white/25 px-3 py-2 text-sm';
const lbl = 'block text-xs text-white/60 mt-3 mb-1';
const nul = (s: string) => (s.trim() === '' ? null : s.trim());

export default function Admin() {
  const [state, setState] = useState<'loading' | 'out' | 'denied' | 'in'>('loading');
  const [list, setList] = useState<{ id: string; name: string; release_status: string }[]>([]);
  const [ed, setEd] = useState<P | null>(null);
  const [msg, setMsg] = useState('');
  const [wa, setWa] = useState('');
  const [section, setSection] = useState<'overview' | 'products' | 'users' | 'blocked'>('overview');
  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [stats, setStats] = useState({ products: 0, users: 0, orders: 0, pending: 0, stock: 0 });

  const check = async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return setState('out');
    const { data: ok } = await supabase.rpc('is_admin');
    if (!ok) return setState('denied');
    setState('in'); refresh();
  };
  const refresh = async () => {
    const { data } = await supabase.from('products').select('id,name,release_status').order('created_at');
    setList(data ?? []);
    const [uc, oc, pc, vc] = await Promise.all([supabase.rpc('admin_list_users'), supabase.from('orders').select('id,status', { count: 'exact' }), supabase.from('products').select('id', { count: 'exact', head: true }), supabase.from('product_variants').select('stock_quantity')]);
    if (!uc.error) setUsers(uc.data ?? []);
    setStats({ products: pc.count ?? (data?.length ?? 0), users: uc.data?.length ?? 0, orders: oc.count ?? 0, pending: (oc.data ?? []).filter((o: any) => o.status === 'pending').length, stock: (vc.data ?? []).reduce((n: number, v: any) => n + Number(v.stock_quantity || 0), 0) });
    const s = await supabase.from('site_settings').select('value').eq('key', 'whatsapp_number').maybeSingle();
    setWa(s.data?.value ?? '');
  };
  useEffect(() => { check(); }, []);

  const logout = async () => { await supabase.auth.signOut(); setEd(null); setState('out'); };

  const open = async (id: string) => {
    const { data: p } = await supabase.from('products').select('*').eq('id', id).single();
    const { data: vs } = await supabase.from('product_variants').select('*').eq('product_id', id).order('created_at');
    const { data: is } = await supabase.from('product_images').select('*').eq('product_id', id).order('sort_order');
    if (!p) return;
    setEd({ id: p.id, name: p.name, description: p.description ?? '', category: p.category ?? '', price: p.price?.toString() ?? '',
      release_status: p.release_status, release_date: p.release_date ?? '', release_description: p.release_description ?? '',
      model_url: p.model_url ?? '', default_view: p.default_view ?? 'front', is_featured: !!p.is_featured, is_new_arrival: !!p.is_new_arrival,
      variants: (vs ?? []).map((v: any) => ({ id: v.id, size: v.size ?? '', color: v.color ?? '', stock: String(v.stock_quantity), sku: v.sku ?? '' })),
      images: (is ?? []).map((i: any) => ({ id: i.id, image_url: i.image_url, color: i.color ?? '', angle: i.angle ?? 'front',
        is_primary: !!i.is_primary, sort_order: String(i.sort_order ?? 0) })) });
    setMsg('');
  };

  const save = async () => {
    if (!ed || !ed.name.trim()) return setMsg('Enter a product name.');
    const price = ed.price.trim() === '' ? null : Number(ed.price);
    if (price !== null && (isNaN(price) || price < 0)) return setMsg('Price must be a positive number.');
    const row = { name: ed.name.trim(), description: nul(ed.description), category: nul(ed.category), price,
      release_status: ed.release_status, release_date: nul(ed.release_date), release_description: nul(ed.release_description),
      model_url: nul(ed.model_url), default_view: ed.default_view, is_featured: ed.is_featured, is_new_arrival: ed.is_new_arrival };
    const r = ed.id ? await supabase.from('products').update(row).eq('id', ed.id).select('id').single()
                    : await supabase.from('products').insert(row).select('id').single();
    if (r.error) return setMsg(r.error.message);
    const pid = r.data.id;
    for (const v of ed.variants.filter(v => v.size.trim() || v.color.trim())) {
      const stock = Number(v.stock || 0);
      if (!Number.isInteger(stock) || stock < 0) return setMsg('Stock must be a whole number, 0 or more.');
      const vr = { product_id: pid, size: nul(v.size), color: nul(v.color), stock_quantity: stock, sku: nul(v.sku) };
      const e = v.id ? await supabase.from('product_variants').update(vr).eq('id', v.id) : await supabase.from('product_variants').insert(vr);
      if (e.error) return setMsg('Colour/size row: ' + e.error.message);
    }
    for (const i of ed.images.filter(i => i.image_url.trim())) {
      const ir = { product_id: pid, image_url: i.image_url.trim(), color: nul(i.color), angle: i.angle, is_primary: i.is_primary, sort_order: Number(i.sort_order || 0) };
      const e = i.id ? await supabase.from('product_images').update(ir).eq('id', i.id) : await supabase.from('product_images').insert(ir);
      if (e.error) return setMsg('Image row: ' + e.error.message);
    }
    setMsg('Saved.'); setEd(null); refresh();
  };
  const removeRow = async (kind: 'variants' | 'images', i: number) => {
    const row = ed![kind][i] as { id?: string };
    if (row.id) {
      if (!confirm('Delete this row permanently?')) return;
      const { error } = await supabase.from(kind === 'variants' ? 'product_variants' : 'product_images').delete().eq('id', row.id);
      if (error) return setMsg(error.message);
    }
    setEd({ ...ed!, [kind]: (ed![kind] as any[]).filter((_, k) => k !== i) } as P);
  };
  const setRow = (kind: 'variants' | 'images', i: number, k: string, val: string | boolean) =>
    setEd({ ...ed!, [kind]: (ed![kind] as any[]).map((r, n) => (n === i ? { ...r, [k]: val } : r)) } as P);
  const set = (k: keyof P, val: string | boolean) => setEd({ ...ed!, [k]: val } as P);
  const removeProduct = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}" with all its colours, sizes and images? This cannot be undone. To keep it but hide it, set its status to Hidden instead.`)) return;
    for (const t of ['product_variants', 'product_images']) {
      const r = await supabase.from(t).delete().eq('product_id', id);
      if (r.error) return setMsg(`Could not delete: ${r.error.message}. Set it to Hidden instead.`);
    }
    const r = await supabase.from('products').delete().eq('id', id);
    setMsg(r.error ? `Could not delete: ${r.error.message}. Set it to Hidden instead.` : 'Deleted.');
    refresh();
  };
  const toggleBlock = async (userId: string, blocked: boolean) => {
    const { error } = await supabase.rpc('admin_set_user_blocked', { p_user_id: userId, p_blocked: !blocked });
    setMsg(error ? `Could not update account: ${error.message}` : (blocked ? 'Account unblocked.' : 'Account blocked.'));
    refresh();
  };
  const saveWa = async () => {
    const digits = wa.replace(/\D/g, '');
    const r = await supabase.from('site_settings').upsert({ key: 'whatsapp_number', value: digits });
    setWa(digits); setMsg(r.error ? r.error.message : 'WhatsApp number saved.');
  };

  if (state === 'loading') return <p className="p-8 text-white/50">Loading…</p>;
  if (state !== 'in') return (
    <div className="min-h-[70vh] flex items-center justify-center p-8">
      <div className="max-w-md rounded-2xl border border-teal-300/15 bg-[#081313] p-8 text-center">
        <p className="text-xs tracking-[.3em] text-teal-300">HERITAGE THREAD</p>
        <h1 className="mt-4 text-2xl font-semibold">Administrator access</h1>
        {state === 'denied' ? <><p className="mt-3 text-sm text-white/60">This account does not have administrator permissions.</p><button className="mt-5 underline" onClick={logout}>Log out</button></> : <><p className="mt-3 text-sm text-white/60">Sign in with your administrator account to continue.</p><a href="/login?next=/admin" className="mt-6 inline-block rounded-lg bg-teal-300 px-5 py-3 text-sm font-semibold text-black">Go to admin sign in</a></>}
      </div>
    </div>);

  return (
    <div className="min-h-screen bg-[#050b0b] text-white md:flex">
      <aside className="w-full border-b border-white/10 bg-[#081313] p-5 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <a href="/" className="text-xs tracking-[.3em] text-teal-300">HERITAGE THREAD</a>
        <p className="mt-2 text-xs text-white/40">ADMIN CONTROL ROOM</p>
        <nav className="mt-8 grid grid-cols-2 gap-2 md:grid-cols-1">
          {([['overview','Dashboard'],['products','Products'],['users','Registered Users'],['blocked','Blocked Users']] as const).map(([key,label]) => <button key={key} onClick={() => { setSection(key); setEd(null); setMsg(''); }} className={`rounded-lg px-4 py-3 text-left text-sm ${section===key?'bg-teal-300 text-[#041111]':'text-white/65 hover:bg-white/5'}`}>{label}</button>)}
          <a href="/admin/orders" className="rounded-lg px-4 py-3 text-sm text-white/65 hover:bg-white/5">Orders</a>
          <a href="/" target="_blank" rel="noreferrer" className="rounded-lg px-4 py-3 text-sm text-white/65 hover:bg-white/5">View Store ↗</a>
          <button onClick={logout} className="rounded-lg px-4 py-3 text-left text-sm text-white/65 hover:bg-white/5">Log out</button>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-5 sm:p-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs tracking-[.25em] text-teal-300">HERITAGE / ADMIN</p><h1 className="mt-2 text-2xl font-semibold">{section==='overview'?'Dashboard':section==='products'?'Products':section==='users'?'Registered Users':'Blocked Users'}</h1></div><span className="rounded-full border border-teal-300/20 px-3 py-1 text-xs text-teal-200">Administrator</span></div>
      {msg && <p className="mb-5 rounded-lg border border-teal-300/20 bg-teal-300/5 p-3 text-sm text-teal-100" role="status">{msg}</p>}
      {section === 'overview' && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Products',stats.products],['Registered users',stats.users],['Orders',stats.orders],['Pending orders',stats.pending],['Units in stock',stats.stock]].map(([label,value])=><div key={label} className="rounded-xl border border-white/10 bg-[#0b1717] p-5"><p className="text-xs text-white/45">{label}</p><p className="mt-3 text-3xl font-semibold">{value}</p></div>)}</div>
        <div className="mt-8 rounded-xl border border-white/10 bg-[#0b1717] p-5"><h2 className="font-medium">Quick actions</h2><div className="mt-4 flex flex-wrap gap-3"><button onClick={()=>setSection('products')} className="rounded-lg bg-teal-300 px-4 py-2 text-sm font-semibold text-black">Manage products</button><button onClick={()=>setSection('users')} className="rounded-lg border border-white/15 px-4 py-2 text-sm">View customers</button><a href="/admin/orders" className="rounded-lg border border-white/15 px-4 py-2 text-sm">Manage orders</a><a href="/" target="_blank" rel="noreferrer" className="rounded-lg border border-white/15 px-4 py-2 text-sm">View store ↗</a></div></div>
      </>}
      {(section === 'users' || section === 'blocked') && <div className="rounded-xl border border-white/10 bg-[#0b1717] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-medium">{section==='users'?'All registered customers':'Blocked customers'}</h2><input value={userSearch} onChange={e=>setUserSearch(e.target.value)} placeholder="Search name or email" className="rounded-lg border border-white/15 bg-black px-3 py-2 text-sm" /></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs text-white/40"><tr><th className="py-3">Customer</th><th>Email</th><th>Joined</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.filter(u=>(section==='blocked'?u.is_blocked:!u.is_blocked) && `${u.full_name||''} ${u.email||''}`.toLowerCase().includes(userSearch.toLowerCase())).map(u=><tr key={u.id} className="border-t border-white/10"><td className="py-3">{u.full_name||'Customer'}</td><td>{u.email}</td><td>{u.created_at?new Date(u.created_at).toLocaleDateString('en-NG'):'—'}</td><td><span className={u.is_blocked?'text-red-300':'text-teal-300'}>{u.is_blocked?'Blocked':'Active'}</span></td><td><button onClick={()=>toggleBlock(u.id,!!u.is_blocked)} className="underline">{u.is_blocked?'Unblock':'Block'}</button></td></tr>)}</tbody></table>{users.length===0&&<p className="py-6 text-sm text-white/45">No users returned. Apply the admin SQL migration if you have not already.</p>}</div></div>}
      {section === 'products' && <>
        {!ed && <div className="mb-4 flex justify-end"><button className="rounded-lg bg-teal-300 px-4 py-2 text-sm font-semibold text-black" onClick={() => { setEd(blankP()); setMsg(''); }}>Add product</button></div>}
        {!ed && <>
        <ul className="mt-4 divide-y divide-white/10">
          {list.length === 0 && <li className="py-3 text-sm text-white/50">No products yet. Choose Add product.</li>}
          {list.map(p => <li key={p.id} className="flex justify-between py-3 text-sm">
            <span>{p.name} <em className="text-white/50 not-italic">({p.release_status.replace('_', ' ')})</em></span>
            <span className="flex gap-4"><button className="underline" onClick={() => open(p.id)}>Edit</button>
              <button className="underline text-white/50" onClick={() => removeProduct(p.id, p.name)}>Delete</button></span></li>)}
        </ul>
        <label className={lbl + ' mt-8'} htmlFor="wa">WhatsApp number for orders (country code first, e.g. 2348012345678)</label>
        <div className="flex gap-2"><input id="wa" inputMode="numeric" className={inp} value={wa} onChange={e => setWa(e.target.value)} />
          <button className="border border-white/40 px-4 text-sm" onClick={saveWa}>Save</button></div>
      </>}
      {ed && <div className="mt-4">
        <label className={lbl} htmlFor="n">Name</label><input id="n" className={inp} value={ed.name} onChange={e => set('name', e.target.value)} />
        <label className={lbl} htmlFor="d">Description</label><textarea id="d" className={inp} rows={3} value={ed.description} onChange={e => set('description', e.target.value)} />
        <label className={lbl} htmlFor="c">Category</label>
        <select id="c" className={inp} value={ed.category} onChange={e => set('category', e.target.value)}>
          <option value="">None</option>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <label className={lbl} htmlFor="st">Release status</label>
        <select id="st" className={inp} value={ed.release_status} onChange={e => set('release_status', e.target.value)}>
          <option value="available">Available Now</option><option value="coming_soon">Coming Soon</option><option value="hidden">Hidden</option></select>
        <p className="text-xs text-white/40 mt-1">Out of Stock shows automatically when every size has stock 0.</p>
        {ed.release_status === 'coming_soon' && <>
          <label className={lbl} htmlFor="rd">Expected release date (optional)</label><input id="rd" type="date" className={inp} value={ed.release_date} onChange={e => set('release_date', e.target.value)} />
          <label className={lbl} htmlFor="rx">Release description</label><textarea id="rx" className={inp} rows={2} value={ed.release_description} onChange={e => set('release_description', e.target.value)} /></>}
        <label className={lbl} htmlFor="pr">Price (₦)</label><input id="pr" inputMode="numeric" className={inp} value={ed.price} onChange={e => set('price', e.target.value)} />
        <label className={lbl} htmlFor="m">3D model URL (.glb or .gltf, optional)</label><input id="m" className={inp} value={ed.model_url} onChange={e => set('model_url', e.target.value)} />
        <label className={lbl} htmlFor="dv">Default viewing angle</label>
        <select id="dv" className={inp} value={ed.default_view} onChange={e => set('default_view', e.target.value)}><option>front</option><option>back</option><option>side</option></select>
        <div className="flex gap-6 mt-3 text-sm">
          <label><input type="checkbox" checked={ed.is_featured} onChange={e => set('is_featured', e.target.checked)} /> Featured</label>
          <label><input type="checkbox" checked={ed.is_new_arrival} onChange={e => set('is_new_arrival', e.target.checked)} /> New arrival</label></div>

        <h2 className="font-display text-sm tracking-widest mt-8">Colours, sizes and stock</h2>
        {ed.variants.map((v, i) => <fieldset key={i} className="border border-white/15 p-3 mt-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div><label className={lbl}>Colour</label><input className={inp} value={v.color} onChange={e => setRow('variants', i, 'color', e.target.value)} /></div>
            <div><label className={lbl}>Size</label><input className={inp} value={v.size} onChange={e => setRow('variants', i, 'size', e.target.value)} /></div>
            <div><label className={lbl}>Stock (private)</label><input inputMode="numeric" className={inp} value={v.stock} onChange={e => setRow('variants', i, 'stock', e.target.value)} /></div>
            <div><label className={lbl}>SKU (optional)</label><input className={inp} value={v.sku} onChange={e => setRow('variants', i, 'sku', e.target.value)} /></div></div>
          <button className="text-xs underline mt-3" onClick={() => removeRow('variants', i)}>Remove this row</button>
        </fieldset>)}
        <button className="mt-3 text-sm underline" onClick={() => setEd({ ...ed, variants: [...ed.variants, blankV()] })}>Add a colour or size</button>

        <h2 className="font-display text-sm tracking-widest mt-8">Images</h2>
        {ed.images.map((im, i) => <fieldset key={i} className="border border-white/15 p-3 mt-3">
          <ProductImageProcessor key={`${ed.id ?? 'new'}-${i}-${im.id ?? 'draft'}`} value={im.image_url}
            onChange={url => setRow('images', i, 'image_url', url)} />
          <div className="grid grid-cols-3 gap-2">
            <div><label className={lbl}>Colour (blank = all)</label><input className={inp} value={im.color} onChange={e => setRow('images', i, 'color', e.target.value)} /></div>
            <div><label className={lbl}>Angle</label><select className={inp} value={im.angle} onChange={e => setRow('images', i, 'angle', e.target.value)}><option>front</option><option>back</option><option>side</option></select></div>
            <div><label className={lbl}>Order</label><input inputMode="numeric" className={inp} value={im.sort_order} onChange={e => setRow('images', i, 'sort_order', e.target.value)} /></div></div>
          <label className="text-sm mt-3 block"><input type="checkbox" checked={im.is_primary} onChange={e => setRow('images', i, 'is_primary', e.target.checked)} /> Main image</label>
          {im.image_url && <img src={im.image_url} alt="Preview" className="mt-2 h-24 object-contain bg-white/5" />}
          <button className="text-xs underline mt-3" onClick={() => removeRow('images', i)}>Remove this image</button>
        </fieldset>)}
        <button className="mt-3 text-sm underline" onClick={() => setEd({ ...ed, images: [...ed.images, blankI()] })}>Add an image</button>

        <div className="mt-8 flex gap-3"><button className="bg-white text-black px-5 py-2 text-sm" onClick={save}>Save product</button>
          <button className="border border-white/40 px-5 py-2 text-sm" onClick={() => setEd(null)}>Cancel</button></div>
      </div>}
      </>}
      </main>
    </div>);
}
