# EE and Lightee search suggestions 4.0.2

Only the suggestion dropdown is enhanced. Enter without a selected suggestion, the native search button and All results submit the original Shoptet form with its method, action and hidden fields intact. Full result pages, sorting, filters, pagination and native product cards are untouched. No custom result panel is mounted and no xs filter state is added.

The dropdown retains fuzzy brand recovery (rayvc -> Rayovac), protected exact codes and technical numbers, keyboard navigation and direct product links. Explicitly selecting a correction updates the input; ordinary submission sends the text the visitor entered. Full-page matching is performed by Shoptet, so fuzzy dropdown matching does not change the native backend. Dropdown facets tied to the removed custom result page are not offered.

While the enhancement is working, native Shoptet suggestion popups stay suppressed across typing, Escape and late responses outside the form. Feed or CSS failure restores the original native suggestions and ARIA; destroy restores the original input behavior. xsearch=0 bypasses the enhancement.

GitHub Actions runs correctness and privacy checks, builds separate sanitized indexes from the existing repository secrets, verifies every code and unique EAN, then publishes to GitHub Pages. Source XML and secret feed URLs are never public. The existing two-hour refresh schedule is retained.

Use one matching tag per shop. Replace the existing version; do not install a second copy. No extra stylesheet tag is required.

EE:
```html
<script defer src="https://dyingindesigner.github.io/eshop-search/assets/expanded-search.js?v=4.0.2" data-shop="ee" data-index-origin="https://dyingindesigner.github.io" data-feed="https://dyingindesigner.github.io/eshop-search/search-data/ee.json.gz"></script>
```

Lightee:
```html
<script defer src="https://dyingindesigner.github.io/eshop-search/assets/expanded-search.js?v=4.0.2" data-shop="lightee" data-index-origin="https://dyingindesigner.github.io" data-feed="https://dyingindesigner.github.io/eshop-search/search-data/lightee.json.gz"></script>
```

Tests: node --test tests/*.test.cjs; python3 tests/search-index.test.py.
