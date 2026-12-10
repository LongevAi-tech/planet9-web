// Planet 9 — "Detected, not seen." · interface, scroll and catalogue.
import { createGL } from './gl.js';
import { CASES } from './data.js';

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const pad = (n, l = 2) => String(n).padStart(l, '0');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = matchMedia('(pointer: coarse)').matches;
const root = document.documentElement;

const TAG = { arch: 'ARCH', interior: 'INTERIOR', industrial: 'INDUSTRIAL', graphic: 'GRAPHIC', web: 'APP/WEB', xr: 'VR · AR' };
const img = (id) => `img/cases/${id}.jpg`;
const coord = (c) => `${Math.abs(c.lat).toFixed(4)}°${c.lat >= 0 ? 'N' : 'S'} · ${Math.abs(c.lon).toFixed(4)}°${c.lon >= 0 ? 'E' : 'W'}`;
const count = (t) => CASES.filter(c => c.tags.includes(t)).length;

/* ================= sound (optional, off by default) ================= */
const snd = { on: false, ctx: null, g: null };
function sndToggle() {
  snd.on = !snd.on;
  const b = $('#snd'); b.setAttribute('aria-pressed', snd.on); b.textContent = snd.on ? 'Sound on' : 'Sound off';
  if (snd.on && !snd.ctx) {
    const C = new (window.AudioContext || window.webkitAudioContext)(); snd.ctx = C;
    snd.g = C.createGain(); snd.g.gain.value = 0; snd.g.connect(C.destination);
    [55, 82.4, 110.3].forEach((f, i) => { const o = C.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = C.createGain(); g.gain.value = [.5, .28, .12][i]; o.connect(g).connect(snd.g); o.start(); });
    const l = C.createOscillator(); l.frequency.value = .13; const lg = C.createGain(); lg.gain.value = .012; l.connect(lg).connect(snd.g.gain); l.start();
  }
  if (snd.ctx) { snd.ctx.resume(); snd.g.gain.linearRampToValueAtTime(snd.on ? .05 : 0, snd.ctx.currentTime + .6); }
}
function blip(f = 1900, d = .035, v = .05) {
  if (!snd.on || !snd.ctx) return;
  const C = snd.ctx, o = C.createOscillator(), g = C.createGain(); o.type = 'square'; o.frequency.value = f;
  g.gain.setValueAtTime(v, C.currentTime); g.gain.exponentialRampToValueAtTime(.0001, C.currentTime + d);
  o.connect(g).connect(C.destination); o.start(); o.stop(C.currentTime + d + .01);
}
$('#snd').addEventListener('click', sndToggle);

/* ================= pointer + lens ================= */
const P = { x: innerWidth * .7, y: innerHeight * .45, tx: innerWidth * .7, ty: innerHeight * .45, moved: false, last: 0 };
const lensR = () => (innerWidth < 760 ? 92 : Math.min(170, Math.max(120, innerWidth * .085)));
addEventListener('pointermove', (e) => { P.tx = e.clientX; P.ty = e.clientY; P.moved = true; P.last = performance.now(); }, { passive: true });
addEventListener('pointerdown', (e) => { P.tx = e.clientX; P.ty = e.clientY; P.moved = true; P.last = performance.now(); }, { passive: true });
const lensTag = $('#lensTag');
const lensImgs = new Set();
const lio = new IntersectionObserver((es) => es.forEach(e => e.isIntersecting ? lensImgs.add(e.target) : lensImgs.delete(e.target)));
$$('.lensimg').forEach(el => lio.observe(el));

/* ================= WebGL ================= */
const gl = createGL($('#gl'), { coarse: COARSE });

