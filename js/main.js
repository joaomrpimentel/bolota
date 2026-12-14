// Brota — jogo: barra de itens, regras (rules.js), animação dos objetos e render (shader.js).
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
for (const n of ['uRes', 'uTime', 'uFrame', 'uBlink', 'uPastel', 'uSquash', 'uRain', 'uSun', 'uNight',
  'uPlant', 'uStone', 'uBol', 'uBolS', 'uWorm', 'uCloud', 'uBee', 'uFly']) U[n] = gl.getUniformLocation(prog, n);

// ---------- posições da cena (iguais às do shader) ----------
const PLANT = [0.12, 1.03, -0.4];
const BOL_POS = {
  home: [-0.85, 1.27, 0.45], rock: [0.95, 1.22, -0.85], shade: [0.62, 1.28, -0.02], sleep: [-0.3, 1.28, 0.3],
};
const CLOUD_PARK = [-1.75, 3.35, -1.3];

// ---------- valores animados ----------
// spring: com "boing"; ease: aproximação exponencial
class Anim {
  constructor(v, k = 60, c = 7) { this.v = v; this.t = v; this.vel = 0; this.k = k; this.c = c; }
  set(t) { this.t = t; return this; }
  snap(v) { this.v = this.t = v; this.vel = 0; return this; }
  spring(dt) { this.vel += (this.k * (this.t - this.v) - this.c * this.vel) * dt; this.v += this.vel * dt; }
  ease(dt, rate) { this.v += (this.t - this.v) * (1 - Math.exp(-rate * dt)); }
  get busy() { return Math.abs(this.t - this.v) > 0.004 || Math.abs(this.vel) > 0.02; }
}
const vec = (a) => a.map(x => new Anim(x));
let A;
function freshAnims() {
  A = {
    plant: new Anim(0), wilt: new Anim(0), wet: new Anim(0), dry: new Anim(0),
    stone: new Anim(0), stoneY: new Anim(0, 70, 9),
    bol: new Anim(0), bolY: new Anim(0, 70, 8), bolP: vec(BOL_POS.home),
    melt: new Anim(0), bloat: new Anim(0), scared: new Anim(0), sleep: new Anim(0),
    worm: new Anim(0), cloud: new Anim(0), cloudP: vec([PLANT[0], 3.4, PLANT[2]]), rain: new Anim(0),
    sun: new Anim(0), night: new Anim(0), bee: new Anim(0), beeP: vec([3.2, 2.6, 1.2]),
    fly: vec([0, 1.7, 0, 1.4]),
  };
}

// ---------- estado do jogo ----------
let S, busyUntil = 0, timers = [], ended = false, beeMode = null, beeT0 = 0, nowMsG = 0;

function reset() {
  for (const t of timers) clearTimeout(t);
  timers = [];
  S = Rules.initial();
  freshAnims();
  busyUntil = 0; ended = false; beeMode = null;
  document.getElementById('end').hidden = true;
  document.getElementById('cap').innerHTML = '';
  renderBar();
}
const later = (ms, fn) => timers.push(setTimeout(fn, ms));

// quanto tempo a cena espera para mostrar a consequência (depois da chegada do item)
const DELAY = { pedra: 700, semente: 700, nuvem: 1500, bolota: 900, minhoca: 900, sol: 900, abelha: 1500, vagalume: 900 };

function place(item) {
  if (ended || S.placed.includes(item) || nowMsG < busyUntil) return false;
  const [ns, events] = Rules.apply(S, item);
  S = ns;
  arrive(item);
  later(DELAY[item], () => { syncTargets(); caption(events); });
  busyUntil = nowMsG + DELAY[item] + 900;
  renderBar();
  if (S.placed.length === Rules.ITEMS.length) later(DELAY[item] + 2600, finish);
  return true;
}

