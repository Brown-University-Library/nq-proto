import { SearchApp } from "./search-core.js";

document.addEventListener("DOMContentLoaded", () => {
  new SearchApp({
    formId: "people-search",

    // 1. Lunr.js full-text index schema & field weights
    lunrFields: [
      { name: "name", boost: 10 },
      { name: "altname", boost: 8 },
      { name: "locations", boost: 7 },
      { name: "country", boost: 7 },
      { name: "gender", boost: 5 },
      { name: "description", boost: 5 },
    ],

    // 2. Text input mappings
    textInputs: [
      {
        inputId: "search-name",
        label: "default",
        fields: ["name", "altname"],
        exactBoost: 10,
        prefixBoost: 5,
      },
      {
        inputId: "search-locations",
        label: "location",
        fields: ["locations"],
        exactBoost: 10,
        prefixBoost: 7,
        wildcard: true,
      },
      {
        inputId: "search-details",
        label: "description",
        fields: ["description"],
        exactBoost: 5,
        prefixBoost: 3,
      },
    ],

    // 3. Categorical facets (Items.js)
    facets: [
      {
        key: "country_facet",
        title: "Country",
        summaryLabel: "country",
        inputId: "search-country",
        populateSelect: true,
        showCounts: false, // Optional: renders "France (12)"
        size: 100,
      },
      {
        key: "gender_facet",
        title: "Gender",
        summaryLabel: "gender",
        selector: 'input.gender-checkbox:checked, input[name="gender"]:checked',
        size: 10,
      },
    ],

    // 4. Date range sliders (both reference the shared #include-unknown-dates checkbox)
    sliders: [
      {
        key: "birth_num",
        label: "Birth Year",
        minId: "birth-after",
        maxId: "birth-before",
        outMinId: "out-birth-after",
        outMaxId: "out-birth-before",
        unknownCheckboxId: "include-unknown-dates",
        afterPhrase: "born after",
        beforePhrase: "born before",
      },
      {
        key: "death_num",
        label: "Death Year",
        minId: "death-after",
        maxId: "death-before",
        outMinId: "out-death-after",
        outMaxId: "out-death-before",
        unknownCheckboxId: "include-unknown-dates",
        afterPhrase: "died after",
        beforePhrase: "died before",
      },
    ],
  });
});
