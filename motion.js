const get = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 800px)');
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

// Keep a short decoded window and a few widely spaced frames for fast jumps.
// The poster is already in the page and doubles as a fallback when reversing.
function sequence(target, first, last, posterFrame, version = 3) {
  const poster = target.getAttribute('src');
  const connection = navigator.connection;
  const saveData = connection?.saveData || connection?.effectiveType?.includes('2g');
  const compact = mobile.matches || navigator.deviceMemory <= 4 || connection?.effectiveType === '3g';
  const limit = saveData ? 2 : 5;
  const ahead = compact ? 4 : 6;
  const steps = compact ? 3 : 6;
  const anchors = Array.from({length: steps + 1}, (_, k) => first + Math.round(k * (last - first) / steps));
  const cache = new Map();
  const pending = new Map();
  let wanted;
  let displayed = posterFrame;
  let queue = [];
  let draw = 0;
  let retried = false;

  function paint() {
    if (wanted == null || displayed === wanted) return;
    // An older decode may finish last. Never move away from or past the target.
    let next = displayed;
    for (const n of [posterFrame, ...cache.keys()]) {
      if ((next < n && n <= wanted) || (next > n && n >= wanted)) next = n;
    }
    if (next === displayed) return;
    target.src = next === posterFrame ? poster : cache.get(next).src;
    displayed = next;
  }

  async function load(n) {
    const frame = new Image();
    pending.set(n, frame);
    frame.fetchPriority = n === wanted ? 'high' : 'low';
    frame.src = `assets/sequence/${n}.webp?v=${version}`;
    try {
      await frame.decode();
      if (pending.get(n) !== frame) return;
      cache.set(n, frame);
      if (!draw && displayed !== wanted) {
        draw = requestAnimationFrame(() => { draw = 0; paint(); });
      }
    } catch {
      if (pending.get(n) === frame && n === wanted && !retried) {
        retried = true;
        queue.unshift(n);
      }
    } finally {
      if (pending.get(n) === frame) {
        pending.delete(n);
        fill();
      }
    }
  }

  function fill() {
    // Leave a request slot available for a sudden change in scroll position.
    while (queue.length && pending.size < (queue[0] === wanted ? limit : limit - 1)) {
      load(queue.shift());
    }
  }

  return n => {
    if (n === wanted) return;
    const delta = n - (wanted ?? n);
    wanted = n;
    retried = false;
    if (n === null) {
      cancelAnimationFrame(draw);
      draw = 0;
      queue = [];
      cache.clear();
      for (const frame of pending.values()) frame.removeAttribute('src');
      pending.clear();
      if (displayed !== posterFrame) target.src = poster;
      displayed = posterFrame;
      return;
    }
    paint();
    const plan = new Set([n]);
    if (!saveData && !reduced.matches) {
      const direction = n === last || (delta < 0 && n !== first) ? -1 : 1;
      plan.add(n + direction);
      plan.add(n + ahead * direction);
      // Prime both thirds on entry so a flick can advance even on a cold cache.
      if (n === first || n === last) {
        plan.add(anchors[steps / 3]);
        plan.add(anchors[2 * steps / 3]);
      }
      for (let k = 1; k <= ahead; k++) {
        plan.add(n + direction * k);
        if (k <= 2) plan.add(n - direction * k);
      }
      for (const key of anchors) plan.add(key);
    }
    for (const key of cache.keys()) if (!plan.has(key)) cache.delete(key);
    for (const [key, frame] of pending) {
      if (key === n) frame.fetchPriority = 'high';
      if (!plan.has(key) && Math.abs(delta) > ahead) {
        pending.delete(key);
        frame.removeAttribute('src');
      }
    }
    queue = [...plan].filter(i => i >= first && i <= last && i !== posterFrame && !cache.has(i) && !pending.has(i));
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
let pinned;
function measure() {
  const height = opening.firstElementChild.offsetHeight;
  const width = opening.clientWidth;
  const top = nav.offsetHeight;
  const room = intro.offsetTop - top;
  const engineHeight = assemblyStage.offsetHeight;
  // The mobile address bar resizes the viewport without changing either stage.
  if (layout && layout.width === width && layout.stageHeight === height &&
      layout.engineHeight === engineHeight && layout.room === room && layout.bar === top &&
      layout.reduced === reduced.matches && layout.portrait === portrait.matches) {
    schedule();
    return;
  }
  const rotated = layout && layout.portrait !== portrait.matches;
  openingPose = enginePose = undefined;
  const introHeight = Math.min(height * .61, width * .98, room * 1.16);
  const filmHeight = Math.min(height * .63, width * .94);
  const fieldHeight = Math.min(height, width * .62);
  const crop = Math.max(0, fieldHeight * 16 / 9 - width);
  layout = {
    introHeight, filmHeight, stageHeight: height, engineHeight, width, room, bar: top,
    reduced: reduced.matches, portrait: portrait.matches,
    offset: width * .086 + crop * .327,
    top: top + Math.max(0, (room - introHeight) * .55),
    filmTop: (height - filmHeight) / 2
  };
  if (rotated && pinned && !reduced.matches) {
    const {track, fraction} = pinned;
    const travel = track.offsetHeight - (track === opening ? height : engineHeight);
    window.scrollTo({top: track.offsetTop + travel * fraction, behavior:'instant'});
  }
  schedule();
}
function syncClipTime() {
  const match = footage.currentSrc.match(/\/(\d+)\.webp/);
  if (match) clipTime.textContent = 'Clip  ' + ((Number(match[1]) - 154) / 15 + .9).toFixed(2) + ' s';
}
footage.addEventListener('load', syncClipTime);
if (footage.complete) syncClipTime();
function updateOpening(p) {
  const fade = smoothstep(range(p, .015, .19));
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
  if (portrait.matches) {
    const pullBack = smoothstep(range(p, .015, .35));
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

const views = all('.views a');
let view = -1;
let explodedOpacity = 0;
let sectionOpacity = 0;
function alignCallouts() {
  const frame = assemblyImage.complete && assemblyImage.currentSrc.match(/\/(\d+)\.webp/);
  const displayed = frame ? Number(frame[1]) : 0;
  labels.style.opacity = displayed >= 36 && displayed <= 44 ? explodedOpacity : 0;
  sectionLabels.style.opacity = displayed === 105 ? sectionOpacity : 0;
}
assemblyImage.addEventListener('load', alignCallouts);
function updateEngine(p) {
  const frame = p < .28 ? 1 + Math.round(39 * p / .28)
    : p < .70 ? 40 + Math.round(33 * range(p, .425, .70))
    : 73 + Math.round(32 * range(p, .70, .90));
  engineFrame(frame);
  // Give the assembled engine more space on phones, pulling out before separation.
  if (mobile.matches && portrait.matches) {
    assemblyImage.style.setProperty('--detail', 1 + .37 * (1 - smoothstep(range(p, 0, .215))));
  } else assemblyImage.style.removeProperty('--detail');
  explodedOpacity = range(p, .249, .28) * (1 - range(p, .425, .46));
  sectionOpacity = range(p, .90, .925);
  alignCallouts();
  const next = p >= .715 ? 2 : p > .16 && p < .60 ? 1 : 0;
  if (view === next) return;
  view = next;
  for (const link of views) link.removeAttribute('aria-current');
  views[view].setAttribute('aria-current', 'true');
  engineNote.textContent = [overview,
    'The stainless steel manifold and injector sit behind the copper cowl and aerospike.',
    'In cross section, the injector passages open into the ring-shaped chamber around the aerospike.'][view];
  assemblyImage.alt = ['Assembled DEIMOS engine', assemblyAlt,
    'Longitudinal section through the manifold, injector passages, chamber and copper aerospike'][view];
}
const photos = milestones.map(article => {
  const figure = article.querySelector('figure').cloneNode(true);
  photoStack.append(figure);
  return figure;
});
let activeChapter, activePhoto = -1;
let ticking = false;
let previousTime = 0;
let openingPose, enginePose;
function schedule() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(update);
}
// Only ease the two image sequences. The document always tracks native scrolling.
function follow(current, target, dt) {
  if (current == null || Math.abs(target-current) > .2) return target;
  const step = target + (current-target) * Math.exp(-dt/58);
  if (Math.abs(step-target) < .00035) return target;
  schedule();
  return step;
}
function update(time) {
  ticking = false;
  const elapsed = time - previousTime;
  const dt = elapsed > 100 ? 16 : Math.max(1, Math.min(64, elapsed));
  previousTime = time;
  const height = innerHeight;
  const scroll = scrollY;
  const total = document.documentElement.scrollHeight - height;
  const first = opening.getBoundingClientRect();
  const second = assembly.getBoundingClientRect();
  pinned = null;
  if (!reduced.matches) {
    if (first.top < 0 && first.bottom >= layout.stageHeight) {
      pinned = {track: opening, fraction: -first.top / (first.height - layout.stageHeight)};
    } else if (second.top <= 0 && second.bottom >= layout.engineHeight) {
      pinned = {track: assembly, fraction: -second.top / (second.height - layout.engineHeight)};
    }
  }
  const active = chapters.filter(({section}) => section.getBoundingClientRect().top < height * .48).pop();
  // Keep the active story aligned with its photo, including on tall tablets.
  const focusLine = Math.min(height * .56, layout.bar + layout.stageHeight * .05 + photoStack.offsetHeight / 2);
  const photo = !mobile.matches && !reduced.matches
    ? Math.max(0, milestones.filter(a => a.getBoundingClientRect().top < focusLine).length - 1) : -1;
  nav.classList.toggle('scrolled', scroll > 32);
  progress.style.transform = 'scaleX(' + range(scroll, 0, total) + ')';
  if (activeChapter !== active) {
    activeChapter?.link.removeAttribute('aria-current');
    active?.link.setAttribute('aria-current', 'location');
    activeChapter = active;
  }
  if (activePhoto !== photo) {
    photos.forEach((figure, i) => {
      figure.classList.toggle('current', i === photo);
      milestones[i].classList.toggle('current', i === photo);
    });
    activePhoto = photo;
  }
  if (reduced.matches) {
    const pose = location.hash === '#cutaway' ? 1 : location.hash === '#engine' ? 0 : .35;
    if (openingPose !== 0) updateOpening(0);
    if (enginePose !== pose) updateEngine(pose);
    openingPose = 0;
    enginePose = pose;
    return;
  }
  if (first.bottom > -height * .2) {
    const target = range(-first.top, 0, first.height - layout.stageHeight);
    const next = follow(openingPose, target, dt);
    if (next !== openingPose) updateOpening(next);
    openingPose = next;
  } else if (openingPose != null) {
    standFrame(null);
    filmFrame(null);
    openingPose = null;
  }
  if (second.top < 1.5 * height && second.bottom > -.5 * height) {
    const target = range(-second.top, 0, second.height - layout.engineHeight);
    const next = follow(enginePose, target, dt);
    if (next !== enginePose) updateEngine(next);
    enginePose = next;
  } else if (enginePose != null) {
    engineFrame(null);
    sectionOpacity = explodedOpacity = 0;
    alignCallouts();
    enginePose = null;
  }
}
function setMotion() {
  document.body.classList.toggle('motion', !reduced.matches);
  if (reduced.matches) {
    engineFrame(null);
    wave.pause();
  }
  measure();
  update(performance.now());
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
  const distance = opening.offsetHeight - layout.stageHeight;
  const from = scrollY;
  const delta = opening.offsetTop + distance * .64 - from;
  const start = performance.now();
  function advance(now) {
    const t = range(now - start, 0, 2100);
    window.scrollTo({top: from + delta * smoothstep(t), behavior:'instant'});
    if (t < 1) ignitionAnimation = requestAnimationFrame(advance);
  }
  ignitionAnimation = requestAnimationFrame(advance);
});
const menu = get('.menu');
function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
}
menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
nav.addEventListener('focusout', e => {
  if (!nav.contains(e.relatedTarget)) setMenu(false);
});
mobile.addEventListener('change', () => setMenu(false));

const picks = all('.film-picker button');
const cameras = all('.cameras button');
const screenButton = get('.screen');
const posters = cameras.map((button,i) => {
  const image = i ? button.querySelector('img').cloneNode() : screenButton.querySelector('img');
  if (i) screenButton.append(image);
  image.style.opacity = i ? 0 : 1;
  button.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') preview(button.dataset.film);
  });
  button.addEventListener('focus', () => preview(button.dataset.film));
  return image;
});
let currentFilm = 'front';
function preview(name) {
  currentFilm = name;
  cameras.forEach((button, i) => {
    const active = button.dataset.film === name;
    button.setAttribute('aria-pressed', active);
    posters[i].style.opacity = active ? 1 : 0;
    if (active) {
      const title = button.querySelector('span').textContent;
      get('.screen-label').textContent = title;
      screenButton.setAttribute('aria-label', 'Play ' + title);
    }
  });
}
function playFilm(name) {
  preview(name);
  const selected = picks.find(button => button.dataset.film === name);
  get('#film-title').textContent = selected.textContent;
  picks.forEach(button => button.setAttribute('aria-pressed', button === selected));
  player.poster = 'assets/' + (name === 'front' ? 'burst' : name) + '.webp';
  player.src = 'assets/' + name + '.mp4';
  if (!dialog.open) dialog.showModal();
  player.play().catch(() => {});
}
screenButton.addEventListener('click', () => playFilm(currentFilm));
for (const btn of all('[data-film]')) btn.addEventListener('click', () => playFilm(btn.dataset.film));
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

