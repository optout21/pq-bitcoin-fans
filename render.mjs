// Parsing and rendering of the directory, shared by the build (build.mjs, in Node)
// and the live update (live.mjs, in the browser). Must not use Node or DOM APIs.

const REPO_URL = 'https://github.com/optout21/pq-bitcoin-directory';

// Forgiving, indentation-based parser for the directory's YAML dialect
// (lists of single-key maps). Tolerates missing colons and supports "|" blocks.
// Kept in sync with the parser in pq-bitcoin-directory/web1/index.html.
export function parse(text) {
  const lines = text.replace(/\t/g, '  ').split('\n');
  const root = { key: null, value: '', children: [], indent: -1 };
  const stack = [root];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const indent = raw.match(/^ */)[0].length;
    const body = raw.trim().replace(/^-\s*/, '');
    const m = body.match(/^([A-Za-z_][\w-]*)\s*:?\s*(.*)$/);
    if (!m) continue;
    let [, key, value] = m;
    if (value === '|' || value === '>') {
      const block = [];
      while (i + 1 < lines.length &&
             (!lines[i + 1].trim() || lines[i + 1].match(/^ */)[0].length > indent)) {
        block.push(lines[++i].trim());
      }
      value = block.join(value === '|' ? '\n' : ' ').trim();
    }
    value = value.replace(/^(["'])(.*)\1$/, '$2');
    while (stack[stack.length - 1].indent >= indent) stack.pop();
    const node = { key, value, children: [], indent };
    stack[stack.length - 1].children.push(node);
    stack.push(node);
  }
  return root;
}

export const child = (n, k) => n.children.find(c => c.key === k);
export const children = (n, k) => n.children.filter(c => c.key === k);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const linkify = s => esc(s).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
const linkLabel = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
// URL-safe, unique id for anchors; `used` tracks ids already taken on the page.
const slugify = (s, used) => {
  const base = String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '')
    .trim().replace(/[\s_-]+/g, '-').replace(/^-|-$/g, '') || 'section';
  let id = base, n = 2;
  while (used.has(id)) id = `${base}-${n++}`;
  used.add(id);
  return id;
};
const bipLabel = url => {
  const n = url.match(/pull\/(\d+)/) || url.match(/bip-0*(\d+)/);
  return n ? (url.includes('/pull/') ? `BIPs PR #${n[1]}` : `BIP ${n[1]}`) : url;
};

const ICON_EXPAND = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 6l5 5 5-5M7 13l5 5 5-5"/></svg>`;
const ICON_COLLAPSE = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 11l5-5 5 5M7 18l5-5 5 5"/></svg>`;

// `note` says where the data came from, e.g. "built <time>"; shown in the footer.
export function render(root, note) {
  const desc = child(root, 'desc'), details = child(root, 'details');
  const cats = child(root, 'categories');
  const out = [];
  const toc = [];
  const used = new Set();
  out.push(`<div class="content">`);
  out.push(`<h1>Post-Quantum Bitcoin Directory</h1>`);
  if (desc) out.push(`<p class="lead">${linkify(desc.value)}</p>`);
  // Open by default; the summary line stays visible when collapsed.
  if (details) out.push(`<details class="about" id="about" open><summary>More details</summary>` +
    `<p class="details">${linkify(details.value)}</p></details>`);
  out.push(`<div class="toolbar">` +
    `<button type="button" data-open="1" title="Expand all" aria-label="Expand all">${ICON_EXPAND}</button>` +
    `<button type="button" data-open="" title="Collapse all" aria-label="Collapse all">${ICON_COLLAPSE}</button>` +
    `</div>`);
  for (const cat of cats ? children(cats, 'category') : []) {
    const name = child(cat, 'name'), cdesc = child(cat, 'desc'), items = child(cat, 'items');
    const list = items ? children(items, 'item') : [];
    // Name and desc stay visible in the summary; only the items collapse.
    const catName = name ? name.value : 'Untitled';
    const catId = slugify(catName, used);
    const tocItems = [];
    out.push(`<details class="category" id="${catId}" open><summary><h2>${esc(catName)}</h2>`);
    if (cdesc) out.push(`<p class="cat-desc">${linkify(cdesc.value)}</p>`);
    out.push(`</summary>`);
    if (!list.length) out.push(`<p class="empty">No items yet.</p>`);
    for (const it of list) {
      const iname = child(it, 'name'), idesc = child(it, 'desc');
      const links = [
        ...children(it, 'link').map(l => ({ url: l.value, label: linkLabel(l.value) })),
        ...children(it, 'bip').flatMap(b => {
          // Use the explicit number (e.g. "360" or "???") when given; otherwise derive a label from the URL.
          const num = (child(b, 'number') || {}).value || '';
          return children(b, 'link').map(l => ({ url: l.value, label: num ? `BIP-${num}` : bipLabel(l.value), bip: true }));
        }),
      ];
      const itemName = iname ? iname.value : 'Untitled';
      const itemId = slugify(itemName, used);
      tocItems.push(`<li><a href="#${itemId}">${esc(itemName)}</a></li>`);
      let h = `<div class="item" id="${itemId}"><h3>${esc(itemName)}</h3>`;
      if (idesc) h += `<p>${linkify(idesc.value)}</p>`;
      if (links.length) h += `<div class="bips">` +
        links.map(l => `<a${l.bip ? ' class="bip"' : ''} href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('') +
        `</div>`;
      h += `</div>`;
      out.push(h);
    }
    out.push(`</details>`);
    toc.push(`<li><a href="#${catId}" data-cat>${esc(catName)}</a>` +
      (tocItems.length ? `<ul>${tocItems.join('')}</ul>` : '') + `</li>`);
  }
  out.push(`<footer>Data: <a href="${REPO_URL}" target="_blank" rel="noopener">pq-bitcoin-directory</a>` +
    ` · ${esc(note)}<br>` +
    `Contents is public domain under <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="license noopener">CC0 1.0</a>.</footer>`);
  out.push(`</div>`);
  // Sidebar first, so it is the left column. Only the outline in it scrolls.
  out.unshift(`<div class="sidebar"><header class="site-name"><a href="./">pqbitcoin.fans</a></header>` +
    `<nav class="outline" aria-label="Outline"><h2>Contents</h2><ul>${toc.join('')}</ul></nav></div>`);
  return out.join('\n');
}

// True if the parsed data has at least one category, i.e. is worth showing.
export const isValid = root => {
  const cats = child(root, 'categories');
  return !!cats && children(cats, 'category').length > 0;
};

// Short content fingerprint (FNV-1a), only used to tell whether the data changed.
export const fingerprint = text => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${text.length}-${(h >>> 0).toString(16)}`;
};

export const timestamp = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z').replace('T', ' ');
