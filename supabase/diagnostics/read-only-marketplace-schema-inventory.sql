-- FIT DISTRICT: read-only schema inventory for application completion.
-- Run in Supabase SQL Editor. These statements inspect PostgreSQL metadata only.
-- They do not read customer rows or modify schema, data, policies, or settings.

-- 1. Columns, types, nullability and defaults for marketplace workflows.
select
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name = any (array[
    'seller_applications',
    'seller_stores',
    'seller_members',
    'seller_orders',
    'seller_order_items',
    'products',
    'product_variants',
    'inventory',
    'inventory_movements',
    'orders',
    'order_items',
    'payments',
    'payment_events',
    'refunds',
    'platform_admins',
    'admin_audit_logs'
  ])
order by c.table_name, c.ordinal_position;

-- 2. Primary keys, foreign keys, unique constraints and CHECK constraints.
select
  t.relname as table_name,
  con.conname as constraint_name,
  case con.contype
    when 'p' then 'PRIMARY KEY'
    when 'f' then 'FOREIGN KEY'
    when 'u' then 'UNIQUE'
    when 'c' then 'CHECK'
    when 'x' then 'EXCLUSION'
    else con.contype::text
  end as constraint_type,
  pg_get_constraintdef(con.oid, true) as definition,
  con.convalidated as is_validated
from pg_constraint con
join pg_class t on t.oid = con.conrelid
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relname = any (array[
    'seller_applications','seller_stores','seller_members',
    'seller_orders','seller_order_items','orders','order_items',
    'payments','refunds','inventory','inventory_movements'
  ])
order by t.relname, constraint_type, con.conname;

-- 3. RLS state and policies for the same workflow tables.
select
  t.relname as table_name,
  t.relrowsecurity as rls_enabled,
  t.relforcerowsecurity as rls_forced
from pg_class t
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relkind = 'r'
  and t.relname = any (array[
    'seller_applications','seller_stores','seller_members',
    'seller_orders','seller_order_items','orders','order_items',
    'payments','refunds','inventory','inventory_movements'
  ])
order by t.relname;

select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename = any (array[
    'seller_applications','seller_stores','seller_members',
    'seller_orders','seller_order_items','orders','order_items',
    'payments','refunds','inventory','inventory_movements'
  ])
order by tablename, policyname;

-- 4. Triggers on workflow tables (including trigger function names).
select
  event_object_table as table_name,
  trigger_name,
  event_manipulation,
  action_timing,
  action_orientation,
  action_statement
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table = any (array[
    'seller_applications','seller_stores','seller_members',
    'seller_orders','seller_order_items','orders','order_items',
    'payments','refunds','inventory','inventory_movements'
  ])
order by event_object_table, trigger_name, event_manipulation;

-- 5. Relevant existing public functions and their exact definitions.
-- This identifies callable routines and transition rules without executing them.
select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as result_type,
  p.prosecdef as security_definer,
  p.provolatile as volatility,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (
    p.proname ilike '%seller%'
    or p.proname ilike '%settle%'
    or p.proname ilike '%payout%'
    or p.proname ilike '%order%'
    or p.proname ilike '%refund%'
    or p.proname ilike '%inventory%'
  )
order by p.proname, arguments;