/* ================= preloader ================= */
const pre = { done: 0, total: 0, shown: 0, log: [] };
const preLog = (s) => { pre.log.push(s); $('#preLog').textContent = pre.log.slice(-3).join('\n'); };
const task = (label, p) => { pre.total++; return Promise.resolve(p).catch(() => { }).then(() => { pre.done++; preLog(`> ${label} … OK`); }); };
const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = i.onerror = res; i.src = src; });
const boot = Promise.all([
  task('FONTS / ARCHIVO · JETBRAINS MONO', document.fonts.ready.then(() => Promise.all([document.fonts.load('800 extra-condensed 40px Archivo'), document.fonts.load('400 11px "JetBrains Mono"')]))),
  task('OBJECT P-09 / ISOTYPE GEOMETRY', gl.loadIso('img/isotipo.svg')),
  task('PLATE 01 / SPACE', loadImg('img/posts/S01-space.jpg')),
  task('PLATE 01 / SPACE · INFRARED', loadImg('img/posts/S01-space-thermal.jpg')),
  task('PLATE 02 / OBJECT', loadImg('img/posts/S02-object.jpg')),
  task('CATALOGUE / 20 OBJECTS', loadImg(img(CASES[0].imgs[0]))),
  task('INSTRUMENT / CALIBRATION', new Promise(r => setTimeout(r, RM ? 100 : 1500))),
]);
function preTick() {
  const target = pre.total ? pre.done / pre.total * 100 : 0;
  pre.shown = Math.min(target, pre.shown + Math.max(.6, (target - pre.shown) * .12));
  $('#preNum').textContent = pad(Math.floor(pre.shown), 3);
  $('#preBar').style.transform = `scaleX(${pre.shown / 100})`;
  if (pre.shown < 100) requestAnimationFrame(preTick); else preExit();
}
requestAnimationFrame(preTick);
let started = false;
function preExit() {
  boot.then(() => {
    gl.drawType();
    preLog('> SIGNAL ACQUIRED');
    const tl = gsap.timeline({ onComplete: () => { $('#pre').remove(); } });
    tl.to('.pre__count', { yPercent: -18, opacity: 0, duration: .6, ease: 'power3.in', delay: .25 })
      .to('#pre', { clipPath: 'inset(0 0 100% 0)', duration: .9, ease: 'expo.inOut' }, '-=.2')
      .add(() => { document.body.classList.remove('is-loading'); start(); }, '-=.75');
  });
}

/* ================= text splitting ================= */
$$('.split').forEach(el => { el.innerHTML = [...el.textContent].map(c => `<span class="ch">${c === ' ' ? '&nbsp;' : c}</span>`).join(''); });

/* ================= smooth scroll ================= */
let lenis = null;
if (!RM && Lenis) {
  lenis = new Lenis({ lerp: .09, wheelMultiplier: 1 });
  lenis.on('scroll', ScrollTrigger.update);
  lenis.stop();
}
const scrollToEl = (el) => { if (lenis) lenis.scrollTo(el, { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) }); else el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); };
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const t = $(a.getAttribute('href')); if (!t) return;
  e.preventDefault(); if (document.body.classList.contains('is-case')) closeCase(true);
  scrollToEl(t); blip(1200);
});

