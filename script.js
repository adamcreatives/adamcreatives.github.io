// Playback rule: every video plays silently while it is on screen.
// A click plays it from the very beginning with sound. Only one has sound at a time.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = navigator.connection?.saveData === true;
const autoplay = !reduced && !saveData;
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const clips = $$('.clip');
const dialog = document.querySelector('dialog');
const dialogPlayer = dialog.querySelector('.player');
const onScreen = new Set();
let active = null; // { clip, element } currently playing with sound

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>';

for (const clip of clips) {
  const { id, title } = clip.dataset;
  const preview = document.createElement('video');
  Object.assign(preview, { muted: true, loop: true, playsInline: true, preload: 'none', poster: `media/poster/${id}.jpg` });
  preview.setAttribute('muted', '');
  preview.setAttribute('playsinline', '');
  preview.setAttribute('aria-hidden', 'true');
  preview.tabIndex = -1;
  preview.className = 'preview';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'play';
  button.setAttribute('aria-label', `Play with sound: ${title}`);
  button.innerHTML = `<span>${ICON}${clip.closest('.grid, .stack') ? 'Play sound' : 'Play with sound'}</span>`;
  button.addEventListener('click', () => playWithSound(clip));
  clip.append(preview, button);
}

function updatePreview(clip) {
  const preview = clip.querySelector('.preview');
  if (!autoplay) return;
  const shouldPlay = onScreen.has(clip) && !document.hidden && !dialog.open && active?.clip !== clip;
  if (shouldPlay) {
    if (!preview.src) preview.src = `media/preview/${clip.dataset.id}.mp4`;
    preview.play().catch(() => {}); // blocked (low power mode): the thumbnail stays
  } else {
    preview.pause();
  }
}

const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) onScreen.add(target); else onScreen.delete(target);
    if (!isIntersecting && active?.clip === target && !dialog.open) stopSound();
    updatePreview(target);
  }
}, { threshold: 0.2 });
clips.forEach((clip) => watcher.observe(clip));
document.addEventListener('visibilitychange', () => clips.forEach(updatePreview));

function stopSound() {
  if (!active) return;
  const { clip, element } = active;
  active = null;
  if (element instanceof HTMLVideoElement) {
    element.pause();
    element.removeAttribute('src');
    element.load();
  }
  element.remove();
  clip.querySelector('.play').hidden = false;
  if (dialog.open) dialog.close();
  clips.forEach(updatePreview);
}

