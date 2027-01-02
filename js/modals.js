/* ==========================================================================
   DinoDex — Telas de Título, Inicial e Modais Principais (Módulo ES)
   ========================================================================== */

import {
  CHROMATIC_RATE, FOSSIL_COST, VARIANT_META, ITEMS,
  SPECIES_LIST, SPECIES_MAP, TOTAL_SPECIES_COUNT, STARTER_IDS, LAB_RECIPES,
  SIZE_TIER_LABELS, DIET_LABELS, LOCOMOTION_LABELS,
  getSpeciesEco, getGrowthDurationSeconds, formatDurationShort
} from './data.js';

export function createModalsSystem(deps) {
  const {
    createFreshState, createDinoInstance, markCaught, loadRawSave, saveGame, saveSystem,
    clearWorldChunks, companion, camera, updateTopHud, syncHelenaTutorialUi, showToast,
    Sound, drawSpriteFit, getDinoSprite, getDinoIconUrl, formatDinoDisplayName,
    getSizeCategory, getCompanionPassive, isInCampBounds, feedDino, startDialogue, getBiomeDefAt,
    getDinoSellPrice, sellRecruitedDino, getDiscountedCost, getExplorerLevelBonuses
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
      const eco = getSpeciesEco(sp.speciesKey);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `starter-option${selectedStarterId === id ? ' selected' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(selectedStarterId === id));
      btn.innerHTML = `
        <img src="${getDinoIconUrl(id)}" alt="${sp.name}">
        <div>
          <div class="starter-name">${sp.speciesName} [${sp.stageLabel}]</div>
          <span class="eco-badge eco-badge-${eco.diet}">${DIET_LABELS[eco.diet]}</span>
          <span class="stage-badge">${SIZE_TIER_LABELS[eco.sizeTier]}</span>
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
    markCaught(selectedStarterId, null, { skipXp: true });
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
  let currentDexSearch = '';
  let dexSearchBound = false;

  const normalizeSearchText = (str) => String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  function getDinoGrowthSec(d) {
    if (!d) return 0;
    if (typeof d.growthSec === 'number' && Number.isFinite(d.growthSec)) return Math.max(0, d.growthSec);
    const sp = SPECIES_MAP[d.speciesId];
    const total = getGrowthDurationSeconds(d.speciesId);
    if (total > 0 && sp && sp.growthThreshold && d.growth > 0) {
      return Math.min(total, (d.growth / sp.growthThreshold) * total);
    }
    return 0;
  }

  function openDinoDexModal() {
    if (!dexSearchBound) {
      dexSearchBound = true;
      const searchEl = document.getElementById('dinodex-search');
      if (searchEl) {
        searchEl.addEventListener('input', () => {
          currentDexSearch = searchEl.value || '';
          renderDinoDex();
        });
      }
    }
    renderDinoDex();
    document.getElementById('modal-dinodex').showModal();
  }

  function renderDinoDex() {
    let state = deps.getState();
    const list = document.getElementById('dinodex-list');
    const summary = document.getElementById('dinodex-summary');
    const progText = document.getElementById('dinodex-progress-text');
    const progCount = document.getElementById('dinodex-progress-count');
    const progFill = document.getElementById('dinodex-progress-fill');

    const caughtSet = new Set(state.dexCaught || []);
    const seenSet = new Set(state.dexSeen || []);
    const speciesCount = new Set((state.dexCaught || []).map((id) => SPECIES_MAP[id] && SPECIES_MAP[id].speciesKey).filter(Boolean)).size;
    const seenSpeciesCount = new Set((state.dexSeen || []).map((id) => SPECIES_MAP[id] && SPECIES_MAP[id].speciesKey).filter(Boolean)).size;
    const variantTotal = Object.values(state.dexVariants || {}).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.filter((v) => Boolean(VARIANT_META[v])).length : 0), 0);
    const pctStages = Math.round((caughtSet.size / Math.max(1, SPECIES_LIST.length)) * 100);

    summary.textContent = `${caughtSet.size}/${SPECIES_LIST.length} estágios · ${speciesCount}/${TOTAL_SPECIES_COUNT} espécies catalogadas · ${variantTotal} variantes ✦`;
    if (progText) progText.textContent = `Progresso da DinoDex: ${pctStages}% (${caughtSet.size}/${SPECIES_LIST.length} estágios)`;
    if (progCount) progCount.textContent = `${speciesCount}/${TOTAL_SPECIES_COUNT} espécies · ${seenSpeciesCount} avistadas`;
    if (progFill) progFill.style.width = `${pctStages}%`;

    // Mapeia exemplares atuais (Equipe + Cercado) por speciesId para exibir barra discreta de crescimento real na DinoDex
    const ownedBestGrowth = new Map();
    const allOwned = [...(state.party || []), ...(state.storage || [])];
    for (const d of allOwned) {
      const g = getDinoGrowthSec(d);
      const prev = ownedBestGrowth.get(d.speciesId);
      if (prev === undefined || g > prev) ownedBestGrowth.set(d.speciesId, g);
    }

    const q = normalizeSearchText(currentDexSearch);
    const filtered = SPECIES_LIST.filter((s) => {
      const eco = getSpeciesEco(s.speciesKey);
      const seen = seenSet.has(s.id) || caughtSet.has(s.id);
      if (currentDexFilter === 'variant') {
        if (!(state.dexVariants?.[s.id] || []).some((v) => Boolean(VARIANT_META[v]))) return false;
      } else if (currentDexFilter === 'discovered') {
        if (!seen) return false;
      } else if (currentDexFilter === 'herbivoro' || currentDexFilter === 'carnivoro' || currentDexFilter === 'onivoro') {
        if (eco.diet !== currentDexFilter) return false;
      } else if (currentDexFilter === 'terrestre' || currentDexFilter === 'aquatico' || currentDexFilter === 'voador') {
        if (eco.locomotion !== currentDexFilter) return false;
      }
      if (q) {
        const hay = normalizeSearchText(`${s.speciesName} ${s.stageLabel} ${s.habitat} ${eco.biomeHint}`);
        // Só permite achar por nome se já foi avistado ou se a busca bater no bioma/nome conhecido
        if (!seen) {
          const hintHay = normalizeSearchText(eco.biomeHint);
          if (!hintHay.includes(q)) return false;
        } else if (!hay.includes(q)) {
          return false;
        }
      }
      return true;
    });

    list.innerHTML = '';
    if (filtered.length === 0) {
      const emptyMsg = currentDexFilter === 'variant'
        ? 'Nenhuma variante rara ✦ catalogada ainda. Explore o mundo aberto e ninhos dourados para encontrar Albinos e Melânicos!'
        : currentDexFilter === 'discovered'
          ? 'Nenhum estágio avistado corresponde aos filtros atuais. Explore os biomas e use Escanear (C + E)!'
          : 'Nenhuma espécie encontrada para a busca/filtro atual.';
      list.innerHTML = `<p>${emptyMsg}</p>`;
      return;
    }

    // Agrupa por espécie e ordena alfabeticamente pelo nome da espécie (estágios em ordem biológica Filhote → Jovem → Adulto/Alfa)
    const stageRank = { filhote: 0, jovem: 1, adulto: 2, alfa: 3 };
    const groupsMap = new Map();
    for (const sp of filtered) {
      if (!groupsMap.has(sp.speciesKey)) {
        groupsMap.set(sp.speciesKey, { speciesKey: sp.speciesKey, speciesName: sp.speciesName, items: [] });
      }
      groupsMap.get(sp.speciesKey).items.push(sp);
    }
    const groups = Array.from(groupsMap.values()).sort((a, b) => a.speciesName.localeCompare(b.speciesName, 'pt-BR'));

    groups.forEach((grp) => {
      grp.items.sort((a, b) => (stageRank[a.stage] ?? 9) - (stageRank[b.stage] ?? 9));
      const allLine = SPECIES_LIST.filter((s) => s.speciesKey === grp.speciesKey);
      const lineDiscovered = allLine.filter((s) => seenSet.has(s.id) || caughtSet.has(s.id)).length;
      const lineCaught = allLine.filter((s) => caughtSet.has(s.id)).length;
      const anyLineSeen = lineDiscovered > 0;
      const eco = getSpeciesEco(grp.speciesKey);

      const section = document.createElement('section');
      section.className = 'dex-species-group';

      const head = document.createElement('div');
      head.className = 'dex-species-header';
      head.innerHTML = `
        <span>${anyLineSeen ? grp.speciesName : '??? (Espécie não descoberta)'}</span>
        <span class="dex-species-header-meta">
          <span>${SIZE_TIER_LABELS[eco.sizeTier]}</span>
          <span>·</span>
          <span>${lineCaught}/${allLine.length} catalogados</span>
        </span>
      `;
      section.appendChild(head);

      const cardsWrap = document.createElement('div');
      cardsWrap.className = 'dex-species-cards';

      grp.items.forEach((sp) => {
        const seen = seenSet.has(sp.id) || caughtSet.has(sp.id);
        const caught = caughtSet.has(sp.id);
        const variants = (state.dexVariants?.[sp.id] || []).filter((v) => Boolean(VARIANT_META[v]));
        const previewVariant = (currentDexFilter === 'variant' && variants[0]) ? variants[0] : (variants[0] && caught ? variants[0] : null);
        const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
        const totalGrowSec = getGrowthDurationSeconds(sp.id);
        const evoNote = nextSp && totalGrowSec > 0
          ? `${sp.stageLabel} → ${nextSp.stageLabel} em ${formatDurationShort(totalGrowSec)}`
          : 'Maturidade biológica completa';
        const variantBadges = variants.map((v) => `<span class="variant-badge ${VARIANT_META[v].badgeClass}">✦ ${VARIANT_META[v].label}</span>`).join('');

        // Barra discreta de crescimento real se o jogador possui exemplar deste estágio
        let growthBarHtml = '';
        if (seen && nextSp && totalGrowSec > 0 && ownedBestGrowth.has(sp.id)) {
          const curSec = Math.min(totalGrowSec, ownedBestGrowth.get(sp.id));
          const pct = Math.min(100, Math.round((curSec / totalGrowSec) * 100));
          const remSec = Math.max(0, Math.ceil(totalGrowSec - curSec));
          growthBarHtml = `
            <div class="dex-growth-inline">
              <div class="dex-growth-inline-label">Crescimento atual: ${pct}% (restam ${formatDurationShort(remSec)})</div>
              <div class="growth-mini-track"><div class="growth-mini-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        }

        const card = document.createElement('article');
        card.className = `dex-card${seen ? '' : ' unseen'}`;
        if (seen) {
          card.innerHTML = `
            <div class="dex-sprite-wrap">
              <img src="${getDinoIconUrl(sp.id, previewVariant)}" alt="${sp.name}">
            </div>
            <div class="dex-info">
              <div class="dex-name-row">
                <span class="dex-name">${sp.speciesName} [${sp.stageLabel}]</span>
                <span title="${caught ? 'Catalogado' : 'Avistado'}">${caught ? '★' : '○'}</span>
              </div>
              <div class="dex-meta">
                <span class="stage-badge">${sp.stageLabel}</span>
                <span class="stage-badge">${SIZE_TIER_LABELS[eco.sizeTier]}</span>
                <span class="eco-badge eco-badge-${eco.diet}">${DIET_LABELS[eco.diet]}</span>
                <span class="eco-badge eco-badge-loco">${LOCOMOTION_LABELS[eco.locomotion]}</span>
                ${variantBadges}
              </div>
              <p class="dex-desc"><strong>Habitat:</strong> ${sp.habitat}</p>
              <p class="dex-desc"><strong>Crescimento:</strong> ${evoNote}</p>
              <p class="dex-desc">${sp.desc}</p>
              ${growthBarHtml}
            </div>
          `;
        } else {
          card.innerHTML = `
            <div class="dex-sprite-wrap">
              <img src="${getDinoIconUrl(sp.id, null)}" alt="Espécie não descoberta">
            </div>
            <div class="dex-info">
              <div class="dex-name-row">
                <span class="dex-name">??? [${sp.stageLabel}]</span>
                <span></span>
              </div>
              <div class="dex-meta">
                <span class="stage-badge">Não descoberto</span>
              </div>
              <p class="dex-desc"><strong>Dica de bioma:</strong> ${eco.biomeHint}</p>
              <p class="dex-desc">Explore o bioma indicado e escaneie ou capture para revelar porte, dieta e crescimento.</p>
            </div>
          `;
        }
        cardsWrap.appendChild(card);
      });

      section.appendChild(cardsWrap);
      list.appendChild(section);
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
      const eco = getSpeciesEco(sp.speciesKey);
      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `
        <div class="shop-row-left">
          <img src="${getDinoIconUrl(sp.id)}" alt="${sp.name}">
          <div>
            <h3>${sp.speciesName} [${sp.stageLabel}] <span class="eco-badge eco-badge-${eco.diet}">${DIET_LABELS[eco.diet]}</span> <span class="stage-badge">${SIZE_TIER_LABELS[eco.sizeTier]}</span></h3>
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
      'Ele já foi catalogado na sua DinoDex. Explore e acompanhe o crescimento biológico até o estágio Adulto/Alfa!'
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
        const eco = getSpeciesEco(sp.speciesKey);
        const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
        const hpPct = Math.round((d.hp / d.maxHp) * 100);
        const hpClass = hpPct > 50 ? '' : hpPct > 22 ? ' mid' : ' low';
        const totalGrowSec = getGrowthDurationSeconds(d.speciesId);
        const curGrowSec = Math.min(totalGrowSec, getDinoGrowthSec(d));
        const growthPct = nextSp && totalGrowSec > 0
          ? Math.min(100, Math.round((curGrowSec / totalGrowSec) * 100))
          : 100;
        const remSec = Math.max(0, Math.ceil(totalGrowSec - curGrowSec));
        const growthLabel = nextSp && totalGrowSec > 0
          ? `Crescimento (${sp.stageLabel} → ${nextSp.stageLabel}): ${growthPct}% · restam ${formatDurationShort(remSec)}`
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
              <span class="eco-badge eco-badge-${eco.diet}">${DIET_LABELS[eco.diet]}</span>
              <span class="stage-badge">${SIZE_TIER_LABELS[eco.sizeTier]}</span>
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

        if (state.party.length > 1 && typeof getDinoSellPrice === 'function' && typeof sellRecruitedDino === 'function') {
          const price = getDinoSellPrice(d);
          const btnSell = document.createElement('button');
          btnSell.type = 'button';
          btnSell.className = 'mini-btn mini-btn-danger';
          btnSell.textContent = `💰 Vender (+${price} CR)`;
          let resetTimer = null;
          btnSell.addEventListener('click', () => {
            if (btnSell.dataset.confirming !== '1') {
              btnSell.dataset.confirming = '1';
              btnSell.classList.add('is-confirming');
              btnSell.textContent = `Confirmar? (+${price} CR)`;
              Sound.ui();
              if (resetTimer) clearTimeout(resetTimer);
              resetTimer = setTimeout(() => {
                btnSell.dataset.confirming = '0';
                btnSell.classList.remove('is-confirming');
                btnSell.textContent = `💰 Vender (+${price} CR)`;
              }, 4000);
              return;
            }
            if (resetTimer) clearTimeout(resetTimer);
            const res = sellRecruitedDino(d.uid);
            if (res && res.ok) renderPartyModal();
          });
          actions.appendChild(btnSell);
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
        const eco = getSpeciesEco(sp.speciesKey);
        const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
        const totalGrowSec = getGrowthDurationSeconds(d.speciesId);
        const curGrowSec = Math.min(totalGrowSec, getDinoGrowthSec(d));
        const growthPct = nextSp && totalGrowSec > 0
          ? Math.min(100, Math.round((curGrowSec / totalGrowSec) * 100))
          : 100;
        const remSec = Math.max(0, Math.ceil(totalGrowSec - curGrowSec));
        const growthHtml = nextSp && totalGrowSec > 0
          ? `<div class="dex-growth-inline">
              <div class="dex-growth-inline-label">Crescimento (${sp.stageLabel} → ${nextSp.stageLabel}): ${growthPct}% · restam ${formatDurationShort(remSec)}</div>
              <div class="growth-mini-track"><div class="growth-mini-fill" style="width:${growthPct}%"></div></div>
            </div>`
          : `<div class="dex-growth-inline"><div class="dex-growth-inline-label">Maturidade biológica completa</div></div>`;
        const varHtml = d.variant ? `<span class="variant-badge ${VARIANT_META[d.variant].badgeClass}">✦ ${VARIANT_META[d.variant].label}</span>` : '';
        const card = document.createElement('article');
        card.className = 'party-card';
        card.innerHTML = `
          <div class="party-top">
            <img src="${getDinoIconUrl(d.speciesId, d.variant)}" alt="${sp.name}">
            <div>
              <strong>${formatDinoDisplayName(d)}</strong><br>
              <span class="eco-badge eco-badge-${eco.diet}">${DIET_LABELS[eco.diet]}</span>
              <span class="stage-badge">${SIZE_TIER_LABELS[eco.sizeTier]}</span>
              ${varHtml}
            </div>
          </div>
          ${growthHtml}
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

        if (typeof getDinoSellPrice === 'function' && typeof sellRecruitedDino === 'function') {
          const price = getDinoSellPrice(d);
          const btnSell = document.createElement('button');
          btnSell.type = 'button';
          btnSell.className = 'mini-btn mini-btn-danger';
          btnSell.textContent = `💰 Vender (+${price} CR)`;
          let resetTimer = null;
          btnSell.addEventListener('click', () => {
            if (btnSell.dataset.confirming !== '1') {
              btnSell.dataset.confirming = '1';
              btnSell.classList.add('is-confirming');
              btnSell.textContent = `Confirmar? (+${price} CR)`;
              Sound.ui();
              if (resetTimer) clearTimeout(resetTimer);
              resetTimer = setTimeout(() => {
                btnSell.dataset.confirming = '0';
                btnSell.classList.remove('is-confirming');
                btnSell.textContent = `💰 Vender (+${price} CR)`;
              }, 4000);
              return;
            }
            if (resetTimer) clearTimeout(resetTimer);
            const res = sellRecruitedDino(d.uid);
            if (res && res.ok) renderPartyModal();
          });
          actions.appendChild(btnSell);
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
    const bonuses = typeof getExplorerLevelBonuses === 'function' ? getExplorerLevelBonuses() : { discount: 0 };
    const discPct = Math.round((bonuses.discount || 0) * 100);
    document.getElementById('shop-credits').textContent = discPct > 0
      ? `Créditos disponíveis: ${state.credits} CR · Desconto de Explorador: -${discPct}%`
      : `Créditos disponíveis: ${state.credits} CR`;
    const list = document.getElementById('shop-list');
    list.innerHTML = '';

    Object.values(ITEMS).forEach((item) => {
      const price = typeof getDiscountedCost === 'function' ? getDiscountedCost(item.price) : item.price;
      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `
        <div>
          <h3>${item.name} (Você tem: ${state.bag[item.id] || 0})</h3>
          <p>${item.desc}</p>
        </div>
        <button class="retro-btn retro-btn-amber" type="button" ${state.credits < price ? 'disabled' : ''}>
          Comprar (${price} CR${price < item.price ? ` · -${discPct}%` : ''})
        </button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        if (state.credits < price) return;
        state.credits -= price;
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
