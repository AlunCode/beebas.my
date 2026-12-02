# Decision records

Owner decisions for BeeBas live here. Two ID series are used:

| Series | Source | Meaning |
|---|---|---|
| `D-01` … `D-14` | `BEEBAS_BLUEPRINT_V2.md` §18 (Open decisions register) | Product decisions that gate features |
| `AP-01` … `AP-28` | `BEEBAS_REMEDIATION_PLAN_V1.md` §5 (Owner approval register) | Execution approvals for remediation work items |

## Rules

- **The executor never fills in a decision.** Each file starts as `Status: OPEN — awaiting owner`. The owner records the answer (option chosen, reason, date).
- Work items that list an `AP-xx` or `D-xx` must not start until the related file shows `Status: DECIDED`.
- After a decision that changes the product, update the affected `BEEBAS_BLUEPRINT_V2.md` sections (Blueprint §23) in the same PR.
- Use `_template.md` for new records.

## Index

| ID | Question | Status |
|---|---|---|
| D-01 | Is the 14-day no-card Pro trial still required? | DECIDED — 1. Keep the trial |
| D-02 | Is the Planner client limit 20 or 50? | DECIDED — 1. 20 clients |
| D-03 | Should users be allowed to edit existing debts after Pro cancellation? | DECIDED — 2. Block edit, allow view/delete |
| D-04 | Should ads appear inside authenticated Free dashboard? | DECIDED — 2. Keep ads in Free dashboard (with placement conditions) |
| D-05 | Does a payment entry automatically change the current debt balance, or is balance updated separately? | DECIDED — 1. Manual balance model |
| D-06 | Which Malaysian debt calculation methods will be accurately supported at launch? | DECIDED — 1. Generic approximation only |
| D-07 | What is the exact rule when the user's monthly budget is below total minimum payments? | DECIDED — 1. (a) Pay minimums in full + warning |
| D-08 | Is Couple Mode part of the current paid product or a later phase? | DECIDED — 1. Current paid product |
| D-09 | Is Lifetime RM80 / first 100 customers still an active offer? | DECIDED — 3. Ended (existing lifetime users keep access) |
| D-10 | Which Pro features are actually implemented and remain in the paid plan? | DECIDED — 1. Confirm list; remove unimplemented from marketing |
| D-11 | Is Planner in the current product or only a planned module? | DECIDED — 1. Planned module only |
| D-12 | Which export formats are implemented and supported? | DECIDED — 2. Add XLSX or server PDF (separate feature ticket) |
| D-13 | Is the public calculator available without registration? | DECIDED — 1. Keep limited widget |
| D-14 | What exact sharing permissions are required in Couple Mode? | DECIDED — 2. Granular permissions (design task before implementation) |

AP-xx files are created when the remediation plan reaches the item that needs them (or now, if the owner prefers to batch decisions — see `_template.md`).