function playWithSound(clip) {
  stopSound();
  stopLogoSound();
  const { id, title, youtube } = clip.dataset;

  if (youtube) {
    if (location.protocol === 'file:') { window.open(`https://youtu.be/${youtube}`, '_blank', 'noopener'); return; }
    const frame = document.createElement('iframe');
    frame.className = 'full';
    frame.title = title;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1&start=0&rel=0&playsinline=1`;
    active = { clip, element: frame };
    clip.append(frame);
    clip.querySelector('.play').hidden = true;
    updatePreview(clip);
    frame.focus();
    return;
  }

  const full = document.createElement('video');
  Object.assign(full, { controls: true, playsInline: true, preload: 'auto', src: `media/video/${id}.mp4`, poster: `media/poster/${id}.jpg` });
  full.setAttribute('playsinline', '');
  full.setAttribute('aria-label', title);
  full.addEventListener('ended', stopSound);
  active = { clip, element: full };

  if (clip.classList.contains('wide')) {
    full.className = 'full waiting';
    full.addEventListener('playing', () => { full.classList.remove('waiting'); updatePreview(clip); }, { once: true });
    full.addEventListener('error', () => full.classList.remove('waiting'), { once: true });
    clip.append(full);
    clip.querySelector('.play').hidden = true;
  } else {
    dialogPlayer.append(full);
    dialog.setAttribute('aria-label', title);
    document.body.classList.add('locked');
    dialog.showModal();
    clips.forEach(updatePreview);
  }
  full.play().catch(() => full.classList.remove('waiting')); // the controls are there if a browser refuses
  full.focus({ preventScroll: true });
}

dialog.addEventListener('close', () => {
  document.body.classList.remove('locked');
  const clip = active?.clip;
  stopSound();
  clips.forEach(updatePreview);
  clip?.querySelector('.play').focus({ preventScroll: true });
});
dialog.addEventListener('click', (event) => { if (event.target === dialog || event.target.closest('.close')) dialog.close(); });

document.querySelector('[data-watch-intro]').addEventListener('click', () => {
  const clip = document.querySelector('[data-id="intro"]');
  clip.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  playWithSound(clip);
});

/* Logo animation: plays silently whenever it is on screen, rests on the finished logo, then repeats.
   A click replays it once with sound. Phones get the vertical version. */
const logo = document.querySelector('.logo-play video');
const logoName = matchMedia('(max-width: 700px)').matches ? 'logo-animation-phone' : 'logo-animation';
const LOGO_REST = 3000;
let logoVisible = false;
let logoTimer;
logo.poster = `media/poster/${logoName}.jpg`;
function stopLogoSound() { logo.muted = true; }
function playLogo() {
  clearTimeout(logoTimer);
  if (!logo.getAttribute('src')) logo.src = `media/video/${logoName}.mp4`;
  logo.currentTime = 0;
  logo.play().catch(() => {});
}
logo.addEventListener('ended', () => {
  logo.muted = true;
  clearTimeout(logoTimer);
  if (autoplay && logoVisible) logoTimer = setTimeout(playLogo, LOGO_REST);
});
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting === logoVisible) return;
  logoVisible = entry.isIntersecting;
  clearTimeout(logoTimer);
  if (!logoVisible) { logo.muted = true; logo.pause(); } else if (autoplay) playLogo();
}, { threshold: 0.35 }).observe(logo);
document.querySelector('.logo-play button').addEventListener('click', () => {
  stopSound();
  logo.muted = false;
  playLogo();
});

/* Work timeline */
const tabs = $$('[role="tab"]');
const timeline = document.querySelector('.timeline');
const scroller = document.querySelector('.timeline-scroll');
function placePlayhead() {
  const tab = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
  timeline.style.setProperty('--x', `${tab.offsetLeft + 20}px`);
}
function selectTab(tab, focus = false) {
  if (tab.getAttribute('aria-selected') !== 'true') stopSound();
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  }
  placePlayhead();
  scroller.scrollTo({ left: tab.offsetLeft - 24, behavior: reduced ? 'auto' : 'smooth' });
  if (focus) tab.focus({ preventScroll: true });
  // carry on tracing from the opened format once the strip has settled
  clearTimeout(traceTimer);
  tabs.forEach((t) => t.classList.remove('tracing'));
  traceIndex = tabs.indexOf(tab);
  traceTimer = setTimeout(traceNext, 900);
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    selectTab(tabs[(to + tabs.length) % tabs.length], true);
  });
});
new ResizeObserver(placePlayhead).observe(timeline);
document.fonts?.ready.then(placePlayhead);
$$('[data-show]').forEach((link) => link.addEventListener('click', () => selectTab(document.getElementById(`tab-${link.dataset.show}`))));

/* Trace an outline around the formats that aren't open yet, starting with Long-form */
for (const tab of tabs) {
  tab.insertAdjacentHTML('beforeend', '<svg class="trace" aria-hidden="true"><rect pathLength="100"/></svg>');
}
let traceIndex = 0;
let traceTimer;
let timelineVisible = false;
function traceNext() {
  clearTimeout(traceTimer);
  tabs.forEach((t) => t.classList.remove('tracing'));
  if (!timelineVisible || reduced) return;
  const bounds = scroller.getBoundingClientRect();
  for (let step = 1; step <= tabs.length; step++) {
    const i = (traceIndex + step) % tabs.length;
    const box = tabs[i].getBoundingClientRect();
    const middle = (box.left + box.right) / 2;
    if (tabs[i].getAttribute('aria-selected') === 'true' || middle < bounds.left || middle > bounds.right) continue;
    const wrapped = i <= traceIndex;
    traceIndex = i;
    traceTimer = setTimeout(() => {
      if (tabs[i].getAttribute('aria-selected') === 'true') { traceNext(); return; }
      tabs[i].classList.add('tracing');
      traceTimer = setTimeout(traceNext, 2150);
    }, wrapped ? 900 : 120);
    return;
  }
  traceTimer = setTimeout(traceNext, 1500);
}
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting === timelineVisible) return;
  timelineVisible = entry.isIntersecting;
  if (timelineVisible) traceIndex = 0;
  traceNext();
}, { threshold: 0.6 }).observe(scroller);

/* Hook word: lead, customer, client. Holds, glitches, then settles on the next word */
const word = document.querySelector('.switch');
const words = word.dataset.words.split(',');
const NOISE = 'abdeknrstuxz#%&/<>*+=?_01';
const HOLD = 1900;
const GLITCH = 750;
let wordIndex = 0;
let wordTimer;
function show(text) { word.textContent = text; word.dataset.text = text; }
function switchWord() {
  const from = words[wordIndex];
  wordIndex = (wordIndex + 1) % words.length;
  const to = words[wordIndex];
  const start = performance.now();
  word.classList.add('glitching');
  (function tick() {
    const progress = Math.min(1, (performance.now() - start) / GLITCH);
    if (progress === 1) {
      show(to);
      word.classList.remove('glitching');
      wordTimer = setTimeout(switchWord, HOLD);
      return;
    }
    const length = Math.round(from.length + (to.length - from.length) * Math.min(1, progress * 2));
    const settled = Math.floor(Math.max(0, (progress - 0.35) / 0.65) * to.length);
    let text = to.slice(0, settled);
    while (text.length < length) text += NOISE[Math.floor(Math.random() * NOISE.length)];
    show(text);
    wordTimer = setTimeout(tick, 65);
  })();
}
if (!reduced) {
  new IntersectionObserver(([entry]) => {
    clearTimeout(wordTimer);
    word.classList.remove('glitching');
    show(words[wordIndex]);
    if (entry.isIntersecting) wordTimer = setTimeout(switchWord, HOLD);
  }).observe(word.closest('.hook'));
}

/* Contact form: sends through Formspree (the form ID is in data-formspree in index.html).
   If sending fails, the visitor can email or copy the same message, so nothing they typed is lost. */
const EMAIL = 'adamandrewangar1010@gmail.com';
const form = document.querySelector('form');
const status = form.querySelector('.status');
const send = form.querySelector('[type="submit"]');

async function copy(text, button, done) {
  const label = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = done; } catch { button.textContent = 'Copying was blocked'; }
  setTimeout(() => { button.textContent = label; }, 2500);
}

function say(text, ...extras) {
  const line = document.createElement('p');
  line.textContent = text;
  status.replaceChildren(line, ...extras);
}

function offerEmail(name, message, text) {
  const mail = document.createElement('a');
  mail.className = 'link';
  mail.textContent = 'Send it by email';
  mail.href = `mailto:${EMAIL}?subject=${encodeURIComponent(`Video content for ${name}`)}&body=${encodeURIComponent(message)}`;
  const copyButton = document.createElement('button');
  copyButton.type = 'button';
  copyButton.className = 'link';
  copyButton.textContent = 'Copy message';
  copyButton.addEventListener('click', () => copy(message, copyButton, 'Message copied'));
  say(text, mail, copyButton);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  const data = new FormData(form);
  const value = (key) => String(data.get(key) ?? '').trim();
  const name = value('name');
  const message = `Hi Adam,\n\nWhat my business offers:\n${value('offer')}\n\nWho I want to reach:\n${value('reach') || '(not sure yet)'}\n\nWhat I want people to do after watching:\n${value('action') || '(not sure yet)'}\n\n${name}\n${value('email')}`;
  data.set('subject', `New portfolio message from ${name}`);
  send.disabled = true;
  send.textContent = 'Sending…';
  status.replaceChildren();
  try {
    const id = form.dataset.formspree;
    if (!id) throw new Error('No form ID yet');
    const response = await fetch(`https://formspree.io/f/${id}`, { method: 'POST', body: data, headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Formspree answered ${response.status}`);
    form.reset();
    say('Thanks! Your message is on its way to me. I’ll reply to your email.');
  } catch {
    offerEmail(name, message, 'Your message couldn’t be sent from here, but nothing you typed is lost. You can still reach me this way:');
  } finally {
    send.disabled = false;
    send.textContent = 'Send message';
  }
});
document.querySelector('[data-copy-email]').addEventListener('click', (event) => copy(EMAIL, event.currentTarget, 'Address copied'));

