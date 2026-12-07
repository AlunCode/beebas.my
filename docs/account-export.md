# Account data export (R-26)

`GET /api/account/export` — authenticated JSON download of **your own**
data (Blueprint §20.12). Available to **all users** (AP-20, not Pro-gated);
the Pro CSV/print features are separate. Rate-limited to **3 downloads per
day** per user (R-17 `export` rule, fail-closed).

Headers: `Content-Disposition: attachment; filename="beebas-export-YYYYMMDD.json"`,
`Cache-Control: no-store`. The export contents are never logged.

## Schema (`exportVersion: 1`)

The document is produced by an explicit key allow-list
(`EXPORT_ALLOWED_KEYS` in `lib/export/account-export.ts`) — raw row ids,
`stripe_customer_id`, invite codes/tokens and internal flags are structurally
absent. Bump `exportVersion` on any change to this table.

| Section | Fields |
|---|---|
| top level | `exportVersion`, `exportedAt` (ISO timestamp) |
| `profile` | `email`, `createdAt`, `subscriptionStatus` |
| `couple` | `linked`, `partnerEmail` (only what the couple UI already shows — **never the partner's debts**) |
| `preferences` | `digestOptedOut` |
| `debts[]` | `name`, `balance`, `originalBalance`, `interestRate`, `minimumPayment`, `debtType`, `customCategory`, `archivedAt` (null = active; set when marked paid — R-28), `createdAt`, `updatedAt` |
| `payments[]` | `debtName` (resolved from your own debts — no ids), `amount`, `paymentDate`, `notes`, `createdAt` |
| `milestones[]` | `type`, `achievedAt` |

## Guarantees

- Identity is derived from the session only — no `user_id` parameter exists.
- Every query is scoped `user_id = caller`, so a linked partner's debts are
  never even fetched (asserted in `lib/export/__tests__/account-export.test.ts`).
- `payments` are included when populated (D-05: the app does not write them
  today; the table is exported for completeness).