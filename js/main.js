// Brota — jogo: barra de itens, regras (rules.js), animação (actor.js) e render (shader.js).
'use strict';

const Q = new URLSearchParams(location.search);
const PASTEL = Q.get('pastel') === '1' ? 1 : 0;
const SCALE = Q.get('q') === 'hi' ? 1 : 0.75;     // resolução interna
const BOIL_FPS = 8;                               // textura troca de "desenho" 8x/s, só enquanto algo anima
const GAME_NAME = 'Bolota';

const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
if (!gl) document.body.innerHTML = '<p style="font:16px sans-serif;padding:2em">WebGL2 indisponível.</p>';

// ---------- GL ----------
function compile(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const U = {};
// compila sem travar a página (KHR_parallel_shader_compile): a tela de carregamento continua animando
async function buildProgram() {
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const mk = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
  const vs = mk(gl.VERTEX_SHADER, BROTA_VS), fs = mk(gl.FRAGMENT_SHADER, BROTA_FS);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (par) while (!gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 30));
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw new Error((gl.getShaderInfoLog(fs) || '') + (gl.getProgramInfoLog(prog) || ''));
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  for (const n of ['uRes', 'uTime', 'uFrame', 'uSunFrame', 'uBlink', 'uPastel', 'uSquash', 'uRain', 'uSun', 'uNight',
    'uPlant', 'uStone', 'uBol', 'uBolS', 'uBolA', 'uBolB', 'uWorm', 'uCloud', 'uBee', 'uFly', 'uFruit', 'uExtra', 'uIcon', 'uCam', 'uTa', 'uFocal', 'uView'])
    U[n] = gl.getUniformLocation(prog, n);
  U.uEmo = gl.getUniformLocation(prog, 'uEmo'); U.uEmoK = gl.getUniformLocation(prog, 'uEmoK');
}

// ---------- posições da cena (iguais às do shader) ----------
const PLANT = [0.12, 1.03, -0.4];
const WORM = [-0.25, 1.0, 0.62];
const CLOUD_PARK = [-1.75, 3.35, -1.3];
const FRUIT_START = [0.42, 2.6, -0.1];

// ---------- estado ----------
let S, A, B, ACTS, busyUntil = 0, timers = [], ended = false, beeMode = null, beeT0 = 0, nowMsG = 0;
let fruit = null, force = false;   // { t0, from, to }
let mode = 'loading';              // loading · menu · play
const $ = id => document.getElementById(id);

const world = {
  PLANT, WORM,
  eatSeed() { A.plant.snap(0); A.seedY.snap(0); },
  dropFruit(b) { fruit = { t0: nowMsG, from: FRUIT_START, to: [b.pos[0], b.pos[1] + 0.02, b.pos[2] + 0.12] }; },
  emote(kind, arg) { emote(kind, arg); },
};

