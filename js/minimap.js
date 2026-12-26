/* ==========================================================================
   DinoDex — Minimapa, Mapa Expandido (M) e Marcadores (Módulo ES)
   ========================================================================== */

import { CHUNK_SIZE, MINIMAP_COLORS } from './data.js';

export function createMinimapSystem(deps) {
  const { makeOffscreen } = deps;

  const miniChunkCache = new Map();
  let minimapLastRedraw = 0;

  function recordExploredChunk(cx, cy) {
    const state = deps.getState();
    if (!state.started) return;
    if (!Array.isArray(state.exploredChunks)) state.exploredChunks = [];
    const k = `${cx},${cy}`;
    if (!state.exploredChunks.includes(k)) {
      state.exploredChunks.push(k);
      if (state.exploredChunks.length > 600) state.exploredChunks.shift();
    }
  }

  function registerPoiMarker(type, tx, ty, label = '') {
    const state = deps.getState();
    if (!state.started) return;
    if (!Array.isArray(state.poiMarkers)) state.poiMarkers = [];
    const key = `${type}:${tx},${ty}`;
    if (state.poiMarkers.some((m) => m.k === key)) return;
    state.poiMarkers.push({ k: key, type, x: tx, y: ty, label });
    if (state.poiMarkers.length > 260) state.poiMarkers.shift();
  }

  function removePoiMarker(type, tx, ty) {
    const state = deps.getState();
    if (!Array.isArray(state.poiMarkers)) return;
    const key = `${type}:${tx},${ty}`;
    state.poiMarkers = state.poiMarkers.filter((m) => m.k !== key);
  }

  // Gera sprite 8×8 de um chunk (1 pixel por 2×2 tiles) para renderização ultraleve do minimapa
  function getMiniChunkCanvas(cx, cy) {
    const getWorldSeed = deps.getWorldSeed;
    const sampleWorldTile = deps.sampleWorldTile;
    const key = `${getWorldSeed()}_${cx}_${cy}`;
    if (miniChunkCache.has(key)) return miniChunkCache.get(key);
    const cv = makeOffscreen(8, 8);
    const c = cv.getContext('2d');
    const ox = cx * CHUNK_SIZE;
    const oy = cy * CHUNK_SIZE;
    for (let sy = 0; sy < 8; sy++) {
      for (let sx = 0; sx < 8; sx++) {
        const cell = sampleWorldTile(ox + sx * 2, oy + sy * 2);
        const col = cell.lava
          ? MINIMAP_COLORS.lava
          : cell.ice
            ? MINIMAP_COLORS.ice
            : cell.shallow
              ? MINIMAP_COLORS.shallow
              : cell.water
                ? MINIMAP_COLORS.water
                : (MINIMAP_COLORS[cell.biome] || MINIMAP_COLORS.meadow);
        c.fillStyle = col;
        c.fillRect(sx, sy, 1, 1);
      }
    }
    miniChunkCache.set(key, cv);
    return cv;
  }

  function drawMapOnCanvas(targetCanvas, viewChunksRadius, showCoordsOverlay = false) {
    const state = deps.getState();
    const animTick = deps.getAnimTick();
    const getActiveWildDinos = deps.getActiveWildDinos;
    if (!targetCanvas || !state.started) return;
    const mc = targetCanvas.getContext('2d');
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    mc.imageSmoothingEnabled = false;

    mc.fillStyle = '#0D1317';
    mc.fillRect(0, 0, w, h);

    // Grade sutil de névoa de guerra
    mc.fillStyle = 'rgba(255,255,255,0.03)';
    for (let gx = 0; gx < w; gx += 16) mc.fillRect(gx, 0, 1, h);
    for (let gy = 0; gy < h; gy += 16) mc.fillRect(0, gy, w, 1);

    const pxTile = state.player.x + 0.5;
    const pyTile = state.player.y + 0.5;
    const tilesSpanX = viewChunksRadius * 2 * CHUNK_SIZE;
    const scale = w / tilesSpanX; // pixels por tile
    const toScreenX = (tx) => Math.round(w / 2 + (tx - pxTile) * scale);
    const toScreenY = (ty) => Math.round(h / 2 + (ty - pyTile) * scale);

    // 1. Chunks explorados
    const explored = Array.isArray(state.exploredChunks) ? state.exploredChunks : [];
    const chunkDrawSize = Math.ceil(CHUNK_SIZE * scale);
    for (const ck of explored) {
      const [cxStr, cyStr] = ck.split(',');
      const cx = Number(cxStr);
      const cy = Number(cyStr);
      const sx = toScreenX(cx * CHUNK_SIZE);
      const sy = toScreenY(cy * CHUNK_SIZE);
      if (sx + chunkDrawSize < -4 || sx > w + 4 || sy + chunkDrawSize < -4 || sy > h + 4) continue;
      mc.drawImage(getMiniChunkCanvas(cx, cy), sx, sy, chunkDrawSize, chunkDrawSize);
    }

    // 2. Pontos de interesse descobertos (ninhos, âmbar, POIs procedurais, meteoro e raros ✦)
    const pois = Array.isArray(state.poiMarkers) ? state.poiMarkers : [];
    for (const m of pois) {
      const mx = toScreenX(m.x + 0.5);
      const my = toScreenY(m.y + 0.5);
      if (mx < 4 || mx > w - 4 || my < 4 || my > h - 4) continue;
      if (m.type === 'nest') {
        mc.fillStyle = '#1E1A12'; mc.fillRect(mx - 3, my - 3, 6, 6);
        mc.fillStyle = '#FFF2B2'; mc.fillRect(mx - 2, my - 2, 4, 4);
      } else if (m.type === 'amber' || m.type === 'crater') {
        mc.fillStyle = '#2B1806'; mc.fillRect(mx - 3, my - 3, 6, 6);
        mc.fillStyle = '#F5AE24'; mc.fillRect(mx - 2, my - 2, 4, 4);
      } else if (m.type === 'ruins') {
        mc.fillStyle = '#1B2226'; mc.fillRect(mx - 3, my - 3, 7, 7);
        mc.fillStyle = '#B8C2C8'; mc.fillRect(mx - 2, my - 2, 5, 5);
        mc.fillStyle = '#56A364'; mc.fillRect(mx - 1, my - 2, 2, 2);
      } else if (m.type === 'skeleton') {
        mc.fillStyle = '#241C14'; mc.fillRect(mx - 3, my - 3, 7, 7);
        mc.fillStyle = '#F3EBD8'; mc.fillRect(mx - 2, my - 2, 5, 5);
      } else if (m.type === 'spring') {
        mc.fillStyle = '#102C36'; mc.fillRect(mx - 3, my - 3, 7, 7);
        mc.fillStyle = '#56E0F5'; mc.fillRect(mx - 2, my - 2, 5, 5);
      } else if (m.type === 'meteor') {
        const pulseM = 0.5 + 0.5 * Math.sin(animTick * 7.5);
        const rHalo = Math.round(5 + pulseM * 3);
        mc.strokeStyle = `rgba(255, 194, 78, ${(0.45 + pulseM * 0.5).toFixed(2)})`;
        mc.lineWidth = 1;
        mc.strokeRect(mx - rHalo, my - rHalo, rHalo * 2, rHalo * 2);
        mc.fillStyle = '#33140A'; mc.fillRect(mx - 4, my - 4, 8, 8);
        mc.fillStyle = '#FF8A4C'; mc.fillRect(mx - 2, my - 2, 4, 4);
        mc.fillStyle = '#FFF4A8'; mc.fillRect(mx - 1, my - 1, 2, 2);
      } else if (m.type === 'village') {
        mc.fillStyle = '#181412'; mc.fillRect(mx - 5, my - 4, 10, 9);
        mc.fillStyle = '#F2A93B'; mc.fillRect(mx - 4, my - 3, 8, 3);
        mc.fillStyle = '#FFF0C2'; mc.fillRect(mx - 3, my, 6, 4);
        mc.fillStyle = '#7A421E'; mc.fillRect(mx - 1, my + 1, 2, 3);
      } else if (m.type === 'rare') {
        mc.fillStyle = '#0D2630'; mc.fillRect(mx - 4, my - 4, 8, 8);
        mc.fillStyle = '#7CF5FF'; mc.fillRect(mx - 3, my - 1, 6, 2); mc.fillRect(mx - 1, my - 3, 2, 6);
        mc.fillStyle = '#FFFFFF'; mc.fillRect(mx - 1, my - 1, 2, 2);
      }
    }

    // 3. Dinossauros raros ✦ ativos nos chunks atuais (piscando em tempo real)
    for (const d of getActiveWildDinos()) {
      if (!d.variant) continue;
      const dx = toScreenX(d.x);
      const dy = toScreenY(d.y);
      if (dx < 4 || dx > w - 4 || dy < 4 || dy > h - 4) continue;
      mc.fillStyle = '#7CF5FF';
      mc.fillRect(dx - 3, dy - 1, 7, 2);
      mc.fillRect(dx - 1, dy - 3, 2, 7);
      mc.fillStyle = '#FFFFFF';
      mc.fillRect(dx - 1, dy - 1, 2, 2);
    }

    // 4. Cabana / Acampamento Base (0, 0) com ícone de cabana sempre marcado (ou seta + casinha na borda quando longe)
    const campX = toScreenX(0);
    const campY = toScreenY(-2);
    if (campX >= 8 && campX <= w - 8 && campY >= 8 && campY <= h - 8) {
      // Ícone pixel art da Cabana de Expedição
      mc.fillStyle = '#141B14';
      mc.beginPath();
      mc.moveTo(campX, campY - 7);
      mc.lineTo(campX + 7, campY);
      mc.lineTo(campX + 5, campY);
      mc.lineTo(campX + 5, campY + 6);
      mc.lineTo(campX - 5, campY + 6);
      mc.lineTo(campX - 5, campY);
      mc.lineTo(campX - 7, campY);
      mc.closePath();
      mc.fill();
      mc.fillStyle = '#4FE38A';
      mc.beginPath();
      mc.moveTo(campX, campY - 5);
      mc.lineTo(campX + 5, campY);
      mc.lineTo(campX - 5, campY);
      mc.closePath();
      mc.fill();
      mc.fillStyle = '#E6B268';
      mc.fillRect(campX - 4, campY, 8, 5);
      mc.fillStyle = '#FFF5B8';
      mc.fillRect(campX - 1, campY + 2, 2, 3);
    } else {
      // Seta + indicador dourado-verde apontando sempre para a Cabana (0, 0) mesmo nos biomas de Neve ou Vulcão
      const ang = Math.atan2(-pyTile, -pxTile);
      const pad = 12;
      const rx = w / 2 - pad;
      const ry = h / 2 - pad;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const tEdge = Math.min(Math.abs(rx / (cos || 0.0001)), Math.abs(ry / (sin || 0.0001)));
      const ax = w / 2 + cos * tEdge;
      const ay = h / 2 + sin * tEdge;
      mc.save();
      mc.translate(ax, ay);
      mc.rotate(ang);
      mc.fillStyle = '#0E2416';
      mc.beginPath(); mc.moveTo(9, 0); mc.lineTo(-5, -6); mc.lineTo(-5, 6); mc.closePath(); mc.fill();
      mc.fillStyle = '#4FE38A';
      mc.beginPath(); mc.moveTo(7, 0); mc.lineTo(-4, -4.5); mc.lineTo(-4, 4.5); mc.closePath(); mc.fill();
      mc.fillStyle = '#FFE48A';
      mc.fillRect(-3, -1.5, 4, 3);
      mc.restore();
    }

    // 4b. Seta breve pulsante na borda do radar para a cratera de meteoro recém-caída (se fora do enquadramento)
    const mcEvent = state.worldEvents && state.worldEvents.meteorCrater;
    if (mcEvent && !mcEvent.collected && (!mcEvent.radarExpireTick || animTick < mcEvent.radarExpireTick)) {
      const mSx = toScreenX(mcEvent.x + 0.5);
      const mSy = toScreenY(mcEvent.y + 0.5);
      if (mSx < 6 || mSx > w - 6 || mSy < 6 || mSy > h - 6) {
        const angM = Math.atan2(mcEvent.y + 0.5 - pyTile, mcEvent.x + 0.5 - pxTile);
        const pad = 10;
        const rx = w / 2 - pad;
        const ry = h / 2 - pad;
        const cos = Math.cos(angM);
        const sin = Math.sin(angM);
        const tEdge = Math.min(Math.abs(rx / (cos || 0.0001)), Math.abs(ry / (sin || 0.0001)));
        const ax = w / 2 + cos * tEdge;
        const ay = h / 2 + sin * tEdge;
        const pulse = 0.65 + 0.35 * Math.sin(animTick * 8);
        mc.save();
        mc.translate(ax, ay);
        mc.rotate(angM);
        mc.fillStyle = '#2A0F06';
        mc.beginPath(); mc.moveTo(8, 0); mc.lineTo(-4, -5); mc.lineTo(-4, 5); mc.closePath(); mc.fill();
        mc.fillStyle = `rgba(255, 166, 56, ${pulse.toFixed(2)})`;
        mc.beginPath(); mc.moveTo(6, 0); mc.lineTo(-3, -3.5); mc.lineTo(-3, 3.5); mc.closePath(); mc.fill();
        mc.restore();
      }
    }

    // 5. Jogador no centro
    const cx = Math.round(w / 2);
    const cy = Math.round(h / 2);
    mc.fillStyle = '#14181C';
    mc.fillRect(cx - 4, cy - 4, 8, 8);
    mc.fillStyle = '#FFFFFF';
    mc.fillRect(cx - 3, cy - 3, 6, 6);
    mc.fillStyle = '#E8422C';
    mc.fillRect(cx - 2, cy - 2, 4, 4);

    if (showCoordsOverlay) {
      const distCamp = Math.round(Math.hypot(state.player.x, state.player.y));
      mc.fillStyle = 'rgba(14, 20, 24, 0.85)';
      mc.fillRect(8, 8, 224, 22);
      mc.fillStyle = '#F6CE62';
      mc.font = 'bold 12px monospace';
      mc.fillText(`Pos (${state.player.x}, ${state.player.y}) · Base: ${distCamp}m`, 14, 23);
    }
  }

  function updateMinimapVisibility() {
    const state = deps.getState();
    const mode = deps.getMode();
    const el = document.getElementById('minimap-btn');
    if (!el) return;
    const show = state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE');
    el.classList.toggle('hidden', !show);
  }

  function syncMinimapCanvasSize() {
    const state = deps.getState();
    const mode = deps.getMode();
    const mcEl = document.getElementById('minimap-canvas');
    if (!mcEl) return;
    const vw = window.innerWidth || 1366;
    const target = vw <= 640 ? 96 : vw >= 1680 ? 160 : 128;
    if (mcEl.width !== target || mcEl.height !== target) {
      mcEl.width = target;
      mcEl.height = target;
      minimapLastRedraw = 0;
      if (state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE')) {
        const viewRadius = target >= 160 ? 3.8 : 3.2;
        drawMapOnCanvas(mcEl, viewRadius, false);
      }
    }
  }

  function renderMinimap(force = false) {
    const state = deps.getState();
    const mode = deps.getMode();
    const animTick = deps.getAnimTick();
    updateMinimapVisibility();
    if (!state.started || (mode !== 'EXPLORE' && mode !== 'DIALOGUE')) return;
    syncMinimapCanvasSize();
    if (!force && animTick - minimapLastRedraw < 0.18) return;
    minimapLastRedraw = animTick;
    const mcEl = document.getElementById('minimap-canvas');
    const viewRadius = mcEl && mcEl.width >= 160 ? 3.8 : 3.2;
    drawMapOnCanvas(mcEl, viewRadius, false);
    const mapDialog = document.getElementById('modal-map');
    if (mapDialog && mapDialog.open) {
      drawMapOnCanvas(document.getElementById('fullmap-canvas'), 7.5, true);
    }
  }

  function openMapModal() {
    const state = deps.getState();
    const Sound = deps.Sound;
    if (!state.started) return;
    const dlg = document.getElementById('modal-map');
    if (!dlg) return;
    if (dlg.open) {
      dlg.close();
      Sound.back();
      return;
    }
    const sub = document.getElementById('map-subtitle');
    const exploredCount = Array.isArray(state.exploredChunks) ? state.exploredChunks.length : 0;
    const poiCount = Array.isArray(state.poiMarkers) ? state.poiMarkers.length : 0;
    if (sub) {
      sub.textContent = `${exploredCount} setores descobertos · ${poiCount} marcadores · Seta verde indica o Acampamento (0, 0)`;
    }
    Sound.ui();
    dlg.showModal();
    drawMapOnCanvas(document.getElementById('fullmap-canvas'), 7.5, true);
  }

  return {
    miniChunkCache,
    clearCache: () => miniChunkCache.clear(),
    recordExploredChunk,
    registerPoiMarker,
    removePoiMarker,
    getMiniChunkCanvas,
    drawMapOnCanvas,
    updateMinimapVisibility,
    syncMinimapCanvasSize,
    renderMinimap,
    openMapModal
  };
}
