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
| D-01 | Is the 14-day no-card Pro trial still required? | OPEN |
| D-02 | Is the Planner client limit 20 or 50? | OPEN |
| D-03 | Should users be allowed to edit existing debts after Pro cancellation? | OPEN |
| D-04 | Should ads appear inside authenticated Free dashboards? | OPEN |
| D-05 | Does a payment entry automatically change the current debt balance, or is balance updated separately? | OPEN |
| D-06 | Which Malaysian debt calculation methods will be accurately supported at launch? | OPEN |
| D-07 | What is the exact rule when the user's monthly budget is below total minimum payments? | OPEN |
| D-08 | Is Couple Mode part of the current paid product or a later phase? | OPEN |
| D-09 | Is Lifetime RM80 / first 100 customers still an active offer? | OPEN |
| D-10 | Which Pro features are actually implemented and remain in the paid plan? | OPEN |
| D-11 | Is Planner in the current product or only a planned module? | OPEN |
| D-12 | Which export formats are implemented and supported? | OPEN |
| D-13 | Is the public calculator available without registration? | OPEN |
| D-14 | What exact sharing permissions are required in Couple Mode? | OPEN |

AP-xx files are created when the remediation plan reaches the item that needs them (or now, if the owner prefers to batch decisions — see `_template.md`).