/* ================= units / terraforming ================= */
const UNITS = [
  { k: 'ARCH', tag: 'arch', name: 'Architecture & Spaces', desc: 'Architecture, remodels, interiors, corporate & retail spaces, showrooms, booths, brand spaces.', surf: 'SURFACE: EXTRUDED CITY' },
  { k: 'INDUSTRIAL', tag: 'industrial', name: 'Industrial Design', desc: 'Product development, concept, modeling, digital prototyping, product–space integration.', surf: 'SURFACE: FACETED OBJECT' },
  { k: 'GRAPHIC', tag: 'graphic', name: 'Brand & Graphic Design', desc: 'Branding, naming, visual identity, graphic systems, editorial, interfaces, environmental graphics.', surf: 'SURFACE: PATTERN + TYPE' },
  { k: 'WEB', tag: 'web', name: 'Digital Experiences', desc: 'Websites, web apps, applications, UX/UI, WebGL, Web3D, 3D viewers, interactive platforms.', surf: 'SURFACE: WIREFRAME + DATA' },
  { k: 'VR / AR', tag: 'xr', name: 'Immersive & Interactive', desc: 'VR, AR, virtual tours, digital twins, Unity, Blender, animation, game engines.', surf: 'SURFACE: INSIDE-OUT' },
];
UNITS.forEach(u => { u.n = count(u.tag); });
const terList = $('#terList');
terList.innerHTML = UNITS.map((u, i) => `<li data-i="${i}"><span>${pad(i + 1)}</span><span>${u.k}</span><span>${pad(u.n)} ${u.n === 1 ? 'PROJECT' : 'PROJECTS'}</span></li>`).join('');
const terEl = $('#units');
terList.addEventListener('click', (e) => {
  const li = e.target.closest('li'); if (!li) return;
  const r = terEl.getBoundingClientRect(), top = scrollY + r.top, span = r.height - innerHeight;
  const y = top + span * ((+li.dataset.i + .5) / 5);
  if (lenis) lenis.scrollTo(y, { duration: 1.2 }); else scrollTo(0, y);
});
let terI = -1;
function setUnit(i) {
  if (i === terI) return; terI = i; const u = UNITS[i];
  $$('li', terList).forEach((li, k) => li.classList.toggle('on', k === i));
  $('#terTag').textContent = `UNIT ${pad(i + 1)} / ${u.k} / ${pad(u.n)} ${u.n === 1 ? 'PROJECT' : 'PROJECTS'} — ${u.surf}`;
  const nm = $('#terName'), ds = $('#terDesc');
  nm.textContent = u.name; ds.textContent = u.desc;
  if (!RM) { gsap.fromTo(nm, { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .6, ease: 'expo.out' }); gsap.fromTo(ds, { opacity: 0 }, { opacity: 1, duration: .6, delay: .1 }); }
  blip(900 + i * 180, .05);
}

/* ================= catalogue ================= */
const cat = { sel: 0, filter: 'all', hover: false, spin: 1, view: 'orbit' };
// filters
const fl = $('#catFlt');
fl.innerHTML = [['all', 'ALL', CASES.length], ...Object.keys(TAG).map(t => [t, TAG[t], count(t)])]
  .map(([t, l, n]) => `<button type="button" data-f="${t}" aria-pressed="${t === 'all'}">${l}<sup>${pad(n)}</sup></button>`).join('');
