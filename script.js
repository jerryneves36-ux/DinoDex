/* ==========================================================================
   DinoDex • Mundo Infinito — Sandbox Biológico 16-bit (JavaScript Puro)
   Arquitetura em módulos internos:
   1. Constantes, Tipos Elementais, Itens, Variantes Cromáticas ✦ e Golpes
   2. Catálogo das 20 Espécies × 46 Estágios Biológicos (Filhote → Jovem → Adulto / Alfa)
   3. Gráficos 16-bit em Offscreen Canvas: dinos animados (4 quadros) e árvores grandes (68×96 a 96×128)
   4. Áudio 8-bit Sintetizado (Web Audio API)
   5. Mundo Infinito por Chunks (16×16) com Seed Determinística, Biomas Orgânicos e IA Viva
   6. Instâncias Biológicas (sem níveis/XP), Estado Global e Save (dinodex_save_v3 v6)
   7. Motor de Exploração Livre, Batalha por Turnos e Crescimento Biológico
   8. Câmera Suave Sem Limites, Y-Sorting 2.5D, Arenas, HUD e Controles
   ========================================================================== */

import { createSpriteSystem } from './js/sprites.js';
import { SAVE_KEY, createSaveSystem } from './js/save.js';
import {
  TILE_SIZE, CANVAS_W, CANVAS_H, CHROMATIC_RATE, ALPHA_EXTREME_RATE, LEGENDARY_COMBO_RATE,
  MAX_ACTIVE_WILD_DINOS, FOSSIL_COST, CHUNK_SIZE,
  TYPES, TYPE_CHART, getTypeMultiplier, VARIANT_META, ITEMS, MOVES,
  SPECIES_LIST, SPECIES_MAP, TOTAL_SPECIES_COUNT, STARTER_IDS, LAB_RECIPES,
  SIZE_TIER_LABELS, DIET_LABELS, LOCOMOTION_LABELS, getSpeciesEco, getGrowthDurationSeconds, formatDurationShort,
  BIOME_DEFS, CAMP_STRUCTURES, CAMP_NIGHT_LIGHTS, CAMP_NPCS, CAMP_STRUCT_MAP, CAMP_PEN, VILLAGE_DEFS,
  CAMP_INCUBATOR_LEVELS, CAMP_INCUBATOR_BASE_SEC, CAMP_FEEDER_ITEMS, CAMP_BOARD_POOL,
  SPECIES_GROUP_CONFIG, TOTEM_SYMBOLS,
  WEATHER_DEFS, WEATHER_CLASSES, BIOME_WEATHER_POOLS, WEATHER_TARGETS, normalizeWeatherId,
  MINIMAP_COLORS, WILD_POOLS
} from './js/data.js';
import { Sound } from './js/audio.js';
import { createWeatherSystem } from './js/weather.js';
import { createMinimapSystem } from './js/minimap.js';
import { createModalsSystem } from './js/modals.js';
import { paintWorldGroundMicroDetails } from './js/ground-details.js';

  /* ========================================================================
     3. GRÁFICOS 16-BIT PRÉ-RENDERIZADOS (módulo ./js/sprites.js)
     ======================================================================== */

  const {
    OUTLINE, spriteCache, ovalShadowCache, spriteCacheStats,
    getOvalShadowSprite, makeOffscreen, mulberry32, hash2, lerp, mixHex,
    getDinoVisualScale, getDinoBaseScale, getDinoBattleScale, getDinoFootRadius,
    AQUATIC, FLYING, SEMI_AQUATIC,
    drawSpriteFit, getDinoSprite, getDinoMapSprite, getDinoSleepSprite, prewarmCommonDinoSprites, getDinoIconUrl,
    preloadSpriteAssets, getDinoPngStatus, getPlantPngStatus, hasDinoPng, getScaledPngSprite,
    prewarmPlantBiomeVariants, getPlantPropVariant, getMountainPropVariant,
    getBiomePropSprite, getPurpleGlowCanvas,
    getVillagePropPngCanvas, getVillageNpcSprite, getCampPropPngCanvas,
    getExplorerActionSprite, getExplorerPortrait, getCharacterSprite,
    pick, tileCache, getGroundTile,
    getNaturePropSprite, getObjectTile
  } = createSpriteSystem({ TILE_SIZE, VARIANT_META, SPECIES_MAP });


  /* ========================================================================
     5. MUNDO ABERTO INFINITO POR CHUNKS (16x16), BIOMAS ORGÂNICOS E DINOSSAUROS VIVOS
     ======================================================================== */

  /* Constantes de mundo, biomas e estruturas importadas de ./js/data.js */

  // Ruído 2D determinístico baseado na seed do mundo
  function hashInt2(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function valueNoise2D(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hashInt2(xi, yi, seed);
    const b = hashInt2(xi + 1, yi, seed);
    const c = hashInt2(xi, yi + 1, seed);
    const d = hashInt2(xi + 1, yi + 1, seed);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm2D(x, y, seed, octaves = 3) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += valueNoise2D(x * freq, y * freq, seed + i * 197) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.02;
    }
    return sum / norm;
  }

  function isInCampBounds(tx, ty) {
    return Math.abs(tx) <= 13 && ty >= -9 && ty <= 12;
  }

  // Área livre ampla do Acampamento Base onde os dinossauros recrutados passeiam e descansam (sem cerca)
  /* CAMP_PEN importado de ./js/data.js */

  function isInCampPen(tx, ty) {
    return tx >= CAMP_PEN.minTileX && tx <= CAMP_PEN.maxTileX && ty >= CAMP_PEN.minTileY && ty <= CAMP_PEN.maxTileY;
  }

  function isInCampPenClearance(tx, ty) {
    return tx >= CAMP_PEN.minTileX - 1 && tx <= CAMP_PEN.maxTileX + 1 && ty >= CAMP_PEN.minTileY && ty <= CAMP_PEN.maxTileY + 2;
  }

  function getWorldSeed() {
    return (state && typeof state.worldSeed === 'number') ? state.worldSeed : 133742;
  }

  // Escala geográfica das regiões de bioma (1,4× — meio-termo entre exploração variada e biomas amplos)
  const BIOME_REGION_SCALE = 1.4;
  const BIOME_MOISTURE_FREQ = 0.016 / BIOME_REGION_SCALE;
  const BIOME_HEAT_FREQ = 0.014 / BIOME_REGION_SCALE;

  // Cache O(1) de bolsões arredondados e amplos do Bosque de Cristal / Floresta de Cogumelos (macro-células 148×148)
  const MYSTIC_POCKET_CELL = 148;
  let mysticPocketSeed = null;
  const mysticPocketCache = new Map();

  function getMysticPocketDecision(mcx, mcy, seed) {
    if (mysticPocketSeed !== seed) {
      mysticPocketSeed = seed;
      mysticPocketCache.clear();
    }
    const key = `${mcx},${mcy}`;
    if (mysticPocketCache.has(key)) return mysticPocketCache.get(key);
    let dec = null;
    const px = mcx * MYSTIC_POCKET_CELL + 24 + Math.floor(hashInt2(mcx, mcy, seed + 5113) * (MYSTIC_POCKET_CELL - 48));
    const py = mcy * MYSTIC_POCKET_CELL + 24 + Math.floor(hashInt2(mcx, mcy, seed + 5119) * (MYSTIC_POCKET_CELL - 48));
    if (Math.hypot(px, py) >= 52 && hashInt2(mcx, mcy, seed + 5147) < 0.72) {
      const cMoist = fbm2D(px * BIOME_MOISTURE_FREQ, py * BIOME_MOISTURE_FREQ, seed + 101, 3);
      const cHeat = fbm2D(px * BIOME_HEAT_FREQ, py * BIOME_HEAT_FREQ, seed + 307, 3);
      if (cMoist > 0.38 && cHeat < 0.65) {
        dec = {
          px,
          py,
          baseR: 28 + hashInt2(mcx, mcy, seed + 5153) * 14,
          phase: hashInt2(mcx, mcy, seed + 5167) * Math.PI * 2
        };
      }
    }
    if (mysticPocketCache.size >= 2048) {
      mysticPocketCache.delete(mysticPocketCache.keys().next().value);
    }
    mysticPocketCache.set(key, dec);
    return dec;
  }

  // Cache O(1) de bolsões/deltas orgânicos do Manguezal / Floresta Alagada (macro-células 96×96, sem anéis!)
  const MANGUE_POCKET_CELL = 96;
  let manguePocketSeed = null;
  const manguePocketCache = new Map();

  function getManguePocketDecision(mcx, mcy, seed) {
    if (manguePocketSeed !== seed) {
      manguePocketSeed = seed;
      manguePocketCache.clear();
    }
    const key = `${mcx},${mcy}`;
    if (manguePocketCache.has(key)) return manguePocketCache.get(key);
    let dec = null;
    const px = mcx * MANGUE_POCKET_CELL + 24 + Math.floor(hashInt2(mcx, mcy, seed + 6211) * 48);
    const py = mcy * MANGUE_POCKET_CELL + 24 + Math.floor(hashInt2(mcx, mcy, seed + 6217) * 48);
    if (Math.hypot(px, py) >= 42 && hashInt2(mcx, mcy, seed + 6229) < 0.62) {
      const cMoist = fbm2D(px * BIOME_MOISTURE_FREQ, py * BIOME_MOISTURE_FREQ, seed + 101, 3);
      const cHeat = fbm2D(px * BIOME_HEAT_FREQ, py * BIOME_HEAT_FREQ, seed + 307, 3);
      if (cMoist >= 0.48 && cHeat > 0.34 && cHeat < 0.64) {
        dec = {
          px,
          py,
          baseR: 15 + hashInt2(mcx, mcy, seed + 6247) * 7,
          phase: hashInt2(mcx, mcy, seed + 6257) * Math.PI * 2
        };
      }
    }
    if (manguePocketCache.size >= 2048) {
      manguePocketCache.delete(manguePocketCache.keys().next().value);
    }
    manguePocketCache.set(key, dec);
    return dec;
  }

  function getBiomeAt(tx, ty) {
    if (isInCampBounds(tx, ty)) return 'camp';
    const seed = getWorldSeed();
    const dist = Math.hypot(tx, ty);
    const moisture = fbm2D(tx * BIOME_MOISTURE_FREQ, ty * BIOME_MOISTURE_FREQ, seed + 101, 3);
    const heat = fbm2D(tx * BIOME_HEAT_FREQ, ty * BIOME_HEAT_FREQ, seed + 307, 3);

    // Zona segura ao redor do Acampamento Base (0, 0)
    if (dist < 22) {
      return moisture > 0.72 ? 'forest' : 'meadow';
    }
    // Perturbação orgânica sobre a distância radial (quebra arcos concêntricos entre biomas)
    const distWarp = dist < 115 ? (fbm2D(tx * 0.011, ty * 0.011, seed + 4099, 2) - 0.5) * 26 : 0;
    const effDist = dist + distWarp;
    if (effDist < 30) {
      return moisture > 0.72 ? 'forest' : 'meadow';
    }

    // Vulcânico e Cânion / Badlands com ruídos independentes de baixa frequência (platôs orgânicos sem anel abraçando o vulcão)
    if (effDist >= 44 && heat > 0.52) {
      const volNoise = fbm2D(tx * 0.013, ty * 0.013, seed + 4517, 2);
      if (effDist >= 72 && heat > 0.59 && (heat * 0.56 + volNoise * 0.44) > 0.665) return 'volcano';
      const badNoise = fbm2D(tx * 0.012, ty * 0.012, seed + 4813, 2);
      if (effDist >= 46 && moisture < 0.58 && badNoise > 0.595) return 'badlands';
    }
    if (effDist >= 70 && heat < 0.345) return 'snow';

    // Bosque de Cristal / Floresta de Cogumelos: regiões amplas e orgânicas cruzando fronteiras de macro-célula (3×3)
    const mBaseX = Math.floor(tx / MYSTIC_POCKET_CELL);
    const mBaseY = Math.floor(ty / MYSTIC_POCKET_CELL);
    for (let dcy = -1; dcy <= 1; dcy++) {
      for (let dcx = -1; dcx <= 1; dcx++) {
        const mp = getMysticPocketDecision(mBaseX + dcx, mBaseY + dcy, seed);
        if (!mp) continue;
        const dxP = tx - mp.px;
        const dyP = ty - mp.py;
        const dP = Math.hypot(dxP, dyP);
        if (dP <= mp.baseR + 12) {
          const angP = Math.atan2(dyP, dxP);
          const lobe = Math.sin(angP * 2 + mp.phase) * 4.2 + Math.cos(angP * 3 - mp.phase) * 2.6;
          const rWarp = (fbm2D(tx * 0.032, ty * 0.032, seed + 5171, 2) - 0.5) * 14.0;
          if (dP <= mp.baseR + lobe + rWarp) return 'mystic';
        }
      }
    }

    // Manguezal / Floresta Alagada: bolsões e deltas orgânicos independentes próximos a áreas úmidas/pântanos
    const mg = getManguePocketDecision(Math.floor(tx / MANGUE_POCKET_CELL), Math.floor(ty / MANGUE_POCKET_CELL), seed);
    if (mg && effDist >= 30 && heat > 0.33 && heat < 0.64) {
      const dxM = tx - mg.px;
      const dyM = ty - mg.py;
      const dM = Math.hypot(dxM, dyM);
      if (dM <= mg.baseR + 7) {
        const angM = Math.atan2(dyM, dxM);
        const lobeM = Math.sin(angM * 2 + mg.phase) * 2.8 + Math.cos(angM * 3 - mg.phase) * 1.8;
        const rWarpM = (fbm2D(tx * 0.044, ty * 0.044, seed + 6271, 2) - 0.5) * 10.0;
        if (dM <= Math.min(27, mg.baseR + lobeM + rWarpM)) return 'mangue';
      }
    }

    // Biomas intermediários cercados por Campos Abertos amplos
    if (effDist >= 34 && heat > 0.595) return 'canyon';
    if (effDist >= 28 && moisture > 0.65) return 'swamp';
    if (moisture > 0.59) return 'forest';
    return 'meadow';
  }

  function getBiomeDefAt(tx, ty) {
    return BIOME_DEFS[getBiomeAt(tx, ty)] || BIOME_DEFS.meadow;
  }

  /* ---- Geração Determinística das 4 Vilas dos Biomas (>= 52 tiles entre si, longe da base, terreno plano/seco) ---- */
  let cachedVillageSeed = null;
  let cachedVillages = [];
  let cachedVillageTileMap = new Map();
  const villageNpcStateMap = new Map();
  const villageDinoStateMap = new Map();

  function getWorldVillages(seed = getWorldSeed()) {
    if (cachedVillageSeed === seed && cachedVillages.length === VILLAGE_DEFS.length) {
      return cachedVillages;
    }
    cachedVillageSeed = seed;
    cachedVillages = [];
    cachedVillageTileMap = new Map();
    villageNpcStateMap.clear();
    villageDinoStateMap.clear();

    const MIN_VILLAGE_DIST = 54; // Garante 45–60+ tiles entre quaisquer duas vilas
    const isFarFromOthers = (x, y) => {
      if (Math.hypot(x, y) < 36) return false;
      for (const v of cachedVillages) {
        if (Math.hypot(x - v.x, y - v.y) < MIN_VILLAGE_DIST) return false;
      }
      return true;
    };
    const villageAreaMatchesBiome = (cx, cy, def) => {
      const r = Math.round((def.clearRadius || 12) * 0.65);
      return (
        def.targetBiomes.includes(getBiomeAt(cx + r, cy)) &&
        def.targetBiomes.includes(getBiomeAt(cx - r, cy)) &&
        def.targetBiomes.includes(getBiomeAt(cx, cy + r)) &&
        def.targetBiomes.includes(getBiomeAt(cx, cy - r))
      );
    };

    for (let vi = 0; vi < VILLAGE_DEFS.length; vi++) {
      const def = VILLAGE_DEFS[vi];
      let found = null;
      const angleOff = hashInt2(vi + 11, vi * 17 + 3, seed + 4409) * Math.PI * 2;

      // 1a passada: busca anéis no bioma alvo preferindo áreas inteiras no bioma e fora do centro de rios
      for (let rad = def.minDist; rad <= def.maxDist && !found; rad += 5) {
        const steps = 48;
        for (let ai = 0; ai < steps; ai++) {
          const ang = angleOff + (ai / steps) * Math.PI * 2;
          const cx = Math.round(Math.cos(ang) * rad);
          const cy = Math.round(Math.sin(ang) * rad);
          if (!isFarFromOthers(cx, cy)) continue;
          const b = getBiomeAt(cx, cy);
          if (!def.targetBiomes.includes(b)) continue;
          if (!villageAreaMatchesBiome(cx, cy, def)) continue;
          // Evita centro de rios principais quando possível
          const rf = fbm2D(cx * 0.024, cy * 0.024, seed + 701, 3);
          if (b !== 'volcano' && Math.abs(rf - 0.5) * 2 < 0.14) continue;
          found = { x: cx, y: cy, biome: b };
          break;
        }
      }
      // 2a passada (fallback ampliado até 640 tiles preservando área inteira no bioma)
      if (!found) {
        for (let rad = def.minDist; rad <= 640 && !found; rad += 6) {
          const steps = 64;
          for (let ai = 0; ai < steps; ai++) {
            const ang = angleOff + (ai / steps) * Math.PI * 2;
            const cx = Math.round(Math.cos(ang) * rad);
            const cy = Math.round(Math.sin(ang) * rad);
            if (!isFarFromOthers(cx, cy)) continue;
            const b = getBiomeAt(cx, cy);
            if (!def.targetBiomes.includes(b)) continue;
            if (!villageAreaMatchesBiome(cx, cy, def)) continue;
            found = { x: cx, y: cy, biome: b };
            break;
          }
        }
      }
      // 2b passada (fallback de borda no bioma alvo até 900 tiles)
      if (!found) {
        for (let rad = def.minDist; rad <= 900 && !found; rad += 8) {
          const steps = 72;
          for (let ai = 0; ai < steps; ai++) {
            const ang = angleOff + (ai / steps) * Math.PI * 2;
            const cx = Math.round(Math.cos(ang) * rad);
            const cy = Math.round(Math.sin(ang) * rad);
            if (!isFarFromOthers(cx, cy)) continue;
            const b = getBiomeAt(cx, cy);
            if (def.targetBiomes.includes(b)) {
              found = { x: cx, y: cy, biome: b };
              break;
            }
          }
        }
      }
      // 3a passada (garantia absoluta determinística em quadrantes separados)
      if (!found) {
        const quadAng = angleOff + (vi * Math.PI * 0.5);
        const rad = Math.max(def.minDist, 58 + vi * 24);
        const cx = Math.round(Math.cos(quadAng) * rad);
        const cy = Math.round(Math.sin(quadAng) * rad);
        found = { x: cx, y: cy, biome: def.targetBiomes[0] };
      }

      const vObj = {
        id: def.id,
        x: found.x,
        y: found.y,
        biome: found.biome,
        def
      };
      // Para o Oásis de Areia, fixa o piso em todo o raio conforme o tipo de areia natural onde a vila nasce (11 vermelha ou 29 clara)
      if (def.id === 'oasis_areia') {
        const riverFieldV = fbm2D(found.x * 0.024, found.y * 0.024, seed + 701, 3);
        const riverBandV = Math.abs(riverFieldV - 0.5) * 2;
        const onClearSandBank = found.biome !== 'canyon' || riverBandV < 0.148;
        vObj.groundTile = onClearSandBank ? 29 : 11;
      }
      cachedVillages.push(vObj);

      // Mapeia todas as estruturas e bloqueadores de corpo inteiro (spanX × spanY)
      for (const st of def.structures) {
        const sx = vObj.x + st.dx;
        const sy = vObj.y + st.dy;
        const spanX = st.spanX || [0, 0];
        const spanY = st.spanY || [0, 0];
        for (let by = spanY[0]; by <= spanY[1]; by++) {
          for (let bx = spanX[0]; bx <= spanX[1]; bx++) {
            const tx = sx + bx;
            const ty = sy + by;
            const key = `${tx},${ty}`;
            const isBlocker = bx !== 0 || by !== 0;
            if (!isBlocker || !cachedVillageTileMap.has(key)) {
              cachedVillageTileMap.set(key, { village: vObj, struct: st, isBlocker });
            }
          }
        }
      }
    }
    return cachedVillages;
  }

  function getVillageNearClearance(tx, ty, seed = getWorldSeed()) {
    const list = getWorldVillages(seed);
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (Math.hypot(tx - v.x, ty - v.y) <= v.def.clearRadius) return v;
    }
    return null;
  }

  function isInVillageSafeZone(tx, ty, seed = getWorldSeed()) {
    const list = getWorldVillages(seed);
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (Math.hypot(tx - v.x, ty - v.y) <= v.def.safeRadius) return v;
    }
    return null;
  }

  // Amostra pura (sem recursão) para saber se (tx, ty) faz parte do campo de água (rio ou lago)
  function sampleWaterMask(tx, ty, seed) {
    if (isInCampBounds(tx, ty) || isInCampPenClearance(tx, ty) || getVillageNearClearance(tx, ty, seed)) {
      return { water: false, river: false, lake: false, frozen: false };
    }
    const dist = Math.hypot(tx, ty);
    if (dist < 14.5) return { water: false, river: false, lake: false, frozen: false };
    const biome = getBiomeAt(tx, ty);
    if (biome === 'volcano') return { water: false, river: false, lake: false, frozen: false };
    const riverField = fbm2D(tx * 0.024, ty * 0.024, seed + 701, 3);
    const riverBand = Math.abs(riverField - 0.5) * 2;
    const lakeNoise = fbm2D(tx * 0.044, ty * 0.044, seed + 503, 2);
    const river = riverBand < 0.112;
    const lake = biome !== 'canyon' && biome !== 'badlands' && lakeNoise > 0.752;
    const frozen = (river || lake) && biome === 'snow';
    const water = (river || lake) && biome !== 'snow';
    return { water, river, lake, frozen };
  }

  // Verifica se (tx, ty) está a até 1 tile (8 direções) da margem de terra firme para garantir faixa costeira de água rasa
  function touchesDryLandNear(tx, ty, seed, radius = 1) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy === 0) continue;
        const m = sampleWaterMask(tx + dx, ty + dy, seed);
        if (!m.water && !m.frozen) return true;
      }
    }
    return false;
  }

  /* ---- Montanhas Grandes e Cordilheiras Sólidas (assets/sprites/montanhas/) — Mapa 100% plano e contínuo ---- */
  function isMountainZoneBlocked(tx, ty, seed) {
    if (Math.hypot(tx, ty) < 22.5) return true; // Protege toda a Vila do Acampamento Base expandida, estradas e Cercado
    if (isInCampBounds(tx, ty) || isInCampPenClearance(tx, ty)) return true;
    if (isInVillageSafeZone(tx, ty, seed)) return true; // Mantém vilas dos biomas e seu entorno 100% livres de montanhas
    const biome = getBiomeAt(tx, ty);
    if (biome === 'camp') return true;
    if (biome === 'volcano') {
      const lavaPool = fbm2D(tx * 0.165, ty * 0.165, seed + 887, 2);
      if (lavaPool > 0.72) return true;
    } else {
      const wm = sampleWaterMask(tx, ty, seed);
      if (wm.water || wm.frozen) return true;
      const riverField = fbm2D(tx * 0.024, ty * 0.024, seed + 701, 3);
      if (Math.abs(riverField - 0.5) * 2 < 0.185) return true; // Mantém margens de rios livres
      if (biome !== 'canyon' && biome !== 'badlands') {
        const lakeNoise = fbm2D(tx * 0.044, ty * 0.044, seed + 503, 2);
        if (lakeNoise > 0.70) return true; // Mantém margens de lagos livres
      }
      if (biome === 'meadow') {
        const trailField = fbm2D(tx * 0.032, ty * 0.032, seed + 1237, 2);
        if (Math.abs(trailField - 0.5) < 0.045) return true; // Nunca bloqueia trilhas principais
      }
    }
    return false;
  }

  // Perfis sólidos 2D ajustados ao contorno real dos 7 sprites já escalados em 1.43 (+10% sobre 1.30) e de canion_montanha.png (397×304)
  // (da base ty=ay até o topo ty=ay-(h-1))
  const MOUNTAIN_PROFILES = [
    [3, 3, 3, 3, 2, 2, 1],
    [4, 4, 4, 4, 3, 2, 2, 1],
    [6, 6, 5, 5, 4, 4, 3, 2, 2, 1],
    [7, 7, 6, 6, 5, 4, 3, 3, 2, 1],
    [4, 4, 4, 3, 2, 1],
    [8, 8, 7, 6, 5, 3, 2],
    [10, 10, 9, 9, 8, 7, 6, 4, 3, 1]
  ];
  const MOUNTAIN_HALF_SPANS = MOUNTAIN_PROFILES.map((p) => p[0]);

  // Cache O(1) das decisões de montanha por macro-célula 32×32 (evita revalidar ~180 tiles com fbm2D a cada consulta!)
  let mountainMacroSeed = null;
  const mountainMacroCache = new Map();

  function getMountainMacroDecision(mcx, mcy, seed) {
    if (mountainMacroSeed !== seed) {
      mountainMacroSeed = seed;
      mountainMacroCache.clear();
    }
    const key = `${mcx},${mcy}`;
    if (mountainMacroCache.has(key)) return mountainMacroCache.get(key);

    const MCELL = 32;
    const spawnRoll = hashInt2(mcx, mcy, seed + 6191);
    const ax = mcx * MCELL + 10 + Math.floor(hashInt2(mcx, mcy, seed + 6217) * (MCELL - 20));
    const ay = mcy * MCELL + 11 + Math.floor(hashInt2(mcx, mcy, seed + 6247) * (MCELL - 14));
    const anchorBiome = getBiomeAt(ax, ay);
    const chance = anchorBiome === 'canyon' || anchorBiome === 'volcano' || anchorBiome === 'badlands'
      ? 0.62
      : anchorBiome === 'snow'
        ? 0.54
        : anchorBiome === 'swamp'
          ? 0.28
          : anchorBiome === 'mystic'
            ? 0.22
            : 0.44;
    let decision = null;
    if (spawnRoll < chance) {
      const sizeRoll = hashInt2(mcx, mcy, seed + 6277);
      const isBadlandsRock = anchorBiome === 'badlands';
      let mIdx;
      if (isBadlandsRock) {
        mIdx = 2; // Perfil [5, 5, 4, 4, 3, 3, 2, 2, 1] ajustado à silhueta do paredão canion_montanha.png (~354×276)
      } else if (anchorBiome === 'canyon' || anchorBiome === 'volcano' || anchorBiome === 'snow') {
        mIdx = sizeRoll < 0.12 ? 0
          : sizeRoll < 0.25 ? 1
          : sizeRoll < 0.40 ? 2
          : sizeRoll < 0.56 ? 3
          : sizeRoll < 0.72 ? 4
          : sizeRoll < 0.87 ? 5
          : 6;
      } else {
        mIdx = sizeRoll < 0.18 ? 0
          : sizeRoll < 0.34 ? 1
          : sizeRoll < 0.48 ? 2
          : sizeRoll < 0.62 ? 3
          : sizeRoll < 0.78 ? 4
          : sizeRoll < 0.91 ? 5
          : 6;
      }
      const profile = MOUNTAIN_PROFILES[mIdx] || MOUNTAIN_PROFILES[1];
      const halfSpan = profile[0];
      const mHeight = profile.length;
      let blocked = false;
      for (let r = -1; r <= mHeight && !blocked; r++) {
        let spanCheck = 0;
        if (r >= 0 && r < mHeight) spanCheck = profile[r] + 1;
        else if (r === -1) spanCheck = profile[0] + 1;
        else spanCheck = profile[mHeight - 1] + 1;
        const checkY = ay - r;
        for (let ddx = -spanCheck; ddx <= spanCheck; ddx++) {
          if (isMountainZoneBlocked(ax + ddx, checkY, seed)) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) {
        decision = { mIdx, ax, ay, profile, halfSpan, mHeight, isBadlandsRock };
      }
    }
    if (mountainMacroCache.size >= 2048) {
      mountainMacroCache.delete(mountainMacroCache.keys().next().value);
    }
    mountainMacroCache.set(key, decision);
    return decision;
  }

  // Distribui deterministicamente montanhas grandes e cordilheiras em macro-células 32×32.
  // Toda a silhueta (base, corpo e topo) é sólida/intransponível e envolta por halo livre de 1 tile (nada nasce atrás ou dentro!).
  function sampleMountainFootprint(tx, ty, seed) {
    const MCELL = 32;
    const dec = getMountainMacroDecision(Math.floor(tx / MCELL), Math.floor(ty / MCELL), seed);
    if (!dec) return null;
    const { mIdx, ax, ay, profile, halfSpan, mHeight, isBadlandsRock } = dec;
    if (ty < ay - mHeight || ty > ay + 1 || Math.abs(tx - ax) > halfSpan + 1) return null;

    const row = ay - ty;
    const dx = Math.abs(tx - ax);
    const isFootprint = row >= 0 && row < mHeight && dx <= profile[row];
    let isHaloBuffer = false;
    if (!isFootprint) {
      for (let dr = -1; dr <= 1 && !isHaloBuffer; dr++) {
        const nr = row + dr;
        if (nr < 0 || nr >= mHeight) continue;
        if (dx <= profile[nr] + 1) isHaloBuffer = true;
      }
      if (!isHaloBuffer) return null;
    }

    return {
      isAnchor: ty === ay && tx === ax,
      isHalo: isHaloBuffer,
      isBadlandsRock: Boolean(isBadlandsRock),
      v: mIdx,
      ax,
      ay,
      halfSpan
    };
  }

  let archMacroSeed = null;
  const archMacroCache = new Map();

  function sampleBadlandsArchFootprint(tx, ty, seed) {
    if (archMacroSeed !== seed) {
      archMacroSeed = seed;
      archMacroCache.clear();
    }
    const ACELL = 22;
    const acx = Math.floor(tx / ACELL);
    const acy = Math.floor(ty / ACELL);
    const key = `${acx},${acy}`;
    let dec;
    if (archMacroCache.has(key)) {
      dec = archMacroCache.get(key);
    } else {
      dec = null;
      if (hashInt2(acx, acy, seed + 5323) < 0.44) {
        const ax = acx * ACELL + 6 + Math.floor(hashInt2(acx, acy, seed + 5333) * (ACELL - 12));
        const ay = acy * ACELL + 6 + Math.floor(hashInt2(acx, acy, seed + 5347) * (ACELL - 12));
        let archClear = getBiomeAt(ax, ay) === 'badlands';
        for (let hy = ay - 4; hy <= ay + 1 && archClear; hy++) {
          for (let hx = ax - 4; hx <= ax + 4; hx++) {
            if (isMountainZoneBlocked(hx, hy, seed) || sampleMountainFootprint(hx, hy, seed) || sampleWaterMask(hx, hy, seed).water) {
              archClear = false;
              break;
            }
          }
        }
        if (archClear) dec = { ax, ay };
      }
      if (archMacroCache.size >= 2048) {
        archMacroCache.delete(archMacroCache.keys().next().value);
      }
      archMacroCache.set(key, dec);
    }
    if (!dec) return null;
    const { ax, ay } = dec;
    const dx = Math.abs(tx - ax);
    if (dx > 4 || ty < ay - 4 || ty > ay + 1) return null;
    // Silhueta sólida completa do arco 210×121 px cobrindo ambas as bases/pilares laterais e corpo
    const isSolid = (ty === ay && dx <= 3)
      || (ty === ay - 1 && dx <= 3)
      || (ty === ay - 2 && dx <= 2)
      || (ty === ay - 3 && dx <= 1);
    return {
      isAnchor: tx === ax && ty === ay,
      isHalo: !isSolid,
      ax,
      ay
    };
  }

  // Gera deterministicamente o terreno, colisão e objeto natural de qualquer coordenada (tx, ty)
  function sampleWorldTile(tx, ty) {
    const seed = getWorldSeed();
    const biome = getBiomeAt(tx, ty);
    const dist = Math.hypot(tx, ty);

    // 1. Vila do Acampamento Base expandida centrada em (0, 0), conectada por trilhas largas e prado sul amplo sem cerca
    if (isInCampBounds(tx, ty)) {
      const struct = CAMP_STRUCT_MAP.get(`${tx},${ty}`);
      const onCentralPlaza = Math.abs(tx) <= 2 && Math.abs(ty) <= 2;
      const onNSRoad = Math.abs(tx) <= 1 && ty >= -5 && ty <= 3;
      const onSouthExitRoad = Math.abs(tx) <= 1 && ty >= 11 && ty <= 12;
      const onEWRoad = Math.abs(ty) <= 1 && tx >= -13 && tx <= 13;
      const onLabSpur = (tx >= -10 && tx <= -2 && ty === -3) || (tx >= -10 && tx <= -6 && ty === -4);
      const onShopSpur = (tx >= 2 && tx <= 10 && ty === -3) || (tx >= 6 && tx <= 10 && ty === -4);
      const onClinicSpur = (tx >= -10 && tx <= -4 && ty === 4) || (tx >= -10 && tx <= -6 && ty === 1);
      const onRestSpur = (tx >= 4 && tx <= 9 && ty === 1) || (tx >= 4 && tx <= 6 && ty >= 2 && ty <= 5);
      const onPath = onCentralPlaza || onNSRoad || onSouthExitRoad || onEWRoad || onLabSpur || onShopSpur || onClinicSpur || onRestSpur;
      const isBorder = Math.abs(tx) === 13 || ty === -9 || ty === 12;
      const gateOpen = Math.abs(tx) <= 2 || Math.abs(ty) <= 1;
      if (struct) {
        if (struct.propKind) {
          return {
            ground: onPath ? 2 : 0, biome: 'camp', solid: true,
            prop: { kind: struct.propKind, tx, ty, v: struct.v || 0, theme: 'valley', action: struct.action },
            water: false, shallow: false
          };
        }
        return { ground: 2, biome: 'camp', solid: true, prop: { kind: 'struct', tile: struct.tile, tx, ty, action: struct.action }, water: false, shallow: false };
      }
      if (isBorder && !gateOpen) {
        // Anel arborizado amplo em volta da vila, mantendo entrada sul e prado aberto livres de obstáculos
        const nearSouthOpen = ty === 12 && Math.abs(tx) <= 6;
        if (nearSouthOpen) {
          return { ground: onPath ? 2 : 0, biome: 'camp', solid: false, prop: null, water: false, shallow: false };
        }
        if ((Math.abs(tx + ty) % 3) === 0) {
          const treeKind = (Math.abs(tx * 2 + ty) % 4 === 0) ? 'tree_pine' : 'tree_leaf';
          return { ground: 0, biome: 'camp', solid: true, prop: { kind: treeKind, tx, ty, v: Math.abs(tx * 3 + ty) % 3, theme: 'valley' }, water: false, shallow: false };
        }
        if (((tx + ty) & 1) === 0) {
          return { ground: 0, biome: 'camp', solid: false, prop: { kind: ((tx * 3 + ty) & 1) === 0 ? 'fern_ground' : 'grass_tuft', tx, ty, v: Math.abs(tx + ty) % 3, theme: 'valley' }, water: false, shallow: false };
        }
      }
      return { ground: onPath ? 2 : 0, biome: 'camp', solid: false, prop: null, water: false, shallow: false };
    }

    // Faixa de transição segura imediatamente ao redor da Vila (sem rios nem obstáculos bloqueando as 4 saídas)
    if (dist < 15.8 && (Math.abs(tx) <= 1 || Math.abs(ty) <= 1)) {
      return { ground: 2, biome, solid: false, prop: null, water: false, shallow: false };
    }

    // Faixa de proteção ao redor do Cercado Expandido (impede árvores ou obstáculos colados na cerca)
    if (isInCampPenClearance(tx, ty)) {
      return { ground: 0, biome: 'meadow', solid: false, prop: null, water: false, shallow: false };
    }

    // 1b. Vilas dos Biomas (Vila Asteca, Oásis de Areia, Refúgio Glacial, Ferreiro da Cinza): terreno plano/seco sem árvores, pedras ou fósseis aleatórios dentro!
    const nearVillage = getVillageNearClearance(tx, ty, seed);
    if (nearVillage) {
      const vd = nearVillage.def;
      const dV = Math.hypot(tx - nearVillage.x, ty - nearVillage.y);
      const vGround = (vd.id === 'oasis_areia' || vd.groundTile === null)
        ? (nearVillage.groundTile ?? 11)
        : (dV <= 6.2 ? vd.groundTile : vd.borderGroundTile);
      const vBiome = nearVillage.biome;
      const vTheme = (BIOME_DEFS[vBiome] && BIOME_DEFS[vBiome].theme) || 'valley';
      const vEntry = cachedVillageTileMap.get(`${tx},${ty}`);
      if (vEntry) {
        const st = vEntry.struct;
        if (st.propKind) {
          if ((st.propKind === 'amber_rock' || st.propKind === 'boulder') && isPropBrokenAt(tx, ty)) {
            return { ground: vGround, biome: vBiome, solid: false, prop: null, water: false, shallow: false, villageId: vd.id };
          }
          return {
            ground: vGround, biome: vBiome, solid: true,
            prop: {
              kind: st.propKind, tx, ty,
              v: Math.abs(tx * 3 + ty) % 3,
              theme: st.theme || vTheme,
              villageId: vd.id,
              action: st.action || null,
              label: st.label || '',
              light: Boolean(st.light)
            },
            water: false, shallow: false, villageId: vd.id
          };
        }
        return {
          ground: vGround, biome: vBiome, solid: true,
          prop: {
            kind: vEntry.isBlocker ? 'village_blocker' : 'village_prop',
            tx, ty,
            png: st.png,
            villageId: vd.id,
            action: st.action || null,
            label: st.label || '',
            light: Boolean(st.light),
            theme: vTheme,
            groundTile: vGround
          },
          water: false, shallow: false, villageId: vd.id
        };
      }
      return { ground: vGround, biome: vBiome, solid: false, prop: null, water: false, shallow: false, villageId: vd.id };
    }

    const theme = BIOME_DEFS[biome].theme;
    const rMain = hashInt2(tx, ty, seed + 419);
    const rSub  = hashInt2(tx, ty, seed + 577);

    // 2. Terras Vulcânicas: apenas poças e fendas pontuais pequenas de lava (afastadas da divisa de outro bioma)
    if (biome === 'volcano' && dist >= 10) {
      const lavaPool = fbm2D(tx * 0.165, ty * 0.165, seed + 887, 2);
      const lavaCracks = fbm2D(tx * 0.24, ty * 0.24, seed + 911, 2);
      if (lavaPool > 0.815 || (lavaPool > 0.755 && lavaCracks > 0.83)) {
        const allVolcanoNb =
          getBiomeAt(tx + 1, ty) === 'volcano' &&
          getBiomeAt(tx - 1, ty) === 'volcano' &&
          getBiomeAt(tx, ty + 1) === 'volcano' &&
          getBiomeAt(tx, ty - 1) === 'volcano';
        if (allVolcanoNb) {
          return { ground: 14, biome, solid: true, prop: null, water: false, shallow: false, lava: true };
        }
      }
    }

    // 2b. Rios contínuos e lagos orgânicos (fora das Terras Vulcânicas e da Vila expandida) com margens garantidas de água rasa (1–2 tiles) e pontes estreitas
    if (dist >= 14.5 && biome !== 'volcano') {
      const riverField = fbm2D(tx * 0.024, ty * 0.024, seed + 701, 3);
      const riverBand = Math.abs(riverField - 0.5) * 2;
      const lakeNoise = fbm2D(tx * 0.044, ty * 0.044, seed + 503, 2);

      const isRiverDeep    = riverBand < 0.052;
      const isRiverShallow = riverBand >= 0.052 && riverBand < 0.112;
      const isRiverWater   = isRiverDeep || isRiverShallow;
      const isRiverBank    = riverBand < 0.162;
      const isLakeDeep     = biome !== 'canyon' && biome !== 'badlands' && biome !== 'snow' && lakeNoise > 0.808;
      const isLakeShallow  = biome !== 'canyon' && biome !== 'badlands' && biome !== 'snow' && lakeNoise > 0.752 && !isLakeDeep;
      const isLakeWater    = isLakeDeep || isLakeShallow;
      const isLakeBank     = biome !== 'canyon' && biome !== 'badlands' && biome !== 'snow' && lakeNoise > 0.718;

      if (isRiverWater || isLakeWater) {
        // Rios e lagos contínuos (sem pontes; na Tundra Nevada congelam continuamente)
        if (biome === 'snow') {
          return { ground: 34, biome, solid: false, prop: null, water: false, shallow: false, ice: true };
        }

        // Garante pelo menos 1 a 2 tiles de água rasa (shallow_water) em TODAS as margens de rios e lagos antes da água profunda
        const nearDryShore = touchesDryLandNear(tx, ty, seed, 1);
        const fordNoise = fbm2D(tx * 0.085, ty * 0.085, seed + 809, 2);
        const periodicFord = isRiverDeep && (Math.abs(tx % 24) <= 1 || Math.abs(ty % 24) <= 1);
        if (nearDryShore || isRiverShallow || isLakeShallow || (isRiverDeep && !isLakeDeep && (fordNoise > 0.62 || periodicFord))) {
          let fishProp = null;
          let forageKey = null;
          if ((nearDryShore || isRiverShallow || isLakeShallow) && hashInt2(tx, ty, seed + 1013) < 0.042) {
            const fKey = `${tx},${ty}`;
            const taken = state.foragedSpots && state.foragedSpots.includes(fKey);
            if (!taken) {
              forageKey = fKey;
              fishProp = { kind: 'fish_spot', tx, ty, key: fKey, forageKind: 'fish', v: (rSub * 3) | 0, theme };
            }
          }
          // Nenúfar flutuante sem colisão apenas sobre tiles inteiramente de água longe da margem (Manguezal e Pântano), espaçado em células 2×2
          if (!fishProp && !nearDryShore && (biome === 'mangue' || biome === 'swamp')) {
            const lcx = Math.floor(tx / 2);
            const lcy = Math.floor(ty / 2);
            const lPick = Math.floor(hashInt2(lcx, lcy, seed + 6421) * 4);
            if (tx === lcx * 2 + (lPick & 1) && ty === lcy * 2 + ((lPick >> 1) & 1)) {
              const lilyChance = biome === 'mangue' ? 0.38 : 0.18;
              if (hashInt2(lcx, lcy, seed + 6427) < lilyChance) {
                fishProp = { kind: 'mangue_nenufar', tx, ty, v: 0, theme: 'mangue' };
              }
            }
          }
          return {
            ground: (biome === 'swamp' || biome === 'mangue') ? 36 : 30,
            biome,
            solid: false,
            prop: fishProp,
            forageKey,
            forageKind: forageKey ? 'fish' : null,
            water: true,
            shallow: true,
            waterType: 'shallow_water'
          };
        }

        // Miolo profundo escuro (deep_water): colisão sólida para o Explorador e dinossauros estritamente terrestres (leito limpo sem pedras!)
        const waterGround = (biome === 'swamp' || biome === 'mangue') ? 20 : 4;
        let prop = null;
        if (!nearDryShore && (biome === 'mangue' || biome === 'swamp')) {
          const lcx = Math.floor(tx / 2);
          const lcy = Math.floor(ty / 2);
          const lPick = Math.floor(hashInt2(lcx, lcy, seed + 6421) * 4);
          if (tx === lcx * 2 + (lPick & 1) && ty === lcy * 2 + ((lPick >> 1) & 1)) {
            const lilyChance = biome === 'mangue' ? 0.38 : 0.18;
            if (hashInt2(lcx, lcy, seed + 6427) < lilyChance) {
              prop = { kind: 'mangue_nenufar', tx, ty, v: 0, theme: 'mangue' };
            }
          }
        }
        return {
          ground: waterGround,
          biome,
          solid: true,
          prop,
          water: true,
          shallow: false,
          waterType: 'deep_water'
        };
      }

      if (isRiverBank || isLakeBank) {
        const bankGround = biome === 'snow' ? 33 : biome === 'mangue' ? 39 : biome === 'swamp' ? 19 : 29; // Neve, lama de mangue, lama úmida ou areia na margem
        const bankPatch = fbm2D(tx * 0.24, ty * 0.24, seed + 1483, 2);
        let prop = null;
        let solid = false;
        const canBankTree = ((tx & 1) === 0 && (ty & 1) === 0);
        const bankVar = (rSub * 5) | 0;
        if (canBankTree && rMain < 0.068) {
          const bKind = biome === 'snow' ? 'tree_pine' : biome === 'canyon' ? 'tree_palm' : (rSub < 0.50 ? 'tree_willow' : 'tree_palm');
          prop = { kind: bKind, tx, ty, v: bankVar, theme: biome === 'snow' ? 'snow' : biome === 'swamp' ? 'swamp' : theme };
          solid = true;
        } else if (biome !== 'snow' && bankPatch > 0.54 && rMain < 0.26) {
          prop = biome === 'badlands'
            ? { kind: rSub < 0.55 ? 'canion_mato_1' : 'canion_mato_2', tx, ty, v: bankVar, theme }
            : { kind: rSub < 0.62 ? 'reeds' : 'fern_ground', tx, ty, v: bankVar, theme };
        } else if (rMain < 0.21) {
          // Rastros de pegadas frescas na margem ou neve
          const trackSpecies = biome === 'snow'
            ? (rSub < 0.5 ? 'Alossauro' : 'Estegossauro')
            : biome === 'canyon'
            ? (rSub < 0.5 ? 'Anquilossauro' : 'Pteranodon')
            : (rSub < 0.34 ? 'Espinossauro' : rSub < 0.67 ? 'Baryonyx' : 'Braquiossauro');
          prop = { kind: 'footprints', tx, ty, v: trackSpecies === 'Braquiossauro' ? 2 : ((rSub * 2) | 0), theme, trackSpecies };
        } else if (bankPatch > 0.44 && rMain < 0.34) {
          prop = { kind: (biome !== 'canyon' && biome !== 'volcano' && rSub > 0.55) ? 'fern_ground' : 'grass_tuft', tx, ty, v: bankVar, theme };
        } else if (((tx % 3) === 0 && (ty % 3) === 0) && rMain > 0.965 && !isPropBrokenAt(tx, ty)) {
          prop = { kind: 'boulder', tx, ty, v: (rSub * 3) | 0, theme };
          solid = true;
        }
        return { ground: bankGround, biome, solid, prop, water: false, shallow: false, trackSpecies: prop && prop.trackSpecies ? prop.trackSpecies : null };
      }
    }

    // 3. Terreno base por bioma (incluindo caminhos naturais de terra batida pelos Campos Abertos e Tundra Nevada!)
    let ground = 0;
    if (biome === 'forest') ground = 24;
    else if (biome === 'swamp') ground = 19;
    else if (biome === 'mangue') ground = 39;
    else if (biome === 'canyon') ground = 11;
    else if (biome === 'badlands') ground = 37;
    else if (biome === 'mystic') ground = 38;
    else if (biome === 'snow') ground = 33;
    else if (biome === 'volcano') ground = 13;

    // Caminhos naturais sinuosos de terra batida atravessando os Campos Abertos (meadow)
    if (biome === 'meadow' && dist >= 15.5) {
      const trailField = fbm2D(tx * 0.032, ty * 0.032, seed + 1237, 2);
      if (Math.abs(trailField - 0.5) < 0.024) {
        return { ground: 2, biome, solid: false, prop: null, water: false, shallow: false };
      }
    }

    // 4. Formações rochosas e montanhas sólidas (assets/sprites/montanhas/): colisão restrita à base, margem lateral limpa contra pedras/dinos sobrepostos
    const mtn = sampleMountainFootprint(tx, ty, seed);
    if (mtn) {
      if (mtn.isHalo) {
        if (mtn.isBadlandsRock && ty >= mtn.ay && hashInt2(tx, ty, seed + 6311) < 0.14) {
          return {
            ground,
            biome,
            solid: false,
            prop: { kind: hashInt2(tx, ty, seed + 6323) < 0.55 ? 'canion_mato_1' : 'canion_mato_2', tx, ty, v: 0, theme: 'badlands' },
            water: false,
            shallow: false
          };
        }
        return { ground, biome, solid: false, prop: null, water: false, shallow: false };
      }
      return {
        ground,
        biome,
        solid: true,
        prop: mtn.isBadlandsRock
          ? { kind: mtn.isAnchor ? 'canion_montanha' : 'canion_montanha_blocker', tx, ty, v: 0, theme: 'badlands' }
          : { kind: mtn.isAnchor ? 'mountain' : 'mountain_blocker', tx, ty, v: mtn.v, theme },
        water: false,
        shallow: false
      };
    }

    // 4b. Arco natural do Cânion / Badlands (global por macro-célula para manter 100% dos pilares sólidos mesmo perto da divisa)
    const arch = sampleBadlandsArchFootprint(tx, ty, seed);
    if (arch) {
      if (arch.isHalo) {
        return { ground, biome, solid: false, prop: null, water: false, shallow: false };
      }
      return {
        ground,
        biome,
        solid: true,
        prop: { kind: arch.isAnchor ? 'canion_arco' : 'canion_arco_blocker', tx, ty, v: 0, theme: 'badlands' },
        water: false,
        shallow: false
      };
    }

    // 5. Veios de âmbar raros e isolados (L2 de ruinas_ambar.jpeg) e pepitas coletáveis
    if (biome === 'canyon' && dist >= 28) {
      const aCell = 26;
      const acx = Math.floor(tx / aCell);
      const acy = Math.floor(ty / aCell);
      if (hashInt2(acx, acy, seed + 919) < 0.22) {
        const ax = acx * aCell + 4 + Math.floor(hashInt2(acx, acy, seed + 929) * (aCell - 8));
        const ay = acy * aCell + 4 + Math.floor(hashInt2(acx, acy, seed + 941) * (aCell - 8));
        if (tx === ax && ty === ay) {
          const key = `${tx},${ty}`;
          const mined = isPropBrokenAt(tx, ty) || (state.minedAmber && state.minedAmber.includes(key));
          if (!mined) {
            const aVar = Math.floor(hashInt2(tx, ty, seed + 953) * 10);
            return { ground, biome, solid: true, prop: { kind: 'amber_node', tx, ty, key, v: aVar, theme }, amberKey: key, water: false, shallow: false };
          }
        }
      }
      // Pepita/fragmento coletável de âmbar (ambar_pepita.png) muito rara no solo do Cânion
      if (dist >= 24 && hashInt2(tx, ty, seed + 959) < 0.0018) {
        const nKey = `${tx},${ty}`;
        if (!isPropBrokenAt(tx, ty)) {
          return { ground, biome, solid: false, prop: { kind: 'amber_nugget', tx, ty, key: nKey, v: (rSub * 2) | 0, theme }, nuggetKey: nKey, water: false, shallow: false };
        }
      }
    } else if (dist >= 26 && (biome === 'volcano' || biome === 'forest') && hashInt2(tx, ty, seed + 959) < 0.0008) {
      const nKey = `${tx},${ty}`;
      if (!isPropBrokenAt(tx, ty)) {
        return { ground, biome, solid: false, prop: { kind: 'amber_nugget', tx, ty, key: nKey, v: (rSub * 2) | 0, theme }, nuggetKey: nKey, water: false, shallow: false };
      }
    }

    // 5b. Pontos de Escavação Brilhantes (fósseis restritos exclusivamente ao bioma Cânion / Badlands)
    if (biome === 'badlands' && dist >= 10 && hashInt2(tx, ty, seed + 967) < 0.018) {
      const key = `${tx},${ty}`;
      const dug = isPropBrokenAt(tx, ty) || (state.dugSpots && state.dugSpots.includes(key));
      if (!dug) {
        return { ground, biome, solid: false, prop: { kind: 'dig_spot', tx, ty, key, v: (rSub * 3) | 0, theme }, digKey: key, water: false, shallow: false };
      }
    }

    // 5c. Ninhos selvagens por bioma (L1 de ninhos_ovos.jpeg) com 16% de chance de Ovo Dourado raro!
    const cluster = fbm2D(tx * 0.11, ty * 0.11, seed + 223, 2);
    const v = (rSub * 5) | 0;
    if (dist >= 13 && cluster < 0.48 && hashInt2(tx, ty, seed + 983) < 0.0062) {
      const nestPool = biome === 'forest'
        ? [37, 39, 41]
        : biome === 'swamp'
          ? [17, 20, 35]
          : biome === 'canyon'
            ? [13, 27, 15]
            : biome === 'snow'
              ? [11, 27, 42]
              : biome === 'volcano'
                ? [22, 44, 45]
                : [3, 11, 33];
      const guardSpeciesId = nestPool[(hashInt2(tx, ty, seed + 991) * nestPool.length) | 0];
      const hasGoldenEgg = hashInt2(tx, ty, seed + 1409) < 0.16;
      const nestV = (hasGoldenEgg ? 10 : 0) + (v & 3);
      return {
        ground, biome, solid: true,
        prop: { kind: 'nest', tx, ty, v: nestV, theme, guardSpeciesId, hasGoldenEgg },
        nestGuardId: guardSpeciesId, water: false, shallow: false
      };
    }

    // 5d. Pontos de coleta natural: Frutas & Brotos de Samambaia (Pradarias e Floresta Densa)
    if (dist >= 10 && (biome === 'meadow' || biome === 'forest') && hashInt2(tx, ty, seed + 1031) < 0.020) {
      const fKey = `${tx},${ty}`;
      const taken = state.foragedSpots && state.foragedSpots.includes(fKey);
      if (!taken) {
        return {
          ground, biome, solid: false,
          prop: { kind: 'berry_bush', tx, ty, key: fKey, forageKind: 'berries', v, theme },
          forageKey: fKey, forageKind: 'berries', water: false, shallow: false
        };
      }
    }

    // 6. Natureza variada por bioma em agrupamentos orgânicos (densidade limpa de pedras e troncos caídos, trilhas e entorno de 0,0 abertos!)
    const canPlaceBigTree = ((tx & 1) === 0 && (ty & 1) === 0);
    const canPlaceSparseRockOrLog = (dist >= 12.5 && Math.abs(tx) % 4 === 0 && Math.abs(ty) % 4 === 0);
    const foliagePatch = fbm2D(tx * 0.23, ty * 0.23, seed + 1451, 2);
    const fernPatch = fbm2D(tx * 0.27, ty * 0.27, seed + 1609, 2);
    const deadVar = Math.floor(hashInt2(tx, ty, seed + 1777) * 3) % 3;

    if (biome === 'meadow') {
      // Campos Abertos / Pradaria: clareiras largas com bosques variados, arbustos floridos, flores, pedras musgosas, troncos e tocos esparsos
      if (canPlaceBigTree && cluster > 0.62 && rMain < 0.30) {
        const kind = rSub < 0.28 ? 'tree_leaf' : rSub < 0.54 ? 'tree_oak' : rSub < 0.72 ? 'tree_birch' : rSub < 0.88 ? 'tree_pine' : 'tree_palm';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (!canPlaceBigTree && (cluster > 0.56 || fernPatch > 0.62) && rMain < 0.14) {
        const bKind = rSub < 0.42 ? 'fern_ground' : rSub < 0.82 ? 'flower_bush' : 'tree_fern';
        return { ground, biome, solid: bKind === 'tree_fern', prop: { kind: bKind, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.982) return { ground, biome, solid: true, prop: { kind: 'stump', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.968 && rMain <= 0.982) return { ground, biome, solid: true, prop: { kind: 'fallen_log', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.944 && rMain <= 0.968 && !isPropBrokenAt(tx, ty)) return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.922 && rMain <= 0.944) return { ground, biome, solid: true, prop: { kind: 'small_rock', tx, ty, v, theme }, water: false, shallow: false };
      if (foliagePatch > 0.56 && rMain < 0.36) {
        const gKind = (fernPatch > 0.60 && rSub > 0.62) ? 'fern_ground' : 'grass_tuft';
        return { ground, biome, solid: false, prop: { kind: gKind, tx, ty, v, theme }, water: false, shallow: false };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    if (biome === 'snow') {
      // Tundra Pré-Histórica Nevada: pinheiros e bétulas com geada, rochas frias, troncos/tocos gelados e moitas com geada
      if (canPlaceBigTree && cluster > 0.56 && rMain < 0.34) {
        const sTree = rSub < 0.82 ? 'tree_pine' : 'tree_birch';
        return { ground, biome, solid: true, prop: { kind: sTree, tx, ty, v, theme: 'snow' }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.976) return { ground, biome, solid: true, prop: { kind: rSub < 0.5 ? 'fallen_log' : 'stump', tx, ty, v, theme: 'snow' }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.944 && rMain <= 0.976 && !isPropBrokenAt(tx, ty)) return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme: 'snow' }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.922 && rMain <= 0.944) return { ground, biome, solid: true, prop: { kind: 'small_rock', tx, ty, v, theme: 'snow' }, water: false, shallow: false };
      if (foliagePatch > 0.58 && rMain < 0.28) {
        const sLow = rSub > 0.74 ? 'fern_ground' : rSub > 0.58 ? 'flower_bush' : 'grass_tuft';
        return { ground, biome, solid: false, prop: { kind: sLow, tx, ty, v, theme: 'snow' }, water: false, shallow: false };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    if (biome === 'forest') {
      if (canPlaceBigTree && cluster > 0.45 && rMain < 0.56) {
        const kind = rSub < 0.20 ? 'tree_pine' : rSub < 0.44 ? 'tree_giant' : rSub < 0.62 ? 'tree_willow' : rSub < 0.76 ? 'tree_fern_giant' : rSub < 0.88 ? 'tree_birch' : 'tree_leaf';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (!canPlaceBigTree && fernPatch > 0.54 && rMain < 0.28) {
        const fKind = rSub < 0.52 ? 'fern_ground' : rSub < 0.72 ? 'mushrooms' : rSub < 0.86 ? 'flower_bush' : 'tree_fern';
        return { ground, biome, solid: fKind === 'tree_fern', prop: { kind: fKind, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.974) return { ground, biome, solid: true, prop: { kind: 'stump', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.950 && rMain <= 0.974) return { ground, biome, solid: true, prop: { kind: 'fallen_log', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.922 && rMain <= 0.950 && !isPropBrokenAt(tx, ty)) return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.900 && rMain <= 0.922) return { ground, biome, solid: true, prop: { kind: 'small_rock', tx, ty, v, theme }, water: false, shallow: false };
      if (foliagePatch > 0.52 && rMain < 0.42) {
        const gKind = (fernPatch > 0.56 && rSub > 0.48) ? 'fern_ground' : (rSub < 0.16 ? 'mushrooms' : 'grass_tuft');
        return { ground, biome, solid: false, prop: { kind: gKind, tx, ty, v, theme }, water: false, shallow: false };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    if (biome === 'swamp') {
      if (canPlaceBigTree && cluster > 0.50 && rMain < 0.42) {
        const kind = rSub < 0.48 ? 'tree_willow' : rSub < 0.78 ? 'tree_palm' : 'tree_fern_giant';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (foliagePatch > 0.68 && rMain > 0.90 && rMain <= 0.950) {
        const swLow = rSub < 0.65 ? 'reeds' : rSub < 0.92 ? 'fern_ground' : 'mushrooms';
        return { ground, biome, solid: false, prop: { kind: swLow, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.978) return { ground, biome, solid: true, prop: { kind: 'stump', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.958 && rMain <= 0.978) return { ground, biome, solid: true, prop: { kind: 'fallen_log', tx, ty, v, theme }, water: false, shallow: false };
      if (canPlaceSparseRockOrLog && rMain > 0.940 && rMain <= 0.958 && !isPropBrokenAt(tx, ty)) return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false };
      if (foliagePatch > 0.66 && rMain < 0.14) {
        return { ground, biome, solid: false, prop: { kind: fernPatch > 0.55 ? 'fern_ground' : 'grass_tuft', tx, ty, v, theme }, water: false, shallow: false };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    if (biome === 'badlands') {
      // Fósseis de cânion raros e garantidamente afastados >= 9 tiles (macro-células 18×18 com margem interna 4)
      const fCell = 18;
      const fcx = Math.floor(tx / fCell);
      const fcy = Math.floor(ty / fCell);
      if (hashInt2(fcx, fcy, seed + 5413) < 0.44) {
        const fx = fcx * fCell + 4 + Math.floor(hashInt2(fcx, fcy, seed + 5431) * (fCell - 8));
        const fy = fcy * fCell + 4 + Math.floor(hashInt2(fcx, fcy, seed + 5443) * (fCell - 8));
        if (tx === fx && ty === fy) {
          let tooCloseFossil = false;
          for (let ncy = fcy - 1; ncy <= fcy + 1 && !tooCloseFossil; ncy++) {
            for (let ncx = fcx - 1; ncx <= fcx + 1; ncx++) {
              if (ncx === fcx && ncy === fcy) continue;
              if (hashInt2(ncx, ncy, seed + 5413) >= 0.44) continue;
              const nfx = ncx * fCell + 4 + Math.floor(hashInt2(ncx, ncy, seed + 5431) * (fCell - 8));
              const nfy = ncy * fCell + 4 + Math.floor(hashInt2(ncx, ncy, seed + 5443) * (fCell - 8));
              if (Math.hypot(nfx - fx, nfy - fy) < 8.5) {
                tooCloseFossil = true;
                break;
              }
            }
          }
          if (!tooCloseFossil) {
            const fKind = hashInt2(fcx, fcy, seed + 5471) < 0.42 ? 'canion_fossil_cranio' : 'canion_fossil_costelas';
            return { ground, biome, solid: true, prop: { kind: fKind, tx, ty, v: 0, theme }, water: false, shallow: false };
          }
        }
      }
      if (canPlaceBigTree && rMain < 0.088) {
        const bTree = rSub < 0.5 ? 'canion_arvore_1' : 'canion_arvore_2';
        return { ground, biome, solid: true, prop: { kind: bTree, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.948 && !isPropBrokenAt(tx, ty)) {
        return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme: 'canyon' }, water: false, shallow: false };
      }
      if (foliagePatch > 0.50 && rMain < 0.34) {
        const bLow = rSub < 0.55 ? 'canion_mato_1' : 'canion_mato_2';
        return { ground, biome, solid: false, prop: { kind: bLow, tx, ty, v, theme }, water: false, shallow: false };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    if (biome === 'mystic') {
      // Árvores místicas em macro-células 4×4 (mínimo 3 tiles centro-a-centro = 2–4 tiles livres, quebrando paredões e grade)
      const tCell = 4;
      const tcx = Math.floor(tx / tCell);
      const tcy = Math.floor(ty / tCell);
      const tOx = 1 + Math.floor(hashInt2(tcx, tcy, seed + 5623) * 2);
      const tOy = 1 + Math.floor(hashInt2(tcx, tcy, seed + 5641) * 2);
      if (tx === tcx * tCell + tOx && ty === tcy * tCell + tOy && cluster > 0.36 && hashInt2(tcx, tcy, seed + 5659) < 0.62) {
        // Hash independente por árvore com anti-agrupamento frente às células Oeste/Norte para misturar 1 e 2
        const pickCellVar = (cxV, cyV) => hashInt2(cxV * 13 + 7, cyV * 29 + 11, seed + 5683) < 0.5 ? 0 : 1;
        let vPick = pickCellVar(tcx, tcy);
        const wVar = pickCellVar(tcx - 1, tcy);
        const nVar = pickCellVar(tcx, tcy - 1);
        if (vPick === wVar && vPick === nVar && hashInt2(tcx, tcy, seed + 5701) < 0.72) {
          vPick = 1 - vPick;
        } else if ((vPick === wVar || vPick === nVar) && hashInt2(tcx, tcy, seed + 5717) < 0.45) {
          vPick = 1 - vPick;
        }
        const mTree = vPick === 0 ? 'mistico_arvore_1' : 'mistico_arvore_2';
        return { ground, biome, solid: true, prop: { kind: mTree, tx, ty, v, theme }, water: false, shallow: false };
      }
      // Tronco, cristal e ametista intercalados nas clareiras mais abertas (macro-células 5×5 independentes)
      const pCell = 5;
      const pcx = Math.floor(tx / pCell);
      const pcy = Math.floor(ty / pCell);
      if (hashInt2(pcx, pcy, seed + 5741) < 0.34) {
        const pxM = pcx * pCell + 1 + Math.floor(hashInt2(pcx, pcy, seed + 5749) * 3);
        const pyM = pcy * pCell + 1 + Math.floor(hashInt2(pcx, pcy, seed + 5779) * 3);
        if (tx === pxM && ty === pyM) {
          const mRoll = hashInt2(pcx, pcy, seed + 5791);
          const mClearKind = mRoll < 0.34 ? 'mistico_tronco' : mRoll < 0.67 ? 'mistico_cristal' : 'mistico_ametista';
          return { ground, biome, solid: true, prop: { kind: mClearKind, tx, ty, v: 0, theme }, water: false, shallow: false };
        }
      }
      if (rMain >= 0.46 && rMain < 0.515) {
        return { ground, biome, solid: false, prop: { kind: 'mistico_cogumelos', tx, ty, v: 0, theme }, water: false, shallow: false };
      }
      const mmx = Math.floor(tx / 2);
      const mmy = Math.floor(ty / 2);
      const mmPick = Math.floor(hashInt2(mmx, mmy, seed + 5521) * 4);
      const pickTx = mmx * 2 + (mmPick & 1);
      const pickTy = mmy * 2 + ((mmPick >> 1) & 1);
      if (tx === pickTx && ty === pickTy && foliagePatch > 0.53 && hashInt2(mmx, mmy, seed + 5531) < 0.38) {
        const mLow = rSub < 0.52 ? 'mistico_mato_1' : 'mistico_mato_2';
        return { ground, biome, solid: false, prop: { kind: mLow, tx, ty, v, theme }, water: false, shallow: false };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    if (biome === 'mangue') {
      // Árvores de mangue em macro-células 4×4 (mínimo 2–3 tiles livres entre raízes, offset orgânico e alternância uniforme 1↔2)
      const tCell = 4;
      const tcx = Math.floor(tx / tCell);
      const tcy = Math.floor(ty / tCell);
      const tOx = 1 + Math.floor(hashInt2(tcx, tcy, seed + 6511) * 2);
      const tOy = 1 + Math.floor(hashInt2(tcx, tcy, seed + 6521) * 2);
      if (tx === tcx * tCell + tOx && ty === tcy * tCell + tOy && cluster > 0.34 && hashInt2(tcx, tcy, seed + 6529) < 0.64) {
        const pickCellVar = (cxV, cyV) => hashInt2(cxV * 17 + 5, cyV * 31 + 13, seed + 6551) < 0.5 ? 0 : 1;
        let vPick = pickCellVar(tcx, tcy);
        const wVar = pickCellVar(tcx - 1, tcy);
        const nVar = pickCellVar(tcx, tcy - 1);
        if (vPick === wVar && vPick === nVar && hashInt2(tcx, tcy, seed + 6563) < 0.72) vPick = 1 - vPick;
        else if ((vPick === wVar || vPick === nVar) && hashInt2(tcx, tcy, seed + 6571) < 0.45) vPick = 1 - vPick;
        const mTree = vPick === 0 ? 'mangue_arvore_1' : 'mangue_arvore_2';
        return { ground, biome, solid: true, prop: { kind: mTree, tx, ty, v, theme: 'mangue' }, water: false, shallow: false };
      }
      // Raízes aéreas e troncos caídos nas clareiras (macro-células 5×5 independentes)
      const pCell = 5;
      const pcx = Math.floor(tx / pCell);
      const pcy = Math.floor(ty / pCell);
      if (hashInt2(pcx, pcy, seed + 6599) < 0.36) {
        const pxM = pcx * pCell + 1 + Math.floor(hashInt2(pcx, pcy, seed + 6607) * 3);
        const pyM = pcy * pCell + 1 + Math.floor(hashInt2(pcx, pcy, seed + 6619) * 3);
        if (tx === pxM && ty === pyM) {
          const mKind = hashInt2(pcx, pcy, seed + 6637) < 0.54 ? 'mangue_raizes' : 'mangue_tronco';
          return { ground, biome, solid: true, prop: { kind: mKind, tx, ty, v: 0, theme: 'mangue' }, water: false, shallow: false };
        }
      }
      // Vegetação rasteira esparsa sem colisão (células 2×2 com offset orgânico)
      const mmx = Math.floor(tx / 2);
      const mmy = Math.floor(ty / 2);
      const mmPick = Math.floor(hashInt2(mmx, mmy, seed + 6653) * 4);
      if (tx === mmx * 2 + (mmPick & 1) && ty === mmy * 2 + ((mmPick >> 1) & 1) && foliagePatch > 0.50 && hashInt2(mmx, mmy, seed + 6661) < 0.36) {
        const mLow = rSub < 0.54 ? 'mangue_mato_1' : 'mangue_mato_2';
        return { ground, biome, solid: false, prop: { kind: mLow, tx, ty, v, theme: 'mangue' }, water: false, shallow: false };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    if (biome === 'canyon') {
      if (canPlaceBigTree && rMain < 0.088) {
        const kind = rSub < 0.58 ? 'tree_dead' : 'tree_palm';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v: kind === 'tree_dead' ? deadVar : v, theme }, water: false, shallow: false };
      }
      if (rMain >= 0.088 && rMain < 0.130) {
        const cLow = rSub < 0.72 ? 'succulent' : 'flower_bush';
        return { ground, biome, solid: false, prop: { kind: cLow, tx, ty, v, theme }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.928 && rMain <= 0.944) {
        return { ground, biome, solid: true, prop: { kind: rSub < 0.55 ? 'fallen_log' : 'stump', tx, ty, v, theme }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.944 && rMain <= 0.974 && !isPropBrokenAt(tx, ty)) {
        return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.906 && rMain <= 0.928) {
        return { ground, biome, solid: true, prop: { kind: 'small_rock', tx, ty, v, theme }, water: false, shallow: false };
      }
      if (dist >= 32 && !isPropBrokenAt(tx, ty)) {
        const arCell = 30;
        const arcx = Math.floor(tx / arCell);
        const arcy = Math.floor(ty / arCell);
        if (hashInt2(arcx, arcy, seed + 1789) < 0.12) {
          const arx = arcx * arCell + 5 + Math.floor(hashInt2(arcx, arcy, seed + 1801) * (arCell - 10));
          const ary = arcy * arCell + 5 + Math.floor(hashInt2(arcx, arcy, seed + 1811) * (arCell - 10));
          if (tx === arx && ty === ary) {
            return { ground, biome, solid: true, prop: { kind: 'amber_rock', tx, ty, v, theme }, water: false, shallow: false };
          }
        }
      }
      if (foliagePatch > 0.56 && rMain < 0.34) return { ground, biome, solid: false, prop: { kind: 'grass_tuft', tx, ty, v, theme }, water: false, shallow: false };
      return { ground, biome, solid: false, prop: null, water: false, shallow: false };
    }

    // volcano: solo basáltico caminhável amplo com árvores secas, folhagem escurecida, troncos queimados e rochas de basalto
    if (canPlaceBigTree && rMain < 0.072) {
      const vTree = rSub < 0.78 ? 'tree_dead' : 'tree_fern';
      return { ground, biome, solid: true, prop: { kind: vTree, tx, ty, v: vTree === 'tree_dead' ? deadVar : v, theme }, water: false, shallow: false };
    }
    if (rMain >= 0.072 && rMain < 0.104) {
      return { ground, biome, solid: false, prop: { kind: rSub < 0.74 ? 'succulent' : 'fern_ground', tx, ty, v, theme }, water: false, shallow: false };
    }
    if (canPlaceSparseRockOrLog && rMain > 0.934 && rMain <= 0.950) {
      return { ground, biome, solid: true, prop: { kind: rSub < 0.5 ? 'fallen_log' : 'stump', tx, ty, v, theme }, water: false, shallow: false };
    }
    if (canPlaceSparseRockOrLog && rMain > 0.950 && !isPropBrokenAt(tx, ty)) {
      return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false };
    }
    if (canPlaceSparseRockOrLog && rMain > 0.904 && rMain <= 0.934) {
      return { ground, biome, solid: true, prop: { kind: 'small_rock', tx, ty, v, theme }, water: false, shallow: false };
    }
    if (foliagePatch > 0.58 && rMain < 0.28) return { ground, biome, solid: false, prop: { kind: 'grass_tuft', tx, ty, v, theme }, water: false, shallow: false };
    return { ground, biome, solid: false, prop: null, water: false, shallow: false };
  }

  // Comportamento ecológico da fauna no overworld
  const HERBIVORE_HERD = new Set(['triceratops', 'estegossauro', 'parassaurolofo', 'iguanodonte', 'paquicefalossauro', 'braquiossauro']);
  const PACK_CARNIVORES = new Set(['compsognato', 'velociraptor', 'dilofossauro']);
  const packDashSchedules = new Map();
  const TREE_REGROW_SEC = 180;
  const FORAGE_REGROW_SEC = 120;
  let regrowCheckAcc = 0;
  const PREDATOR_TERRITORIAL = new Set(['velociraptor', 'trex', 'carnotauro', 'espinossauro', 'dilofossauro', 'alossauro', 'giganotossauro']);
  const NOCTURNAL_PREDATORS = {
    near: [4, 36],   // Velociraptor Filhote, Dilofossauro Filhote
    mid:  [5, 37],   // Velociraptor Jovem, Dilofossauro Adulto
    far:  [6, 37]    // Velociraptor Alfa, Dilofossauro Adulto
  };

  // Ciclo dinâmico de Dia e Noite: 5 minutos de dia (300s) + 5 minutos de noite (300s) = 10 minutos (600s) por ciclo completo
  const DAY_CYCLE_DURATION = 600;
  const DAY_PHASE_START_OFFSET = 0.06; // Inicia no começo da manhã com amplo período diurno pela frente
  let dayTimeOffset = 0;
  let lastHudTimePhase = '';
  let lanternManualOffCycle = null;
  let lanternAutoTriggeredCycle = null;

  function getCurrentNightCycleIndex() {
    return Math.floor(((animTick + dayTimeOffset) / DAY_CYCLE_DURATION) + DAY_PHASE_START_OFFSET);
  }

  function getTimeOfDayInfo() {
    const raw = ((animTick + dayTimeOffset) / DAY_CYCLE_DURATION + DAY_PHASE_START_OFFSET) % 1;
    const t = raw < 0 ? raw + 1 : raw;

    // Metade diurna: t ∈ [0.00, 0.50) = 300 segundos (264s de Dia pleno + 36s de transição suave de Entardecer)
    if (t < 0.44) {
      return {
        t,
        phase: 'day',
        label: '☀ Dia',
        cls: 'phase-day',
        duskAlpha: 0,
        nightAlpha: 0,
        dawnAlpha: 0,
        shadowStretchX: 0,
        shadowScaleX: 1.0
      };
    }
    if (t < 0.50) {
      const u = (t - 0.44) / 0.06; // 0..1 ao longo dos 36s finais do dia
      const k = Math.sin(u * Math.PI);
      const lateDusk = Math.max(0, (u - 0.25) / 0.75);
      return {
        t,
        phase: 'dusk',
        label: '🌇 Entardecer',
        cls: 'phase-dusk',
        duskAlpha: k * 0.24,
        nightAlpha: lateDusk * 0.36,
        dawnAlpha: 0,
        shadowStretchX: Math.round(k * 12),
        shadowScaleX: 1 + k * 0.45
      };
    }
    // Metade noturna: t ∈ [0.50, 1.00) = 300 segundos (264s de Noite profunda até 74% + 36s de transição suave de Amanhecer)
    if (t < 0.94) {
      const u = (t - 0.50) / 0.44;
      const env = u < 0.12 ? (u / 0.12) : u > 0.88 ? ((1 - u) / 0.12) : 1;
      return {
        t,
        phase: 'night',
        label: '🌙 Noite',
        cls: 'phase-night',
        duskAlpha: 0,
        nightAlpha: 0.36 + env * 0.38,
        dawnAlpha: 0,
        shadowStretchX: 3,
        shadowScaleX: 1.08
      };
    }
    const uDawn = (t - 0.94) / 0.06; // 0..1 ao longo dos 36s finais da noite rumo ao amanhecer
    const k = Math.sin(uDawn * Math.PI);
    const earlyDawn = Math.max(0, 1 - uDawn * 1.15);
    return {
      t,
      phase: 'dawn',
      label: '🌅 Amanhecer',
      cls: 'phase-dawn',
      duskAlpha: 0,
      nightAlpha: earlyDawn * 0.36,
      dawnAlpha: k * 0.16,
      shadowStretchX: Math.round(-k * 9),
      shadowScaleX: 1 + k * 0.32
    };
  }

  const BREAKABLE_RESOURCE_PROPS = new Set([
    'boulder', 'amber_rock', 'amber_node', 'amber_nugget', 'dig_spot', 'amber_crater'
  ]);

  function isPropBrokenAt(tx, ty) {
    const key = `${tx},${ty}`;
    return Boolean(Array.isArray(state.brokenProps) && state.brokenProps.includes(key));
  }

  function markPropBrokenAt(tx, ty) {
    const key = `${tx},${ty}`;
    if (!Array.isArray(state.brokenProps)) state.brokenProps = [];
    if (!state.brokenProps.includes(key)) state.brokenProps.push(key);
  }

  // Remove imediatamente um fóssil, pedra ou veio de âmbar do mapa (sprite, colisão, interação, brilho e marcador) e persiste no estado do mundo
  function removeBreakablePropAt(tx, ty, opts = {}) {
    const key = `${tx},${ty}`;
    if (typeof mineProgressMap !== 'undefined') mineProgressMap.delete(key);
    markPropBrokenAt(tx, ty);
    if (opts.amber) {
      if (!Array.isArray(state.minedAmber)) state.minedAmber = [];
      if (!state.minedAmber.includes(key)) state.minedAmber.push(key);
      removePoiMarker('amber', tx, ty);
      progressCampBoardTask('mine_amber');
    }
    if (opts.dig) {
      if (!Array.isArray(state.dugSpots)) state.dugSpots = [];
      if (!state.dugSpots.includes(key)) state.dugSpots.push(key);
    }
    if (opts.poiType) {
      if (!Array.isArray(state.lootedPois)) state.lootedPois = [];
      const poiKey = `${opts.poiType}:${tx},${ty}`;
      if (!state.lootedPois.includes(poiKey)) state.lootedPois.push(poiKey);
      const markerType = POI_META[opts.poiType] ? POI_META[opts.poiType].markerType : null;
      if (markerType) removePoiMarker(markerType, tx, ty);
    }
    const { cx, cy } = worldToChunk(tx, ty);
    const ch = chunkCache.get(chunkKey(cx, cy));
    if (ch) {
      const lx = tx - cx * CHUNK_SIZE;
      const ly = ty - cy * CHUNK_SIZE;
      const cell = ch.cells[ly] && ch.cells[ly][lx];
      if (cell) {
        cell.prop = null;
        cell.amberKey = null;
        cell.digKey = null;
        cell.poiKind = null;
        cell.poiKey = null;
        cell.solid = isCellSolidByRule(cell);
        ch.solid[ly][lx] = cell.solid;
      }
      ch.props = ch.props.filter((p) => !(p.tx === tx && p.ty === ty));
    }
  }

  function removeDigSpotAt(tx, ty) {
    removeBreakablePropAt(tx, ty, { dig: true });
  }

  function removeForageSpotAt(tx, ty) {
    const key = `${tx},${ty}`;
    if (!Array.isArray(state.foragedSpots)) state.foragedSpots = [];
    if (!state.foragedSpots.includes(key)) state.foragedSpots.push(key);
    if (!state.foragedTimers || typeof state.foragedTimers !== 'object') state.foragedTimers = {};
    state.foragedTimers[key] = state.worldPlaySec || 0;
    const { cx, cy } = worldToChunk(tx, ty);
    const ch = chunkCache.get(chunkKey(cx, cy));
    if (ch) {
      const lx = tx - cx * CHUNK_SIZE;
      const ly = ty - cy * CHUNK_SIZE;
      ch.cells[ly][lx].prop = null;
      ch.cells[ly][lx].forageKey = null;
      ch.cells[ly][lx].forageKind = null;
      ch.props = ch.props.filter((p) => !((p.kind === 'berry_bush' || p.kind === 'fish_spot') && p.tx === tx && p.ty === ty));
    }
  }

  /* ---- Clima Dinâmico Sazonal por Bioma (Zero-Alocação em Offscreen Canvas) ---- */
  /* ---- Clima Dinâmico Sazonal por Bioma (módulo ./js/weather.js) ---- */
  const weatherSystem = createWeatherSystem({
    getCtx: () => ctx,
    getViewSize: () => ({ viewW, viewH }),
    getAnimTick: () => animTick,
    getDayTimeOffset: () => dayTimeOffset,
    getWorldSeed: () => getWorldSeed(),
    getState: () => state,
    getMode: () => mode,
    getWorldTileData: (tx, ty) => getWorldTileData(tx, ty),
    makeOffscreen,
    mulberry32,
    Sound,
    progressMission: (id, delta, key) => progressMission(id, delta, key)
  });
  const {
    weatherState, getWeatherStealthFactor, getWeatherEnergyDrainMult,
    applyWeatherImmediate, pickBiomeWeather, measureNearWater,
    updateHudWeatherIndicator, updateWeather, drawWeatherOverlay,
    invalidateViewportCache: invalidateWeatherViewportCache
  } = weatherSystem;

  /* ---- Minimapa, Mapa Expandido (M) e Marcadores (módulo ./js/minimap.js) ---- */
  const minimapSystem = createMinimapSystem({
    getState: () => state,
    getMode: () => mode,
    getAnimTick: () => animTick,
    getWorldSeed: () => getWorldSeed(),
    sampleWorldTile: (tx, ty) => sampleWorldTile(tx, ty),
    getActiveWildDinos: () => getActiveWildDinos(),
    getCampDinos: () => Array.from(campDinoMap.values()),
    SPECIES_MAP,
    makeOffscreen,
    Sound
  });
  const {
    miniChunkCache, recordExploredChunk, registerPoiMarker, removePoiMarker,
    getMiniChunkCanvas, drawMapOnCanvas, updateMinimapVisibility,
    syncMinimapCanvasSize, renderMinimap, openMapModal
  } = minimapSystem;

  /* WILD_POOLS importado de ./js/data.js */

  function worldToChunk(tx, ty) {
    return {
      cx: Math.floor(tx / CHUNK_SIZE),
      cy: Math.floor(ty / CHUNK_SIZE)
    };
  }

  function chunkKey(cx, cy) {
    return `${cx},${cy}`;
  }

  const chunkCache = new Map();
  let encounterCooldown = 0;

  // Regra canônica de colisão baseada diretamente no sprite desenhado (não depende de flags salvas/antigas!):
  // - Qualquer palmeira/árvore/cicadácea com tronco vertical: SEMPRE sólida na base do tronco
  // - Qualquer arbusto pontiagudo rasteiro (succulent/agave/yucca), flor, tufo, junco ou toco: SEMPRE atravessável
  const SOLID_TRUNK_PROPS = new Set([
    'tree_palm', 'tree_leaf', 'tree_broad', 'tree_oak', 'tree_birch', 'tree_pine',
    'tree_willow', 'tree_giant', 'tree_fern_giant', 'tree_fern', 'tree_dead',
    'canion_arvore_1', 'canion_arvore_2', 'mistico_arvore_1', 'mistico_arvore_2',
    'mangue_arvore_1', 'mangue_arvore_2'
  ]);
  const SLEEP_BLOCKING_BUSHES = new Set(['berry_bush', 'flower_bush', 'reeds']);
  const SOLID_OBJECT_PROPS = new Set([
    'boulder', 'amber_rock', 'amber_node', 'fallen_log', 'stump', 'nest', 'struct', 'river_rock', 'small_rock',
    'mountain', 'mountain_blocker', 'canion_montanha', 'canion_montanha_blocker', 'canion_arco', 'canion_arco_blocker',
    'canion_fossil_cranio', 'canion_fossil_costelas',
    'mistico_cristal', 'mistico_ametista', 'mistico_tronco',
    'mangue_raizes', 'mangue_tronco',
    'village_prop', 'village_blocker',
    'meteor_crater', 'amber_crater',
    'camp_cabin', 'camp_clinic', 'camp_lab', 'camp_shop',
    'camp_tent', 'tenda_grande', 'camp_tent_small', 'camp_blocker',
    'camp_table', 'camp_crates', 'camp_rack', 'camp_bench',
    'prop_crate_single', 'prop_crate_stack', 'prop_barrel_single', 'prop_barrel_pair', 'prop_mixed_stack',
    'camp_fire_lit', 'camp_fire_out', 'camp_cauldron', 'camp_firewood', 'camp_log', 'camp_stump',
    'camp_barrels', 'camp_sign', 'camp_bedroll', 'camp_lamp', 'poste_lanterna',
    'camp_incubator', 'camp_feeder', 'camp_board',
    'totem_pillar', 'totem_pedestal'
  ]);
  const WALKABLE_LOW_FLORA = new Set([
    'succulent', 'flower_bush', 'berry_bush', 'grass_tuft', 'fern_ground', 'reeds', 'mushrooms', 'footprints', 'dig_spot', 'fish_spot',
    'amber_nugget', 'hot_spring',
    'canion_mato_1', 'canion_mato_2',
    'mistico_mato_1', 'mistico_mato_2', 'mistico_cogumelos',
    'mangue_mato_1', 'mangue_mato_2', 'mangue_nenufar'
  ]);
  const BIOME_PROP_KINDS = new Set([
    'canion_montanha', 'canion_arco', 'canion_fossil_cranio', 'canion_fossil_costelas',
    'canion_mato_1', 'canion_mato_2', 'canion_arvore_1', 'canion_arvore_2',
    'mistico_cogumelos', 'mistico_cristal', 'mistico_ametista', 'mistico_tronco',
    'mistico_mato_1', 'mistico_mato_2', 'mistico_arvore_1', 'mistico_arvore_2',
    'mangue_arvore_1', 'mangue_arvore_2', 'mangue_raizes', 'mangue_tronco',
    'mangue_mato_1', 'mangue_mato_2', 'mangue_nenufar'
  ]);
  const MYSTIC_GLOW_PROPS = {
    mistico_cogumelos: { r: 22, dayA: 0.22, nightA: 0.40, cutR: 28, yOff: 23, tone: 'cyan' },
    mistico_cristal:   { r: 36, dayA: 0.26, nightA: 0.44, cutR: 44, yOff: 18, tone: 'cyan' },
    mistico_ametista:  { r: 36, dayA: 0.24, nightA: 0.42, cutR: 44, yOff: 18, tone: 'violet' },
    mistico_tronco:    { r: 40, dayA: 0.22, nightA: 0.40, cutR: 48, yOff: 16, tone: 'violet' },
    mistico_mato_2:    { r: 24, dayA: 0.18, nightA: 0.34, cutR: 30, yOff: 21, tone: 'violet' },
    mistico_arvore_1:  { r: 78, dayA: 0.22, nightA: 0.42, cutR: 88, yOff: -34, tone: 'violet' },
    mistico_arvore_2:  { r: 78, dayA: 0.22, nightA: 0.42, cutR: 88, yOff: -32, tone: 'violet' }
  };

  function isShallowWaterCell(cell) {
    if (!cell) return false;
    return cell.waterType === 'shallow_water' || Boolean(cell.shallow) || cell.ground === 30 || cell.ground === 36;
  }

  function isDeepWaterCell(cell) {
    if (!cell) return false;
    if (isShallowWaterCell(cell)) return false;
    return cell.waterType === 'deep_water' || cell.ground === 4 || cell.ground === 20 || Boolean(cell.water);
  }

  function isCellSolidByRule(cell) {
    if (!cell) return true;
    // Mapa plano e contínuo: Água Rasa é transitável; Água Profunda, lava e obstáculos sólidos bloqueiam!
    const terrainSolid = (
      isDeepWaterCell(cell) ||
      cell.ground === 14 ||
      Boolean(cell.lava)
    );
    if (cell.prop && cell.prop.kind) {
      const k = cell.prop.kind;
      if (SOLID_TRUNK_PROPS.has(k) || SOLID_OBJECT_PROPS.has(k)) return true;
      if (WALKABLE_LOW_FLORA.has(k)) return terrainSolid;
    }
    return terrainSolid;
  }

  const ANIMATED_GROUND_IDS = new Set();
  let sharedChunkImgData = null;
  let sharedChunkWarpedG = null;
  const dryWarpDX = new Float32Array(81);
  const dryWarpDY = new Float32Array(81);
  const groundSpritePixelMap = new WeakMap();
  let bakedChunkSurfaceSeed = null;
  const bakedChunkSurfaceCache = new Map();
  const MAX_BAKED_CHUNK_SURFACES = 36;

  function getGroundTilePixels(groundId, frame, vHash) {
    const spr = getGroundTile(groundId, frame, vHash);
    let arr = groundSpritePixelMap.get(spr);
    if (!arr) {
      arr = spr.getContext('2d').getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
      groundSpritePixelMap.set(spr, arr);
    }
    return arr;
  }

  function clearWorldChunks() {
    chunkCache.clear();
    miniChunkCache.clear();
    const curSeed = getWorldSeed();
    if (bakedChunkSurfaceSeed !== curSeed) {
      bakedChunkSurfaceSeed = curSeed;
      bakedChunkSurfaceCache.clear();
      mountainMacroSeed = null;
      mountainMacroCache.clear();
    }
    cachedVillageSeed = null;
    cachedVillages = [];
    cachedVillageTileMap = new Map();
    villageNpcStateMap.clear();
    villageDinoStateMap.clear();
  }

  function isTileSolidWorld(tx, ty) {
    if (state.activeCampfire && state.activeCampfire.x === tx && state.activeCampfire.y === ty) {
      return true;
    }
    const mc = state.worldEvents && state.worldEvents.meteorCrater;
    if (mc && !mc.collected && mc.x === tx && mc.y === ty) {
      return true;
    }
    const cell = getWorldTileData(tx, ty);
    return isCellSolidByRule(cell);
  }

  function getWorldTileData(tx, ty) {
    const { cx, cy } = worldToChunk(tx, ty);
    const ch = chunkCache.get(chunkKey(cx, cy));
    if (ch) {
      const lx = tx - cx * CHUNK_SIZE;
      const ly = ty - cy * CHUNK_SIZE;
      return ch.cells[ly][lx];
    }
    return sampleWorldTile(tx, ty);
  }

  function removeAmberNodeAt(tx, ty) {
    removeBreakablePropAt(tx, ty, { amber: true });
  }

  // Pré-renderiza o terreno, transições orgânicas de borda, margens úmidas e decoração do solo diretamente em ImageData 512×512
  // (elimina dezenas de milhares de chamadas save/restore/drawImage 1×1px na GPU e mantém exatamente a mesma matemática visual!)
  function bakeChunkCanvas(chunk, frame) {
    const pxW = CHUNK_SIZE * TILE_SIZE;
    const cv = makeOffscreen(pxW, pxW);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    if (!sharedChunkImgData) {
      sharedChunkImgData = new ImageData(pxW, pxW);
    }
    if (!sharedChunkWarpedG || sharedChunkWarpedG.length !== pxW * pxW) {
      sharedChunkWarpedG = new Uint8Array(pxW * pxW);
    }
    const dst = sharedChunkImgData.data;
    const shoreEffD = new Float32Array(1024);
    const fillWarpedTile = (px0, py0, val) => {
      for (let r = 0; r < 32; r++) {
        const off = ((py0 + r) << 9) + px0;
        sharedChunkWarpedG.fill(val, off, off + 32);
      }
    };
    const postVectorJobs = [];
    const ox = chunk.cx * CHUNK_SIZE;
    const oy = chunk.cy * CHUNK_SIZE;

    const blitTile32 = (srcArr, px, py) => {
      for (let r = 0; r < 32; r++) {
        const sOff = r << 7;
        const dOff = (((py + r) << 9) + px) << 2;
        dst.set(srcArr.subarray(sOff, sOff + 128), dOff);
      }
    };

    const blendTilePixel = (srcArr, lx2, ly2, dx, dy, alpha) => {
      if (alpha <= 0.002 || dx < 0 || dx >= pxW || dy < 0 || dy >= pxW) return;
      const si = ((ly2 << 5) + lx2) << 2;
      const di = ((dy << 9) + dx) << 2;
      if (alpha >= 0.999) {
        dst[di] = srcArr[si];
        dst[di + 1] = srcArr[si + 1];
        dst[di + 2] = srcArr[si + 2];
        dst[di + 3] = 255;
        return;
      }
      const a = (alpha * 256 + 0.5) | 0;
      dst[di] += ((srcArr[si] - dst[di]) * a) >> 8;
      dst[di + 1] += ((srcArr[si + 1] - dst[di + 1]) * a) >> 8;
      dst[di + 2] += ((srcArr[si + 2] - dst[di + 2]) * a) >> 8;
      dst[di + 3] = 255;
    };

    const blendRectColor = (dx, dy, rw, rh, rC, gC, bC, alpha) => {
      if (alpha <= 0.002) return;
      const x0 = dx < 0 ? 0 : dx;
      const y0 = dy < 0 ? 0 : dy;
      const x1 = dx + rw > pxW ? pxW : dx + rw;
      const y1 = dy + rh > pxW ? pxW : dy + rh;
      if (x1 <= x0 || y1 <= y0) return;
      if (alpha >= 0.999) {
        for (let yy = y0; yy < y1; yy++) {
          let di = ((yy << 9) + x0) << 2;
          for (let xx = x0; xx < x1; xx++, di += 4) {
            dst[di] = rC;
            dst[di + 1] = gC;
            dst[di + 2] = bC;
            dst[di + 3] = 255;
          }
        }
        return;
      }
      const a = (alpha * 256 + 0.5) | 0;
      for (let yy = y0; yy < y1; yy++) {
        let di = ((yy << 9) + x0) << 2;
        for (let xx = x0; xx < x1; xx++, di += 4) {
          dst[di] += ((rC - dst[di]) * a) >> 8;
          dst[di + 1] += ((gC - dst[di + 1]) * a) >> 8;
          dst[di + 2] += ((bC - dst[di + 2]) * a) >> 8;
          dst[di + 3] = 255;
        }
      }
    };

    const neighborGround = (lx, ly) => {
      if (lx >= 0 && lx < CHUNK_SIZE && ly >= 0 && ly < CHUNK_SIZE) return chunk.cells[ly][lx];
      return sampleWorldTile(ox + lx, oy + ly);
    };

    const worldSeed = getWorldSeed();
    const tileVariantAt = (wx, wy) => Math.floor(hashInt2(wx, wy, worldSeed + 1907) * 16) & 15;

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const cell = chunk.cells[ly][lx];
        const tx = ox + lx;
        const ty = oy + ly;
        const px = lx * TILE_SIZE;
        const py = ly * TILE_SIZE;
        const vHash = tileVariantAt(tx, ty);
        if (cell.ground === 14) {
          // Lava 100% procedural contínua 1×1px e estática em coordenadas de mundo (fluxo orgânico com domain warp e gradiente térmico suave)
          const warpSeedX = worldSeed + 6421;
          const warpSeedY = worldSeed + 6449;
          const flowSeed = worldSeed + 6473;
          const veinSeed = worldSeed + 6521;
          const wx0 = tx * 32;
          const wy0 = ty * 32;
          for (let ly2 = 0; ly2 < 32; ly2++) {
            const wy = wy0 + ly2 + 0.5;
            let di = (((py + ly2) << 9) + px) << 2;
            for (let lx2 = 0; lx2 < 32; lx2++, di += 4) {
              const wx = wx0 + lx2 + 0.5;
              const warpX = (fbm2D(wx * 0.030, wy * 0.030, warpSeedX, 2) - 0.5) * 18.0;
              const warpY = (fbm2D(wx * 0.030, wy * 0.030, warpSeedY, 2) - 0.5) * 18.0;
              const flowF = fbm2D((wx + warpX) * 0.046, (wy + warpY) * 0.046, flowSeed, 3);
              const veinF = fbm2D((wx - warpY * 0.45) * 0.092, (wy + warpX * 0.45) * 0.092, veinSeed, 2);
              const heat = Math.max(0, Math.min(1, (flowF * 0.72 + veinF * 0.28 - 0.18) / 0.64));
              let rL, gL, bL;
              if (heat < 0.22) {
                const t = heat / 0.22;
                rL = (64 + (148 - 64) * t) | 0;
                gL = (31 + (42 - 31) * t) | 0;
                bL = (30 + (22 - 30) * t) | 0;
              } else if (heat < 0.48) {
                const t = (heat - 0.22) / 0.26;
                rL = (148 + (222 - 148) * t) | 0;
                gL = (42 + (70 - 42) * t) | 0;
                bL = (22 + (24 - 22) * t) | 0;
              } else if (heat < 0.76) {
                const t = (heat - 0.48) / 0.28;
                rL = (222 + (250 - 222) * t) | 0;
                gL = (70 + (146 - 70) * t) | 0;
                bL = (24 + (38 - 24) * t) | 0;
              } else {
                const t = (heat - 0.76) / 0.24;
                rL = (250 + (255 - 250) * t) | 0;
                gL = (146 + (226 - 146) * t) | 0;
                bL = (38 + (98 - 38) * t) | 0;
              }
              dst[di] = rL;
              dst[di + 1] = gL;
              dst[di + 2] = bL;
              dst[di + 3] = 255;
            }
          }
        } else {
          blitTile32(getGroundTilePixels(cell.ground, frame, vHash), px, py);
        }

        // Cache local de pixels dos vizinhos dentro deste tile (zero lookups repetidos em loops 32×32)
        const nbPixCache = new Map();
        const getNbPixels = (nb, dxOff, dyOff) => {
          const refG = (nb && !nb.water && nb.ground !== 14)
            ? nb.ground
            : (cell.biome === 'volcano' ? 13 : cell.biome === 'snow' ? 33 : cell.biome === 'canyon' ? 11 : cell.biome === 'badlands' ? 37 : cell.biome === 'mystic' ? 38 : cell.biome === 'mangue' ? 39 : cell.biome === 'swamp' ? 19 : cell.biome === 'forest' ? 24 : 0);
          const nv = tileVariantAt(tx + dxOff, ty + dyOff);
          const ck = (refG << 4) | nv;
          let arr = nbPixCache.get(ck);
          if (!arr) {
            arr = getGroundTilePixels(refG, frame, nv);
            nbPixCache.set(ck, arr);
          }
          return arr;
        };

        const paintNbGroundPx = (nb, dxOff, dyOff, locX, locY, alpha = 1) => {
          if (locX < 0 || locX >= 32 || locY < 0 || locY >= 32) return;
          blendTilePixel(getNbPixels(nb, dxOff, dyOff), locX, locY, px + locX, py + locY, alpha);
        };

        // 0. Luz solar neutra/fria + variação contínua macro seguindo o terreno pós-domain-warp (zero degrau 90° e zero vazamento verde!)
        const applyDrySunAndMacro = (cellG, useWarpedMask = false, clipToWarpedMask = false) => {
          if (cellG === 14 || cellG === 34) return;
          const paintMacroRect = (rx, ry, rw, rh, rC, gC, bC, alpha, targetG) => {
            if (!clipToWarpedMask) {
              blendRectColor(rx, ry, rw, rh, rC, gC, bC, alpha);
              return;
            }
            if (alpha <= 0.002) return;
            const a = (alpha * 256 + 0.5) | 0;
            const y1 = Math.min(pxW, ry + rh);
            const x1 = Math.min(pxW, rx + rw);
            for (let yy = Math.max(0, ry); yy < y1; yy++) {
              const rowOff = yy << 9;
              for (let xx = Math.max(0, rx); xx < x1; xx++) {
                const idx = rowOff + xx;
                if (sharedChunkWarpedG[idx] !== targetG) continue;
                const di = idx << 2;
                dst[di] += ((rC - dst[di]) * a) >> 8;
                dst[di + 1] += ((gC - dst[di + 1]) * a) >> 8;
                dst[di + 2] += ((bC - dst[di + 2]) * a) >> 8;
                dst[di + 3] = 255;
              }
            }
          };
          const seedSun = worldSeed + 311;
          const mSeed = worldSeed + 2143;
          const wetSeed = worldSeed + 2207;
          const mossSwampSeed = worldSeed + 2239;
          const snowSeed = worldSeed + 2311;
          const iceToneSeed = worldSeed + 2347;
          const sandSeed = worldSeed + 2399;
          const dirtSeed = worldSeed + 2473;
          const ashSeed = worldSeed + 2633;
          const scorchSeed = worldSeed + 2719;
          const strataSeed = worldSeed + 2819;
          const toneSeed = worldSeed + 2857;
          const dustSeed = worldSeed + 2887;
          const mossSeed = worldSeed + 2917;
          const vioSeed = worldSeed + 2953;

          for (let sy4 = 0; sy4 < 32; sy4 += 4) {
            for (let sx4 = 0; sx4 < 32; sx4 += 4) {
              let effG = cellG;
              let edgeAtten = 1.0;
              if (useWarpedMask) {
                let gc = sharedChunkWarpedG[((py + sy4 + 2) << 9) + px + sx4 + 2];
                if (clipToWarpedMask && (gc === 255 || gc === 14 || gc === 34)) {
                  gc = 255;
                  for (let yy = 0; yy < 4 && gc === 255; yy++) {
                    const rowOff = (py + sy4 + yy) << 9;
                    for (let xx = 0; xx < 4; xx++) {
                      const cand = sharedChunkWarpedG[rowOff + px + sx4 + xx];
                      if (cand !== 255 && cand !== 14 && cand !== 34) { gc = cand; break; }
                    }
                  }
                }
                if (gc === 255 || gc === 14 || gc === 34) continue;
                effG = gc;
                if (!clipToWarpedMask) {
                  let match = 0;
                  if (sharedChunkWarpedG[((py + sy4) << 9) + px + sx4] === effG) match++;
                  if (sharedChunkWarpedG[((py + sy4) << 9) + px + sx4 + 3] === effG) match++;
                  if (sharedChunkWarpedG[((py + sy4 + 3) << 9) + px + sx4] === effG) match++;
                  if (sharedChunkWarpedG[((py + sy4 + 3) << 9) + px + sx4 + 3] === effG) match++;
                  if (match < 4) edgeAtten = match === 3 ? 0.62 : match === 2 ? 0.38 : 0.20;
                }
              }
              const wx4 = tx + (sx4 + 2) / 32;
              const wy4 = ty + (sy4 + 2) / 32;
              const sunPatch = fbm2D(wx4 * 0.13, wy4 * 0.13, seedSun, 2);
              const sunMult = (effG === 33 ? 0.25 : 1.0) * edgeAtten;
              if (sunPatch > 0.60) {
                if (effG === 33) paintMacroRect(px + sx4, py + sy4, 4, 4, 204, 218, 232, Math.min(0.055, (sunPatch - 0.60) * 0.18) * sunMult, effG);
                else paintMacroRect(px + sx4, py + sy4, 4, 4, 255, 228, 136, Math.min(0.065, (sunPatch - 0.60) * 0.22) * sunMult, effG);
              } else if (sunPatch < 0.39) {
                if (effG === 33) paintMacroRect(px + sx4, py + sy4, 4, 4, 126, 154, 182, Math.min(0.075, (0.39 - sunPatch) * 0.24) * sunMult, effG);
                else if (effG === 29 || effG === 11 || effG === 37 || effG === 2) paintMacroRect(px + sx4, py + sy4, 4, 4, 124, 96, 62, Math.min(0.070, (0.39 - sunPatch) * 0.22) * sunMult, effG);
                else if (effG === 13 || effG === 26 || effG === 38) paintMacroRect(px + sx4, py + sy4, 4, 4, 22, 24, 34, Math.min(0.070, (0.39 - sunPatch) * 0.22) * sunMult, effG);
                else paintMacroRect(px + sx4, py + sy4, 4, 4, 18, 36, 20, Math.min(0.070, (0.39 - sunPatch) * 0.24) * sunMult, effG);
              }

              if (effG === 0 || effG === 24 || effG === 28) {
                const isDarkGrass = effG === 24;
                const hiR = isDarkGrass ? 108 : 176;
                const hiG = isDarkGrass ? 156 : 214;
                const hiB = isDarkGrass ? 82 : 94;
                const loR = isDarkGrass ? 34 : 44;
                const loG = isDarkGrass ? 62 : 70;
                const loB = isDarkGrass ? 28 : 26;
                const mN = fbm2D(wx4 * 0.24, wy4 * 0.24, mSeed, 2);
                if (mN > 0.56) paintMacroRect(px + sx4, py + sy4, 4, 4, hiR, hiG, hiB, Math.min(0.08, (mN - 0.56) * 0.28) * edgeAtten, effG);
                else if (mN < 0.44) paintMacroRect(px + sx4, py + sy4, 4, 4, loR, loG, loB, Math.min(0.075, (0.44 - mN) * 0.26) * edgeAtten, effG);
              } else if (effG === 19) {
                const wetN = fbm2D(wx4 * 0.19, wy4 * 0.19, wetSeed, 2);
                const mossN = fbm2D(wx4 * 0.15, wy4 * 0.15, mossSwampSeed, 2);
                if (wetN < 0.45) paintMacroRect(px + sx4, py + sy4, 4, 4, 24, 21, 15, Math.min(0.22, (0.45 - wetN) * 0.72) * edgeAtten, effG);
                else if (wetN > 0.59) paintMacroRect(px + sx4, py + sy4, 4, 4, 102, 92, 68, Math.min(0.09, (wetN - 0.59) * 0.30) * edgeAtten, effG);
                if (mossN > 0.58) paintMacroRect(px + sx4, py + sy4, 4, 4, 38, 56, 32, Math.min(0.18, (mossN - 0.58) * 0.58) * edgeAtten, effG);
              } else if (effG === 33) {
                // Neve branco-azulada/cinza-gelo mais suave (-10% a -15% brilho)
                const sN = fbm2D(wx4 * 0.16, wy4 * 0.16, snowSeed, 2);
                const tN = fbm2D(wx4 * 0.28, wy4 * 0.28, iceToneSeed, 1);
                if (sN < 0.47) paintMacroRect(px + sx4, py + sy4, 4, 4, 128, 156, 184, Math.min(0.22, (0.47 - sN) * 0.62) * edgeAtten, effG);
                else if (sN > 0.56) paintMacroRect(px + sx4, py + sy4, 4, 4, 202, 216, 228, Math.min(0.16, (sN - 0.56) * 0.44) * edgeAtten, effG);
                if (tN < 0.42) paintMacroRect(px + sx4, py + sy4, 4, 4, 146, 170, 192, Math.min(0.14, (0.42 - tN) * 0.42) * edgeAtten, effG);
              } else if (effG === 29 || effG === 11) {
                const isRed = effG === 11;
                const sN = fbm2D(wx4 * 0.17, wy4 * 0.17, sandSeed, 2);
                if (sN > 0.55) {
                  if (isRed) paintMacroRect(px + sx4, py + sy4, 4, 4, 218, 158, 102, Math.min(0.12, (sN - 0.55) * 0.36) * edgeAtten, effG);
                  else paintMacroRect(px + sx4, py + sy4, 4, 4, 246, 224, 168, Math.min(0.12, (sN - 0.55) * 0.38) * edgeAtten, effG);
                } else if (sN < 0.45) {
                  if (isRed) paintMacroRect(px + sx4, py + sy4, 4, 4, 134, 80, 44, Math.min(0.13, (0.45 - sN) * 0.38) * edgeAtten, effG);
                  else paintMacroRect(px + sx4, py + sy4, 4, 4, 188, 152, 92, Math.min(0.12, (0.45 - sN) * 0.36) * edgeAtten, effG);
                }
              } else if (effG === 2) {
                const dN = fbm2D(wx4 * 0.19, wy4 * 0.19, dirtSeed, 2);
                if (dN > 0.57) paintMacroRect(px + sx4, py + sy4, 4, 4, 186, 154, 112, Math.min(0.08, (dN - 0.57) * 0.28) * edgeAtten, effG);
                else if (dN < 0.43) paintMacroRect(px + sx4, py + sy4, 4, 4, 88, 66, 44, Math.min(0.09, (0.43 - dN) * 0.30) * edgeAtten, effG);
              } else if (effG === 13 || effG === 26) {
                const ashField = fbm2D(wx4 * 0.12, wy4 * 0.12, ashSeed, 2);
                const scorchField = fbm2D(wx4 * 0.22, wy4 * 0.22, scorchSeed, 2);
                if (ashField > 0.53) paintMacroRect(px + sx4, py + sy4, 4, 4, 104, 98, 110, Math.min(0.22, (ashField - 0.53) * 0.58) * edgeAtten, effG);
                else if (ashField < 0.45) paintMacroRect(px + sx4, py + sy4, 4, 4, 20, 17, 24, Math.min(0.22, (0.45 - ashField) * 0.56) * edgeAtten, effG);
                if (scorchField > 0.56) paintMacroRect(px + sx4, py + sy4, 4, 4, 82, 54, 42, Math.min(0.18, (scorchField - 0.56) * 0.50) * edgeAtten, effG);
              } else if (effG === 37) {
                // Cânion / Badlands: veios e faixas suaves estratificadas de arenito (terracota, ocre, marrom-claro e poeira)
                const warp = fbm2D(wx4 * 0.11, wy4 * 0.11, strataSeed, 2);
                const band = Math.sin((wy4 * 0.85 + warp * 2.6) * Math.PI);
                const tone = fbm2D(wx4 * 0.18, wy4 * 0.18, toneSeed, 2);
                const dust = fbm2D(wx4 * 0.23, wy4 * 0.23, dustSeed, 2);
                if (band > 0.24) paintMacroRect(px + sx4, py + sy4, 4, 4, 223, 152, 84, Math.min(0.24, (band - 0.24) * 0.34) * edgeAtten, effG);
                else if (band < -0.24) paintMacroRect(px + sx4, py + sy4, 4, 4, 142, 76, 44, Math.min(0.24, (-0.24 - band) * 0.34) * edgeAtten, effG);
                if (tone > 0.54) paintMacroRect(px + sx4, py + sy4, 4, 4, 206, 111, 66, Math.min(0.16, (tone - 0.54) * 0.44) * edgeAtten, effG);
                if (dust > 0.60) paintMacroRect(px + sx4, py + sy4, 4, 4, 230, 180, 122, Math.min(0.14, (dust - 0.60) * 0.42) * edgeAtten, effG);
              } else if (effG === 38) {
                // Bosque de Cristal: manchas orgânicas ricas de musgo verde-azulado, cinza-violáceo e azul-escuro
                const mF = fbm2D(wx4 * 0.16, wy4 * 0.16, mossSeed, 2);
                const vF = fbm2D(wx4 * 0.19, wy4 * 0.19, vioSeed, 2);
                if (mF > 0.52) paintMacroRect(px + sx4, py + sy4, 4, 4, 35, 91, 100, Math.min(0.32, (mF - 0.52) * 0.85) * edgeAtten, effG);
                else if (mF < 0.46) paintMacroRect(px + sx4, py + sy4, 4, 4, 25, 35, 59, Math.min(0.30, (0.46 - mF) * 0.80) * edgeAtten, effG);
                if (vF > 0.53) paintMacroRect(px + sx4, py + sy4, 4, 4, 85, 66, 117, Math.min(0.32, (vF - 0.53) * 0.86) * edgeAtten, effG);
              } else if (effG === 39) {
                // Manguezal: tons EXATOS da base de mangue_raizes.png (lama #282019/#352E22/#423225 e lodo oliva #23221C/#494726/#545324) + poças úmidas
                const wetM = fbm2D(wx4 * 0.18, wy4 * 0.18, wetSeed + 131, 2);
                const mossM = fbm2D(wx4 * 0.15, wy4 * 0.15, mossSwampSeed + 137, 2);
                const puddleM = fbm2D(wx4 * 0.22, wy4 * 0.22, toneSeed + 149, 2);
                if (wetM < 0.45) paintMacroRect(px + sx4, py + sy4, 4, 4, 40, 32, 25, Math.min(0.45, (0.45 - wetM) * 1.4) * edgeAtten, effG);
                else if (wetM > 0.56) paintMacroRect(px + sx4, py + sy4, 4, 4, 66, 50, 37, Math.min(0.36, (wetM - 0.56) * 1.1) * edgeAtten, effG);
                if (mossM > 0.55) paintMacroRect(px + sx4, py + sy4, 4, 4, 73, 71, 38, Math.min(0.38, (mossM - 0.55) * 1.15) * edgeAtten, effG);
                else if (mossM > 0.48 && mossM <= 0.55) paintMacroRect(px + sx4, py + sy4, 4, 4, 35, 34, 28, Math.min(0.24, (mossM - 0.48) * 1.1) * edgeAtten, effG);
                // Pequenas poças rasas escuras com leve brilho úmido
                if (puddleM > 0.67) paintMacroRect(px + sx4, py + sy4, 4, 4, 46, 54, 48, Math.min(0.34, (puddleM - 0.67) * 1.4) * edgeAtten, effG);
              }
            }
          }
        };

        // 1. Autotiling orgânico de 8 direções
        const nU = neighborGround(lx, ly - 1);
        const nD = neighborGround(lx, ly + 1);
        const nL = neighborGround(lx - 1, ly);
        const nR = neighborGround(lx + 1, ly);
        const nUL = neighborGround(lx - 1, ly - 1);
        const nUR = neighborGround(lx + 1, ly - 1);
        const nDL = neighborGround(lx - 1, ly + 1);
        const nDR = neighborGround(lx + 1, ly + 1);

        const isWaterOrBridge = (nb) => Boolean(nb && (nb.water || nb.ground === 34));

        if (cell.water || cell.ground === 34) {
          fillWarpedTile(px, py, 255);
          const isIce = cell.ground === 34;
          const isSwamp = !isIce && (cell.biome === 'swamp' || cell.biome === 'mangue');

          // 1a-gelo. Superfície contínua translúcida em sub-blocos 4×4 (trincas e brilhos contínuos aplicados no passe de mundo)
          if (isIce) {
            for (let sy4 = 0; sy4 < 32; sy4 += 4) {
              for (let sx4 = 0; sx4 < 32; sx4 += 4) {
                const wx4 = tx + (sx4 + 2) / 32;
                const wy4 = ty + (sy4 + 2) / 32;
                const iceDepth = fbm2D(wx4 * 0.16, wy4 * 0.16, worldSeed + 1601, 2);
                const iceFrost = fbm2D(wx4 * 0.24, wy4 * 0.24, worldSeed + 1627, 2);
                if (iceDepth < 0.44) {
                  blendRectColor(px + sx4, py + sy4, 4, 4, 38, 96, 128, Math.min(0.18, (0.44 - iceDepth) * 0.50));
                } else if (iceFrost > 0.58) {
                  blendRectColor(px + sx4, py + sy4, 4, 4, 232, 248, 255, Math.min(0.20, (iceFrost - 0.58) * 0.52));
                }
              }
            }
          }

          // 1b. Transição orgânica lisa entre Água do Pântano/Manguezal (verde) e Água do Rio (azul)
          if (!isIce) {
            const isSwampW = (nb) => Boolean(nb && nb.water && (nb.biome === 'swamp' || nb.biome === 'mangue'));
            const otherU = Boolean(nU && nU.water && isSwampW(nU) !== isSwamp);
            const otherD = Boolean(nD && nD.water && isSwampW(nD) !== isSwamp);
            const otherL = Boolean(nL && nL.water && isSwampW(nL) !== isSwamp);
            const otherR = Boolean(nR && nR.water && isSwampW(nR) !== isSwamp);
            const otherUL = Boolean(nUL && nUL.water && isSwampW(nUL) !== isSwamp);
            const otherUR = Boolean(nUR && nUR.water && isSwampW(nUR) !== isSwamp);
            const otherDL = Boolean(nDL && nDL.water && isSwampW(nDL) !== isSwamp);
            const otherDR = Boolean(nDR && nDR.water && isSwampW(nDR) !== isSwamp);
            if (otherU || otherD || otherL || otherR || otherUL || otherUR || otherDL || otherDR) {
              const otherG = isSwamp ? (cell.shallow ? 30 : 4) : (cell.shallow ? 36 : 20);
              const otherPix = getGroundTilePixels(otherG, 0, vHash);
              const wbSeed = worldSeed + 6197;
              const sminWB = (a, b, k = 12) => {
                const h = Math.max(k - Math.abs(a - b), 0) / k;
                return Math.min(a, b) - h * h * k * 0.25;
              };
              const W = 16.0;
              for (let ly2 = 0; ly2 < 32; ly2++) {
                for (let lx2 = 0; lx2 < 32; lx2++) {
                  const cx2 = lx2 + 0.5;
                  const cy2 = ly2 + 0.5;
                  let dMin = 99;
                  if (otherU) dMin = sminWB(dMin, cy2, 12);
                  if (otherD) dMin = sminWB(dMin, 32 - cy2, 12);
                  if (otherL) dMin = sminWB(dMin, cx2, 12);
                  if (otherR) dMin = sminWB(dMin, 32 - cx2, 12);
                  if (otherUL) dMin = sminWB(dMin, Math.hypot(cx2, cy2), 12);
                  if (otherUR) dMin = sminWB(dMin, Math.hypot(32 - cx2, cy2), 12);
                  if (otherDL) dMin = sminWB(dMin, Math.hypot(cx2, 32 - cy2), 12);
                  if (otherDR) dMin = sminWB(dMin, Math.hypot(32 - cx2, 32 - cy2), 12);
                  const R = 20;
                  if (otherU && otherL && cx2 < R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, R - cy2)));
                  if (otherU && otherR && cx2 > 32 - R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), R - cy2)));
                  if (otherD && otherL && cx2 < R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, cy2 - (32 - R))));
                  if (otherD && otherR && cx2 > 32 - R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), cy2 - (32 - R))));
                  if (dMin > W + 7) continue;
                  const wx = tx * 32 + cx2;
                  const wy = ty * 32 + cy2;
                  const nW = (fbm2D(wx * 0.06, wy * 0.06, wbSeed, 2) - 0.5) * 9.5
                           + (fbm2D(wx * 0.145, wy * 0.145, wbSeed + 53, 1) - 0.5) * 2.5;
                  const signedD = (isSwamp ? -dMin : dMin) + nW;
                  const u = Math.max(0, Math.min(1, 0.5 - signedD / (2 * W)));
                  const tSwamp = u * u * (3 - 2 * u);
                  const otherAlpha = isSwamp ? (1 - tSwamp) : tSwamp;
                  if (otherAlpha > 0.025) {
                    blendTilePixel(otherPix, lx2, ly2, px + lx2, py + ly2, Math.round(otherAlpha * 40) / 40);
                  }
                }
              }
            }

            // 1b-gelo. Transição orgânica contínua entre Gelo (34) e Água Aberta
            const iceU = Boolean(nU && nU.ground === 34);
            const iceD = Boolean(nD && nD.ground === 34);
            const iceL = Boolean(nL && nL.ground === 34);
            const iceR = Boolean(nR && nR.ground === 34);
            const iceUL = Boolean(nUL && nUL.ground === 34);
            const iceUR = Boolean(nUR && nUR.ground === 34);
            const iceDL = Boolean(nDL && nDL.ground === 34);
            const iceDR = Boolean(nDR && nDR.ground === 34);
            if (iceU || iceD || iceL || iceR || iceUL || iceUR || iceDL || iceDR) {
              const icePix = getGroundTilePixels(34, 0, vHash);
              const iceWaterSeed = worldSeed + 6421;
              const sminIW = (a, b, k = 12) => {
                const h = Math.max(k - Math.abs(a - b), 0) / k;
                return Math.min(a, b) - h * h * k * 0.25;
              };
              const W = 15.0;
              for (let ly2 = 0; ly2 < 32; ly2++) {
                for (let lx2 = 0; lx2 < 32; lx2++) {
                  const cx2 = lx2 + 0.5;
                  const cy2 = ly2 + 0.5;
                  let dMin = 99;
                  if (iceU) dMin = sminIW(dMin, cy2, 12);
                  if (iceD) dMin = sminIW(dMin, 32 - cy2, 12);
                  if (iceL) dMin = sminIW(dMin, cx2, 12);
                  if (iceR) dMin = sminIW(dMin, 32 - cx2, 12);
                  if (iceUL) dMin = sminIW(dMin, Math.hypot(cx2, cy2), 12);
                  if (iceUR) dMin = sminIW(dMin, Math.hypot(32 - cx2, cy2), 12);
                  if (iceDL) dMin = sminIW(dMin, Math.hypot(cx2, 32 - cy2), 12);
                  if (iceDR) dMin = sminIW(dMin, Math.hypot(32 - cx2, 32 - cy2), 12);
                  const R = 20;
                  if (iceU && iceL && cx2 < R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, R - cy2)));
                  if (iceU && iceR && cx2 > 32 - R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), R - cy2)));
                  if (iceD && iceL && cx2 < R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, cy2 - (32 - R))));
                  if (iceD && iceR && cx2 > 32 - R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), cy2 - (32 - R))));
                  if (dMin > W + 7) continue;
                  const wx = tx * 32 + cx2;
                  const wy = ty * 32 + cy2;
                  const nW = (fbm2D(wx * 0.064, wy * 0.064, iceWaterSeed, 2) - 0.5) * 9.5
                           + (fbm2D(wx * 0.155, wy * 0.155, iceWaterSeed + 37, 1) - 0.5) * 2.4;
                  const signedD = dMin + nW;
                  const u = Math.max(0, Math.min(1, 0.5 - signedD / (2 * W)));
                  const tIce = u * u * (3 - 2 * u);
                  if (tIce > 0.025) {
                    blendTilePixel(icePix, lx2, ly2, px + lx2, py + ly2, Math.round(tIce * 40) / 40);
                  }
                  const rim = Math.max(0, 1 - Math.abs(tIce - 0.5) / 0.16);
                  if (rim > 0.08) {
                    blendRectColor(px + lx2, py + ly2, 1, 1, 234, 250, 255, rim * rim * 0.22);
                  }
                }
              }
            }

            // Transição simétrica e contínua entre água profunda e água rasa
            const sminDW = (a, b, k = 12) => {
              const h = Math.max(k - Math.abs(a - b), 0) / k;
              return Math.min(a, b) - h * h * k * 0.25;
            };
            const wantShallow = !cell.shallow;
            const oppU = Boolean(nU && nU.water && Boolean(nU.shallow) === wantShallow);
            const oppD = Boolean(nD && nD.water && Boolean(nD.shallow) === wantShallow);
            const oppL = Boolean(nL && nL.water && Boolean(nL.shallow) === wantShallow);
            const oppR = Boolean(nR && nR.water && Boolean(nR.shallow) === wantShallow);
            const oppUL = Boolean(nUL && nUL.water && Boolean(nUL.shallow) === wantShallow);
            const oppUR = Boolean(nUR && nUR.water && Boolean(nUR.shallow) === wantShallow);
            const oppDL = Boolean(nDL && nDL.water && Boolean(nDL.shallow) === wantShallow);
            const oppDR = Boolean(nDR && nDR.water && Boolean(nDR.shallow) === wantShallow);
            if (oppU || oppD || oppL || oppR || oppUL || oppUR || oppDL || oppDR) {
              const oppG = isSwamp ? (wantShallow ? 36 : 20) : (wantShallow ? 30 : 4);
              const oppPix = getGroundTilePixels(oppG, 0, vHash);
              const shMaskSeedA = worldSeed + 7411;
              const shMaskSeedB = worldSeed + 7547;
              const W = 15.0;
              for (let ly2 = 0; ly2 < 32; ly2++) {
                for (let lx2 = 0; lx2 < 32; lx2++) {
                  const cx2 = lx2 + 0.5;
                  const cy2 = ly2 + 0.5;
                  let dMin = 99;
                  if (oppU) dMin = sminDW(dMin, cy2, 12);
                  if (oppD) dMin = sminDW(dMin, 32 - cy2, 12);
                  if (oppL) dMin = sminDW(dMin, cx2, 12);
                  if (oppR) dMin = sminDW(dMin, 32 - cx2, 12);
                  if (oppUL) dMin = sminDW(dMin, Math.hypot(cx2, cy2), 12);
                  if (oppUR) dMin = sminDW(dMin, Math.hypot(32 - cx2, cy2), 12);
                  if (oppDL) dMin = sminDW(dMin, Math.hypot(cx2, 32 - cy2), 12);
                  if (oppDR) dMin = sminDW(dMin, Math.hypot(32 - cx2, 32 - cy2), 12);
                  const R = 21;
                  if (oppU && oppL && cx2 < R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, R - cy2)));
                  if (oppU && oppR && cx2 > 32 - R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), R - cy2)));
                  if (oppD && oppL && cx2 < R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, cy2 - (32 - R))));
                  if (oppD && oppR && cx2 > 32 - R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), cy2 - (32 - R))));
                  if (dMin > W + 7.5) continue;
                  const wx = tx * 32 + cx2;
                  const wy = ty * 32 + cy2;
                  const nW = (fbm2D(wx * 0.072, wy * 0.072, shMaskSeedA, 2) - 0.5) * 8.0
                           + (fbm2D(wx * 0.18, wy * 0.18, shMaskSeedB, 1) - 0.5) * 2.2;
                  const signedD = (cell.shallow ? -dMin : dMin) + nW;
                  const u = Math.max(0, Math.min(1, 0.5 - signedD / (2 * W)));
                  const tShallow = u * u * (3 - 2 * u);
                  const oppAlpha = cell.shallow ? (1 - tShallow) : tShallow;
                  if (oppAlpha > 0.025) {
                    blendTilePixel(oppPix, lx2, ly2, px + lx2, py + ly2, Math.round(oppAlpha * 40) / 40);
                  }
                }
              }
            }
          } else {
            // 1b-gelo-aberto. Transição orgânica contínua onde Gelo (34) encontra Água Aberta
            const waterU = Boolean(nU && nU.water);
            const waterD = Boolean(nD && nD.water);
            const waterL = Boolean(nL && nL.water);
            const waterR = Boolean(nR && nR.water);
            const waterUL = Boolean(nUL && nUL.water);
            const waterUR = Boolean(nUR && nUR.water);
            const waterDL = Boolean(nDL && nDL.water);
            const waterDR = Boolean(nDR && nDR.water);
            if (waterU || waterD || waterL || waterR || waterUL || waterUR || waterDL || waterDR) {
              const waterPixCache = new Map();
              const getWaterPix = (g) => {
                let arr = waterPixCache.get(g);
                if (!arr) {
                  arr = getGroundTilePixels(g, 0, vHash);
                  waterPixCache.set(g, arr);
                }
                return arr;
              };
              const pickNearestWaterG = (cx2, cy2) => {
                let bestG = 30;
                let bestD = 999;
                const tryW = (cond, nb, d) => {
                  if (cond && nb && d < bestD) { bestD = d; bestG = nb.ground; }
                };
                tryW(waterU, nU, cy2);
                tryW(waterD, nD, 32 - cy2);
                tryW(waterL, nL, cx2);
                tryW(waterR, nR, 32 - cx2);
                tryW(waterUL, nUL, Math.hypot(cx2, cy2));
                tryW(waterUR, nUR, Math.hypot(32 - cx2, cy2));
                tryW(waterDL, nDL, Math.hypot(cx2, 32 - cy2));
                tryW(waterDR, nDR, Math.hypot(32 - cx2, 32 - cy2));
                return bestG;
              };
              const iceWaterSeed = worldSeed + 6421;
              const sminIW = (a, b, k = 12) => {
                const h = Math.max(k - Math.abs(a - b), 0) / k;
                return Math.min(a, b) - h * h * k * 0.25;
              };
              const W = 15.0;
              for (let ly2 = 0; ly2 < 32; ly2++) {
                for (let lx2 = 0; lx2 < 32; lx2++) {
                  const cx2 = lx2 + 0.5;
                  const cy2 = ly2 + 0.5;
                  let dMin = 99;
                  if (waterU) dMin = sminIW(dMin, cy2, 12);
                  if (waterD) dMin = sminIW(dMin, 32 - cy2, 12);
                  if (waterL) dMin = sminIW(dMin, cx2, 12);
                  if (waterR) dMin = sminIW(dMin, 32 - cx2, 12);
                  if (waterUL) dMin = sminIW(dMin, Math.hypot(cx2, cy2), 12);
                  if (waterUR) dMin = sminIW(dMin, Math.hypot(32 - cx2, cy2), 12);
                  if (waterDL) dMin = sminIW(dMin, Math.hypot(cx2, 32 - cy2), 12);
                  if (waterDR) dMin = sminIW(dMin, Math.hypot(32 - cx2, 32 - cy2), 12);
                  const R = 20;
                  if (waterU && waterL && cx2 < R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, R - cy2)));
                  if (waterU && waterR && cx2 > 32 - R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), R - cy2)));
                  if (waterD && waterL && cx2 < R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, cy2 - (32 - R))));
                  if (waterD && waterR && cx2 > 32 - R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), cy2 - (32 - R))));
                  if (dMin > W + 7) continue;
                  const wx = tx * 32 + cx2;
                  const wy = ty * 32 + cy2;
                  const nW = (fbm2D(wx * 0.064, wy * 0.064, iceWaterSeed, 2) - 0.5) * 9.5
                           + (fbm2D(wx * 0.155, wy * 0.155, iceWaterSeed + 37, 1) - 0.5) * 2.4;
                  const signedD = -dMin + nW;
                  const u = Math.max(0, Math.min(1, 0.5 - signedD / (2 * W)));
                  const tIce = u * u * (3 - 2 * u);
                  const waterAlpha = 1 - tIce;
                  if (waterAlpha > 0.025) {
                    blendTilePixel(getWaterPix(pickNearestWaterG(cx2, cy2)), lx2, ly2, px + lx2, py + ly2, Math.round(waterAlpha * 40) / 40);
                  }
                  const rim = Math.max(0, 1 - Math.abs(tIce - 0.5) / 0.16);
                  if (rim > 0.08) {
                    blendRectColor(px + lx2, py + ly2, 1, 1, 234, 250, 255, rim * rim * 0.22);
                  }
                }
              }
            }
          }

          // 1c. Margem contínua e orgânica (SDF 8 direções + smooth-min + ruído global)
          const sminShore = (a, b, k = 10) => {
            const h = Math.max(k - Math.abs(a - b), 0) / k;
            return Math.min(a, b) - h * h * k * 0.25;
          };
          const openU = !isWaterOrBridge(nU);
          const openD = !isWaterOrBridge(nD);
          const openL = !isWaterOrBridge(nL);
          const openR = !isWaterOrBridge(nR);
          const openUL = !isWaterOrBridge(nUL);
          const openUR = !isWaterOrBridge(nUR);
          const openDL = !isWaterOrBridge(nDL);
          const openDR = !isWaterOrBridge(nDR);

          if (openU || openD || openL || openR || openUL || openUR || openDL || openDR) {
            const shoreNoiseSeedA = worldSeed + 4129;
            const shoreNoiseSeedB = worldSeed + 4271;
            const foamPeak = isSwamp ? 0.32 : 0.42;
            const fR = isSwamp ? 214 : 244;
            const fG = isSwamp ? 244 : 252;
            const fB = isSwamp ? 230 : 255;

            const shoreLandPrio = (g) => {
              if (g === 33) return 11;
              if (g === 24) return 10;
              if (g === 28) return 9;
              if (g === 38) return 8.5;
              if (g === 0)  return 8;
              if (g === 39) return 7.5;
              if (g === 19) return 7;
              if (g === 2)  return 6;
              if (g === 29) return 5;
              if (g === 37) return 4.5;
              if (g === 11) return 4;
              if (g === 26) return 3;
              if (g === 13) return 2;
              return 0;
            };
            const pickNearestLandNb = (cx2, cy2) => {
              let b1 = { nb: null, dxOff: 0, dyOff: 0, dist: 999 };
              let b2 = { nb: null, dxOff: 0, dyOff: 0, dist: 999 };
              const wx0 = tx * 32 + cx2;
              const wy0 = ty * 32 + cy2;
              const jitter = (fbm2D(wx0 * 0.09, wy0 * 0.09, shoreNoiseSeedA + 97, 2) - 0.5) * 4.2;
              const tryNb = (cond, nb, dxOff, dyOff, rawDist) => {
                if (!cond || !nb) return;
                const d = rawDist + jitter - shoreLandPrio(nb.ground) * 0.10;
                if (d < b1.dist) {
                  if (b1.nb && b1.nb.ground !== nb.ground) b2 = b1;
                  b1 = { nb, dxOff, dyOff, dist: d };
                } else if (nb.ground !== b1.nb?.ground && d < b2.dist) {
                  b2 = { nb, dxOff, dyOff, dist: d };
                }
              };
              tryNb(openU, nU, 0, -1, cy2);
              tryNb(openD, nD, 0, 1, 32 - cy2);
              tryNb(openL, nL, -1, 0, cx2);
              tryNb(openR, nR, 1, 0, 32 - cx2);
              tryNb(openUL && !openU && !openL, nUL, -1, -1, Math.hypot(cx2, cy2));
              tryNb(openUR && !openU && !openR, nUR, 1, -1, Math.hypot(32 - cx2, cy2));
              tryNb(openDL && !openD && !openL, nDL, -1, 1, Math.hypot(cx2, 32 - cy2));
              tryNb(openDR && !openD && !openR, nDR, 1, 1, Math.hypot(32 - cx2, 32 - cy2));
              return { best1: b1, best2: b2 };
            };
            const paintBlendedShoreLand = (cx2, cy2, lx2, ly2, alpha = 1) => {
              const { best1, best2 } = pickNearestLandNb(cx2, cy2);
              paintNbGroundPx(best1.nb, best1.dxOff, best1.dyOff, lx2, ly2, alpha);
              if (best2.nb && best1.nb && best2.nb.ground !== best1.nb.ground) {
                const gap = best2.dist - best1.dist;
                if (gap < 8.0) {
                  paintNbGroundPx(best2.nb, best2.dxOff, best2.dyOff, lx2, ly2, Math.max(0.08, (1 - gap / 8.0) * 0.5) * alpha);
                }
              }
              return best1.nb ? best1.nb.ground : 255;
            };

            shoreEffD.fill(999);
            let paintedAnyShoreLand = false;
            for (let ly2 = 0; ly2 < 32; ly2++) {
              for (let lx2 = 0; lx2 < 32; lx2++) {
                const cx2 = lx2 + 0.5;
                const cy2 = ly2 + 0.5;
                let dMin = 99;
                if (openU) dMin = sminShore(dMin, cy2, 12);
                if (openD) dMin = sminShore(dMin, 32 - cy2, 12);
                if (openL) dMin = sminShore(dMin, cx2, 12);
                if (openR) dMin = sminShore(dMin, 32 - cx2, 12);
                if (openUL && !openU && !openL) dMin = sminShore(dMin, Math.hypot(cx2, cy2), 12);
                if (openUR && !openU && !openR) dMin = sminShore(dMin, Math.hypot(32 - cx2, cy2), 12);
                if (openDL && !openD && !openL) dMin = sminShore(dMin, Math.hypot(cx2, 32 - cy2), 12);
                if (openDR && !openD && !openR) dMin = sminShore(dMin, Math.hypot(32 - cx2, 32 - cy2), 12);
                const R = 22;
                if (openU && openL && cx2 < R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, R - cy2)));
                if (openU && openR && cx2 > 32 - R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), R - cy2)));
                if (openD && openL && cx2 < R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, cy2 - (32 - R))));
                if (openD && openR && cx2 > 32 - R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), cy2 - (32 - R))));
                if (dMin > 22) continue;

                const wx = tx * 32 + cx2;
                const wy = ty * 32 + cy2;
                const nW = (fbm2D(wx * 0.062, wy * 0.062, shoreNoiseSeedA, 2) - 0.5) * 6.5
                         + (fbm2D(wx * 0.155, wy * 0.155, shoreNoiseSeedB, 1) - 0.5) * 2.2;
                const effD = dMin + nW;
                shoreEffD[(ly2 << 5) + lx2] = effD;

                if (isIce) {
                  if (effD < 5.6) {
                    const domG = paintBlendedShoreLand(cx2, cy2, lx2, ly2, 1);
                    if (domG !== 255 && domG !== 14 && domG !== 34) {
                      sharedChunkWarpedG[((py + ly2) << 9) + px + lx2] = domG;
                      paintedAnyShoreLand = true;
                    }
                  } else if (effD < 7.6) {
                    const tL = (effD - 5.6) / 2.0;
                    const landA = 1 - tL * tL * (3 - 2 * tL);
                    if (landA > 0.04) {
                      const domG = paintBlendedShoreLand(cx2, cy2, lx2, ly2, landA);
                      if (landA >= 0.65 && domG !== 255 && domG !== 14 && domG !== 34) {
                        sharedChunkWarpedG[((py + ly2) << 9) + px + lx2] = domG;
                        paintedAnyShoreLand = true;
                      }
                    }
                  }
                } else {
                  if (effD < 5.4) {
                    const domG = paintBlendedShoreLand(cx2, cy2, lx2, ly2, 1);
                    if (domG !== 255 && domG !== 14 && domG !== 34) {
                      sharedChunkWarpedG[((py + ly2) << 9) + px + lx2] = domG;
                      paintedAnyShoreLand = true;
                    }
                  } else if (effD < 7.2) {
                    const tL = (effD - 5.4) / 1.8;
                    const landA = 1 - tL * tL * (3 - 2 * tL);
                    if (landA > 0.04) {
                      const domG = paintBlendedShoreLand(cx2, cy2, lx2, ly2, landA);
                      if (landA >= 0.65 && domG !== 255 && domG !== 14 && domG !== 34) {
                        sharedChunkWarpedG[((py + ly2) << 9) + px + lx2] = domG;
                        paintedAnyShoreLand = true;
                      }
                    }
                  }
                }
              }
            }
            // Aplica a mesma variação macro contínua nos pixels secos curvados da margem (sem tocar na água aberta!)
            if (paintedAnyShoreLand) applyDrySunAndMacro(0, true, true);
            // Passo 2: espuma/borda de gelo translúcida sobre a curva orgânica já sombreada
            for (let ly2 = 0; ly2 < 32; ly2++) {
              const rowS = ly2 << 5;
              const wy = ty * 32 + ly2 + 0.5;
              for (let lx2 = 0; lx2 < 32; lx2++) {
                const effD = shoreEffD[rowS + lx2];
                if (isIce) {
                  if (effD >= 6.6 && effD < 10.6) {
                    const bell = Math.sin(Math.PI * (effD - 6.6) / 4.0);
                    const aI = bell * 0.34;
                    if (aI > 0.025) blendRectColor(px + lx2, py + ly2, 1, 1, 218, 244, 255, aI);
                  }
                } else {
                  if (effD >= 6.4 && effD < 9.8) {
                    const wx = tx * 32 + lx2 + 0.5;
                    const foamMod = 0.72 + 0.56 * fbm2D(wx * 0.14, wy * 0.14, shoreNoiseSeedB + 19, 1);
                    const bell = Math.sin(Math.PI * (effD - 6.4) / 3.4);
                    const aF = Math.min(0.46, bell * bell * foamPeak * foamMod);
                    if (aF > 0.025) blendRectColor(px + lx2, py + ly2, 1, 1, fR, fG, fB, aF);
                  }
                }
              }
            }
          }

          if (!isIce && !isSwamp && cell.shallow && !openU && !openD && !openL && !openR && !openUL && !openUR && !openDL && !openDR && !cell.prop) {
            if (hashInt2(tx, ty, 7907) < 0.082) {
              const wx = px + 9 + ((Math.abs(tx * 13 + ty * 7)) % 13);
              const wy = py + 12 + ((Math.abs(tx * 5 + ty * 11)) % 10);
              blendRectColor(wx, wy - 4, 2, 5, 34, 102, 86, 0.36);
              blendRectColor(wx + 3, wy - 2, 2, 4, 34, 102, 86, 0.36);
              blendRectColor(wx - 2, wy - 1, 2, 3, 34, 102, 86, 0.36);
              blendRectColor(wx, wy - 4, 1, 2, 78, 162, 134, 0.32);
              blendRectColor(wx + 3, wy - 2, 1, 2, 78, 162, 134, 0.32);
            }
          }

          if (!isIce && !isSwamp && !openU && !openD && !openL && !openR && !cell.prop) {
            if (hashInt2(tx, ty, 7823) < 0.032) {
              const rx = px + 16;
              const ry = py + 16;
              postVectorJobs.push(() => {
                c.strokeStyle = 'rgba(224, 250, 255, 0.28)';
                c.lineWidth = 1;
                c.beginPath(); c.ellipse(rx, ry, 6.0, 2.2, 0, 0, Math.PI * 2); c.stroke();
              });
            }
          }
        } else if (cell.ground === 14) {
          fillWarpedTile(px, py, 255);
          // Poças e rios de lava (SDF 8 direções 1×1px + smin + fbm2D global)
          const isLava = (nb) => Boolean(nb && nb.ground === 14);
          const openU = !isLava(nU);
          const openD = !isLava(nD);
          const openL = !isLava(nL);
          const openR = !isLava(nR);
          const openUL = !isLava(nUL);
          const openUR = !isLava(nUR);
          const openDL = !isLava(nDL);
          const openDR = !isLava(nDR);
          if (openU || openD || openL || openR || openUL || openUR || openDL || openDR) {
            const lavaSeedA = worldSeed + 4637;
            const lavaSeedB = worldSeed + 4789;
            const sminL = (a, b, k = 12) => {
              const h = Math.max(k - Math.abs(a - b), 0) / k;
              return Math.min(a, b) - h * h * k * 0.25;
            };
            const pickNearestLavaLand = (cx2, cy2) => {
              let b1 = { nb: null, dxOff: 0, dyOff: 0, dist: 999 };
              let b2 = { nb: null, dxOff: 0, dyOff: 0, dist: 999 };
              const wx0 = tx * 32 + cx2;
              const wy0 = ty * 32 + cy2;
              const jit = (fbm2D(wx0 * 0.085, wy0 * 0.085, lavaSeedA + 71, 2) - 0.5) * 4.0;
              const tryNb = (cond, nb, dxOff, dyOff, rawDist) => {
                if (!cond || !nb) return;
                const d = rawDist + jit;
                if (d < b1.dist) {
                  if (b1.nb && b1.nb.ground !== nb.ground) b2 = b1;
                  b1 = { nb, dxOff, dyOff, dist: d };
                } else if (nb.ground !== b1.nb?.ground && d < b2.dist) {
                  b2 = { nb, dxOff, dyOff, dist: d };
                }
              };
              tryNb(openU, nU, 0, -1, cy2);
              tryNb(openD, nD, 0, 1, 32 - cy2);
              tryNb(openL, nL, -1, 0, cx2);
              tryNb(openR, nR, 1, 0, 32 - cx2);
              tryNb(openUL && !openU && !openL, nUL, -1, -1, Math.hypot(cx2, cy2));
              tryNb(openUR && !openU && !openR, nUR, 1, -1, Math.hypot(32 - cx2, cy2));
              tryNb(openDL && !openD && !openL, nDL, -1, 1, Math.hypot(cx2, 32 - cy2));
              tryNb(openDR && !openD && !openR, nDR, 1, 1, Math.hypot(32 - cx2, 32 - cy2));
              return { best1: b1, best2: b2 };
            };
            const paintBlendedLavaLand = (cx2, cy2, lx2, ly2, alpha = 1) => {
              const { best1, best2 } = pickNearestLavaLand(cx2, cy2);
              paintNbGroundPx(best1.nb, best1.dxOff, best1.dyOff, lx2, ly2, alpha);
              if (best2.nb && best1.nb && best2.nb.ground !== best1.nb.ground) {
                const gap = best2.dist - best1.dist;
                if (gap < 5.0) {
                  paintNbGroundPx(best2.nb, best2.dxOff, best2.dyOff, lx2, ly2, Math.max(0.08, (1 - gap / 5.0) * 0.5) * alpha);
                }
              }
              return best1.nb ? best1.nb.ground : 255;
            };
            let paintedAnyLavaLand = false;
            for (let ly2 = 0; ly2 < 32; ly2++) {
              for (let lx2 = 0; lx2 < 32; lx2++) {
                const cx2 = lx2 + 0.5;
                const cy2 = ly2 + 0.5;
                let dMin = 99;
                if (openU) dMin = sminL(dMin, cy2, 12);
                if (openD) dMin = sminL(dMin, 32 - cy2, 12);
                if (openL) dMin = sminL(dMin, cx2, 12);
                if (openR) dMin = sminL(dMin, 32 - cx2, 12);
                if (openUL && !openU && !openL) dMin = sminL(dMin, Math.hypot(cx2, cy2), 12);
                if (openUR && !openU && !openR) dMin = sminL(dMin, Math.hypot(32 - cx2, cy2), 12);
                if (openDL && !openD && !openL) dMin = sminL(dMin, Math.hypot(cx2, 32 - cy2), 12);
                if (openDR && !openD && !openR) dMin = sminL(dMin, Math.hypot(32 - cx2, 32 - cy2), 12);
                const R = 16;
                if (openU && openL && cx2 < R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, R - cy2)));
                if (openU && openR && cx2 > 32 - R && cy2 < R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), R - cy2)));
                if (openD && openL && cx2 < R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(R - cx2, cy2 - (32 - R))));
                if (openD && openR && cx2 > 32 - R && cy2 > 32 - R) dMin = Math.min(dMin, Math.max(0, R - Math.hypot(cx2 - (32 - R), cy2 - (32 - R))));
                if (dMin > 17) continue;
                const wx = tx * 32 + cx2;
                const wy = ty * 32 + cy2;
                const nW = (fbm2D(wx * 0.058, wy * 0.058, lavaSeedA, 2) - 0.5) * 5.2
                         + (fbm2D(wx * 0.145, wy * 0.145, lavaSeedB, 1) - 0.5) * 1.8;
                const effD = dMin + nW;
                if (effD < 4.2) {
                  const domG = paintBlendedLavaLand(cx2, cy2, lx2, ly2, 1);
                  if (domG !== 255 && domG !== 14 && domG !== 34) {
                    sharedChunkWarpedG[((py + ly2) << 9) + px + lx2] = domG;
                    paintedAnyLavaLand = true;
                  }
                } else if (effD < 6.2) {
                  const tL = (effD - 4.2) / 2.0;
                  const landA = 1 - tL * tL * (3 - 2 * tL);
                  if (landA > 0.04) {
                    const domG = paintBlendedLavaLand(cx2, cy2, lx2, ly2, landA);
                    if (landA >= 0.65 && domG !== 255 && domG !== 14 && domG !== 34) {
                      sharedChunkWarpedG[((py + ly2) << 9) + px + lx2] = domG;
                      paintedAnyLavaLand = true;
                    }
                  }
                }
                if (effD >= 5.2 && effD < 8.8) {
                  blendRectColor(px + lx2, py + ly2, 1, 1, 92, 34, 22, Math.sin(Math.PI * (effD - 5.2) / 3.6) * 0.42);
                }
                if (effD >= 7.0 && effD < 10.6) {
                  blendRectColor(px + lx2, py + ly2, 1, 1, 244, 136, 42, Math.sin(Math.PI * (effD - 7.0) / 3.6) * 0.26);
                }
              }
            }
            if (paintedAnyLavaLand) applyDrySunAndMacro(13, true, true);
          }
        } else {
          // Transições orgânicas bilineares com domain warp em coordenadas de mundo (zero cortes retos, zero degraus de 90°)
          // Usa fallback determinístico pelo bioma do vizinho para arredondar areia clara↔vermelha perto da água e neve↔pântano sem tocar na água
          const myG = cell.ground;
          const isDryId = (g) => g !== 4 && g !== 20 && g !== 30 && g !== 36 && g !== 14 && g !== 34;
          const dryFallbackForNb = (nb) => {
            if (!nb) return myG;
            if (isDryId(nb.ground)) return nb.ground;
            return myG;
          };
          const hasDryDiff = isDryId(myG) && (
            dryFallbackForNb(nU) !== myG || dryFallbackForNb(nD) !== myG ||
            dryFallbackForNb(nL) !== myG || dryFallbackForNb(nR) !== myG ||
            dryFallbackForNb(nUL) !== myG || dryFallbackForNb(nUR) !== myG ||
            dryFallbackForNb(nDL) !== myG || dryFallbackForNb(nDR) !== myG
          );
          if (hasDryDiff) {
            const gGrid = [
              dryFallbackForNb(nUL), dryFallbackForNb(nU), dryFallbackForNb(nUR),
              dryFallbackForNb(nL),  myG,                  dryFallbackForNb(nR),
              dryFallbackForNb(nDL), dryFallbackForNb(nD), dryFallbackForNb(nDR)
            ];
            const pGrid = new Array(9);
            const seedWX = worldSeed + 7103;
            const seedWX2 = worldSeed + 7129;
            const seedWY = worldSeed + 7151;
            const seedWY2 = worldSeed + 7177;
            const getPixIdx = (gi, oxOff, oyOff) => {
              let arr = pGrid[gi];
              if (!arr) {
                arr = getGroundTilePixels(gGrid[gi], 0, tileVariantAt(tx + oxOff, ty + oyOff));
                pGrid[gi] = arr;
              }
              return arr;
            };
            const smoothS = (e0, e1, v) => {
              const t = v <= e0 ? 0 : v >= e1 ? 1 : (v - e0) / (e1 - e0);
              return t * t * (3 - 2 * t);
            };
            const wxBase = tx * 32;
            const wyBase = ty * 32;
            // Amostragem 4×4px (grade 9×9 coincidente com bordas dos tiles vizinhos -> continuidade C0, ~16× menos fbm2D)
            for (let ny = 0; ny <= 8; ny++) {
              const wyN = wyBase + ny * 4;
              const row = ny * 9;
              for (let nx = 0; nx <= 8; nx++) {
                const wxN = wxBase + nx * 4;
                dryWarpDX[row + nx] = (fbm2D(wxN * 0.055, wyN * 0.055, seedWX, 2) - 0.5) * 20.0
                                    + (fbm2D(wxN * 0.14, wyN * 0.14, seedWX2, 1) - 0.5) * 5.5;
                dryWarpDY[row + nx] = (fbm2D(wxN * 0.055, wyN * 0.055, seedWY, 2) - 0.5) * 20.0
                                    + (fbm2D(wxN * 0.14, wyN * 0.14, seedWY2, 1) - 0.5) * 5.5;
              }
            }
            for (let ly2 = 0; ly2 < 32; ly2++) {
              const wy = wyBase + ly2 + 0.5;
              const cy4 = ly2 >> 2;
              const fy4 = ((ly2 & 3) + 0.5) * 0.25;
              const r0 = cy4 * 9;
              const r1 = r0 + 9;
              const dyRow = ((py + ly2) << 9);
              for (let lx2 = 0; lx2 < 32; lx2++) {
                const wx = wxBase + lx2 + 0.5;
                const cx4 = lx2 >> 2;
                const fx4 = ((lx2 & 3) + 0.5) * 0.25;
                const b00 = r0 + cx4;
                const b10 = b00 + 1;
                const b01 = r1 + cx4;
                const b11 = b01 + 1;
                const ifx4 = 1 - fx4;
                const ify4 = 1 - fy4;
                const dwx = (dryWarpDX[b00] * ifx4 + dryWarpDX[b10] * fx4) * ify4
                          + (dryWarpDX[b01] * ifx4 + dryWarpDX[b11] * fx4) * fy4;
                const dwy = (dryWarpDY[b00] * ifx4 + dryWarpDY[b10] * fx4) * ify4
                          + (dryWarpDY[b01] * ifx4 + dryWarpDY[b11] * fx4) * fy4;
                const uwx = wx + dwx;
                const uwy = wy + dwy;
                const gx = uwx * 0.03125 - 0.5;
                const gy = uwy * 0.03125 - 0.5;
                let ix = Math.floor(gx);
                let iy = Math.floor(gy);
                const sx = smoothS(0.18, 0.82, gx - ix);
                const sy = smoothS(0.18, 0.82, gy - iy);
                // Índices relativos ao tile atual (tx, ty) limitados à vizinhança 3×3
                let rx0 = ix - tx;
                let ry0 = iy - ty;
                let rx1 = rx0 + 1;
                let ry1 = ry0 + 1;
                if (rx0 < -1) rx0 = -1; else if (rx0 > 1) rx0 = 1;
                if (ry0 < -1) ry0 = -1; else if (ry0 > 1) ry0 = 1;
                if (rx1 < -1) rx1 = -1; else if (rx1 > 1) rx1 = 1;
                if (ry1 < -1) ry1 = -1; else if (ry1 > 1) ry1 = 1;
                const i00 = (ry0 + 1) * 3 + (rx0 + 1);
                const i10 = (ry0 + 1) * 3 + (rx1 + 1);
                const i01 = (ry1 + 1) * 3 + (rx0 + 1);
                const i11 = (ry1 + 1) * 3 + (rx1 + 1);
                const g00 = gGrid[i00], g10 = gGrid[i10], g01 = gGrid[i01], g11 = gGrid[i11];
                const wIdx = dyRow + px + lx2;
                if (g00 === myG && g10 === myG && g01 === myG && g11 === myG) {
                  sharedChunkWarpedG[wIdx] = myG;
                  continue;
                }
                const si = (((wyBase + ly2) & 31) << 5 | ((wxBase + lx2) & 31)) << 2;
                const a00 = getPixIdx(i00, rx0, ry0);
                const a10 = getPixIdx(i10, rx1, ry0);
                const a01 = getPixIdx(i01, rx0, ry1);
                const a11 = getPixIdx(i11, rx1, ry1);
                const w00 = (1 - sx) * (1 - sy);
                const w10 = sx * (1 - sy);
                const w01 = (1 - sx) * sy;
                const w11 = sx * sy;
                const s00 = w00 + (g10 === g00 ? w10 : 0) + (g01 === g00 ? w01 : 0) + (g11 === g00 ? w11 : 0);
                let domG = g00, domW = s00;
                if (g10 !== g00) {
                  const s10 = w10 + (g01 === g10 ? w01 : 0) + (g11 === g10 ? w11 : 0);
                  if (s10 > domW) { domG = g10; domW = s10; }
                }
                if (g01 !== g00 && g01 !== g10) {
                  const s01 = w01 + (g11 === g01 ? w11 : 0);
                  if (s01 > domW) { domG = g01; domW = s01; }
                }
                if (g11 !== g00 && g11 !== g10 && g11 !== g01 && w11 > domW) {
                  domG = g11;
                }
                sharedChunkWarpedG[wIdx] = domG;
                const di = wIdx << 2;
                dst[di]     = (a00[si] * w00 + a10[si] * w10 + a01[si] * w01 + a11[si] * w11 + 0.5) | 0;
                dst[di + 1] = (a00[si + 1] * w00 + a10[si + 1] * w10 + a01[si + 1] * w01 + a11[si + 1] * w11 + 0.5) | 0;
                dst[di + 2] = (a00[si + 2] * w00 + a10[si + 2] * w10 + a01[si + 2] * w01 + a11[si + 2] * w11 + 0.5) | 0;
                dst[di + 3] = 255;
              }
            }
          } else {
            fillWarpedTile(px, py, isDryId(myG) ? myG : 255);
          }
          if (isDryId(myG)) applyDrySunAndMacro(myG, hasDryDiff);
        }

        // 2. Decoração orgânica limpa do solo
        if (!cell.solid && !cell.water && cell.ground !== 2 && cell.ground !== 6 && cell.ground !== 31 && cell.ground !== 26 && cell.ground !== 33 && cell.ground !== 34 && cell.biome !== 'snow') {
          const r = hashInt2(tx, ty, 4441);
          const theme = BIOME_DEFS[cell.biome].theme;
          const isGrassCell = cell.ground === 0 || cell.ground === 24 || cell.ground === 28;
          const isGrassNb = (nb) => Boolean(nb && !nb.water && (nb.ground === 0 || nb.ground === 24 || nb.ground === 28));
          if (isGrassCell && isGrassNb(nU) && isGrassNb(nD) && isGrassNb(nL) && isGrassNb(nR) && (theme === 'valley' || theme === 'forest') && r < 0.032) {
            const fx = px + 8 + ((Math.abs(tx * 7 + ty * 13)) % 14);
            const fy = py + 10 + ((Math.abs(tx * 11 + ty * 5)) % 12);
            blendRectColor(fx - 4, fy + 2, 10, 2, 36, 68, 29, 1);
            blendRectColor(fx - 5, fy, 4, 2, 75, 123, 50, 1);
            blendRectColor(fx + 2, fy, 4, 2, 75, 123, 50, 1);
            blendRectColor(fx - 2, fy - 2, 5, 3, 75, 123, 50, 1);
            blendRectColor(fx - 3, fy - 1, 2, 1, 168, 200, 88, 1);
            blendRectColor(fx + 2, fy - 1, 2, 1, 168, 200, 88, 1);
          } else {
            let kind = null;
            if (theme === 'swamp') {
              kind = null;
            } else if (theme === 'forest') {
              if (r >= 0.032 && r < 0.14) kind = r < 0.095 ? 'leaf' : 'shroom';
            } else if (theme === 'canyon') {
              if (r < 0.026) kind = 'pebble';
            } else if (theme === 'volcano') {
              // Sem risquinhos laranja soltos; rachaduras ramificadas escuras são desenhadas no passe contínuo de mundo
              if (r >= 0.09 && r < 0.114) kind = 'pebble';
            } else {
              if (r >= 0.032 && r < 0.044) kind = 'pebble';
            }
            if (kind) {
              const dSeed = hashInt2(tx, ty, 5557);
              postVectorJobs.push(() => paintDecor(c, kind, px, py, theme, dSeed));
            }
          }
        }
      }
    }

    // 3. Passe contínuo de micro-detalhes em coordenadas de mundo (grades jittered primas 19, 29, 37, 47)
    //    Cruza livremente as bordas 32×32 e de chunks 512×512 (zero grade e zero alteração na água 4/20/30/36 ou lava 14)
    {
      const worldPx0 = ox * TILE_SIZE;
      const worldPy0 = oy * TILE_SIZE;
      const groundAtLocal = (lx, ly) => {
        if (lx < 0 || lx >= pxW || ly < 0 || ly >= pxW) return -1;
        const wg = sharedChunkWarpedG[(ly << 9) + lx];
        return wg === 255 ? -1 : wg;
      };
      const putWorldPx = (lx, ly, expectedG, rC, gC, bC, alpha, w = 1, h = 1) => {
        if (lx < 0 || ly < 0 || lx >= pxW || ly >= pxW) return;
        const gg = groundAtLocal(lx, ly);
        if (gg === -1 || gg === 14 || gg === 34) return;
        if (expectedG !== -2) {
          if (expectedG === -10) {
            if (gg !== 0 && gg !== 24 && gg !== 28) return;
            for (let yy = ly; yy < ly + h; yy++) {
              for (let xx = lx; xx < lx + w; xx++) {
                const pg = groundAtLocal(xx, yy);
                if (pg !== 0 && pg !== 24 && pg !== 28) return;
              }
            }
            const di = ((ly << 9) + lx) << 2;
            if (dst[di + 1] <= dst[di] || dst[di + 1] <= dst[di + 2]) return;
          } else if (expectedG === -11) {
            if (gg !== 29 && gg !== 11) return;
          } else if (expectedG === -12) {
            if (gg !== 13 && gg !== 26) return;
          } else if (gg !== expectedG) {
            return;
          }
        }
        blendRectColor(lx, ly, w, h, rC, gC, bC, alpha);
      };
      const iterateGrid = (step, salt, fn) => {
        const gx0 = Math.floor((worldPx0 - step) / step);
        const gx1 = Math.floor((worldPx0 + pxW + step) / step);
        const gy0 = Math.floor((worldPy0 - step) / step);
        const gy1 = Math.floor((worldPy0 + pxW + step) / step);
        for (let gy = gy0; gy <= gy1; gy++) {
          for (let gx = gx0; gx <= gx1; gx++) {
            const h1 = hashInt2(gx, gy, worldSeed + salt);
            const h2 = hashInt2(gx, gy, worldSeed + salt + 97);
            const h3 = hashInt2(gx, gy, worldSeed + salt + 211);
            const h4 = hashInt2(gx, gy, worldSeed + salt + 353);
            const wx = gx * step + Math.floor(h1 * (step - 2)) + 1;
            const wy = gy * step + Math.floor(h2 * (step - 2)) + 1;
            const lx = wx - worldPx0;
            const ly = wy - worldPy0;
            if (lx < -8 || lx >= pxW + 8 || ly < -8 || ly >= pxW + 8) continue;
            // Determina o terreno na célula usando coordenadas do chunk (com fallback sampleWorldTile fora da borda)
            let gAt = -1;
            if (lx >= 0 && lx < pxW && ly >= 0 && ly < pxW) {
              gAt = groundAtLocal(lx, ly);
            } else {
              const sw = sampleWorldTile(Math.floor(wx / 32), Math.floor(wy / 32));
              gAt = (sw && !sw.water) ? sw.ground : -1;
            }
            if (gAt === -1 || gAt === 14) continue;
            fn(lx, ly, wx, wy, gAt, h3, h4, gx, gy);
          }
        }
      };

      // Passo 13px (O(1) sem fbm2D): alta densidade de micro-detalhes em areia clara/vermelha, pântano, neve, badlands e bosque místico
      iterateGrid(13, 8053, (lx, ly, wx, wy, g, h3, h4) => {
        if (g === 29 || g === 11) {
          const isRed = g === 11;
          if (h3 < 0.34) {
            putWorldPx(lx, ly, -11, isRed ? 124 : 178, isRed ? 70 : 142, isRed ? 38 : 88, 0.28, h4 > 0.68 ? 2 : 1, 1);
          } else if (h3 < 0.68) {
            putWorldPx(lx, ly, -11, isRed ? 228 : 252, isRed ? 168 : 234, isRed ? 112 : 182, 0.24, 1, 1);
          } else {
            putWorldPx(lx, ly, -11, isRed ? 108 : 158, isRed ? 62 : 126, isRed ? 36 : 78, 0.34, 2, 1);
            if (h4 > 0.55) putWorldPx(lx, ly - 1, -11, isRed ? 224 : 248, isRed ? 164 : 230, isRed ? 110 : 180, 0.24, 1, 1);
          }
        } else if (g === 19) {
          if (h3 < 0.52) putWorldPx(lx, ly, 19, 26, 22, 16, 0.30, h4 > 0.6 ? 2 : 1, 1);
          else if (h3 < 0.84) putWorldPx(lx, ly, 19, 42, 60, 34, 0.26, 2, 1);
          else putWorldPx(lx, ly, 19, 106, 96, 70, 0.14, 1, 1);
        } else if (g === 33) {
          if (h3 < 0.45) putWorldPx(lx, ly, 33, 136, 164, 190, 0.26, h4 > 0.55 ? 2 : 1, 1);
          else if (h3 < 0.78) putWorldPx(lx, ly, 33, 202, 218, 232, 0.26, 1, 1);
          else putWorldPx(lx, ly, 33, 128, 156, 184, 0.24, 2, 1);
        } else if (g === 37) {
          // Badlands: cascalho, pedrinhas soltas e poeira quente
          if (h3 < 0.34) {
            putWorldPx(lx, ly, 37, 112, 58, 32, 0.36, 2, 1);
            if (h4 > 0.5) putWorldPx(lx, ly - 1, 37, 228, 168, 108, 0.28, 1, 1);
          } else if (h3 < 0.68) {
            putWorldPx(lx, ly, 37, 140, 76, 44, 0.28, 1, 1);
          } else {
            putWorldPx(lx, ly, 37, 232, 182, 124, 0.26, h4 > 0.65 ? 2 : 1, 1);
          }
        } else if (g === 38) {
          // Bosque de Cristal: esporos/micélio roxo, folhinhas caídas e pedrinhas escuras
          if (h3 < 0.18) {
            putWorldPx(lx, ly, 38, 194, 132, 255, 0.42, 1, 1);
            if (h4 > 0.55) {
              putWorldPx(lx + 1, ly, 38, 146, 98, 212, 0.34, 2, 1);
            }
          } else if (h3 < 0.30) {
            putWorldPx(lx, ly, 38, 124, 240, 255, 0.34, 1, 1);
          } else if (h3 < 0.56) {
            putWorldPx(lx, ly, 38, 29, 34, 52, 0.36, 2, 1); // pedrinha escura
          } else {
            putWorldPx(lx, ly, 38, h4 < 0.5 ? 46 : 75, h4 < 0.5 ? 82 : 54, h4 < 0.5 ? 96 : 104, 0.34, 2, 1); // folhinha caída
          }
        } else if (g === 39) {
          // Manguezal: grumos discretos de lama e lodo oliva de mangue_raizes.png (zero riscos retos!)
          if (h3 < 0.46) putWorldPx(lx, ly, 39, 40, 32, 25, 0.40, h4 > 0.6 ? 2 : 1, 1);
          else if (h3 < 0.74) putWorldPx(lx, ly, 39, 66, 50, 37, 0.32, 2, 1);
          else if (h3 < 0.90) putWorldPx(lx, ly, 39, 73, 71, 38, 0.32, 2, 1);
          else putWorldPx(lx, ly, 39, 84, 83, 36, 0.24, 1, 1);
        }
      });

      // Passo 19px: micro-tufos, grãos, pedrinhas, fuligem e brilhos discretos
      iterateGrid(19, 8111, (lx, ly, wx, wy, g, h3, h4) => {
        if (g === 0 || g === 28 || g === 24) {
          const isDark = g === 24;
          if (h3 < 0.42) {
            // Micro-tufo de capim
            putWorldPx(lx, ly, -10, isDark ? 36 : 74, isDark ? 66 : 114, isDark ? 32 : 42, 0.34, 2, 1);
            putWorldPx(lx + (h4 < 0.5 ? 0 : 1), ly - 1, -10, isDark ? 104 : 162, isDark ? 156 : 204, isDark ? 76 : 92, 0.34, 1, 1);
            if (h4 > 0.68) putWorldPx(lx + 2, ly - 1, -10, isDark ? 88 : 134, isDark ? 136 : 176, isDark ? 62 : 76, 0.28, 1, 1);
          } else {
            // Grão discreto de folhagem/solo
            if (h4 < 0.5) putWorldPx(lx, ly, -10, isDark ? 28 : 58, isDark ? 52 : 86, isDark ? 24 : 30, 0.22, h3 > 0.78 ? 2 : 1, 1);
            else putWorldPx(lx, ly, -10, isDark ? 112 : 182, isDark ? 162 : 216, isDark ? 84 : 104, 0.22, 1, 1);
          }
        } else if (g === 19) {
          // Lama: grumos escuros irregulares e poucos grãos (evita excesso de pontinhos claros)
          if (h3 < 0.55) {
            putWorldPx(lx, ly, 19, 28, 24, 17, 0.28, 2, 1);
            if (h4 < 0.55) putWorldPx(lx + 1, ly + 1, 19, 32, 28, 19, 0.24, 1, 1);
          } else if (h3 < 0.80) {
            putWorldPx(lx, ly, 19, 44, 58, 34, 0.22, 2, 1);
          } else {
            putWorldPx(lx, ly, 19, 108, 98, 72, 0.16, 1, 1);
          }
        } else if (g === 29 || g === 11) {
          const isRed = g === 11;
          if (h3 < 0.30) {
            // Pedrinha discreta
            putWorldPx(lx, ly, -11, isRed ? 112 : 162, isRed ? 68 : 130, isRed ? 38 : 80, 0.32, 2, 1);
            putWorldPx(lx, ly - 1, -11, isRed ? 222 : 252, isRed ? 164 : 238, isRed ? 108 : 190, 0.28, 1, 1);
          } else if (h3 < 0.72) {
            putWorldPx(lx, ly, -11, isRed ? 132 : 184, isRed ? 78 : 148, isRed ? 44 : 92, 0.22, 1, 1);
          } else {
            putWorldPx(lx, ly, -11, isRed ? 226 : 255, isRed ? 168 : 244, isRed ? 112 : 204, 0.20, 1, 1);
          }
        } else if (g === 2) {
          // Terra: pedrinhas discretas e micro-riscos irregulares
          if (h3 < 0.34) {
            putWorldPx(lx, ly, 2, 92, 72, 48, 0.30, 2, 1);
            putWorldPx(lx, ly, 2, 206, 178, 134, 0.22, 1, 1);
          } else if (h3 < 0.54) {
            const dxS = h4 < 0.5 ? 1 : -1;
            putWorldPx(lx, ly, 2, 82, 62, 40, 0.22, 1, 1);
            putWorldPx(lx + dxS, ly + 1, 2, 82, 62, 40, 0.20, 2, 1);
          } else {
            putWorldPx(lx, ly, 2, h4 < 0.5 ? 86 : 190, h4 < 0.5 ? 66 : 158, h4 < 0.5 ? 42 : 114, 0.20, 1, 1);
          }
        } else if (g === 33) {
          // Neve: micro-brilhos / cristais e sombrinhas azul-acinzentadas mais suaves
          if (h3 < 0.42) putWorldPx(lx, ly, 33, 202, 218, 232, 0.30, h4 > 0.7 ? 2 : 1, 1);
          else putWorldPx(lx, ly, 33, 128, 156, 184, 0.26, 2, 1);
        } else if (g === 34) {
          // Gelo: micro-brilho / geada fina
          if (h3 < 0.50) putWorldPx(lx, ly, 34, 236, 252, 255, 0.32, h4 > 0.6 ? 2 : 1, 1);
          else putWorldPx(lx, ly, 34, 58, 122, 152, 0.16, 2, 1);
        } else if (g === 13 || g === 26) {
          // Vulcânico: grânulos minerais e fuligem sutil
          if (h3 < 0.45) putWorldPx(lx, ly, -12, 20, 17, 22, 0.30, h4 > 0.7 ? 2 : 1, 1);
          else if (h3 < 0.78) putWorldPx(lx, ly, -12, 92, 86, 98, 0.22, 1, 1);
          else putWorldPx(lx, ly, -12, 98, 62, 48, 0.20, 2, 1);
        } else if (g === 37) {
          // Badlands: grãos de arenito e pedregulhos discretos de terracota/ocre
          if (h3 < 0.30) {
            putWorldPx(lx, ly, 37, 118, 62, 36, 0.32, 2, 1);
            putWorldPx(lx, ly - 1, 37, 226, 162, 102, 0.26, 1, 1);
          } else if (h3 < 0.68) {
            putWorldPx(lx, ly, 37, 136, 74, 42, 0.24, 1, 1);
          } else {
            putWorldPx(lx, ly, 37, 228, 164, 104, 0.22, 1, 1);
          }
        } else if (g === 38) {
          // Bosque de Cristal: micro-esporos lilases e cianos sutis no musgo
          if (h3 < 0.22) putWorldPx(lx, ly, 38, 166, 118, 232, 0.34, 1, 1);
          else if (h3 < 0.34) putWorldPx(lx, ly, 38, 102, 206, 222, 0.28, 1, 1);
          else if (h3 < 0.70) putWorldPx(lx, ly, 38, 30, 72, 78, 0.24, 2, 1);
          else putWorldPx(lx, ly, 38, 72, 56, 96, 0.22, 1, 1);
        }
      });

      // Passo 29px: ondulações curtas e suaves (sem riscos/tracinhos retos soltos nem branco puro)
      iterateGrid(29, 8377, (lx, ly, wx, wy, g, h3, h4) => {
        if (g === 29 || g === 11) {
          const isRed = g === 11;
          const len = 2 + ((h3 * 2) | 0);
          putWorldPx(lx, ly, -11, isRed ? 136 : 192, isRed ? 82 : 158, isRed ? 48 : 102, 0.13, len, 1);
          putWorldPx(lx, ly - 1, -11, isRed ? 222 : 246, isRed ? 166 : 230, isRed ? 112 : 182, 0.12, Math.max(1, len - 1), 1);
        } else if (g === 37) {
          const len = 2 + ((h3 * 2) | 0);
          putWorldPx(lx, ly, 37, 142, 78, 46, 0.14, len, 1);
          putWorldPx(lx, ly - 1, 37, 222, 160, 102, 0.12, Math.max(1, len - 1), 1);
        } else if (g === 33) {
          const len = 2 + ((h3 * 2) | 0);
          putWorldPx(lx, ly, 33, 136, 164, 190, 0.14, len, 1);
          putWorldPx(lx, ly - 1, 33, 202, 218, 232, 0.16, Math.max(1, len - 1), 1);
        }
      });

      // Passo 37px: manchas irregulares maiores (lama, terra, basalto)
      iterateGrid(37, 8641, (lx, ly, wx, wy, g, h3, h4) => {
        if (g === 19) {
          const w = 4 + ((h3 * 4) | 0);
          const h = 2 + ((h4 * 2) | 0);
          if (h3 < 0.65) {
            putWorldPx(lx, ly, 19, 26, 23, 16, 0.20, w, h);
            putWorldPx(lx + 1, ly - 1, 19, 26, 23, 16, 0.14, Math.max(2, w - 2), 1);
          } else {
            putWorldPx(lx, ly, 19, 40, 58, 34, 0.20, w, h);
          }
        } else if (g === 2) {
          const w = 3 + ((h3 * 4) | 0);
          putWorldPx(lx, ly, 2, h4 < 0.5 ? 92 : 178, h4 < 0.5 ? 70 : 146, h4 < 0.5 ? 46 : 104, 0.14, w, 2);
        } else if (g === 13 || g === 26) {
          const w = 4 + ((h3 * 5) | 0);
          const h = 2 + ((h4 * 2) | 0);
          if (h3 < 0.55) {
            putWorldPx(lx, ly, -12, 74, 70, 82, 0.18, w, h);
            putWorldPx(lx, ly + h - 1, -12, 22, 18, 24, 0.24, w, 1);
          } else {
            putWorldPx(lx, ly, -12, 78, 52, 42, 0.18, w, h);
          }
        } else if (g === 38) {
          const w = 4 + ((h3 * 4) | 0);
          const h = 2 + ((h4 * 2) | 0);
          if (h3 < 0.5) putWorldPx(lx, ly, 38, 36, 94, 102, 0.22, w, h);
          else putWorldPx(lx, ly, 38, 86, 66, 118, 0.22, w, h);
        } else if (g === 39) {
          // Manguezal: manchas orgânicas de lama/lodo e poças rasas com brilho úmido sutil
          const w = 4 + ((h3 * 4) | 0);
          const h = 2 + ((h4 * 2) | 0);
          if (h3 < 0.44) {
            putWorldPx(lx, ly, 39, 40, 32, 25, 0.28, w, h);
            putWorldPx(lx + 1, ly - 1, 39, 40, 32, 25, 0.16, Math.max(2, w - 2), 1);
          } else if (h3 < 0.72) {
            putWorldPx(lx, ly, 39, 73, 71, 38, 0.24, w, h);
          } else {
            // Pequena poça rasa com reflexo úmido muito discreto
            putWorldPx(lx, ly, 39, 36, 42, 38, 0.30, w, h);
            putWorldPx(lx + 1, ly, 39, 104, 116, 106, 0.18, Math.max(1, w - 3), 1);
          }
        }
      });

      // Passo 47px: rachaduras irregulares e ramificadas no vulcânico (brilho sutil apenas no miolo), rachaduras secas em badlands e trincas no gelo
      iterateGrid(47, 8923, (lx, ly, wx, wy, g, h3, h4, gx, gy) => {
        if (g === 37 && h3 < 0.58) {
          const crng = mulberry32((((gx * 73856093) ^ (gy * 19349663) ^ (worldSeed + 9311)) >>> 0));
          let cxF = lx, cyF = ly;
          const dX = crng() < 0.5 ? 1 : -1;
          const dY = crng() < 0.5 ? 1 : -1;
          const steps = 6 + ((crng() * 5) | 0);
          for (let s = 0; s < steps; s++) {
            putWorldPx(cxF, cyF, 37, 106, 52, 28, 0.52, 1, 1);
            if (crng() < 0.7) cxF += dX;
            if (crng() < 0.55) cyF += dY;
          }
        } else if ((g === 13 || g === 26) && h3 < 0.42) {
          const crng = mulberry32((((gx * 73856093) ^ (gy * 19349663) ^ (worldSeed + 9011)) >>> 0));
          const steps = 6 + ((crng() * 5) | 0);
          const dX = crng() < 0.5 ? 1 : -1;
          const dY = crng() < 0.5 ? 1 : -1;
          const mainPts = [];
          let cxF = lx;
          let cyF = ly;
          for (let s = 0; s < steps; s++) {
            mainPts.push([cxF, cyF]);
            if (crng() < 0.72) cxF += dX;
            if (crng() < 0.56) cyF += dY;
            if (crng() < 0.18) cxF -= dX;
          }
          // 1–2 ramificações curtas escuras
          const branches = [];
          const bCount = crng() < 0.65 ? 2 : 1;
          for (let b = 0; b < bCount; b++) {
            const pivotIdx = Math.max(1, Math.min(mainPts.length - 2, ((mainPts.length * (0.35 + b * 0.3)) | 0)));
            let [bx, by] = mainPts[pivotIdx];
            const bDirX = b === 0 ? -dX : dX;
            const bDirY = b === 0 ? dY : -dY;
            const bLen = 2 + ((crng() * 3) | 0);
            for (let s = 0; s < bLen; s++) {
              bx += (crng() < 0.7 ? bDirX : 0);
              by += (crng() < 0.7 ? bDirY : 0);
              branches.push([bx, by]);
            }
          }
          // Borda sutil marrom-escorado + sulco escuro da rachadura
          for (const [rx, ry] of mainPts) putWorldPx(rx, ry + 1, -12, 74, 46, 36, 0.32, 1, 1);
          for (const [rx, ry] of branches) putWorldPx(rx, ry, -12, 22, 18, 22, 0.82, 1, 1);
          for (const [rx, ry] of mainPts) putWorldPx(rx, ry, -12, 22, 18, 22, 0.92, 1, 1);
          // Brilho sutil de lava/brasa APENAS nos 2–3 pixels do miolo central / bifurcação
          const hotZone = fbm2D(wx * 0.0045, wy * 0.0045, worldSeed + 6101, 2);
          if (hotZone > 0.44 && mainPts.length >= 4) {
            const mid = mainPts.length >> 1;
            for (let k = Math.max(1, mid - 1); k <= Math.min(mainPts.length - 2, mid + 1); k++) {
              const [hx, hy] = mainPts[k];
              putWorldPx(hx, hy, -12, 217, 84, 30, 0.88, 1, 1);
            }
            if (h4 > 0.48) {
              const [hx, hy] = mainPts[mid];
              putWorldPx(hx, hy, -12, 240, 140, 46, 0.92, 1, 1);
            }
          }
        } else if (g === 34 && h3 < 0.32) {
          const crng = mulberry32((((gx * 73856093) ^ (gy * 19349663) ^ (worldSeed + 9157)) >>> 0));
          let cx0 = lx;
          let cy0 = ly;
          let dirX = crng() < 0.5 ? 1 : -1;
          let dirY = crng() < 0.5 ? 1 : -1;
          const steps = 6 + ((crng() * 7) | 0);
          for (let s = 0; s < steps; s++) {
            putWorldPx(cx0, cy0 + 1, 34, 54, 114, 144, 0.28, 1, 1);
            putWorldPx(cx0, cy0, 34, 236, 251, 255, 0.54, 1, 1);
            if (s === 3 && crng() < 0.5) {
              let bx = cx0, by = cy0;
              for (let b = 0; b < 4; b++) {
                bx += (crng() < 0.7 ? -dirX : 0);
                by += (crng() < 0.7 ? dirY : 0);
                putWorldPx(bx, by, 34, 230, 248, 255, 0.38, 1, 1);
              }
            }
            if (crng() < 0.65) cx0 += dirX;
            if (crng() < 0.58) cy0 += dirY;
            if (crng() < 0.14) dirY = -dirY;
          }
        }
      });

      paintWorldGroundMicroDetails({
        dst,
        pxW,
        worldPx0,
        worldPy0,
        worldSeed,
        sharedChunkWarpedG,
        hashInt2,
        sampleWorldTile
      });
    }

    c.putImageData(sharedChunkImgData, 0, 0);
    for (let i = 0; i < postVectorJobs.length; i++) postVectorJobs[i]();
    return cv;
  }

  // Mapa rápido de todos os estágios biológicos por espécie (para famílias em ninhos/bandos e cobertura dos 46 estágios)
  const SPECIES_BY_KEY = {};
  SPECIES_LIST.forEach((s) => {
    if (!SPECIES_BY_KEY[s.speciesKey]) SPECIES_BY_KEY[s.speciesKey] = [];
    SPECIES_BY_KEY[s.speciesKey].push(s);
  });

  function getBabyStageId(speciesId) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return speciesId;
    const line = SPECIES_BY_KEY[sp.speciesKey] || [];
    const baby = line.find((s) => s.stage === 'filhote') || line[0];
    return baby ? baby.id : speciesId;
  }

  function getNormalAdultStageId(speciesId) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return speciesId;
    const line = SPECIES_BY_KEY[sp.speciesKey] || [];
    // Nunca promove para Alfa automaticamente: retorna Adulto normal (ou Jovem caso a espécie só tenha Filhote → Jovem → Alfa)
    const adult = line.find((s) => s.stage === 'adulto') || line.find((s) => s.stage === 'jovem') || line[0];
    return adult ? adult.id : speciesId;
  }

  function getJuvenileStageId(speciesId) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return speciesId;
    const line = SPECIES_BY_KEY[sp.speciesKey] || [];
    const juv = line.find((s) => s.stage === 'jovem') || line.find((s) => s.stage === 'adulto') || line[0];
    return juv ? juv.id : speciesId;
  }

  function isTileOffscreen(tx, ty, marginTiles = 2) {
    const px = tx * TILE_SIZE + 16;
    const py = ty * TILE_SIZE + 16;
    const m = marginTiles * TILE_SIZE;
    return px < camera.x - m || px > camera.x + viewW + m || py < camera.y - m || py > camera.y + viewH + m;
  }

  function hasActiveSpecialRare() {
    for (const ch of chunkCache.values()) {
      for (const d of ch.dinos) {
        if (d.variant || SPECIES_MAP[d.speciesId].stage === 'alfa') return true;
      }
    }
    return false;
  }

  function pickStageTier(dist, biome, rng, allowAlpha = false) {
    // Preserva intacta a raridade genuína de Alfas (✦) apenas em regiões distantes / biomas extremos
    if (dist >= 68 && allowAlpha) {
      const isExtreme = biome === 'volcano' || biome === 'snow';
      const alphaRate = isExtreme ? ALPHA_EXTREME_RATE : 0.004;
      if (rng() < alphaRate) return 'alfa';
    }
    // Distribuição natural equilibrada para spawns normais em todos os biomas: 20% Filhotes, 45% Jovens, 35% Adultos
    const u = rng();
    if (u < 0.20) return 'near';
    if (u < 0.65) return 'mid';
    return 'far';
  }

  // Validação rigorosa de terreno/água por categoria ecológica:
  // - Estritamente terrestres (ex.: Braquiossauro, T-Rex, Triceratops): APENAS terra firme seca (nunca entram ou dormem em água!)
  // - Semiaquáticos/anfíbios (Espinossauro, Baryonyx): terra firme, água rasa e água profunda
  // - Aquáticos (Plesiossauro, Ictiossauro): água rasa e água profunda
  function canDinoStandAt(speciesKey, x, y, footRadius = 0.42) {
    if (FLYING.has(speciesKey)) return true;
    const isAqua = AQUATIC.has(speciesKey);
    const isSemi = SEMI_AQUATIC.has(speciesKey);
    const centerTile = getWorldTileData(Math.floor(x), Math.floor(y));
    if (!centerTile) return false;
    const checkPoint = (px, py) => {
      const ttx = Math.floor(px);
      const tty = Math.floor(py);
      if (state.activeCampfire && state.activeCampfire.x === ttx && state.activeCampfire.y === tty) return false;
      const t = getWorldTileData(ttx, tty);
      if (!t) return false;
      const tDeep = isDeepWaterCell(t);
      const tShallow = isShallowWaterCell(t);
      const tPropSolid = Boolean(t.prop && t.prop.kind && (SOLID_TRUNK_PROPS.has(t.prop.kind) || SOLID_OBJECT_PROPS.has(t.prop.kind)));
      const tLava = t.ground === 14 || Boolean(t.lava);
      if (isAqua) return (tDeep || tShallow) && !tPropSolid;
      if (isSemi) return !tLava && !tPropSolid;
      // Terrestre: pode caminhar em terra seca e água rasa/margem (com ondulações nos pés), mas bloqueado por água funda, lava e obstáculos/montanhas sólidos
      return !tDeep && !tLava && !tPropSolid;
    };
    if (!checkPoint(x, y)) return false;
    const r = isAqua ? 0.24 : Math.min(1.18, Math.max(0.32, footRadius * 0.85));
    const rd = r * 0.72;
    return (
      checkPoint(x - r, y) &&
      checkPoint(x + r, y) &&
      checkPoint(x, y - r) &&
      checkPoint(x, y + r) &&
      checkPoint(x - rd, y - rd) &&
      checkPoint(x + rd, y - rd) &&
      checkPoint(x - rd, y + rd) &&
      checkPoint(x + rd, y + rd)
    );
  }

  const MOUNTAIN_OR_BUILDING_PROPS = new Set([
    'mountain', 'mountain_blocker', 'canion_montanha', 'canion_montanha_blocker', 'canion_arco', 'canion_arco_blocker',
    'village_prop', 'village_blocker',
    'camp_cabin', 'camp_lab', 'camp_clinic', 'camp_shop',
    'tenda_grande', 'camp_tent_small', 'camp_blocker'
  ]);

  function isTooCloseToMountainOrBuilding(tx, ty) {
    const seed = getWorldSeed();
    if (sampleMountainFootprint(tx, ty, seed)) return true;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = getWorldTileData(tx + dx, ty + dy);
        if (t && t.prop && MOUNTAIN_OR_BUILDING_PROPS.has(t.prop.kind)) return true;
      }
    }
    return false;
  }

  // Valida se TODA a área do sprite deitado (+ margem) está em terreno seco livre (sem água/costa, árvores, arbustos grandes, montanhas ou construções)
  function canDinoSleepAt(speciesId, x, y, scale = null, opts = null) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return false;
    const sk = sp.speciesKey;
    if (AQUATIC.has(sk) || FLYING.has(sk)) return false;

    const sc = typeof scale === 'number' ? scale : getDinoVisualScale(speciesId);
    const sleepSpr = getDinoSleepSprite(speciesId, null);
    const inPen = Boolean((opts && opts.inPen) || isInCampPen(Math.floor(x), Math.floor(y)));

    const isWaterOrShore = (t) => Boolean(
      !t || isDeepWaterCell(t) || isShallowWaterCell(t) || t.water || t.waterType
    );

    if (inPen) {
      // Na área livre ampliada do acampamento: garante margem confortável e checa TODOS os obstáculos sólidos, fogueiras e NPCs
      const zPen = CAMP_NATURAL_ZONES[0];
      const penHalfW = Math.max(0.45, Math.min(1.05, ((sleepSpr ? sleepSpr.width : 48 * sc) / (2 * TILE_SIZE)) * 0.72));
      const penUp = Math.max(0.42, Math.min(0.85, (sleepSpr ? sleepSpr.height * 0.45 : 24 * sc) / TILE_SIZE));
      const penDown = 0.28;
      const padX = Math.min(0.85, Math.max(0.45, penHalfW * 0.65));
      const padTop = Math.min(0.75, Math.max(0.42, penUp * 0.65));
      if (x < zPen.minX + padX || x > zPen.maxX - padX || y < zPen.minY + padTop || y > zPen.maxY - 0.35) {
        return false;
      }
      if (CAMP_NPCS.some((n) => Math.hypot(x - (n.x + 0.5), y - (n.y + 0.5)) < 1.15)) {
        return false;
      }
      const minTx = Math.floor(x - penHalfW);
      const maxTx = Math.floor(x + penHalfW);
      const minTy = Math.floor(y - penUp);
      const maxTy = Math.floor(y + penDown);
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          if (state.activeCampfire && state.activeCampfire.x === tx && state.activeCampfire.y === ty) return false;
          const t = getWorldTileData(tx, ty);
          if (!t || isWaterOrShore(t)) return false;
          if (t.lava || t.ground === 14 || t.solid) return false;
          if (t.prop && t.prop.kind) {
            const pk = t.prop.kind;
            if (SOLID_TRUNK_PROPS.has(pk) || SOLID_OBJECT_PROPS.has(pk)) {
              return false;
            }
          }
        }
      }
      return true;
    }

    if (isTooCloseToMountainOrBuilding(Math.floor(x), Math.floor(y))) return false;

    const halfW = Math.max(0.85, (sleepSpr ? sleepSpr.width : 58 * sc) / (2 * TILE_SIZE) + 0.30);
    const upTiles = Math.max(0.75, (sleepSpr ? sleepSpr.height * 0.65 : 32 * sc) / TILE_SIZE + 0.25);
    const downTiles = 0.55;

    const minTx = Math.floor(x - halfW);
    const maxTx = Math.floor(x + halfW);
    const minTy = Math.floor(y - upTiles);
    const maxTy = Math.floor(y + downTiles);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (state.activeCampfire && state.activeCampfire.x === tx && state.activeCampfire.y === ty) return false;
        const t = getWorldTileData(tx, ty);
        if (!t || isWaterOrShore(t)) return false;
        if (t.lava || t.ground === 14) return false;
        if (t.solid) return false;
        if (t.prop && t.prop.kind) {
          const pk = t.prop.kind;
          if (SOLID_TRUNK_PROPS.has(pk) || SOLID_OBJECT_PROPS.has(pk) || SLEEP_BLOCKING_BUSHES.has(pk)) {
            return false;
          }
        }
      }
    }

    // Margem extra contra água/costa (0.45 tile nas 4 direções)
    const waterPad = 0.45;
    for (const [mx, my] of [
      [x - halfW - waterPad, y],
      [x + halfW + waterPad, y],
      [x, y - upTiles - waterPad],
      [x, y + downTiles + waterPad]
    ]) {
      if (isWaterOrShore(getWorldTileData(Math.floor(mx), Math.floor(my)))) return false;
    }

    // Fileira imediatamente à frente: evita troncos de árvore cruzando o corpo deitado
    const frontTy = Math.floor(y) + 1;
    for (let tx = minTx; tx <= maxTx; tx++) {
      const ft = getWorldTileData(tx, frontTy);
      if (ft && ft.prop && SOLID_TRUNK_PROPS.has(ft.prop.kind)) return false;
    }
    return true;
  }

  function findNearestSafeSleepSpot(speciesId, x, y, scale, opts = {}) {
    const ox = Math.floor(x);
    const oy = Math.floor(y);
    const maxRad = opts.maxRadius || 6;
    const requireOutsideCamp = Boolean(opts.requireOutsideCamp);
    const bounds = opts.bounds || null;
    const inPen = Boolean(opts.inPen);
    const boundPad = inPen ? 0.45 : 0.6;
    const startRad = inPen ? 0 : 1;
    let best = null;
    let bestDistSq = Infinity;
    for (let rad = startRad; rad <= maxRad; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
          const tx = ox + dx;
          const ty = oy + dy;
          const cx = tx + 0.5;
          const cy = ty + 0.5;
          if (requireOutsideCamp && (Math.hypot(cx, cy) < 15.0 || isInCampBounds(tx, ty))) continue;
          if (bounds && (cx < bounds.minX + boundPad || cx > bounds.maxX - boundPad || cy < bounds.minY + boundPad || cy > bounds.maxY - boundPad)) continue;
          if (!canDinoSleepAt(speciesId, cx, cy, scale, inPen ? { inPen: true } : null)) continue;
          const dSq = (cx - x) * (cx - x) + (cy - y) * (cy - y);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = { x: cx, y: cy };
          }
        }
      }
      if (best) return best;
    }
    return best;
  }

  // Gera dinossauros vivos com densidade equilibrada (~45% menor), espaçamento amplo e raridade genuína
  function spawnChunkDinos(chunk, requireOffscreen = false) {
    const dinos = [];
    const existingCount = getActiveWildDinos().length;
    if (existingCount >= MAX_ACTIVE_WILD_DINOS) return dinos;

    const seed = getWorldSeed();
    const ox = chunk.cx * CHUNK_SIZE;
    const oy = chunk.cy * CHUNK_SIZE;
    const centerDist = Math.hypot(ox + CHUNK_SIZE / 2, oy + CHUNK_SIZE / 2);
    const rng = mulberry32(((chunk.cx * 73856093) ^ (chunk.cy * 19349663) ^ seed) >>> 0);
    const isNight = getTimeOfDayInfo().phase === 'night';
    const maxChunkDinos = Math.min(5, Math.max(1, MAX_ACTIVE_WILD_DINOS - existingCount));
    const targetGroups = centerDist < 18 ? 1 : (rng() < 0.55 ? 1 : 2); // 1 a 2 núcleos espaçados por chunk (redução de ~50%)
    let chunkHasSpecial = hasActiveSpecialRare(); // Garante nunca gerar vários especiais juntos!
    const isTooCloseForWildSpawn = (tx, ty) => (
      Math.hypot(tx, ty) < 16.5 ||
      Math.hypot((tx + 0.5) - (state.player.x + 0.5), (ty + 0.5) - (state.player.y + 0.5)) < 9.5 ||
      isTooCloseToMountainOrBuilding(tx, ty)
    );

    const rollRareVariant = (isAlfaStage, biomeId = '') => {
      if (biomeId === 'mystic') {
        const mRate = isAlfaStage ? 0.08 : 0.14;
        if (rng() < mRate) {
          chunkHasSpecial = true;
          return rng() < 0.5 ? 'albino' : 'melanico';
        }
      }
      if (chunkHasSpecial) return null;
      const rate = isAlfaStage ? LEGENDARY_COMBO_RATE : CHROMATIC_RATE; // 0,75% comum / <0,5% lendário
      if (rng() < rate) {
        chunkHasSpecial = true;
        return rng() < 0.5 ? 'albino' : 'melanico';
      }
      return null;
    };

    const makeDinoObj = (speciesId, variant, tx, ty, extra = {}) => {
      const sp = SPECIES_MAP[speciesId];
      const isBaby = sp.stage === 'filhote';
      if (sp.stage === 'alfa' || variant) chunkHasSpecial = true;
      return {
        id: `${chunk.cx}_${chunk.cy}_${dinos.length}_${speciesId}`,
        speciesId,
        variant,
        spottedNotified: false,
        x: tx + 0.5,
        y: ty + 0.5,
        homeX: extra.homeX ?? (tx + 0.5),
        homeY: extra.homeY ?? (ty + 0.5),
        herdId: extra.herdId || null,
        herdX: extra.herdX ?? (tx + 0.5),
        herdY: extra.herdY ?? (ty + 0.5),
        isNestGuard: Boolean(extra.isNestGuard),
        // Filhotes são sempre pacíficos no overworld (nunca perseguem o Explorador)
        isPredator: !isBaby && PREDATOR_TERRITORIAL.has(sp.speciesKey),
        isHerbivoreHerd: HERBIVORE_HERD.has(sp.speciesKey),
        vx: 0,
        vy: 0,
        faceRight: rng() < 0.5,
        aiState: 'idle',
        aiTimer: 0.8 + rng() * 2.4,
        alertTimer: 0,
        fleeTimer: 0,
        phase: rng() * Math.PI * 2,
        scale: getDinoVisualScale(speciesId),
        footRadius: getDinoFootRadius(speciesId)
      };
    };

    // 1. Ninhos com ovos: gera 1 Filhote pacífico + 1 guardião Jovem/Adulto (nunca Alfa perto da base!)
    for (const prop of chunk.props) {
      if (dinos.length >= maxChunkDinos) break;
      if (prop.kind !== 'nest' || !prop.guardSpeciesId) continue;
      if (requireOffscreen && !isTileOffscreen(prop.tx, prop.ty, 1)) continue;
      const gSp = SPECIES_MAP[prop.guardSpeciesId];
      if (!gSp || AQUATIC.has(gSp.speciesKey)) continue;
      const babyId = getBabyStageId(prop.guardSpeciesId);
      const guardId = getNormalAdultStageId(prop.guardSpeciesId);

      const candOffsets = [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1]];
      let guardPlaced = false;
      let babyPlaced = false;
      for (const [odx, ody] of candOffsets) {
        if (dinos.length >= maxChunkDinos) break;
        const lx = (prop.tx - ox) + odx;
        const ly = (prop.ty - oy) + ody;
        if (lx < 1 || lx >= CHUNK_SIZE - 1 || ly < 1 || ly >= CHUNK_SIZE - 1) continue;
        if (isTooCloseForWildSpawn(ox + lx, oy + ly)) continue;
        const c = chunk.cells[ly][lx];
        if (c.solid || c.water || c.shallow || c.biome === 'camp') continue;
        if (!canDinoStandAt(gSp.speciesKey, ox + lx + 0.5, oy + ly + 0.5, getDinoFootRadius(guardId))) continue;
        if (!guardPlaced) {
          dinos.push(makeDinoObj(guardId, null, ox + lx, oy + ly, {
            homeX: prop.tx + 0.5,
            homeY: prop.ty + 0.5,
            isNestGuard: true
          }));
          guardPlaced = true;
        } else if (!babyPlaced) {
          dinos.push(makeDinoObj(babyId, rollRareVariant(false), ox + lx, oy + ly, {
            homeX: prop.tx + 0.5,
            homeY: prop.ty + 0.5,
            herdId: `nest_${prop.tx}_${prop.ty}`,
            herdX: prop.tx + 0.5,
            herdY: prop.ty + 0.5
          }));
          babyPlaced = true;
        }
        if (guardPlaced && babyPlaced) break;
      }
    }

    // 2. Núcleos ecológicos espaçados (distância mínima 6.2 tiles entre grupos!)
    let groupsSpawned = 0;
    let attempts = 0;
    while (groupsSpawned < targetGroups && dinos.length < maxChunkDinos && attempts < 28) {
      attempts += 1;
      const lx = 1 + ((rng() * (CHUNK_SIZE - 2)) | 0);
      const ly = 1 + ((rng() * (CHUNK_SIZE - 2)) | 0);
      const tx = ox + lx;
      const ty = oy + ly;
      const dist = Math.hypot(tx, ty);
      if (isTooCloseForWildSpawn(tx, ty)) continue; // Faixa tranquila ao redor da base e do Explorador
      if (requireOffscreen && !isTileOffscreen(tx, ty, 1)) continue;

      const cell = chunk.cells[ly][lx];
      if (cell.biome === 'camp' || cell.villageId) continue;
      if (getVillageNearClearance(tx, ty, seed)) continue;

      const tier = pickStageTier(dist, cell.biome, rng, !chunkHasSpecial);

      // Tiles de água ou margem arenosa fora do vulcão/neve abrigam fauna ribeirinha
      const isRiparian = cell.biome !== 'volcano' && cell.biome !== 'snow' && (cell.water || cell.ground === 29);
      const ecoKey = isRiparian ? 'swamp' : cell.biome;
      const pool = (WILD_POOLS[tier] && WILD_POOLS[tier][ecoKey]) || WILD_POOLS.near[ecoKey] || WILD_POOLS.near.meadow;

      const isRaining = weatherState.rainIntensity > 0.25;
      let speciesId;
      if (tier !== 'alfa' && isRaining && (isRiparian || cell.biome === 'swamp') && rng() < 0.40) {
        const rainPool = tier === 'near' ? [18, 34] : tier === 'mid' ? [19, 35] : [35, 19];
        speciesId = rainPool[(rng() * rainPool.length) | 0];
      } else if (tier !== 'alfa' && isNight && !isRiparian && (cell.biome === 'meadow' || cell.biome === 'forest') && rng() < 0.30) {
        const nocPool = NOCTURNAL_PREDATORS[tier] || NOCTURNAL_PREDATORS.mid;
        speciesId = nocPool[(rng() * nocPool.length) | 0];
      } else {
        speciesId = pool[(rng() * pool.length) | 0];
      }

      const sp = SPECIES_MAP[speciesId];
      const isFlyer = FLYING.has(sp.speciesKey);
      const isAqua  = AQUATIC.has(sp.speciesKey);
      const isSemi  = SEMI_AQUATIC.has(sp.speciesKey);
      // Raio seguro das 4 vilas dos biomas: ZERO spawn de predadores ou Alfas dentro de safeRadius!
      if ((PREDATOR_TERRITORIAL.has(sp.speciesKey) || sp.stage === 'alfa') && isInVillageSafeZone(tx, ty, seed)) continue;

      if (!isFlyer) {
        if (!isAqua && !isSemi && (cell.water || cell.shallow || isDeepWaterCell(cell) || isShallowWaterCell(cell))) continue;
        if (!canDinoStandAt(sp.speciesKey, tx + 0.5, ty + 0.5, getDinoFootRadius(speciesId))) continue;
      }
      // Distância mínima ampliada (6.2 tiles) entre núcleos para acabar com superlotação
      if (dinos.some((d) => Math.hypot(d.x - (tx + 0.5), d.y - (ty + 0.5)) < 6.2)) continue;

      const isAlfaStage = sp.stage === 'alfa';
      const variant = rollRareVariant(isAlfaStage, cell.biome);
      const grpCfg = SPECIES_GROUP_CONFIG[sp.speciesKey] || null;
      const isPackSpecies = Boolean(grpCfg && grpCfg.kind === 'pack');
      const isHerdSpecies = Boolean((grpCfg && grpCfg.kind === 'herd') || HERBIVORE_HERD.has(sp.speciesKey));
      const herdId = isPackSpecies
        ? `pack_${chunk.cx}_${chunk.cy}_${groupsSpawned}`
        : isHerdSpecies
          ? `herd_${chunk.cx}_${chunk.cy}_${groupsSpawned}`
          : null;
      dinos.push(makeDinoObj(speciesId, variant, tx, ty, {
        herdId,
        herdX: tx + 0.5,
        herdY: ty + 0.5
      }));
      groupsSpawned += 1;

      // Matilhas (Compsognato 3-5, Raptors 2-4) e Manadas (Parassaurolofo/Iguanodonte 2-4, Paquicefalossauro/Estegossauro 2-3, Tricerátops família)
      if (dinos.length < maxChunkDinos && !isAqua && !isFlyer && (grpCfg || herdId || (sp.stage !== 'filhote' && rng() < 0.34))) {
        const babyId = getBabyStageId(speciesId);
        const adultId = getNormalAdultStageId(speciesId);
        const juvId = getJuvenileStageId(speciesId);
        const desiredTotal = grpCfg
          ? (grpCfg.min + Math.floor(rng() * (grpCfg.max - grpCfg.min + 1)))
          : 2;
        const groupOffsets = [[2, 1], [-2, 1], [1, -2], [-1, 2], [2, -1], [-2, -1], [0, 2], [0, -2], [3, 0], [-3, 0], [1, 2], [-1, -2]];
        let added = 0;
        const needExtra = Math.max(1, desiredTotal - 1);
        for (let oi = 0; oi < groupOffsets.length && added < needExtra && dinos.length < maxChunkDinos; oi++) {
          const [hdx, hdy] = groupOffsets[oi];
          const hlx = lx + hdx;
          const hly = ly + hdy;
          if (hlx < 1 || hlx >= CHUNK_SIZE - 1 || hly < 1 || hly >= CHUNK_SIZE - 1) continue;
          const htx = ox + hlx;
          const hty = oy + hly;
          if (isTooCloseForWildSpawn(htx, hty)) continue;
          const hc = chunk.cells[hly][hlx];
          if (hc.solid || hc.water || hc.shallow || hc.biome === 'camp') continue;
          let companionId;
          if (isPackSpecies) {
            const roll = rng();
            companionId = sp.stage === 'filhote'
              ? (roll < 0.55 ? babyId : juvId)
              : (roll < 0.45 ? adultId : roll < 0.80 ? juvId : babyId);
          } else if (grpCfg && grpCfg.family) {
            // Tricerátops: família com adulto + jovens/filhotes
            if (added === 0 && sp.stage !== 'adulto' && sp.stage !== 'alfa') companionId = adultId;
            else companionId = rng() < 0.55 ? juvId : babyId;
          } else if (herdId) {
            if (sp.stage === 'filhote') {
              companionId = rng() < 0.72 ? adultId : juvId;
            } else if (sp.stage === 'jovem') {
              const roll = rng();
              companionId = roll < 0.48 ? adultId : roll < 0.76 ? juvId : babyId;
            } else {
              companionId = rng() < 0.56 ? juvId : babyId;
            }
          } else {
            companionId = rng() < 0.55 ? juvId : babyId;
          }
          if (!canDinoStandAt(SPECIES_MAP[companionId].speciesKey, htx + 0.5, hty + 0.5, getDinoFootRadius(companionId))) continue;
          if (dinos.some((d) => Math.hypot(d.x - (htx + 0.5), d.y - (hty + 0.5)) < 1.55)) continue;
          dinos.push(makeDinoObj(companionId, null, htx, hty, {
            herdId,
            herdX: tx + 0.5,
            herdY: ty + 0.5,
            homeX: tx + 0.5,
            homeY: ty + 0.5
          }));
          added += 1;
        }
      }
    }

    // 3. Passagem aquática leve (no máximo 1 Plesiossauro/Ictiossauro em chunks com rio/lago se houver vaga)
    if (dinos.length < maxChunkDinos && rng() < 0.62) {
      const waterTiles = [];
      for (let ly = 1; ly < CHUNK_SIZE - 1; ly += 2) {
        for (let lx = 1; lx < CHUNK_SIZE - 1; lx += 2) {
          const wc = chunk.cells[ly][lx];
          const wtx = ox + lx;
          const wty = oy + ly;
          if (wc.water && wc.biome !== 'volcano' && wc.biome !== 'camp' && !isTooCloseForWildSpawn(wtx, wty) && (!requireOffscreen || isTileOffscreen(wtx, wty, 1))) {
            waterTiles.push([wtx, wty]);
          }
        }
      }
      if (waterTiles.length >= 3) {
        const [atx, aty] = waterTiles[(rng() * waterTiles.length) | 0];
        if (!dinos.some((d) => Math.hypot(d.x - (atx + 0.5), d.y - (aty + 0.5)) < 5.0)) {
          const aTier = pickStageTier(Math.hypot(atx, aty), 'swamp', rng, false);
          const aquaPool = aTier === 'near' ? [7, 28] : aTier === 'mid' ? [8, 29] : [9, 29];
          const aSpId = aquaPool[(rng() * aquaPool.length) | 0];
          dinos.push(makeDinoObj(aSpId, rollRareVariant(false), atx, aty));
        }
      }
    }
    return dinos;
  }

  let respawnCooldown = 20; // Cooldown longo entre respawns dinâmicos nas bordas fora da tela

  function tryOffscreenEdgeRespawn(dt, camCx, camCy) {
    if (!state.started || mode !== 'EXPLORE') return;
    respawnCooldown -= dt;
    if (respawnCooldown > 0) return;
    respawnCooldown = 22 + Math.random() * 14; // Cooldown de 22–36s entre respawns
    if (getActiveWildDinos().length >= MAX_ACTIVE_WILD_DINOS) return;

    // Escolhe apenas chunks da borda externa (fora da tela do jogador)
    const edgeChunks = [];
    for (const ch of chunkCache.values()) {
      if ((Math.abs(ch.cx - camCx) === 1 || Math.abs(ch.cy - camCy) === 1) && ch.dinos.length < 2) {
        edgeChunks.push(ch);
      }
    }
    if (edgeChunks.length === 0) return;
    const chosen = edgeChunks[(Math.random() * edgeChunks.length) | 0];
    const fresh = spawnChunkDinos(chosen, true);
    if (fresh.length > 0) {
      chosen.dinos.push(fresh[0]);
    }
  }

  // Árvores, troncos caídos e tocos derrubáveis com o Machado (árvore -> toco sólido na base; toco/tronco caído -> limpa o caminho + Madeira)
  const CHOPPABLE_PROPS = new Set([
    'tree_leaf', 'tree_broad', 'tree_oak', 'tree_birch', 'tree_pine', 'tree_palm',
    'tree_fern', 'tree_fern_giant', 'tree_giant', 'tree_willow', 'tree_dead', 'fallen_log', 'stump',
    'canion_arvore_1', 'canion_arvore_2', 'mistico_arvore_1', 'mistico_arvore_2', 'mistico_tronco',
    'mangue_arvore_1', 'mangue_arvore_2', 'mangue_tronco'
  ]);
  const TREE_REGROW_CYCLES = 2.5;
  const chopProgressMap = new Map(); // key "tx,ty" -> { hits, maxHits, shakeT }
  const mineProgressMap = new Map(); // key "tx,ty" -> { hits, maxHits, shakeT, flashT, kind }
  let mineBumpCooldown = 0; // Impede que segurar tecla direcional contra um veio de âmbar aplique múltiplos golpes em 1 único toque

  // Durabilidade de mineração em múltiplos golpes antes de desaparecer do mapa (compatível com upgrades de ferramenta)
  function getResourceMaxHits(kind) {
    const toolsLv = (state.upgrades && state.upgrades.tools) || 0;
    if (kind === 'boulder') return Math.max(2, 3 - (toolsLv >= 2 ? 1 : 0)); // Pedra: 3 golpes padrão (mín. 2)
    if (kind === 'dig_spot') return Math.max(2, 4 - Math.min(2, toolsLv)); // Fóssil: 4 golpes padrão
    if (kind === 'amber_rock' || kind === 'amber_node' || kind === 'amber_crater') return Math.max(2, 4 - Math.min(2, toolsLv)); // Veio de âmbar: 4 golpes padrão
    return 3;
  }

  // Aplica 1 golpe de picareta com tremor, flash de impacto e poucas partículas leves; só quebra quando vida chega a 0
  function hitBreakableResourceAt(tx, ty, kind) {
    const key = `${tx},${ty}`;
    const maxHits = getResourceMaxHits(kind);
    const rec = mineProgressMap.get(key) || { hits: 0, maxHits, shakeT: 0, flashT: 0, kind };
    rec.hits += 1;
    rec.maxHits = maxHits;
    rec.shakeT = 0.28;
    rec.flashT = 0.13;
    rec.kind = kind;
    mineProgressMap.set(key, rec);

    explorerState.triggerAction('dig', 0.36);

    const isAmber = kind === 'amber_rock' || kind === 'amber_node' || kind === 'amber_crater';
    const isFossil = kind === 'dig_spot';
    const pxW = tx * TILE_SIZE + 16;
    const pyW = ty * TILE_SIZE + 18;
    for (let i = 0; i < 4; i++) {
      stepFx.push({
        kind: isAmber && i % 2 === 0 ? 'sparkle' : 'dirt',
        x: pxW + (Math.random() - 0.5) * 10,
        y: pyW + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 46,
        vy: -22 - Math.random() * 20,
        t: 0,
        dur: 0.24 + Math.random() * 0.10,
        col: isAmber
          ? (i % 2 === 0 ? '#F4C44E' : '#7E7266')
          : isFossil
            ? (i % 2 === 0 ? '#EAE0C6' : '#8E7354')
            : (i % 2 === 0 ? '#B2AEA2' : '#6A665E')
      });
    }
    if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);

    if (rec.hits < rec.maxHits) {
      Sound.pickaxe();
      const label = isAmber ? 'veio de âmbar' : isFossil ? 'fóssil' : 'pedra';
      showToast(`⛏ Minerando ${label} (${rec.hits}/${rec.maxHits})...`);
      return { broken: false, hits: rec.hits, maxHits: rec.maxHits };
    }

    mineProgressMap.delete(key);
    return { broken: true, hits: rec.hits, maxHits: rec.maxHits };
  }

  function getCurrentDayCycleFloat() {
    return (state.dayCycles || 0) + ((animTick + dayTimeOffset) / DAY_CYCLE_DURATION);
  }

  function buildChunk(cx, cy) {
    const ox = cx * CHUNK_SIZE;
    const oy = cy * CHUNK_SIZE;
    const cells = [];
    const solid = [];
    const props = [];
    const curCycle = getCurrentDayCycleFloat();
    const choppedMap = (state.choppedTrees && typeof state.choppedTrees === 'object') ? state.choppedTrees : {};

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      const rowC = [];
      const rowS = [];
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = ox + lx;
        const ty = oy + ly;
        const cell = sampleWorldTile(tx, ty);
        const cKey = `${tx},${ty}`;
        if (cell.prop && BREAKABLE_RESOURCE_PROPS.has(cell.prop.kind) && isPropBrokenAt(tx, ty)) {
          cell.prop = null;
          cell.amberKey = null;
          cell.digKey = null;
          cell.poiKind = null;
          cell.poiKey = null;
        }
        const foragedTimersMap = (state.foragedTimers && typeof state.foragedTimers === 'object') ? state.foragedTimers : null;
        if (foragedTimersMap && Object.prototype.hasOwnProperty.call(foragedTimersMap, cKey) && (state.worldPlaySec || 0) - foragedTimersMap[cKey] >= FORAGE_REGROW_SEC) {
          delete foragedTimersMap[cKey];
          if (Array.isArray(state.foragedSpots)) {
            const fIdx = state.foragedSpots.indexOf(cKey);
            if (fIdx >= 0) state.foragedSpots.splice(fIdx, 1);
          }
          const freshF = sampleWorldTile(tx, ty);
          cell.prop = freshF.prop;
          cell.forageKey = freshF.forageKey || null;
          cell.forageKind = freshF.forageKind || null;
        }
        const treeTimersMap = (state.choppedTreeTimers && typeof state.choppedTreeTimers === 'object') ? state.choppedTreeTimers : null;
        if (cell.prop && CHOPPABLE_PROPS.has(cell.prop.kind) && Object.prototype.hasOwnProperty.call(choppedMap, cKey)) {
          const rawStamp = choppedMap[cKey];
          const fullyCleared = typeof rawStamp === 'number' && rawStamp < 0;
          const stamped = Math.abs(Number(rawStamp) || 0);
          const secElapsed = treeTimersMap && Object.prototype.hasOwnProperty.call(treeTimersMap, cKey)
            ? ((state.worldPlaySec || 0) - treeTimersMap[cKey])
            : -1;
          if (secElapsed >= TREE_REGROW_SEC || curCycle - stamped >= TREE_REGROW_CYCLES) {
            delete choppedMap[cKey];
            if (treeTimersMap) delete treeTimersMap[cKey];
          } else if (fullyCleared || cell.prop.kind === 'fallen_log' || cell.prop.kind === 'stump') {
            cell.solid = false;
            cell.prop = null;
          } else {
            cell.prop = { kind: 'stump', tx, ty, v: cell.prop.v || 0, theme: cell.prop.theme };
            cell.solid = true;
          }
        }
        cell.solid = isCellSolidByRule(cell);
        rowC.push(cell);
        rowS.push(cell.solid);
        if (cell.prop) props.push(cell.prop);
      }
      cells.push(rowC);
      solid.push(rowS);
    }

    // Injeta Estruturas/POIs procedurais raros e determinísticos por chunk/seed (longe de 0,0 e fora de grade)
    injectChunkProceduralPoi(cx, cy, ox, oy, cells, solid, props);

    let hasAnimGround = false;
    const lavaCells = [];
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const cc = cells[ly][lx];
        if (ANIMATED_GROUND_IDS.has(cc.ground)) hasAnimGround = true;
        if (cc.lava) lavaCells.push([lx, ly]);
      }
    }
    const chunk = { cx, cy, cells, solid, props, lavaCells, canvases: null, dinos: [] };
    const seedSurf = getWorldSeed();
    if (bakedChunkSurfaceSeed !== seedSurf) {
      bakedChunkSurfaceSeed = seedSurf;
      bakedChunkSurfaceCache.clear();
    }
    const surfKey = `${seedSurf}:${cx},${cy}`;
    if (bakedChunkSurfaceCache.has(surfKey)) {
      const cachedSurfs = bakedChunkSurfaceCache.get(surfKey);
      bakedChunkSurfaceCache.delete(surfKey);
      bakedChunkSurfaceCache.set(surfKey, cachedSurfs);
      chunk.canvases = cachedSurfs;
    } else {
      const cv0 = bakeChunkCanvas(chunk, 0);
      const cv1 = hasAnimGround ? bakeChunkCanvas(chunk, 1) : cv0;
      chunk.canvases = [cv0, cv1];
      bakedChunkSurfaceCache.set(surfKey, chunk.canvases);
      if (bakedChunkSurfaceCache.size > MAX_BAKED_CHUNK_SURFACES) {
        bakedChunkSurfaceCache.delete(bakedChunkSurfaceCache.keys().next().value);
      }
    }
    chunk.dinos = spawnChunkDinos(chunk);
    return chunk;
  }

  const POI_META = {
    hot_spring:     { markerType: 'spring',   name: 'Fonte Termal' },
    amber_crater:   { markerType: 'crater',   name: 'Depósito de Âmbar' }
  };

  function injectChunkProceduralPoi(cx, cy, ox, oy, cells, solid, props) {
    const centerDist = Math.hypot(ox + CHUNK_SIZE / 2, oy + CHUNK_SIZE / 2);
    if (centerDist < 20) return; // Sempre longe do Acampamento Base (0, 0)

    const seed = getWorldSeed();
    const roll = hashInt2(cx * 31 + 7, cy * 47 + 13, (seed ^ 0x5A17) >>> 0);
    if (roll > 0.11) return; // Raro e orgânico (~11% dos chunks distantes)

    // Posição fora de grade dentro do chunk (margem de 3 tiles)
    const lx = 3 + Math.floor(hashInt2(cx + 19, cy - 11, seed + 101) * (CHUNK_SIZE - 6));
    const ly = 3 + Math.floor(hashInt2(cx - 23, cy + 29, seed + 211) * (CHUNK_SIZE - 6));
    const cell = cells[ly] && cells[ly][lx];
    if (!cell || cell.water || cell.shallow || cell.lava || cell.biome === 'camp' || cell.biome === 'badlands' || cell.villageId) return;
    if (getVillageNearClearance(ox + lx, oy + ly, seed)) return;
    if (cell.ground === 14) return;
    if (cell.prop && (cell.prop.kind === 'mountain' || cell.prop.kind === 'mountain_blocker' || cell.prop.kind === 'canion_montanha' || cell.prop.kind === 'canion_montanha_blocker' || cell.prop.kind === 'canion_arco' || cell.prop.kind === 'canion_arco_blocker')) return;

    const tx = ox + lx;
    const ty = oy + ly;
    const b = cell.biome;
    // Puzzle raro dos 3 Totens em clareiras abertas de Cânion (badlands), Deserto (canyon) ou Floresta (forest)
    const totemRoll = hashInt2(cx * 53 + 11, cy * 67 + 23, (seed ^ 0x707E) >>> 0);
    if ((b === 'badlands' || b === 'canyon' || b === 'forest') && centerDist >= 22 && totemRoll < 0.095) {
      if (lx >= 3 && lx <= CHUNK_SIZE - 4 && ly >= 3 && ly <= CHUNK_SIZE - 4) {
        let clear = true;
        for (let dyT = -2; dyT <= 2 && clear; dyT++) {
          for (let dxT = -2; dxT <= 2; dxT++) {
            const tc = cells[ly + dyT] && cells[ly + dyT][lx + dxT];
            if (!tc || tc.water || tc.shallow || tc.lava || tc.ground === 14 || tc.villageId) { clear = false; break; }
            if (tc.prop && (tc.prop.kind === 'mountain' || tc.prop.kind === 'mountain_blocker' || tc.prop.kind === 'canion_montanha' || tc.prop.kind === 'canion_montanha_blocker' || tc.prop.kind === 'canion_arco' || tc.prop.kind === 'canion_arco_blocker' || tc.prop.kind === 'camp_cabin')) {
              clear = false; break;
            }
          }
        }
        if (clear) {
          const pTx = ox + lx;
          const pTy = oy + ly;
          const puzzleId = `totem:${pTx},${pTy}`;
          const solution = [
            Math.floor(hashInt2(pTx, pTy, seed + 901) * 4) % 4,
            Math.floor(hashInt2(pTx, pTy, seed + 907) * 4) % 4,
            Math.floor(hashInt2(pTx, pTy, seed + 919) * 4) % 4
          ];
          const pTheme = BIOME_DEFS[b] ? BIOME_DEFS[b].theme : 'valley';
          const clearSlot = (clx, cly) => {
            const cRef = cells[cly][clx];
            if (cRef.prop) {
              const idx = props.indexOf(cRef.prop);
              if (idx >= 0) props.splice(idx, 1);
            }
            cRef.prop = null;
            cRef.solid = false;
            solid[cly][clx] = false;
          };
          const placeTotem = (dlx, dly, obj, isSolid) => {
            clearSlot(lx + dlx, ly + dly);
            cells[ly + dly][lx + dlx].prop = obj;
            cells[ly + dly][lx + dlx].solid = isSolid;
            solid[ly + dly][lx + dlx] = isSolid;
            props.push(obj);
          };
          placeTotem(0, 0, { kind: 'totem_pedestal', tx: pTx, ty: pTy, puzzleId, solution, biome: b, theme: pTheme }, true);
          placeTotem(-2, -1, { kind: 'totem_pillar', tx: pTx - 2, ty: pTy - 1, totemIndex: 0, puzzleId, solution, biome: b, theme: pTheme }, true);
          placeTotem(0, -2, { kind: 'totem_pillar', tx: pTx, ty: pTy - 2, totemIndex: 1, puzzleId, solution, biome: b, theme: pTheme }, true);
          placeTotem(2, -1, { kind: 'totem_pillar', tx: pTx + 2, ty: pTy - 1, totemIndex: 2, puzzleId, solution, biome: b, theme: pTheme }, true);
          placeTotem(0, 2, { kind: 'totem_clue', tx: pTx, ty: pTy + 2, puzzleId, solution, biome: b, theme: pTheme }, false);
          return;
        }
      }
    }

    const subRoll = hashInt2(tx, ty, seed + 307);
    if (!(b === 'canyon' && centerDist >= 32 && subRoll < 0.28)) return;
    const poiKind = 'amber_crater';

    const poiKey = `${poiKind}:${tx},${ty}`;
    const alreadyLooted = Array.isArray(state.lootedPois) && state.lootedPois.includes(poiKey);
    const brokenHere = isPropBrokenAt(tx, ty);
    const theme = BIOME_DEFS[b] ? BIOME_DEFS[b].theme : 'valley';

    // Crateras de âmbar (amber_crater) já mineradas/quebradas não reaparecem ao revisitar o chunk
    if (poiKind === 'amber_crater' && (alreadyLooted || brokenHere)) {
      return;
    }

    // Remove eventual prop anterior exatamente naquele tile para acomodar o POI limpo
    for (let i = props.length - 1; i >= 0; i--) {
      if (props[i].tx === tx && props[i].ty === ty) props.splice(i, 1);
    }

    const varBit = hashInt2(tx, ty, seed + 523) < 0.5 ? 0 : 1;
    const poiProp = {
      kind: poiKind,
      tx,
      ty,
      v: varBit | (alreadyLooted ? 2 : 0),
      theme,
      poiKey,
      poiType: poiKind
    };
    cell.prop = poiProp;
    cell.poiKind = poiKind;
    cell.poiKey = poiKey;
    cell.solid = isCellSolidByRule(cell);
    solid[ly][lx] = cell.solid;
    props.push(poiProp);
  }

  function prewarmAdjacentChunkSurface(px, py, dir) {
    const { cx, cy } = worldToChunk(Math.floor(px), Math.floor(py));
    const lx = Math.floor(px) - cx * CHUNK_SIZE;
    const ly = Math.floor(py) - cy * CHUNK_SIZE;
    let targetCx = cx;
    let targetCy = cy;
    if (dir === 'right' && lx >= CHUNK_SIZE - 5) targetCx = cx + 2;
    else if (dir === 'left' && lx <= 4) targetCx = cx - 2;
    else if (dir === 'down' && ly >= CHUNK_SIZE - 5) targetCy = cy + 2;
    else if (dir === 'up' && ly <= 4) targetCy = cy - 2;
    else return;
    const seedSurf = getWorldSeed();
    const surfKey = `${seedSurf}:${targetCx},${targetCy}`;
    if (bakedChunkSurfaceCache.has(surfKey)) return;
    const ox = targetCx * CHUNK_SIZE;
    const oy = targetCy * CHUNK_SIZE;
    const cells = [];
    let hasAnimGround = false;
    for (let y = 0; y < CHUNK_SIZE; y++) {
      const row = [];
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const c = sampleWorldTile(ox + x, oy + y);
        if (ANIMATED_GROUND_IDS.has(c.ground)) hasAnimGround = true;
        row.push(c);
      }
      cells.push(row);
    }
    const fakeChunk = { cx: targetCx, cy: targetCy, cells };
    const cv0 = bakeChunkCanvas(fakeChunk, 0);
    const cv1 = hasAnimGround ? bakeChunkCanvas(fakeChunk, 1) : cv0;
    bakedChunkSurfaceCache.set(surfKey, [cv0, cv1]);
    if (bakedChunkSurfaceCache.size > MAX_BAKED_CHUNK_SURFACES) {
      bakedChunkSurfaceCache.delete(bakedChunkSurfaceCache.keys().next().value);
    }
  }

  function getChunk(cx, cy) {
    const key = chunkKey(cx, cy);
    let ch = chunkCache.get(key);
    if (!ch) {
      ch = buildChunk(cx, cy);
      chunkCache.set(key, ch);
    }
    return ch;
  }

  // Mantém apenas os 3x3 chunks ativos ao redor da câmera e atualiza exploração + marcadores do minimapa
  function ensureActiveChunks(camCx, camCy) {
    const active = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = getChunk(camCx + dx, camCy + dy);
        active.push(ch);
        if (state.started) {
          recordExploredChunk(ch.cx, ch.cy);
          if (!ch.poiScanned) {
            ch.poiScanned = true;
            for (const p of ch.props) {
              if (p.kind === 'nest') {
                const nestKey = `nest:${p.tx},${p.ty}`;
                if (!Array.isArray(state.lootedPois) || !state.lootedPois.includes(nestKey)) {
                  registerPoiMarker(p.hasGoldenEgg ? 'golden_nest' : 'nest', p.tx, p.ty);
                }
              } else if (p.kind === 'amber_node') {
                registerPoiMarker('amber', p.tx, p.ty);
              }
            }
          }
        }
      }
    }
    for (const [key, ch] of chunkCache.entries()) {
      if (Math.abs(ch.cx - camCx) > 1 || Math.abs(ch.cy - camCy) > 1) {
        chunkCache.delete(key);
      }
    }
    return active;
  }

  function getActiveWildDinos() {
    const list = [];
    for (const ch of chunkCache.values()) {
      for (const d of ch.dinos) list.push(d);
    }
    return list;
  }

  function removeWildDinoById(dinoId) {
    if (!dinoId) return;
    for (const ch of chunkCache.values()) {
      const idx = ch.dinos.findIndex((d) => d.id === dinoId);
      if (idx >= 0) {
        ch.dinos.splice(idx, 1);
        renderMinimap(true);
        return;
      }
    }
  }

  // IA ecológica aprofundada: ciclo circadiano com vigia noturno, rugido territorial de gigantes, proteção de filhotes, afinidade por espécie e migração para água rasa
  const SMALL_PREY_KEYS = new Set(['compsognato', 'parassaurolofo', 'triceratops', 'iguanodonte', 'paquicefalossauro']);
  const NOCTURNAL_EYE_KEYS = new Set(['velociraptor', 'dilofossauro', 'carnotauro']);
  const GIANT_TERRITORIAL_KEYS = new Set(['trex', 'giganotossauro']);
  const TERRITORIAL_HERBIVORE_KEYS = new Set(['therizinosaurus']);
  const CALM_GIANT_KEYS = new Set(['deinocheirus', 'braquiossauro']);
  const SKITTISH_KEYS = new Set(['triceratops', 'estegossauro', 'parassaurolofo', 'braquiossauro', 'compsognato', 'iguanodonte', 'paquicefalossauro', 'anquilossauro']);
  const GRAZE_PROPS = new Set(['grass_tuft', 'fern_ground', 'flower_bush', 'berry_bush', 'tree_broad', 'tree_oak', 'tree_fern', 'tree_willow', 'canion_mato_1', 'canion_mato_2', 'mistico_mato_1', 'mistico_mato_2', 'mangue_mato_1', 'mangue_mato_2']);
  const SWAY_TREES = new Set(['tree_giant', 'tree_leaf', 'tree_broad', 'tree_oak', 'tree_birch', 'tree_pine', 'tree_palm', 'tree_willow', 'tree_fern_giant', 'tree_dead', 'tree_fern', 'canion_arvore_1', 'canion_arvore_2', 'mistico_arvore_1', 'mistico_arvore_2', 'mangue_arvore_1', 'mangue_arvore_2']);
  const LOW_FLORA_SET = new Set(['grass_tuft', 'fern_ground', 'flower_bush', 'berry_bush', 'reeds', 'succulent', 'mushrooms', 'canion_mato_1', 'canion_mato_2', 'mistico_mato_1', 'mistico_mato_2', 'mistico_cogumelos', 'mangue_mato_1', 'mangue_mato_2']);
  const NO_ELLIPSE_SHADOW_VILLAGE_PNGS = new Set([
    'asteca_piramide', 'asteca_casa', 'asteca_templo_menor', 'asteca_oca', 'asteca_mercado', 'asteca_fonte', 'asteca_plantacao', 'asteca_suprimentos',
    'oasis_tenda', 'oasis_casa', 'oasis_bazar', 'oasis_poco', 'oasis_jarros',
    'glacial_cabana', 'glacial_iglu', 'glacial_lenha', 'glacial_treno', 'glacial_fogueira',
    'cinza_forja', 'cinza_bigorna', 'cinza_minerio', 'cinza_barris', 'cinza_ferramentas'
  ]);
  const CAMP_LARGE_CULL_KINDS = new Set([
    'mountain', 'canion_montanha', 'canion_arco', 'village_prop', 'camp_cabin', 'camp_lab', 'camp_clinic', 'camp_shop', 'tenda_grande', 'camp_tent', 'camp_tent_small'
  ]);
  function getLowFloraOrganicOffset(kind, tx, ty) {
    if (kind === 'mistico_mato_1' || kind === 'mistico_mato_2' || kind === 'mistico_cogumelos' || kind === 'canion_mato_1' || kind === 'canion_mato_2' || kind === 'mangue_mato_1' || kind === 'mangue_mato_2') {
      return {
        jx: Math.round((hashInt2(tx, ty, 9137) - 0.5) * 18),
        jy: Math.round((hashInt2(tx, ty, 9161) - 0.5) * 12)
      };
    }
    if (kind === 'mistico_arvore_1' || kind === 'mistico_arvore_2' || kind === 'mangue_arvore_1' || kind === 'mangue_arvore_2') {
      return {
        jx: Math.round((hashInt2(tx, ty, 9187) - 0.5) * 12),
        jy: Math.round((hashInt2(tx, ty, 9199) - 0.5) * 8)
      };
    }
    if (kind === 'mangue_nenufar') {
      return {
        jx: Math.round((hashInt2(tx, ty, 9221) - 0.5) * 6),
        jy: Math.round((hashInt2(tx, ty, 9227) - 0.5) * 6)
      };
    }
    return { jx: 0, jy: 0 };
  }
  const dynamicTracks = []; // Pegadas temporárias proporcionais deixadas por dinossauros em movimento
  const explorerTracks = []; // Pegadas discretas do Explorador em areia, neve e terra/lama
  const MAX_EXPLORER_TRACKS = 48;
  let explorerTrackDist = 0;
  let explorerTrackSide = 1;
  let lastExplorerTrackX = null;
  let lastExplorerTrackY = null;

  function pushExplorerTrack(footPxX, footPxY, dir, ground) {
    // Superfícies marcáveis: areia clara (29), areia vermelha (11), neve (33), terra/lama (2, 19, 23)
    if (ground !== 29 && ground !== 11 && ground !== 33 && ground !== 2 && ground !== 19 && ground !== 23) return;
    explorerTrackSide = -explorerTrackSide;
    const isHoriz = dir === 'left' || dir === 'right';
    const ox = isHoriz ? 0 : explorerTrackSide * 3.0;
    const oy = isHoriz ? explorerTrackSide * 2.5 : 0;
    explorerTracks.push({
      x: Math.round(footPxX + ox),
      y: Math.round(footPxY + oy),
      dir: dir || 'down',
      ground,
      t: 0,
      dur: 7.5
    });
    if (explorerTracks.length > MAX_EXPLORER_TRACKS) explorerTracks.shift();
  }
  const herdWaterSchedules = new Map(); // Controle periódico de migração hídrica por manada (volátil, nunca salvo em dinodex_save_v3)

  function findNearestShallowWaterBank(originX, originY, maxRadius = 11) {
    const ox = Math.floor(originX);
    const oy = Math.floor(originY);
    let best = null;
    let bestDistSq = maxRadius * maxRadius + 1;
    for (let dy = -maxRadius; dy <= maxRadius; dy++) {
      for (let dx = -maxRadius; dx <= maxRadius; dx++) {
        const dSq = dx * dx + dy * dy;
        if (dSq >= bestDistSq) continue;
        const tx = ox + dx;
        const ty = oy + dy;
        if (Math.hypot(tx + 0.5, ty + 0.5) < 8.6) continue;
        const c = getWorldTileData(tx, ty);
        if (!c || isDeepWaterCell(c) || c.lava) continue;
        // Margem de água rasa transitável ou terra imediatamente adjacente à água rasa (nunca água profunda!)
        if (isShallowWaterCell(c) && canDinoStandAt('triceratops', tx + 0.5, ty + 0.5, 0.35)) {
          best = { bankX: tx + 0.5, bankY: ty + 0.5, waterX: tx + 0.5, waterY: ty + 0.5 };
          bestDistSq = dSq;
          continue;
        }
        if (!c.water && canDinoStandAt('triceratops', tx + 0.5, ty + 0.5, 0.35)) {
          for (const [nx, ny] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const wc = getWorldTileData(tx + nx, ty + ny);
            if (wc && isShallowWaterCell(wc)) {
              best = { bankX: tx + 0.5, bankY: ty + 0.5, waterX: tx + nx + 0.5, waterY: ty + ny + 0.5 };
              bestDistSq = dSq;
              break;
            }
          }
        }
      }
    }
    return best;
  }

  function isPlayerInCover() {
    const c = getWorldTileData(state.player.x, state.player.y);
    if (!c || !c.prop) return false;
    return c.prop.kind === 'grass_tuft' || c.prop.kind === 'fern_ground' || c.prop.kind === 'flower_bush' || c.prop.kind === 'berry_bush' || c.prop.kind === 'reeds' || c.prop.kind === 'succulent';
  }

  function getStealthDetectMult() {
    const base = !explorerState.isStealth()
      ? (explorerState.isSprinting() ? 1.25 : 1.0)
      : (isPlayerInCover() ? 0.34 : 0.52);
    return Number((base * getWeatherStealthFactor()).toFixed(3));
  }

  function getTrackStrideFor(speciesId, scale) {
    const sp = SPECIES_MAP[speciesId];
    const stg = sp ? sp.stage : 'jovem';
    if (stg === 'filhote') return Math.max(0.52, scale * 0.85);
    if (stg === 'jovem') return Math.max(0.76, scale * 0.76);
    return Math.max(0.96, Math.min(1.55, scale * 0.64));
  }

  function pushDynamicTrack(dino) {
    const sp = SPECIES_MAP[dino.speciesId];
    if (!sp || FLYING.has(sp.speciesKey) || AQUATIC.has(sp.speciesKey)) return;
    const tx = Math.floor(dino.x);
    const ty = Math.floor(dino.y);
    const c = getWorldTileData(tx, ty);
    if (!c || c.water || c.lava) return;
    // Deixa pegadas visíveis em neve, areia, lama do pântano, terra batida, cânion e grama (Pradaria/Floresta) para TODOS os estágios!
    const isGrass = c.ground === 0 || c.ground === 24;
    const trackable = isGrass || c.ground === 2 || c.ground === 29 || c.ground === 11 || c.ground === 19 || c.ground === 23 || c.ground === 33 || c.ground === 21 || c.ground === 1;
    if (!trackable) return;
    const rawScale = typeof dino.scale === 'number' ? dino.scale : getDinoVisualScale(dino.speciesId);
    const stageScale = sp.stage === 'filhote'
      ? Math.max(0.56, Math.min(0.84, rawScale * 0.96))
      : sp.stage === 'jovem'
        ? Math.max(0.98, Math.min(1.28, rawScale * 0.98))
        : Math.max(1.38, Math.min(2.35, rawScale * 1.02));
    const angle = Math.atan2(dino.vy || 0, dino.vx || (dino.faceRight ? 1 : -1));
    dino._trackFootSide = -(dino._trackFootSide || 1);
    const sideOff = dino._trackFootSide * Math.max(2.2, Math.min(8.5, 2.7 * stageScale));
    const px = dino.x * TILE_SIZE + Math.cos(angle + Math.PI / 2) * sideOff;
    const py = dino.y * TILE_SIZE + 10 + Math.sin(angle + Math.PI / 2) * (sideOff * 0.65);
    dynamicTracks.push({
      x: px,
      y: py,
      scale: stageScale,
      stage: sp.stage,
      snow: c.ground === 33,
      grass: isGrass,
      forest: c.ground === 24,
      angle,
      pred: Boolean(dino.isPredator || sp.type === 'fogo' || CARNIVORE_DIET.has(sp.speciesKey)),
      speciesName: sp.speciesName,
      stageLabel: sp.stageLabel,
      t: 0,
      dur: typeof dino.dur === 'number' ? dino.dur : (10 + Math.random() * 4)
    });
    if (dynamicTracks.length > 110) dynamicTracks.shift();
  }

  // Atualiza orientação horizontal com limiar global |vx| > 0.15, bloqueio em sleep/rest e cooldown anti-jitter
  function updateDinoFacing(d, { dxPx = null, realVx = null, vx = null, force = false } = {}) {
    if (!d) return;
    if (!force && (d.aiState === 'sleep' || d.aiState === 'rest')) return;
    const sp = SPECIES_MAP[d.speciesId];
    const isGiant = Boolean((sp && sp.speciesKey === 'braquiossauro') || (d.scale || 1) >= 2.2);
    const dxThresh = isGiant ? 14 : 8;
    const vxThresh = 0.15;
    const cooldownDur = isGiant ? 0.30 : 0.22;
    let desired = null;
    if (realVx !== null && Number.isFinite(realVx)) {
      if (Math.abs(realVx) > vxThresh) desired = realVx > 0;
    } else if (dxPx !== null && Number.isFinite(dxPx) && Math.abs(dxPx) > dxThresh) {
      desired = dxPx > 0;
    } else if (vx !== null && Number.isFinite(vx) && Math.abs(vx) > vxThresh) {
      desired = vx > 0;
    }
    if (desired === null || desired === Boolean(d.faceRight)) return;
    if (!force && (d._facingCooldown || 0) > 0) return;
    d.faceRight = desired;
    d._facingCooldown = cooldownDur;
  }

  // Escolhe uma direção livre ao redor do dino para quebrar loops de colisão/patrulha (ou se afastar de avoidPos)
  function pickFreePatrolDirection(d, avoidPos = null) {
    const sp = SPECIES_MAP[d.speciesId];
    if (!sp) return null;
    const curAng = (Math.abs(d.vx || 0) > 0.01 || Math.abs(d.vy || 0) > 0.01) ? Math.atan2(d.vy, d.vx) : null;
    const seedW = getWorldSeed();
    const isHostileDino = d.isPredator || sp.stage === 'alfa';
    let bestAng = null;
    let bestScore = -Infinity;
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI) / 6;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      let ok = true;
      for (const distCheck of [1.4, 2.5]) {
        const cx = d.x + cos * distCheck;
        const cy = d.y + sin * distCheck;
        if (Math.hypot(cx, cy) < 15.0 || isInCampBounds(Math.floor(cx), Math.floor(cy))) { ok = false; break; }
        const vBlock = isHostileDino ? isInVillageSafeZone(cx, cy, seedW) : getVillageNearClearance(cx, cy, seedW);
        if (vBlock || !canDinoStandAt(sp.speciesKey, cx, cy, d.footRadius)) { ok = false; break; }
      }
      if (!ok) continue;
      let score = Math.random() * 0.25;
      if (avoidPos) {
        const awayX = d.x - avoidPos.x;
        const awayY = d.y - avoidPos.y;
        const awayLen = Math.hypot(awayX, awayY) || 1;
        score += (cos * (awayX / awayLen) + sin * (awayY / awayLen)) * 2.5;
      } else if (curAng !== null) {
        const dot = Math.cos(ang - curAng);
        if (dot > 0.7) score -= 1.2;       // Penaliza insistir na direção bloqueada
        else if (dot < -0.85) score -= 0.6; // Penaliza ping-pong exato de 180°
      }
      if (score > bestScore) {
        bestScore = score;
        bestAng = ang;
      }
    }
    return bestAng;
  }

  function updateWildDinos(dt, playerX, playerY) {
    if (encounterCooldown > 0) encounterCooldown = Math.max(0, encounterCooldown - dt);
    // Atualiza tempo de vida das pegadas temporárias dos dinos e do Explorador
    for (let i = dynamicTracks.length - 1; i >= 0; i--) {
      dynamicTracks[i].t += dt;
      if (dynamicTracks[i].t >= dynamicTracks[i].dur) dynamicTracks.splice(i, 1);
    }
    for (let i = explorerTracks.length - 1; i >= 0; i--) {
      explorerTracks[i].t += dt;
      if (explorerTracks[i].t >= explorerTracks[i].dur) explorerTracks.splice(i, 1);
    }
    if (mode === 'EXPLORE' && state.started) {
      if (lastExplorerTrackX === null || lastExplorerTrackY === null) {
        lastExplorerTrackX = playerX;
        lastExplorerTrackY = playerY;
      } else {
        const dMoved = Math.hypot(playerX - lastExplorerTrackX, playerY - lastExplorerTrackY);
        if (dMoved > 2.5) {
          // Teleporte/reset: apenas ressincroniza sem deixar rastro
          explorerTrackDist = 0;
          lastExplorerTrackX = playerX;
          lastExplorerTrackY = playerY;
        } else if (dMoved > 0.001) {
          explorerTrackDist += dMoved;
          lastExplorerTrackX = playerX;
          lastExplorerTrackY = playerY;
          if (explorerTrackDist >= 0.48) {
            explorerTrackDist = Math.min(0.47, explorerTrackDist - 0.48);
            const eCell = getWorldTileData(Math.round(playerX), Math.round(playerY));
            if (eCell && !eCell.water && !eCell.lava) {
              pushExplorerTrack(playerX * TILE_SIZE + 16, playerY * TILE_SIZE + 29, state.player.dir, eCell.ground);
            }
          }
        }
      }
    }
    if (mode !== 'EXPLORE' || !state.started) return;

    const pCenterX = playerX + 0.5;
    const pCenterY = playerY + 0.5;
    const playerOutsideCamp = !isInCampBounds(Math.floor(playerX), Math.floor(playerY)) && Math.hypot(pCenterX, pCenterY) > 13.0;
    const isStealth = explorerState.isStealth();
    const inStealthCover = isStealth && isPlayerInCover();
    const detectMult = getStealthDetectMult();
    const playerRunning = !isStealth && (moveState.moving || moveState.heldDirs.length > 0);
    const playerSprinting = !isStealth && explorerState.isSprinting() && (moveState.moving || moveState.heldDirs.length > 0);
    const allActive = getActiveWildDinos();
    const isRaining = weatherState.rainIntensity > 0.25;
    const dayInfo = getTimeOfDayInfo();
    const isNight = dayInfo.phase === 'night';
    const isDusk = dayInfo.phase === 'dusk';
    const activeLeadComp = getActiveLeadCompanion();
    const leadCompSpKey = activeLeadComp && SPECIES_MAP[activeLeadComp.speciesId]
      ? SPECIES_MAP[activeLeadComp.speciesId].speciesKey
      : null;

    // 1. Mapeia manadas herbívoras, elege 1 adulto de vigia noturno apenas em manadas grandes (>=3), mapeia ninhos ameaçados e registra posição pré-frame
    const LARGE_HERBIVORE_KEYS = new Set(['triceratops', 'estegossauro', 'anquilossauro', 'braquiossauro', 'iguanodonte', 'parassaurolofo']);
    const threatenedNests = [];
    if (playerOutsideCamp && !inStealthCover) {
      for (const ch of chunkCache.values()) {
        for (const p of ch.props) {
          if (p.kind !== 'nest') continue;
          const nd = Math.hypot(p.tx + 0.5 - pCenterX, p.ty + 0.5 - pCenterY);
          const nestWarnR = (playerSprinting ? 5.2 : isStealth ? 2.1 : 4.1) * getWeatherStealthFactor();
          if (nd < nestWarnR) {
            threatenedNests.push({ x: p.tx + 0.5, y: p.ty + 0.5, speciesId: p.guardSpeciesId });
          }
        }
      }
    }

    const findTreeShelterNear = (cx, cy, speciesId = null, scale = null) => {
      const bx = Math.floor(cx);
      const by = Math.floor(cy);
      let best = null;
      let bestD = 99;
      for (let dy = -5; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
          const distT = Math.hypot(dx, dy);
          if (distT > 5.2 || distT >= bestD) continue;
          const tc = getWorldTileData(bx + dx, by + dy);
          if (!tc || !tc.prop || !SWAY_TREES.has(tc.prop.kind)) continue;
          // Escolhe tile seco livre afastado o suficiente do tronco para o sprite deitado não atravessar a árvore
          for (const [ox, oy] of [[0, 2], [2, 0], [-2, 0], [0, -2], [1, 2], [-1, 2], [0, 1], [1, 0], [-1, 0]]) {
            const sx = bx + dx + ox;
            const sy = by + dy + oy;
            const sc = getWorldTileData(sx, sy);
            if (!sc || sc.solid || sc.water || sc.shallow || sc.lava) continue;
            if (speciesId !== null && !canDinoSleepAt(speciesId, sx + 0.5, sy + 0.5, scale)) continue;
            bestD = distT;
            best = { x: sx + 0.5, y: sy + 0.5 };
            break;
          }
        }
      }
      return best;
    };

    const herdMembers = new Map();
    for (const d of allActive) {
      d._prevX = d.x;
      d._prevY = d.y;
      d.isNightWatch = false;
      d.affinityCalm = false;
      if (d.roarCooldown > 0) d.roarCooldown = Math.max(0, d.roarCooldown - dt);
      if (d.roarTimer > 0) d.roarTimer = Math.max(0, d.roarTimer - dt);
      if (d.herdId && d.isHerbivoreHerd) {
        if (!herdMembers.has(d.herdId)) herdMembers.set(d.herdId, []);
        herdMembers.get(d.herdId).push(d);
      }
    }

    for (const [hid, members] of herdMembers.entries()) {
      // Elege 1 adulto de vigia noturno apenas em manadas maiores (>= 3 membros); demais herbívoros dormem (Zzz) à noite
      if (isNight && members.length >= 3) {
        let watcher = null;
        for (const m of members) {
          const msp = SPECIES_MAP[m.speciesId];
          if (msp.stage === 'filhote') continue;
          if (!watcher || m.scale > watcher.scale) watcher = m;
        }
        if (!watcher) watcher = members[0];
        watcher.isNightWatch = true;
      }

      // Agenda migração periódica da manada para beber na margem de água rasa durante dia/entardecer
      let sched = herdWaterSchedules.get(hid);
      if (!sched) {
        sched = { timer: 24 + (members[0].phase * 9) % 24, active: false, bankX: 0, bankY: 0, waterX: 0, waterY: 0, timeout: 0 };
        herdWaterSchedules.set(hid, sched);
      }
      if (isNight) {
        sched.active = false;
      } else if (sched.active) {
        sched.timeout -= dt;
        if (sched.timeout <= 0) {
          sched.active = false;
          sched.timer = 44 + Math.random() * 24;
        }
      } else {
        sched.timer -= dt;
        if (sched.timer <= 0) {
          const anchor = members[0];
          const bank = findNearestShallowWaterBank(anchor.herdX ?? anchor.homeX, anchor.herdY ?? anchor.homeY, 12);
          if (bank) {
            sched.active = true;
            sched.bankX = bank.bankX;
            sched.bankY = bank.bankY;
            sched.waterX = bank.waterX;
            sched.waterY = bank.waterY;
            sched.timeout = 15;
          } else {
            sched.timer = 28 + Math.random() * 18;
          }
        }
      }
    }
    if (herdWaterSchedules.size > 48) {
      for (const key of herdWaterSchedules.keys()) {
        if (!herdMembers.has(key)) herdWaterSchedules.delete(key);
      }
    }

    // 2. Coleta bandos que entraram em alerta de fuga (incluindo alertas do vigia noturno) e Filhotes ameaçados ou assustados
    const panickedHerds = new Set();
    const threatenedBabies = [];
    for (const d of allActive) {
      const sp = SPECIES_MAP[d.speciesId];
      const distP = Math.hypot(d.x - pCenterX, d.y - pCenterY);
      const sameSpeciesCalm = Boolean(leadCompSpKey && leadCompSpKey === sp.speciesKey);
      if (sameSpeciesCalm && distP < 6.5) d.affinityCalm = true;

      // Vigia noturno mantém raio de alerta ativo sobre a manada adormecida
      if (d.isNightWatch && d.herdId && playerOutsideCamp && !inStealthCover && !sameSpeciesCalm) {
        const watchRadius = (playerSprinting ? 6.4 : isStealth ? 2.4 : 5.0) * getWeatherStealthFactor();
        if (distP < watchRadius && (playerRunning || distP < 3.0)) {
          panickedHerds.add(d.herdId);
          d.alertTimer = Math.max(d.alertTimer || 0, 1.3);
        }
      }

      // Proteção de Filhotes: aproximar sem furtividade, correr perto ou assustar/alertar um Filhote aciona adultos próximos
      if (sp.stage === 'filhote' && playerOutsideCamp && !sameSpeciesCalm) {
        const threatRange = (playerSprinting ? 5.6 : inStealthCover ? 0.9 : isStealth ? 1.55 : 4.1) * getWeatherStealthFactor();
        if (distP < threatRange || d.aiState === 'flee' || d.alertTimer > 0) {
          if (distP < threatRange && d.aiState !== 'flee') {
            d.alertTimer = Math.max(d.alertTimer || 0, 1.0);
          }
          threatenedBabies.push({ speciesKey: sp.speciesKey, x: d.x, y: d.y, herdId: d.herdId });
        }
      }

      if (!d.isHerbivoreHerd || !d.herdId) continue;
      if (!sameSpeciesCalm && !inStealthCover) {
        const herdAlertDist = (playerSprinting ? 5.4 : 4.0) * detectMult;
        if (distP < herdAlertDist && (playerRunning || playerSprinting)) {
          panickedHerds.add(d.herdId);
        }
      }
    }

    for (const d of allActive) {
      const sp = SPECIES_MAP[d.speciesId];
      const isFlyer = FLYING.has(sp.speciesKey);
      const isAqua  = AQUATIC.has(sp.speciesKey);
      const isSemi  = SEMI_AQUATIC.has(sp.speciesKey);
      const isSauropod = sp.speciesKey === 'braquiossauro';
      const isNocturnalPred = NOCTURNAL_EYE_KEYS.has(sp.speciesKey);
      const isGiantTerritorial = GIANT_TERRITORIAL_KEYS.has(sp.speciesKey);
      const isSkittish = SKITTISH_KEYS.has(sp.speciesKey);
      const sameSpeciesCalm = Boolean(leadCompSpKey && leadCompSpKey === sp.speciesKey);
      const distToPlayer = Math.hypot(d.x - pCenterX, d.y - pCenterY);
      const distHome = Math.hypot(d.x - d.homeX, d.y - d.homeY);

      if (d.alertTimer > 0) d.alertTimer = Math.max(0, d.alertTimer - dt);
      if (d.fleeTimer > 0) d.fleeTimer = Math.max(0, d.fleeTimer - dt);
      if (d.drinkTimer > 0) d.drinkTimer = Math.max(0, d.drinkTimer - dt);
      if (d.protectTimer > 0) d.protectTimer = Math.max(0, d.protectTimer - dt);
      if (d.restCooldown > 0) d.restCooldown = Math.max(0, d.restCooldown - dt);
      if (d._facingCooldown > 0) d._facingCooldown = Math.max(0, d._facingCooldown - dt);
      if (d.aggroCooldown > 0) d.aggroCooldown = Math.max(0, d.aggroCooldown - dt);
      const canAggro = (d.aggroCooldown || 0) <= 0;
      if (!canAggro) {
        d.alertTimer = 0;
        d.suspicion = 0;
        d.protectTimer = 0;
        d.roarTimer = 0;
      }
      if (d.isPredator) d.hunger = Math.min(1.5, (d.hunger ?? (0.35 + (d.phase % 0.4))) + dt * 0.032);
      if (d.shelterRetryCooldown > 0) d.shelterRetryCooldown = Math.max(0, d.shelterRetryCooldown - dt);
      let _canRestCached = null;
      const getCanRestHere = () => {
        if (_canRestCached === null) {
          _canRestCached = !isAqua && !isFlyer && canDinoSleepAt(d.speciesId, d.x, d.y, d.scale);
        }
        return _canRestCached;
      };
      const walkToSafeSleepSpot = () => {
        const spot = (d.sleepTarget && canDinoSleepAt(d.speciesId, d.sleepTarget.x, d.sleepTarget.y, d.scale))
          ? d.sleepTarget
          : findNearestSafeSleepSpot(d.speciesId, d.x, d.y, d.scale, { maxRadius: 6, requireOutsideCamp: true });
        if (spot && Math.hypot(spot.x - d.x, spot.y - d.y) > 0.45) {
          d.sleepTarget = spot;
          d.aiState = 'walk';
          const angS = Math.atan2(spot.y - d.y, spot.x - d.x);
          const spdS = d.scale > 1.7 ? 0.85 : 1.15;
          d.vx = Math.cos(angS) * spdS;
          d.vy = Math.sin(angS) * spdS;
          d.aiTimer = 1.4;
          updateDinoFacing(d, { vx: d.vx });
          return true;
        }
        d.sleepTarget = null;
        d.aiState = 'idle';
        d.aiTimer = 2.0;
        d.restCooldown = 6.0;
        d.vx = 0;
        d.vy = 0;
        return false;
      };
      const wakeFromRest = () => {
        if (d.aiState === 'sleep' || d.aiState === 'rest') {
          d.restCooldown = Math.max(d.restCooldown || 0, 5.0);
          d.aiTimer = 0;
        }
      };

      // Aviso sutil na HUD + faísca discreta ✦ ao avistar um espécime raro (Alfa ou Variante Cromática) próximo ao jogador
      if (!d.spottedNotified && (d.variant || sp.stage === 'alfa') && distToPlayer < 9.5 && !isTileOffscreen(Math.floor(d.x), Math.floor(d.y), 0)) {
        d.spottedNotified = true;
        if (d.variant === 'albino' || d.variant === 'melanico') progressCampBoardTask('discover_variant', { variant: d.variant });
        const rx = d.x * TILE_SIZE;
        const ry = d.y * TILE_SIZE - Math.round(14 * d.scale);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          stepFx.push({
            kind: 'sparkle',
            x: rx + Math.cos(ang) * 8,
            y: ry + Math.sin(ang) * 6,
            vx: Math.cos(ang) * 18,
            vy: Math.sin(ang) * 14 - 12,
            t: 0,
            dur: 0.65 + Math.random() * 0.25,
            col: d.variant === 'albino' ? '#FFFFFF' : '#FFE47A'
          });
        }
        Sound.discoveryChime('chromatic');
        explorerState.triggerMood('happy', 3.0);
        const varLabel = d.variant && VARIANT_META[d.variant] ? ` ${VARIANT_META[d.variant].label}` : '';
        const stageTxt = sp.stage === 'alfa' ? ' [Alfa Adulto]' : '';
        showToast(`✦ Avistamento raro próximo: ${sp.speciesName}${stageTxt}${varLabel} ✦`);
      }

      // 0. Proteção de Filhotes e Ninhos: adultos/jovens da mesma espécie (e herbívoros grandes perto de ninhos) entram em alerta (!) e postura defensiva
      if (canAggro && sp.stage !== 'filhote' && !isAqua && !isFlyer && playerOutsideCamp && !isAnyDialogOpen() && encounterCooldown <= 0 && !sameSpeciesCalm) {
        const myThreatBaby = threatenedBabies.find((tb) => tb.speciesKey === sp.speciesKey && Math.hypot(tb.x - d.x, tb.y - d.y) < 11.2);
        const myThreatNest = (!d.isPredator && LARGE_HERBIVORE_KEYS.has(sp.speciesKey) && threatenedNests.length > 0)
          ? threatenedNests.find((tn) => Math.hypot(tn.x - d.x, tn.y - d.y) < 9.5)
          : null;
        if (myThreatBaby || myThreatNest) {
          if (d.aiState !== 'protect') {
            wakeFromRest();
            d.aiState = 'protect';
            d.alertTimer = 1.25;
            d.suspicion = 0;
            if ((d.roarCooldown || 0) <= 0) {
              d.roarCooldown = 5.5;
              Sound.roar(false);
            }
            showToast(myThreatNest
              ? `⚠ ${sp.speciesName} está protegendo o ninho próximo! Use Furtivo (C).`
              : `⚠ ${sp.speciesName} está protegendo o filhote! Use Furtivo (C) para não assustá-los.`);
          }
          d.protectTimer = 4.4;
        }
      }

      const isTerritorialHerb = TERRITORIAL_HERBIVORE_KEYS.has(sp.speciesKey) && sp.stage !== 'filhote';
      const isCalmGiant = CALM_GIANT_KEYS.has(sp.speciesKey);

      // 0b. Suspeita progressiva (? -> !) quando o Explorador se aproxima em Modo Furtivo (C)
      if (canAggro && isStealth && playerOutsideCamp && !isAqua && !sameSpeciesCalm && !isAnyDialogOpen() && encounterCooldown <= 0
        && d.aiState !== 'chase' && d.aiState !== 'roar' && d.aiState !== 'protect' && d.aiState !== 'flee') {
        const suspectBase = d.isPredator ? 6.8 : 5.2;
        const suspectRange = suspectBase * getWeatherStealthFactor() * (inStealthCover ? 0.56 : 1.0);
        if (distToPlayer < suspectRange) {
          const rate = distToPlayer < suspectRange * 0.52 ? 0.68 : 0.34;
          d.suspicion = Math.min(1.05, (d.suspicion || 0) + dt * rate);
          if (d.suspicion >= 0.20 && d.aiState !== 'sleep') {
            updateDinoFacing(d, { dxPx: (pCenterX - d.x) * TILE_SIZE });
          }
          if (d.suspicion >= 1.0) {
            d.suspicion = 0;
            wakeFromRest();
            d.alertTimer = 1.2;
            if (d.isPredator) {
              d.aiState = 'chase';
              d.aiTimer = 0.6;
            } else if (isTerritorialHerb) {
              d.aiState = 'roar';
              d.roarTimer = 0.85;
              d.roarCooldown = 7.0;
              d.vx = 0;
              d.vy = 0;
              Sound.roar(true);
            } else if ((isSkittish || d.isHerbivoreHerd) && !isCalmGiant) {
              d.aiState = 'flee';
              d.fleeTimer = 2.4;
              d.fleeFromX = pCenterX;
              d.fleeFromY = pCenterY;
            }
          }
        } else if (d.suspicion > 0) {
          d.suspicion = Math.max(0, d.suspicion - dt * 0.48);
        }
      } else if (d.suspicion > 0) {
        d.suspicion = Math.max(0, d.suspicion - dt * 0.95);
      }

      if (d.aiState === 'protect') {
        if (canAggro && d.protectTimer > 0 && distToPlayer < 8.8 && playerOutsideCamp && !isAnyDialogOpen() && encounterCooldown <= 0 && !sameSpeciesCalm) {
          const protAng = Math.atan2(pCenterY - d.y, pCenterX - d.x);
          const protSpeed = d.scale > 1.75 ? 1.85 : 2.15;
          d.vx = Math.cos(protAng) * protSpeed;
          d.vy = Math.sin(protAng) * protSpeed;
          updateDinoFacing(d, { vx: d.vx });
        } else {
          d.aiState = 'idle';
          d.aiTimer = 1.4;
          d.vx = 0;
          d.vy = 0;
        }
      }

      // A. Comportamento de Espécies Ariscas e Bandos Herbívoros (Therizinosaurus territorial e Deinocheirus gigante pacífico não fogem!)
      if ((d.isHerbivoreHerd || isSkittish) && !isTerritorialHerb && !isCalmGiant && !d.isNestGuard && d.aiState !== 'protect' && !sameSpeciesCalm && !inStealthCover) {
        const sprintFleeRange = (playerSprinting ? 5.2 : 3.6) * detectMult;
        const triggerFlee = (d.herdId && panickedHerds.has(d.herdId))
          || (distToPlayer < sprintFleeRange && (playerSprinting || (playerRunning && !isStealth)));
        if (triggerFlee && encounterCooldown <= 0.5) {
          wakeFromRest();
          d.fleeTimer = Math.max(d.fleeTimer, 2.2);
          d.fleeFromX = pCenterX;
          d.fleeFromY = pCenterY;
          d.aiState = 'flee';
        }
      }

      if (d.aiState === 'flee') {
        if (d.fleeTimer > 0) {
          const fx = d.fleeFromX ?? pCenterX;
          const fy = d.fleeFromY ?? pCenterY;
          const awayAng = Math.atan2(d.y - fy, d.x - fx) + Math.sin(d.phase) * 0.32;
          const fleeSpeed = d.scale > 1.8 ? 1.6 : 2.2;
          d.vx = Math.cos(awayAng) * fleeSpeed;
          d.vy = Math.sin(awayAng) * fleeSpeed;
          updateDinoFacing(d, { vx: d.vx });
        } else {
          d.aiState = 'idle';
          d.aiTimer = 1.2 + Math.random() * 1.8;
          d.vx = 0;
          d.vy = 0;
        }
      }

      // B. Comportamento de Predadores Territoriais (Gigantes rugem antes de investir; predadores ficam mais ativos à noite/entardecer; chuva reduz detecção)
      if (canAggro && d.isPredator && !isAqua && d.aiState !== 'protect' && playerOutsideCamp && !isAnyDialogOpen() && encounterCooldown <= 0 && !sameSpeciesCalm) {
        const nightSightBoost = (isNocturnalPred && (isNight || isDusk)) ? 1.28 : (isNight ? 1.15 : 1.0);
        const sightRange = (isGiantTerritorial ? 6.2 : 5.6) * nightSightBoost * detectMult;
        const territoryLimit = isGiantTerritorial ? 9.2 : 8.8;
        const chaseRange = (isStealth ? 4.8 : 8.0);
        const inSight = distToPlayer < sightRange && distHome < territoryLimit;
        const keepChase = d.aiState === 'chase' && distToPlayer < chaseRange && distHome < (territoryLimit + 1.4);

        if (d.aiState === 'roar') {
          d.vx = 0;
          d.vy = 0;
          updateDinoFacing(d, { dxPx: (pCenterX - d.x) * TILE_SIZE });
          if (d.roarTimer <= 0) {
            if (distToPlayer < chaseRange && distHome < territoryLimit + 1.4) {
              d.aiState = 'chase';
              d.alertTimer = 0.85;
            } else {
              d.aiState = 'idle';
              d.aiTimer = 1.2;
            }
          }
        } else if (inSight && d.aiState !== 'chase') {
          wakeFromRest();
          d.preyTargetId = null;
          if (isGiantTerritorial && (d.roarCooldown || 0) <= 0) {
            // Gigantes (T-Rex / Giganotossauro) rugem em postura territorial antes de investir!
            d.aiState = 'roar';
            d.roarTimer = 0.78;
            d.roarCooldown = 6.5;
            d.alertTimer = 1.1;
            d.vx = 0;
            d.vy = 0;
            updateDinoFacing(d, { dxPx: (pCenterX - d.x) * TILE_SIZE });
            Sound.roar(true);
            showToast(`⚠ ${sp.speciesName} rugiu em defesa de seu território!`);
          } else {
            d.aiState = 'chase';
            d.alertTimer = 0.9;
            d.aiTimer = 0.4;
          }
        } else if (keepChase) {
          const chaseAng = Math.atan2(pCenterY - d.y, pCenterX - d.x);
          const noctBoost = (isNocturnalPred && (isNight || isDusk)) ? 1.16 : 1.0;
          const chaseSpeed = (d.scale > 1.75 ? 1.95 : 2.30) * (isRaining && isSemi ? 1.12 : 1) * noctBoost;
          d.vx = Math.cos(chaseAng) * chaseSpeed;
          d.vy = Math.sin(chaseAng) * chaseSpeed;
          updateDinoFacing(d, { vx: d.vx });
        } else if (d.aiState === 'chase') {
          d.aiState = 'walk';
          d.aiTimer = 2.0;
          const backAng = Math.atan2(d.homeY - d.y, d.homeX - d.x);
          d.vx = Math.cos(backAng) * 1.35;
          d.vy = Math.sin(backAng) * 1.35;
          updateDinoFacing(d, { vx: d.vx });
        }
      } else if (canAggro && isTerritorialHerb && !isAqua && d.aiState !== 'protect' && playerOutsideCamp && !isAnyDialogOpen() && encounterCooldown <= 0 && !sameSpeciesCalm) {
        // Herbívoro territorial (Therizinosaurus): pacífico à distância, intimida e investe apenas se o Explorador invadir seu espaço
        const warnRange = 4.2 * detectMult;
        const territoryLimit = 8.5;
        const chaseRange = isStealth ? 4.4 : 5.8;
        const inWarn = distToPlayer < warnRange && distHome < territoryLimit;
        const keepChase = d.aiState === 'chase' && distToPlayer < chaseRange && distHome < (territoryLimit + 1.0);

        if (d.aiState === 'roar') {
          d.vx = 0;
          d.vy = 0;
          updateDinoFacing(d, { dxPx: (pCenterX - d.x) * TILE_SIZE });
          if (d.roarTimer <= 0) {
            if (distToPlayer < 4.8 && distHome < territoryLimit + 1.0) {
              d.aiState = 'chase';
              d.alertTimer = 0.85;
            } else {
              d.aiState = 'idle';
              d.aiTimer = 1.2;
            }
          }
        } else if (inWarn && d.aiState !== 'chase') {
          wakeFromRest();
          if ((d.roarCooldown || 0) <= 0) {
            d.aiState = 'roar';
            d.roarTimer = 0.85;
            d.roarCooldown = 7.0;
            d.alertTimer = 1.0;
            d.vx = 0;
            d.vy = 0;
            updateDinoFacing(d, { dxPx: (pCenterX - d.x) * TILE_SIZE });
            Sound.roar(true);
            showToast(`⚠ ${sp.speciesName} ergueu as garras em defesa de seu território!`);
          } else {
            d.aiState = 'chase';
            d.alertTimer = 0.85;
            d.aiTimer = 0.4;
          }
        } else if (keepChase) {
          const chaseAng = Math.atan2(pCenterY - d.y, pCenterX - d.x);
          d.vx = Math.cos(chaseAng) * 2.05;
          d.vy = Math.sin(chaseAng) * 2.05;
          updateDinoFacing(d, { vx: d.vx });
        } else if (d.aiState === 'chase') {
          d.aiState = 'walk';
          d.aiTimer = 2.0;
          const backAng = Math.atan2(d.homeY - d.y, d.homeX - d.x);
          d.vx = Math.cos(backAng) * 1.30;
          d.vy = Math.sin(backAng) * 1.30;
          updateDinoFacing(d, { vx: d.vx });
        }
      } else if (d.aiState === 'chase' || d.aiState === 'roar') {
        d.aiState = 'idle';
        d.aiTimer = 1.2;
        d.vx = 0;
        d.vy = 0;
      }

      // B2. Cadeia Alimentar: predadores com fome caçam herbívoros menores no mapa
      if (d.isPredator && !isAqua && d.aiState !== 'chase' && d.aiState !== 'roar' && d.aiState !== 'protect') {
        if (d.aiState === 'hunt_prey') {
          const prey = allActive.find((o) => o.id === d.preyTargetId);
          const preyDist = prey ? Math.hypot(prey.x - d.x, prey.y - d.y) : 99;
          if (!prey || preyDist > 8.8 || distHome > 10.0 || d.aiTimer <= 0) {
            d.aiState = 'idle';
            d.preyTargetId = null;
            d.aiTimer = 1.8 + Math.random() * 2.2;
            d.vx = 0;
            d.vy = 0;
            d.hunger = Math.max(0.1, (d.hunger || 0.5) - 0.35);
          } else {
            d.aiTimer -= dt;
            const ang = Math.atan2(prey.y - d.y, prey.x - d.x);
            const spHunt = (d.scale > 1.7 ? 1.65 : 2.08) * (isNocturnalPred && (isNight || isDusk) ? 1.15 : 1.0);
            d.vx = Math.cos(ang) * spHunt;
            d.vy = Math.sin(ang) * spHunt;
            updateDinoFacing(d, { vx: d.vx });
            if (preyDist < 4.6 && !prey.isNestGuard) {
              prey.aiState = 'flee';
              prey.fleeTimer = Math.max(prey.fleeTimer || 0, 2.0);
              prey.fleeFromX = d.x;
              prey.fleeFromY = d.y;
            }
          }
        } else if ((d.aiState === 'idle' || d.aiState === 'walk') && (d.hunger || 0) > 0.58 && (!isNight || isNocturnalPred) && Math.random() < dt * (isNocturnalPred && isNight ? 0.48 : 0.32)) {
          const prey = allActive.find((o) =>
            o.id !== d.id &&
            !o.isPredator &&
            !o.isNestGuard &&
            o.scale < d.scale * 1.18 &&
            SMALL_PREY_KEYS.has(SPECIES_MAP[o.speciesId].speciesKey) &&
            Math.hypot(o.x - d.x, o.y - d.y) < 7.2
          );
          if (prey) {
            d.aiState = 'hunt_prey';
            d.preyTargetId = prey.id;
            d.aiTimer = 3.8;
          }
        }
      }

      // B2b. Rotinas Noturnas e Abrigo na Chuva:
      //  - À noite: herbívoros deitam (Zzz) e predadores ficam mais ativos caçando/patrulhando
      //  - Na chuva (Selva/Floresta): herbívoros buscam uma árvore próxima e deitam sob a copa
      if (isNight && !isAqua && !isFlyer && d.aiState !== 'chase' && d.aiState !== 'roar' && d.aiState !== 'flee' && d.aiState !== 'protect' && d.aiState !== 'hunt_prey') {
        if (!d.isPredator) {
          if (d.isNightWatch) {
            // Adulto de vigia permanece alerta ao redor do grupo adormecido
            const wx = d.herdX ?? d.homeX;
            const wy = d.herdY ?? d.homeY;
            const distHerd = Math.hypot(d.x - wx, d.y - wy);
            d.aiState = 'watch';
            if (distHerd > 3.2) {
              const ang = Math.atan2(wy - d.y, wx - d.x);
              d.vx = Math.cos(ang) * 0.95;
              d.vy = Math.sin(ang) * 0.95;
              updateDinoFacing(d, { vx: d.vx });
            } else {
              const patrolAng = animTick * 0.45 + d.phase;
              d.vx = Math.cos(patrolAng) * 0.32;
              d.vy = Math.sin(patrolAng) * 0.32;
              updateDinoFacing(d, { vx: d.vx });
            }
          } else {
            // Herbívoros (em manada ou solitários) aproximam-se do ponto de descanso e deitam dormindo (Zzz)
            const gx = d.herdX ?? d.homeX;
            const gy = d.herdY ?? d.homeY;
            const distGroup = Math.hypot(d.x - gx, d.y - gy);
            if (d.herdId && distGroup > 2.8 && d.aiState !== 'sleep') {
              d.aiState = 'walk';
              const ang = Math.atan2(gy - d.y, gx - d.x);
              d.vx = Math.cos(ang) * 1.15;
              d.vy = Math.sin(ang) * 1.15;
              d.aiTimer = 1.2;
              updateDinoFacing(d, { vx: d.vx });
            } else if (d.aiState !== 'sleep' && (d.restCooldown || 0) <= 0) {
              if (getCanRestHere()) {
                d.sleepTarget = null;
                d.aiState = 'sleep';
                d.aiTimer = 10 + Math.random() * 8;
                d.vx = 0;
                d.vy = 0;
              } else {
                walkToSafeSleepSpot();
              }
            }
          }
        } else if (d.aiState === 'rest' || d.aiState === 'sleep') {
          // Predadores ficam mais ativos à noite: acordam imediatamente para patrulhar e caçar
          d.sleepTarget = null;
          d.aiState = 'idle';
          d.aiTimer = 0.4;
        }
      } else if (!isNight && isRaining && !d.isPredator && !isAqua && !isFlyer && d.aiState !== 'flee' && d.aiState !== 'protect') {
        // Chuva (Selva/Floresta): herbívoros procuram abrigo seco e livre sob árvores próximas
        if (d.aiState !== 'rest') {
          if ((!d.rainShelter || Math.hypot(d.rainShelter.x - d.x, d.rainShelter.y - d.y) > 7.5 || !canDinoSleepAt(d.speciesId, d.rainShelter.x, d.rainShelter.y, d.scale)) && (d.shelterRetryCooldown || 0) <= 0) {
            d.rainShelter = findTreeShelterNear(d.x, d.y, d.speciesId, d.scale);
            if (!d.rainShelter) d.shelterRetryCooldown = 3.5;
          }
          if (d.rainShelter) {
            const ds = Math.hypot(d.rainShelter.x - d.x, d.rainShelter.y - d.y);
            if (ds <= 1.25 && (d.restCooldown || 0) <= 0) {
              if (getCanRestHere()) {
                d.sleepTarget = null;
                d.aiState = 'rest';
                d.aiTimer = 8 + Math.random() * 6;
                d.vx = 0;
                d.vy = 0;
              } else {
                walkToSafeSleepSpot();
              }
            } else if (ds > 1.25) {
              d.aiState = 'walk';
              const ang = Math.atan2(d.rainShelter.y - d.y, d.rainShelter.x - d.x);
              const spSh = d.scale > 1.7 ? 0.92 : 1.25;
              d.vx = Math.cos(ang) * spSh;
              d.vy = Math.sin(ang) * spSh;
              d.aiTimer = 1.1;
              updateDinoFacing(d, { vx: d.vx });
            }
          }
        }
      } else if (!isNight && (!isRaining || d.isPredator) && (d.aiState === 'sleep' || d.aiState === 'rest' || d.aiState === 'watch')) {
        d.rainShelter = null;
        d.aiState = 'idle';
        d.aiTimer = 1.2 + Math.random() * 1.5;
        d.vx = 0;
        d.vy = 0;
      }

      // B2c. Filhotes seguem adultos da mesma espécie a 1–2 tiles de distância (respeitando sono, abrigo de chuva e vigia noturna)
      if (sp.stage === 'filhote' && !isAqua && !isFlyer && d.aiState !== 'flee' && d.aiState !== 'sleep' && d.aiState !== 'rest' && d.aiState !== 'drink' && d.aiState !== 'migrate_water') {
        if (isNight && !d.isPredator) {
          if (d.aiState === 'follow_parent') {
            d.aiState = 'idle';
            d.aiTimer = 0.6;
            d.vx = 0;
            d.vy = 0;
          }
        } else {
          let nearestParent = null;
          let bestParentDist = 13.5;
          for (const cand of allActive) {
            if (cand.id === d.id) continue;
            if (isNight && cand.aiState === 'watch') continue;
            const csp = SPECIES_MAP[cand.speciesId];
            if (csp.speciesKey !== sp.speciesKey || csp.stage === 'filhote') continue;
            const pd = Math.hypot(cand.x - d.x, cand.y - d.y);
            if (pd < bestParentDist) {
              bestParentDist = pd;
              nearestParent = cand;
            }
          }
          if (nearestParent && bestParentDist > 2.05) {
            d.aiState = 'follow_parent';
            const ang = Math.atan2(nearestParent.y - d.y, nearestParent.x - d.x);
            const followSpd = bestParentDist > 4.0 ? 1.85 : 1.38;
            d.vx = Math.cos(ang) * followSpd;
            d.vy = Math.sin(ang) * followSpd;
            updateDinoFacing(d, { vx: d.vx });
          } else if (d.aiState === 'follow_parent') {
            d.aiState = 'idle';
            d.aiTimer = 1.2 + Math.random() * 1.4;
            d.vx = 0;
            d.vy = 0;
          }
        }
      }

      // B3. Migração periódica de manadas (e Saurópodes) até a margem de água rasa mais próxima para beber água
      const herdWater = d.herdId ? herdWaterSchedules.get(d.herdId) : null;
      const canDrinkWater = !isNight && !isAqua && !isFlyer && !d.isPredator && d.aiState !== 'flee' && d.aiState !== 'protect' && d.aiState !== 'sleep' && d.aiState !== 'watch';
      if (canDrinkWater) {
        if (d.aiState === 'drink') {
          d.vx = 0;
          d.vy = 0;
          if (d.drinkTimer <= 0) {
            d.aiState = 'idle';
            d.aiTimer = 1.8 + Math.random() * 2.0;
          }
        } else if (herdWater && herdWater.active) {
          const dBank = Math.hypot(herdWater.bankX - d.x, herdWater.bankY - d.y);
          if (dBank <= 1.75) {
            d.aiState = 'drink';
            d.drinkTimer = 3.6 + Math.random() * 2.0;
            d.drinkWaterX = herdWater.waterX;
            d.drinkWaterY = herdWater.waterY;
            d.vx = 0;
            d.vy = 0;
            if (Math.abs(herdWater.waterX - d.x) > 0.15) updateDinoFacing(d, { dxPx: (herdWater.waterX - d.x) * TILE_SIZE });
          } else {
            d.aiState = 'migrate_water';
            const ang = Math.atan2(herdWater.bankY - d.y, herdWater.bankX - d.x);
            const migSpeed = d.scale > 1.7 ? 1.0 : 1.32;
            d.vx = Math.cos(ang) * migSpeed;
            d.vy = Math.sin(ang) * migSpeed;
            updateDinoFacing(d, { vx: d.vx });
          }
        } else if (d.aiState === 'migrate_water') {
          d.aiState = 'idle';
          d.aiTimer = 1.2;
          d.vx = 0;
          d.vy = 0;
        } else if (isSauropod && d.aiState === 'idle' && Math.random() < dt * 0.25) {
          const tx = Math.floor(d.x);
          const ty = Math.floor(d.y);
          let foundWater = null;
          for (const [wx, wy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
            const wc = getWorldTileData(tx + wx, ty + wy);
            if (wc && isShallowWaterCell(wc)) {
              foundWater = { x: tx + wx + 0.5, y: ty + wy + 0.5 };
              break;
            }
          }
          if (foundWater) {
            d.aiState = 'drink';
            d.drinkTimer = 3.4 + Math.random() * 2.2;
            d.drinkWaterX = foundWater.x;
            d.drinkWaterY = foundWater.y;
            if (Math.abs(foundWater.x - d.x) > 0.2) updateDinoFacing(d, { dxPx: (foundWater.x - d.x) * TILE_SIZE });
          }
        }
      } else if (d.aiState === 'migrate_water' || d.aiState === 'drink') {
        d.aiState = (isNight && (d.restCooldown || 0) <= 0 && getCanRestHere()) ? 'sleep' : 'idle';
        d.vx = 0;
        d.vy = 0;
      }

      // B3b. Corrida curta coordenada em matilha (Compsognato e Raptors)
      if (!isNight && !isAqua && !isFlyer && d.herdId && d.herdId.startsWith('pack_') && PACK_CARNIVORES.has(sp.speciesKey) && d.aiState !== 'chase' && d.aiState !== 'flee' && d.aiState !== 'sleep' && d.aiState !== 'rest') {
        let pDash = packDashSchedules.get(d.herdId);
        if (!pDash) {
          pDash = { timer: 6 + Math.random() * 6, active: false, dur: 0, tx: d.herdX, ty: d.herdY };
          packDashSchedules.set(d.herdId, pDash);
        }
        pDash.timer -= dt * 0.45;
        if (!pDash.active && pDash.timer <= 0) {
          const angD = Math.random() * Math.PI * 2;
          const distD = 4 + Math.random() * 3.5;
          pDash.active = true;
          pDash.dur = 2.4 + Math.random() * 0.8;
          pDash.tx = d.herdX + Math.cos(angD) * distD;
          pDash.ty = d.herdY + Math.sin(angD) * distD;
        }
        if (pDash.active) {
          pDash.dur -= dt * 0.45;
          if (pDash.dur <= 0 || Math.hypot(pDash.tx - d.x, pDash.ty - d.y) < 1.1) {
            pDash.active = false;
            pDash.timer = 8 + Math.random() * 6;
            d.herdX = d.x;
            d.herdY = d.y;
          } else {
            const pCfg = SPECIES_GROUP_CONFIG[sp.speciesKey];
            const dashSpd = 1.9 * (pCfg?.speedMult || 1.3);
            const angP = Math.atan2(pDash.ty - d.y, pDash.tx - d.x);
            d.aiState = 'walk';
            d.vx = Math.cos(angP) * dashSpd;
            d.vy = Math.sin(angP) * dashSpd;
            updateDinoFacing(d, { vx: d.vx });
          }
        }
      }

      // B4. Pastagem natural de herbívoros próximos a arbustos, flores ou árvores
      if (!d.isPredator && !isAqua && !isFlyer && !isNight && d.aiState === 'idle' && Math.random() < dt * (d.isHerbivoreHerd ? 0.42 : 0.28)) {
        const tx = Math.floor(d.x);
        const ty = Math.floor(d.y);
        for (const [gx, gy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const gc = getWorldTileData(tx + gx, ty + gy);
          if (gc && gc.prop && GRAZE_PROPS.has(gc.prop.kind)) {
            d.aiState = 'graze';
            d.aiTimer = 2.6 + Math.random() * 2.4;
            d.vx = 0;
            d.vy = 0;
            if (gx !== 0) updateDinoFacing(d, { dxPx: gx * TILE_SIZE });
            break;
          }
        }
      }

      // C. Patrulha / pastagem padrão (quando não está em estado dirigido)
      if (d.aiState !== 'chase' && d.aiState !== 'roar' && d.aiState !== 'flee' && d.aiState !== 'protect' && d.aiState !== 'hunt_prey' && d.aiState !== 'drink' && d.aiState !== 'migrate_water' && d.aiState !== 'watch' && d.aiState !== 'follow_parent') {
        d.aiTimer -= dt;
        if (d.aiTimer <= 0) {
          if (d.aiState === 'idle' || d.aiState === 'graze' || d.aiState === 'sleep' || d.aiState === 'rest') {
            if (isNight && !d.isPredator && !isAqua && !isFlyer && !d.isNightWatch && (d.restCooldown || 0) <= 0 && getCanRestHere()) {
              // Mantém herbívoros dormindo (Zzz) à noite (completamente parados e fora d'água)
              d.aiState = 'sleep';
              d.aiTimer = 8 + Math.random() * 6;
              d.vx = 0;
              d.vy = 0;
            } else if (!isNight && isRaining && !d.isPredator && !isAqua && !isFlyer && d.aiState === 'rest' && (d.restCooldown || 0) <= 0 && getCanRestHere()) {
              // Mantém herbívoros deitados sob a copa das árvores enquanto durar a chuva
              d.aiState = 'rest';
              d.aiTimer = 6 + Math.random() * 5;
              d.vx = 0;
              d.vy = 0;
            } else {
              wakeFromRest();
              d.aiState = 'walk';
              const rainBoost = (isRaining && isSemi) ? 1.25 : 1.0;
              const noctBoost = (d.isPredator && (isNight || isDusk)) ? (isNocturnalPred ? 1.24 : 1.15) : 1.0;
              d.aiTimer = (1.1 + Math.random() * 2.1) * rainBoost * noctBoost;
              const anchorX = d.herdId ? d.herdX : d.homeX;
              const anchorY = d.herdId ? d.herdY : d.homeY;
              const maxRadius = d.isNestGuard ? 3.2 : isGiantTerritorial ? 6.5 : d.herdId ? 4.4 : 8.0;
              const toAnchorDist = Math.hypot(anchorX - d.x, anchorY - d.y);
              const angle = toAnchorDist > maxRadius
                ? Math.atan2(anchorY - d.y, anchorX - d.x) + (Math.random() - 0.5) * 0.9
                : Math.random() * Math.PI * 2;
              const baseSpeed = (isFlyer ? 1.85 : d.scale > 1.7 ? 0.85 : d.scale < 0.9 ? 1.55 : 1.2) * rainBoost * noctBoost;
              d.vx = Math.cos(angle) * baseSpeed;
              d.vy = Math.sin(angle) * baseSpeed;
              updateDinoFacing(d, { vx: d.vx });
            }
          } else {
            d.aiState = 'idle';
            const idleScale = ((isRaining && isSemi) || (d.isPredator && (isNight || isDusk))) ? 0.55 : 1.0;
            d.aiTimer = (1.4 + Math.random() * 2.6) * idleScale;
            d.vx = 0;
            d.vy = 0;
          }
        }
      }

      // Garante velocidade rigorosamente zero durante descanso/sono (nunca caminha deitado) e nunca dorme sobre água ou árvores
      if (d.aiState === 'sleep' || d.aiState === 'rest') {
        if (!getCanRestHere()) {
          walkToSafeSleepSpot();
        } else {
          d.sleepTarget = null;
          d.vx = 0;
          d.vy = 0;
        }
      }

      if (d.aiState === 'walk' || d.aiState === 'chase' || d.aiState === 'flee' || d.aiState === 'protect' || d.aiState === 'hunt_prey' || d.aiState === 'watch' || d.aiState === 'follow_parent' || d.aiState === 'migrate_water') {
        const isNonHostile = d.aiState !== 'chase' && d.aiState !== 'protect' && d.aiState !== 'roar' && d.aiState !== 'flee';
        if (isNonHostile && !isFlyer) {
          const curDistP = Math.hypot(d.x - pCenterX, d.y - pCenterY);
          const candNx = d.x + d.vx * dt;
          const candNy = d.y + d.vy * dt;
          const candDistP = Math.hypot(candNx - pCenterX, candNy - pCenterY);
          if (candDistP < d.footRadius + 2.35 && candDistP < curDistP) {
            const awayAng = curDistP > 0.001 ? Math.atan2(d.y - pCenterY, d.x - pCenterX) : (d.phase || 0.7);
            const spdNow = Math.hypot(d.vx || 0, d.vy || 0);
            if (spdNow > 0.01) {
              d.vx = Math.cos(awayAng) * spdNow;
              d.vy = Math.sin(awayAng) * spdNow;
              if (Math.abs(d.vx) > 0.01) updateDinoFacing(d, { vx: d.vx });
            } else {
              d.aiState = 'idle';
              d.vx = 0;
              d.vy = 0;
            }
          }
        }
        if (Math.abs(d.vx) > 0.01) updateDinoFacing(d, { vx: d.vx });
        const curTile = getWorldTileData(Math.floor(d.x), Math.floor(d.y));
        const wadeSlow = (!isFlyer && !isAqua && !isSemi && isShallowWaterCell(curTile)) ? 0.78 : 1.0;
        const stepDx = d.vx * dt * wadeSlow;
        const stepDy = d.vy * dt * wadeSlow;
        const nx = d.x + stepDx;
        const ny = d.y + stepDy;
        const distCamp = Math.hypot(nx, ny);
        const blockedByCamp = distCamp < 13.5 || isInCampBounds(Math.floor(nx), Math.floor(ny));
        const seedW = getWorldSeed();
        const isHostileDino = d.isPredator || sp.stage === 'alfa';
        const blockedByVillage = Boolean(isHostileDino ? isInVillageSafeZone(nx, ny, seedW) : getVillageNearClearance(nx, ny, seedW));
        const blockedByTerrain = blockedByVillage || !canDinoStandAt(sp.speciesKey, nx, ny, d.footRadius);

        const recordWildTrackStep = (movedDist) => {
          if (isFlyer || isAqua || movedDist <= 0.0001) return;
          d.trackStepDist = (d.trackStepDist || 0) + movedDist;
          const strideNeed = getTrackStrideFor(d.speciesId, d.scale);
          if (d.trackStepDist >= strideNeed) {
            d.trackStepDist = 0;
            pushDynamicTrack(d);
            // Tremor sutil de câmera + pisada grave quando um dinossauro gigante anda perto do Explorador
            if (d.scale >= 1.95 && distToPlayer < 9.5) {
              const prox = Math.max(0.18, 1 - distToPlayer / 9.5);
              triggerScreenShake(0.75 + prox * 1.65, 0.15);
              if (giantStepAudioCooldown <= 0) {
                giantStepAudioCooldown = 0.28;
                Sound.giantStep(prox * 0.72);
              }
            }
          }
        };

        if (blockedByCamp || blockedByTerrain) {
          if (d.aiState === 'chase' || d.aiState === 'flee' || d.aiState === 'protect' || d.aiState === 'hunt_prey' || d.aiState === 'follow_parent' || d.aiState === 'migrate_water') {
            const canX = canDinoStandAt(sp.speciesKey, d.x + stepDx, d.y, d.footRadius);
            const canY = canDinoStandAt(sp.speciesKey, d.x, d.y + stepDy, d.footRadius);
            if (canX && Math.hypot(d.x + stepDx, d.y) >= 13.5 && !isInCampBounds(Math.floor(d.x + stepDx), Math.floor(d.y))) {
              d.x += stepDx;
              recordWildTrackStep(Math.abs(stepDx));
            } else if (canY && Math.hypot(d.x, d.y + stepDy) >= 13.5 && !isInCampBounds(Math.floor(d.x), Math.floor(d.y + stepDy))) {
              d.y += stepDy;
              recordWildTrackStep(Math.abs(stepDy));
            } else if (d.aiState === 'flee' || d.aiState === 'hunt_prey' || d.aiState === 'migrate_water') {
              d.fleeTimer = 0;
              d.preyTargetId = null;
              d.aiState = 'idle';
              d.vx = 0;
              d.vy = 0;
              d._stallTimer = 0;
            } else {
              d._stallTimer = (d._stallTimer || 0) + dt * 2.0;
            }
          } else {
            d._stallTimer = (d._stallTimer || 0) + dt * 2.4;
            if (d._stallTimer >= 0.35) {
              d._stallTimer = 0;
              const freeAng = pickFreePatrolDirection(d);
              if (freeAng !== null) {
                const spdNow = Math.max(0.55, Math.hypot(d.vx || 0, d.vy || 0));
                d.vx = Math.cos(freeAng) * spdNow;
                d.vy = Math.sin(freeAng) * spdNow;
                d.aiTimer = 1.6 + Math.random() * 1.4;
                updateDinoFacing(d, { vx: d.vx });
              } else {
                d.aiState = 'idle';
                d.vx = 0;
                d.vy = 0;
                d.aiTimer = 2.0 + Math.random() * 1.2;
              }
            }
          }
        } else {
          d.x = nx;
          d.y = ny;
          recordWildTrackStep(Math.hypot(stepDx, stepDy));
        }
      }

      // Garantia extra: se um dinossauro estritamente terrestre acabou em água (profunda ou rasa) ou obstáculo sólido, retorna à terra firme mais próxima
      if (!isFlyer && !isAqua && !isSemi) {
        if (!canDinoStandAt(sp.speciesKey, d.x, d.y, d.footRadius * 0.65)) {
          const bx = Math.floor(d.x);
          const by = Math.floor(d.y);
          let rescued = false;
          for (let rad = 1; rad <= 5 && !rescued; rad++) {
            for (let ry = -rad; ry <= rad && !rescued; ry++) {
              for (let rx = -rad; rx <= rad && !rescued; rx++) {
                if (Math.abs(rx) !== rad && Math.abs(ry) !== rad) continue;
                const rt = getWorldTileData(bx + rx, by + ry);
                if (!rt) continue;
                if (canDinoStandAt(sp.speciesKey, bx + rx + 0.5, by + ry + 0.5, d.footRadius)) {
                  d.x = bx + rx + 0.5;
                  d.y = by + ry + 0.5;
                  if (d.aiState === 'sleep' || d.aiState === 'rest') {
                    d.aiState = 'idle';
                    d.restCooldown = 5.0;
                  }
                  rescued = true;
                }
              }
            }
          }
        }
      }

      // Verifica colisão da base/pés com o jogador + afastamento físico confortável (impede sobreposição ao Explorador!)
      const distPlayerNow = Math.hypot(d.x - pCenterX, d.y - pCenterY);
      const isHostile = d.aiState === 'chase' || d.aiState === 'protect' || d.aiState === 'roar';
      const minComfortSep = isFlyer ? 0 : (isHostile ? (d.footRadius + 0.72) : (d.footRadius + 1.95));
      if (canAggro && encounterCooldown <= 0 && !isAnyDialogOpen()) {
        const allowStealthPass = isStealth && d.aiState !== 'chase' && d.aiState !== 'protect';
        const triggerRadius = allowStealthPass ? 0 : (d.footRadius + 0.36);
        if (triggerRadius > 0 && distPlayerNow < triggerRadius) {
          startWildDinoEncounter(d);
          return;
        }
      }
      // Repulsão física suave se o dinossauro chegar perto demais do Explorador (furtivo, pós-batalha ou patrulha)
      if (!isFlyer && distPlayerNow < minComfortSep) {
        const pushAng = distPlayerNow > 0.001 ? Math.atan2(d.y - pCenterY, d.x - pCenterX) : (d.phase || 0.7);
        const pushStep = Math.min(0.26, (minComfortSep - distPlayerNow) * Math.min(1, dt * 8.0) + 0.025);
        const rx = d.x + Math.cos(pushAng) * pushStep;
        const ry = d.y + Math.sin(pushAng) * pushStep;
        if (Math.hypot(rx, ry) >= 15.0 && !isInCampBounds(Math.floor(rx), Math.floor(ry)) && canDinoStandAt(sp.speciesKey, rx, ry, d.footRadius)) {
          d.x = rx;
          d.y = ry;
        }
      }
    }

    // D. Separação/repulsão reforçada entre dinossauros (impede sobreposição especialmente em criaturas grandes e nunca empurra terrestres para água profunda ou obstáculos)
    const canOccupy = (dino, tx, ty) => {
      if (Math.hypot(tx, ty) < 13.5 || isInCampBounds(Math.floor(tx), Math.floor(ty))) return false;
      const sk = SPECIES_MAP[dino.speciesId].speciesKey;
      return canDinoStandAt(sk, tx, ty, dino.footRadius);
    };

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < allActive.length; i++) {
        const a = allActive[i];
        const flyA = FLYING.has(SPECIES_MAP[a.speciesId].speciesKey);
        for (let j = i + 1; j < allActive.length; j++) {
          const b = allActive[j];
          const flyB = FLYING.has(SPECIES_MAP[b.speciesId].speciesKey);
          if (flyA !== flyB) continue; // Voadores não colidem com dinossauros no solo
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const maxSc = Math.max(a.scale, b.scale);
          const largePad = maxSc >= 1.5 ? (0.44 + (maxSc - 1.4) * 0.48) : 0.24;
          const minSep = (a.footRadius + b.footRadius) * 1.78 + largePad;
          if (dist >= minSep) continue;

          const ang = dist > 0.001 ? Math.atan2(dy, dx) : (a.phase + j * 1.7);
          const overlap = minSep - dist;
          if (overlap < 0.04) continue;
          const push = Math.min(0.42, overlap * Math.min(1, dt * 11.0) + 0.045);
          const ox = Math.cos(ang) * push * 0.5;
          const oy = Math.sin(ang) * push * 0.5;

          const movedA = canOccupy(a, a.x - ox, a.y - oy);
          const movedB = canOccupy(b, b.x + ox, b.y + oy);
          if (movedA) {
            a.x -= ox;
            a.y -= oy;
          } else if (movedB && canOccupy(b, b.x + ox * 1.8, b.y + oy * 1.8)) {
            b.x += ox * 0.8;
            b.y += oy * 0.8;
          }
          if (movedB) {
            b.x += ox;
            b.y += oy;
          } else if (movedA && canOccupy(a, a.x - ox * 1.8, a.y - oy * 1.8)) {
            a.x -= ox * 0.8;
            a.y -= oy * 0.8;
          }
        }
      }
    }

    // E. Sincronização FINAL de orientação (faceRight) e animação de caminhada pelo deslocamento REAL no frame:
    //    garante 100% que NENHUM dinossauro anda de ré nem desliza travado no frame idle!
    const safeDt = Math.max(0.001, dt);
    for (const d of allActive) {
      const realDx = d.x - (d._prevX ?? d.x);
      const realDy = d.y - (d._prevY ?? d.y);
      const realDist = Math.hypot(realDx, realDy);
      const realSpeed = realDist / safeDt;

      // Orientação horizontal estável pelo deslocamento REAL (|realVx| > 0.15, nunca pisca nem gira em idle/sleep!)
      const realVx = realDx / safeDt;
      if (Math.abs(realVx) > 0.15) {
        updateDinoFacing(d, { realVx });
      }

      // Animação contínua de passadas sincronizada à distância percorrida (trava em idle ao parar mantendo a última direção!)
      d._realSpeed = realSpeed;
      const cmdSpeed = Math.hypot(d.vx || 0, d.vy || 0);
      if (cmdSpeed > 0.08 && realSpeed < 0.08 && d.aiState !== 'sleep' && d.aiState !== 'rest') {
        d._stallTimer = (d._stallTimer || 0) + dt;
      } else if (realSpeed >= 0.14) {
        d._stallTimer = 0;
      }
      if ((d._stallTimer || 0) >= 0.45) {
        d._stallTimer = 0;
        if (d.aiState === 'walk' || d.aiState === 'watch' || d.aiState === 'follow_parent' || d.aiState === 'hunt_prey' || d.aiState === 'migrate_water') {
          const freeAng = pickFreePatrolDirection(d);
          if (freeAng !== null) {
            const spdNow = Math.max(0.55, cmdSpeed);
            d.aiState = 'walk';
            d.vx = Math.cos(freeAng) * spdNow;
            d.vy = Math.sin(freeAng) * spdNow;
            d.aiTimer = 1.6 + Math.random() * 1.4;
            updateDinoFacing(d, { vx: d.vx });
          } else {
            d.aiState = 'idle';
            d.vx = 0;
            d.vy = 0;
            d.aiTimer = 2.0;
          }
        }
      }
      if ((d.aiState === 'sleep' || d.aiState === 'rest') && (realSpeed > 0.004 || cmdSpeed > 0.001 || realDist > 0.0005)) {
        // Se foi empurrado ou iniciou movimento, acorda imediatamente e reseta o timer de descanso (nunca anda deitado!)
        d.aiState = cmdSpeed > 0.001 ? 'walk' : 'idle';
        d.aiTimer = 1.6 + Math.random() * 1.4;
        d.restCooldown = Math.max(d.restCooldown || 0, 5.0);
        if (d.aiState === 'idle') { d.vx = 0; d.vy = 0; }
      }
      const dIsSauropod = Boolean(SPECIES_MAP[d.speciesId] && SPECIES_MAP[d.speciesId].speciesKey === 'braquiossauro');
      if (d.aiState === 'sleep' || d.aiState === 'rest') {
        d.vx = 0;
        d.vy = 0;
        d._moveHoldT = 0;
        d._isActuallyMoving = false;
        d._lastMoveSpeed = 0;
        d.walkAnimPhase = 0;
      } else if (realSpeed > (dIsSauropod ? 0.12 : 0.045) && (!dIsSauropod || cmdSpeed > 0.08)) {
        d._isActuallyMoving = true;
        d._moveHoldT = dIsSauropod ? 0.24 : 0.08;
        d._lastMoveSpeed = realSpeed;
        const sizeRate = dIsSauropod ? 1.65 : d.scale >= 2.00 ? 2.5 : d.scale >= 1.55 ? 3.0 : d.scale >= 1.15 ? 3.4 : 4.0;
        d.walkAnimPhase = (d.walkAnimPhase || 0) + Math.max(dt * sizeRate, realDist * (sizeRate * 0.85));
      } else {
        d._moveHoldT = Math.max(0, (d._moveHoldT || 0) - dt);
        const wantsMove = cmdSpeed > 0.04;
        d._isActuallyMoving = d._moveHoldT > 0 && wantsMove;
        if (!d._isActuallyMoving) {
          d._lastMoveSpeed = 0;
          d.walkAnimPhase = 0;
          d._moveHoldT = 0;
        }
      }
    }
  }

  function startWildDinoEncounter(worldDino) {
    if (mode !== 'EXPLORE') return;
    moveState.heldDirs = [];
    const wildInst = createDinoInstance(worldDino.speciesId, worldDino.variant);
    const biomeDef = getBiomeDefAt(Math.floor(worldDino.x), Math.floor(worldDino.y));
    triggerBattle({
      kind: 'wild',
      worldDinoId: worldDino.id,
      theme: biomeDef.battleTheme,
      enemyTeam: [wildInst]
    });
  }

  /* ========================================================================
     6. INSTÂNCIAS BIOLÓGICAS DE DINOSSAUROS, ESTADO GLOBAL E SAVE (dinodex_save_v3)
     ======================================================================== */

  const STAGE_BIO_MULT = {
    filhote: { hp: 0.78, stat: 0.65, growthYield: 1, rewardCr: 22 },
    jovem:   { hp: 1.05, stat: 0.90, growthYield: 2, rewardCr: 42 },
    adulto:  { hp: 1.32, stat: 1.12, growthYield: 3, rewardCr: 68 },
    alfa:    { hp: 1.48, stat: 1.24, growthYield: 3, rewardCr: 95 }
  };

  function getSizeCategory(speciesId) {
    const eco = getSpeciesEco(speciesId);
    return SIZE_TIER_LABELS[eco.sizeTier] || 'Médio';
  }

  function calcStats(speciesId) {
    const sp = SPECIES_MAP[speciesId];
    const b = sp.base;
    const m = STAGE_BIO_MULT[sp.stage] || STAGE_BIO_MULT.filhote;
    return {
      maxHp: Math.round(b.hp * m.hp + 16),
      atk:   Math.round(b.atk * m.stat),
      def:   Math.round(b.def * m.stat),
      spd:   Math.round(b.spd * m.stat)
    };
  }

  function buildMovesFor(speciesId) {
    const sp = SPECIES_MAP[speciesId];
    const valid = (sp.moves || []).filter((id) => Boolean(MOVES[id])).slice(0, 4);
    if (valid.length === 0) valid.push('investida');
    return valid.map((id) => ({ id, pp: MOVES[id].pp, maxPp: MOVES[id].pp }));
  }

  function createDinoInstance(speciesId, variant = null) {
    const stats = calcStats(speciesId);
    return {
      uid: `d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      speciesId,
      growth: 0,
      growthSec: 0,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      atk: stats.atk,
      def: stats.def,
      spd: stats.spd,
      variant: variant || null,
      moves: buildMovesFor(speciesId)
    };
  }

  function recalcDino(dino, keepRatio = false) {
    const oldMax = dino.maxHp || 1;
    const stats = calcStats(dino.speciesId);
    const diff = stats.maxHp - oldMax;
    dino.maxHp = stats.maxHp;
    dino.atk = stats.atk;
    dino.def = stats.def;
    dino.spd = stats.spd;
    if (keepRatio) {
      dino.hp = Math.min(dino.maxHp, Math.max(1, dino.hp + Math.max(0, diff)));
    } else {
      dino.hp = Math.min(dino.maxHp, dino.hp);
    }
    if (!Array.isArray(dino.moves) || dino.moves.length === 0 || dino.moves.some((m) => !MOVES[m.id])) {
      dino.moves = buildMovesFor(dino.speciesId);
    }
  }

  // Formato biológico padronizado sem níveis: ex. "Triceratops [Filhote]" ou "T-Rex [Alfa Adulto] ✦"
  function formatDinoDisplayName(dino) {
    const sp = SPECIES_MAP[dino.speciesId];
    return `${sp.speciesName} [${sp.stageLabel}]${dino.variant ? ' ✦' : ''}`;
  }

  function generateWorldSeed() {
    return (Math.floor(Math.random() * 2147483000) + 1000) >>> 0;
  }

  /* ---- Missões de Campo Rápidas (Opcionais, Não Lineares, Persistidas em dinodex_save_v3) ---- */
  const FIELD_MISSIONS = [
    {
      id: 'scan_night_3',
      title: 'Escanear 3 espécies à noite',
      target: 3,
      rewardText: '+120 CR · +2 Crescimento',
      applyReward: () => {
        state.credits = (state.credits || 0) + 120;
        grantCompanionExploreGrowth(2, 'missão noturna');
      }
    },
    {
      id: 'spot_drinking',
      title: 'Encontrar um dinossauro bebendo água',
      target: 1,
      rewardText: '+80 CR · +2 Frutas',
      applyReward: () => {
        state.credits = (state.credits || 0) + 80;
        addCappedResource('berries', 2);
      }
    },
    {
      id: 'survive_blizzard',
      title: 'Sobreviver a uma nevasca na Tundra',
      target: 1,
      rewardText: '+150 CR · +2 Âmbar ✦',
      applyReward: () => {
        state.credits = (state.credits || 0) + 150;
        addCappedResource('fragments', 2);
      }
    },
    {
      id: 'hatch_egg_1',
      title: 'Chocar 1 ovo no Acampamento',
      target: 1,
      rewardText: '+140 CR · +1 Fóssil 🦴',
      applyReward: () => {
        state.credits = (state.credits || 0) + 140;
        addCappedResource('fossils', 1);
      }
    },
    {
      id: 'cook_food_3',
      title: 'Assar 3 alimentos na fogueira',
      target: 3,
      rewardText: '+90 CR · +4 Madeira 🪵',
      applyReward: () => {
        state.credits = (state.credits || 0) + 90;
        addCappedResource('wood', 4);
      }
    }
  ];

  function createDefaultMissionsState() {
    const out = {};
    for (const m of FIELD_MISSIONS) {
      out[m.id] = { progress: 0, completed: false, keys: [] };
    }
    return out;
  }

  function sanitizeMissionsState(raw) {
    const out = createDefaultMissionsState();
    if (!raw || typeof raw !== 'object') return out;
    for (const m of FIELD_MISSIONS) {
      const entry = raw[m.id];
      if (!entry || typeof entry !== 'object') continue;
      const prog = Math.max(0, Math.min(m.target, Math.floor(Number(entry.progress) || 0)));
      const done = Boolean(entry.completed) || prog >= m.target;
      out[m.id] = {
        progress: done ? m.target : prog,
        completed: done,
        keys: Array.isArray(entry.keys) ? entry.keys.slice(0, 12).map(String) : []
      };
    }
    return out;
  }

  const saveSystem = createSaveSystem({
    SPECIES_MAP,
    MOVES,
    BIOME_WEATHER_POOLS,
    generateWorldSeed,
    createDefaultMissionsState,
    sanitizeMissionsState,
    calcStats,
    buildMovesFor,
    normalizeWeatherId,
    getWeatherState: () => weatherState,
    showToast
  });

  const {
    createDefaultTutorialState,
    createFreshState,
    cleanupLegacyStorage,
    loadRawSave,
    clearSavedState
  } = saveSystem;

  let state = createFreshState();

  function saveGame(silent = false) {
    saveSystem.saveState(state, silent);
  }

  function markSeen(speciesId, opts = null) {
    if (!state.dexSeen.includes(speciesId)) {
      state.dexSeen.push(speciesId);
      if (state.started && !(opts && opts.skipXp) && typeof grantExplorerXp === 'function') {
        grantExplorerXp(25, 'nova espécie');
      }
    }
  }

  function markCaught(speciesId, variant = null, opts = null) {
    markSeen(speciesId, opts);
    const isNew = !state.dexCaught.includes(speciesId);
    if (isNew) {
      state.dexCaught.push(speciesId);
      if (typeof explorerState !== 'undefined' && state.started) {
        explorerState.triggerMood('happy', 3.0);
      }
    }
    if (variant === 'albino' || variant === 'melanico') {
      if (!state.dexVariants) state.dexVariants = {};
      if (!state.dexVariants[speciesId]) state.dexVariants[speciesId] = [];
      if (!state.dexVariants[speciesId].includes(variant)) {
        state.dexVariants[speciesId].push(variant);
        if (typeof explorerState !== 'undefined' && state.started) {
          explorerState.triggerMood('happy', 3.0);
        }
      }
      if (state.started && typeof progressCampBoardTask === 'function') {
        progressCampBoardTask('discover_variant', { variant });
      }
    }
  }

  /* ========================================================================
     7. MOTOR DE EXPLORAÇÃO, MISSÕES, DIÁRIOS E BATALHA POR TURNOS
     ======================================================================== */

  let mode = 'TITLE'; // TITLE | STARTER | EXPLORE | DIALOGUE | TRANSITION | BATTLE | VICTORY
  let animTick = 0;
  let lastFrameTime = 0;
  let toastTimer = null;

  const moveState = {
    moving: false,
    fromX: 15, fromY: 11,
    toX: 15, toY: 11,
    progress: 0,
    stepCount: 0,
    heldDirs: [],
    dirReleaseGrace: 0
  };

  const dialogueState = {
    speaker: '',
    lines: [],
    index: 0,
    onComplete: null,
    mood: 'neutral'
  };

  // Estado do Explorador: corrida (Shift / CORRER), furtividade (C / FURTIVO), energia, ações de campo e expressões
  const explorerState = {
    shiftHeld: false,
    touchRunToggle: false,
    stealthToggle: false,
    energy: 100,        // 0..100 (drena ao correr com Shift; mais rápido em Nevasca / Tempestade de Areia)
    exhausted: false,
    lastEnergyKey: '',
    action: null,       // 'dig' | 'axe' | 'discover' | null
    actionTimer: 0,
    mood: 'neutral',    // 'neutral' | 'happy' | 'alert'
    moodTimer: 0,
    sprintSustainedSec: 0,
    reaction: null,     // { kind: 'exclaim' | 'heart', timer, dur }
    exclaimCooldown: 0,
    lastExclaimTargetKey: '',
    lastHudKey: '',
    triggerReaction(kind, dur = 1.4) {
      if (this.reaction && this.reaction.kind === 'heart' && kind === 'exclaim' && this.reaction.timer > 0.3) return;
      this.reaction = { kind, timer: dur, dur };
    },
    isStealth() {
      return this.stealthToggle;
    },
    isSprinting() {
      return !this.stealthToggle && !this.exhausted && this.energy > 0 && (this.shiftHeld || this.touchRunToggle);
    },
    isNearWarmShelter() {
      if (!state || !state.player) return false;
      // Perto do Acampamento Base / Cabana (0,0), Fogueira Portátil acesa (F) ou Fonte Termal (Tundra/Vulcão)
      if (Math.hypot(state.player.x, state.player.y) <= 5.2) return true;
      if (state.activeCampfire && Math.hypot(state.player.x - state.activeCampfire.x, state.player.y - state.activeCampfire.y) <= 4.2) return true;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const c = getWorldTileData(state.player.x + dx, state.player.y + dy);
          if (c && c.prop && c.prop.kind === 'hot_spring') return true;
        }
      }
      return false;
    },
    restoreEnergy() {
      this.energy = 100;
      this.exhausted = false;
      this.syncEnergyBar();
    },
    updateEnergy(dt) {
      if (!state.started || mode !== 'EXPLORE') return;
      const nearShelter = this.isNearWarmShelter();
      const sprintingNow = this.isSprinting() && (moveState.moving || moveState.heldDirs.length > 0);
      const bootsLv = (state.upgrades && state.upgrades.boots) || 0;
      const bootsSave = Math.max(0.72, 1 - bootsLv * 0.12);
      const drainMult = getWeatherEnergyDrainMult();

      if (sprintingNow) {
        const drainRate = 10.5 * drainMult * bootsSave;
        this.energy = Math.max(0, this.energy - drainRate * dt);
        if (this.energy <= 0) {
          this.exhausted = true;
          if (drainMult > 1.35) {
            showToast('❄ Energia baixa no clima severo! Acenda uma Fogueira (F) ou abrigue-se na Cabana (0,0).');
          }
        }
      } else {
        const harshColdOrSand = Math.max(weatherState.blizzardIntensity, weatherState.sandIntensity);
        const regenRate = nearShelter ? 36 : (14.5 - harshColdOrSand * 7.5);
        this.energy = Math.min(100, this.energy + regenRate * dt);
        if (this.exhausted && this.energy >= 22) {
          this.exhausted = false;
        }
      }
      this.syncEnergyBar(nearShelter);
    },
    syncEnergyBar(nearShelter = false) {
      const pct = Math.round(this.energy);
      const cls = nearShelter && pct < 100
        ? 'warm'
        : (this.exhausted || pct <= 25)
          ? 'low'
          : pct <= 55
            ? 'mid'
            : '';
      const key = `${pct}:${cls}`;
      if (key === this.lastEnergyKey) return;
      this.lastEnergyKey = key;
      const fill = document.getElementById('hud-energy-fill');
      if (!fill) return;
      fill.style.width = `${pct}%`;
      fill.classList.remove('mid', 'low', 'warm');
      if (cls) fill.classList.add(cls);
    },
    setStealth(next) {
      this.stealthToggle = Boolean(next);
      const btn = document.getElementById('btn-stealth');
      if (btn) btn.setAttribute('aria-pressed', String(this.stealthToggle));
      const pBtn = document.getElementById('pad-btn-stealth');
      if (pBtn) pBtn.setAttribute('aria-pressed', String(this.stealthToggle));
    },
    triggerAction(kind, dur = 0.7) {
      this.action = kind;
      this.actionTimer = Math.max(this.actionTimer, dur);
    },
    triggerMood(nextMood, dur = 2.4) {
      this.mood = nextMood;
      this.moodTimer = Math.max(this.moodTimer, dur);
    }
  };

  function paintExplorerPortraitCanvas(canvasEl, mood = 'neutral') {
    if (!canvasEl) return;
    const pCtx = canvasEl.getContext('2d');
    if (!pCtx) return;
    pCtx.imageSmoothingEnabled = false;
    pCtx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    const src = getExplorerPortrait(mood);
    pCtx.drawImage(src, 0, 0, src.width, src.height, 0, 0, canvasEl.width, canvasEl.height);
  }

  function updateExplorerHudPortrait(predatorAlertActive = false) {
    const wrap = document.getElementById('hud-portrait-wrap');
    if (!wrap) return;
    const shouldShow = state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE' || mode === 'TRANSITION');
    if (!shouldShow) {
      if (!wrap.classList.contains('hidden')) {
        wrap.classList.add('hidden');
        explorerState.lastHudKey = '';
      }
      return;
    }
    wrap.classList.remove('hidden');

    const resolvedMood = predatorAlertActive
      ? 'alert'
      : (explorerState.moodTimer > 0 ? explorerState.mood : 'neutral');
    const isRunningNow = explorerState.isSprinting() && moveState.moving && mode === 'EXPLORE';
    const isStealthNow = explorerState.isStealth() && mode === 'EXPLORE';
    const moodLabel = resolvedMood === 'alert'
      ? 'ALERTA!'
      : resolvedMood === 'happy'
        ? '✦ NOVO!'
        : isStealthNow
          ? 'FURTIVO'
          : isRunningNow
            ? 'CORRENDO'
            : 'EXPLORADOR';
    const hudKey = `${resolvedMood}_${moodLabel}`;
    if (hudKey === explorerState.lastHudKey) return;
    explorerState.lastHudKey = hudKey;

    wrap.classList.toggle('mood-happy', resolvedMood === 'happy');
    wrap.classList.toggle('mood-alert', resolvedMood === 'alert');
    const tagEl = document.getElementById('hud-portrait-mood');
    if (tagEl) tagEl.textContent = moodLabel;
    paintExplorerPortraitCanvas(document.getElementById('hud-portrait-canvas'), resolvedMood);
  }

  const transitionState = {
    timer: 0,
    duration: 0.42,
    pendingBattle: null
  };

  let battle = null;

  function hideToast() {
    clearTimeout(toastTimer);
    toastTimer = null;
    const el = document.getElementById('toast');
    if (el) el.classList.add('hidden');
  }

  function showToast(msg, opts = null) {
    if ((mode === 'BATTLE' || mode === 'TRANSITION') && !(opts && opts.allowInBattle)) return;
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  function spawnNocturnalPredatorPulse() {
    if (!state.started) return;
    if (getActiveWildDinos().length >= MAX_ACTIVE_WILD_DINOS) return;
    const specialExists = hasActiveSpecialRare();
    let spawned = 0;
    for (const ch of chunkCache.values()) {
      if (spawned >= 2 || ch.dinos.length >= 3 || getActiveWildDinos().length >= MAX_ACTIVE_WILD_DINOS) break;
      const ox = ch.cx * CHUNK_SIZE;
      const oy = ch.cy * CHUNK_SIZE;
      for (let tries = 0; tries < 10; tries++) {
        const lx = 1 + ((Math.random() * (CHUNK_SIZE - 2)) | 0);
        const ly = 1 + ((Math.random() * (CHUNK_SIZE - 2)) | 0);
        const tx = ox + lx;
        const ty = oy + ly;
        const distCamp = Math.hypot(tx, ty);
        if (distCamp < 15.5 || isInCampBounds(tx, ty) || !isTileOffscreen(tx, ty, 2)) continue; // Gera apenas fora da tela e fora da base!
        const cell = ch.cells[ly][lx];
        if (cell.solid || cell.water || (cell.biome !== 'meadow' && cell.biome !== 'forest')) continue;
        if (ch.dinos.some((d) => Math.hypot(d.x - (tx + 0.5), d.y - (ty + 0.5)) < 6.2)) continue;
        const tier = distCamp < 30 ? 'near' : 'mid';
        const nocPool = NOCTURNAL_PREDATORS[tier] || NOCTURNAL_PREDATORS.mid;
        const speciesId = nocPool[(Math.random() * nocPool.length) | 0];
        const sp = SPECIES_MAP[speciesId];
        ch.dinos.push({
          id: `${ch.cx}_${ch.cy}_noc_${Date.now()}_${tries}`,
          speciesId,
          variant: (!specialExists && Math.random() < CHROMATIC_RATE) ? (Math.random() < 0.5 ? 'albino' : 'melanico') : null,
          spottedNotified: false,
          x: tx + 0.5,
          y: ty + 0.5,
          homeX: tx + 0.5,
          homeY: ty + 0.5,
          herdId: null,
          herdX: tx + 0.5,
          herdY: ty + 0.5,
          isNestGuard: false,
          isPredator: sp.stage !== 'filhote' && PREDATOR_TERRITORIAL.has(sp.speciesKey),
          isHerbivoreHerd: false,
          vx: 0,
          vy: 0,
          faceRight: Math.random() < 0.5,
          aiState: 'idle',
          aiTimer: 0.8 + Math.random() * 1.6,
          alertTimer: 0,
          fleeTimer: 0,
          phase: Math.random() * Math.PI * 2,
          scale: getDinoVisualScale(speciesId),
          footRadius: getDinoFootRadius(speciesId)
        });
        spawned += 1;
        break;
      }
    }
  }

  function updateHudTimeIndicator(info = null) {
    const tInfo = info || getTimeOfDayInfo();
    syncAutoLantern(tInfo);
    if (tInfo.phase === lastHudTimePhase) return;
    const prevPhase = lastHudTimePhase;
    lastHudTimePhase = tInfo.phase;
    if (tInfo.phase === 'night' && prevPhase) {
      spawnNocturnalPredatorPulse();
    }
    const timeEl = document.getElementById('hud-time');
    if (!timeEl) return;
    timeEl.textContent = tInfo.label;
    timeEl.classList.remove('phase-day', 'phase-dusk', 'phase-night', 'phase-dawn');
    timeEl.classList.add(tInfo.cls);
  }

  function getCompletedMissionsCount() {
    if (!state.missions) state.missions = createDefaultMissionsState();
    let c = 0;
    for (const m of FIELD_MISSIONS) {
      if (state.missions[m.id] && state.missions[m.id].completed) c++;
    }
    return c;
  }

  function progressMission(missionId, delta = 1, uniqueKey = null) {
    if (!state.started) return false;
    const def = FIELD_MISSIONS.find((m) => m.id === missionId);
    if (!def) return false;
    if (!state.missions) state.missions = createDefaultMissionsState();
    if (!state.missions[missionId]) state.missions[missionId] = { progress: 0, completed: false, keys: [] };
    const st = state.missions[missionId];
    if (st.completed) return false;

    if (uniqueKey) {
      if (!Array.isArray(st.keys)) st.keys = [];
      if (st.keys.includes(uniqueKey)) return false;
      st.keys.push(uniqueKey);
    }

    st.progress = Math.min(def.target, (st.progress || 0) + delta);
    if (st.progress >= def.target) {
      st.completed = true;
      def.applyReward();
      Sound.evolve();
      explorerState.triggerMood('happy', 3.0);
      showToast(`🏆 Missão concluída: ${def.title}! Recompensa: ${def.rewardText}`);
    }
    updateTopHud();
    const dlg = document.getElementById('modal-missions');
    if (dlg && dlg.open) renderMissionsModal();
    saveGame(true);
    return true;
  }

  function renderMissionsModal() {
    const body = document.getElementById('missions-body');
    const sub = document.getElementById('missions-subtitle');
    if (!body) return;
    if (!state.missions) state.missions = createDefaultMissionsState();
    const doneCount = getCompletedMissionsCount();
    if (sub) sub.textContent = `${doneCount}/${FIELD_MISSIONS.length} concluídas · Objetivos opcionais e não lineares`;
    body.innerHTML = '';

    for (const def of FIELD_MISSIONS) {
      const st = state.missions[def.id] || { progress: 0, completed: false };
      const pct = Math.min(100, Math.round((st.progress / def.target) * 100));
      const card = document.createElement('div');
      card.className = `mission-card${st.completed ? ' done' : ''}`;
      card.dataset.missionId = def.id;
      card.innerHTML = `
        <div class="mission-head">
          <span>${st.completed ? '✅ ' : '📋 '}${def.title}</span>
          <span>${st.progress}/${def.target}</span>
        </div>
        <div class="mission-bar-track"><div class="mission-bar-fill" style="width:${pct}%"></div></div>
        <div class="mission-reward">Recompensa: ${def.rewardText}${st.completed ? ' · Recebida!' : ''}</div>
      `;
      body.appendChild(card);
    }
  }

  function openMissionsModal() {
    renderMissionsModal();
    const dlg = document.getElementById('modal-missions');
    if (dlg && !dlg.open) {
      Sound.ui();
      dlg.showModal();
    }
  }

  /* ---- Orientação Inicial Opcional (Dra. Helena — não bloqueia o mapa) ---- */
  let lastHelenaGuideRenderKey = '';

  function ensureTutorialState() {
    if (!state.tutorial || typeof state.tutorial !== 'object') {
      state.tutorial = createDefaultTutorialState();
    }
    if (!state.tutorial.steps || typeof state.tutorial.steps !== 'object') {
      state.tutorial.steps = { scanDino: false, chopTree: false, lightCampfire: false };
    }
    return state.tutorial;
  }

  function getTutorialCompletedCount(t = ensureTutorialState()) {
    let n = 0;
    if (t.steps.scanDino) n++;
    if (t.steps.chopTree) n++;
    if (t.steps.lightCampfire) n++;
    return n;
  }

  function syncHelenaTutorialUi(force = false) {
    const card = document.getElementById('helena-guide-card');
    if (!card) return;
    const t = ensureTutorialState();
    const visible = Boolean(state.started && mode === 'EXPLORE' && !t.completed && !t.dismissed);
    const done = getTutorialCompletedCount(t);
    const key = `${visible ? 1 : 0}|${t.active ? 1 : 0}|${t.steps.scanDino ? 1 : 0}|${t.steps.chopTree ? 1 : 0}|${t.steps.lightCampfire ? 1 : 0}`;
    if (!force && key === lastHelenaGuideRenderKey) return;
    lastHelenaGuideRenderKey = key;

    card.classList.toggle('hidden', !visible);
    if (!visible) return;

    const titleEl = document.getElementById('helena-guide-title');
    const inviteEl = document.getElementById('helena-guide-invite');
    const stepsEl = document.getElementById('helena-guide-steps');
    if (inviteEl) inviteEl.classList.toggle('hidden', Boolean(t.active));
    if (stepsEl) stepsEl.classList.toggle('hidden', !t.active);
    if (titleEl) {
      titleEl.textContent = t.active
        ? `👩‍🔬 Guia da Dra. Helena (${done}/3)`
        : '👩‍🔬 Dra. Helena — Boas-vindas';
    }

    const stepDefs = [
      ['tut-step-scan', Boolean(t.steps.scanDino)],
      ['tut-step-chop', Boolean(t.steps.chopTree)],
      ['tut-step-campfire', Boolean(t.steps.lightCampfire)]
    ];
    for (const [elId, isDone] of stepDefs) {
      const li = document.getElementById(elId);
      if (!li) continue;
      li.classList.toggle('done', isDone);
      const icon = li.querySelector('.helena-step-icon');
      if (icon) icon.textContent = isDone ? '✅' : '☐';
    }
  }

  function acceptHelenaTutorial() {
    const t = ensureTutorialState();
    t.prompted = true;
    t.active = true;
    t.dismissed = false;
    Sound.ui();
    syncHelenaTutorialUi(true);
    showToast('👩‍🔬 Dra. Helena: Complete os 3 passos no seu ritmo — o mapa está livre!');
    saveGame(true);
  }

  function dismissHelenaTutorial() {
    const t = ensureTutorialState();
    t.prompted = true;
    t.active = false;
    t.dismissed = true;
    Sound.back();
    syncHelenaTutorialUi(true);
    showToast('Orientação da Dra. Helena dispensada. Boa exploração!');
    saveGame(true);
  }

  function completeTutorialStep(stepKey) {
    if (!state.started) return false;
    const t = ensureTutorialState();
    if (t.completed || t.dismissed || t.steps[stepKey]) return false;
    t.steps[stepKey] = true;
    const done = getTutorialCompletedCount(t);

    if (done >= 3) {
      t.completed = true;
      t.active = false;
      t.prompted = true;
      state.credits += 50;
      state.bag.amber = (state.bag.amber || 0) + 2;
      Sound.evolve();
      explorerState.triggerMood('happy', 3.0);
      updateTopHud();
      syncHelenaTutorialUi(true);
      showToast('👩‍🔬 Dra. Helena: Guia inicial concluído! +50 CR e +2 Âmbar. Boa exploração!');
      saveGame(true);
      return true;
    }

    if (t.active) {
      const labels = {
        scanDino: 'Escanear um dinossauro',
        chopTree: 'Cortar uma árvore',
        lightCampfire: 'Acender a fogueira'
      };
      syncHelenaTutorialUi(true);
      showToast(`👩‍🔬 Dra. Helena: ${labels[stepKey] || 'Tarefa'} concluído (${done}/3)!`);
      saveGame(true);
      return true;
    }

    syncHelenaTutorialUi(true);
    saveGame(true);
    return true;
  }

  function isLanternEnabled() {
    return Boolean(state.lanternOn);
  }

  function syncLanternUi() {
    const on = isLanternEnabled();
    const topBtn = document.getElementById('btn-lantern');
    if (topBtn) {
      topBtn.textContent = on ? '🔦 ON' : '🌑 OFF';
      topBtn.setAttribute('aria-pressed', String(on));
      topBtn.title = on ? 'Desligar Lanterna (L)' : 'Ligar Lanterna (L)';
    }
    const optBtn = document.getElementById('btn-lantern-opt');
    if (optBtn) {
      optBtn.textContent = on ? '🔦 Lanterna: ON (L)' : '🌑 Lanterna: OFF (L)';
      optBtn.setAttribute('aria-pressed', String(on));
    }
    const padBtn = document.getElementById('pad-btn-lantern');
    if (padBtn) {
      padBtn.textContent = on ? '🔦 LUZ' : '🌑 LUZ';
      padBtn.setAttribute('aria-pressed', String(on));
    }
  }

  function syncAutoLantern(tInfo = null) {
    if (!state.started) return;
    const info = tInfo || getTimeOfDayInfo();
    if (info.phase !== 'night') return;
    const cycleIdx = getCurrentNightCycleIndex();
    if (lanternManualOffCycle === cycleIdx) return;
    if (lanternAutoTriggeredCycle === cycleIdx) return;
    lanternAutoTriggeredCycle = cycleIdx;
    if (!isLanternEnabled()) {
      state.lanternOn = true;
      syncLanternUi();
      if (mode === 'EXPLORE') {
        showToast('🔦 Anoiteceu! Lanterna acesa automaticamente (L para desligar).');
      }
      saveGame(true);
    }
  }

  function toggleLantern(silent = false) {
    const nextOn = !isLanternEnabled();
    state.lanternOn = nextOn;
    const info = getTimeOfDayInfo();
    if (!nextOn && info.phase === 'night') {
      lanternManualOffCycle = getCurrentNightCycleIndex();
    } else if (nextOn) {
      lanternManualOffCycle = null;
    }
    syncLanternUi();
    if (!silent) {
      Sound.ui();
      showToast(state.lanternOn
        ? '🔦 Lanterna ligada! (atalho L)'
        : '🌑 Lanterna desligada! (atalho L)');
    }
    saveGame(true);
    return state.lanternOn;
  }

  function openOptionsModal() {
    syncLanternUi();
    const dlg = document.getElementById('modal-options');
    if (!dlg) return;
    if (dlg.open) {
      dlg.close();
      Sound.back();
      return;
    }
    Sound.ui();
    dlg.showModal();
  }

  function updateTopHud() {
    const biomeDef = getBiomeDefAt(state.player.x, state.player.y);
    const creditsEl = document.getElementById('hud-credits');
    const biomeEl = document.getElementById('hud-biome');
    const coordsEl = document.getElementById('hud-coords');
    const fragEl = document.getElementById('hud-fragments');
    const fossilsEl = document.getElementById('hud-fossils');
    const woodEl = document.getElementById('hud-wood');
    const dexEl = document.getElementById('hud-dex-progress');

    const fmtCoord = (n) => (n >= 0 ? `+${n}` : `${n}`);
    if (creditsEl) creditsEl.textContent = `${state.credits} CR`;
    if (biomeEl) biomeEl.textContent = biomeDef.name;
    if (coordsEl) coordsEl.textContent = `X: ${fmtCoord(state.player.x)} · Y: ${fmtCoord(state.player.y)}`;
    const caps = getBackpackCaps();
    if (fragEl) fragEl.textContent = `${state.fragments || 0}`;
    if (fossilsEl) fossilsEl.textContent = `${state.fossils || 0}`;
    if (woodEl) woodEl.textContent = `${state.wood || 0}`;
    const resChip = fragEl && fragEl.closest('.hud-resources');
    if (resChip) {
      resChip.title = `Âmbar: ${state.fragments || 0}/${caps.fragments} ✦ · Fósseis: ${state.fossils || 0}/${caps.fossils} 🦴 · Madeira: ${state.wood || 0}/${caps.wood} 🪵`;
    }
    if (dexEl) dexEl.textContent = `DinoDex: ${state.dexCaught.length}/${SPECIES_LIST.length}`;
    const lvBadgeEl = document.getElementById('hud-level-badge');
    const xpFillEl = document.getElementById('hud-xp-fill');
    const xpWrapEl = document.getElementById('hud-xp-wrap');
    if (lvBadgeEl || xpFillEl || xpWrapEl) {
      const lv = getExplorerLevel();
      const curXp = Math.max(0, Math.floor(Number(state.explorerXp) || 0));
      const nextXp = getExplorerXpForNextLevel(lv);
      const isMax = lv >= MAX_EXPLORER_LEVEL;
      const pct = isMax ? 100 : Math.min(100, Math.round((curXp / Math.max(1, nextXp)) * 100));
      const b = getExplorerLevelBonuses(lv);
      if (lvBadgeEl) lvBadgeEl.textContent = `NV ${lv}`;
      if (xpFillEl) xpFillEl.style.width = `${pct}%`;
      if (xpWrapEl) {
        const bTxt = lv > 1
          ? ` · Bônus: +${b.woodFoodBonus} mochila, +${Math.round(b.speedBonus * 100)}% vel., -${Math.round(b.discount * 100)}% loja/chocadeira`
          : ' · Suba de nível para ganhar bônus de mochila, velocidade e desconto';
        xpWrapEl.title = isMax
          ? `Nível Máximo de Explorador (Nv. ${lv})${bTxt}`
          : `Nível de Explorador: Nv. ${lv} · ${curXp}/${nextXp} XP${bTxt}`;
      }
    }
    const missionsBtn = document.getElementById('btn-missions');
    if (missionsBtn) missionsBtn.textContent = `Missões ${getCompletedMissionsCount()}/${FIELD_MISSIONS.length}`;
    const snackBtn = document.getElementById('btn-quick-snack');
    if (snackBtn) {
      const rB = (state.bag && state.bag.roastedBerry) || 0;
      const gM = (state.bag && state.bag.grilledMushroom) || 0;
      const totalCooked = rB + gM;
      if (state.started && totalCooked > 0) {
        snackBtn.textContent = `${gM > 0 ? '🍄' : '🍎'} ${totalCooked} (Q)`;
        snackBtn.classList.remove('hidden');
      } else {
        snackBtn.classList.add('hidden');
      }
    }
    syncLanternUi();
    updateHudTimeIndicator();
  }

  // Habilidades passivas de campo do Dinossauro Companheiro (desbloqueadas ao evoluir para Jovem / Adulto / Alfa)
  function getCompanionPassive(dino) {
    if (!dino) return null;
    const sp = SPECIES_MAP[dino.speciesId];
    if (!sp) return null;
    if (sp.stage === 'filhote') {
      return {
        kind: 'locked',
        active: false,
        name: 'Passiva: Em Crescimento',
        desc: 'Cresça até Jovem/Adulto explorando, vencendo encontros ou comendo frutas para desbloquear Faro ou Aura Noturna.'
      };
    }
    if (sp.type === 'fogo' || sp.type === 'agua' || dino.variant) {
      return {
        kind: 'illuminate',
        active: true,
        name: '✨ Aura Luminosa Noturna',
        desc: 'Ilumina a área ao redor do companheiro à noite, ampliando a visibilidade.'
      };
    }
    return {
      kind: 'sniff',
      active: true,
      name: '🔎 Faro de Escavações',
      desc: 'Fareja pontos de escavação e veios de âmbar próximos com pulso indicador no terreno.'
    };
  }

  // Crescimento biológico fixo por porte (sem aleatoriedade):
  //  Filhote → Jovem: Pequenos 300s (5m), Médios 345s (5m45s), Grandes 390s (6m30s), Gigantes 420s (7m)
  //  Jovem → Adulto/Alfa: Pequenos 540s (9m), Médios 580s (9m40s), Grandes 620s (10m20s), Gigantes 660s (11m)
  function getDinoGrowthSecSafe(dino) {
    if (!dino) return 0;
    if (typeof dino.growthSec === 'number' && Number.isFinite(dino.growthSec)) return Math.max(0, dino.growthSec);
    const sp = SPECIES_MAP[dino.speciesId];
    const needed = getGrowthDurationSeconds(dino.speciesId);
    if (needed > 0 && sp && sp.growthThreshold && dino.growth > 0) {
      dino.growthSec = Math.min(needed, (dino.growth / sp.growthThreshold) * needed);
      return dino.growthSec;
    }
    dino.growthSec = 0;
    return 0;
  }

  function advanceDinoGrowth(dino, deltaSec, sourceLabel = 'tempo', isLead = false) {
    if (!dino || deltaSec <= 0) return false;
    const sp = SPECIES_MAP[dino.speciesId];
    if (!sp || !sp.evolveTo) return false;
    const needed = getGrowthDurationSeconds(dino.speciesId);
    if (needed <= 0) return false;

    const cur = getDinoGrowthSecSafe(dino) + deltaSec;
    dino.growthSec = cur;
    if (sp.growthThreshold) {
      dino.growth = Math.min(sp.growthThreshold, (cur / needed) * sp.growthThreshold);
    }

    if (cur >= needed) {
      const nextId = sp.evolveTo;
      const wasBaby = sp.stage === 'filhote';
      dino.speciesId = nextId;
      dino.growthSec = 0;
      dino.growth = 0;
      dino.moves = buildMovesFor(nextId);
      recalcDino(dino, true);
      markCaught(nextId, dino.variant);
      if (isLead || (getActiveLeadCompanion() && getActiveLeadCompanion().uid === dino.uid)) {
        companion.notifyLeaderChanged();
      }
      if (typeof syncCampDinos === 'function') syncCampDinos();
      explorerState.triggerMood('happy', 3.4);
      Sound.evolve();
      updateTopHud();
      const pass = isLead ? getCompanionPassive(dino) : null;
      const passTxt = (wasBaby && pass && pass.active) ? ` Desbloqueou ${pass.name}!` : '';
      showToast(`✦ Crescimento concluído (${sourceLabel})! Tornou-se ${formatDinoDisplayName(dino)}!${passTxt}`);
      saveGame(true);
      return true;
    }
    return false;
  }

  let feederSaveTimer = 0;
  function updateDinoGrowthTimers(dt) {
    if (!state.started || mode !== 'EXPLORE' || dt <= 0) return;
    const lead = getActiveLeadCompanion();
    const inCamp = isInCampBounds(state.player.x, state.player.y);
    const feederActive = Boolean(state.campFeeder && state.campFeeder.food > 0);
    const FEEDER_MULT = 2.5;
    let boostedAny = false;
    for (const d of (state.party || [])) {
      const isLead = Boolean(lead && lead.uid === d.uid);
      const sp = SPECIES_MAP[d.speciesId];
      const canGrow = Boolean(sp && sp.evolveTo && (sp.stage === 'filhote' || sp.stage === 'jovem'));
      const getsBoost = feederActive && canGrow && (!isLead || inCamp);
      if (getsBoost) boostedAny = true;
      advanceDinoGrowth(d, getsBoost ? dt * FEEDER_MULT : dt, getsBoost ? 'comedouro do acampamento' : 'crescimento natural', isLead);
    }
    for (const d of (state.storage || [])) {
      const sp = SPECIES_MAP[d.speciesId];
      const canGrow = Boolean(sp && sp.evolveTo && (sp.stage === 'filhote' || sp.stage === 'jovem'));
      const getsBoost = feederActive && canGrow;
      if (getsBoost) boostedAny = true;
      advanceDinoGrowth(d, getsBoost ? dt * FEEDER_MULT : dt, getsBoost ? 'comedouro do acampamento' : 'crescimento no cercado', false);
    }
    if (boostedAny && state.campFeeder && state.campFeeder.food > 0) {
      state.campFeeder.food = Math.max(0, state.campFeeder.food - dt * 0.25);
      feederSaveTimer += dt;
      if (feederSaveTimer >= 15 || state.campFeeder.food <= 0) {
        feederSaveTimer = 0;
        saveGame(true);
      }
    }
  }

  // Crescimento biológico do companheiro por exploração (bônus fixo determinístico em segundos)
  function grantCompanionExploreGrowth(amount = 1, sourceLabel = 'exploração') {
    const lead = getActiveLeadCompanion();
    if (!lead) return;
    advanceDinoGrowth(lead, Math.max(1, amount) * 15, sourceLabel, true);
  }

  // Fogueira Portátil (F): consome 2 Madeiras (ou reabre se já estiver perto), cura, avança ciclo dia/noite e aprimora equipamentos
  function setDayPhaseTarget(targetPhase) {
    const cur = getTimeOfDayInfo();
    // Amanhecer/Dia = 0.08 (início dos 5 min de dia), Anoitecer/Noite = 0.56 (início dos 5 min de noite)
    const targetNorm = targetPhase === 'night' ? 0.56 : 0.08;
    let deltaNorm = targetNorm - cur.t;
    if (deltaNorm <= 0.05) {
      deltaNorm += 1;
      state.dayCycles = (state.dayCycles || 0) + 1;
    }
    dayTimeOffset += deltaNorm * DAY_CYCLE_DURATION;
    if (targetPhase === 'day') state.dayCycles = (state.dayCycles || 0) + 0.5;
    updateHudTimeIndicator();
    Sound.campfire();
    showToast(targetPhase === 'night'
      ? '🌙 O tempo avançou até o Anoitecer! Predadores noturnos e vaga-lumes despertam.'
      : '☀ O sol nasceu! Um novo dia começa na expedição.');
    saveGame(true);
    renderCampfireModal();
  }

  function placeOrOpenCampfire() {
    if (!state.started || mode !== 'EXPLORE') return;
    if (isAnyDialogOpen()) {
      const dlg = document.getElementById('modal-campfire');
      if (dlg && dlg.open) dlg.close();
      return;
    }

    const nearExisting = state.activeCampfire &&
      Math.hypot(state.activeCampfire.x - state.player.x, state.activeCampfire.y - state.player.y) <= 2.4;
    const inCamp = isInCampBounds(state.player.x, state.player.y);

    if (nearExisting || inCamp) {
      if (nearExisting && state.activeCampfire.lit === false) {
        state.activeCampfire.lit = true;
        Sound.campfire();
        showToast('🔥 Fogueira de pedras reacendida!');
        saveGame(true);
      } else {
        Sound.campfire();
      }
      openCampfireModal(false);
      return;
    }

    const woodCost = 2;
    if ((state.wood || 0) < woodCost) {
      Sound.back();
      showToast(`🔥 Precisa de ${woodCost} Madeiras para a Fogueira (você tem ${state.wood || 0} 🪵). Use E com o Machado em árvores!`);
      return;
    }

    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const dirOrder = [state.player.dir || 'down', 'down', 'right', 'left', 'up'];
    let placeX = state.player.x;
    let placeY = state.player.y;
    for (const d of dirOrder) {
      const [dx, dy] = offsets[d] || [0, 1];
      const fx = state.player.x + dx;
      const fy = state.player.y + dy;
      const frontCell = getWorldTileData(fx, fy);
      if (frontCell && !frontCell.solid && !frontCell.water && !frontCell.lava) {
        placeX = fx;
        placeY = fy;
        break;
      }
    }

    state.wood -= woodCost;
    state.activeCampfire = { x: placeX, y: placeY, lit: true };
    for (let i = 0; i < 10; i++) {
      stepFx.push({
        kind: 'sparkle',
        x: placeX * TILE_SIZE + 16 + (Math.random() - 0.5) * 14,
        y: placeY * TILE_SIZE + 18,
        vx: (Math.random() - 0.5) * 28,
        vy: -26 - Math.random() * 28,
        t: 0,
        dur: 0.55 + Math.random() * 0.25,
        col: i % 2 === 0 ? '#FFB84A' : '#FFF2A6'
      });
    }
    Sound.campfire();
    updateTopHud();
    showToast(`🔥 Fogueira Portátil acesa! (-${woodCost} Madeiras)`);
    completeTutorialStep('lightCampfire');
    saveGame(true);
    openCampfireModal(true);
  }

  function openCampfireModal(justLit = false) {
    renderCampfireModal(justLit);
    const dlg = document.getElementById('modal-campfire');
    if (dlg && !dlg.open) dlg.showModal();
  }

  function buyFieldUpgrade(kind) {
    if (!state.upgrades) state.upgrades = { lantern: 0, boots: 0 };
    const curLv = state.upgrades[kind] || 0;
    if (curLv >= 2) return;
    const cost = kind === 'lantern'
      ? (curLv === 0 ? { berries: 3, wood: 2, fragments: 0 } : { berries: 5, wood: 0, fragments: 1 })
      : (curLv === 0 ? { berries: 3, wood: 2, fragments: 0 } : { berries: 5, wood: 4, fragments: 0 });

    if ((state.bag.berries || 0) < cost.berries || (state.wood || 0) < cost.wood || (state.fragments || 0) < cost.fragments) {
      Sound.back();
      showToast('Recursos insuficientes para este aprimoramento!');
      return;
    }
    state.bag.berries -= cost.berries;
    state.wood -= cost.wood;
    state.fragments -= cost.fragments;
    state.upgrades[kind] = curLv + 1;
    Sound.evolve();
    explorerState.triggerMood('happy', 2.6);
    updateTopHud();
    showToast(kind === 'lantern'
      ? `🔦 Lanterna aprimorada para Nível ${curLv + 1}! Alcance noturno ampliado.`
      : `🥾 Botas aprimoradas para Nível ${curLv + 1}! Velocidade de expedição aumentada.`);
    saveGame(true);
    renderCampfireModal();
  }

  /* ---- Culinária Simples na Fogueira (F) e Cabana (0, 0) ---- */
  const COOK_RECIPES = [
    {
      id: 'roastedBerry',
      inputKey: 'berries',
      inputLabel: 'Fruta',
      label: '🍎 Fruta Assada',
      energy: 45,
      heal: 0
    },
    {
      id: 'grilledMushroom',
      inputKey: 'mushrooms',
      inputLabel: 'Cogumelo',
      label: '🍄 Cogumelo Grelhado',
      energy: 65,
      heal: 10
    }
  ];

  function cookFoodRecipe(recipeId) {
    const rec = COOK_RECIPES.find((r) => r.id === recipeId);
    if (!rec) return false;
    const have = (state.bag && state.bag[rec.inputKey]) || 0;
    if (have <= 0) {
      Sound.back();
      showToast(`Sem ${rec.inputLabel} na mochila! Colete arbustos de frutas/cogumelos no campo.`);
      return false;
    }
    const gained = addCappedResource(rec.id, 1);
    if (gained <= 0) {
      Sound.back();
      showToast('Mochila cheia deste alimento assado! Melhore a Mochila na Cabana (0,0).');
      return false;
    }
    state.bag[rec.inputKey] = have - 1;
    Sound.campfire();
    explorerState.triggerMood('happy', 2.0);
    progressMission('cook_food_3', 1);
    updateTopHud();
    showToast(`🍳 ${rec.label} preparada! Use com Q ou clique no ícone sob o retrato (+${rec.energy} Energia).`);
    saveGame(true);
    return true;
  }

  function consumeCookedFood(preferredId = null) {
    if (!state.started || !state.bag) return false;
    const order = preferredId
      ? [preferredId, ...COOK_RECIPES.map((r) => r.id).filter((id) => id !== preferredId)]
      : ['grilledMushroom', 'roastedBerry'];
    const chosenId = order.find((id) => (state.bag[id] || 0) > 0);
    if (!chosenId) {
      Sound.back();
      showToast('Sem alimentos assados! Acenda uma Fogueira (F) ou use a Cabana (0,0) para cozinhar.');
      return false;
    }
    const rec = COOK_RECIPES.find((r) => r.id === chosenId);
    state.bag[chosenId] = Math.max(0, (state.bag[chosenId] || 0) - 1);
    const beforeE = explorerState.energy;
    explorerState.energy = Math.min(100, explorerState.energy + rec.energy);
    if (explorerState.energy >= 20) explorerState.exhausted = false;
    explorerState.syncEnergyBar(false);
    let healNote = '';
    if (rec.heal > 0) {
      const lead = getActiveLeadCompanion();
      if (lead && lead.hp > 0 && lead.hp < lead.maxHp) {
        lead.hp = Math.min(lead.maxHp, lead.hp + rec.heal);
        healNote = ` e +${rec.heal} HP no companheiro`;
      }
    }
    Sound.eat();
    explorerState.triggerMood('happy', 1.8);
    updateTopHud();
    showToast(`🍽 Comeu ${rec.label}! Energia ${Math.round(beforeE)}% → ${Math.round(explorerState.energy)}%${healNote}.`);
    saveGame(true);
    return true;
  }

  function appendCookingSection(parentEl, onRefresh) {
    const secCook = document.createElement('section');
    secCook.className = 'campfire-section';
    const rB = (state.bag && state.bag.roastedBerry) || 0;
    const gM = (state.bag && state.bag.grilledMushroom) || 0;
    secCook.innerHTML = `<h3>🍳 Cozinhar na Brasa (Assados: 🍎 ${rB} · 🍄 ${gM})</h3><div class="campfire-grid"></div>`;
    const grid = secCook.querySelector('.campfire-grid');

    COOK_RECIPES.forEach((rec) => {
      const ingQty = (state.bag && state.bag[rec.inputKey]) || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.cookRecipe = rec.id;
      btn.className = `retro-btn ${ingQty > 0 ? 'retro-btn-amber' : 'retro-btn-neutral'}`;
      btn.textContent = `Assar ${rec.label} (${ingQty} ${rec.inputLabel})`;
      btn.disabled = ingQty <= 0;
      btn.addEventListener('click', () => {
        if (cookFoodRecipe(rec.id)) onRefresh();
      });
      grid.appendChild(btn);
    });

    if (rB > 0 || gM > 0) {
      const eatBtn = document.createElement('button');
      eatBtn.type = 'button';
      eatBtn.dataset.consumeCooked = '1';
      eatBtn.className = 'retro-btn retro-btn-primary';
      eatBtn.textContent = `🍽 Comer Agora (Q) · +Energia`;
      eatBtn.addEventListener('click', () => {
        if (consumeCookedFood()) onRefresh();
      });
      grid.appendChild(eatBtn);
    }

    parentEl.appendChild(secCook);
  }

  function renderCampfireModal() {
    const sub = document.getElementById('campfire-subtitle');
    const body = document.getElementById('campfire-body');
    if (!body) return;
    const wood = state.wood || 0;
    const berries = state.bag.berries || 0;
    const fish = state.bag.fish || 0;
    const lead = getActiveLeadCompanion();
    const passive = getCompanionPassive(lead);
    const up = state.upgrades || { lantern: 0, boots: 0 };
    if (sub) sub.textContent = `Madeira: ${wood} 🪵 · Frutas: ${berries} 🌿 · Peixes: ${fish} 🐟 · Âmbar: ${state.fragments} ✦`;

    body.innerHTML = '';

    // 1. Descanso e Ciclo Dia/Noite
    const secRest = document.createElement('section');
    secRest.className = 'campfire-section';
    secRest.innerHTML = '<h3>Descanso & Ciclo do Dia</h3><div class="campfire-grid"></div>';
    const gRest = secRest.querySelector('.campfire-grid');

    const btnHeal = document.createElement('button');
    btnHeal.type = 'button';
    btnHeal.className = 'retro-btn retro-btn-primary';
    btnHeal.textContent = '💚 Recuperar Energia';
    btnHeal.addEventListener('click', () => {
      healFullParty();
      renderCampfireModal();
    });
    gRest.appendChild(btnHeal);

    const btnDawn = document.createElement('button');
    btnDawn.type = 'button';
    btnDawn.className = 'retro-btn retro-btn-amber';
    btnDawn.textContent = '☀ Avançar p/ Amanhecer';
    btnDawn.addEventListener('click', () => setDayPhaseTarget('day'));
    gRest.appendChild(btnDawn);

    const btnDusk = document.createElement('button');
    btnDusk.type = 'button';
    btnDusk.className = 'retro-btn retro-btn-neutral';
    btnDusk.textContent = '🌙 Avançar p/ Anoitecer';
    btnDusk.addEventListener('click', () => setDayPhaseTarget('night'));
    gRest.appendChild(btnDusk);

    const btnDex = document.createElement('button');
    btnDex.type = 'button';
    btnDex.className = 'retro-btn retro-btn-neutral';
    btnDex.textContent = '📖 Abrir DinoDex';
    btnDex.addEventListener('click', () => {
      document.getElementById('modal-campfire').close();
      openDinoDexModal();
    });
    gRest.appendChild(btnDex);

    // Permite alternar a fogueira portátil de campo entre acesa (campfire_lit.png) e apagada (campfire_out.png)
    const nearPortableFire = state.activeCampfire && !isInCampBounds(state.player.x, state.player.y) &&
      Math.hypot(state.activeCampfire.x - state.player.x, state.activeCampfire.y - state.player.y) <= 2.6;
    if (nearPortableFire) {
      const isLit = state.activeCampfire.lit !== false;
      const btnToggleFire = document.createElement('button');
      btnToggleFire.type = 'button';
      btnToggleFire.id = 'btn-toggle-portable-fire';
      btnToggleFire.className = `retro-btn ${isLit ? 'retro-btn-neutral' : 'retro-btn-amber'}`;
      btnToggleFire.textContent = isLit ? '🪨 Apagar Fogueira' : '🔥 Acender Fogueira';
      btnToggleFire.addEventListener('click', () => {
        state.activeCampfire.lit = !isLit;
        Sound.campfire();
        showToast(state.activeCampfire.lit ? '🔥 Fogueira acesa!' : '🪨 Fogueira apagada (anel de pedras preservado).');
        saveGame(true);
        renderCampfireModal();
      });
      gRest.appendChild(btnToggleFire);
    }
    body.appendChild(secRest);

    // 1b. Culinária Simples na Fogueira (Fruta Assada e Cogumelo Grelhado)
    appendCookingSection(body, renderCampfireModal);

    // 2. Companheiro Ativo & Alimentação
    const secComp = document.createElement('section');
    secComp.className = 'campfire-section';
    const leadTitle = lead ? formatDinoDisplayName(lead) : 'Nenhum';
    const passHtml = passive ? `<span class="companion-passive-pill">${passive.name}</span><p class="campfire-note">${passive.desc}</p>` : '';
    secComp.innerHTML = `<h3>Companheiro Ativo: ${leadTitle}</h3>${passHtml}<div class="campfire-grid"></div>`;
    const gComp = secComp.querySelector('.campfire-grid');

    const btnSwap = document.createElement('button');
    btnSwap.type = 'button';
    btnSwap.className = 'retro-btn retro-btn-primary';
    btnSwap.textContent = '🦖 Trocar Companheiro';
    btnSwap.addEventListener('click', () => {
      document.getElementById('modal-campfire').close();
      openPartyModal('party');
    });
    gComp.appendChild(btnSwap);

    if (lead && berries > 0) {
      const btnFeedB = document.createElement('button');
      btnFeedB.type = 'button';
      btnFeedB.className = 'retro-btn retro-btn-amber';
      btnFeedB.textContent = `🌿 Dar Fruta (${berries})`;
      btnFeedB.addEventListener('click', () => {
        feedDino(lead, 'berries');
        renderCampfireModal();
      });
      gComp.appendChild(btnFeedB);
    }
    body.appendChild(secComp);

    // 3. Aprimoramentos de Campo (Lanterna e Velocidade usando Frutas/Madeira/Âmbar)
    const secUp = document.createElement('section');
    secUp.className = 'campfire-section';
    secUp.innerHTML = '<h3>Oficina de Campo (Frutas & Recursos)</h3><div class="campfire-grid"></div>';
    const gUp = secUp.querySelector('.campfire-grid');

    const btnLantern = document.createElement('button');
    btnLantern.type = 'button';
    btnLantern.className = 'retro-btn retro-btn-neutral';
    if (up.lantern >= 2) {
      btnLantern.textContent = '🔦 Lanterna Nv. MÁX';
      btnLantern.disabled = true;
    } else {
      const lCostTxt = up.lantern === 0 ? '3🌿 + 2🪵' : '5🌿 + 1✦';
      btnLantern.textContent = `🔦 Lanterna Nv.${up.lantern + 1} (${lCostTxt})`;
      btnLantern.addEventListener('click', () => buyFieldUpgrade('lantern'));
    }
    gUp.appendChild(btnLantern);

    const btnBoots = document.createElement('button');
    btnBoots.type = 'button';
    btnBoots.className = 'retro-btn retro-btn-neutral';
    if (up.boots >= 2) {
      btnBoots.textContent = '🥾 Botas Nv. MÁX';
      btnBoots.disabled = true;
    } else {
      const bCostTxt = up.boots === 0 ? '3🌿 + 2🪵' : '5🌿 + 4🪵';
      btnBoots.textContent = `🥾 Velocidade Nv.${up.boots + 1} (${bCostTxt})`;
      btnBoots.addEventListener('click', () => buyFieldUpgrade('boots'));
    }
    gUp.appendChild(btnBoots);
    body.appendChild(secUp);
  }

  // ---- Menu da Cabana de Expedição (Base em 0, 0): Descanso gratuito, Companheiro da DinoDex e Oficina de Upgrades ----
  function selectCompanionFromDex(speciesId) {
    // 1. Se já está na equipe, coloca na frente (líder)
    const pIdx = state.party.findIndex((d) => d.speciesId === speciesId);
    if (pIdx >= 0) {
      const [picked] = state.party.splice(pIdx, 1);
      state.party.unshift(picked);
      companion.notifyLeaderChanged();
      companion.reset('world', state.player.x, state.player.y);
      Sound.ui();
      saveGame(true);
      showToast(`🦖 ${formatDinoDisplayName(picked)} agora acompanha você!`);
      renderCabinModal();
      return;
    }
    // 2. Se está no Cercado, traz como líder (movendo o 6º para o Cercado se cheia)
    const sIdx = state.storage.findIndex((d) => d.speciesId === speciesId);
    if (sIdx >= 0) {
      const [picked] = state.storage.splice(sIdx, 1);
      if (state.party.length >= 6) {
        state.storage.push(state.party.pop());
      }
      state.party.unshift(picked);
      companion.notifyLeaderChanged();
      companion.reset('world', state.player.x, state.player.y);
      Sound.ui();
      saveGame(true);
      showToast(`🦖 ${formatDinoDisplayName(picked)} veio do Cercado para acompanhar você!`);
      renderCabinModal();
      return;
    }
    // 3. Espécie catalogada na DinoDex: chama como novo companheiro ativo!
    const vars = (state.dexVariants && state.dexVariants[speciesId]) || [];
    const inst = createDinoInstance(speciesId, vars[0] || null);
    if (state.party.length >= 6) {
      state.storage.push(state.party.pop());
    }
    state.party.unshift(inst);
    companion.notifyLeaderChanged();
    companion.reset('world', state.player.x, state.player.y);
    Sound.ui();
    saveGame(true);
    showToast(`🦖 ${formatDinoDisplayName(inst)} agora acompanha o Explorador!`);
    renderCabinModal();
  }

  /* ---- Equipamentos da Cabana (Lanterna, Botas de Campo, Mochila Maior e Ferramentas) ---- */
  const BACKPACK_TIERS = [
    { wood: 20, fragments: 15, fossils: 10, food: 12 },
    { wood: 35, fragments: 25, fossils: 18, food: 20 },
    { wood: 55, fragments: 40, fossils: 28, food: 32 },
    { wood: 80, fragments: 60, fossils: 45, food: 50 }
  ];

  const CABIN_EQUIP_DEFS = {
    lantern: {
      key: 'lantern',
      label: '🔦 Lanterna Aprimorada',
      maxLv: 3,
      costs: [
        { wood: 3, fragments: 1, fossils: 0 },
        { wood: 5, fragments: 2, fossils: 1 },
        { wood: 7, fragments: 3, fossils: 2 }
      ],
      desc: (lv) => `Alcance noturno ${142 + lv * 48}px · Abertura ${Math.round((0.54 + lv * 0.10) * 114)}°`
    },
    boots: {
      key: 'boots',
      label: '🥾 Botas de Campo',
      maxLv: 3,
      costs: [
        { wood: 3, fragments: 0, fossils: 1 },
        { wood: 5, fragments: 1, fossils: 2 },
        { wood: 7, fragments: 2, fossils: 3 }
      ],
      desc: (lv) => {
        const wPct = [74, 84, 93, 100][Math.min(3, lv)];
        const sPct = [80, 88, 95, 100][Math.min(3, lv)];
        return `Água rasa ${wPct}% · Neve ${sPct}% · Velocidade +${lv * 8}%`;
      }
    },
    backpack: {
      key: 'backpack',
      label: '🎒 Mochila Maior',
      maxLv: 3,
      costs: [
        { wood: 4, fragments: 1, fossils: 0 },
        { wood: 6, fragments: 2, fossils: 1 },
        { wood: 8, fragments: 3, fossils: 2 }
      ],
      desc: (lv) => {
        const cap = BACKPACK_TIERS[Math.min(3, lv)];
        return `Capacidade: ${cap.wood}🪵 · ${cap.fragments}✦ · ${cap.fossils}🦴 · ${cap.food} alimentos`;
      }
    },
    tools: {
      key: 'tools',
      label: '🪓⛏ Ferramentas',
      maxLv: 2,
      costs: [
        { wood: 4, fragments: 0, fossils: 1 },
        { wood: 6, fragments: 1, fossils: 2 }
      ],
      desc: (lv) => `Corte e escavação mais rápidos · Bônus de coleta Nv.${lv}`
    }
  };

  const MAX_EXPLORER_LEVEL = 30;

  function getExplorerLevel() {
    return Math.max(1, Math.min(MAX_EXPLORER_LEVEL, Math.floor(Number(state && state.explorerLevel) || 1)));
  }

  function getExplorerXpForNextLevel(lv = getExplorerLevel()) {
    return 60 + (Math.max(1, lv) - 1) * 35;
  }

  function getExplorerLevelBonuses(lv = getExplorerLevel()) {
    const extraLv = Math.max(0, lv - 1);
    return {
      woodFoodBonus: Math.min(20, extraLv * 2),
      rareCapBonus: Math.min(10, extraLv),
      speedBonus: Math.min(0.15, Number((extraLv * 0.015).toFixed(3))),
      discount: Math.min(0.20, Number((extraLv * 0.02).toFixed(2)))
    };
  }

  function getDiscountedCost(baseCost) {
    const d = getExplorerLevelBonuses().discount;
    return Math.max(1, Math.round(Number(baseCost || 0) * (1 - d)));
  }

  function grantExplorerXp(amount, reason = '') {
    const gain = Math.floor(Number(amount) || 0);
    if (!state || !state.started || gain <= 0) {
      return { gained: 0, leveledUp: false, level: getExplorerLevel() };
    }
    let lv = getExplorerLevel();
    let xp = Math.max(0, Math.floor(Number(state.explorerXp) || 0));
    if (lv >= MAX_EXPLORER_LEVEL) {
      state.explorerLevel = MAX_EXPLORER_LEVEL;
      state.explorerXp = 0;
      return { gained: 0, leveledUp: false, level: lv };
    }
    xp += gain;
    let leveledUp = false;
    while (lv < MAX_EXPLORER_LEVEL) {
      const need = getExplorerXpForNextLevel(lv);
      if (xp < need) break;
      xp -= need;
      lv += 1;
      leveledUp = true;
    }
    if (lv >= MAX_EXPLORER_LEVEL) xp = 0;
    state.explorerLevel = lv;
    state.explorerXp = xp;
    updateTopHud();
    if (leveledUp) {
      const b = getExplorerLevelBonuses(lv);
      Sound.levelUp();
      if (typeof explorerState !== 'undefined') explorerState.triggerMood('happy', 3.4);
      showToast(`⭐ Nível de Explorador ${lv}! Mochila +${b.woodFoodBonus}, Velocidade +${Math.round(b.speedBonus * 100)}%, Desconto -${Math.round(b.discount * 100)}%`, 4600);
      saveGame(true);
    }
    return { gained: gain, leveledUp, level: lv, xp, nextXp: getExplorerXpForNextLevel(lv), reason };
  }

  function getBackpackCaps() {
    const lv = Math.max(0, Math.min(3, (state.upgrades && state.upgrades.backpack) || 0));
    const base = BACKPACK_TIERS[lv];
    const b = getExplorerLevelBonuses();
    return {
      wood: base.wood + b.woodFoodBonus,
      food: base.food + b.woodFoodBonus,
      fragments: base.fragments + b.rareCapBonus,
      fossils: base.fossils + b.rareCapBonus
    };
  }

  function addCappedResource(kind, amount) {
    const caps = getBackpackCaps();
    if (kind === 'wood') {
      const cur = state.wood || 0;
      const max = Math.max(cur, caps.wood);
      const next = Math.min(max, cur + amount);
      state.wood = next;
      return next - cur;
    }
    if (kind === 'fragments') {
      const cur = state.fragments || 0;
      const max = Math.max(cur, caps.fragments);
      const next = Math.min(max, cur + amount);
      state.fragments = next;
      return next - cur;
    }
    if (kind === 'fossils') {
      const cur = state.fossils || 0;
      const max = Math.max(cur, caps.fossils);
      const next = Math.min(max, cur + amount);
      state.fossils = next;
      return next - cur;
    }
    if (kind === 'berries' || kind === 'fish' || kind === 'mushrooms' || kind === 'roastedBerry' || kind === 'grilledMushroom') {
      const cur = (state.bag && state.bag[kind]) || 0;
      const max = Math.max(cur, caps.food);
      const next = Math.min(max, cur + amount);
      state.bag[kind] = next;
      return next - cur;
    }
    return amount;
  }

  function getLanternStats() {
    const lv = Math.max(0, Math.min(3, (state.upgrades && state.upgrades.lantern) || 0));
    return {
      level: lv,
      coneLen: 142 + lv * 48,
      halfSpread: Number((0.54 + lv * 0.10).toFixed(3)),
      haloRadius: 44 + lv * 14
    };
  }

  function getExplorerMoveSpeed(inShallow, inSnow) {
    const bootsLv = Math.max(0, Math.min(3, (state.upgrades && state.upgrades.boots) || 0));
    const shallowMult = [0.74, 0.84, 0.93, 1.0][bootsLv];
    const snowMult = [0.80, 0.88, 0.95, 1.0][bootsLv];
    const terrainMult = inShallow ? shallowMult : (inSnow ? snowMult : 1.0);
    const bootsBonus = 1 + bootsLv * 0.08;
    const stanceMult = explorerState.isStealth() ? 0.64 : (explorerState.isSprinting() ? 1.5 : 1.0);
    const levelSpeedMult = 1 + getExplorerLevelBonuses().speedBonus;
    return 6.5 * terrainMult * bootsBonus * stanceMult * levelSpeedMult;
  }

  function formatCostText(cost) {
    const parts = [];
    if (cost.wood) parts.push(`${cost.wood}🪵`);
    if (cost.fragments) parts.push(`${cost.fragments}✦`);
    if (cost.fossils) parts.push(`${cost.fossils}🦴`);
    return parts.join(' + ');
  }

  let activeCabinTab = 'base';

  function buyCabinUpgrade(kind) {
    if (!state.upgrades) state.upgrades = { lantern: 0, boots: 0, tools: 0, backpack: 0 };
    const def = CABIN_EQUIP_DEFS[kind];
    if (!def) return false;
    const curLv = state.upgrades[kind] || 0;
    if (curLv >= def.maxLv) return false;
    const cost = def.costs[curLv];

    if ((state.wood || 0) < cost.wood || (state.fragments || 0) < cost.fragments || (state.fossils || 0) < cost.fossils) {
      Sound.back();
      showToast('Recursos insuficientes! Colete Madeira (Machado), Âmbar e Fósseis (Picareta).');
      return false;
    }
    state.wood -= cost.wood;
    state.fragments -= cost.fragments;
    state.fossils -= cost.fossils;
    state.upgrades[kind] = curLv + 1;
    Sound.evolve();
    explorerState.triggerMood('happy', 2.8);
    updateTopHud();
    showToast(`${def.label} aprimorado p/ Nv.${curLv + 1}! ${def.desc(curLv + 1)}`);
    saveGame(true);
    renderCabinModal(activeCabinTab);
    return true;
  }

  function openCabinModal(tab = null) {
    if (tab) activeCabinTab = tab;
    renderCabinModal(activeCabinTab);
    const dlg = document.getElementById('modal-cabin');
    if (dlg && !dlg.open) {
      Sound.ui();
      dlg.showModal();
    }
  }

  function renderCabinModal(tab = activeCabinTab) {
    activeCabinTab = tab || 'base';
    const sub = document.getElementById('cabin-subtitle');
    const body = document.getElementById('cabin-body');
    if (!body) return;
    const wood = state.wood || 0;
    const frags = state.fragments || 0;
    const fossils = state.fossils || 0;
    const caps = getBackpackCaps();
    const up = {
      lantern: (state.upgrades && state.upgrades.lantern) || 0,
      boots: (state.upgrades && state.upgrades.boots) || 0,
      tools: (state.upgrades && state.upgrades.tools) || 0,
      backpack: (state.upgrades && state.upgrades.backpack) || 0
    };
    if (sub) sub.textContent = `Madeira: ${wood}/${caps.wood} 🪵 · Âmbar: ${frags}/${caps.fragments} ✦ · Fósseis: ${fossils}/${caps.fossils} 🦴`;

    body.innerHTML = '';

    // Barra de Abas da Cabana (Base & Incubadora | Equipamentos | Companheiros)
    const tabsBar = document.createElement('div');
    tabsBar.className = 'cabin-tabs';
    tabsBar.setAttribute('role', 'tablist');
    const tabDefs = [
      { id: 'base', label: '⛺ Base & Ovos' },
      { id: 'equip', label: '🎒 Equipamentos' },
      { id: 'companions', label: '🦖 Companheiros' }
    ];
    tabDefs.forEach((td) => {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `cabin-tab-btn${activeCabinTab === td.id ? ' active' : ''}`;
      tb.dataset.cabinTab = td.id;
      tb.setAttribute('role', 'tab');
      tb.setAttribute('aria-selected', String(activeCabinTab === td.id));
      tb.textContent = td.label;
      tb.addEventListener('click', () => {
        Sound.ui();
        renderCabinModal(td.id);
      });
      tabsBar.appendChild(tb);
    });
    body.appendChild(tabsBar);

    if (activeCabinTab === 'base') {
      // 1. Descansar na Cabana (Grátis — cura total + Amanhecer / Anoitecer)
      const secRest = document.createElement('section');
      secRest.className = 'campfire-section';
      secRest.innerHTML = '<h3>Descansar na Cabana (Sem gastar madeira)</h3><div class="campfire-grid"></div>';
      const gRest = secRest.querySelector('.campfire-grid');

      const btnRestDay = document.createElement('button');
      btnRestDay.type = 'button';
      btnRestDay.className = 'retro-btn retro-btn-amber';
      btnRestDay.textContent = '☀ Descansar até o Amanhecer';
      btnRestDay.addEventListener('click', () => {
        healFullParty();
        setDayPhaseTarget('day');
        renderCabinModal('base');
      });
      gRest.appendChild(btnRestDay);

      const btnRestNight = document.createElement('button');
      btnRestNight.type = 'button';
      btnRestNight.className = 'retro-btn retro-btn-primary';
      btnRestNight.textContent = '🌙 Descansar até o Anoitecer';
      btnRestNight.addEventListener('click', () => {
        healFullParty();
        setDayPhaseTarget('night');
        renderCabinModal('base');
      });
      gRest.appendChild(btnRestNight);
      body.appendChild(secRest);

      // 1a. Culinária Simples na Cabana (0, 0)
      appendCookingSection(body, () => renderCabinModal('base'));

      // 1b. Incubadora de Ovos Coletados de Ninhos (chocam após 1 ciclo dia/noite)
      const eggs = Array.isArray(state.incubatingEggs) ? state.incubatingEggs : [];
      const secEggs = document.createElement('section');
      secEggs.className = 'campfire-section';
      secEggs.innerHTML = `<h3>🥚 Incubadora de Ovos (${eggs.length}/3)</h3><div class="shop-list"></div>`;
      const eggList = secEggs.querySelector('.shop-list');
      if (eggs.length === 0) {
        const note = document.createElement('p');
        note.className = 'campfire-note';
        note.textContent = 'Colete ovos em ninhos selvagens (E) e traga-os ao Acampamento Base para chocar filhotes após 1 ciclo de dia/noite.';
        eggList.appendChild(note);
      } else {
        const curCycle = state.dayCycles || 0;
        eggs.forEach((egg) => {
          const sp = SPECIES_MAP[egg.speciesId];
          const remaining = Math.max(0, Number(((egg.readyCycle || 1) - curCycle).toFixed(1)));
          const ready = remaining <= 0;
          const row = document.createElement('div');
          row.className = `egg-card${ready ? ' ready' : ''}`;
          const info = document.createElement('span');
          info.textContent = ready
            ? `🥚 Ovo de ${sp ? sp.speciesName : 'Dinossauro'} — Pronto para chocar!`
            : `🥚 Ovo de ${sp ? sp.speciesName : 'Dinossauro'} — Faltam ${remaining} ciclo(s)`;
          row.appendChild(info);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `mini-btn ${ready ? 'mini-btn-primary' : ''}`;
          btn.textContent = ready ? 'Chocar Filhote' : 'Incubando...';
          btn.disabled = !ready;
          if (ready) {
            btn.addEventListener('click', () => {
              hatchIncubatingEgg(egg.id);
              renderCabinModal('base');
            });
          }
          row.appendChild(btn);
          eggList.appendChild(row);
        });
      }
      body.appendChild(secEggs);
    }

    if (activeCabinTab === 'equip') {
      const secUp = document.createElement('section');
      secUp.className = 'campfire-section';
      secUp.innerHTML = '<h3>Equipamentos de Expedição (Madeira, Âmbar & Fósseis)</h3><div class="equip-list"></div>';
      const list = secUp.querySelector('.equip-list');

      ['lantern', 'boots', 'backpack', 'tools'].forEach((key) => {
        const def = CABIN_EQUIP_DEFS[key];
        const lv = up[key] || 0;
        const card = document.createElement('div');
        card.className = 'equip-card';

        const info = document.createElement('div');
        info.className = 'equip-info';
        const pipsHtml = Array.from({ length: def.maxLv }, (_, idx) => `<span class="equip-pip${idx < lv ? ' filled' : ''}"></span>`).join('');
        info.innerHTML = `
          <div class="equip-title-row">
            <span class="equip-name">${def.label} (Nv.${lv}/${def.maxLv})</span>
            <span class="equip-pips" aria-hidden="true">${pipsHtml}</span>
          </div>
          <p class="equip-desc">${def.desc(lv)}</p>
        `;
        card.appendChild(info);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.upgradeKey = key;
        if (lv >= def.maxLv) {
          btn.className = 'mini-btn';
          btn.textContent = 'Nv. MÁX';
          btn.disabled = true;
        } else {
          const nextCost = def.costs[lv];
          const canAfford = wood >= nextCost.wood && frags >= nextCost.fragments && fossils >= nextCost.fossils;
          btn.className = `mini-btn ${canAfford ? 'mini-btn-primary' : ''}`;
          btn.textContent = `Nv.${lv + 1} (${formatCostText(nextCost)})`;
          btn.addEventListener('click', () => buyCabinUpgrade(key));
        }
        card.appendChild(btn);
        list.appendChild(card);
      });
      body.appendChild(secUp);
    }

    if (activeCabinTab === 'companions') {
      const secComp = document.createElement('section');
      secComp.className = 'campfire-section';
      const lead = getActiveLeadCompanion();
      const leadName = lead ? formatDinoDisplayName(lead) : 'Nenhum';
      const catalogIds = Array.from(new Set([...(state.dexCaught || []), ...state.party.map((d) => d.speciesId), ...state.storage.map((d) => d.speciesId)]))
        .filter((id) => Boolean(SPECIES_MAP[id]))
        .sort((a, b) => a - b);
      secComp.innerHTML = `<h3>Trocar Companheiro (${catalogIds.length} catalogados · Atual: ${leadName})</h3><p class="campfire-note">Os dinossauros inativos também passeiam livres na Área Natural ao sul do Acampamento Base — aproxime-se e aperte E para interagir!</p><div class="campfire-grid"></div>`;
      const gComp = secComp.querySelector('.campfire-grid');

      catalogIds.slice(0, 14).forEach((sid) => {
        const sp = SPECIES_MAP[sid];
        const isCurrent = lead && lead.speciesId === sid;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `retro-btn ${isCurrent ? 'retro-btn-primary' : 'retro-btn-neutral'}`;
        btn.textContent = `${isCurrent ? '★ ' : ''}${sp.speciesName} [${sp.stageLabel}]`;
        btn.disabled = Boolean(isCurrent);
        btn.addEventListener('click', () => selectCompanionFromDex(sid));
        gComp.appendChild(btn);
      });
      body.appendChild(secComp);
    }
  }

  /* ---- Área Natural Expandida dos Dinossauros Recrutados no Acampamento Base (0, 0) ---- */
  // Zona única ampla alinhada exatamente ao interior de CAMP_PEN (x ∈ [2..7] -> [2.0..8.0], y ∈ [3..6] -> [3.0..7.0])
  const CAMP_NATURAL_ZONES = [
    {
      minX: CAMP_PEN.minTileX,
      maxX: CAMP_PEN.maxTileX + 1,
      minY: CAMP_PEN.minTileY,
      maxY: CAMP_PEN.maxTileY + 1,
      label: 'Área Natural'
    }
  ];

  function isOnCabinPorch(tx, ty) {
    return ty === -3 && tx >= -1 && tx <= 1;
  }

  const campDinoMap = new Map(); // uid -> entidade visual volátil no acampamento (nunca salva em dinodex_save_v3)

  function getInactiveRecruitedDinos() {
    const lead = getActiveLeadCompanion();
    const leadUid = lead ? lead.uid : '';
    const out = [];
    if (Array.isArray(state.party)) {
      for (const d of state.party) {
        if (d && d.uid !== leadUid && SPECIES_MAP[d.speciesId]) out.push(d);
      }
    }
    if (Array.isArray(state.storage)) {
      for (const d of state.storage) {
        if (d && d.uid !== leadUid && SPECIES_MAP[d.speciesId]) out.push(d);
      }
    }
    return out.slice(0, 8);
  }

  function isCampDinoPosBlocked(x, y, footRadius = 0.4) {
    const z = CAMP_NATURAL_ZONES[0];
    const pad = Math.max(0.45, footRadius + 0.15);
    if (x < z.minX + pad || x > z.maxX - pad || y < z.minY + pad || y > z.maxY - pad) {
      return true;
    }
    const r = Math.max(0.32, footRadius + 0.18);
    for (let i = 0; i < 9; i++) {
      let sx = x;
      let sy = y;
      if (i > 0) {
        const ang = ((i - 1) / 8) * Math.PI * 2;
        sx = x + Math.cos(ang) * r;
        sy = y + Math.sin(ang) * r;
      }
      const t = getWorldTileData(Math.floor(sx), Math.floor(sy));
      if (!t || t.solid || t.water || t.shallow || t.lava || t.ground === 14) return true;
    }
    if (state.activeCampfire && Math.hypot(x - (state.activeCampfire.x + 0.5), y - (state.activeCampfire.y + 0.5)) < footRadius + 0.72) {
      return true;
    }
    for (let i = 0; i < CAMP_NPCS.length; i++) {
      const n = CAMP_NPCS[i];
      if (Math.hypot(x - (n.x + 0.5), y - (n.y + 0.5)) < footRadius + 0.85) return true;
    }
    return false;
  }

  function findFreeCampDinoSpot(prefX, prefY, footRadius, z) {
    if (!isCampDinoPosBlocked(prefX, prefY, footRadius)) return { x: prefX, y: prefY };
    for (let rad = 0.8; rad <= 6.5; rad += 0.8) {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const cx = prefX + Math.cos(ang) * rad;
        const cy = prefY + Math.sin(ang) * rad;
        if (!isCampDinoPosBlocked(cx, cy, footRadius)) return { x: cx, y: cy };
      }
    }
    for (let k = 0; k < 24; k++) {
      const cx = -9.5 + ((k * 3.7) % 19);
      const cy = 6.0 + ((k * 1.9) % 4.4);
      if (!isCampDinoPosBlocked(cx, cy, footRadius)) return { x: cx, y: cy };
    }
    const midX = (z.minX + z.maxX) * 0.5;
    return { x: Math.max(z.minX + 1, Math.min(z.maxX - 1, midX)), y: 8.0 };
  }

  function clampCampDinoToPen(d, z) {
    // Mantém os dinossauros dentro da área livre ampliada do acampamento sem nunca travar em bordas
    const padX = Math.max(0.55, Math.min(1.05, d.footRadius + 0.25));
    const padTop = Math.max(0.50, Math.min(0.95, d.footRadius + 0.22));
    const padBot = Math.max(0.50, Math.min(0.90, d.footRadius + 0.22));
    const minX = z.minX + padX;
    const maxX = z.maxX - padX;
    const minY = z.minY + padTop;
    const maxY = z.maxY - padBot;
    let bounced = false;
    if (d.x < minX) { d.x = minX; if (d.vx < 0) { d.vx = Math.abs(d.vx) * 0.7; bounced = true; } }
    else if (d.x > maxX) { d.x = maxX; if (d.vx > 0) { d.vx = -Math.abs(d.vx) * 0.7; bounced = true; } }
    if (d.y < minY) { d.y = minY; if (d.vy < 0) { d.vy = Math.abs(d.vy) * 0.7; bounced = true; } }
    else if (d.y > maxY) { d.y = maxY; if (d.vy > 0) { d.vy = -Math.abs(d.vy) * 0.7; bounced = true; } }
    if (bounced && Math.abs(d.vx) > 0.05) updateDinoFacing(d, { vx: d.vx });
  }

  function syncCampDinos() {
    const list = getInactiveRecruitedDinos();
    const aliveUids = new Set(list.map((d) => d.uid));
    for (const uid of campDinoMap.keys()) {
      if (!aliveUids.has(uid)) campDinoMap.delete(uid);
    }
    const z = CAMP_NATURAL_ZONES[0];
    list.forEach((inst, idx) => {
      const existing = campDinoMap.get(inst.uid);
      // Área livre ampla permite porte até 1.65 com conforto ao redor do acampamento
      const sc = Math.min(1.65, getDinoVisualScale(inst.speciesId));
      const fRad = Math.max(0.26, Math.min(0.72, 0.16 + sc * 0.24));
      if (!existing) {
        const col = idx % 4;
        const row = Math.floor(idx / 4) % 2;
        const rawSx = -6.8 + col * 4.5 + (row === 1 ? 1.4 : 0);
        const rawSy = 6.6 + row * 2.8;
        const free = findFreeCampDinoSpot(rawSx, rawSy, fRad, z);
        const entry = {
          uid: inst.uid,
          speciesId: inst.speciesId,
          variant: inst.variant || null,
          zoneIdx: 0,
          x: free.x,
          y: free.y,
          vx: 0,
          vy: 0,
          faceRight: col < 2,
          aiState: 'idle',
          aiTimer: 1.2 + (idx * 0.7) % 2.4,
          reactTimer: 0,
          phase: idx * 1.37 + 0.4,
          scale: sc,
          footRadius: fRad
        };
        clampCampDinoToPen(entry, z);
        campDinoMap.set(inst.uid, entry);
      } else {
        existing.speciesId = inst.speciesId;
        existing.variant = inst.variant || null;
        existing.zoneIdx = 0;
        existing.scale = sc;
        existing.footRadius = fRad;
        clampCampDinoToPen(existing, z);
        if (isCampDinoPosBlocked(existing.x, existing.y, fRad)) {
          const free = findFreeCampDinoSpot(existing.x, existing.y, fRad, z);
          existing.x = free.x;
          existing.y = free.y;
        }
      }
    });
    return Array.from(campDinoMap.values());
  }

  function updateCampDinos(dt, px, py, timeInfo) {
    if (!state.started || Math.hypot(px, py) > 28) return [];
    const list = syncCampDinos();
    if (list.length === 0) return list;

    const pCenterX = px + 0.5;
    const pCenterY = py + 0.5;
    const isNight = timeInfo && timeInfo.phase === 'night';
    const z = CAMP_NATURAL_ZONES[0];

    const pickCampWalkTarget = (d) => {
      const padX = Math.max(0.75, d.footRadius + 0.45);
      const padY = Math.max(0.65, d.footRadius + 0.35);
      for (let attempt = 0; attempt < 12; attempt++) {
        const tx = z.minX + padX + Math.random() * Math.max(0.4, (z.maxX - z.minX) - padX * 2);
        const ty = z.minY + padY + Math.random() * Math.max(0.4, (z.maxY - z.minY) - padY * 2);
        const distT = Math.hypot(tx - d.x, ty - d.y);
        if (distT < 2.2 || distT > 10.5) continue;
        if (!isCampDinoPosBlocked(tx, ty, d.footRadius)) return { x: tx, y: ty };
      }
      return findFreeCampDinoSpot(0, 8.0, d.footRadius, z);
    };

    for (const d of list) {
      d._prevX = d.x;
      d._prevY = d.y;
      if (d.reactTimer > 0) d.reactTimer = Math.max(0, d.reactTimer - dt);
      if (d.restCooldown > 0) d.restCooldown = Math.max(0, d.restCooldown - dt);
      if (d._facingCooldown > 0) d._facingCooldown = Math.max(0, d._facingCooldown - dt);
      const distP = Math.hypot(d.x - pCenterX, d.y - pCenterY);

      // Reação amigável ao Explorador se aproximar (só vira para olhar se estiver parado!)
      if (distP < 2.65) {
        if (d.aiState === 'idle' || d.aiState === 'graze') updateDinoFacing(d, { dxPx: (pCenterX - d.x) * TILE_SIZE });
        if (d.reactTimer <= 0.15) d.reactTimer = 1.8;
        if ((d.aiState === 'sleep' || d.aiState === 'rest') && distP < 1.85) {
          d.aiState = 'idle';
          d.aiTimer = 2.0;
          d.restCooldown = 4.5;
          d.vx = 0;
          d.vy = 0;
        }
      }

      const campCanSleep = canDinoSleepAt(d.speciesId, d.x, d.y, d.scale, { inPen: true });
      if (isNight && distP >= 1.85 && (d.restCooldown || 0) <= 0) {
        if (campCanSleep) {
          d.sleepTarget = null;
          d.aiState = 'sleep';
          d.vx = 0;
          d.vy = 0;
        } else {
          let safeSpot = (d.sleepTarget && canDinoSleepAt(d.speciesId, d.sleepTarget.x, d.sleepTarget.y, d.scale, { inPen: true }))
            ? d.sleepTarget
            : findNearestSafeSleepSpot(d.speciesId, d.x, d.y, d.scale, { maxRadius: 8, bounds: z, inPen: true });
          if (!safeSpot) {
            const southSpot = { x: 0, y: 8.0 };
            if (canDinoSleepAt(d.speciesId, southSpot.x, southSpot.y, d.scale, { inPen: true })) safeSpot = southSpot;
          }
          if (safeSpot && Math.hypot(safeSpot.x - d.x, safeSpot.y - d.y) > 0.35) {
            d.sleepTarget = safeSpot;
            d.aiState = 'walk';
            const ang = Math.atan2(safeSpot.y - d.y, safeSpot.x - d.x);
            d.vx = Math.cos(ang) * 1.05;
            d.vy = Math.sin(ang) * 1.05;
            d.aiTimer = 0.8;
            if (Math.abs(d.vx) > 0.05) updateDinoFacing(d, { vx: d.vx });
          } else {
            d.sleepTarget = null;
            d.aiState = 'idle';
            d.restCooldown = 1.2;
            d.vx = 0;
            d.vy = 0;
          }
        }
      } else {
        d.aiTimer -= dt;
        if (d.aiTimer <= 0) {
          if (d.aiState === 'idle') {
            // Durante o dia os dinossauros recrutados também tiram cochilos tranquilos no acampamento (~32% das pausas)
            if (distP >= 2.2 && (d.restCooldown || 0) <= 0 && campCanSleep && Math.random() < 0.32) {
              d.aiState = 'sleep';
              d.aiTimer = 4.2 + Math.random() * 4.5;
              d.vx = 0;
              d.vy = 0;
            } else {
              d.aiState = 'walk';
              d.aiTimer = 2.0 + Math.random() * 2.8;
              d.restCooldown = Math.max(d.restCooldown || 0, 2.5);
              const tgt = pickCampWalkTarget(d);
              const ang = Math.atan2(tgt.y - d.y, tgt.x - d.x);
              const spd = 0.62 + Math.random() * 0.26;
              d.vx = Math.cos(ang) * spd;
              d.vy = Math.sin(ang) * spd;
              if (Math.abs(d.vx) > 0.05) updateDinoFacing(d, { vx: d.vx });
            }
          } else {
            if (d.aiState === 'sleep' || d.aiState === 'rest') d.restCooldown = 4.5;
            d.aiState = 'idle';
            d.aiTimer = 1.8 + Math.random() * 2.5;
            d.vx = 0;
            d.vy = 0;
          }
        }
      }

      if (d.aiState === 'sleep' || d.aiState === 'rest') {
        if (!campCanSleep) {
          d.aiState = 'idle';
          d.aiTimer = 0.8;
          d.restCooldown = 4.5;
        }
        d.vx = 0;
        d.vy = 0;
      }

      if (d.aiState === 'walk') {
        const prevX = d.x;
        const prevY = d.y;
        const nx = d.x + d.vx * dt;
        const ny = d.y + d.vy * dt;
        if (!isCampDinoPosBlocked(nx, ny, d.footRadius)) {
          d.x = nx;
          d.y = ny;
        } else if (!isCampDinoPosBlocked(nx, d.y, d.footRadius)) {
          d.x = nx;
        } else if (!isCampDinoPosBlocked(d.x, ny, d.footRadius)) {
          d.y = ny;
        } else {
          // Desvia suavemente de tendas, fogueiras ou demais estruturas sem atravessar nem ficar preso
          const tgt = pickCampWalkTarget(d);
          const ang = Math.atan2(tgt.y - d.y, tgt.x - d.x);
          const spd = Math.max(0.58, Math.hypot(d.vx, d.vy));
          d.vx = Math.cos(ang) * spd;
          d.vy = Math.sin(ang) * spd;
          d.aiTimer = Math.max(d.aiTimer, 1.2);
          if (Math.abs(d.vx) > 0.05) updateDinoFacing(d, { vx: d.vx });
        }
        clampCampDinoToPen(d, z);
        const moved = Math.hypot(d.x - prevX, d.y - prevY);
        if (moved > 0.001) {
          d.trackStepDist = (d.trackStepDist || 0) + moved;
          if (d.trackStepDist >= getTrackStrideFor(d.speciesId, d.scale)) {
            d.trackStepDist = 0;
            pushDynamicTrack(d);
          }
        }
      }

      // Repulsão suave em relação ao Explorador (nunca empurra o dino para dentro de tendas ou fogueiras!)
      const minPlayerSep = d.footRadius + 0.65;
      if (distP < minPlayerSep) {
        const pushAng = distP > 0.001 ? Math.atan2(d.y - pCenterY, d.x - pCenterX) : (d.phase || 0.7);
        const step = Math.min(0.24, (minPlayerSep - distP) * Math.min(1, dt * 8) + 0.02);
        const rx = d.x + Math.cos(pushAng) * step;
        const ry = d.y + Math.sin(pushAng) * step;
        if (!isCampDinoPosBlocked(rx, ry, d.footRadius)) {
          d.x = rx;
          d.y = ry;
        }
        clampCampDinoToPen(d, z);
      }
    }

    // Repulsão física reforçada entre dinossauros da área livre (nunca empurra para dentro de estruturas sólidas)
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minSep = (a.footRadius + b.footRadius) * 1.72 + 0.30;
          if (dist >= minSep) continue;
          const ang = dist > 0.001 ? Math.atan2(dy, dx) : (a.phase + j * 1.4);
          const push = Math.min(0.28, (minSep - dist) * 0.52 + 0.02);
          const ax = a.x - Math.cos(ang) * push;
          const ay = a.y - Math.sin(ang) * push;
          const bx = b.x + Math.cos(ang) * push;
          const by = b.y + Math.sin(ang) * push;
          if (!isCampDinoPosBlocked(ax, ay, a.footRadius)) { a.x = ax; a.y = ay; }
          if (!isCampDinoPosBlocked(bx, by, b.footRadius)) { b.x = bx; b.y = by; }
          clampCampDinoToPen(a, z);
          clampCampDinoToPen(b, z);
        }
      }
    }

    // Sincronização final de orientação e animação de caminhada pelo deslocamento real no Cercado (zero andar de ré ou deslizar!)
    const safeDt = Math.max(0.001, dt);
    for (const d of list) {
      const realDx = d.x - (d._prevX ?? d.x);
      const realDy = d.y - (d._prevY ?? d.y);
      const realDist = Math.hypot(realDx, realDy);
      const realSpeed = realDist / safeDt;
      d._realSpeed = realSpeed;
      const cmdSpeed = Math.hypot(d.vx || 0, d.vy || 0);
      if ((d.aiState === 'sleep' || d.aiState === 'rest') && (realSpeed > 0.004 || cmdSpeed > 0.001 || realDist > 0.0005)) {
        d.aiState = cmdSpeed > 0.001 ? 'walk' : 'idle';
        d.aiTimer = 1.6 + Math.random() * 1.4;
        d.restCooldown = Math.max(d.restCooldown || 0, 5.0);
        if (d.aiState === 'idle') { d.vx = 0; d.vy = 0; }
      }
      const campRealVx = realDx / Math.max(0.001, dt);
      if (Math.abs(campRealVx) > 0.15) updateDinoFacing(d, { realVx: campRealVx });
      if (cmdSpeed > 0.08 && realSpeed < 0.08 && d.aiState === 'walk') {
        d._stallTimer = (d._stallTimer || 0) + dt;
        if (d._stallTimer >= 0.45) {
          d._stallTimer = 0;
          d.aiState = 'idle';
          d.vx = 0;
          d.vy = 0;
          d.aiTimer = 2.0;
        }
      } else if (realSpeed >= 0.14) {
        d._stallTimer = 0;
      }
      if (d.aiState === 'sleep' || d.aiState === 'rest') {
        d.vx = 0;
        d.vy = 0;
        d._moveHoldT = 0;
        d._isActuallyMoving = false;
        d.walkAnimPhase = 0;
      } else if (realSpeed > 0.045) {
        d._isActuallyMoving = true;
        d._moveHoldT = 0.08;
        const campSizeRate = d.scale >= 1.60 ? 2.6 : d.scale >= 1.25 ? 3.0 : d.scale >= 0.95 ? 3.4 : 4.0;
        d.walkAnimPhase = (d.walkAnimPhase || 0) + Math.max(dt * campSizeRate, realDist * (campSizeRate * 0.85));
      } else {
        d._moveHoldT = Math.max(0, (d._moveHoldT || 0) - dt);
        d._isActuallyMoving = d._moveHoldT > 0 && d.aiState === 'walk';
        if (!d._isActuallyMoving) {
          d.walkAnimPhase = 0;
          d._moveHoldT = 0;
        }
      }
    }

    return list;
  }

  /* ---- Moradores Patrulheiros, Fauna Pacífica e Interações das 4 Vilas dos Biomas ---- */
  function ensureVillageRuntimeEntities(vlg) {
    for (const npcDef of vlg.def.npcs) {
      if (!villageNpcStateMap.has(npcDef.id)) {
        const hx = vlg.x + npcDef.dx;
        const hy = vlg.y + npcDef.dy;
        villageNpcStateMap.set(npcDef.id, {
          id: npcDef.id,
          villageId: vlg.id,
          name: npcDef.name,
          sprite: npcDef.sprite,
          lines: npcDef.lines,
          homeX: hx,
          homeY: hy,
          x: hx,
          y: hy,
          dir: 'down',
          state: 'idle',
          timer: 2.0 + Math.random() * 3.0,
          targetX: hx,
          targetY: hy,
          talkPause: 0,
          walkPhase: 0
        });
      }
    }
    for (let di = 0; di < (vlg.def.ambientDinos || []).length; di++) {
      const dd = vlg.def.ambientDinos[di];
      const key = `${vlg.id}_dino_${di}`;
      if (!villageDinoStateMap.has(key)) {
        const hx = vlg.x + dd.dx + 0.5;
        const hy = vlg.y + dd.dy + 0.5;
        const sc = getDinoVisualScale(dd.speciesId);
        villageDinoStateMap.set(key, {
          id: key,
          villageId: vlg.id,
          speciesId: dd.speciesId,
          variant: null,
          homeX: hx,
          homeY: hy,
          x: hx,
          y: hy,
          vx: 0,
          vy: 0,
          faceRight: di % 2 === 0,
          aiState: 'idle',
          aiTimer: 2.0 + Math.random() * 2.5,
          phase: di * 1.7 + 0.5,
          scale: Math.min(1.42, sc),
          footRadius: getDinoFootRadius(dd.speciesId),
          walkAnimPhase: 0
        });
      }
    }
  }

  function isVillageNpcOccupying(tx, ty, ignoreId = null) {
    for (const vn of villageNpcStateMap.values()) {
      if (ignoreId && vn.id === ignoreId) continue;
      if (Math.round(vn.x) === tx && Math.round(vn.y) === ty) return true;
    }
    return false;
  }

  function findFacingVillageNpc(px, py, fx, fy) {
    let best = null;
    let bestDist = 1.45;
    for (const vn of villageNpcStateMap.values()) {
      const df = Math.hypot(vn.x - fx, vn.y - fy);
      const dp = Math.hypot(vn.x - px, vn.y - py);
      if (df < 0.85 || (dp < 1.35 && df < 1.15)) {
        const score = df * 0.7 + dp * 0.3;
        if (score < bestDist) {
          bestDist = score;
          best = vn;
        }
      }
    }
    return best;
  }

  function faceNpcTowardPlayer(vn) {
    const dx = state.player.x - vn.x;
    const dy = state.player.y - vn.y;
    if (Math.abs(dx) > Math.abs(dy)) vn.dir = dx >= 0 ? 'right' : 'left';
    else vn.dir = dy >= 0 ? 'down' : 'up';
    vn.state = 'idle';
    vn.talkPause = 4.5;
    vn.timer = 2.5 + Math.random() * 2.5;
  }

  function updateVillageEntities(dt, px, py, timeInfo) {
    const activeNpcs = [];
    const activeDinos = [];
    if (!state.started) return { npcs: activeNpcs, dinos: activeDinos };
    const villages = getWorldVillages(getWorldSeed());
    const isNight = timeInfo && timeInfo.phase === 'night';

    for (const vlg of villages) {
      const distV = Math.hypot(px - vlg.x, py - vlg.y);
      if (distV > 34) continue;
      ensureVillageRuntimeEntities(vlg);

      // Descoberta automática da vila no minimapa ao se aproximar
      if (distV < 14) {
        const discKey = `village:${vlg.id}`;
        if (!Array.isArray(state.discoveredPois)) state.discoveredPois = [];
        if (!state.discoveredPois.includes(discKey)) {
          state.discoveredPois.push(discKey);
          registerPoiMarker('village', vlg.x, vlg.y, vlg.def.name);
          Sound.discoveryChime('village');
          showToast(`🏡 Vila descoberta: ${vlg.def.name}! Marcada no mapa (M).`);
          saveGame(true);
        } else {
          registerPoiMarker('village', vlg.x, vlg.y, vlg.def.name);
        }
      }

      // 1. Patrulha suave dos 3 moradores (2–4 tiles ao redor do ponto inicial, pausa de 2–5s)
      for (const npcDef of vlg.def.npcs) {
        const vn = villageNpcStateMap.get(npcDef.id);
        if (!vn) continue;
        if (vn.talkPause > 0) {
          vn.talkPause = Math.max(0, vn.talkPause - dt);
          activeNpcs.push(vn);
          continue;
        }
        if (vn.state === 'idle') {
          vn.timer -= dt;
          if (vn.timer <= 0) {
            let picked = false;
            for (let att = 0; att < 10; att++) {
              const distStep = 2 + Math.floor(Math.random() * 3); // 2 a 4 tiles
              const ang = Math.random() * Math.PI * 2;
              const tx = Math.round(vn.homeX + Math.cos(ang) * distStep);
              const ty = Math.round(vn.homeY + Math.sin(ang) * distStep);
              if (Math.hypot(tx - vlg.x, ty - vlg.y) > 7.5) continue;
              if (tx === state.player.x && ty === state.player.y) continue;
              if (isTileSolidWorld(tx, ty) || isVillageNpcOccupying(tx, ty, vn.id)) continue;
              vn.targetX = tx;
              vn.targetY = ty;
              vn.state = 'walk';
              picked = true;
              break;
            }
            if (!picked) vn.timer = 2.0 + Math.random() * 3.0;
          }
        } else if (vn.state === 'walk') {
          const dx = vn.targetX - vn.x;
          const dy = vn.targetY - vn.y;
          const rem = Math.hypot(dx, dy);
          if (rem < 0.08) {
            vn.x = vn.targetX;
            vn.y = vn.targetY;
            vn.state = 'idle';
            vn.timer = 2.0 + Math.random() * 3.0; // Pausa 2–5s
          } else {
            const spd = 1.32;
            const step = Math.min(rem, spd * dt);
            const nx = vn.x + (dx / rem) * step;
            const ny = vn.y + (dy / rem) * step;
            const ntx = Math.round(nx);
            const nty = Math.round(ny);
            const blocked = (ntx === state.player.x && nty === state.player.y)
              || isTileSolidWorld(ntx, nty)
              || isTileSolidWorld(Math.floor(nx + 0.5), Math.floor(ny + 0.5))
              || isTileSolidWorld(ntx, nty + 1) && getWorldTileData(ntx, nty + 1)?.prop?.png === 'cinza_barris'
              || isVillageNpcOccupying(ntx, nty, vn.id);
            if (blocked) {
              vn.state = 'idle';
              vn.timer = 2.0 + Math.random() * 3.0;
            } else {
              vn.x = nx;
              vn.y = ny;
              vn.walkPhase += dt * 4.8;
              if (Math.abs(dx) >= Math.abs(dy)) vn.dir = dx >= 0 ? 'right' : 'left';
              else vn.dir = dy >= 0 ? 'down' : 'up';
            }
          }
        }
        activeNpcs.push(vn);
      }

      // 2. Fauna pacífica da vila (Triceratops / Parassaurolofo na Vila Asteca e Oásis de Areia)
      for (let di = 0; di < (vlg.def.ambientDinos || []).length; di++) {
        const key = `${vlg.id}_dino_${di}`;
        const vd = villageDinoStateMap.get(key);
        if (!vd) continue;
        if (vd._facingCooldown > 0) vd._facingCooldown = Math.max(0, vd._facingCooldown - dt);
        vd._prevX = vd.x;
        vd._prevY = vd.y;
        if (isNight) {
          if (canDinoSleepAt(vd.speciesId, vd.x, vd.y, vd.scale)) {
            vd.aiState = 'sleep';
            vd.vx = 0;
            vd.vy = 0;
          } else {
            const vSpot = findNearestSafeSleepSpot(vd.speciesId, vd.x, vd.y, vd.scale, { maxRadius: 4 });
            if (vSpot && Math.hypot(vSpot.x - vd.x, vSpot.y - vd.y) > 0.4 && Math.hypot(vSpot.x - vd.homeX, vSpot.y - vd.homeY) < 4.5) {
              const ang = Math.atan2(vSpot.y - vd.y, vSpot.x - vd.x);
              vd.vx = Math.cos(ang) * 0.52;
              vd.vy = Math.sin(ang) * 0.52;
              const nx = vd.x + vd.vx * dt;
              const ny = vd.y + vd.vy * dt;
              if (!isTileSolidWorld(Math.floor(nx), Math.floor(ny))) {
                vd.x = nx;
                vd.y = ny;
                vd.aiState = 'walk';
                vd.walkAnimPhase += dt * 3.1;
              } else {
                vd.aiState = 'idle';
                vd.vx = 0;
                vd.vy = 0;
              }
            } else {
              vd.aiState = 'idle';
              vd.vx = 0;
              vd.vy = 0;
            }
          }
        } else {
          vd.aiTimer -= dt;
          if (vd.aiTimer <= 0) {
            if (vd.aiState === 'walk') {
              vd.aiState = 'idle';
              vd.aiTimer = 2.2 + Math.random() * 2.8;
              vd.vx = 0;
              vd.vy = 0;
            } else {
              const ang = Math.random() * Math.PI * 2;
              const tx = vd.homeX + Math.cos(ang) * (1.2 + Math.random() * 2.2);
              const ty = vd.homeY + Math.sin(ang) * (1.2 + Math.random() * 2.2);
              const ddx = tx - vd.x;
              const ddy = ty - vd.y;
              const ddLen = Math.hypot(ddx, ddy) || 1;
              vd.vx = (ddx / ddLen) * 0.55;
              vd.vy = (ddy / ddLen) * 0.55;
              vd.aiState = 'walk';
              vd.aiTimer = 1.4 + Math.random() * 1.8;
            }
          }
          if (vd.aiState === 'walk') {
            const nx = vd.x + vd.vx * dt;
            const ny = vd.y + vd.vy * dt;
            if (Math.hypot(nx - vd.homeX, ny - vd.homeY) < 4.2 && !isTileSolidWorld(Math.floor(nx), Math.floor(ny))) {
              vd.x = nx;
              vd.y = ny;
              vd.walkAnimPhase += dt * 3.1;
            } else {
              vd.aiState = 'idle';
              vd.aiTimer = 1.8;
              vd.vx = 0;
              vd.vy = 0;
            }
          }
        }
        vd._realSpeed = Math.hypot(vd.x - vd._prevX, vd.y - vd._prevY) / Math.max(0.001, dt);
        const vRealVx = (vd.x - vd._prevX) / Math.max(0.001, dt);
        if (vd.aiState === 'walk' && Math.abs(vRealVx) > 0.15) {
          updateDinoFacing(vd, { realVx: vRealVx });
        }
        vd._isActuallyMoving = vd.aiState === 'walk' && vd._realSpeed > 0.04;
        if (vd.aiState === 'walk' && vd._realSpeed < 0.08) {
          vd._stallTimer = (vd._stallTimer || 0) + dt;
          if (vd._stallTimer >= 0.45) {
            vd._stallTimer = 0;
            vd.aiState = 'idle';
            vd.vx = 0;
            vd.vy = 0;
            vd.aiTimer = 2.0;
          }
        } else if (vd._realSpeed >= 0.14) {
          vd._stallTimer = 0;
        }
        if (!vd._isActuallyMoving) vd.walkAnimPhase = 0;
        activeDinos.push(vd);
      }
    }
    return { npcs: activeNpcs, dinos: activeDinos };
  }

  function collectAmberNuggetAt(tx, ty) {
    addCappedResource('fragments', 1);
    state.credits = (state.credits || 0) + 15;
    removeBreakablePropAt(tx, ty, { amber: true });
    const ax = tx * TILE_SIZE + 16;
    const ay = ty * TILE_SIZE + 18;
    for (let i = 0; i < 6; i++) {
      stepFx.push({
        kind: 'sparkle',
        x: ax + (Math.random() - 0.5) * 12,
        y: ay + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 44,
        vy: -24 - Math.random() * 20,
        t: 0,
        dur: 0.36 + Math.random() * 0.14,
        col: i % 2 === 0 ? '#FFE270' : '#F2A224'
      });
    }
    Sound.fossil();
    explorerState.triggerMood('happy', 1.8);
    updateTopHud();
    showToast('✦ Pepita de Âmbar coletada! +1 Fragmento de Âmbar e +15 CR.');
    saveGame(true);
  }

  function interactVillageProp(prop) {
    const vlg = getWorldVillages(getWorldSeed()).find((v) => v.id === prop.villageId);
    if (!vlg) return false;
    if (prop.action === 'village_heal') {
      healFullParty();
      explorerState.restoreEnergy();
      explorerState.triggerMood('happy', 2.4);
      showToast(vlg.def.healMessage);
      saveGame(true);
      return true;
    }
    if (prop.action === 'village_lore') {
      Sound.ui();
      startDialogue(vlg.def.loreTitle, vlg.def.loreLines);
      return true;
    }
    if (prop.action === 'village_mine') {
      const mKey = `vmine:${prop.tx},${prop.ty}`;
      if (!Array.isArray(state.lootedPois)) state.lootedPois = [];
      if (state.lootedPois.includes(mKey)) {
        Sound.ui();
        showToast('⛏ Minério da forja já lapidado hoje. Use as rochas vulcânicas ao redor!');
        return true;
      }
      state.lootedPois.push(mKey);
      addCappedResource('fragments', 1);
      state.credits = (state.credits || 0) + 35;
      Sound.fossil();
      explorerState.triggerAction('dig', 0.45);
      updateTopHud();
      showToast('⛏ Minério Incandescente extraído na forja! +1 Âmbar ✦ e +35 CR.');
      saveGame(true);
      return true;
    }
    return false;
  }

  function findNearbyCampDino(px, py, fx, fy) {
    if (Math.hypot(px, py) > 14) return null;
    const list = Array.from(campDinoMap.values());
    let best = null;
    let bestDist = 1.95;
    for (const d of list) {
      const df = Math.hypot(d.x - (fx + 0.5), d.y - (fy + 0.5));
      const dp = Math.hypot(d.x - (px + 0.5), d.y - (py + 0.5));
      const score = Math.min(df, dp * 1.12);
      if (score < bestDist) {
        bestDist = score;
        best = d;
      }
    }
    return best;
  }

  function promoteRecruitedDinoToCompanion(uid) {
    const pIdx = state.party.findIndex((d) => d.uid === uid);
    if (pIdx >= 0) {
      const [picked] = state.party.splice(pIdx, 1);
      state.party.unshift(picked);
      companion.notifyLeaderChanged();
      companion.reset('world', state.player.x, state.player.y);
      syncCampDinos();
      Sound.ui();
      saveGame(true);
      showToast(`🦖 ${formatDinoDisplayName(picked)} agora é seu companheiro ativo!`);
      return picked;
    }
    const sIdx = state.storage.findIndex((d) => d.uid === uid);
    if (sIdx >= 0) {
      const [picked] = state.storage.splice(sIdx, 1);
      if (state.party.length >= 6) state.storage.push(state.party.pop());
      state.party.unshift(picked);
      companion.notifyLeaderChanged();
      companion.reset('world', state.player.x, state.player.y);
      syncCampDinos();
      Sound.ui();
      saveGame(true);
      showToast(`🦖 ${formatDinoDisplayName(picked)} veio da Área Natural para acompanhar você!`);
      return picked;
    }
    return null;
  }

  const DINO_SELL_APEX_SPECIES = new Set([
    'trex', 'giganotossauro', 'espinossauro', 'braquiossauro',
    'quetzalcoatlus', 'therizinosaurus', 'deinocheirus'
  ]);
  const DINO_SELL_RARE_SPECIES = new Set([
    'carnotauro', 'alossauro', 'plesiossauro', 'ictiossauro', 'baryonyx', 'anquilossauro'
  ]);

  function getDinoSellPrice(dino) {
    if (!dino || !SPECIES_MAP[dino.speciesId]) return 0;
    const sp = SPECIES_MAP[dino.speciesId];
    const eco = getSpeciesEco(sp.speciesKey);
    const stageBase = { filhote: 90, jovem: 180, adulto: 320, alfa: 500 }[sp.stage] || 120;
    const sizeMult = { pequeno: 1.0, medio: 1.20, grande: 1.45, gigante: 1.75 }[eco.sizeTier] || 1.0;
    const rarityMult = DINO_SELL_APEX_SPECIES.has(sp.speciesKey)
      ? 1.25
      : DINO_SELL_RARE_SPECIES.has(sp.speciesKey)
        ? 1.10
        : 1.0;
    const basePrice = Math.max(50, Math.round((stageBase * sizeMult * rarityMult) / 10) * 10);
    const isRareVariant = dino.variant === 'albino' || dino.variant === 'melanico';
    return isRareVariant ? basePrice * 2 : basePrice;
  }

  function sellRecruitedDino(uid) {
    if (!uid) return { ok: false };
    const pIdx = Array.isArray(state.party) ? state.party.findIndex((d) => d && d.uid === uid) : -1;
    const sIdx = pIdx < 0 && Array.isArray(state.storage) ? state.storage.findIndex((d) => d && d.uid === uid) : -1;
    if (pIdx < 0 && sIdx < 0) return { ok: false };
    if (pIdx >= 0 && state.party.length <= 1) {
      Sound.ui();
      showToast('Você precisa manter pelo menos 1 dinossauro na equipe.');
      return { ok: false };
    }
    const inst = pIdx >= 0 ? state.party.splice(pIdx, 1)[0] : state.storage.splice(sIdx, 1)[0];
    const price = getDinoSellPrice(inst);
    if (pIdx === 0) {
      companion.notifyLeaderChanged();
      if (isInCampBounds(state.player.x, state.player.y)) {
        companion.reset('world', state.player.x, state.player.y);
      }
    }
    // Remove imediatamente da área do acampamento sem deixar referência fantasma (Y-sort intacto)
    campDinoMap.delete(uid);
    syncCampDinos();
    renderMinimap(true);
    // Soma créditos mantendo registro intacto na DinoDex (dexSeen/dexCaught/dexVariants não são tocados)
    state.credits = (state.credits || 0) + price;
    const soldSp = SPECIES_MAP[inst.speciesId];
    if (soldSp) progressCampBoardTask('sell_dino', { stage: soldSp.stage });
    Sound.coinSell();
    grantExplorerXp(15, 'dino vendido');
    updateTopHud();
    saveGame(true);
    showToast(`💰 ${formatDinoDisplayName(inst)} vendido por +${price} CR! (+15 XP)`);
    return { ok: true, price, dino: inst };
  }

  function openCampDinoModal(campDino) {
    const dlg = document.getElementById('modal-camp-dino');
    const title = document.getElementById('camp-dino-title');
    const sub = document.getElementById('camp-dino-subtitle');
    const body = document.getElementById('camp-dino-body');
    if (!dlg || !body) return;
    const inst = state.party.find((d) => d.uid === campDino.uid) || state.storage.find((d) => d.uid === campDino.uid);
    if (!inst) return;
    const sp = SPECIES_MAP[inst.speciesId];
    const eco = getSpeciesEco(sp.speciesKey);
    const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
    const totalGrowSec = getGrowthDurationSeconds(inst.speciesId);
    const curGrowSec = Math.min(totalGrowSec, getDinoGrowthSecSafe(inst));
    const growthPct = nextSp && totalGrowSec > 0 ? Math.min(100, Math.round((curGrowSec / totalGrowSec) * 100)) : 100;
    const remSec = Math.max(0, Math.ceil(totalGrowSec - curGrowSec));

    if (title) title.textContent = `🦖 ${formatDinoDisplayName(inst)}`;
    if (sub) sub.textContent = `Área Natural · ${SIZE_TIER_LABELS[eco.sizeTier]} · ${DIET_LABELS[eco.diet]} · HP ${inst.hp}/${inst.maxHp}`;
    body.innerHTML = '';

    const info = document.createElement('div');
    info.className = 'nest-info-box';
    info.innerHTML = `
      <div>${sp.speciesName} está descansando em segurança no Cercado Natural do Acampamento Base.</div>
      <div class="dex-growth-inline" style="margin-top:8px">
        <div class="dex-growth-inline-label">${
          nextSp && totalGrowSec > 0
            ? `Crescimento (${sp.stageLabel} → ${nextSp.stageLabel}): ${growthPct}% · restam ${formatDurationShort(remSec)} (total ${formatDurationShort(totalGrowSec)})`
            : 'Maturidade biológica completa (Adulto/Alfa)'
        }</div>
        <div class="growth-mini-track"><div class="growth-mini-fill" style="width:${growthPct}%"></div></div>
      </div>
    `;
    body.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'nest-actions';

    const btnSwap = document.createElement('button');
    btnSwap.id = 'btn-camp-dino-swap';
    btnSwap.type = 'button';
    btnSwap.className = 'retro-btn retro-btn-primary';
    btnSwap.textContent = '★ Chamar Companheiro';
    btnSwap.addEventListener('click', () => {
      promoteRecruitedDinoToCompanion(inst.uid);
      dlg.close();
    });
    actions.appendChild(btnSwap);

    const btnPet = document.createElement('button');
    btnPet.id = 'btn-camp-dino-pet';
    btnPet.type = 'button';
    btnPet.className = 'retro-btn retro-btn-amber';
    btnPet.textContent = '♥ Carinho';
    btnPet.addEventListener('click', () => {
      campDino.reactTimer = 3.0;
      explorerState.triggerMood('happy', 2.2);
      explorerState.triggerReaction('heart', 1.6);
      Sound.eat();
      showToast(`♥ ${sp.speciesName} adorou o carinho no Acampamento!`);
      dlg.close();
    });
    actions.appendChild(btnPet);

    const sellPrice = getDinoSellPrice(inst);
    const inParty = state.party.some((d) => d && d.uid === inst.uid);
    const canSell = !inParty || state.party.length > 1;
    const btnSell = document.createElement('button');
    btnSell.id = 'btn-camp-dino-sell';
    btnSell.type = 'button';
    btnSell.className = 'retro-btn retro-btn-danger';
    btnSell.textContent = `💰 Vender (+${sellPrice} CR)`;
    btnSell.disabled = !canSell;
    if (!canSell) btnSell.title = 'Você precisa manter pelo menos 1 dinossauro na equipe';
    let sellResetTimer = null;
    btnSell.addEventListener('click', () => {
      if (!canSell) return;
      if (btnSell.dataset.confirming !== '1') {
        btnSell.dataset.confirming = '1';
        btnSell.classList.add('is-confirming');
        btnSell.textContent = `Confirmar venda? (+${sellPrice} CR)`;
        Sound.ui();
        if (sellResetTimer) clearTimeout(sellResetTimer);
        sellResetTimer = setTimeout(() => {
          btnSell.dataset.confirming = '0';
          btnSell.classList.remove('is-confirming');
          btnSell.textContent = `💰 Vender (+${sellPrice} CR)`;
        }, 4000);
        return;
      }
      if (sellResetTimer) clearTimeout(sellResetTimer);
      const res = sellRecruitedDino(inst.uid);
      if (res && res.ok) dlg.close();
    });
    actions.appendChild(btnSell);

    body.appendChild(actions);
    if (!dlg.open) {
      Sound.ui();
      dlg.showModal();
    }
  }

  function returnToCamp() {
    if (!state.started) return;
    if (mode !== 'EXPLORE' && mode !== 'DIALOGUE') {
      showToast('Termine a batalha antes de voltar ao Acampamento.');
      return;
    }
    if (mode === 'DIALOGUE') {
      mode = 'EXPLORE';
      renderDialogueBox();
    }
    moveState.moving = false;
    moveState.heldDirs = [];
    state.player.x = 0;
    state.player.y = 2;
    state.player.dir = 'down';
    companion.reset('world', 0, 2);
    camera.snap = true;
    encounterCooldown = 1.2;
    Sound.ui();
    updateTopHud();
    showToast('Retornou ao Acampamento Base (0, 0)');
    saveGame(true);
  }

  function startDialogue(speaker, lines, onComplete = null, mood = null) {
    mode = 'DIALOGUE';
    dialogueState.speaker = speaker;
    dialogueState.lines = lines;
    dialogueState.index = 0;
    dialogueState.onComplete = onComplete;
    dialogueState.mood = mood || (explorerState.moodTimer > 0 ? explorerState.mood : 'neutral');
    renderDialogueBox();
  }

  function renderDialogueBox() {
    const box = document.getElementById('dialogue-box');
    if (mode !== 'DIALOGUE') {
      box.classList.add('hidden');
      return;
    }
    document.getElementById('dialogue-speaker').textContent = dialogueState.speaker;
    document.getElementById('dialogue-text').textContent = dialogueState.lines[dialogueState.index] || '';
    paintExplorerPortraitCanvas(document.getElementById('dialogue-portrait'), dialogueState.mood || 'neutral');
    box.classList.remove('hidden');
  }

  function advanceDialogue() {
    Sound.ui();
    dialogueState.index += 1;
    if (dialogueState.index >= dialogueState.lines.length) {
      const cb = dialogueState.onComplete;
      mode = 'EXPLORE';
      renderDialogueBox();
      if (cb) cb();
    } else {
      renderDialogueBox();
    }
  }

  function healFullParty() {
    for (const d of state.party) {
      recalcDino(d, false);
      d.hp = d.maxHp;
      for (const m of d.moves) m.pp = m.maxPp;
    }
    explorerState.restoreEnergy();
    Sound.heal();
    saveGame(true);
    showToast('Energia e equipe restauradas! Jogo salvo.');
  }

  function mineAmberAt(tx, ty) {
    const res = hitBreakableResourceAt(tx, ty, 'amber_node');
    if (!res.broken) return;
    removeAmberNodeAt(tx, ty);
    addCappedResource('fragments', 1);
    explorerState.triggerAction('discover', 0.65);
    explorerState.triggerMood('happy', 2.2);
    const sx = tx * TILE_SIZE + 16;
    const sy = ty * TILE_SIZE + 14;
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 18 + Math.random() * 22;
      stepFx.push({
        kind: 'sparkle',
        x: sx + (Math.random() - 0.5) * 8,
        y: sy + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 14,
        t: 0,
        dur: 0.34 + Math.random() * 0.12,
        col: i % 2 === 0 ? '#F2CA52' : '#FFF1B8'
      });
    }
    if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);
    Sound.fossil();
    updateTopHud();
    showToast(`Veio de âmbar minerado! ✦ +1 Fragmento (${state.fragments} no total)`);
    saveGame(true);
  }

  function digSpotAt(tx, ty) {
    const res = hitBreakableResourceAt(tx, ty, 'dig_spot');
    if (!res.broken) return;
    removeDigSpotAt(tx, ty);
    explorerState.triggerAction('dig', 0.52);
    explorerState.triggerMood('happy', 2.0);
    const dx = tx * TILE_SIZE + 16;
    const dy = ty * TILE_SIZE + 22;
    for (let i = 0; i < 7; i++) {
      stepFx.push({
        kind: 'dirt',
        x: dx + (Math.random() - 0.5) * 10,
        y: dy + (Math.random() - 0.5) * 5,
        vx: (Math.random() - 0.5) * 54,
        vy: -34 - Math.random() * 28,
        t: 0,
        dur: 0.32 + Math.random() * 0.12,
        col: i % 3 === 0 ? '#9A6C42' : i % 3 === 1 ? '#6E4624' : '#D4B07A'
      });
    }
    if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);
    const toolsLv = (state.upgrades && state.upgrades.tools) || 0;
    const roll = hashInt2(tx, ty, getWorldSeed() + 1091);
    let msg = '';
    if (roll < 0.34 + toolsLv * 0.04) {
      addCappedResource('fragments', 1);
      if (toolsLv >= 1) addCappedResource('fossils', 1);
      msg = `⛏ Escavação! Desenterrou ✦ +1 Fragmento de Âmbar${toolsLv >= 1 ? ' + 1 Fóssil' : ''} (${state.fragments} ✦)`;
    } else if (roll < 0.62) {
      const fGain = 1 + (toolsLv >= 2 ? 1 : 0);
      addCappedResource('fossils', fGain);
      msg = `⛏ Escavação! Desenterrou 🦴 +${fGain} Fóssil pré-histórico (${state.fossils} 🦴)!`;
    } else if (roll < 0.80) {
      addCappedResource('berries', 2);
      msg = `⛏ Escavação! Desenterrou +2 Frutas/Raízes Silvestres (${state.bag.berries} na mochila)!`;
    } else if (roll < 0.90) {
      state.bag.amber = (state.bag.amber || 0) + 2;
      msg = '⛏ Escavação! Desenterrou +2 Âmbares de Captura intactos!';
    } else {
      state.credits += 45;
      addCappedResource('fossils', 1);
      msg = '⛏ Escavação! Amostra fóssil rara (+1 🦴 e +45 CR)!';
    }
    Sound.fossil();
    grantExplorerXp(12, 'escavação fóssil');
    updateTopHud();
    showToast(msg);
    saveGame(true);
  }

  function prospectBoulderAt(tx, ty) {
    const cell = getWorldTileData(tx, ty);
    if (!cell || !cell.prop || (cell.prop.kind !== 'boulder' && cell.prop.kind !== 'amber_rock')) return;
    const isAmberRock = cell.prop.kind === 'amber_rock';
    const res = hitBreakableResourceAt(tx, ty, cell.prop.kind);
    if (!res.broken) return;
    // Só quando a vida chega a 0 remove a pedra/veio de âmbar do mapa (sprite, colisão e interação) e salva no estado do mundo
    removeBreakablePropAt(tx, ty, { amber: isAmberRock });
    explorerState.triggerAction('dig', 0.48);
    const dx = tx * TILE_SIZE + 16;
    const dy = ty * TILE_SIZE + 18;
    for (let i = 0; i < 7; i++) {
      stepFx.push({
        kind: isAmberRock && i % 2 === 0 ? 'sparkle' : 'dirt',
        x: dx + (Math.random() - 0.5) * 12,
        y: dy + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 58,
        vy: -30 - Math.random() * 24,
        t: 0,
        dur: 0.30 + Math.random() * 0.12,
        col: isAmberRock ? (i % 2 === 0 ? '#F2B838' : '#7E7266') : (i % 2 === 0 ? '#A8A498' : '#6A665E')
      });
    }
    if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);

    if (isAmberRock) {
      addCappedResource('fragments', 1);
      Sound.fossil();
      explorerState.triggerMood('happy', 2.2);
      showToast(`⛏ Veio de âmbar quebrado! +1 Fragmento de Âmbar ✦ (${state.fragments})`);
    } else {
      const roll = hashInt2(tx, ty, getWorldSeed() + 4409);
      if (roll < 0.34) {
        addCappedResource('fragments', 1);
        Sound.fossil();
        explorerState.triggerMood('happy', 2.0);
        showToast(`⛏ Rocha quebrada! Extraiu ✦ +1 Fragmento de Âmbar (${state.fragments})!`);
      } else if (roll < 0.62) {
        addCappedResource('fossils', 1);
        Sound.fossil();
        grantExplorerXp(12, 'fóssil');
        explorerState.triggerMood('happy', 2.0);
        showToast(`⛏ Rocha quebrada! Encontrou 🦴 +1 Fóssil (${state.fossils})! (+12 XP)`);
      } else if (roll < 0.80) {
        addCappedResource('berries', 1);
        Sound.forage();
        showToast('⛏ Rocha quebrada! Encontrou +1 Fruta/Raiz Silvestre escondida!');
      } else {
        state.credits += 25;
        Sound.chop();
        showToast('⛏ Rocha quebrada! Amostra mineral coletada (+25 CR).');
      }
    }
    updateTopHud();
    saveGame(true);
  }

  function chopPropAt(tx, ty) {
    const cell = getWorldTileData(tx, ty);
    if (!cell || !cell.prop || !CHOPPABLE_PROPS.has(cell.prop.kind)) return false;
    const key = `${tx},${ty}`;
    const isStump = cell.prop.kind === 'stump';
    const isLog = cell.prop.kind === 'fallen_log';
    const isLight = isStump || isLog || cell.prop.kind === 'tree_fern' || cell.prop.kind === 'tree_dead';
    const toolsLv = (state.upgrades && state.upgrades.tools) || 0;
    const maxHits = Math.max(1, (isLight ? 2 : 3) - toolsLv);
    const rec = chopProgressMap.get(key) || { hits: 0, maxHits, shakeT: 0 };
    rec.hits += 1;
    rec.maxHits = maxHits;
    rec.shakeT = 0.36;
    chopProgressMap.set(key, rec);

    explorerState.triggerAction('axe', 0.46);
    const pxW = tx * TILE_SIZE + 16;
    const pyW = ty * TILE_SIZE + 14;
    const isTree = !isLog && !isStump;
    const propTheme = (cell.prop && cell.prop.theme) || 'meadow';
    // Partículas de lascas de madeira e folhas caindo
    for (let i = 0; i < 8; i++) {
      stepFx.push({
        kind: (isTree && i >= 5) ? 'leaf' : 'dirt',
        x: pxW + (Math.random() - 0.5) * 14,
        y: ((!isTree || i < 5) ? pyW + 4 : pyW - 18) + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 68,
        vy: -34 - Math.random() * 30,
        t: 0,
        dur: 0.46 + Math.random() * 0.22,
        col: (!isTree || i < 5) ? (i % 2 === 0 ? '#D8AF74' : '#8A5A2F') : (propTheme === 'snow' ? '#E4F4FC' : '#58A846')
      });
    }

    if (rec.hits < rec.maxHits) {
      Sound.chop();
      showToast(`🪓 Cortando com o Machado (${rec.hits}/${rec.maxHits})...`);
      return true;
    }

    // Derrubou a árvore, tronco caído ou toco!
    chopProgressMap.delete(key);
    const woodGain = (isStump ? 1 : isLight ? 2 : 3) + (isStump ? Math.min(1, toolsLv) : toolsLv);
    state.wood = (state.wood || 0) + woodGain;
    const droppedBerry = isTree && Math.random() < 0.38;
    if (droppedBerry) state.bag.berries = (state.bag.berries || 0) + 1;

    if (!state.choppedTrees || typeof state.choppedTrees !== 'object') state.choppedTrees = {};
    if (!state.choppedTreeTimers || typeof state.choppedTreeTimers !== 'object') state.choppedTreeTimers = {};
    const curCyc = getCurrentDayCycleFloat();
    // Valor positivo: árvore virou toco; valor negativo: tronco caído ou toco totalmente removido
    state.choppedTrees[key] = isTree ? curCyc : -(curCyc + 0.001);
    state.choppedTreeTimers[key] = state.worldPlaySec || 0;

    // Atualiza o chunk em memória: árvore vira toco (colisão na base) e toco/tronco libera a passagem!
    const { cx, cy } = worldToChunk(tx, ty);
    const ch = chunkCache.get(chunkKey(cx, cy));
    if (ch) {
      const lx = tx - cx * CHUNK_SIZE;
      const ly = ty - cy * CHUNK_SIZE;
      const oldProp = ch.cells[ly][lx].prop;
      ch.props = ch.props.filter((p) => !(p.tx === tx && p.ty === ty));
      if (isTree) {
        const stump = { kind: 'stump', tx, ty, v: (oldProp && oldProp.v) || 0, theme: (oldProp && oldProp.theme) || 'meadow' };
        ch.cells[ly][lx].prop = stump;
        ch.cells[ly][lx].solid = true;
        ch.solid[ly][lx] = true;
        ch.props.push(stump);
      } else {
        ch.cells[ly][lx].prop = null;
        ch.cells[ly][lx].solid = false;
        ch.solid[ly][lx] = false;
      }
    }

    // Mais folhas e lascas ao tombar
    for (let i = 0; i < 12; i++) {
      stepFx.push({
        kind: i % 2 === 0 ? 'leaf' : 'dirt',
        x: pxW + (Math.random() - 0.5) * 28,
        y: pyW - 8 + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 76,
        vy: -24 - Math.random() * 40,
        t: 0,
        dur: 0.62 + Math.random() * 0.25,
        col: i % 2 === 0 ? (propTheme === 'snow' ? '#F0F9FF' : '#6CC04E') : '#C8995E'
      });
    }

    Sound.treeFall();
    grantExplorerXp(6, 'árvore cortada');
    explorerState.triggerMood('happy', 1.8);
    updateTopHud();
    const berryTxt = droppedBerry ? ' + 1 Fruta Silvestre!' : '!';
    showToast(`🪓 Caminho aberto! +${woodGain} Madeiras (${state.wood} 🪵) +6 XP${berryTxt}`);
    completeTutorialStep('chopTree');
    saveGame(true);
    return true;
  }

  function stealthScanDino(wild) {
    const sp = SPECIES_MAP[wild.speciesId];
    const wasNew = !state.dexSeen.includes(sp.id);
    markSeen(sp.id);
    Sound.scan();
    explorerState.triggerAction('discover', 0.55);
    explorerState.triggerMood('happy', 2.4);
    const fx = wild.x * TILE_SIZE;
    const fy = wild.y * TILE_SIZE - Math.round(16 * wild.scale);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      stepFx.push({
        kind: 'sparkle',
        x: fx + Math.cos(ang) * 12,
        y: fy + Math.sin(ang) * 8,
        vx: Math.cos(ang) * 14,
        vy: Math.sin(ang) * 12 - 10,
        t: 0,
        dur: 0.6,
        col: '#7CF5FF'
      });
    }
    if (wasNew) {
      grantCompanionExploreGrowth(1, 'observação furtiva');
    }
    if (getTimeOfDayInfo().phase === 'night') {
      progressMission('scan_night_3', 1, sp.speciesKey);
    }
    const varTxt = wild.variant && VARIANT_META[wild.variant] ? ` ✦ ${VARIANT_META[wild.variant].label}` : '';
    showToast(`🔍 Escaneamento furtivo: ${sp.speciesName} [${sp.stageLabel}]${varTxt} — ${sp.habitat}`);
    updateTopHud();
    progressCampBoardTask('scan_dino');
    completeTutorialStep('scanDino');
    saveGame(true);
  }

  function forageSpotAt(tx, ty, forageKind) {
    removeForageSpotAt(tx, ty);
    const caps = getBackpackCaps();
    if (forageKind === 'fish') {
      const gained = addCappedResource('fish', 2);
      showToast(gained > 0
        ? `Pesca/Caça coletada! +${gained} Peixes/Caça (${state.bag.fish}/${caps.food} na mochila)`
        : `Mochila cheia de Peixes (${state.bag.fish}/${caps.food})! Melhore a Mochila na Cabana (0,0).`);
    } else {
      const bId = getBiomeDefAt(tx, ty).id;
      const gainedB = addCappedResource('berries', 2);
      const gainedM = (bId === 'forest' || bId === 'swamp' || Math.random() < 0.45) ? addCappedResource('mushrooms', 1) : 0;
      if (gainedB > 0 || gainedM > 0) {
        const mushTxt = gainedM > 0 ? ` +${gainedM} Cogumelo 🍄` : '';
        showToast(`Colheita natural! +${gainedB} Frutas 🌿${mushTxt} (asse na Fogueira F!)`);
      } else {
        showToast(`Mochila cheia de Alimentos (${state.bag.berries}/${caps.food})! Melhore a Mochila na Cabana (0,0).`);
      }
    }
    Sound.forage();
    updateTopHud();
    saveGame(true);
  }

  // Alimentação natural na Equipe: acelera o crescimento biológico (Filhote → Jovem → Adulto / Alfa) + leve recuperação
  const CARNIVORE_DIET = new Set(['velociraptor', 'trex', 'carnotauro', 'espinossauro', 'baryonyx', 'dilofossauro', 'alossauro', 'giganotossauro', 'plesiossauro', 'ictiossauro', 'pteranodon', 'quetzalcoatlus', 'compsognato']);

  function feedDino(dino, foodId) {
    const item = ITEMS[foodId];
    if (!item || item.kind !== 'food' || (state.bag[foodId] || 0) <= 0) return;
    const sp = SPECIES_MAP[dino.speciesId];
    const eco = getSpeciesEco(sp.speciesKey);
    const isCarn = eco.diet === 'carnivoro';
    const isOmni = eco.diet === 'onivoro';
    const preferred = isOmni || (foodId === 'fish' && isCarn) || (foodId === 'berries' && !isCarn);
    const growthBonusSec = preferred ? 45 : 20;

    state.bag[foodId] -= 1;
    dino.hp = Math.min(dino.maxHp, dino.hp + item.heal);
    Sound.eat();

    if (sp.evolveTo && getGrowthDurationSeconds(dino.speciesId) > 0) {
      const grew = advanceDinoGrowth(dino, growthBonusSec, 'alimentação', Boolean(getActiveLeadCompanion() && getActiveLeadCompanion().uid === dino.uid));
      if (!grew) {
        showToast(`${sp.speciesName} adorou ${item.short}${preferred ? ' (dieta ideal!)' : ''}! +${growthBonusSec}s de crescimento.`);
      }
    } else {
      showToast(`${sp.speciesName} recuperou +${item.heal} HP com ${item.short}!`);
    }
    saveGame(true);
    renderPartyModal();
  }

  function triggerCampAction(action) {
    if (action === 'heal') {
      healFullParty();
      return;
    }
    if (action === 'lab') {
      openLabModal();
      return;
    }
    if (action === 'shop') {
      openShopModal();
      return;
    }
    if (action === 'storage') {
      openPartyModal('storage');
      return;
    }
    if (action === 'cabin') {
      openCabinModal();
      return;
    }
    if (action === 'map') {
      openMapModal();
      return;
    }
    if (action === 'incubator') {
      openCampIncubatorModal();
      return;
    }
    if (action === 'feeder') {
      openCampFeederModal();
      return;
    }
    if (action === 'board') {
      openCampBoardModal();
      return;
    }
    if (action === 'campfire') {
      openCampfireModal(false);
      return;
    }
    if (action === 'sign') {
      startDialogue('Placa do Acampamento (0, 0)', [
        'Explore livremente em qualquer direção! Filhotes vivem perto do Acampamento, Jovens na distância média e Adultos/Alfas poderosos nas regiões distantes. Minere cristais de âmbar e reviva fósseis raros na Bancada!'
      ]);
    }
  }

  function interactFacing() {
    if (mode !== 'EXPLORE' || moveState.moving) return;
    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offsets[state.player.dir] || [0, 1];
    const fx = state.player.x + dx;
    const fy = state.player.y + dy;

    // 1. NPCs de serviço do Acampamento Base
    const npc = CAMP_NPCS.find((n) => n.x === fx && n.y === fy);
    if (npc) {
      triggerCampAction(npc.action);
      return;
    }

    // 1b. Moradores das 4 Vilas dos Biomas (viram imediatamente para o Explorador ao conversar!)
    const villageNpc = findFacingVillageNpc(state.player.x, state.player.y, fx, fy);
    if (villageNpc) {
      faceNpcTowardPlayer(villageNpc);
      Sound.ui();
      startDialogue(villageNpc.name, villageNpc.lines);
      return;
    }

    // 2. Estruturas interativas do Acampamento Base
    const struct = CAMP_STRUCT_MAP.get(`${fx},${fy}`);
    if (struct) {
      triggerCampAction(struct.action);
      return;
    }

    // 2-vilas. Estruturas interativas das 4 Vilas (Fogueira/Braseiro de cura, Placa/Totem de lore, Minério)
    const vCell = getWorldTileData(fx, fy);
    if (vCell && vCell.prop && vCell.prop.villageId && vCell.prop.action) {
      if (interactVillageProp(vCell.prop)) return;
    }

    // 2-cabana. Fallback na varanda da Cabana/Barraca (y=-2, x=-1..3): permite abrir com E independente da direção
    if (isOnCabinPorch(state.player.x, state.player.y)) {
      triggerCampAction('cabin');
      return;
    }

    // 2a. Dinossauro recrutado na Área Natural do Acampamento Base (interagir / trocar companheiro)
    const nearbyCampDino = findNearbyCampDino(state.player.x, state.player.y, fx, fy);
    if (nearbyCampDino) {
      openCampDinoModal(nearbyCampDino);
      return;
    }

    // 2b. Fogueira portátil acesa à frente ou sob os pés
    if (state.activeCampfire && (
      (state.activeCampfire.x === fx && state.activeCampfire.y === fy) ||
      (state.activeCampfire.x === state.player.x && state.activeCampfire.y === state.player.y)
    )) {
      openCampfireModal(false);
      return;
    }

    // 3. Cristal de âmbar minerável ou pepita de âmbar coletável (sob os pés ou à frente)
    const underCell = getWorldTileData(state.player.x, state.player.y);
    const cell = getWorldTileData(fx, fy);
    if (underCell && (underCell.nuggetKey || (underCell.prop && underCell.prop.kind === 'amber_nugget'))) {
      collectAmberNuggetAt(state.player.x, state.player.y);
      return;
    }
    if (cell && (cell.nuggetKey || (cell.prop && cell.prop.kind === 'amber_nugget'))) {
      collectAmberNuggetAt(fx, fy);
      return;
    }
    if (cell && (cell.amberKey || (cell.prop && cell.prop.kind === 'amber_node'))) {
      mineAmberAt(fx, fy);
      return;
    }

    // 3b. Ponto de escavação brilhante (Picareta — sob os pés ou imediatamente à frente)
    if (underCell && underCell.digKey) {
      digSpotAt(state.player.x, state.player.y);
      return;
    }
    if (cell && cell.digKey) {
      digSpotAt(fx, fy);
      return;
    }

    // 3b2. Ponto de coleta natural: Frutas/Samambaias ou Peixes/Caça (sob os pés ou à frente)
    if (underCell && underCell.forageKey) {
      forageSpotAt(state.player.x, state.player.y, underCell.forageKind);
      return;
    }
    if (cell && cell.forageKey) {
      forageSpotAt(fx, fy, cell.forageKind);
      return;
    }

    // 3c. Estruturas / POIs Procedurais e Cratera de Meteoro (sob os pés ou à frente)
    const meteorCrater = state.worldEvents && state.worldEvents.meteorCrater;
    if (meteorCrater && !meteorCrater.collected && (
      (meteorCrater.x === fx && meteorCrater.y === fy) ||
      (meteorCrater.x === state.player.x && meteorCrater.y === state.player.y)
    )) {
      collectMeteorCrater();
      return;
    }
    const meteorRareNest = state.worldEvents && state.worldEvents.meteorRareNest;
    if (meteorRareNest && !meteorRareNest.collected && (
      (meteorRareNest.x === fx && meteorRareNest.y === fy) ||
      (meteorRareNest.x === state.player.x && meteorRareNest.y === state.player.y)
    )) {
      openNestModal({
        kind: 'nest',
        tx: meteorRareNest.x,
        ty: meteorRareNest.y,
        v: 10,
        theme: meteorRareNest.theme || 'valley',
        biome: meteorRareNest.biome || 'meadow',
        guardSpeciesId: meteorRareNest.speciesId,
        hasGoldenEgg: true,
        isMeteorRareNest: true
      });
      return;
    }
    if (underCell && underCell.prop && POI_META[underCell.prop.kind]) {
      interactPoiAt(underCell.prop, state.player.x, state.player.y);
      return;
    }
    if (cell && cell.prop && POI_META[cell.prop.kind]) {
      interactPoiAt(cell.prop, fx, fy);
      return;
    }

    // 3c1. Puzzle dos 3 Totens (girar pilar, ler placa no chão ou inspecionar pedestal)
    const underTotem = underCell && underCell.prop && (underCell.prop.kind === 'totem_clue') ? underCell.prop : null;
    const faceTotem = cell && cell.prop && (cell.prop.kind === 'totem_pillar' || cell.prop.kind === 'totem_pedestal' || cell.prop.kind === 'totem_clue') ? cell.prop : null;
    if (underTotem) {
      interactTotemClue(underTotem);
      return;
    }
    if (faceTotem) {
      if (faceTotem.kind === 'totem_pillar') interactTotemPillar(faceTotem);
      else if (faceTotem.kind === 'totem_clue') interactTotemClue(faceTotem);
      else interactTotemPedestal(faceTotem);
      return;
    }

    // 3c2. Ninho com ovos à frente (Escanear em Furtivo ou Coletar Ovo para incubar no Acampamento Base)
    if (cell && cell.prop && cell.prop.kind === 'nest') {
      openNestModal(cell.prop);
      return;
    }

    // 3d. Modo Furtivo: escanear dinossauro arisco ou Alfa próximo (até 3.4 tiles) sem assustá-lo!
    if (explorerState.isStealth()) {
      const scanTarget = getActiveWildDinos().find((d) => Math.hypot(d.x - (state.player.x + 0.5), d.y - (state.player.y + 0.5)) < d.footRadius + 3.1);
      if (scanTarget) {
        stealthScanDino(scanTarget);
        return;
      }
    }

    // 3e. Machado contextual: cortar árvores ou troncos caídos à frente para abrir passagem e coletar Madeira
    if (cell && cell.prop && CHOPPABLE_PROPS.has(cell.prop.kind)) {
      chopPropAt(fx, fy);
      return;
    }

    // 3f. Picareta contextual: garimpar rochas soltas ou formações rochosas de âmbar à frente
    if (cell && cell.prop && (cell.prop.kind === 'boulder' || cell.prop.kind === 'amber_rock')) {
      prospectBoulderAt(fx, fy);
      return;
    }

    // 3g. Rastros de pegadas (fixas na margem ou pegadas temporárias frescas)
    const trackCell = (underCell && underCell.trackSpecies) ? underCell : (cell && cell.trackSpecies) ? cell : null;
    if (trackCell) {
      Sound.ui();
      showToast(`Pegadas frescas de ${trackCell.trackSpecies} na margem do rio!`);
      return;
    }
    const nearDynTrack = dynamicTracks.find((tr) =>
      Math.hypot(tr.x - (state.player.x * TILE_SIZE + 16), tr.y - (state.player.y * TILE_SIZE + 16)) < 38
    );
    if (nearDynTrack) {
      Sound.ui();
      showToast(`Rastro recente de ${nearDynTrack.speciesName} [${nearDynTrack.stageLabel}] no solo!`);
      return;
    }

    // 4. Dinossauro selvagem à frente (permite iniciar batalha com A/Enter/E)
    const wild = getActiveWildDinos().find((d) => Math.hypot(d.x - (fx + 0.5), d.y - (fy + 0.5)) < d.footRadius + 0.65);
    if (wild) {
      startWildDinoEncounter(wild);
    }
  }

  /* ---- POIs Procedurais, Ninhos Interativos, Incubação e Pequenos Eventos de Mundo ---- */
  function discoverPoiAt(poiKind, tx, ty, silent = false) {
    const meta = POI_META[poiKind];
    if (!meta || !state.started) return false;
    const key = `${poiKind}:${tx},${ty}`;
    if (!Array.isArray(state.discoveredPois)) state.discoveredPois = [];
    const isNew = !state.discoveredPois.includes(key);
    if (isNew) {
      state.discoveredPois.push(key);
      if (state.discoveredPois.length > 240) state.discoveredPois.shift();
      registerPoiMarker(meta.markerType, tx, ty, meta.name);
      if (!silent) {
        Sound.scan();
        showToast(`📍 POI descoberto: ${meta.name}! Marcado no minimapa (M).`);
      }
    } else {
      registerPoiMarker(meta.markerType, tx, ty, meta.name);
    }
    return isNew;
  }

  function interactPoiAt(prop, tx, ty) {
    const kind = prop.kind;
    const key = prop.poiKey || `${kind}:${tx},${ty}`;
    if (!Array.isArray(state.lootedPois)) state.lootedPois = [];
    discoverPoiAt(kind, tx, ty, true);

    if (kind === 'hot_spring') {
      explorerState.restoreEnergy();
      Sound.heal();
      explorerState.triggerMood('happy', 2.2);
      showToast('♨ Você se aqueceu na Fonte Termal! Energia 100% restaurada sem gastar madeira.');
      saveGame(true);
      return;
    }

    if (state.lootedPois.includes(key)) {
      Sound.ui();
      if (kind === 'amber_crater') showToast('✦ Depósito de Âmbar já minerado.');
      return;
    }

    // Crateras de âmbar (amber_crater) exigem múltiplos golpes antes de quebrar e sumir do mapa
    if (kind === 'amber_crater') {
      const res = hitBreakableResourceAt(tx, ty, kind);
      if (!res.broken) return;
    }

    state.lootedPois.push(key);
    prop.v = ((prop.v | 0) & 1) | 2;

    if (kind === 'amber_crater') {
      addCappedResource('fragments', 2);
      // Remove imediatamente a cratera/veio de âmbar do mapa (sprite, colisão e interação)
      removeBreakablePropAt(tx, ty, { amber: true, poiType: 'amber_crater' });
      const ax = tx * TILE_SIZE + 16;
      const ay = ty * TILE_SIZE + 18;
      for (let i = 0; i < 7; i++) {
        stepFx.push({
          kind: i % 2 === 0 ? 'sparkle' : 'dirt',
          x: ax + (Math.random() - 0.5) * 12,
          y: ay + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 52,
          vy: -26 - Math.random() * 22,
          t: 0,
          dur: 0.32 + Math.random() * 0.12,
          col: i % 2 === 0 ? '#F2BE42' : '#7D5432'
        });
      }
      if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);
      explorerState.triggerAction('dig', 0.52);
      explorerState.triggerMood('happy', 2.2);
      Sound.fossil();
      updateTopHud();
      showToast('✦ Veio de Âmbar minerado! +2 Fragmentos de Âmbar ✦ extraídos.');
      saveGame(true);
    }
  }

  function alertAdultsNearNest(speciesKey, tx, ty) {
    let alerted = 0;
    for (const d of getActiveWildDinos()) {
      const sp = SPECIES_MAP[d.speciesId];
      if (!sp || sp.stage === 'filhote') continue;
      if (sp.speciesKey !== speciesKey) continue;
      if (Math.hypot(d.x - (tx + 0.5), d.y - (ty + 0.5)) < 13.5) {
        d.aiState = 'protect';
        d.alertTimer = 1.6;
        d.protectTimer = 5.4;
        alerted++;
      }
    }
    if (alerted > 0) Sound.roar(false);
    return alerted;
  }

  function openNestModal(nestProp) {
    const dlg = document.getElementById('modal-nest');
    const title = document.getElementById('nest-title');
    const sub = document.getElementById('nest-subtitle');
    const body = document.getElementById('nest-body');
    if (!dlg || !body) return;

    const sp = SPECIES_MAP[nestProp.guardSpeciesId] || SPECIES_MAP[1];
    const nestKey = `nest:${nestProp.tx},${nestProp.ty}`;
    const alreadyScanned = Array.isArray(state.scannedNests) && state.scannedNests.includes(nestKey);
    const alreadyCollected = Array.isArray(state.lootedPois) && state.lootedPois.includes(nestKey);
    const isStealth = explorerState.isStealth();
    const eggs = Array.isArray(state.incubatingEggs) ? state.incubatingEggs : [];

    if (nestProp.hasGoldenEgg && !alreadyCollected) {
      Sound.rareEncounter('egg');
    }
    if (title) title.textContent = nestProp.hasGoldenEgg
      ? `✨ Ninho com Ovo Dourado (${sp.speciesName})`
      : `🥚 Ninho de ${sp.speciesName}`;
    if (sub) sub.textContent = isStealth
      ? 'Modo Furtivo ativo: você pode escanear sem enfurecer os adultos!'
      : nestProp.hasGoldenEgg
        ? 'Raro! Este ninho guarda um Ovo Dourado com chance garantida de variante rara (Albino ou Melânico)!'
        : 'Cuidado: coletar um ovo alerta os adultos próximos.';

    body.innerHTML = '';
    const info = document.createElement('div');
    info.className = 'nest-info-box';
    info.textContent = `Ninho aquecido de ${sp.speciesName}. Escanear registra a espécie na DinoDex (+35 CR) sem perturbar em Modo Furtivo; coletar um ovo permite chocá-lo na Cabana do Acampamento Base (0, 0) após 1 ciclo dia/noite.`;
    body.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'nest-actions';

    const btnScan = document.createElement('button');
    btnScan.id = 'btn-nest-scan';
    btnScan.type = 'button';
    btnScan.className = 'retro-btn retro-btn-primary';
    btnScan.textContent = alreadyScanned ? '🔍 Já Escaneado' : '🔍 Escanear (+35 CR)';
    btnScan.addEventListener('click', () => {
      if (!Array.isArray(state.scannedNests)) state.scannedNests = [];
      markSeen(sp.id);
      const babyId = getBabyStageId(sp.id);
      markSeen(babyId);
      if (!alreadyScanned) {
        state.scannedNests.push(nestKey);
        state.credits = (state.credits || 0) + 35;
      }
      if (!alreadyCollected) {
        registerPoiMarker(nestProp.hasGoldenEgg ? 'golden_nest' : 'nest', nestProp.tx, nestProp.ty, sp.speciesName);
      }
      Sound.scan();
      explorerState.triggerMood('happy', 2.2);
      updateTopHud();
      if (!isStealth) {
        // Sem furtividade, adultos ficam atentos (mas não entram em fúria total)
        for (const d of getActiveWildDinos()) {
          if (SPECIES_MAP[d.speciesId].speciesKey === sp.speciesKey && Math.hypot(d.x - nestProp.tx, d.y - nestProp.ty) < 9.5) {
            d.alertTimer = Math.max(d.alertTimer || 0, 0.9);
          }
        }
      }
      showToast(alreadyScanned
        ? `🔍 Ninho de ${sp.speciesName} catalogado na DinoDex.`
        : `🔍 Ninho de ${sp.speciesName} escaneado${isStealth ? ' em sigilo' : ''}! +35 CR e registro na DinoDex.`);
      if (getTimeOfDayInfo().phase === 'night') {
        progressMission('scan_night_3', 1, sp.speciesKey);
      }
      saveGame(true);
      dlg.close();
    });
    actions.appendChild(btnScan);

    const btnCollect = document.createElement('button');
    btnCollect.id = 'btn-nest-collect';
    btnCollect.type = 'button';
    btnCollect.className = 'retro-btn retro-btn-amber';
    btnCollect.textContent = alreadyCollected
      ? '🥚 Ovo já coletado'
      : eggs.length >= 6
        ? '🥚 Bolsa de Ovos Cheia (6/6)'
        : '🥚 Coletar Ovo';
    btnCollect.disabled = alreadyCollected || eggs.length >= 6;
    btnCollect.addEventListener('click', () => {
      if (!Array.isArray(state.incubatingEggs)) state.incubatingEggs = [];
      if (!Array.isArray(state.lootedPois)) state.lootedPois = [];
      const babyId = getBabyStageId(sp.id);
      const isGolden = Boolean(nestProp.hasGoldenEgg);
      const varRoll = Math.random();
      const variant = isGolden
        ? (Math.random() < 0.5 ? 'albino' : 'melanico')
        : (varRoll < CHROMATIC_RATE ? (Math.random() < 0.5 ? 'albino' : 'melanico') : null);
      const curCycle = state.dayCycles || 0;
      const nestTile = getWorldTileData(nestProp.tx, nestProp.ty);
      const nestBiome = nestProp.biome || (nestTile ? nestTile.biome : '') || '';
      state.incubatingEggs.push({
        id: `egg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speciesId: babyId,
        speciesName: sp.speciesName,
        collectedCycle: curCycle,
        readyCycle: curCycle + 1,
        variant,
        golden: isGolden,
        biome: nestBiome
      });
      progressCampBoardTask('find_egg', { biome: nestBiome });
      if (isGolden) state.credits = (state.credits || 0) + 80;
      state.lootedPois.push(nestKey);
      if (nestProp.isMeteorRareNest && state.worldEvents) {
        state.worldEvents.meteorRareNest = null;
      }
      removePoiMarker('golden_nest', nestProp.tx, nestProp.ty);
      removePoiMarker('nest', nestProp.tx, nestProp.ty);
      renderMinimap(true);
      markSeen(babyId);
      const alerted = alertAdultsNearNest(sp.speciesKey, nestProp.tx, nestProp.ty);
      Sound.eggPickup();
      updateTopHud();
      showToast(isGolden
        ? `✨ Ovo Dourado de ${sp.speciesName} coletado! (+80 CR · variante rara Albino ou Melânico garantida na incubadora!)`
        : alerted > 0
          ? `🥚 Ovo de ${sp.speciesName} coletado! ⚠ Adultos próximos estão furiosos — leve ao Acampamento (0,0)!`
          : `🥚 Ovo de ${sp.speciesName} coletado! Leve à Cabana (0,0) para chocar após 1 ciclo dia/noite.`);
      saveGame(true);
      dlg.close();
    });
    actions.appendChild(btnCollect);

    body.appendChild(actions);
    if (!dlg.open) {
      Sound.ui();
      dlg.showModal();
    }
  }

  function hatchIncubatingEgg(eggId) {
    if (!Array.isArray(state.incubatingEggs)) return null;
    const idx = state.incubatingEggs.findIndex((e) => e.id === eggId);
    if (idx < 0) return null;
    const egg = state.incubatingEggs[idx];
    const babyId = getBabyStageId(egg.speciesId);
    const dino = createDinoInstance(babyId, egg.variant || null);
    state.incubatingEggs.splice(idx, 1);
    markCaught(dino.speciesId, dino.variant);
    let where = 'sua Equipe';
    if (state.party.length < 6) {
      state.party.push(dino);
    } else {
      state.storage.push(dino);
      where = 'o Cercado';
    }
    Sound.eggHatch();
    grantExplorerXp(egg.golden ? 30 : 20, 'ovo chocado');
    explorerState.triggerMood('happy', 3.4);
    updateTopHud();
    showToast(`🐣 Um ${formatDinoDisplayName(dino)} chocou e entrou para ${where}! (+${egg.golden ? 30 : 20} XP)`);
    progressMission('hatch_egg_1', 1);
    progressCampBoardTask('hatch_egg');
    saveGame(true);
    return dino;
  }

  /* ========================================================================
     ESTAÇÕES DO ACAMPAMENTO: Chocadeira, Comedouro e Quadro de Encomendas
     ======================================================================== */
  let activeCampStationMode = null; // 'incubator' | 'feeder' | 'board' | null
  let campStationUiRefreshAcc = 0;

  function ensureCampIncubatorState() {
    if (!state.campIncubator || typeof state.campIncubator !== 'object') {
      state.campIncubator = { level: 0, activeEgg: null };
    }
    state.campIncubator.level = Math.max(0, Math.min(CAMP_INCUBATOR_LEVELS.length - 1, Math.floor(Number(state.campIncubator.level) || 0)));
    return state.campIncubator;
  }

  function ensureCampFeederState() {
    if (!state.campFeeder || typeof state.campFeeder !== 'object') {
      state.campFeeder = { food: 0, maxFood: 100 };
    }
    const f = Number(state.campFeeder.food);
    state.campFeeder.food = Number.isFinite(f) ? Math.max(0, Math.min(100, f)) : 0;
    state.campFeeder.maxFood = 100;
    return state.campFeeder;
  }

  function ensureCampBoardState() {
    if (!state.campBoard || typeof state.campBoard !== 'object' || !Array.isArray(state.campBoard.tasks) || state.campBoard.tasks.length === 0) {
      state.campBoard = {
        rotation: 1,
        tasks: CAMP_BOARD_POOL.slice(0, 3).map((t) => ({
          id: t.id, kind: t.kind, title: t.title, target: t.target, progress: 0, reward: t.reward, claimed: false,
          meta: t.meta ? { ...t.meta } : {}
        }))
      };
    }
    return state.campBoard;
  }

  function getIncubatorSpeedMult() {
    const inc = ensureCampIncubatorState();
    return (CAMP_INCUBATOR_LEVELS[inc.level] || CAMP_INCUBATOR_LEVELS[0]).mult;
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function startIncubatingEgg(eggId) {
    const inc = ensureCampIncubatorState();
    if (inc.activeEgg) {
      showToast('A Chocadeira já está com um ovo em incubação.');
      return false;
    }
    if (!Array.isArray(state.incubatingEggs)) return false;
    const idx = state.incubatingEggs.findIndex((e) => e && e.id === eggId);
    if (idx < 0) return false;
    const egg = state.incubatingEggs.splice(idx, 1)[0];
    const isRare = Boolean(egg.golden);
    const totalSec = isRare ? CAMP_INCUBATOR_BASE_SEC.rare : CAMP_INCUBATOR_BASE_SEC.common;
    inc.activeEgg = {
      id: egg.id,
      speciesId: egg.speciesId,
      speciesName: egg.speciesName || (SPECIES_MAP[egg.speciesId]?.speciesName || 'Dinossauro'),
      golden: isRare,
      variant: (egg.variant === 'albino' || egg.variant === 'melanico') ? egg.variant : null,
      biome: egg.biome || '',
      totalSec,
      remainingSec: totalSec,
      readyNotified: false
    };
    Sound.ui();
    showToast(`🥚 Ovo de ${inc.activeEgg.speciesName} colocado na Chocadeira (${isRare ? 'raro' : 'comum'})!`);
    saveGame(true);
    return true;
  }

  function upgradeCampIncubator() {
    const inc = ensureCampIncubatorState();
    if (inc.level >= CAMP_INCUBATOR_LEVELS.length - 1) return false;
    const next = CAMP_INCUBATOR_LEVELS[inc.level + 1];
    const cost = getDiscountedCost(next.cost);
    if ((state.credits || 0) < cost) {
      Sound.ui();
      showToast(`Moedas insuficientes! Precisa de ${cost} CR.`);
      return false;
    }
    state.credits -= cost;
    inc.level += 1;
    Sound.coinSell();
    updateTopHud();
    showToast(`⚡ Chocadeira melhorada para ${next.label}!`);
    saveGame(true);
    return true;
  }

  function collectHatchedIncubatorEgg() {
    const inc = ensureCampIncubatorState();
    const egg = inc.activeEgg;
    if (!egg || egg.remainingSec > 0) return null;
    const babyId = getBabyStageId(egg.speciesId);
    let variant = (egg.variant === 'albino' || egg.variant === 'melanico') ? egg.variant : null;
    if (!variant) {
      if (egg.golden) {
        if (Math.random() < 0.85) variant = Math.random() < 0.5 ? 'albino' : 'melanico';
      } else if (Math.random() < 0.05) {
        variant = Math.random() < 0.5 ? 'albino' : 'melanico';
      }
    }
    const dino = createDinoInstance(babyId, variant);
    inc.activeEgg = null;
    markCaught(dino.speciesId, dino.variant);
    let where = 'sua Equipe';
    if (state.party.length < 6) {
      state.party.push(dino);
    } else {
      state.storage.push(dino);
      where = 'o Cercado';
    }
    syncCampDinos();
    Sound.eggHatch();
    grantExplorerXp(egg.golden ? 30 : 20, 'ovo chocado');
    explorerState.triggerMood('happy', 3.4);
    updateTopHud();
    showToast(`🐣 ${formatDinoDisplayName(dino)} chocou na Chocadeira e entrou para ${where}! (+${egg.golden ? 30 : 20} XP)`);
    progressMission('hatch_egg_1', 1);
    progressCampBoardTask('hatch_egg');
    saveGame(true);
    return dino;
  }

  function updateCampIncubator(dt) {
    if (!state.started || dt <= 0) return;
    const inc = ensureCampIncubatorState();
    const egg = inc.activeEgg;
    if (!egg) return;
    if (egg.remainingSec > 0) {
      const prev = egg.remainingSec;
      egg.remainingSec = Math.max(0, egg.remainingSec - dt * getIncubatorSpeedMult());
      if (prev > 0 && egg.remainingSec <= 0 && !egg.readyNotified) {
        egg.readyNotified = true;
        Sound.discoveryChime('golden_egg');
        showToast(`🐣 Ovo de ${egg.speciesName} pronto na Chocadeira! Volte perto da fogueira e aperte E.`);
        saveGame(true);
      }
    }
    const dlg = document.getElementById('modal-camp-station');
    if (dlg && dlg.open && activeCampStationMode === 'incubator') {
      campStationUiRefreshAcc += dt;
      if (campStationUiRefreshAcc >= 0.4) {
        campStationUiRefreshAcc = 0;
        const barEl = document.getElementById('inc-progress-fill');
        const txtEl = document.getElementById('inc-time-label');
        if (barEl && txtEl && egg.totalSec > 0) {
          const pct = Math.min(100, Math.round(((egg.totalSec - egg.remainingSec) / egg.totalSec) * 100));
          barEl.style.width = `${pct}%`;
          txtEl.textContent = egg.remainingSec <= 0
            ? 'Pronto para chocar!'
            : `Tempo restante: ${formatMmSs(egg.remainingSec / getIncubatorSpeedMult())}`;
          if (egg.remainingSec <= 0) renderCampIncubatorModal();
        }
      }
    }
  }

  function feedCampTrough(itemKey, qty = 1) {
    const def = CAMP_FEEDER_ITEMS[itemKey];
    if (!def) return false;
    const feeder = ensureCampFeederState();
    const have = Math.max(0, Math.floor(Number(state.bag?.[itemKey]) || 0));
    if (have <= 0 || qty <= 0) return false;
    if (feeder.food >= feeder.maxFood) {
      showToast('O comedouro já está cheio (100%)!');
      return false;
    }
    const useQty = Math.min(have, qty);
    state.bag[itemKey] = have - useQty;
    feeder.food = Math.min(feeder.maxFood, feeder.food + def.food * useQty);
    progressCampBoardTask('feed_trough');
    Sound.ui();
    updateTopHud();
    showToast(`🌿 Comedouro abastecido com ${useQty}× ${def.label} (${Math.round(feeder.food)}%). Filhotes e Jovens crescem 2.5× mais rápido!`);
    saveGame(true);
    return true;
  }

  function getCampGrowingDinos() {
    const list = [];
    const lead = getActiveLeadCompanion();
    const inCamp = isInCampBounds(state.player.x, state.player.y);
    for (const d of (state.party || [])) {
      const sp = SPECIES_MAP[d.speciesId];
      if (!sp || !sp.evolveTo || (sp.stage !== 'filhote' && sp.stage !== 'jovem')) continue;
      if (lead && lead.uid === d.uid && !inCamp) continue;
      list.push(d);
    }
    for (const d of (state.storage || [])) {
      const sp = SPECIES_MAP[d.speciesId];
      if (!sp || !sp.evolveTo || (sp.stage !== 'filhote' && sp.stage !== 'jovem')) continue;
      list.push(d);
    }
    return list;
  }

  function rotateCampBoardTasks() {
    const board = ensureCampBoardState();
    const prevIds = new Set(board.tasks.map((t) => t.id));
    const freshPool = CAMP_BOARD_POOL.filter((t) => !prevIds.has(t.id));
    const source = freshPool.length >= 3 ? [...freshPool] : [...CAMP_BOARD_POOL];
    for (let i = source.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const tmp = source[i]; source[i] = source[j]; source[j] = tmp;
    }
    board.rotation = (board.rotation || 1) + 1;
    board.tasks = source.slice(0, 3).map((t) => ({
      id: t.id, kind: t.kind, title: t.title, target: t.target, progress: 0, reward: t.reward, claimed: false,
      meta: t.meta ? { ...t.meta } : {}
    }));
    saveGame(true);
    return board.tasks;
  }

  function hasClaimableBoardTask() {
    const board = ensureCampBoardState();
    return board.tasks.some((t) => !t.claimed && t.progress >= t.target);
  }

  function progressCampBoardTask(eventType, payload = {}) {
    if (!state.started) return false;
    const board = ensureCampBoardState();
    let changed = false;
    for (const t of board.tasks) {
      if (t.claimed || t.progress >= t.target) continue;
      let match = false;
      if (eventType === 'find_egg' && t.kind === 'find_egg') {
        match = !t.meta?.biome || payload.biome === t.meta.biome;
      } else if (eventType === 'sell_dino' && t.kind === 'sell_dino') {
        match = !t.meta?.stage || payload.stage === t.meta.stage;
      } else if (eventType === 'discover_variant' && t.kind === 'discover_variant') {
        match = !t.meta?.variant || payload.variant === t.meta.variant;
      } else if (t.kind === eventType) {
        match = true;
      }
      if (!match) continue;
      t.progress = Math.min(t.target, (t.progress || 0) + (payload.delta || 1));
      changed = true;
      if (t.progress >= t.target) {
        Sound.ui();
        showToast(`📋 Encomenda concluída: "${t.title}"! Resgate +${t.reward} CR no Quadro.`);
      }
    }
    if (changed) {
      const dlg = document.getElementById('modal-camp-station');
      if (dlg && dlg.open && activeCampStationMode === 'board') renderCampBoardModal();
      saveGame(true);
    }
    return changed;
  }

  function claimCampBoardTask(taskId) {
    const board = ensureCampBoardState();
    const task = board.tasks.find((t) => t.id === taskId);
    if (!task || task.claimed || task.progress < task.target) return false;
    task.claimed = true;
    state.credits = (state.credits || 0) + task.reward;
    Sound.fossil();
    updateTopHud();
    showToast(`💰 Encomenda resgatada! +${task.reward} CR.`);
    if (board.tasks.every((t) => t.claimed)) {
      rotateCampBoardTasks();
      showToast('📋 Todas as encomendas foram entregues! 3 novas missões disponíveis.');
    } else {
      saveGame(true);
    }
    return true;
  }

  function openCampStationDialog() {
    const dlg = document.getElementById('modal-camp-station');
    if (dlg && !dlg.open) {
      Sound.ui();
      dlg.showModal();
    }
  }

  function renderCampIncubatorModal() {
    const title = document.getElementById('camp-station-title');
    const sub = document.getElementById('camp-station-subtitle');
    const body = document.getElementById('camp-station-body');
    if (!body) return;
    activeCampStationMode = 'incubator';
    const inc = ensureCampIncubatorState();
    const lvDef = CAMP_INCUBATOR_LEVELS[inc.level] || CAMP_INCUBATOR_LEVELS[0];
    const nextLv = CAMP_INCUBATOR_LEVELS[inc.level + 1] || null;
    const eggs = Array.isArray(state.incubatingEggs) ? state.incubatingEggs : [];
    if (title) title.textContent = `🥚 Chocadeira — ${lvDef.label}`;
    if (sub) sub.textContent = `Tempo real · Comum: ~${formatMmSs(CAMP_INCUBATOR_BASE_SEC.common / lvDef.mult)} · Raro: ~${formatMmSs(CAMP_INCUBATOR_BASE_SEC.rare / lvDef.mult)} · Saldo: ${state.credits || 0} CR`;
    body.innerHTML = '';

    const secActive = document.createElement('section');
    secActive.className = 'campfire-section';
    secActive.innerHTML = '<h3>Incubação Ativa</h3>';
    if (inc.activeEgg) {
      const e = inc.activeEgg;
      const pct = e.totalSec > 0 ? Math.min(100, Math.round(((e.totalSec - e.remainingSec) / e.totalSec) * 100)) : 100;
      const ready = e.remainingSec <= 0;
      const card = document.createElement('div');
      card.className = `board-task-card${ready ? ' ready' : ''}`;
      card.innerHTML = `
        <div class="board-task-head">
          <span>${e.golden ? '✨ Ovo Raro' : '🥚 Ovo'} de ${e.speciesName}</span>
          <span id="inc-time-label">${ready ? 'Pronto para chocar!' : 'Tempo restante: ' + formatMmSs(e.remainingSec / lvDef.mult)}</span>
        </div>
        <div class="camp-meter-track"><div id="inc-progress-fill" class="camp-meter-fill${e.golden ? ' rare' : ''}" style="width:${pct}%"></div></div>
        <div class="board-task-foot">
          <span>${e.golden ? 'Chance ampliada de Albino ou Melânico!' : 'Incubação padrão em tempo real.'}</span>
        </div>
      `;
      const btnHatch = document.createElement('button');
      btnHatch.id = 'btn-inc-hatch';
      btnHatch.type = 'button';
      btnHatch.className = `mini-btn ${ready ? 'mini-btn-primary' : ''}`;
      btnHatch.textContent = ready ? '🐣 Chocar Agora' : 'Chocando...';
      btnHatch.disabled = !ready;
      btnHatch.addEventListener('click', () => {
        collectHatchedIncubatorEgg();
        renderCampIncubatorModal();
      });
      card.querySelector('.board-task-foot').appendChild(btnHatch);
      secActive.appendChild(card);
    } else {
      const note = document.createElement('p');
      note.className = 'campfire-note';
      note.textContent = 'Nenhum ovo na Chocadeira. Escolha um ovo coletado abaixo.';
      secActive.appendChild(note);
    }
    body.appendChild(secActive);

    const secUp = document.createElement('section');
    secUp.className = 'campfire-section';
    secUp.innerHTML = '<h3>Melhorar Velocidade</h3>';
    const upRow = document.createElement('div');
    upRow.className = 'camp-station-row';
    const discPct = Math.round(getExplorerLevelBonuses().discount * 100);
    const upCost = nextLv ? getDiscountedCost(nextLv.cost) : 0;
    const upInfo = document.createElement('span');
    upInfo.textContent = nextLv
      ? `Próximo: ${nextLv.label} · Custa ${upCost} CR${upCost < nextLv.cost ? ` (-${discPct}%)` : ''}`
      : `Nível máximo atingido (${lvDef.label})`;
    upRow.appendChild(upInfo);
    const btnUp = document.createElement('button');
    btnUp.id = 'btn-inc-upgrade';
    btnUp.type = 'button';
    btnUp.className = `mini-btn ${nextLv ? 'mini-btn-primary' : ''}`;
    btnUp.textContent = nextLv ? `Melhorar (${upCost} CR)` : 'MÁX';
    btnUp.disabled = !nextLv || (state.credits || 0) < upCost;
    btnUp.addEventListener('click', () => {
      upgradeCampIncubator();
      renderCampIncubatorModal();
    });
    upRow.appendChild(btnUp);
    secUp.appendChild(upRow);
    body.appendChild(secUp);

    const secBag = document.createElement('section');
    secBag.className = 'campfire-section';
    secBag.innerHTML = `<h3>Ovos Coletados (${eggs.length}/6)</h3>`;
    if (eggs.length === 0) {
      const p = document.createElement('p');
      p.className = 'campfire-note';
      p.textContent = 'Explore ninhos selvagens para coletar ovos comuns e dourados.';
      secBag.appendChild(p);
    } else {
      for (const egg of eggs) {
        const sp = SPECIES_MAP[egg.speciesId];
        const row = document.createElement('div');
        row.className = 'camp-station-row';
        const txt = document.createElement('span');
        txt.textContent = `${egg.golden ? '✨ Raro' : '🥚 Comum'} · ${sp ? sp.speciesName : egg.speciesName}`;
        row.appendChild(txt);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mini-btn mini-btn-primary';
        btn.textContent = 'Colocar';
        btn.disabled = Boolean(inc.activeEgg);
        btn.addEventListener('click', () => {
          startIncubatingEgg(egg.id);
          renderCampIncubatorModal();
        });
        row.appendChild(btn);
        secBag.appendChild(row);
      }
    }
    body.appendChild(secBag);
  }

  function openCampIncubatorModal() {
    renderCampIncubatorModal();
    openCampStationDialog();
  }

  function renderCampFeederModal() {
    const title = document.getElementById('camp-station-title');
    const sub = document.getElementById('camp-station-subtitle');
    const body = document.getElementById('camp-station-body');
    if (!body) return;
    activeCampStationMode = 'feeder';
    const feeder = ensureCampFeederState();
    const pct = Math.round((feeder.food / feeder.maxFood) * 100);
    const growing = getCampGrowingDinos();
    if (title) title.textContent = '🌿 Comedouro dos Dinos';
    if (sub) sub.textContent = `Enquanto abastecido, Filhotes e Jovens no acampamento crescem 2.5× mais rápido (${growing.length} crescendo agora)`;
    body.innerHTML = '';

    const secMeter = document.createElement('section');
    secMeter.className = 'campfire-section';
    secMeter.innerHTML = `
      <h3>Nível de Comida (${pct}%)</h3>
      <div class="camp-meter-track"><div class="camp-meter-fill${pct >= 60 ? '' : ' rare'}" style="width:${pct}%"></div></div>
      <p class="campfire-note">${pct > 0 ? 'Bônus ativo: crescimento 2.5× para Filhotes e Jovens presentes no acampamento.' : 'Comedouro vazio. Abasteça com frutas, peixe/carne ou cogumelos abaixo.'}</p>
    `;
    body.appendChild(secMeter);

    const secFood = document.createElement('section');
    secFood.className = 'campfire-section';
    secFood.innerHTML = '<h3>Abastecer com Recursos da Mochila</h3>';
    for (const [key, def] of Object.entries(CAMP_FEEDER_ITEMS)) {
      const have = Math.max(0, Math.floor(Number(state.bag?.[key]) || 0));
      const row = document.createElement('div');
      row.className = 'camp-station-row';
      const txt = document.createElement('span');
      txt.textContent = `${def.label} (+${def.food}% · Você tem ${have})`;
      row.appendChild(txt);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-btn mini-btn-feed';
      btn.dataset.feederItem = key;
      btn.textContent = 'Colocar 1';
      btn.disabled = have <= 0 || feeder.food >= feeder.maxFood;
      btn.addEventListener('click', () => {
        feedCampTrough(key, 1);
        renderCampFeederModal();
      });
      row.appendChild(btn);
      secFood.appendChild(row);
    }
    body.appendChild(secFood);
  }

  function openCampFeederModal() {
    renderCampFeederModal();
    openCampStationDialog();
  }

  function renderCampBoardModal() {
    const title = document.getElementById('camp-station-title');
    const sub = document.getElementById('camp-station-subtitle');
    const body = document.getElementById('camp-station-body');
    if (!body) return;
    activeCampStationMode = 'board';
    const board = ensureCampBoardState();
    if (title) title.textContent = `📋 Quadro de Encomendas (#${board.rotation || 1})`;
    if (sub) sub.textContent = `Missões simples e rotativas · Saldo atual: ${state.credits || 0} CR`;
    body.innerHTML = '';

    for (const t of board.tasks) {
      const pct = Math.min(100, Math.round((t.progress / t.target) * 100));
      const ready = !t.claimed && t.progress >= t.target;
      const card = document.createElement('div');
      card.className = `board-task-card${ready ? ' ready' : ''}${t.claimed ? ' claimed' : ''}`;
      card.dataset.boardTaskId = t.id;
      card.innerHTML = `
        <div class="board-task-head">
          <span>${t.claimed ? '✅ ' : ready ? '⭐ ' : '📌 '}${t.title}</span>
          <span>${t.progress}/${t.target}</span>
        </div>
        <div class="camp-meter-track"><div class="camp-meter-fill${ready ? ' rare' : ''}" style="width:${pct}%"></div></div>
        <div class="board-task-foot">
          <span>Recompensa: <strong>+${t.reward} CR</strong></span>
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-btn ${ready ? 'mini-btn-primary' : ''}`;
      btn.textContent = t.claimed ? 'Resgatada' : ready ? `Resgatar +${t.reward} CR` : 'Em andamento';
      btn.disabled = !ready;
      if (ready) {
        btn.addEventListener('click', () => {
          claimCampBoardTask(t.id);
          renderCampBoardModal();
        });
      }
      card.querySelector('.board-task-foot').appendChild(btn);
      body.appendChild(card);
    }

    const footRow = document.createElement('div');
    footRow.className = 'camp-station-row';
    footRow.style.marginTop = '10px';
    const note = document.createElement('span');
    note.textContent = 'Ao concluir as 3 encomendas, novas surgem automaticamente.';
    footRow.appendChild(note);
    const btnRotate = document.createElement('button');
    btnRotate.id = 'btn-board-rotate';
    btnRotate.type = 'button';
    btnRotate.className = 'mini-btn';
    btnRotate.textContent = 'Trocar (30 CR)';
    btnRotate.disabled = (state.credits || 0) < 30;
    btnRotate.addEventListener('click', () => {
      if ((state.credits || 0) < 30) return;
      state.credits -= 30;
      rotateCampBoardTasks();
      updateTopHud();
      showToast('📋 Encomendas renovadas!');
      renderCampBoardModal();
    });
    footRow.appendChild(btnRotate);
    body.appendChild(footRow);
  }

  function openCampBoardModal() {
    renderCampBoardModal();
    openCampStationDialog();
  }

  /* ========================================================================
     REGENERAÇÃO PERSISTIDA DE RECURSOS & PUZZLE DOS 3 TOTENS
     ======================================================================== */
  function updateResourceRegrowth(forceSave = false) {
    if (!state.started) return { trees: 0, forage: 0 };
    const nowSec = state.worldPlaySec || 0;
    let regrownTrees = 0;
    let regrownForage = 0;

    if (state.choppedTreeTimers && typeof state.choppedTreeTimers === 'object') {
      const keys = Object.keys(state.choppedTreeTimers);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (nowSec - (Number(state.choppedTreeTimers[key]) || 0) < TREE_REGROW_SEC) continue;
        const [txStr, tyStr] = key.split(',');
        const tx = Number(txStr);
        const ty = Number(tyStr);
        if (!Number.isFinite(tx) || !Number.isFinite(ty)) { delete state.choppedTreeTimers[key]; continue; }
        if (Math.hypot(state.player.x - tx, state.player.y - ty) < 1.0) continue;
        delete state.choppedTreeTimers[key];
        if (state.choppedTrees) delete state.choppedTrees[key];
        regrownTrees += 1;
        const { cx, cy } = worldToChunk(tx, ty);
        const ch = chunkCache.get(chunkKey(cx, cy));
        if (ch) {
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          const fresh = sampleWorldTile(tx, ty);
          ch.props = ch.props.filter((p) => !(p.tx === tx && p.ty === ty));
          ch.cells[ly][lx].prop = fresh.prop;
          ch.cells[ly][lx].solid = isCellSolidByRule(ch.cells[ly][lx]);
          ch.solid[ly][lx] = ch.cells[ly][lx].solid;
          if (fresh.prop) ch.props.push(fresh.prop);
        }
      }
    }

    if (state.foragedTimers && typeof state.foragedTimers === 'object') {
      const keys = Object.keys(state.foragedTimers);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (nowSec - (Number(state.foragedTimers[key]) || 0) < FORAGE_REGROW_SEC) continue;
        const [txStr, tyStr] = key.split(',');
        const tx = Number(txStr);
        const ty = Number(tyStr);
        delete state.foragedTimers[key];
        if (Array.isArray(state.foragedSpots)) {
          const idx = state.foragedSpots.indexOf(key);
          if (idx >= 0) state.foragedSpots.splice(idx, 1);
        }
        regrownForage += 1;
        const { cx, cy } = worldToChunk(tx, ty);
        const ch = chunkCache.get(chunkKey(cx, cy));
        if (ch) {
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          const fresh = sampleWorldTile(tx, ty);
          ch.props = ch.props.filter((p) => !((p.kind === 'berry_bush' || p.kind === 'fish_spot') && p.tx === tx && p.ty === ty));
          ch.cells[ly][lx].prop = fresh.prop;
          ch.cells[ly][lx].forageKey = fresh.forageKey || null;
          ch.cells[ly][lx].forageKind = fresh.forageKind || null;
          if (fresh.prop) ch.props.push(fresh.prop);
        }
      }
    }

    if (forceSave || regrownTrees > 0 || regrownForage > 0) {
      saveGame(true);
    }
    return { trees: regrownTrees, forage: regrownForage };
  }

  function getTotemPuzzleState(puzzleId, solution) {
    if (!state.totemPuzzles || typeof state.totemPuzzles !== 'object') state.totemPuzzles = {};
    if (!state.totemPuzzles[puzzleId]) {
      const sol = Array.isArray(solution) && solution.length === 3 ? solution : [0, 1, 2];
      state.totemPuzzles[puzzleId] = {
        symbols: [(sol[0] + 1) % 4, (sol[1] + 2) % 4, (sol[2] + 3) % 4],
        solved: false
      };
    }
    return state.totemPuzzles[puzzleId];
  }

  function drawTotemSymbolPx(symIdx, cx, cy, sz = 1) {
    const def = TOTEM_SYMBOLS[symIdx % 4] || TOTEM_SYMBOLS[0];
    ctx.fillStyle = def.color;
    const x = Math.round(cx);
    const y = Math.round(cy);
    if (symIdx === 0) {
      // Pegada (3 dedos + palma)
      ctx.fillRect(x - 2 * sz, y, 4 * sz, 3 * sz);
      ctx.fillRect(x - 3 * sz, y - 2 * sz, sz, 2 * sz);
      ctx.fillRect(x, y - 3 * sz, sz, 2 * sz);
      ctx.fillRect(x + 2 * sz, y - 2 * sz, sz, 2 * sz);
    } else if (symIdx === 1) {
      // Sol
      ctx.fillRect(x - 2 * sz, y - 2 * sz, 4 * sz, 4 * sz);
      ctx.fillRect(x, y - 4 * sz, sz, 8 * sz);
      ctx.fillRect(x - 4 * sz, y, 8 * sz, sz);
    } else if (symIdx === 2) {
      // Folha
      ctx.fillRect(x - 2 * sz, y - 2 * sz, 5 * sz, 4 * sz);
      ctx.fillRect(x - sz, y - 3 * sz, 3 * sz, 6 * sz);
      ctx.fillRect(x, y + 2 * sz, sz, 2 * sz);
    } else {
      // Ovo
      ctx.fillRect(x - 2 * sz, y - 2 * sz, 4 * sz, 5 * sz);
      ctx.fillRect(x - sz, y - 3 * sz, 2 * sz, 7 * sz);
    }
  }

  function interactTotemClue(prop) {
    const sol = prop.solution || [0, 1, 2];
    const s0 = TOTEM_SYMBOLS[sol[0]] || TOTEM_SYMBOLS[0];
    const s1 = TOTEM_SYMBOLS[sol[1]] || TOTEM_SYMBOLS[1];
    const s2 = TOTEM_SYMBOLS[sol[2]] || TOTEM_SYMBOLS[2];
    const st = getTotemPuzzleState(prop.puzzleId, sol);
    Sound.ui();
    startDialogue('Pedra Ancestral dos Totens', [
      st.solved
        ? 'Os símbolos brilham em paz. Este pedestal já revelou seu tesouro antigo.'
        : `A inscrição antiga mostra a ordem dos 3 pilares (Esquerda → Centro → Direita): ${s0.icon} ${s0.label}  ·  ${s1.icon} ${s1.label}  ·  ${s2.icon} ${s2.label}.`
    ]);
  }

  function interactTotemPedestal(prop) {
    const st = getTotemPuzzleState(prop.puzzleId, prop.solution);
    Sound.ui();
    showToast(st.solved
      ? '✨ O pedestal antigo já foi aberto e sua recompensa coletada!'
      : '🗿 Gire os 3 totens ao redor (E) até alinhar a sequência gravada na pedra ao sul.');
  }

  function interactTotemPillar(prop) {
    const sol = prop.solution || [0, 1, 2];
    const st = getTotemPuzzleState(prop.puzzleId, sol);
    if (st.solved) {
      Sound.ui();
      showToast('✨ Este conjunto de totens antigos já foi resolvido!');
      return true;
    }
    const idx = Math.max(0, Math.min(2, Number(prop.totemIndex) || 0));
    st.symbols[idx] = (st.symbols[idx] + 1) % 4;
    const symDef = TOTEM_SYMBOLS[st.symbols[idx]];
    Sound.ui();
    // Pequenas faíscas ao girar
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      stepFx.push({ kind: 'sparkle', x: prop.tx * TILE_SIZE + 16, y: prop.ty * TILE_SIZE + 10, vx: Math.cos(a) * 18, vy: Math.sin(a) * 14 - 10, t: 0, dur: 0.35, col: symDef.color });
    }
    if (st.symbols[0] === sol[0] && st.symbols[1] === sol[1] && st.symbols[2] === sol[2]) {
      st.solved = true;
      grantExplorerXp(35, 'totens resolvidos');
      Sound.evolve();
      explorerState.triggerMood('happy', 3.4);
      explorerState.triggerReaction('exclaim', 1.4);
      if (!Array.isArray(state.incubatingEggs)) state.incubatingEggs = [];
      if (state.incubatingEggs.length < 6) {
        const pool = (WILD_POOLS.far && WILD_POOLS.far[prop.biome]) || [1, 4, 10];
        const chosenId = getBabyStageId(pool[(Math.random() * pool.length) | 0] || 1);
        const variant = Math.random() < 0.5 ? 'albino' : 'melanico';
        state.incubatingEggs.push({
          id: `egg_totem_${Date.now()}_${Math.floor(Math.random() * 999)}`,
          speciesId: chosenId,
          speciesName: SPECIES_MAP[chosenId]?.speciesName || 'Dinossauro',
          collectedCycle: state.dayCycles || 0,
          readyCycle: (state.dayCycles || 0) + 1,
          variant,
          golden: true,
          biome: prop.biome || 'canyon'
        });
        state.credits = (state.credits || 0) + 80;
        showToast('✨🗿 Totens alinhados! O pedestal abriu e revelou um Ovo Raro garantido (+80 CR)!');
      } else {
        addCappedResource('fragments', 3);
        state.credits = (state.credits || 0) + 160;
        showToast('✨🗿 Totens alinhados! O pedestal abriu e liberou +3 Âmbar ✦ e +160 CR!');
      }
      updateTopHud();
    } else {
      showToast(`🗿 Totem ${idx + 1}: ${symDef.icon} ${symDef.label}`);
    }
    saveGame(true);
    return true;
  }

  /* ---- Pequenos Eventos de Mundo (Manadas, Meteoro Noturno e Sombras de Pterossauros) ---- */
  const worldEventsState = {
    pteroTimer: 26,
    pteroActive: false,
    pteroPool: [], // 6 sombras pré-alocadas (zero alocação por frame)
    meteorTimer: 44,
    meteorAnim: null, // { sx, sy, ex, ey, t, dur, targetTx, targetTy }
    meteorShockwave: null, // { wx, wy, t, dur, maxR }
    meteorShowerTimer: 75,
    meteorShower: null, // { t, dur, spawnAcc, spawned }
    meteorShowerPool: Array.from({ length: 12 }, (_, i) => ({
      active: false, sx: 0, sy: 0, vx: 0, vy: 0, len: 64, t: 0, dur: 0.9, hue: i % 3
    })),
    herdEventTimer: 52,
    activeHerdRoute: null // { herdId, vx, vy, timer }
  };

  // Pools fixos zero-alocação para reações ambientais (ondas de chuva na água e vapor vulcânico)
  const rainWaterRipplePool = Array.from({ length: 24 }, () => ({ active: false, wx: 0, wy: 0, t: 0, dur: 0.6, maxR: 8 }));
  let rainWaterRippleCursor = 0;
  let rainWaterRippleAcc = 0;
  const volcanoSteamPool = Array.from({ length: 20 }, () => ({ active: false, wx: 0, wy: 0, vx: 0, vy: 0, t: 0, dur: 1.8, size: 3 }));
  let volcanoSteamCursor = 0;
  let volcanoSteamAcc = 0;

  function ensurePteroPool() {
    if (worldEventsState.pteroPool.length > 0) return;
    for (let i = 0; i < 6; i++) {
      worldEventsState.pteroPool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, scale: 1, phase: i * 1.1 });
    }
  }

  function triggerPteroFlockEvent() {
    ensurePteroPool();
    const count = 4 + ((Math.random() * 3) | 0);
    const fromLeft = Math.random() < 0.5;
    const baseVx = fromLeft ? (135 + Math.random() * 45) : -(135 + Math.random() * 45);
    const baseVy = -26 + Math.random() * 52;
    const baseY = viewH * (0.2 + Math.random() * 0.55);
    for (let i = 0; i < worldEventsState.pteroPool.length; i++) {
      const sh = worldEventsState.pteroPool[i];
      if (i < count) {
        sh.active = true;
        sh.x = fromLeft ? (-40 - i * 44) : (viewW + 40 + i * 44);
        sh.y = baseY + (i - count / 2) * 34 + Math.sin(i * 2.1) * 18;
        sh.vx = baseVx * (0.94 + (i % 3) * 0.04);
        sh.vy = baseVy;
        sh.scale = 0.85 + (i % 3) * 0.22;
        sh.phase = i * 1.3;
      } else {
        sh.active = false;
      }
    }
    worldEventsState.pteroActive = true;
    return count;
  }

  function findAccessibleMeteorSpot(px, py) {
    const seed = getWorldSeed();
    for (let attempt = 0; attempt < 42; attempt++) {
      const ang = (attempt / 42) * Math.PI * 2 + Math.random() * 0.35;
      const dist = 6 + (attempt % 7);
      const tx = Math.round(px + Math.cos(ang) * dist);
      const ty = Math.round(py + Math.sin(ang) * dist);
      // Nunca no Acampamento Base, nem dentro/ao redor das 4 Vilas
      if (Math.hypot(tx, ty) < 15.5 || isInCampBounds(tx, ty)) continue;
      if (isInVillageSafeZone(tx, ty, seed) || getVillageNearClearance(tx, ty, seed)) continue;
      const c = getWorldTileData(tx, ty);
      if (!c || c.water || c.shallow || c.lava || c.solid || c.prop) continue;
      // Verifica margem livre de 1 tile contra água/lava para acesso seguro
      let nearHazard = false;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = getWorldTileData(tx + ox, ty + oy);
        if (!nc || nc.water || nc.lava) { nearHazard = true; break; }
      }
      if (nearHazard) continue;
      return { tx, ty };
    }
    return null;
  }

  function triggerMeteorEvent() {
    if (!state.started) return null;
    const spot = findAccessibleMeteorSpot(state.player.x, state.player.y);
    if (!spot) return null;
    const endScreenX = spot.tx * TILE_SIZE + 16 - Math.round(camera.x);
    const endScreenY = spot.ty * TILE_SIZE + 16 - Math.round(camera.y);
    worldEventsState.meteorAnim = {
      sx: endScreenX - 280,
      sy: Math.max(-56, endScreenY - 290),
      ex: endScreenX,
      ey: endScreenY,
      t: 0,
      dur: 1.15,
      targetTx: spot.tx,
      targetTy: spot.ty
    };
    Sound.chromatic();
    showToast('☄ Um meteoro rasgou o céu! Acompanhe o sinal no radar para coletar o depósito de âmbar.');
    return spot;
  }

  function spawnMeteorCraterAt(tx, ty) {
    if (!state.worldEvents) state.worldEvents = { meteorCrater: null };
    if (state.worldEvents.meteorCrater) {
      removePoiMarker('meteor', state.worldEvents.meteorCrater.x, state.worldEvents.meteorCrater.y);
    }
    const hasGoldenEgg = Math.random() < 0.28;
    const amberVar = 3 + ((Math.abs(tx * 7 + ty * 13)) % 2); // ambar_aglomerado ou ambar_cristal de ruinas_ambar.jpeg
    state.worldEvents.meteorCrater = {
      x: tx,
      y: ty,
      amberVar,
      hasGoldenEgg,
      createdCycle: state.dayCycles || 0,
      radarExpireTick: animTick + 45, // Marcador breve de 45s no radar
      radarExpired: false,
      collected: false
    };
    worldEventsState.meteorShockwave = {
      wx: tx * TILE_SIZE + 16,
      wy: ty * TILE_SIZE + 16,
      t: 0,
      dur: 0.72,
      maxR: 175
    };
    triggerScreenShake(7.5, 0.55);
    // Faíscas incandescentes saindo da cratera no impacto
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 48 + Math.random() * 54;
      stepFx.push({
        kind: 'sparkle',
        x: tx * TILE_SIZE + 16,
        y: ty * TILE_SIZE + 16,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 16,
        t: 0,
        dur: 0.45 + Math.random() * 0.25,
        col: i % 2 === 0 ? '#FFE87C' : '#FF8430'
      });
    }
    registerPoiMarker('meteor', tx, ty, 'Depósito de Meteoro');
    saveGame(true);
  }

  function collectMeteorCrater() {
    const mc = state.worldEvents && state.worldEvents.meteorCrater;
    if (!mc || mc.collected) return;
    mc.collected = true;
    const hasGolden = Boolean(mc.hasGoldenEgg);
    removePoiMarker('meteor', mc.x, mc.y);
    state.worldEvents.meteorCrater = null;
    addCappedResource('fragments', 3);
    addCappedResource('fossils', 1);
    explorerState.triggerAction('dig', 0.85);
    explorerState.triggerMood('happy', 3.2);
    if (hasGolden) {
      // Chance de Ovo Dourado no depósito de meteoro: adiciona ovo dourado pronto para incubação na Cabana!
      if (!Array.isArray(state.incubatingEggs)) state.incubatingEggs = [];
      const rarePool = [1, 4, 7, 10, 12, 15, 18, 20];
      const chosenId = rarePool[Math.floor(Math.random() * rarePool.length)];
      const variant = Math.random() < 0.5 ? 'albino' : 'melanico';
      state.incubatingEggs.push({
        id: `egg_meteor_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        speciesId: chosenId,
        variant,
        golden: true,
        laidCycle: getCurrentDayCycleFloat(),
        readyCycle: getCurrentDayCycleFloat() + 0.5
      });
      Sound.eggPickup();
      showToast('✨☄ Depósito de Meteoro + OVO DOURADO! +3 Âmbar ✦, +1 Fóssil 🦴 e Ovo Dourado guardado na Cabana!');
    } else {
      Sound.fossil();
      showToast('☄ Depósito Rico de Meteoro coletado! +3 Âmbar ✦ e +1 Fóssil Raro 🦴!');
    }
    updateTopHud();
    saveGame(true);
  }

  function getCardinalDirectionPt(dx, dy) {
    const deg = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    if (deg >= 337.5 || deg < 22.5) return 'Leste';
    if (deg < 67.5) return 'Sudeste';
    if (deg < 112.5) return 'Sul';
    if (deg < 157.5) return 'Sudoeste';
    if (deg < 202.5) return 'Oeste';
    if (deg < 247.5) return 'Noroeste';
    if (deg < 292.5) return 'Norte';
    return 'Nordeste';
  }

  function triggerMeteorShowerEvent() {
    if (!state.started) return false;
    for (let i = 0; i < worldEventsState.meteorShowerPool.length; i++) {
      worldEventsState.meteorShowerPool[i].active = false;
    }
    worldEventsState.meteorShower = { t: 0, dur: 7.2, spawnAcc: 0.55, spawned: 0 };
    Sound.chromatic();
    showToast('🌠 Uma Chuva de Meteoros iluminou o céu noturno!');
    return true;
  }

  function spawnMeteorRareNestNearPlayer() {
    if (!state.started) return null;
    if (!state.worldEvents) state.worldEvents = { meteorCrater: null, meteorRareNest: null };
    if (state.worldEvents.meteorRareNest) {
      removePoiMarker('golden_nest', state.worldEvents.meteorRareNest.x, state.worldEvents.meteorRareNest.y);
    }
    const px0 = state.player.x;
    const py0 = state.player.y;
    let spot = null;
    for (let attempt = 0; attempt < 48; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * 14;
      const tx = Math.round(px0 + Math.cos(ang) * dist);
      const ty = Math.round(py0 + Math.sin(ang) * dist);
      if (Math.abs(tx) <= 13 && Math.abs(ty) <= 13) continue;
      if (isTileSolidWorld(tx, ty)) continue;
      const cell = getWorldTileData(tx, ty);
      if (!cell || cell.water || cell.shallow || cell.lava || cell.ground === 14 || cell.prop) continue;
      if (Array.isArray(state.lootedPois) && state.lootedPois.includes(`nest:${tx},${ty}`)) continue;
      spot = { tx, ty, cell };
      break;
    }
    if (!spot) {
      // Fallback garantido mais próximo fora de água/lava/sólido
      const alt = findAccessibleMeteorSpot(px0, py0);
      if (!alt) return null;
      const cell = getWorldTileData(alt.tx, alt.ty);
      spot = { tx: alt.tx, ty: alt.ty, cell: cell || { biome: 'meadow' } };
    }
    const biome = (spot.cell && spot.cell.biome && BIOME_DEFS[spot.cell.biome]) ? spot.cell.biome : 'meadow';
    const theme = biome === 'swamp' ? 'swamp'
      : biome === 'mangue' ? 'mangue'
        : biome === 'snow' ? 'snow'
          : biome === 'volcano' ? 'volcano'
            : (biome === 'canyon' || biome === 'badlands') ? 'canyon'
              : 'valley';
    const pool = (WILD_POOLS.far && WILD_POOLS.far[biome]) || (WILD_POOLS.near && WILD_POOLS.near[biome]) || [1, 4, 10];
    const pickedId = pool[(Math.random() * pool.length) | 0] || 1;
    const speciesId = getBabyStageId(pickedId);
    state.worldEvents.meteorRareNest = {
      x: spot.tx,
      y: spot.ty,
      speciesId,
      biome,
      theme,
      createdCycle: state.dayCycles || 0,
      collected: false
    };
    registerPoiMarker('golden_nest', spot.tx, spot.ty, 'Ninho Raro (Meteoros)');
    renderMinimap(true);
    const dirTxt = getCardinalDirectionPt(spot.tx - px0, spot.ty - py0);
    const biomeName = (BIOME_DEFS[biome] && BIOME_DEFS[biome].name) ? BIOME_DEFS[biome].name : 'próximo';
    Sound.discoveryChime('golden_egg');
    showToast(`✨🌠 Ninho Raro revelado pela Chuva de Meteoros ao ${dirTxt} (${biomeName})! Veja no minimapa.`);
    saveGame(true);
    return state.worldEvents.meteorRareNest;
  }

  function finishMeteorShowerNow() {
    if (worldEventsState.meteorShower) {
      worldEventsState.meteorShower = null;
      for (let i = 0; i < worldEventsState.meteorShowerPool.length; i++) {
        worldEventsState.meteorShowerPool[i].active = false;
      }
    }
    return spawnMeteorRareNestNearPlayer();
  }

  function updateWorldEvents(dt, timeInfo) {
    if (!state.started || mode !== 'EXPLORE') return;

    // 1. Sombras de Pterossauros (dia/entardecer, pool reciclado zero-alocação)
    if (worldEventsState.pteroActive) {
      let anyAlive = false;
      for (let i = 0; i < worldEventsState.pteroPool.length; i++) {
        const sh = worldEventsState.pteroPool[i];
        if (!sh.active) continue;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        if (sh.x < -120 || sh.x > viewW + 120 || sh.y < -120 || sh.y > viewH + 120) {
          sh.active = false;
        } else {
          anyAlive = true;
        }
      }
      if (!anyAlive) worldEventsState.pteroActive = false;
    } else if (timeInfo.phase !== 'night') {
      worldEventsState.pteroTimer -= dt;
      if (worldEventsState.pteroTimer <= 0) {
        worldEventsState.pteroTimer = 34 + Math.random() * 28;
        triggerPteroFlockEvent();
      }
    }

    // 2. Meteoro (rastro no céu → tremor + onda de choque → depósito rico de âmbar com marcador breve no radar)
    if (worldEventsState.meteorShockwave) {
      worldEventsState.meteorShockwave.t += dt;
      if (worldEventsState.meteorShockwave.t >= worldEventsState.meteorShockwave.dur) {
        worldEventsState.meteorShockwave = null;
      }
    }
    if (worldEventsState.meteorAnim) {
      const m = worldEventsState.meteorAnim;
      m.t += dt;
      if (m.t >= m.dur) {
        const tx = m.targetTx;
        const ty = m.targetTy;
        worldEventsState.meteorAnim = null;
        spawnMeteorCraterAt(tx, ty);
        Sound.meteorImpact();
      }
    } else if ((timeInfo.phase === 'night' || timeInfo.phase === 'dusk') && !(state.worldEvents && state.worldEvents.meteorCrater)) {
      worldEventsState.meteorTimer -= dt;
      if (worldEventsState.meteorTimer <= 0) {
        worldEventsState.meteorTimer = 55 + Math.random() * 45;
        triggerMeteorEvent();
      }
    }

    // Expira o marcador breve no radar após 45s (mantendo a cratera no mundo até 2 ciclos ou coleta)
    const mc = state.worldEvents && state.worldEvents.meteorCrater;
    if (mc && !mc.radarExpired && typeof mc.radarExpireTick === 'number' && animTick >= mc.radarExpireTick) {
      mc.radarExpired = true;
      removePoiMarker('meteor', mc.x, mc.y);
    }
    if (mc && (state.dayCycles || 0) - (mc.createdCycle || 0) >= 2) {
      removePoiMarker('meteor', mc.x, mc.y);
      state.worldEvents.meteorCrater = null;
    }

    // 2c. Chuva de Meteoros estética à noite -> gera um ninho raro garantido ao terminar
    if (worldEventsState.meteorShower) {
      const sh = worldEventsState.meteorShower;
      sh.t += dt;
      sh.spawnAcc += dt;
      while (sh.t < sh.dur && sh.spawnAcc >= 0.48) {
        sh.spawnAcc -= 0.48;
        const slot = worldEventsState.meteorShowerPool.find((s) => !s.active);
        if (slot) {
          slot.active = true;
          slot.sx = Math.random() * (viewW + 180) - 120;
          slot.sy = -36 - Math.random() * 80;
          const spd = 290 + Math.random() * 140;
          slot.vx = spd * 0.72;
          slot.vy = spd * 0.78;
          slot.len = 48 + Math.random() * 42;
          slot.t = 0;
          slot.dur = 0.65 + Math.random() * 0.35;
          slot.hue = (sh.spawned++) % 3;
        } else {
          break;
        }
      }
      let anyStreak = false;
      for (let i = 0; i < worldEventsState.meteorShowerPool.length; i++) {
        const s = worldEventsState.meteorShowerPool[i];
        if (!s.active) continue;
        s.t += dt;
        s.sx += s.vx * dt;
        s.sy += s.vy * dt;
        if (s.t >= s.dur || s.sy > viewH + 60 || s.sx > viewW + 100) {
          s.active = false;
        } else {
          anyStreak = true;
        }
      }
      if (sh.t >= sh.dur && !anyStreak) {
        worldEventsState.meteorShower = null;
        spawnMeteorRareNestNearPlayer();
      }
    } else if (timeInfo.phase === 'night' && !worldEventsState.meteorAnim && !(state.worldEvents && state.worldEvents.meteorRareNest)) {
      worldEventsState.meteorShowerTimer -= dt;
      if (worldEventsState.meteorShowerTimer <= 0) {
        worldEventsState.meteorShowerTimer = 95 + Math.random() * 45;
        triggerMeteorShowerEvent();
      }
    }

    // 3. Manadas em deslocamento suave entre biomas durante o dia
    if (worldEventsState.activeHerdRoute) {
      const hr = worldEventsState.activeHerdRoute;
      hr.timer -= dt;
      if (hr.timer <= 0 || timeInfo.phase === 'night') {
        worldEventsState.activeHerdRoute = null;
      } else {
        for (const d of getActiveWildDinos()) {
          if (d.herdId === hr.herdId && d.aiState !== 'flee' && d.aiState !== 'protect' && d.aiState !== 'drink') {
            d.herdX += hr.vx * dt;
            d.herdY += hr.vy * dt;
          }
        }
      }
    } else if (timeInfo.phase !== 'night') {
      worldEventsState.herdEventTimer -= dt;
      if (worldEventsState.herdEventTimer <= 0) {
        worldEventsState.herdEventTimer = 56 + Math.random() * 34;
        const candidate = getActiveWildDinos().find((d) => d.isHerbivoreHerd && d.herdId);
        if (candidate) {
          const ang = Math.random() * Math.PI * 2;
          worldEventsState.activeHerdRoute = {
            herdId: candidate.herdId,
            vx: Math.cos(ang) * 0.55,
            vy: Math.sin(ang) * 0.55,
            timer: 14
          };
        }
      }
    }
  }

  function drawWorldEventOverlays() {
    // 1. Sombras rápidas e suaves de bando de Pterossauros passando alto no céu (sem colisão)
    if (worldEventsState.pteroActive) {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 16, 20, 0.24)';
      for (let i = 0; i < worldEventsState.pteroPool.length; i++) {
        const sh = worldEventsState.pteroPool[i];
        if (!sh.active) continue;
        const flap = Math.sin(animTick * 8.5 + sh.phase);
        const wingW = Math.round((24 + flap * 4) * sh.scale);
        const wingH = Math.round((7 - flap * 1.5) * sh.scale);
        const cx = sh.x | 0;
        const cy = sh.y | 0;
        ctx.beginPath();
        ctx.moveTo(cx - wingW, cy + Math.round(flap * 3));
        ctx.lineTo(cx, cy - wingH);
        ctx.lineTo(cx + wingW, cy + Math.round(flap * 3));
        ctx.lineTo(cx, cy + Math.round(wingH * 0.7));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Meteoro cruzando o céu com rastro luminoso + faíscas
    if (worldEventsState.meteorAnim) {
      const m = worldEventsState.meteorAnim;
      const u = Math.min(1, m.t / m.dur);
      const mx = m.sx + (m.ex - m.sx) * u;
      const my = m.sy + (m.ey - m.sy) * u;
      const tx = m.sx + (m.ex - m.sx) * Math.max(0, u - 0.34);
      const ty = m.sy + (m.ey - m.sy) * Math.max(0, u - 0.34);
      ctx.save();
      const grad = ctx.createLinearGradient(tx, ty, mx, my);
      grad.addColorStop(0, 'rgba(120, 200, 255, 0)');
      grad.addColorStop(0.52, 'rgba(255, 162, 54, 0.72)');
      grad.addColorStop(1, 'rgba(255, 252, 224, 0.98)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(mx, my);
      ctx.stroke();
      // Halo externo quente ao redor do meteoro
      ctx.fillStyle = 'rgba(255, 180, 62, 0.45)';
      ctx.fillRect(Math.round(mx - 6), Math.round(my - 6), 12, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 6, 6);
      // Pequenas centelhas ao longo do rastro
      for (let s = 1; s <= 4; s++) {
        const su = Math.max(0, u - s * 0.06);
        const sxP = m.sx + (m.ex - m.sx) * su + Math.sin(animTick * 24 + s * 3) * 4;
        const syP = m.sy + (m.ey - m.sy) * su + Math.cos(animTick * 20 + s * 2) * 4;
        ctx.fillStyle = s % 2 === 0 ? '#FFE888' : '#FF8A34';
        ctx.fillRect(Math.round(sxP), Math.round(syP), 2, 2);
      }
      ctx.restore();
    }

    // 2b. Onda de choque expansiva + clarão suave no impacto do meteoro
    if (worldEventsState.meteorShockwave) {
      const sw = worldEventsState.meteorShockwave;
      const u = Math.min(1, sw.t / sw.dur);
      const ease = 1 - Math.pow(1 - u, 2.2);
      const sx = Math.round(sw.wx - Math.round(camera.x));
      const sy = Math.round(sw.wy - Math.round(camera.y));
      const rOuter = Math.max(8, ease * sw.maxR);
      const rInner = Math.max(4, ease * sw.maxR * 0.68);
      const alpha = Math.max(0, 1 - u);
      ctx.save();
      if (u < 0.22) {
        const flashA = (1 - u / 0.22) * 0.26;
        ctx.fillStyle = `rgba(255, 224, 148, ${flashA.toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      ctx.strokeStyle = `rgba(255, 178, 72, ${(alpha * 0.85).toFixed(2)})`;
      ctx.lineWidth = Math.max(1.5, 4 * alpha);
      ctx.beginPath();
      ctx.ellipse(sx, sy, rOuter, rOuter * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 246, 198, ${(alpha * 0.72).toFixed(2)})`;
      ctx.lineWidth = Math.max(1, 2.2 * alpha);
      ctx.beginPath();
      ctx.ellipse(sx, sy, rInner, rInner * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2c. Riscos luminosos da Chuva de Meteoros no céu noturno
    if (worldEventsState.meteorShower) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < worldEventsState.meteorShowerPool.length; i++) {
        const s = worldEventsState.meteorShowerPool[i];
        if (!s.active) continue;
        const u = Math.min(1, s.t / s.dur);
        const a = Math.sin(u * Math.PI);
        const tx = s.sx - s.len * 0.72;
        const ty = s.sy - s.len * 0.78;
        const grad = ctx.createLinearGradient(tx, ty, s.sx, s.sy);
        if (s.hue === 0) {
          grad.addColorStop(0, 'rgba(255, 224, 130, 0)');
          grad.addColorStop(0.65, `rgba(255, 206, 108, ${(a * 0.65).toFixed(2)})`);
          grad.addColorStop(1, `rgba(255, 252, 232, ${(a * 0.96).toFixed(2)})`);
        } else if (s.hue === 1) {
          grad.addColorStop(0, 'rgba(130, 224, 255, 0)');
          grad.addColorStop(0.65, `rgba(164, 232, 255, ${(a * 0.60).toFixed(2)})`);
          grad.addColorStop(1, `rgba(255, 255, 255, ${(a * 0.95).toFixed(2)})`);
        } else {
          grad.addColorStop(0, 'rgba(255, 168, 86, 0)');
          grad.addColorStop(0.65, `rgba(255, 186, 98, ${(a * 0.62).toFixed(2)})`);
          grad.addColorStop(1, `rgba(255, 248, 212, ${(a * 0.95).toFixed(2)})`);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.round(tx), Math.round(ty));
        ctx.lineTo(Math.round(s.sx), Math.round(s.sy));
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 255, 240, ${(a * 0.92).toFixed(2)})`;
        ctx.fillRect(Math.round(s.sx) - 1, Math.round(s.sy) - 1, 3, 3);
      }
      ctx.restore();
    }
  }

  function tryStartMove(dir) {
    if (mode !== 'EXPLORE' || moveState.moving) return;
    if (moveState.heldDirs.length > 0 && moveState.heldDirs[0] !== dir) {
      dir = moveState.heldDirs[0];
    }
    state.player.dir = dir;
    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offsets[dir];
    let nx = state.player.x + dx;
    let ny = state.player.y + dy;

    if (CAMP_NPCS.some((n) => n.x === nx && n.y === ny)) return;
    if (isVillageNpcOccupying(nx, ny)) return;
    const nextCell = getWorldTileData(nx, ny);
    if (nextCell && nextCell.amberKey) {
      // Encostar no cristal de âmbar aplica 1 golpe ritmado (com cooldown de 0.34s para nunca quebrar instantaneamente ao segurar a seta)
      if (mineBumpCooldown <= 0) {
        mineBumpCooldown = 0.34;
        mineAmberAt(nx, ny);
      }
      return;
    }
    if (isTileSolidWorld(nx, ny)) return;

    // Colisão física com dinossauros selvagens: nunca atravessa o corpo de um dino!
    // (Fora do modo furtivo e sem cooldown, encostar intencionalmente inicia a batalha; caso contrário bloqueia a passagem.)
    const blockerWild = getActiveWildDinos().find((d) => {
      const sk = SPECIES_MAP[d.speciesId].speciesKey;
      if (FLYING.has(sk)) return false;
      const hitR = Math.max(0.62, d.footRadius + 0.36);
      return Math.hypot(d.x - (nx + 0.5), d.y - (ny + 0.5)) < hitR;
    });
    if (blockerWild) {
      if (!explorerState.isStealth() && encounterCooldown <= 0 && !isAnyDialogOpen()) {
        startWildDinoEncounter(blockerWild);
      }
      return;
    }

    moveState.moving = true;
    moveState.fromX = state.player.x;
    moveState.fromY = state.player.y;
    moveState.toX = nx;
    moveState.toY = ny;
    moveState.progress = 0;
    moveState.stepCount += 1;
    spawnStepParticles(moveState.fromX, moveState.fromY, getWorldTileData(moveState.fromX, moveState.fromY), explorerState.isSprinting());
    companion.begin(moveState.fromX, moveState.fromY);
  }

  let lastBiomeId = 'camp';
  const stepFx = [];

  function spawnStepParticles(tx, ty, cell, sprinting = false) {
    if (!cell) return;
    const footX = tx * TILE_SIZE + 16;
    const footY = ty * TILE_SIZE + 28;
    const backVec = {
      up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0]
    }[state.player.dir] || [0, 1];

    // Ondulações e respingos na água rasa (leves ao caminhar, maiores ao correr)
    if (isShallowWaterCell(cell)) {
      const dropCount = sprinting ? 6 : 3;
      for (let i = 0; i < dropCount; i++) {
        stepFx.push({
          kind: 'splash',
          x: footX + (Math.random() - 0.5) * (sprinting ? 12 : 9),
          y: footY + (Math.random() - 0.5) * 4,
          vx: backVec[0] * ((sprinting ? 16 : 8) + Math.random() * (sprinting ? 18 : 10)) + (Math.random() - 0.5) * (sprinting ? 34 : 20),
          vy: (sprinting ? -26 : -15) - Math.random() * (sprinting ? 24 : 12),
          t: 0,
          dur: (sprinting ? 0.34 : 0.28) + Math.random() * 0.12,
          col: i % 2 === 0 ? '#E8FCFF' : '#8BE3FA'
        });
      }
      if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);
      return;
    }

    if (cell.water) return;
    const hasFoliage = Boolean(cell.prop && (cell.prop.kind === 'grass_tuft' || cell.prop.kind === 'fern_ground' || cell.prop.kind === 'flower_bush' || cell.prop.kind === 'reeds' || cell.prop.kind === 'berry_bush' || cell.prop.kind === 'succulent'));
    const isDusty = cell.ground === 2 || cell.ground === 29 || cell.ground === 11 || cell.ground === 13;

    // Nuvens pixeladas de poeira saindo atrás das botas durante corrida (terra, grama ou areia)
    if (sprinting) {
      const puffCol = cell.ground === 29 ? '#F0DFB0'
        : cell.ground === 13 ? '#88808C'
        : cell.ground === 11 ? '#D6A478'
        : cell.ground === 2 ? '#DFC290'
        : '#D4CCA2';
      const puffHi = cell.ground === 13 ? '#B4ACB8' : '#F8F0D4';
      for (let i = 0; i < 4; i++) {
        stepFx.push({
          kind: 'puff',
          x: footX + backVec[0] * (5 + i * 2) + (Math.random() - 0.5) * 8,
          y: footY + backVec[1] * 3 + (Math.random() - 0.5) * 4,
          vx: backVec[0] * (14 + Math.random() * 16) + (Math.random() - 0.5) * 12,
          vy: -6 - Math.random() * 10 + backVec[1] * 6,
          t: 0,
          dur: 0.42 + Math.random() * 0.18,
          col: i % 2 === 0 ? puffCol : puffHi,
          size: 3 + (i % 2)
        });
      }
    }

    if (hasFoliage) {
      for (let i = 0; i < (sprinting ? 5 : 4); i++) {
        stepFx.push({
          kind: 'leaf',
          x: footX + (Math.random() - 0.5) * 14,
          y: footY - 4 + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * (sprinting ? 44 : 32),
          vy: -(sprinting ? 24 : 18) - Math.random() * 20,
          t: 0,
          dur: 0.42 + Math.random() * 0.16,
          col: i % 2 === 0 ? '#7ED466' : '#4C9E48'
        });
      }
    } else if (isDusty && !sprinting) {
      const dustCol = cell.ground === 29 ? '#E8D5A0' : cell.ground === 13 ? '#6E6670' : '#D4B483';
      for (let i = 0; i < 3; i++) {
        stepFx.push({
          kind: 'dust',
          x: footX + (Math.random() - 0.5) * 10,
          y: footY + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 18,
          vy: -8 - Math.random() * 10,
          t: 0,
          dur: 0.34 + Math.random() * 0.14,
          col: dustCol
        });
      }
    }
    if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);
  }

  function finishStep() {
    state.player.x = moveState.toX;
    state.player.y = moveState.toY;
    moveState.moving = false;
    state.steps += 1;
    companion.end();

    const cell = getWorldTileData(state.player.x, state.player.y);
    if (cell) {
      const hasFoliage = Boolean(cell.prop && (cell.prop.kind === 'grass_tuft' || cell.prop.kind === 'fern_ground' || cell.prop.kind === 'flower_bush' || cell.prop.kind === 'reeds' || cell.prop.kind === 'berry_bush' || cell.prop.kind === 'succulent'));
      if (hasFoliage || isShallowWaterCell(cell)) {
        spawnStepParticles(state.player.x, state.player.y, cell, explorerState.isSprinting());
      }
      // Passos por terreno com variação sutil de pitch (água rasa, neve, areia, pedra/ruína ou grama)
      let surface = 'grass';
      if (isShallowWaterCell(cell)) {
        surface = 'water';
      } else if (cell.ground === 23 || cell.biome === 'snow') {
        surface = 'snow';
      } else if (cell.ground === 13 || cell.biome === 'volcano' || cell.villageId === 'ferreiro_cinza') {
        surface = 'stone';
      } else if (cell.ground === 29 || cell.ground === 10 || cell.ground === 11 || cell.ground === 9 || cell.biome === 'canyon') {
        surface = 'sand';
      }
      Sound.stepTerrain(surface, explorerState.isSprinting());
      if (cell.biome !== lastBiomeId) {
        lastBiomeId = cell.biome;
        const bDef = BIOME_DEFS[cell.biome];
        if (bDef) showToast(`Bioma: ${bDef.name}`);
      }
    }

    // Acampamento Base: fogueira abre descanso/ciclo também; exploração dá crescimento ao companheiro a cada 45 passos
    if (state.steps % 45 === 0) {
      grantCompanionExploreGrowth(1, 'exploração');
    }
    updateTopHud();
    renderMinimap(true);
    if (state.steps % 30 === 0) saveGame(true);
  }

  function triggerBattle(config) {
    hideToast();
    mode = 'TRANSITION';
    transitionState.timer = 0;
    transitionState.pendingBattle = config;
    Sound.encounter();
  }

  /* ---- Sistema de Batalha por Turnos ---- */

  function firstAlivePartyIndex() {
    return state.party.findIndex((d) => d.hp > 0);
  }

  function beginBattle(config) {
    hideToast();
    if (firstAlivePartyIndex() < 0) healFullParty();
    const activeIdx = Math.max(0, firstAlivePartyIndex());
    const enemy = config.enemyTeam[0];
    markSeen(enemy.speciesId);

    const biomeDef = getBiomeDefAt(state.player.x, state.player.y);

    battle = {
      kind: config.kind || 'wild',
      worldDinoId: config.worldDinoId || null,
      theme: config.theme || biomeDef.battleTheme,
      playerIndex: activeIdx,
      enemyTeam: config.enemyTeam,
      enemyIndex: 0,
      phase: 'MESSAGE',
      submenu: 'root',
      focusIndex: 0,
      forcedSwitch: false,
      queue: [],
      message: '',
      shakeTimer: 0,
      flashTarget: null,
      flashTimer: 0,
      lungeTarget: null,
      lungeTimer: 0,
      sparkleTimer: enemy.variant ? 1.8 : 0,
      fx: [],
      introT: 0,
      pendingImpact: null,
      faintE: 0,
      faintP: 0,
      faintKeyE: 0,
      faintKeyP: activeIdx,
      captureAnim: null,
      evolveAnim: null
    };

    mode = 'BATTLE';
    document.getElementById('battle-ui').classList.remove('hidden');

    if (enemy.variant) Sound.rareEncounter('variant');

    const enemyTitle = formatDinoDisplayName(enemy);
    const intro = enemy.variant
      ? `✦ RARO! Um ${enemyTitle} (${VARIANT_META[enemy.variant].label}) surgiu no território!`
      : `Um ${enemyTitle} selvagem apareceu na sua frente!`;

    enqueueBattleSteps([
      { text: intro },
      { action: () => openBattleMenu('root') }
    ]);
    runNextBattleStep();
  }

  function getActivePlayerDino() { return state.party[battle.playerIndex]; }
  function getActiveEnemyDino() { return battle.enemyTeam[battle.enemyIndex]; }
  function enqueueBattleSteps(steps) { battle.queue.push(...steps); }

  function runNextBattleStep() {
    if (!battle) return;
    if (battle.queue.length === 0) {
      if (battle.phase !== 'MENU') openBattleMenu('root');
      return;
    }
    const step = battle.queue.shift();
    if (step.action) {
      step.action();
      if (step.autoNext && battle) runNextBattleStep();
      return;
    }
    battle.phase = 'MESSAGE';
    battle.message = step.text;
    renderBattleUi();
  }

  function openBattleMenu(sub = 'root', forced = false) {
    if (!battle) return;
    battle.phase = 'MENU';
    battle.submenu = sub;
    battle.forcedSwitch = forced;
    battle.focusIndex = 0;
    const active = getActivePlayerDino();
    const displayName = formatDinoDisplayName(active);
    if (sub === 'root') battle.message = `O que ${displayName} fará?`;
    else if (sub === 'moves') battle.message = 'Escolha um golpe:';
    else if (sub === 'bag') battle.message = 'Escolha um item da mochila:';
    else if (sub === 'party') battle.message = forced ? 'Escolha o próximo dinossauro:' : 'Trocar dinossauro ativo:';
    renderBattleUi();
  }

  function calcDamage(attacker, defender, moveId) {
    const move = MOVES[moveId];
    const atkSp = SPECIES_MAP[attacker.speciesId];
    const defSp = SPECIES_MAP[defender.speciesId];
    const mult = getTypeMultiplier(move.type, defSp.type);
    const stab = atkSp.type === move.type ? 1.15 : 1.0;
    const base = (move.power * 0.42) * (attacker.atk / Math.max(12, defender.def)) + 4;
    const variance = 0.90 + Math.random() * 0.20;
    return { dmg: Math.max(1, Math.round(base * mult * stab * variance)), mult };
  }

  function executePlayerMove(moveIdx) {
    const pDino = getActivePlayerDino();
    const eDino = getActiveEnemyDino();
    const moveSlot = pDino.moves[moveIdx];
    if (!moveSlot || moveSlot.pp <= 0) {
      showToast('Sem PP neste golpe!', { allowInBattle: true });
      return;
    }

    const enemyMoves = eDino.moves.filter((m) => m.pp > 0);
    const eMoveSlot = enemyMoves.length ? enemyMoves[Math.floor(Math.random() * enemyMoves.length)] : eDino.moves[0];
    const playerFirst = pDino.spd >= eDino.spd;
    const steps = [];

    const addAttack = (isPlayer, attacker, defender, slot) => {
      steps.push({
        action: () => {
          if (attacker.hp <= 0 || defender.hp <= 0) {
            runNextBattleStep();
            return;
          }
          slot.pp = Math.max(0, slot.pp - 1);
          const move = MOVES[slot.id];
          const atkName = formatDinoDisplayName(attacker);
          const { dmg, mult } = calcDamage(attacker, defender, slot.id);
          defender.hp = Math.max(0, defender.hp - dmg);

          battle.lungeTarget = isPlayer ? 'player' : 'enemy';
          battle.lungeTimer = 0.22;
          spawnMoveFx(isPlayer ? 'player' : 'enemy', move.type);
          queueImpact(isPlayer ? 'enemy' : 'player', mult > 1 ? 0.26 : 0);
          Sound.hit(mult > 1);

          let effText = '';
          if (mult > 1) effText = ' Super efetivo!';
          else if (mult < 1) effText = ' Pouco efetivo...';

          const subSteps = [{ text: `${atkName} usou ${move.name}! (-${dmg} HP)${effText}` }];
          if (defender.hp <= 0) {
            subSteps.push({ action: () => (isPlayer ? handleEnemyFaint() : handlePlayerFaint()) });
          }
          battle.queue.unshift(...subSteps);
          runNextBattleStep();
        }
      });
    };

    if (playerFirst) {
      addAttack(true, pDino, eDino, moveSlot);
      addAttack(false, eDino, pDino, eMoveSlot);
    } else {
      addAttack(false, eDino, pDino, eMoveSlot);
      addAttack(true, pDino, eDino, moveSlot);
    }
    steps.push({ action: () => openBattleMenu('root') });

    battle.queue = steps;
    runNextBattleStep();
  }

  function handleEnemyFaint() {
    const enemy = getActiveEnemyDino();
    const enemySp = SPECIES_MAP[enemy.speciesId];
    const enemyBio = STAGE_BIO_MULT[enemySp.stage] || STAGE_BIO_MULT.filhote;
    const pDino = getActivePlayerDino();
    const creditGain = enemyBio.rewardCr;
    const foundFrag = Math.random() < (enemySp.stage === 'alfa' ? 0.35 : enemySp.stage === 'adulto' ? 0.24 : 0.15);

    const steps = [{ text: `${formatDinoDisplayName(enemy)} recuou para o território!` }];

    steps.push({
      action: () => {
        const gainMsgs = [];
        const curSp = SPECIES_MAP[pDino.speciesId];
        let shouldGrow = false;

        if (curSp.evolveTo && getGrowthDurationSeconds(pDino.speciesId) > 0) {
          const needed = getGrowthDurationSeconds(pDino.speciesId);
          pDino.growthSec = getDinoGrowthSecSafe(pDino) + 30;
          if (curSp.growthThreshold) {
            pDino.growth = Math.min(curSp.growthThreshold, (pDino.growthSec / needed) * curSp.growthThreshold);
          }
          if (pDino.growthSec >= needed) {
            shouldGrow = true;
          } else {
            gainMsgs.push(`${formatDinoDisplayName(pDino)} se fortaleceu com o encontro (+30s de crescimento)!`);
          }
        }

        if (creditGain > 0) {
          state.credits += creditGain;
          gainMsgs.push(`Você coletou ${creditGain} CR em amostras de campo.`);
        }
        if (foundFrag) {
          state.fragments += 1;
          gainMsgs.push('✦ Você encontrou 1 Fragmento de Âmbar no terreno!');
        }
        updateTopHud();

        const nextSteps = gainMsgs.map((t) => ({ text: t }));
        if (shouldGrow) {
          const oldId = pDino.speciesId;
          const newId = curSp.evolveTo;
          nextSteps.push({ action: () => triggerEvolutionInBattle(pDino, oldId, newId) });
        }

        nextSteps.push({
          action: () => {
            if (battle.enemyIndex + 1 < battle.enemyTeam.length) {
              battle.enemyIndex += 1;
              const nextE = getActiveEnemyDino();
              markSeen(nextE.speciesId);
              battle.queue.unshift(
                { text: `${formatDinoDisplayName(nextE)} entrou na arena!` },
                { action: () => openBattleMenu('root') }
              );
              runNextBattleStep();
            } else {
              concludeBattleVictory();
            }
          }
        });

        battle.queue = nextSteps;
        runNextBattleStep();
      }
    });

    battle.queue = steps;
    runNextBattleStep();
  }

  function triggerEvolutionInBattle(dino, oldId, newId) {
    const oldSp = SPECIES_MAP[oldId];
    const newSp = SPECIES_MAP[newId];
    Sound.evolve();
    battle.phase = 'EVOLVE';
    battle.evolveAnim = { t: 0, duration: 1.8, oldId, newId, dino };
    battle.message = `Olhe! ${oldSp.speciesName} [${oldSp.stageLabel}] está crescendo naturalmente...`;
    renderBattleUi();

    setTimeout(() => {
      if (!battle) return;
      dino.speciesId = newId;
      dino.growth = 0;
      dino.growthSec = 0;
      dino.moves = buildMovesFor(newId);
      recalcDino(dino, true);
      markCaught(newId, dino.variant);
      battle.evolveAnim = null;
      battle.queue.unshift({ text: `Crescimento biológico completo! Tornou-se ${formatDinoDisplayName(dino)}!` });
      runNextBattleStep();
    }, 1800);
  }

  function concludeBattleVictory() {
    Sound.victory();
    if (battle.worldDinoId) removeWildDinoById(battle.worldDinoId);
    updateTopHud();

    battle.queue = [
      { text: 'Encontro concluído! A pesquisa ecológica foi registrada.' },
      { action: () => endBattle(true) }
    ];
    runNextBattleStep();
  }

  function handlePlayerFaint() {
    const fallen = getActivePlayerDino();
    const nextIdx = firstAlivePartyIndex();
    if (nextIdx >= 0) {
      battle.queue = [
        { text: `${formatDinoDisplayName(fallen)} ficou sem forças!` },
        { action: () => openBattleMenu('party', true) }
      ];
      runNextBattleStep();
    } else {
      battle.queue = [
        { text: `${formatDinoDisplayName(fallen)} desmaiou! Toda a sua equipe foi derrotada.` },
        { text: 'Você retornou em segurança ao Centro de Cura do Acampamento Base (0, 0).' },
        {
          action: () => {
            state.player.x = 0;
            state.player.y = 2;
            state.player.dir = 'down';
            companion.reset('world', 0, 2);
            camera.snap = true;
            healFullParty();
            updateTopHud();
            endBattle(false);
          }
        }
      ];
      runNextBattleStep();
    }
  }

  function useBagItemInBattle(itemId) {
    const item = ITEMS[itemId];
    if (!item || (state.bag[itemId] || 0) <= 0) return;

    if (item.kind === 'heal') {
      const dino = getActivePlayerDino();
      if (dino.hp >= dino.maxHp) {
        showToast('HP já está cheio!', { allowInBattle: true });
        return;
      }
      state.bag[itemId] -= 1;
      const before = dino.hp;
      dino.hp = Math.min(dino.maxHp, dino.hp + item.power);
      Sound.heal();
      battle.queue = [
        { text: `Você usou ${item.short}! ${formatDinoDisplayName(dino)} recuperou ${dino.hp - before} HP.` },
        { action: () => enemyCounterTurn() }
      ];
      runNextBattleStep();
      return;
    }

    if (item.kind === 'capture') {
      if (battle.kind === 'trainer') {
        battle.queue = [
          { text: 'Você não pode capturar este dinossauro durante um duelo oficial!' },
          { action: () => openBattleMenu('root') }
        ];
        runNextBattleStep();
        return;
      }
      state.bag[itemId] -= 1;
      const enemy = getActiveEnemyDino();
      const sp = SPECIES_MAP[enemy.speciesId];
      const hpFactor = (3 * enemy.maxHp - 2 * enemy.hp) / (3 * enemy.maxHp);
      const chance = Math.min(0.96, Math.max(0.16, sp.catchRate * item.power * (0.46 + hpFactor * 0.95)));
      const success = Math.random() < chance;

      Sound.throwSphere();
      battle.phase = 'ANIMATING';
      battle.captureAnim = { t: 0, success, itemId };
      battle.message = `Você lançou ${item.short} em ${formatDinoDisplayName(enemy)}!`;
      renderBattleUi();

      setTimeout(() => {
        if (!battle) return;
        battle.captureAnim = null;
        if (success) {
          Sound.capture();
          if (battle.worldDinoId) removeWildDinoById(battle.worldDinoId);
          markCaught(enemy.speciesId, enemy.variant);
          let destMsg;
          if (state.party.length < 6) {
            state.party.push(enemy);
            destMsg = `${formatDinoDisplayName(enemy)} entrou para sua equipe ativa!`;
          } else {
            state.storage.push(enemy);
            destMsg = `Equipe cheia! ${formatDinoDisplayName(enemy)} foi enviado ao Cercado do Acampamento.`;
          }
          battle.queue = [
            { text: `Captura bem-sucedida! ${formatDinoDisplayName(enemy)} foi registrado na DinoDex.` },
            { text: destMsg },
            { action: () => endBattle(true) }
          ];
          runNextBattleStep();
        } else {
          Sound.back();
          battle.queue = [
            { text: `Ah! ${formatDinoDisplayName(enemy)} se libertou do ${item.short}!` },
            { action: () => enemyCounterTurn() }
          ];
          runNextBattleStep();
        }
      }, 1450);
    }
  }

  function enemyCounterTurn() {
    const enemy = getActiveEnemyDino();
    const pDino = getActivePlayerDino();
    if (!enemy || enemy.hp <= 0 || pDino.hp <= 0) {
      openBattleMenu('root');
      return;
    }
    const slot = enemy.moves[Math.floor(Math.random() * enemy.moves.length)];
    const move = MOVES[slot.id];
    const { dmg, mult } = calcDamage(enemy, pDino, slot.id);
    pDino.hp = Math.max(0, pDino.hp - dmg);
    battle.lungeTarget = 'enemy';
    battle.lungeTimer = 0.22;
    spawnMoveFx('enemy', move.type);
    queueImpact('player', mult > 1 ? 0.25 : 0);
    Sound.hit(mult > 1);

    let effText = '';
    if (mult > 1) effText = ' Super efetivo!';
    else if (mult < 1) effText = ' Pouco efetivo...';

    const steps = [{ text: `${formatDinoDisplayName(enemy)} atacou com ${move.name}! (-${dmg} HP)${effText}` }];
    if (pDino.hp <= 0) steps.push({ action: () => handlePlayerFaint() });
    else steps.push({ action: () => openBattleMenu('root') });

    battle.queue = steps;
    runNextBattleStep();
  }

  function switchBattleDino(index) {
    if (index === battle.playerIndex) return;
    const target = state.party[index];
    if (!target || target.hp <= 0) return;

    const wasForced = battle.forcedSwitch;
    battle.playerIndex = index;
    battle.forcedSwitch = false;
    Sound.ui();

    const steps = [{ text: `Vai, ${formatDinoDisplayName(target)}!` }];
    if (!wasForced) steps.push({ action: () => enemyCounterTurn() });
    else steps.push({ action: () => openBattleMenu('root') });
    battle.queue = steps;
    runNextBattleStep();
  }

  function resetWildDinoAfterFlee(worldDinoId) {
    const pCenterX = state.player.x + 0.5;
    const pCenterY = state.player.y + 0.5;
    if (companion.reaction && companion.reaction.kind === 'predator') {
      companion.reaction = null;
    }
    for (const d of getActiveWildDinos()) {
      const distP = Math.hypot(d.x - pCenterX, d.y - pCenterY);
      const isTarget = Boolean(worldDinoId && d.id === worldDinoId);
      const wasHostileNear = distP < 6.5 && (d.aiState === 'chase' || d.aiState === 'roar' || d.aiState === 'protect' || (d.alertTimer || 0) > 0);
      if (!isTarget && !wasHostileNear) continue;
      d.alertTimer = 0;
      d.suspicion = 0;
      d.protectTimer = 0;
      d.roarTimer = 0;
      d._stallTimer = 0;
      d.aggroCooldown = 4.2; // 4.2s sem voltar a perseguir o Explorador
      const awayAng = pickFreePatrolDirection(d, { x: pCenterX, y: pCenterY }) ?? Math.atan2(d.y - pCenterY, d.x - pCenterX);
      const spd = d.scale > 1.7 ? 1.15 : 1.45;
      d.aiState = 'walk';
      d.aiTimer = 2.8 + Math.random() * 1.4;
      d.vx = Math.cos(awayAng) * spd;
      d.vy = Math.sin(awayAng) * spd;
      updateDinoFacing(d, { vx: d.vx, force: true });
    }
  }

  function tryRunFromBattle() {
    Sound.back();
    const fledDinoId = battle && battle.worldDinoId ? battle.worldDinoId : null;
    encounterCooldown = 3.5;
    battle.queue = [
      { text: 'Você escapou em segurança para a trilha!' },
      { action: () => endBattle(true, { fledWorldDinoId: fledDinoId }) }
    ];
    runNextBattleStep();
  }

  function endBattle(shouldSave, opts = {}) {
    battle = null;
    mode = 'EXPLORE';
    encounterCooldown = Math.max(encounterCooldown, 1.4);
    if (opts && opts.fledWorldDinoId) {
      resetWildDinoAfterFlee(opts.fledWorldDinoId);
    }
    document.getElementById('battle-ui').classList.add('hidden');
    if (shouldSave) saveGame(false);
    updateTopHud();
  }

  /* ========================================================================
     8. RENDERIZAÇÃO 16-BIT COM CÂMERA CENTRADA NO JOGADOR (100% VIEWPORT)
     ======================================================================== */

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  let viewW = CANVAS_W;
  let viewH = CANVAS_H;
  let lastViewportScale = 1;

  const camera = {
    x: 0,
    y: 0,
    snap: true,
    shakeAmp: 0,
    shakeT: 0,
    shakeDur: 0
  };
  let giantStepAudioCooldown = 0;

  function triggerScreenShake(amp = 2.0, dur = 0.22) {
    const a = Math.max(0.4, Math.min(10, amp));
    if (a >= camera.shakeAmp || camera.shakeT <= 0.02) {
      camera.shakeAmp = a;
      camera.shakeDur = Math.max(0.08, dur);
      camera.shakeT = camera.shakeDur;
    }
  }

  function measureNearFire(px, py) {
    let best = 0;
    // Fogueira central do Acampamento Base (0, 2)
    const dCamp = Math.hypot(px - 0, py - 2);
    if (dCamp < 8.5) best = Math.max(best, 1 - dCamp / 8.5);
    // Fogueira portátil acesa
    if (state.activeCampfire && state.activeCampfire.lit !== false) {
      const dPort = Math.hypot(px - state.activeCampfire.x, py - state.activeCampfire.y);
      if (dPort < 7.5) best = Math.max(best, 1 - dPort / 7.5);
    }
    // Fogueiras, braseiros e forjas das 4 Vilas
    const villages = getWorldVillages(getWorldSeed());
    for (const vlg of villages) {
      if (Math.hypot(px - vlg.x, py - vlg.y) > 16) continue;
      for (const st of vlg.def.structures) {
        if (!st.light) continue;
        const dSt = Math.hypot(px - (vlg.x + st.dx), py - (vlg.y + st.dy));
        if (dSt < 7.5) best = Math.max(best, 1 - dSt / 7.5);
      }
    }
    return Math.max(0, Math.min(1, best));
  }

  let vignetteCanvas = null;
  const battleBgCache = {};
  let particleTheme = '';
  let resizeDebounceTimer = null;
  let lastObservedWrapW = 0;
  let lastObservedWrapH = 0;
  let gameLoopRafId = null;
  let gameLoopRunning = false;
  let gameInitialized = false;

  function scheduleViewportResize(delayMs = 100) {
    if (resizeDebounceTimer !== null) clearTimeout(resizeDebounceTimer);
    resizeDebounceTimer = setTimeout(() => {
      resizeDebounceTimer = null;
      resizeViewportCanvas();
    }, delayMs);
  }

  function startGameLoop() {
    if (gameLoopRunning) return;
    gameLoopRunning = true;
    gameLoopRafId = requestAnimationFrame(gameLoop);
  }

  function resizeViewportCanvas() {
    const wrap = canvas.parentElement;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width < 32 || rect.height < 32) return;
    lastObservedWrapW = Math.round(rect.width);
    lastObservedWrapH = Math.round(rect.height);

    // Mantém resolução lógica dentro dos 3x3 chunks ativos (1024x1024 px garantidos)
    // priorizando escala inteira exata nítida para pixel art sem distorção fracionária
    const MIN_W = 352;
    const MAX_W = 960;
    const MIN_H = 320;
    const MAX_H = 608;
    const TARGET_H = 440;

    const minIntScale = Math.max(1, Math.ceil(Math.max(rect.width / MAX_W, rect.height / MAX_H)));
    const maxIntScale = Math.floor(Math.min(rect.width / MIN_W, rect.height / MIN_H));

    let w;
    let h;
    let targetStyleW;
    let targetStyleH;
    if (minIntScale <= maxIntScale) {
      let bestScale = minIntScale;
      let bestDiff = Infinity;
      for (let s = minIntScale; s <= maxIntScale; s++) {
        const diff = Math.abs(rect.height / s - TARGET_H);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestScale = s;
        }
      }
      w = Math.min(MAX_W, Math.max(MIN_W, Math.ceil(rect.width / bestScale)));
      h = Math.min(MAX_H, Math.max(MIN_H, Math.ceil(rect.height / bestScale)));
      lastViewportScale = bestScale;
      targetStyleW = `${w * bestScale}px`;
      targetStyleH = `${h * bestScale}px`;
    } else {
      const aspect = rect.width / rect.height;
      if (aspect >= 1) {
        h = 448;
        w = Math.round(h * aspect);
        if (w > MAX_W) {
          w = MAX_W;
          h = Math.round(w / aspect);
        }
      } else {
        w = 416;
        h = Math.round(w / aspect);
        if (h > MAX_H) {
          h = MAX_H;
          w = Math.round(h * aspect);
        }
      }
      w = Math.max(MIN_W, Math.min(MAX_W, w));
      h = Math.max(MIN_H, Math.min(MAX_H, h));
      lastViewportScale = rect.width / w;
      targetStyleW = '100%';
      targetStyleH = '100%';
    }

    w = Math.max(1, Math.min(Math.round(w), 3840));
    h = Math.max(1, Math.min(Math.round(h), 3840));

    if (canvas.style.width !== targetStyleW) canvas.style.width = targetStyleW;
    if (canvas.style.height !== targetStyleH) canvas.style.height = targetStyleH;

    let sizeChanged = false;
    if (w !== viewW || h !== viewH || canvas.width !== w || canvas.height !== h) {
      viewW = w;
      viewH = h;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      vignetteCanvas = null;
      invalidateWeatherViewportCache();
      Object.keys(battleBgCache).forEach((k) => delete battleBgCache[k]);
      particleTheme = '';
      camera.snap = true;
      sizeChanged = true;
    }
    ctx.imageSmoothingEnabled = false;
    syncMinimapCanvasSize();
    if (sizeChanged && gameInitialized) {
      renderGame(0);
    }
  }

  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function isFullscreenActive() {
    return Boolean(getFullscreenElement());
  }

  function syncFullscreenUi() {
    const active = isFullscreenActive();
    document.documentElement.classList.toggle('is-fullscreen', active);
    const fsBtn = document.getElementById('btn-fullscreen');
    const fsLabel = document.getElementById('btn-fullscreen-label');
    if (fsBtn) {
      fsBtn.setAttribute('aria-pressed', String(active));
      fsBtn.title = active
        ? 'Sair da Tela Cheia (Esc, F11 ou Alt+Enter)'
        : 'Alternar Tela Cheia (F11 ou Alt+Enter)';
      const enterIcon = fsBtn.querySelector('.fs-icon-enter');
      const exitIcon = fsBtn.querySelector('.fs-icon-exit');
      if (enterIcon) enterIcon.classList.toggle('hidden', active);
      if (exitIcon) exitIcon.classList.toggle('hidden', !active);
    }
    if (fsLabel) {
      fsLabel.textContent = active ? 'Sair Tela Cheia' : 'Tela Cheia';
    }
    scheduleViewportResize(100);
  }

  async function toggleFullscreen() {
    const root = document.documentElement;
    try {
      if (!isFullscreenActive()) {
        const req = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!req) {
          showToast('Tela Cheia não suportada neste navegador.');
          return;
        }
        await req.call(root);
      } else {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) await exit.call(document);
      }
    } catch {
      // Fallback silencioso caso o navegador bloqueie ou cancele a transição
    } finally {
      syncFullscreenUi();
    }
  }

  /* ---- Helpers de pixel art (sem antialiasing) ---- */
  function pixelCircle(c, cx, cy, r, color) {
    c.fillStyle = color;
    const ir = Math.max(1, Math.round(r));
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    for (let dy = -ir; dy <= ir; dy++) {
      const w = Math.floor(Math.sqrt(ir * ir - dy * dy + 0.5));
      c.fillRect(icx - w, icy + dy, w * 2 + 1, 1);
    }
  }

  function pixelEllipse(c, cx, cy, rx, ry, color) {
    c.fillStyle = color;
    const irx = Math.max(1, Math.round(rx));
    const iry = Math.max(1, Math.round(ry));
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    for (let dy = -iry; dy <= iry; dy++) {
      const w = Math.floor(irx * Math.sqrt(1 - (dy * dy) / (iry * iry)) + 0.5);
      c.fillRect(icx - w, icy + dy, w * 2, 1);
    }
  }

  function makeRidge(peaks, jag, seed) {
    const sx = viewW / 640;
    const sy = viewH / 480;
    const hts = new Array(viewW);
    for (let x = 0; x < viewW; x++) {
      let h = 0;
      for (const [px, pw, ph] of peaks) {
        const spx = px * sx;
        const spw = Math.max(12, pw * sx);
        const sph = ph * sy;
        h = Math.max(h, sph - (Math.abs(x - spx) * sph) / spw);
      }
      hts[x] = Math.max(0, h + (hash2(x >> 3, seed) - 0.5) * jag);
    }
    return hts;
  }

  function drawSkyline(c, hts, baseY, lit, shade, capH, capLit, capShade) {
    for (let x = 0; x < viewW; x++) {
      const h = hts[x];
      if (h <= 0.5) continue;
      const top = Math.round(baseY - h);
      const slope = hts[Math.min(viewW - 1, x + 3)] - hts[Math.max(0, x - 3)];
      c.fillStyle = slope >= 0 ? lit : shade;
      c.fillRect(x, top, 1, Math.round(h) + 2);
      if (capH && h > capH) {
        c.fillStyle = slope >= 0 ? capLit : capShade;
        c.fillRect(x, top, 1, Math.round(h - capH) + 1);
      }
    }
  }

  /* ---- Decoração do solo e temas base para chunks e arenas de batalha ---- */
  const THEME_BASE_GROUND = {
    valley: 0,
    swamp: 19,
    canyon: 11,
    badlands: 37,
    mystic: 38,
    plateau: 11,
    forest: 24,
    snow: 33,
    volcano: 13,
    sanctuary: 28
  };

  const DECOR_TABLE = {
    valley:    [['flower', 0.12], ['tuft', 0.08], ['bone', 0.015]],
    swamp:     [['mushroom', 0.07], ['root', 0.06], ['tuft', 0.10]],
    canyon:    [['bone', 0.05], ['tuft', 0.05], ['crack', 0.05], ['pebble', 0.02]],
    badlands:  [['bone', 0.06], ['tuft', 0.04], ['crack', 0.05], ['pebble', 0.04]],
    mystic:    [['crystal', 0.08], ['mushroom', 0.08], ['tuft', 0.05]],
    forest:    [['mushroom', 0.07], ['root', 0.09], ['leaves', 0.07], ['flower', 0.03]],
    volcano:   [['ember', 0.02], ['bone', 0.015], ['pebble', 0.02]],
    sanctuary: [['flower', 0.14], ['crystal', 0.05], ['tuft', 0.05]]
  };

  const DECOR_FLOWERS = {
    valley:    ['#F6E27A', '#FFFFFF', '#E88AA8', '#9CC8F2'],
    forest:    ['#8FB8F2', '#D8A8F0', '#F6E27A'],
    mystic:    ['#C888FF', '#7AF0F8', '#E0B8FF'],
    sanctuary: ['#FFE47A', '#7AF0E8', '#FFFFFF']
  };

  const DECOR_TUFT = {
    valley:    ['#2C6733', '#7CC66D'],
    swamp:     ['#1F382E', '#60997A'],
    canyon:    ['#8A6A3C', '#DEC48E'],
    badlands:  ['#7E4424', '#D49A5E'],
    mystic:    ['#26485A', '#9E78E0'],
    forest:    ['#1B4022', '#5BA660'],
    volcano:   ['#2A282D', '#58545D'],
    sanctuary: ['#316641', '#9CE0A6']
  };

  const DECOR_STONE = {
    valley: '#8A8F8C', swamp: '#5E7570', canyon: '#A8825A', badlands: '#A65E38', mystic: '#5E4B80', forest: '#6E7A6A', volcano: '#4A474E', sanctuary: '#B0B7A8'
  };

  function paintDecor(c, kind, px, py, theme, r) {
    const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(px + x, py + y, w, h); };
    if (kind === 'flower') {
      const pal = DECOR_FLOWERS[theme] || DECOR_FLOWERS.valley;
      const col = pal[(r * pal.length) | 0];
      rect(0, 2, 1, 4, '#2F6B35');
      rect(-1, 0, 3, 1, col);
      rect(0, -1, 1, 3, col);
      rect(0, 0, 1, 1, '#F6CE62');
      if (r > 0.5) { rect(-4, 3, 1, 3, '#2F6B35'); rect(-5, 2, 3, 1, col); rect(-4, 1, 1, 3, col); }
    } else if (kind === 'tuft') {
      const [dark, light] = DECOR_TUFT[theme] || DECOR_TUFT.valley;
      rect(-2, 1, 1, 3, dark); rect(0, -1, 1, 5, dark); rect(2, 0, 1, 4, dark);
      rect(0, -1, 1, 1, light); rect(2, 0, 1, 1, light); rect(-2, 1, 1, 1, light);
    } else if (kind === 'pebble') {
      const col = DECOR_STONE[theme] || '#8A8F8C';
      rect(0, 3, 4, 1, 'rgba(0,0,0,0.20)');
      rect(0, 1, 4, 2, mixHex(col, '#1E1A16', 0.24));
      rect(0, 1, 3, 1, col);
      rect(0, 1, 1, 1, mixHex(col, '#ffffff', 0.34));
    } else if (kind === 'bone' || kind === 'bones') {
      rect(-4, 4, 12, 1, 'rgba(0,0,0,0.22)');
      if (r > 0.5) {
        rect(-5, 1, 10, 2, '#EFE6C8'); rect(-6, 0, 2, 4, '#EFE6C8'); rect(4, 0, 2, 4, '#EFE6C8');
        rect(-5, 3, 10, 1, '#BDB190');
      } else {
        rect(-1, -2, 2, 7, '#D9CFAF');
        for (let i = -2; i <= 2; i += 2) {
          if (i === 0) continue;
          rect(i * 2, -1, 1, 5, '#EFE6C8'); rect(i * 2 + (i < 0 ? 0 : -1), 3, 2, 1, '#BDB190');
        }
      }
    } else if (kind === 'root') {
      rect(0, 3, 10, 1, 'rgba(0,0,0,0.2)');
      rect(0, 1, 4, 2, '#4A3320'); rect(4, 2, 3, 2, '#4A3320'); rect(7, 3, 3, 2, '#4A3320'); rect(3, 3, 2, 3, '#4A3320');
      rect(0, 1, 4, 1, '#6E4C2F'); rect(4, 2, 3, 1, '#6E4C2F');
    } else if (kind === 'mushroom' || kind === 'shroom') {
      const cap = r > 0.5 ? '#D94E34' : '#8FB8F2';
      rect(-1, 5, 6, 1, 'rgba(0,0,0,0.22)');
      rect(1, 2, 2, 3, '#E8DDC0');
      rect(-1, 0, 6, 2, cap); rect(0, -1, 4, 1, cap);
      rect(0, 0, 1, 1, '#FFFFFF'); rect(3, 1, 1, 1, '#FFFFFF');
    } else if (kind === 'leaves' || kind === 'leaf') {
      rect(0, 0, 3, 2, '#C97A34'); rect(4, 2, 3, 1, '#E0A448'); rect(-2, 3, 3, 2, '#8C5A2A'); rect(6, -1, 2, 2, '#B86A2A');
    } else if (kind === 'crack') {
      if (theme === 'volcano') {
        rect(0, 1, 3, 1, '#E8561E'); rect(3, 2, 3, 1, '#E8561E'); rect(5, 3, 3, 1, '#E8561E');
        rect(0, 0, 3, 1, '#1A1214'); rect(3, 1, 3, 1, '#1A1214'); rect(5, 2, 3, 1, '#1A1214');
      } else {
        rect(0, 0, 3, 1, '#7A5232'); rect(3, 1, 3, 1, '#7A5232'); rect(5, 2, 3, 1, '#7A5232');
        rect(0, 1, 3, 1, 'rgba(255,225,170,0.25)');
      }
    } else if (kind === 'ember') {
      rect(0, 0, 2, 2, '#C8501E'); rect(0, 0, 1, 1, '#F0903A');
    } else if (kind === 'crystal') {
      rect(-1, 5, 7, 1, 'rgba(0,0,0,0.25)');
      rect(0, 0, 2, 5, '#5CD8CC'); rect(2, 2, 2, 3, '#E8C050'); rect(0, 0, 1, 2, '#FFFFFF');
    }
  }

  /* ---- Atmosfera: vinheta, tonalidade e partículas por bioma ---- */
  function getVignette() {
    if (vignetteCanvas) return vignetteCanvas;
    vignetteCanvas = makeOffscreen(viewW, viewH);
    const c = vignetteCanvas.getContext('2d');
    // Luz solar quente difusa vindo do canto superior esquerdo (estética HD-2D)
    const sun = c.createRadialGradient(viewW * 0.18, viewH * 0.14, 12, viewW * 0.25, viewH * 0.22, Math.max(viewW, viewH) * 0.78);
    sun.addColorStop(0, 'rgba(255, 224, 138, 0.16)');
    sun.addColorStop(0.45, 'rgba(255, 206, 110, 0.05)');
    sun.addColorStop(1, 'rgba(255, 200, 100, 0)');
    c.fillStyle = sun;
    c.fillRect(0, 0, viewW, viewH);
    // Vinheta suave nas bordas para profundidade e contraste
    const g = c.createRadialGradient(viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.34, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.74);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(8,10,14,0.34)');
    c.fillStyle = g;
    c.fillRect(0, 0, viewW, viewH);
    return vignetteCanvas;
  }

  const THEME_TINT = {
    valley:    null,
    swamp:     'rgba(20, 88, 72, 0.04)',
    canyon:    'rgba(180, 96, 30, 0.03)',
    badlands:  'rgba(186, 86, 36, 0.04)',
    mystic:    'rgba(42, 18, 72, 0.16)',
    forest:    null,
    snow:      'rgba(140, 200, 245, 0.04)',
    volcano:   'rgba(190, 42, 12, 0.05)',
    sanctuary: null
  };

  const particles = [];

  function ensureParticles(theme) {
    if (particleTheme === theme && particles.length > 0) return;
    particleTheme = theme;
    particles.length = 0;
    const rng = mulberry32(77);
    const n = theme === 'volcano' ? 8 : theme === 'snow' ? 42 : theme === 'mystic' ? 18 : theme === 'badlands' ? 12 : theme === 'swamp' ? 22 : theme === 'sanctuary' ? 28 : 24;
    for (let i = 0; i < n; i++) {
      particles.push({ x: rng() * viewW, y: rng() * viewH, s: rng(), p: rng() * 6.28, k: (rng() * 3) | 0 });
    }
  }

  function updateDrawParticles(dt, theme) {
    ensureParticles(theme);
    const t = animTick;
    for (const q of particles) {
      if (theme === 'mystic') {
        q.y -= (5 + q.s * 9) * dt;
        q.x += Math.sin(t * 0.9 + q.p) * 9 * dt;
        if (q.y < -6) { q.y = viewH + 6; q.x = Math.random() * viewW; }
        ctx.globalAlpha = 0.28 + 0.34 * Math.abs(Math.sin(t * 2.1 + q.p));
        ctx.fillStyle = q.k === 0 ? '#C884FF' : q.k === 1 ? '#7CF2FF' : '#E2B4FF';
        ctx.fillRect(Math.round(q.x), Math.round(q.y), q.k === 2 ? 2 : 1, q.k === 2 ? 2 : 1);
      } else if (theme === 'badlands') {
        q.x += (12 + q.s * 14) * dt;
        q.y += Math.sin(t * 1.1 + q.p) * 4 * dt;
        if (q.x > viewW + 6) { q.x = -6; q.y = Math.random() * viewH; }
        ctx.globalAlpha = 0.16 + 0.14 * q.s;
        ctx.fillStyle = q.k === 0 ? '#E8B87E' : '#C87B48';
        ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 1);
      } else if (theme === 'snow') {
        // Flocos de neve suaves soprados pelo vento glacial da Tundra Nevada
        q.y += (18 + q.s * 24) * dt;
        q.x += Math.sin(t * 1.4 + q.p) * 16 * dt - 8 * dt;
        if (q.y > viewH + 4) { q.y = -4; q.x = Math.random() * viewW; }
        if (q.x < -4) q.x = viewW + 4;
        ctx.globalAlpha = 0.52 + 0.40 * q.s;
        ctx.fillStyle = q.k === 0 ? '#FFFFFF' : '#DFF3FF';
        const sz = q.k === 0 ? 3 : 2;
        ctx.fillRect(Math.round(q.x), Math.round(q.y), sz, sz);
      } else if (theme === 'volcano') {
        q.y -= (14 + q.s * 20) * dt;
        q.x += Math.sin(t * 1.4 + q.p) * 10 * dt;
        if (q.y < -4) { q.y = viewH + 4; q.x = Math.random() * viewW; }
        const a = 0.22 + 0.24 * Math.abs(Math.sin(t * 3.2 + q.p));
        ctx.globalAlpha = q.k === 2 ? a * 0.45 : a;
        ctx.fillStyle = q.k === 0 ? '#E8883A' : q.k === 1 ? '#F0C060' : '#7A6E74';
        const sz = q.k === 2 ? 2 : 1;
        ctx.fillRect(Math.round(q.x), Math.round(q.y), sz, sz);
      } else if (theme === 'swamp') {
        // Esporos suaves / vaga-lumes do pântano (sem faixas retangulares horizontais)
        q.x += (8 + q.s * 10) * dt;
        q.y += Math.sin(t * 0.9 + q.p) * 5 * dt;
        if (q.x > viewW + 12) { q.x = -12; q.y = Math.random() * viewH; }
        ctx.globalAlpha = 0.28 + 0.16 * Math.abs(Math.sin(t * 2.2 + q.p));
        ctx.fillStyle = q.k === 0 ? '#C8FFE8' : '#9CF0D8';
        ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
      } else if (theme === 'canyon') {
        q.x += (12 + q.s * 16) * dt;
        q.y += Math.sin(t * 1.3 + q.p) * 5 * dt;
        if (q.x > viewW + 4) { q.x = -4; q.y = Math.random() * viewH; }
        if (q.k === 0) {
          // Pontos cintilantes suaves dos cristais de âmbar (sem riscos horizontais)
          const tw = Math.max(0, Math.sin(t * 3.4 + q.p * 3));
          ctx.globalAlpha = 0.22 + 0.56 * tw;
          ctx.fillStyle = '#FFF2B8';
          ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
        } else {
          ctx.globalAlpha = 0.28 + 0.28 * q.s;
          ctx.fillStyle = q.k === 1 ? '#FFE29A' : '#E2BA78';
          ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
        }
      } else if (theme === 'forest') {
        // Folhas caindo e oscilando ao vento sob a copa da Floresta
        const windBoost = 1 + (weatherState.windIntensity || 0) * 1.45;
        q.x += (Math.sin(t * 2.0 + q.p) * 15 + 10 * windBoost) * dt;
        q.y += (11 + q.s * 10) * windBoost * 0.85 * dt;
        if (q.y > viewH + 6) { q.y = -6; q.x = Math.random() * viewW; }
        if (q.x > viewW + 6) q.x = -6;
        const flutter = Math.sin(t * 5.6 + q.p) > 0;
        ctx.globalAlpha = 0.68;
        ctx.fillStyle = q.k === 0 ? '#68B852' : q.k === 1 ? '#4F9440' : '#C9A448';
        ctx.fillRect(Math.round(q.x), Math.round(q.y), flutter ? 3 : 2, flutter ? 2 : 3);
      } else if (theme === 'sanctuary') {
        // Partículas sagradas de âmbar e turquesa subindo suavemente
        q.y -= (9 + q.s * 14) * dt * (q.k === 2 ? 1.8 : 1);
        q.x += Math.sin(t * 1.4 + q.p) * 9 * dt;
        if (q.y < -4) { q.y = viewH + 4; q.x = Math.random() * viewW; }
        ctx.globalAlpha = 0.45 + 0.4 * Math.abs(Math.sin(t * 3.2 + q.p));
        // k===2: brasas alaranjadas que sobem da cratera; demais: partículas sagradas
        ctx.fillStyle = q.k === 0 ? '#FFE878' : q.k === 1 ? '#7AF5E6' : '#FF9A3C';
        ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
      } else {
        q.x += (12 + q.s * 16) * dt + Math.sin(t * 1.4 + q.p) * 8 * dt;
        q.y += (14 + q.s * 10) * dt;
        if (q.y > viewH + 4) { q.y = -4; q.x = Math.random() * viewW; }
        if (q.x > viewW + 4) q.x = -4;
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = q.k === 0 ? '#8FCF6A' : q.k === 1 ? '#D9C35A' : '#5EA850';
        const flutter = Math.sin(t * 6 + q.p) > 0;
        ctx.fillRect(Math.round(q.x), Math.round(q.y), flutter ? 3 : 2, flutter ? 2 : 3);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---- Dinossauro companheiro que segue o Explorador mantendo distância confortável (3 a 4 tiles atrás/ao lado, sem colar na mochila!) ---- */
  function findCompanionOffsetSpot(px, py, dir = 'down', desiredSteps = 3) {
    // Prioriza posições a 3–4 tiles atrás/diagonal para o companheiro nunca colar na mochila/pés do Explorador!
    const backMap2 = {
      up:    [[-1, 2], [1, 2], [0, 2], [-2, 1], [2, 1], [-1, 1], [1, 1]],
      down:  [[-1, -2], [1, -2], [0, -2], [-2, -1], [2, -1], [-1, -1], [1, -1]],
      left:  [[2, 0], [2, 1], [2, -1], [1, 1], [1, -1], [1, 0]],
      right: [[-2, 0], [-2, 1], [-2, -1], [-1, 1], [-1, -1], [-1, 0]]
    };
    const backMap3 = {
      up:    [[0, 3], [-1, 3], [1, 3], [-2, 2], [2, 2], ...backMap2.up],
      down:  [[0, -3], [-1, -3], [1, -3], [-2, -2], [2, -2], ...backMap2.down],
      left:  [[3, 0], [3, 1], [3, -1], [2, 2], [2, -2], ...backMap2.left],
      right: [[-3, 0], [-3, 1], [-3, -1], [-2, 2], [-2, -2], ...backMap2.right]
    };
    const backMap4 = {
      up:    [[0, 4], [-1, 4], [1, 4], [-2, 3], [2, 3], ...backMap3.up],
      down:  [[0, -4], [-1, -4], [1, -4], [-2, -3], [2, -3], ...backMap3.down],
      left:  [[4, 0], [4, 1], [4, -1], [3, 2], [3, -2], ...backMap3.left],
      right: [[-4, 0], [-4, 1], [-4, -1], [-3, 2], [-3, -2], ...backMap3.right]
    };
    const backMap5 = {
      up:    [[0, 5], [-1, 5], [1, 5], [-2, 4], [2, 4], ...backMap4.up],
      down:  [[0, -5], [-1, -5], [1, -5], [-2, -4], [2, -4], ...backMap4.down],
      left:  [[5, 0], [5, 1], [5, -1], [4, 2], [4, -2], ...backMap4.left],
      right: [[-5, 0], [-5, 1], [-5, -1], [-4, 2], [-4, -2], ...backMap4.right]
    };
    const list = desiredSteps >= 5
      ? (backMap5[dir] || backMap5.down)
      : desiredSteps >= 4
        ? (backMap4[dir] || backMap4.down)
        : desiredSteps >= 3
          ? (backMap3[dir] || backMap3.down)
          : (backMap2[dir] || backMap2.down);
    const lead = getActiveLeadCompanion();
    const spKey = (lead && SPECIES_MAP[lead.speciesId]) ? SPECIES_MAP[lead.speciesId].speciesKey : '';
    const isFlyer = FLYING.has(spKey);
    const isAqua = AQUATIC.has(spKey);
    const isSemi = SEMI_AQUATIC.has(spKey);
    const isTerrestrial = !isFlyer && !isAqua && !isSemi;
    const pCell = getWorldTileData(Math.round(px), Math.round(py));
    const playerInWater = Boolean(pCell && (pCell.water || pCell.shallow));

    for (const [ox, oy] of list) {
      const tx = px + ox;
      const ty = py + oy;
      if (isTileSolidWorld(tx, ty)) continue;
      const c = getWorldTileData(tx, ty);
      if (!c || c.lava || c.ground === 14) continue;
      if (isTerrestrial) {
        if (isDeepWaterCell(c)) continue;
        if (!playerInWater && (c.water || c.shallow)) continue;
      }
      return { x: tx, y: ty };
    }
    for (const [ox, oy] of list) {
      const tx = px + ox;
      const ty = py + oy;
      if (!isTileSolidWorld(tx, ty)) return { x: tx, y: ty };
    }
    return { x: px + list[0][0], y: py + list[0][1] };
  }

  const MAX_COMPANION_LEASH = 15.0;
  const companion = {
    mapId: '', x: -3, y: 2, fromX: -3, fromY: 2, toX: -3, toY: 2,
    state: 'idle', moving: false, faceRight: true,
    vx: 0, vy: 0, facingCooldown: 0,
    idleTimer: 0, stuckTimer: 0, avoidSide: 1, avoidTimer: 0, sleepCooldown: 0,
    leadUid: '', swapPulse: 0,
    reaction: null,     // { kind: 'rare'|'predator'|'fossil', label: string, color: string, border: string, timer: number }
    scanTimer: 0,
    alertedKeys: new Set(),
    getDesiredGap() {
      const lead = getActiveLeadCompanion();
      const sc = lead ? getDinoVisualScale(lead.speciesId) : 0.9;
      return sc >= 3.0 ? 3.2 : sc >= 1.85 ? 2.5 : sc >= 1.25 ? 2.15 : 1.85;
    },
    reset(mapId, px, py) {
      this.mapId = mapId;
      const gap = this.getDesiredGap();
      const spot = findCompanionOffsetSpot(Math.round(px), Math.round(py), state.player.dir || 'down', gap);
      this.x = spot.x;
      this.y = spot.y;
      this.fromX = spot.x;
      this.fromY = spot.y;
      this.toX = spot.x;
      this.toY = spot.y;
      this.state = 'idle';
      this.vx = 0;
      this.vy = 0;
      this.moving = false;
      this.facingCooldown = 0;
      this.idleTimer = 0;
      this.stuckTimer = 0;
      this.avoidTimer = 0;
      this.sleepCooldown = 0;
      this.faceRight = px >= spot.x;
    },
    begin() {
      // Compatibilidade: movimento 100% contínuo em companion.update(dt, px, py, timeInfo)
    },
    end() {
      // Compatibilidade: não sobrescreve (x, y)
    },
    update(dt, px, py, timeInfo) {
      const lead = getActiveLeadCompanion();
      if (!lead) {
        this.state = 'idle';
        this.moving = false;
        this.vx = 0;
        this.vy = 0;
        return;
      }
      const tInfo = timeInfo || getTimeOfDayInfo();
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      if (this.facingCooldown > 0) this.facingCooldown = Math.max(0, this.facingCooldown - safeDt);
      if (this.avoidTimer > 0) this.avoidTimer = Math.max(0, this.avoidTimer - safeDt);
      if (this.sleepCooldown > 0) this.sleepCooldown = Math.max(0, this.sleepCooldown - safeDt);

      const idealDist = this.getDesiredGap();
      const followStartDist = idealDist + 0.65;
      const followStopDist = idealDist;
      const spKey = SPECIES_MAP[lead.speciesId] ? SPECIES_MAP[lead.speciesId].speciesKey : '';
      const isFlyer = FLYING.has(spKey);
      const isAqua = AQUATIC.has(spKey);
      const isSemi = SEMI_AQUATIC.has(spKey);
      const isTerrestrial = !isFlyer && !isAqua && !isSemi;
      const compScale = getDinoVisualScale(lead.speciesId);
      const compR = Math.min(0.36, Math.max(0.20, getDinoFootRadius(lead.speciesId) * 0.40));
      const pCell = getWorldTileData(Math.round(px), Math.round(py));
      const playerInWater = Boolean(pCell && (pCell.water || pCell.shallow));

      const compSampleOffsets = [
        [0, 0],
        [compR, 0],
        [-compR, 0],
        [0, compR * 0.72],
        [0, -compR * 0.72]
      ];
      const tileBlockWeight = (tx, ty) => {
        if (isFlyer) return 0;
        const t = getWorldTileData(tx, ty);
        if (!t || t.ground === 14 || Boolean(t.lava)) return 3;
        const tPropSolid = Boolean(t.prop && t.prop.kind && (SOLID_TRUNK_PROPS.has(t.prop.kind) || SOLID_OBJECT_PROPS.has(t.prop.kind)));
        if (tPropSolid) return 3;
        if (t.solid && !t.water && !t.shallow) return 3;
        if (isTerrestrial) {
          if (isDeepWaterCell(t)) return 3;
          if (!playerInWater && (t.water || t.shallow)) return 1;
        }
        return 0;
      };
      const countCompBlocked = (nx, ny) => {
        if (isFlyer) return 0;
        let hits = 0;
        for (const [ox, oy] of compSampleOffsets) {
          hits += tileBlockWeight(Math.round(nx + ox), Math.round(ny + oy));
        }
        return hits;
      };

      const findNearestDrySpotTowardPlayer = () => {
        let best = null;
        let bestScore = Infinity;
        const baseX = Math.round(this.x);
        const baseY = Math.round(this.y);
        for (let r = 1; r <= 5; r++) {
          for (let oy = -r; oy <= r; oy++) {
            for (let ox = -r; ox <= r; ox++) {
              if (Math.abs(ox) !== r && Math.abs(oy) !== r) continue;
              const tx = baseX + ox;
              const ty = baseY + oy;
              if (tileBlockWeight(tx, ty) !== 0) continue;
              const score = Math.hypot(tx - this.x, ty - this.y) + Math.hypot(tx - px, ty - py) * 0.45;
              if (score < bestScore) {
                bestScore = score;
                best = { x: tx, y: ty };
              }
            }
          }
          if (best) return best;
        }
        return null;
      };

      const safeTeleportNearPlayer = () => {
        const spot = findCompanionOffsetSpot(Math.round(px), Math.round(py), state.player.dir || 'down', idealDist);
        this.x = spot.x;
        this.y = spot.y;
        this.vx = 0;
        this.vy = 0;
        this.moving = false;
        this.state = 'idle';
        this.stuckTimer = 0;
        this.idleTimer = 0;
        this.avoidTimer = 0;
        this.swapPulse = 0.25;
        this.faceRight = px >= spot.x;
      };

      const distToPlayer = Math.hypot(this.x - px, this.y - py);
      // 1. Teleporte de segurança se passar do limite máximo de distância
      if (distToPlayer > MAX_COMPANION_LEASH) {
        safeTeleportNearPlayer();
        return;
      }

      const curCenterW = tileBlockWeight(Math.round(this.x), Math.round(this.y));
      const mustExitShallow = isTerrestrial && !playerInWater && curCenterW === 1;
      const curBlocked = countCompBlocked(this.x, this.y);
      const canSleepHere = tInfo.phase === 'night' && !isFlyer && !isAqua && curCenterW === 0 && curBlocked === 0;

      // 2. Máquina de estados com deadzone e histerese ('idle' | 'follow' | 'sleep')
      if (this.state === 'sleep') {
        if (moveState.moving || distToPlayer > followStartDist || mustExitShallow || !canSleepHere) {
          this.state = (distToPlayer > followStartDist || mustExitShallow) ? 'follow' : 'idle';
          this.sleepCooldown = 3.0;
          this.idleTimer = 0;
        } else {
          this.moving = false;
          this.vx = 0;
          this.vy = 0;
          this.stuckTimer = 0;
          return;
        }
      }

      if (this.state === 'idle') {
        if (distToPlayer > followStartDist || mustExitShallow) {
          this.state = 'follow';
          this.idleTimer = 0;
          this.stuckTimer = 0;
        } else {
          this.moving = false;
          this.vx = 0;
          this.vy = 0;
          this.stuckTimer = 0;
          if (!moveState.moving && canSleepHere && this.sleepCooldown <= 0) {
            this.idleTimer += safeDt;
            if (this.idleTimer >= 3.5) {
              this.state = 'sleep';
              this.idleTimer = 0;
            }
          } else {
            this.idleTimer = 0;
          }
          return;
        }
      }

      // state === 'follow'
      if (!mustExitShallow && distToPlayer <= followStopDist) {
        this.state = 'idle';
        this.moving = false;
        this.vx = 0;
        this.vy = 0;
        this.stuckTimer = 0;
        this.idleTimer = 0;
        return;
      }

      // 3. Alvo estável atrás/ao lado do Explorador (evita trocas bruscas de lado)
      let goalX = px;
      let goalY = py;
      if (mustExitShallow && distToPlayer <= followStartDist) {
        const dry = findNearestDrySpotTowardPlayer();
        if (dry) {
          goalX = dry.x;
          goalY = dry.y;
        } else {
          safeTeleportNearPlayer();
          return;
        }
      } else {
        const dir = state.player.dir || 'down';
        let bx = 0;
        let by = -1;
        if (dir === 'up') { bx = 0; by = 1; }
        else if (dir === 'down') { bx = 0; by = -1; }
        else if (dir === 'left') { bx = 1; by = 0; }
        else if (dir === 'right') { bx = -1; by = 0; }
        // Deslocamento lateral estável mantendo o lado atual do seguidor
        const perpX = -by;
        const perpY = bx;
        const sideDot = (this.x - px) * perpX + (this.y - py) * perpY;
        const sideSign = Math.abs(sideDot) > 0.25 ? (sideDot >= 0 ? 1 : -1) : (this.avoidSide || 1);
        const sideOff = 0.65 * sideSign;
        const candX = px + bx * (idealDist * 0.85) + perpX * sideOff;
        const candY = py + by * (idealDist * 0.85) + perpY * sideOff;
        if (tileBlockWeight(Math.round(candX), Math.round(candY)) === 0) {
          goalX = candX;
          goalY = candY;
        } else {
          const fallback = findCompanionOffsetSpot(Math.round(px), Math.round(py), dir, idealDist);
          goalX = fallback.x;
          goalY = fallback.y;
        }
      }

      const dx = goalX - this.x;
      const dy = goalY - this.y;
      const rem = Math.hypot(dx, dy);
      if (!mustExitShallow && rem < 0.12 && distToPlayer <= followStartDist) {
        this.state = 'idle';
        this.moving = false;
        this.vx = 0;
        this.vy = 0;
        this.stuckTimer = 0;
        return;
      }
      if (rem < 0.05) {
        this.moving = false;
        this.vx = 0;
        this.vy = 0;
        return;
      }

      // 4. Perseguição suave com velocidade proporcional à distância
      const baseSpd = explorerState.isSprinting() ? 6.6 : 4.6;
      const catchupBoost = distToPlayer > (idealDist + 2.0)
        ? Math.min(3.4, (distToPlayer - (idealDist + 2.0)) * 0.65)
        : 0;
      const maxSpd = baseSpd + catchupBoost;
      const targetSpd = Math.min(maxSpd, Math.max(1.2, rem * 3.2));
      const ux = dx / rem;
      const uy = dy / rem;
      const desVx = ux * targetSpd;
      const desVy = uy * targetSpd;

      const blend = 1 - Math.exp(-12 * safeDt);
      this.vx += (desVx - this.vx) * blend;
      this.vy += (desVy - this.vy) * blend;
      const curSpd = Math.hypot(this.vx, this.vy);
      if (curSpd > maxSpd && curSpd > 0.001) {
        const k = maxSpd / curSpd;
        this.vx *= k;
        this.vy *= k;
      }

      // 5. Desvio de colisão suave (direto, eixos, ±45° e ±90°)
      const sx = this.vx * safeDt;
      const sy = this.vy * safeDt;
      const step = Math.hypot(sx, sy);
      const side = this.avoidSide || 1;
      const d45 = step * 0.85;
      const d90 = step * 0.78;
      const c45 = 0.7071;
      const candidates = [
        [sx, sy],
        [sx, 0],
        [0, sy],
        [(ux * c45 - uy * c45 * side) * d45, (uy * c45 + ux * c45 * side) * d45],
        [(ux * c45 + uy * c45 * side) * d45, (uy * c45 - ux * c45 * side) * d45],
        [-uy * d90 * side, ux * d90 * side],
        [uy * d90 * side, -ux * d90 * side]
      ];
      let movedX = 0;
      let movedY = 0;
      let chosenIdx = -1;
      const startInShallow = mustExitShallow;
      for (let ci = 0; ci < candidates.length; ci++) {
        const [cxStep, cyStep] = candidates[ci];
        if (Math.hypot(cxStep, cyStep) < 0.0005) continue;
        const nx = this.x + cxStep;
        const ny = this.y + cyStep;
        const nextBlocked = countCompBlocked(nx, ny);
        const nextCenterW = tileBlockWeight(Math.round(nx), Math.round(ny));
        const okShallowExit = startInShallow && nextCenterW < 3 && nextBlocked <= curBlocked;
        if (nextBlocked === 0 || (curBlocked > 0 && nextBlocked < curBlocked) || okShallowExit) {
          this.x = nx;
          this.y = ny;
          movedX = cxStep;
          movedY = cyStep;
          chosenIdx = ci;
          break;
        }
      }

      const movedDist = Math.hypot(movedX, movedY);
      const nextRem = Math.hypot(goalX - this.x, goalY - this.y);
      const progress = rem - nextRem;

      if (movedDist < 0.012 || progress < 0.004) {
        this.stuckTimer += safeDt;
        if (this.stuckTimer >= 0.55 && this.avoidTimer <= 0) {
          this.avoidSide = -(this.avoidSide || 1);
          this.avoidTimer = 0.75;
        }
        if (this.stuckTimer >= 2.0) {
          safeTeleportNearPlayer();
          return;
        }
      } else {
        this.stuckTimer = Math.max(0, this.stuckTimer - safeDt * 1.5);
      }

      if (movedDist > 0.003) {
        const realVx = movedX / safeDt;
        const realVy = movedY / safeDt;
        this.vx = realVx;
        this.vy = realVy;
        this.moving = true;
        // Orientação horizontal estável: apenas por deslocamento real (|realVx| > 0.15), ignorando jitter lateral
        const faceCd = compScale >= 2.2 ? 0.34 : 0.22;
        if (Math.abs(realVx) > 0.15 && this.facingCooldown <= 0 && (chosenIdx < 3 || Math.abs(realVx) > 0.65)) {
          const wantRight = realVx > 0;
          if (wantRight !== this.faceRight) {
            this.faceRight = wantRight;
            this.facingCooldown = faceCd;
          }
        }
        this._trackStepDist = (this._trackStepDist || 0) + movedDist;
        if (this._trackStepDist >= getTrackStrideFor(lead.speciesId, compScale)) {
          this._trackStepDist = 0;
          pushDynamicTrack({
            speciesId: lead.speciesId,
            x: this.x + 0.5,
            y: this.y + 0.5,
            vx: this.vx,
            vy: this.vy,
            faceRight: this.faceRight,
            scale: compScale,
            dur: 6.5,
            _trackFootSide: this._trackFootSide || 1
          });
          this._trackFootSide = -(this._trackFootSide || 1);
        }
      } else {
        this.moving = false;
        this.vx = 0;
        this.vy = 0;
      }
    },
    notifyLeaderChanged() {
      this.swapPulse = 0.45;
    }
  };

  function getActiveLeadCompanion() {
    if (!state.party || state.party.length === 0) return null;
    return state.party.find((d) => d.hp > 0) || state.party[0];
  }

  function syncCompanion() {
    const distP = Math.hypot(companion.x - state.player.x, companion.y - state.player.y);
    // Só reposiciona se trocar de mapa ou ultrapassar o limite máximo de segurança
    if (companion.mapId !== 'world' || distP > MAX_COMPANION_LEASH) {
      companion.reset('world', state.player.x, state.player.y);
    }
    const lead = getActiveLeadCompanion();
    if (lead && lead.uid !== companion.leadUid) {
      companion.leadUid = lead.uid;
      companion.swapPulse = 0.45;
    }
  }

  function renderGame(dt) {
    animTick += dt;
    ctx.imageSmoothingEnabled = false;
    syncHelenaTutorialUi();

    if (mode === 'EXPLORE' || mode === 'DIALOGUE' || mode === 'TITLE' || mode === 'STARTER') {
      renderOverworld(dt);
    } else if (mode === 'TRANSITION') {
      renderOverworld(dt);
      renderTransitionOverlay(dt);
    } else if (mode === 'BATTLE' && battle) {
      updateMinimapVisibility();
      updateExplorerHudPortrait(false);
      Sound.updateAmbient(dt, { explore: false });
      renderBattleScene(dt);
    }
  }

  // Desenha um dinossauro animado (4 quadros) no overworld com postura ecológica (sono deitado, beber água inclinado, rugido), voo aéreo e brilho ✦
  function drawWorldDino(speciesId, variant, footPxX, footPxY, faceRight, scale, phase, walking, speedMult = 1, pose = null, walkPhase = null) {
    const sp = SPECIES_MAP[speciesId];
    const flyer = FLYING.has(sp.speciesKey);
    const aquatic = AQUATIC.has(sp.speciesKey);
    const isSauropod = sp.speciesKey === 'braquiossauro';
    const stepRate = (scale >= 2.00 ? 3.2 : scale >= 1.55 ? 3.9 : 4.6) * speedMult;
    const isSleepPose = pose === 'sleep' && !walking;
    const isDrinkPose = pose === 'drink';
    const isGrazePose = pose === 'graze';
    const isRoarPose = pose === 'roar';
    // Ciclo contínuo de passadas sincronizado ao deslocamento real: [1, 0, 3, 2] inicia já com passada aberta (zero deslize em idle!)
    const WALK_CYCLE = [1, 0, 3, 2];
    const walkStepIdx = walkPhase !== null
      ? (Math.floor(walkPhase) & 3)
      : (Math.floor(animTick * stepRate + phase * 2) & 3);
    const walkFrame = flyer
      ? (Math.floor(animTick * (sp.speciesKey === 'quetzalcoatlus' ? 1.9 : 2.4) * speedMult + phase * 2) & 1)
      : aquatic
        ? (Math.floor(animTick * 2.7 * speedMult + phase * 2) & 3)
        : (walking ? WALK_CYCLE[walkStepIdx] : 0);
    const sleepSpr = isSleepPose ? getDinoSleepSprite(speciesId, variant) : null;
    const sprite = sleepSpr || getDinoMapSprite(speciesId, variant, walkFrame);
    const usingSleepPng = Boolean(sleepSpr);
    let drawSize = Math.round(48 * scale);
    let drawW;
    let drawH;
    let anchorX;
    let anchorY;
    let drawSprite = sprite;
    if (sprite._png) {
      // PNG próprio: desenho 1:1 nítido; só reescala (nítido) quando a escala pedida difere da base (Cercado / retração)
      const baseScale = getDinoVisualScale(speciesId);
      const mul = baseScale > 0 ? scale / baseScale : 1;
      if (Math.abs(mul - 1) > 0.03) drawSprite = getScaledPngSprite(sprite, mul);
      drawW = drawSprite.width;
      drawH = drawSprite.height;
      anchorX = drawSprite._anchorPxX;
      anchorY = drawSprite._anchorPxY;
    } else {
      drawW = Math.round(drawSize * (sprite._scaleW || 1));
      drawH = Math.round(drawSize * (sprite._scaleH || 1));
      anchorX = Math.round(drawW * (sprite._footX || 0.5));
      anchorY = Math.round(drawH * (sprite._footY || 0.89));
    }
    const stepSin = walkPhase !== null ? Math.sin(walkPhase * (Math.PI * 0.5)) : Math.sin(animTick * stepRate + phase);
    const walkBobAmp = sprite._png ? (sprite._singleFrame ? 2.2 : 1.1) : 2.2;
    const bob = usingSleepPng
      ? (sp.stage === 'filhote' ? 0 : 1)
      : flyer
        ? Math.round(Math.sin(animTick * 4.5 + phase) * 3.5) - Math.round(22 * scale)
        : aquatic
          ? Math.round(Math.sin(animTick * 3.2 + phase) * 1.6)
          : isSleepPose
            ? 3
            : isSauropod
              ? 0 // Mantém as 4 patas gigantes firmemente plantadas no chão (zero tremor vertical!)
              : (walking ? Math.round(Math.abs(stepSin) * -walkBobAmp) : (Math.sin(animTick * 2.6 + phase) > 0.25 ? -1 : 0));

    const dy = Math.round(footPxY - anchorY + bob);
    const isAlfa = sp.stage === 'alfa';

    const activeVariant = (variant === 'albino' || variant === 'melanico') ? variant : null;
    // Feixe/halo traseiro discreto (10–14% de opacidade) desenhado ATRÁS do sprite (respeita Y-sorting sem nunca ofuscar a anatomia)
    if (activeVariant) {
      const rarePulse = 0.88 + 0.12 * Math.sin(animTick * 2.8 + phase);
      const beamW = Math.round(drawSize * 0.44 * rarePulse);
      const beamH = Math.round(drawH * 0.92);
      const bx = Math.round(footPxX);
      const by = Math.round(footPxY - Math.round(drawSize * 0.08));
      const beamTopY = by - beamH;
      ctx.save();
      const beamGrad = ctx.createLinearGradient(bx, beamTopY, bx, by);
      if (activeVariant === 'albino') {
        beamGrad.addColorStop(0, 'rgba(245, 239, 230, 0)');
        beamGrad.addColorStop(0.55, 'rgba(245, 239, 230, 0.11)');
        beamGrad.addColorStop(1, 'rgba(232, 218, 198, 0.14)');
      } else {
        beamGrad.addColorStop(0, 'rgba(248, 206, 98, 0)');
        beamGrad.addColorStop(0.55, 'rgba(248, 206, 98, 0.12)');
        beamGrad.addColorStop(1, 'rgba(242, 186, 68, 0.15)');
      }
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(bx - Math.round(beamW * 0.55), beamTopY);
      ctx.lineTo(bx + Math.round(beamW * 0.55), beamTopY);
      ctx.lineTo(bx + beamW, by);
      ctx.lineTo(bx - beamW, by);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      pixelEllipse(
        ctx,
        footPxX,
        footPxY - Math.round(drawSize * 0.08),
        Math.round(drawSize * 0.34 * rarePulse),
        Math.round(drawSize * 0.12 * rarePulse),
        activeVariant === 'albino' ? 'rgba(245, 239, 230, 0.14)' : 'rgba(255, 214, 96, 0.15)'
      );
    } else if (isAlfa) {
      const auraPulse = 0.82 + 0.18 * Math.sin(animTick * 3.4 + phase);
      const auraRx = Math.round(drawSize * 0.34 * auraPulse);
      const auraRy = Math.round(drawSize * 0.14 * auraPulse);
      pixelEllipse(ctx, footPxX, footPxY - Math.round(drawSize * 0.09), auraRx, auraRy, 'rgba(246, 204, 86, 0.15)');
      pixelEllipse(ctx, footPxX, footPxY - Math.round(drawH * 0.36) + bob, Math.round(drawSize * 0.30), Math.round(drawH * 0.22), 'rgba(248, 220, 118, 0.08)');
    }

    // Espécies aquáticas (Plesiossauro / Ictiossauro) exibem marolas animadas na água ao nadar
    if (aquatic) {
      const rp = (animTick * 1.9 + phase) % 1;
      ctx.save();
      ctx.strokeStyle = `rgba(225, 250, 255, ${(0.76 * (1 - rp)).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(Math.round(footPxX), Math.round(footPxY - 2), (12 + rp * 11) * scale, (3.5 + rp * 3.5) * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const scaleX = faceRight ? -1 : 1;
    // Dinos deitados (dinos_deitados/*.png): squash vertical sutil de respiração (2%–3%) ancorado na base
    const breathWave = 0.5 + 0.5 * Math.sin(animTick * 1.85 + phase);
    const scaleY = usingSleepPng
      ? (1.0 - 0.026 * breathWave)
      : isSleepPose
        ? (0.78 + Math.sin(animTick * 1.35 + phase) * 0.035)
        : isRoarPose
          ? (1.06 + Math.sin(animTick * 14) * 0.03)
          : 1;
    const tiltRad = (!usingSleepPng && isDrinkPose)
      ? (0.14 + Math.abs(Math.sin(animTick * 2.4 + phase)) * 0.10) * (faceRight ? 1 : -1)
      : (!usingSleepPng && isGrazePose)
        ? (0.08 + Math.abs(Math.sin(animTick * 4.2 + phase)) * 0.08) * (faceRight ? 1 : -1)
        : (!usingSleepPng && isRoarPose)
          ? -0.09 * (faceRight ? 1 : -1)
          : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(footPxX), Math.round(footPxY + bob));
    if (tiltRad !== 0) ctx.rotate(tiltRad);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(drawSprite, 0, 0, drawSprite.width, drawSprite.height, -anchorX, -anchorY, drawW, drawH);
    ctx.restore();
    ctx.imageSmoothingEnabled = false;

    const drawPixelStar5 = (cxPx, cyPx, fillHex, hiHex) => {
      const x = Math.round(cxPx);
      const y = Math.round(cyPx);
      // Contorno escuro 1px nítido (substitui fillText '✦' com anti-aliasing)
      ctx.fillStyle = '#141A1C';
      ctx.fillRect(x - 1, y - 3, 3, 7);
      ctx.fillRect(x - 3, y - 1, 7, 3);
      ctx.fillRect(x - 2, y - 2, 5, 5);
      // Corpo da estrela
      ctx.fillStyle = fillHex;
      ctx.fillRect(x, y - 2, 1, 5);
      ctx.fillRect(x - 2, y, 5, 1);
      ctx.fillRect(x - 1, y - 1, 3, 3);
      // Centro iluminado
      ctx.fillStyle = hiHex;
      ctx.fillRect(x, y, 1, 1);
    };

    // Estrelinhas discretas ✦ orbitando na borda externa de Alfas (sem cobrir o sprite)
    if (isAlfa && !activeVariant) {
      const tw = animTick * 2.6 + phase;
      const cx = footPxX;
      const cy = footPxY - drawSize * 0.48 + bob;
      for (let i = 0; i < 2; i++) {
        const a = tw + i * Math.PI;
        const sx = Math.round(cx + Math.cos(a) * drawSize * 0.44);
        const sy = Math.round(cy + Math.sin(a) * drawSize * 0.30);
        ctx.fillStyle = '#F5D678';
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
      }
      drawPixelStar5(cx, dy + 2, '#FFD858', '#FFF6D0');
    }

    // Estrelinhas discretas (✦) ao redor de variantes Albinas e Melânicas (nunca ofuscam o sprite!)
    if (activeVariant) {
      const tw = animTick * 3.0 + phase;
      const radX = Math.max(drawW * 0.46, drawSize * 0.46);
      const radY = Math.max(drawH * 0.38, drawSize * 0.34);
      const cx = footPxX;
      const cy = footPxY - drawH * 0.48 + bob;
      for (let i = 0; i < 3; i++) {
        const a = tw + i * 2.094;
        const blink = 0.45 + 0.55 * Math.sin(animTick * 4.5 + i * 2.1 + phase);
        if (blink < 0.32) continue;
        const sx = Math.round(cx + Math.cos(a) * radX);
        const sy = Math.round(cy + Math.sin(a) * radY);
        ctx.fillStyle = activeVariant === 'albino' ? '#E8DEC8' : '#F2C652';
        ctx.fillRect(sx - 2, sy, 5, 1);
        ctx.fillRect(sx, sy - 2, 1, 5);
        ctx.fillStyle = activeVariant === 'albino' ? '#F5EFE6' : '#FFF3C4';
        ctx.fillRect(sx, sy, 1, 1);
      }
      drawPixelStar5(
        cx,
        dy + 1,
        activeVariant === 'albino' ? '#F5EFE6' : '#FFE066',
        activeVariant === 'albino' ? '#FFFFFF' : '#FFF8D6'
      );

      // Enfileira rótulo de variante rara para renderização final anti-sobreposição e sem cortes nas bordas da tela
      const varMeta = VARIANT_META[activeVariant];
      if (varMeta) {
        pendingFloatingTags.push({
          text: `✦ ${sp.speciesName} ${varMeta.label}`,
          worldX: footPxX,
          worldY: footPxY + 3,
          borderCol: activeVariant === 'albino' ? '#D6C8B4' : '#F2B844',
          textCol: activeVariant === 'albino' ? '#F5EFE6' : '#FFE28A'
        });
      }
    }
  }

  let lightMaskCanvas = null;
  let lightMaskCtx = null;
  let nightCutSprite = null;
  let coldWarmAuraSprite = null;
  const softGlowSpriteCache = new Map();
  const overworldActorsPool = [];
  let hudContextActionEl = null;
  let lastHudContextLabel = null;
  let lastHudContextVisible = null;
  let lastFrameAlertIconCount = 0;
  const pendingFloatingTags = [];

  function getNightCutSprite() {
    if (nightCutSprite) return nightCutSprite;
    const size = 128;
    const half = size * 0.5;
    const cv = makeOffscreen(size, size);
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(half, half, Math.max(2, half * 0.08), half, half, half);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.52, 'rgba(0,0,0,0.64)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    nightCutSprite = cv;
    return cv;
  }

  function getSoftGlowSprite(rCol, gCol, bCol) {
    const key = (rCol << 16) | (gCol << 8) | bCol;
    const cached = softGlowSpriteCache.get(key);
    if (cached) return cached;
    const size = 128;
    const half = size * 0.5;
    const cv = makeOffscreen(size, size);
    const c = cv.getContext('2d');
    const grad = c.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, `rgba(${rCol},${gCol},${bCol},1)`);
    grad.addColorStop(0.35, `rgba(${rCol},${gCol},${bCol},0.48)`);
    grad.addColorStop(0.72, `rgba(${rCol},${gCol},${bCol},0.12)`);
    grad.addColorStop(1, `rgba(${rCol},${gCol},${bCol},0)`);
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
    softGlowSpriteCache.set(key, cv);
    return cv;
  }

  function getColdWarmAuraSprite() {
    if (coldWarmAuraSprite) return coldWarmAuraSprite;
    const size = 96;
    const half = size * 0.5;
    const cv = makeOffscreen(size, size);
    const c = cv.getContext('2d');
    const wg = c.createRadialGradient(half, half, 2, half, half, half);
    wg.addColorStop(0, 'rgba(255, 198, 92, 0.13)');
    wg.addColorStop(0.55, 'rgba(255, 148, 48, 0.06)');
    wg.addColorStop(1, 'rgba(255, 120, 32, 0)');
    c.fillStyle = wg;
    c.fillRect(0, 0, size, size);
    coldWarmAuraSprite = cv;
    return cv;
  }

  function renderOverworld(dt = 0) {
    lastFrameAlertIconCount = 0;
    pendingFloatingTags.length = 0;
    const frame = Math.floor(animTick * 2.5) % 2;

    const px = moveState.moving
      ? moveState.fromX + (moveState.toX - moveState.fromX) * moveState.progress
      : state.player.x;
    const py = moveState.moving
      ? moveState.fromY + (moveState.toY - moveState.fromY) * moveState.progress
      : state.player.y;

    // Câmera suave centrada no jogador sem limites (mundo aberto infinito)
    const targetX = px * TILE_SIZE + 16 - viewW / 2;
    const targetY = py * TILE_SIZE + 16 - viewH / 2;

    if (camera.snap || dt <= 0) {
      camera.x = targetX;
      camera.y = targetY;
      camera.snap = false;
    } else {
      const smooth = 1 - Math.exp(-12 * dt);
      camera.x += (targetX - camera.x) * smooth;
      camera.y += (targetY - camera.y) * smooth;
    }

    if (giantStepAudioCooldown > 0) giantStepAudioCooldown = Math.max(0, giantStepAudioCooldown - dt);
    let shakeOffX = 0;
    let shakeOffY = 0;
    if (camera.shakeT > 0 && camera.shakeDur > 0) {
      camera.shakeT = Math.max(0, camera.shakeT - dt);
      const decay = camera.shakeT / camera.shakeDur;
      const curAmp = camera.shakeAmp * decay;
      shakeOffX = Math.round(Math.sin(animTick * 62) * curAmp);
      shakeOffY = Math.round(Math.cos(animTick * 51) * curAmp * 0.85);
      if (camera.shakeT === 0) camera.shakeAmp = 0;
    }
    const camX = Math.round(camera.x) + shakeOffX;
    const camY = Math.round(camera.y) + shakeOffY;
    const camCenterTx = Math.floor((camX + viewW / 2) / TILE_SIZE);
    const camCenterTy = Math.floor((camY + viewH / 2) / TILE_SIZE);
    const { cx: camCx, cy: camCy } = worldToChunk(camCenterTx, camCenterTy);

    // Garante exatamente os 3x3 chunks ativos ao redor da câmera + respawn suave nas bordas fora da tela
    const activeChunks = ensureActiveChunks(camCx, camCy);
    tryOffscreenEdgeRespawn(dt, camCx, camCy);
    const timeInfo = getTimeOfDayInfo();
    updateHudTimeIndicator(timeInfo);

    // Atualiza timers de ações/expressões do Explorador
    if (explorerState.actionTimer > 0) {
      explorerState.actionTimer = Math.max(0, explorerState.actionTimer - dt);
      if (explorerState.actionTimer === 0) explorerState.action = null;
    }
    if (explorerState.moodTimer > 0) {
      explorerState.moodTimer = Math.max(0, explorerState.moodTimer - dt);
      if (explorerState.moodTimer === 0) explorerState.mood = 'neutral';
    }

    // Atualiza IA dos dinossauros vivos nos chunks ativos e avança crescimento fixo por porte (Equipe + Cercado)
    updateWildDinos(dt, px, py);
    updateDinoGrowthTimers(dt);
    updateCampIncubator(dt);
    if (state.started && mode === 'EXPLORE') {
      state.worldPlaySec = (state.worldPlaySec || 0) + dt;
      regrowCheckAcc += dt;
      if (regrowCheckAcc >= 3.5) {
        regrowCheckAcc = 0;
        updateResourceRegrowth(false);
      }
    }
    // Atualiza cronômetros de reações rápidas do Explorador (suor, exclamação e coração)
    if (explorerState.reaction) {
      explorerState.reaction.timer = Math.max(0, explorerState.reaction.timer - dt);
      if (explorerState.reaction.timer <= 0) explorerState.reaction = null;
    }
    if (explorerState.exclaimCooldown > 0) {
      explorerState.exclaimCooldown = Math.max(0, explorerState.exclaimCooldown - dt);
    }
    if (state.started && mode === 'EXPLORE') {
      const spRunNow = explorerState.isSprinting() && (moveState.moving || moveState.heldDirs.length > 0);
      explorerState.sprintSustainedSec = spRunNow
        ? (explorerState.sprintSustainedSec + dt)
        : Math.max(0, explorerState.sprintSustainedSec - dt * 2.2);
      if (explorerState.exclaimCooldown <= 0) {
        let nearKey = '';
        const rnM = state.worldEvents && state.worldEvents.meteorRareNest;
        if (rnM && !rnM.collected && Math.hypot(rnM.x - px, rnM.y - py) <= 5.5) nearKey = `mrn:${rnM.x},${rnM.y}`;
        if (!nearKey) {
          for (const chE of activeChunks) {
            for (const pE of chE.props) {
              if (pE.kind === 'nest' && pE.hasGoldenEgg && Math.hypot(pE.tx - px, pE.ty - py) <= 5.5) {
                const nk = `nest:${pE.tx},${pE.ty}`;
                if (!Array.isArray(state.lootedPois) || !state.lootedPois.includes(nk)) { nearKey = nk; break; }
              }
            }
            if (nearKey) break;
          }
        }
        if (!nearKey) {
          for (const wd of getActiveWildDinos()) {
            if ((wd.variant === 'albino' || wd.variant === 'melanico') && Math.hypot(wd.x - (px + 0.5), wd.y - (py + 0.5)) <= 5.5) {
              nearKey = `var:${wd.id}`;
              break;
            }
          }
        }
        if (nearKey && nearKey !== explorerState.lastExclaimTargetKey) {
          explorerState.lastExclaimTargetKey = nearKey;
          explorerState.exclaimCooldown = 5.0;
          explorerState.triggerReaction('exclaim', 1.25);
          Sound.rareEncounter(nearKey.startsWith('var:') ? 'variant' : 'egg');
        }
      }
    }

    ctx.fillStyle = '#131B16';
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(-camX, -camY);

    // 1. Terreno pré-renderizado dos 3x3 chunks ativos
    const chunkPx = CHUNK_SIZE * TILE_SIZE;
    for (const ch of activeChunks) {
      const wx = ch.cx * chunkPx;
      const wy = ch.cy * chunkPx;
      if (wx + chunkPx < camX || wx > camX + viewW || wy + chunkPx < camY || wy > camY + viewH) continue;
      ctx.drawImage(ch.canvases[frame], wx, wy);
    }

    // 1a. Poças sutis no solo durante chuva + ondas concêntricas reais sobre a água (pools zero-alocação)
    if (weatherState.rainIntensity > 0.12) {
      const rInt = weatherState.rainIntensity;
      const stTx = Math.floor(camX / TILE_SIZE);
      const enTx = Math.floor((camX + viewW) / TILE_SIZE);
      const stTy = Math.floor(camY / TILE_SIZE);
      const enTy = Math.floor((camY + viewH) / TILE_SIZE);
      const puddleDark = `rgba(22, 42, 64, ${(0.18 * rInt).toFixed(3)})`;
      const puddleHi = `rgba(176, 214, 240, ${(0.16 * rInt).toFixed(3)})`;
      for (let tyP = stTy; tyP <= enTy; tyP++) {
        for (let txP = stTx; txP <= enTx; txP++) {
          const h = ((txP * 73856093) ^ (tyP * 19349663)) >>> 0;
          if ((h % 100) >= 9) continue;
          const cell = getWorldTileData(txP, tyP);
          if (!cell || cell.water || cell.shallow || cell.lava || cell.solid || cell.ground === 14) continue;
          if (cell.biome !== 'forest' && cell.biome !== 'mangue' && cell.biome !== 'swamp' && cell.biome !== 'meadow' && cell.biome !== 'camp') continue;
          const pxP = txP * TILE_SIZE + 7 + ((h >>> 8) % 10);
          const pyP = tyP * TILE_SIZE + 12 + ((h >>> 12) % 9);
          ctx.fillStyle = puddleDark;
          ctx.fillRect(pxP, pyP, 11, 4);
          ctx.fillRect(pxP + 2, pyP - 1, 7, 6);
          ctx.fillStyle = puddleHi;
          ctx.fillRect(pxP + 2, pyP, 4, 1);
        }
      }
      // Ondas concêntricas geradas por gotas apenas sobre tiles de água visíveis
      rainWaterRippleAcc = Math.min(rainWaterRipplePool.length, rainWaterRippleAcc + dt * (10 + rInt * 18));
      while (rainWaterRippleAcc >= 1) {
        rainWaterRippleAcc -= 1;
        for (let att = 0; att < 4; att++) {
          const wxR = camX + Math.random() * viewW;
          const wyR = camY + Math.random() * viewH;
          const cellR = getWorldTileData(Math.floor(wxR / TILE_SIZE), Math.floor(wyR / TILE_SIZE));
          if (cellR && (cellR.water || cellR.shallow)) {
            const slot = rainWaterRipplePool[rainWaterRippleCursor];
            rainWaterRippleCursor = (rainWaterRippleCursor + 1) % rainWaterRipplePool.length;
            slot.active = true;
            slot.wx = wxR;
            slot.wy = wyR;
            slot.t = 0;
            slot.dur = 0.48 + Math.random() * 0.24;
            slot.maxR = 6 + Math.random() * 4;
            break;
          }
        }
      }
    }
    for (let i = 0; i < rainWaterRipplePool.length; i++) {
      const rp = rainWaterRipplePool[i];
      if (!rp.active) continue;
      rp.t += dt;
      if (rp.t >= rp.dur) { rp.active = false; continue; }
      if (rp.wx < camX - 16 || rp.wx > camX + viewW + 16 || rp.wy < camY - 16 || rp.wy > camY + viewH + 16) continue;
      const u = rp.t / rp.dur;
      const r1 = 1.5 + u * rp.maxR;
      const r2 = Math.max(0.8, r1 * 0.52);
      const a1 = (0.48 * (1 - u)).toFixed(2);
      ctx.strokeStyle = `rgba(218, 246, 255, ${a1})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(rp.wx | 0, rp.wy | 0, r1, r1 * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (u > 0.22) {
        ctx.strokeStyle = `rgba(235, 252, 255, ${(0.32 * (1 - u)).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(rp.wx | 0, rp.wy | 0, r2, r2 * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 1b. Detalhes planos no solo (pegadas na areia/lama, cardumes na água rasa e pontos de escavação brilhantes)
    if (mode === 'EXPLORE' && moveState.moving) prewarmAdjacentChunkSurface(px, py, state.player.dir);
    const actors = overworldActorsPool;
    actors.length = 0;

    // Helper 60 FPS para renderizar tremor, flash de impacto e barra discreta de vida em pedras, fósseis e veios de âmbar
    const drawBreakableWithFx = (spr, dx, dy, mineRec, barX, barY, isAmberBar = false) => {
      const shakeX = mineRec && mineRec.shakeT > 0
        ? Math.round(Math.sin(animTick * 56) * 2.8 * (mineRec.shakeT / 0.28))
        : 0;
      ctx.drawImage(spr, dx + shakeX, dy);
      if (mineRec && mineRec.flashT > 0) {
        const wSpr = getWhiteSprite(spr);
        ctx.save();
        ctx.globalAlpha = Math.min(0.72, (mineRec.flashT / 0.13) * 0.72);
        ctx.drawImage(wSpr, dx + shakeX, dy);
        ctx.restore();
      }
      if (mineRec && mineRec.hits > 0 && mineRec.hits < mineRec.maxHits) {
        const bw = 26;
        const hpRatio = Math.max(0.08, (mineRec.maxHits - mineRec.hits) / mineRec.maxHits);
        // Posiciona a barra acima do topo do objeto (afastada dos pés do Explorador)
        const topBarY = Math.min(barY - 8, dy - 8);
        ctx.fillStyle = 'rgba(16, 20, 22, 0.88)';
        ctx.fillRect(barX - 1, topBarY - 1, bw + 2, 5);
        ctx.fillStyle = isAmberBar ? '#F4C64E' : '#E69B38';
        ctx.fillRect(barX, topBarY, Math.round(bw * hpRatio), 3);
      }
    };

    for (const ch of activeChunks) {
      const chWx = ch.cx * chunkPx;
      const chWy = ch.cy * chunkPx;
      if (chWx + chunkPx < camX - 580 || chWx > camX + viewW + 580 || chWy + chunkPx < camY - 360 || chWy > camY + viewH + 360) continue;
      for (const p of ch.props) {
        const sx = p.tx * TILE_SIZE;
        const sy = p.ty * TILE_SIZE;
        // Culling justo por categoria: margem ampla só para montanhas e grandes estruturas; enxuta para flora/props comuns
        const isLargePropCull = CAMP_LARGE_CULL_KINDS.has(p.kind);
        const mxCull = isLargePropCull ? 580 : 128;
        const myTopCull = isLargePropCull ? 360 : 144;
        const myBotCull = isLargePropCull ? 340 : 144;
        if (sx < camX - mxCull || sx > camX + viewW + mxCull || sy < camY - myTopCull || sy > camY + viewH + myBotCull) continue;

        if (p.kind === 'camp_blocker' || p.kind === 'mountain_blocker' || p.kind === 'canion_montanha_blocker' || p.kind === 'canion_arco_blocker') continue;
        if (p.kind === 'footprints') {
          const spr = getNaturePropSprite('footprints', p.v, p.theme);
          ctx.drawImage(spr, sx, sy);
          continue;
        }
        if (p.kind === 'fish_spot') {
          const spr = getNaturePropSprite('fish_spot', p.v, p.theme);
          const bob = Math.round(Math.sin(animTick * 3.8 + p.tx + p.ty) * 1.6);
          ctx.drawImage(spr, sx + bob, sy);
          const spPulse = 0.5 + 0.5 * Math.sin(animTick * 4.8 + p.tx * 2);
          if (spPulse > 0.55) {
            ctx.fillStyle = '#E8FCFF';
            ctx.fillRect(sx + 15 + bob, sy + 12, 2, 2);
          }
          continue;
        }
        if (p.kind === 'hot_spring') {
          if (state.started && Math.hypot(px - p.tx, py - p.ty) < 8.5) discoverPoiAt('hot_spring', p.tx, p.ty);
          const spr = getNaturePropSprite('hot_spring', 0, p.theme);
          ctx.drawImage(spr, sx - Math.round((spr.width - TILE_SIZE) / 2), sy - Math.round((spr.height - TILE_SIZE) / 2));
          // Vapor suave subindo continuamente da Fonte Termal
          for (let sv = 0; sv < 3; sv++) {
            const vp = (animTick * 0.65 + sv * 0.33 + p.tx * 0.2) % 1;
            const vx = Math.round(sx + 8 + sv * 8 + Math.sin(animTick * 2.2 + sv * 2) * 3);
            const vy = Math.round(sy + 14 - vp * 16);
            ctx.fillStyle = `rgba(232, 252, 255, ${(0.52 * (1 - vp)).toFixed(2)})`;
            ctx.fillRect(vx, vy, 3, 3);
          }
          continue;
        }
        if (p.kind === 'amber_crater') {
          if (state.started && Math.hypot(px - p.tx, py - p.ty) < 8.5) discoverPoiAt('amber_crater', p.tx, p.ty);
          const spr = getNaturePropSprite('amber_crater', p.v, p.theme);
          const mineRec = mineProgressMap.get(`${p.tx},${p.ty}`);
          drawBreakableWithFx(
            spr,
            sx - Math.round((spr.width - TILE_SIZE) / 2),
            sy - Math.round((spr.height - TILE_SIZE) / 2),
            mineRec, sx + 3, sy - 4, true
          );
          continue;
        }
        if (p.kind === 'village_blocker' || p.kind === 'mountain_blocker' || p.kind === 'canion_montanha_blocker' || p.kind === 'canion_arco_blocker') continue;
        if (p.kind === 'totem_clue') {
          const stT = getTotemPuzzleState(p.puzzleId, p.solution);
          ctx.fillStyle = '#3B342E';
          ctx.fillRect(sx + 2, sy + 7, 28, 18);
          ctx.fillStyle = '#7C7268';
          ctx.fillRect(sx + 3, sy + 8, 26, 16);
          ctx.fillStyle = stT.solved ? '#4C5A3D' : '#584E45';
          ctx.fillRect(sx + 4, sy + 10, 24, 12);
          const sol = p.solution || [0, 1, 2];
          drawTotemSymbolPx(sol[0], sx + 8, sy + 16, 1);
          drawTotemSymbolPx(sol[1], sx + 16, sy + 16, 1);
          drawTotemSymbolPx(sol[2], sx + 24, sy + 16, 1);
          continue;
        }
        if (p.kind === 'totem_pillar' || p.kind === 'totem_pedestal') {
          const stT = getTotemPuzzleState(p.puzzleId, p.solution);
          actors.push({
            y: sy + 28,
            shadow: [sx + 16, sy + 28, p.kind === 'totem_pedestal' ? 14 : 11, 4, 0, true, 0.28],
            draw: () => {
              if (p.kind === 'totem_pillar') {
                const sym = stT.symbols[p.totemIndex || 0] || 0;
                ctx.fillStyle = '#2A2522';
                ctx.fillRect(sx + 5, sy - 8, 22, 37);
                ctx.fillStyle = stT.solved ? '#9E9688' : '#7C7268';
                ctx.fillRect(sx + 6, sy - 7, 20, 35);
                ctx.fillStyle = '#B8AE9E';
                ctx.fillRect(sx + 6, sy - 7, 20, 4);
                ctx.fillStyle = '#221E1B';
                ctx.fillRect(sx + 8, sy + 1, 16, 16);
                drawTotemSymbolPx(sym, sx + 16, sy + 9, 1);
                if (stT.solved) {
                  ctx.fillStyle = 'rgba(255, 228, 120, 0.28)';
                  ctx.fillRect(sx + 6, sy - 7, 20, 35);
                }
              } else {
                const pulseP = 0.5 + 0.5 * Math.sin(animTick * 4.5);
                ctx.fillStyle = '#2A2522';
                ctx.fillRect(sx + 3, sy + 2, 26, 27);
                ctx.fillStyle = '#8A8074';
                ctx.fillRect(sx + 4, sy + 3, 24, 25);
                ctx.fillStyle = '#B5AA9C';
                ctx.fillRect(sx + 4, sy + 3, 24, 5);
                if (stT.solved) {
                  ctx.fillStyle = `rgba(255, 224, 96, ${(0.65 + pulseP * 0.35).toFixed(2)})`;
                  ctx.fillRect(sx + 9, sy + 8, 14, 8);
                  ctx.fillStyle = '#FFFFFF';
                  ctx.fillRect(sx + 13, sy + 10, 6, 4);
                } else {
                  ctx.fillStyle = '#3C352F';
                  ctx.fillRect(sx + 9, sy + 9, 14, 6);
                }
              }
            }
          });
          continue;
        }
        if (p.kind === 'dig_spot') {
          const spr = getNaturePropSprite('dig_spot', p.v, p.theme);
          const mineRec = mineProgressMap.get(`${p.tx},${p.ty}`);
          const dxS = sx + Math.round((TILE_SIZE - spr.width) / 2);
          const dyS = sy + Math.round((TILE_SIZE - spr.height) / 2);
          drawBreakableWithFx(spr, dxS, dyS, mineRec, sx + 3, sy - 4, false);
          // Brilho cintilante dourado indicando ponto de escavação interativo
          const pulse = 0.5 + 0.5 * Math.sin(animTick * 5.2 + p.tx * 1.7 + p.ty * 1.3);
          const gx = sx + 16;
          const gy = sy + 17;
          ctx.fillStyle = `rgba(255, 224, 108, ${(0.28 + pulse * 0.48).toFixed(2)})`;
          ctx.fillRect(gx - 4, gy, 9, 1);
          ctx.fillRect(gx, gy - 4, 1, 9);
          if (pulse > 0.45) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(gx, gy, 1, 1);
            const spX = sx + 11 + Math.round(Math.sin(animTick * 3 + p.tx) * 5);
            const spY = sy + 12 - Math.round(pulse * 5);
            ctx.fillStyle = '#FFF3A8';
            ctx.fillRect(spX, spY, 2, 2);
          }
          continue;
        }

        const isTreeProp = SWAY_TREES.has(p.kind);
        const isLowFloraProp = LOW_FLORA_SET.has(p.kind);
        const isRockOrLogProp = p.kind === 'boulder' || p.kind === 'river_rock' || p.kind === 'small_rock' || p.kind === 'fallen_log' || p.kind === 'stump' || p.kind === 'mistico_cristal' || p.kind === 'mistico_ametista' || p.kind === 'mistico_tronco' || p.kind === 'mangue_raizes' || p.kind === 'mangue_tronco';
        const isMountainProp = p.kind === 'mountain' || p.kind === 'canion_montanha';
        const isBiomeFossilOrArch = p.kind === 'canion_arco' || p.kind === 'canion_fossil_cranio' || p.kind === 'canion_fossil_costelas';
        const isCustomBiomeProp = BIOME_PROP_KINDS.has(p.kind);
        const isVillageProp = p.kind === 'village_prop';
        const isAmberNugget = p.kind === 'amber_nugget';
        const isCampBuilding = p.kind === 'camp_cabin' || p.kind === 'camp_clinic' || p.kind === 'camp_lab' || p.kind === 'camp_shop';
        const isCampTent = p.kind === 'tenda_grande' || p.kind === 'camp_tent' || p.kind === 'camp_tent_small';
        const isCampLamp = p.kind === 'poste_lanterna' || p.kind === 'camp_lamp';
        const isNewCrateBarrelProp = p.kind === 'prop_crate_single' || p.kind === 'prop_crate_stack' || p.kind === 'prop_barrel_single' || p.kind === 'prop_barrel_pair' || p.kind === 'prop_mixed_stack';
        const isCampDecor = isNewCrateBarrelProp || p.kind === 'camp_crates' || p.kind === 'camp_barrels' || p.kind === 'camp_firewood' || p.kind === 'camp_sign' || p.kind === 'camp_fire_out' || p.kind === 'camp_incubator' || p.kind === 'camp_feeder' || p.kind === 'camp_board';
        const isCampFireLit = p.kind === 'camp_fire_lit';
        const isFieldObj = p.kind === 'amber_node' || p.kind === 'amber_rock' || p.kind === 'amber_nugget' || p.kind === 'nest';
        const boulderSlot = p.kind === 'boulder' ? ((Math.abs((p.tx * 7 + p.ty * 13 + (p.v || 0)) | 0)) % 3) : 0;
        const customBiomeSpr = isCustomBiomeProp ? getBiomePropSprite(p.kind, p.tx, p.ty) : null;
        const plantSpr = customBiomeSpr && (isTreeProp || isLowFloraProp || isRockOrLogProp)
          ? customBiomeSpr
          : (isTreeProp || isLowFloraProp || isRockOrLogProp)
            ? (p.kind === 'boulder' && boulderSlot !== 0
                ? getNaturePropSprite('boulder', boulderSlot + ((p.tx + p.ty) & 1) * 3, p.theme || 'valley')
                : getPlantPropVariant(p.kind, p.v || 0, p.theme || 'valley', p.tx, p.ty))
            : null;
        const mountainSpr = isMountainProp
          ? (p.kind === 'canion_montanha' ? customBiomeSpr : getMountainPropVariant(p.v || 0, p.theme || 'valley', p.tx, p.ty))
          : null;
        const villageSpr = isVillageProp ? getVillagePropPngCanvas(p.png, p.theme || 'valley', p.groundTile) : null;
        const fieldSpr = isFieldObj ? getNaturePropSprite(p.kind, p.v || 0, p.theme || 'valley') : null;
        const campSpr = (isCampBuilding || isCampTent || isCampLamp || isCampDecor || isCampFireLit)
          ? getNaturePropSprite(p.kind, p.v || 0, 'valley')
          : null;
        // Pivot da base: montanhas/vilas em sy+28..30 (Y-sorting natural ao passar por trás do topo); postes em sy+28; fogueira com caldeirão em sy+22
        const floraOff = (isLowFloraProp || p.kind === 'mistico_arvore_1' || p.kind === 'mistico_arvore_2' || p.kind === 'mangue_arvore_1' || p.kind === 'mangue_arvore_2' || p.kind === 'mangue_nenufar') ? getLowFloraOrganicOffset(p.kind, p.tx, p.ty) : { jx: 0, jy: 0 };
        const lampFootX = sx + Math.round((TILE_SIZE - (campSpr ? campSpr.width : 19)) / 2) + 6;
        const propSortY = p.kind === 'mangue_nenufar'
          ? (sy + 6)
          : (plantSpr && plantSpr._groundMat)
          ? (sy + 14 + floraOff.jy)
          : isAmberNugget
            ? (sy + 22)
            : (p.kind === 'canion_fossil_cranio' || p.kind === 'canion_fossil_costelas')
              ? (sy + 27)
              : isVillageProp
                ? ((villageSpr && villageSpr.width > 64) ? (sy + 30) : (sy + 28))
                : (isMountainProp || p.kind === 'canion_arco')
                  ? (sy + 29)
                  : isCampLamp
                    ? (sy + 28)
                    : (isCampBuilding || isCampTent)
                      ? (sy + 30)
                      : isCampFireLit
                        ? (sy + 22)
                        : (sy + 28 + floraOff.jy);

        const propShadow = (isTreeProp || isLowFloraProp || p.kind === 'mangue_nenufar' || p.kind === 'mangue_raizes' || p.kind === 'mangue_tronco')
          ? null
          : (p.kind === 'canion_fossil_cranio' || p.kind === 'canion_fossil_costelas')
          ? (customBiomeSpr
              ? [sx + 16, sy + 27, Math.max(10, Math.round(customBiomeSpr.width * 0.38)), 3.2, 0, true, 0.14]
              : null)
          : (p.kind === 'canion_arco' && customBiomeSpr)
            ? [sx + 16, sy + 28, Math.max(14, Math.round((customBiomeSpr._baseHalfW || Math.round(customBiomeSpr.width * 0.36)) * 0.82)), 4.2, 0, true, 0.18]
            : isVillageProp && villageSpr
          ? (NO_ELLIPSE_SHADOW_VILLAGE_PNGS.has(p.png)
              ? null
              : [
                  sx + 16,
                  sy + 29,
                  Math.max(9, Math.round(villageSpr.width * 0.38)),
                  Math.max(3.2, Math.min(6.5, Math.round(villageSpr.height * 0.065))),
                  0,
                  true,
                  0.18
                ])
          : isAmberNugget
            ? [sx + 16, sy + 24, 6, 2.0, 0, true, 0.18]
            : isMountainProp && mountainSpr
          ? [
              sx + 16,
              sy + 28,
              Math.max(14, Math.round((mountainSpr._baseHalfW || Math.round(mountainSpr.width * 0.34)) * 0.84)),
              Math.max(3.0, Math.min(5.5, Math.round(mountainSpr.height * 0.025))),
              0,
              true,
              0.18
            ]
          : isRockOrLogProp && plantSpr
              ? [
                  sx + 16,
                  sy + (p.kind === 'stump' ? 27 : 28),
                  Math.max(8, Math.min(26, Math.round(plantSpr.width * 0.40))),
                  p.kind === 'stump' ? 3.8 : Math.max(3.2, Math.round(plantSpr.height * 0.13)),
                  0,
                  true,
                  0.18
                ]
              : (isCampBuilding || isCampTent)
                  ? null
                    : isCampLamp
                      ? [lampFootX, sy + 29, 7.5, 3.0, 0, true, 0.18]
                      : isCampFireLit && campSpr
                        ? [sx + 16, sy + 22, 18, 4.8, 0, true, 0.16]
                        : (isNewCrateBarrelProp && campSpr)
                          ? [
                              sx + 16,
                              sy + 29,
                              Math.max(8, Math.round(campSpr.width * 0.39)),
                              Math.max(3.2, Math.round(campSpr.height * 0.12)),
                              0,
                              true,
                              0.18
                            ]
                          : (isCampDecor && campSpr)
                            ? [
                                p.kind === 'camp_sign' ? (sx + 15) : p.kind === 'camp_feeder' ? (sx + 32) : (sx + 16),
                                sy + (p.kind === 'camp_fire_out' ? 27 : 29),
                                p.kind === 'camp_sign'
                                  ? 8.5
                                  : p.kind === 'camp_feeder'
                                    ? 27
                                    : p.kind === 'camp_incubator'
                                      ? 15
                                      : p.kind === 'camp_board'
                                        ? 18
                                        : p.kind === 'camp_fire_out'
                                          ? 18
                                          : p.kind === 'camp_barrels'
                                            ? 16
                                            : p.kind === 'camp_firewood'
                                              ? 15
                                              : Math.max(12, Math.round(campSpr.width * 0.38)),
                                p.kind === 'camp_sign' ? 3.2 : p.kind === 'camp_fire_out' ? 4.8 : p.kind === 'camp_feeder' ? 5.2 : 4.2,
                                0,
                                true,
                                0.18
                              ]
                            : fieldSpr
                              ? [
                                  sx + 16,
                                  sy + 28,
                                  Math.max(7, Math.round(fieldSpr.width * 0.38)),
                                  Math.max(2.4, Math.round(fieldSpr.height * 0.12)),
                                  0,
                                  true,
                                  0.18
                                ]
                              : null;

        actors.push({
          y: propSortY,
          shadow: propShadow,
          draw: () => {
            if (p.kind === 'struct') {
              ctx.drawImage(getObjectTile(p.tile, frame), sx, sy - 2);
            } else if (p.kind === 'amber_node' || p.kind === 'amber_rock') {
              const aSpr = fieldSpr || getNaturePropSprite(p.kind, p.v || 0, p.theme || 'canyon');
              const glow = 0.20 + Math.sin(animTick * 4 + p.tx + p.ty) * 0.09;
              pixelEllipse(ctx, sx + 16, sy + 27, Math.max(8, Math.round(aSpr.width * 0.44)), 3.2, `rgba(246, 198, 86, ${glow.toFixed(2)})`);
              const mineRec = mineProgressMap.get(`${p.tx},${p.ty}`);
              drawBreakableWithFx(
                aSpr,
                sx + Math.round((TILE_SIZE - aSpr.width) / 2),
                sy + 29 - aSpr.height,
                mineRec, sx + 3, sy - 4, true
              );
            } else if (isLowFloraProp) {
              const spr = plantSpr;
              const dw = spr.width;
              const dh = spr.height;
              const ox = Math.round((TILE_SIZE - dw) / 2) + floraOff.jx;
              const oy = TILE_SIZE - dh + (spr._groundMat ? 0 : 1) + floraOff.jy;
              if (spr._groundMat) {
                ctx.drawImage(spr, sx + ox, sy + oy);
              } else {
                const distP = Math.hypot(px - p.tx, py - p.ty);
                const nearP = distP < 1.18;
                const stealthNear = nearP && explorerState.isStealth();
                const rustle = nearP
                  ? Math.sin(animTick * (stealthNear ? 12 : 18) + p.tx) * (stealthNear ? 2.4 : 1.6) + (stealthNear ? (px < p.tx ? 1 : -1) : 0)
                  : Math.sin(animTick * 2.1 + p.tx * 0.7 + p.ty * 0.5) * 0.8;
                const sway = Math.round(rustle);
                const splitH = Math.max(5, Math.round(dh * 0.58));
                ctx.drawImage(spr, 0, 0, dw, splitH, sx + ox + sway, sy + oy, dw, splitH);
                ctx.drawImage(spr, 0, splitH, dw, dh - splitH, sx + ox, sy + oy + splitH, dw, dh - splitH);
              }
            } else if (isTreeProp) {
              const spr = plantSpr;
              const dw = spr.width;
              const dh = spr.height;
              const chopRec = chopProgressMap.get(`${p.tx},${p.ty}`);
              const chopShake = chopRec && chopRec.shakeT > 0
                ? Math.round(Math.sin(animTick * 48) * 3.2 * (chopRec.shakeT / 0.36))
                : 0;
              const windAmp = p.kind === 'tree_palm' ? 1.6 : 1.0;
              const windFreq = p.kind === 'tree_palm' ? 1.8 : 1.35;
              const sway = (p.kind === 'tree_dead' ? 0 : Math.round(Math.sin(animTick * windFreq + p.tx * 0.9 + p.ty * 0.5) * windAmp)) + chopShake;
              const ox = Math.round((TILE_SIZE - dw) / 2) + floraOff.jx;
              const oy = TILE_SIZE - dh + 3 + floraOff.jy;
              const splitH = Math.round(dh * (p.kind === 'tree_palm' ? 0.56 : 0.66));
              const canopyLeft = sx + ox - 8;
              const canopyRight = sx + ox + dw + 8;
              const canopyTop = sy + oy - 6;
              const treeFadeFor = (entX, entY) => entY < propSortY - 2 && entY > canopyTop && entX >= canopyLeft && entX <= canopyRight;
              const playerBehindTree = dh >= 44 && treeFadeFor(px * TILE_SIZE + 16, py * TILE_SIZE + 28);
              const compBehindTree = dh >= 44 && Boolean(getActiveLeadCompanion()) && treeFadeFor(companion.x * TILE_SIZE + 16, companion.y * TILE_SIZE + 28);
              if (playerBehindTree || compBehindTree) {
                ctx.save();
                ctx.globalAlpha = 0.55;
                ctx.drawImage(spr, 0, 0, dw, splitH, sx + ox + sway, sy + oy, dw, splitH);
                ctx.drawImage(spr, 0, splitH, dw, dh - splitH, sx + ox + Math.round(chopShake * 0.4), sy + oy + splitH, dw, dh - splitH);
                ctx.restore();
              } else {
                ctx.drawImage(spr, 0, 0, dw, splitH, sx + ox + sway, sy + oy, dw, splitH);
                ctx.drawImage(spr, 0, splitH, dw, dh - splitH, sx + ox + Math.round(chopShake * 0.4), sy + oy + splitH, dw, dh - splitH);
              }
              if (chopRec && chopRec.hits > 0) {
                const bw = 28;
                const bx = sx + 2;
                const by = sy + 2;
                ctx.fillStyle = 'rgba(16, 20, 22, 0.88)';
                ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
                ctx.fillStyle = '#E6A832';
                ctx.fillRect(bx, by, Math.round(bw * (chopRec.hits / chopRec.maxHits)), 4);
              }
            } else if (isRockOrLogProp) {
              const spr = plantSpr;
              const mineRec = BREAKABLE_RESOURCE_PROPS.has(p.kind) ? mineProgressMap.get(`${p.tx},${p.ty}`) : null;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = Math.round(TILE_SIZE - spr.height - (p.kind === 'stump' ? 2 : p.kind === 'fallen_log' ? 0 : 1));
              if (mineRec) {
                drawBreakableWithFx(spr, sx + ox, sy + oy, mineRec, sx + 3, sy - 5, false);
              } else {
                const chopRec = CHOPPABLE_PROPS.has(p.kind) ? chopProgressMap.get(`${p.tx},${p.ty}`) : null;
                const shakeX = chopRec && chopRec.shakeT > 0 ? Math.round(Math.sin(animTick * 46) * 2.5) : 0;
                ctx.drawImage(spr, sx + ox + shakeX, sy + oy);
                if (chopRec && chopRec.hits > 0) {
                  const bw = 28;
                  ctx.fillStyle = 'rgba(16, 20, 22, 0.88)';
                  ctx.fillRect(sx + 1, sy - 4, bw + 2, 6);
                  ctx.fillStyle = '#E6A832';
                  ctx.fillRect(sx + 2, sy - 3, Math.round(bw * (chopRec.hits / chopRec.maxHits)), 4);
                }
              }
            } else if (isCampBuilding) {
              const spr = campSpr;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              // Base real 0px de margem inferior pousada firmemente sobre a sombra de contato (sy+29)
              const oy = 30 - spr.height;
              ctx.drawImage(spr, sx + ox, sy + oy);
              // Fumaça animada suave saindo da chaminé de pedra à esquerda da Cabana Principal (proporcional à escala +24%)
              if (p.kind === 'camp_cabin') {
                const chimX = spr._pngCamp ? Math.round(spr.width * 0.19) : 100;
                for (let si = 0; si < 3; si++) {
                  const sp = (animTick * 0.42 + si * 0.33) % 1;
                  const smx = Math.round(sx + ox + chimX + Math.sin(animTick * 1.4 + si * 2.1) * 3 + sp * 7);
                  const smy = Math.round(sy + oy + 7 - sp * 18);
                  const sz = Math.max(2, Math.round(3 + sp * 3));
                  ctx.fillStyle = `rgba(232, 236, 240, ${(0.44 * (1 - sp)).toFixed(2)})`;
                  ctx.fillRect(smx - (sz >> 1), smy - (sz >> 1), sz, sz);
                }
              }
            } else if (isCampTent) {
              const spr = campSpr;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = 30 - spr.height;
              ctx.drawImage(spr, sx + ox, sy + oy);
            } else if (p.kind === 'camp_fire_lit') {
              const spr = campSpr;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              // Base real 0px de margem inferior pousada em sy+23 dentro da sombra de contato
              const oy = 23 - spr.height;
              const coldAura = Math.max(weatherState.snowIntensity || 0, weatherState.blizzardIntensity || 0);
              if (coldAura > 0.12) {
                const warmR = Math.round(24 + coldAura * 12 + Math.sin(animTick * 4.5 + p.tx) * 2);
                const wSpr = getColdWarmAuraSprite();
                ctx.globalAlpha = coldAura;
                ctx.drawImage(wSpr, sx + 16 - warmR, sy + 18 - warmR, warmR * 2, warmR * 2);
                ctx.globalAlpha = 1;
              }
              const pulse = 0.12 + 0.05 * Math.sin(animTick * 8);
              pixelEllipse(ctx, sx + 16, sy + 19, 12, 4, `rgba(255, 162, 54, ${pulse.toFixed(2)})`);
              ctx.drawImage(spr, sx + ox, sy + oy);
              // Brasas e vapor discreto subindo da fogueira com caldeirão
              const eY = sy + oy + 18 - Math.round((animTick * 14) % 14);
              ctx.fillStyle = frame ? '#FFE488' : '#FFA636';
              ctx.fillRect(sx + 15 + Math.round(Math.sin(animTick * 6) * 3), eY, 2, 2);
              const sp = (animTick * 0.72) % 1;
              ctx.fillStyle = `rgba(238, 246, 242, ${(0.42 * (1 - sp)).toFixed(2)})`;
              ctx.fillRect(Math.round(sx + 15 + Math.sin(animTick * 3) * 2), Math.round(sy + oy + 12 - sp * 10), 2, 2);
            } else if (isCampLamp) {
              const spr = campSpr;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              // Pivot exato no último pixel visível da base de poste_lanterna.png (y=43) pousado em sy+28 dentro da sombra de contato
              const oy = 29 - spr.height;
              ctx.drawImage(spr, sx + ox, sy + oy);
              const lPulse = 0.20 + 0.08 * Math.sin(animTick * 6 + p.tx);
              pixelEllipse(ctx, sx + ox + 13, sy + oy + 15, 10, 10, `rgba(255, 224, 130, ${lPulse.toFixed(2)})`);
            } else if (isVillageProp && villageSpr) {
              const spr = villageSpr;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = 30 - spr.height;
              if (p.light) {
                const coldAura = Math.max(weatherState.snowIntensity || 0, weatherState.blizzardIntensity || 0);
                if (coldAura > 0.12) {
                  // Aura quente discreta nas fogueiras e braseiros das vilas durante neve/nevasca
                  const warmR = Math.round(24 + coldAura * 12 + Math.sin(animTick * 4.5 + p.tx) * 2);
                  const wSpr = getColdWarmAuraSprite();
                  ctx.globalAlpha = coldAura;
                  ctx.drawImage(wSpr, sx + 16 - warmR, sy + 18 - warmR, warmR * 2, warmR * 2);
                  ctx.globalAlpha = 1;
                }
                const vPulse = 0.10 + 0.04 * Math.sin(animTick * 7 + p.tx + p.ty);
                pixelEllipse(ctx, sx + 16, sy + 24, Math.min(14, Math.round(spr.width * 0.35)), 4, `rgba(255, 168, 56, ${vPulse.toFixed(2)})`);
              }
              ctx.drawImage(spr, sx + ox, sy + oy);
              if (p.light) {
                const eY = sy + oy + Math.round(spr.height * 0.35) - Math.round((animTick * 12 + p.tx * 5) % 12);
                ctx.fillStyle = frame ? '#FFE488' : '#FFA636';
                ctx.fillRect(sx + 15 + Math.round(Math.sin(animTick * 5 + p.tx) * 2.5), eY, 2, 2);
              }
            } else if (isAmberNugget) {
              const aSpr = fieldSpr || getNaturePropSprite('amber_node', 0, p.theme || 'valley');
              const ox = Math.round((TILE_SIZE - aSpr.width) / 2);
              const oy = 25 - aSpr.height;
              const pulseN = 0.22 + 0.12 * Math.sin(animTick * 5.2 + p.tx + p.ty);
              ctx.drawImage(aSpr, sx + ox, sy + oy);
              if (pulseN > 0.28) {
                ctx.fillStyle = '#FFF6BE';
                ctx.fillRect(sx + 15, sy + oy + 2, 2, 2);
              }
            } else if (p.kind === 'nest') {
              const spr = fieldSpr || getNaturePropSprite('nest', p.v, p.theme);
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = 29 - spr.height;
              ctx.drawImage(spr, sx + ox, sy + oy);
              if (p.hasGoldenEgg) {
                const gp = 0.5 + 0.5 * Math.sin(animTick * 5.5 + p.tx * 1.3 + p.ty);
                const gx = sx + 16 + Math.round(Math.sin(animTick * 2.2 + p.tx) * 2.5);
                const gy = sy + oy + 3 - Math.round(gp * 3);
                ctx.fillStyle = `rgba(255, 232, 118, ${(0.45 + gp * 0.5).toFixed(2)})`;
                ctx.fillRect(gx - 2, gy, 5, 1);
                ctx.fillRect(gx, gy - 2, 1, 5);
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(gx, gy, 1, 1);
              }
            } else if (p.kind === 'mangue_nenufar' && customBiomeSpr) {
              // Garante que o nenúfar só seja desenhado em tile inteiramente de água (todos os 8 vizinhos também de água)
              let allWater = true;
              for (let dyN = -1; dyN <= 1 && allWater; dyN++) {
                for (let dxN = -1; dxN <= 1; dxN++) {
                  const tc = getWorldTileData(p.tx + dxN, p.ty + dyN);
                  if (!tc || !tc.water) { allWater = false; break; }
                }
              }
              if (allWater) {
                const spr = customBiomeSpr;
                const ox = Math.round((TILE_SIZE - spr.width) / 2) + floraOff.jx;
                const oy = Math.round((TILE_SIZE - spr.height) / 2) + floraOff.jy;
                ctx.drawImage(spr, sx + ox, sy + oy);
              }
            } else if (isBiomeFossilOrArch && customBiomeSpr) {
              const spr = customBiomeSpr;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = (p.kind === 'canion_arco' ? 30 : 28) - spr.height;
              ctx.drawImage(spr, sx + ox, sy + oy);
            } else if (isMountainProp && mountainSpr) {
              const spr = mountainSpr;
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              // Alinhado pela base real da rocha (_footY pós-trim) assentada firmemente na sombra em sy+28
              const footY = spr._footY || spr.height;
              const oy = 30 - footY;
              ctx.drawImage(spr, sx + ox, sy + oy);
            } else if (isCampDecor) {
              const spr = campSpr;
              const ox = p.kind === 'camp_feeder'
                ? Math.round((TILE_SIZE * 2 - spr.width) / 2)
                : Math.round((TILE_SIZE - spr.width) / 2);
              // Base real 0px de margem inferior pousada firmemente sobre a sombra de contato
              const oy = p.kind === 'camp_fire_out' ? (28 - spr.height) : (29 - spr.height);
              ctx.drawImage(spr, sx + ox, sy + oy);
              if (p.kind === 'camp_incubator' && state.campIncubator?.activeEgg) {
                const e = state.campIncubator.activeEgg;
                if (e.remainingSec > 0) {
                  const pct = e.totalSec > 0 ? Math.max(0, Math.min(1, (e.totalSec - e.remainingSec) / e.totalSec)) : 1;
                  const bx = sx + 3;
                  const by = sy + oy - 7;
                  ctx.fillStyle = 'rgba(16, 20, 22, 0.88)';
                  ctx.fillRect(bx - 1, by - 1, 28, 6);
                  ctx.fillStyle = e.golden ? '#FFE066' : '#5CE08C';
                  ctx.fillRect(bx, by, Math.max(1, Math.round(26 * pct)), 4);
                } else {
                  const bobE = Math.round(Math.sin(animTick * 5.2) * 2.5);
                  const ex = sx + 16;
                  const ey = sy + oy - 10 + bobE;
                  ctx.fillStyle = '#1E1608';
                  ctx.fillRect(ex - 4, ey - 5, 8, 10);
                  ctx.fillRect(ex - 5, ey - 3, 10, 6);
                  ctx.fillStyle = e.golden ? '#FFE066' : '#FFF4C8';
                  ctx.fillRect(ex - 3, ey - 4, 6, 8);
                  ctx.fillRect(ex - 4, ey - 2, 8, 4);
                  ctx.fillStyle = '#FFFFFF';
                  ctx.fillRect(ex - 2, ey - 3, 2, 2);
                }
              } else if (p.kind === 'camp_feeder' && state.campFeeder?.food > 0) {
                const fPct = Math.max(0, Math.min(1, state.campFeeder.food / (state.campFeeder.maxFood || 100)));
                const bx = sx + 18;
                const by = sy + oy - 6;
                ctx.fillStyle = 'rgba(16, 20, 22, 0.86)';
                ctx.fillRect(bx - 1, by - 1, 30, 5);
                ctx.fillStyle = fPct >= 0.5 ? '#6CE394' : '#F2B844';
                ctx.fillRect(bx, by, Math.max(1, Math.round(28 * fPct)), 3);
              } else if (p.kind === 'camp_board' && hasClaimableBoardTask()) {
                const bobB = Math.round(Math.sin(animTick * 5.4) * 2);
                const qx = sx + 16;
                const qy = sy + oy - 11 + bobB;
                ctx.fillStyle = '#1C1408';
                ctx.fillRect(qx - 5, qy - 6, 10, 12);
                ctx.fillStyle = '#FFE066';
                ctx.fillRect(qx - 4, qy - 5, 8, 10);
                ctx.fillStyle = '#2B1606';
                ctx.fillRect(qx - 1, qy - 3, 2, 4);
                ctx.fillRect(qx - 1, qy + 2, 2, 2);
              }
            } else {
              const spr = getNaturePropSprite(p.kind, p.v, p.theme);
              const mineRec = BREAKABLE_RESOURCE_PROPS.has(p.kind) ? mineProgressMap.get(`${p.tx},${p.ty}`) : null;
              if (mineRec) {
                const ox = Math.round((TILE_SIZE - spr.width) / 2);
                const oy = 29 - spr.height;
                drawBreakableWithFx(spr, sx + ox, sy + oy, mineRec, sx + 3, sy - 5, p.kind === 'amber_rock');
              } else {
                const ox = Math.round((TILE_SIZE - spr.width) / 2);
                const oy = 29 - spr.height;
                ctx.drawImage(spr, sx + ox, sy + oy);
              }
            }
          }
        });
      }
    }

    // 2b. Pegadas temporárias proporcionais ao estágio (Filhote, Jovem, Adulto/Alfa) deixadas na neve, areia, terra e lama
    for (const tr of dynamicTracks) {
      if (tr.x < camX - 28 || tr.x > camX + viewW + 28 || tr.y < camY - 28 || tr.y > camY + viewH + 28) continue;
      const life = Math.max(0, 1 - tr.t / tr.dur);
      const baseAlpha = tr.snow ? 0.42 : tr.grass ? 0.22 : 0.30;
      const alpha = life * baseAlpha;
      const r = Math.max(1.6, Math.round(2.0 * tr.scale));
      ctx.save();
      ctx.translate(Math.round(tr.x), Math.round(tr.y));
      ctx.rotate(tr.angle);
      if (tr.snow) {
        // Borda sutil de neve deslocada ao redor da pegada afundada
        ctx.fillStyle = `rgba(248, 253, 255, ${(life * 0.30).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 1, Math.max(2.2, r * 1.25), Math.max(1.8, r * 0.95), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(54, 82, 112, ${alpha.toFixed(2)})`;
      } else if (tr.grass) {
        // Pegada discreta na grama (sem elipse clara/mancha escura destacada sob o dino)
        ctx.fillStyle = tr.forest
          ? `rgba(22, 34, 16, ${alpha.toFixed(2)})`
          : `rgba(32, 44, 18, ${alpha.toFixed(2)})`;
      } else {
        ctx.fillStyle = `rgba(40, 28, 18, ${alpha.toFixed(2)})`;
      }
      if (tr.pred) {
        // Pegada tridáctila de terópode escalada do Filhote ao Adulto/Alfa
        const toeW = Math.max(2, Math.round(r * 1.05));
        const toeH = Math.max(1, Math.round(r * 0.46));
        ctx.fillRect(-r, -Math.max(1, r >> 1), r, Math.max(2, r));
        ctx.fillRect(0, -r, toeW, toeH);
        ctx.fillRect(1, -Math.max(1, toeH >> 1), Math.max(2, Math.round(r * 1.35)), toeH);
        ctx.fillRect(0, Math.max(1, r - toeH), toeW, toeH);
      } else {
        // Pegada arredondada firme de herbívoro/saurópode com marca frontal proporcional ao estágio
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(2, r * 1.18), Math.max(1.6, r * 0.88), 0, 0, Math.PI * 2);
        ctx.fill();
        if (tr.scale >= 1.25) {
          // Pequenas marcas dos cascos na frente para Jovens/Adultos/Alfas
          const toeSz = Math.max(1, Math.round(r * 0.34));
          ctx.fillRect(Math.round(r * 0.9), -Math.round(r * 0.55), toeSz, toeSz);
          ctx.fillRect(Math.round(r * 1.05), -Math.round(toeSz * 0.5), toeSz, toeSz);
          ctx.fillRect(Math.round(r * 0.9), Math.round(r * 0.25), toeSz, toeSz);
        }
      }
      ctx.restore();
    }

    // 2b-exp. Pegadas discretas do Explorador em areia, neve e terra/lama com fade out suave
    for (const tr of explorerTracks) {
      if (tr.x < camX - 16 || tr.x > camX + viewW + 16 || tr.y < camY - 16 || tr.y > camY + viewH + 16) continue;
      const life = Math.max(0, 1 - tr.t / tr.dur);
      const baseAlpha = tr.ground === 33 ? 0.38 : tr.ground === 19 ? 0.34 : tr.ground === 29 ? 0.28 : tr.ground === 11 ? 0.30 : 0.24;
      const alpha = Math.min(1, life * 1.35) * baseAlpha;
      if (alpha < 0.02) continue;
      const col = tr.ground === 33
        ? `rgba(76, 108, 138, ${alpha.toFixed(2)})`
        : tr.ground === 29
          ? `rgba(128, 96, 46, ${alpha.toFixed(2)})`
          : tr.ground === 11
            ? `rgba(116, 68, 36, ${alpha.toFixed(2)})`
            : tr.ground === 19
              ? `rgba(24, 38, 26, ${alpha.toFixed(2)})`
              : `rgba(84, 58, 32, ${alpha.toFixed(2)})`;
      ctx.fillStyle = col;
      const isHoriz = tr.dir === 'left' || tr.dir === 'right';
      if (isHoriz) {
        // Marca de bota horizontal (calcanhar + sola)
        const dirSign = tr.dir === 'right' ? 1 : -1;
        ctx.fillRect(tr.x - 2, tr.y - 1, 4, 3);
        if (tr.ground === 33) {
          ctx.fillStyle = `rgba(248, 253, 255, ${(life * 0.22).toFixed(2)})`;
          ctx.fillRect(tr.x - 2, tr.y - 2, 4, 1);
        }
        ctx.fillStyle = col;
        ctx.fillRect(tr.x + (dirSign > 0 ? 1 : -3), tr.y - 1, 2, 2);
      } else {
        // Marca de bota vertical (sola + calcanhar)
        ctx.fillRect(tr.x - 1, tr.y - 2, 3, 4);
        if (tr.ground === 33) {
          ctx.fillStyle = `rgba(248, 253, 255, ${(life * 0.22).toFixed(2)})`;
          ctx.fillRect(tr.x - 2, tr.y - 1, 1, 3);
        }
      }
    }

    // Decai tremor de árvores (Machado) e tremor/flash de impacto em pedras, fósseis e veios de âmbar (Picareta)
    if (mineBumpCooldown > 0) mineBumpCooldown = Math.max(0, mineBumpCooldown - dt);
    for (const rec of chopProgressMap.values()) {
      if (rec.shakeT > 0) rec.shakeT = Math.max(0, rec.shakeT - dt);
    }
    for (const rec of mineProgressMap.values()) {
      if (rec.shakeT > 0) rec.shakeT = Math.max(0, rec.shakeT - dt);
      if (rec.flashT > 0) rec.flashT = Math.max(0, rec.flashT - dt);
    }

    // 2c. Fogueira Portátil no mundo aberto (alternando entre acesa campfire_lit.png e apagada campfire_out.png conforme o estado!)
    if (state.activeCampfire) {
      const cfX = state.activeCampfire.x * TILE_SIZE;
      const cfY = state.activeCampfire.y * TILE_SIZE;
      const cfLit = state.activeCampfire.lit !== false;
      if (cfX >= camX - 48 && cfX <= camX + viewW + 48 && cfY >= camY - 48 && cfY <= camY + viewH + 48) {
        const cfSpr = getNaturePropSprite(cfLit ? 'camp_fire_lit' : 'camp_fire_out', 0, 'valley');
        actors.push({
          y: cfLit ? (cfY + 22) : (cfY + 28),
          shadow: [cfX + 16, cfY + (cfLit ? 21 : 26), cfLit ? 24 : 23, 7.5, 0, true],
          draw: () => {
            if (cfLit) {
              const pulse = 0.12 + 0.05 * Math.sin(animTick * 8);
              pixelEllipse(ctx, cfX + 16, cfY + 19, 12, 4, `rgba(255, 162, 54, ${pulse.toFixed(2)})`);
            }
            if (cfSpr && cfSpr._pngCamp) {
              const ox = Math.round((TILE_SIZE - cfSpr.width) / 2);
              const oy = (cfLit ? 25 : 31) - cfSpr.height;
              ctx.drawImage(cfSpr, cfX + ox, cfY + oy);
            } else {
              ctx.drawImage(getObjectTile(17, frame), cfX, cfY - 2);
            }
            if (cfLit) {
              // Brasas suaves subindo quando acesa
              const eY = cfY - 2 - Math.round(((animTick * 18) % 16));
              ctx.fillStyle = '#FFE488';
              ctx.fillRect(cfX + 15 + Math.round(Math.sin(animTick * 6) * 3), eY, 2, 2);
            }
          }
        });
      }
    }

    // 2d. Cratera de Meteoro com depósito rico de âmbar (ruinas_ambar.jpeg) e possível Ovo Dourado
    const activeMeteorCrater = state.worldEvents && state.worldEvents.meteorCrater;
    if (activeMeteorCrater && !activeMeteorCrater.collected) {
      const msx = activeMeteorCrater.x * TILE_SIZE;
      const msy = activeMeteorCrater.y * TILE_SIZE;
      if (msx >= camX - 64 && msx <= camX + viewW + 64 && msy >= camY - 64 && msy <= camY + viewH + 64) {
        const mSpr = getNaturePropSprite('meteor_crater', 0, 'volcano');
        const richAmberSpr = getNaturePropSprite('amber_node', activeMeteorCrater.amberVar ?? 3, 'volcano');
        ctx.drawImage(mSpr, msx - Math.round((mSpr.width - TILE_SIZE) / 2), msy - Math.round((mSpr.height - TILE_SIZE) / 2));
        actors.push({
          y: msy + 26,
          shadow: [msx + 16, msy + 25, 16, 5.5, 0, true, 0.42],
          draw: () => {
            const pulseM = 0.5 + 0.5 * Math.sin(animTick * 6.0);
            pixelEllipse(ctx, msx + 16, msy + 22, 18, 6, `rgba(255, 178, 64, ${(0.22 + pulseM * 0.16).toFixed(2)})`);
            const ox = Math.round((TILE_SIZE - richAmberSpr.width) / 2);
            const oy = 27 - richAmberSpr.height;
            ctx.drawImage(richAmberSpr, msx + ox, msy + oy);
            ctx.fillStyle = `rgba(255, 232, 128, ${(0.45 + pulseM * 0.48).toFixed(2)})`;
            ctx.fillRect(msx + 14, msy + oy + 4, 3, 3);
            if (activeMeteorCrater.hasGoldenEgg) {
              const gx = msx + 16 + Math.round(Math.sin(animTick * 3.1) * 4);
              const gy = msy + oy - 2 - Math.round(pulseM * 5);
              ctx.fillStyle = '#FFE46B';
              ctx.fillRect(gx - 3, gy, 7, 1);
              ctx.fillRect(gx, gy - 3, 1, 7);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(gx, gy, 1, 1);
            }
          }
        });
      }
    }

    // 2e. Ninho Raro garantido revelado pela Chuva de Meteoros
    const activeRareMeteorNest = state.worldEvents && state.worldEvents.meteorRareNest;
    if (activeRareMeteorNest && !activeRareMeteorNest.collected) {
      const nsx = activeRareMeteorNest.x * TILE_SIZE;
      const nsy = activeRareMeteorNest.y * TILE_SIZE;
      if (nsx >= camX - 64 && nsx <= camX + viewW + 64 && nsy >= camY - 64 && nsy <= camY + viewH + 64) {
        const nestSpr = getNaturePropSprite('nest', 10, activeRareMeteorNest.theme || 'valley');
        actors.push({
          y: nsy + 28,
          shadow: [nsx + 16, nsy + 28, Math.max(10, Math.round(nestSpr.width * 0.38)), 4.0, 0, true, 0.22],
          draw: () => {
            const gp = 0.5 + 0.5 * Math.sin(animTick * 5.6 + activeRareMeteorNest.x);
            const ox = Math.round((TILE_SIZE - nestSpr.width) / 2);
            const oy = 29 - nestSpr.height;
            ctx.drawImage(nestSpr, nsx + ox, nsy + oy);
            const gx = nsx + 16 + Math.round(Math.sin(animTick * 2.5) * 3);
            const gy = nsy + oy + 2 - Math.round(gp * 4);
            ctx.fillStyle = `rgba(255, 232, 118, ${(0.50 + gp * 0.45).toFixed(2)})`;
            ctx.fillRect(gx - 3, gy, 7, 1);
            ctx.fillRect(gx, gy - 3, 1, 7);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(gx, gy, 1, 1);
          }
        });
      }
    }

    // 3. NPCs de serviço do Acampamento Base (npcs.jpeg: 8 quadros por NPC alinhados pelos pés, viram suavemente para o Explorador próximo)
    for (let ni = 0; ni < CAMP_NPCS.length; ni++) {
      const n = CAMP_NPCS[ni];
      const nx = n.x * TILE_SIZE;
      const ny = n.y * TILE_SIZE;
      if (nx < camX - 48 || nx > camX + viewW + 48 || ny < camY - 48 || ny > camY + viewH + 48) continue;
      const distNpc = Math.hypot(px - n.x, py - n.y);
      let npcDir = n.dir || 'down';
      if (distNpc < 2.6) {
        const ddx = px - n.x;
        const ddy = py - n.y;
        if (Math.abs(ddx) > Math.abs(ddy) + 0.15) npcDir = ddx > 0 ? 'right' : 'left';
        else npcDir = ddy < 0 ? 'up' : 'down';
      }
      const npcSpr = getCharacterSprite(n.style, npcDir, 0);
      const npcDrawY = npcSpr._pngNpc ? (ny + 30 - (npcSpr._footY || 50)) : (ny - 13);
      actors.push({
        y: ny + 29,
        shadow: [nx + 16, ny + 28, 15, 5.2, 0, true],
        draw: () => ctx.drawImage(npcSpr, nx - 8, npcDrawY)
      });
    }

    // Helper de alerta ! único acima do predador prioritário visível
    const drawPredatorAlert = (ax, ay, pulse) => {
      lastFrameAlertIconCount++;
      const bob = Math.round(Math.sin(animTick * 14) * 1.5);
      const bx = Math.round(ax - 9);
      const by = Math.round(ay - 22 + bob);
      ctx.fillStyle = '#181314';
      ctx.fillRect(bx - 1, by - 1, 20, 20);
      ctx.fillStyle = pulse ? '#E8422C' : '#F4A236';
      ctx.fillRect(bx, by, 18, 18);
      ctx.fillStyle = '#FFF6D8';
      ctx.fillRect(bx + 7, by + 3, 4, 8);
      ctx.fillRect(bx + 7, by + 13, 4, 3);
      // Pontinha inferior do balão
      ctx.fillStyle = '#181314';
      ctx.fillRect(bx + 7, by + 19, 4, 3);
      ctx.fillStyle = pulse ? '#E8422C' : '#F4A236';
      ctx.fillRect(bx + 8, by + 18, 2, 3);
    };

    // Helper de balão ? (suspeita em Modo Furtivo) que cresce e muda para alaranjado perto de virar !
    const drawDinoQuestion = (ax, ay, progress) => {
      const bob = Math.round(Math.sin(animTick * 7) * 1.5);
      const bx = Math.round(ax - 9);
      const by = Math.round(ay - 22 + bob);
      const bgCol = progress > 0.72 ? '#F4A236' : '#F2D04B';
      ctx.fillStyle = '#181314';
      ctx.fillRect(bx - 1, by - 1, 20, 20);
      ctx.fillStyle = bgCol;
      ctx.fillRect(bx, by, 18, 18);
      // Glifo pixel art de "?"
      ctx.fillStyle = '#181314';
      ctx.fillRect(bx + 5, by + 3, 8, 2);
      ctx.fillRect(bx + 11, by + 5, 2, 3);
      ctx.fillRect(bx + 8, by + 8, 5, 2);
      ctx.fillRect(bx + 8, by + 10, 2, 2);
      ctx.fillRect(bx + 8, by + 14, 2, 2);
      // Pontinha inferior do balão
      ctx.fillStyle = '#181314';
      ctx.fillRect(bx + 7, by + 19, 4, 3);
      ctx.fillStyle = bgCol;
      ctx.fillRect(bx + 8, by + 18, 2, 3);
    };

    // 3b. Área livre ampla do Acampamento Base (sem cerca)
    const campDinosList = updateCampDinos(dt, px, py, timeInfo);

    // Helper de partículas Zzz suaves subindo acima da cabeça do dinossauro dormindo
    const drawSleepingZzz = (cxPos, baseFootY, dScale, faceR, phaseVal) => {
      ctx.save();
      ctx.font = 'bold 10px monospace';
      for (let zi = 0; zi < 3; zi++) {
        const zProg = (animTick * 0.45 + phaseVal * 0.37 + zi * 0.33) % 1;
        const headOffX = (faceR ? 1 : -1) * Math.round(14 * dScale);
        const zx = Math.round(cxPos + headOffX + zi * 4 + Math.sin(animTick * 2.2 + phaseVal + zi) * 2.5);
        const zy = Math.round(baseFootY - Math.round(22 * dScale) - zProg * 18);
        const alpha = zProg < 0.15 ? (zProg / 0.15) : Math.max(0.08, (1 - zProg) * 0.92);
        const chZ = zi === 0 ? 'z' : zi === 1 ? 'Z' : 'z';
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#182430';
        ctx.fillText(chZ, zx + 1, zy + 1);
        ctx.fillStyle = '#DCEEFF';
        ctx.fillText(chZ, zx, zy);
      }
      ctx.restore();
    };

    if (campDinosList.length > 0) {
      for (const cd of campDinosList) {
        const cfx = cd.x * TILE_SIZE;
        const cfy = cd.y * TILE_SIZE + 12;
        if (cfx < camX - 280 || cfx > camX + viewW + 280 || cfy < camY - 260 || cfy > camY + viewH + 280) continue;
        const cdSp = SPECIES_MAP[cd.speciesId];
        const cdIsSauropod = Boolean(cdSp && cdSp.speciesKey === 'braquiossauro');
        const cdMoving = Boolean(cd._isActuallyMoving);
        const cdSleeping = (cd.aiState === 'sleep' || cd.aiState === 'rest') && !cdMoving && Math.hypot(cd.vx || 0, cd.vy || 0) < 0.001 && (cd._realSpeed || 0) < 0.005;
        const cdSleepFac = cdSleeping ? (!cdSp ? 1.0 : cdSp.stage === 'filhote' ? 0.84 : cdSp.stage === 'jovem' ? 0.92 : 1.0) : 1.0;
        const cdEffScale = cd.scale * cdSleepFac;
        actors.push({
          y: cfy,
          isDinoShadow: true,
          shadow: [
            cfx,
            cfy - 1,
            Math.max(7, Math.round((cdIsSauropod ? (cdSleeping ? 15.5 : 11.4) : (cdSleeping ? 17.5 : 14.5)) * cdEffScale)),
            Math.max(2.6, Math.min(12.5, Math.round((cdIsSauropod ? (cdSleeping ? 4.8 : 3.3) : (cdSleeping ? 5.4 : 4.6)) * cdEffScale))),
            0,
            true,
            cdIsSauropod ? 0.20 : 0.22
          ],
          draw: () => {
            drawWorldDino(cd.speciesId, cd.variant, cfx, cfy, cd.faceRight, cd.scale, cd.phase, cdMoving, 0.72, cdSleeping ? 'sleep' : null, cd.walkAnimPhase ?? 0);
            if (cdSleeping) {
              drawSleepingZzz(cfx, cfy, cdEffScale, cd.faceRight, cd.phase);
            } else if (cd.reactTimer > 0) {
              const hy = cfy - Math.round(44 * cd.scale * 0.85) + Math.round(Math.sin(animTick * 5 + cd.phase) * 2);
              ctx.save();
              ctx.fillStyle = '#FF9EB4';
              ctx.font = 'bold 12px monospace';
              ctx.fillText('♥', Math.round(cfx - 4), Math.round(hy));
              ctx.restore();
            }
          }
        });
      }
    }

    // 3c. Moradores patrulheiros e fauna pacífica das 4 Vilas dos Biomas
    const { npcs: villageNpcs, dinos: villageDinos } = updateVillageEntities(dt, px, py, timeInfo);
    for (const vn of villageNpcs) {
      const vnx = Math.round(vn.x * TILE_SIZE);
      const vny = Math.round(vn.y * TILE_SIZE);
      if (vnx < camX - 64 || vnx > camX + viewW + 64 || vny < camY - 64 || vny > camY + viewH + 64) continue;
      const vSpr = getVillageNpcSprite(vn.sprite, vn.dir) || getCharacterSprite('npc_merchant', vn.dir, 0);
      const isWalking = vn.state === 'walk';
      const walkBob = isWalking ? Math.round(Math.abs(Math.sin(vn.walkPhase)) * 2.5) : 0;
      const isPngVillageNpc = Boolean(vSpr._pngVillageNpc || vSpr._pngNpc);
      const drawX = vnx + Math.round((TILE_SIZE - vSpr.width) / 2);
      const drawY = isPngVillageNpc
        ? (vny + 29 - vSpr.height - walkBob)
        : (vny - 13 - walkBob);
      actors.push({
        y: vny + 29,
        shadow: [vnx + 16, vny + 28, 12, 4.2, 0, true, 0.18],
        draw: () => ctx.drawImage(vSpr, drawX, drawY)
      });
    }
    for (const vd of villageDinos) {
      const vfx = vd.x * TILE_SIZE;
      const vfy = vd.y * TILE_SIZE + 12;
      if (vfx < camX - 280 || vfx > camX + viewW + 280 || vfy < camY - 260 || vfy > camY + viewH + 280) continue;
      const vdSp = SPECIES_MAP[vd.speciesId];
      const vdMoving = Boolean(vd._isActuallyMoving);
      const vdSleeping = (vd.aiState === 'sleep' || vd.aiState === 'rest') && !vdMoving && Math.hypot(vd.vx || 0, vd.vy || 0) < 0.001 && (vd._realSpeed || 0) < 0.005;
      const vdSleepFac = vdSleeping ? (!vdSp ? 1.0 : vdSp.stage === 'filhote' ? 0.84 : vdSp.stage === 'jovem' ? 0.92 : 1.0) : 1.0;
      const vdEffScale = vd.scale * vdSleepFac;
      actors.push({
        y: vfy,
        isDinoShadow: true,
        shadow: [
          vfx,
          vfy - 1,
          Math.max(7, Math.round((vdSleeping ? 17.5 : 14.5) * vdEffScale)),
          Math.max(2.6, Math.min(12.5, Math.round((vdSleeping ? 5.4 : 4.6) * vdEffScale))),
          0,
          true,
          0.22
        ],
        draw: () => {
          drawWorldDino(vd.speciesId, vd.variant, vfx, vfy, vd.faceRight, vd.scale, vd.phase, vdMoving, 0.72, vdSleeping ? 'sleep' : null, vd.walkAnimPhase ?? 0);
          if (vdSleeping) drawSleepingZzz(vfx, vfy, vdEffScale, vd.faceRight, vd.phase);
        }
      });
    }

    // 4. Dinossauros vivos andando, pastando, dormindo em grupo com vigia, protegendo filhotes, rugindo, fugindo, caçando ou migrando para água rasa
    let predatorAlertActive = false;
    let primaryAlertDinoId = null;
    let primaryAlertBestDist = Infinity;
    let primaryAlertBestPrio = -1;
    for (const ch of activeChunks) {
      for (const d of ch.dinos) {
        const isAlert = d.alertTimer > 0 || d.aiState === 'chase' || d.aiState === 'roar' || d.aiState === 'protect';
        if (!isAlert) continue;
        predatorAlertActive = true;
        const afx = d.x * TILE_SIZE;
        const afy = d.y * TILE_SIZE + 12;
        if (afx < camX - 48 || afx > camX + viewW + 48 || afy < camY - 48 || afy > camY + viewH + 48) continue;
        const prio = (d.aiState === 'chase' || d.aiState === 'roar' || d.aiState === 'protect') ? 2 : 1;
        const distP = Math.hypot(d.x - px, d.y - py);
        if (prio > primaryAlertBestPrio || (prio === primaryAlertBestPrio && distP < primaryAlertBestDist)) {
          primaryAlertBestPrio = prio;
          primaryAlertBestDist = distP;
          primaryAlertDinoId = d.id;
        }
      }
    }
    for (const ch of activeChunks) {
      for (const d of ch.dinos) {
        if (d.aiState === 'drink' && state.started && Math.hypot(d.x - px, d.y - py) < 11) {
          progressMission('spot_drinking', 1);
        }
        const fx = d.x * TILE_SIZE;
        const fy = d.y * TILE_SIZE + 12;
        if (fx < camX - 280 || fx > camX + viewW + 280 || fy < camY - 260 || fy > camY + viewH + 280) continue;
        const spWild = SPECIES_MAP[d.speciesId];
        const isFlyer = FLYING.has(spWild.speciesKey);
        const isAqua = AQUATIC.has(spWild.speciesKey);
        const wildCell = (!isFlyer && !isAqua) ? getWorldTileData(Math.floor(d.x), Math.floor(d.y)) : null;
        const wildInWater = Boolean(wildCell && (isShallowWaterCell(wildCell) || isDeepWaterCell(wildCell)));
        const wildIsSauropod = spWild.speciesKey === 'braquiossauro';
        const isMoving = Boolean(d._isActuallyMoving);
        const isSleeping = (d.aiState === 'sleep' || d.aiState === 'rest') && !isMoving && !wildInWater && Math.hypot(d.vx || 0, d.vy || 0) < 0.001 && (d._realSpeed || 0) < 0.005;
        const sleepStageFac = isSleeping ? (spWild.stage === 'filhote' ? 0.84 : spWild.stage === 'jovem' ? 0.92 : 1.0) : 1.0;
        const effScale = d.scale * sleepStageFac;
        const shRx = Math.max(7, Math.round((isFlyer ? 12 : wildIsSauropod ? (isSleeping ? 15.5 : 11.4) : isSleeping ? 17.5 : 14.5) * effScale));
        const shRy = Math.max(2.6, Math.min(12.5, Math.round((isFlyer ? 4.0 : wildIsSauropod ? (isSleeping ? 4.8 : 3.3) : isSleeping ? 5.4 : 4.6) * effScale)));
        const dinoPose = isSleeping ? 'sleep' : d.aiState === 'drink' ? 'drink' : d.aiState === 'graze' ? 'graze' : d.aiState === 'roar' ? 'roar' : null;
        actors.push({
          y: fy,
          isDinoShadow: true,
          shadow: (isAqua || wildInWater) ? null : [fx, isFlyer ? fy : (fy - 1), shRx, shRy, isFlyer ? (d.faceRight ? 1 : -1) : 0, !isFlyer, wildIsSauropod ? 0.20 : 0.22],
          draw: () => {
            const drinkDip = d.aiState === 'drink'
              ? Math.round(Math.abs(Math.sin(animTick * 2.6 + d.phase)) * 3.5)
              : d.aiState === 'graze'
                ? Math.round(Math.abs(Math.sin(animTick * 3.8 + d.phase)) * 2.2)
                : 0;
            drawWorldDino(d.speciesId, d.variant, fx, fy + drinkDip, d.faceRight, d.scale, d.phase, isMoving, 1, dinoPose, d.walkAnimPhase ?? 0);
            if (wildInWater) {
              drawWaterRipples(fx, fy + 1, Math.max(0.8, d.scale * 0.88), isMoving);
            }
            if (isSleeping) {
              drawSleepingZzz(fx, fy, effScale, d.faceRight, d.phase);
            }
            if (d.isNightWatch && d.aiState === 'watch') {
              // Ícone discreto de vigia noturno ativo acima do adulto sentinela
              const wy = fy - Math.round(44 * d.scale * 0.85);
              const pulseW = 0.72 + 0.28 * Math.sin(animTick * 3.5 + d.phase);
              ctx.save();
              ctx.globalAlpha = pulseW;
              ctx.fillStyle = '#18222B';
              ctx.fillRect(Math.round(fx - 7), Math.round(wy - 5), 14, 9);
              ctx.fillStyle = '#F6CE62';
              ctx.fillRect(Math.round(fx - 5), Math.round(wy - 3), 10, 5);
              ctx.fillStyle = '#18222B';
              ctx.fillRect(Math.round(fx - 1), Math.round(wy - 2), 3, 3);
              ctx.restore();
            }
            if (d.aiState === 'roar') {
              // Onda sonora de rugido territorial de gigantes (T-Rex / Giganotossauro)
              const rp = (animTick * 3.4) % 1;
              const rx = fx + (d.faceRight ? Math.round(14 * d.scale) : -Math.round(14 * d.scale));
              const ry = fy - Math.round(28 * d.scale);
              ctx.save();
              ctx.strokeStyle = `rgba(255, 212, 108, ${(0.85 * (1 - rp)).toFixed(2)})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(Math.round(rx), Math.round(ry), 8 + rp * 26, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            if (d.affinityCalm && d.aiState !== 'protect' && d.aiState !== 'flee' && !isSleeping) {
              // Sinal calmo de afinidade quando o companheiro do Explorador é da mesma espécie
              const ay = fy - Math.round(42 * d.scale * 0.85) + Math.round(Math.sin(animTick * 3 + d.phase) * 2);
              ctx.save();
              ctx.fillStyle = '#9BF5B4';
              ctx.font = 'bold 11px monospace';
              ctx.fillText('♥', Math.round(fx - 4), Math.round(ay));
              ctx.restore();
            }
            if (d.aiState === 'drink' && d.drinkWaterX !== undefined) {
              const wx = d.drinkWaterX * TILE_SIZE;
              const wy = d.drinkWaterY * TILE_SIZE;
              const rp = (animTick * 1.9 + d.phase) % 1;
              ctx.save();
              ctx.strokeStyle = `rgba(232, 252, 255, ${(0.75 * (1 - rp)).toFixed(2)})`;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.ellipse(Math.round(wx), Math.round(wy), 5 + rp * 11, 2 + rp * 4, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            if (d.id === primaryAlertDinoId && (d.alertTimer > 0 || d.aiState === 'chase' || d.aiState === 'roar' || d.aiState === 'protect')) {
              const topY = fy - Math.round(48 * d.scale * 0.85);
              drawPredatorAlert(fx, topY, d.alertTimer > 0 || (Math.floor(animTick * 6) % 2 === 0));
            } else if ((d.suspicion || 0) >= 0.16 && !isSleeping) {
              const topY = fy - Math.round(48 * d.scale * 0.85);
              drawDinoQuestion(fx, topY, d.suspicion);
            }
          }
        });
      }
    }

    // Helper de ondinhas brancas nos pés quando personagem ou companheiro caminha em água rasa
    const drawWaterRipples = (fx, fy, radiusScale, moving) => {
      const pulse = (animTick * (moving ? 3.2 : 1.7)) % 1;
      const r1 = (7 + pulse * 8) * radiusScale;
      const r2 = (4 + ((pulse + 0.5) % 1) * 8) * radiusScale;
      ctx.save();
      ctx.strokeStyle = `rgba(240, 252, 255, ${(0.82 * (1 - pulse)).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(Math.round(fx), Math.round(fy), r1, Math.max(2, r1 * 0.34), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(220, 248, 255, ${(0.72 * (1 - ((pulse + 0.5) % 1))).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(Math.round(fx), Math.round(fy), r2, Math.max(2, r2 * 0.34), 0, 0, Math.PI * 2);
      ctx.stroke();
      // Espuma/respingos brancos rentes aos pés
      ctx.fillStyle = '#FFFFFF';
      const sprOff = Math.round(Math.sin(animTick * 10) * (moving ? 3 : 1));
      ctx.fillRect(Math.round(fx - 7 * radiusScale + sprOff), Math.round(fy - 1), 3, 1);
      ctx.fillRect(Math.round(fx + 5 * radiusScale - sprOff), Math.round(fy), 3, 1);
      if (moving) {
        ctx.fillStyle = '#D9FAFF';
        ctx.fillRect(Math.round(fx - 2), Math.round(fy - 3 - Math.abs(sprOff)), 2, 2);
        ctx.fillRect(Math.round(fx + 3), Math.round(fy - 2 - Math.abs(sprOff)), 2, 1);
      }
      ctx.restore();
    };

    // 5. Dinossauro acompanhante do jogador (escala realista proporcional; recolhe-se automaticamente ao entrar em batalha)
    if (companion.swapPulse > 0) companion.swapPulse = Math.max(0, companion.swapPulse - dt);
    const activeLead = getActiveLeadCompanion();
    const showCompanion = state.started && activeLead && mode !== 'BATTLE';
    if (showCompanion) {
      syncCompanion();
      companion.update(dt, px, py, timeInfo);
      const lead = activeLead;
      const cx = companion.x;
      const cy = companion.y;
      // Recolhimento suave ao entrar na transição de batalha
      const retractFactor = mode === 'TRANSITION'
        ? Math.max(0.05, 1 - Math.min(1, transitionState.timer / 0.20))
        : 1;
      const compScale = getDinoVisualScale(lead.speciesId) * retractFactor;
      const leadSpKey = SPECIES_MAP[lead.speciesId].speciesKey;
      const isFlyer = FLYING.has(leadSpKey);
      const isAquaComp = AQUATIC.has(leadSpKey);
      const compCell = getWorldTileData(Math.round(cx), Math.round(cy));
      const compInShallow = !isFlyer && isShallowWaterCell(compCell);
      const footX = cx * TILE_SIZE + 16;
      const footY = cy * TILE_SIZE + 29;
      const compPassive = getCompanionPassive(lead);
      // Passiva "Faro de Escavações": sinaliza ponto de escavação ou âmbar próximo com pulso verde-dourado
      if (compPassive && compPassive.kind === 'sniff' && mode === 'EXPLORE' && retractFactor > 0.5) {
        let bestSpot = null;
        let bestDist = 11.5;
        for (const ch of activeChunks) {
          for (const p of ch.props) {
            if (p.kind !== 'dig_spot' && p.kind !== 'amber_node') continue;
            const dSpot = Math.hypot(p.tx - px, p.ty - py);
            if (dSpot < bestDist) {
              bestDist = dSpot;
              bestSpot = p;
            }
          }
        }
        if (bestSpot) {
          const angS = Math.atan2(bestSpot.ty - cy, bestSpot.tx - cx);
          const pingX = Math.round(footX + Math.cos(angS) * 26);
          const pingY = Math.round(footY - 16 + Math.sin(angS) * 20);
          const pulseS = 0.45 + 0.55 * Math.sin(animTick * 6.5);
          actors.push({
            y: footY + 4,
            draw: () => {
              ctx.save();
              ctx.fillStyle = `rgba(128, 255, 192, ${(0.76 * pulseS).toFixed(2)})`;
              ctx.fillRect(pingX - 2, pingY, 5, 1);
              ctx.fillRect(pingX, pingY - 2, 1, 5);
              ctx.restore();
            }
          });
        }
      }
      // Reações contextuais do companheiro (Alfa ✦, Albino/Melânico, predador próximo ou fóssil enterrado)
      if (companion.reaction) {
        companion.reaction.timer = Math.max(0, companion.reaction.timer - dt);
        if (companion.reaction.timer <= 0) companion.reaction = null;
      }
      if (mode === 'EXPLORE' && retractFactor > 0.5) {
        companion.scanTimer -= dt;
        if (companion.scanTimer <= 0) {
          companion.scanTimer = 0.35;
          let detected = null;
          // 1. Prioridade: Alfa ✦ ou Variante Cromática próxima
          for (const ch of activeChunks) {
            for (const wd of ch.dinos) {
              const wsp = SPECIES_MAP[wd.speciesId];
              const dd = Math.hypot(wd.x - px, wd.y - py);
              if ((wd.variant || wsp.stage === 'alfa') && dd < 9.5) {
                detected = {
                  key: `rare:${wd.id}`,
                  kind: 'rare',
                  label: '✦',
                  bg: '#3B2C12',
                  border: '#FFE278',
                  fg: '#FFF3B0',
                  sound: 'rare'
                };
                break;
              }
              if (wd.isPredator && (wd.aiState === 'chase' || wd.aiState === 'roar' || wd.aiState === 'protect' || dd < 6.8) && dd < 8.5) {
                detected = {
                  key: `pred:${wd.id}`,
                  kind: 'predator',
                  label: '!',
                  bg: '#421614',
                  border: '#FF6B52',
                  fg: '#FFE6DF',
                  sound: 'danger'
                };
              }
            }
            if (detected && detected.kind === 'rare') break;
          }
          // 2. Fóssil / ponto de escavação ou âmbar enterrado próximo
          if (!detected) {
            for (const ch of activeChunks) {
              for (const p of ch.props) {
                if (p.kind !== 'dig_spot' && p.kind !== 'amber_node') continue;
                if (Math.hypot(p.tx - px, p.ty - py) < 6.5) {
                  detected = {
                    key: `fos:${p.tx},${p.ty}`,
                    kind: 'fossil',
                    label: '⛏',
                    bg: '#16362A',
                    border: '#72F2B6',
                    fg: '#D8FFEE',
                    sound: 'fossil'
                  };
                  break;
                }
              }
              if (detected) break;
            }
          }
          if (detected) {
            const isFresh = !companion.alertedKeys.has(detected.key);
            if (isFresh) {
              companion.alertedKeys.add(detected.key);
              if (companion.alertedKeys.size > 60) {
                const firstKey = companion.alertedKeys.values().next().value;
                companion.alertedKeys.delete(firstKey);
              }
              Sound.companionAlert(detected.sound);
            }
            companion.reaction = {
              kind: detected.kind,
              label: detected.label,
              bg: detected.bg,
              border: detected.border,
              fg: detected.fg,
              timer: isFresh ? 2.8 : 1.1
            };
          }
        }
      }

      if (retractFactor > 0.08) {
        const compSp = SPECIES_MAP[lead.speciesId];
        const compSleeping = companion.state === 'sleep' && !companion.moving;
        const compSleepFac = compSleeping ? (!compSp ? 1.0 : compSp.stage === 'filhote' ? 0.84 : compSp.stage === 'jovem' ? 0.92 : 1.0) : 1.0;
        const compEffScale = compScale * compSleepFac;
        const compSprinting = explorerState.isSprinting() && companion.moving;
        if (companion.moving) {
          const compRate = compScale >= 2.00 ? 3.5 : compScale >= 1.55 ? 4.2 : 4.8;
          companion.walkAnimPhase = (companion.walkAnimPhase || 0) + dt * (compSprinting ? compRate * 1.38 : compRate);
        } else {
          companion.walkAnimPhase = 0;
        }
        const compIsSauropod = leadSpKey === 'braquiossauro';
        actors.push({
          y: footY,
          isDinoShadow: true,
          shadow: (compInShallow || isAquaComp) ? null : [
            footX,
            footY,
            Math.max(6, Math.round((isFlyer ? 9 : compIsSauropod ? (compSleeping ? 15.5 : 11.0) : (compSleeping ? 17.5 : 10.2)) * compEffScale)),
            Math.max(2.2, Math.min(11.5, Math.round((isFlyer ? 3.0 : compIsSauropod ? (compSleeping ? 4.8 : 3.2) : (compSleeping ? 5.4 : 3.4)) * compEffScale))),
            0,
            true,
            0.16
          ],
          draw: () => {
            if (isAquaComp && !compInShallow) {
              // Pequena poça cristalina sob companheiro aquático em terra (para nunca parecer andando como bípede)
              pixelEllipse(ctx, footX, footY, Math.round(14.5 * compScale), Math.round(5.0 * compScale), 'rgba(64, 168, 206, 0.56)');
              pixelEllipse(ctx, footX, footY - 1, Math.round(11 * compScale), Math.round(3.5 * compScale), 'rgba(164, 232, 248, 0.44)');
            }
            drawWorldDino(lead.speciesId, lead.variant, footX, footY, companion.faceRight, compScale, 0.4, companion.moving, compSprinting ? 1.48 : 1, compSleeping ? 'sleep' : null, companion.walkAnimPhase ?? 0);
            if (compSleeping) drawSleepingZzz(footX, footY, compEffScale, companion.faceRight, 0.4);
            if (compInShallow) drawWaterRipples(footX, footY + 1, Math.max(0.85, compScale * (compSprinting ? 1.1 : 0.9)), companion.moving);
            if (companion.reaction && companion.reaction.timer > 0) {
              const r = companion.reaction;
              const suppressDupAlert = r.kind === 'predator' && primaryAlertDinoId !== null;
              let suppressDupMining = false;
              if (r.kind === 'fossil' && mode === 'EXPLORE') {
                const fOffs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
                const [fdx, fdy] = fOffs[state.player.dir] || [0, 1];
                const fCell = getWorldTileData(state.player.x + fdx, state.player.y + fdy);
                const uCell = getWorldTileData(state.player.x, state.player.y);
                const fKind = fCell && fCell.prop ? fCell.prop.kind : '';
                const uKind = uCell && uCell.prop ? uCell.prop.kind : '';
                suppressDupMining = Boolean(
                  (fCell && (fCell.amberKey || fCell.digKey)) ||
                  (uCell && (uCell.amberKey || uCell.digKey)) ||
                  fKind === 'amber_node' || fKind === 'amber_rock' || fKind === 'amber_crater' || fKind === 'boulder' ||
                  uKind === 'amber_node' || uKind === 'amber_rock' || uKind === 'amber_crater'
                );
              }
              if (!suppressDupAlert && !suppressDupMining) {
                if (r.label === '!') lastFrameAlertIconCount++;
                // Ícone de reação compacto (14×13px) centralizado e acima do topo real do sprite do seguidor
                const rx = Math.round(footX - 7);
                const compTopH = Math.round(42 * compScale);
                const ry = Math.round(footY - compTopH - 18 + Math.sin(animTick * 7) * 1.2);
                ctx.save();
                ctx.fillStyle = r.border;
                ctx.fillRect(rx - 1, ry - 1, 16, 15);
                ctx.fillStyle = r.bg;
                ctx.fillRect(rx, ry, 14, 13);
                ctx.fillStyle = r.fg;
                ctx.font = 'bold 9px monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(r.label, rx + 7, ry + 7);
                ctx.restore();
              }
            }
            if (companion.swapPulse > 0 || mode === 'TRANSITION') {
              const a = mode === 'TRANSITION' ? 0.55 : (companion.swapPulse / 0.45) * 0.55;
              pixelEllipse(ctx, footX, footY - 14, Math.round(18 * compScale), Math.round(14 * compScale), `rgba(255, 224, 120, ${a.toFixed(2)})`);
            }
          }
        });
      }
    }

    // Atualiza retrato de expressão na HUD (Neutro / Entusiasmado / Alerta de predador)
    updateExplorerHudPortrait(predatorAlertActive);

    // 6. Personagem Jogador ("O Explorador" — idle imediato no frame 0 com animTimer zerado ao soltar teclas, troca de frame 145–185ms andando e bobbing sutil 1px no tronco em idle)
    const isStealthNow = explorerState.isStealth() && mode === 'EXPLORE';
    const isMovingNow = moveState.moving;
    const isSprinting = explorerState.isSprinting() && isMovingNow;
    const isNightLantern = state.started && isLanternEnabled() && timeInfo.nightAlpha > 0.14 && mode === 'EXPLORE';
    const activeAction = explorerState.actionTimer > 0
      ? explorerState.action
      : (isNightLantern ? 'lantern' : null);
    if (isMovingNow) {
      explorerState.animTimer = (explorerState.animTimer || 0) + dt;
    } else {
      // Parou completamente (velocity === 0): reseta animTimer e fixa pose neutra (frame 0, pés juntos)
      explorerState.animTimer = 0;
    }
    const drawDir = state.player.dir;
    const frameInterval = isSprinting ? 0.145 : 0.185; // 145ms correndo / 185ms andando
    let walkFrame = 0;
    if (activeAction === 'dig' || activeAction === 'axe') {
      walkFrame = Math.floor(animTick * 8) % 2 === 0 ? 2 : 3;
    } else if (activeAction === 'discover') {
      walkFrame = 0;
    } else if (isMovingNow) {
      // Quadros 2, 3, 4 e 5 são o ciclo de caminhada da spritesheet 6×4 (288×208) sincronizado ao passo
      walkFrame = 2 + (((moveState.stepCount * 2) + (moveState.progress >= 0.5 ? 1 : 0)) & 3);
    } else if (drawDir === 'down') {
      // Idle frontal: piscada natural suave a cada ~3.6s usando o quadro 1
      const blinkCycle = animTick % 3.6;
      walkFrame = (blinkCycle > 3.38 && blinkCycle < 3.54) ? 1 : 0;
    } else if (drawDir === 'up') {
      // Idle de costas: pose parada firme (quadro 1) sem alternar passo
      walkFrame = 1;
    } else {
      // Idle laterais: alternância calma entre os quadros 0 e 1
      walkFrame = Math.sin(animTick * 2.2) > 0.35 ? 1 : 0;
    }
    const playerCell = getWorldTileData(Math.round(px), Math.round(py));
    const playerInShallow = isShallowWaterCell(playerCell);
    const inCoverStealth = isStealthNow && isPlayerInCover();
    const pFootX = Math.round(px * TILE_SIZE) + 16;
    const pFootY = Math.round(py * TILE_SIZE) + 29;
    // Respiração procedural sutil (~1.0–1.3px no topo) ancorada exatamente nos pés
    const idleBreathScaleY = (!isMovingNow && !activeAction) ? (1 + (Math.sin(animTick * 2.8) * 0.5 + 0.5) * 0.028) : 1;
    actors.push({
      y: py * TILE_SIZE + 29,
      shadow: playerInShallow ? null : [pFootX, pFootY - 1, isStealthNow ? 12 : 14, 4.4, 0, true, 0.18],
      draw: () => {
        const spr = getExplorerActionSprite(activeAction, drawDir, walkFrame, isSprinting && explorerState.actionTimer <= 0, isStealthNow && explorerState.actionTimer <= 0);
        const drawX = Math.round(px * TILE_SIZE) - 8;
        const drawY = spr._pngExplorer
          ? (Math.round(py * TILE_SIZE) + 30 - (spr._footY || 50))
          : (Math.round(py * TILE_SIZE) - 13);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (inCoverStealth) ctx.globalAlpha = 0.72; // Camuflado na grama alta / arbustos
        if (playerInShallow) {
          // Desenha o Explorador com botas parcialmente imersas e ondinhas/respingos nos pés
          const clipH = spr._pngExplorer ? 45 : 43;
          ctx.translate(pFootX, pFootY + 3);
          if (idleBreathScaleY !== 1) ctx.scale(1, idleBreathScaleY);
          ctx.drawImage(spr, 0, 0, 48, clipH, Math.round(drawX - pFootX), Math.round(drawY - pFootY), 48, clipH);
          ctx.restore();
          ctx.save();
          drawWaterRipples(pFootX, pFootY + 1, isSprinting ? 1.24 : 1.0, isMovingNow);
        } else if (isStealthNow && explorerState.actionTimer <= 0) {
          // Agachamento furtivo limpo ancorado nos pés (sprite inteiro, sem cortar cintura/tronco)
          ctx.translate(pFootX, pFootY);
          ctx.scale(1.04, 0.86 * idleBreathScaleY);
          ctx.drawImage(spr, Math.round(drawX - pFootX), Math.round(drawY - pFootY));
        } else if (idleBreathScaleY !== 1) {
          ctx.translate(pFootX, pFootY);
          ctx.scale(1, idleBreathScaleY);
          ctx.drawImage(spr, Math.round(drawX - pFootX), Math.round(drawY - pFootY));
        } else {
          ctx.drawImage(spr, drawX, drawY);
        }
        ctx.restore();
        if (isStealthNow) {
          // Indicador discreto de furtividade / camuflagem acima da cabeça
          ctx.save();
          ctx.fillStyle = inCoverStealth ? 'rgba(92, 232, 186, 0.92)' : 'rgba(182, 226, 232, 0.76)';
          ctx.font = 'bold 10px monospace';
          ctx.fillText(inCoverStealth ? '● OCULTO' : '◐ FURTIVO', pFootX - 24, drawY + 2);
          ctx.restore();
        }
        // Reações rápidas pixel art do Explorador: gota de suor, exclamação (!) e coração (♥)
        if (explorerState.sprintSustainedSec >= 4.2 || (isSprinting && explorerState.energy < 38)) {
          const bobSw = Math.round(Math.sin(animTick * 10) * 1.5);
          const swX = pFootX + 11;
          const swY = drawY + 10 + bobSw;
          ctx.fillStyle = '#1A384A';
          ctx.fillRect(swX, swY - 1, 3, 5);
          ctx.fillRect(swX - 1, swY + 1, 5, 3);
          ctx.fillStyle = '#8CE8FF';
          ctx.fillRect(swX, swY, 3, 3);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(swX, swY, 1, 1);
        }
        if (explorerState.reaction) {
          const rKind = explorerState.reaction.kind;
          const uR = 1 - (explorerState.reaction.timer / Math.max(0.1, explorerState.reaction.dur));
          if (rKind === 'exclaim') {
            const jY = drawY - 12 - Math.round(Math.abs(Math.sin(uR * Math.PI * 2)) * 4);
            ctx.fillStyle = '#1A1408';
            ctx.fillRect(pFootX - 4, jY - 5, 8, 12);
            ctx.fillStyle = '#FFE066';
            ctx.fillRect(pFootX - 3, jY - 4, 6, 10);
            ctx.fillStyle = '#2B1606';
            ctx.fillRect(pFootX - 1, jY - 2, 2, 4);
            ctx.fillRect(pFootX - 1, jY + 3, 2, 2);
          } else if (rKind === 'heart') {
            const hY = drawY - 8 - Math.round(uR * 12);
            ctx.globalAlpha = Math.max(0, 1 - Math.max(0, (uR - 0.65) / 0.35));
            ctx.fillStyle = '#2B1018';
            ctx.fillRect(pFootX - 4, hY - 3, 3, 3);
            ctx.fillRect(pFootX + 1, hY - 3, 3, 3);
            ctx.fillRect(pFootX - 3, hY - 1, 6, 3);
            ctx.fillRect(pFootX - 2, hY + 2, 4, 2);
            ctx.fillStyle = '#FF5E7E';
            ctx.fillRect(pFootX - 3, hY - 2, 2, 2);
            ctx.fillRect(pFootX + 1, hY - 2, 2, 2);
            ctx.fillRect(pFootX - 2, hY, 4, 2);
            ctx.fillRect(pFootX - 1, hY + 2, 2, 1);
            ctx.fillStyle = '#FFD2DC';
            ctx.fillRect(pFootX - 2, hY - 1, 1, 1);
            ctx.globalAlpha = 1;
          }
        }
        // Brilho dourado de descoberta ✦ acima do cristal erguido
        if (activeAction === 'discover') {
          const cxG = pFootX;
          const cyG = drawY + 2;
          const pulse = 0.65 + 0.35 * Math.sin(animTick * 14);
          pixelEllipse(ctx, cxG, cyG, 13, 10, `rgba(255, 224, 102, ${(0.28 * pulse).toFixed(2)})`);
          ctx.fillStyle = '#FFF9D0';
          ctx.fillRect(cxG - 6, cyG, 13, 1);
          ctx.fillRect(cxG, cyG - 6, 1, 13);
          ctx.fillStyle = '#FFE066';
          ctx.font = 'bold 12px monospace';
          ctx.fillText('✦', cxG + 7, cyG - 2);
          ctx.fillText('✦', cxG - 15, cyG + 4);
        }
      }
    });

    // Y-sorting para profundidade 2.5D + sombras discretas que escalam com a luz do dia (dinossauros suavizam no entardecer/amanhecer e somem à noite fechada)
    const nightA = timeInfo.nightAlpha || 0;
    const daylightShadowFactor = Math.max(0.16, Math.min(1.0, 1 - nightA * 1.18));
    const dinoDaylightShadowFactor = nightA >= 0.42
      ? 0
      : Math.pow(Math.max(0, 1 - nightA / 0.42), 1.35);
    const quantAlpha = (a) => Math.round(a * 50) / 50;
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) {
      if (!a.shadow) continue;
      const isDinoSh = Boolean(a.isDinoShadow);
      if (isDinoSh && dinoDaylightShadowFactor < 0.02) continue;
      const [sx, sy, rx, ry, flyerDir, centeredContact, customAlpha] = a.shadow;
      const sRx = Math.round(rx * (centeredContact ? (1.0 + timeInfo.shadowScaleX * 0.05) : (1.08 * timeInfo.shadowScaleX)));
      const sOffX = Math.round(3 + timeInfo.shadowStretchX * 0.55);
      if (flyerDir) {
        const effFactor = isDinoSh ? dinoDaylightShadowFactor : daylightShadowFactor;
        const flyA = quantAlpha(0.18 * effFactor);
        if (flyA < 0.02) continue;
        // Sombra alada suave no chão sob Pteranodon / Quetzalcoatlus planando
        const cxS = Math.round(sx + sOffX);
        const cyS = Math.round(sy + 4);
        ctx.save();
        ctx.translate(cxS, cyS);
        ctx.scale(flyerDir, 1);
        ctx.fillStyle = `rgba(0, 0, 0, ${flyA.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(sRx * 0.7, 0);
        ctx.lineTo(sRx * 0.1, -ry * 1.45);
        ctx.lineTo(-sRx * 0.2, -ry * 0.4);
        ctx.lineTo(-sRx * 0.95, -ry * 0.9);
        ctx.lineTo(-sRx * 0.45, ry * 0.35);
        ctx.lineTo(-sRx * 0.85, ry * 1.15);
        ctx.lineTo(sRx * 0.05, ry * 0.55);
        ctx.lineTo(sRx * 0.4, ry * 1.25);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (centeredContact) {
        const baseA = typeof customAlpha === 'number' ? Math.min(0.20, customAlpha) : 0.18;
        if (isDinoSh) {
          // Usa alpha diurno no cache (contorna o piso de 0.32 em getOvalShadowSprite) e atenua via globalAlpha
          const contactA = quantAlpha(baseA);
          const softA = quantAlpha(Math.min(0.08, contactA * 0.42));
          const shContact = getOvalShadowSprite(rx, ry, contactA);
          const fade = dinoDaylightShadowFactor < 0.995;
          if (fade) {
            ctx.save();
            ctx.globalAlpha = dinoDaylightShadowFactor;
          }
          if (softA >= 0.03) {
            const shSoft = getOvalShadowSprite(sRx + 1, ry + 0.5, softA);
            ctx.drawImage(shSoft, Math.round(sx - shSoft.width / 2), Math.round(sy - shSoft.height / 2));
          }
          ctx.drawImage(shContact, Math.round(sx - shContact.width / 2), Math.round(sy - shContact.height / 2));
          if (fade) ctx.restore();
        } else {
          const contactA = quantAlpha(baseA * daylightShadowFactor);
          if (contactA < 0.03) continue;
          const softA = quantAlpha(Math.min(0.08, contactA * 0.42));
          const shContact = getOvalShadowSprite(rx, ry, contactA);
          if (softA >= 0.03) {
            const shSoft = getOvalShadowSprite(sRx + 1, ry + 0.5, softA);
            ctx.drawImage(shSoft, Math.round(sx - shSoft.width / 2), Math.round(sy - shSoft.height / 2));
          }
          ctx.drawImage(shContact, Math.round(sx - shContact.width / 2), Math.round(sy - shContact.height / 2));
        }
      } else {
        if (isDinoSh) {
          const mainA = quantAlpha(0.18);
          const outerA = quantAlpha(Math.min(0.08, mainA * 0.44));
          const fade = dinoDaylightShadowFactor < 0.995;
          if (fade) ctx.globalAlpha = dinoDaylightShadowFactor;
          if (outerA >= 0.03) {
            const shOuter = getOvalShadowSprite(sRx + 1, ry + 0.5, outerA);
            ctx.drawImage(shOuter, Math.round(sx + sOffX - shOuter.width / 2), Math.round(sy - shOuter.height / 2));
          }
          const shSpr = getOvalShadowSprite(sRx, ry, mainA);
          ctx.drawImage(shSpr, Math.round(sx + sOffX - shSpr.width / 2), Math.round(sy - shSpr.height / 2));
          if (fade) ctx.globalAlpha = 1;
        } else {
          const mainA = quantAlpha(0.18 * daylightShadowFactor);
          if (mainA < 0.03) continue;
          const outerA = quantAlpha(Math.min(0.08, mainA * 0.44));
          if (outerA >= 0.03) {
            const shOuter = getOvalShadowSprite(sRx + 1, ry + 0.5, outerA);
            ctx.drawImage(shOuter, Math.round(sx + sOffX - shOuter.width / 2), Math.round(sy - shOuter.height / 2));
          }
          const shSpr = getOvalShadowSprite(sRx, ry, mainA);
          ctx.drawImage(shSpr, Math.round(sx + sOffX - shSpr.width / 2), Math.round(sy - shSpr.height / 2));
        }
      }
    }
    ctx.imageSmoothingEnabled = false;
    for (const a of actors) a.draw();

    // 6a. Iluminação bioluminescente roxa/violeta pré-cacheada nos props do Bosque de Cristal (zero gradiente por frame!)
    {
      const nightBoost = Math.min(1, timeInfo.nightAlpha * 1.45);
      for (const ch of activeChunks) {
        if (!ch.props || ch.props.length === 0) continue;
        const chWx = ch.cx * chunkPx;
        const chWy = ch.cy * chunkPx;
        if (chWx + chunkPx < camX - 128 || chWx > camX + viewW + 128 || chWy + chunkPx < camY - 128 || chWy > camY + viewH + 128) continue;
        for (let pi = 0; pi < ch.props.length; pi++) {
          const mp = ch.props[pi];
          const cfg = MYSTIC_GLOW_PROPS[mp.kind];
          if (!cfg) continue;
          const mtxPx = mp.tx * TILE_SIZE - camX;
          const mtyPx = mp.ty * TILE_SIZE - camY;
          if (mtxPx < -cfg.r - 48 || mtxPx > viewW + cfg.r + 48 || mtyPx < -cfg.r - 48 || mtyPx > viewH + cfg.r + 48) continue;
          const mOff = getLowFloraOrganicOffset(mp.kind, mp.tx, mp.ty);
          const gx = mtxPx + 16 + mOff.jx;
          const gy = mtyPx + cfg.yOff + mOff.jy;
          if (gx < -cfg.r - 16 || gx > viewW + cfg.r + 16 || gy < -cfg.r - 16 || gy > viewH + cfg.r + 16) continue;
          const pulse = 0.88 + 0.12 * Math.sin(animTick * 2.2 + mp.tx * 0.7 + mp.ty * 0.5);
          const alpha = (cfg.dayA + (cfg.nightA - cfg.dayA) * nightBoost) * pulse;
          const glowCv = getPurpleGlowCanvas(cfg.r, cfg.tone);
          ctx.globalAlpha = Math.min(0.60, alpha);
          ctx.drawImage(glowCv, Math.round(gx - glowCv.width * 0.5), Math.round(gy - glowCv.height * 0.5));
        }
      }
      ctx.globalAlpha = 1;
    }

    // 6a2. Vapor leve subindo de poças/lava visíveis no bioma Vulcânico (pool zero-alocação)
    {
      let visLavaCount = 0;
      for (const ch of activeChunks) {
        if (!ch.lavaCells || ch.lavaCells.length === 0) continue;
        const chWx = ch.cx * chunkPx;
        const chWy = ch.cy * chunkPx;
        if (chWx + chunkPx < camX - 32 || chWx > camX + viewW + 32 || chWy + chunkPx < camY - 32 || chWy > camY + viewH + 32) continue;
        visLavaCount += ch.lavaCells.length;
      }
      if (visLavaCount > 0) {
        volcanoSteamAcc = Math.min(volcanoSteamPool.length, volcanoSteamAcc + dt * Math.min(5.5, 1.5 + visLavaCount * 0.08));
        while (volcanoSteamAcc >= 1) {
          volcanoSteamAcc -= 1;
          for (const ch of activeChunks) {
            if (!ch.lavaCells || ch.lavaCells.length === 0) continue;
            const pick = ch.lavaCells[(Math.random() * ch.lavaCells.length) | 0];
            const wxL = (ch.cx * CHUNK_SIZE + pick[0]) * TILE_SIZE + 8 + Math.random() * 16;
            const wyL = (ch.cy * CHUNK_SIZE + pick[1]) * TILE_SIZE + 8 + Math.random() * 14;
            if (wxL < camX - 16 || wxL > camX + viewW + 16 || wyL < camY - 16 || wyL > camY + viewH + 16) continue;
            const slot = volcanoSteamPool[volcanoSteamCursor];
            volcanoSteamCursor = (volcanoSteamCursor + 1) % volcanoSteamPool.length;
            slot.active = true;
            slot.wx = wxL;
            slot.wy = wyL;
            slot.vx = (Math.random() - 0.5) * 7;
            slot.vy = -12 - Math.random() * 10;
            slot.t = 0;
            slot.dur = 1.4 + Math.random() * 0.9;
            slot.size = 3 + (Math.random() < 0.5 ? 1 : 0);
            break;
          }
        }
      }
      for (let i = 0; i < volcanoSteamPool.length; i++) {
        const vs = volcanoSteamPool[i];
        if (!vs.active) continue;
        vs.t += dt;
        if (vs.t >= vs.dur) { vs.active = false; continue; }
        vs.wx += (vs.vx + Math.sin(animTick * 2.4 + i) * 5) * dt;
        vs.wy += vs.vy * dt;
        if (vs.wx < camX - 24 || vs.wx > camX + viewW + 24 || vs.wy < camY - 24 || vs.wy > camY + viewH + 24) continue;
        const u = vs.t / vs.dur;
        const a = Math.sin(u * Math.PI) * 0.24;
        const sz = Math.round(vs.size + u * 2.5);
        ctx.fillStyle = `rgba(226, 222, 218, ${a.toFixed(3)})`;
        ctx.fillRect(Math.round(vs.wx - sz * 0.5), Math.round(vs.wy - sz * 0.35), sz, Math.max(2, Math.round(sz * 0.7)));
      }
    }

    // 6b. Partículas de passos, nuvens de poeira da corrida, respingos na água, terra da escavação e faíscas ✦
    for (let i = stepFx.length - 1; i >= 0; i--) {
      const pf = stepFx[i];
      pf.t += dt;
      if (pf.t >= pf.dur) {
        const last = stepFx.length - 1;
        if (i !== last) stepFx[i] = stepFx[last];
        stepFx.pop();
        continue;
      }
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      if (pf.x < camX - 24 || pf.x > camX + viewW + 24 || pf.y < camY - 24 || pf.y > camY + viewH + 24) continue;
      const prog = pf.t / pf.dur;
      const alpha = Math.max(0, 1 - prog);
      if (pf.kind === 'puff') {
        pf.vx *= (1 - Math.min(0.9, dt * 3.2));
        pf.vy -= 5 * dt;
        const r = (pf.size || 3) + prog * 3.2;
        const rx = Math.round(pf.x);
        const ry = Math.round(pf.y);
        ctx.globalAlpha = alpha * 0.78;
        ctx.fillStyle = pf.col;
        ctx.fillRect(Math.round(rx - r), Math.round(ry - r * 0.75), Math.round(r * 2), Math.round(r * 1.5));
        ctx.fillRect(Math.round(rx - r * 0.65), Math.round(ry - r), Math.round(r * 1.3), Math.round(r * 2));
      } else if (pf.kind === 'splash') {
        pf.vy += 120 * dt;
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = pf.col;
        ctx.fillRect(Math.round(pf.x), Math.round(pf.y), 3, 2);
      } else if (pf.kind === 'dirt') {
        pf.vy += 150 * dt;
        ctx.globalAlpha = alpha * 0.95;
        ctx.fillStyle = pf.col;
        ctx.fillRect(Math.round(pf.x), Math.round(pf.y), 3, 3);
      } else if (pf.kind === 'sparkle') {
        pf.vy += 22 * dt;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pf.col;
        const rx = Math.round(pf.x);
        const ry = Math.round(pf.y);
        ctx.fillRect(rx - 2, ry, 5, 1);
        ctx.fillRect(rx, ry - 2, 1, 5);
      } else {
        pf.vy += (pf.kind === 'leaf' ? 42 : 12) * dt;
        ctx.globalAlpha = pf.kind === 'leaf' ? alpha * 0.9 : alpha * 0.68;
        ctx.fillStyle = pf.col;
        const sz = pf.kind === 'leaf' ? 3 : 2;
        ctx.fillRect(Math.round(pf.x), Math.round(pf.y), sz, sz);
      }
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 7. Atmosfera do bioma + ciclo dinâmico de 6 minutos + clima natural (chuva leve e neblina)
    const currentBiomeDef = getBiomeDefAt(state.player.x, state.player.y);
    const currentTheme = currentBiomeDef.theme;
    const nearWaterAmt = measureNearWater(state.player.x, state.player.y);
    updateWeather(dt, currentBiomeDef.id, nearWaterAmt, timeInfo);
    const nearFireAmt = measureNearFire(state.player.x, state.player.y);
    Sound.updateAmbient(dt, {
      explore: state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE'),
      biome: currentBiomeDef.id,
      nearWater: nearWaterAmt,
      nearFire: nearFireAmt,
      rain: weatherState.rainIntensity,
      storm: weatherState.stormIntensity,
      wind: weatherState.windIntensity,
      isNight: timeInfo.phase === 'night'
    });
    if (THEME_TINT[currentTheme]) {
      ctx.fillStyle = THEME_TINT[currentTheme];
      ctx.fillRect(0, 0, viewW, viewH);
    }
    // Raios de sol diagonais ultra-discretos sem véu leitoso (preserva saturação e contraste máximos durante o dia!)
    const cloudCover = Math.max(weatherState.rainIntensity, weatherState.severity, weatherState.blizzardIntensity, weatherState.sulfurIntensity * 0.7);
    if (timeInfo.nightAlpha < 0.12 && cloudCover < 0.45 && currentBiomeDef.id !== 'volcano') {
      const sunStrength = (1 - timeInfo.nightAlpha * 6) * (1 - cloudCover * 0.85);
      ctx.save();
      for (let i = 0; i < 2; i++) {
        const pulse = 0.65 + 0.35 * Math.sin(animTick * 0.7 + i * 2.1);
        const rx = viewW * (0.16 + i * 0.42) + Math.sin(animTick * 0.25 + i) * 18;
        ctx.fillStyle = `rgba(255, 240, 178, ${(0.020 * pulse * sunStrength).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx + 56, 0);
        ctx.lineTo(rx + 170, viewH);
        ctx.lineTo(rx + 92, viewH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    if (timeInfo.duskAlpha > 0.005) {
      ctx.fillStyle = `rgba(224, 114, 42, ${timeInfo.duskAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
    if (timeInfo.dawnAlpha > 0.005) {
      ctx.fillStyle = `rgba(242, 182, 114, ${timeInfo.dawnAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // 8. Camada de iluminação noturna leve em offscreen canvas (60 FPS, zero shadowBlur):
    //    escuridão real de até 74% recortada suavemente pela Lanterna (quando ligada), Fogueiras, Acampamento, lava e âmbar!
    const nightDarkness = timeInfo.nightAlpha;
    if (nightDarkness > 0.015) {
      if (!lightMaskCanvas || lightMaskCanvas.width !== viewW || lightMaskCanvas.height !== viewH) {
        lightMaskCanvas = makeOffscreen(viewW, viewH);
        lightMaskCtx = lightMaskCanvas.getContext('2d');
      }
      const lc = lightMaskCtx;
      lc.globalCompositeOperation = 'source-over';
      lc.clearRect(0, 0, viewW, viewH);
      lc.fillStyle = `rgba(9, 16, 30, ${nightDarkness.toFixed(3)})`;
      lc.fillRect(0, 0, viewW, viewH);

      lc.globalCompositeOperation = 'destination-out';
      const nightCutSpr = getNightCutSprite();
      const cutRadial = (gx, gy, r, strength = 0.94) => {
        if (gx < -r || gx > viewW + r || gy < -r || gy > viewH + r) return;
        lc.globalAlpha = strength;
        lc.drawImage(nightCutSpr, gx - r, gy - r, r * 2, r * 2);
      };

      const firePulse = 0.90 + 0.10 * Math.sin(animTick * 7.5);

      // Iluminação contida da Vila do Acampamento Base (0,0): fogueira, postes e janelas (sem halo ambiente no cercado)
      if (Math.hypot(px, py) < 28) {
        for (const cl of CAMP_NIGHT_LIGHTS) {
          const lx = cl.x * TILE_SIZE - camX;
          const ly = cl.y * TILE_SIZE - camY;
          const mult = cl.flicker ? firePulse : (0.96 + 0.04 * Math.sin(animTick * 5.2 + cl.x));
          cutRadial(lx, ly, cl.r * mult, cl.str);
        }
      }

      if (state.activeCampfire && state.activeCampfire.lit !== false) {
        const pFireX = state.activeCampfire.x * TILE_SIZE + 16 - camX;
        const pFireY = state.activeCampfire.y * TILE_SIZE + 14 - camY;
        cutRadial(pFireX, pFireY, 80 * firePulse, 0.78);
      }
      if (state.worldEvents && state.worldEvents.meteorCrater && !state.worldEvents.meteorCrater.collected) {
        const mcX = state.worldEvents.meteorCrater.x * TILE_SIZE + 16 - camX;
        const mcY = state.worldEvents.meteorCrater.y * TILE_SIZE + 16 - camY;
        cutRadial(mcX, mcY, 52 * firePulse, 0.66);
      }

      // Lanterna do Explorador (recorta escuridão APENAS quando LIGADA; desligada não gera halo)
      const lanternOnNow = state.started && isLanternEnabled() && (mode === 'EXPLORE' || mode === 'DIALOGUE');
      let lanternBeam = null;
      if (lanternOnNow && state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE')) {
        const dirHand = { right: [10, -14], left: [-10, -14], down: [6, -12], up: [7, -15] }[state.player.dir] || [6, -12];
        const lOriginX = pFootX + dirHand[0] - camX;
        const lOriginY = pFootY + dirHand[1] - camY;
        const lStats = getLanternStats();
        const dirAngles = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
        const lAng = dirAngles[state.player.dir] ?? (Math.PI / 2);
        const lPulse = 0.96 + 0.04 * Math.sin(animTick * 9.5);
        const haloR = (42 + lStats.level * 10) * lPulse;
        const coneLen = (122 + lStats.level * 28) * lPulse;
        const halfSpread = lStats.halfSpread;
        lanternBeam = { ox: lOriginX, oy: lOriginY, ang: lAng, spread: halfSpread, len: coneLen, haloR, lv: lStats.level };

        // Círculo contido ao redor da lanterna + cone de luz suave em 2 passes angulares (sem shadowBlur!)
        cutRadial(lOriginX, lOriginY, haloR, 0.78);
        lc.globalAlpha = 1;
        for (const [spMult, str] of [[1.12, 0.38], [0.88, 0.76]]) {
          lc.save();
          lc.beginPath();
          lc.moveTo(lOriginX, lOriginY);
          lc.arc(lOriginX, lOriginY, coneLen, lAng - halfSpread * spMult, lAng + halfSpread * spMult);
          lc.closePath();
          const cg = lc.createRadialGradient(lOriginX, lOriginY, 6, lOriginX, lOriginY, coneLen);
          cg.addColorStop(0, `rgba(0,0,0,${str})`);
          cg.addColorStop(0.62, `rgba(0,0,0,${(str * 0.72).toFixed(3)})`);
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          lc.fillStyle = cg;
          lc.fill();
          lc.restore();
        }
      }

      // Recortes de luz APENAS para fontes reais de luz (lava e fogueiras/braseiros/tochas com p.light)
      for (const ch of activeChunks) {
        const chWx = ch.cx * chunkPx;
        const chWy = ch.cy * chunkPx;
        if (chWx + chunkPx < camX - 96 || chWx > camX + viewW + 96 || chWy + chunkPx < camY - 96 || chWy > camY + viewH + 96) continue;
        const ox = ch.cx * CHUNK_SIZE;
        const oy = ch.cy * CHUNK_SIZE;
        const lCells = ch.lavaCells;
        if (lCells && lCells.length > 0) {
          for (let li = 0; li < lCells.length; li++) {
            const lx = lCells[li][0];
            const ly = lCells[li][1];
            const lxPx = (ox + lx) * TILE_SIZE + 16 - camX;
            const lyPx = (oy + ly) * TILE_SIZE + 16 - camY;
            if (lxPx < -40 || lxPx > viewW + 40 || lyPx < -40 || lyPx > viewH + 40) continue;
            const lPulse = 0.88 + 0.12 * Math.sin(animTick * 4 + ox + lx + oy + ly);
            cutRadial(lxPx, lyPx, 32 * lPulse, 0.54);
          }
        }
        for (const p of ch.props) {
          const mg = MYSTIC_GLOW_PROPS[p.kind];
          if (mg) {
            const ptx = p.tx * TILE_SIZE - camX;
            const pty = p.ty * TILE_SIZE - camY;
            if (ptx < -110 || ptx > viewW + 110 || pty < -110 || pty > viewH + 110) continue;
            const mOff = getLowFloraOrganicOffset(p.kind, p.tx, p.ty);
            const pxS = ptx + 16 + mOff.jx;
            const pyS = pty + mg.yOff + mOff.jy;
            const mPulse = 0.90 + 0.10 * Math.sin(animTick * 2.2 + p.tx * 0.7 + p.ty * 0.5);
            cutRadial(pxS, pyS, mg.cutR * mPulse, 0.58);
            continue;
          }
          if (!p.light) continue;
          const pxS = p.tx * TILE_SIZE + 16 - camX;
          const pyS = p.ty * TILE_SIZE + 14 - camY;
          const vPulse = 0.90 + 0.10 * Math.sin(animTick * 6.5 + p.tx + p.ty);
          cutRadial(pxS, pyS, 70 * vPulse, 0.72);
        }
      }
      lc.globalAlpha = 1;

      // Aplica a máscara de escuridão já recortada sobre o mundo
      ctx.drawImage(lightMaskCanvas, 0, 0);

      // Toque quente suave ('source-over', amortecido na neve para nunca estourar branco!)
      const glowFactor = Math.min(1, nightDarkness * 1.45);
      const snowDamp = currentBiomeDef.id === 'snow' ? 0.52 : 1.0;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const drawSoftGlow = (gx, gy, r, rCol, gCol, bCol, alpha) => {
        if (gx < -r || gx > viewW + r || gy < -r || gy > viewH + r) return;
        const aEff = alpha * glowFactor * snowDamp;
        if (aEff < 0.004) return;
        const spr = getSoftGlowSprite(rCol, gCol, bCol);
        ctx.globalAlpha = aEff;
        ctx.drawImage(spr, Math.round(gx - r), Math.round(gy - r), Math.round(r * 2), Math.round(r * 2));
        ctx.globalAlpha = 1;
      };

      if (Math.hypot(px, py) < 28) {
        for (const cl of CAMP_NIGHT_LIGHTS) {
          const lx = cl.x * TILE_SIZE - camX;
          const ly = cl.y * TILE_SIZE - camY;
          const mult = cl.flicker ? firePulse : (0.96 + 0.04 * Math.sin(animTick * 5.2 + cl.x));
          drawSoftGlow(lx, ly, cl.glowR * mult, cl.rgb[0], cl.rgb[1], cl.rgb[2], cl.alpha);
        }
      }
      if (state.activeCampfire) {
        const pFireX = state.activeCampfire.x * TILE_SIZE + 16 - camX;
        const pFireY = state.activeCampfire.y * TILE_SIZE + 14 - camY;
        drawSoftGlow(pFireX, pFireY, 42 * firePulse, 255, 174, 72, 0.14);
      }
      if (state.worldEvents && state.worldEvents.meteorCrater && !state.worldEvents.meteorCrater.collected) {
        const mcX = state.worldEvents.meteorCrater.x * TILE_SIZE + 16 - camX;
        const mcY = state.worldEvents.meteorCrater.y * TILE_SIZE + 16 - camY;
        drawSoftGlow(mcX, mcY, 30 * firePulse, 255, 160, 74, 0.12);
      }
      if (lanternBeam) {
        drawSoftGlow(lanternBeam.ox, lanternBeam.oy, lanternBeam.haloR * 0.70, 255, 224, 146, 0.09);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(lanternBeam.ox, lanternBeam.oy);
        ctx.arc(lanternBeam.ox, lanternBeam.oy, lanternBeam.len, lanternBeam.ang - lanternBeam.spread, lanternBeam.ang + lanternBeam.spread);
        ctx.closePath();
        const coneGrad = ctx.createRadialGradient(lanternBeam.ox, lanternBeam.oy, 4, lanternBeam.ox, lanternBeam.oy, lanternBeam.len);
        coneGrad.addColorStop(0, `rgba(255, 236, 172, ${(0.07 * glowFactor * snowDamp).toFixed(3)})`);
        coneGrad.addColorStop(0.55, `rgba(255, 210, 122, ${(0.035 * glowFactor * snowDamp).toFixed(3)})`);
        coneGrad.addColorStop(1, 'rgba(255, 196, 92, 0)');
        ctx.fillStyle = coneGrad;
        ctx.fill();
        ctx.restore();
      }
      for (const ch of activeChunks) {
        const chWx = ch.cx * chunkPx;
        const chWy = ch.cy * chunkPx;
        if (chWx + chunkPx < camX - 64 || chWx > camX + viewW + 64 || chWy + chunkPx < camY - 64 || chWy > camY + viewH + 64) continue;
        const ox = ch.cx * CHUNK_SIZE;
        const oy = ch.cy * CHUNK_SIZE;
        const lCells = ch.lavaCells;
        if (lCells && lCells.length > 0) {
          for (let li = 0; li < lCells.length; li++) {
            const lx = lCells[li][0];
            const ly = lCells[li][1];
            const lxPx = (ox + lx) * TILE_SIZE + 16 - camX;
            const lyPx = (oy + ly) * TILE_SIZE + 16 - camY;
            if (lxPx < -32 || lxPx > viewW + 32 || lyPx < -32 || lyPx > viewH + 32) continue;
            const lPulse = 0.85 + 0.15 * Math.sin(animTick * 4 + ox + lx + oy + ly);
            drawSoftGlow(lxPx, lyPx, 18 * lPulse, 255, 118, 36, 0.11);
          }
        }
        for (const p of ch.props) {
          if (!p.light) continue;
          const pxS = p.tx * TILE_SIZE + 16 - camX;
          const pyS = p.ty * TILE_SIZE + 14 - camY;
          const vPulse = 0.88 + 0.12 * Math.sin(animTick * 6.5 + p.tx + p.ty);
          drawSoftGlow(pxS, pyS, 36 * vPulse, 255, 178, 76, 0.12);
        }
      }

      // Passe leve de brilho vivo ('lighter') à noite na fogueira, cristais/cogumelos e lava
      ctx.globalCompositeOperation = 'lighter';
      if (Math.hypot(px, py) < 28) {
        const fCampX = 0.5 * TILE_SIZE - camX;
        const fCampY = 0.4 * TILE_SIZE - camY;
        drawSoftGlow(fCampX, fCampY, 46 * firePulse, 255, 168, 62, 0.16);
      }
      if (state.activeCampfire && state.activeCampfire.lit !== false) {
        drawSoftGlow(state.activeCampfire.x * TILE_SIZE + 16 - camX, state.activeCampfire.y * TILE_SIZE + 14 - camY, 42 * firePulse, 255, 164, 58, 0.15);
      }
      for (const ch of activeChunks) {
        const chWx = ch.cx * chunkPx;
        const chWy = ch.cy * chunkPx;
        if (chWx + chunkPx < camX - 96 || chWx > camX + viewW + 96 || chWy + chunkPx < camY - 96 || chWy > camY + viewH + 96) continue;
        const ox = ch.cx * CHUNK_SIZE;
        const oy = ch.cy * CHUNK_SIZE;
        if (ch.lavaCells && ch.lavaCells.length > 0) {
          for (let li = 0; li < ch.lavaCells.length; li++) {
            const lx = ch.lavaCells[li][0];
            const ly = ch.lavaCells[li][1];
            const lxPx = (ox + lx) * TILE_SIZE + 16 - camX;
            const lyPx = (oy + ly) * TILE_SIZE + 16 - camY;
            if (lxPx < -34 || lxPx > viewW + 34 || lyPx < -34 || lyPx > viewH + 34) continue;
            const lPulse = 0.86 + 0.14 * Math.sin(animTick * 4.2 + ox + lx + oy + ly);
            drawSoftGlow(lxPx, lyPx, 20 * lPulse, 255, 112, 34, 0.14);
          }
        }
        if (ch.props && ch.props.length > 0) {
          for (let pi = 0; pi < ch.props.length; pi++) {
            const mp = ch.props[pi];
            const cfg = MYSTIC_GLOW_PROPS[mp.kind];
            if (!cfg) continue;
            const gx = mp.tx * TILE_SIZE - camX + 16;
            const gy = mp.ty * TILE_SIZE - camY + cfg.yOff;
            if (gx < -cfg.r - 16 || gx > viewW + cfg.r + 16 || gy < -cfg.r - 16 || gy > viewH + cfg.r + 16) continue;
            const pulse = 0.88 + 0.12 * Math.sin(animTick * 2.4 + mp.tx * 0.7 + mp.ty * 0.5);
            const gCv = getPurpleGlowCanvas(cfg.r, cfg.tone);
            ctx.globalAlpha = Math.min(0.32, (0.20 + cfg.nightA * 0.25) * glowFactor * snowDamp * pulse);
            ctx.drawImage(gCv, Math.round(gx - gCv.width * 0.5), Math.round(gy - gCv.height * 0.5));
            ctx.globalAlpha = 1;
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // Vaga-lumes brilhando à noite na Floresta, Manguezal, Pradarias e Pântanos
      if (currentBiomeDef.id === 'forest' || currentBiomeDef.id === 'mangue' || currentBiomeDef.id === 'meadow' || currentBiomeDef.id === 'swamp' || currentBiomeDef.id === 'camp') {
        const fireflyCount = currentBiomeDef.id === 'forest' ? 24 : currentBiomeDef.id === 'mangue' ? 20 : 14;
        for (let i = 0; i < fireflyCount; i++) {
          const fx = ((i * 97 + Math.sin(animTick * 0.7 + i * 2.1) * 34 + animTick * (4 + (i % 4))) % (viewW + 40) + (viewW + 40)) % (viewW + 40) - 20;
          const fy = ((i * 61 + Math.cos(animTick * 0.9 + i * 1.7) * 26) % (viewH + 30) + (viewH + 30)) % (viewH + 30) - 15;
          const blink = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(animTick * 2.6 + i * 1.9)), 2);
          drawSoftGlow(fx, fy, 10, 218, 255, 110, 0.48 * blink);
          ctx.fillStyle = `rgba(246, 255, 180, ${(0.88 * blink * glowFactor).toFixed(2)})`;
          ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
        }
      }
      ctx.restore();
    }

    updateWorldEvents(dt, timeInfo);
    drawWorldEventOverlays();
    drawWeatherOverlay(dt, timeInfo);
    updateDrawParticles(dt, currentTheme);
    ctx.drawImage(getVignette(), 0, 0);
    renderMinimap(false);

    // Dica contextual inteligente de interação sob os pés ou à frente (Picareta, Machado, Escaneamento Furtivo, Fogueira)
    if (!hudContextActionEl) hudContextActionEl = document.getElementById('hud-context-action');
    const ctxHintEl = hudContextActionEl;
    if (mode === 'EXPLORE') {
      const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const [dx, dy] = offsets[state.player.dir] || [0, 1];
      const fx = state.player.x + dx;
      const fy = state.player.y + dy;
      const npc = CAMP_NPCS.find((n) => n.x === fx && n.y === fy);
      const struct = CAMP_STRUCT_MAP.get(`${fx},${fy}`);
      const nearCampfire = Boolean(state.activeCampfire && (
        (state.activeCampfire.x === fx && state.activeCampfire.y === fy) ||
        (state.activeCampfire.x === state.player.x && state.activeCampfire.y === state.player.y)
      ));
      const underCell = getWorldTileData(state.player.x, state.player.y);
      const cell = getWorldTileData(fx, fy);
      const hasAmber = Boolean(cell && (cell.amberKey || (cell.prop && cell.prop.kind === 'amber_node')));
      const hasDig = Boolean((underCell && underCell.digKey) || (cell && cell.digKey));
      const forageKind = (underCell && underCell.forageKey) ? underCell.forageKind : (cell && cell.forageKey) ? cell.forageKind : null;
      const hasMeteor = Boolean(state.worldEvents && state.worldEvents.meteorCrater && !state.worldEvents.meteorCrater.collected && (
        (state.worldEvents.meteorCrater.x === fx && state.worldEvents.meteorCrater.y === fy) ||
        (state.worldEvents.meteorCrater.x === state.player.x && state.worldEvents.meteorCrater.y === state.player.y)
      ));
      const hasMeteorRareNest = Boolean(state.worldEvents && state.worldEvents.meteorRareNest && !state.worldEvents.meteorRareNest.collected && (
        (state.worldEvents.meteorRareNest.x === fx && state.worldEvents.meteorRareNest.y === fy) ||
        (state.worldEvents.meteorRareNest.x === state.player.x && state.worldEvents.meteorRareNest.y === state.player.y)
      ));
      const poiProp = (cell && cell.prop && POI_META[cell.prop.kind])
        ? cell.prop
        : (underCell && underCell.prop && POI_META[underCell.prop.kind])
          ? underCell.prop
          : null;
      const hasNest = Boolean(cell && cell.prop && cell.prop.kind === 'nest');
      const hasChop = Boolean(cell && cell.prop && CHOPPABLE_PROPS.has(cell.prop.kind));
      const hasBoulder = Boolean(cell && cell.prop && cell.prop.kind === 'boulder');
      const hasAmberRock = Boolean(cell && cell.prop && cell.prop.kind === 'amber_rock');
      const hasTracks = Boolean((underCell && underCell.trackSpecies) || (cell && cell.trackSpecies));
      const stealthScan = explorerState.isStealth()
        ? getActiveWildDinos().find((d) => Math.hypot(d.x - (state.player.x + 0.5), d.y - (state.player.y + 0.5)) < d.footRadius + 3.1)
        : null;

      const nearbyCampDino = findNearbyCampDino(state.player.x, state.player.y, fx, fy);
      const facingVillageNpc = findFacingVillageNpc(state.player.x, state.player.y, fx, fy);
      const villageActionProp = (cell && cell.prop && cell.prop.villageId && cell.prop.action) ? cell.prop : null;
      const hasAmberNugget = Boolean(
        (underCell && (underCell.nuggetKey || (underCell.prop && underCell.prop.kind === 'amber_nugget'))) ||
        (cell && (cell.nuggetKey || (cell.prop && cell.prop.kind === 'amber_nugget')))
      );
      let label = '';
      let toolBadge = '';
      if (hasMeteor) label = 'E: ☄ Meteoro';
      else if (cell && cell.prop && cell.prop.kind === 'totem_pillar') label = 'E: 🗿 Girar Totem';
      else if ((cell && cell.prop && cell.prop.kind === 'totem_clue') || (underCell && underCell.prop && underCell.prop.kind === 'totem_clue')) label = 'E: 📜 Ler Sequência';
      else if (cell && cell.prop && cell.prop.kind === 'totem_pedestal') label = 'E: 🗿 Pedestal Antigo';
      else if (hasMeteorRareNest) label = 'E: ✨ Ninho Raro (Meteoros)';
      else if (facingVillageNpc) label = `E: 💬 ${facingVillageNpc.name}`;
      else if (villageActionProp) label = villageActionProp.label || 'E: Interagir';
      else if (hasAmberNugget) label = 'E: ✦ Pepita de Âmbar';
      else if (nearbyCampDino) label = `E: 🦖 ${SPECIES_MAP[nearbyCampDino.speciesId].speciesName}`;
      else if (hasAmber || hasAmberRock || (poiProp && poiProp.kind === 'amber_crater')) {
        label = 'E: ✦ Depósito de Âmbar';
        toolBadge = 'pickaxe';
      } else if (poiProp && poiProp.kind === 'hot_spring') label = 'E: ♨ Fonte Termal';
      else if (hasDig) {
        label = 'E: Escavar';
        toolBadge = 'pickaxe';
      } else if (nearCampfire) label = 'E: 🔥 Fogueira';
      else if (forageKind === 'fish') label = 'E: Pescar';
      else if (forageKind === 'berries') label = 'E: Colher';
      else if (hasNest) label = (cell && cell.prop && cell.prop.hasGoldenEgg) ? 'E: ✨ Ninho Dourado' : 'E: 🥚 Ninho';
      else if (stealthScan) label = 'E: 🔍 Escanear';
      else if (hasChop) label = 'E: 🪓 Machado';
      else if (hasBoulder) {
        label = 'E: Quebrar Pedra';
        toolBadge = 'pickaxe';
      } else if (hasTracks) label = 'E: Pegadas';
      else if (npc) label = npc.label;
      else if (struct) label = struct.label;
      else if (isOnCabinPorch(state.player.x, state.player.y)) label = 'E: 🏡 Cabana / Equipamentos';

      if (ctxHintEl) {
        const shouldShow = Boolean(label);
        if (shouldShow && label !== lastHudContextLabel) {
          ctxHintEl.textContent = label;
          lastHudContextLabel = label;
        }
        if (shouldShow !== lastHudContextVisible) {
          ctxHintEl.classList.toggle('hidden', !shouldShow);
          lastHudContextVisible = shouldShow;
        }
      }

      // Renderiza rótulos flutuantes (variantes raras + dica contextual E:) com medição real, anti-sobreposição e clamping dentro da tela
      const placedLabelRects = [];
      // Reserva área do minimapa no canto superior direito para nenhum rótulo flutuante ficar atrás dele
      const minimapBox = { x: Math.max(0, viewW - 196), y: 0, w: 196, h: 204 };
      const rectsOverlap = (a, b) => !(a.x + a.w + 4 <= b.x || b.x + b.w + 4 <= a.x || a.y + a.h + 3 <= b.y || b.y + b.h + 3 <= a.y);
      const placeFloatingRect = (prefX, prefY, w, h, preferUp = false) => {
        const minX = 14;
        const maxX = Math.max(minX, viewW - w - 14);
        const minY = 14;
        const maxY = Math.max(minY, viewH - h - 14);
        let rx = Math.min(maxX, Math.max(minX, Math.round(prefX)));
        let ry = Math.min(maxY, Math.max(minY, Math.round(prefY)));
        const fits = (x, y) => {
          const cand = { x, y, w, h };
          if (rectsOverlap(cand, minimapBox)) return false;
          for (const ex of placedLabelRects) {
            if (rectsOverlap(cand, ex)) return false;
          }
          return true;
        };
        if (!fits(rx, ry)) {
          const step = h + 2;
          const dirs = preferUp ? [-1, 1] : [1, -1];
          let found = false;
          for (let k = 1; k <= 6 && !found; k++) {
            for (const d of dirs) {
              const ny = Math.min(maxY, Math.max(minY, ry + d * k * step));
              if (fits(rx, ny)) { ry = ny; found = true; break; }
            }
          }
          if (!found && rectsOverlap({ x: rx, y: ry, w, h }, minimapBox)) {
            rx = Math.max(minX, minimapBox.x - w - 8);
          }
        }
        const rect = { x: rx, y: ry, w, h };
        placedLabelRects.push(rect);
        return rect;
      };

      if (pendingFloatingTags.length > 0) {
        ctx.save();
        ctx.font = '600 8px system-ui, -apple-system, sans-serif';
        for (const tag of pendingFloatingTags) {
          const twPx = Math.ceil(ctx.measureText(tag.text).width) + 6;
          const thPx = 11;
          const sxTag = tag.worldX - camX - twPx / 2;
          const syTag = tag.worldY - camY;
          if (sxTag + twPx < -24 || sxTag > viewW + 24 || syTag + thPx < -24 || syTag > viewH + 24) continue;
          const box = placeFloatingRect(sxTag, syTag, twPx, thPx, false);
          ctx.fillStyle = 'rgba(18, 22, 26, 0.80)';
          ctx.fillRect(box.x, box.y, box.w, box.h);
          ctx.strokeStyle = tag.borderCol;
          ctx.lineWidth = 0.75;
          ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
          ctx.fillStyle = tag.textCol;
          ctx.fillText(tag.text, box.x + 3, box.y + 8.5);
        }
        ctx.restore();
      }

      if (label) {
        ctx.save();
        ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
        const hasBadge = toolBadge === 'pickaxe';
        const badgeSpace = hasBadge ? 22 : 0;
        const measuredW = Math.ceil(ctx.measureText(label).width);
        const bw = Math.min(viewW - 16, Math.max(112, measuredW + 22 + badgeSpace));
        const bh = 26;
        const screenPx = Math.round(px * TILE_SIZE - camX);
        const screenPy = Math.round(py * TILE_SIZE - camY);
        const prefY = screenPy - 48 < 10 ? (screenPy + 34) : (screenPy - 48);
        const box = placeFloatingRect(screenPx - Math.round(bw / 2) + 16, prefY, bw, bh, true);
        ctx.fillStyle = 'rgba(20, 25, 28, 0.94)';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.strokeStyle = '#E6A832';
        ctx.lineWidth = 2;
        ctx.strokeRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2);
        if (hasBadge) {
          const bx = box.x + 6;
          const by = box.y + 5;
          ctx.fillStyle = '#16362A';
          ctx.fillRect(bx, by, 16, 16);
          ctx.strokeStyle = '#72F2B6';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, 15, 15);
          ctx.fillStyle = '#D8FFEE';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('⛏', bx + 8, by + 8.5);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
        }
        ctx.fillStyle = '#F6CE62';
        ctx.fillText(label, box.x + 11 + badgeSpace, box.y + 18);
        ctx.restore();
      }
    } else if (ctxHintEl) {
      ctxHintEl.classList.add('hidden');
    }
  }

  /* ---- Persianas retrô: cada faixa fecha/abre com atraso escalonado ---- */
  function drawBlinds(cover) {
    const bands = 12;
    const bandH = viewH / bands;
    for (let i = 0; i < bands; i++) {
      const k = Math.max(0, Math.min(1, cover * 1.35 - (i / bands) * 0.35));
      if (k <= 0) continue;
      const h = Math.ceil(bandH * k) + (k >= 1 ? 1 : 0);
      const top = Math.round(i * bandH + bandH / 2 - h / 2);
      ctx.fillStyle = '#121618';
      ctx.fillRect(0, top, viewW, h);
      if (k < 1) {
        ctx.fillStyle = '#E6A832';
        ctx.fillRect(0, top, viewW, 1);
        ctx.fillRect(0, top + h - 1, viewW, 1);
      }
    }
  }

  function renderTransitionOverlay(dt) {
    transitionState.timer += dt;
    const t = Math.min(1, transitionState.timer / transitionState.duration);

    if (t < 0.28) {
      // leve zoom de impacto + flash retrô piscando
      const z = 1 + t * 0.12;
      const sw = viewW / z;
      const sh = viewH / z;
      ctx.drawImage(canvas, (viewW - sw) / 2, (viewH - sh) / 2, sw, sh, 0, 0, viewW, viewH);
      if (Math.floor(t * 14) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 248, 220, 0.58)';
        ctx.fillRect(0, 0, viewW, viewH);
      }
    } else {
      drawBlinds((t - 0.28) / 0.72);
    }

    if (transitionState.timer >= transitionState.duration) {
      const cfg = transitionState.pendingBattle;
      transitionState.pendingBattle = null;
      beginBattle(cfg);
    }
  }

  /* ---- Cenários de batalha 16-bit para todos os 6 biomas ---- */
  function getBattleCoords() {
    return {
      horizon: Math.round(viewH * 0.41),
      enemyBase: { x: Math.round(viewW * 0.73), y: Math.round(viewH * 0.445) },
      playerBase: { x: Math.round(viewW * 0.28), y: Math.round(viewH * 0.72) }
    };
  }

  function drawPlatform(c, cx, cy, rx, ry, theme, pattern) {
    const rimMap = {
      valley: '#9BDB7C',
      swamp: '#6BB59E',
      canyon: '#E2BE84',
      forest: '#68B86C',
      snow: '#EFF8FF',
      volcano: '#6A6068',
      sanctuary: '#A8F0BE'
    };
    const earthMap = {
      valley: '#6B4B2B',
      swamp: '#243D36',
      canyon: '#7A5432',
      forest: '#3A2B1C',
      snow: '#5B7890',
      volcano: '#2A2227',
      sanctuary: '#3B664A'
    };
    const rim = rimMap[theme] || '#9BDB7C';
    const earth = earthMap[theme] || '#6B4B2B';
    pixelEllipse(c, cx + 4, cy + 14, rx + 8, ry + 3, 'rgba(0,0,0,0.30)');
    pixelEllipse(c, cx, cy + 9, rx, ry, earth);
    pixelEllipse(c, cx, cy + 6, rx, ry, mixHex(earth, '#ffffff', 0.14));
    pixelEllipse(c, cx, cy, rx, ry, rim);
    pixelEllipse(c, cx, cy + 1, rx - 4, ry - 2, pattern);
    pixelEllipse(c, cx + 8, cy + 4, Math.round(rx * 0.5), Math.round(ry * 0.4), 'rgba(0,0,0,0.12)');
  }

  function bakeBattleBg(rawTheme) {
    const theme = rawTheme === 'plateau' ? 'canyon' : rawTheme === 'mangue' ? 'swamp' : (rawTheme || 'valley');
    const cv = makeOffscreen(viewW, viewH);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const { horizon, enemyBase, playerBase } = getBattleCoords();
    const sx = viewW / 640;

    const skies = {
      valley:    ['#4E9FCB', '#6DB6D6', '#8FCBDE', '#B2DEE0', '#D2EDDB', '#E6F3D2'],
      swamp:     ['#284D52', '#37676B', '#4A8180', '#639C96', '#84B8AE', '#A9D2C5'],
      canyon:    ['#A8623A', '#C47A48', '#DA9658', '#EBB572', '#F5D092', '#FCE5B8'],
      forest:    ['#153726', '#1E4C34', '#296543', '#3A8054', '#539E68', '#78BE82'],
      snow:      ['#366488', '#5282A8', '#78A6C8', '#A2CAE2', '#CAE4F2', '#E8F4FA'],
      volcano:   ['#241012', '#38171A', '#5A2518', '#7E3320', '#A94A26', '#D06A2E'],
      sanctuary: ['#2D7D8A', '#449BA0', '#67B8B0', '#96D4BE', '#C9E9C8', '#F2F5CE']
    }[theme] || ['#4E9FCB', '#8FCBDE', '#D2EDDB'];

    const bh = horizon / skies.length;
    skies.forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(0, Math.floor(i * bh), viewW, Math.ceil(bh) + 1);
    });

    if (theme === 'valley') {
      pixelCircle(c, 126 * sx, 68, 38, 'rgba(255, 244, 190, 0.24)');
      pixelCircle(c, 126 * sx, 68, 22, '#FFF6C4');
      drawSkyline(c, makeRidge([[110, 130, 112], [300, 150, 138], [520, 140, 120], [640, 90, 80]], 8, 3), horizon, '#7BAFAE', '#6A9C9E', 84, '#FFFFFF', '#D6E6EE');
      drawSkyline(c, makeRidge([[40, 110, 70], [240, 130, 84], [420, 120, 66], [600, 130, 78]], 10, 9), horizon, '#4F9560', '#3E7E4E');
      for (let x = -10; x < viewW + 16; x += 22) {
        const cy = horizon - 4 - ((hash2(x, 1, 4) * 8) | 0);
        pixelCircle(c, x, cy, 15, '#245E32');
        pixelCircle(c, x - 3, cy - 3, 11, '#2F7A3A');
      }
    } else if (theme === 'swamp') {
      pixelCircle(c, 490 * sx, 64, 34, 'rgba(210, 245, 235, 0.22)');
      pixelCircle(c, 490 * sx, 64, 18, '#E6FAF4');
      drawSkyline(c, makeRidge([[90, 160, 78], [320, 180, 92], [540, 160, 82]], 7, 14), horizon, '#39625D', '#2B4D49');
      // Ciprestes pantanosos e neblina baixa no horizonte
      for (let x = 18; x < viewW; x += 48) {
        const th = 44 + ((hash2(x, 2, 7) * 26) | 0);
        c.fillStyle = '#1E3B36';
        c.fillRect(x, horizon - th, 8, th);
        c.fillRect(x - 4, horizon - 10, 16, 10);
        pixelEllipse(c, x + 4, horizon - th, 22, 12, '#28524A');
        pixelEllipse(c, x + 4, horizon - th - 5, 15, 9, '#397064');
      }
      c.fillStyle = 'rgba(185, 232, 222, 0.28)';
      c.fillRect(0, horizon - 14, viewW, 14);
    } else if (theme === 'canyon') {
      pixelCircle(c, 470 * sx, 88, 46, 'rgba(255, 236, 180, 0.24)');
      pixelCircle(c, 470 * sx, 88, 25, '#FFF1C8');
      drawSkyline(c, makeRidge([[90, 150, 70], [330, 170, 92], [560, 150, 76]], 6, 5), horizon, '#D79E72', '#C08860');
      const mesas = [[24, 126, 74], [208, 166, 94], [412, 118, 66], [544, 86, 56]];
      for (const [mx0, mw0, mh] of mesas) {
        const mx = Math.round(mx0 * sx);
        const mw = Math.round(mw0 * sx);
        const top = horizon - mh;
        const bands = ['#B98258', '#A6714A', '#C58F62', '#9A6A44'];
        for (let y = top; y < horizon + 2; y += 8) {
          c.fillStyle = bands[((y - top) / 8) % bands.length | 0];
          c.fillRect(mx, y, mw, Math.min(8, horizon + 2 - y));
        }
        c.fillStyle = '#D9A774';
        c.fillRect(mx - 2, top - 3, mw + 4, 5);
      }
      // Cristais gigantes de âmbar ao fundo
      for (const cx0 of [168, 392, 530]) {
        const cxp = Math.round(cx0 * sx);
        c.fillStyle = '#D98C1E';
        c.beginPath();
        c.moveTo(cxp - 10, horizon);
        c.lineTo(cxp, horizon - 38);
        c.lineTo(cxp + 10, horizon);
        c.closePath();
        c.fill();
        c.fillStyle = '#FFE48A';
        c.fillRect(cxp - 2, horizon - 30, 3, 22);
      }
    } else if (theme === 'forest') {
      // Feixes suaves de sol filtrados pela mata jurássica fechada
      c.fillStyle = 'rgba(210, 250, 170, 0.10)';
      for (const rx0 of [110, 290, 470]) {
        const rx = Math.round(rx0 * sx);
        c.beginPath();
        c.moveTo(rx, 0);
        c.lineTo(rx + 36, 0);
        c.lineTo(rx + 84, horizon);
        c.lineTo(rx + 26, horizon);
        c.closePath();
        c.fill();
      }
      for (let x = 10; x < viewW; x += 54) {
        c.fillStyle = '#183622';
        c.fillRect(x, 18, 16, horizon - 16);
        c.fillStyle = '#254D31';
        c.fillRect(x + 2, 18, 5, horizon - 16);
        pixelCircle(c, x + 8, 26, 28, '#143B20');
        pixelCircle(c, x + 14, 34, 22, '#215E31');
      }
      for (let x = -8; x < viewW + 16; x += 24) {
        pixelCircle(c, x, horizon - 4, 16, '#1B4D28');
        pixelCircle(c, x + 4, horizon - 8, 11, '#2F7A3E');
      }
    } else if (theme === 'snow') {
      // Montanhas glaciais nevadas e pinheiros cobertos de neve na Tundra Pré-Histórica
      pixelCircle(c, 480 * sx, 68, 42, 'rgba(220, 245, 255, 0.28)');
      pixelCircle(c, 480 * sx, 68, 20, '#F6FCFF');
      drawSkyline(c, makeRidge([[90, 140, 128], [280, 170, 146], [490, 150, 134], [620, 100, 96]], 9, 31), horizon, '#8DB4CC', '#6E95B0', 64, '#FFFFFF', '#D8EEF8');
      drawSkyline(c, makeRidge([[40, 120, 74], [240, 140, 88], [460, 130, 80]], 10, 47), horizon, '#4E748C', '#38586E', 42, '#EAF6FC', '#BBD8E8');
      for (let x = 6; x < viewW; x += 28) {
        const h = 24 + ((hash2(x, 3, 19) * 16) | 0);
        c.fillStyle = '#1B3E4B';
        c.beginPath(); c.moveTo(x, horizon - h); c.lineTo(x + 12, horizon); c.lineTo(x - 12, horizon); c.closePath(); c.fill();
        c.fillStyle = '#EAF6FC';
        c.beginPath(); c.moveTo(x, horizon - h); c.lineTo(x + 6, horizon - h + 9); c.lineTo(x - 6, horizon - h + 9); c.closePath(); c.fill();
      }
    } else if (theme === 'badlands') {
      // Mesas estratificadas terracota e ocre do Cânion / Badlands
      pixelCircle(c, 480 * sx, 64, 46, 'rgba(255, 198, 128, 0.22)');
      pixelCircle(c, 480 * sx, 64, 22, '#FFE0A4');
      drawSkyline(c, makeRidge([[80, 180, 118], [290, 210, 134], [520, 190, 126]], 10, 19), horizon, '#B55B34', '#864024', 40, '#D88D4E', '#A85832');
      drawSkyline(c, makeRidge([[40, 130, 74], [240, 150, 82], [460, 140, 78], [600, 110, 62]], 8, 29), horizon + 4, '#8A4426', '#612D18');
    } else if (theme === 'mystic') {
      // Céu crepuscular violáceo, cogumelos e árvores bioluminescentes do Bosque de Cristal
      pixelCircle(c, 320 * sx, 72, 68, 'rgba(176, 98, 255, 0.22)');
      pixelCircle(c, 320 * sx, 72, 28, '#DFB4FF');
      drawSkyline(c, makeRidge([[90, 160, 108], [320, 200, 126], [550, 160, 102]], 9, 41), horizon, '#362356', '#211536');
      for (let x = 22; x < viewW; x += 58) {
        c.fillStyle = '#201830';
        c.fillRect(x, 28, 12, horizon - 26);
        pixelCircle(c, x + 6, 32, 24, '#462270');
        pixelCircle(c, x + 10, 36, 16, '#7C3CC4');
        pixelCircle(c, x + 4, 30, 4, '#C98CFF');
      }
      for (let x = 14; x < viewW; x += 48) {
        c.fillStyle = '#4A9EB8';
        c.fillRect(x, horizon - 18, 8, 18);
        c.fillStyle = '#9EF2FF';
        c.fillRect(x + 2, horizon - 14, 3, 8);
      }
    } else if (theme === 'sanctuary') {
      pixelCircle(c, 320 * sx, 64, 52, 'rgba(255, 246, 180, 0.28)');
      pixelCircle(c, 320 * sx, 64, 28, '#FFF9D2');
      drawSkyline(c, makeRidge([[80, 150, 96], [320, 190, 124], [560, 150, 98]], 7, 29), horizon, '#5CA89A', '#478B80');
      // Monólitos ancestrais e cristais na caldeira
      for (const mx0 of [120, 250, 390, 520]) {
        const mx = Math.round(mx0 * sx);
        c.fillStyle = '#9E8B6E';
        c.fillRect(mx - 8, horizon - 42, 16, 42);
        c.fillStyle = '#C7B496';
        c.fillRect(mx - 8, horizon - 42, 5, 42);
        c.fillStyle = '#FFE078';
        c.fillRect(mx - 3, horizon - 28, 6, 6);
      }
    } else {
      // Volcano (posicionado à esquerda para não alinhar fios de lava sob a boca do dino adversário)
      const vx = Math.round(205 * sx);
      pixelCircle(c, vx, horizon - 8, 110, 'rgba(255, 110, 40, 0.12)');
      drawSkyline(c, makeRidge([[50, 120, 56], [355, 130, 62], [560, 130, 74], [620, 90, 60]], 8, 11), horizon, '#4A2A2A', '#331C1E');
      drawSkyline(c, makeRidge([[205, 210, 146]], 14, 17), horizon, '#3A2A2E', '#241A1E');
      c.fillStyle = '#E8561E';
      for (let i = 0; i < 4; i++) {
        let x = vx + (i - 1.5) * 6;
        for (let y = horizon - 134; y < horizon; y += 2) {
          x += (hash2(y, i, 3) - 0.5) * 3 + (i - 1.5) * 0.6;
          c.fillRect(Math.round(x), y, 3, 2);
        }
      }
      c.fillStyle = '#FFC75A';
      c.fillRect(vx - 6, horizon - 146, 12, 4);
      drawSkyline(c, makeRidge([[110, 150, 34], [320, 130, 26], [500, 170, 38]], 6, 23), horizon + 6, '#1F1619', '#150F11');
    }

    const gid = THEME_BASE_GROUND[theme] ?? 0;
    const pattern = c.createPattern(getGroundTile(gid, 0, 1), 'repeat');
    c.fillStyle = pattern;
    c.fillRect(0, horizon, viewW, viewH - horizon);

    const hazeMap = {
      valley: '#D2EDDB',
      swamp: '#9FD0C4',
      canyon: '#F5D092',
      badlands: '#E89B62',
      mystic: '#8A5CC8',
      forest: '#6EB57A',
      volcano: '#C8622C',
      sanctuary: '#E4F2C6'
    };
    const haze = hazeMap[theme] || '#D2EDDB';
    for (let i = 0; i < 6; i++) {
      c.globalAlpha = 0.28 - i * 0.042;
      c.fillStyle = haze;
      c.fillRect(0, horizon + i * 10, viewW, 10);
    }
    c.globalAlpha = 1;

    // textura de primeiro plano limpa e discreta conforme o bioma
    const decorKinds = (DECOR_TABLE[theme] || DECOR_TABLE.valley).map((e) => e[0]);
    const drng = mulberry32(900 + theme.length * 17 + viewW);
    for (let i = 0; i < 28; i++) {
      const dx = Math.round(drng() * viewW);
      const dy = Math.round(horizon + 16 + drng() * (viewH - horizon - 40));
      paintDecor(c, decorKinds[(drng() * decorKinds.length) | 0], dx, dy, theme, drng());
    }

    drawPlatform(c, enemyBase.x, enemyBase.y, 100, 24, theme, pattern);
    drawPlatform(c, playerBase.x, playerBase.y, 118, 28, theme, pattern);
    return cv;
  }

  function getBattleBg(theme) {
    const key = `${theme}_${viewW}x${viewH}`;
    if (!battleBgCache[key]) battleBgCache[key] = bakeBattleBg(theme);
    return battleBgCache[key];
  }

  const cloudCache = [];
  function getCloud(i) {
    if (cloudCache[i]) return cloudCache[i];
    const sizes = [[70, 22], [96, 28], [58, 18]];
    const [w, h] = sizes[i % 3];
    const cv = makeOffscreen(w + 8, h + 8);
    const c = cv.getContext('2d');
    const rng = mulberry32(31 + i);
    for (let n = 0; n < 5; n++) {
      const rr = 7 + ((rng() * h * 0.45) | 0);
      const cx = 10 + n * ((w - 20) / 4);
      const cy = h - rr + 2 - ((rng() * 6) | 0);
      pixelCircle(c, Math.round(cx), cy + 2, rr, '#C4D8E4');
    }
    for (let n = 0; n < 5; n++) {
      const rr = 7 + ((rng() * h * 0.45) | 0);
      const cx = 10 + n * ((w - 20) / 4);
      const cy = h - rr - ((rng() * 6) | 0);
      pixelCircle(c, Math.round(cx), cy, rr, '#F6FAFC');
    }
    cloudCache[i] = cv;
    return cv;
  }

  function drawBattleBackdropMotion(theme) {
    const { horizon } = getBattleCoords();
    const t = animTick;
    const sx = viewW / 640;
    if (theme === 'volcano') {
      const vx = Math.round(205 * sx);
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.fillStyle = `rgba(255, 150, 50, ${0.18 + pulse * 0.22})`;
      ctx.fillRect(vx - 12, horizon - 150, 28, 8);
      for (let i = 0; i < 6; i++) {
        const tt = ((t * 14 + i * 22) % 130);
        const a = 0.55 - tt / 260;
        ctx.globalAlpha = Math.max(0, a);
        pixelCircle(ctx, vx + Math.round(Math.sin(t + i) * 8) + i * 3 - 8, horizon - 152 - Math.round(tt), 8 + Math.round(tt / 10), '#5A4A50');
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (theme === 'forest') {
      // feixes de luz que pulsam entre as copas
      ctx.fillStyle = '#E4FFB8';
      [110, 290, 470].forEach((rx0, i) => {
        const rx = Math.round(rx0 * sx);
        ctx.globalAlpha = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 2));
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx + 36, 0);
        ctx.lineTo(rx + 84, horizon);
        ctx.lineTo(rx + 26, horizon);
        ctx.closePath();
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      return;
    }

    // nuvens em parallax (rápidas na frente, lentas ao fundo)
    for (let i = 0; i < 3; i++) {
      const x = ((i * 230 + t * (6 + i * 2.5)) % (viewW + 160)) - 90;
      ctx.globalAlpha = (theme === 'canyon' || theme === 'swamp') ? 0.5 : 0.9;
      ctx.drawImage(getCloud(i), Math.round(x), 18 + i * 32);
    }
    ctx.globalAlpha = 1;

    if (theme === 'valley' || theme === 'canyon') {
      // pássaros / pterossauros distantes batendo asas
      ctx.fillStyle = theme === 'valley' ? '#2A4A3A' : '#5A3320';
      for (let i = 0; i < 3; i++) {
        const bx = Math.round(((t * (16 + i * 4) + i * 210) % (viewW + 80)) - 40);
        const by = Math.round(58 + i * 24 + Math.sin(t * 1.6 + i) * 6);
        if (Math.floor(t * 5 + i) % 2 === 0) {
          ctx.fillRect(bx, by, 3, 1); ctx.fillRect(bx + 3, by - 1, 2, 1); ctx.fillRect(bx + 5, by, 3, 1);
        } else {
          ctx.fillRect(bx, by - 2, 2, 1); ctx.fillRect(bx + 2, by - 1, 3, 1); ctx.fillRect(bx + 5, by - 2, 2, 1);
        }
      }
    } else if (theme === 'swamp') {
      // faixas de névoa baixas deslizando sobre a água
      ctx.fillStyle = '#CFF3EA';
      for (let i = 0; i < 4; i++) {
        const mx = ((t * (7 + i * 3) + i * 150) % (viewW + 260)) - 260;
        ctx.globalAlpha = 0.07 + 0.03 * i;
        ctx.fillRect(Math.round(mx), horizon - 8 + i * 9, 260, 6);
      }
      ctx.globalAlpha = 1;
    } else if (theme === 'snow') {
      // Flocos de neve leves caindo no horizonte da batalha glacial
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 16; i++) {
        const fx = ((i * 53 + Math.sin(t * 1.2 + i) * 18 - t * 14) % viewW + viewW) % viewW;
        const fy = ((i * 37 + t * (22 + (i % 4) * 6)) % horizon);
        ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
      }
    } else if (theme === 'mystic') {
      // Esporos bioluminescentes violetas e cianos subindo suavemente no fundo da batalha
      for (let i = 0; i < 14; i++) {
        const fx = ((i * 67 + Math.sin(t * 1.1 + i * 1.7) * 14) % viewW + viewW) % viewW;
        const fy = ((horizon - ((i * 29 + t * (10 + (i % 4) * 4)) % Math.max(40, horizon))));
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.2 + i));
        ctx.globalAlpha = pulse * 0.78;
        ctx.fillStyle = i % 3 === 0 ? '#84F4FF' : '#D494FF';
        ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
      }
      ctx.globalAlpha = 1;
    } else if (theme === 'sanctuary') {
      const gx = Math.round(320 * sx);
      pixelCircle(ctx, gx, 64, Math.round(40 + Math.sin(t * 1.8) * 4), `rgba(255, 246, 180, ${0.10 + 0.05 * Math.sin(t * 1.8)})`);
    }
  }

  /* ---- Respiração, flash branco e efeitos de golpe por tipo elemental ---- */
  const whiteSpriteCache = new WeakMap();
  function getWhiteSprite(spr) {
    let w = whiteSpriteCache.get(spr);
    if (w) return w;
    w = makeOffscreen(spr.width, spr.height);
    const c = w.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(spr, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, spr.width, spr.height);
    whiteSpriteCache.set(spr, w);
    return w;
  }

  function drawBattleDino(spr, cx, groundY, size, o) {
    const breath = Math.sin(animTick * 2.4 + o.phase);
    if (spr._png) {
      // PNG próprio: resolução nativa 1:1 com ampliação inteira nítida (imageSmoothingEnabled = false, sem ctx.filter)
      const maxAboveP = Math.max(60, groundY - 8);
      const maxLeftP = Math.max(60, cx - 6);
      const maxRightP = Math.max(60, viewW - cx - 6);
      const ancY = spr._battleAnchorY ?? spr._anchorPxY;
      const ancX = spr._anchorPxX;
      let k = spr.width <= 40 ? 3 : 2;
      const fits = (kk) => ancY * kk <= maxAboveP && ancX * kk <= maxLeftP && (spr.width - ancX) * kk <= maxRightP;
      while (k > 1 && !fits(k)) k -= 1;
      const fitP = Math.min(1, maxAboveP / Math.max(1, ancY * k), maxLeftP / Math.max(1, ancX * k), maxRightP / Math.max(1, (spr.width - ancX) * k));
      const useSpr = (fitP < 0.999) ? getScaledPngSprite(spr, k * fitP) : spr;
      const dW = (fitP < 0.999) ? useSpr.width : (spr.width * k);
      const dH = (fitP < 0.999) ? useSpr.height : (spr.height * k);
      const drawAncX = (fitP < 0.999) ? useSpr._anchorPxX : (ancX * k);
      const drawAncY = (fitP < 0.999) ? (useSpr._battleAnchorY ?? useSpr._anchorPxY) : (ancY * k);
      const bobP = Math.round(Math.sin(animTick * 2.6 + o.phase) * 1.5);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.filter = 'none';
      ctx.translate(Math.round(cx + o.dx), Math.round(groundY + o.dy + bobP));
      ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
      if (!o.white) {
        // Halo sutil claro atrás do dinossauro na plataforma circular para manter nitidez e contraste sem filtrar o sprite
        const backCy = -Math.round(drawAncY * 0.48);
        const backR = Math.round(Math.max(dW, dH) * 0.56);
        const bgGlow = ctx.createRadialGradient(0, backCy, 4, 0, backCy, backR);
        bgGlow.addColorStop(0, spr._alfa ? 'rgba(255, 224, 132, 0.24)' : 'rgba(255, 250, 232, 0.16)');
        bgGlow.addColorStop(0.65, spr._alfa ? 'rgba(242, 186, 76, 0.10)' : 'rgba(255, 248, 224, 0.06)');
        bgGlow.addColorStop(1, 'rgba(255, 248, 224, 0)');
        ctx.fillStyle = bgGlow;
        ctx.fillRect(-backR, backCy - backR, backR * 2, backR * 2);
      }
      ctx.drawImage(o.white ? getWhiteSprite(useSpr) : useSpr, 0, 0, useSpr.width, useSpr.height, -Math.round(drawAncX), -Math.round(drawAncY), Math.round(dW), Math.round(dH));
      ctx.restore();
      return;
    }
    let drawW = Math.round(size * (spr._scaleW || 1));
    let drawH = Math.round(size * (spr._scaleH || 1));
    const fxRatio = spr._footX !== undefined ? spr._footX : 0.5;
    const fyRatio = spr._footY !== undefined ? spr._footY : 0.89;
    // Garante enquadramento limpo sem cortar cabeça ou cauda mesmo em espécies gigantes (ex.: Braquiossauro / Estegossauro)
    const maxAbove = Math.max(96, groundY - 8);
    const maxLeft = Math.max(96, cx - 6);
    const maxRight = Math.max(96, viewW - cx - 6);
    let fit = 1;
    if (drawH * fyRatio > maxAbove) fit = Math.min(fit, maxAbove / (drawH * fyRatio));
    if (drawW * fxRatio > maxLeft) fit = Math.min(fit, maxLeft / (drawW * fxRatio));
    if (drawW * (1 - fxRatio) > maxRight) fit = Math.min(fit, maxRight / (drawW * (1 - fxRatio)));
    if (fit < 1) {
      drawW = Math.round(drawW * fit);
      drawH = Math.round(drawH * fit);
    }
    const anchorX = Math.round(drawW * fxRatio);
    const anchorY = Math.round(drawH * fyRatio);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.filter = 'none';
    ctx.translate(Math.round(cx + o.dx), Math.round(groundY + o.dy + Math.round(breath * 1.5)));
    ctx.scale(1 - breath * 0.014, 1 + breath * 0.028);
    ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    ctx.drawImage(o.white ? getWhiteSprite(spr) : spr, 0, 0, spr.width, spr.height, -anchorX, -anchorY, drawW, drawH);
    ctx.restore();
  }

  function battleSpriteScale() {
    return Math.min(1, Math.max(0.76, viewW / 620));
  }

  function battleAnchor(side) {
    const { enemyBase, playerBase } = getBattleCoords();
    const s = battleSpriteScale();
    return side === 'enemy'
      ? { x: enemyBase.x, y: enemyBase.y - 52 * s }
      : { x: playerBase.x, y: playerBase.y - 70 * s };
  }

  function spawnMoveFx(fromSide, type) {
    if (!battle) return;
    const from = battleAnchor(fromSide);
    const to = battleAnchor(fromSide === 'player' ? 'enemy' : 'player');
    const parts = [];
    const n = type === 'rocha' ? 9 : 14;
    for (let i = 0; i < n; i++) {
      parts.push({
        d: i * 0.026,
        ox: (Math.random() - 0.5) * 20,
        oy: (Math.random() - 0.5) * 20,
        sp: 0.85 + Math.random() * 0.35,
        vx: (Math.random() - 0.5) * 170,
        vy: -30 - Math.random() * 130,
        r: Math.random()
      });
    }
    battle.fx.push({ type, t: 0, from, to, parts, travel: 0.34, burst: 0.42 });
  }

  // O flash/tremor do alvo só começa quando o golpe "chega" (sincronizado com a partícula)
  function queueImpact(targetSide, shake) {
    if (!battle) return;
    battle.pendingImpact = { target: targetSide, delay: 0.36, shake };
  }

  function drawFxParticle(type, x, y, p, burstLife, u) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const fade = burstLife === null ? 1 : 1 - burstLife;
    ctx.globalAlpha = Math.max(0, fade);
    if (type === 'fogo') {
      const s = Math.max(2, Math.round((burstLife === null ? 6 + (1 - u) * 3 : 6 * (1 - burstLife) + 2)));
      ctx.fillStyle = p.r < 0.33 ? '#FFE98A' : p.r < 0.66 ? '#FF9A3C' : '#E8561E';
      ctx.fillRect(rx - (s >> 1), ry - (s >> 1), s, s);
      ctx.fillStyle = '#FFF6C2';
      ctx.fillRect(rx - 1, ry - 1, 2, 2);
    } else if (type === 'planta') {
      const flip = Math.sin(animTick * 18 + p.r * 9) > 0;
      ctx.fillStyle = p.r < 0.5 ? '#7CCB6C' : '#4FA350';
      ctx.fillRect(rx, ry, flip ? 4 : 2, flip ? 2 : 4);
      ctx.fillStyle = '#2F7A3A';
      ctx.fillRect(rx + (flip ? 3 : 1), ry + (flip ? 1 : 3), 1, 1);
    } else if (type === 'agua') {
      const r = 2 + ((p.r * 3) | 0);
      pixelCircle(ctx, rx, ry, r, '#2A80AB');
      pixelCircle(ctx, rx, ry, Math.max(1, r - 1), '#9ADBF2');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(rx - 1, ry - 1, 1, 1);
    } else {
      // rocha: estilhaços angulosos
      const s = 4 + ((p.r * 3) | 0);
      ctx.fillStyle = '#5E5046';
      ctx.fillRect(rx, ry, s, s);
      ctx.fillStyle = '#8C7A6B';
      ctx.fillRect(rx, ry, s - 1, s - 1);
      ctx.fillStyle = '#C2B09C';
      ctx.fillRect(rx, ry, s - 2, 1);
    }
    ctx.globalAlpha = 1;
  }

  function updateDrawBattleFx(dt) {
    if (!battle || battle.fx.length === 0) return;
    for (const fx of battle.fx) {
      fx.t += dt;
      for (const p of fx.parts) {
        const lt = fx.t - p.d;
        if (lt < 0) continue;
        const travel = fx.travel * p.sp;
        if (lt < travel) {
          const u = lt / travel;
          const e = u * u * (3 - 2 * u);
          const sway = Math.sin(u * Math.PI);
          let x = fx.from.x + (fx.to.x - fx.from.x) * e + p.ox * sway;
          let y = fx.from.y + (fx.to.y - fx.from.y) * e + p.oy * sway;
          if (fx.type === 'rocha') y -= sway * 46;
          else if (fx.type === 'planta') { x += Math.sin(u * 12 + p.r * 6) * 8; y += Math.cos(u * 9 + p.r * 6) * 6; }
          else if (fx.type === 'agua') y += Math.sin(u * 10 + p.r * 6) * 5;
          drawFxParticle(fx.type, x, y, p, null, u);
        } else {
          const bt = lt - travel;
          if (bt < fx.burst) {
            const g = fx.type === 'rocha' ? 520 : fx.type === 'agua' ? 360 : fx.type === 'planta' ? 120 : -80;
            const x = fx.to.x + p.vx * bt;
            const y = fx.to.y + p.vy * bt + 0.5 * g * bt * bt;
            drawFxParticle(fx.type, x, y, p, bt / fx.burst, 1);
          }
        }
      }
    }
    battle.fx = battle.fx.filter((fx) => fx.t < 1.4);
  }

  function renderBattleScene(dt) {
    const pDino = getActivePlayerDino();
    const eDino = getActiveEnemyDino();
    const { enemyBase, playerBase } = getBattleCoords();

    battle.introT += dt;

    // impacto sincronizado com a chegada da partícula do golpe
    if (battle.pendingImpact) {
      battle.pendingImpact.delay -= dt;
      if (battle.pendingImpact.delay <= 0) {
        battle.flashTarget = battle.pendingImpact.target;
        battle.flashTimer = 0.32;
        if (battle.pendingImpact.shake) battle.shakeTimer = battle.pendingImpact.shake;
        battle.pendingImpact = null;
      }
    }

    if (battle.shakeTimer > 0) battle.shakeTimer = Math.max(0, battle.shakeTimer - dt);
    if (battle.flashTimer > 0) battle.flashTimer = Math.max(0, battle.flashTimer - dt);
    if (battle.lungeTimer > 0) battle.lungeTimer = Math.max(0, battle.lungeTimer - dt);
    if (battle.sparkleTimer > 0) battle.sparkleTimer = Math.max(0, battle.sparkleTimer - dt);

    // animação de derrota (afundar e desvanecer) só após o golpe acertar
    const settled = !battle.pendingImpact && battle.flashTimer <= 0;
    if (battle.faintKeyE !== battle.enemyIndex) { battle.faintKeyE = battle.enemyIndex; battle.faintE = 0; }
    if (battle.faintKeyP !== battle.playerIndex) { battle.faintKeyP = battle.playerIndex; battle.faintP = 0; }
    if (eDino.hp <= 0 && settled) battle.faintE += dt;
    if (pDino.hp <= 0 && settled) battle.faintP += dt;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.filter = 'none';
    if (battle.shakeTimer > 0) ctx.translate(Math.round((Math.random() - 0.5) * 8), Math.round((Math.random() - 0.5) * 8));

    ctx.drawImage(getBattleBg(battle.theme), 0, 0);
    drawBattleBackdropMotion(battle.theme);

    const spriteScale = battleSpriteScale();
    const eDrawSize = Math.round(146 * spriteScale * getDinoBattleScale(eDino.speciesId));
    const pDrawSize = Math.round(202 * spriteScale * getDinoBattleScale(pDino.speciesId));

    const introE = Math.min(1, battle.introT / 0.30);
    const easeIn = 1 - Math.pow(1 - introE, 3);
    const lungeCurve = (target) => (battle.lungeTarget === target && battle.lungeTimer > 0
      ? Math.sin((1 - battle.lungeTimer / 0.22) * Math.PI)
      : 0);
    const hurt = (target) => battle.flashTarget === target && battle.flashTimer > 0;

    // Adversário (entra deslizando da direita)
    const eSprite = getDinoSprite(eDino.speciesId, 'front', eDino.variant);
    const eHurt = hurt('enemy');
    const eL = lungeCurve('enemy');
    const eFaintK = Math.min(1, battle.faintE / 0.5);

    if (battle.captureAnim) {
      battle.captureAnim.t += dt;
      const ct = battle.captureAnim.t;
      if (ct < 0.45) {
        drawBattleDino(eSprite, enemyBase.x, enemyBase.y, eDrawSize, { phase: 0, dx: 0, dy: 0 });
        const p = ct / 0.45;
        const sx0 = playerBase.x + (enemyBase.x - playerBase.x) * p;
        const sy0 = (playerBase.y - 46) + (enemyBase.y - 60 - (playerBase.y - 46)) * p - Math.sin(p * Math.PI) * 120;
        drawAmberSphere(ctx, sx0, sy0, battle.captureAnim.itemId === 'amberGold');
      } else {
        const wobble = Math.round(Math.sin((ct - 0.45) * 18) * 6);
        drawAmberSphere(ctx, enemyBase.x + wobble, enemyBase.y - 12, battle.captureAnim.itemId === 'amberGold');
      }
    } else if (eFaintK < 1) {
      pixelEllipse(ctx, enemyBase.x, enemyBase.y + 2, eDrawSize * 0.3 * (1 - eFaintK), 7, 'rgba(0,0,0,0.22)');
      // Feixe suave traseiro (12% opacidade) atrás de adversários raros em batalha (nunca ofusca o sprite)
      if (eDino.variant === 'albino' || eDino.variant === 'melanico') {
        ctx.save();
        const bW = Math.round(eDrawSize * 0.44);
        const bTop = Math.max(0, enemyBase.y - Math.round(eDrawSize * 1.05));
        const bGrad = ctx.createLinearGradient(enemyBase.x, bTop, enemyBase.x, enemyBase.y);
        if (eDino.variant === 'albino') {
          bGrad.addColorStop(0, 'rgba(245, 239, 230, 0)');
          bGrad.addColorStop(1, 'rgba(245, 239, 230, 0.13)');
        } else {
          bGrad.addColorStop(0, 'rgba(248, 206, 98, 0)');
          bGrad.addColorStop(1, 'rgba(248, 206, 98, 0.14)');
        }
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.moveTo(enemyBase.x - Math.round(bW * 0.55), bTop);
        ctx.lineTo(enemyBase.x + Math.round(bW * 0.55), bTop);
        ctx.lineTo(enemyBase.x + bW, enemyBase.y);
        ctx.lineTo(enemyBase.x - bW, enemyBase.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      drawBattleDino(eSprite, enemyBase.x, enemyBase.y, eDrawSize, {
        phase: 0,
        dx: (1 - easeIn) * 260 - eL * 38 + (eHurt ? Math.sin(battle.flashTimer * 90) * 6 : 0),
        dy: eL * 17 + eFaintK * 30,
        white: eHurt && Math.floor(battle.flashTimer * 26) % 2 === 0,
        alpha: 1 - eFaintK
      });
      if (battle.sparkleTimer > 0) {
        for (let i = 0; i < 6; i++) {
          const ang = animTick * 3.8 + (i * Math.PI * 2) / 6;
          const sx0 = Math.round(enemyBase.x + Math.cos(ang) * 78 * spriteScale);
          const sy0 = Math.round(enemyBase.y - 58 * spriteScale + Math.sin(ang) * 58 * spriteScale);
          ctx.fillStyle = i % 2 === 0 ? '#EEDCA8' : '#F5EFE6';
          ctx.fillRect(sx0 - 3, sy0, 7, 1);
          ctx.fillRect(sx0, sy0 - 3, 1, 7);
        }
      }
    }

    // Jogador (entra deslizando da esquerda) ou cena de evolução
    const pHurt = hurt('player');
    const pL = lungeCurve('player');
    const pFaintK = Math.min(1, battle.faintP / 0.5);

    if (battle.evolveAnim) {
      battle.evolveAnim.t += dt;
      const showNew = Math.floor(battle.evolveAnim.t * 10) % 2 === 0;
      const evoSprite = getDinoSprite(showNew ? battle.evolveAnim.newId : battle.evolveAnim.oldId, 'back', pDino.variant);
      const rad = Math.round((74 + Math.sin(battle.evolveAnim.t * 16) * 10) * spriteScale);
      pixelCircle(ctx, playerBase.x, playerBase.y - 72 * spriteScale, rad, 'rgba(246, 206, 98, 0.35)');
      pixelCircle(ctx, playerBase.x, playerBase.y - 72 * spriteScale, Math.round(rad * 0.62), 'rgba(255, 246, 200, 0.4)');
      drawBattleDino(evoSprite, playerBase.x, playerBase.y, pDrawSize, { phase: 1.4, dx: 0, dy: 0 });
    } else if (pFaintK < 1) {
      pixelEllipse(ctx, playerBase.x, playerBase.y + 2, pDrawSize * 0.3 * (1 - pFaintK), 9, 'rgba(0,0,0,0.22)');
      drawBattleDino(getDinoSprite(pDino.speciesId, 'back', pDino.variant), playerBase.x, playerBase.y, pDrawSize, {
        phase: 1.4,
        dx: -(1 - easeIn) * 260 + pL * 38 + (pHurt ? Math.sin(battle.flashTimer * 90) * 6 : 0),
        dy: -pL * 17 + pFaintK * 34,
        white: pHurt && Math.floor(battle.flashTimer * 26) % 2 === 0,
        alpha: 1 - pFaintK
      });
    }

    updateDrawBattleFx(dt);
    updateDrawParticles(dt, battle.theme);

    // persianas abrindo na entrada da batalha (ágil)
    if (battle.introT < 0.22) drawBlinds(1 - battle.introT / 0.22);
    ctx.restore();
  }

  function drawAmberSphere(c, cx, cy, isGold) {
    const x = Math.round(cx);
    const y = Math.round(cy);
    pixelCircle(c, x, y, 13, OUTLINE);
    pixelCircle(c, x, y, 11, isGold ? '#C99A14' : '#A8620F');
    pixelCircle(c, x - 1, y - 1, 9, isGold ? '#F2C633' : '#D9922A');
    pixelCircle(c, x - 2, y - 3, 6, isGold ? '#FFE98A' : '#F2B84A');
    c.fillStyle = '#F2E8CF';
    c.fillRect(x - 11, y - 1, 22, 3);
    c.fillStyle = '#141a1c';
    c.fillRect(x - 11, y + 2, 22, 1);
    pixelCircle(c, x, y + 1, 3, '#D94E34');
    c.fillStyle = '#FFFFFF';
    c.fillRect(x - 6, y - 8, 3, 2);
  }

  /* ---- Pré-carga progressiva em fatias curtas (< 7ms) para 60 FPS imediatos ---- */
  function preloadGraphics() {
    ensureActiveChunks(0, 0);
    getDinoSprite(23, 'front');
    STARTER_IDS.forEach((id) => getDinoIconUrl(id));
    getVignette();

    const jobs = [];
    ['valley', 'swamp', 'canyon', 'forest', 'snow', 'volcano'].forEach((t) => jobs.push(() => getBattleBg(t)));
    ['player', 'helena', 'nurse', 'merchant'].forEach((s) => {
      ['down', 'up', 'left', 'right'].forEach((d) => [0, 1, 2].forEach((f) => jobs.push(() => getCharacterSprite(s, d, f))));
    });
    SPECIES_LIST.forEach((sp) => {
      jobs.push(() => getDinoSprite(sp.id, 'front'));
      jobs.push(() => getDinoSprite(sp.id, 'back'));
    });
    [0, 1, 2].forEach((i) => jobs.push(() => getCloud(i)));
    ['valley', 'canyon', 'snow', 'volcano'].forEach((th) => {
      for (let mv = 0; mv < 7; mv++) jobs.push(() => getMountainPropVariant(mv, th, 0, 0));
    });

    const step = () => {
      const t0 = performance.now();
      while (jobs.length && performance.now() - t0 < 7) jobs.shift()();
      if (jobs.length) setTimeout(step, 0);
    };
    setTimeout(step, 0);
  }

  /* ---- Atualiza Cards GBA de Status & Menus DOM de Batalha ---- */

  function updateBattleHudCards() {
    if (!battle) return;
    const fillCard = (prefix, dino) => {
      const sp = SPECIES_MAP[dino.speciesId];
      const nameEl = document.getElementById(`bhud-${prefix}-name`);
      const sizeEl = document.getElementById(`bhud-${prefix}-size`);
      const typeEl = document.getElementById(`bhud-${prefix}-type`);
      const stageEl = document.getElementById(`bhud-${prefix}-stage`);
      const varEl = document.getElementById(`bhud-${prefix}-variant`);
      const hpBar = document.getElementById(`bhud-${prefix}-hp-bar`);
      const hpText = document.getElementById(`bhud-${prefix}-hp-text`);

      nameEl.textContent = formatDinoDisplayName(dino);
      if (sizeEl) sizeEl.textContent = getSizeCategory(dino.speciesId);
      if (typeEl) typeEl.classList.add('hidden');
      if (stageEl) stageEl.textContent = sp.stageLabel;

      if (dino.variant && VARIANT_META[dino.variant]) {
        varEl.textContent = `✦ ${VARIANT_META[dino.variant].label}`;
        varEl.className = `variant-badge ${VARIANT_META[dino.variant].badgeClass}`;
      } else {
        varEl.className = 'variant-badge hidden';
      }

      const pct = Math.max(0, Math.min(100, Math.round((dino.hp / dino.maxHp) * 100)));
      hpBar.style.width = `${pct}%`;
      hpBar.className = `bhud-hp-fill${pct > 50 ? '' : pct > 22 ? ' mid' : ' low'}`;
      hpText.textContent = `${dino.hp}/${dino.maxHp}`;
    };

    fillCard('enemy', getActiveEnemyDino());
    fillCard('player', getActivePlayerDino());
  }

  function renderBattleUi() {
    if (!battle) return;
    updateBattleHudCards();

    document.getElementById('battle-log').textContent = battle.message;
    document.getElementById('battle-continue-arrow').classList.toggle('hidden', battle.phase !== 'MESSAGE');

    const rootEl = document.getElementById('battle-menu-root');
    const movesEl = document.getElementById('battle-menu-moves');
    const bagEl = document.getElementById('battle-menu-bag');
    const partyEl = document.getElementById('battle-menu-party');

    rootEl.classList.add('hidden');
    movesEl.classList.add('hidden');
    bagEl.classList.add('hidden');
    partyEl.classList.add('hidden');

    if (battle.phase !== 'MENU') return;

    if (battle.submenu === 'root') {
      rootEl.classList.remove('hidden');
      [...rootEl.querySelectorAll('.battle-btn')].forEach((b, i) => b.classList.toggle('focused', i === battle.focusIndex));
    } else if (battle.submenu === 'moves') {
      movesEl.classList.remove('hidden');
      const grid = document.getElementById('battle-moves-grid');
      const dino = getActivePlayerDino();
      grid.innerHTML = '';
      dino.moves.forEach((slot, idx) => {
        const mv = MOVES[slot.id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `battle-btn${idx === battle.focusIndex ? ' focused' : ''}`;
        btn.style.borderLeft = `6px solid ${TYPES[mv.type].color}`;
        btn.disabled = slot.pp <= 0;
        btn.innerHTML = `<span>${mv.name}</span><span class="battle-move-meta">${TYPES[mv.type].label} · P${mv.power} · PP ${slot.pp}/${slot.maxPp}</span>`;
        btn.addEventListener('click', () => executePlayerMove(idx));
        grid.appendChild(btn);
      });
    } else if (battle.submenu === 'bag') {
      bagEl.classList.remove('hidden');
      const grid = document.getElementById('battle-bag-grid');
      grid.innerHTML = '';
      ['amber', 'amberGold', 'potion', 'superPotion'].forEach((id, idx) => {
        const item = ITEMS[id];
        const qty = state.bag[id] || 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `battle-btn${idx === battle.focusIndex ? ' focused' : ''}`;
        btn.disabled = qty <= 0;
        btn.innerHTML = `<span>${item.short} (×${qty})</span><span class="battle-move-meta">${item.kind === 'capture' ? 'Captura' : `+${item.power} HP`}</span>`;
        btn.addEventListener('click', () => useBagItemInBattle(id));
        grid.appendChild(btn);
      });
    } else if (battle.submenu === 'party') {
      partyEl.classList.remove('hidden');
      const list = document.getElementById('battle-party-list');
      list.innerHTML = '';
      document.getElementById('battle-party-back').classList.toggle('hidden', battle.forcedSwitch);
      state.party.forEach((d, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `battle-party-item${idx === battle.focusIndex ? ' focused' : ''}`;
        btn.disabled = d.hp <= 0 || idx === battle.playerIndex;
        btn.innerHTML = `<span>${formatDinoDisplayName(d)} · ${getSizeCategory(d.speciesId)}${idx === battle.playerIndex ? ' (Ativo)' : ''}</span><span>HP ${d.hp}/${d.maxHp}</span>`;
        btn.addEventListener('click', () => switchBattleDino(idx));
        list.appendChild(btn);
      });
    }
  }

  /* ========================================================================
     9. TELAS DE TÍTULO, INICIAL E MODAIS (DINODEX, EQUIPE, LAB, LOJA E SAVE)
     ======================================================================== */

  /* Modais e telas principais extraídos para ./js/modals.js */
  const modalsSystem = createModalsSystem({
    getState: () => state,
    setState: (s) => { state = s; },
    setMode: (m) => { mode = m; },
    setBattle: (b) => { battle = b; },
    resetLanternCycles: () => { lanternManualOffCycle = null; lanternAutoTriggeredCycle = null; },
    createFreshState: () => createFreshState(),
    createDinoInstance: (id, variant) => createDinoInstance(id, variant),
    markCaught: (id, variant, opts) => markCaught(id, variant, opts),
    loadRawSave: () => loadRawSave(),
    saveGame: (silent) => saveGame(silent),
    saveSystem,
    clearWorldChunks: () => clearWorldChunks(),
    companion,
    camera,
    updateTopHud: () => updateTopHud(),
    syncHelenaTutorialUi: (force) => syncHelenaTutorialUi(force),
    showToast: (msg, ms) => showToast(msg, ms),
    Sound,
    drawSpriteFit,
    getDinoSprite,
    getDinoIconUrl,
    formatDinoDisplayName: (d) => formatDinoDisplayName(d),
    getSizeCategory: (id) => getSizeCategory(id),
    getCompanionPassive: (d) => getCompanionPassive(d),
    isInCampBounds: (x, y) => isInCampBounds(x, y),
    feedDino: (d, kind) => feedDino(d, kind),
    startDialogue: (sp, lines) => startDialogue(sp, lines),
    getBiomeDefAt: (x, y) => getBiomeDefAt(x, y),
    getDinoSellPrice: (d) => getDinoSellPrice(d),
    sellRecruitedDino: (uid) => sellRecruitedDino(uid),
    getDiscountedCost: (c) => getDiscountedCost(c),
    getExplorerLevelBonuses: () => getExplorerLevelBonuses()
  });
  const {
    setupTitleScreen, openStarterScreen, renderStarterGrid, confirmStarterSelection, cycleStarterSelection,
    openDinoDexModal, renderDinoDex, setDexFilter,
    openLabModal, renderLabModal, reviveFossil,
    openPartyModal, renderPartyModal, setPartyTab,
    openShopModal, renderShopModal,
    openSaveModal, exportSaveJson, importSaveJson
  } = modalsSystem;

  /* ========================================================================
     10. CONTROLES (TECLADO + GAMEPAD VIRTUAL MOBILE-FIRST)
     ======================================================================== */

  function isAnyDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function resumeFromSaved(saved) {
    state = saved;
    lanternManualOffCycle = null;
    lanternAutoTriggeredCycle = null;
    clearWorldChunks();
    companion.reset('world', state.player.x, state.player.y);
    explorerState.restoreEnergy();
    const savedWeather = state.weather || { current: 'clear', changeTimer: 36, biome: getBiomeDefAt(state.player.x, state.player.y).id };
    applyWeatherImmediate(savedWeather.current, {
      force: false,
      changeTimer: savedWeather.changeTimer,
      biome: savedWeather.biome || getBiomeDefAt(state.player.x, state.player.y).id,
      instant: true
    });
    camera.snap = true;
    document.getElementById('title-overlay').classList.add('hidden');
    mode = 'EXPLORE';
    updateTopHud();
    syncHelenaTutorialUi(true);
    saveGame(true);
    Sound.ui();
  }

  function handleActionA() {
    if (isAnyDialogOpen()) return;
    if (mode === 'TITLE') {
      const saved = loadRawSave();
      if (saved) resumeFromSaved(saved);
      else openStarterScreen();
      return;
    }
    if (mode === 'STARTER') {
      confirmStarterSelection();
      return;
    }
    if (mode === 'DIALOGUE') {
      advanceDialogue();
      return;
    }
    if (mode === 'EXPLORE') {
      interactFacing();
      return;
    }
    if (mode === 'BATTLE' && battle) {
      if (battle.phase === 'MESSAGE') {
        Sound.ui();
        runNextBattleStep();
        return;
      }
      if (battle.phase === 'MENU') {
        Sound.ui();
        if (battle.submenu === 'root') {
          triggerRootBattleAction(['fight', 'bag', 'party', 'run'][battle.focusIndex]);
        } else if (battle.submenu === 'moves') {
          executePlayerMove(battle.focusIndex);
        } else if (battle.submenu === 'bag') {
          useBagItemInBattle(['amber', 'amberGold', 'potion', 'superPotion'][battle.focusIndex]);
        } else if (battle.submenu === 'party') {
          switchBattleDino(battle.focusIndex);
        }
      }
    }
  }

  function handleActionB() {
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      openDialog.close();
      Sound.back();
      return;
    }
    if (mode === 'DIALOGUE') {
      advanceDialogue();
      return;
    }
    if (mode === 'BATTLE' && battle) {
      if (battle.phase === 'MESSAGE') {
        runNextBattleStep();
      } else if (battle.phase === 'MENU' && battle.submenu !== 'root' && !battle.forcedSwitch) {
        Sound.back();
        openBattleMenu('root');
      }
    }
  }

  function handleMenuDirection(dir) {
    if (mode === 'STARTER') {
      const delta = (dir === 'right' || dir === 'down') ? 1 : -1;
      cycleStarterSelection(delta);
      return;
    }
    if (mode === 'BATTLE' && battle && battle.phase === 'MENU') {
      let max = 4;
      if (battle.submenu === 'moves') max = getActivePlayerDino().moves.length;
      if (battle.submenu === 'party') max = state.party.length;
      if (battle.submenu === 'party') {
        const delta = (dir === 'down' || dir === 'right') ? 1 : -1;
        battle.focusIndex = (battle.focusIndex + delta + max) % max;
      } else {
        const step = dir === 'right' ? 1 : dir === 'left' ? -1 : dir === 'down' ? 2 : -2;
        battle.focusIndex = (battle.focusIndex + step + max) % max;
      }
      Sound.ui();
      renderBattleUi();
    }
  }

  function triggerRootBattleAction(action) {
    if (action === 'fight') openBattleMenu('moves');
    else if (action === 'bag') openBattleMenu('bag');
    else if (action === 'party') openBattleMenu('party', false);
    else if (action === 'run') tryRunFromBattle();
  }

  function pushHeldDir(dir) {
    if (mode === 'STARTER' || mode === 'BATTLE') {
      handleMenuDirection(dir);
      return;
    }
    moveState.dirReleaseGrace = 0;
    moveState.heldDirs = [dir, ...moveState.heldDirs.filter((d) => d !== dir)];
    if (mode === 'EXPLORE' && !moveState.moving && !isAnyDialogOpen()) {
      tryStartMove(moveState.heldDirs[0]);
    }
  }

  function releaseHeldDir(dir) {
    const wasPrimary = moveState.heldDirs[0] === dir;
    moveState.heldDirs = moveState.heldDirs.filter((d) => d !== dir);
    if (wasPrimary && moveState.heldDirs.length > 0) {
      moveState.dirReleaseGrace = 0.075;
    }
  }

  const KEY_TO_DIR = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right'
  };

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    Sound.unlock();
    if (e.code === 'F11' || (e.altKey && (e.code === 'Enter' || e.code === 'NumpadEnter'))) {
      e.preventDefault();
      if (!e.repeat) {
        Sound.ui();
        toggleFullscreen();
      }
      return;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      explorerState.shiftHeld = true;
      return;
    }
    if (isAnyDialogOpen()) {
      const targetTag = e.target && e.target.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
        if (e.code === 'Escape') handleActionB();
        return;
      }
      const mapDlg = document.getElementById('modal-map');
      if (mapDlg && mapDlg.open) {
        if (e.code === 'KeyM') {
          e.preventDefault();
          openMapModal();
          return;
        }
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
          e.preventDefault();
          minimapSystem.setFullMapZoom(minimapSystem.getFullMapState().zoom * 1.35);
          return;
        }
        if (e.key === '-' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          minimapSystem.setFullMapZoom(minimapSystem.getFullMapState().zoom / 1.35);
          return;
        }
      }
      const fireDlg = document.getElementById('modal-campfire');
      if (e.code === 'KeyF' && fireDlg && fireDlg.open) {
        e.preventDefault();
        fireDlg.close();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyX') handleActionB();
      return;
    }
    const dir = KEY_TO_DIR[e.code];
    if (dir) {
      e.preventDefault();
      if (!e.repeat) pushHeldDir(dir);
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyE') {
      e.preventDefault();
      handleActionA();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyX') {
      e.preventDefault();
      const padMenu = document.getElementById('pad-menu-panel');
      if (e.code === 'Escape' && padMenu && !padMenu.classList.contains('hidden')) {
        padMenu.classList.add('hidden');
        const menuBtn = document.getElementById('pad-btn-menu');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
        Sound.back();
        return;
      }
      handleActionB();
      return;
    }
    if (mode === 'EXPLORE') {
      if (e.code === 'KeyC') {
        if (!e.repeat) {
          explorerState.setStealth(!explorerState.isStealth());
          Sound.ui();
          showToast(explorerState.isStealth()
            ? '◐ Modo Furtivo ativado! Agache na grama para observar e escanear (E) sem assustar.'
            : 'Modo Furtivo desativado.');
        }
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        placeOrOpenCampfire();
        return;
      }
      if (e.code === 'KeyL') {
        if (!e.repeat) {
          e.preventDefault();
          toggleLantern();
        }
        return;
      }
      if (e.code === 'KeyM') openMapModal();
      if (e.code === 'KeyH') returnToCamp();
      if (e.code === 'KeyT') openPartyModal('party');
      if (e.code === 'KeyP') openDinoDexModal();
      if (e.code === 'KeyJ') openMissionsModal();
      if (e.code === 'KeyQ') {
        e.preventDefault();
        consumeCookedFood();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      explorerState.shiftHeld = false;
      return;
    }
    const dir = KEY_TO_DIR[e.code];
    if (dir) releaseHeldDir(dir);
  });

  window.addEventListener('blur', () => {
    explorerState.shiftHeld = false;
    moveState.heldDirs = [];
  });

  function bindUiEvents() {
    window.addEventListener('resize', () => scheduleViewportResize(100));
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      new ResizeObserver((entries) => {
        const cr = entries && entries[0] && entries[0].contentRect;
        if (cr && Math.abs(Math.round(cr.width) - lastObservedWrapW) < 2 && Math.abs(Math.round(cr.height) - lastObservedWrapH) < 2) {
          return;
        }
        scheduleViewportResize(100);
      }).observe(canvas.parentElement);
    }

    document.getElementById('btn-continue').addEventListener('click', () => {
      const saved = loadRawSave();
      if (saved) resumeFromSaved(saved);
    });

    document.getElementById('btn-new-game').addEventListener('click', () => {
      Sound.ui();
      const confirmDlg = document.getElementById('modal-confirm-new-game');
      if (loadRawSave() && confirmDlg) {
        confirmDlg.showModal();
        return;
      }
      openStarterScreen();
    });

    const confirmNewBtn = document.getElementById('btn-confirm-new-game');
    if (confirmNewBtn) {
      confirmNewBtn.addEventListener('click', () => {
        const confirmDlg = document.getElementById('modal-confirm-new-game');
        if (confirmDlg && confirmDlg.open) confirmDlg.close();
        Sound.ui();
        openStarterScreen();
      });
    }
    const cancelNewBtn = document.getElementById('btn-cancel-new-game');
    if (cancelNewBtn) {
      cancelNewBtn.addEventListener('click', () => {
        const confirmDlg = document.getElementById('modal-confirm-new-game');
        if (confirmDlg && confirmDlg.open) confirmDlg.close();
        Sound.back();
      });
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden === true && state.started) {
        saveGame(true);
      }
    });
    window.addEventListener('pagehide', () => {
      if (state.started) {
        saveGame(true);
      }
    });

    document.getElementById('btn-confirm-starter').addEventListener('click', confirmStarterSelection);
    document.getElementById('dialogue-box').addEventListener('click', advanceDialogue);

    document.querySelector('.battle-message-box').addEventListener('click', () => {
      if (battle && battle.phase === 'MESSAGE') {
        Sound.ui();
        runNextBattleStep();
      }
    });

    document.querySelectorAll('#battle-menu-root .battle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.ui();
        triggerRootBattleAction(btn.dataset.action);
      });
    });

    document.querySelectorAll('.battle-back-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (battle && !battle.forcedSwitch) {
          Sound.back();
          openBattleMenu('root');
        }
      });
    });

    window.addEventListener('pointerdown', () => Sound.unlock(), { passive: true });
    window.addEventListener('keydown', () => Sound.unlock(), { passive: true });

    document.getElementById('btn-return-camp').addEventListener('click', returnToCamp);
    const closeOptionsIfOpen = () => {
      const optDlg = document.getElementById('modal-options');
      if (optDlg && optDlg.open) optDlg.close();
    };
    const optionsMenuBtn = document.getElementById('btn-options-menu');
    if (optionsMenuBtn) optionsMenuBtn.addEventListener('click', openOptionsModal);
    const lanternBtn = document.getElementById('btn-lantern');
    if (lanternBtn) lanternBtn.addEventListener('click', () => toggleLantern());
    const lanternOptBtn = document.getElementById('btn-lantern-opt');
    if (lanternOptBtn) lanternOptBtn.addEventListener('click', () => toggleLantern());
    const padMenuBtn = document.getElementById('pad-btn-menu');
    const padMenuPanel = document.getElementById('pad-menu-panel');
    const closePadMenu = () => {
      if (padMenuPanel && !padMenuPanel.classList.contains('hidden')) {
        padMenuPanel.classList.add('hidden');
      }
      if (padMenuBtn) padMenuBtn.setAttribute('aria-expanded', 'false');
    };
    if (padMenuBtn && padMenuPanel) {
      padMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = padMenuPanel.classList.contains('hidden');
        padMenuPanel.classList.toggle('hidden', !willOpen);
        padMenuBtn.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) syncLanternUi();
        Sound.ui();
      });
      document.addEventListener('pointerdown', (e) => {
        if (!padMenuPanel.classList.contains('hidden') && !e.target.closest('.pad-menu-wrap')) {
          closePadMenu();
        }
      });
    }
    const padLanternBtn = document.getElementById('pad-btn-lantern');
    if (padLanternBtn) padLanternBtn.addEventListener('click', () => { toggleLantern(); closePadMenu(); });
    const stealthBtn = document.getElementById('btn-stealth');
    const toggleStealthUi = () => {
      explorerState.setStealth(!explorerState.isStealth());
      Sound.ui();
      showToast(explorerState.isStealth()
        ? '◐ Modo Furtivo ativado! Aproxime-se na grama e aperte E para escanear sem assustar.'
        : 'Modo Furtivo desativado.');
    };
    if (stealthBtn) stealthBtn.addEventListener('click', toggleStealthUi);
    const campfireBtn = document.getElementById('btn-campfire');
    if (campfireBtn) campfireBtn.addEventListener('click', () => { closeOptionsIfOpen(); placeOrOpenCampfire(); });
    const padStealthBtn = document.getElementById('pad-btn-stealth');
    if (padStealthBtn) padStealthBtn.addEventListener('click', toggleStealthUi);
    const padCampfireBtn = document.getElementById('pad-btn-campfire');
    if (padCampfireBtn) padCampfireBtn.addEventListener('click', () => { closePadMenu(); placeOrOpenCampfire(); });
    document.getElementById('btn-party').addEventListener('click', () => openPartyModal('party'));
    document.getElementById('btn-dex').addEventListener('click', openDinoDexModal);
    const missionsBtn = document.getElementById('btn-missions');
    if (missionsBtn) missionsBtn.addEventListener('click', openMissionsModal);
    const snackBtn = document.getElementById('btn-quick-snack');
    if (snackBtn) snackBtn.addEventListener('click', () => consumeCookedFood());
    const tutAcceptBtn = document.getElementById('btn-tutorial-accept');
    if (tutAcceptBtn) tutAcceptBtn.addEventListener('click', acceptHelenaTutorial);
    const tutDismissBtn = document.getElementById('btn-tutorial-dismiss');
    if (tutDismissBtn) tutDismissBtn.addEventListener('click', dismissHelenaTutorial);
    const tutSkipBtn = document.getElementById('btn-tutorial-skip');
    if (tutSkipBtn) tutSkipBtn.addEventListener('click', dismissHelenaTutorial);
    document.getElementById('pad-btn-party').addEventListener('click', () => { closePadMenu(); openPartyModal('party'); });
    document.getElementById('pad-btn-dex').addEventListener('click', () => { closePadMenu(); openDinoDexModal(); });
    const padMapBtn = document.getElementById('pad-btn-map');
    if (padMapBtn) padMapBtn.addEventListener('click', openMapModal);
    const padRunBtn = document.getElementById('pad-btn-run');
    if (padRunBtn) {
      padRunBtn.addEventListener('click', () => {
        explorerState.touchRunToggle = !explorerState.touchRunToggle;
        padRunBtn.setAttribute('aria-pressed', String(explorerState.touchRunToggle));
        padRunBtn.classList.toggle('active', explorerState.touchRunToggle);
        Sound.ui();
      });
    }
    const miniMapBtn = document.getElementById('minimap-btn');
    if (miniMapBtn) miniMapBtn.addEventListener('click', openMapModal);
    document.getElementById('btn-save').addEventListener('click', () => { closeOptionsIfOpen(); openSaveModal(); });

    const muteBtn = document.getElementById('btn-mute');
    const hudMuteBtn = document.getElementById('btn-hud-mute');
    const hudVolSlider = document.getElementById('hud-volume-slider');
    const syncAudioUi = () => {
      const isMuted = Sound.isMuted();
      const volPct = Math.round(Sound.getVolume() * 100);
      const effectiveOff = isMuted || volPct === 0;
      if (muteBtn) {
        muteBtn.textContent = effectiveOff ? '🔇 Som: OFF' : `🔊 Som: ${volPct}%`;
        muteBtn.classList.toggle('muted', effectiveOff);
        muteBtn.setAttribute('aria-pressed', String(effectiveOff));
      }
      if (hudMuteBtn) {
        hudMuteBtn.textContent = effectiveOff ? '🔇' : (volPct < 45 ? '🔈' : '🔊');
        hudMuteBtn.classList.toggle('muted', effectiveOff);
        hudMuteBtn.setAttribute('aria-pressed', String(effectiveOff));
        hudMuteBtn.title = effectiveOff ? 'Ativar áudio' : `Silenciar áudio (${volPct}%)`;
      }
      if (hudVolSlider && Number(hudVolSlider.value) !== (isMuted ? 0 : volPct)) {
        hudVolSlider.value = String(isMuted ? 0 : volPct);
      }
    };
    const toggleAudioMute = () => {
      const nextMuted = !Sound.isMuted();
      if (!nextMuted && Sound.getVolume() <= 0.01) Sound.setVolume(0.75);
      Sound.setMuted(nextMuted);
      if (!nextMuted) Sound.unlock();
      syncAudioUi();
    };
    if (muteBtn) muteBtn.addEventListener('click', toggleAudioMute);
    if (hudMuteBtn) hudMuteBtn.addEventListener('click', toggleAudioMute);
    if (hudVolSlider) {
      hudVolSlider.addEventListener('input', () => {
        const v = Number(hudVolSlider.value) / 100;
        Sound.setVolume(v);
        if (v <= 0.001) Sound.setMuted(true);
        else Sound.unlock();
        syncAudioUi();
      });
    }
    syncAudioUi();

    const fsBtn = document.getElementById('btn-fullscreen');
    if (fsBtn) {
      fsBtn.addEventListener('click', () => {
        Sound.ui();
        toggleFullscreen();
      });
    }
    document.addEventListener('fullscreenchange', syncFullscreenUi);
    document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
    syncFullscreenUi();

    const padEl = document.getElementById('gamepad');
    const togglePadBtn = document.getElementById('btn-toggle-pad');
    togglePadBtn.addEventListener('click', () => {
      const currentlyShown = getComputedStyle(padEl).display !== 'none';
      if (currentlyShown) {
        padEl.classList.remove('visible');
        padEl.classList.add('user-hidden');
        togglePadBtn.setAttribute('aria-pressed', 'false');
      } else {
        padEl.classList.remove('user-hidden');
        padEl.classList.add('visible');
        togglePadBtn.setAttribute('aria-pressed', 'true');
      }
      scheduleViewportResize(100);
    });

    document.querySelectorAll('.dpad-btn').forEach((btn) => {
      const dir = btn.dataset.dir;
      const start = (e) => { e.preventDefault(); btn.classList.add('active'); pushHeldDir(dir); };
      const end = () => { btn.classList.remove('active'); releaseHeldDir(dir); };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointerleave', end);
      btn.addEventListener('pointercancel', end);
    });

    document.querySelectorAll('.action-btn').forEach((btn) => {
      const key = btn.dataset.key;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.classList.add('active');
        if (key === 'a') handleActionA();
        else handleActionB();
      });
      const release = () => btn.classList.remove('active');
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);
    });

    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => btn.closest('dialog').close());
    });

    document.querySelectorAll('[data-dex-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-dex-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        setDexFilter(btn.dataset.dexFilter);
      });
    });

    document.querySelectorAll('[data-party-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPartyTab(btn.dataset.partyTab);
      });
    });

    document.getElementById('btn-save-now').addEventListener('click', () => {
      saveGame(false);
      document.getElementById('save-feedback').textContent = `Progresso salvo em ${SAVE_KEY}!`;
    });
    document.getElementById('btn-export-save').addEventListener('click', exportSaveJson);
    document.getElementById('input-import-save').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) importSaveJson(file);
      e.target.value = '';
    });

    document.getElementById('btn-reset-request').addEventListener('click', () => {
      document.getElementById('reset-confirm-row').classList.remove('hidden');
    });
    document.getElementById('btn-reset-cancel').addEventListener('click', () => {
      document.getElementById('reset-confirm-row').classList.add('hidden');
    });
    document.getElementById('btn-reset-confirm').addEventListener('click', () => {
      clearSavedState();
      state = createFreshState();
      lanternManualOffCycle = null;
      lanternAutoTriggeredCycle = null;
      clearWorldChunks();
      companion.reset('world', state.player.x, state.player.y);
      camera.snap = true;
      battle = null;
      document.getElementById('battle-ui').classList.add('hidden');
      document.getElementById('dialogue-box').classList.add('hidden');
      document.getElementById('modal-save').close();
      syncHelenaTutorialUi(true);
      openStarterScreen();
    });
  }

  /* ========================================================================
     11. LOOP PRINCIPAL E REGISTRO DO SERVICE WORKER (PWA)
     ======================================================================== */

  let _frameErrCount = 0;
  function gameLoop(timestamp) {
    try {
      const dt = lastFrameTime ? Math.min(0.05, Math.max(0, (timestamp - lastFrameTime) / 1000)) : 0.016;
      lastFrameTime = timestamp;

      if (mode === 'EXPLORE') {
        explorerState.updateEnergy(dt);
        if (moveState.dirReleaseGrace > 0) {
          moveState.dirReleaseGrace = Math.max(0, moveState.dirReleaseGrace - dt);
        }
        if (moveState.moving) {
          const destCell = getWorldTileData(moveState.toX, moveState.toY);
          const curCell = getWorldTileData(moveState.fromX, moveState.fromY);
          const inShallow = isShallowWaterCell(destCell) || isShallowWaterCell(curCell);
          const inSnow = (destCell && destCell.biome === 'snow') || (curCell && curCell.biome === 'snow');
          const speed = getExplorerMoveSpeed(inShallow, inSnow);
          moveState.progress += dt * speed;
          if (moveState.progress >= 1) finishStep();
        }
        if (!moveState.moving && moveState.heldDirs.length > 0 && moveState.dirReleaseGrace <= 0 && !isAnyDialogOpen()) {
          tryStartMove(moveState.heldDirs[0]);
        }
      }

      renderGame(dt);
    } catch (err) {
      if (_frameErrCount < 5) {
        _frameErrCount += 1;
        console.error('[DinoDex] Erro recuperado no loop de render:', err);
      }
      try {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.imageSmoothingEnabled = false;
      } catch {}
    } finally {
      gameLoopRafId = requestAnimationFrame(gameLoop);
    }
  }

  let swVisibilityListenerBound = false;

  function registerPwa() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

    // Recarrega automaticamente uma única vez quando um novo Service Worker assumir o controle (evita loop infinito)
    let swReloading = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || swReloading) return;
      swReloading = true;
      window.location.reload();
    });

    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              newWorker.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
        reg.update().catch(() => {});
        if (!swVisibilityListenerBound) {
          swVisibilityListenerBound = true;
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        }
      })
      .catch(() => {});
  }

  async function init() {
    // Apaga saves antigos (v1..v10) e qualquer resquício legado para iniciar limpo em dinodex_save_v11
    cleanupLegacyStorage();
    clearWorldChunks();
    resizeViewportCanvas();
    bindUiEvents();
    updateTopHud();
    registerPwa();

    // Pré-carrega todos os PNGs locais antes de aquecer caches, montar a tela inicial e iniciar o loop do jogo
    await preloadSpriteAssets();
    preloadGraphics();
    setupTitleScreen();

    // API leve de inspeção e controle climático (útil para testes automatizados e depuração)
    window.__dinodexWeather = {
      setWeather: (weatherId, opts = {}) => {
        applyWeatherImmediate(weatherId, {
          force: opts.force !== false,
          instant: Boolean(opts.instant),
          changeTimer: typeof opts.changeTimer === 'number' ? opts.changeTimer : 45,
          biome: opts.biome || weatherState.lastBiome
        });
        if (opts.save && state.started) saveGame(true);
      },
      clearForced: () => { weatherState.forcedWeather = null; },
      saveNow: () => saveGame(true),
      getState: () => ({
        current: weatherState.current,
        biome: weatherState.lastBiome,
        changeTimer: Math.round(weatherState.changeTimer),
        rain: Number(weatherState.rainIntensity.toFixed(3)),
        storm: Number(weatherState.stormIntensity.toFixed(3)),
        fog: Number(weatherState.fogIntensity.toFixed(3)),
        heat: Number(weatherState.heatIntensity.toFixed(3)),
        sand: Number(weatherState.sandIntensity.toFixed(3)),
        snow: Number(weatherState.snowIntensity.toFixed(3)),
        blizzard: Number(weatherState.blizzardIntensity.toFixed(3)),
        ash: Number(weatherState.ashIntensity.toFixed(3)),
        sulfur: Number(weatherState.sulfurIntensity.toFixed(3)),
        wind: Number(weatherState.windIntensity.toFixed(3)),
        severity: Number(weatherState.severity.toFixed(3)),
        stealthFactor: Number(getWeatherStealthFactor().toFixed(3)),
        stealthDetectMult: getStealthDetectMult(),
        energyDrainMult: Number(getWeatherEnergyDrainMult().toFixed(3)),
        explorerEnergy: Number(explorerState.energy.toFixed(2)),
        pools: {
          rain: weatherState.rainPool.length,
          splash: weatherState.splashPool.length,
          sand: weatherState.sandPool.length,
          snow: weatherState.snowPool.length,
          ash: weatherState.ashPool.length
        }
      })
    };

    // API leve de inspeção ecológica para validação automatizada (não altera formato de dinodex_save_v3)
    window.__dinodexEcology = {
      setDayPhase: (phase) => {
        setDayPhaseTarget(phase === 'night' ? 'night' : 'day');
      },
      movePlayerTo: (x, y) => {
        state.player.x = Math.round(x);
        state.player.y = Math.round(y);
        moveState.moving = false;
        moveState.fromX = state.player.x;
        moveState.fromY = state.player.y;
        moveState.toX = state.player.x;
        moveState.toY = state.player.y;
        companion.reset('world', state.player.x, state.player.y);
        camera.snap = true;
        updateTopHud();
      },
      spawnTestScenario: (kind) => {
        const px = state.player.x;
        const py = state.player.y;
        const { cx, cy } = worldToChunk(px, py);
        const ch = getChunk(cx, cy);
        const makeDino = (speciesId, x, y, extra = {}) => {
          const sp = SPECIES_MAP[speciesId];
          const sc = getDinoVisualScale(speciesId);
          return {
            id: `eco_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            speciesId,
            variant: extra.variant || null,
            x, y,
            homeX: extra.homeX ?? x,
            homeY: extra.homeY ?? y,
            herdX: extra.herdX ?? x,
            herdY: extra.herdY ?? y,
            herdId: extra.herdId || null,
            isHerbivoreHerd: HERBIVORE_HERD.has(sp.speciesKey),
            isPredator: sp.stage !== 'filhote' && PREDATOR_TERRITORIAL.has(sp.speciesKey),
            scale: sc,
            footRadius: Math.max(0.32, sc * 0.34),
            vx: 0, vy: 0,
            faceRight: true,
            phase: Math.random() * 6.28,
            aiState: 'idle',
            aiTimer: 0.4,
            alertTimer: 0,
            fleeTimer: 0,
            drinkTimer: 0,
            protectTimer: 0,
            roarTimer: 0,
            roarCooldown: 0
          };
        };
        const allSpecies = Object.values(SPECIES_MAP);
        const findId = (key, stage) => {
          const hit = allSpecies.find((s) => s.speciesKey === key && s.stage === stage)
            || allSpecies.find((s) => s.speciesKey === key);
          return hit ? hit.id : 1;
        };
        if (kind === 'herd_family') {
          const hid = `eco_herd_${Date.now()}`;
          const stegoAdult = findId('estegossauro', 'adulto');
          const stegoBaby = findId('estegossauro', 'filhote');
          const adult1 = makeDino(stegoAdult, px + 5.6, py - 0.3, { herdId: hid, herdX: px + 5.6, herdY: py });
          const adult2 = makeDino(stegoAdult, px + 6.9, py - 1.5, { herdId: hid, herdX: px + 5.6, herdY: py });
          const baby = makeDino(stegoBaby, px + 5.2, py + 1.2, { herdId: hid, herdX: px + 5.6, herdY: py });
          ch.dinos.push(adult1, adult2, baby);
          return { herdId: hid, ids: [adult1.id, adult2.id, baby.id] };
        }
        if (kind === 'skittish_same_and_diff') {
          const paraId = findId('parassaurolofo', 'adulto');
          const triId = findId('triceratops', 'jovem');
          const para = makeDino(paraId, px + 3.2, py + 0.2, { herdId: `eco_sk_${Date.now()}`, herdX: px + 3.2, herdY: py + 0.2 });
          const tri = makeDino(triId, px + 3.2, py - 2.2, { herdId: `eco_tri_${Date.now()}`, herdX: px + 3.2, herdY: py - 2.2 });
          ch.dinos.push(para, tri);
          return { paraId: para.id, triId: tri.id };
        }
        if (kind === 'giant_predator') {
          const trexId = findId('trex', 'alfa');
          const trex = makeDino(trexId, px + 4.4, py + 0.2, { variant: 'albino' });
          ch.dinos.push(trex);
          return { trexId: trex.id };
        }
        return null;
      },
      triggerHerdWaterNow: (herdId) => {
        const sched = herdWaterSchedules.get(herdId);
        if (sched) sched.timer = 0.01;
      },
      getSnapshot: () => {
        const all = getActiveWildDinos();
        let minPairRatio = Infinity;
        let overlappingPairs = 0;
        for (let i = 0; i < all.length; i++) {
          const a = all[i];
          const flyA = FLYING.has(SPECIES_MAP[a.speciesId].speciesKey);
          for (let j = i + 1; j < all.length; j++) {
            const b = all[j];
            const flyB = FLYING.has(SPECIES_MAP[b.speciesId].speciesKey);
            if (flyA !== flyB) continue;
            const dist = Math.hypot(b.x - a.x, b.y - a.y);
            const sumFoot = a.footRadius + b.footRadius;
            const ratio = dist / sumFoot;
            if (ratio < minPairRatio) minPairRatio = ratio;
            if (dist < sumFoot * 0.92) overlappingPairs++;
          }
        }
        return {
          phase: getTimeOfDayInfo().phase,
          player: { x: state.player.x, y: state.player.y, stealth: explorerState.isStealth(), cover: isPlayerInCover() },
          companion: {
            x: Number(companion.x.toFixed(3)),
            y: Number(companion.y.toFixed(3)),
            state: companion.state,
            moving: Boolean(companion.moving),
            faceRight: Boolean(companion.faceRight),
            stuckTimer: Number((companion.stuckTimer || 0).toFixed(2)),
            gap: companion.getDesiredGap(),
            leash: MAX_COMPANION_LEASH
          },
          companionReaction: companion.reaction ? { kind: companion.reaction.kind, label: companion.reaction.label } : null,
          lastAlertIconCount: lastFrameAlertIconCount,
          activeCount: all.length,
          overlappingPairs,
          minPairRatio: Number.isFinite(minPairRatio) ? Number(minPairRatio.toFixed(3)) : null,
          dinos: all.map((d) => ({
            id: d.id,
            speciesKey: SPECIES_MAP[d.speciesId].speciesKey,
            stage: SPECIES_MAP[d.speciesId].stage,
            herdId: d.herdId || null,
            aiState: d.aiState,
            isNightWatch: Boolean(d.isNightWatch),
            affinityCalm: Boolean(d.affinityCalm),
            alertTimer: Number((d.alertTimer || 0).toFixed(2)),
            x: Number(d.x.toFixed(2)),
            y: Number(d.y.toFixed(2))
          }))
        };
      }
    };

    // API leve para validação de POIs procedurais, Ninhos/Incubação e Pequenos Eventos de Mundo
    window.__dinodexWorldEvents = {
      placeTestPoiAndNest: () => {
        const px = state.player.x;
        const py = state.player.y;
        const placeAt = (tx, ty, propObj) => {
          const { cx, cy } = worldToChunk(tx, ty);
          const ch = getChunk(cx, cy);
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          const cell = ch.cells[ly][lx];
          for (let i = ch.props.length - 1; i >= 0; i--) {
            if (ch.props[i].tx === tx && ch.props[i].ty === ty) ch.props.splice(i, 1);
          }
          cell.water = false;
          cell.shallow = false;
          cell.lava = false;
          cell.prop = propObj;
          cell.solid = isCellSolidByRule(cell);
          ch.solid[ly][lx] = cell.solid;
          ch.props.push(propObj);
        };
        const sprKey = `hot_spring:${px},${py + 1}`;
        placeAt(px, py + 1, { kind: 'hot_spring', tx: px, ty: py + 1, v: 0, theme: 'snow', poiKey: sprKey, poiType: 'hot_spring' });
        const stegoAdultId = Object.values(SPECIES_MAP).find((s) => s.speciesKey === 'estegossauro' && s.stage === 'adulto')?.id || 10;
        placeAt(px - 1, py, { kind: 'nest', tx: px - 1, ty: py, v: 0, theme: 'valley', guardSpeciesId: stegoAdultId });
        return {
          hotSpring: { x: px, y: py + 1 },
          nest: { x: px - 1, y: py, guardSpeciesId: stegoAdultId }
        };
      },
      triggerMeteor: () => triggerMeteorEvent(),
      triggerMeteorShower: () => triggerMeteorShowerEvent(),
      finishMeteorShowerNow: () => finishMeteorShowerNow(),
      triggerPteroFlock: () => triggerPteroFlockEvent(),
      spawnTestTotemPuzzleNearPlayer: () => {
        const px = state.player.x;
        const py = state.player.y - 3;
        const { cx, cy } = worldToChunk(px, py);
        const ch = getChunk(cx, cy);
        const puzzleId = `totem:${px},${py}`;
        const solution = [1, 2, 3];
        const put = (tx, ty, obj, isSolid) => {
          const { cx: ccx, cy: ccy } = worldToChunk(tx, ty);
          const tch = getChunk(ccx, ccy);
          const lx = tx - ccx * CHUNK_SIZE;
          const ly = ty - ccy * CHUNK_SIZE;
          tch.props = tch.props.filter((p) => !(p.tx === tx && p.ty === ty));
          tch.cells[ly][lx].prop = obj;
          tch.cells[ly][lx].solid = isSolid;
          tch.solid[ly][lx] = isSolid;
          tch.props.push(obj);
        };
        put(px, py, { kind: 'totem_pedestal', tx: px, ty: py, puzzleId, solution, biome: 'badlands', theme: 'canyon' }, true);
        put(px - 2, py - 1, { kind: 'totem_pillar', tx: px - 2, ty: py - 1, totemIndex: 0, puzzleId, solution, biome: 'badlands', theme: 'canyon' }, true);
        put(px, py - 2, { kind: 'totem_pillar', tx: px, ty: py - 2, totemIndex: 1, puzzleId, solution, biome: 'badlands', theme: 'canyon' }, true);
        put(px + 2, py - 1, { kind: 'totem_pillar', tx: px + 2, ty: py - 1, totemIndex: 2, puzzleId, solution, biome: 'badlands', theme: 'canyon' }, true);
        put(px, py + 2, { kind: 'totem_clue', tx: px, ty: py + 2, puzzleId, solution, biome: 'badlands', theme: 'canyon' }, false);
        return { puzzleId, solution, center: { x: px, y: py } };
      },
      getTotemPuzzlesState: () => JSON.parse(JSON.stringify(state.totemPuzzles || {})),
      testRegrow: (advanceSec) => {
        state.worldPlaySec = (state.worldPlaySec || 0) + advanceSec;
        return updateResourceRegrowth(true);
      },
      testMarkTreeAndForage: (tx, ty) => {
        const k = `${tx},${ty}`;
        if (!state.choppedTrees) state.choppedTrees = {};
        if (!state.choppedTreeTimers) state.choppedTreeTimers = {};
        if (!state.foragedTimers) state.foragedTimers = {};
        if (!Array.isArray(state.foragedSpots)) state.foragedSpots = [];
        state.choppedTrees[k] = getCurrentDayCycleFloat();
        state.choppedTreeTimers[k] = state.worldPlaySec || 0;
        const fk = `${tx + 1},${ty}`;
        if (!state.foragedSpots.includes(fk)) state.foragedSpots.push(fk);
        state.foragedTimers[fk] = state.worldPlaySec || 0;
        saveGame(true);
        return { treeKey: k, forageKey: fk };
      },
      getExplorerReactions: () => ({
        sprintSustainedSec: Number(explorerState.sprintSustainedSec.toFixed(2)),
        reaction: explorerState.reaction ? { ...explorerState.reaction } : null
      }),
      triggerTestReactions: () => {
        explorerState.sprintSustainedSec = 5.0;
        explorerState.triggerReaction('heart', 1.6);
      },
      getGroupStats: () => {
        const byGroup = {};
        for (const d of getActiveWildDinos()) {
          if (!d.herdId) continue;
          byGroup[d.herdId] = (byGroup[d.herdId] || 0) + 1;
        }
        return { activeTotal: getActiveWildDinos().length, groupCount: Object.keys(byGroup).length, byGroup };
      },
      setPlayerFacing: (dir) => { state.player.dir = dir; },
      interactNow: () => interactFacing(),
      openCabinNow: () => openCabinModal(),
      advanceCycle: (delta = 1) => {
        state.dayCycles = (state.dayCycles || 0) + delta;
        saveGame(true);
      },
      getState: () => ({
        credits: state.credits,
        fragments: state.fragments,
        fossils: state.fossils,
        dayCycles: state.dayCycles,
        partyLen: state.party.length,
        discoveredPois: [...(state.discoveredPois || [])],
        lootedPois: [...(state.lootedPois || [])],
        scannedNests: [...(state.scannedNests || [])],
        incubatingEggs: [...(state.incubatingEggs || [])],
        meteorCrater: state.worldEvents ? state.worldEvents.meteorCrater : null,
        meteorRareNest: state.worldEvents ? state.worldEvents.meteorRareNest : null,
        meteorShowerActive: Boolean(worldEventsState.meteorShower),
        rainRipplesActive: rainWaterRipplePool.filter((r) => r.active).length,
        volcanoSteamActive: volcanoSteamPool.filter((v) => v.active).length,
        meteorAnimActive: Boolean(worldEventsState.meteorAnim),
        pteroActive: worldEventsState.pteroActive,
        pteroPoolSize: worldEventsState.pteroPool.length,
        poiMarkersCount: (state.poiMarkers || []).length,
        explorerEnergy: Number(explorerState.energy.toFixed(1)),
        nearWarmShelter: explorerState.isNearWarmShelter()
      })
    };

    // API leve para validação do Acampamento Base (Equipamentos da Cabana + Área Natural dos Dinossauros)
    window.__dinodexCamp = {
      grantTestResources: (wood = 20, fragments = 10, fossils = 10) => {
        state.wood = wood;
        state.fragments = fragments;
        state.fossils = fossils;
        updateTopHud();
        saveGame(true);
      },
      recruitTestDinos: () => {
        const allSp = Object.values(SPECIES_MAP);
        const pick = (key, stage) => (allSp.find((s) => s.speciesKey === key && s.stage === stage) || allSp.find((s) => s.speciesKey === key))?.id || 1;
        const extras = [pick('estegossauro', 'filhote'), pick('velociraptor', 'jovem'), pick('parassaurolofo', 'filhote')];
        for (const sid of extras) {
          const inst = createDinoInstance(sid, null);
          state.party.push(inst);
          markCaught(sid, null);
        }
        syncCampDinos();
        updateTopHud();
        saveGame(true);
        return extras.length;
      },
      openCabinTab: (tab) => openCabinModal(tab),
      openIncubator: () => openCampIncubatorModal(),
      openFeeder: () => openCampFeederModal(),
      openBoard: () => openCampBoardModal(),
      addTestEgg: (speciesId = 1, golden = false, biome = 'badlands') => {
        if (!Array.isArray(state.incubatingEggs)) state.incubatingEggs = [];
        const id = `egg_t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
        state.incubatingEggs.push({ id, speciesId, speciesName: SPECIES_MAP[speciesId]?.speciesName || 'Dino', collectedCycle: 0, readyCycle: 1, variant: null, golden, biome });
        saveGame(true);
        return id;
      },
      startIncubating: (id) => startIncubatingEgg(id),
      upgradeIncubator: () => upgradeCampIncubator(),
      hatchIncubator: () => collectHatchedIncubatorEgg(),
      tickIncubator: (dt) => updateCampIncubator(dt),
      feedTrough: (k, q) => feedCampTrough(k, q),
      tickGrowth: (dt) => updateDinoGrowthTimers(dt),
      triggerBoardEvent: (ev, p) => progressCampBoardTask(ev, p),
      claimBoardTask: (id) => claimCampBoardTask(id),
      getCampSystemsState: () => ({
        credits: state.credits || 0,
        bag: { ...(state.bag || {}) },
        incubatingEggs: [...(state.incubatingEggs || [])],
        campIncubator: JSON.parse(JSON.stringify(ensureCampIncubatorState())),
        campFeeder: { ...ensureCampFeederState() },
        campBoard: JSON.parse(JSON.stringify(ensureCampBoardState())),
        growingCount: getCampGrowingDinos().length,
        sampleGrowingGrowthSec: getCampGrowingDinos()[0] ? getDinoGrowthSecSafe(getCampGrowingDinos()[0]) : null
      }),
      testCappedWoodAdd: (amount) => addCappedResource('wood', amount),
      getExplorerProgress: () => ({
        level: getExplorerLevel(),
        xp: Math.max(0, Math.floor(Number(state.explorerXp) || 0)),
        nextXp: getExplorerXpForNextLevel(),
        bonuses: getExplorerLevelBonuses()
      }),
      grantExplorerXp: (n, r) => grantExplorerXp(n, r),
      getDiscountedCost: (c) => getDiscountedCost(c),
      testSound: (fn, ...args) => {
        Sound.unlock();
        if (typeof Sound[fn] === 'function') {
          Sound[fn](...args);
          return true;
        }
        return false;
      },
      sellDino: (uid) => sellRecruitedDino(uid),
      getSellPrice: (uid) => {
        const inst = state.party.find((d) => d && d.uid === uid) || state.storage.find((d) => d && d.uid === uid);
        return inst ? getDinoSellPrice(inst) : 0;
      },
      recruitVariantTestDino: (speciesKey = 'parassaurolofo', stage = 'adulto', variant = 'albino', toStorage = true) => {
        const sp = Object.values(SPECIES_MAP).find((s) => s.speciesKey === speciesKey && s.stage === stage) || SPECIES_MAP[1];
        const inst = createDinoInstance(sp.id, variant);
        if (toStorage) state.storage.push(inst);
        else state.party.push(inst);
        markCaught(sp.id, variant);
        syncCampDinos();
        updateTopHud();
        saveGame(true);
        return { uid: inst.uid, speciesId: sp.id, price: getDinoSellPrice(inst) };
      },
      getEconomyInfo: () => ({
        credits: state.credits || 0,
        partyCount: state.party.length,
        storageCount: state.storage.length,
        dexSeen: [...(state.dexSeen || [])],
        dexCaught: [...(state.dexCaught || [])]
      }),
      getState: () => {
        const campList = Array.from(campDinoMap.values());
        let overlappingPairs = 0;
        for (let i = 0; i < campList.length; i++) {
          for (let j = i + 1; j < campList.length; j++) {
            const a = campList[i];
            const b = campList[j];
            if (Math.hypot(b.x - a.x, b.y - a.y) < (a.footRadius + b.footRadius) * 0.92) overlappingPairs++;
          }
        }
        const lead = getActiveLeadCompanion();
        return {
          resources: { wood: state.wood || 0, fragments: state.fragments || 0, fossils: state.fossils || 0 },
          upgrades: { ...(state.upgrades || {}) },
          lanternStats: getLanternStats(),
          backpackCaps: getBackpackCaps(),
          speedShallow: Number(getExplorerMoveSpeed(true, false).toFixed(3)),
          speedSnow: Number(getExplorerMoveSpeed(false, true).toFixed(3)),
          leadUid: lead ? lead.uid : null,
          leadSpeciesId: lead ? lead.speciesId : null,
          campDinosCount: campList.length,
          overlappingPairs,
          campDinos: campList.map((d) => ({
            uid: d.uid,
            speciesKey: SPECIES_MAP[d.speciesId].speciesKey,
            aiState: d.aiState,
            reactTimer: Number((d.reactTimer || 0).toFixed(2)),
            x: Number(d.x.toFixed(2)),
            y: Number(d.y.toFixed(2))
          }))
        };
      }
    };

    // Pré-aquece os 4 quadros dos dinossauros mais comuns e as variantes de plantas/pedras/troncos em spriteCache
    prewarmCommonDinoSprites();
    prewarmPlantBiomeVariants();
    window.__dinodexSprites = {
      getPngStatus: () => getDinoPngStatus(),
      getPlantPngStatus: () => getPlantPngStatus(),
      hasPng: (sid) => hasDinoPng(sid),
      auditStage3Mechanics: () => {
        // 1. Verifica bloqueio total de pedras dentro da água (rios e lagos) em 3.600 tiles
        let rocksInWater = 0;
        let waterChecked = 0;
        for (let ty = -60; ty <= 60; ty += 2) {
          for (let tx = -60; tx <= 60; tx += 2) {
            const c = sampleWorldTile(tx, ty);
            if (c && (c.water || c.shallow || c.ground === 4 || c.ground === 20 || c.ground === 30 || c.ground === 36)) {
              waterChecked += 1;
              if (c.prop && (c.prop.kind === 'boulder' || c.prop.kind === 'river_rock')) rocksInWater += 1;
            }
          }
        }
        // 2. Testa num tile livre perto do jogador: árvore (3 golpes -> toco -> 2 golpes -> limpo), tronco caído (2 golpes -> limpo) e pedra (3 golpes -> limpo)
        const tx = state.player.x + 1;
        const ty = state.player.y;
        const { cx, cy } = worldToChunk(tx, ty);
        const ch = getChunk(cx, cy);
        const lx = tx - cx * CHUNK_SIZE;
        const ly = ty - cy * CHUNK_SIZE;
        const savedCell = { ...ch.cells[ly][lx] };
        const savedWood = state.wood || 0;

        // Teste A: Árvore -> 3 golpes -> Toco sólido -> 2 golpes -> Limpo
        ch.cells[ly][lx] = { ground: 0, biome: 'meadow', solid: true, prop: { kind: 'tree_leaf', tx, ty, v: 0, theme: 'valley' }, water: false, shallow: false };
        ch.solid[ly][lx] = true;
        chopPropAt(tx, ty);
        chopPropAt(tx, ty);
        const stillTreeAfter2 = ch.cells[ly][lx].prop && ch.cells[ly][lx].prop.kind === 'tree_leaf';
        chopPropAt(tx, ty);
        const becameStump = ch.cells[ly][lx].prop && ch.cells[ly][lx].prop.kind === 'stump' && isTileSolidWorld(tx, ty) === true;
        chopPropAt(tx, ty);
        chopPropAt(tx, ty);
        const stumpCleared = ch.cells[ly][lx].prop === null && isTileSolidWorld(tx, ty) === false;

        // Teste B: Tronco caído -> 2 golpes -> Limpo
        delete state.choppedTrees[`${tx},${ty}`];
        ch.cells[ly][lx] = { ground: 0, biome: 'forest', solid: true, prop: { kind: 'fallen_log', tx, ty, v: 0, theme: 'forest' }, water: false, shallow: false };
        ch.solid[ly][lx] = true;
        chopPropAt(tx, ty);
        const logAlive1 = ch.cells[ly][lx].prop && ch.cells[ly][lx].prop.kind === 'fallen_log';
        chopPropAt(tx, ty);
        const logCleared = ch.cells[ly][lx].prop === null && isTileSolidWorld(tx, ty) === false;

        // Teste C: Pedra -> 3 golpes -> Quebra no 3º
        state.brokenProps = (state.brokenProps || []).filter((k) => k !== `${tx},${ty}`);
        ch.cells[ly][lx] = { ground: 0, biome: 'canyon', solid: true, prop: { kind: 'boulder', tx, ty, v: 0, theme: 'canyon' }, water: false, shallow: false };
        ch.solid[ly][lx] = true;
        prospectBoulderAt(tx, ty);
        const rockAfter1 = ch.cells[ly][lx].prop && ch.cells[ly][lx].prop.kind === 'boulder';
        prospectBoulderAt(tx, ty);
        const rockAfter2 = ch.cells[ly][lx].prop && ch.cells[ly][lx].prop.kind === 'boulder';
        prospectBoulderAt(tx, ty);
        const rockBrokenOn3 = ch.cells[ly][lx].prop === null && isTileSolidWorld(tx, ty) === false;

        // Restaura estado original do tile
        delete state.choppedTrees[`${tx},${ty}`];
        state.brokenProps = (state.brokenProps || []).filter((k) => k !== `${tx},${ty}`);
        ch.cells[ly][lx] = savedCell;
        ch.solid[ly][lx] = isCellSolidByRule(savedCell);
        state.wood = savedWood;
        updateTopHud();

        return {
          waterChecked,
          rocksInWater,
          stillTreeAfter2,
          becameStump,
          stumpCleared,
          logAlive1,
          logCleared,
          rockAfter1,
          rockAfter2,
          rockBrokenOn3
        };
      },
      teleportToBiome: (targetBiome) => {
        // Encontra um tile seguro transitável bem no interior do bioma desejado para inspeção/teste visual
        for (const margin of [7, 3, 0]) {
          for (let r = 16; r <= 220; r += 4) {
            for (let a = 0; a < 28; a++) {
              const ang = (a / 28) * Math.PI * 2;
              const tx = Math.round(Math.cos(ang) * r);
              const ty = Math.round(Math.sin(ang) * r);
              if (getBiomeDefAt(tx, ty).id !== targetBiome) continue;
              if (margin > 0 && (
                getBiomeDefAt(tx + margin, ty).id !== targetBiome ||
                getBiomeDefAt(tx - margin, ty).id !== targetBiome ||
                getBiomeDefAt(tx, ty + margin).id !== targetBiome ||
                getBiomeDefAt(tx, ty - margin).id !== targetBiome
              )) continue;
              const cell = sampleWorldTile(tx, ty);
              if (cell && !cell.water && !cell.lava && !isCellSolidByRule(cell)) {
                state.player.x = tx;
                state.player.y = ty;
                moveState.moving = false;
                const { cx: tCx, cy: tCy } = worldToChunk(tx, ty);
                ensureActiveChunks(tCx, tCy);
                companion.reset('world', tx, ty);
                camera.snap = true;
                encounterCooldown = 30;
                updateTopHud();
                return { ok: true, tx, ty, biome: targetBiome };
              }
            }
          }
        }
        return { ok: false };
      },
      getStats: () => ({
        hits: spriteCacheStats.hits,
        misses: spriteCacheStats.misses,
        cacheSize: spriteCache.size,
        ovalShadowsCached: ovalShadowCache.size
      }),
      resetStats: () => {
        spriteCacheStats.hits = 0;
        spriteCacheStats.misses = 0;
      },
      spawnShowcaseInPen: (forceSleep = false) => {
        // Coloca Estegossauro Adulto, Braquiossauro, Anquilossauro, T-Rex, Triceratops Melânico e Velociraptor Albino no Cercado para inspeção visual e teste de 60 FPS
        const specs = [
          { sid: 11, variant: null },       // Estegossauro Adulto
          { sid: 17, variant: null },       // Braquiossauro Adulto
          { sid: 13, variant: null },       // Anquilossauro Adulto
          { sid: 23, variant: null },       // T-Rex Alfa
          { sid: 2,  variant: 'melanico' }, // Triceratops Jovem Melânico
          { sid: 5,  variant: 'albino' }    // Velociraptor Jovem Albino
        ];
        const lead = getActiveLeadCompanion();
        state.party = lead ? [lead] : [createDinoInstance(1, null)];
        state.storage = [];
        for (const s of specs) {
          const inst = createDinoInstance(s.sid, s.variant);
          state.storage.push(inst);
          markCaught(s.sid, s.variant);
        }
        const list = syncCampDinos();
        if (forceSleep) {
          for (const cd of list) {
            cd.aiState = 'sleep';
            cd.aiTimer = 60;
            cd.vx = 0;
            cd.vy = 0;
          }
        }
        updateTopHud();
        return specs.length;
      },
      teleportPlayerForTest: (tx, ty, dir = 'down') => {
        state.player.x = tx;
        state.player.y = ty;
        state.player.dir = dir;
        moveState.moving = false;
        const { cx, cy } = worldToChunk(tx, ty);
        ensureActiveChunks(cx, cy);
        companion.reset('world', tx, ty);
        camera.snap = true;
        encounterCooldown = 30;
        updateTopHud();
        return { x: tx, y: ty, dir };
      },
      getVillagesAudit: (includeWorldScan = false) => {
        const seed = getWorldSeed();
        const villages = getWorldVillages(seed);
        let minPairDist = Infinity;
        for (let i = 0; i < villages.length; i++) {
          for (let j = i + 1; j < villages.length; j++) {
            const d = Math.hypot(villages[i].x - villages[j].x, villages[i].y - villages[j].y);
            if (d < minPairDist) minPairDist = d;
          }
        }
        const details = villages.map((v) => {
          const distBase = Math.hypot(v.x, v.y);
          let wetCount = 0;
          let strayProps = 0;
          if (includeWorldScan) {
            const r = v.clearRadius || 9;
            for (let dy = -r; dy <= r; dy++) {
              for (let dx = -r; dx <= r; dx++) {
                if (Math.hypot(dx, dy) > r) continue;
                const c = sampleWorldTile(v.x + dx, v.y + dy);
                if (c.water || c.shallow || c.lava) wetCount++;
                if (c.prop && !c.prop.villageId) strayProps++;
              }
            }
          }
          const actualBiome = getBiomeAt(v.x, v.y);
          return {
            id: v.id,
            name: v.def.name,
            biome: v.biome,
            actualBiome,
            inTargetBiome: v.def.targetBiomes.includes(actualBiome),
            x: v.x,
            y: v.y,
            distBase: Math.round(distBase * 10) / 10,
            safeRadius: v.safeRadius,
            wetCount,
            strayProps,
            npcsCount: v.def.npcs.length,
            ambientDinos: (v.def.ambientDinos || []).length
          };
        });
        let predatorsInSafeZone = 0;
        for (const d of getActiveWildDinos()) {
          const sp = SPECIES_MAP[d.speciesId];
          if (sp && (sp.role === 'predator' || sp.role === 'apex') && isInVillageSafeZone(d.x, d.y)) {
            predatorsInSafeZone++;
          }
        }
        let ruinsSample = 0;
        let nuggetsSample = 0;
        let nestsSample = 0;
        let goldenNestsSample = 0;
        if (includeWorldScan) {
          for (let ty = -80; ty <= 80; ty += 2) {
            for (let tx = -80; tx <= 80; tx += 2) {
              const c = sampleWorldTile(tx, ty);
              if (!c || !c.prop) continue;
              if (c.prop.kind === 'ruin_prop') ruinsSample++;
              else if (c.prop.kind === 'amber_nugget') nuggetsSample++;
              else if (c.prop.kind === 'nest') {
                nestsSample++;
                if (c.prop.hasGoldenEgg) goldenNestsSample++;
              }
            }
          }
        }
        return {
          count: villages.length,
          minPairDist: Math.round(minPairDist * 10) / 10,
          predatorsInSafeZone,
          ruinsSample,
          nuggetsSample,
          nestsSample,
          goldenNestsSample,
          villages: details,
          activeVillageNpcs: Array.from(villageNpcStateMap.values()).map((n) => ({
            id: n.id, name: n.name, x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10, dir: n.dir, state: n.state
          }))
        };
      },
      teleportToVillage: (villageId) => {
        const vlg = getWorldVillages(getWorldSeed()).find((v) => v.id === villageId);
        if (!vlg) return { ok: false };
        let tx = vlg.x;
        let ty = vlg.y + 3;
        const { cx, cy } = worldToChunk(tx, ty);
        ensureActiveChunks(cx, cy);
        if (isTileSolidWorld(tx, ty)) {
          for (let r = 1; r <= 5; r++) {
            let found = false;
            for (const [dx, dy] of [[0, r], [r, 0], [-r, 0], [0, -r], [r, r], [-r, r]]) {
              if (!isTileSolidWorld(vlg.x + dx, vlg.y + dy)) {
                tx = vlg.x + dx;
                ty = vlg.y + dy;
                found = true;
                break;
              }
            }
            if (found) break;
          }
        }
        state.player.x = tx;
        state.player.y = ty;
        state.player.dir = 'up';
        moveState.moving = false;
        companion.reset('world', tx, ty);
        camera.snap = true;
        encounterCooldown = 30;
        updateTopHud();
        return { ok: true, id: vlg.id, name: vlg.def.name, x: tx, y: ty, centerX: vlg.x, centerY: vlg.y };
      },
      testWeatherAndMeteor: (opts = {}) => {
        if (opts.weather) applyWeatherImmediate(opts.weather, { force: true, instant: true });
        if (opts.night) dayTimeOffset = (DAY_CYCLE_DURATION * 0.72) - (animTick % DAY_CYCLE_DURATION);
        if (opts.day) dayTimeOffset = (DAY_CYCLE_DURATION * 0.22) - (animTick % DAY_CYCLE_DURATION);
        let meteorSpot = null;
        if (opts.triggerMeteor) {
          meteorSpot = triggerMeteorEvent();
        }
        return {
          weather: weatherState.current,
          stealthFactor: Math.round(getWeatherStealthFactor() * 100) / 100,
          meteorSpot,
          meteorCrater: state.worldEvents ? state.worldEvents.meteorCrater : null,
          shakeAmp: camera.shakeAmp,
          shockwaveActive: Boolean(worldEventsState.meteorShockwave),
          audioMuted: Sound.isMuted(),
          audioVolume: Math.round(Sound.getVolume() * 100)
        };
      },
      auditV65: () => {
        const growthSample = {
          pequeno_f: getGrowthDurationSeconds(4),  // Velociraptor Filhote -> 300
          pequeno_j: getGrowthDurationSeconds(5),  // Velociraptor Jovem -> 540
          medio_f:   getGrowthDurationSeconds(12), // Anquilossauro Filhote -> 345
          grande_f:  getGrowthDurationSeconds(1),  // Triceratops Filhote -> 390
          grande_j:  getGrowthDurationSeconds(2),  // Triceratops Jovem -> 620
          gigante_f: getGrowthDurationSeconds(21), // T-Rex Filhote -> 420
          gigante_j: getGrowthDurationSeconds(22)  // T-Rex Jovem -> 660
        };
        const lead = getActiveLeadCompanion();
        return {
          growthSample,
          fullMap: minimapSystem.getFullMapState(),
          leadGrowthSec: lead ? Math.round((lead.growthSec || 0) * 10) / 10 : null,
          leadNeededSec: lead ? getGrowthDurationSeconds(lead.speciesId) : null
        };
      },
      placeScaleShowcaseNearPlayer: () => {
        // Posiciona toco, tronco caído, pedra, arbusto de frutas, samambaia, mato rasteiro, taboa, árvore grande e palmeira (+10%) lado a lado perto do Explorador
        const px = state.player.x;
        const py = state.player.y;
        const touched = new Set();
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -7; dx <= 7; dx++) {
            const tx = px + dx;
            const ty = py + dy;
            const { cx, cy } = worldToChunk(tx, ty);
            const ch = getChunk(cx, cy);
            const lx = tx - cx * CHUNK_SIZE;
            const ly = ty - cy * CHUNK_SIZE;
            const cell = ch.cells[ly][lx];
            for (let i = ch.props.length - 1; i >= 0; i--) {
              if (ch.props[i].tx === tx && ch.props[i].ty === ty) ch.props.splice(i, 1);
            }
            cell.ground = Math.abs(dy) === 3 && dx >= 3 ? 29 : 0;
            cell.water = false;
            cell.shallow = false;
            cell.lava = false;
            cell.prop = null;
            cell.solid = false;
            ch.solid[ly][lx] = false;
            touched.add(`${cx},${cy}`);
          }
        }
        const items = [
          // Árvores grandes (100%) e Palmeira (+10% = 110%) atrás para comparação clara de silhueta
          { dx: -5, dy: -2, kind: 'tree_giant',  v: 0, theme: 'forest' },
          { dx: -2, dy: -2, kind: 'tree_leaf',   v: 0, theme: 'valley' },
          { dx:  2, dy: -2, kind: 'tree_palm',   v: 0, theme: 'valley' },
          { dx:  5, dy: -2, kind: 'tree_palm',   v: 1, theme: 'canyon' },
          // Fileira central ao lado do Explorador (0, 0): tocos (55%), troncos caídos (62%), pedras (70%), arbusto de frutas (70%)
          { dx: -4, dy:  0, kind: 'stump',       v: 0, theme: 'valley' },
          { dx: -2, dy:  0, kind: 'fallen_log',  v: 0, theme: 'valley' },
          { dx:  2, dy:  0, kind: 'boulder',     v: 0, theme: 'valley' },
          { dx:  4, dy:  0, kind: 'berry_bush',  v: 0, theme: 'valley' },
          // Fileira frontal: samambaias (65%), matos rasteiros (65%), flores/arbusto baixo e taboas (78%)
          { dx: -4, dy:  2, kind: 'fern_ground', v: 0, theme: 'forest' },
          { dx: -2, dy:  2, kind: 'grass_tuft',  v: 0, theme: 'valley' },
          { dx:  0, dy:  2, kind: 'mushrooms',   v: 0, theme: 'forest' },
          { dx:  2, dy:  2, kind: 'flower_bush', v: 0, theme: 'valley' },
          { dx:  4, dy:  2, kind: 'reeds',       v: 0, theme: 'swamp' },
          { dx:  5, dy:  2, kind: 'reeds',       v: 1, theme: 'swamp' }
        ];
        for (const it of items) {
          const tx = px + it.dx;
          const ty = py + it.dy;
          const { cx, cy } = worldToChunk(tx, ty);
          const ch = getChunk(cx, cy);
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          const cell = ch.cells[ly][lx];
          const propObj = { kind: it.kind, tx, ty, v: it.v, theme: it.theme };
          cell.prop = propObj;
          cell.solid = isCellSolidByRule(cell);
          ch.solid[ly][lx] = cell.solid;
          ch.props.push(propObj);
        }
        for (const ck of touched) {
          const [tcx, tcy] = ck.split(',').map(Number);
          const tch = getChunk(tcx, tcy);
          if (tch) tch.canvases = [bakeChunkCanvas(tch, 0), bakeChunkCanvas(tch, 1)];
        }
        return items.length;
      },
      setupThreeWalkStagesShowcase: () => {
        // Posiciona T-Rex, Triceratops e Estegossauro andando em Filhote, Jovem e Adulto lado a lado para validar estagios_walk.jpeg
        const ox = state.player.x;
        const oy = state.player.y - 2;
        state.player.x = ox;
        state.player.y = oy + 3;
        state.player.dir = 'up';
        moveState.moving = false;
        companion.reset('world', ox, oy + 3);
        camera.snap = true;
        const { cx, cy } = worldToChunk(ox, oy);
        ensureActiveChunks(cx, cy);
        const touchedChunks = new Set();
        for (let dy = -6; dy <= 5; dy++) {
          for (let dx = -9; dx <= 9; dx++) {
            const tx = ox + dx, ty = oy + dy;
            const c = getWorldTileData(tx, ty);
            if (c) {
              const wc = worldToChunk(tx, ty);
              const tch = getChunk(wc.cx, wc.cy);
              const lx = tx - wc.cx * CHUNK_SIZE;
              const ly = ty - wc.cy * CHUNK_SIZE;
              for (let i = tch.props.length - 1; i >= 0; i--) {
                if (tch.props[i].tx === tx && tch.props[i].ty === ty) tch.props.splice(i, 1);
              }
              c.ground = 0; c.water = false; c.shallow = false; c.lava = false;
              c.prop = null; c.solid = false;
              tch.solid[ly][lx] = false;
              touchedChunks.add(`${wc.cx},${wc.cy}`);
            }
          }
        }
        for (const ck of touchedChunks) {
          const [tcx, tcy] = ck.split(',').map(Number);
          const tch = getChunk(tcx, tcy);
          if (tch) {
            tch.dinos = [];
            tch.canvases = [bakeChunkCanvas(tch, 0), bakeChunkCanvas(tch, 1)];
          }
        }
        const ch = getChunk(cx, cy);
        const specs = [
          // Linha 1 (topo): T-Rex (Filhote 21, Jovem 22, Adulto/Alfa 23)
          { id: 'sw_trex_1', sid: 21, dx: -5.2, dy: -3.2, vx:  1.15, var: null },
          { id: 'sw_trex_2', sid: 22, dx: -1.0, dy: -3.2, vx:  1.25, var: null },
          { id: 'sw_trex_3', sid: 23, dx:  4.2, dy: -3.2, vx: -1.20, var: null },
          // Linha 2 (meio): Triceratops (Filhote 1, Jovem 2 Albino, Adulto/Alfa 3)
          { id: 'sw_tric_1', sid: 1,  dx: -5.2, dy: -1.1, vx:  1.10, var: null },
          { id: 'sw_tric_2', sid: 2,  dx: -1.0, dy: -1.1, vx:  1.15, var: 'albino' },
          { id: 'sw_tric_3', sid: 3,  dx:  4.2, dy: -1.1, vx: -1.15, var: null },
          // Linha 3 (frente): Estegossauro (Filhote 10, Jovem 47 Melânico, Adulto 11)
          { id: 'sw_steg_1', sid: 10, dx: -5.2, dy:  1.2, vx:  1.05, var: null },
          { id: 'sw_steg_2', sid: 47, dx: -1.0, dy:  1.2, vx:  1.10, var: 'melanico' },
          { id: 'sw_steg_3', sid: 11, dx:  4.2, dy:  1.2, vx: -1.10, var: null }
        ];
        for (let i = 0; i < specs.length; i++) {
          const s = specs[i];
          ch.dinos.push({
            id: s.id, speciesId: s.sid, variant: s.var,
            x: ox + s.dx, y: oy + s.dy, homeX: ox + s.dx, homeY: oy + s.dy,
            vx: s.vx, vy: 0, faceRight: s.vx > 0, aiState: 'walk', aiTimer: 15,
            phase: i * 0.6, scale: getDinoVisualScale(s.sid), footRadius: getDinoFootRadius(s.sid),
            isPredator: false, trackStepDist: 0, alertTimer: 0, walkAnimPhase: i * 0.9
          });
        }
        encounterCooldown = 30;
        return specs.length;
      },
      getCycleAuditInfo: () => ({
        durationSec: DAY_CYCLE_DURATION,
        dayDurationSec: Math.round(DAY_CYCLE_DURATION * 0.5),
        nightDurationSec: Math.round(DAY_CYCLE_DURATION * 0.5),
        saveKey: SAVE_KEY,
        timeInfo: getTimeOfDayInfo(),
        pngStatus: getDinoPngStatus()
      }),
      spawnWildShowcaseNearPlayer: () => {
        // Posiciona Estegossauro Adulto, Braquiossauro Gigante, Anquilossauro, T-Rex Alfa, Carnotauro e Espinossauro no campo aberto com folga do Explorador
        const px = state.player.x;
        const py = state.player.y;
        const { cx, cy } = worldToChunk(px, py);
        const ch = getChunk(cx, cy);
        const lineup = [
          { sid: 11, variant: null,       dx: -5.4, dy: -1.8, faceRight: false }, // Estegossauro Adulto
          { sid: 17, variant: null,       dx:  0.0, dy: -2.2, faceRight: false }, // Braquiossauro Adulto
          { sid: 31, variant: null,       dx:  5.4, dy: -1.6, faceRight: false }, // Quetzalcoatlus Alfa (voando)
          { sid: 23, variant: null,       dx: -5.4, dy:  2.2, faceRight: true  }, // T-Rex Alfa (com aura)
          { sid: 46, variant: null,       dx:  0.2, dy:  2.4, faceRight: true  }, // Giganotossauro Alfa (tira 4 quadros)
          { sid: 20, variant: 'albino',   dx:  5.2, dy:  1.4, faceRight: false }, // Espinossauro Alfa Albino
          { sid: 44, variant: 'melanico', dx:  5.0, dy:  3.6, faceRight: false }  // Carnotauro Alfa Melânico
        ];
        ch.dinos = ch.dinos.filter((d) => !String(d.id).startsWith('v34_show_'));
        for (let i = 0; i < lineup.length; i++) {
          const it = lineup[i];
          const sc = getDinoVisualScale(it.sid);
          ch.dinos.push({
            id: `v34_show_${i}`,
            speciesId: it.sid,
            variant: it.variant,
            x: px + it.dx,
            y: py + it.dy,
            vx: 0,
            vy: 0,
            homeX: px + it.dx,
            homeY: py + it.dy,
            faceRight: it.faceRight,
            aiState: 'idle',
            aiTimer: 99,
            phase: i * 0.7,
            scale: sc,
            footRadius: getDinoFootRadius(it.sid),
            alertTimer: 0
          });
          markSeen(it.sid);
        }
        encounterCooldown = 30;
        return lineup.length;
      },
      revealAllDexForTest: () => {
        for (const sp of SPECIES_LIST) markSeen(sp.id);
        return SPECIES_LIST.length;
      },
      renderAll20Sheet: () => {
        // Gera folha visual 5×4 das 20 espécies adultas/alfas + fileira extra (Parassaurolofo Albino, Espinossauro Albino, Triceratops Filhote) direto do spriteCache
        const entries = [
          { sid: 3,  variant: null,     label: 'Triceratops' },
          { sid: 6,  variant: null,     label: 'Velociraptor' },
          { sid: 9,  variant: null,     label: 'Plesiossauro' },
          { sid: 11, variant: null,     label: 'Estegossauro' },
          { sid: 13, variant: null,     label: 'Anquilossauro' },
          { sid: 15, variant: null,     label: 'Pteranodon' },
          { sid: 17, variant: null,     label: 'Braquiossauro' },
          { sid: 20, variant: null,     label: 'Espinossauro' },
          { sid: 23, variant: null,     label: 'T-Rex' },
          { sid: 25, variant: null,     label: 'Compsognato' },
          { sid: 27, variant: null,     label: 'Paquicefalossauro' },
          { sid: 29, variant: null,     label: 'Ictiossauro' },
          { sid: 31, variant: null,     label: 'Quetzalcoatlus' },
          { sid: 33, variant: null,     label: 'Parassaurolofo' },
          { sid: 35, variant: null,     label: 'Baryonyx' },
          { sid: 37, variant: null,     label: 'Dilofossauro' },
          { sid: 39, variant: null,     label: 'Iguanodonte' },
          { sid: 42, variant: null,     label: 'Alossauro' },
          { sid: 44, variant: null,     label: 'Carnotauro' },
          { sid: 46, variant: null,     label: 'Giganotossauro' },
          { sid: 33, variant: 'albino', label: 'Parassaur. Albino' },
          { sid: 20, variant: 'albino', label: 'Espinoss. Albino' },
          { sid: 1,  variant: null,     label: 'Tricer. Filhote' },
          { sid: 10, variant: null,     label: 'Estegoss. Filhote' },
          { sid: 21, variant: null,     label: 'T-Rex Filhote' }
        ];
        const cols = 5;
        const rows = 5;
        const cellW = 192;
        const cellH = 160;
        const cv = document.createElement('canvas');
        cv.width = cols * cellW;
        cv.height = rows * cellH + 40;
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.fillStyle = '#EFE9DD';
        g.fillRect(0, 0, cv.width, cv.height);
        g.fillStyle = '#3B3025';
        g.font = 'bold 18px sans-serif';
        g.textAlign = 'center';
        g.fillText('DinoDex — 20 Espécies PNG + Variantes e Estágios (Pixel-Art 1:1)', cv.width / 2, 26);

        entries.forEach((it, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const x0 = col * cellW;
          const y0 = 40 + row * cellH;
          g.fillStyle = row === 4 ? '#E5DEC9' : '#F6F2EA';
          g.fillRect(x0 + 6, y0 + 6, cellW - 12, cellH - 12);
          g.strokeStyle = '#CFC3AE';
          g.lineWidth = 2;
          g.strokeRect(x0 + 6, y0 + 6, cellW - 12, cellH - 12);

          const spr = getDinoSprite(it.sid, 'front', it.variant);
          if (spr) {
            const maxW = cellW - 20;
            const maxH = cellH - 36;
            const k = spr.width <= maxW && spr.height <= maxH ? 1 : Math.min(maxW / spr.width, maxH / spr.height);
            const dw = Math.round(spr.width * k);
            const dh = Math.round(spr.height * k);
            const dx = Math.round(x0 + (cellW - dw) / 2);
            const dy = Math.round(y0 + cellH - 28 - dh);
            g.imageSmoothingEnabled = false;
            g.drawImage(spr, dx, dy, dw, dh);
          }
          g.fillStyle = '#3B3025';
          g.font = 'bold 12px sans-serif';
          g.fillText(`${it.label}`, x0 + cellW / 2, y0 + cellH - 12);
        });
        return cv.toDataURL('image/png');
      },
      startTestBattle: (enemyId = 17, playerId = 11, variant = null) => {
        state.party = [createDinoInstance(playerId, null)];
        const enemy = createDinoInstance(enemyId, variant);
        beginBattle({ kind: 'wild', theme: 'valley', enemyTeam: [enemy] });
        if (battle) {
          battle.introT = 1.0;
          openBattleMenu('root', true);
        }
        return { enemyId, playerId, mode };
      },
      placeTreeShowcaseNearPlayer: () => {
        // Coloca a nova árvore cheia (tree_willow) e as 3 variações de árvore seca (v=0,1,2) ao redor do Explorador para inspeção visual
        const px = state.player.x;
        const py = state.player.y;
        const items = [
          { dx: -3, dy: -2, kind: 'tree_willow', v: 0, theme: 'swamp' },
          { dx: -1, dy: -2, kind: 'tree_dead', v: 0, theme: 'canyon' }, // Tronco Retorcido
          { dx:  1, dy: -2, kind: 'tree_dead', v: 1, theme: 'canyon' }, // Tronco Bifurcado
          { dx:  3, dy: -2, kind: 'tree_dead', v: 2, theme: 'volcano' } // Clássica Vulcânica
        ];
        for (const it of items) {
          const tx = px + it.dx;
          const ty = py + it.dy;
          const { cx, cy } = worldToChunk(tx, ty);
          const ch = getChunk(cx, cy);
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          const cell = ch.cells[ly][lx];
          for (let i = ch.props.length - 1; i >= 0; i--) {
            if (ch.props[i].tx === tx && ch.props[i].ty === ty) ch.props.splice(i, 1);
          }
          const propObj = { kind: it.kind, tx, ty, v: it.v, theme: it.theme };
          cell.prop = propObj;
          cell.solid = true;
          ch.solid[ly][lx] = true;
          ch.props.push(propObj);
        }
        return items.length;
      },
      countLogsAndBoulders: (radius = 36) => {
        let fallenLogs = 0;
        let boulders = 0;
        let deadTreesByVar = [0, 0, 0];
        for (let y = -radius; y <= radius; y++) {
          for (let x = -radius; x <= radius; x++) {
            const c = getWorldTileData(x, y);
            if (!c || !c.prop) continue;
            if (c.prop.kind === 'fallen_log') fallenLogs++;
            else if (c.prop.kind === 'boulder') boulders++;
            else if (c.prop.kind === 'tree_dead') deadTreesByVar[(c.prop.v || 0) % 3]++;
          }
        }
        return { fallenLogs, boulders, deadTreesByVar };
      },
      placePoiAndTerrainShowcase: (mode = 'all') => {
        const px = state.player.x;
        const py = state.player.y;
        const items = mode === 'etapa4_objects'
          ? [
              // Todos os 8 objetos de campo de objetos_base.jpeg em jogo com sombra de contato e Y-sorting
              { dx: -4, dy: -2, kind: 'amber_rock', v: 0, theme: 'valley' },      // rock_large.png
              { dx: -2, dy: -2, kind: 'amber_rock', v: 1, theme: 'valley' },      // rock_medium.png
              { dx:  0, dy: -2, kind: 'amber_node', v: 0, theme: 'valley' },      // veio de âmbar
              { dx: -3, dy:  2, kind: 'nest', v: 0, theme: 'valley' },            // ninho de dino
              { dx: -1, dy:  2, kind: 'dig_spot', v: 0, theme: 'badlands' },      // ponto de escavação (exclusivo Cânion)
              { dx:  3, dy:  2, kind: 'camp_fire_out', v: 0, theme: 'valley' }    // campfire_out.png (fogueira apagada)
            ]
          : mode === 'biomes'
          ? [
              // Adaptação por bioma (Planície | Cânion | Vulcão | Neve)
              { dx: -4, dy: -2, kind: 'boulder', v: 0, theme: 'valley' },
              { dx: -2, dy: -2, kind: 'boulder', v: 0, theme: 'canyon' },
              { dx:  0, dy: -2, kind: 'boulder', v: 0, theme: 'volcano' },
              { dx:  2, dy: -2, kind: 'boulder', v: 0, theme: 'snow' },
              { dx: -4, dy:  1, kind: 'fallen_log', v: 0, theme: 'valley' },
              { dx: -2, dy:  1, kind: 'fallen_log', v: 1, theme: 'canyon' },
              { dx:  0, dy:  1, kind: 'fallen_log', v: 0, theme: 'volcano' },
              { dx:  2, dy:  1, kind: 'fallen_log', v: 1, theme: 'snow' }
            ]
          : [
              // Linha superior: Ninho e Veio de Âmbar
              { dx:  3, dy: -2, kind: 'nest', v: 0, theme: 'valley' },
              { dx:  5, dy: -2, kind: 'amber_rock', v: 0, theme: 'canyon' },
              // Linha inferior: 2 Pedras, 2 Troncos Caídos, Árvore Cheia e 2 Árvores Secas
              { dx: -5, dy:  2, kind: 'boulder', v: 0, theme: 'valley' },
              { dx: -3, dy:  2, kind: 'boulder', v: 1, theme: 'valley' },
              { dx: -1, dy:  2, kind: 'fallen_log', v: 0, theme: 'valley' },
              { dx:  1, dy:  2, kind: 'fallen_log', v: 1, theme: 'valley' },
              { dx:  3, dy:  2, kind: 'tree_willow', v: 0, theme: 'swamp' },
              { dx:  5, dy:  2, kind: 'tree_dead', v: 0, theme: 'canyon' }
            ];
        for (const it of items) {
          const tx = px + it.dx;
          const ty = py + it.dy;
          const { cx, cy } = worldToChunk(tx, ty);
          const ch = getChunk(cx, cy);
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          const cell = ch.cells[ly][lx];
          for (let i = ch.props.length - 1; i >= 0; i--) {
            if (ch.props[i].tx === tx && ch.props[i].ty === ty) ch.props.splice(i, 1);
          }
          cell.water = false;
          cell.shallow = false;
          cell.lava = false;
          const propObj = { kind: it.kind, tx, ty, v: it.v, theme: it.theme };
          cell.prop = propObj;
          cell.solid = isCellSolidByRule(cell);
          ch.solid[ly][lx] = cell.solid;
          ch.props.push(propObj);
        }
        return items.length;
      },
      spawnV35Showcase: (group = 'main') => {
        const px = state.player.x;
        const py = state.player.y;
        const { cx, cy } = worldToChunk(px, py);
        const ch = getChunk(cx, cy);
        const lineup = group === 'albino'
          ? [
              { sid: 20, variant: 'albino', dx: -4.2, dy: -1.6, faceRight: false }, // Espinossauro Alfa Albino
              { sid: 19, variant: 'albino', dx:  0.8, dy: -1.6, faceRight: false }, // Espinossauro Jovem Albino
              { sid: 23, variant: 'albino', dx:  5.2, dy: -1.6, faceRight: false }, // T-Rex Alfa Albino
              { sid: 33, variant: null,     dx: -4.5, dy:  2.4, faceRight: false }, // Parassaurolofo Adulto (crista ajustada)
              { sid: 3,  variant: null,     dx:  0.4, dy:  2.4, faceRight: false }, // Triceratops Alfa (sem costelas)
              { sid: 6,  variant: null,     dx:  4.8, dy:  2.4, faceRight: false }  // Velociraptor Adulto (sem costelas, garra natural)
            ]
          : [
              { sid: 23, variant: null,     dx: -5.2, dy: -2.0, faceRight: false }, // T-Rex Alfa
              { sid: 44, variant: null,     dx: -0.8, dy: -2.0, faceRight: false }, // Carnotauro Alfa
              { sid: 33, variant: null,     dx:  3.8, dy: -2.0, faceRight: false }, // Parassaurolofo Adulto
              { sid: 11, variant: null,     dx: -5.2, dy:  2.4, faceRight: false }, // Estegossauro Adulto (cauda + thagomizer)
              { sid: 17, variant: null,     dx:  0.2, dy:  2.8, faceRight: false }, // Braquiossauro Adulto (grande + cauda longa)
              { sid: 20, variant: 'albino', dx:  5.4, dy:  2.2, faceRight: false }  // Espinossauro Alfa Albino
            ];
        ch.dinos = ch.dinos.filter((d) => !String(d.id).startsWith('v34_show_') && !String(d.id).startsWith('v35_show_'));
        for (let i = 0; i < lineup.length; i++) {
          const it = lineup[i];
          ch.dinos.push({
            id: `v35_show_${i}`,
            speciesId: it.sid,
            variant: it.variant,
            x: px + it.dx,
            y: py + it.dy,
            vx: 0,
            vy: 0,
            homeX: px + it.dx,
            homeY: py + it.dy,
            faceRight: it.faceRight,
            aiState: 'idle',
            aiTimer: 99,
            phase: i * 0.7,
            scale: getDinoVisualScale(it.sid),
            footRadius: getDinoFootRadius(it.sid),
            alertTimer: 0
          });
          markSeen(it.sid);
        }
        encounterCooldown = 30;
        return lineup.length;
      },
      placeBreakableTestSet: () => {
        const px = state.player.x;
        const py = state.player.y;
        const targets = [
          { dx: 0, dy: 1, kind: 'boulder', dir: 'down', extra: { v: 0, theme: 'valley' } },
          { dx: -1, dy: 0, kind: 'amber_rock', dir: 'left', extra: { v: 0, theme: 'canyon' } },
          { dx: 0, dy: -1, kind: 'amber_node', dir: 'up', extra: { key: `${px},${py - 1}`, v: 0, theme: 'canyon' } }
        ];
        for (const t of targets) {
          const tx = px + t.dx;
          const ty = py + t.dy;
          const { cx, cy } = worldToChunk(tx, ty);
          const ch = getChunk(cx, cy);
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          const cell = ch.cells[ly][lx];
          for (let i = ch.props.length - 1; i >= 0; i--) {
            if (ch.props[i].tx === tx && ch.props[i].ty === ty) ch.props.splice(i, 1);
          }
          cell.water = false;
          cell.shallow = false;
          cell.lava = false;
          const propObj = { kind: t.kind, tx, ty, ...t.extra };
          cell.prop = propObj;
          cell.amberKey = t.kind === 'amber_node' ? `${tx},${ty}` : null;
          cell.poiKind = null;
          cell.poiKey = t.extra.poiKey || null;
          cell.solid = isCellSolidByRule(cell);
          ch.solid[ly][lx] = cell.solid;
          ch.props.push(propObj);
        }
        return targets.map((t) => ({ kind: t.kind, dir: t.dir, tx: px + t.dx, ty: py + t.dy }));
      },
      inspectTile: (tx, ty) => {
        const c = getWorldTileData(tx, ty);
        const { cx, cy } = worldToChunk(tx, ty);
        const ch = chunkCache.get(chunkKey(cx, cy));
        const inProps = ch ? ch.props.some((p) => p.tx === tx && p.ty === ty) : false;
        return {
          tx, ty,
          biome: c ? c.biome : null,
          ground: c ? c.ground : null,
          lava: Boolean(c && c.lava),
          propKind: c && c.prop ? c.prop.kind : null,
          propV: c && c.prop && typeof c.prop.v === 'number' ? c.prop.v : null,
          solid: isTileSolidWorld(tx, ty),
          inChunkProps: inProps,
          brokenRecorded: isPropBrokenAt(tx, ty)
        };
      },
      reloadChunksForTest: () => {
        clearWorldChunks();
        const { cx, cy } = worldToChunk(state.player.x, state.player.y);
        ensureActiveChunks(cx, cy);
        return chunkCache.size;
      },
      teleportToWaterForTest: () => {
        for (let r = 10; r <= 80; r++) {
          for (let a = 0; a < 36; a++) {
            const ang = (a / 36) * Math.PI * 2;
            const tx = Math.round(Math.cos(ang) * r);
            const ty = Math.round(Math.sin(ang) * r);
            const c = sampleWorldTile(tx, ty);
            if (c && !c.water && !c.solid && !c.lava && c.biome !== 'snow') {
              const nearW = sampleWorldTile(tx + 2, ty)?.water || sampleWorldTile(tx - 2, ty)?.water || sampleWorldTile(tx, ty + 2)?.water;
              if (nearW) {
                state.player.x = tx;
                state.player.y = ty;
                companion.reset('world', tx, ty);
                camera.snap = true;
                return { tx, ty, biome: c.biome };
              }
            }
          }
        }
        return null;
      },
      setPortableCampfireForTest: (tx, ty, lit = true) => {
        state.activeCampfire = (tx === null || ty === null) ? null : { x: tx, y: ty, lit: lit !== false };
        return state.activeCampfire ? { ...state.activeCampfire } : null;
      },
      setNightModeForTest: (isNight) => {
        // Ajusta dayTimeOffset para dia claro (t=0.20) ou noite plena (t=0.72)
        const targetT = isNight ? 0.72 : 0.20;
        const base = ((animTick / DAY_CYCLE_DURATION) + DAY_PHASE_START_OFFSET) % 1;
        dayTimeOffset = ((targetT - base + 1) % 1) * DAY_CYCLE_DURATION;
        return getTimeOfDayInfo().phase;
      },
      endBattleNow: () => {
        if (mode === 'BATTLE') endBattle(false);
        return mode;
      },
      getMineProgress: (tx, ty) => {
        const rec = mineProgressMap.get(`${tx},${ty}`);
        return rec ? { hits: rec.hits, maxHits: rec.maxHits, shakeT: Number(rec.shakeT.toFixed(3)), flashT: Number(rec.flashT.toFixed(3)), kind: rec.kind } : null;
      },
      auditWorldAndBase: (radius = 90) => {
        let cliffCount = 0;
        let elevCount = 0;
        let waterRocksFound = 0;
        let mountainsFound = 0;
        const mountainBiomes = {};
        for (let ty = -radius; ty <= radius; ty += 1) {
          for (let tx = -radius; tx <= radius; tx += 1) {
            const tile = sampleWorldTile(tx, ty);
            if (!tile) continue;
            if (tile.cliffWall || tile.cliffStairs || tile.ground === 5 || tile.ground === 32 || tile.ground === 35) cliffCount += 1;
            if ((tile.elev || 0) > 0) elevCount += 1;
            if ((tile.water || tile.shallow) && tile.prop && (tile.prop.kind === 'river_rock' || tile.prop.kind === 'boulder')) waterRocksFound += 1;
            if (tile.prop && tile.prop.kind === 'mountain') {
              mountainsFound += 1;
              mountainBiomes[tile.biome] = (mountainBiomes[tile.biome] || 0) + 1;
            }
          }
        }
        const checkSolid = (tx, ty) => isTileSolidWorld(tx, ty);
        return {
          cliffCount,
          elevCount,
          waterRocksFound,
          mountainsFound,
          mountainBiomes,
          weatherTimer: Number(weatherState.changeTimer.toFixed(1)),
          baseSolidChecks: {
            tentSmallCenter: checkSolid(10, 5),
            tentSmallLeft: checkSolid(9, 5),
            tentSmallRight: checkSolid(11, 5),
            tentSmallBehind: checkSolid(10, 4),
            firewoodCabin: checkSolid(-4, -5),
            firewoodPlaza: checkSolid(2, 0),
            firewoodRest: checkSolid(5, 5),
            lampPost1: checkSolid(-3, -1),
            lampPost2: checkSolid(3, -1),
            lampPost3: checkSolid(5, 2),
            campfireLit: checkSolid(0, 0),
            campfireOut: checkSolid(7, 5),
            propCrateSingle: checkSolid(-11, -4),
            propCrateStack: checkSolid(3, -5),
            propBarrelSingle: checkSolid(5, 3),
            propBarrelPair: checkSolid(5, -4),
            propMixedStack: checkSolid(11, -4)
          }
        };
      },
      findMountainInBiome: (targetBiome = null, maxRadius = 150) => {
        for (let r = 18; r <= maxRadius; r++) {
          for (let x = -r; x <= r; x++) {
            for (const y of [-r, r]) {
              const t = sampleWorldTile(x, y);
              if (t && t.prop && t.prop.kind === 'mountain' && (!targetBiome || t.biome === targetBiome)) {
                return { x, y, v: t.prop.v, biome: t.biome, theme: t.prop.theme };
              }
            }
          }
          for (let y = -r + 1; y <= r - 1; y++) {
            for (const x of [-r, r]) {
              const t = sampleWorldTile(x, y);
              if (t && t.prop && t.prop.kind === 'mountain' && (!targetBiome || t.biome === targetBiome)) {
                return { x, y, v: t.prop.v, biome: t.biome, theme: t.prop.theme };
              }
            }
          }
        }
        return null;
      },
      setupDinoWalkDirectionTest: () => {
        // Encontra uma clareira plana fora da vila e cria 4 dinos caminhando para a ESQUERDA, DIREITA e PARADO para validar faceRight e animação!
        for (let r = 16; r <= 48; r += 2) {
          for (let a = 0; a < 36; a++) {
            const ang = (a / 36) * Math.PI * 2;
            const tx = Math.round(Math.cos(ang) * r);
            const ty = Math.round(Math.sin(ang) * r);
            let ok = true;
            for (let dy = -3; dy <= 3 && ok; dy++) {
              for (let dx = -5; dx <= 5; dx++) {
                const c = sampleWorldTile(tx + dx, ty + dy);
                if (!c || c.solid || c.water || c.lava || isInCampBounds(tx + dx, ty + dy)) { ok = false; break; }
              }
            }
            if (!ok) continue;
            state.player.x = tx;
            state.player.y = ty + 4;
            state.player.dir = 'up';
            moveState.moving = false;
            companion.reset('world', tx, ty + 4);
            camera.snap = true;
            const { cx, cy } = worldToChunk(tx, ty);
            ensureActiveChunks(cx, cy);
            const ch = getChunk(cx, cy);
            ch.dinos = ch.dinos.filter((d) => !String(d.id).startsWith('v38_dir_'));
            // Inicializa intencionalmente faceRight ERRADO nos dois que andam para provar que a correção vira imediatamente para o sentido real!
            const specs = [
              { id: 'v38_dir_right', sid: 22, dx: -3.2, dy:  0.4, vx: 1.5,  vy: 0.02, initFace: false, state: 'walk' }, // T-Rex andando p/ direita (faceRight deve virar true!)
              { id: 'v38_dir_left',  sid: 11, dx:  3.2, dy:  1.8, vx: -1.5, vy: 0.02, initFace: true,  state: 'walk' }, // Estegossauro andando p/ esquerda (faceRight deve virar false!)
              { id: 'v38_dir_idleL', sid: 13, dx: -3.2, dy:  3.2, vx: 0,    vy: 0,    initFace: false, state: 'idle' }, // Anquilossauro parado olhando p/ esquerda
              { id: 'v38_dir_idleR', sid: 32, dx:  3.2, dy:  3.2, vx: 0,    vy: 0,    initFace: true,  state: 'idle' }  // Parassaurolofo parado olhando p/ direita
            ];
            for (const s of specs) {
              ch.dinos.push({
                id: s.id,
                speciesId: s.sid,
                variant: null,
                x: tx + s.dx,
                y: ty + s.dy,
                vx: s.vx,
                vy: s.vy,
                homeX: tx + s.dx,
                homeY: ty + s.dy,
                faceRight: s.initFace,
                aiState: s.state,
                aiTimer: 12,
                phase: 0.2,
                scale: getDinoVisualScale(s.sid),
                footRadius: getDinoFootRadius(s.sid),
                alertTimer: 0,
                trackStepDist: 0,
                walkAnimPhase: 0
              });
            }
            return { tx, ty, count: specs.length };
          }
        }
        return null;
      },
      inspectDinoWalkDirectionTest: () => {
        const list = getActiveWildDinos().filter((d) => String(d.id).startsWith('v38_dir_'));
        return list.map((d) => ({
          id: d.id,
          x: Number(d.x.toFixed(3)),
          vx: Number((d.vx || 0).toFixed(3)),
          faceRight: Boolean(d.faceRight),
          isActuallyMoving: Boolean(d._isActuallyMoving),
          walkAnimPhase: Number((d.walkAnimPhase || 0).toFixed(2)),
          aiState: d.aiState
        }));
      },
      getNightAndLanternInfo: () => {
        const ti = getTimeOfDayInfo();
        const cycle = getCurrentNightCycleIndex();
        return {
          phase: ti.phase,
          nightAlpha: Number(ti.nightAlpha.toFixed(3)),
          lanternOn: isLanternEnabled(),
          nightCycle: cycle,
          manualOffThisCycle: lanternManualOffCycle === cycle
        };
      },
      toggleLanternForTest: () => toggleLantern(false),
      teleportToSnowTracksTest: () => {
        // Busca uma clareira ampla na Tundra Nevada e posiciona Filhote, Jovem e Adulto caminhando na neve para validar pegadas proporcionais
        for (let r = 74; r <= 190; r += 2) {
          for (let a = 0; a < 48; a++) {
            const ang = (a / 48) * Math.PI * 2;
            const tx = Math.round(Math.cos(ang) * r);
            const ty = Math.round(Math.sin(ang) * r);
            const c = sampleWorldTile(tx, ty);
            if (!c || c.biome !== 'snow' || c.ground !== 33 || c.solid || c.water) continue;
            // Confere uma área 9×7 livre na neve ao redor
            let clear = true;
            for (let dy = -3; dy <= 3 && clear; dy++) {
              for (let dx = -4; dx <= 4; dx++) {
                const nb = sampleWorldTile(tx + dx, ty + dy);
                if (!nb || nb.ground !== 33 || nb.solid || nb.water) { clear = false; break; }
              }
            }
            if (!clear) continue;
            state.player.x = tx;
            state.player.y = ty + 3;
            state.player.dir = 'up';
            moveState.moving = false;
            companion.reset('world', tx, ty + 3);
            camera.snap = true;
            const { cx, cy } = worldToChunk(tx, ty);
            ensureActiveChunks(cx, cy);
            const ch = getChunk(cx, cy);
            dynamicTracks.length = 0;
            // Coloca Filhote (1 = Triceratops Filhote), Jovem (22 = T-Rex Jovem) e Adulto (23 = T-Rex Alfa + 11 = Estegossauro Adulto) caminhando na neve
            const specs = [
              { id: 'v37_tr_baby',  sid: 1,  dx: -3.2, dy: -2.0, vx: 1.45, vy: 0.05 }, // Filhote herbívoro
              { id: 'v37_tr_juv',   sid: 22, dx: -3.2, dy: -0.2, vx: 1.55, vy: 0.05 }, // Jovem carnívoro
              { id: 'v37_tr_adult', sid: 23, dx: -3.2, dy:  1.6, vx: 1.65, vy: 0.05 }  // Adulto/Alfa carnívoro
            ];
            ch.dinos = ch.dinos.filter((d) => !String(d.id).startsWith('v37_tr_'));
            for (const s of specs) {
              const sc = getDinoVisualScale(s.sid);
              ch.dinos.push({
                id: s.id,
                speciesId: s.sid,
                variant: null,
                x: tx + s.dx,
                y: ty + s.dy,
                vx: s.vx,
                vy: s.vy,
                homeX: tx + s.dx + 4,
                homeY: ty + s.dy,
                faceRight: true,
                aiState: 'walk',
                aiTimer: 8,
                phase: 0.4,
                scale: sc,
                footRadius: getDinoFootRadius(s.sid),
                alertTimer: 0,
                trackStepDist: 0
              });
              // Gera também o rastro inicial imediato para garantir visibilidade na captura
              pushDynamicTrack({
                speciesId: s.sid,
                x: tx + s.dx,
                y: ty + s.dy,
                vx: s.vx,
                vy: s.vy,
                faceRight: true,
                scale: sc
              });
            }
            encounterCooldown = 30;
            return { tx, ty, biome: 'snow' };
          }
        }
        return null;
      },
      getExplorerTracksCount: () => explorerTracks.length,
      getExplorerTracksSnapshot: () => explorerTracks.map((t) => ({ x: t.x, y: t.y, dir: t.dir, ground: t.ground, t: Number(t.t.toFixed(2)), dur: t.dur })),
      clearExplorerTracks: () => { explorerTracks.length = 0; explorerTrackDist = 0; lastExplorerTrackX = null; lastExplorerTrackY = null; },
      getDynamicTracksSummary: () => {
        const byStage = { filhote: [], jovem: [], adulto: [], alfa: [] };
        for (const tr of dynamicTracks) {
          const k = tr.stage || 'jovem';
          if (!byStage[k]) byStage[k] = [];
          byStage[k].push({ scale: Number(tr.scale.toFixed(2)), snow: Boolean(tr.snow), pred: Boolean(tr.pred) });
        }
        return {
          total: dynamicTracks.length,
          counts: {
            filhote: byStage.filhote.length,
            jovem: byStage.jovem.length,
            adulto: byStage.adulto.length,
            alfa: byStage.alfa.length
          },
          avgScale: {
            filhote: byStage.filhote.length ? Number((byStage.filhote.reduce((a, b) => a + b.scale, 0) / byStage.filhote.length).toFixed(2)) : 0,
            jovem: byStage.jovem.length ? Number((byStage.jovem.reduce((a, b) => a + b.scale, 0) / byStage.jovem.length).toFixed(2)) : 0,
            adultoOuAlfa: (byStage.adulto.length + byStage.alfa.length)
              ? Number(([...byStage.adulto, ...byStage.alfa].reduce((a, b) => a + b.scale, 0) / (byStage.adulto.length + byStage.alfa.length)).toFixed(2))
              : 0
          }
        };
      },
      getPlayerPosAndElev: () => {
        const c = getWorldTileData(state.player.x, state.player.y);
        return {
          x: state.player.x,
          y: state.player.y,
          moving: moveState.moving,
          biome: c ? c.biome : null
        };
      },
      spawnAquaticAndFlyerShowcase: () => {
        const px = state.player.x;
        const py = state.player.y;
        const { cx, cy } = worldToChunk(px, py);
        const ch = getChunk(cx, cy);
        const lineup = [
          { sid: 9,  variant: null, dx: -4.2, dy: -1.6, faceRight: false }, // Plesiossauro Adulto
          { sid: 29, variant: null, dx:  0.4, dy: -1.6, faceRight: false }, // Ictiossauro Adulto
          { sid: 15, variant: null, dx:  4.6, dy: -1.6, faceRight: false }, // Pteranodon Adulto
          { sid: 31, variant: null, dx: -3.2, dy:  2.4, faceRight: true  }, // Quetzalcoatlus Alfa
          { sid: 11, variant: null, dx:  1.4, dy:  2.4, faceRight: false }, // Estegossauro Adulto (cauda alongada)
          { sid: 17, variant: null, dx:  5.4, dy:  2.8, faceRight: false }  // Braquiossauro Gigante (cauda alongada)
        ];
        ch.dinos = ch.dinos.filter((d) => !String(d.id).startsWith('v34_show_') && !String(d.id).startsWith('v35_show_') && !String(d.id).startsWith('v36_show_'));
        for (let i = 0; i < lineup.length; i++) {
          const it = lineup[i];
          ch.dinos.push({
            id: `v36_show_${i}`,
            speciesId: it.sid,
            variant: it.variant,
            x: px + it.dx,
            y: py + it.dy,
            vx: 0,
            vy: 0,
            homeX: px + it.dx,
            homeY: py + it.dy,
            faceRight: it.faceRight,
            aiState: 'idle',
            aiTimer: 99,
            phase: i * 0.7,
            scale: getDinoVisualScale(it.sid),
            footRadius: getDinoFootRadius(it.sid),
            alertTimer: 0
          });
          markSeen(it.sid);
        }
        encounterCooldown = 30;
        return lineup.length;
      }
    };

    // API leve para validação de Culinária, Reflexo da Lanterna à Noite e Missões de Campo
    window.__dinodexField = {
      openCampfireNow: () => openCampfireModal(false),
      openMissionsNow: () => openMissionsModal(),
      cook: (id) => cookFoodRecipe(id),
      consume: (id) => consumeCookedFood(id),
      setExplorerEnergy: (val) => {
        explorerState.energy = Math.max(0, Math.min(100, Number(val) || 0));
        explorerState.exhausted = explorerState.energy <= 0;
        explorerState.syncEnergyBar(false);
      },
      triggerMissionProgress: (id, delta = 1, key = null) => progressMission(id, delta, key),
      getState: () => {
        const activeDinos = getActiveWildDinos();
        const glinting = activeDinos.filter((d) => (d.lanternGlintTimer || 0) > 0).map((d) => ({
          id: d.id,
          speciesKey: SPECIES_MAP[d.speciesId].speciesKey,
          kind: d.lanternGlintKind || 'wild',
          timer: Number((d.lanternGlintTimer || 0).toFixed(2))
        }));
        return {
          bag: {
            berries: state.bag.berries || 0,
            mushrooms: state.bag.mushrooms || 0,
            roastedBerry: state.bag.roastedBerry || 0,
            grilledMushroom: state.bag.grilledMushroom || 0
          },
          explorerEnergy: Number(explorerState.energy.toFixed(1)),
          credits: state.credits,
          wood: state.wood || 0,
          missions: sanitizeMissionsState(state.missions),
          completedCount: getCompletedMissionsCount(),
          tutorial: (() => {
            const t = ensureTutorialState();
            return {
              prompted: t.prompted,
              active: t.active,
              dismissed: t.dismissed,
              completed: t.completed,
              steps: { ...t.steps }
            };
          })(),
          glintingDinos: glinting
        };
      }
    };

    gameInitialized = true;
    startGameLoop();
  }

  init();