// a chegada do próprio item (imediata)
function arrive(item) {
  switch (item) {
    case 'pedra': A.stone.snap(1); A.stoneY.snap(2.6).set(0); break;
    case 'semente': A.plant.set(Math.max(A.plant.t, 1)); break;
    case 'bolota': A.bol.snap(1); A.bolY.snap(2.8).set(0);
      BOL_POS.home.forEach((x, i) => A.bolP[i].snap(x)); break;
    case 'nuvem': {
      const y = S.plant >= 4 ? 3.55 : 3.2;
      [PLANT[0], y, PLANT[2]].forEach((x, i) => A.cloudP[i].snap(x));
      A.cloud.snap(0).set(1);
      later(400, () => A.rain.set(1));
      later(2900, () => { A.rain.set(0); CLOUD_PARK.forEach((x, i) => A.cloudP[i].set(x)); A.cloud.set(0.75); });
      break;
    }
    case 'minhoca': A.worm.set(1); break;
    case 'sol': A.sun.set(1); break;
    case 'abelha': A.bee.set(1); [3.2, 2.6, 1.2].forEach((x, i) => A.beeP[i].snap(x)); beeMode = 'arrive'; beeT0 = nowMsG; break;
    case 'vagalume': A.night.set(1); break;
  }
}

// alvos visuais derivados do estado das regras
function syncTargets() {
  const dead = S.plantDead;
  A.plant.set(['comida', 'levada', 'esmagada', 'afogada'].includes(dead) ? 0 : S.plant);
  A.wilt.set(dead === 'seca' || dead === 'murcha' ? 1 : 0);
  A.wet.set(S.wet ? 1 : 0);
  A.dry.set(S.cracked ? 1 : 0);
  A.sun.set(S.sun && !S.night ? 1 : 0);
  A.night.set(S.night ? 1 : 0);
  A.worm.set(S.worm === 'here' || S.worm === 'friend' ? 1 : 0);
  const b = S.bolota;
  if (b) {
    A.melt.set(b.mood === 'melted' ? 1 : 0);
    A.bloat.set(b.mood === 'bloated' ? 1 : 0);
    A.scared.set(b.mood === 'scared' ? 1 : 0);
    A.sleep.set(b.mood === 'bored' ? 1 : 0);
    const pos = BOL_POS[b.mood === 'scared' && S.stone ? 'rock' : b.pos] || BOL_POS.home;
    pos.forEach((x, i) => A.bolP[i].set(x));
  }
  if (S.bee === 'pollinated') beeMode = 'orbit';
  else if (S.bee === 'gone' && beeMode === 'arrive') {
    beeMode = S.bolota && S.bolota.mood === 'bloated' ? 'sting' : 'away'; beeT0 = nowMsG;
  }
  const tree = S.plant >= 4 && !S.plantDead;
  (tree ? [PLANT[0], PLANT[1] + 1.65, PLANT[2], 0.85] : [0, 1.7, 0, 1.4]).forEach((x, i) => A.fly[i].set(x));
}