const passes = (c) => cat.filter === 'all' || c.tags.includes(cat.filter);
fl.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  cat.filter = b.dataset.f; $$('button', fl).forEach(x => x.setAttribute('aria-pressed', x === b));
  obs.forEach((o, i) => o.el.classList.toggle('dim', !passes(CASES[i])));
  $$('#lstB li').forEach((li, i) => { li.hidden = !passes(CASES[i]); });
  $('#catCount').textContent = pad(CASES.filter(passes).length);
  if (!passes(CASES[cat.sel])) select(CASES.findIndex(passes));
  blip(1500);
});
// orbit objects
const RINGS = [{ r: .15, n: 3, s: .055 }, { r: .26, n: 5, s: -.04 }, { r: .37, n: 6, s: .028 }, { r: .48, n: 6, s: -.02 }];
const obs = []; const orbObjs = $('#orbObjs'), orbMap = $('#orbMap');
{ let i = 0; RINGS.forEach((rg, ri) => { for (let k = 0; k < rg.n && i < CASES.length; k++, i++) {
  const c = CASES[i], el = document.createElement('button'); el.type = 'button'; el.className = 'ob'; el.dataset.i = i;
  el.setAttribute('aria-label', `${c.id} — ${c.title}`); el.innerHTML = `<i></i><span>${c.id}</span>`;
  orbObjs.appendChild(el); obs.push({ el, ring: rg, a: k / rg.n * Math.PI * 2 + ri * .7 });
} }); }
orbObjs.addEventListener('pointerover', (e) => { const b = e.target.closest('.ob'); if (b) select(+b.dataset.i); });
orbObjs.addEventListener('focusin', (e) => { const b = e.target.closest('.ob'); if (b) select(+b.dataset.i); });
orbObjs.addEventListener('click', (e) => { const b = e.target.closest('.ob'); if (!b) return; if (COARSE && +b.dataset.i !== cat.sel) { select(+b.dataset.i); return; } select(+b.dataset.i); openCase(+b.dataset.i, e.clientX, e.clientY); });
orbMap.addEventListener('pointerenter', () => { cat.hover = true; }); orbMap.addEventListener('pointerleave', () => { cat.hover = false; });
let orbIn = false; new IntersectionObserver((es) => { orbIn = es[0].isIntersecting; }).observe(orbMap);
let orbT = 0;
function orbFrame(dt) {
  if (!orbIn || cat.view !== 'orbit') return;
  cat.spin = lerp(cat.spin, cat.hover ? 0 : 1, .06); orbT += dt * cat.spin;
  const w = orbMap.clientWidth, h = orbMap.clientHeight;
  obs.forEach(o => { const a = o.a + orbT * o.ring.s * (RM ? 0 : 1) * 6; o.el.style.transform = `translate3d(${(w * (.5 + Math.cos(a) * o.ring.r)).toFixed(1)}px,${(h * (.5 + Math.sin(a) * o.ring.r)).toFixed(1)}px,0)`; });
}
function playRv(box, pic, src, alt) {
  box.classList.remove('on');
  const go = () => { void box.offsetWidth; box.classList.add('on'); };
  if (pic.getAttribute('src') === src) return go();
  pic.onload = go; pic.src = src; if (alt != null) pic.alt = alt;
}
function select(i) {
  if (i < 0) return; const first = cat.sel === i && $('#retId').textContent;
  cat.sel = i; const c = CASES[i]; if (first) return;
  obs.forEach((o, k) => o.el.classList.toggle('on', k === i));
  playRv($('#retImg'), $('#retPic'), img(c.imgs[0]), `${c.title} — ${c.sub}`);
  $('#retId').textContent = `${c.id} · [${c.cc}]`; $('#retT').textContent = c.title; $('#retS').textContent = c.sub;
  $('#retLoc').textContent = c.loc; $('#retCo').textContent = coord(c); $('#retTags').textContent = c.tags.map(t => TAG[t]).join(' · ');
  blip(2100, .02);
}
$('#retOpen').addEventListener('click', (e) => openCase(cat.sel, e.clientX, e.clientY));
// list
const lstB = $('#lstB'), peek = $('#peek'), peekPic = $('#peekPic');
lstB.innerHTML = CASES.map((c, i) => `<li tabindex="0" data-i="${i}"><span class="id mono">${c.id}</span><span class="t">${c.title}<small>${c.sub}</small></span><span class="loc mono">${c.loc}</span><span class="tg mono">${c.tags.map(t => TAG[t]).join(' · ')}</span><span class="ar" aria-hidden="true">→</span></li>`).join('');
lstB.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) openCase(+li.dataset.i, e.clientX, e.clientY); });
lstB.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const li = e.target.closest('li'); if (!li) return; e.preventDefault(); const r = li.getBoundingClientRect(); openCase(+li.dataset.i, r.left + r.width / 2, r.top + r.height / 2); });
lstB.addEventListener('pointerover', (e) => { const li = e.target.closest('li'); if (!li || COARSE) return; const c = CASES[+li.dataset.i]; peek.classList.add('show'); playRv(peek, peekPic, img(c.imgs[0]), ''); blip(2100, .02); });
lstB.addEventListener('pointerleave', () => peek.classList.remove('show'));
// view toggle
$$('.seg button').forEach(b => b.addEventListener('click', () => {
  cat.view = b.dataset.view; $$('.seg button').forEach(x => x.setAttribute('aria-selected', x === b));
  $('#orb').hidden = cat.view !== 'orbit'; $('#lst').hidden = cat.view !== 'list'; peek.classList.remove('show');
  if (!RM) gsap.from(cat.view === 'list' ? '#lstB li:not([hidden])' : '#orb', { opacity: 0, y: 24, duration: .5, stagger: .025, ease: 'power3.out', clearProps: 'all' });
  ScrollTrigger.refresh(); blip(1500);
}));

