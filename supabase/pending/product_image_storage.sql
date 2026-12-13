-- HERITAGE THREAD: public product-image storage setup.
-- Review and run once in Supabase SQL Editor.
-- This dedicated bucket is intended only for public storefront product images.
-- If it already exists as PRIVATE, this script stops rather than making any
-- existing files public without your review.

begin;
set local lock_timeout = '5s';

do $$
begin
  if exists (
    select 1
    from storage.buckets b
    where b.id = 'product-images'
      and b.public is false
  ) then
    raise exception 'The product-images bucket already exists as PRIVATE. Review its contents first, then make it public manually only if it contains public product images.';
  end if;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select
  'product-images',
  'product-images',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/avif']::text[]
where not exists (
  select 1 from storage.buckets where id = 'product-images'
);

-- Public bucket downloads do not need a SELECT policy. These policies allow
-- only signed-in Heritage Thread administrators to add, update or delete files.
drop policy if exists "Heritage Thread admins upload product images" on storage.objects;
create policy "Heritage Thread admins upload product images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'product-images'
  and (select public.is_admin())
);

drop policy if exists "Heritage Thread admins update product images" on storage.objects;
create policy "Heritage Thread admins update product images"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'product-images'
  and (select public.is_admin())
)
with check (
  bucket_id = 'product-images'
  and (select public.is_admin())
);

drop policy if exists "Heritage Thread admins delete product images" on storage.objects;
create policy "Heritage Thread admins delete product images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'product-images'
  and (select public.is_admin())
);

commit;
