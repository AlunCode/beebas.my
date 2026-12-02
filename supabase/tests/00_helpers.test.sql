-- Test helpers for pgTAP / supabase test db (R-04).
-- This file is itself a trivial TAP test so pg_prove accepts it;
-- its real job is to create reusable helper functions.
-- Provides user seeding and JWT/role simulation for RLS assertions.

select plan(1);

create schema if not exists tests;

-- Create an auth user; the on_auth_user_created trigger seeds public.users.
create or replace function tests.create_user(p_email text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, email_confirmed_at, created_at, updated_at)
  values (v_id, lower(p_email), now(), now(), now());
  return v_id;
end;
$$;

-- Impersonate an authenticated user for the rest of the transaction.
create or replace function tests.authenticate_as(p_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated')::text,
    true
  );
  set local role authenticated;
end;
$$;

-- Act as the anonymous role.
create or replace function tests.authenticate_as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  set local role anon;
end;
$$;

-- Drop back to superuser / clear JWT claims (call between actors).
create or replace function tests.clear_auth()
returns void
language plpgsql
as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- Insert a minimal debt owned by p_user_id (SECURITY DEFINER — bypasses RLS
-- so tests can seed regardless of current role). Returns debt id.
create or replace function tests.insert_debt(
  p_user_id uuid,
  p_name text default 'Test Debt',
  p_balance numeric default 1000,
  p_rate numeric default 10,
  p_min numeric default 50
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into public.debts (id, user_id, name, balance, interest_rate, minimum_payment, original_balance)
  values (v_id, p_user_id, p_name, p_balance, p_rate, p_min, p_balance)
  on conflict (id) do nothing;
  return v_id;
end;
$$;

select ok(true, 'helpers loaded');

-- Roles used by RLS tests need to call these helpers.
grant usage on schema tests to authenticated, anon, service_role;
grant execute on all functions in schema tests to authenticated, anon, service_role;

select * from finish();