/* ================= case / mission log ================= */
const cs = $('#cs'), csScroll = $('#csScroll'); let csI = 0, csOrigin = null;
const gio = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('on'); gio.unobserve(e.target); } }), { root: csScroll, threshold: .25 });
function fillCase(i) {
  csI = i; const c = CASES[i], n = CASES[(i + 1) % CASES.length];
  $('#csId').textContent = `${c.id} · OBJECT ${pad(i + 1)} / ${CASES.length}`;
  $('#csT').textContent = c.title; $('#csS').textContent = c.sub;
  const log = [['01 / BRIEF', c.sub, 'w2'], ['02 / BUILD', c.scope, 'w2'], ['03 / UNIT', c.tags.map(t => TAG[t]).join(' · ')], ['04 / LOCATION', c.loc], ['05 / COORD', coord(c)]];
  log.push(['06 / RESULT', c.url ? `<a href="${c.url}" target="_blank" rel="noopener">Visit it live ↗</a>` : 'Delivered. Details on request.']);
  $('#csLog').innerHTML = log.map(([k, v, w]) => `<div class="${w || ''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#csGal').innerHTML = c.imgs.slice(1).map((id, k) => `<div class="rv"><img src="${img(id)}" alt="${c.title} — view ${k + 2}" loading="lazy"></div>`).join('');
  $$('#csGal .rv').forEach(el => gio.observe(el));
  $('#csNextT').textContent = n.title;
  csScroll.scrollTop = 0;
  playRv($('#csHero'), $('#csPic'), img(c.imgs[0]), `${c.title} — ${c.sub}`);
}
function openCase(i, x = innerWidth / 2, y = innerHeight / 2) {
  if (i < 0) return; csOrigin = document.activeElement; fillCase(i);
  $('#csHero').classList.remove('on');
  cs.hidden = false; cs.classList.add('open'); document.body.classList.add('is-case'); lenis && lenis.stop(); peek.classList.remove('show');
  blip(520, .18, .06);
  const done = () => { $('#csHero').classList.add('on'); $('#csX').focus({ preventScroll: true }); };
  if (RM) { cs.style.clipPath = 'none'; done(); return; }
  gsap.fromTo(cs, { clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.hypot(innerWidth, innerHeight)}px at ${x}px ${y}px)`, duration: 1.05, ease: 'expo.inOut', onComplete: done });
  gsap.from('#csT', { yPercent: 60, opacity: 0, duration: 1, ease: 'expo.out', delay: .45 });
}
function closeCase(instant) {
  if (!cs.classList.contains('open')) return;
  const end = () => { cs.classList.remove('open'); cs.hidden = true; document.body.classList.remove('is-case'); lenis && lenis.start(); csOrigin && csOrigin.focus && csOrigin.focus({ preventScroll: true }); };
  if (RM || instant) { cs.style.clipPath = ''; gsap.set(cs, { clearProps: 'clipPath' }); end(); return; }
  gsap.to(cs, { clipPath: `circle(0px at ${innerWidth / 2}px ${innerHeight / 2}px)`, duration: .7, ease: 'expo.inOut', onComplete: end });
}
$('#csX').addEventListener('click', () => closeCase());
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCase(); });
$('#csNext').addEventListener('click', () => {
  if (RM) return fillCase((csI + 1) % CASES.length);
  gsap.timeline().to(csScroll, { opacity: 0, duration: .25 }).add(() => fillCase((csI + 1) % CASES.length)).to(csScroll, { opacity: 1, duration: .4 });
  blip(520, .12, .05);
});

/* ================= clocks, counters ================= */
const fmt = {}; const clk = $$('[data-tz]');
function clocks() {
  const d = new Date();
  clk.forEach(el => { const tz = el.dataset.tz; fmt[tz] = fmt[tz] || new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); el.textContent = fmt[tz].format(d); });
  fmt.slp = fmt.slp || new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  $('#hudClock').textContent = `SLP ${fmt.slp.format(d)}`;
}
clocks(); setInterval(clocks, 1000);

