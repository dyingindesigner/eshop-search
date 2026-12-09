# EE and Lightee product search v4

Release 4.0.1 for EE and Lightee. GitHub Actions builds fresh per-shop indexes and publishes the public assets to GitHub Pages. Shop-specific header tags are managed separately in Shoptet; this repository does not enable or disable them. Existing Actions secrets and visible-only source feeds are unchanged.

While custom search is active, native Shoptet suggestion popups are suppressed throughout typing, focus changes and Escape, including late responses rendered outside the form. Capture-phase input and keyboard handlers prevent competing native suggestion requests without cancelling ordinary typing or native form submission. Feed or stylesheet failure restores native suggestions and the original accessibility attributes. Destroying the enhancement restores the original behavior; xsearch=0 bypasses it completely.

The original Shoptet search input, form action/method, hidden fields and standard /vyhladavanie/?string= route are preserved. Suggestions appear below the existing input; there is no modal, focus trap or page scroll lock. Results progressively enhance only #products-found, retaining the native page heading, shop navigation, category sidebar and footer. Native results remain available on feed failure; xsearch=0 bypasses the loader completely.

Brand vocabulary is learned from each shop index. A bounded two-letter recovery handles rayvc -> rayovac, with one-letter recovery for short brands. Ambiguous corrections are not silently applied. Exact SKU/EAN and numeric technical requirements stay protected. Corrected brand queries pass through size/price/stock interpretation before matching.

Filters, sort and result count are URL-persisted when active. Relevant parameter filters are chosen from the dominant result type; selected facets remain visible. Rendering is capped at 500 products per broad query with an explicit request to refine filters. Search counts cover the full match set. Prices are public VAT-inclusive snapshots; product detail and checkout remain authoritative. There are no product writes, XML imports, analytics or AI chat.

Local checks: node --test tests/*.test.cjs; python3 tests/search-index.test.py. The workflow retains per-shop allowlisted indexes, private feed URL secrets, scheduled refreshes, every exact SKU/unique EAN validation and a 24-hour freshness limit. No raw HTML fixtures, XML source or private feed URL belongs in this repository.

After review and successful deployment, replace the single commented tag per shop with the matching v4 tag below; never load two versions together. Keep comments while testing locally.

EE:
```html
<script defer src="https://dyingindesigner.github.io/eshop-search/assets/expanded-search.js?v=4.0.1" data-shop="ee" data-index-origin="https://dyingindesigner.github.io" data-feed="https://dyingindesigner.github.io/eshop-search/search-data/ee.json.gz"></script>
```

Lightee:
```html
<script defer src="https://dyingindesigner.github.io/eshop-search/assets/expanded-search.js?v=4.0.1" data-shop="lightee" data-index-origin="https://dyingindesigner.github.io" data-feed="https://dyingindesigner.github.io/eshop-search/search-data/lightee.json.gz"></script>
```
