// Search the rendered links in memory. No form submission, storage or tracking.
(() => {
  'use strict';
  const finder = document.querySelector('.finder');
  if (!finder) return;
  const input = finder.querySelector('input');
  const clear = finder.querySelector('button');
  const status = finder.querySelector('output');
  const root = finder.closest('main');
  const normalize = value => value.normalize('NFKD').toLowerCase().replace(/[\s\p{M}\p{P}]+/gu, '');
  const groups = [...root.querySelectorAll('.app-group, .guide-group, .read-shelf')].map(group => {
    const heading = group.querySelector('h2').textContent;
    const items = [...group.querySelectorAll('.app-card, .card, .read-story')].map(node => {
      const {alias = '', slug} = node.querySelector('[data-alias]')?.dataset || {};
      const title = node.querySelector('.app-link')?.textContent || node.textContent;
      const guide = node.querySelector('.read-links')?.textContent || '';
      return {node, slug, index: normalize([group.id, group.dataset.names, heading, title, guide, alias].join('|'))};
    });
    return {group, items};
  });
  const shortcuts = root.querySelectorAll('.read-spot, .read-skip, .read-heading span');
  const pilots = root.querySelector('.read-pilots');
  const lessons = [...root.querySelectorAll('[data-pilot]')];
  const buttons = root.querySelectorAll('.category-links a[href^="#"]');
  function filter() {
    const words = input.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    let total = 0;
    const matchingApps = new Set();
    for (const {group, items} of groups) {
      let count = 0;
      for (const {node, slug, index} of items) {
        node.hidden = !words.every(word => index.includes(word));
        if (!node.hidden) {
          count++;
          if (slug) matchingApps.add(slug);
        }
      }
      group.hidden = !count;
      total += count;
    }
    const active = words.length > 0;
    for (const link of lessons) link.hidden = active && !matchingApps.has(link.dataset.pilot);
    if (pilots) pilots.hidden = !lessons.some(link => !link.hidden);
    for (const link of shortcuts) link.hidden = active;
    for (const link of buttons) link.hidden = active;
    clear.hidden = !input.value;
    status.textContent = !active ? '' : total ? finder.dataset.count.replace('#', total) : finder.dataset.empty;
  }
  function reset() {
    input.value = '';
    filter();
    input.focus();
  }
  clear.addEventListener('click', reset);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') reset();
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = root.querySelector('.app-card:not([hidden]) .app-link, .card:not([hidden]), .read-story:not([hidden])');
      if (input.value.trim() && first) first.focus();
    }
  });
  input.addEventListener('input', event => { if (!event.isComposing) filter(); });
  input.addEventListener('compositionend', filter);
  window.addEventListener('pageshow', filter);
  filter();
  finder.hidden = false;
})();
