/* Service Worker offline do DinoDex (compatível com GitHub Pages) */
const CACHE_NAME = 'dinodex-cache-v57';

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
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/sprites/camp/camp_barrels.png',
  './assets/sprites/camp/camp_cabin.png',
  './assets/sprites/camp/camp_clinic.png',
  './assets/sprites/camp/camp_crates.png',
  './assets/sprites/camp/camp_fence.png',
  './assets/sprites/camp/camp_firewood.png',
  './assets/sprites/camp/camp_lab.png',
  './assets/sprites/camp/camp_shop.png',
  './assets/sprites/camp/camp_sign.png',
  './assets/sprites/camp/camp_tent_small.png',
  './assets/sprites/camp/poste_lanterna.png',
  './assets/sprites/camp/tenda_grande.png',
  './assets/sprites/dinos/alossauro.png',
  './assets/sprites/dinos/anquilossauro.png',
  './assets/sprites/dinos/baryonyx.png',
  './assets/sprites/dinos/braquiossauro.png',
  './assets/sprites/dinos/carnotauro.png',
  './assets/sprites/dinos/compsognato.png',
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
  './assets/sprites/dinos/trex_adulto.png',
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
  './assets/sprites/dinos_deitados/trex.png',
  './assets/sprites/dinos_deitados/triceratops.png',
  './assets/sprites/dinos_deitados/velociraptor.png',
  './assets/sprites/explorer/explorer.png',
  './assets/sprites/npcs/npc_cientista.png',
  './assets/sprites/npcs/npc_comerciante.png',
  './assets/sprites/npcs/npc_medica.png',
  './assets/sprites/objects/amber_vein.png',
  './assets/sprites/objects/campfire_lit.png',
  './assets/sprites/objects/campfire_out.png',
  './assets/sprites/objects/dino_nest.png',
  './assets/sprites/objects/fossil_ammonite.png',
  './assets/sprites/objects/fossil_skeleton.png',
  './assets/sprites/objects/rock_large.png',
  './assets/sprites/objects/rock_medium.png',
  './assets/sprites/plants/agave.png',
  './assets/sprites/plants/bush_berries.png',
  './assets/sprites/plants/bush_flowers.png',
  './assets/sprites/plants/clover_patch.png',
  './assets/sprites/plants/fallen_leaves.png',
  './assets/sprites/plants/fallen_log.png',
  './assets/sprites/plants/fern.png',
  './assets/sprites/plants/flowers_golden.png',
  './assets/sprites/plants/grass_tuft.png',
  './assets/sprites/plants/moss_patch.png',
  './assets/sprites/plants/mossy_rock.png',
  './assets/sprites/plants/mushrooms.png',
  './assets/sprites/plants/reeds.png',
  './assets/sprites/plants/sprout.png',
  './assets/sprites/plants/stump.png',
  './assets/sprites/plants/tree_ancient.png',
  './assets/sprites/plants/tree_birch.png',
  './assets/sprites/plants/tree_cycad.png',
  './assets/sprites/plants/tree_dead.png',
  './assets/sprites/plants/tree_giant.png',
  './assets/sprites/plants/tree_leaf.png',
  './assets/sprites/plants/tree_palm.png',
  './assets/sprites/plants/tree_palm_curved.png',
  './assets/sprites/plants/tree_pine.png',
  './assets/sprites/plants/tree_round.png',
  './assets/sprites/plants/trunk_vines.png',
  './assets/sprites/plants/vines_hanging.png',
  './assets/sprites/plants/wildflowers_mixed.png',
  './assets/sprites/terrain/cliff_corner_inner.png',
  './assets/sprites/terrain/cliff_corner_outer.png',
  './assets/sprites/terrain/cliff_pit_left.png',
  './assets/sprites/terrain/cliff_pit_right.png',
  './assets/sprites/terrain/cliff_top_dirt.png',
  './assets/sprites/terrain/cliff_top_grass.png',
  './assets/sprites/terrain/cliff_wall_base_a.png',
  './assets/sprites/terrain/cliff_wall_base_b.png',
  './assets/sprites/terrain/lava_bubble_0.png',
  './assets/sprites/terrain/lava_bubble_1.png',
  './assets/sprites/terrain/lava_bubble_2.png',
  './assets/sprites/terrain/snow_patch_a.png',
  './assets/sprites/terrain/snow_patch_b.png',
  './assets/sprites/terrain/stairs_balustrade.png',
  './assets/sprites/terrain/stairs_landing.png',
  './assets/sprites/terrain/stairs_stone_a.png',
  './assets/sprites/terrain/stairs_stone_b.png',
  './assets/sprites/terrain/stairs_top_landing.png',
  './assets/sprites/terrain/swamp_mud_a.png',
  './assets/sprites/terrain/swamp_mud_b.png',
  './assets/sprites/terrain/tile_dirt_path.png',
  './assets/sprites/terrain/tile_grass.png',
  './assets/sprites/terrain/tile_lava.png',
  './assets/sprites/terrain/tile_sand.png',
  './assets/sprites/terrain/tile_snow.png',
  './assets/sprites/terrain/tile_volcanic_rock.png',
  './assets/sprites/terrain/tile_water.png',
  './assets/sprites/terrain/tile_water_shore.png',
  './assets/sprites/terrain/trans_grass_dirt_a.png',
  './assets/sprites/terrain/trans_grass_dirt_b.png',
  './assets/sprites/terrain/trans_grass_sand_a.png',
  './assets/sprites/terrain/trans_grass_sand_b.png',
  './assets/sprites/terrain/trans_sand_water_a.png',
  './assets/sprites/terrain/trans_sand_water_b.png',
  './assets/sprites/terrain/trans_snow_dirt_a.png',
  './assets/sprites/terrain/trans_snow_dirt_b.png',
  './assets/sprites/terrain/trans_volcano_lava_a.png',
  './assets/sprites/terrain/trans_volcano_lava_b.png',
  './assets/sprites/terrain/volcanic_crack_a.png',
  './assets/sprites/terrain/volcanic_crack_b.png',
  './assets/sprites/terrain/water_ripple_0.png',
  './assets/sprites/terrain/water_ripple_1.png',
  './assets/sprites/terrain/water_ripple_2.png'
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

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Estratégia Network-First com fallback offline: garante arquivos atualizados no GitHub Pages sem reter cache velho
  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
  );
});
