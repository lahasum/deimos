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

// Each shot is one silent, short-GOP H.264 clip. Keep its compressed bytes
// locally so a scrub never triggers a range request or a frame download.
const network = navigator.connection;
const saveData = network?.saveData || network?.effectiveType?.includes('2g');
const compact = mobile.matches || navigator.deviceMemory <= 4 || network?.effectiveType === '3g';
const heroFrame = get('.hero-frame');
const heroArt = get('.hero-art');
const engineArt = get('.engine-art');
// The non-scripted page shows the exploded diagram. Start the scroll version
// assembled so the lazy poster and the first decoded frame agree.
if (!reduced.matches) assemblyImage.src = 'assets/sequence/1.webp?v=3';
const nav = get('.nav');
const footage = get('.footage');
const shutdown = get('.shutdown');
const fps = 30;

function shot(layer, file, start, frames, onDisplay) {
  const still = layer.querySelector('img');
  const source = 'assets/motion/' + file + '.mp4' + (layer === heroArt ? '?v=11' : '');
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('aria-hidden', 'true');
  video.disablePictureInPicture = true;
  layer.append(video);

  // Match the High profile and level encoded in each clip's AVC header.
  const level = file.endsWith('-768') ? '1E' : '1F';
  let url = location.protocol === 'file:' ? source : null;
  let fetching = false, failed = !video.canPlayType('video/mp4; codecs="avc1.6400' + level + '"');
  let target = null, seeking = null, shown = null, release;
  function warm() {
    if (failed || reduced.matches || saveData) return;
    if (release) { clearTimeout(release); release = 0; }
    if (fetching || video.hasAttribute('src')) return;
    if (url) {
      video.src = url;
      return;
    }
    fetching = true;
    fetch(source, {priority:layer === heroArt ? 'high' : 'low'})
      .then(response => {
        if (!response.ok) throw new Error(response.statusText);
        return response.blob();
      })
      .then(blob => {
        url = URL.createObjectURL(blob);
        fetching = false;
        if (!reduced.matches && !release) video.src = url;
      })
      .catch(() => {
        fetching = false;
        failed = true;
        if (target !== null) poster();
      });
  }
  function display(frame) {
    if (frame === shown) return;
    shown = frame;
    onDisplay?.(frame);
  }
  function poster() {
    layer.classList.remove('ready');
    if (layer === heroArt) return;
    // The landmark engine views stay usable even without a video decoder.
    const key = target >= 90 ? 105 : target >= 58 ? 73 : target >= 21 ? 40 : 1;
    const src = 'assets/sequence/' + key + '.webp?v=3';
    if (still.getAttribute('src') !== src) still.src = src;
    if (still.complete && still.naturalWidth) display(key);
  }
  if (layer !== heroArt) still.addEventListener('load', () => {
    if (!layer.classList.contains('ready')) {
      const match = still.currentSrc.match(/\/(\d+)\.webp/);
      if (match) display(Number(match[1]));
    }
  });
  function seek() {
    if (target === null || failed || reduced.matches || video.readyState < 1 || seeking !== null) return;
    if (layer === heroArt && target === 0) return;
    // One in-flight seek, with only the latest pointer/scroll position queued.
    // An interior sample avoids rounding into the preceding frame at boundaries.
    if (shown === start + target && layer.classList.contains('ready')) return;
    seeking = target;
    video.currentTime = (target + .25) / fps;
  }
  video.addEventListener('loadedmetadata', seek);
  video.addEventListener('seeked', () => {
    const frame = seeking;
    seeking = null;
    if (frame === null || target === null || reduced.matches || (layer === heroArt && target === 0)) return;
    layer.classList.add('ready');
    display(start + frame);
    seek();
  });
  video.addEventListener('error', () => {
    failed = true;
    if (target !== null) poster();
  });
  function show(index) {
    const next = Math.max(0, Math.min(frames - 1, index));
    if (target === next) return;
    target = next;
    if (failed || saveData || reduced.matches) return poster();
    warm();
    if (layer === heroArt && target === 0) {
      layer.classList.remove('ready');
      shown = null;
      return;
    }
    if (!layer.classList.contains('ready') && video.readyState < 2) poster();
    seek();
  }
  function sleep() {
    if (release) return;
    target = null;
    shown = null;
    if (!fetching && !video.hasAttribute('src')) return;
    release = setTimeout(() => {
      if (video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
      shown = seeking = null;
      layer.classList.remove('ready');
      // Keep the small Blob URL for the lifetime of this page, drop the decoder.
    }, 2500);
  }
  return {show, warm, sleep};
}

// One continuous orbit and dissolve. Opening frame 82 is C0064 frame 412,
// the first flash. The full-length recording is only fetched on play.
const lastOpeningFrame = 189; // C0064 frame 519, after the plume has cleared
const filmStart = 77;
const orbitEnd = 72 / lastOpeningFrame;
const openingFilm = shot(heroArt, compact ? 'opening-768' : 'opening-1152', 0, lastOpeningFrame + 1, frame => {
  if (frame >= filmStart) clipTime.textContent = 'Clip  ' + ((frame + 330) / 29.97).toFixed(2) + ' s';
});
let engineShown;
const engine = shot(engineArt, compact ? 'engine-768' : 'engine-1152', 1, 105, frame => {
  engineShown = frame;
  alignCallouts();
});

let layout;
let pinned;
function measure() {
  const height = opening.firstElementChild.offsetHeight;
  const width = opening.clientWidth;
  const bar = nav.offsetHeight;
  const room = intro.offsetTop - bar;
  const rotated = layout && layout.portrait !== portrait.matches;
  const changed = !layout || rotated || layout.width !== width || layout.stageHeight !== height ||
    layout.room !== room || layout.bar !== bar || layout.reduced !== reduced.matches;
  const introHeight = Math.max(1, Math.min(height * .61, width * .98, room * 1.16));
  const filmHeight = Math.min(height * .63, width * .94);
  const baseHeight = Math.min(introHeight, filmHeight);
  const baseWidth = Math.max(width, baseHeight * 16 / 9);
  const crop = Math.max(0, Math.min(height, width * .62) * 16 / 9 - width);
  const top = bar + Math.max(0, (room - introHeight) * .55);
  const filmTop = (height - filmHeight) / 2;
  // All layout reads happen here. Sticky stage playback only needs scrollY.
  const pageTop = el => el.getBoundingClientRect().top + scrollY;
  layout = {
    introHeight, filmHeight, stageHeight:height, width, room, bar, top, filmTop, baseHeight, baseWidth,
    reduced:reduced.matches, portrait:portrait.matches, offset:width * .086 + crop * .327,
    total:document.documentElement.scrollHeight, photoMiddle:bar + height * .05 + photoStack.offsetHeight / 2,
    chapters:chapters.map(({section}) => pageTop(section)), photos:milestones.map(pageTop),
    openingTop:pageTop(opening), openingTravel:opening.offsetHeight - height,
    engineTop:pageTop(assembly), engineTravel:assembly.offsetHeight - assemblyStage.offsetHeight
  };
  if (changed) {
    openingPose = enginePose = undefined;
    heroFrame.style.translate = heroFrame.style.transform = '';
    heroFrame.style.width = layout.portrait ? baseWidth + 'px' : '';
    heroFrame.style.height = layout.portrait ? baseHeight + 'px' : '';
    heroFrame.style.top = shade.style.top = layout.portrait ? top + 'px' : '';
    shade.style.height = layout.portrait ? introHeight + 'px' : '';
    note.style.bottom = layout.portrait ? Math.max(18, filmTop - 42) + 'px' : '';
  }
  if (rotated && pinned && !layout.reduced) {
    const { track, fraction } = pinned;
    const destination = track === opening ? layout.openingTop + layout.openingTravel * fraction
      : layout.engineTop + layout.engineTravel * fraction;
    window.scrollTo({top:destination, behavior:'instant'});
  }
  schedule();
}
function updateOpening(p) {
  const frame = lastOpeningFrame * p;
  const fade = smoothstep(range(frame, 2, 29));
  intro.style.opacity = bottom.style.opacity = shade.style.opacity = 1 - fade;
  intro.style.translate = '0 ' + (-fade * 36) + 'px';
  if (intro.inert !== (fade === 1)) intro.inert = bottom.inert = fade === 1;

  openingFilm.show(Math.round(frame));
  // Still-image dissolve for data saver, slow starts and unsupported video.
  footage.style.opacity = smoothstep(range(frame, 50, 82));
  if (frame >= filmStart && !heroArt.classList.contains('ready') && !shutdown.hasAttribute('src')) {
    shutdown.src = shutdown.dataset.src;
  }
  shutdown.style.opacity = smoothstep(range(frame, 152, 165));
  note.style.opacity = range(frame, filmStart, 84);
  if (layout.portrait) {
    const pull = smoothstep(range(p, 0, orbitEnd));
    const { introHeight, filmHeight, top, filmTop, width, baseHeight, baseWidth } = layout;
    const scale = (introHeight + pull * (filmHeight - introHeight)) / baseHeight;
    const y = (filmTop - top) * pull;
    // Track the nozzle from the right of the render to the left of the film.
    const x = (width - baseWidth * scale) * (.85 - pull * .415);
    heroFrame.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + scale + ')';
  } else {
    const pan = 1 - smoothstep(range(p, 0, orbitEnd));
    heroFrame.style.translate = layout.offset * pan + 'px 0';
  }
}

const views = all('.views a');
let view = -1;
let explodedOpacity = 0;
let sectionOpacity = 0;
function alignCallouts() {
  const displayed = engineShown;
  labels.style.opacity = displayed >= 36 && displayed <= 44 ? explodedOpacity : 0;
  sectionLabels.style.opacity = displayed === 105 ? sectionOpacity : 0;
}
function updateEngine(p) {
  const frame = p < .28 ? 1 + Math.round(39 * p / .28)
    : p < .70 ? 40 + Math.round(33 * range(p, .425, .70))
    : 73 + Math.round(32 * range(p, .70, .90));
  engine.show(frame - 1);
  // Give the assembled engine more space on phones, pulling out before separation.
  if (mobile.matches && portrait.matches) {
    engineArt.style.setProperty('--detail', 1 + .37 * (1 - smoothstep(range(p, 0, .215))));
  } else engineArt.style.removeProperty('--detail');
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
let openingVelocity = 0;
function schedule() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(update);
}
// Light damping for wheel steps, with no catch-up delay after large jumps.
function follow(current, target, dt) {
  if (current == null || Math.abs(target - current) > .115) return target;
  const step = target + (current - target) * Math.exp(-dt / 26);
  if (Math.abs(step - target) < .001) return target;
  schedule();
  return step;
}
// A critically damped spring spreads individual wheel notches over several
// paints. Skip the catch-up entirely for page jumps or restored positions.
function followOpening(current, target, dt) {
  const delta = target - current;
  if (current == null || Math.abs(delta) > .26 || Math.abs(delta) < .0008) {
    openingVelocity = 0;
    return target;
  }
  if (openingVelocity * delta < 0) openingVelocity = 0;
  const ms = Math.min(dt, 18);
  const rate = 1 / 27;
  const decay = Math.exp(-rate * ms);
  const drift = (openingVelocity - delta * rate) * ms;
  openingVelocity = (openingVelocity - drift * rate) * decay;
  const next = target + (drift - delta) * decay;
  if ((target - next) * delta <= 0) {
    openingVelocity = 0;
    return target;
  }
  schedule();
  return next;
}
function lastPassed(tops, line) {
  let i = tops.length - 1;
  while (i >= 0 && tops[i] > line) i--;
  return i;
}
function update(time) {
  ticking = false;
  const dt = Math.max(1, Math.min(34, time - previousTime));
  previousTime = time;
  const scroll = scrollY;
  const height = innerHeight;
  const { openingTop, openingTravel, engineTop, engineTravel, stageHeight } = layout;
  const active = chapters[lastPassed(layout.chapters, scroll + height * .48)];
  const focusLine = Math.min(height * .56, layout.photoMiddle);
  const photo = !mobile.matches && !layout.reduced
    ? Math.max(0, lastPassed(layout.photos, scroll + focusLine)) : -1;
  nav.classList.toggle('scrolled', scroll > 32);
  progress.style.transform = 'scaleX(' + range(scroll, 0, layout.total - height) + ')';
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
  pinned = null;
  if (layout.reduced) {
    const pose = location.hash === '#cutaway' ? 1 : location.hash === '#engine' ? 0 : .35;
    if (openingPose !== 0) updateOpening(0);
    if (enginePose !== pose) updateEngine(pose);
    openingPose = 0;
    enginePose = pose;
    return;
  }
  const first = scroll - openingTop;
  if (first <= openingTravel + stageHeight * 1.15) {
    const target = range(first, 0, openingTravel);
    if (first > 0 && first <= openingTravel) pinned = {track:opening, fraction:target};
    const next = followOpening(openingPose, target, dt);
    if (next !== openingPose) updateOpening(next);
    openingPose = next;
  } else if (openingPose !== null) {
    openingFilm.sleep();
    openingPose = null;
  }
  const second = scroll - engineTop;
  if (second > -height * 1.8 && second < engineTravel + stageHeight * 1.35) {
    const target = range(second, 0, engineTravel);
    if (second >= 0 && second <= engineTravel) pinned = {track:assembly, fraction:target};
    const next = follow(enginePose, target, dt);
    if (next !== enginePose) updateEngine(next);
    enginePose = next;
  } else if (enginePose !== null) {
    engine.sleep();
    sectionOpacity = explodedOpacity = 0;
    alignCallouts();
    enginePose = null;
  }
}
function setMotion() {
  document.body.classList.toggle('motion', !reduced.matches);
  if (reduced.matches) {
    openingFilm.sleep();
    engine.sleep();
    wave.pause();
  }
  measure();
  update(performance.now());
}
addEventListener('scroll', schedule, {passive:true});
addEventListener('resize', measure);
addEventListener('pageshow', measure);
addEventListener('hashchange', schedule);
document.fonts.ready.then(measure);
const sizes = new ResizeObserver(measure);
for (const el of [intro, document.body, nav, ...document.querySelectorAll('main > section')]) sizes.observe(el);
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
  openingFilm.warm();
  const from = lastOpeningFrame * range(scrollY - layout.openingTop, 0, layout.openingTravel);
  const approach = 1650;
  const start = performance.now();
  function advance(now) {
    if (reduced.matches) return;
    // Ease into the camera move, then follow the recording at its own pace.
    const elapsed = now - start;
    const t = range(elapsed, 0, approach);
    const frame = elapsed < approach
      ? from + (filmStart - from) * smoothstep(t) + (t - 1) * t * t * approach * fps / 1000
      : filmStart + (elapsed - approach) * fps / 1000;
    const progress = Math.min(1, frame / lastOpeningFrame);
    window.scrollTo({top:layout.openingTop + layout.openingTravel * progress, behavior:'instant'});
    if (progress < 1) ignitionAnimation = requestAnimationFrame(advance);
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
let currentFilm = cameras[0].dataset.film;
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
  const openingView = name === 'front';
  if (!openingView) preview(name);
  get('.film-picker').hidden = openingView;
  const selected = picks.find(button => button.dataset.film === name);
  get('#film-title').textContent = openingView ? 'Front view' : selected.textContent;
  picks.forEach(button => button.setAttribute('aria-pressed', button === selected));
  const file = openingView ? 'c0064' : name;
  const size = openingView || name === 'plume' ? (compact || saveData ? '-small' : '-hd') : '';
  player.poster = 'assets/' + file + '.webp';
  player.src = 'assets/' + file + size + '.mp4';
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
const frameCallbacks = typeof wave.requestVideoFrameCallback === 'function';
let manualPause = false;
let waveVisible = false;
let waveSource;
let requestedFrame = null;
let shownFrame = -1;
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
  if (waveTick != null) {
    if (frameCallbacks) wave.cancelVideoFrameCallback(waveTick);
    else cancelAnimationFrame(waveTick);
    waveTick = null;
  }
  function updateTime(now, frame) {
    if (requestedFrame === null) showTime(frame && Math.round(frame.mediaTime * fps));
    if (!wave.paused) waveTick = frameCallbacks
      ? wave.requestVideoFrameCallback(updateTime) : requestAnimationFrame(updateTime);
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
    if (!manualPause && (manual || (waveVisible && !reduced.matches && !saveData))) {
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
  if (!reduced.matches && !saveData) loadWave();
  observer.disconnect();
}, {rootMargin:'500px'}).observe(wave);
new IntersectionObserver(([entry]) => {
  waveVisible = entry.intersectionRatio >= .4;
  if (!waveVisible) wave.pause();
  else if (!reduced.matches && !manualPause && !saveData) playWave();
}, {threshold: .4}).observe(wave);
