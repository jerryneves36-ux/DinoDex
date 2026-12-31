/* ==========================================================================
   DinoDex — Minimapa, Mapa Expandido (M) e Marcadores (Módulo ES)
   ========================================================================== */

import { CHUNK_SIZE, MINIMAP_COLORS } from './data.js';

export function createMinimapSystem(deps) {
  const { makeOffscreen } = deps;
  const getCampDinos = typeof deps.getCampDinos === 'function' ? deps.getCampDinos : () => [];
  const SPECIES_MAP = deps.SPECIES_MAP || {};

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
    const key = `v100_${getWorldSeed()}_${cx}_${cy}`;
    if (miniChunkCache.has(key)) return miniChunkCache.get(key);
    if (miniChunkCache.size >= 1200) {
      miniChunkCache.delete(miniChunkCache.keys().next().value);
    }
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

  function drawMapOnCanvas(targetCanvas, viewChunksRadius, showCoordsOverlay = false, viewCenter = null) {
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
    const centerTx = viewCenter ? viewCenter.tx : pxTile;
    const centerTy = viewCenter ? viewCenter.ty : pyTile;
    const tilesSpanX = viewChunksRadius * 2 * CHUNK_SIZE;
    const scale = w / tilesSpanX; // pixels por tile
    const toScreenX = (tx) => Math.round(w / 2 + (tx - centerTx) * scale);
    const toScreenY = (ty) => Math.round(h / 2 + (ty - centerTy) * scale);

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

    // 2. Pontos de interesse descobertos (ninhos, âmbar, POIs procedurais e meteoro; ovos raros acima dos comuns)
    const pois = Array.isArray(state.poiMarkers) ? state.poiMarkers : [];
    const lootedSet = Array.isArray(state.lootedPois) && state.lootedPois.length > 0 ? new Set(state.lootedPois) : null;
    const goldenNests = [];
    for (const m of pois) {
      // Ignora marcadores legados 'rare' estáticos (dinos especiais são renderizados em tempo real no passo 3)
      if (m.type === 'rare') continue;
      if ((m.type === 'nest' || m.type === 'golden_nest') && lootedSet && lootedSet.has(`nest:${m.x},${m.y}`)) continue;
      const mx = toScreenX(m.x + 0.5);
      const my = toScreenY(m.y + 0.5);
      if (m.type === 'golden_nest') {
        if (mx >= 6 && mx <= w - 6 && my >= 6 && my <= h - 6) goldenNests.push([mx, my]);
        continue;
      }
      if (mx < 4 || mx > w - 4 || my < 4 || my > h - 4) continue;
      if (m.type === 'nest') {
        mc.fillStyle = '#1E1A12'; mc.fillRect(mx - 3, my - 3, 6, 6);
        mc.fillStyle = '#FFF2B2'; mc.fillRect(mx - 2, my - 2, 4, 4);
      } else if (m.type === 'amber' || m.type === 'crater') {
        mc.fillStyle = '#2B1806'; mc.fillRect(mx - 3, my - 3, 6, 6);
        mc.fillStyle = '#F5AE24'; mc.fillRect(mx - 2, my - 2, 4, 4);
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
      }
    }

    const pulseNow = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);

    // 2b. Ovos raros (golden_nest) em destaque acima dos POIs comuns
    for (let i = 0; i < goldenNests.length; i++) {
      const mx = goldenNests[i][0];
      const my = goldenNests[i][1];
      // Halo pulsante dourado discreto
      mc.fillStyle = `rgba(255, 224, 96, ${(0.22 + pulseNow * 0.30).toFixed(2)})`;
      mc.fillRect(mx - 5, my - 5, 10, 10);
      // Contorno escuro do ovo
      mc.fillStyle = '#3A2208';
      mc.fillRect(mx - 2, my - 4, 4, 1);
      mc.fillRect(mx - 3, my - 3, 6, 5);
      mc.fillRect(mx - 2, my + 2, 4, 2);
      // Corpo dourado do ovo
      mc.fillStyle = '#F5AE24';
      mc.fillRect(mx - 2, my - 2, 4, 4);
      mc.fillRect(mx - 1, my - 3, 2, 6);
      mc.fillStyle = '#FFE066';
      mc.fillRect(mx - 1, my - 2, 2, 3);
      // Brilho pixel art no topo
      mc.fillStyle = '#FFFFFF';
      mc.fillRect(mx - 1, my - 2, 1, 1);
    }

    // 3. Dinossauros especiais ativos em tempo real (selvagens e acampamento: Albino, Melânico e Alfa)
    const drawSpecialDino = (d) => {
      if (!d) return;
      const variant = d.variant === 'albino' ? 'albino' : d.variant === 'melanico' ? 'melanico' : null;
      const sp = SPECIES_MAP[d.speciesId];
      const isAlfa = !variant && Boolean(sp && sp.stage === 'alfa');
      if (!variant && !isAlfa) return;
      const dx = toScreenX(d.x);
      const dy = toScreenY(d.y);
      if (dx < 6 || dx > w - 6 || dy < 6 || dy > h - 6) return;
      if (variant === 'albino') {
        mc.fillStyle = `rgba(255, 253, 246, ${(0.20 + pulseNow * 0.28).toFixed(2)})`;
        mc.fillRect(dx - 5, dy - 5, 10, 10);
        // Contorno escuro (garante contraste até sobre neve)
        mc.fillStyle = '#26201C';
        mc.fillRect(dx - 4, dy - 1, 9, 3);
        mc.fillRect(dx - 1, dy - 4, 3, 9);
        mc.fillRect(dx - 2, dy - 2, 5, 5);
        // Corpo branco-pérola
        mc.fillStyle = '#FFFDF6';
        mc.fillRect(dx - 3, dy, 7, 1);
        mc.fillRect(dx, dy - 3, 1, 7);
        mc.fillRect(dx - 1, dy - 1, 3, 3);
        mc.fillStyle = '#FFFFFF';
        mc.fillRect(dx, dy, 1, 1);
      } else if (variant === 'melanico') {
        mc.fillStyle = `rgba(255, 216, 88, ${(0.22 + pulseNow * 0.30).toFixed(2)})`;
        mc.fillRect(dx - 5, dy - 5, 10, 10);
        // Contorno obsidiana
        mc.fillStyle = '#101218';
        mc.fillRect(dx - 4, dy - 1, 9, 3);
        mc.fillRect(dx - 1, dy - 4, 3, 9);
        mc.fillRect(dx - 2, dy - 2, 5, 5);
        // Pontas douradas e núcleo grafite
        mc.fillStyle = '#FFD858';
        mc.fillRect(dx - 3, dy, 7, 1);
        mc.fillRect(dx, dy - 3, 1, 7);
        mc.fillStyle = '#232836';
        mc.fillRect(dx - 1, dy - 1, 3, 3);
        mc.fillStyle = '#FFF4B8';
        mc.fillRect(dx, dy, 1, 1);
      } else {
        // Alfa
        mc.fillStyle = `rgba(255, 158, 44, ${(0.22 + pulseNow * 0.28).toFixed(2)})`;
        mc.fillRect(dx - 5, dy - 5, 10, 10);
        mc.fillStyle = '#2B1406';
        mc.fillRect(dx - 4, dy - 1, 9, 3);
        mc.fillRect(dx - 1, dy - 4, 3, 9);
        mc.fillRect(dx - 2, dy - 2, 5, 5);
        mc.fillStyle = '#FF9E2C';
        mc.fillRect(dx - 3, dy, 7, 1);
        mc.fillRect(dx, dy - 3, 1, 7);
        mc.fillRect(dx - 1, dy - 1, 3, 3);
        mc.fillStyle = '#FFF3B0';
        mc.fillRect(dx, dy, 1, 1);
      }
    };
    const wildList = getActiveWildDinos();
    for (let i = 0; i < wildList.length; i++) drawSpecialDino(wildList[i]);
    const campList = getCampDinos();
    for (let i = 0; i < campList.length; i++) drawSpecialDino(campList[i]);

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
      const ang = Math.atan2(-2 - centerTy, -centerTx);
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
        const angM = Math.atan2(mcEvent.y + 0.5 - centerTy, mcEvent.x + 0.5 - centerTx);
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

    // 5. Jogador (na posição real relativa ao centro — permite arrastar o mapa ou centralizar no Acampamento!)
    const pSx = toScreenX(pxTile);
    const pSy = toScreenY(pyTile);
    if (pSx >= 4 && pSx <= w - 4 && pSy >= 4 && pSy <= h - 4) {
      mc.fillStyle = '#14181C';
      mc.fillRect(pSx - 4, pSy - 4, 8, 8);
      mc.fillStyle = '#FFFFFF';
      mc.fillRect(pSx - 3, pSy - 3, 6, 6);
      mc.fillStyle = '#E8422C';
      mc.fillRect(pSx - 2, pSy - 2, 4, 4);
    } else if (viewCenter) {
      const angP = Math.atan2(pyTile - centerTy, pxTile - centerTx);
      const pad = 12;
      const rx = w / 2 - pad;
      const ry = h / 2 - pad;
      const cos = Math.cos(angP);
      const sin = Math.sin(angP);
      const tEdge = Math.min(Math.abs(rx / (cos || 0.0001)), Math.abs(ry / (sin || 0.0001)));
      const ax = w / 2 + cos * tEdge;
      const ay = h / 2 + sin * tEdge;
      mc.save();
      mc.translate(ax, ay);
      mc.rotate(angP);
      mc.fillStyle = '#14181C';
      mc.beginPath(); mc.moveTo(8, 0); mc.lineTo(-4, -5); mc.lineTo(-4, 5); mc.closePath(); mc.fill();
      mc.fillStyle = '#E8422C';
      mc.beginPath(); mc.moveTo(6, 0); mc.lineTo(-3, -3.5); mc.lineTo(-3, 3.5); mc.closePath(); mc.fill();
      mc.restore();
    }

    if (showCoordsOverlay) {
      const distCamp = Math.round(Math.hypot(state.player.x, state.player.y));
      const zoomPct = Math.round((7.5 / Math.max(0.5, viewChunksRadius)) * 100);
      mc.fillStyle = 'rgba(14, 20, 24, 0.88)';
      mc.fillRect(8, 8, 280, 22);
      mc.strokeStyle = 'rgba(246, 206, 98, 0.45)';
      mc.lineWidth = 1;
      mc.strokeRect(8.5, 8.5, 279, 21);
      mc.fillStyle = '#F6CE62';
      mc.font = 'bold 12px monospace';
      mc.fillText(`Pos (${state.player.x}, ${state.player.y}) · Base: ${distCamp}m · ${zoomPct}%`, 14, 23);
    }
  }

  // Estado interativo do Mapa Expandido (M): zoom, arrastar, pinça mobile, centralização e legenda recolhível
  const FULLMAP_BASE_RADIUS = 7.5;
  const fullMapView = {
    zoom: 1.0,
    minZoom: 0.5,
    maxZoom: 4.0,
    mode: 'player', // 'player' | 'camp' | 'free'
    centerTx: 0,
    centerTy: 0,
    controlsBound: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pointers: new Map(),
    pinchStartDist: 0,
    pinchStartZoom: 1.0
  };

  function getFullMapCenter() {
    const state = deps.getState();
    if (fullMapView.mode === 'player') {
      return { tx: state.player.x + 0.5, ty: state.player.y + 0.5 };
    }
    if (fullMapView.mode === 'camp') {
      return { tx: 0.5, ty: -1.5 };
    }
    return { tx: fullMapView.centerTx, ty: fullMapView.centerTy };
  }

  function redrawFullMap() {
    const cv = document.getElementById('fullmap-canvas');
    if (!cv) return;
    const radius = FULLMAP_BASE_RADIUS / fullMapView.zoom;
    const center = getFullMapCenter();
    drawMapOnCanvas(cv, radius, true, center);
    const zoomLabel = document.getElementById('map-zoom-label');
    if (zoomLabel) zoomLabel.textContent = `${Math.round(fullMapView.zoom * 100)}%`;
    const btnP = document.getElementById('btn-map-center-player');
    const btnC = document.getElementById('btn-map-center-camp');
    if (btnP) btnP.classList.toggle('active', fullMapView.mode === 'player');
    if (btnC) btnC.classList.toggle('active', fullMapView.mode === 'camp');
  }

  function setFullMapZoom(nextZoom) {
    const clamped = Math.max(fullMapView.minZoom, Math.min(fullMapView.maxZoom, Math.round(nextZoom * 100) / 100));
    if (Math.abs(clamped - fullMapView.zoom) < 0.005) return;
    fullMapView.zoom = clamped;
    redrawFullMap();
  }

  function centerFullMapOn(target) {
    const state = deps.getState();
    if (target === 'camp') {
      fullMapView.mode = 'camp';
      fullMapView.centerTx = 0.5;
      fullMapView.centerTy = -1.5;
    } else {
      fullMapView.mode = 'player';
      fullMapView.centerTx = state.player.x + 0.5;
      fullMapView.centerTy = state.player.y + 0.5;
    }
    redrawFullMap();
  }

  function ensureFullMapControlsBound() {
    if (fullMapView.controlsBound) return;
    fullMapView.controlsBound = true;
    const Sound = deps.Sound;
    const cv = document.getElementById('fullmap-canvas');
    const btnIn = document.getElementById('btn-map-zoom-in');
    const btnOut = document.getElementById('btn-map-zoom-out');
    const btnPlayer = document.getElementById('btn-map-center-player');
    const btnCamp = document.getElementById('btn-map-center-camp');
    const btnLegend = document.getElementById('btn-map-legend-toggle');
    const legendPanel = document.getElementById('map-legend-panel');

    if (btnIn) {
      btnIn.addEventListener('click', () => {
        Sound.ui();
        setFullMapZoom(fullMapView.zoom * 1.35);
      });
    }
    if (btnOut) {
      btnOut.addEventListener('click', () => {
        Sound.ui();
        setFullMapZoom(fullMapView.zoom / 1.35);
      });
    }
    if (btnPlayer) {
      btnPlayer.addEventListener('click', () => {
        Sound.ui();
        centerFullMapOn('player');
      });
    }
    if (btnCamp) {
      btnCamp.addEventListener('click', () => {
        Sound.ui();
        centerFullMapOn('camp');
      });
    }
    if (btnLegend && legendPanel) {
      btnLegend.addEventListener('click', () => {
        const willOpen = legendPanel.classList.contains('hidden');
        legendPanel.classList.toggle('hidden', !willOpen);
        btnLegend.setAttribute('aria-expanded', String(willOpen));
        btnLegend.classList.toggle('active', willOpen);
        Sound.ui();
      });
    }

    if (cv) {
      // Zoom via scroll do mouse no PC
      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.22 : (1 / 1.22);
        setFullMapZoom(fullMapView.zoom * factor);
      }, { passive: false });

      // Arrastar (mouse/touch) e pinça (2 dedos no mobile)
      const getPinchDist = () => {
        const pts = Array.from(fullMapView.pointers.values());
        if (pts.length < 2) return 0;
        return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      };

      cv.addEventListener('pointerdown', (e) => {
        cv.setPointerCapture(e.pointerId);
        fullMapView.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fullMapView.pointers.size === 1) {
          const c = getFullMapCenter();
          fullMapView.centerTx = c.tx;
          fullMapView.centerTy = c.ty;
          fullMapView.dragging = true;
          fullMapView.lastX = e.clientX;
          fullMapView.lastY = e.clientY;
          cv.classList.add('dragging');
        } else if (fullMapView.pointers.size === 2) {
          fullMapView.dragging = false;
          fullMapView.pinchStartDist = Math.max(12, getPinchDist());
          fullMapView.pinchStartZoom = fullMapView.zoom;
        }
      });

      cv.addEventListener('pointermove', (e) => {
        if (!fullMapView.pointers.has(e.pointerId)) return;
        fullMapView.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (fullMapView.pointers.size === 2 && fullMapView.pinchStartDist > 0) {
          const dist = getPinchDist();
          if (dist > 8) {
            setFullMapZoom(fullMapView.pinchStartZoom * (dist / fullMapView.pinchStartDist));
          }
          return;
        }

        if (fullMapView.dragging && fullMapView.pointers.size === 1) {
          const dxPx = e.clientX - fullMapView.lastX;
          const dyPx = e.clientY - fullMapView.lastY;
          fullMapView.lastX = e.clientX;
          fullMapView.lastY = e.clientY;
          if (Math.abs(dxPx) + Math.abs(dyPx) > 0.5) {
            const rect = cv.getBoundingClientRect();
            const radius = FULLMAP_BASE_RADIUS / fullMapView.zoom;
            const tilesPerCssPx = (radius * 2 * CHUNK_SIZE) / Math.max(120, rect.width);
            fullMapView.mode = 'free';
            fullMapView.centerTx -= dxPx * tilesPerCssPx;
            fullMapView.centerTy -= dyPx * tilesPerCssPx;
            redrawFullMap();
          }
        }
      });

      const endPointer = (e) => {
        fullMapView.pointers.delete(e.pointerId);
        if (fullMapView.pointers.size < 2) fullMapView.pinchStartDist = 0;
        if (fullMapView.pointers.size === 0) {
          fullMapView.dragging = false;
          cv.classList.remove('dragging');
        }
      };
      cv.addEventListener('pointerup', endPointer);
      cv.addEventListener('pointercancel', endPointer);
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
      redrawFullMap();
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
    ensureFullMapControlsBound();
    const sub = document.getElementById('map-subtitle');
    const exploredCount = Array.isArray(state.exploredChunks) ? state.exploredChunks.length : 0;
    const poiCount = Array.isArray(state.poiMarkers) ? state.poiMarkers.length : 0;
    if (sub) {
      sub.textContent = `${exploredCount} setores descobertos · ${poiCount} marcadores · Arraste para navegar e use +/- ou scroll para zoom`;
    }
    fullMapView.mode = 'player';
    Sound.ui();
    dlg.showModal();
    redrawFullMap();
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
    openMapModal,
    setFullMapZoom,
    centerFullMapOn,
    getFullMapState: () => ({ zoom: fullMapView.zoom, mode: fullMapView.mode, center: getFullMapCenter() })
  };
}
