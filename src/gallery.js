// Project overlay: masonry of the project's images, click one for a full-size view.
import { PROJECTS } from './hall.js';

const BLURB = {
  fanverse: 'Stadium experiences and live screenings — match-day posters for the Fanverse community.',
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
  const zoom = root.querySelector('.g-zoom');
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
    // tiles offer both the 640px thumb and the full image, so Retina screens and phones pick the sharp one
    // instead of stretching the thumb; `sizes` mirrors the column widths in style.css
    const SIZES = {
      grid: '(max-width: 600px) 100vw, (max-width: 900px) 50vw, (max-width: 1200px) 34vw, 25vw',
      split: '(max-width: 760px) 50vw, 25vw',
      loose: '(max-width: 560px) 100vw, 520px',
    };
    const tile = (it, kind = 'grid') => {
      const tw = Math.round(it.w * Math.min(1, 640 / Math.max(it.w, it.h)));
      const set = tw < it.w ? ` srcset="${it.thumb} ${tw}w, ${it.src} ${it.w}w" sizes="${SIZES[kind]}"` : '';
      return `<button class="g-item" data-i="${items.indexOf(it)}" style="aspect-ratio:${it.w}/${it.h}"><img src="${it.thumb}"${set} loading="lazy" decoding="async" alt=""></button>`;
    };
    const loose = items.filter((it) => !it.category);
    grid.classList.toggle('g-split', cats.length > 0);
    grid.innerHTML = !items.length
      ? '<p class="g-empty">Work for this section is on its way.</p>'
      : cats.length
        ? cats.map((c) => {
            const its = items.filter((it) => it.category === c);
            return `<section class="g-cat"><h3>${c.toUpperCase()} <span>${its.length}</span></h3><div class="g-cols">${its.map((it) => tile(it, 'split')).join('')}</div></section>`;
          }).join('') + (loose.length ? `<div class="g-cols g-loose">${loose.map((it) => tile(it, 'loose')).join('')}</div>` : '')
        : items.map((it) => tile(it)).join('');
    root.scrollTop = 0;
    root.classList.add('open');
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
    if (i >= 0) zoomImg.src = items[i].src;
  }

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.g-item');
    if (b) showZoom(+b.dataset.i);
  });
  zoom.addEventListener('click', () => showZoom(-1));
  root.querySelector('.g-close').addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (!root.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (zi >= 0 && e.key === 'ArrowRight') showZoom((zi + 1) % items.length);
    if (zi >= 0 && e.key === 'ArrowLeft') showZoom((zi - 1 + items.length) % items.length);
  });

  return { open, close, isOpen: () => root.classList.contains('open') };
}
