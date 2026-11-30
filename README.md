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

# Process

PI or deputee updates Google Sheets.

## Locally:

A dev runs `make serve`, which triggers
1. in `layouts/_partials/get-joined-data.html`, Hugo fetches the data, cleans it, joins the article and contributors tables, and creates a joined_data.json file in /public
2. in _content.gotmpl files, Hugo builds individual Contributor and Pseudonym pages, which are indexed by `section.index.json` for lunr.js
3. Python then builds the /assets/data/markers.geojson file from the joined_data.json, using `scripts/convert_to_geojson.py`
4. Hugo then re-builds the site so the map has the generated geojson available.

## Deploying

Pushing to main triggers a Github Action which does all of the above and deploys to Github Pages.