import { SearchApp, SearchUtils } from './search-core.js';

const mapContainer = document.getElementById('nq-map');
const geojsonUrl = mapContainer?.dataset.geojsonUrl || 'map.geojson';

/**
 * Wraps matched records into a GeoJSON FeatureCollection and notifies map.js.
 * @param {Object[]} items
 */
function emitMapFilter(items) {
  document.dispatchEvent(new CustomEvent('map:filter', {
    detail: {
      featureCollection: {
        type: 'FeatureCollection',
        features: items.map((item) => item._rawFeature)
      },
      items
    }
  }));
}

new SearchApp({
  formId: 'map-search',
  indexUrl: geojsonUrl,
  showCount: false,
  showTerms: false,
  eagerLoad: true,
  refField: 'id',

  extractRecords(geojson) {
    const features = Array.isArray(geojson) ? geojson : (geojson.features || []);
    return features.map((feature, idx) => ({
      ...feature.properties,
      id: feature.id ?? feature.properties?.url ?? `feature-${idx}`,
      _geometry: feature.geometry,
      _rawFeature: feature
    }));
  },

  enrichRecord(record) {
    return {
      ...record,
      birth_num: SearchUtils.parseYear(record.birth_year ?? record.birth),
      death_num: SearchUtils.parseYear(record.death_year ?? record.death)
    };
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
    {
      key: 'country_facet',
      title: 'Country',
      summaryLabel: 'country',
      inputId: 'search-country',
      populateSelect: true,
      showCounts: true,
      size: 100
    },
    {
      key: 'gender_facet',
      title: 'Gender',
      summaryLabel: 'gender',
      selector: '.gender-checkbox:checked',
      size: 10
    }
  ],

  sliders: [
    {
      key: 'birth_num',
      minId: 'birth-after',
      maxId: 'birth-before',
      outMinId: 'out-birth-after',
      outMaxId: 'out-birth-before',
      unknownCheckboxId: 'include-unknown-dates',
      afterPhrase: 'born after',
      beforePhrase: 'born before'
    },
    {
      key: 'death_num',
      minId: 'death-after',
      maxId: 'death-before',
      outMinId: 'out-death-after',
      outMaxId: 'out-death-before',
      unknownCheckboxId: 'include-unknown-dates',
      afterPhrase: 'died after',
      beforePhrase: 'died before'
    }
  ],

  onResults(matchedItems) {
    emitMapFilter(matchedItems);
  },

  onReset(allItems) {
    emitMapFilter(allItems);
  }
});