/* Client carousels: the front card changes every two seconds while on screen.
   Clicking the front card opens it and waits; choosing another card or dot stops the movement. */
const EVERY = 2000;
const viewer = document.querySelector('.viewer');
const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

$$('.stack').forEach((stack, order) => {
  const cards = $$('.card', stack);
  const name = stack.getAttribute('aria-label');
  let front = 0;
  let visible = false;
  let held = reduced;
  let timer;

  const deck = document.createElement('div');
  deck.className = 'deck';
  deck.append(...cards);
  const steer = document.createElement('div');
  steer.className = 'steer';
  const hold = document.createElement('button');
  hold.type = 'button';
  hold.className = 'hold';
  const dots = cards.map((_, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('aria-label', `Show ${i + 1} of ${cards.length}`);
    dot.innerHTML = '<i></i>';
    dot.addEventListener('click', () => { setHeld(true); show(i); });
    return dot;
  });
  steer.append(hold, ...dots);
  stack.append(deck, steer);

  function setHeld(value) {
    held = value;
    hold.innerHTML = held ? PLAY : PAUSE;
    hold.setAttribute('aria-label', `${held ? 'Play' : 'Pause'} carousel: ${name}`);
    queue();
  }
  function queue(wait = EVERY) {
    clearTimeout(timer);
    if (held || !visible) return;
    timer = setTimeout(() => {
      // wait while something is open, the page is in the background or a keyboard user is on a card
      const busy = document.hidden || dialog.open || viewer.open || deck.querySelector(':focus-visible');
      if (busy) queue(); else show(front + 1);
    }, wait);
  }
  function show(index) {
    front = (index + cards.length) % cards.length;
    cards.forEach((card, i) => {
      const step = (i - front + cards.length) % cards.length;
      card.dataset.at = step === 0 ? 'front' : step === 1 ? 'next' : step === cards.length - 1 ? 'last' : 'hidden';
      card.firstElementChild.inert = step !== 0; // a click on a card behind brings it forward
      dots[i].toggleAttribute('aria-current', step === 0);
    });
    queue();
  }

  hold.addEventListener('click', () => setHeld(!held));
  cards.forEach((card, i) => card.addEventListener('click', () => { if (i !== front) { setHeld(true); show(i); } }));
  let startX = null;
  deck.addEventListener('touchstart', (event) => { startX = event.touches[0].clientX; }, { passive: true });
  deck.addEventListener('touchend', (event) => {
    const moved = event.changedTouches[0].clientX - startX;
    if (Math.abs(moved) > 40) { event.preventDefault(); setHeld(true); show(front + (moved < 0 ? 1 : -1)); }
  });

  show(0);
  setHeld(held);
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === visible) return;
    visible = entry.isIntersecting;
    queue(EVERY + order * EVERY / 2); // the two carousels take turns
  }, { threshold: 0.35 }).observe(deck);
});

$$('.ad').forEach((ad) => ad.addEventListener('click', () => {
  const from = ad.querySelector('img');
  const to = viewer.querySelector('img');
  to.src = from.src;
  to.alt = from.alt;
  document.body.classList.add('locked');
  viewer.showModal();
}));
viewer.addEventListener('close', () => document.body.classList.remove('locked'));
viewer.addEventListener('click', (event) => { if (event.target === viewer || event.target.closest('.close')) viewer.close(); });
