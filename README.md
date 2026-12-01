Hugo site, using content adapters to take Google Sheets of NQ contributors and their pseudonyms to create pages, and make those pages searchable.

## Technologies:
- Hugo
- lunr.js
- Leaflet

Design by Studio Rainwater.

## To-dos:
- make lunr.js into separate modules, document
- figure out why lunr is being weird about names (e.g., "mary" and "brooks" should produce results that aren't appearing)
- add undefined dates to all filters
- map results &rarr; filtered list page
- browser testing, visual testing, accessibility testing
- deal with symbols in Pseuds
- map layout in mobile
- rename and document theme

# Process

## Data Entry (Google Sheets)
1. PI or deputy updates the Articles and Contributors tabs in Google Sheets.
2. Both tabs must remain published to the web as CSV (`File → Share → Publish to web`) so Hugo's remote fetch URLs stay active.

## Local Development
A developer clones the repo (including theme submodules) and runs `make serve`, which runs a two-pass pipeline:
1. **Pass 1 (`hugo --minify`):**
   - `layouts/_partials/get-joined-data.html` fetches both remote CSVs, cleans text formatting, generates 16-character SHA-256 `authorId` hashes, joins articles to contributors, and writes `public/joined_data.json`.
   - Content adapters (`content/**/_content.gotmpl`) generate individual Contributor and Pseudonym pages, and Hugo outputs `index.json` search indexes for Lunr.js.
2. **GeoJSON Generation (`python3 scripts/convert_to_geojson.py`):**
   - Reads `public/joined_data.json` and writes `assets/data/markers.geojson` (a gitignored build artifact).
3. **Pass 2 (`hugo server`):**
   - Starts the local dev server with `assets/data/markers.geojson` available in Hugo's asset pipeline. The map template fingerprints the file and passes its URL via `data-geojson-url` on `#nq-map` for `assets/js/map.js` (Leaflet) to fetch.

*(Note: Hugo caches remote CSV responses locally. To force a fresh fetch from Google Sheets, clear the cache or run with `--ignoreCache`.)*

## Deploying
- **Code changes:** Pushing to `main` triggers `.github/workflows/hugo.yml`, which runs the two-pass build (`hugo --minify` → `scripts/convert_to_geojson.py` → `hugo --minify`) and deploys `public/` to GitHub Pages.
- **Spreadsheet-only changes:** Updating Google Sheets does not trigger GitHub Actions automatically. To publish new spreadsheet data without a code change, trigger the workflow manually via **GitHub → Actions → Build and Deploy Hugo Site → Run workflow** (`workflow_dispatch`).