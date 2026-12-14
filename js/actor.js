// Brota — animação cartunesca: molas, a Bolota como "ator" com fila de ações, e as ações (acts).
'use strict';

const sfx = (n, ...a) => window.Sfx && window.Sfx.play(n, ...a);

// valor animado. spring: mola com "boing"; ease: aproximação exponencial
class Anim {
  constructor(v, k = 60, c = 7) { this.v = v; this.t = v; this.vel = 0; this.k = k; this.c = c; }
  set(t) { this.t = t; return this; }
  snap(v) { this.v = this.t = v; this.vel = 0; return this; }
  kick(v) { this.v = v; return this; }                       // empurra o valor e deixa a mola voltar
  spring(dt) {
    // sub-passos: molas duras ficam estáveis mesmo com dt grande
    const n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) { this.vel += (this.k * (this.t - this.v) - this.c * this.vel) * h; this.v += this.vel * h; }
  }
  ease(dt, rate) { this.v += (this.t - this.v) * (1 - Math.exp(-rate * dt)); }
  get busy() { return Math.abs(this.t - this.v) > 0.004 || Math.abs(this.vel) > 0.02; }
}

// altura do topo da grama (elipsoide da ilha) + meia altura da Bolota
function groundY(x, z) {
  const k = 1 - (x / 1.8) ** 2 - (z / 1.52) ** 2;
  return 0.85 + 0.22 * Math.sqrt(Math.max(0, k)) + 0.215;
}
const at = (x, z) => [x, groundY(x, z), z];
const yawTo = (from, to) => -Math.atan2(to[0] - from[0], to[2] - from[2]);

const SPOT = {
  home: at(-0.85, 0.45), eat: at(-0.21, -0.36), rock: [0.95, groundY(0.95, -0.85) - 0.04, -0.85],
  shade: at(0.6, -0.02), sleep: at(-0.66, 0.36), friend: at(-0.65, 0.5),
};

class Actor {
  constructor() {
    this.pos = SPOT.home.slice();
    this.hop = 0;                                   // altura extra (pulos, queda)
    this.present = 0;
    this.S = {                                      // pose: molas bem elásticas (cartoon)
      sq: new Anim(0, 260, 9), fwd: new Anim(0, 140, 13), sway: new Anim(0, 140, 11),
      armL: new Anim(0, 170, 12), armR: new Anim(0, 170, 12), sur: new Anim(0, 160, 12),
    };
    this.mouth = new Anim(0); this.yaw = new Anim(-0.35);
    this.M = { melt: new Anim(0), bloat: new Anim(0), scared: new Anim(0), sleep: new Anim(0) };
    this.rate = { melt: 0.9, bloat: 2.5, scared: 4, sleep: 5 };
    this.q = []; this.cur = null; this.tCur = 0;
    this.chase = false;                             // insônia: corre atrás dos vagalumes
    this.tremble = 0;
  }
  get busy() { return !!this.cur || this.q.length > 0; }
  play(steps) { this.q.push(...steps.flat(Infinity)); }
  clear() { this.q = []; this.cur = null; }
  pose(o) {
    for (const [k, v] of Object.entries(o)) {
      if (this.S[k]) this.S[k].set(v);
      else if (this.M[k]) this.M[k].set(v);
      else if (k === 'mouth') this.mouth.set(v);
      else if (k === 'yaw') this.yaw.set(v);
    }
  }
  update(dt, now) {
    // fila de ações
    let budget = dt;
    while (budget >= 0) {
      if (!this.cur) {
        if (!this.q.length) break;
        this.cur = this.q.shift(); this.tCur = 0;
        if (this.cur.start) this.cur.start();
      }
      const c = this.cur;
      const left = c.d - this.tCur;
      const use = Math.min(budget, Math.max(0, left));
      this.tCur += use; budget -= use;
      if (c.run) c.run(c.d > 0 ? Math.min(1, this.tCur / c.d) : 1, this.tCur);
      if (this.tCur >= c.d) { if (c.end) c.end(); this.cur = null; if (budget <= 0) break; }
      else break;
    }
    if (this.chase && !this.cur) {                  // corre em círculos pulando
      const a = now * 1.3, n = (now * 3.2) % 1, idx = Math.floor(now * 3.2);
      if (idx !== this.chaseIdx) { this.chaseIdx = idx; sfx('tup'); }
      this.pos = at(Math.cos(a) * 0.95, Math.sin(a) * 0.75);
      this.hop = 0.5 * n * (1 - n);
      this.S.sq.set(n < 0.15 || n > 0.85 ? -0.25 : 0.15);
      this.yaw.set(-Math.atan2(-Math.sin(a), Math.cos(a)));
      this.S.armL.set(0.8 + 0.2 * Math.sin(now * 14)); this.S.armR.set(0.8 - 0.2 * Math.sin(now * 14));
    }
    if (this.tremble > 0) this.S.sway.v += Math.sin(now * 60) * 0.02 * this.tremble;
    for (const s of Object.values(this.S)) s.spring(dt);
    this.mouth.ease(dt, 14);
    // giro pelo caminho mais curto
    let d = this.yaw.t - this.yaw.v; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw.v += d * (1 - Math.exp(-9 * dt));
    for (const [k, m] of Object.entries(this.M)) m.ease(dt, this.rate[k]);
  }
  get animating() { return this.busy || this.chase || Object.values(this.S).some(s => s.busy) || Object.values(this.M).some(m => m.busy); }
}

