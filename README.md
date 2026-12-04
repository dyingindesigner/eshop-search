# eshop-search

Public product search for Elektroenergy and Lightee, version 3.0.2. GitHub Actions builds isolated, allowlisted public indexes from the two private visible-only marketing URLs. No raw export, internal notes, credentials or customer data belongs in this repository.

## Installation

Keep the existing two Actions secrets and GitHub Pages configuration. After a successful build/deploy, replace the existing search tag in each shop header with its single shop-specific tag below. Do not add a second initialization tag. CSS and dependencies load automatically.

EE:
```html
<script defer src="https://dyingindesigner.github.io/eshop-search/assets/expanded-search.js?v=3.0.2" data-shop="ee" data-index-origin="https://dyingindesigner.github.io" data-feed="https://dyingindesigner.github.io/eshop-search/search-data/ee.json.gz"></script>
```

Lightee:
```html
<script defer src="https://dyingindesigner.github.io/eshop-search/assets/expanded-search.js?v=3.0.2" data-shop="lightee" data-index-origin="https://dyingindesigner.github.io" data-feed="https://dyingindesigner.github.io/eshop-search/search-data/lightee.json.gz"></script>
```

## Behaviour

- Literal SKU wins before punctuation-normalized aliases; code/EAN digits are never corrected.
- Recognizes Slovak product types, corner-connector synonyms, E 27 / GU 10 / IP 44, units, price ceilings/floors, own-stock intent, battery size and timer exclusions.
- Technical constraints stay mandatory. Unknown or conflicting facts are not guessed; alternatives require an explicit customer action.
- Multi-select contextual facets, category ancestors, removable chips, price sorting and URL-persisted full results inside the native shop layout.
- Public prices including VAT, own-stock distinction and actual feed minimum order; no inferred pack size or order increment.
- Lazy dependencies, a Web Worker, gzip/JSON fallback, a shop-separated 15-minute cache, damaged-cache retry and native search fallback.
- Complete result counts announced through a polite status region; initial ArrowUp selects the final option.
- No behavioural analytics, AI chat, external search service, customer-specific pricing or product writes.

Full results use the shop's existing /vyhladavanie/ route with xsearch=1. The xs parameter stores filters/sort/page size. Native search remains available through the fallback link. Results and displayed stock/prices are periodic snapshots; the detail and checkout remain authoritative.

## Checks and monitoring

Every deployment runs Node/Python regression tests, then checks every public SKU and unique EAN on both new indexes. A failed build never publishes an incomplete pair. If a shop feed download fails, a still-valid previous public index can be reused for at most 24 hours, with its original timestamp and a visible refresh warning; no private data or access restrictions are bypassed. The Pages home shows generation times and validation totals; Actions summaries also report missing fields. Scheduled runs are every two hours, subject to GitHub queueing and the public-repository inactivity policy. Check Actions if the status page is stale; no separate alert subscription was created.

Missing catalogue specifications require manufacturer-backed source data. This release adds interpretation and conflict detection, not a bulk manufacturer certification of existing copy. Source facts, prices and categories are never copied between shops automatically.

Local checks: node --test tests/*.test.cjs; python3 tests/search-index.test.py. Build: python3 tools/build-search-index.py --output-dir site/search-data. Validate: node tools/validate-search.cjs site/search-data site/search-data/validation.json.