// ---------- expressões de massinha (balões, Zzz, notas, suor, brilhos) ----------
const KIND = { '!': 1, '?': 2, heart: 3, dots: 4, z: 5, note: 6, drop: 7, spark: 8 };
let emos = [], emitters = [];
const head = () => {
  const sc = 1 + 0.45 * B.M.bloat.v - 0.3 * B.M.scared.v;
  return [B.pos[0], B.pos[1] + B.hop + (0.27 - 0.3 * B.M.melt.v) * sc, B.pos[2]];
};
function spawn(kind, o = {}) {
  emos.push({ kind, t0: nowMsG / 1000, life: 1.4, bubble: false, scale: new Anim(0, 320, 13), rot: 0, ...o });
  if (emos.length > 6) emos.shift();
}
function emote(kind, arg) {
  const h = head();
  if (kind === '!' || kind === '?' || kind === 'heart' || kind === 'dots') {
    emos = emos.filter(e => !e.bubble);                          // um balão por vez
    spawn(kind, { bubble: true, life: kind === 'dots' ? 1.8 : 1.3, size: 0.95 });
  } else if (kind === 'notes') emitters.push({ kind: 'note', every: 0.38, until: nowMsG / 1000 + (arg || 1.5), next: 0 });
  else if (kind === 'sweat') for (const sgn of [-1, 1]) spawn('drop', { life: 0.75, size: 0.8, p0: h, v: [sgn * 0.7, 0.9, 0.1], g: 3.2, rot: -sgn * 0.6 });
  else if (kind === 'spark') for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + Math.random();
    spawn('spark', { life: 0.7, size: 0.8, p0: [h[0] + Math.cos(a) * 0.35, h[1] + 0.1 + Math.sin(a) * 0.2, h[2] + 0.1], delay: i * 0.12, spin: 4 });
  }
}
function updateEmotes(dt, now) {
  const h = head();
  // emissores contínuos: notas na dança, Zzz dormindo, suor com medo/derretida, ? correndo à noite
  for (const em of emitters) if (now >= em.next && now < em.until) {
    em.next = now + em.every;
    spawn('note', { life: 1.3, size: 0.95, p0: [h[0] + (Math.random() - 0.5) * 0.3, h[1] + 0.1, h[2] + 0.1], v: [0.15 * (Math.random() - 0.5), 0.55, 0], sway: 1 });
  }
  emitters = emitters.filter(em => now < em.until);
  const auto = (key, every, fn) => { if (now >= (updateEmotes[key] || 0)) { updateEmotes[key] = now + every; fn(); } };
  if (B.present > 0.5 && B.M.sleep.t > 0.5)
    auto('z', 0.95, () => spawn('z', { life: 2.3, size: 0.85, p0: [h[0] + 0.12, h[1] + 0.12, h[2] + 0.05], v: [0.12, 0.33, 0], sway: 1, grow: 0.7 }));
  // suor: com medo, ou enquanto derrete (já virou panqueca: para)
  if (B.present > 0.5 && (B.tremble > 0 || (B.M.melt.t > 0.5 && B.M.melt.v < 0.85))) auto('sw', 1.0, () => emote('sweat'));
  if (B.chase) auto('q', 2.4, () => emote(Math.random() < 0.5 ? '?' : '!'));

  for (const e of emos) {
    const t = now - e.t0 - (e.delay || 0);
    if (t < 0) continue;
    const ending = t > e.life - 0.22;
    e.scale.set(ending ? 0 : (e.size || 1) * (1 + (e.grow || 0) * t / e.life));
    e.scale.spring(dt);
    if (e.bubble) {
      e.pos = [h[0] + 0.27, h[1] + 0.33, h[2] + 0.05];
      e.rot = 0.12 * Math.sin(t * 6) * Math.exp(-t * 2);          // balança ao entrar
    } else {
      const v = e.v || [0, 0, 0], g = e.g || 0;
      e.pos = [e.p0[0] + v[0] * t + (e.sway ? 0.06 * Math.sin(t * 5) : 0), e.p0[1] + v[1] * t - 0.5 * g * t * t, e.p0[2] + v[2] * t];
      if (e.spin) e.rot = t * e.spin;
      else if (e.sway) e.rot = 0.25 * Math.sin(t * 4);
    }
  }
  emos = emos.filter(e => now - e.t0 - (e.delay || 0) < e.life + 0.3);
}
function emoteUniforms() {
  const a = new Float32Array(24), k = new Float32Array(24);
  emos.slice(-6).forEach((e, i) => {
    if (!e.pos) return;
    a.set([...e.pos, Math.max(0, e.scale.v)], i * 4);
    k.set([KIND[e.kind], e.rot, e.bubble ? 1 : 0, 0], i * 4);
  });
  gl.uniform4fv(U.uEmo, a); gl.uniform4fv(U.uEmoK, k);
}

const vec = (a) => a.map(x => new Anim(x));
function freshAnims() {
  A = {
    plant: new Anim(0, 70, 7), seedY: new Anim(0, 90, 8), wilt: new Anim(0), wet: new Anim(0), dry: new Anim(0),
    stone: new Anim(0), stoneY: new Anim(0, 90, 7),
    worm: new Anim(0, 140, 8), cloud: new Anim(0, 80, 8), cloudP: vec([PLANT[0], 3.3, PLANT[2]]), rain: new Anim(0),
    sun: new Anim(0, 60, 7), sunY: new Anim(0, 45, 6), night: new Anim(0), bee: new Anim(0, 90, 8),
    beeP: vec([3.2, 2.6, 1.2]), fly: vec([0, 1.7, 0, 1.4]),
  };
}


function reset() {
  if (window.Sfx) Sfx.stopAll();
  for (const t of timers) clearTimeout(t);
  timers = [];
  S = Rules.initial();
  freshAnims();
  B = new Actor();
  ACTS = makeActs(B, world);
  busyUntil = 0; ended = false; beeMode = null; fruit = null; emos = []; emitters = [];
  $('end').hidden = true;
  renderBar();
}
const later = (ms, fn) => timers.push(setTimeout(fn, ms));

