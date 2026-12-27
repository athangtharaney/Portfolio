import { createLanding } from './landing.js';
import { scrambleAll, scramble } from './scramble.js';
import { createHall, PROJECTS } from './hall.js';
import { createGallery } from './gallery.js';
import { createTextWave } from './textwave.js';

// touch devices get their own copy + controls (see body.touch in style.css)
const touchUI = matchMedia('(pointer: coarse)').matches;
if (touchUI) {
  document.body.classList.add('touch');
  document.querySelector('.enter').textContent = 'SWIPE UP TO ENTER';
  document.querySelector('.prompt .k').textContent = 'TAP';
  document.querySelector('.hint').textContent = 'SWIPE TO WALK · TAP A SCREEN TO OPEN';
}
const scrambled = scrambleAll();
let textWave;
const landingReady = createLanding(document.getElementById('particles'), { onTap: (x, y) => textWave?.emit(x, y) });

// pointing at a project in the list opens its letter in the name
document.querySelectorAll('.index [data-go]').forEach((b) => {
  const set = (id) => landingReady.then((l) => l.focus(id));
  b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') set(b.dataset.go); });
  b.addEventListener('pointerleave', () => set(null));
  b.addEventListener('focus', () => set(b.dataset.go));
  b.addEventListener('blur', () => set(null));
});

// touch hint: the page text ripples with every tap, and while idle a soft pulse rings out of the name
if (touchUI && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  Promise.all([scrambled, landingReady]).then(([, landing]) => {
    textWave = createTextWave([...document.querySelectorAll('#landing [data-scramble]')]);
    const pulse = setInterval(() => {
      if (entered) { clearInterval(pulse); textWave.dispose(); return; }
      if (landing.idleFor() < 3500) return;
      const c = landing.nameCenter();
      landing.ripple(c.x, c.y, 0.22);
      textWave.emit(c.x, c.y, 0.7);
    }, 4200);
  });
}

// the hall loads behind the landing so entering is instant
const $ = (s) => document.querySelector(s);
const prompt = $('.prompt'), promptName = $('.prompt b'), bar = $('.progress i');
const navButtons = [...document.querySelectorAll('#hud [data-go]')];
let gallery;

const hallReady = (async () => {
  const manifest = await fetch('media/manifest.json', { cache: 'no-cache' }).then((r) => r.json());
  gallery = createGallery($('#gallery'), manifest, { onClose: () => hall.resume() });
  const hall = await createHall($('#hall'), {
    onStop(s) {
      prompt.classList.toggle('on', !!s);
      if (s) { promptName.dataset.text = s.title; scramble(promptName, { speed: 22 }); }
      navButtons.forEach((b) => b.classList.toggle('on', b.dataset.go === s?.id));
    },
  });
  // progress bar follows the walk
  (function tick() { bar.style.width = `${(hall.progress() * 100).toFixed(2)}%`; requestAnimationFrame(tick); })();
  return hall;
})();

function openProject(id) {
  const i = PROJECTS.findIndex((p) => p.id === id);
  hallReady.then((hall) => { hall.pause(); gallery.open(id, PROJECTS[i].title, i); });
}

let entered = false;
async function enter(goTo) {
  if (entered) { if (goTo) (await hallReady).goTo(goTo); return; }
  entered = true;
  const hall = await hallReady;
  document.getElementById('landing').classList.add('leaving');
  document.getElementById('particles').style.opacity = 0;
  document.body.classList.add('in-hall');
  $('#hud').setAttribute('aria-hidden', 'false');
  hall.start();
  if (goTo) setTimeout(() => hall.goTo(goTo), 600);
  setTimeout(() => landingReady.then((l) => l.dispose()), 900);
}

document.querySelectorAll('[data-enter]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); enter(); }));
document.querySelectorAll('[data-go]').forEach((el) => el.addEventListener('click', async (e) => {
  e.preventDefault();
  // the top bar inside the hall cuts straight to the screen; every other link keeps the walk
  if (entered && el.closest('#hud')) (await hallReady).jumpTo(el.dataset.go);
  else enter(el.dataset.go);
}));
addEventListener('wheel', (e) => { if (!entered && e.deltaY > 30) enter(); }, { passive: true });

// swipe up from the bottom (thumb zone) to enter; the page follows the thumb, springs back if let go early.
// Drags anywhere else stay with the particles.
const landingEl = $('#landing');
let swipe = null;
addEventListener('pointerdown', (e) => {
  if (entered || e.pointerType !== 'touch' || e.clientY < innerHeight * 0.6) return;
  swipe = { y0: e.clientY, t0: performance.now(), dy: 0 };
  landingEl.style.transition = 'none';
});
addEventListener('pointermove', (e) => {
  if (!swipe) return;
  swipe.dy = Math.max(0, swipe.y0 - e.clientY);
  landingEl.style.transform = `translateY(${-swipe.dy * 0.4}px)`;
  landingEl.style.opacity = 1 - Math.min(swipe.dy / 260, 0.6);
});
const endSwipe = () => {
  if (!swipe) return;
  const fast = swipe.dy / (performance.now() - swipe.t0) > 0.5;
  const go = swipe.dy > 110 || (fast && swipe.dy > 50);
  swipe = null;
  landingEl.style.transition = '';
  landingEl.style.transform = landingEl.style.opacity = '';
  if (go) { navigator.vibrate?.(12); enter(); }
};
addEventListener('pointerup', endSwipe);
addEventListener('pointercancel', endSwipe);

// click in the hall: a hovered screen opens directly; otherwise the screen you're standing at
$('#hall').addEventListener('click', async (e) => {
  const hall = await hallReady;
  if (gallery.isOpen()) return;
  const h = hall.hovered() ?? hall.screenAt(e.clientX, e.clientY); // touch has no hover: hit-test the tap
  if (h) openProject(h.id);
});
prompt.addEventListener('click', async () => { const c = (await hallReady).current(); if (c) openProject(c.id); });
addEventListener('keydown', async (e) => {
  if (!entered || gallery?.isOpen()) return;
  if (e.key === 'Enter') { const c = (await hallReady).current(); if (c) openProject(c.id); }
});
$('[data-home]').addEventListener('click', () => location.reload());
