/* ==========================================================================
   DinoDex • Módulo de Persistência e Save (ES Module nativo)
   ========================================================================== */

import { CAMP_BOARD_POOL, CAMP_INCUBATOR_LEVELS } from './data.js';

export const SAVE_KEY = 'dinodex_save_v11';
export const LEGACY_SAVE_KEYS = [
  'dinodex_save_v1', 'dinodex_save_v2', 'dinodex_save_v3', 'dinodex_save_v4',
  'dinodex_save_v5', 'dinodex_save_v6', 'dinodex_save_v7', 'dinodex_save_v8',
  'dinodex_save_v9', 'dinodex_save_v10'
];

export function createSaveSystem({
  SPECIES_MAP,
  MOVES,
  BIOME_WEATHER_POOLS,
  generateWorldSeed,
  createDefaultMissionsState,
  sanitizeMissionsState,
  calcStats,
  buildMovesFor,
  normalizeWeatherId,
  getWeatherState,
  showToast
}) {
  function createDefaultCampIncubator() {
    return { level: 0, activeEgg: null };
  }

  function createDefaultCampFeeder() {
    return { food: 0, maxFood: 100 };
  }

  function createDefaultCampBoard() {
    return {
      rotation: 1,
      tasks: CAMP_BOARD_POOL.slice(0, 3).map((t) => ({
        id: t.id,
        kind: t.kind,
        title: t.title,
        target: t.target,
        progress: 0,
        reward: t.reward,
        claimed: false,
        meta: t.meta ? { ...t.meta } : {}
      }))
    };
  }

  function sanitizeCampIncubator(raw) {
    const base = createDefaultCampIncubator();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    const maxLv = Math.max(0, CAMP_INCUBATOR_LEVELS.length - 1);
    const level = toSafeInt(raw.level, 0, 0, maxLv);
    let activeEgg = null;
    if (raw.activeEgg && typeof raw.activeEgg === 'object' && typeof raw.activeEgg.speciesId === 'number' && SPECIES_MAP[raw.activeEgg.speciesId]) {
      const e = raw.activeEgg;
      const totalSec = Math.max(10, Math.min(3600, Number.isFinite(Number(e.totalSec)) ? Number(e.totalSec) : (e.golden ? 180 : 60)));
      const rem = Number.isFinite(Number(e.remainingSec)) ? Math.max(0, Math.min(totalSec, Number(e.remainingSec))) : totalSec;
      activeEgg = {
        id: (typeof e.id === 'string' && e.id) ? e.id.slice(0, 64) : `egg_${Date.now()}`,
        speciesId: e.speciesId,
        speciesName: typeof e.speciesName === 'string' ? e.speciesName.slice(0, 64) : SPECIES_MAP[e.speciesId].speciesName,
        golden: Boolean(e.golden),
        variant: (e.variant === 'albino' || e.variant === 'melanico') ? e.variant : null,
        biome: typeof e.biome === 'string' ? e.biome.slice(0, 32) : '',
        totalSec,
        remainingSec: rem,
        readyNotified: Boolean(e.readyNotified)
      };
    }
    return { level, activeEgg };
  }

  function sanitizeCampFeeder(raw) {
    const base = createDefaultCampFeeder();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    const food = Number.isFinite(Number(raw.food)) ? Math.max(0, Math.min(100, Number(raw.food))) : 0;
    return { food, maxFood: 100 };
  }

  function sanitizeCampBoard(raw) {
    const base = createDefaultCampBoard();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    const rotation = toSafeInt(raw.rotation, 1, 1, 999999);
    const poolMap = new Map(CAMP_BOARD_POOL.map((p) => [p.id, p]));
    const clean = [];
    const seen = new Set();
    if (Array.isArray(raw.tasks)) {
      for (const rt of raw.tasks) {
        if (!rt || typeof rt !== 'object' || typeof rt.id !== 'string') continue;
        const def = poolMap.get(rt.id);
        if (!def || seen.has(def.id)) continue;
        seen.add(def.id);
        const target = def.target;
        const progress = toSafeInt(rt.progress, 0, 0, target);
        clean.push({
          id: def.id,
          kind: def.kind,
          title: def.title,
          target,
          progress,
          reward: def.reward,
          claimed: Boolean(rt.claimed) && progress >= target,
          meta: def.meta ? { ...def.meta } : {}
        });
        if (clean.length >= 3) break;
      }
    }
    if (clean.length < 3) {
      for (const def of CAMP_BOARD_POOL) {
        if (seen.has(def.id)) continue;
        seen.add(def.id);
        clean.push({
          id: def.id,
          kind: def.kind,
          title: def.title,
          target: def.target,
          progress: 0,
          reward: def.reward,
          claimed: false,
          meta: def.meta ? { ...def.meta } : {}
        });
        if (clean.length >= 3) break;
      }
    }
    return { rotation, tasks: clean.length > 0 ? clean : base.tasks };
  }

  function createDefaultTutorialState() {
    return {
      prompted: false,
      active: false,
      dismissed: false,
      completed: false,
      steps: {
        scanDino: false,
        chopTree: false,
        lightCampfire: false
      }
    };
  }

  function hasPlayerAdvanced(parsed) {
    if (!parsed || typeof parsed !== 'object') return false;
    if (typeof parsed.steps === 'number' && parsed.steps >= 6) return true;
    if (Array.isArray(parsed.dexCaught) && parsed.dexCaught.length > 1) return true;
    if (Array.isArray(parsed.dexSeen) && parsed.dexSeen.length > 1) return true;
    if (typeof parsed.wood === 'number' && parsed.wood > 0) return true;
    if (parsed.choppedTrees && typeof parsed.choppedTrees === 'object' && Object.keys(parsed.choppedTrees).length > 0) return true;
    if (parsed.activeCampfire && typeof parsed.activeCampfire.x === 'number') return true;
    if (Array.isArray(parsed.exploredChunks) && parsed.exploredChunks.length > 1) return true;
    if (Array.isArray(parsed.minedAmber) && parsed.minedAmber.length > 0) return true;
    if (Array.isArray(parsed.dugSpots) && parsed.dugSpots.length > 0) return true;
    return false;
  }

  function sanitizeTutorialState(raw, parsed) {
    const base = createDefaultTutorialState();
    if (!raw || typeof raw !== 'object') {
      if (hasPlayerAdvanced(parsed)) {
        return {
          ...base,
          prompted: true,
          active: false,
          dismissed: true,
          completed: false
        };
      }
      return base;
    }
    const rawSteps = (raw.steps && typeof raw.steps === 'object') ? raw.steps : {};
    const steps = {
      scanDino: Boolean(rawSteps.scanDino),
      chopTree: Boolean(rawSteps.chopTree),
      lightCampfire: Boolean(rawSteps.lightCampfire)
    };
    const allDone = steps.scanDino && steps.chopTree && steps.lightCampfire;
    const completed = Boolean(raw.completed) || allDone;
    const dismissed = !completed && Boolean(raw.dismissed);
    const advancedUntouched = !raw.prompted && !raw.active && !completed && !dismissed && hasPlayerAdvanced(parsed);
    if (advancedUntouched) {
      return {
        prompted: true,
        active: false,
        dismissed: true,
        completed: false,
        steps
      };
    }
    return {
      prompted: Boolean(raw.prompted) || completed || dismissed || Boolean(raw.active),
      active: !completed && !dismissed && Boolean(raw.active),
      dismissed,
      completed,
      steps
    };
  }

  const SAVE_SCHEMA_VERSION = 11;

  function toSafeInt(value, fallback = 0, min = 0, max = 9999999) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(num)));
  }

  function sanitizeCoord(value, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num) || Math.abs(num) > 100000) return fallback;
    return Math.round(num);
  }

  function sanitizeStringArray(arr, maxLen = 500) {
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < arr.length; i += 1) {
      const val = arr[i];
      if (typeof val !== 'string' || !val || val.length > 96) continue;
      if (seen.has(val)) continue;
      seen.add(val);
      out.push(val);
      if (out.length >= maxLen) break;
    }
    return out;
  }

  function sanitizeExploredChunks(arr) {
    if (!Array.isArray(arr)) return [];
    const re = /^-?\d+,-?\d+$/;
    const seen = new Set();
    const out = [];
    for (let i = 0; i < arr.length; i += 1) {
      const ck = arr[i];
      if (typeof ck !== 'string' || !re.test(ck)) continue;
      const [cxStr, cyStr] = ck.split(',');
      const cx = Number(cxStr);
      const cy = Number(cyStr);
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || Math.abs(cx) > 10000 || Math.abs(cy) > 10000) continue;
      const norm = `${Math.trunc(cx)},${Math.trunc(cy)}`;
      if (seen.has(norm)) continue;
      seen.add(norm);
      out.push(norm);
    }
    return out.length > 2500 ? out.slice(out.length - 2500) : out;
  }

  function sanitizePoiMarkers(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length && out.length < 600; i += 1) {
      const m = arr[i];
      if (!m || typeof m !== 'object' || typeof m.type !== 'string' || !m.type) continue;
      const mx = Number(m.x);
      const my = Number(m.y);
      if (!Number.isFinite(mx) || !Number.isFinite(my) || Math.abs(mx) > 100000 || Math.abs(my) > 100000) continue;
      out.push({
        ...m,
        type: m.type.slice(0, 32),
        x: Math.round(mx),
        y: Math.round(my),
        label: typeof m.label === 'string' ? m.label.slice(0, 64) : (m.label || '')
      });
    }
    return out;
  }

  function createFreshState() {
    return {
      version: SAVE_SCHEMA_VERSION,
      worldVersion: SAVE_SCHEMA_VERSION,
      worldSeed: generateWorldSeed(),
      started: false,
      player: { x: 0, y: 2, dir: 'down' },
      explorerLevel: 1,
      explorerXp: 0,
      credits: 150,
      fragments: 0,
      fossils: 0,
      wood: 0,
      dayCycles: 0,
      lanternOn: false,
      upgrades: { lantern: 0, boots: 0, tools: 0, backpack: 0 },
      worldPlaySec: 0,
      choppedTrees: {},
      choppedTreeTimers: {},
      brokenProps: [],
      activeCampfire: null,
      minedAmber: [],
      dugSpots: [],
      foragedSpots: [],
      foragedTimers: {},
      totemPuzzles: {},
      exploredChunks: [],
      poiMarkers: [],
      discoveredPois: [],
      lootedPois: [],
      scannedNests: [],
      incubatingEggs: [],
      campIncubator: createDefaultCampIncubator(),
      campFeeder: createDefaultCampFeeder(),
      campBoard: createDefaultCampBoard(),
      worldEvents: { meteorCrater: null, meteorRareNest: null },
      steps: 0,
      party: [],
      storage: [],
      bag: {
        amber: 8,
        amberGold: 1,
        potion: 5,
        superPotion: 1,
        berries: 2,
        fish: 2,
        mushrooms: 2,
        roastedBerry: 0,
        grilledMushroom: 0
      },
      dexSeen: [],
      dexCaught: [],
      dexVariants: {},
      missions: createDefaultMissionsState(),
      tutorial: createDefaultTutorialState(),
      weather: {
        current: 'clear',
        changeTimer: 150,
        biome: 'camp'
      },
      savedAt: null
    };
  }

  function validateSaveData(data, { strictVersion = true } = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (strictVersion) {
      if (data.version !== SAVE_SCHEMA_VERSION || data.worldVersion !== SAVE_SCHEMA_VERSION) return false;
    } else {
      if (typeof data.worldVersion === 'number' && data.worldVersion < 4) return false;
    }
    if (!Array.isArray(data.party) || data.party.length === 0) return false;
    if (!data.player || typeof data.player.x !== 'number' || typeof data.player.y !== 'number') return false;
    if (!Number.isFinite(data.player.x) || !Number.isFinite(data.player.y)) return false;
    if (Math.abs(data.player.x) > 100000 || Math.abs(data.player.y) > 100000) return false;
    for (const d of data.party) {
      if (!d || typeof d !== 'object' || !SPECIES_MAP[d.speciesId]) return false;
    }
    return true;
  }

  // Sanitiza e normaliza dados carregados (localStorage ou backup .json) para o formato biológico atual
  function migrateLoadedState(parsed) {
    const base = createFreshState();
    const isSandboxSave = parsed.worldVersion >= 4 && typeof parsed.worldSeed === 'number' && Number.isFinite(parsed.worldSeed);
    const rawSeed = Number(parsed.worldSeed);
    const worldSeed = (Number.isFinite(rawSeed) && rawSeed > 0) ? ((rawSeed >>> 0) || 133742) : base.worldSeed;

    const validDirs = ['up', 'down', 'left', 'right'];
    const playerPos = isSandboxSave && parsed.player && typeof parsed.player.x === 'number' && typeof parsed.player.y === 'number'
      ? {
          x: sanitizeCoord(parsed.player.x, 0),
          y: sanitizeCoord(parsed.player.y, 2),
          dir: validDirs.includes(parsed.player.dir) ? parsed.player.dir : 'down'
        }
      : { x: 0, y: 2, dir: 'down' };

    const sanitizeDino = (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const sp = SPECIES_MAP[raw.speciesId];
      if (!sp) return null;
      const stats = calcStats(raw.speciesId);
      const rawMax = Number(raw.maxHp);
      const rawHp = Number(raw.hp);
      const ratio = (Number.isFinite(rawMax) && rawMax > 0 && Number.isFinite(rawHp))
        ? Math.max(0, Math.min(1, rawHp / rawMax))
        : 1;
      const cleanMoves = Array.isArray(raw.moves) && raw.moves.length > 0 && raw.moves.every((m) => m && MOVES[m.id])
        ? raw.moves.map((m) => ({
            id: m.id,
            pp: Math.min(MOVES[m.id].pp, Math.max(0, Number.isFinite(Number(m.pp)) ? Math.floor(Number(m.pp)) : MOVES[m.id].pp)),
            maxPp: MOVES[m.id].pp
          }))
        : buildMovesFor(raw.speciesId);
      const sanitizeVariant = (v) => (v === 'albino' || v === 'melanico') ? v : null;
      const safeVariant = sanitizeVariant(raw.variant);
      return {
        uid: (typeof raw.uid === 'string' && raw.uid) ? raw.uid.slice(0, 64) : `d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        speciesId: raw.speciesId,
        growth: (typeof raw.growth === 'number' && Number.isFinite(raw.growth)) ? Math.max(0, raw.growth) : 0,
        growthSec: (typeof raw.growthSec === 'number' && Number.isFinite(raw.growthSec)) ? Math.max(0, raw.growthSec) : 0,
        hp: (Number.isFinite(rawHp) && rawHp <= 0) ? 0 : Math.max(1, Math.round(stats.maxHp * ratio)),
        maxHp: stats.maxHp,
        atk: stats.atk,
        def: stats.def,
        spd: stats.spd,
        variant: safeVariant,
        moves: cleanMoves
      };
    };

    const cleanBag = { ...base.bag };
    if (parsed.bag && typeof parsed.bag === 'object' && !Array.isArray(parsed.bag)) {
      for (const k of Object.keys(base.bag)) {
        if (Object.prototype.hasOwnProperty.call(parsed.bag, k)) {
          cleanBag[k] = toSafeInt(parsed.bag[k], base.bag[k], 0, 99999);
        }
      }
    }

    const cleanChopped = {};
    if (parsed.choppedTrees && typeof parsed.choppedTrees === 'object' && !Array.isArray(parsed.choppedTrees)) {
      const entries = Object.entries(parsed.choppedTrees);
      for (let i = 0; i < entries.length && i < 1500; i += 1) {
        const [k, v] = entries[i];
        const nv = Number(v);
        if (typeof k === 'string' && /^-?\d+,-?\d+$/.test(k) && Number.isFinite(nv)) {
          cleanChopped[k] = nv;
        }
      }
    }

    const cleanParty = Array.isArray(parsed.party) ? parsed.party.map(sanitizeDino).filter(Boolean).slice(0, 6) : [];
    const cleanStorage = Array.isArray(parsed.storage) ? parsed.storage.map(sanitizeDino).filter(Boolean).slice(0, 120) : [];

    return {
      ...base,
      version: SAVE_SCHEMA_VERSION,
      worldVersion: SAVE_SCHEMA_VERSION,
      worldSeed,
      started: true,
      player: playerPos,
      explorerLevel: toSafeInt(parsed.explorerLevel, 1, 1, 30),
      explorerXp: toSafeInt(parsed.explorerXp, 0, 0, 999999),
      credits: toSafeInt(parsed.credits, base.credits, 0, 9999999),
      fragments: toSafeInt(parsed.fragments, 0, 0, 9999999),
      fossils: toSafeInt(parsed.fossils, 0, 0, 9999999),
      wood: toSafeInt(parsed.wood, 0, 0, 9999999),
      dayCycles: toSafeInt(parsed.dayCycles, 0, 0, 9999999),
      lanternOn: typeof parsed.lanternOn === 'boolean' ? parsed.lanternOn : false,
      upgrades: {
        lantern: toSafeInt(parsed.upgrades?.lantern, 0, 0, 3),
        boots: toSafeInt(parsed.upgrades?.boots, 0, 0, 3),
        tools: toSafeInt(parsed.upgrades?.tools, 0, 0, 2),
        backpack: toSafeInt(parsed.upgrades?.backpack, 0, 0, 3)
      },
      worldPlaySec: (typeof parsed.worldPlaySec === 'number' && Number.isFinite(parsed.worldPlaySec))
        ? Math.max(0, Math.min(99999999, parsed.worldPlaySec))
        : 0,
      choppedTrees: cleanChopped,
      choppedTreeTimers: (() => {
        const out = {};
        if (parsed.choppedTreeTimers && typeof parsed.choppedTreeTimers === 'object' && !Array.isArray(parsed.choppedTreeTimers)) {
          const entries = Object.entries(parsed.choppedTreeTimers);
          for (let i = 0; i < entries.length && i < 1500; i += 1) {
            const [k, v] = entries[i];
            const nv = Number(v);
            if (typeof k === 'string' && /^-?\d+,-?\d+$/.test(k) && Number.isFinite(nv) && nv >= 0) {
              out[k] = nv;
            }
          }
        }
        return out;
      })(),
      brokenProps: sanitizeStringArray(parsed.brokenProps, 2000),
      activeCampfire: (parsed.activeCampfire && typeof parsed.activeCampfire.x === 'number' && typeof parsed.activeCampfire.y === 'number' && Number.isFinite(parsed.activeCampfire.x) && Number.isFinite(parsed.activeCampfire.y))
        ? { x: sanitizeCoord(parsed.activeCampfire.x, 0), y: sanitizeCoord(parsed.activeCampfire.y, 0), lit: parsed.activeCampfire.lit !== false }
        : null,
      minedAmber: sanitizeStringArray(parsed.minedAmber, 1000),
      dugSpots: sanitizeStringArray(parsed.dugSpots, 1000),
      foragedSpots: sanitizeStringArray(parsed.foragedSpots, 1000),
      foragedTimers: (() => {
        const out = {};
        if (parsed.foragedTimers && typeof parsed.foragedTimers === 'object' && !Array.isArray(parsed.foragedTimers)) {
          const entries = Object.entries(parsed.foragedTimers);
          for (let i = 0; i < entries.length && i < 1000; i += 1) {
            const [k, v] = entries[i];
            const nv = Number(v);
            if (typeof k === 'string' && /^-?\d+,-?\d+$/.test(k) && Number.isFinite(nv) && nv >= 0) {
              out[k] = nv;
            }
          }
        }
        return out;
      })(),
      totemPuzzles: (() => {
        const out = {};
        if (parsed.totemPuzzles && typeof parsed.totemPuzzles === 'object' && !Array.isArray(parsed.totemPuzzles)) {
          const entries = Object.entries(parsed.totemPuzzles);
          for (let i = 0; i < entries.length && i < 200; i += 1) {
            const [k, v] = entries[i];
            if (typeof k !== 'string' || !/^totem:-?\d+,-?\d+$/.test(k)) continue;
            if (!v || typeof v !== 'object') continue;
            const syms = Array.isArray(v.symbols) && v.symbols.length === 3
              ? v.symbols.map((s) => toSafeInt(s, 0, 0, 3))
              : [0, 0, 0];
            out[k] = { symbols: syms, solved: Boolean(v.solved) };
          }
        }
        return out;
      })(),
      exploredChunks: sanitizeExploredChunks(parsed.exploredChunks),
      poiMarkers: sanitizePoiMarkers(parsed.poiMarkers),
      discoveredPois: sanitizeStringArray(parsed.discoveredPois, 1000),
      lootedPois: sanitizeStringArray(parsed.lootedPois, 1000),
      scannedNests: sanitizeStringArray(parsed.scannedNests, 1000),
      incubatingEggs: Array.isArray(parsed.incubatingEggs)
        ? parsed.incubatingEggs
            .filter((e) => e && typeof e.speciesId === 'number' && SPECIES_MAP[e.speciesId])
            .slice(0, 6)
            .map((e) => ({
              id: (typeof e.id === 'string' && e.id) ? e.id.slice(0, 64) : `egg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              speciesId: e.speciesId,
              speciesName: typeof e.speciesName === 'string' ? e.speciesName.slice(0, 64) : SPECIES_MAP[e.speciesId].speciesName,
              collectedCycle: toSafeInt(e.collectedCycle, 0, 0, 9999999),
              readyCycle: toSafeInt(e.readyCycle, 1, 0, 9999999),
              variant: (e.variant === 'albino' || e.variant === 'melanico') ? e.variant : null,
              golden: Boolean(e.golden),
              biome: typeof e.biome === 'string' ? e.biome.slice(0, 32) : ''
            }))
        : [],
      campIncubator: sanitizeCampIncubator(parsed.campIncubator),
      campFeeder: sanitizeCampFeeder(parsed.campFeeder),
      campBoard: sanitizeCampBoard(parsed.campBoard),
      worldEvents: {
        meteorCrater: (parsed.worldEvents && parsed.worldEvents.meteorCrater && typeof parsed.worldEvents.meteorCrater.x === 'number' && typeof parsed.worldEvents.meteorCrater.y === 'number' && Number.isFinite(parsed.worldEvents.meteorCrater.x) && Number.isFinite(parsed.worldEvents.meteorCrater.y) && !parsed.worldEvents.meteorCrater.collected)
          ? {
              x: sanitizeCoord(parsed.worldEvents.meteorCrater.x, 0),
              y: sanitizeCoord(parsed.worldEvents.meteorCrater.y, 0),
              createdCycle: toSafeInt(parsed.worldEvents.meteorCrater.createdCycle, 0, 0, 9999999),
              collected: false
            }
          : null,
        meteorRareNest: (parsed.worldEvents && parsed.worldEvents.meteorRareNest && typeof parsed.worldEvents.meteorRareNest.x === 'number' && typeof parsed.worldEvents.meteorRareNest.y === 'number' && Number.isFinite(parsed.worldEvents.meteorRareNest.x) && Number.isFinite(parsed.worldEvents.meteorRareNest.y) && SPECIES_MAP[parsed.worldEvents.meteorRareNest.speciesId] && !parsed.worldEvents.meteorRareNest.collected)
          ? {
              x: sanitizeCoord(parsed.worldEvents.meteorRareNest.x, 0),
              y: sanitizeCoord(parsed.worldEvents.meteorRareNest.y, 0),
              speciesId: parsed.worldEvents.meteorRareNest.speciesId,
              biome: typeof parsed.worldEvents.meteorRareNest.biome === 'string' ? parsed.worldEvents.meteorRareNest.biome.slice(0, 32) : 'meadow',
              theme: typeof parsed.worldEvents.meteorRareNest.theme === 'string' ? parsed.worldEvents.meteorRareNest.theme.slice(0, 32) : 'valley',
              createdCycle: toSafeInt(parsed.worldEvents.meteorRareNest.createdCycle, 0, 0, 9999999),
              collected: false
            }
          : null
      },
      steps: toSafeInt(parsed.steps, 0, 0, 99999999),
      party: cleanParty,
      storage: cleanStorage,
      bag: cleanBag,
      dexSeen: Array.isArray(parsed.dexSeen) ? [...new Set(parsed.dexSeen.filter((id) => Boolean(SPECIES_MAP[id])))] : [],
      dexCaught: Array.isArray(parsed.dexCaught) ? [...new Set(parsed.dexCaught.filter((id) => Boolean(SPECIES_MAP[id])))] : [],
      dexVariants: (() => {
        const out = {};
        if (parsed.dexVariants && typeof parsed.dexVariants === 'object' && !Array.isArray(parsed.dexVariants)) {
          for (const [sid, list] of Object.entries(parsed.dexVariants)) {
            if (!SPECIES_MAP[sid] || !Array.isArray(list)) continue;
            const clean = [...new Set(list.filter((v) => v === 'albino' || v === 'melanico'))];
            if (clean.length > 0) out[sid] = clean;
          }
        }
        return out;
      })(),
      missions: sanitizeMissionsState(parsed.missions),
      tutorial: sanitizeTutorialState(parsed.tutorial, parsed),
      weather: {
        current: normalizeWeatherId(parsed.weather && parsed.weather.current),
        changeTimer: (parsed.weather && typeof parsed.weather.changeTimer === 'number' && Number.isFinite(parsed.weather.changeTimer))
          ? Math.max(10, Math.min(240, Math.round(parsed.weather.changeTimer)))
          : 150,
        biome: (parsed.weather && typeof parsed.weather.biome === 'string' && BIOME_WEATHER_POOLS[parsed.weather.biome])
          ? parsed.weather.biome
          : 'camp'
      },
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : null
    };
  }

  function cleanupLegacyStorage({ includeCurrent = false } = {}) {
    // 1. Limpa localStorage (v1..v10 e qualquer chave dinodex* antiga ou corrompida)
    try {
      for (const key of LEGACY_SAVE_KEYS) {
        localStorage.removeItem(key);
      }
      if (includeCurrent) localStorage.removeItem(SAVE_KEY);
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || key === 'dinodex_audio_prefs' || (!includeCurrent && key === SAVE_KEY)) continue;
        if (/^dinodex/i.test(key)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {}

    // 2. Limpa sessionStorage com prefixo dinodex
    try {
      if (typeof sessionStorage !== 'undefined') {
        const sKeys = [];
        for (let i = 0; i < sessionStorage.length; i += 1) {
          const key = sessionStorage.key(i);
          if (key && /^dinodex/i.test(key)) sKeys.push(key);
        }
        for (const key of sKeys) sessionStorage.removeItem(key);
      }
    } catch {}

    // 3. Limpa eventual banco IndexedDB legado (assíncrono, não bloqueante)
    try {
      if (typeof indexedDB !== 'undefined' && typeof indexedDB.deleteDatabase === 'function') {
        indexedDB.deleteDatabase('dinodex');
        indexedDB.deleteDatabase('dinodex_db');
        if (typeof indexedDB.databases === 'function') {
          indexedDB.databases()
            .then((dbs) => {
              if (!Array.isArray(dbs)) return;
              for (const db of dbs) {
                if (db && typeof db.name === 'string' && /^dinodex/i.test(db.name)) {
                  try { indexedDB.deleteDatabase(db.name); } catch {}
                }
              }
            })
            .catch(() => {});
        }
      }
    } catch {}
  }

  function loadRawSave() {
    try {
      cleanupLegacyStorage();
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!validateSaveData(parsed, { strictVersion: true })) {
        localStorage.removeItem(SAVE_KEY);
        return null;
      }
      const migrated = migrateLoadedState(parsed);
      if (migrated.started && migrated.party.length === 0) {
        localStorage.removeItem(SAVE_KEY);
        return null;
      }
      return migrated;
    } catch {
      try { localStorage.removeItem(SAVE_KEY); } catch {}
      return null;
    }
  }

  function saveState(state, silent = false) {
    if (!state || !state.started) return;
    state.version = SAVE_SCHEMA_VERSION;
    state.worldVersion = SAVE_SCHEMA_VERSION;
    const weatherState = getWeatherState ? getWeatherState() : null;
    if (weatherState) {
      state.weather = {
        current: normalizeWeatherId(weatherState.current),
        changeTimer: Math.max(4, Math.round(weatherState.changeTimer || 36)),
        biome: weatherState.lastBiome || 'camp'
      };
    }
    state.savedAt = new Date().toISOString();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      if (!silent && showToast) showToast('Progresso salvo automaticamente');
    } catch {
      if (!silent && showToast) showToast('Não foi possível salvar no navegador');
    }
  }

  function clearSavedState() {
    cleanupLegacyStorage({ includeCurrent: true });
  }

  function exportSaveFile(state) {
    if (!state || !state.started) {
      return { ok: false, message: 'Inicie uma expedição antes de exportar.' };
    }
    saveState(state, true);
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dinodex-save.json';
    a.click();
    URL.revokeObjectURL(url);
    return { ok: true, message: 'Arquivo dinodex-save.json exportado!' };
  }

  function parseImportedSaveText(text) {
    try {
      const parsed = JSON.parse(String(text));
      if (!validateSaveData(parsed, { strictVersion: false })) {
        return { ok: false, message: 'Arquivo JSON inválido para DinoDex.' };
      }
      const migrated = migrateLoadedState(parsed);
      if (migrated.party.length === 0) {
        return { ok: false, message: 'Backup sem dinossauros válidos na equipe.' };
      }
      return { ok: true, state: migrated };
    } catch {
      return { ok: false, message: 'Erro ao ler o arquivo JSON.' };
    }
  }

  return {
    SAVE_KEY,
    LEGACY_SAVE_KEYS,
    createDefaultTutorialState,
    createFreshState,
    validateSaveData,
    migrateLoadedState,
    cleanupLegacyStorage,
    loadRawSave,
    saveState,
    clearSavedState,
    exportSaveFile,
    parseImportedSaveText
  };
}