function finish() {
  const id = Rules.ending(S);
  ended = true;
  if (id === 'boa-noite') { A.sleep.set(1); BOL_POS.sleep.forEach((x, i) => A.bolP[i].set(x)); }
  let got = [];
  try { got = JSON.parse(localStorage.getItem('brota.endings') || '[]'); } catch { /* sem storage */ }
  if (!got.includes(id)) { got.push(id); try { localStorage.setItem('brota.endings', JSON.stringify(got)); } catch { /* */ } }
  const total = Object.keys(Rules.ENDINGS).length;
  later(id === 'boa-noite' ? 1500 : 300, () => {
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
  const sc = SCALE * Math.min(1, Math.sqrt(1.4e6 / (px * SCALE * SCALE)));
  canvas.width = Math.round(innerWidth * dpr * sc);
  canvas.height = Math.round(innerHeight * dpr * sc);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
addEventListener('resize', resize);
resize();

let last = performance.now() / 1000, boilFrame = 0, boilT = 0;
const blink = { v: 1, next: 2, end: 0 };

function step(dt, now) {
  for (const a of [A.plant, A.stoneY, A.bolY]) a.spring(dt);
  for (const a of [A.wilt, A.wet, A.dry, A.melt, A.bloat, A.scared, A.sleep, A.worm, A.rain]) a.ease(dt, 3);
  for (const a of [A.stone, A.bol, A.cloud, A.sun, A.night, A.bee]) a.ease(dt, 2.5);
  A.cloudP.forEach(a => a.ease(dt, 1.2));
  A.fly.forEach(a => a.ease(dt, 1.0));

  // Bolota: com insônia corre em volta da ilha à noite
  if (S.bolota && S.bolota.insomnia && A.night.v > 0.5) {
    const a = now * 1.1;
    [Math.cos(a) * 1.0, 1.28, Math.sin(a) * 0.8].forEach((x, i) => A.bolP[i].set(x));
  }
  A.bolP.forEach(a => a.ease(dt, 2.2));

  // abelha
  if (beeMode) {
    const t = (nowMsG - beeT0) / 1000;
    const orbit = [PLANT[0] + Math.cos(now * 1.6) * 0.85, PLANT[1] + 1.7 + 0.15 * Math.sin(now * 3), PLANT[2] + Math.sin(now * 1.6) * 0.6];
    let tgt;
    if (beeMode === 'arrive') tgt = S.plant >= 4 && !S.plantDead ? orbit : [0.4, 2.0, 0.4];
    else if (beeMode === 'orbit') tgt = orbit;
    else if (beeMode === 'sting' && t < 1.0) tgt = A.bolP.map((a, i) => a.v + [0.05, 0.3, 0.2][i]);
    else { tgt = [-3.5, 3.2, 0.5]; if (t > 2.2) A.bee.set(0); }
    tgt.forEach((x, i) => A.beeP[i].set(x));
    A.beeP.forEach(a => a.ease(dt, 3));
  }

  if (now > blink.next) { blink.v = 0; blink.end = now + 0.17; blink.next = now + 2 + Math.random() * 3; }
  if (blink.v === 0 && now > blink.end) blink.v = 1;

  const animating = [A.plant, A.stoneY, A.bolY, A.wilt, A.dry, A.melt, A.bloat, A.scared, A.worm, A.cloud, ...A.bolP].some(a => a.busy);
  if (animating) { boilT += dt; if (boilT >= 1 / BOIL_FPS) { boilT = 0; boilFrame++; } }
}

function draw(now) {
  const f = (n, ...v) => gl[`uniform${v.length}f`](U[n], ...v);
  f('uRes', canvas.width, canvas.height);
  f('uTime', now); f('uFrame', boilFrame); f('uBlink', blink.v); f('uPastel', PASTEL);
  f('uSquash', Math.max(-0.25, Math.min(0.25, A.plant.vel * 0.05)));
  f('uRain', A.rain.v); f('uSun', A.sun.v); f('uNight', A.night.v);
  f('uPlant', Math.max(0, A.plant.v), A.wilt.v, A.wet.v, A.dry.v);
  f('uStone', A.stone.v, Math.max(0, A.stoneY.v));
  f('uBol', A.bolP[0].v, A.bolP[1].v + Math.max(-0.05, A.bolY.v), A.bolP[2].v, A.bol.v);
  f('uBolS', A.melt.v, A.bloat.v, A.scared.v, A.sleep.v);
  f('uWorm', A.worm.v);
  f('uCloud', A.cloudP[0].v, A.cloudP[1].v, A.cloudP[2].v, A.cloud.v);
  f('uBee', A.beeP[0].v, A.beeP[1].v, A.beeP[2].v, A.bee.v);
  f('uFly', A.fly[0].v, A.fly[1].v, A.fly[2].v, A.fly[3].v);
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
  place, reset, get state() { return S; }, anims: () => A,
  // aplica a ordem inteira sem esperar as animações
  run(order) { reset(); for (const it of order) { busyUntil = 0; place(it); } },
};
window.__px = { ready: true };
