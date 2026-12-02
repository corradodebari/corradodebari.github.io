# Site maintenance

The site remains a static GitHub Pages site. Generated HTML is committed and can be served directly; Node is needed only when updating the catalog or rebuilding navigation pages. No npm dependencies are required.

## Content and navigation

- `data/content.json` is the canonical catalog: 62 entries across Papers, Projects, Training and Initiatives, with 15 topics.
- `scripts/build-site.mjs` generates `index.html`, `topics.html`, `papers.html`, `projects.html`, `training.html`, `initiatives.html`, and `about.html`.
- The homepage is Feed, with the heading **Posts**. It contains only the 31 Papers; other content is available in its dedicated section. Channels has been removed. Topic counts refer to Papers.
- `templates/about.html` retains the full biography. `templates/social.html` retains social links. `templates/seo.html` retains the original SEO and structured data, with per-page titles, descriptions, and canonical URLs applied at build time.
- `assets/site.css` styles the new pages; `assets/site.js` provides progressive enhancement for search, filters, sorting, pagination, and interaction tracking. The existing shared theme remains available on every page.
- Existing article URLs and their HTML/Markdown rendering remain valid.
- The homepage header and About me share four social links with descriptive tooltips on hover and focus. Edit their labels and messages in `templates/social.html`.
- The header portrait uses the original `io.jpg`, enlarged and cropped around the face with CSS. The original photograph is preserved.
- All 17 local Markdown article shells share the homepage header, including the portrait, four social links and tooltips. A highlighted **Home** link precedes **About me** on paper pages. Medium and GitHub destinations retain their own platform interface.
- The `header()` renderer in `scripts/build-site.mjs` is shared by navigation pages and article shells. The build discovers root HTML files with a `const mdUrl` declaration and updates marked header/assets blocks in place. Article typography remains outside the `.site` scope, with the original 800px reading width. Do not edit the generated header blocks manually.

## Add or edit a post

1. Add the article, source Markdown, and images as usual.
2. Add or edit the corresponding entry in `data/content.json`. Use a stable unique `id`, the original destination `url`, `section`, a short `description`, and topic IDs from the catalog. Papers also require a unique positive integer `order` for their default position.
3. Set `published` to the verified publication date (`YYYY-MM-DD`) and record its evidence in `publicationSource`. Leave both as `null` when the date is unknown. Set `sourceFile` to the local Markdown actually loaded by the article. If the Markdown is hosted in another repository and there is no local copy, use the local HTML file. For an external destination with no local source file, leave `sourceFile` and `updated` as `null`.
4. Only Papers receive thumbnails. Use the **first content image in the paper**, skipping technical badges, author avatars, and site logos. Local Markdown images are selected automatically during the build. Do not substitute generic topic illustrations. See the remote-image workflow below.
5. Run:

```sh
node scripts/build-site.mjs
```

6. Add new article URLs to `sitemap.xml` and curated resources to `llms.txt` as appropriate. The generator automatically registers the navigation pages.

### Publication dates and order

Cards display **Published** using the catalog's `published` date, formatted in Europe/Rome. Publication dates are maintained explicitly and are never inferred from filesystem modification times or changed by a rebuild. For external evidence, `publicationSource` records the platform, URL and evidence (`datePublished`, `published-label` or `profile-listing`); profile evidence also includes `listingUrl`. Dates supplied directly by the author use `evidence: "author-confirmed"` and `confirmedOn`, without requiring an external source URL.

All 31 papers have publication dates: 15 from LinkedIn, 12 Medium fallback dates approved by the site owner, and four supplied directly by the author on 2026-12-02 (`papers-04`, `papers-13`, `papers-16`, `papers-17`). A Medium fallback establishes the article's publication date, not the date of a LinkedIn announcement. Leave any future unknown publication date blank; never substitute a source file's modification date.

