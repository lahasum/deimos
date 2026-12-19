const get = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 700px)');
const portrait = matchMedia('(orientation: portrait)');
const opening = get('.opening');
const assembly = get('.assembly');
const assemblyStage = get('.assembly .stage');
const intro = get('.intro');
const bottom = get('.bottom');
const shade = get('.shade');
const note = get('.scrub-note');
const clipTime = get('.clip-time');
const labels = get('.labels');
const sectionLabels = get('.section-labels');
const sectionTitle = get('.assembly-title .eyebrow');
const viewJump = get('.view-jump');
const assemblyImage = get('.exploder img');
const engineNote = get('.engine-note');
const overview = engineNote.textContent;
const assemblyAlt = assemblyImage.alt;
const photoStack = get('.timeline-photos');
const milestones = all('.milestones article');
const chapters = all('nav a').map(link => ({ link, section: get(link.hash) }));
const progress = get('.progress');
const dialog = get('dialog');
const player = get('#player');
const wave = get('.wave-view video');
const toggle = get('#toggle');

function range(value, start, end) {
  return Math.max(0, Math.min(1, (value - start) / (end - start)));
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

// Only draw decoded frames. On a fast scrub, show the nearest available step
// on the way to the target while prioritizing the requested frame.
function sequence(target, first, last, posterFrame, version = 3) {
  const cache = new Map();
  const pending = new Set();
  const poster = target.getAttribute('src');
  let wanted;
  let displayed = posterFrame;
  let queue = [];
  function paint() {
    if (wanted == null || displayed === wanted) return;
    const next = [...cache.keys()].reduce((best, n) => {
      if ((n - wanted) * (displayed - wanted) < 0) return best;
      return Math.abs(n - wanted) < Math.abs(best - wanted) ? n : best;
    }, displayed);
    if (next === displayed) return;
    target.src = cache.get(next).src;
    displayed = next;
  }
  function fill() {
    while (pending.size < 4 && queue.length) {
      const n = queue.shift();
      if (cache.has(n) || pending.has(n) || n === posterFrame) continue;
      const frame = new Image();
      pending.add(n);
      frame.src = `assets/sequence/${n}.webp?v=${version}`;
      frame.decode().then(() => {
        if (wanted == null) return;
        cache.set(n, frame);
        paint();
        if (Math.abs(n - wanted) > 8) cache.delete(n);
      }).catch(() => {
        if (n === wanted) wanted = undefined;
      }).finally(() => {
        pending.delete(n);
        fill();
      });
    }
  }
  return n => {
    if (n === wanted) return;
    const direction = n < (wanted ?? n) ? -1 : 1;
    wanted = n;
    if (n === null || n === posterFrame) {
      if (displayed !== posterFrame) target.src = poster;
      displayed = posterFrame;
      if (n === null || reduced.matches) {
        queue = [];
        cache.clear();
        return;
      }
    }
    paint();
    queue = [n];
    for (let k = 1; k <= 6; k++) {
      queue.push(n + direction * k);
      if (k <= 2) queue.push(n - direction * k);
    }
    queue = queue.filter(i => i >= first && i <= last);
    for (const key of cache.keys()) {
      if (Math.abs(key - n) > 8) cache.delete(key);
    }
    fill();
  };
}

const heroFrame = get('.hero-frame');
const heroArt = get('.hero-art');
const nav = get('.nav');
const footage = get('.footage');
const standFrame = sequence(heroArt, 106, 153, 106, 4);
const filmFrame = sequence(footage, 154, 220, 154);
const engineFrame = sequence(assemblyImage, 1, 105, 40);

let layout;
function measure() {
  const height = opening.firstElementChild.offsetHeight;
  const width = opening.clientWidth;
  const top = nav.offsetHeight;
  const room = intro.offsetTop - top;
  const introHeight = Math.min(height * .61, width * .98, Math.max(width * 9 / 16, room * 1.16));
  const filmHeight = Math.min(height * .63, width * .94);
  const fieldHeight = Math.min(height, width * .62);
  const crop = Math.max(0, fieldHeight * 16 / 9 - width);
  layout = {
    introHeight, filmHeight,
    offset: width * .068 + crop * .327,
    top: top + Math.max(0, (room - introHeight) * .55),
    filmTop: (height - filmHeight) / 2
  };
  schedule();
}
let lastTime;
function updateOpening(p) {
  const fade = range(p, .015, .19);
  intro.style.opacity = bottom.style.opacity = 1 - fade;
  intro.style.translate = '0 ' + (-fade * 36) + 'px';
  intro.inert = bottom.inert = fade === 1;
  shade.style.opacity = 1 - fade;
  const dolly = range(p, 0, .35);
  // Match the cowl and stand to the camera shot as the render pulls back.
  const match = smoothstep(dolly);
  heroArt.style.transform = `scale(${1 + .08 * match}) rotate(${-1.8 * match}deg)`;
  const frame = 154 + Math.round(66 * range(p, .44, 1));
  standFrame(reduced.matches ? null : 106 + Math.round(47 * dolly));
  filmFrame(p > .24 ? frame : null);
  // Keep the render opaque underneath so the dissolve never dips to black.
  footage.style.opacity = smoothstep(range(p, .28, .44));
  note.style.opacity = range(p, .42, .48);
  if (frame !== lastTime) {
    clipTime.textContent = 'Clip ' + ((frame - 154) / 15 + .9).toFixed(2) + ' s';
    lastTime = frame;
  }
  if (portrait.matches) {
    const pullBack = range(p, .015, .35);
    const { introHeight, filmHeight, top, filmTop } = layout;
    const currentHeight = introHeight + pullBack * (filmHeight - introHeight);
    const currentTop = top + pullBack * (filmTop - top);
    heroFrame.style.setProperty('--focus', (85 - pullBack * 10) + '%');
    heroFrame.style.translate = '';
    heroFrame.style.height = shade.style.height = currentHeight + 'px';
    heroFrame.style.top = shade.style.top = currentTop + 'px';
    note.style.bottom = Math.max(18, filmTop - 42) + 'px';
  } else {
    // Leave the instrument block clear of the title, then center the firing shot.
    const pan = range(p, 0, .28);
    heroFrame.style.translate = layout.offset * (1 - smoothstep(pan)) + 'px 0';
    heroFrame.style.removeProperty('--focus');
    note.style.bottom = shade.style.height = shade.style.top = heroFrame.style.height = heroFrame.style.top = '';
  }
}

let showingSection = false;
let sectionOpacity = 0;
function alignCallouts() {
  // Never point into the wrong component during a large scroll jump.
  const ready = assemblyImage.complete && /\/105\.webp(?:\?|$)/.test(assemblyImage.currentSrc);
  sectionLabels.style.opacity = ready ? sectionOpacity : 0;
}
assemblyImage.addEventListener('load', alignCallouts);
function updateEngine(p) {
  // Hold the two labeled poses. The cut starts during the last part of reassembly.
  const frame = p < .28 ? 1 + Math.round(39 * p / .28)
    : p < .70 ? 40 + Math.round(33 * range(p, .425, .70))
    : 73 + Math.round(32 * range(p, .70, .90));
  engineFrame(frame);
  labels.style.opacity = range(p, .24, .28) * (1 - range(p, .425, .46));
  sectionOpacity = range(p, .90, .925);
  alignCallouts();
  const cut = p >= .715;
  if (showingSection === cut) return;
  showingSection = cut;
  sectionTitle.textContent = cut ? 'Cross section' : 'Engine assembly';
  viewJump.href = cut ? '#exploded' : '#cutaway';
  viewJump.textContent = cut ? 'Exploded view ↑' : 'Cross section ↓';
  engineNote.textContent = cut
    ? 'The narrow passages in the injector open into the ring-shaped chamber around the aerospike.'
    : overview;
  assemblyImage.alt = cut
    ? 'Longitudinal section through the manifold, injector passages, chamber and copper aerospike'
    : assemblyAlt;
}

const photos = milestones.map(article => {
  const image = article.querySelector('img').cloneNode();
  photoStack.append(image);
  return image;
});

let ticking = false;
function update() {
  ticking = false;
  const height = innerHeight;
  const scroll = window.scrollY;
  nav.classList.toggle('scrolled', scroll > 32);
  const total = document.documentElement.scrollHeight - height;
  progress.style.transform = 'scaleX(' + range(scroll, 0, total) + ')';
  const active = chapters.filter(({section}) => section.getBoundingClientRect().top < height * .48).pop();
  for (const chapter of chapters) {
    if (chapter === active) chapter.link.setAttribute('aria-current', 'location');
    else chapter.link.removeAttribute('aria-current');
  }
  if (reduced.matches) {
    updateOpening(0);
    updateEngine(location.hash === '#cutaway' ? 1 : .35);
    return;
  }

  const first = opening.getBoundingClientRect();
  const second = assembly.getBoundingClientRect();
  if (first.bottom >= -height * .2) {
    updateOpening(range(-first.top, 0, first.height - opening.firstElementChild.offsetHeight));
  } else {
    standFrame(null);
    filmFrame(null);
  }
  if (second.top < 1.5 * height && second.bottom > -.5 * height) {
    updateEngine(range(-second.top, 0, second.height - assemblyStage.offsetHeight));
  } else {
    engineFrame(null);
    sectionLabels.style.opacity = 0;
  }
  if (!mobile.matches) {
    const current = milestones.filter(article => article.getBoundingClientRect().top < height * .55).length;
    photos.forEach((image, i) => {
      const selected = i === Math.max(0, current - 1);
      image.classList.toggle('current', selected);
      milestones[i].classList.toggle('current', selected);
    });
  }
}
function schedule() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(update);
}
function setMotion() {
  document.body.classList.toggle('motion', !reduced.matches);
  if (reduced.matches) {
    engineFrame(null);
    labels.style.opacity = 1;
    wave.pause();
  }
  measure();
  update();
}
addEventListener('scroll', schedule, {passive: true});
addEventListener('resize', measure);
addEventListener('pageshow', schedule);
addEventListener('hashchange', schedule);
document.fonts.ready.then(measure);
new ResizeObserver(measure).observe(intro);
reduced.addEventListener('change', setMotion);
setMotion();

