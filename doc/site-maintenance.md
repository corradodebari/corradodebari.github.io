# Site maintenance

The site remains a static GitHub Pages site. Generated HTML is committed and can be served directly; Node is needed only when updating the catalog or rebuilding navigation pages. No npm dependencies are required.

## Content and navigation

- `data/content.json` is the canonical catalog: 61 entries across Papers, Projects, Training and Initiatives, with 15 topics.
- `scripts/build-site.mjs` generates `index.html`, `topics.html`, `papers.html`, `projects.html`, `training.html`, `initiatives.html`, and `about.html`.
- The homepage is Feed, with the heading **Posts**. It contains only the 31 Papers; other content is available in its dedicated section. Channels has been removed. Topic counts refer to Papers.
- `templates/about.html` retains the full biography. `templates/social.html` retains social links. `templates/seo.html` retains the original SEO and structured data, with per-page titles, descriptions, and canonical URLs applied at build time.
- `assets/site.css` styles the new pages; `assets/site.js` provides progressive enhancement for search, filters, sorting, pagination, and interaction tracking. The existing shared theme remains available on every page.
- Existing article URLs and their HTML/Markdown rendering remain valid.
- The homepage header and About me share four social links with descriptive tooltips on hover and focus. Edit their labels and messages in `templates/social.html`.
- The header portrait uses the original `io.jpg`, enlarged and cropped around the face with CSS. The original photograph is preserved.

## Add or edit a post

1. Add the article, source Markdown, and images as usual.
2. Add or edit the corresponding entry in `data/content.json`. Use a stable unique `id`, the original destination `url`, `section`, a short `description`, and topic IDs from the catalog.
3. Set `sourceFile` to the local Markdown actually loaded by the article. If the Markdown is hosted in another repository and there is no local copy, use the local HTML file. For an external destination with no local source file, leave `sourceFile` and `updated` as `null`.
4. Set `thumbnail` only when `section` is `papers`. Reuse a relevant cover or a local topic illustration. Other sections use text rows.
5. Run:

```sh
node scripts/build-site.mjs
```

6. Add new article URLs to `sitemap.xml` and curated resources to `llms.txt` as appropriate. The generator automatically registers the navigation pages.

### File dates

The displayed **Updated** date is the source file's modification time, displayed in Europe/Rome. Each entry stores the timestamp and SHA-256 of that source. The date is refreshed when the file contents change. This preserves the captured file date across fresh clones, where filesystem modification times would otherwise reflect checkout time. Build from the working copy where the article was edited, then commit the updated catalog and generated pages together.

External items without a dedicated local file have no date and sort after dated content for either chronological order. Undated items retain their catalog order. The A–Z sort includes all items.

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