Posts and Papers default to **Original order**, using each paper's `order` field. Positions 1–31 reproduce the Papers list in commit `d2b47c82bab6569820fe5a8c9f7aaf6edf8a35e7`, independently of publication dates. Keep positions unique when adding or moving papers. This order also applies without JavaScript and after clearing filters. **Newest first** and **Oldest first** sort by publication date, with undated papers last in their original order. **Title A–Z** includes all items. Explicit sort choices remain shareable in the URL.

The existing `updated` timestamp and `sourceHash` are retained only as source modification metadata. The build refreshes them when a local source changes; neither controls the displayed publication date or the default paper order.

### Paper thumbnails

`scripts/paper-images.mjs` reads Markdown and HTML image references in document order, skipping badges, comments, and fenced code examples. The build selects the first content image from each local Markdown source. A source without an image produces no thumbnail.

For externally hosted papers, inspect the actual article body or README and record `thumbnailSource.document` and `thumbnailSource.image` in the catalog. For Medium, use the first image in the article's RSS content or its first figure, including lazy-loaded picture sources; do not use profile photos or a later image from a text-only reader. `retrievedVia`, where present, records the public feed or HTML reader used to inspect the article.

Download the recorded external images, then rebuild:

```sh
node scripts/cache-paper-images.mjs
node scripts/build-site.mjs
```

External images are cached without editing under `images/papers/`, with a content hash in the filename. The live site serves these files locally and does not depend on Medium, GitHub, or a reader service to load thumbnails. Refresh the recorded first-image URL if the external article changes. Caching thumbnails does not alter article dates. Commit the catalog, cached images, and regenerated pages together.

### Topics and filters

Filters match any selected topic (OR). Search narrows those matches (AND). Each page is scoped to its own section; the Feed is always scoped to Papers. URL parameters are shareable, for example:

```text
index.html?topic=rag&topic=workflows
papers.html?q=Oracle&sort=oldest
```

Browser Back/Forward restores filter state. All links and content remain present in the generated HTML without JavaScript; filtering and pagination become available when JavaScript loads.

## Google Analytics

The existing property **G-FKZH5GRJXL** is retained. Each generated page contains one standard Google tag configuration and receives its normal page view. Existing article tracking is retained.

New interaction events:

| Event | Information |
| --- | --- |
| `select_content` | Stable item ID and section when opening a post |
| `select_topic` | Selected topic ID |
| `filter_posts` | Topics, section, sort order, result count and query length |
| `search_posts` | Result count, query length and active filters |
| `load_more_posts` | Visible item count |
| `site_navigation` | Navigation destination |
| `change_theme` | Selected theme |

Filter changes use the History API and custom events; the app does not manually send additional page views for them. If history-based page views are enabled in the property's Enhanced Measurement settings, Google may also record those URL changes. That account setting has not been changed. Search text itself is not included in the custom event payload; a shareable search remains in the URL and may be included in Google's normal page location or site-search measurements.

Paper pages also load `assets/site.js` to track header navigation and theme changes with `page_section: paper`. Each article retains its original Google tag configuration.

Custom event parameters can be registered as custom dimensions in GA4 for reporting. Live receipt should be confirmed after deployment in Realtime or DebugView. The source follows Google's [event setup documentation](https://developers.google.com/analytics/devguides/collection/ga4/events).

## Local checks and preview

Serve the repository with any static HTTP server. For example, where Python is available:

```sh
python3 -m http.server 8000
```

The browser smoke check requires Node 22+ and Chrome. On macOS it finds Chrome in its standard application location. To use another installation, set `CHROME_PATH` to its executable.

```sh
node scripts/check-site.mjs
```

This check starts a temporary local server and an isolated headless Chrome profile, exercises filtering, navigation, themes, and small screens, and saves screenshots under `.site-preview/` (ignored by Git). Google Analytics requests are blocked during checks; the checks inspect the event queue, not receipt by Google's servers.

Publishing continues through the existing GitHub Pages workflow when changes are pushed to the publishing branch. Building locally does not publish the site.
