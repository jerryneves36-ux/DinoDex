/* ==========================================================================
   DinoDex — Áudio 8-bit Sintetizado (Web Audio API — Módulo ES)
   ========================================================================== */

export const Sound = (() => {
  const AUDIO_PREF_KEY = 'dinodex_audio_prefs';
  let ctx = null;
  let unlocked = false;
  let muted = false;
  let masterVolume = 0.85;
  let masterGain = null;
  let ambientReady = false;
  let ambientMaster = null;
  let breezeGain = null;
  let riverGain = null;
  let rainGain = null;
  let windGain = null;
  let fireGain = null;
  let breezeFilter = null;
  let windFilter = null;
  let cricketTimer = 1.6;
  let crackleTimer = 0.45;
  let ambientClock = 0;

  try {
    const raw = localStorage.getItem(AUDIO_PREF_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (typeof p.muted === 'boolean') muted = p.muted;
      if (typeof p.volume === 'number' && Number.isFinite(p.volume)) {
        masterVolume = Math.max(0, Math.min(1, p.volume));
      }
    }
  } catch {}

  function saveAudioPrefs() {
    try {
      localStorage.setItem(AUDIO_PREF_KEY, JSON.stringify({ muted, volume: masterVolume }));
    } catch {}
  }

  function effectiveGain() {
    return muted ? 0 : Math.max(0, Math.min(1, masterVolume));
  }

  function ensureContext() {
    if (!unlocked || muted || masterVolume <= 0.001) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (!masterGain && ctx) {
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(effectiveGain(), ctx.currentTime);
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function pitchJitter(spread = 0.08) {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  function ensureAmbientGraph() {
    if (ambientReady || muted || !ctx || ctx.state !== 'running') return;
    try {
      // Buffer de ruído suave em loop (2s) compartilhado entre brisa, água corrente, chuva, vento e fogueira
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
      ambientMaster.connect(masterGain || ctx.destination);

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
      const fr = makeNoiseBed('lowpass', 520, 1.1);
      breezeFilter = b.filter;
      breezeGain = b.gain;
      riverGain = r.gain;
      rainGain = rn.gain;
      windFilter = wd.filter;
      windGain = wd.gain;
      fireGain = fr.gain;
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
    osc.frequency.setValueAtTime(Math.max(24, freq), now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(masterGain || c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function noiseBurst(duration, filterType, freq, q, gainVal, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    try {
      const now = c.currentTime + delay;
      const len = Math.max(256, Math.floor(c.sampleRate * duration));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.setValueAtTime(q, now);
      const gain = c.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain || c.destination);
      src.start(now);
    } catch {}
  }

  function playCricketChirp() {
    if (muted || !ctx || ctx.state !== 'running') return;
    const base = 3900 + Math.random() * 550;
    const pulses = 2 + ((Math.random() * 2) | 0);
    for (let i = 0; i < pulses; i++) {
      tone(base + i * 35, 0.045, 'sine', 0.011, i * 0.075);
    }
  }

  function playFireCrackle(strength = 1) {
    if (muted || !ctx || ctx.state !== 'running') return;
    const s = Math.max(0.15, Math.min(1, strength));
    noiseBurst(0.032, 'highpass', 1800 + Math.random() * 1400, 1.4, 0.024 * s, 0);
    if (Math.random() < 0.45) {
      tone(980 + Math.random() * 620, 0.018, 'triangle', 0.012 * s, 0.01);
    }
  }

  function updateAmbient(dt, env) {
    if (muted || masterVolume <= 0.001) {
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
    const fireAmt = active ? Math.max(0, Math.min(1, env.nearFire || 0)) : 0;
    const windWave = 0.65 + 0.35 * Math.sin(ambientClock * 0.42) * Math.cos(ambientClock * 0.19);
    const gustWave = 0.72 + 0.28 * Math.sin(ambientClock * 1.15) * Math.sin(ambientClock * 0.47 + 1.2);
    const isOpenBiome = env && (env.biome === 'meadow' || env.biome === 'canyon' || env.biome === 'camp' || env.biome === 'forest' || env.biome === 'snow');
    const breezeTarget = active ? (isOpenBiome ? 0.022 : 0.012) * windWave : 0.0001;
    const riverTarget = active ? 0.0001 + riverAmt * 0.044 : 0.0001;
    const rainTarget = active ? 0.0001 + rainAmt * 0.038 + stormAmt * 0.046 : 0.0001;
    const windTarget = active ? 0.0001 + windAmt * 0.060 * gustWave : 0.0001;
    const fireTarget = active ? 0.0001 + fireAmt * 0.036 * (0.85 + 0.15 * Math.sin(ambientClock * 5.2)) : 0.0001;

    breezeFilter.frequency.setTargetAtTime(340 + windWave * 210, now, 0.35);
    breezeGain.gain.setTargetAtTime(breezeTarget, now, 0.3);
    riverGain.gain.setTargetAtTime(riverTarget, now, 0.28);
    rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
    if (windFilter && windGain) {
      windFilter.frequency.setTargetAtTime(220 + windAmt * 320 * gustWave, now, 0.3);
      windGain.gain.setTargetAtTime(windTarget, now, 0.32);
    }
    if (fireGain) {
      fireGain.gain.setTargetAtTime(fireTarget, now, 0.22);
    }

    // Estalidos orgânicos de fogueira/braseiro quando perto de fogo aceso
    if (active && fireAmt > 0.12) {
      crackleTimer -= dt;
      if (crackleTimer <= 0) {
        playFireCrackle(fireAmt);
        crackleTimer = 0.28 + Math.random() * 0.72;
      }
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
    getVolume: () => masterVolume,
    setVolume: (val) => {
      const next = Math.max(0, Math.min(1, Number(val)));
      if (!Number.isFinite(next)) return;
      masterVolume = next;
      if (masterVolume > 0.001 && muted) muted = false;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(effectiveGain(), ctx.currentTime, 0.04);
      }
      if (ambientMaster && ctx) {
        ambientMaster.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
      }
      saveAudioPrefs();
    },
    setMuted: (val) => {
      muted = Boolean(val);
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(effectiveGain(), ctx.currentTime, 0.04);
      }
      if (ambientMaster && ctx) {
        ambientMaster.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
      }
      saveAudioPrefs();
    },
    unlock: () => {
      unlocked = true;
      ensureContext();
      ensureAmbientGraph();
    },
    updateAmbient,
    thunder: playDistantThunder,
    meteorImpact: () => {
      if (muted || masterVolume <= 0.001) return;
      tone(68 * pitchJitter(0.05), 0.55, 'sawtooth', 0.14, 0);
      tone(44, 0.78, 'sine', 0.16, 0.04);
      noiseBurst(0.62, 'lowpass', 380, 0.9, 0.13, 0.02);
      tone(190, 0.22, 'triangle', 0.08, 0.06);
    },
    giantStep: (proximity = 0.5) => {
      if (muted || masterVolume <= 0.001) return;
      const p = Math.max(0.15, Math.min(1, proximity));
      const j = pitchJitter(0.06);
      tone(58 * j, 0.15, 'sine', 0.065 * p, 0);
      noiseBurst(0.09, 'lowpass', 180 * j, 0.8, 0.035 * p, 0.01);
    },
    roar: (giant = false) => {
      if (muted) return;
      const j = pitchJitter(0.06);
      const base = (giant ? 82 : 128) * j;
      tone(base, giant ? 0.36 : 0.22, 'sawtooth', giant ? 0.11 : 0.075, 0);
      tone(base * 0.72, giant ? 0.44 : 0.24, 'triangle', giant ? 0.10 : 0.065, 0.12);
      if (giant) tone(48 * j, 0.52, 'sine', 0.10, 0.22);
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
    stepTerrain: (surface = 'grass', sprinting = false) => {
      if (!unlocked || muted || masterVolume <= 0.001) return;
      const j = pitchJitter(0.09);
      const volMult = sprinting ? 1.16 : 0.88;
      if (surface === 'water') {
        noiseBurst(0.075, 'bandpass', 1180 * j, 1.4, 0.040 * volMult, 0);
        tone(290 * j, 0.05, 'sine', 0.028 * volMult, 0.015);
      } else if (surface === 'snow') {
        // Neve: crocância aguda bem sutil e macia
        noiseBurst(0.062, 'highpass', 2600 * j, 1.2, 0.030 * volMult, 0);
        noiseBurst(0.038, 'bandpass', 1800 * j, 1.5, 0.016 * volMult, 0.022);
        tone(460 * j, 0.030, 'triangle', 0.018 * volMult, 0.008);
      } else if (surface === 'sand') {
        // Areia: sussurro granular quente e suave
        noiseBurst(0.068, 'bandpass', 1320 * j, 0.78, 0.029 * volMult, 0);
        tone(178 * j, 0.032, 'sine', 0.018 * volMult, 0.014);
      } else if (surface === 'stone') {
        tone(142 * j, 0.038, 'triangle', 0.040 * volMult, 0);
        tone(265 * j, 0.024, 'square', 0.016 * volMult, 0.008);
      } else {
        // Grama: toque fofo e leve de folhas
        noiseBurst(0.042, 'bandpass', 880 * j, 1.35, 0.022 * volMult, 0);
        tone(168 * j, 0.034, 'triangle', 0.030 * volMult, 0);
        tone(218 * j, 0.026, 'sine', 0.022 * volMult, 0.022);
      }
    },
    eggPickup: () => {
      if (!unlocked || muted || masterVolume <= 0.001) return;
      const j = pitchJitter(0.04);
      tone(587 * j, 0.075, 'sine', 0.070, 0);
      tone(784 * j, 0.085, 'triangle', 0.068, 0.06);
      tone(1046 * j, 0.13, 'sine', 0.075, 0.125);
    },
    eggHatch: () => {
      if (!unlocked || muted || masterVolume <= 0.001) return;
      const j = pitchJitter(0.04);
      // Dois estalinhos leves de casca + acorde fofo de nascimento
      noiseBurst(0.032, 'highpass', 2400 * j, 1.8, 0.042, 0);
      noiseBurst(0.028, 'highpass', 2900 * j, 2.0, 0.036, 0.09);
      tone(523 * j, 0.08, 'triangle', 0.068, 0.15);
      tone(659 * j, 0.085, 'triangle', 0.070, 0.22);
      tone(784 * j, 0.09, 'sine', 0.072, 0.29);
      tone(1046 * j, 0.11, 'sine', 0.076, 0.36);
      tone(1318 * j, 0.16, 'sine', 0.068, 0.44);
    },
    coinSell: () => {
      if (!unlocked || muted || masterVolume <= 0.001) return;
      const j = pitchJitter(0.03);
      tone(988 * j, 0.065, 'sine', 0.068, 0);
      tone(1318 * j, 0.09, 'triangle', 0.065, 0.055);
      tone(1568 * j, 0.075, 'sine', 0.058, 0.115);
      tone(1976 * j, 0.13, 'sine', 0.062, 0.165);
    },
    rareEncounter: (kind = 'variant') => {
      if (!unlocked || muted || masterVolume <= 0.001) return;
      const j = pitchJitter(0.04);
      if (kind === 'egg') {
        tone(659 * j, 0.10, 'sine', 0.065, 0);
        tone(880 * j, 0.11, 'sine', 0.068, 0.065);
        tone(1175 * j, 0.12, 'triangle', 0.064, 0.13);
        tone(1568 * j, 0.17, 'sine', 0.070, 0.20);
      } else {
        // Rugidinho curto e suave + acorde cristalino
        tone(240 * j, 0.11, 'sawtooth', 0.045, 0);
        tone(185 * j, 0.14, 'triangle', 0.048, 0.07);
        tone(784 * j, 0.09, 'sine', 0.062, 0.16);
        tone(1046 * j, 0.10, 'sine', 0.065, 0.22);
        tone(1318 * j, 0.12, 'triangle', 0.062, 0.28);
        tone(1568 * j, 0.16, 'sine', 0.065, 0.35);
      }
    },
    levelUp: () => {
      if (!unlocked || muted || masterVolume <= 0.001) return;
      tone(523, 0.085, 'triangle', 0.072, 0);
      tone(659, 0.085, 'triangle', 0.072, 0.075);
      tone(784, 0.09, 'sine', 0.074, 0.15);
      tone(1046, 0.11, 'sine', 0.078, 0.23);
      tone(1318, 0.20, 'sine', 0.072, 0.32);
    },
    stepGrass: () => {
      const j = pitchJitter(0.08);
      tone(175 * j, 0.04, 'triangle', 0.042, 0);
      tone(225 * j, 0.03, 'triangle', 0.032, 0.03);
    },
    discoveryChime: (kind = 'village') => {
      if (muted || masterVolume <= 0.001) return;
      if (kind === 'golden_egg') {
        [659, 880, 1175, 1568, 1760].forEach((f, i) => tone(f, 0.14, 'sine', 0.075, i * 0.07));
      } else if (kind === 'chromatic') {
        [784, 1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.13, 'sine', 0.078, i * 0.068));
      } else {
        // Vila nova descoberta: acorde caloroso de descoberta
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'triangle', 0.072, i * 0.08));
      }
    },
    forage: () => {
      const j = pitchJitter(0.06);
      tone(523 * j, 0.06, 'triangle', 0.07, 0);
      tone(659 * j, 0.07, 'triangle', 0.07, 0.055);
      tone(784 * j, 0.09, 'sine', 0.07, 0.11);
    },
    eat: () => {
      const j = pitchJitter(0.05);
      tone(340 * j, 0.05, 'triangle', 0.07, 0);
      tone(440 * j, 0.06, 'triangle', 0.07, 0.07);
      tone(587 * j, 0.09, 'sine', 0.08, 0.14);
    },
    chop: () => {
      const j = pitchJitter(0.09);
      tone(160 * j, 0.06, 'square', 0.085, 0);
      tone(110 * j, 0.08, 'triangle', 0.078, 0.04);
      noiseBurst(0.045, 'bandpass', 720 * j, 1.1, 0.032, 0.01);
    },
    pickaxe: () => {
      const j = pitchJitter(0.09);
      tone(640 * j, 0.045, 'square', 0.06, 0);
      tone(420 * j, 0.065, 'triangle', 0.068, 0.025);
      noiseBurst(0.04, 'highpass', 1900 * j, 1.2, 0.026, 0);
    },
    treeFall: () => {
      const j = pitchJitter(0.06);
      tone(190 * j, 0.09, 'sawtooth', 0.08, 0);
      tone(125 * j, 0.12, 'triangle', 0.09, 0.08);
      tone(82 * j, 0.16, 'sine', 0.10, 0.17);
    },
    campfire: () => {
      [294, 370, 440, 587].forEach((f, i) => tone(f, 0.10, 'triangle', 0.07, i * 0.07));
    },
    scan: () => {
      const j = pitchJitter(0.04);
      tone(740 * j, 0.06, 'sine', 0.06, 0);
      tone(988 * j, 0.08, 'sine', 0.07, 0.06);
      tone(1318 * j, 0.10, 'triangle', 0.06, 0.12);
    },
    ui: () => tone(540 * pitchJitter(0.03), 0.05, 'square', 0.05),
    back: () => tone(320 * pitchJitter(0.03), 0.06, 'square', 0.05),
    fossil: () => {
      const j = pitchJitter(0.05);
      [587, 740, 880, 1174].forEach((f, i) => tone(f * j, 0.09, 'triangle', 0.08, i * 0.07));
    },
    chromatic: () => {
      [784, 1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.12, 'sine', 0.085, i * 0.068));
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
