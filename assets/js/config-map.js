import { SearchApp } from './search-core.js';

document.addEventListener('DOMContentLoaded', () => {
  new SearchApp({
    formId: 'map-search',
    indexUrl: 'map.geojson', // Or 'index.json' if your GeoJSON is served there
    eagerLoad: true,         // Load immediately on page load so initial map markers can render
    refField: 'id',          // Or 'url' depending on what unique property your Features have

    // Unwrap GeoJSON FeatureCollection -> flat objects for Lunr/Items.js
    extractRecords(geojson) {
      const features = Array.isArray(geojson) ? geojson : (geojson.features || []);
      return features.map((feature, idx) => ({
        ...feature.properties,
        id: feature.id ?? feature.properties?.url ?? `feature-${idx}`,
        _geometry: feature.geometry,
        _rawFeature: feature
      }));
    },

    lunrFields: [
      { name: 'name', boost: 10 },
      { name: 'locations', boost: 8 },
      { name: 'description', boost: 5 }
    ],

    textInputs: [
      { inputId: 'search-name', label: 'default', fields: ['name', 'locations'], exactBoost: 10, prefixBoost: 5 }
    ],

    facets: [
      { key: 'country_facet', title: 'Country', summaryLabel: 'country', inputId: 'search-country', size: 50 }
    ],

    // Hook into your map library (Leaflet / Mapbox / etc.) when results change
    onResults(matchedItems) {
      const filteredFeatureCollection = {
        type: 'FeatureCollection',
        features: matchedItems.map((item) => item._rawFeature)
      };

      // Dispatch a custom event or call your map controller directly:
      document.dispatchEvent(new CustomEvent('map:filter', {
        detail: { featureCollection: filteredFeatureCollection, items: matchedItems }
      }));
    },

    onReset(allItems) {
      const fullFeatureCollection = {
        type: 'FeatureCollection',
        features: allItems.map((item) => item._rawFeature)
      };

      document.dispatchEvent(new CustomEvent('map:filter', {
        detail: { featureCollection: fullFeatureCollection, items: allItems }
      }));
    }
  });
});