let ignitionAnimation;
function stopIgnition() {
  cancelAnimationFrame(ignitionAnimation);
}
for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
  addEventListener(type, stopIgnition, {passive: true});
}
get('.scroll-hint').addEventListener('click', event => {
  if (reduced.matches || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const distance = opening.offsetHeight - opening.firstElementChild.offsetHeight;
  const from = window.scrollY;
  const delta = opening.offsetTop + distance * .64 - from;
  const start = performance.now();
  function advance(now) {
    const t = range(now - start, 0, 1350);
    window.scrollTo(0, from + delta * smoothstep(t));
    if (t < 1) ignitionAnimation = requestAnimationFrame(advance);
  }
  ignitionAnimation = requestAnimationFrame(advance);
});

const picks = all('.film-picker button');
function playFilm(name) {
  const selected = picks.find(button => button.dataset.film === name);
  get('#film-title').textContent = selected.textContent;
  picks.forEach(button => button.setAttribute('aria-pressed', button === selected));
  player.poster = 'assets/' + (name === 'front' ? 'burst' : name) + '.webp';
  player.src = 'assets/' + name + '.mp4';
  if (!dialog.open) dialog.showModal();
  player.play().catch(() => {}); // Native controls remain available if autoplay is disabled.
}
for (const btn of all('[data-film]')) {
  btn.addEventListener('click', () => playFilm(btn.dataset.film));
}
dialog.addEventListener('close', () => {
  player.pause();
  player.removeAttribute('src');
  player.load();
});
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) dialog.close();
});

function waveState() {
  toggle.textContent = wave.paused ? 'Play' : 'Pause';
}
wave.addEventListener('play', waveState);
wave.addEventListener('pause', waveState);
toggle.addEventListener('click', () => {
  if (wave.paused) wave.play().catch(waveState);
  else wave.pause();
});
function step(direction) {
  wave.pause();
  if (!Number.isFinite(wave.duration)) return;
  const count = Math.round(wave.duration * 30);
  const frame = (Math.round(wave.currentTime * 30) + count + direction) % count;
  wave.currentTime = frame / 30;
}
get('#previous').addEventListener('click', () => step(-1));
get('#next').addEventListener('click', () => step(1));
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) wave.pause();
  else if (!reduced.matches) wave.play().catch(waveState);
}, {threshold: .5}).observe(wave);
