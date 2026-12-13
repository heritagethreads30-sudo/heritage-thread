-- HERITAGE THREAD — run this whole file once in Supabase > SQL Editor.
create type release_status as enum ('available','coming_soon','out_of_stock','hidden');

create table admins (user_id uuid primary key references auth.users on delete cascade);

create table products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text,
  release_status release_status not null default 'hidden',
  release_date date,
  release_description text,
  price_ngn numeric check (price_ngn is null or price_ngn >= 0),   -- admin fills in
  model_url text,                                                  -- optional .glb / .gltf URL
  default_view text not null default 'front' check (default_view in ('front','back','side')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products on delete cascade,
  colour text not null,
  colour_hex text,
  stock int check (stock is null or stock >= 0),                   -- private; admin fills in
  image_front text, image_back text, image_side text,
  sort int not null default 0
);

create table settings (key text primary key, value text);
insert into settings values ('whatsapp_number','');                 -- admin fills in, digits only e.g. 2348012345678

create table orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  customer_name text not null, phone text not null, address text not null,
  total numeric not null default 0,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  variant_id uuid references variants on delete set null,
  product_name text not null, colour text not null,
  qty int not null check (qty > 0), unit_price numeric not null
);

create function is_admin() returns boolean language sql security definer stable set search_path = public
as $$ select exists (select 1 from admins where user_id = auth.uid()) $$;

alter table admins enable row level security;
alter table products enable row level security;
alter table variants enable row level security;
alter table settings enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

-- Base tables: admin only. Shoppers never read them (so stock stays private).
revoke all on products, variants, admins from anon;
create policy "admin products" on products for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin variants" on variants for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin self"     on admins   for select to authenticated using (user_id = auth.uid());
create policy "read settings"  on settings for select using (true);
create policy "admin settings" on settings for all to authenticated using (is_admin()) with check (is_admin());
create policy "own orders"     on orders   for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "admin orders"   on orders   for update to authenticated using (is_admin());
create policy "own items"      on order_items for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or is_admin())));

-- What shoppers see. Status and stock are separate: stock is only ever exposed as in_stock,
-- and only for 'available' products. Coming-soon products expose no price and no stock signal.
create view public_products as
select id, slug, name, description, release_status,
  case when release_status = 'coming_soon' then release_date end as release_date,
  case when release_status = 'coming_soon' then release_description end as release_description,
  case when release_status in ('available','out_of_stock') then price_ngn end as price_ngn,
  model_url, default_view, sort
from products where release_status <> 'hidden';

create view public_variants as
select v.id, v.product_id, v.colour, v.colour_hex, v.image_front, v.image_back, v.image_side, v.sort,
  (p.release_status = 'available' and coalesce(v.stock,0) > 0) as in_stock
from variants v join products p on p.id = v.product_id
where p.release_status <> 'hidden';
grant select on public_products, public_variants to anon, authenticated;

-- Checkout. Server-side rule: only 'available' products can be bought, whatever the stock is.
create function place_order(p_items jsonb, p_name text, p_phone text, p_address text)
returns uuid language plpgsql security definer set search_path = public as $$
declare it jsonb; rec record; qty int; oid uuid; v_total numeric := 0;
begin
  if auth.uid() is null then raise exception 'Please log in to order.'; end if;
  insert into orders (user_id, customer_name, phone, address) values (auth.uid(), p_name, p_phone, p_address) returning id into oid;
  for it in select * from jsonb_array_elements(p_items) loop
    qty := (it->>'qty')::int;
    select vv.id, vv.colour, vv.stock, p.name, p.price_ngn, p.release_status into rec
      from variants vv join products p on p.id = vv.product_id
      where vv.id = (it->>'variant_id')::uuid for update of vv;
    if not found or rec.release_status <> 'available' then raise exception 'An item is not available to buy.'; end if;
    if rec.price_ngn is null then raise exception 'An item has no price yet.'; end if;
    if qty < 1 or coalesce(rec.stock,0) < qty then raise exception '% (%) is out of stock.', rec.name, rec.colour; end if;
    update variants set stock = stock - qty where id = rec.id;
    insert into order_items (order_id, variant_id, product_name, colour, qty, unit_price) values (oid, rec.id, rec.name, rec.colour, qty, rec.price_ngn);
    v_total := v_total + rec.price_ngn * qty;
  end loop;
  update orders set total = v_total where id = oid;
  return oid;
end $$;
grant execute on function place_order(jsonb,text,text,text) to authenticated;

-- Starter catalogue: hidden, no price, no stock. Publish each from the admin dashboard.
insert into products (slug, name, sort) values
 ('heritage-graphic-beanie','Heritage Graphic Beanie',1),
 ('heritage-vintage-graphic-tee','Heritage Vintage Graphic Tee',2),
 ('heritage-graphic-socks','Heritage Graphic Socks',3),
 ('heritage-08-polo','Heritage 08 Polo',4),
 ('motion-is-all-i-speak-tee','Motion Is All I Speak Tee',5),
 ('heritage-graphic-long-sleeve','Heritage Graphic Long Sleeve',6);
insert into variants (product_id, colour, colour_hex, sort)
select id, c.n, c.h, c.s from products, (values ('Black','#111111',1),('Green','#3a4636',2),('Red','#c1272d',3)) c(n,h,s) where slug='heritage-08-polo';
insert into variants (product_id, colour, colour_hex, sort)
select id, c.n, c.h, c.s from products, (values ('Pink','#f2b8c6',1),('Black','#111111',2),('White','#f5f5f5',3)) c(n,h,s) where slug='motion-is-all-i-speak-tee';

-- After you sign up on the site, make yourself admin (replace the email):
-- insert into admins select id from auth.users where email = 'you@example.com';
