// Brota — sons sintetizados (WebAudio, sem arquivos): efeitos cartunescos + foley de massinha/stop-motion.
'use strict';
(function () {
  let ctx = null, master = null, muted = false, noiseBuf = null;
  const loops = {};

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  const ok = () => ctx && ctx.state === 'running';
  const rnd = (a, b) => a + Math.random() * (b - a);

  // envelope: ataque curto, decaimento exponencial
  function env(g, t, vol, dur, att = 0.005) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  // oscilador com varredura de frequência e vibrato opcional
  function tone({ type = 'sine', f0, f1 = f0, dur, vol = 0.3, at = 0, vib = 0, vibF = 20, curve = 'exp', att, out }) {
    if (!ok()) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    else o.frequency.linearRampToValueAtTime(f1, t + dur);
    if (vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = vibF; lg.gain.setValueAtTime(vib, t); lg.gain.exponentialRampToValueAtTime(0.01, t + dur);
      l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur);
    }
    env(g, t, vol, dur, att);
    o.connect(g); g.connect(out || master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // ruído filtrado (massinha, chuva, mordida)
  function noise({ dur, vol = 0.3, at = 0, type = 'bandpass', f0 = 800, f1 = f0, q = 1, att, out }) {
    if (!ok()) return;
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.playbackRate.value = rnd(0.9, 1.1);
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    env(g, t, vol, dur, att);
    s.connect(f); f.connect(g); g.connect(out || master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  const notes = (seq, { type = 'triangle', vol = 0.18, len = 0.16, gap = 0.13, at = 0 } = {}) =>
    seq.forEach((f, i) => f && tone({ type, f0: f, dur: len, vol, at: at + i * gap, att: 0.01 }));
  const N = { C4: 261.6, D4: 293.7, E4: 329.6, F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, C6: 1046.5 };

  const FX = {
    // interface
    click: () => { tone({ f0: 500, f1: 950, dur: 0.07, vol: 0.18 }); noise({ dur: 0.03, vol: 0.06, f0: 3000, q: 2 }); },
    // foley de massinha (stop-motion)
    squish: (v = 1) => { noise({ dur: 0.16, vol: 0.22 * v, f0: rnd(350, 500), f1: rnd(900, 1300), q: 5 }); tone({ f0: rnd(130, 160), f1: 70, dur: 0.12, vol: 0.18 * v }); },
    tup: () => { tone({ f0: rnd(230, 280), f1: 170, dur: 0.06, vol: 0.12 }); noise({ dur: 0.05, vol: 0.05, f0: 700, q: 4 }); },
    frame: () => noise({ dur: 0.018, vol: 0.022, type: 'highpass', f0: rnd(2500, 4000), q: 0.7, att: 0.001 }),   // "clac" de quadro
    // cartoon
    boing: (p = 1) => tone({ f0: 150 * p, f1: 480 * p, dur: 0.45, vol: 0.22, vib: 60 * p, vibF: 24, curve: 'lin' }),
    pop: () => { tone({ f0: 380, f1: 1100, dur: 0.09, vol: 0.25 }); noise({ dur: 0.04, vol: 0.08, f0: 2000, q: 1 }); },
    thud: () => { tone({ f0: 110, f1: 40, dur: 0.22, vol: 0.4 }); noise({ dur: 0.15, vol: 0.18, type: 'lowpass', f0: 600, f1: 150 }); },
    slideUp: (d = 0.3) => tone({ type: 'triangle', f0: 420, f1: 1300, dur: d, vol: 0.13, vib: 25, vibF: 9, curve: 'lin' }),
    slideDown: (d = 0.5) => tone({ type: 'triangle', f0: 1500, f1: 300, dur: d, vol: 0.12, vib: 30, vibF: 9, curve: 'lin' }),
    gasp: () => { tone({ f0: 500, f1: 1600, dur: 0.12, vol: 0.18 }); tone({ type: 'square', f0: 900, f1: 1300, dur: 0.08, vol: 0.04, at: 0.02 }); },
    chomp: () => { noise({ dur: 0.06, vol: 0.25, f0: 1400, f1: 700, q: 3 }); tone({ type: 'square', f0: 160, f1: 110, dur: 0.05, vol: 0.08 }); },
    gulp: () => { tone({ f0: 340, f1: 140, dur: 0.14, vol: 0.25 }); tone({ f0: 500, f1: 250, dur: 0.08, vol: 0.12, at: 0.08 }); },
    yawn: () => {
      if (!ok()) return;
      const t = ctx.currentTime, f = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(240, t); o.frequency.linearRampToValueAtTime(300, t + 0.3); o.frequency.linearRampToValueAtTime(150, t + 1.0);
      f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(900, t + 0.3); f.frequency.linearRampToValueAtTime(350, t + 1.0);
      env(g, t, 0.12, 1.05, 0.15); o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 1.1);
    },
    hi: () => { tone({ f0: 700, f1: 900, dur: 0.1, vol: 0.14 }); tone({ f0: 950, f1: 1200, dur: 0.12, vol: 0.14, at: 0.12 }); },
    yay: () => { tone({ f0: 600, f1: 1200, dur: 0.18, vol: 0.14, vib: 40, vibF: 18 }); },
    zap: () => { tone({ type: 'square', f0: 1400, f1: 180, dur: 0.18, vol: 0.12 }); tone({ f0: 1300, f1: 800, dur: 0.12, vol: 0.18, at: 0.18 }); },
    inflate: () => tone({ type: 'triangle', f0: 180, f1: 750, dur: 1.0, vol: 0.14, vib: 30, vibF: 12, curve: 'lin' }),
    melt: () => { tone({ type: 'triangle', f0: 650, f1: 120, dur: 1.6, vol: 0.14, vib: 40, vibF: 6, curve: 'lin' }); noise({ dur: 1.4, vol: 0.12, f0: 900, f1: 250, q: 6, at: 0.2, att: 0.3 }); },
    plink: () => tone({ f0: rnd(1500, 2600), f1: rnd(900, 1300), dur: 0.09, vol: 0.08 }),
    whoosh: () => noise({ dur: 0.6, vol: 0.12, f0: 300, f1: 1800, q: 1.5, att: 0.2 }),
    tada: () => notes([N.C5, N.E5, N.G5, N.C6], { gap: 0.09, len: 0.22, vol: 0.13 }),
    sunrise: () => { tone({ type: 'triangle', f0: 300, f1: 900, dur: 0.7, vol: 0.1, vib: 15, vibF: 7, curve: 'lin' }); notes([N.C5, N.E5, N.G5], { at: 0.55, gap: 0.08, vol: 0.1 }); },
    grow: () => tone({ type: 'triangle', f0: 300, f1: 1000, dur: 0.5, vol: 0.12, vib: 20, vibF: 16, curve: 'lin' }),
    sad: () => { tone({ type: 'sawtooth', f0: 220, f1: 205, dur: 0.3, vol: 0.06 }); tone({ type: 'sawtooth', f0: 205, f1: 190, dur: 0.3, vol: 0.06, at: 0.32 }); tone({ type: 'sawtooth', f0: 190, f1: 150, dur: 0.7, vol: 0.06, at: 0.64, vib: 8, vibF: 6 }); },
    win: () => notes([N.C5, N.E5, N.G5, N.E5, N.F4 * 2, N.A4 * 2, N.C6], { type: 'sine', gap: 0.16, len: 0.3, vol: 0.14 }),
    buzz: (dur = 1.5) => {
      if (!ok()) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 190; l.frequency.value = 11; lg.gain.value = 25;
      l.connect(lg); lg.connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 900;
      env(g, t, 0.05, dur, 0.15); o.connect(f); f.connect(g); g.connect(master);
      o.start(t); l.start(t); o.stop(t + dur); l.stop(t + dur);
    },
  };

  // sons contínuos: chuva, grilos, ronco
  function loop(name, on) {
    if (!ok()) return;
    if (on && !loops[name]) {
      const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(master);
      const L = { g, nodes: [], timer: null };
      if (name === 'rain') {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), h = ctx.createBiquadFilter();
        s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 2400; h.type = 'highpass'; h.frequency.value = 500;
        s.connect(f); f.connect(h); h.connect(g); s.start(); L.nodes.push(s);
        L.timer = setInterval(() => FX.plink(), 140);
        g.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.5);
      } else if (name === 'night') {
        L.timer = setInterval(() => {                               // grilos
          for (let i = 0; i < 3; i++) tone({ f0: 4400, f1: 4300, dur: 0.035, vol: 0.025, at: i * 0.06, out: g });
          if (Math.random() < 0.3) tone({ f0: rnd(1800, 2600), f1: rnd(2600, 3200), dur: 0.15, vol: 0.02, out: g }); // vagalume
        }, 650);
        g.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.0);
      } else if (name === 'snore') {
        L.timer = setInterval(() => noise({ dur: 1.0, vol: 0.05, type: 'lowpass', f0: 300, f1: 600, att: 0.4, out: g }), 2200);
        g.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.5);
      }
      loops[name] = L;
    } else if (!on && loops[name]) {
      const L = loops[name]; delete loops[name];
      clearInterval(L.timer);
      L.g.gain.cancelScheduledValues(ctx.currentTime);
      L.g.gain.setValueAtTime(Math.max(0.0001, L.g.gain.value), ctx.currentTime);
      L.g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      setTimeout(() => { L.nodes.forEach(n => n.stop()); L.g.disconnect(); }, 700);
    }
  }

  window.Sfx = {
    unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); },
    play(name, ...a) { if (FX[name]) FX[name](...a); },
    loop,
    stopAll() { for (const k of Object.keys(loops)) loop(k, false); },
    get muted() { return muted; },
    get state() { return ctx ? ctx.state : "off"; },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.55; return muted; },
  };
})();
