// Live update: fetch the current directory data and, if it differs from what the
// page was built with, re-render in place. On any failure the built content stays.

import { parse, render, isValid, fingerprint, timestamp } from './render.mjs';

const main = document.querySelector('main');

function update(root) {
  // Remember what the reader has opened or collapsed, and where they are on the page.
  const openState = [...main.querySelectorAll('details[id]')].map(d => [d.id, d.open]);
  const anchor = scrollY > 0 &&
    [...main.querySelectorAll('.category, .item')].filter(e => e.getClientRects().length)
      .map(e => ({ id: e.id, top: e.getBoundingClientRect().top })).find(a => a.top >= 0);
  // A #link to something that is only in the new data: jump there after the update.
  const target = () => location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const hadTarget = !!target();
  const outlineScroll = main.querySelector('.outline').scrollTop;

  main.innerHTML = render(root, `updated from GitHub ${timestamp()}`);

  for (const [id, open] of openState) {
    const d = document.getElementById(id);
    if (d) d.open = open;
  }
  main.querySelector('.outline').scrollTop = outlineScroll;
  const el = anchor && document.getElementById(anchor.id);
  if (el) scrollBy({ top: el.getBoundingClientRect().top - anchor.top, behavior: 'instant' });
  if (!hadTarget && target()) target().scrollIntoView();
  document.dispatchEvent(new Event('directory-updated'));
}

const { liveUrl, fingerprint: builtWith } = main.dataset;
if (liveUrl) {
  try {
    // no-cache: revalidate with the server instead of reusing a stored copy.
    const r = await fetch(liveUrl, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    if (fingerprint(text) !== builtWith) {
      const root = parse(text);
      if (!isValid(root)) throw new Error('no categories in the data');
      update(root);
    }
  } catch (e) {
    console.warn(`Live update skipped: ${e.message}`);
  }
}
