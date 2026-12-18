/**
 * @fileoverview Core Hybrid Search System (Lunr.js + Items.js).
 * Configurable for flat JSON listings (Contributors, Pseudonyms) and GeoJSON FeatureCollections (Map).
 */

/* ==========================================================================
   1. PURE UTILITY FUNCTIONS
   ========================================================================== */
export const SearchUtils = {
  /**
   * Normalizes a pathname without leading or trailing slashes.
   * Example: "/nq-proto/contributors/a10926c4c9686279/" -> "nq-proto/contributors/a10926c4c9686279"
   * @param {string} urlStr
   * @returns {string}
   */
  cleanPath(urlStr) {
    if (!urlStr) return '';
    let path = urlStr;
    try {
      path = new URL(urlStr, window.location.origin).pathname;
    } catch {
      // Fallback for relative or malformed URL strings
    }
    return path.toLowerCase().replace(/^\/+|\/+$/g, '');
  },

  /**
   * Extracts the terminal slug or ID segment from a URL path.
   * @param {string} urlStr
   * @returns {string}
   */
  extractId(urlStr) {
    const cleaned = this.cleanPath(urlStr);
    const parts = cleaned.split('/');
    return parts.length > 0 ? parts[parts.length - 1] : '';
  },

  /**
   * Extracts the first 4-digit year found in a value.
   * @param {string|number|null|undefined} val
   * @returns {number|null}
   */
  parseYear(val) {
    if (val === null || val === undefined || val === '') return null;
    const match = String(val).match(/\b\d{4}\b/);
    return match ? parseInt(match[0], 10) : null;
  },

  /**
   * Parses active date strings (e.g., "1870" or "1870 - 1883") into numeric bounds.
   * @param {string|number|null|undefined} val
   * @returns {{ active_start: number|null, active_end: number|null }}
   */
  parseActiveSpan(val) {
    if (!val) return { active_start: null, active_end: null };
    const matches = String(val).match(/\b\d{4}\b/g);
    if (!matches || matches.length === 0) return { active_start: null, active_end: null };

    if (matches.length === 1) {
      const yr = parseInt(matches[0], 10);
      return { active_start: yr, active_end: yr };
    }

    const start = parseInt(matches[0], 10);
    const end = parseInt(matches[1], 10);
    return {
      active_start: Math.min(start, end),
      active_end: Math.max(start, end)
    };
  },

  /**
   * Combines the user's active search filters into a readable English sentence (Oxford comma included).
   * @param {Object} filterState
   * @returns {string}
   */
  formatSearchTerms(filterState) {
    const activeTerms = [];

    for (const [label, query] of Object.entries(filterState.textQueries)) {
      if (!query) continue;
      activeTerms.push(label === 'default' ? `"${query}"` : `${label} "${query}"`);
    }

    for (const [label, values] of Object.entries(filterState.facetLabels)) {
      if (values.length === 1) {
        activeTerms.push(`${label} "${values[0]}"`);
      } else if (values.length > 1) {
        activeTerms.push(`${label} (${values.join(', ').toUpperCase()})`);
      }
    }

    if (filterState.datePhrases.length > 0) {
      activeTerms.push(filterState.datePhrases.join(' and '));
    }

    if (activeTerms.length === 0) return '';
    if (activeTerms.length === 1) return activeTerms[0];
    if (activeTerms.length === 2) return `${activeTerms[0]} and ${activeTerms[1]}`;

    return `${activeTerms.slice(0, -1).join(', ')}, and ${activeTerms[activeTerms.length - 1]}`;
  }
};

/* ==========================================================================
   2. UI WIDGET CONTROLLERS
   ========================================================================== */

/**
 * Controls range sliders with two handles (minimum and maximum).
 * Prevents the handles from crossing each other and updates the number labels on the screen.
 */