/* ================= form → signal ================= */
const frm = $('#frm');
frm.addEventListener('submit', (e) => {
  e.preventDefault(); const f = new FormData(frm); let ok = true;
  ['name', 'email', 'msg'].forEach(n => { const el = frm.elements[n], bad = !el.value.trim() || (n === 'email' && !/^\S+@\S+\.\S+$/.test(el.value)); el.closest('.fld').classList.toggle('err', bad); if (bad && ok) { el.focus(); ok = false; } });
  const out = $('#frmOut'); out.hidden = false;
  if (!ok) { out.textContent = 'SIGNAL INCOMPLETE — NAME, EMAIL AND MESSAGE ARE REQUIRED'; out.style.color = 'var(--orange)'; out.style.borderColor = 'var(--orange)'; return; }
  out.style.color = ''; out.style.borderColor = '';
  gl.pulse(); blip(330, .5, .06); setTimeout(() => blip(660, .4, .05), 180);
  out.textContent = 'TRANSMITTING…';
  const units = f.getAll('unit').join(', ') || 'To be defined';
  const body = [`Name: ${f.get('name')}`, `Email: ${f.get('email')}`, `Unit: ${units}`, `Budget (USD): ${f.get('budget') || 'To be defined'}`, `Target date: ${f.get('date') || 'To be defined'}`, '', f.get('msg')].join('\n');
  setTimeout(() => {
    out.textContent = 'SIGNAL ENCODED — CONFIRM “SEND” IN YOUR MAIL APP · RESPONSE WITHIN 24H';
    location.href = `mailto:moveo3d.design@gmail.com?subject=${encodeURIComponent('Signal — ' + f.get('name') + ' · ' + units)}&body=${encodeURIComponent(body)}`;
  }, RM ? 0 : 1300);
});

/* ================= start ================= */
const secs = $$('[data-sec]'); const hudSec = $('#hudSec'); let secNow = '';
const manEl = $('#manifesto'), manLines = $$('.man__l').map(el => ({ el, at: +el.dataset.at })), manNote = $('#manNote');
const sgnEl = $('#signal'); const bars = $$('#sigBars b');
const prog = (el) => { const r = el.getBoundingClientRect(); return { p: clamp(-r.top / Math.max(1, r.height - innerHeight)), in: r.top < innerHeight && r.bottom > 0, top: r.top, bottom: r.bottom }; };
let last = performance.now(), t0 = last, lensWas = null;

