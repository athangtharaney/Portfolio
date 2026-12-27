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
    root.style.setProperty('--c', PROJECTS[index].color); // the project's own colour, for the small details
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
    root.classList.remove('scrolled');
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
  root.addEventListener('scroll', () => root.classList.toggle('scrolled', root.scrollTop > 40), { passive: true });
  const toTop = root.querySelector('.g-top');
  toTop.addEventListener('click', () => root.scrollTo({ top: 0, behavior: 'smooth' }));

  // The ENDGAME / FG FIVES poster sits alone-ish on the last row of Personal > sports, where tiles stay at
  // the base row height, so it read too small. Only that row grows to a normal row height; every other last
  // row stays as it was. align-self keeps each tile at its own aspect ratio, so nothing is ever cropped.
  const BIG = 'efa1d4d1-3235-48b5-ad20-3f63c6f2d35e';
  function sizeLastRows() {
    if (!root.classList.contains('open')) return;
    const big = [...grid.querySelectorAll('.g-item')].find((t) => t.querySelector('img')?.getAttribute('src').includes(BIG));
    if (!big) return;
    const row = [...big.parentElement.querySelectorAll(':scope > .g-item')];
    row.forEach((t) => { t.style.maxWidth = ''; t.style.alignSelf = ''; });
    const fill = big.parentElement.querySelector(':scope > .g-fill');
    if (fill) fill.style.flexGrow = '';
    const line = row.filter((t) => t.offsetTop === big.offsetTop);
    if (line[line.length - 1] !== row[row.length - 1]) return; // only when it is on the last row
    if (fill) fill.style.flexGrow = '0';
    line.forEach((t) => {
      t.style.alignSelf = 'flex-start';
      t.style.maxWidth = `${Math.round(parseFloat(t.style.flexBasis) * 1.45)}px`;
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