export class DualSliderController {
  /**
   * @param {string} minInputId - ID of the lower-bound range input.
   * @param {string} maxInputId - ID of the upper-bound range input.
   * @param {string} outMinId - ID of the text output element for min value.
   * @param {string} outMaxId - ID of the text output element for max value.
   * @param {number} [minGap=1] - Minimum allowed numeric distance between thumbs.
   */
  constructor(minInputId, maxInputId, outMinId, outMaxId, minGap = 1) {
    this.minInput = document.getElementById(minInputId);
    this.maxInput = document.getElementById(maxInputId);
    this.outMin = document.getElementById(outMinId);
    this.outMax = document.getElementById(outMaxId);
    this.minGap = minGap;

    if (!this.isValid()) return;

    this.track = this.minInput.parentElement?.querySelector('.slider-track') || null;
    this.sliderMax = parseInt(this.minInput.max, 10);
    this.sliderMin = parseInt(this.minInput.min, 10);

    this.#bindEvents();
    this.updateValues();
  }

  /** @returns {boolean} */
  isValid() {
    return Boolean(this.minInput && this.maxInput);
  }

  #bindEvents() {
    this.minInput.addEventListener('input', (e) => {
      this.minInput.style.zIndex = parseInt(this.minInput.value, 10) > this.sliderMax - 100 ? '5' : '2';
      this.updateValues(e);
    });
    this.maxInput.addEventListener('input', (e) => this.updateValues(e));
  }

  /**
   * Enforces minimum gap constraints, updates text outputs, and paints track gradient.
   * @param {Event} [e]
   */
  updateValues(e) {
    if (!this.isValid()) return;

    let minVal = parseInt(this.minInput.value, 10);
    let maxVal = parseInt(this.maxInput.value, 10);

    if (maxVal - minVal < this.minGap) {
      if (e && e.target === this.minInput) {
        this.minInput.value = maxVal - this.minGap;
        minVal = parseInt(this.minInput.value, 10);
      } else {
        this.maxInput.value = minVal + this.minGap;
        maxVal = parseInt(this.maxInput.value, 10);
      }
    }

    if (this.outMin) this.outMin.textContent = minVal;
    if (this.outMax) this.outMax.textContent = maxVal;

    if (this.track) {
      const percent1 = ((minVal - this.sliderMin) / (this.sliderMax - this.sliderMin)) * 100;
      const percent2 = ((maxVal - this.sliderMin) / (this.sliderMax - this.sliderMin)) * 100;
      this.track.style.background = `linear-gradient(to right, #ddd ${percent1}%, #437456 ${percent1}%, #437456 ${percent2}%, #ddd ${percent2}%)`;
    }
  }
}

/**
 * Handles smooth scrolling and URL hash updates for alphabetical jump dropdowns.
 */
export class AlphabetNav {
  /** @param {string} [selectId='alphabet-select'] */
  constructor(selectId = 'alphabet-select') {
    this.selectEl = document.getElementById(selectId);
    if (!this.selectEl) return;

    this.selectEl.addEventListener('change', (e) => {
      const targetHash = e.target.value;
      if (!targetHash) return;

      const rawId = targetHash.replace(/^#/, '');
      const targetSection = document.getElementById(rawId) ||
                            document.querySelector(`[id="${CSS.escape(rawId)}"]`);

      if (targetSection) {
        targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.pushState(null, null, targetHash);
      }
    });
  }

  reset() {
    if (this.selectEl) this.selectEl.selectedIndex = 0;
  }
}

/* ==========================================================================
   3. CONFIG-DRIVEN HYBRID SEARCH ENGINE
   ========================================================================== */

/**
 * Fetches, enriches, indexes, and queries dataset records using Lunr.js and Items.js.
 */
export class HybridSearchEngine {
  /** @param {Object} config */
  constructor(config) {
    this.config = config;
    this.lunrIndex = null;
    this.itemsjsInstance = null;
    this.rawData = [];
    this.loadPromise = null;
  }

  /**
   * Lazily fetches the JSON/GeoJSON index once and builds both search indices.
   * Deduplicates concurrent calls via a cached Promise.
   * @returns {Promise<void>}
   */
  ensureLoaded() {
    if (this.lunrIndex && this.itemsjsInstance) return Promise.resolve();
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = this.#fetchAndBuild().catch((err) => {
      console.error('[Search Engine] Initialization failed:', err);
      this.loadPromise = null;
    });

