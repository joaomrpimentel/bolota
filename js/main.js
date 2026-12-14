// Brota — jogo: barra de itens, regras (rules.js), animação (actor.js) e render (shader.js).
'use strict';

const Q = new URLSearchParams(location.search);
const PASTEL = Q.get('pastel') === '1' ? 1 : 0;
const SCALE = Q.get('q') === 'hi' ? 1 : 0.75;     // resolução interna
const BOIL_FPS = 8;                               // textura troca de "desenho" 8x/s, só enquanto algo anima

const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
if (!gl) document.body.innerHTML = '<p style="font:16px sans-serif;padding:2em">WebGL2 indisponível.</p>';

// ---------- GL ----------
function compile(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, compile(gl.VERTEX_SHADER, BROTA_VS));
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, BROTA_FS));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
gl.bindVertexArray(gl.createVertexArray());
const U = {};
for (const n of ['uRes', 'uTime', 'uFrame', 'uSunFrame', 'uBlink', 'uPastel', 'uSquash', 'uRain', 'uSun', 'uNight',
  'uPlant', 'uStone', 'uBol', 'uBolS', 'uBolA', 'uBolB', 'uWorm', 'uCloud', 'uBee', 'uFly', 'uFruit', 'uExtra'])
  U[n] = gl.getUniformLocation(prog, n);

// ---------- posições da cena (iguais às do shader) ----------
const PLANT = [0.12, 1.03, -0.4];
const WORM = [-0.25, 1.0, 0.62];
const CLOUD_PARK = [-1.75, 3.35, -1.3];
const FRUIT_START = [0.42, 2.6, -0.1];

// ---------- estado ----------
let S, A, B, ACTS, busyUntil = 0, timers = [], ended = false, beeMode = null, beeT0 = 0, nowMsG = 0;
let fruit = null, force = false;   // { t0, from, to }

const world = {
  PLANT, WORM,
  eatSeed() { A.plant.snap(0); A.seedY.snap(0); },
  dropFruit(b) { fruit = { t0: nowMsG, from: FRUIT_START, to: [b.pos[0], b.pos[1] + 0.02, b.pos[2] + 0.12] }; },
  splash() {},
};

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
  for (const t of timers) clearTimeout(t);
  timers = [];
  S = Rules.initial();
  freshAnims();
  B = new Actor();
  ACTS = makeActs(B, world);
  busyUntil = 0; ended = false; beeMode = null; fruit = null;
  document.getElementById('end').hidden = true;
  document.getElementById('cap').innerHTML = '';
  renderBar();
}
const later = (ms, fn) => timers.push(setTimeout(fn, ms));

// quanto tempo a cena espera para mostrar a consequência (depois da chegada do item)
const DELAY = { pedra: 750, semente: 800, nuvem: 1700, bolota: 1500, minhoca: 900, sol: 1300, abelha: 1500, vagalume: 1000 };

const isBusy = () => nowMsG < busyUntil || B.busy && !B.chase;

function place(item) {
  if (ended || S.placed.includes(item) || (!force && isBusy())) return false;
  const [ns, events] = Rules.apply(S, item);
  S = ns;
  arrive(item);
  later(DELAY[item], () => { syncTargets(events); caption(events); });
  busyUntil = nowMsG + DELAY[item] + 600;
  renderBar();
  if (S.placed.length === Rules.ITEMS.length) later(DELAY[item] + 400, () => whenIdle(finish));
  return true;
}
function whenIdle(fn) { if (B.busy && !B.chase) later(200, () => whenIdle(fn)); else later(900, fn); }

