/* ==========================================================================
   DinoDex — Clima Dinâmico Sazonal por Bioma (Módulo ES)
   ========================================================================== */

import { WEATHER_DEFS, WEATHER_CLASSES, BIOME_WEATHER_POOLS, WEATHER_TARGETS, normalizeWeatherId } from './data.js';

export function createWeatherSystem(deps) {
  const { makeOffscreen, mulberry32 } = deps;

  // Duração de cada evento climático: 2 a 4 minutos (120s a 240s) com transição suave de entrada e saída
  const WEATHER_MIN_DURATION = 120;
  const WEATHER_MAX_DURATION = 240;
  function rollWeatherDuration() {
    return WEATHER_MIN_DURATION + Math.random() * (WEATHER_MAX_DURATION - WEATHER_MIN_DURATION);
  }

  const weatherState = {
    current: 'clear',
    lastBiome: 'camp',
    changeTimer: 150,
    forcedWeather: null,
    // Intensidades interpoladas suavemente (0..1)
    rainIntensity: 0,
    stormIntensity: 0,
    fogIntensity: 0,
    heatIntensity: 0,
    sandIntensity: 0,
    snowIntensity: 0,
    blizzardIntensity: 0,
    ashIntensity: 0,
    sulfurIntensity: 0,
    windIntensity: 0,
    severity: 0,
    // Relâmpago e trovão distante na Chuva Forte
    thunderTimer: 9,
    lightningFlash: 0,
    // Pools pré-alocados (zero alocação por frame)
    poolsReady: false,
    rainPool: [],
    splashPool: [],
    splashCursor: 0,
    sandPool: [],
    snowPool: [],
    ashPool: [],
    rainSplashTick: 0,
    lastHudKey: ''
  };

  let severeVignetteCanvas = null;
  let fogPuffSprites = null;

  function getFogPuffSprites() {
    if (fogPuffSprites) return fogPuffSprites;
    const makePuff = (rgbCore, rgbEdge, puffs) => {
      const cv = makeOffscreen(256, 96);
      const c = cv.getContext('2d');
      for (const [cx, cy, rx, ry, alpha] of puffs) {
        c.save();
        c.translate(cx, cy);
        c.scale(1, ry / rx);
        const g = c.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        g.addColorStop(0, `rgba(${rgbCore}, ${alpha})`);
        g.addColorStop(0.55, `rgba(${rgbEdge}, ${(alpha * 0.48).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgbEdge}, 0)`);
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, rx, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      return cv;
    };
    fogPuffSprites = {
      day: makePuff('242, 250, 246', '214, 236, 228', [
        [86, 50, 68, 30, 0.34],
        [152, 46, 76, 32, 0.32],
        [196, 56, 54, 24, 0.24],
        [54, 58, 48, 22, 0.22]
      ]),
      night: makePuff('188, 220, 236', '142, 184, 206', [
        [86, 50, 68, 30, 0.32],
        [152, 46, 76, 32, 0.29],
        [196, 56, 54, 24, 0.22],
        [54, 58, 48, 22, 0.20]
      ]),
      sulfur: makePuff('214, 200, 86', '166, 152, 54', [
        [88, 50, 66, 28, 0.30],
        [154, 46, 74, 30, 0.28],
        [198, 56, 50, 22, 0.21],
        [56, 56, 46, 22, 0.20]
      ])
    };
    return fogPuffSprites;
  }

  function getSevereVignette() {
    const { viewW, viewH } = deps.getViewSize();
    if (severeVignetteCanvas && severeVignetteCanvas.width === viewW && severeVignetteCanvas.height === viewH) {
      return severeVignetteCanvas;
    }
    severeVignetteCanvas = makeOffscreen(viewW, viewH);
    const c = severeVignetteCanvas.getContext('2d');
    const cx = viewW / 2;
    const cy = viewH / 2;
    const innerR = Math.min(viewW, viewH) * 0.22;
    const outerR = Math.max(viewW, viewH) * 0.66;
    const grad = c.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(10, 14, 22, 0)');
    grad.addColorStop(0.58, 'rgba(10, 14, 22, 0.28)');
    grad.addColorStop(1, 'rgba(10, 14, 22, 0.72)');
    c.fillStyle = grad;
    c.fillRect(0, 0, viewW, viewH);
    return severeVignetteCanvas;
  }

  function ensureWeatherPools() {
    if (weatherState.poolsReady) return;
    weatherState.poolsReady = true;
    const rng = mulberry32(9091);

    for (let i = 0; i < 140; i++) {
      weatherState.rainPool.push({
        x: rng() * 960,
        y: rng() * 640,
        len: 7 + rng() * 9,
        speed: 310 + rng() * 190
      });
    }
    for (let i = 0; i < 36; i++) {
      weatherState.splashPool.push({
        active: false,
        x: 0,
        y: 0,
        t: 0,
        dur: 0.32,
        big: false
      });
    }
    for (let i = 0; i < 130; i++) {
      weatherState.sandPool.push({
        x: rng() * 960,
        y: rng() * 640,
        speed: 220 + rng() * 260,
        w: 2 + ((rng() * 5) | 0),
        h: rng() > 0.75 ? 2 : 1,
        vy: -18 + rng() * 44,
        phase: rng() * 6.28
      });
    }
    for (let i = 0; i < 150; i++) {
      weatherState.snowPool.push({
        x: rng() * 960,
        y: rng() * 640,
        speed: 44 + rng() * 64,
        size: rng() > 0.65 ? 3 : 2,
        phase: rng() * 6.28,
        drift: 14 + rng() * 26
      });
    }
    for (let i = 0; i < 90; i++) {
      weatherState.ashPool.push({
        x: rng() * 960,
        y: rng() * 640,
        speed: 22 + rng() * 36,
        ember: rng() < 0.34,
        size: rng() > 0.7 ? 2 : 1,
        phase: rng() * 6.28
      });
    }
  }

  function getWeatherStealthFactor() {
    // Redução contínua do raio de detecção auditiva dos dinossauros em climas adversos (chuva na selva reduz detecção de predadores)
    const stormRed = weatherState.stormIntensity * 0.36;
    const sandRed = weatherState.sandIntensity * 0.34;
    const blizRed = weatherState.blizzardIntensity * 0.36;
    const drizzleRed = weatherState.rainIntensity * 0.24;
    const fogRed = weatherState.fogIntensity * 0.18;
    const snowRed = weatherState.snowIntensity * 0.12;
    const ashRed = weatherState.ashIntensity * 0.16;
    const sulfurRed = weatherState.sulfurIntensity * 0.22;
    const bestBonus = Math.max(stormRed, sandRed, blizRed, drizzleRed, fogRed, snowRed, ashRed, sulfurRed);
    return Math.max(0.56, 1 - bestBonus);
  }

  function getMobileParticleScale() {
    const narrow = typeof window !== 'undefined' && (window.innerWidth <= 768 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
    return narrow ? 0.52 : 1.0;
  }

  function getWeatherEnergyDrainMult() {
    // Tempestade de Areia e Nevasca drenam energia mais rápido ao correr com Shift
    const harsh = Math.max(weatherState.blizzardIntensity * 0.60, weatherState.sandIntensity * 0.55);
    const moderate = Math.max(weatherState.heatIntensity * 0.15, weatherState.ashIntensity * 0.18, weatherState.stormIntensity * 0.12);
    return 1 + Math.max(harsh, moderate);
  }

  function applyWeatherImmediate(weatherId, opts = {}) {
    const id = normalizeWeatherId(weatherId);
    weatherState.current = id;
    if (opts.force) weatherState.forcedWeather = id;
    else if (opts.force === false) weatherState.forcedWeather = null;
    if (typeof opts.changeTimer === 'number' && Number.isFinite(opts.changeTimer)) {
      weatherState.changeTimer = Math.max(4, opts.changeTimer);
    }
    if (opts.biome) weatherState.lastBiome = opts.biome;

    if (opts.instant) {
      const t = WEATHER_TARGETS[id] || WEATHER_TARGETS.clear;
      const isSwampRain = (opts.biome || weatherState.lastBiome) === 'swamp' && (id === 'heavy_rain' || id === 'drizzle');
      weatherState.rainIntensity = t.rain;
      weatherState.stormIntensity = t.storm;
      weatherState.fogIntensity = isSwampRain ? Math.max(t.fog, id === 'heavy_rain' ? 0.55 : 0.32) : t.fog;
      weatherState.heatIntensity = t.heat;
      weatherState.sandIntensity = t.sand;
      weatherState.snowIntensity = t.snow;
      weatherState.blizzardIntensity = t.blizzard;
      weatherState.ashIntensity = t.ash;
      weatherState.sulfurIntensity = t.sulfur;
      weatherState.windIntensity = t.wind;
      weatherState.severity = Math.max(t.storm, t.sand, t.blizzard);
    }
    updateHudWeatherIndicator();
  }

  function pickBiomeWeather(biome, nearWater, timeInfo) {
    const animTick = deps.getAnimTick();
    const dayTimeOffset = deps.getDayTimeOffset();
    const getWorldSeed = deps.getWorldSeed;
    const b = BIOME_WEATHER_POOLS[biome] ? biome : 'meadow';
    const seedVal = Math.sin((animTick + dayTimeOffset + 17) * 0.041 + getWorldSeed() * 0.0017) * 0.5 + 0.5;
    const roll = (seedVal * 0.55 + Math.random() * 0.45);
    const isMistHour = timeInfo && (timeInfo.phase === 'dawn' || timeInfo.phase === 'night');

    if (b === 'snow') {
      return roll > 0.66 ? 'blizzard' : 'light_snow';
    }
    if (b === 'canyon') {
      if (roll > 0.72) return 'sandstorm';
      if (roll > 0.24) return 'heat';
      return 'clear';
    }
    if (b === 'volcano') {
      return roll > 0.56 ? 'sulfur_fog' : 'ashfall';
    }
    if (b === 'swamp') {
      const wet = roll + nearWater * 0.18;
      if (wet > 0.82) return 'heavy_rain';
      if (wet > 0.58) return 'drizzle';
      if (isMistHour || roll > 0.30) return 'fog';
      return 'clear';
    }
    // camp, meadow, forest
    const wetBias = (b === 'forest' ? 0.16 : 0.06) + nearWater * 0.16;
    if (roll + wetBias > 0.88) return 'heavy_rain';
    if (roll + wetBias > 0.66) return 'drizzle';
    if (isMistHour && roll > 0.44 && b !== 'camp') return 'fog';
    return 'clear';
  }

  function measureNearWater(tx, ty) {
    const getWorldTileData = deps.getWorldTileData;
    let waterHits = 0;
    let total = 0;
    for (let dy = -5; dy <= 5; dy += 2) {
      for (let dx = -5; dx <= 5; dx += 2) {
        total += 1;
        const c = getWorldTileData(tx + dx, ty + dy);
        if (c && c.water) waterHits += 1;
      }
    }
    return Math.min(1, waterHits / Math.max(1, total * 0.35));
  }

  function updateHudWeatherIndicator() {
    const def = WEATHER_DEFS[weatherState.current] || WEATHER_DEFS.clear;
    const key = `${def.id}:${def.cls}`;
    if (key === weatherState.lastHudKey) return;
    weatherState.lastHudKey = key;
    const el = document.getElementById('hud-weather');
    if (!el) return;
    el.textContent = def.label;
    for (const c of WEATHER_CLASSES) el.classList.remove(c);
    el.classList.add(def.cls);
    const stealthPct = Math.round((1 - getWeatherStealthFactor()) * 100);
    el.title = def.severe
      ? `${def.label} — Clima severo: visão reduzida, furtividade +${Math.max(25, stealthPct)}%${def.drainMult > 1.2 ? ' e corrida gasta mais energia' : ''}`
      : `${def.label} — Clima dinâmico do bioma atual`;
  }

  function updateWeather(dt, biome, nearWater, timeInfo) {
    const state = deps.getState();
    const mode = deps.getMode();
    const Sound = deps.Sound;
    const progressMission = deps.progressMission;
    const resolvedBiome = BIOME_WEATHER_POOLS[biome] ? biome : 'meadow';
    const biomeChanged = resolvedBiome !== weatherState.lastBiome;
    weatherState.lastBiome = resolvedBiome;

    if (weatherState.forcedWeather) {
      weatherState.current = normalizeWeatherId(weatherState.forcedWeather);
    } else {
      const pool = BIOME_WEATHER_POOLS[resolvedBiome];
      weatherState.changeTimer -= dt;
      if ((biomeChanged && !pool.includes(weatherState.current)) || weatherState.changeTimer <= 0) {
        weatherState.current = pickBiomeWeather(resolvedBiome, nearWater, timeInfo);
        weatherState.changeTimer = rollWeatherDuration();
      }
    }

    const t = WEATHER_TARGETS[weatherState.current] || WEATHER_TARGETS.clear;
    const swampFogBonus = resolvedBiome === 'swamp' && (weatherState.current === 'heavy_rain' || weatherState.current === 'drizzle')
      ? (weatherState.current === 'heavy_rain' ? 0.54 : 0.30)
      : 0;
    const targetFog = Math.max(t.fog, swampFogBonus);
    const lerp = Math.min(1, dt * 0.28);

    weatherState.rainIntensity += (t.rain - weatherState.rainIntensity) * lerp;
    weatherState.stormIntensity += (t.storm - weatherState.stormIntensity) * lerp;
    weatherState.fogIntensity += (targetFog - weatherState.fogIntensity) * lerp;
    weatherState.heatIntensity += (t.heat - weatherState.heatIntensity) * lerp;
    weatherState.sandIntensity += (t.sand - weatherState.sandIntensity) * lerp;
    weatherState.snowIntensity += (t.snow - weatherState.snowIntensity) * lerp;
    weatherState.blizzardIntensity += (t.blizzard - weatherState.blizzardIntensity) * lerp;
    weatherState.ashIntensity += (t.ash - weatherState.ashIntensity) * lerp;
    weatherState.sulfurIntensity += (t.sulfur - weatherState.sulfurIntensity) * lerp;
    weatherState.windIntensity += (t.wind - weatherState.windIntensity) * lerp;
    weatherState.severity = Math.max(weatherState.stormIntensity, weatherState.sandIntensity, weatherState.blizzardIntensity);

    // Trovões distantes ocasionais e clarão sutil durante Chuva Forte
    if (weatherState.lightningFlash > 0) {
      weatherState.lightningFlash = Math.max(0, weatherState.lightningFlash - dt * 2.4);
    }
    if (weatherState.stormIntensity > 0.55 && state.started && mode === 'EXPLORE') {
      weatherState.thunderTimer -= dt;
      if (weatherState.thunderTimer <= 0) {
        weatherState.thunderTimer = 8.5 + Math.random() * 11;
        weatherState.lightningFlash = 0.24;
        Sound.thunder();
      }
    }

    // Rastreia sobrevivência em Nevasca na Tundra para Missão de Campo
    if (state.started && mode === 'EXPLORE' && weatherState.blizzardIntensity > 0.55 && resolvedBiome === 'snow') {
      weatherState.blizzardSurviveSec = (weatherState.blizzardSurviveSec || 0) + dt;
      if (weatherState.blizzardSurviveSec >= 4.0) {
        progressMission('survive_blizzard', 1);
      }
    } else if (weatherState.blizzardIntensity < 0.2) {
      weatherState.blizzardSurviveSec = 0;
    }

    updateHudWeatherIndicator();
  }

  function drawWeatherOverlay(dt, timeInfo) {
    const ctx = deps.getCtx();
    const { viewW, viewH } = deps.getViewSize();
    const animTick = deps.getAnimTick();
    const mobileScale = getMobileParticleScale();
    const nightAlpha = (timeInfo && typeof timeInfo.nightAlpha === 'number') ? timeInfo.nightAlpha : 0;
    ensureWeatherPools();

    // 1. Calor seco do Cânion: ondas sutis de distorção térmica e brilho quente
    if (weatherState.heatIntensity > 0.03) {
      const h = weatherState.heatIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(255, 190, 86, ${(h * 0.09).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      for (let i = 0; i < 4; i++) {
        const y = Math.round(((i + 0.45) / 4) * viewH + Math.sin(animTick * 2.1 + i * 1.7) * 6);
        const shift = Math.round(Math.sin(animTick * 3.4 + i * 2.3) * 18);
        ctx.fillStyle = `rgba(255, 224, 150, ${(h * 0.055).toFixed(3)})`;
        ctx.fillRect(shift, y, viewW, 3);
        ctx.fillRect(-shift, y + 6, viewW, 2);
      }
      ctx.restore();
    }

    // 2. Neblina baixa com degradê suave e nuvens em parallax (zero faixas retangulares)
    if (weatherState.fogIntensity > 0.03) {
      const f = weatherState.fogIntensity;
      const isNight = timeInfo.phase === 'night';
      const puffs = getFogPuffSprites();
      const puffSprite = isNight ? puffs.night : puffs.day;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      const grad = ctx.createLinearGradient(0, 0, 0, viewH);
      if (isNight) {
        grad.addColorStop(0, `rgba(154, 192, 212, ${(f * 0.20).toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(162, 198, 214, ${(f * 0.07).toFixed(3)})`);
        grad.addColorStop(1, `rgba(146, 184, 206, ${(f * 0.24).toFixed(3)})`);
      } else {
        grad.addColorStop(0, `rgba(222, 240, 234, ${(f * 0.24).toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(226, 242, 236, ${(f * 0.08).toFixed(3)})`);
        grad.addColorStop(1, `rgba(214, 235, 228, ${(f * 0.28).toFixed(3)})`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
      for (let i = 0; i < 6; i++) {
        const puffW = 290 + (i % 3) * 110;
        const puffH = 92 + (i % 2) * 34;
        const mx = ((animTick * (9 + i * 2.8) + i * 191) % (viewW + puffW)) - puffW;
        const my = ((i + 0.35) / 6) * viewH - puffH * 0.5 + Math.sin(animTick * 0.55 + i * 1.4) * 18;
        ctx.globalAlpha = Math.min(0.85, f * (0.48 + (i % 2) * 0.16));
        ctx.drawImage(puffSprite, mx, my, puffW, puffH);
      }
      ctx.restore();
    }

    // 3. Névoa sulfurosa das Terras Vulcânicas com degradê suave e plumas orgânicas
    if (weatherState.sulfurIntensity > 0.03) {
      const sf = weatherState.sulfurIntensity;
      const puffSprite = getFogPuffSprites().sulfur;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      const grad = ctx.createLinearGradient(0, 0, 0, viewH);
      grad.addColorStop(0, `rgba(150, 138, 46, ${(sf * 0.19).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(148, 136, 44, ${(sf * 0.06).toFixed(3)})`);
      grad.addColorStop(1, `rgba(136, 122, 38, ${(sf * 0.24).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
      for (let i = 0; i < 5; i++) {
        const puffW = 260 + (i % 3) * 100;
        const puffH = 86 + (i % 2) * 30;
        const mx = ((animTick * (7.5 + i * 2.4) + i * 167) % (viewW + puffW)) - puffW;
        const my = ((i + 0.4) / 5) * viewH - puffH * 0.5 + Math.sin(animTick * 0.72 + i * 1.3) * 15;
        ctx.globalAlpha = Math.min(0.82, sf * (0.45 + (i % 2) * 0.16));
        ctx.drawImage(puffSprite, mx, my, puffW, puffH);
      }
      ctx.restore();
    }

    // 4. Garoa leve e Chuva forte (pool reciclado + poças/ondulações + clarão de relâmpago)
    if (weatherState.rainIntensity > 0.03) {
      const r = weatherState.rainIntensity;
      const st = weatherState.stormIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(14, 28, 52, ${(r * 0.14 + st * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      const windTilt = 0.24 + st * 0.16;
      const speedMult = 1 + st * 0.42;
      const count = Math.max(12, Math.min(weatherState.rainPool.length, Math.round(weatherState.rainPool.length * (0.28 + r * 0.72) * mobileScale)));
      ctx.strokeStyle = st > 0.4
        ? `rgba(202, 232, 255, ${(0.34 + r * 0.42).toFixed(2)})`
        : `rgba(198, 234, 255, ${(0.24 + r * 0.36).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const d = weatherState.rainPool[i];
        d.x -= d.speed * windTilt * speedMult * dt;
        d.y += d.speed * speedMult * dt;
        if (d.y > viewH + 14) {
          d.y = -10 - (i % 19);
          d.x = ((d.x + i * 53) % (viewW + 140) + (viewW + 140)) % (viewW + 140);
        }
        if (d.x < -24) d.x = viewW + 24;
        const rx = d.x | 0;
        const ry = d.y | 0;
        const len = d.len + st * 4;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - Math.round(3 + st * 3), ry + len);
      }
      ctx.stroke();

      // Pool fixo de respingos e ondulações de poças (zero alocação por frame, limite adaptativo no mobile)
      weatherState.rainSplashTick += dt * (r * 22 + st * 28) * mobileScale;
      const spPool = weatherState.splashPool;
      while (weatherState.rainSplashTick >= 1) {
        weatherState.rainSplashTick -= 1;
        const slot = spPool[weatherState.splashCursor];
        weatherState.splashCursor = (weatherState.splashCursor + 1) % spPool.length;
        slot.active = true;
        slot.x = Math.random() * viewW;
        slot.y = Math.random() * viewH;
        slot.t = 0;
        slot.dur = 0.26 + Math.random() * 0.22;
        slot.big = st > 0.35 && Math.random() < 0.5;
      }
      for (let i = 0; i < spPool.length; i++) {
        const sp = spPool[i];
        if (!sp.active) continue;
        sp.t += dt;
        if (sp.t >= sp.dur) {
          sp.active = false;
          continue;
        }
        const u = sp.t / sp.dur;
        const rad = (sp.big ? 3.5 : 2) + u * (sp.big ? 7.5 : 4.5);
        ctx.strokeStyle = `rgba(218, 244, 255, ${(0.52 * (1 - u) * r).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(sp.x | 0, sp.y | 0, rad, Math.max(1, rad * 0.42), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (weatherState.lightningFlash > 0.01) {
        ctx.fillStyle = `rgba(232, 245, 255, ${weatherState.lightningFlash.toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      ctx.restore();
    }

    // 5. Poeira seca e Tempestade de Areia (Deserto/Cânions: partículas horizontais rápidas + leve redução de visibilidade)
    if (weatherState.sandIntensity > 0.03) {
      const sa = weatherState.sandIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(182, 128, 62, ${(sa * 0.24).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      // Faixas horizontais de poeira varrendo em rajadas
      if (sa > 0.22) {
        const bandCount = mobileScale < 1 ? 3 : 5;
        for (let i = 0; i < bandCount; i++) {
          const bandW = 280 + (i % 2) * 120;
          const mx = viewW - (((animTick * (165 + i * 36) + i * 211) % (viewW + bandW)));
          const my = Math.round(((i + 0.35) / bandCount) * viewH + Math.sin(animTick * 2.2 + i) * 14);
          ctx.fillStyle = `rgba(228, 178, 108, ${(sa * 0.14).toFixed(3)})`;
          ctx.fillRect(mx | 0, my, bandW, 16);
        }
      }

      const count = Math.max(14, Math.min(weatherState.sandPool.length, Math.round(weatherState.sandPool.length * sa * mobileScale)));
      const speedMult = 0.58 + sa * 1.25;
      ctx.fillStyle = `rgba(246, 210, 148, ${(0.38 + sa * 0.48).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        const g = weatherState.sandPool[i];
        g.x -= g.speed * speedMult * dt;
        g.y += (g.vy * 0.45 + Math.sin(animTick * 3.1 + g.phase) * 10) * dt;
        if (g.x < -16) {
          g.x = viewW + 10 + (i % 17);
          g.y = ((g.y + i * 37) % viewH + viewH) % viewH;
        }
        if (g.y < -8) g.y = viewH + 6;
        else if (g.y > viewH + 8) g.y = -6;
        const wLen = g.w + (sa > 0.45 ? 6 : 2);
        ctx.fillRect(g.x | 0, g.y | 0, wLen, g.h);
      }
      ctx.restore();
    }

    // 6. Neve leve contínua e Nevasca intensa (Tundra Nevada: flocos com deriva horizontal suave/acentuada)
    if (weatherState.snowIntensity > 0.03) {
      const sn = weatherState.snowIntensity;
      const bz = weatherState.blizzardIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(204, 228, 250, ${(sn * 0.06 + bz * 0.22).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      const count = Math.max(18, Math.min(weatherState.snowPool.length, Math.round(weatherState.snowPool.length * (0.35 + sn * 0.65) * mobileScale)));
      const vxBase = -26 - bz * 250;
      const vyMult = 1 + bz * 1.45;
      ctx.fillStyle = `rgba(244, 252, 255, ${(0.58 + sn * 0.34).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        const fl = weatherState.snowPool[i];
        fl.x += (vxBase + Math.sin(animTick * 1.9 + fl.phase) * (fl.drift * (1 + bz * 0.5))) * dt;
        fl.y += fl.speed * vyMult * dt;
        if (fl.y > viewH + 8) {
          fl.y = -6 - (i % 13);
          fl.x = ((fl.x + i * 47) % (viewW + 120) + (viewW + 120)) % (viewW + 120);
        }
        if (fl.x < -10) fl.x = viewW + 8;
        else if (fl.x > viewW + 12) fl.x = -8;
        ctx.fillRect(fl.x | 0, fl.y | 0, fl.size + (bz > 0.5 ? 1 : 0), fl.size);
      }
      ctx.restore();
    }

    // 7. Chuva de cinzas e brasas flutuantes (Terras Vulcânicas: brasas com brilho quente acentuado à noite!)
    if (weatherState.ashIntensity > 0.03) {
      const ash = weatherState.ashIntensity;
      const nightGlow = Math.min(1, nightAlpha * 1.6);
      ctx.save();
      ctx.fillStyle = `rgba(64, 30, 22, ${(ash * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      const count = Math.max(14, Math.min(weatherState.ashPool.length, Math.round(weatherState.ashPool.length * ash * mobileScale)));
      for (let i = 0; i < count; i++) {
        const a = weatherState.ashPool[i];
        a.x += (Math.sin(animTick * 1.3 + a.phase) * 20 - 12) * dt;
        a.y += (a.ember ? -a.speed * 0.85 : a.speed) * dt;
        if (a.y > viewH + 8) {
          a.y = -6;
          a.x = ((a.x + i * 41) % viewW + viewW) % viewW;
        } else if (a.y < -8) {
          a.y = viewH + 6;
          a.x = ((a.x + i * 29) % viewW + viewW) % viewW;
        }
        if (a.x < -8) a.x = viewW + 6;
        else if (a.x > viewW + 8) a.x = -6;
        const ax = a.x | 0;
        const ay = a.y | 0;
        if (a.ember) {
          const glow = 0.65 + 0.35 * Math.sin(animTick * 6.5 + a.phase);
          if (nightGlow > 0.08) {
            ctx.fillStyle = `rgba(255, 118, 28, ${(0.36 * glow * ash * nightGlow).toFixed(2)})`;
            ctx.fillRect(ax - 2, ay - 2, a.size + 4, a.size + 4);
            ctx.fillStyle = `rgba(255, 226, 128, ${(0.92 * glow * ash).toFixed(2)})`;
            ctx.fillRect(ax, ay, a.size, a.size);
          } else {
            ctx.fillStyle = `rgba(255, 148, 52, ${(glow * ash).toFixed(2)})`;
            ctx.fillRect(ax, ay, a.size, a.size);
          }
        } else {
          ctx.fillStyle = `rgba(182, 174, 168, ${(0.55 * ash).toFixed(2)})`;
          ctx.fillRect(ax, ay, a.size, a.size);
        }
      }
      ctx.restore();
    }

    // 8. Redução de raio de visão em climas severos via offscreen canvas pré-renderizado
    if (weatherState.severity > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.88, weatherState.severity * 0.82);
      ctx.drawImage(getSevereVignette(), 0, 0);
      ctx.restore();
    }
  }

  function invalidateViewportCache() {
    severeVignetteCanvas = null;
  }

  return {
    weatherState,
    getWeatherStealthFactor,
    getWeatherEnergyDrainMult,
    applyWeatherImmediate,
    pickBiomeWeather,
    measureNearWater,
    updateHudWeatherIndicator,
    updateWeather,
    drawWeatherOverlay,
    invalidateViewportCache
  };
}
