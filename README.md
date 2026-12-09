# EE and Lightee search 4.1.0

The same fuzzy matching runs in the suggestion dropdown and after Enter on /vyhladavanie/. Product cards retain the original Shoptet HTML and each shop theme. Native search forms and direct product links are preserved. Native suggestion popups are suppressed while the enhancement works, with original behavior restored on feed/CSS failure or destroy. xsearch=0 bypasses the enhancement. data-results="native" keeps the dropdown but disables result enhancement when explicitly needed.

The public index selects and ranks results. Existing native cards are reused; missing cards are read from this same shop by exact SKU, with a maximum of three parallel requests. Cards are scoped to this page and session, never cached in public indexes or persistent storage. Current native prices, cart IDs, availability and minimum quantities remain intact. Inline scripts and unsafe attributes are removed. A failed or mismatched card lookup leaves the original server results available.

Sorting and 24-product pagination use the matching index. Navigation is URL-persisted; broad queries expose at most the first 500 matched products with a request to refine the query. Existing navigation, sidebar and footer are retained. The renderer reinitializes native card behavior and signals ShoptetDOMPageContentLoaded after insertion.

GitHub Actions retains the existing private URL secrets, sanitized per-shop indexes, two-hour refresh schedule and all-code/unique-EAN checks. Source feeds and private data are not published. Shop header configuration is managed separately. Replace the existing single script tag version with ?v=4.1.0 to bypass older loader caches; do not install a second copy.

Tests: node --test tests/*.test.cjs; python3 tests/search-index.test.py.
