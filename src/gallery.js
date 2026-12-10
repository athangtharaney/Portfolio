// Project overlay: masonry of the project's images, click one for a full-size view.
import { PROJECTS } from './hall.js';

const BLURB = {
  fanverse: "Fanverse is a football community platform bringing rival fan clubs together through tournaments, events and shared passion for the game. Designed the tournament's visual identity, including matchday creatives, scoreline updates, partner announcements and promotional graphics.",
  blytz: 'An in-house media hub blending sports culture and hip-hop through content, visuals, and storytelling.',
  vaani: 'Visual storytelling and design across branding, packaging, and digital experiences at Vaani Studio.',
  np: "Building a visual identity for an independent record label celebrating India's evolving underground music scene.",
  allaboutfpl: "A reusable template system built for AllAboutFPL, a Fantasy Premier League stats and tips page, so every gameweek's post stays bold and on-brand.",
  personal: 'Personal explorations and side projects.',
};

export function createGallery(root, manifest, { onClose } = {}) {
  const title = root.querySelector('.g-title');
  const meta = root.querySelector('.g-meta');
  const blurb = root.querySelector('.g-blurb');
  const grid = root.querySelector('.g-grid');
  // the zoom lives on <body>: #gallery's backdrop-filter would make a position:fixed child sit at the
  // top of the scrolled gallery instead of over the viewport
  const zoom = document.body.appendChild(root.querySelector('.g-zoom'));
  const zoomImg = zoom.querySelector('img');
  let items = [], zi = -1;

  function open(id, name, index) {
    items = manifest[id] ?? [];
    title.textContent = name;
    meta.textContent = `${String(index + 1).padStart(2, '0')} / ${String(PROJECTS.length).padStart(2, '0')} — ${items.length} ${items.length === 1 ? 'work' : 'works'}`;
    blurb.textContent = BLURB[id] ?? '';
    // a project's Drive subfolders (Personal: music, sports) become side-by-side sections
    const cats = [...new Set(items.map((it) => it.category).filter(Boolean))];
    items = [...cats.flatMap((c) => items.filter((it) => it.category === c)), ...items.filter((it) => !it.category)];
    // Justified rows: each tile's flex-basis is its width at the target row height and it grows in proportion
    // to its aspect ratio, so every row fills the width exactly (no masonry holes). Tiles offer the 640px thumb
    // and the full image, so Retina screens and phones pick the sharp one; `sizes` is the tile's rough width.
    const narrow = matchMedia('(max-width: 760px)').matches;
    const ROW = { grid: narrow ? 220 : 360, split: narrow ? 200 : 260 };
    const tile = (it, kind = 'grid') => {
      const r = it.w / it.h;
      const tw = Math.round(it.w * Math.min(1, 640 / Math.max(it.w, it.h)));
      const shown = kind === 'loose' ? 520 : Math.round(ROW[kind] * r * 1.35);
      const sizes = `(max-width: 600px) 100vw, ${shown}px`;
      const set = tw < it.w ? ` srcset="${it.thumb} ${tw}w, ${it.src} ${it.w}w" sizes="${sizes}"` : '';
      const flex = kind === 'loose' ? '' : `flex:${r.toFixed(3)} 1 ${Math.round(ROW[kind] * r)}px;`;
      return `<button class="g-item" data-i="${items.indexOf(it)}" style="${flex}aspect-ratio:${it.w}/${it.h}"><img src="${it.thumb}"${set} loading="lazy" decoding="async" alt=""></button>`;
    };
    const FILL = '<i class="g-fill"></i>';
    const loose = items.filter((it) => !it.category);
    grid.classList.toggle('g-split', cats.length > 0);
    grid.innerHTML = !items.length
      ? '<p class="g-empty">Work for this section is on its way.</p>'
      : cats.length
        ? cats.map((c) => {
            const its = items.filter((it) => it.category === c);
            return `<section class="g-cat"><h3>${c.toUpperCase()} <span>${its.length}</span></h3><div class="g-cols">${its.map((it) => tile(it, 'split')).join('')}${FILL}</div></section>`;
          }).join('') + (loose.length ? `<div class="g-cols g-loose">${loose.map((it) => tile(it, 'loose')).join('')}</div>` : '')
        : items.map((it) => tile(it)).join('') + FILL;
    toTop.hidden = !items.length;
    root.scrollTop = 0;
    root.classList.add('open');
    requestAnimationFrame(sizeLastRows);
    root.setAttribute('aria-hidden', 'false');
  }

  function close() {
    if (zi >= 0) return showZoom(-1);
    root.classList.remove('open');
    root.setAttribute('aria-hidden', 'true');
    onClose?.();
  }

  function showZoom(i) {
    zi = i;
    zoom.classList.toggle('open', i >= 0);
    root.style.overflowY = i >= 0 ? 'hidden' : ''; // the gallery stays put behind the enlarged design
    if (i >= 0) zoomImg.src = items[i].src;
  }

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.g-item');
    if (b) showZoom(+b.dataset.i);
  });
  zoom.addEventListener('click', () => showZoom(-1));
  root.querySelector('.g-close').addEventListener('click', close);
  const toTop = root.querySelector('.g-top');
  toTop.addEventListener('click', () => root.scrollTo({ top: 0, behavior: 'smooth' }));

  // The last row of each block used to stay at the base row height, so a lone design there looked
  // small next to the stretched rows above. Let last-row tiles grow too, up to the height of the row above.
  function sizeLastRows() {
    if (!root.classList.contains('open')) return;
    root.querySelectorAll('.g-fill').forEach((fill) => {
      const tiles = [...fill.parentElement.querySelectorAll(':scope > .g-item')];
      tiles.forEach((t) => { t.style.maxWidth = ''; t.classList.remove('g-last'); });
      fill.style.flexGrow = '0'; // the last row now shares its space between its own tiles (capped below)
      if (!tiles.length) return;
      const lastTop = tiles[tiles.length - 1].offsetTop;
      const last = tiles.filter((t) => t.offsetTop === lastTop);
      const above = tiles[tiles.indexOf(last[0]) - 1]; // a tile of the row above, to match its height
      last.forEach((t) => {
        t.classList.add('g-last');
        const basis = parseFloat(t.style.flexBasis), r = t.offsetWidth / t.offsetHeight;
        t.style.maxWidth = `${Math.round(above ? above.offsetHeight * r : basis * 1.5)}px`;
      });
    });
  }
  let resizeTimer;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(sizeLastRows, 120); });
  addEventListener('keydown', (e) => {
    if (!root.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (zi >= 0 && e.key === 'ArrowRight') showZoom((zi + 1) % items.length);
    if (zi >= 0 && e.key === 'ArrowLeft') showZoom((zi - 1 + items.length) % items.length);
  });

  return { open, close, isOpen: () => root.classList.contains('open') };
}