// quanto tempo a cena espera para mostrar a consequência (depois da chegada do item)
const DELAY = { pedra: 750, semente: 800, nuvem: 1700, bolota: 1500, minhoca: 900, sol: 1300, abelha: 1500, vagalume: 1000 };

const isBusy = () => nowMsG < busyUntil || B.busy && !B.chase;

function place(item) {
  if (mode !== 'play' || ended || S.placed.includes(item) || (!force && isBusy())) return false;
  const [ns, events] = Rules.apply(S, item);
  S = ns;
  arrive(item);
  later(DELAY[item], () => syncTargets(events));
  busyUntil = nowMsG + DELAY[item] + 600;
  renderBar();
  if (S.placed.length === Rules.ITEMS.length) later(DELAY[item] + 400, () => whenIdle(finish));
  return true;
}
function whenIdle(fn) { if (B.busy && !B.chase) later(200, () => whenIdle(fn)); else later(900, fn); }

// a chegada do próprio item (imediata), com "boing"
function arrive(item) {
  switch (item) {
    case 'pedra': A.stone.snap(1); A.stoneY.snap(2.6).set(0); sfx('slideDown', 0.2); later(170, () => { sfx('thud'); sfx('squish'); }); break;
    case 'semente': A.plant.set(Math.max(A.plant.t, 1)); A.seedY.snap(1.6).set(0); sfx('pop'); later(150, () => sfx('boing', 1.6)); break;
    case 'bolota': B.clear(); B.play(ACTS.land()); break;
    case 'nuvem': {
      const y = S.plant >= 4 ? 3.55 : 3.2;
      A.cloudP[0].snap(-3.4); A.cloudP[1].snap(y); A.cloudP[2].snap(PLANT[2]);
      A.cloudP[0].set(PLANT[0]);
      A.cloud.snap(0.6).set(1);
      sfx('whoosh');
      later(700, () => { A.rain.set(1); Sfx.loop('rain', true); });
      later(3100, () => { A.rain.set(0); Sfx.loop('rain', false); CLOUD_PARK.forEach((x, i) => A.cloudP[i].set(x)); A.cloud.set(0.75); });
      break;
    }
    case 'minhoca': A.worm.set(1); sfx('pop'); sfx('boing', 1.3); break;
    case 'sol': A.sun.snap(1); A.sunY.snap(2.8).set(0); sfx('sunrise'); Sfx.loop('night', false); break;
    case 'abelha': sfx('buzz', 2.2); A.bee.set(1); [3.2, 2.6, 1.2].forEach((x, i) => A.beeP[i].snap(x)); beeMode = 'arrive'; beeT0 = nowMsG; break;
    case 'vagalume': A.night.set(1); sfx('whoosh'); Sfx.loop('night', true); break;
  }
}

// alvos visuais derivados do estado das regras; a Bolota recebe as ações dos eventos
function syncTargets(events) {
  const acts = events.map(e => e.act);
  const dead = S.plantDead;
  if (!acts.includes('come')) A.plant.set(['comida', 'levada', 'esmagada', 'afogada'].includes(dead) ? 0 : S.plant);
  A.wilt.set(dead === 'seca' || dead === 'murcha' ? 1 : 0);
  A.wet.set(S.wet ? 1 : 0);
  A.dry.set(S.cracked ? 1 : 0);
  A.sun.set(S.sun && !S.night ? 1 : 0);
  A.night.set(S.night ? 1 : 0);
  // espia e some só no evento em que ela vai embora; depois fica escondida
  if (acts.includes('some')) { A.worm.set(1.15); later(700, () => { A.worm.set(0); sfx('slideDown', 0.3); }); }
  else A.worm.set(S.worm === 'here' || S.worm === 'friend' ? 1 : 0);
  if (S.bee === 'pollinated') beeMode = 'orbit';
  else if (S.bee === 'gone' && beeMode === 'arrive') {
    beeMode = S.bolota && S.bolota.mood === 'bloated' ? 'sting' : 'away'; beeT0 = nowMsG;
  }
  const tree = S.plant >= 4 && !S.plantDead;
  (tree ? [PLANT[0], PLANT[1] + 1.65, PLANT[2], 0.85] : [0, 1.7, 0, 1.4]).forEach((x, i) => A.fly[i].set(x));
  // sons dos acontecimentos que não são da Bolota
  const SND = { brota: 'grow', afofa: 'grow', arvore: 'grow', poliniza: 'tada', esmaga: 'squish', leva: 'whoosh',
    racha: 'thud', murcha: 'slideDown', afunda: 'squish', seca: 'thud', encosta: 'tup', some: 'pop', vai: 'buzz' };
  for (const a of acts) if (SND[a]) sfx(SND[a]);
  if (S.bolota) for (const a of acts) if (ACTS[a]) B.play(ACTS[a]());
}

