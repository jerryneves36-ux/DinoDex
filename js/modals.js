/* ==========================================================================
   DinoDex — Telas de Título, Inicial e Modais Principais (Módulo ES)
   ========================================================================== */

import {
  CHROMATIC_RATE, FOSSIL_COST, TYPES, VARIANT_META, ITEMS,
  SPECIES_LIST, SPECIES_MAP, TOTAL_SPECIES_COUNT, STARTER_IDS, LAB_RECIPES
} from './data.js';

export function createModalsSystem(deps) {
  const {
    createFreshState, createDinoInstance, markCaught, loadRawSave, saveGame, saveSystem,
    clearWorldChunks, companion, camera, updateTopHud, syncHelenaTutorialUi, showToast,
    Sound, drawSpriteFit, getDinoSprite, getDinoIconUrl, formatDinoDisplayName,
    getSizeCategory, getCompanionPassive, isInCampBounds, feedDino, startDialogue, getBiomeDefAt
  } = deps;

  let selectedStarterId = STARTER_IDS[0];

  function setupTitleScreen() {
    const tc = document.getElementById('title-dino-canvas');
    const tctx = tc.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    tctx.clearRect(0, 0, tc.width, tc.height);
    drawSpriteFit(tctx, getDinoSprite(23, 'front'), tc.width, tc.height, 2);

    const saved = loadRawSave();
    document.getElementById('btn-continue').classList.toggle('hidden', !saved);
    document.getElementById('title-overlay').classList.remove('hidden');
    deps.setMode('TITLE');
  }

  function openStarterScreen() {
    deps.setMode('STARTER');
    selectedStarterId = STARTER_IDS[0];
    document.getElementById('title-overlay').classList.add('hidden');
    document.getElementById('starter-overlay').classList.remove('hidden');
    renderStarterGrid();
  }

  function renderStarterGrid() {
    const grid = document.getElementById('starter-grid');
    grid.innerHTML = '';
    STARTER_IDS.forEach((id) => {
      const sp = SPECIES_MAP[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `starter-option${selectedStarterId === id ? ' selected' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(selectedStarterId === id));
      btn.innerHTML = `
        <img src="${getDinoIconUrl(id)}" alt="${sp.name}">
        <div>
          <div class="starter-name">${sp.speciesName} [${sp.stageLabel}]</div>
          <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
          <span class="stage-badge">${getSizeCategory(id)}</span>
          <div class="starter-stats">Habitat: ${sp.habitat}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        Sound.ui();
        selectedStarterId = id;
        renderStarterGrid();
      });
      grid.appendChild(btn);
    });
  }

  function confirmStarterSelection() {
    let state = deps.getState();
    const freshState = createFreshState();
    deps.setState(freshState);
    state = freshState;
    state.started = true;
    deps.resetLanternCycles();
    clearWorldChunks();
    const starter = createDinoInstance(selectedStarterId);
    state.party.push(starter);
    markCaught(selectedStarterId);
    companion.reset('world', state.player.x, state.player.y);
    camera.snap = true;
    document.getElementById('starter-overlay').classList.add('hidden');
    deps.setMode('EXPLORE');
    updateTopHud();
    syncHelenaTutorialUi(true);
    saveGame(true);
    Sound.capture();
    showToast(`${formatDinoDisplayName(starter)} entrou para sua equipe! Explore livremente!`);
  }

  let currentDexFilter = 'all';

  function openDinoDexModal() {
    renderDinoDex();
    document.getElementById('modal-dinodex').showModal();
  }

  function renderDinoDex() {
    let state = deps.getState();
    const list = document.getElementById('dinodex-list');
    const summary = document.getElementById('dinodex-summary');
    const speciesCount = new Set(state.dexCaught.map((id) => SPECIES_MAP[id].speciesKey)).size;
    const variantTotal = Object.values(state.dexVariants || {}).reduce((acc, arr) => acc + arr.length, 0);
    summary.textContent = `${state.dexCaught.length}/${SPECIES_LIST.length} estágios · ${speciesCount}/${TOTAL_SPECIES_COUNT} espécies · ${variantTotal} cromáticos ✦`;

    list.innerHTML = '';
    const filtered = SPECIES_LIST.filter((s) => {
      if (currentDexFilter === 'all') return true;
      if (currentDexFilter === 'variant') return (state.dexVariants?.[s.id]?.length || 0) > 0;
      return s.type === currentDexFilter;
    });

    if (filtered.length === 0) {
      list.innerHTML = '<p>Nenhuma variante cromática ✦ capturada ainda. Explore o mundo aberto — Terras Vulcânicas possuem chance elevada de variantes Melânicas ✦!</p>';
      return;
    }

    filtered.forEach((sp) => {
      const seen = state.dexSeen.includes(sp.id);
      const caught = state.dexCaught.includes(sp.id);
      const variants = state.dexVariants?.[sp.id] || [];
      const previewVariant = (currentDexFilter === 'variant' && variants[0]) ? variants[0] : (variants[0] && caught ? variants[0] : null);
      const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
      const evoNote = nextSp ? `Crescimento natural: ${sp.stageLabel} → ${nextSp.stageLabel}` : 'Estágio adulto/alfa completo';
      const variantBadges = variants.map((v) => `<span class="variant-badge ${VARIANT_META[v].badgeClass}">✦ ${VARIANT_META[v].label}</span>`).join('');

      const dexOrder = SPECIES_LIST.indexOf(sp) + 1;
      const card = document.createElement('article');
      card.className = `dex-card${seen ? '' : ' unseen'}`;
      card.innerHTML = `
        <div class="dex-sprite-wrap">
          <img src="${getDinoIconUrl(sp.id, previewVariant)}" alt="${seen ? sp.name : 'Espécie não encontrada'}">
        </div>
        <div class="dex-info">
          <div class="dex-name-row">
            <span class="dex-name">#${String(dexOrder).padStart(2, '0')} ${seen ? `${sp.speciesName} [${sp.stageLabel}]` : '???'}</span>
            <span>${caught ? '★' : seen ? '○' : ''}</span>
          </div>
          <div class="dex-meta">
            <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
            <span class="stage-badge">${sp.stageLabel} · ${getSizeCategory(sp.id)}</span>
            ${variantBadges}
          </div>
          <p class="dex-desc"><strong>Habitat:</strong> ${(seen || caught) ? sp.habitat : '???'}</p>
          <p class="dex-desc">${seen ? sp.desc : 'Explore os biomas do mundo infinito para avistar e catalogar esta espécie.'}</p>
          <p class="dex-desc"><strong>${seen ? evoNote : 'Crescimento biológico revelado ao avistar ou capturar.'}</strong></p>
        </div>
      `;
      list.appendChild(card);
    });
  }

  /* ---- Modal Laboratório da Dra. Helena (Fósseis / Fragmentos de Âmbar) ---- */
  function openLabModal() {
    renderLabModal();
    document.getElementById('modal-lab').showModal();
  }

  function renderLabModal() {
    let state = deps.getState();
    document.getElementById('lab-fragments').textContent =
      `Fragmentos de Âmbar: ✦ ${state.fragments} (${FOSSIL_COST} fragmentos revivem 1 filhote pré-histórico raro)`;
    const list = document.getElementById('lab-list');
    list.innerHTML = '';

    LAB_RECIPES.forEach((rec) => {
      const sp = SPECIES_MAP[rec.speciesId];
      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `
        <div class="shop-row-left">
          <img src="${getDinoIconUrl(sp.id)}" alt="${sp.name}">
          <div>
            <h3>${sp.speciesName} [${sp.stageLabel}] <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span></h3>
            <p><strong>${rec.tag}:</strong> ${rec.note}</p>
          </div>
        </div>
        <button class="retro-btn retro-btn-amber" type="button" ${state.fragments < FOSSIL_COST ? 'disabled' : ''}>
          Reviver (✦ ${FOSSIL_COST})
        </button>
      `;
      row.querySelector('button').addEventListener('click', () => reviveFossil(sp.id));
      list.appendChild(row);
    });
  }

  function reviveFossil(speciesId) {
    let state = deps.getState();
    if (state.fragments < FOSSIL_COST) return;
    state.fragments -= FOSSIL_COST;
    const variant = Math.random() < CHROMATIC_RATE ? (Math.random() < 0.5 ? 'albino' : 'melanico') : null;
    const revived = createDinoInstance(speciesId, variant);
    markCaught(speciesId, variant);

    let dest;
    if (state.party.length < 6) {
      state.party.push(revived);
      dest = 'entrou para sua equipe ativa!';
    } else {
      state.storage.push(revived);
      dest = 'foi enviado ao Cercado do Acampamento!';
    }

    Sound.evolve();
    updateTopHud();
    saveGame(true);
    renderLabModal();
    document.getElementById('modal-lab').close();
    startDialogue('Dra. Helena', [
      `Extração concluída! ${formatDinoDisplayName(revived)} foi revivido do âmbar ancestral e ${dest}`,
      'Ele já foi catalogado na sua DinoDex. Explore e enfrente outros dinossauros para acompanhá-lo crescer até o estágio Alfa Adulto!'
    ]);
  }

  /* ---- Modal Equipe & Cercado ---- */
  let currentPartyTab = 'party';

  function openPartyModal(tab = 'party') {
    currentPartyTab = tab;
    renderPartyModal();
    document.getElementById('modal-party').showModal();
  }

  function renderPartyModal() {
    let state = deps.getState();
    const tabParty = document.getElementById('tab-active-party');
    const tabStorage = document.getElementById('tab-storage-box');
    tabParty.classList.toggle('active', currentPartyTab === 'party');
    tabStorage.classList.toggle('active', currentPartyTab === 'storage');
    tabParty.setAttribute('aria-selected', String(currentPartyTab === 'party'));
    tabStorage.setAttribute('aria-selected', String(currentPartyTab === 'storage'));
    tabStorage.textContent = `Cercado (${state.storage.length})`;

    const canTransfer = isInCampBounds(state.player.x, state.player.y);
    document.getElementById('party-subtitle').textContent = canTransfer
      ? 'No Acampamento Base: mova dinossauros livremente entre Equipe e Cercado.'
      : 'Equipe ativa (máx. 6). Use ⌂ Acampamento para trocar dinos no Cercado.';

    const body = document.getElementById('party-content');
    body.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'party-grid';

    if (currentPartyTab === 'party') {
      if (state.party.length === 0) {
        body.innerHTML = '<p>Você ainda não escolheu seu dinossauro inicial.</p>';
        return;
      }
      state.party.forEach((d, idx) => {
        const sp = SPECIES_MAP[d.speciesId];
        const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
        const hpPct = Math.round((d.hp / d.maxHp) * 100);
        const hpClass = hpPct > 50 ? '' : hpPct > 22 ? ' mid' : ' low';
        const growthPct = nextSp && sp.growthThreshold
          ? Math.min(100, Math.round(((d.growth || 0) / sp.growthThreshold) * 100))
          : 100;
        const growthLabel = nextSp
          ? `Crescimento: ${sp.stageLabel} → ${nextSp.stageLabel}`
          : 'Maturidade biológica completa';
        const varHtml = d.variant ? `<span class="variant-badge ${VARIANT_META[d.variant].badgeClass}">✦ ${VARIANT_META[d.variant].label}</span>` : '';
        const passive = idx === 0 ? getCompanionPassive(d) : null;
        const passiveHtml = passive ? `<div style="margin-top:4px"><span class="companion-passive-pill" title="${passive.desc}">${passive.name}</span></div>` : '';

        const card = document.createElement('article');
        card.className = `party-card${idx === 0 ? ' lead' : ''}`;
        card.innerHTML = `
          <div class="party-top">
            <img src="${getDinoIconUrl(d.speciesId, d.variant)}" alt="${sp.name}">
            <div>
              <strong>${formatDinoDisplayName(d)}</strong> ${idx === 0 ? '(Líder)' : ''}<br>
              <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
              <span class="stage-badge">${getSizeCategory(d.speciesId)}</span>
              ${varHtml}
              ${passiveHtml}
            </div>
          </div>
          <div class="party-bars">
            <div>HP: ${d.hp}/${d.maxHp} · Força ${d.atk} · Defesa ${d.def} · Velocidade ${d.spd}</div>
            <div class="bar-track"><div class="bar-fill-hp${hpClass}" style="width:${hpPct}%"></div></div>
            <div>${growthLabel}</div>
            <div class="bar-track"><div class="bar-fill-growth" style="width:${growthPct}%"></div></div>
          </div>
          <div class="party-card-actions"></div>
        `;
        const actions = card.querySelector('.party-card-actions');

        if (idx > 0) {
          const btnLead = document.createElement('button');
          btnLead.type = 'button';
          btnLead.className = 'mini-btn mini-btn-primary';
          btnLead.textContent = 'Colocar na Frente';
          btnLead.addEventListener('click', () => {
            const [picked] = state.party.splice(idx, 1);
            state.party.unshift(picked);
            companion.notifyLeaderChanged();
            Sound.ui();
            saveGame(true);
            renderPartyModal();
          });
          actions.appendChild(btnLead);
        }

        if ((state.bag.berries || 0) > 0) {
          const btnBerries = document.createElement('button');
          btnBerries.type = 'button';
          btnBerries.className = 'mini-btn mini-btn-feed';
          btnBerries.textContent = `🌿 Frutas (${state.bag.berries})`;
          btnBerries.title = 'Alimentar com Frutas/Samambaias para acelerar o crescimento natural';
          btnBerries.addEventListener('click', () => feedDino(d, 'berries'));
          actions.appendChild(btnBerries);
        }

        if ((state.bag.fish || 0) > 0) {
          const btnFish = document.createElement('button');
          btnFish.type = 'button';
          btnFish.className = 'mini-btn mini-btn-feed-meat';
          btnFish.textContent = `🐟 Peixe (${state.bag.fish})`;
          btnFish.title = 'Alimentar com Peixes/Caça para acelerar o crescimento natural';
          btnFish.addEventListener('click', () => feedDino(d, 'fish'));
          actions.appendChild(btnFish);
        }

        if (d.hp < d.maxHp && state.bag.potion > 0) {
          const btnHeal = document.createElement('button');
          btnHeal.type = 'button';
          btnHeal.className = 'mini-btn';
          btnHeal.textContent = `Usar Poção (${state.bag.potion})`;
          btnHeal.addEventListener('click', () => {
            state.bag.potion -= 1;
            d.hp = Math.min(d.maxHp, d.hp + ITEMS.potion.power);
            Sound.heal();
            saveGame(true);
            renderPartyModal();
          });
          actions.appendChild(btnHeal);
        }

        if (canTransfer && state.party.length > 1) {
          const btnStore = document.createElement('button');
          btnStore.type = 'button';
          btnStore.className = 'mini-btn';
          btnStore.textContent = 'Enviar p/ Cercado';
          btnStore.addEventListener('click', () => {
            const [moved] = state.party.splice(idx, 1);
            state.storage.push(moved);
            Sound.ui();
            saveGame(true);
            renderPartyModal();
          });
          actions.appendChild(btnStore);
        }

        grid.appendChild(card);
      });
    } else {
      if (state.storage.length === 0) {
        body.innerHTML = '<p>Nenhum dinossauro no Cercado do Acampamento. Capturas além de 6 dinos aparecem aqui automaticamente.</p>';
        return;
      }
      state.storage.forEach((d, idx) => {
        const sp = SPECIES_MAP[d.speciesId];
        const varHtml = d.variant ? `<span class="variant-badge ${VARIANT_META[d.variant].badgeClass}">✦ ${VARIANT_META[d.variant].label}</span>` : '';
        const card = document.createElement('article');
        card.className = 'party-card';
        card.innerHTML = `
          <div class="party-top">
            <img src="${getDinoIconUrl(d.speciesId, d.variant)}" alt="${sp.name}">
            <div>
              <strong>${formatDinoDisplayName(d)}</strong><br>
              <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
              <span class="stage-badge">${getSizeCategory(d.speciesId)}</span>
              ${varHtml}
            </div>
          </div>
          <div class="party-card-actions"></div>
        `;
        const actions = card.querySelector('.party-card-actions');
        if (canTransfer && state.party.length < 6) {
          const btnTake = document.createElement('button');
          btnTake.type = 'button';
          btnTake.className = 'mini-btn mini-btn-primary';
          btnTake.textContent = 'Trazer p/ Equipe';
          btnTake.addEventListener('click', () => {
            const [moved] = state.storage.splice(idx, 1);
            state.party.push(moved);
            Sound.ui();
            saveGame(true);
            renderPartyModal();
          });
          actions.appendChild(btnTake);
        }
        grid.appendChild(card);
      });
    }

    body.appendChild(grid);
  }

  /* ---- Modal Posto de Suprimentos ---- */
  function openShopModal() {
    renderShopModal();
    document.getElementById('modal-shop').showModal();
  }

  function renderShopModal() {
    let state = deps.getState();
    document.getElementById('shop-credits').textContent = `Créditos disponíveis: ${state.credits} CR`;
    const list = document.getElementById('shop-list');
    list.innerHTML = '';

    Object.values(ITEMS).forEach((item) => {
      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `
        <div>
          <h3>${item.name} (Você tem: ${state.bag[item.id] || 0})</h3>
          <p>${item.desc}</p>
        </div>
        <button class="retro-btn retro-btn-amber" type="button" ${state.credits < item.price ? 'disabled' : ''}>
          Comprar (${item.price} CR)
        </button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        if (state.credits < item.price) return;
        state.credits -= item.price;
        state.bag[item.id] = (state.bag[item.id] || 0) + 1;
        Sound.ui();
        updateTopHud();
        saveGame(true);
        renderShopModal();
      });
      list.appendChild(row);
    });
  }

  /* ---- Modal Save & Backup ---- */
  function openSaveModal() {
    let state = deps.getState();
    const summary = document.getElementById('save-summary');
    const savedAt = state.savedAt ? new Date(state.savedAt).toLocaleString('pt-BR') : 'Ainda não salvo';
    const biomeDef = getBiomeDefAt(state.player.x, state.player.y);
    summary.innerHTML = `
      <strong>Bioma atual:</strong> ${biomeDef.name} (X: ${state.player.x}, Y: ${state.player.y})<br>
      <strong>Seed do Mundo:</strong> #${state.worldSeed}<br>
      <strong>Equipe ativa:</strong> ${state.party.length}/6 · <strong>Cercado:</strong> ${state.storage.length} · <strong>Âmbar:</strong> ✦ ${state.fragments}<br>
      <strong>DinoDex:</strong> ${state.dexCaught.length}/${SPECIES_LIST.length} estágios capturados<br>
      <strong>Último save:</strong> ${savedAt}
    `;
    document.getElementById('reset-confirm-row').classList.add('hidden');
    document.getElementById('save-feedback').textContent = '';
    document.getElementById('modal-save').showModal();
  }

  function exportSaveJson() {
    let state = deps.getState();
    const result = saveSystem.exportSaveFile(state);
    document.getElementById('save-feedback').textContent = result.message;
  }

  function importSaveJson(file) {
    let state = deps.getState();
    const reader = new FileReader();
    reader.onload = () => {
      const result = saveSystem.parseImportedSaveText(reader.result);
      if (!result.ok) {
        document.getElementById('save-feedback').textContent = result.message;
        return;
      }
      deps.setState(result.state);
      state = result.state;
      clearWorldChunks();
      companion.reset('world', state.player.x, state.player.y);
      camera.snap = true;
      saveGame(true);
      updateTopHud();
      document.getElementById('title-overlay').classList.add('hidden');
      document.getElementById('starter-overlay').classList.add('hidden');
      document.getElementById('battle-ui').classList.add('hidden');
      deps.setBattle(null);
      deps.setMode('EXPLORE');
      syncHelenaTutorialUi(true);
      document.getElementById('modal-save').close();
      showToast('Save importado com sucesso!');
    };
    reader.readAsText(file);
  }

  function cycleStarterSelection(delta) {
    const idx = STARTER_IDS.indexOf(selectedStarterId);
    selectedStarterId = STARTER_IDS[(idx + delta + STARTER_IDS.length) % STARTER_IDS.length];
    Sound.ui();
    renderStarterGrid();
  }

  function setDexFilter(filter) {
    currentDexFilter = filter;
    renderDinoDex();
  }

  function setPartyTab(tab) {
    currentPartyTab = tab;
    renderPartyModal();
  }

  return {
    setupTitleScreen,
    openStarterScreen,
    renderStarterGrid,
    confirmStarterSelection,
    cycleStarterSelection,
    openDinoDexModal,
    renderDinoDex,
    setDexFilter,
    openLabModal,
    renderLabModal,
    reviveFossil,
    openPartyModal,
    renderPartyModal,
    setPartyTab,
    openShopModal,
    renderShopModal,
    openSaveModal,
    exportSaveJson,
    importSaveJson
  };
}
