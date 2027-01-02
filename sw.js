/* Service Worker offline do DinoDex (compatível com GitHub Pages) */
const CACHE_NAME = 'dinodex-cache-v118';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './js/data.js',
  './js/audio.js',
  './js/sprites.js',
  './js/save.js',
  './js/weather.js',
  './js/minimap.js',
  './js/modals.js',
  './js/ground-details.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/sprites/biomes/canion_arco.png',
  './assets/sprites/biomes/canion_arvore_1.png',
  './assets/sprites/biomes/canion_arvore_2.png',
  './assets/sprites/biomes/canion_fossil_costelas.png',
  './assets/sprites/biomes/canion_fossil_cranio.png',
  './assets/sprites/biomes/canion_mato_1.png',
  './assets/sprites/biomes/canion_mato_2.png',
  './assets/sprites/biomes/canion_montanha.png',
  './assets/sprites/biomes/mangue_arvore_1.png',
  './assets/sprites/biomes/mangue_arvore_2.png',
  './assets/sprites/biomes/mangue_mato_1.png',
  './assets/sprites/biomes/mangue_mato_2.png',
  './assets/sprites/biomes/mangue_nenufar.png',
  './assets/sprites/biomes/mangue_raizes.png',
  './assets/sprites/biomes/mangue_tronco.png',
  './assets/sprites/biomes/mistico_ametista.png',
  './assets/sprites/biomes/mistico_arvore_1.png',
  './assets/sprites/biomes/mistico_arvore_2.png',
  './assets/sprites/biomes/mistico_cogumelos.png',
  './assets/sprites/biomes/mistico_cristal.png',
  './assets/sprites/biomes/mistico_mato_1.png',
  './assets/sprites/biomes/mistico_mato_2.png',
  './assets/sprites/biomes/mistico_tronco.png',
  './assets/sprites/camp/camp_cabin.png',
  './assets/sprites/camp/camp_clinic.png',
  './assets/sprites/camp/camp_firewood.png',
  './assets/sprites/camp/camp_lab.png',
  './assets/sprites/camp/camp_shop.png',
  './assets/sprites/camp/camp_sign.png',
  './assets/sprites/camp/chocadeira_incubadora.png',
  './assets/sprites/camp/comedouro_cocho.png',
  './assets/sprites/camp/quadro_missoes.png',
  './assets/sprites/camp/camp_tent_small.png',
  './assets/sprites/camp/poste_lanterna.png',
  './assets/sprites/camp/tenda_grande.png',
  './assets/sprites/dinos/alossauro.png',
  './assets/sprites/dinos/anquilossauro.png',
  './assets/sprites/dinos/baryonyx.png',
  './assets/sprites/dinos/braquiossauro.png',
  './assets/sprites/dinos/carnotauro.png',
  './assets/sprites/dinos/compsognato.png',
  './assets/sprites/dinos/deinocheirus_adulto.png',
  './assets/sprites/dinos/deinocheirus_adulto_walk.png',
  './assets/sprites/dinos/dilofossauro.png',
  './assets/sprites/dinos/espinossauro.png',
  './assets/sprites/dinos/estegossauro_adulto.png',
  './assets/sprites/dinos/estegossauro_filhote.png',
  './assets/sprites/dinos/estegossauro_jovem.png',
  './assets/sprites/dinos/estegossauro_walk.png',
  './assets/sprites/dinos/giganotossauro.png',
  './assets/sprites/dinos/ictiossauro.png',
  './assets/sprites/dinos/iguanodonte.png',
  './assets/sprites/dinos/paquicefalossauro.png',
  './assets/sprites/dinos/parassaurolofo.png',
  './assets/sprites/dinos/plesiossauro.png',
  './assets/sprites/dinos/pteranodon.png',
  './assets/sprites/dinos/quetzalcoatlus.png',
  './assets/sprites/dinos/therizinosaurus_adulto.png',
  './assets/sprites/dinos/therizinosaurus_adulto_walk.png',
  './assets/sprites/dinos/trex_adulto.png',
  './assets/sprites/dinos/trex_adulto_walk.png',
  './assets/sprites/dinos/trex_filhote.png',
  './assets/sprites/dinos/trex_jovem.png',
  './assets/sprites/dinos/trex_walk.png',
  './assets/sprites/dinos/triceratops_adulto.png',
  './assets/sprites/dinos/triceratops_filhote.png',
  './assets/sprites/dinos/triceratops_jovem.png',
  './assets/sprites/dinos/triceratops_walk.png',
  './assets/sprites/dinos/velociraptor.png',
  './assets/sprites/dinos_deitados/alossauro.png',
  './assets/sprites/dinos_deitados/anquilossauro.png',
  './assets/sprites/dinos_deitados/baryonyx.png',
  './assets/sprites/dinos_deitados/braquiossauro.png',
  './assets/sprites/dinos_deitados/carnotauro.png',
  './assets/sprites/dinos_deitados/compsognato.png',
  './assets/sprites/dinos_deitados/deinocheirus.png',
  './assets/sprites/dinos_deitados/dilofossauro.png',
  './assets/sprites/dinos_deitados/espinossauro.png',
  './assets/sprites/dinos_deitados/estegossauro.png',
  './assets/sprites/dinos_deitados/giganotossauro.png',
  './assets/sprites/dinos_deitados/ictiossauro.png',
  './assets/sprites/dinos_deitados/iguanodonte.png',
  './assets/sprites/dinos_deitados/paquicefalossauro.png',
  './assets/sprites/dinos_deitados/parassaurolofo.png',
  './assets/sprites/dinos_deitados/plesiossauro.png',
  './assets/sprites/dinos_deitados/pteranodon.png',
  './assets/sprites/dinos_deitados/quetzalcoatlus.png',
  './assets/sprites/dinos_deitados/therizinosaurus.png',
  './assets/sprites/dinos_deitados/trex.png',
  './assets/sprites/dinos_deitados/triceratops.png',
  './assets/sprites/dinos_deitados/velociraptor.png',
  './assets/sprites/explorer/explorer.png',
  './assets/sprites/montanhas/cordilheira_larga.png',
  './assets/sprites/montanhas/cordilheira_macico.png',
  './assets/sprites/montanhas/cordilheira_media.png',
  './assets/sprites/montanhas/pico_01.png',
  './assets/sprites/montanhas/pico_02.png',
  './assets/sprites/montanhas/pico_03.png',
  './assets/sprites/montanhas/pico_04.png',
  './assets/sprites/ninhos_ovos/ninho_deserto.png',
  './assets/sprites/ninhos_ovos/ninho_floresta.png',
  './assets/sprites/ninhos_ovos/ninho_gelo.png',
  './assets/sprites/ninhos_ovos/ninho_pantano.png',
  './assets/sprites/ninhos_ovos/ninho_vulcao.png',
  './assets/sprites/ninhos_ovos/ovo_dourado.png',
  './assets/sprites/npcs/npc_cientista.png',
  './assets/sprites/npcs/npc_comerciante.png',
  './assets/sprites/npcs/npc_medica.png',
  './assets/sprites/npcs_vilas/npc_cinza_1.png',
  './assets/sprites/npcs_vilas/npc_cinza_2.png',
  './assets/sprites/npcs_vilas/npc_cinza_3.png',
  './assets/sprites/npcs_vilas/npc_glacial_1.png',
  './assets/sprites/npcs_vilas/npc_glacial_2.png',
  './assets/sprites/npcs_vilas/npc_glacial_3.png',
  './assets/sprites/npcs_vilas/npc_oasis_1.png',
  './assets/sprites/npcs_vilas/npc_oasis_2.png',
  './assets/sprites/npcs_vilas/npc_oasis_3.png',
  './assets/sprites/objects/campfire_lit.png',
  './assets/sprites/objects/campfire_out.png',
  './assets/sprites/objects/rock_large.png',
  './assets/sprites/objects/rock_medium.png',
  './assets/sprites/plants/agave.png',
  './assets/sprites/plants/bush_berries.png',
  './assets/sprites/plants/bush_flowers.png',
  './assets/sprites/plants/clover_new.png',
  './assets/sprites/plants/fallen_log.png',
  './assets/sprites/plants/fern.png',
  './assets/sprites/plants/grass_tuft.png',
  './assets/sprites/plants/grass_tuft_2.png',
  './assets/sprites/plants/grass_tuft_3.png',
  './assets/sprites/plants/grass_tuft_4.png',
  './assets/sprites/plants/low_bush_berries.png',
  './assets/sprites/plants/low_bush_leaf.png',
  './assets/sprites/plants/low_bush_round.png',
  './assets/sprites/plants/low_bush_scrub.png',
  './assets/sprites/plants/mossy_rock.png',
  './assets/sprites/plants/mushroom_brown.png',
  './assets/sprites/plants/mushroom_red.png',
  './assets/sprites/plants/mushroom_white.png',
  './assets/sprites/plants/pebbles_moss.png',
  './assets/sprites/plants/pebbles_small.png',
  './assets/sprites/plants/reeds.png',
  './assets/sprites/plants/sprout.png',
  './assets/sprites/plants/stump.png',
  './assets/sprites/plants/tree_ancient.png',
  './assets/sprites/plants/tree_birch.png',
  './assets/sprites/plants/tree_cycad.png',
  './assets/sprites/plants/tree_dead.png',
  './assets/sprites/plants/tree_dead_acacia.png',
  './assets/sprites/plants/tree_dead_tall.png',
  './assets/sprites/plants/tree_giant.png',
  './assets/sprites/plants/tree_leaf.png',
  './assets/sprites/plants/tree_palm.png',
  './assets/sprites/plants/tree_palm_curved.png',
  './assets/sprites/plants/tree_pine.png',
  './assets/sprites/plants/tree_round.png',
  './assets/sprites/plants/trunk_vines.png',
  './assets/sprites/plants/vines_hanging.png',
  './assets/sprites/plants/wildflower_pink.png',
  './assets/sprites/plants/wildflower_purple.png',
  './assets/sprites/plants/wildflower_white.png',
  './assets/sprites/plants/wildflower_yellow.png',
  './assets/sprites/props/barril_unico.png',
  './assets/sprites/props/caixa_unica.png',
  './assets/sprites/props/par_barris.png',
  './assets/sprites/props/pilha_caixas.png',
  './assets/sprites/props/pilha_mista.png',
  './assets/sprites/ruinas_ambar/ambar_afloramento.png',
  './assets/sprites/ruinas_ambar/ambar_aglomerado.png',
  './assets/sprites/ruinas_ambar/ambar_cristal.png',
  './assets/sprites/ruinas_ambar/ambar_mosquito.png',
  './assets/sprites/ruinas_ambar/ambar_pepita.png',
  './assets/sprites/ruinas_ambar/ambar_veio_rocha.png',
  './assets/sprites/terrain/tile_dirt_path.png',
  './assets/sprites/terrain/tile_grass_0.png',
  './assets/sprites/vila_asteca/asteca_braseiro.png',
  './assets/sprites/vila_asteca/asteca_casa.png',
  './assets/sprites/vila_asteca/asteca_estatua_raptor.png',
  './assets/sprites/vila_asteca/asteca_estatua_tri.png',
  './assets/sprites/vila_asteca/asteca_fonte.png',
  './assets/sprites/vila_asteca/asteca_mercado.png',
  './assets/sprites/vila_asteca/asteca_obelisco_fogo.png',
  './assets/sprites/vila_asteca/asteca_oca.png',
  './assets/sprites/vila_asteca/asteca_piramide.png',
  './assets/sprites/vila_asteca/asteca_plantacao.png',
  './assets/sprites/vila_asteca/asteca_suprimentos.png',
  './assets/sprites/vila_asteca/asteca_templo_menor.png',
  './assets/sprites/vila_asteca/asteca_totem.png',
  './assets/sprites/vila_asteca/npc_asteca_1.png',
  './assets/sprites/vila_asteca/npc_asteca_2.png',
  './assets/sprites/vila_asteca/npc_asteca_3.png',
  './assets/sprites/vilas_biomas/cinza_barris.png',
  './assets/sprites/vilas_biomas/cinza_bigorna.png',
  './assets/sprites/vilas_biomas/cinza_braseiro.png',
  './assets/sprites/vilas_biomas/cinza_ferramentas.png',
  './assets/sprites/vilas_biomas/cinza_forja.png',
  './assets/sprites/vilas_biomas/cinza_minerio.png',
  './assets/sprites/vilas_biomas/glacial_cabana.png',
  './assets/sprites/vilas_biomas/glacial_fogueira.png',
  './assets/sprites/vilas_biomas/glacial_iglu.png',
  './assets/sprites/vilas_biomas/glacial_lenha.png',
  './assets/sprites/vilas_biomas/glacial_poste.png',
  './assets/sprites/vilas_biomas/glacial_treno.png',
  './assets/sprites/vilas_biomas/oasis_bazar.png',
  './assets/sprites/vilas_biomas/oasis_casa.png',
  './assets/sprites/vilas_biomas/oasis_jarros.png',
  './assets/sprites/vilas_biomas/oasis_placa.png',
  './assets/sprites/vilas_biomas/oasis_poco.png',
  './assets/sprites/vilas_biomas/oasis_tenda.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        PRECACHE_ASSETS.map((asset) =>
          fetch(new Request(asset, { cache: 'no-cache' }))
            .then((res) => (res && res.ok ? cache.put(asset, res) : null))
            .catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isCoreAsset = request.mode === 'navigate'
    || url.pathname === '/'
    || url.pathname.endsWith('/')
    || /\.(?:html|js|css|webmanifest)$/i.test(url.pathname);

  if (isCoreAsset) {
    // Estratégia Network First para HTML/JS/CSS/manifest: sempre busca a versão mais recente; cai para cache só offline
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => {
          if (cached) return cached;
          return request.mode === 'navigate' ? caches.match('./index.html') : Response.error();
        }))
    );
    return;
  }

  // Estratégia Cache First para sprites e ativos estáticos (vinculada ao CACHE_NAME atual)
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            cache.put(request, response.clone());
          }
          return response;
        });
      })
    )
  );
});