    return this.loadPromise;
  }

  async #fetchAndBuild() {
    const indexUrl = this.config.indexUrl || this.#defaultIndexUrl();
    console.log(`[Search Engine] Fetching index from: "${indexUrl}"`);

    let response = await fetch(indexUrl);
    if (!response.ok && !this.config.indexUrl) {
      response = await fetch('index.json');
    }
    if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);

    const rawPayload = await response.json();
    const extracted = this.config.extractRecords
      ? this.config.extractRecords(rawPayload)
      : rawPayload;

    this.rawData = extracted.map((item, idx) => this.#enrichRecord(item, idx));
    console.log(`[Search Engine] Loaded ${this.rawData.length} record(s).`);

    this.#buildLunrIndex();
    this.#buildItemsJsIndex();
  }

  #defaultIndexUrl() {
    let sectionPath = window.location.pathname;
    if (!sectionPath.endsWith('/')) sectionPath += '/';
    return `${sectionPath}index.json`;
  }

  /**
   * Enriches each record with standardized facet arrays, numeric years, and a guaranteed unique ref.
   * @param {Object} item
   * @param {number} idx
   * @returns {Object}
   */
  #enrichRecord(item, idx) {
    const activeSpan = SearchUtils.parseActiveSpan(item.active);

    let countryArray = [];
    if (Array.isArray(item.country)) {
      countryArray = item.country.map((c) => String(c).trim()).filter(Boolean);
    } else if (item.country) {
      countryArray = String(item.country).split(/\s+/).map((c) => c.trim()).filter(Boolean);
    }

    const normalizedGender = item.gender && String(item.gender).trim() !== ''
      ? String(item.gender).trim().toLowerCase()
      : 'unknown';

    const refField = this.config.refField || 'url';
    const recordRef = item[refField] ?? `record-${idx}`;

    const base = {
      ...item,
      _ref: String(recordRef),
      birth_num: SearchUtils.parseYear(item.birth),
      death_num: SearchUtils.parseYear(item.death),
      active_start: activeSpan.active_start,
      active_end: activeSpan.active_end,
      country_facet: countryArray,
      gender_facet: [normalizedGender]
    };

    return this.config.enrichRecord ? this.config.enrichRecord(base) : base;
  }

  #buildLunrIndex() {
    const fields = this.config.lunrFields || [{ name: 'name', boost: 10 }];

    this.lunrIndex = lunr((builder) => {
      builder.ref('_ref');

      fields.forEach(({ name, boost = 1 }) => {
        builder.field(name, { boost });
      });

      this.rawData.forEach((doc) => {
        const docCopy = { ...doc };
        if (Array.isArray(docCopy.country)) {
          docCopy.country = docCopy.country.join(' ');
        }
        builder.add(docCopy);
      });
    });
  }

  #buildItemsJsIndex() {
    const aggregations = {};

    (this.config.facets || []).forEach((facet) => {
      aggregations[facet.key] = {
        title: facet.title || facet.key,
        size: facet.size || 50,
        conjunction: Boolean(facet.conjunction)
      };
    });

    this.itemsjsInstance = itemsjs(this.rawData, {
      native_search_enabled: false,
      aggregations
    });
  }

  /**
   * Returns deduplicated, alphabetically sorted facet values (and counts) from Items.js.
   * @param {string} facetKey
   * @returns {Array<{ key: string, doc_count: number }>}
   */
  getFacetBuckets(facetKey) {
    if (!this.itemsjsInstance) return [];
    const agg = this.itemsjsInstance.aggregation({
      name: facetKey,
      per_page: 200
    });
    const buckets = agg?.data?.buckets || [];
    return buckets
      .filter((b) => b.key && b.key.trim() !== '')
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  /**
   * Executes hybrid search: Items.js facets + Lunr full-text + Date range + optional URL IDs.
   * @param {Object} queryPlan
   * @returns {{ matchedItems: Object[], matchingPaths: Set<string>, matchingIds: Set<string> }|null}
   */
  search(queryPlan) {
    if (!this.rawData.length || !this.itemsjsInstance) return null;

    // 1. Lunr full-text candidate set
    const lunrMatchedRefs = this.#queryLunr(queryPlan.lunrClauses);

    // 2. Items.js categorical facet filtering
    const itemsjsResult = this.itemsjsInstance.search({
      per_page: this.rawData.length,
      filters: queryPlan.itemsFilters
    });

    // 3. Intersect with Lunr refs, numeric date-range rules, and optional URL ID constraint
    const matchedItems = [];
    const matchingPaths = new Set();
    const matchingIds = new Set();
    const allowedIds = queryPlan.allowedIds;

    itemsjsResult.data.items.forEach((item) => {
      if (lunrMatchedRefs && !lunrMatchedRefs.has(item._ref)) return;
      if (!this.#matchesDateClauses(item, queryPlan.dateClauses)) return;

      const itemId = item.url ? SearchUtils.extractId(item.url) : SearchUtils.extractId(item._ref);
      if (allowedIds && allowedIds.size > 0 && !allowedIds.has(itemId)) return;

      matchedItems.push(item);
      if (item.url) {
        matchingPaths.add(SearchUtils.cleanPath(item.url));
        matchingIds.add(itemId);
      }
    });

    return { matchedItems, matchingPaths, matchingIds };
  }

  /**
   * Evaluates all active date sliders against an item, respecting `includeUnknown`.
   * @param {Object} item
   * @param {Object[]} dateClauses
   * @returns {boolean}
   */
  #matchesDateClauses(item, dateClauses) {
    if (!dateClauses || dateClauses.length === 0) return true;

    for (const clause of dateClauses) {
      if (clause.mode === 'overlap') {
        const start = item[clause.startKey];
        const end = item[clause.endKey];
        const isUnknown = start === null || start === undefined || end === null || end === undefined;

        if (isUnknown) {
          if (!clause.includeUnknown) return false;
          continue;
        }

        if (end < clause.min || start > clause.max) return false;
      } else {
        const val = item[clause.key];
        const isUnknown = val === null || val === undefined;

        if (isUnknown) {
          if (!clause.includeUnknown) return false;
          continue;
        }

        if (val < clause.min || val > clause.max) return false;
      }
    }

    return true;
  }

  #queryLunr(lunrClauses) {
    if (!lunrClauses || lunrClauses.length === 0) return null;

    try {
      const matches = this.lunrIndex.query((q) => {
        lunrClauses.forEach(({ query, fields, exactBoost = 10, prefixBoost = 5, wildcard = false }) => {
          query.split(/\s+/).filter(Boolean).forEach((term) => {
            q.term(term, { fields, boost: exactBoost, usePipeline: false });
            q.term(`${term}*`, { fields, boost: prefixBoost, usePipeline: false });
            if (wildcard) {
              q.term(`*${term}*`, { fields, boost: Math.max(1, prefixBoost - 2), usePipeline: false });
            }
          });
        });
      });

      return new Set(matches.map((res) => res.ref));
    } catch (err) {
      console.warn('[Search Engine] Lunr query error, bypassing text filter:', err);
      return null;
    }
  }
}

