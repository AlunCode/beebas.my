# RLS coverage matrix (R-09…R-19)

**Work item:** R-19 · **Runner:** `supabase test db` (see [db-tests.md](./db-tests.md) for the
Docker/Podman RAM rule — start late, stop early)

Every user-data table has its own matrix file. The matrix (plan §11 R-19):

| Actor ↓ / Command → | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| Owner | allowed | allowed (own) | allowed (own) | allowed (own) |
| Other authenticated user (exact/guessed UUID) | 0 rows | denied | 0 rows | 0 rows |
| Linked partner | per D-14 (see below) | denied | denied | denied |
| Ex-partner (after unlink, same session) | 0 rows | denied | denied | denied |
| Planner (non-client data) | 0 rows | denied | denied | denied |
| Anon | 0 rows / denied | denied | denied | denied |

## Files

| Table | File | Partner SELECT (D-14 / owner decisions) |
|---|---|---|
| `users` | `rls_matrix_users.test.sql` | **none direct** — id+email only via `get_partner_profile()` (R-14/AP-11) |
| `debts` | `rls_matrix_debts.test.sql` | full row (original couple behaviour) |
| `payments` | `rls_matrix_payments.test.sql` | full row (owner decision 2026-12-04, R-16) |
| `milestones` | `rls_matrix_milestones.test.sql` | full row (owner decision 2026-12-04, R-16) |
| `clients` | `rls_matrix_clients.test.sql` | none (planner-owned data) |
| `couple_invites` | `rls_matrix_couple_invites.test.sql` | none (inviter-only SELECT; writes via RPCs) |
| `sharing_audit_events` | `rls_matrix_sharing_audit.test.sql` | actor **or** subject — and it **survives unlink by design** (see below) |
| `billing_events` | `rls_matrix_billing_events.test.sql` | n/a (service-role only, no `user_id`) |
| `rate_limits` | `rls_matrix_rate_limits.test.sql` | n/a (service-role only, no `user_id`) |
| `digest_sends` | `rls_matrix_digest_sends.test.sql` | n/a (cron writes via service role; **default deny** for every client actor — R-30) |

Extra plan cases covered: INSERT with someone else's `user_id`
(debts/payments/milestones/clients), UPDATE changing `user_id` /
`planner_id` (debts, clients), guessed-UUID reads, and **partner access
ending immediately after `unlink_couple()` in the same session**
(users/debts/payments/milestones/couple_invites).

## Deliberate deviations from the generic matrix

1. **`sharing_audit_events` — subject read survives unlink.** The RLS rule
   is `actor_id = auth.uid() OR subject_id = auth.uid()`. An audit row about
   a dissolved partnership stays visible to both parties it concerns
   (`X1` in the matrix file; the actor side is R-16 test T6). Everything
   else (writes, third parties) is default-deny.
2. **`users` partner reads** are 0 rows at the table level by design — the
   partner sees id+email through the `get_partner_profile()` RPC only
   (R-14; tested in `rls_partner_profile.test.sql`).

## Complementary (non-matrix) files

`smoke_rls.test.sql` (cross-user debts smoke), `rls_planner.test.sql`
(R-13 planner policies), `rls_partner_profile.test.sql` (R-14 RPC),
`couple_entitlement.test.sql` (R-10), `couple_invites.test.sql` (R-15),
`sharing_audit.test.sql` (R-16), `billing_events.test.sql` / `rate_limits.test.sql`
(schema + RPC depth), `debt_limit.test.sql` (R-09 trigger).

**R-28 extension:** `debts.archived_at` keeps the same predicates — the
owner sees own archived rows, other users still see 0, the partner follows
D-14. Covered by `debt_archive.test.sql` T9–T11 (plan R-28: "RLS matrix
extended to the new column").

## PR checklist

A new user-data table without a matrix file above fails the PR template
checklist step (plan R-19 acceptance; enforced together with R-37).