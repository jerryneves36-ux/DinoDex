/* ==========================================================================
   DinoDex • Módulo de Persistência e Save (ES Module nativo)
   ========================================================================== */

export const SAVE_KEY = 'dinodex_save_v9';
export const LEGACY_SAVE_KEYS = ['dinodex_save_v1', 'dinodex_save_v2', 'dinodex_save_v3', 'dinodex_save_v4', 'dinodex_save_v5', 'dinodex_save_v6', 'dinodex_save_v7', 'dinodex_save_v8'];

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

  function createFreshState() {
    return {
      version: 9,
      worldVersion: 9,
      worldSeed: generateWorldSeed(),
      started: false,
      player: { x: 0, y: 2, dir: 'down' },
      credits: 150,
      fragments: 0,
      fossils: 0,
      wood: 0,
      dayCycles: 0,
      lanternOn: false,
      upgrades: { lantern: 0, boots: 0, tools: 0, backpack: 0 },
      choppedTrees: {},
      brokenProps: [],
      activeCampfire: null,
      minedAmber: [],
      dugSpots: [],
      foragedSpots: [],
      exploredChunks: [],
      poiMarkers: [],
      discoveredPois: [],
      lootedPois: [],
      scannedNests: [],
      incubatingEggs: [],
      worldEvents: { meteorCrater: null },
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

  function validateSaveData(data) {
    if (!data || typeof data !== 'object') return false;
    if (typeof data.worldVersion === 'number' && data.worldVersion < 9) return false;
    if (typeof data.version === 'number' && data.version < 9) return false;
    if (!Array.isArray(data.party) || data.party.length === 0) return false;
    if (!data.player || typeof data.player.x !== 'number' || typeof data.player.y !== 'number') return false;
    if (!Number.isFinite(data.player.x) || !Number.isFinite(data.player.y)) return false;
    for (const d of data.party) {
      if (!d || !SPECIES_MAP[d.speciesId]) return false;
    }
    return true;
  }

  // Sanitiza e normaliza dados carregados (localStorage ou backup .json) para o formato biológico atual
  function migrateLoadedState(parsed) {
    const base = createFreshState();
    const isSandboxSave = parsed.worldVersion >= 4 && typeof parsed.worldSeed === 'number';
    const worldSeed = typeof parsed.worldSeed === 'number' ? (parsed.worldSeed >>> 0) : base.worldSeed;

    const playerPos = isSandboxSave && parsed.player && typeof parsed.player.x === 'number' && typeof parsed.player.y === 'number'
      ? { x: Math.round(parsed.player.x), y: Math.round(parsed.player.y), dir: parsed.player.dir || 'down' }
      : { x: 0, y: 2, dir: 'down' };

    const sanitizeDino = (raw) => {
      const sp = SPECIES_MAP[raw.speciesId];
      if (!sp) return null;
      const stats = calcStats(raw.speciesId);
      const ratio = raw.maxHp > 0 ? Math.max(0, Math.min(1, raw.hp / raw.maxHp)) : 1;
      const cleanMoves = Array.isArray(raw.moves) && raw.moves.length > 0 && raw.moves.every((m) => MOVES[m.id])
        ? raw.moves.map((m) => ({ id: m.id, pp: Math.min(MOVES[m.id].pp, Math.max(0, m.pp ?? MOVES[m.id].pp)), maxPp: MOVES[m.id].pp }))
        : buildMovesFor(raw.speciesId);
      return {
        uid: raw.uid || `d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        speciesId: raw.speciesId,
        growth: typeof raw.growth === 'number' ? Math.max(0, raw.growth) : 0,
        hp: raw.hp <= 0 ? 0 : Math.max(1, Math.round(stats.maxHp * ratio)),
        maxHp: stats.maxHp,
        atk: stats.atk,
        def: stats.def,
        spd: stats.spd,
        variant: raw.variant || null,
        moves: cleanMoves
      };
    };

    return {
      ...base,
      version: 9,
      worldVersion: 9,
      worldSeed,
      started: true,
      player: playerPos,
      credits: typeof parsed.credits === 'number' ? parsed.credits : base.credits,
      fragments: typeof parsed.fragments === 'number' ? parsed.fragments : 0,
      fossils: typeof parsed.fossils === 'number' ? Math.max(0, parsed.fossils) : 0,
      wood: typeof parsed.wood === 'number' ? Math.max(0, parsed.wood) : 0,
      dayCycles: typeof parsed.dayCycles === 'number' ? Math.max(0, parsed.dayCycles) : 0,
      lanternOn: typeof parsed.lanternOn === 'boolean' ? parsed.lanternOn : false,
      upgrades: {
        lantern: Math.max(0, Math.min(3, Number(parsed.upgrades?.lantern) || 0)),
        boots: Math.max(0, Math.min(3, Number(parsed.upgrades?.boots) || 0)),
        tools: Math.max(0, Math.min(2, Number(parsed.upgrades?.tools) || 0)),
        backpack: Math.max(0, Math.min(3, Number(parsed.upgrades?.backpack) || 0))
      },
      choppedTrees: (parsed.choppedTrees && typeof parsed.choppedTrees === 'object' && !Array.isArray(parsed.choppedTrees)) ? parsed.choppedTrees : {},
      brokenProps: Array.isArray(parsed.brokenProps) ? parsed.brokenProps.map(String) : [],
      activeCampfire: (parsed.activeCampfire && typeof parsed.activeCampfire.x === 'number' && typeof parsed.activeCampfire.y === 'number')
        ? { x: Math.round(parsed.activeCampfire.x), y: Math.round(parsed.activeCampfire.y), lit: parsed.activeCampfire.lit !== false }
        : null,
      minedAmber: Array.isArray(parsed.minedAmber) ? parsed.minedAmber : [],
      dugSpots: Array.isArray(parsed.dugSpots) ? parsed.dugSpots : [],
      foragedSpots: Array.isArray(parsed.foragedSpots) ? parsed.foragedSpots : [],
      exploredChunks: Array.isArray(parsed.exploredChunks) ? parsed.exploredChunks : [],
      poiMarkers: Array.isArray(parsed.poiMarkers) ? parsed.poiMarkers : [],
      discoveredPois: Array.isArray(parsed.discoveredPois) ? parsed.discoveredPois : [],
      lootedPois: Array.isArray(parsed.lootedPois) ? parsed.lootedPois : [],
      scannedNests: Array.isArray(parsed.scannedNests) ? parsed.scannedNests : [],
      incubatingEggs: Array.isArray(parsed.incubatingEggs)
        ? parsed.incubatingEggs
            .filter((e) => e && typeof e.speciesId === 'number' && SPECIES_MAP[e.speciesId])
            .slice(0, 3)
            .map((e) => ({
              id: e.id || `egg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              speciesId: e.speciesId,
              speciesName: e.speciesName || SPECIES_MAP[e.speciesId].speciesName,
              collectedCycle: typeof e.collectedCycle === 'number' ? e.collectedCycle : 0,
              readyCycle: typeof e.readyCycle === 'number' ? e.readyCycle : 1,
              variant: e.variant || null
            }))
        : [],
      worldEvents: {
        meteorCrater: (parsed.worldEvents && parsed.worldEvents.meteorCrater && typeof parsed.worldEvents.meteorCrater.x === 'number' && typeof parsed.worldEvents.meteorCrater.y === 'number' && !parsed.worldEvents.meteorCrater.collected)
          ? {
              x: Math.round(parsed.worldEvents.meteorCrater.x),
              y: Math.round(parsed.worldEvents.meteorCrater.y),
              createdCycle: typeof parsed.worldEvents.meteorCrater.createdCycle === 'number' ? parsed.worldEvents.meteorCrater.createdCycle : 0,
              collected: false
            }
          : null
      },
      steps: typeof parsed.steps === 'number' ? parsed.steps : 0,
      party: Array.isArray(parsed.party) ? parsed.party.map(sanitizeDino).filter(Boolean) : [],
      storage: Array.isArray(parsed.storage) ? parsed.storage.map(sanitizeDino).filter(Boolean) : [],
      bag: { ...base.bag, ...(parsed.bag || {}) },
      dexSeen: Array.isArray(parsed.dexSeen) ? parsed.dexSeen : [],
      dexCaught: Array.isArray(parsed.dexCaught) ? parsed.dexCaught : [],
      dexVariants: parsed.dexVariants || {},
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
      savedAt: parsed.savedAt || null
    };
  }

  function cleanupLegacyStorage() {
    try {
      // Remove saves antigos (dinodex_save_v1, dinodex_save_v2, dinodex_save_v3 e chaves legadas) sem migração
      for (const key of LEGACY_SAVE_KEYS) {
        localStorage.removeItem(key);
      }
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || key === SAVE_KEY) continue;
        if (/^dinodex[_-]/i.test(key)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {}
  }

  function loadRawSave() {
    try {
      cleanupLegacyStorage();
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' ||
          (typeof parsed.version === 'number' && parsed.version < 9) ||
          (typeof parsed.worldVersion === 'number' && parsed.worldVersion < 9) ||
          !validateSaveData(parsed)) {
        localStorage.removeItem(SAVE_KEY);
        return null;
      }
      return migrateLoadedState(parsed);
    } catch {
      try { localStorage.removeItem(SAVE_KEY); } catch {}
      return null;
    }
  }

  function saveState(state, silent = false) {
    if (!state || !state.started) return;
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
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {}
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
      if (!validateSaveData(parsed)) {
        return { ok: false, message: 'Arquivo JSON inválido para DinoDex.' };
      }
      return { ok: true, state: migrateLoadedState(parsed) };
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
