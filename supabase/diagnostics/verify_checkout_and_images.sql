-- HERITAGE THREAD: read-only post-setup checks.
-- This file only reads schema and configuration. It does not modify anything.

-- 1. Show the place_order function and its exact named arguments, if installed.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) as identity_arguments,
  pg_catalog.pg_get_function_arguments(p.oid) as named_arguments,
  pg_catalog.pg_get_function_result(p.oid) as return_type,
  has_function_privilege(
    'authenticated',
    p.oid,
    'EXECUTE'
  ) as authenticated_can_execute
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'place_order'
order by p.oid;

-- 2. Confirm the idempotency column exists on orders.
select
  table_name,
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'orders'
  and column_name = 'idempotency_key';

-- 3. Check whether the product image bucket exists and is public.
select
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
from storage.buckets
where id = 'product-images';

-- 4. Show the product-image Storage policies.
select
  policyname,
  cmd,
  roles,
  qual,
  with_check
from pg_catalog.pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'Heritage Thread admins %'
order by policyname;

-- 5. Confirm the admin order-status update policy exists.
select
  policyname,
  cmd,
  roles,
  qual,
  with_check
from pg_catalog.pg_policies
where schemaname = 'public'
  and tablename = 'orders'
  and policyname = 'Admins update orders';