// a chegada do próprio item (imediata), com "boing"
function arrive(item) {
  switch (item) {
    case 'pedra': A.stone.snap(1); A.stoneY.snap(2.6).set(0); break;
    case 'semente': A.plant.set(Math.max(A.plant.t, 1)); A.seedY.snap(1.6).set(0); break;
    case 'bolota': B.clear(); B.play(ACTS.land()); break;
    case 'nuvem': {
      const y = S.plant >= 4 ? 3.55 : 3.2;
      A.cloudP[0].snap(-3.4); A.cloudP[1].snap(y); A.cloudP[2].snap(PLANT[2]);
      A.cloudP[0].set(PLANT[0]);
      A.cloud.snap(0.6).set(1);
      later(700, () => A.rain.set(1));
      later(3100, () => { A.rain.set(0); CLOUD_PARK.forEach((x, i) => A.cloudP[i].set(x)); A.cloud.set(0.75); });
      break;
    }
    case 'minhoca': A.worm.set(1); break;
    case 'sol': A.sun.snap(1); A.sunY.snap(2.8).set(0); break;
    case 'abelha': A.bee.set(1); [3.2, 2.6, 1.2].forEach((x, i) => A.beeP[i].snap(x)); beeMode = 'arrive'; beeT0 = nowMsG; break;
    case 'vagalume': A.night.set(1); break;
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
  if (S.worm === 'gone') { A.worm.set(1.15); later(700, () => A.worm.set(0)); }   // espia e some
  else A.worm.set(S.worm ? 1 : 0);
  if (S.bee === 'pollinated') beeMode = 'orbit';
  else if (S.bee === 'gone' && beeMode === 'arrive') {
    beeMode = S.bolota && S.bolota.mood === 'bloated' ? 'sting' : 'away'; beeT0 = nowMsG;
  }
  const tree = S.plant >= 4 && !S.plantDead;
  (tree ? [PLANT[0], PLANT[1] + 1.65, PLANT[2], 0.85] : [0, 1.7, 0, 1.4]).forEach((x, i) => A.fly[i].set(x));
  if (S.bolota) for (const a of acts) if (ACTS[a]) B.play(ACTS[a]());
}

function finish() {
  const id = Rules.ending(S);
  ended = true;
  if (id === 'boa-noite') B.play(ACTS.boanoite());
  let got = [];
  try { got = JSON.parse(localStorage.getItem('brota.endings') || '[]'); } catch { /* sem storage */ }
  if (!got.includes(id)) { got.push(id); try { localStorage.setItem('brota.endings', JSON.stringify(got)); } catch { /* */ } }
  const total = Object.keys(Rules.ENDINGS).length;
  later(id === 'boa-noite' ? 3200 : 300, () => {
    document.getElementById('endName').textContent = Rules.ENDINGS[id];
    document.getElementById('endInfo').textContent =
      `${S.good} de ${Rules.PERFECT_GOOD} acertos · finais descobertos: ${got.length}/${total}`;
    document.getElementById('end').hidden = false;
  });
}

// ---------- UI ----------
function renderBar() {
  const bar = document.getElementById('bar');
  bar.innerHTML = '';
  for (const it of Rules.ITEMS) {
    const b = document.createElement('button');
    b.textContent = Rules.LABEL[it];
    b.className = 'item';
    b.disabled = S.placed.includes(it);
    b.onclick = () => place(it);
    bar.appendChild(b);
  }
}
function caption(events) {
  const cap = document.getElementById('cap');
  for (const e of events) {
    const d = document.createElement('div');
    d.className = 'line ' + e.kind;
    d.textContent = e.text;
    cap.appendChild(d);
    setTimeout(() => d.classList.add('out'), 3800);
    setTimeout(() => d.remove(), 4500);
  }
}
addEventListener('keydown', e => { if (e.key === 'r' || e.key === 'R') reset(); });
document.getElementById('again').onclick = reset;

// ---------- loop ----------
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const px = innerWidth * innerHeight * dpr * dpr;
  const sc = SCALE * Math.min(1, Math.sqrt(1.1e6 / (px * SCALE * SCALE)));
  canvas.width = Math.round(innerWidth * dpr * sc);
  canvas.height = Math.round(innerHeight * dpr * sc);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
addEventListener('resize', resize);
resize();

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
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function tick(nowMs) {
  nowMsG = nowMs;
  const now = nowMs / 1000, dt = Math.min(0.05, now - last); last = now;
  step(dt, now);
  draw(now);
  requestAnimationFrame(tick);
}

reset();
requestAnimationFrame(tick);

// gancho para testes headless
window.brota = {
  place, reset, get state() { return S; }, get actor() { return B; }, anims: () => A,
  get busy() { return isBusy(); },
  // aplica a ordem inteira sem esperar as animações
  run(order) { reset(); force = true; for (const it of order) place(it); force = false; },
};
window.__px = { ready: true };