function tick() {
  const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; const t = (now - t0) / 1000;
  if (lenis) lenis.raf(now);
  const vh = innerHeight, sy = scrollY;
  const heroP = clamp(sy / vh), man = prog(manEl), ter = prog(terEl), sg = sgnEl.getBoundingClientRect();
  const conP = clamp(1 - sg.top / vh);

  // lens position (parks on the object until the pointer moves)
  const R = lensR();
  const terIn = ter.top < vh * .55 && ter.bottom > vh * .45;
  const idle = !P.moved || (COARSE && now - P.last > 2600);
  let park = null;
  if (idle) { park = terIn ? gl.terScreen() : (heroP < .6 || conP > .5) ? gl.isoScreen() : null; if (park && !(isFinite(park.x) && isFinite(park.y))) park = null; }
  if (park) { P.tx = park.x + Math.cos(t * .7) * R * .5; P.ty = park.y + Math.sin(t * .9) * R * .6; }
  const lensOn = started && (!idle || !!park) && !(COARSE && document.body.classList.contains('is-case'));
  if (lensOn !== lensWas) { lensWas = lensOn; root.style.setProperty('--lo', lensOn ? 1 : 0); }
  P.x = lerp(P.x, P.tx, COARSE ? .12 : .2); P.y = lerp(P.y, P.ty, COARSE ? .12 : .2);
  root.style.setProperty('--mx', P.x.toFixed(1) + 'px'); root.style.setProperty('--my', P.y.toFixed(1) + 'px'); root.style.setProperty('--lens', R + 'px');
  lensTag.textContent = `IR · X${pad(Math.round(P.x), 4)} Y${pad(Math.round(P.y), 4)}`;
  lensImgs.forEach(el => { const r = el.getBoundingClientRect(); el.style.setProperty('--ix', (P.x - r.left).toFixed(1) + 'px'); el.style.setProperty('--iy', (P.y - r.top).toFixed(1) + 'px'); });

  gl.frame({ t, px: lensOn ? P.x : -9999, py: lensOn ? P.y : -9999, lensR: R, heroP, manIn: man.in, manP: man.p, terIn, terP: ter.p, conP, nx: P.x / innerWidth - .5, ny: P.y / vh - .5 });

  // manifesto copy
  if (man.in) {
    manLines.forEach((l, i) => { const nx = manLines[i + 1]; l.el.classList.toggle('on', man.p >= l.at && (!nx || man.p < nx.at)); l.el.classList.toggle('out', !!nx && man.p >= nx.at); });
    const k = Math.round(clamp((man.p - .04) / .82) * 100);
    $('#manK').textContent = pad(k, 3);
    $('#manState').textContent = k < 35 ? 'STATE: NO SIGNAL' : k < 80 ? 'STATE: ANOMALY' : 'STATE: OBJECT DETECTED';
    const on = man.p > .62 && man.p < .99; manNote.classList.toggle('on', on);
    if (on) { const m = gl.markScreen(); manNote.style.transform = `translate3d(${Math.min(m.x + 26, innerWidth - manNote.offsetWidth - 14).toFixed(1)}px,${(m.y + (innerWidth < 760 ? 22 : -8)).toFixed(1)}px,0)`; }
  }
  // terraforming copy
  if (ter.in) { setUnit(Math.min(4, Math.floor(ter.p * 5))); $('#terBar').style.transform = `scaleX(${ter.p})`; }

  orbFrame(dt);

  // HUD
  const mid = vh * .5; let cur = secNow;
  for (const s of secs) { const r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { cur = s.dataset.sec; break; } }
  if (cur !== secNow) { secNow = cur; hudSec.textContent = `SEC ${cur}`; blip(700, .03, .03); }
  const total = clamp(sy / Math.max(1, document.documentElement.scrollHeight - vh));
  bars.forEach((b, i) => b.classList.toggle('on', total >= i / 5 - .001 && (i === 0 || total > i / 5 - .02)));
  $('#sigPct').textContent = pad(Math.round(total * 100));
  requestAnimationFrame(tick);
}
select(0);
requestAnimationFrame(tick);

function start() {
  if (started) return; started = true;
  lenis && lenis.start();
  if (RM) return;
  gsap.from('.hero .ch', { yPercent: 115, duration: 1.2, ease: 'expo.out', stagger: .035 });
  gsap.from('.hero__title .dot', { scale: 0, duration: .5, ease: 'back.out(3)', delay: .9, transformOrigin: '50% 80%' });
  gsap.from('.hero__meta span, .hero__lead, .hero__hint, .hero__scroll, .hud > *', { opacity: 0, y: 14, duration: .8, stagger: .06, delay: .5, ease: 'power3.out', clearProps: 'transform,opacity' });

  // hero title drifts apart on scroll
  gsap.to('.hero__title .ln', { xPercent: (i) => [-6, 5, -3][i], opacity: .0, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true } });
  // rises
  const rise = $$('.sh > *, .plate, .ess__map li, .ess__imgs figure, .door, .doors__core, .clocks, .crew__p, .nums li, .stu__img, .frm > *, .orb, .ft__row');
  rise.forEach(el => el.setAttribute('data-rise', ''));
  ScrollTrigger.batch(rise, { start: 'top 88%', once: true, onEnter: (b) => gsap.to(b, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: .07, overwrite: true }) });
  // parallax
  $$('[data-par]').forEach(el => { const v = +el.dataset.par; gsap.fromTo(el, { yPercent: -v }, { yPercent: v, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } }); });
  // big footer line slides
  gsap.fromTo('.ft__big', { xPercent: 8 }, { xPercent: -14, ease: 'none', scrollTrigger: { trigger: '.ft', start: 'top bottom', end: 'bottom bottom', scrub: true } });
  // counters
  $$('[data-count]').forEach(el => { const n = +el.dataset.count, o = { v: 0 }; ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: n, duration: 1.4, ease: 'power3.out', onUpdate: () => { el.textContent = Math.round(o.v); } }) }); });
  ScrollTrigger.refresh();
}