function foundEndings() { try { return JSON.parse(localStorage.getItem('brota.endings') || '[]'); } catch { return []; } }
function finish() {
  const id = Rules.ending(S);
  ended = true;
  if (id === 'boa-noite') B.play(ACTS.boanoite());
  later(id === 'boa-noite' ? 3000 : 200, () => sfx(id === 'boa-noite' ? 'win' : 'sad'));
  const got = foundEndings();
  if (!got.includes(id)) { got.push(id); try { localStorage.setItem('brota.endings', JSON.stringify(got)); } catch { /* */ } }
  const total = Object.keys(Rules.ENDINGS).length;
  later(id === 'boa-noite' ? 3200 : 300, () => {
    $('endName').textContent = I18N.ending(id);
    $('endRank').textContent = I18N.t('rank', S.good);
    // nível de cada item, na ordem em que o jogador colocou (como no GROW: "MAX" quando chega no topo)
    const lv = $('endLv'); lv.innerHTML = '';
    for (const it of S.placed) {
      const n = S.lv[it] || 0, max = Rules.MAX_LV[it];
      const d = document.createElement('div');
      d.className = n >= max ? 'max' : n === 0 ? 'zero' : '';
      d.innerHTML = `<img alt=""><b>${n >= max ? 'MAX' : 'Lv ' + n}</b>`;
      d.querySelector('img').src = ICONS[it]; d.title = I18N.item(it);
      lv.appendChild(d);
    }
    $('endInfo').textContent = `${I18N.t('score', S.good, Rules.PERFECT_GOOD)} · ${I18N.t('found', got.length, total)}`;
    $('end').hidden = false;
  });
}

