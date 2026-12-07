# Marketing claims log (R-32 / AP-23)

**Rule (Blueprint §15.2–§15.3):** no fabricated reviews, testimonials,
statistics or market claims. Every claim that appears in `app/` must be a
verifiable product fact, or be listed here with a **dated authoritative
source**. Banned phrases live in `banned-claims.txt` and are enforced
advisoryly by `npm run check:claims`.

**Decision AP-23 (2026-12-05):** honest rewording without invented numbers
(owner, verbatim: "Ubah suai kepada bentuk jujur tanpa angka").

## Removed / reworded

| Claim (was) | Where | Action | Source |
|---|---|---|---|
| "Malaysia's #1 debt snowball and avalanche tracker" | `app/layout.tsx` metadata, OG, Twitter; `app/page.tsx` JSON-LD | Reworded: "Debt snowball and avalanche tracker **for Malaysia**" | none — removed (AP-23) |
| "🐝 Malaysia's #1 Debt Tracker" (hero badge) | `app/page.tsx` | Reworded: "Built for Malaysian debts" | none — removed |
| "200+ Malaysians tracking debt" (stats) | `app/page.tsx` STATS | Replaced with verifiable product fact ("2 strategies") | none — removed |
| "Join 200+ Malaysians already tracking their debt" | `app/page.tsx` hero | Reworded: "A growing community of Malaysians getting debt-free" (owner's example wording) | n/a — no number |
| "RM 847 avg monthly interest saved" | `app/page.tsx` STATS | Replaced with product fact ("RM only") | none — removed |
| "14 mo faster debt-free on average" | `app/page.tsx` STATS | Replaced with product fact ("Free to start") | none — removed |
| Testimonials (Azri M. / Priya S. / Hafizuddin R. + "Real stories from real users") | `app/page.tsx` | **Section removed** — placeholder quotes with no real users (Blueprint: testimonials only after 10+ real success stories, BLUEPRINT.md "Future work") | none — removed |

## Retained (verifiable, no source needed)

| Claim | Why it's safe |
|---|---|
| "3 min to see your payoff plan" | Product UX claim (Blueprint positioning "3-minute setup"); anyone can verify |
| "2 strategies (snowball & avalanche)", "RM only / Malaysian debt types" | Direct product facts |
| "Free — no credit card required" | Pricing fact (app/pricing) |
| Blog household-debt statistics (e.g. interest tables) | Educational maths computed from stated assumptions in the article itself, not product claims |
| "thousands of Malaysians fighting the same battle" (about page) | Societal narrative, not a product/market claim (AKPK/CCR household-debt reality) — kept; revisit if a specific number is ever added |

## Structured data

JSON-LD (`WebApplication`, `FAQPage`, blog `Article`/`BreadcrumbList`)
contains **no** `aggregateRating` / `Review` markup (grep-verified
2026-12-05) — nothing fabricated for rich results.