const slider = get('.wave-buttons input');
const counter = get('.wave-buttons output');
let waveTick;
let manualPause = false;
let waveVisible = false;
let waveSource;
let requestedFrame = null;
let shownFrame = -1;
const fps = 30;
// This short clip needs random access even on static hosts without byte ranges.
// Load it once when approaching the results, leaving the opening film bandwidth.
function loadWave() {
  if (!waveSource) {
    waveSource = fetch(wave.src)
      .then(response => {
        if (!response.ok) throw new Error(response.statusText);
        return response.blob();
      })
      .then(blob => { wave.src = URL.createObjectURL(blob); })
      .catch(() => wave.load());
  }
  return waveSource;
}
function showTime(index = Math.floor(wave.currentTime * fps + .0001)) {
  const last = +slider.max;
  index = Math.min(last, index);
  if (shownFrame === index) return;
  shownFrame = index;
  slider.value = index;
  slider.style.setProperty('--frame', 100 * index / last + '%');
  counter.textContent = String(index+1).padStart(3,'0') + ' / ' + (last+1);
}
function waveState() {
  toggle.setAttribute('aria-label', wave.paused ? 'Play' : 'Pause');
  toggle.querySelector('use').setAttribute('href', wave.paused ? '#play' : '#pause');
  cancelAnimationFrame(waveTick);
  function updateTime() {
    if (requestedFrame === null) showTime();
    if (!wave.paused) waveTick = requestAnimationFrame(updateTime);
  }
  updateTime();
}
function applySeek() {
  if (requestedFrame === null || wave.readyState < 1) return;
  // Seek just inside the frame, avoiding rounding into its predecessor.
  wave.currentTime = (requestedFrame + .1) / fps;
  requestedFrame = null;
}
function seekFrame(n) {
  manualPause = true;
  wave.pause();
  const count = +slider.max + 1;
  requestedFrame = (n + count) % count;
  showTime(requestedFrame);
  loadWave().then(applySeek);
}
function setCount() {
  if (Number.isFinite(wave.duration)) slider.max = Math.round(wave.duration * fps)-1;
  applySeek();
  showTime();
}
function playWave(manual = false) {
  loadWave().then(() => {
    if (!manualPause && (manual || (waveVisible && !reduced.matches && !navigator.connection?.saveData))) {
      wave.play().catch(waveState);
    }
  });
}
setCount();
wave.addEventListener('loadedmetadata', setCount);
wave.addEventListener('play', waveState);
wave.addEventListener('pause', waveState);
slider.addEventListener('input', () => seekFrame(+slider.value));
toggle.addEventListener('click', () => {
  manualPause = !wave.paused;
  if (wave.paused) playWave(true);
  else wave.pause();
});
get('#previous').addEventListener('click', () => seekFrame(+slider.value - 1));
get('#next').addEventListener('click', () => seekFrame(+slider.value + 1));
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  if (!reduced.matches && !navigator.connection?.saveData) loadWave();
  observer.disconnect();
}, {rootMargin:'500px'}).observe(wave);
new IntersectionObserver(([entry]) => {
  waveVisible = entry.intersectionRatio >= .4;
  if (!waveVisible) wave.pause();
  else if (!reduced.matches && !manualPause && !navigator.connection?.saveData) playWave();
}, {threshold: .4}).observe(wave);