// ---------- UI ----------
function renderBar() {
  const bar = document.getElementById('bar');
  bar.innerHTML = '';
  for (const it of Rules.ITEMS) {
    const b = document.createElement('button');
    b.className = 'item';
    if (ICONS[it]) { const im = new Image(); im.src = ICONS[it]; im.alt = ''; b.appendChild(im); }
    b.title = I18N.item(it); b.setAttribute('aria-label', I18N.item(it));
    if (!ICONS[it]) b.textContent = I18N.item(it);
    b.disabled = S.placed.includes(it);
    b.onclick = () => { Sfx.unlock(); if (place(it)) sfx('click'); };
    bar.appendChild(b);
  }
}
// ---------- menu, ajuda, finais, idioma ----------
function applyTexts() {
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = I18N.t(el.dataset.t); });
  const title = [...GAME_NAME].map(c => `<span>${c}</span>`).join('');
  $('menuTitle').innerHTML = title; $('loadTitle').innerHTML = title;
  document.title = GAME_NAME;
  $('helpList').innerHTML = I18N.t('help').map(l => `<li>${l}</li>`).join('');
  soundLabels();
  if (S) renderBar();
}
const SPK = '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>';
function soundLabels() {
  $('soundBtn').textContent = Sfx.muted ? I18N.t('soundOff') : I18N.t('soundOn');
  $('tSound').innerHTML = `<svg viewBox="0 0 24 24">${SPK}${Sfx.muted ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/>'}</svg>`;
  $('tLang').textContent = I18N.lang === 'pt' ? 'PT' : 'EN';
  for (const id of ['tRestart', 'tMenu', 'tHelp', 'tSound', 'tLang', 'tEnds']) { $(id).title = I18N.t(id); $(id).setAttribute('aria-label', I18N.t(id)); }
}
function toggleSound() { Sfx.unlock(); Sfx.toggleMute(); soundLabels(); }
function showPanel(id, on) { $(id).hidden = !on; if (on) sfx('pop'); }
function openGallery() {
  const got = foundEndings();
  $('galList').innerHTML = Object.keys(Rules.ENDINGS)
    .map(id => got.includes(id) ? `<div>${I18N.ending(id)}</div>` : `<div class="lock">${I18N.t('locked')}</div>`).join('');
  showPanel('galPanel', true);
}
function openHelp() {
  $('helpIcons').innerHTML = Rules.ITEMS.map(it => `<img alt="" src="${ICONS[it]}">`).join('');
  showPanel('helpPanel', true);
}
// no menu a ilha fica de fundo, com a Bolota parada piscando
function toMenu() {
  mode = 'menu'; reset();
  B.present = 1; B.yaw.snap(-0.2);
  $('menu').hidden = false; $('game').hidden = true;
}
function startGame() {
  Sfx.unlock(); reset();
  mode = 'play';
  $('menu').hidden = true; $('game').hidden = false;
}
$('playBtn').onclick = () => { sfx('click'); startGame(); };
$('helpBtn').onclick = openHelp;
$('tHelp').onclick = openHelp;
$('tEnds').onclick = openGallery;
$('tRestart').onclick = () => { sfx('click'); startGame(); };
$('tMenu').onclick = () => { sfx('click'); toMenu(); };
$('tSound').onclick = toggleSound;
$('tLang').onclick = () => { I18N.set(I18N.lang === 'pt' ? 'en' : 'pt'); applyTexts(); sfx('click'); };
$('galBtn').onclick = openGallery;
$('langBtn').onclick = () => { I18N.set(I18N.lang === 'pt' ? 'en' : 'pt'); applyTexts(); sfx('click'); };
$('soundBtn').onclick = toggleSound;
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { b.closest('.panel').hidden = true; sfx('click'); });
$('again').onclick = () => { sfx('click'); startGame(); };
$('toMenu').onclick = () => { sfx('click'); toMenu(); };
addEventListener('keydown', e => {
  Sfx.unlock();
  if (e.key === 'Escape') {
    const open = [...document.querySelectorAll('.panel')].find(p => !p.hidden);
    if (open) open.hidden = true; else if (mode === 'play') toMenu();
  }
  if ((e.key === 'r' || e.key === 'R') && mode === 'play') startGame();
  if (e.key === 'm' || e.key === 'M') toggleSound();
});
addEventListener('pointerdown', () => Sfx.unlock());

// ---------- loop ----------
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const px = innerWidth * innerHeight * dpr * dpr;
  const cap = matchMedia('(pointer: coarse)').matches ? 0.45e6 : 1.1e6;   // celular: menos pixels
  const sc = SCALE * Math.min(1, Math.sqrt(cap / (px * SCALE * SCALE)));
  canvas.width = Math.round(innerWidth * dpr * sc);
  canvas.height = Math.round(innerHeight * dpr * sc);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
addEventListener('resize', resize);

let last = performance.now() / 1000, boilFrame = 0, boilT = 0;
const blink = { v: 1, next: 2, end: 0 };
let fruitU = [0, 0, 0, 0];

function step(dt, now) {
  for (const a of [A.plant, A.seedY, A.stoneY, A.worm, A.cloud, A.sun, A.sunY, A.bee]) a.spring(dt);
  for (const a of [A.wilt, A.wet, A.dry, A.rain]) a.ease(dt, 3);
  for (const a of [A.stone, A.night]) a.ease(dt, 2.5);
  A.cloudP.forEach(a => a.ease(dt, 1.6));
  A.fly.forEach(a => a.ease(dt, 1.0));
  B.update(dt, now);
  updateEmotes(dt, now);

  // fruta caindo da árvore até a boca da Bolota
  if (fruit) {
    const u = Math.min(1, (nowMsG - fruit.t0) / 600);
    const p = fruit.from.map((x, i) => x + (fruit.to[i] - x) * (i === 1 ? u * u : u));
    fruitU = [...p, u < 1 ? 0.08 : 0];
    if (u >= 1) fruit = null;
  } else fruitU = [0, 0, 0, 0];

  // abelha
  if (beeMode) {
    const t = (nowMsG - beeT0) / 1000;
    const orbit = [PLANT[0] + Math.cos(now * 1.6) * 0.85, PLANT[1] + 1.7 + 0.15 * Math.sin(now * 3), PLANT[2] + Math.sin(now * 1.6) * 0.6];
    let tgt;
    if (beeMode === 'arrive') tgt = S.plant >= 4 && !S.plantDead ? orbit : [0.4, 2.0 + 0.1 * Math.sin(now * 6), 0.4];
    else if (beeMode === 'orbit') tgt = orbit;
    else if (beeMode === 'sting' && t < 1.0) tgt = [B.pos[0] + 0.05, B.pos[1] + B.hop + 0.3, B.pos[2] + 0.2];
    else { tgt = [-3.5, 3.2, 0.5]; if (t > 2.2) A.bee.set(0); }
    tgt.forEach((x, i) => A.beeP[i].set(x));
    A.beeP.forEach(a => a.ease(dt, 3));
  }

  if (now > blink.next) { blink.v = 0; blink.end = now + 0.15; blink.next = now + 2 + Math.random() * 3; }
  if (blink.v === 0 && now > blink.end) blink.v = 1;

  const animating = B.animating || [A.plant, A.seedY, A.stoneY, A.wilt, A.dry, A.worm, A.cloud, A.sunY].some(a => a.busy);
  if (animating) { boilT += dt; if (boilT >= 1 / BOIL_FPS) { boilT = 0; boilFrame++; } }
  // ronco enquanto a Bolota dorme
  Sfx.loop('snore', B.present > 0.5 && B.M.sleep.t > 0.5);
}

