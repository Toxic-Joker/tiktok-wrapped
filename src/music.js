/* music.js — an original soundtrack generated live with the Web Audio API.
   No audio files, no network. The arrangement follows the story: each slide sets an energy level (1-4),
   reveals get an impact + filter sweep in time with the count-up, slide changes get a whoosh,
   and build slides get a riser into the next drop.
   The engine is deterministic and works on an AudioContext or an OfflineAudioContext (for testing). */
(function (root) {
  'use strict';
  const TTW = (root.TTW = root.TTW || {});

  const BPM = 108;
  const STEP = 60 / BPM / 4; // 16th note
  const BEAT = STEP * 4;
  const BAR = BEAT * 4;
  // A minor: Am - F - C - G (i VI III VII)
  const PROG = [
    { root: 45, pad: [57, 60, 64] },
    { root: 41, pad: [57, 60, 65] },
    { root: 48, pad: [55, 60, 64] },
    { root: 43, pad: [55, 59, 62] },
  ];
  // Two-bar hook for energy 4, A minor pentatonic, 8th notes (null = rest)
  const HOOK = [76, null, 74, 72, null, 69, 72, null, 74, null, 72, 69, null, 67, 69, null];
  const TONE = [500, 1300, 2400, 4200, 7500]; // pad/arp low-pass per energy
  const LEVEL = [0, 0.75, 0.85, 1, 1];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function prng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; }

  function createEngine(ctx, dest) {
    const rnd = prng(7);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    noise.getChannelData(0).forEach((_, i, a) => (a[i] = rnd()));

    // Computed reverb impulse (decaying noise), no recorded IR.
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.4), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = rnd() * Math.pow(1 - i / d.length, 3.2);
    }

    // Bus layout: voices -> (tone LPF -> pump) / drums / fx -> master -> duck LPF -> limiter -> dest
    const master = ctx.createGain(); master.gain.value = 0;
    const duckF = ctx.createBiquadFilter(); duckF.type = 'lowpass'; duckF.frequency.value = 18000;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    // Clean up the low-mid build-up and add a little air (measured: lows dominated the mix)
    const mud = ctx.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 280; mud.Q.value = 1.1; mud.gain.value = -5;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 3500; air.gain.value = 4;
    const makeup = ctx.createGain(); makeup.gain.value = 1.3;
    master.connect(mud).connect(air).connect(duckF).connect(comp).connect(makeup).connect(dest);

    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.9; tone.frequency.value = TONE[1];
    const pump = ctx.createGain();
    tone.connect(pump).connect(master);
    const drums = ctx.createGain(); drums.gain.value = 0.9; drums.connect(master);
    const fx = ctx.createGain(); fx.gain.value = 0.8; fx.connect(master);

    const verb = ctx.createConvolver(); verb.buffer = ir;
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.32;
    verb.connect(verbOut).connect(master);
    const delay = ctx.createDelay(1); delay.delayTime.value = STEP * 3; // dotted 8th
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const delayOut = ctx.createGain(); delayOut.gain.value = 0.28;
    const delayLP = ctx.createBiquadFilter(); delayLP.type = 'lowpass'; delayLP.frequency.value = 2600;
    delay.connect(delayLP).connect(fb).connect(delay);
    delayLP.connect(delayOut);
    const dPan = ctx.createStereoPanner(); dPan.pan.value = 0.45; delayOut.connect(dPan).connect(tone);

    let t0 = 0, nextStep = 0, started = false;
    const energyAt = [{ t: 0, e: 1 }]; // sorted list of energy changes
    const energy = (t) => { let e = 1; for (const x of energyAt) if (x.t <= t + 1e-6) e = x.e; return e; };

    /* ---------- voices ---------- */
    const pan = (v) => { const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
    const padHP = ctx.createBiquadFilter(); padHP.type = 'highpass'; padHP.frequency.value = 170; padHP.connect(tone);
    function env(g, t, peak, a, d, sustain = 0.0001, hold = 0) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      if (hold) g.gain.setValueAtTime(peak, t + a + hold);
      g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + hold + d);
    }
    function noiseSrc(t, dur) {
      const s = ctx.createBufferSource(); s.buffer = noise;
      s.start(t, (t * 7.3) % 1.5); s.stop(t + dur);
      return s;
    }
    function kick(t, v = 1) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
      env(g, t, 0.75 * v, 0.003, 0.34);
      o.connect(g).connect(drums); o.start(t); o.stop(t + 0.45);
      // sidechain-style pump on the music bus
      pump.gain.setValueAtTime(0.4, t); pump.gain.linearRampToValueAtTime(1, t + 0.2);
    }
    function clap(t) {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      [0, 0.011, 0.022].forEach((o) => { g.gain.setValueAtTime(0.5, t + o); g.gain.exponentialRampToValueAtTime(0.12, t + o + 0.009); });
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      noiseSrc(t, 0.25).connect(f).connect(g).connect(drums);
      const s = ctx.createGain(); s.gain.value = 0.25; g.connect(s).connect(verb);
    }
    function hat(t, open, v = 1) {
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
      const g = ctx.createGain();
      env(g, t, (open ? 0.2 : 0.17) * v, 0.002, open ? 0.24 : 0.05);
      noiseSrc(t, open ? 0.3 : 0.08).connect(f).connect(g).connect(pan(open ? -0.3 : 0.3)).connect(drums);
    }
    function bass(t, midi, dur, v = 1) {
      const o = ctx.createOscillator(), sub = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = hz(midi);
      sub.type = 'sine'; sub.frequency.value = hz(midi);
      f.type = 'lowpass'; f.Q.value = 3;
      f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + Math.min(dur, 0.3));
      env(g, t, 0.2 * v, 0.008, Math.max(0.05, dur - 0.02), 0.0001);
      const sg = ctx.createGain(); sg.gain.value = 0.9;
      o.connect(f).connect(g); sub.connect(sg).connect(g); g.connect(pump);
      o.start(t); sub.start(t); o.stop(t + dur + 0.05); sub.stop(t + dur + 0.05);
    }
    function pad(t, notes, dur, v = 1) {
      // chords overlap by ~0.8 s so the bed never dips between bars; detuned pairs spread left/right
      for (const m of notes) for (const det of [-8, 8]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.028 * v, t + 0.3);
        g.gain.setValueAtTime(0.028 * v, t + dur);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.8);
        o.connect(g); g.connect(pan(det < 0 ? -0.6 : 0.6)).connect(padHP);
        const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s).connect(verb);
        o.start(t); o.stop(t + dur + 0.85);
      }
    }
    function pluck(t, midi, v = 1, send = 0.5, p = 0) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'triangle'; o2.type = 'square'; o.frequency.value = o2.frequency.value = hz(midi);
      const m2 = ctx.createGain(); m2.gain.value = 0.25;
      f.type = 'lowpass'; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(600, t + 0.22);
      env(g, t, 0.17 * v, 0.004, 0.32);
      o.connect(f); o2.connect(m2).connect(f); f.connect(g).connect(pan(p)).connect(tone);
      const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(delay);
      o.start(t); o2.start(t); o.stop(t + 0.4); o2.stop(t + 0.4);
    }
    function impact(t) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.9);
      env(g, t, 0.85, 0.004, 1.3);
      o.connect(g).connect(fx); o.start(t); o.stop(t + 1.4);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(9000, t); f.frequency.exponentialRampToValueAtTime(250, t + 0.7);
      const ng = ctx.createGain(); env(ng, t, 0.3, 0.002, 0.8);
      noiseSrc(t, 0.9).connect(f).connect(ng).connect(fx);
      const s = ctx.createGain(); s.gain.value = 0.6; ng.connect(s).connect(verb);
    }
    function whoosh(t) {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
      f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(3800, t + 0.22); f.frequency.exponentialRampToValueAtTime(900, t + 0.42);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      noiseSrc(t, 0.5).connect(f).connect(g).connect(fx);
    }
    let riserNodes = [];
    function riser(t, dur) {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
      f.frequency.setValueAtTime(250, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + dur);
      g.gain.setValueAtTime(0.22, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
      const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
      src.connect(f).connect(g).connect(fx); src.start(t); src.stop(t + dur + 0.1);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
      og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.035, t + dur);
      og.gain.setValueAtTime(0.035, t + dur); og.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
      o.connect(og).connect(tone); o.start(t); o.stop(t + dur + 0.1);
      riserNodes = [g, og];
    }
    function cutRiser(t) {
      for (const g of riserNodes) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.03); }
      riserNodes = [];
    }

    /* ---------- sequencer ---------- */
    function scheduleStep(n, t) {
      const e = energy(t);
      const s = n % 16, bar = Math.floor(n / 16), ch = PROG[bar % 4];
      if (s === 0) pad(t, ch.pad, BAR, e >= 3 ? 1 : 1.2);
      if (e === 1 && (s === 0 || s === 6 || s === 10)) pluck(t, ch.pad[s === 0 ? 2 : s === 6 ? 1 : 0] + 12, 0.55, 0.8, s === 6 ? -0.4 : 0.4); // soft shimmer
      if (e >= 2) {
        if (e === 2 && s === 0) bass(t, ch.root, BAR - 0.05, 0.75);
        const arpEvery = e >= 4 ? 1 : 2;
        if (s % arpEvery === 0) {
          const i = s / arpEvery;
          const notes = [ch.pad[0], ch.pad[1], ch.pad[2], ch.pad[1] + 12];
          pluck(t, notes[i % 4] + (e >= 4 ? 12 : 0), e >= 4 ? 0.7 : 0.85, e === 2 ? 0.6 : 0.35, i % 2 ? 0.35 : -0.35);
        }
        if (s % 4 === 2) hat(t, e >= 4, e === 2 ? 0.6 : 1);
      }
      if (e >= 3) {
        if (s % 4 === 0) kick(t);
        if (s === 4 || s === 12) clap(t);
        if (s % 2 === 0) bass(t, ch.root + (e >= 4 && s % 4 === 2 ? 12 : 0), STEP * 1.8, 0.9);
        if (s % 2 === 0 && s % 4 !== 2) hat(t, false, 0.55);
      }
      if (e >= 4) {
        if (s % 2 === 1) hat(t, false, 0.35);
        if (s % 2 === 0) { const h = HOOK[((bar % 2) * 16 + s) / 2]; if (h) pluck(t, h, 1, 0.45, 0); }
        if (s === 15 && bar % 4 === 3) clap(t);
      }
    }

    const nextGrid = (t, unit) => t0 + Math.ceil((t - t0 - 1e-4) / unit) * unit;

    return {
      BPM, BEAT, BAR,
      start(t) {
        t0 = t; nextStep = 0; started = true;
        master.gain.setValueAtTime(0.0001, t);
        master.gain.exponentialRampToValueAtTime(0.5 * LEVEL[1], t + 1.5);
      },
      /** Schedule every step that starts before `until`. */
      tick(until) {
        if (!started) return;
        while (t0 + nextStep * STEP < until) { scheduleStep(nextStep, t0 + nextStep * STEP); nextStep++; }
      },
      /** A new slide: { energy, hit, build }. Changes land on the next beat; hits on the next 8th. */
      scene(t, { energy: e = 2, hit = false, build = 0, first = false, sweep = 1.7 } = {}) {
        const beat = nextGrid(t, BEAT);
        cutRiser(t);
        if (!first) whoosh(t);
        energyAt.push({ t: beat, e }); energyAt.sort((a, b) => a.t - b.t);
        master.gain.setTargetAtTime(0.5 * LEVEL[e], beat, 0.25);
        tone.frequency.cancelScheduledValues(t);
        if (hit) {
          const at = t; // land the hit with the visual reveal, not the grid
          impact(at);
          tone.frequency.setValueAtTime(TONE[1], at);
          tone.frequency.exponentialRampToValueAtTime(TONE[e], at + sweep); // opens with the count-up
        } else {
          tone.frequency.setTargetAtTime(TONE[e], beat, 0.4);
        }
        // build = seconds until this slide auto-advances; the riser peaks right there
        if (build) riser(beat, Math.max(1, build - (beat - t) - 0.05));
      },
      duck(t, on) {
        master.gain.cancelScheduledValues(t);
        duckF.frequency.cancelScheduledValues(t);
        duckF.frequency.setTargetAtTime(on ? 700 : 18000, t, 0.12);
        master.gain.setTargetAtTime(on ? 0.12 : 0.5 * LEVEL[energy(t)], t, 0.15);
      },
      fadeOut(t, dur = 0.8) {
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(0.0001, t, dur / 4);
      },
    };
  }

  /* ---------- live player used by the story ---------- */
  let ctx = null, eng = null, timer = 0, muted = false;
  try { muted = localStorage.getItem('ttw-muted') === '1'; } catch { /* storage blocked */ }
  const out = () => ctx && ctx.destination;

  const music = {
    createEngine,
    get muted() { return muted; },
    start() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      if (ctx) { clearInterval(timer); ctx.close(); }
      ctx = new AC({ latencyHint: 'interactive' });
      const gate = ctx.createGain(); gate.gain.value = muted ? 0 : 1; gate.connect(out());
      music._gate = gate;
      const e = (eng = createEngine(ctx, gate)), c = ctx;
      e.start(c.currentTime + 0.05);
      timer = setInterval(() => e.tick(c.currentTime + 0.2), 40);
      e.tick(c.currentTime + 0.2);
    },
    scene(opts) { if (eng) eng.scene(ctx.currentTime + 0.01, opts); },
    duck(on) { if (eng) eng.duck(ctx.currentTime, on); },
    setMuted(m) {
      muted = m;
      try { localStorage.setItem('ttw-muted', m ? '1' : '0'); } catch { /* ignore */ }
      if (ctx && music._gate) music._gate.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.05);
    },
    stop() {
      if (!ctx) return;
      const c = ctx;
      clearInterval(timer); // notes already scheduled ring out under the fade
      eng.fadeOut(c.currentTime);
      ctx = null; eng = null;
      setTimeout(() => c.close(), 900);
    },
  };
  TTW.music = music;
})(typeof window !== 'undefined' ? window : globalThis);