// ---------- blocos de ação ----------
// cada passo: { d: segundos, start(), run(u, t), end() }
function makeActs(B, world) {
  const step = (d, run, start, end) => ({ d, run, start, end });
  const wait = d => step(d);
  const call = fn => step(0, null, fn);
  const hold = (d, o) => step(d, null, () => B.pose(o));
  const face = pt => call(() => B.yaw.set(yawTo(B.pos, pt)));
  const faceCam = () => call(() => B.yaw.set(-0.2));

  // pulinho com antecipação, esticada no ar e achatada na chegada
  const jump = (h, d = 0.45, arms = 1) => [
    hold(0.13, { sq: -0.42, armL: 0, armR: 0 }),
    step(d, u => { B.hop = 4 * h * u * (1 - u); B.S.sq.set(u < 0.55 ? 0.38 : 0.12); },
      () => { B.pose({ armL: arms, armR: arms }); sfx('slideUp', d * 0.7); }),
    call(() => { B.hop = 0; B.S.sq.kick(-0.45).set(0); B.pose({ armL: 0, armR: 0 }); sfx('squish'); }),
    wait(0.12),
  ];
  // anda pulando até o ponto, virada pra onde vai (duração calculada no start)
  const go = (to, speed = 1.0, hh = 0.12) => {
    const s = { d: 1 };
    let from, n, last = -1;
    s.start = () => {
      last = -1;
      from = B.pos.slice();
      const dist = Math.hypot(to[0] - from[0], to[2] - from[2]);
      n = Math.max(1, Math.round(dist / 0.22));
      s.d = Math.max(0.15, dist / speed);
      if (dist > 0.02) B.yaw.set(yawTo(from, to));
    };
    s.run = u => {
      const e = u;
      B.pos = [from[0] + (to[0] - from[0]) * e, 0, from[2] + (to[2] - from[2]) * e];
      B.pos[1] = from[1] + (to[1] - from[1]) * e;
      const l = (u * n) % 1, idx = Math.floor(u * n);
      if (idx !== last) { last = idx; sfx('tup'); }
      B.hop = 4 * hh * l * (1 - l);
      B.S.sq.set(l < 0.15 || l > 0.85 ? -0.3 : 0.2);
      B.S.armL.set(0.35 + 0.25 * Math.sin(u * n * Math.PI * 2));
      B.S.armR.set(0.35 - 0.25 * Math.sin(u * n * Math.PI * 2));
    };
    s.end = () => { B.hop = 0; B.S.sq.kick(-0.25).set(0); B.pose({ armL: 0, armR: 0 }); sfx('squish', 0.6); };
    return s;
  };
  const wiggle = (d, fn) => step(d, (u, t) => fn(t, u));
  const chew = n => [Array.from({ length: n }, () => [step(0.11, null, () => { B.pose({ mouth: 0.7, sq: 0.1 }); sfx('chomp'); }),
    hold(0.11, { mouth: 0, sq: -0.12 })]), call(() => sfx('gulp'))];
  const joy = () => [call(() => { sfx('yay'); world.emote('heart'); }), jump(0.3, 0.42, 1), hold(0.15, { sur: 0, mouth: 0 })];
  const say = (name, ...a) => call(() => sfx(name, ...a));
  const emo = (k, a) => call(() => world.emote(k, a));
  const shake = (d, amp = 0.3, f = 22) => [wiggle(d, t => B.S.sway.set(amp * Math.sin(t * f))), call(() => B.S.sway.set(0))];

  const ACTS = {
    // chegada: cai esticada, esborracha no chão, olhos saltam
    land: () => [
      call(() => { B.present = 1; B.pos = SPOT.home.slice(); B.yaw.snap(-0.2); B.S.sq.snap(0.5); B.pose({ armL: 1, armR: 1, sur: 1 }); sfx('slideDown', 0.55); }),
      step(0.55, u => { B.hop = 2.8 * (1 - u * u); }),
      call(() => { B.hop = 0; B.S.sq.kick(-0.6).set(0); B.pose({ armL: 0, armR: 0 }); sfx('squish', 1.5); sfx('boing', 0.8); world.emote('!'); }),
      wait(0.35), hold(0.25, { sur: 0 }), shake(0.25, 0.12, 18),
    ],
    rega: () => [
      go(SPOT.eat), face(world.PLANT), hold(0.15, { sq: -0.25, fwd: 0.2 }),
      hold(0.12, { armL: 1, armR: 1, mouth: 0.5, fwd: 0.35, sq: 0.1 }), emo('notes', 1.5),
      wiggle(1.6, t => { B.S.armL.set(0.75 + 0.3 * Math.sin(t * 18)); B.S.armR.set(0.75 + 0.3 * Math.sin(t * 18 + 2)); if (Math.random() < 0.12) sfx('plink'); }),
      call(() => world.splash(null)), hold(0.2, { fwd: 0, mouth: 0.3 }), joy(), faceCam(),
    ],
    come: () => [
      go(SPOT.eat, 1.4), face(world.PLANT), emo('?'), hold(0.6, { sur: 0.8, mouth: 0.3 }),
      hold(0.22, { fwd: -0.35, sq: -0.2 }),                         // antecipação: inclina pra trás
      step(0.12, null, () => { B.pose({ fwd: 0.65, mouth: 1, sq: 0.25 }); sfx('slideUp', 0.1); }),   // abocanha
      call(() => { world.eatSeed(); B.pose({ mouth: 0, fwd: 0.1 }); B.S.sq.kick(-0.35).set(0); sfx('chomp'); sfx('squish'); }),
      chew(4), hold(0.15, { fwd: 0, sur: 0 }), joy(), faceCam(),
    ],
    danca: () => [
      call(() => B.pose({ sleep: 0, sq: 0 })), say('gasp'), emo('!'), wait(0.5),
      say('yay'), emo('notes', 2.5),
      wiggle(2.6, (t) => {
        const ph = (t * 2.4) % 1;
        if (ph < 0.06 && Math.random() < 0.5) sfx('tup');
        B.hop = 0.5 * ph * (1 - ph);
        B.S.sq.set(ph < 0.15 || ph > 0.85 ? -0.3 : 0.2);
        const side = Math.floor(t * 2.4) % 2 ? 1 : -1;
        B.S.sway.set(0.32 * side); B.S.armL.set(side > 0 ? 1 : 0.2); B.S.armR.set(side > 0 ? 0.2 : 1);
        B.mouth.set(0.6);
      }),
      call(() => { B.hop = 0; B.pose({ sway: 0, armL: 0, armR: 0, mouth: 0 }); B.S.sq.kick(-0.3).set(0); }),
    ],
    medo: () => [
      say('gasp'), emo('!'), hold(0.08, { sur: 1, mouth: 1 }), jump(0.55, 0.5, 1), shake(0.3, 0.25, 30),
      call(() => B.pose({ scared: 1 })), go(SPOT.rock, 2.4, 0.16),
      call(() => { B.tremble = 1; B.pose({ mouth: 0.3, sur: 0.6, yaw: -0.2 }); }),
    ],
    derrete: () => [
      faceCam(), say('gasp'), emo('!'), hold(0.2, { sur: 1, mouth: 0.8, sleep: 0, sq: 0 }),
      wiggle(0.9, t => { B.S.armL.set(0.5 + 0.5 * Math.sin(t * 25)); B.S.armR.set(0.5 - 0.5 * Math.sin(t * 25)); }),
      call(() => { B.pose({ melt: 1, armL: 0, armR: 0, mouth: 0.4 }); sfx('melt'); }),
      wiggle(2.0, t => B.S.sway.set(0.12 * Math.sin(t * 9) * (1 - t / 2))),
      hold(0.2, { sur: 0.3, mouth: 0 }),
    ],
    admira: () => [face(world.PLANT), emo('spark'), hold(0.2, { sur: 0.6, armL: 1, armR: 1, mouth: 0.5 }), jump(0.15, 0.3, 1), jump(0.15, 0.3, 1), hold(0.2, { sur: 0, mouth: 0 })],
    tedio: () => [
      emo('dots'), call(() => B.yaw.set(-0.9)), wait(0.5), call(() => B.yaw.set(0.6)), wait(0.5), faceCam(),
      say('yawn'), hold(0.7, { mouth: 1, sq: 0.25, armL: 1, armR: 1 }),           // bocejo esticado
      hold(0.3, { mouth: 0, sq: 0, armL: 0, armR: 0 }),
      call(() => B.pose({ sleep: 1, sq: -0.15 })),
    ],
    amiga: () => [
      face(world.WORM), say('gasp'), emo('!'), hold(0.06, { sur: 1, mouth: 1 }), jump(0.35, 0.4, 1), shake(0.35, 0.22, 28),
      hold(0.3, { sur: 0.2, mouth: 0.3 }), go(SPOT.friend), face(world.WORM),
      say('hi'), emo('heart'), wiggle(1.2, t => { B.S.armR.set(0.9 + 0.25 * Math.sin(t * 16)); B.mouth.set(0.5); }),
      hold(0.2, { armR: 0, mouth: 0 }), faceCam(),
    ],
    sombra: () => [
      hold(0.2, { sur: 0.4 }), go(SPOT.shade), faceCam(), emo('notes', 0.8),
      say('squish', 0.7), hold(0.15, { sq: -0.3 }), hold(0.4, { sq: -0.22, fwd: -0.28, armL: 0.55, armR: 0.55, sur: 0 }),
      call(() => B.pose({ sleep: 1 })),
    ],
    fruta: () => [
      call(() => B.pose({ sleep: 0, sur: 0.8, sq: 0, armL: 0, armR: 0 })), hold(0.3, { fwd: -0.35, mouth: 1 }),
      call(() => { world.dropFruit(B); sfx('slideDown', 0.6); world.emote('!'); }), wait(0.62),
      call(() => { B.pose({ mouth: 0, fwd: 0 }); B.S.sq.kick(-0.4).set(0); sfx('chomp'); sfx('squish'); }),
      chew(4), hold(0.1, { sur: 0 }), joy(), faceCam(),
    ],
    pica: () => [
      wait(0.7), say('zap'), emo('!'), hold(0.06, { sur: 1, mouth: 1, sleep: 0, sq: 0 }), jump(0.6, 0.5, 1), shake(0.25, 0.3, 30),
      call(() => { B.pose({ bloat: 1, mouth: 0.5 }); sfx('inflate'); }),
      wiggle(1.2, t => B.S.sq.set(0.12 * Math.sin(t * 14))), hold(0.2, { sq: 0, mouth: 0.2, sur: 0.4 }),
    ],
    insonia: () => [say('gasp'), emo('!'), hold(0.2, { sur: 1, mouth: 0.6, sleep: 0, sq: 0 }), jump(0.3, 0.4, 1), call(() => { B.chase = true; })],
    acende: () => [say('tada'), emo('spark'), hold(0.5, { fwd: -0.3, sur: 0.5, mouth: 0.4, armL: 0.8, armR: 0.8 }), hold(0.3, { fwd: 0, armL: 0, armR: 0, mouth: 0 })],
    poliniza: () => [emo('?'), hold(0.6, { fwd: -0.25, sur: 0.5 }), hold(0.2, { fwd: 0, sur: 0 })],
    pedra: () => [say('gasp'), emo('!'), hold(0.05, { sur: 1 }), jump(0.25, 0.35, 1), hold(0.2, { sur: 0 })],
    noite: () => [hold(0.4, { fwd: -0.2, sur: 0.3 }), hold(0.2, { fwd: 0, sur: 0 })],
    boanoite: () => [
      call(() => B.pose({ sleep: 0, sq: 0, fwd: 0 })), go(SPOT.sleep, 0.8), faceCam(),
      say('yawn'), hold(0.8, { mouth: 1, sq: 0.25, armL: 1, armR: 1 }), hold(0.3, { mouth: 0, sq: 0, armL: 0.3, armR: 0.3 }),
      call(() => B.pose({ sleep: 1, sq: -0.2, sway: 0.15 })),
    ],
  };
  return ACTS;
}

window.Brota = { Anim, Actor, makeActs, SPOT, groundY };
