-- R-13 (H7 / AP-10): planner RLS — per-command policies with WITH CHECK.
--
-- V-09 (owner-confirmed 2026-12-04): 0 rows with client_id IS NOT NULL and
-- 0 rows in clients → the plan's stop condition does NOT trigger; this
-- migration changes POLICIES ONLY — no data is touched.
--
-- AP-10: tighten (not disable). Original bodies live in
-- 001_initial_schema.sql and 20260407_planner_mode.sql (never edited);
-- the couple SELECT policy on debts (20260425010000) is untouched (R-16).
--
-- Final policy list for `debts` (acceptance criterion):
--   1. "debts: own rows"                        FOR ALL  USING    user_id = auth.uid()
--                                                             WITH CHECK user_id = auth.uid() AND client_id IS NULL
--   2. "Users and partners can view debts"      SELECT   (couple, unchanged)
--   3. "Users can insert own debts"             INSERT   WITH CHECK user_id = auth.uid() AND client_id IS NULL
--   4. "Users can update own debts"             UPDATE   USING    user_id = auth.uid()
--                                                             WITH CHECK user_id = auth.uid() AND client_id IS NULL
--   5. "Users can delete own debts"             DELETE   USING    user_id = auth.uid() (unchanged)
--   6. "debts: planner select own client rows"  SELECT   USING    user owns row AND client belongs to auth.uid()
--   7. "debts: planner insert own client rows"  INSERT   WITH CHECK same predicate
--   8. "debts: planner update own client rows"  UPDATE   USING + WITH CHECK same predicate
--   9. "debts: planner delete own client rows"  DELETE   USING    same predicate
-- Dropped: "debts: planner access through client" (FOR ALL, no WITH CHECK —
-- the H7a/H7b injection paths).
--
-- Rollback (only if the owner requests): recreate the dropped/replaced
-- policies from 001_initial_schema.sql L118-119 and
-- 20260407_planner_mode.sql L74-101 (originals quoted in the PR description).

-- ── debts ────────────────────────────────────────────────────────────────

drop policy if exists "debts: planner access through client" on public.debts;
drop policy if exists "debts: own rows" on public.debts;
drop policy if exists "Users can insert own debts" on public.debts;
drop policy if exists "Users can update own debts" on public.debts;

create policy "debts: own rows" on public.debts
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and client_id is null);

create policy "Users can insert own debts" on public.debts
  for insert with check (user_id = auth.uid() and client_id is null);

create policy "Users can update own debts" on public.debts
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and client_id is null);

create policy "debts: planner select own client rows" on public.debts
  for select using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "debts: planner insert own client rows" on public.debts
  for insert with check (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "debts: planner update own client rows" on public.debts
  for update using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "debts: planner delete own client rows" on public.debts
  for delete using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

-- ── milestones (same pattern) ────────────────────────────────────────────

drop policy if exists "milestones: planner access through client" on public.milestones;
drop policy if exists "milestones: own rows" on public.milestones;

create policy "milestones: own rows" on public.milestones
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and client_id is null);

create policy "milestones: planner select own client rows" on public.milestones
  for select using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "milestones: planner insert own client rows" on public.milestones
  for insert with check (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "milestones: planner update own client rows" on public.milestones
  for update using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "milestones: planner delete own client rows" on public.milestones
  for delete using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

-- ── payments (same pattern) ──────────────────────────────────────────────

drop policy if exists "payments: planner access through client" on public.payments;
drop policy if exists "payments: own rows" on public.payments;

create policy "payments: own rows" on public.payments
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and client_id is null);

create policy "payments: planner select own client rows" on public.payments
  for select using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "payments: planner insert own client rows" on public.payments
  for insert with check (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "payments: planner update own client rows" on public.payments
  for update using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

create policy "payments: planner delete own client rows" on public.payments
  for delete using (
    user_id = auth.uid()
    and client_id is not null
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.planner_id = auth.uid()
    )
  );

-- ── clients (already per-command; make the UPDATE check explicit) ────────

drop policy if exists "clients: planner can update own clients" on public.clients;

create policy "clients: planner can update own clients" on public.clients
  for update using (auth.uid() = planner_id)
  with check (auth.uid() = planner_id);