function draw(now) {
  const f = (n, ...v) => gl[`uniform${v.length}f`](U[n], ...v);
  f('uRes', canvas.width, canvas.height);
  f('uTime', now); f('uFrame', boilFrame); f('uSunFrame', Math.floor(now * BOIL_FPS)); f('uBlink', blink.v); f('uPastel', PASTEL);
  f('uSquash', Math.max(-0.3, Math.min(0.3, A.plant.vel * 0.06)));
  f('uRain', A.rain.v); f('uSun', Math.max(0, A.sun.v)); f('uNight', A.night.v);
  f('uPlant', Math.max(0, A.plant.v), A.wilt.v, A.wet.v, A.dry.v);
  f('uStone', A.stone.v, Math.max(0, A.stoneY.v));
  f('uBol', B.pos[0], B.pos[1] + B.hop, B.pos[2], B.present);
  f('uBolS', B.M.melt.v, B.M.bloat.v, B.M.scared.v, B.M.sleep.v);
  f('uBolA', B.S.sq.v, B.S.fwd.v, B.S.armL.v, B.S.armR.v);
  f('uBolB', B.mouth.v, B.yaw.v, Math.max(0, B.S.sur.v), B.S.sway.v);
  f('uWorm', Math.max(0, A.worm.v));
  f('uCloud', A.cloudP[0].v, A.cloudP[1].v, A.cloudP[2].v, Math.max(0, A.cloud.v));
  f('uBee', A.beeP[0].v, A.beeP[1].v, A.beeP[2].v, Math.max(0, A.bee.v));
  f('uFly', A.fly[0].v, A.fly[1].v, A.fly[2].v, A.fly[3].v);
  f('uFruit', ...fruitU);
  f('uExtra', Math.max(-0.02, A.seedY.v), A.sunY.v, A.rain.v * (0.5 + 0.5 * Math.sin(now * 9)), 0);
  emoteUniforms();
  // enquadra a cena na área livre acima da bandeja (no celular a bandeja ocupa bastante)
  const k = canvas.height / innerHeight;
  const tray = mode === 'play' ? ($('tray').getBoundingClientRect().height + 14) * k : 0;
  const free = canvas.height - tray;
  f('uView', Math.min(free, canvas.width / 1.3), tray / 2);
  f('uIcon', 0); f('uCam', 0, 2.85, 5.9); f('uTa', 0, 1.25, 0); f('uFocal', 2.25);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// ---------- ícones de massinha dos botões: o próprio shader desenha cada item sozinho ----------
const ICON_PX = 128;
const ICONS = {};
function renderIcons() {
  const f = (n, ...v) => gl[`uniform${v.length}f`](U[n], ...v);
  const home = window.Brota.SPOT.home;
  const spec = {
    bolota: { t: [home[0], home[1] + 0.03, home[2]], d: 0.85, set: () => { f('uBol', ...home, 1); f('uBolB', 0.3, -0.25, 0, 0); } },
    semente: { t: [PLANT[0], PLANT[1] + 0.03, PLANT[2]], d: 0.3, set: () => f('uPlant', 1, 0, 0, 0) },
    nuvem: { t: [0, 5.97, 0], d: 1.55, set: () => f('uCloud', 0, 6, 0, 1) },
    minhoca: { t: [WORM[0], WORM[1] + 0.05, WORM[2]], d: 0.75, set: () => f('uWorm', 1) },
    pedra: { t: [0.72, 1.0, -0.42], d: 0.8, set: () => f('uStone', 1, 0) },
    sol: { t: [2.3, 3.25, -2.2], d: 1.55, set: () => f('uSun', 1) },
    abelha: { t: [0, 6, 0], d: 0.38, set: () => f('uBee', 0, 6, 0, 1) },
    vagalume: { t: [0, 6, 0], d: 0.27, set: () => {}, icon: 8 },
  };
  gl.viewport(0, 0, ICON_PX, ICON_PX);
  const px = new Uint8Array(ICON_PX * ICON_PX * 4);
  const c2 = document.createElement('canvas'); c2.width = c2.height = ICON_PX;
  const g2 = c2.getContext('2d');
  for (const [it, sp] of Object.entries(spec)) {
    // zera a cena
    f('uRes', ICON_PX, ICON_PX); f('uTime', 0.6); f('uFrame', 0); f('uSunFrame', 0); f('uBlink', 1); f('uPastel', PASTEL);
    f('uSquash', 0); f('uRain', 0); f('uSun', 0); f('uNight', 0); f('uPlant', 0, 0, 0, 0); f('uStone', 0, 0);
    f('uBol', 0, 0, 0, 0); f('uBolS', 0, 0, 0, 0); f('uBolA', 0, 0, 0, 0); f('uBolB', 0, 0, 0, 0); f('uWorm', 0);
    f('uCloud', 0, 0, 0, 0); f('uBee', 0, 0, 0, 0); f('uFly', 0, 0, 0, 1); f('uFruit', 0, 0, 0, 0); f('uExtra', 0, 0, 0, 0);
    gl.uniform4fv(U.uEmo, new Float32Array(24)); gl.uniform4fv(U.uEmoK, new Float32Array(24));
    sp.set();
    const dir = [0.18, 0.32, 1], l = Math.hypot(...dir);
    f('uIcon', sp.icon || 1); f('uTa', ...sp.t); f('uCam', ...sp.t.map((x, i) => x + dir[i] / l * sp.d)); f('uFocal', 2.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, ICON_PX, ICON_PX, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const img = g2.createImageData(ICON_PX, ICON_PX);
    for (let y = 0; y < ICON_PX; y++)   // GL lê de baixo pra cima
      img.data.set(px.subarray((ICON_PX - 1 - y) * ICON_PX * 4, (ICON_PX - y) * ICON_PX * 4), y * ICON_PX * 4);
    g2.putImageData(img, 0, 0);
    ICONS[it] = c2.toDataURL();
  }
  resize();
}

function tick(nowMs) {
  nowMsG = nowMs;
  const now = nowMs / 1000, dt = Math.min(0.05, now - last); last = now;
  step(dt, now);
  draw(now);
  requestAnimationFrame(tick);
}

// ---------- início: carregando → menu ----------
async function boot() {
  applyTexts();
  $('loadMsg').textContent = I18N.t('loading');
  const t0 = performance.now();
  try { await buildProgram(); } catch (err) {
    $('loadMsg').textContent = 'WebGL: ' + err.message; throw err;
  }
  await new Promise(r => requestAnimationFrame(r));
  renderIcons();
  resize();
  toMenu();
  applyTexts();
  requestAnimationFrame(tick);
  // deixa a tela de carregamento aparecer um pouquinho, mesmo em máquina rápida
  await new Promise(r => setTimeout(r, Math.max(0, 900 - (performance.now() - t0))));
  $('loading').classList.add('out');
  setTimeout(() => { $('loading').hidden = true; }, 700);
  window.__px = { ready: true };
}
boot();

// gancho para testes headless
window.brota = {
  place(it) { if (mode !== 'play') startGame(); return place(it); },
  reset: startGame, toMenu, get mode() { return mode; },
  get state() { return S; }, get actor() { return B; }, anims: () => A,
  get busy() { return isBusy(); },
  // aplica a ordem inteira sem esperar as animações
  run(order) { startGame(); force = true; for (const it of order) place(it); force = false; },
};
