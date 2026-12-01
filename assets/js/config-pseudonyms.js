import { SearchApp } from './search-core.js';

document.addEventListener('DOMContentLoaded', () => {
  new SearchApp({
    formId: 'pseud-search',
    lunrFields: [
      { name: 'name', boost: 10 },
      { name: 'active', boost: 5 },
      { name: 'url', boost: 1 }
    ],
    textInputs: [
      { inputId: 'search-name', label: 'default', fields: ['name'], exactBoost: 10, prefixBoost: 5 }
    ],
    sliders: [
      {
        mode: 'overlap',
        startKey: 'active_start',
        endKey: 'active_end',
        label: 'Active Year',
        minId: 'active-after',
        maxId: 'active-before',
        outMinId: 'out-active-after',
        outMaxId: 'out-active-before',
        unknownCheckboxId: 'active-unknown',
        afterPhrase: 'active after',
        beforePhrase: 'active before'
      }
    ]
  });
});