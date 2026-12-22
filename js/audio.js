/* ==========================================================================
   DinoDex — Áudio 8-bit Sintetizado (Web Audio API — Módulo ES)
   ========================================================================== */

export const Sound = (() => {
  let ctx = null;
  let muted = false;
  let ambientReady = false;
  let ambientMaster = null;
  let breezeGain = null;
  let riverGain = null;
  let rainGain = null;
  let windGain = null;
  let breezeFilter = null;
  let windFilter = null;
  let cricketTimer = 1.6;
  let ambientClock = 0;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function ensureAmbientGraph() {
    if (ambientReady || muted || !ctx || ctx.state !== 'running') return;
    try {
      // Buffer de ruído suave em loop (2s) compartilhado entre brisa, água corrente, chuva e vento forte
      const len = Math.max(22050, Math.floor(ctx.sampleRate * 2));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.06 * white) / 1.06;
        data[i] = Math.max(-1, Math.min(1, last * 2.4 + white * 0.22));
      }

      ambientMaster = ctx.createGain();
      ambientMaster.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
      ambientMaster.connect(ctx.destination);

      const makeNoiseBed = (filterType, freq, q) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(freq, ctx.currentTime);
        filter.Q.setValueAtTime(q, ctx.currentTime);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ambientMaster);
        src.start();
        return { filter, gain };
      };

      const b = makeNoiseBed('bandpass', 420, 0.9);
      const r = makeNoiseBed('bandpass', 780, 1.3);
      const rn = makeNoiseBed('bandpass', 1850, 0.7);
      const wd = makeNoiseBed('bandpass', 260, 1.5);
      breezeFilter = b.filter;
      breezeGain = b.gain;
      riverGain = r.gain;
      rainGain = rn.gain;
      windFilter = wd.filter;
      windGain = wd.gain;
      ambientReady = true;
    } catch {
      ambientReady = false;
    }
  }

  function playDistantThunder() {
    if (muted || !ctx || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime;
      const dur = 1.65 + Math.random() * 0.7;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(76 + Math.random() * 18, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + dur);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(160, now);
      filter.frequency.exponentialRampToValueAtTime(62, now + dur);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ambientMaster || ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    } catch {}
  }

  function tone(freq, duration, type = 'square', gainVal = 0.08, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playCricketChirp() {
    if (muted || !ctx || ctx.state !== 'running') return;
    const base = 3900 + Math.random() * 550;
    const pulses = 2 + ((Math.random() * 2) | 0);
    for (let i = 0; i < pulses; i++) {
      tone(base + i * 35, 0.045, 'sine', 0.011, i * 0.075);
    }
  }

  function updateAmbient(dt, env) {
    if (muted) {
      if (ambientMaster && ctx) {
        ambientMaster.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      }
      return;
    }
    if (!ctx || ctx.state !== 'running') return;
    ensureAmbientGraph();
    if (!ambientReady) return;

    ambientClock += dt;
    const now = ctx.currentTime;
    const active = env && env.explore;
    ambientMaster.gain.setTargetAtTime(active ? 1 : 0.18, now, 0.25);

    const rainAmt = active ? Math.max(0, Math.min(1, env.rain || 0)) : 0;
    const stormAmt = active ? Math.max(0, Math.min(1, env.storm || 0)) : 0;
    const windAmt = active ? Math.max(0, Math.min(1, env.wind || 0)) : 0;
    const riverAmt = active ? Math.max(0, Math.min(1, env.nearWater || 0)) : 0;
    const windWave = 0.65 + 0.35 * Math.sin(ambientClock * 0.42) * Math.cos(ambientClock * 0.19);
    const gustWave = 0.72 + 0.28 * Math.sin(ambientClock * 1.15) * Math.sin(ambientClock * 0.47 + 1.2);
    const isOpenBiome = env && (env.biome === 'meadow' || env.biome === 'canyon' || env.biome === 'camp' || env.biome === 'forest' || env.biome === 'snow');
    const breezeTarget = active ? (isOpenBiome ? 0.022 : 0.012) * windWave : 0.0001;
    const riverTarget = active ? 0.0001 + riverAmt * 0.044 : 0.0001;
    const rainTarget = active ? 0.0001 + rainAmt * 0.036 + stormAmt * 0.044 : 0.0001;
    const windTarget = active ? 0.0001 + windAmt * 0.058 * gustWave : 0.0001;

    breezeFilter.frequency.setTargetAtTime(340 + windWave * 210, now, 0.35);
    breezeGain.gain.setTargetAtTime(breezeTarget, now, 0.3);
    riverGain.gain.setTargetAtTime(riverTarget, now, 0.28);
    rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
    if (windFilter && windGain) {
      windFilter.frequency.setTargetAtTime(220 + windAmt * 320 * gustWave, now, 0.3);
      windGain.gain.setTargetAtTime(windTarget, now, 0.32);
    }

    // Grilos noturnos suaves e não repetitivos (pausados durante clima severo, chuva, neve ou vulcão)
    if (active && env.isNight && rainAmt < 0.28 && windAmt < 0.35 && env.biome !== 'volcano' && env.biome !== 'snow') {
      cricketTimer -= dt;
      if (cricketTimer <= 0) {
        playCricketChirp();
        cricketTimer = 2.1 + Math.random() * 3.4;
      }
    }
  }

  return {
    isMuted: () => muted,
    setMuted: (val) => {
      muted = Boolean(val);
      if (ambientMaster && ctx) {
        ambientMaster.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
      }
    },
    unlock: () => {
      ensureContext();
      ensureAmbientGraph();
    },
    updateAmbient,
    thunder: playDistantThunder,
    roar: (giant = false) => {
      if (muted) return;
      const base = giant ? 82 : 128;
      tone(base, giant ? 0.36 : 0.22, 'sawtooth', giant ? 0.11 : 0.075, 0);
      tone(base * 0.72, giant ? 0.44 : 0.24, 'triangle', giant ? 0.10 : 0.065, 0.12);
      if (giant) tone(48, 0.52, 'sine', 0.10, 0.22);
    },
    companionAlert: (kind = 'fossil') => {
      if (muted) return;
      if (kind === 'rare') {
        tone(784, 0.07, 'sine', 0.07, 0);
        tone(1046, 0.09, 'sine', 0.075, 0.07);
        tone(1318, 0.12, 'triangle', 0.07, 0.14);
      } else if (kind === 'danger') {
        tone(460, 0.07, 'square', 0.065, 0);
        tone(350, 0.09, 'sawtooth', 0.065, 0.08);
      } else {
        tone(620, 0.06, 'triangle', 0.06, 0);
        tone(830, 0.08, 'sine', 0.065, 0.065);
      }
    },
    stepGrass: () => {
      tone(175, 0.04, 'triangle', 0.045, 0);
      tone(225, 0.03, 'triangle', 0.035, 0.03);
    },
    forage: () => {
      tone(523, 0.06, 'triangle', 0.07, 0);
      tone(659, 0.07, 'triangle', 0.07, 0.055);
      tone(784, 0.09, 'sine', 0.07, 0.11);
    },
    eat: () => {
      tone(340, 0.05, 'triangle', 0.07, 0);
      tone(440, 0.06, 'triangle', 0.07, 0.07);
      tone(587, 0.09, 'sine', 0.08, 0.14);
    },
    chop: () => {
      tone(160, 0.06, 'square', 0.09, 0);
      tone(110, 0.08, 'triangle', 0.08, 0.04);
    },
    treeFall: () => {
      tone(190, 0.09, 'sawtooth', 0.08, 0);
      tone(125, 0.12, 'triangle', 0.09, 0.08);
      tone(82, 0.16, 'sine', 0.10, 0.17);
    },
    campfire: () => {
      [294, 370, 440, 587].forEach((f, i) => tone(f, 0.10, 'triangle', 0.07, i * 0.07));
    },
    scan: () => {
      tone(740, 0.06, 'sine', 0.06, 0);
      tone(988, 0.08, 'sine', 0.07, 0.06);
      tone(1318, 0.10, 'triangle', 0.06, 0.12);
    },
    ui: () => tone(540, 0.05, 'square', 0.05),
    back: () => tone(320, 0.06, 'square', 0.05),
    fossil: () => {
      [587, 740, 880, 1174].forEach((f, i) => tone(f, 0.09, 'triangle', 0.08, i * 0.07));
    },
    chromatic: () => {
      [880, 1174, 1396, 1760].forEach((f, i) => tone(f, 0.11, 'sine', 0.09, i * 0.075));
    },
    encounter: () => {
      [330, 392, 494, 659, 523, 659, 784].forEach((f, i) => tone(f, 0.07, 'square', 0.07, i * 0.06));
    },
    hit: (superEff = false) => {
      tone(superEff ? 185 : 140, 0.11, 'sawtooth', 0.09, 0);
      if (superEff) {
        tone(520, 0.09, 'square', 0.07, 0.07);
        tone(740, 0.11, 'square', 0.07, 0.14);
      }
    },
    throwSphere: () => {
      tone(380, 0.06, 'triangle', 0.07, 0);
      tone(580, 0.08, 'triangle', 0.07, 0.07);
    },
    capture: () => {
      [440, 554, 659, 880].forEach((f, i) => tone(f, 0.12, 'square', 0.08, i * 0.1));
    },
    heal: () => {
      [392, 494, 587, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.08, i * 0.09));
    },
    evolve: () => {
      [330, 392, 440, 523, 587, 659, 784, 1046].forEach((f, i) => tone(f, 0.11, 'square', 0.08, i * 0.085));
    },
    victory: () => {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'square', 0.08, i * 0.11));
    }
  };
})();