/* ==========================================================================
   4. DOM RESULTS & STATUS RENDERER
   ========================================================================== */
/**
 * Manages DOM visibility of listing items, section headers, and ARIA live status regions.
 */
export class ResultsRenderer {
  /**
   * @param {HTMLFormElement} searchForm
   * @param {boolean} [showCount=true]
   * @param {boolean} [showTerms=true]
   */
  constructor(searchForm, showCount = true, showTerms = true) {
    this.showCount = showCount;
    this.showTerms = showTerms;
    this.countContainer = showCount ? this.#ensureContainer('count', searchForm) : null;
    this.termsContainer = showTerms
      ? this.#ensureContainer('terms', this.countContainer || searchForm, 'search-summary-statement')
      : null;

    // Identify two-column lists and monitor changes to their layout.
    this.columnLists = document.querySelectorAll('.listing > section > ul.two-col.fancy');

    if (this.columnLists.length) {
      const refresh = () => this.#scheduleColumnEnds();

      window.addEventListener('resize', refresh);
      document.fonts?.ready.then(refresh);

      // Calculate column ends on initial page load.
      refresh();
    }
  }

  /**
   * Stores the pending animation frame request.
   */
  #columnFrame = null;

  /**
   * Schedules column-end detection for the next animation frame.
   * Consolidates multiple requests into a single layout calculation.
   */
  #scheduleColumnEnds() {
    if (!this.columnLists.length || this.#columnFrame !== null) return;

    this.#columnFrame = requestAnimationFrame(() => {
      this.#columnFrame = null;
      this.#markColumnEnds();
    });
  }

  /**
   * Identifies the last visible list item in each CSS column
   * and assigns it the "column-end" class.
   *
   * CSS balances columns according to rendered height, so the
   * column break cannot reliably be calculated from item counts.
   *
   * All layout measurements are performed before changing classes
   * to avoid repeated browser layout calculations.
   */
  #markColumnEnds() {
    const ends = new Set();

    // First pass: identify the last visible item in each column.
    for (const list of this.columnLists) {
      let previous = null;
      let previousTop;

      for (const item of list.children) {
        const rect = item.getClientRects()[0];

        // Skip filtered items and items inside hidden sections.
        if (!rect) continue;

        // A new column begins when the current item is above
        // or level with the previous visible item.
        // Equal tops occur when each column contains just one name.
        if (previous && rect.top <= previousTop) {
          ends.add(previous);
        }

        previous = item;
        previousTop = rect.top;
      }

      // The final visible item always ends a column.
      if (previous) ends.add(previous);
    }

    // Second pass: apply or remove the column-end class.
    for (const list of this.columnLists) {
      for (const item of list.children) {
        item.classList.toggle('column-end', ends.has(item));
      }
    }
  }

  #ensureContainer(id, anchorEl, className = '') {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      if (className) el.className = className;
      el.setAttribute('aria-live', 'polite');
      anchorEl.after(el);
    }
    return el;
  }

  /**
   * Updates the primary count heading inside `#count` (when `showCount` is enabled).
   * @param {number} count
   * @param {boolean} [isFiltered=false]
   */
  updateCount(count, isFiltered = false) {
    if (!this.showCount || !this.countContainer) return;

    this.countContainer.innerHTML = '';
    const heading = document.createElement('h2');
    heading.className = 'search-results-count';
    if (!isFiltered) {
      heading.textContent = count === 1 ? '1 item.' : `${count} items`;
    } else if (count === 0) {
      heading.textContent = 'No matching results found.';
    } else if (count === 1) {
      heading.textContent = '1 matching item';
    } else {
      heading.textContent = `${count} matching items`;
    }

    this.countContainer.appendChild(heading);
  }

  /**
   * Updates the human-readable search summary sentence inside `#terms` (when `showTerms` is enabled).
   * @param {number} count
   * @param {Object} filterState
   */
  updateTermsSummary(count, filterState) {
    if (!this.showTerms || !this.termsContainer) return;

    const termsStr = SearchUtils.formatSearchTerms(filterState);
    if (!termsStr) {
      this.termsContainer.innerHTML = '';
      return;
    }
    const itemText = count === 1 ? 'item' : 'items';
    this.termsContainer.innerHTML = `<p class="summary-line">Your search for <strong>${termsStr}</strong> found <strong>${count}</strong> ${itemText}.</p>`;
  }

  /**
   * Filters `.listing ul li` nodes and hides empty glossary/letter sections.
   * @param {Set<string>} matchingPaths
   * @param {Set<string>} matchingIds
   * @param {Object} filterState
   */
  applyDomListFilter(matchingPaths, matchingIds, filterState) {
    const listItems = document.querySelectorAll('.listing ul li');
    const sections = document.querySelectorAll(
      'section[id^="letter-"], section.glossary-group, .listing'
    );

    let matchCount = 0;
    listItems.forEach((li) => {
      const isMatch = this.#itemMatches(li, matchingPaths, matchingIds);
      li.style.display = isMatch ? 'list-item' : 'none';
      if (isMatch) {
        if (li.parentElement) li.parentElement.style.display = '';
        matchCount++;
      }
    });

    sections.forEach((section) => {
      const visibleChildren = section.querySelectorAll('li:not([style*="display: none"])');
      section.style.display = visibleChildren.length > 0 ? '' : 'none';
    });

    this.updateCount(matchCount, true);
    this.updateTermsSummary(matchCount, filterState);

    // Recalculate column ends after filtering.
    this.#scheduleColumnEnds();
  }

  #itemMatches(li, matchingPaths, matchingIds) {
    const dataUrl = li.getAttribute('data-url');
    const hrefUrl = li.querySelector('a')?.getAttribute('href') || '';

    const cleanDataPath = SearchUtils.cleanPath(dataUrl);
    const cleanHrefPath = SearchUtils.cleanPath(hrefUrl);
    const dataId = SearchUtils.extractId(dataUrl);
    const hrefId = SearchUtils.extractId(hrefUrl);
    if (
      (cleanDataPath && matchingPaths.has(cleanDataPath)) ||
      (cleanHrefPath && matchingPaths.has(cleanHrefPath)) ||
      (dataId && matchingIds.has(dataId)) ||
      (hrefId && matchingIds.has(hrefId))
    ) {
      return true;
    }
    for (const path of matchingPaths) {
      if (
        (cleanDataPath && (cleanDataPath.endsWith(path) || path.endsWith(cleanDataPath))) ||
        (cleanHrefPath && (cleanHrefPath.endsWith(path) || path.endsWith(cleanHrefPath)))
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Restores all listing items and sections to their default visible state.
   */
  resetDomList() {
    const listItems = document.querySelectorAll('.listing ul li');
    const sections = document.querySelectorAll(
      'section[id^="letter-"], section.glossary-group, .listing'
    );

    listItems.forEach((li) => {
      li.style.display = '';
      if (li.parentElement) li.parentElement.style.display = '';
    });

    sections.forEach((section) => {
      section.style.display = '';
    });

    this.updateCount(listItems.length, false);
    if (this.termsContainer) this.termsContainer.innerHTML = '';

    // Recalculate column ends after restoring all results.
    this.#scheduleColumnEnds();
  }
}

/* ==========================================================================
   5. MAIN APPLICATION ORCHESTRATOR
   ========================================================================== */

/**
 * Coordinates form inputs, UI controllers, search engine execution, and output rendering.
 */
export class SearchApp {
  /** @param {Object} config */
  constructor(config) {
    this.config = config;
    this.selectsPopulated = false;
    this.pendingSelectValues = {};

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.#init());
    } else {
      this.#init();
    }
  }

  #init() {
    this.form = document.getElementById(this.config.formId) || document.querySelector('form.search');

    if (!this.form) {
      console.warn(`[Search System] Form "#${this.config.formId}" not found. Aborting.`);
      return;
    }

    this.engine = new HybridSearchEngine(this.config);
    this.renderer = new ResultsRenderer(
      this.form,
      this.config.showCount !== false,
      this.config.showTerms !== false
    );
    this.alphabetNav = new AlphabetNav('alphabet-select');

    this.sliders = (this.config.sliders || []).map((s) => ({
      config: s,
      controller: new DualSliderController(s.minId, s.maxId, s.outMinId, s.outMaxId),
      unknownCheckbox: s.unknownCheckboxId ? document.getElementById(s.unknownCheckboxId) : null
    }));

    this.#bindEvents();

    const domItems = document.querySelectorAll('.listing ul li');
    const urlIds = this.#getUrlIds();
    const hasUrlFormFilters = this.#applyUrlParamsToForm();

    if (hasUrlFormFilters) {
      this.#runSearch();
    } else if (urlIds.size > 0 && domItems.length > 0) {
      const filterState = {
        textQueries: {},
        facetLabels: { 'map cluster': [this.#formatClusterLabel(urlIds)] },
        datePhrases: []
      };
      this.renderer.applyDomListFilter(new Set(), urlIds, filterState);
    } else if (domItems.length > 0) {
      this.renderer.updateCount(domItems.length, false);
    }

    const needsEagerLoad =
      this.config.eagerLoad || (this.config.facets || []).some((f) => f.populateSelect);

    if (needsEagerLoad && !hasUrlFormFilters) {
      this.#loadAndPopulate().then(() => {
        if (domItems.length === 0) {
          this.renderer.updateCount(this.engine.rawData.length, false);
        }
        if (this.config.onResults) {
          this.config.onResults(this.engine.rawData, null);
        }
      });
    }
  }

  /**
   * Pre-populates form controls (checkboxes and selects) from URL query parameters.
   * Returns true if at least one control was activated from the URL.
   * @returns {boolean}
   */
  #applyUrlParamsToForm() {
    const params = new URLSearchParams(window.location.search);
    let hasUrlFilters = false;

    (this.config.facets || []).forEach((f) => {
      const paramKey = f.paramName || f.summaryLabel || f.key;
      const rawValues = params.getAll(paramKey);
      if (rawValues.length === 0) return;

      const values = rawValues
        .flatMap((v) => v.split(','))
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);

      if (values.length === 0) return;

      if (f.selector) {
        const baseSelector = f.selector.replace(/:checked\b/g, '');
        const checkboxes = this.form.querySelectorAll(baseSelector);

        checkboxes.forEach((cb) => {
          if (values.includes(cb.value.trim().toLowerCase())) {
            cb.checked = true;
            hasUrlFilters = true;
          }
        });
      } else if (f.inputId) {
        this.pendingSelectValues[f.inputId] = rawValues[0].trim();
        hasUrlFilters = true;
      }
    });

    return hasUrlFilters;
  }

  /**
   * Parses any `?ids=id1,id2,...` query parameter into a normalized Set of lowercase IDs.
   * @returns {Set<string>}
   */
  #getUrlIds() {
    const idsParam = new URLSearchParams(window.location.search).get('ids');
    if (!idsParam) return new Set();

    return new Set(
      idsParam
        .split(',')
        .map((id) => id.trim().toLowerCase())
        .filter(Boolean)
    );
  }

  /**
   * Builds the human-readable map cluster label from `?ids=` and `?bounds=` URL parameters.
   * @param {Set<string>} urlIds
   * @returns {string}
   */
  #formatClusterLabel(urlIds) {
    const countText = `${urlIds.size} ${urlIds.size === 1 ? 'contributor' : 'contributors'}`;
    const clusterBounds = new URLSearchParams(window.location.search).get('bounds');
    return clusterBounds
      ? `${countText} in the bounds ${clusterBounds}`
      : countText;
  }

  /**
   * Ensures the search index is loaded and populates any dynamic `<select>` facets once.
   * @returns {Promise<void>}
   */
  async #loadAndPopulate() {
    await this.engine.ensureLoaded();
    if (!this.selectsPopulated && this.engine.itemsjsInstance) {
      this.#populateFacetSelects();
      this.selectsPopulated = true;
    }
  }

  #bindEvents() {
    this.form.querySelectorAll('input, select').forEach((control) => {
      control.addEventListener('focus', () => this.#loadAndPopulate(), { once: true });
    });

    this.form.addEventListener('submit', (e) => this.#handleSubmit(e));
    this.form.addEventListener('reset', () => this.#handleReset());
  }

  /**
   * Populates `<select>` dropdowns for facets configured with `populateSelect: true`.
   */
  #populateFacetSelects() {
    (this.config.facets || []).forEach((f) => {
      if (!f.populateSelect || !f.inputId) return;

      const selectEl = document.getElementById(f.inputId);
      if (!selectEl) {
        console.warn(`[Search System] Select element "#${f.inputId}" not found in DOM.`);
        return;
      }

      const buckets = this.engine.getFacetBuckets(f.key);
      console.log(`[Search System] Populating "#${f.inputId}" with ${buckets.length} bucket(s) from "${f.key}".`);

      const placeholder = selectEl.options[0]
        ? selectEl.options[0].cloneNode(true)
        : new Option('All', '');

      selectEl.innerHTML = '';
      selectEl.appendChild(placeholder);

      buckets.forEach(({ key, doc_count }) => {
        const label = f.showCounts ? `${key} (${doc_count})` : key;
        selectEl.appendChild(new Option(label, key));
      });

      if (this.pendingSelectValues?.[f.inputId]) {
        selectEl.value = this.pendingSelectValues[f.inputId];
        delete this.pendingSelectValues[f.inputId];
      }
    });
  }

  #buildQueryPlan() {
    const lunrClauses = [];
    const itemsFilters = {};
    const dateClauses = [];
    const filterState = { textQueries: {}, facetLabels: {}, datePhrases: [] };
    const allowedIds = this.#getUrlIds();

    if (allowedIds.size > 0) {
      filterState.facetLabels['map cluster'] = [this.#formatClusterLabel(allowedIds)];
    }

    // 1. Read Text Inputs
    (this.config.textInputs || []).forEach((t) => {
      const el = document.getElementById(t.inputId);
      const val = el ? el.value.trim().toLowerCase() : '';
      if (!val) return;

      lunrClauses.push({
        query: val,
        fields: t.fields,
        exactBoost: t.exactBoost,
        prefixBoost: t.prefixBoost,
        wildcard: t.wildcard
      });
      filterState.textQueries[t.label || 'default'] = val;
    });

    // 2. Read Facet Inputs (Selects or Checkbox Groups)
    (this.config.facets || []).forEach((f) => {
      let values = [];
      if (f.inputId) {
        const el = document.getElementById(f.inputId);
        if (el && el.value.trim()) values = [el.value.trim()];
      } else if (f.selector) {
        const nodes = this.form.querySelectorAll(f.selector);
        values = Array.from(nodes).map((n) => n.value.trim().toLowerCase()).filter(Boolean);
      }

      if (values.length > 0) {
        itemsFilters[f.key] = values;
        filterState.facetLabels[f.summaryLabel || f.title] = values;
      }
    });

    // 3. Read Dual-Thumb Sliders + "Include Undefined Dates" Checkboxes
    let anyUnknownIncluded = false;

    this.sliders.forEach(({ config: s, controller, unknownCheckbox }) => {
      if (!controller.isValid()) return;

      const afterVal = parseInt(controller.minInput.value, 10);
      const beforeVal = parseInt(controller.maxInput.value, 10);
      const minBound = controller.sliderMin;
      const maxBound = controller.sliderMax;

      const afterActive = afterVal > minBound;
      const beforeActive = beforeVal < maxBound;

      if (!afterActive && !beforeActive) return;

      const includeUnknown = Boolean(unknownCheckbox?.checked);
      if (includeUnknown) anyUnknownIncluded = true;

      dateClauses.push({
        mode: s.mode || 'exact',
        key: s.key,
        startKey: s.startKey,
        endKey: s.endKey,
        min: afterActive ? afterVal : minBound,
        max: beforeActive ? beforeVal : maxBound,
        includeUnknown
      });

      if (afterActive) filterState.datePhrases.push(`${s.afterPhrase} ${afterVal}`);
      if (beforeActive) filterState.datePhrases.push(`${s.beforePhrase} ${beforeVal}`);
    });

    if (anyUnknownIncluded && filterState.datePhrases.length > 0) {
      const lastIdx = filterState.datePhrases.length - 1;
      filterState.datePhrases[lastIdx] += ' (including undefined dates)';
    }

    const isEmpty =
      lunrClauses.length === 0 &&
      Object.keys(itemsFilters).length === 0 &&
      dateClauses.length === 0 &&
      allowedIds.size === 0;

    return { lunrClauses, itemsFilters, dateClauses, allowedIds, filterState, isEmpty };
  }

  async #handleSubmit(e) {
    e.preventDefault();
    await this.#runSearch();
  }

  async #runSearch() {
    await this.#loadAndPopulate();

    const plan = this.#buildQueryPlan();
    if (plan.isEmpty) {
      this.#resetResults();
      return;
    }

    const results = this.engine.search(plan);
    if (!results) return;

    if (this.config.onResults) {
      this.config.onResults(results.matchedItems, plan.filterState);
      this.renderer.updateCount(results.matchedItems.length, true);
      this.renderer.updateTermsSummary(results.matchedItems.length, plan.filterState);
    } else {
      this.renderer.applyDomListFilter(results.matchingPaths, results.matchingIds, plan.filterState);
    }
  }

  #handleReset() {
    const url = new URL(window.location.href);
    const paramsToClear = ['ids', 'bounds', ...(this.config.facets || []).map((f) => f.paramName || f.summaryLabel || f.key)];
    let changed = false;

    paramsToClear.forEach((key) => {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    });

    if (changed) {
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }

    this.#resetResults();
    this.alphabetNav.reset();
    setTimeout(() => {
      this.sliders.forEach(({ controller }) => controller.updateValues());
    }, 0);
  }

  #resetResults() {
    if (this.config.onReset) {
      this.config.onReset(this.engine.rawData);
      this.renderer.updateCount(this.engine.rawData.length, false);
      if (this.renderer.termsContainer) this.renderer.termsContainer.innerHTML = '';
    } else {
      this.renderer.resetDomList();
    }
  }
}
