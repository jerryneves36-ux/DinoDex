/* ==========================================================================
   DinoDex — Constantes, Catálogo, Biomas, Clima e Pools (Módulo ES)
   ========================================================================== */

export const TILE_SIZE = 32;
export const CANVAS_W = 640;
export const CANVAS_H = 480;
export const CHROMATIC_RATE = 0.0075;      // 0,75% (0,5%–1%) para Albinos e Melânicos genuinamente raros
export const ALPHA_EXTREME_RATE = 0.016;   // 1,6% (1%–2%) para Alfas ✦ em biomas distantes/extremos (Neve e Vulcão)
export const LEGENDARY_COMBO_RATE = 0.003; // < 0,5% para combinação única Alfa + Variante Rara
export const MAX_ACTIVE_WILD_DINOS = 26;   // Limite global ativo nos 3x3 chunks (suporta bandos/manadas de 2–5)
export const FOSSIL_COST = 3;
export const CHUNK_SIZE = 16;

export const TYPES = {
  planta: { label: 'Planta', color: '#2F6E49' },
  fogo:   { label: 'Fogo',   color: '#D94E34' },
  agua:   { label: 'Água',   color: '#2C7DA0' },
  rocha:  { label: 'Rocha',  color: '#8C7A6B' }
};

export const TYPE_CHART = {
  fogo:   { planta: 1.5, agua: 0.65, rocha: 0.65 },
  planta: { agua: 1.5, rocha: 1.5, fogo: 0.65 },
  agua:   { fogo: 1.5, rocha: 1.5, planta: 0.65 },
  rocha:  { fogo: 1.5, planta: 0.65, agua: 0.65 }
};

export function getTypeMultiplier(atkType, defType) {
  return (TYPE_CHART[atkType] && TYPE_CHART[atkType][defType]) || 1;
}

export const VARIANT_META = {
  albino: {
    label: 'Albino',
    badgeClass: 'variant-albino',
    palette: {
      main: '#E6DDD0',
      light: '#F5EFE6',
      dark: '#C4B7A6',
      accent: '#CFA296',
      belly: '#EFE7DC',
      eye: '#A64552'
    }
  },
  melanico: {
    label: 'Melânico',
    badgeClass: 'variant-melanico',
    palette: {
      main: '#292D38',
      light: '#545C70',
      dark: '#14171F',
      accent: '#E29C32',
      belly: '#3D4454',
      eye: '#CFA03C'
    }
  }
};

export const ITEMS = {
  amber: {
    id: 'amber',
    name: 'Âmbar (Dino-Esfera)',
    short: 'Âmbar',
    kind: 'capture',
    power: 1.0,
    price: 40,
    desc: 'Captura dinossauros selvagens. Mais eficaz em Filhotes e alvos com HP baixo.'
  },
  amberGold: {
    id: 'amberGold',
    name: 'Âmbar Dourado',
    short: 'Âmbar Ouro',
    kind: 'capture',
    power: 1.75,
    price: 110,
    desc: 'Âmbar refinado com alta taxa de captura para Jovens, Adultos, Alfas e variantes ✦.'
  },
  potion: {
    id: 'potion',
    name: 'Poção de Cura',
    short: 'Poção',
    kind: 'heal',
    power: 30,
    price: 30,
    desc: 'Recupera até 30 de HP de um dinossauro.'
  },
  superPotion: {
    id: 'superPotion',
    name: 'Super Poção',
    short: 'Super Poção',
    kind: 'heal',
    power: 75,
    price: 70,
    desc: 'Recupera até 75 de HP de um dinossauro ferido.'
  },
  berries: {
    id: 'berries',
    name: 'Frutas e Samambaias',
    short: 'Frutas',
    kind: 'food',
    diet: 'herbivore',
    growth: 1,
    heal: 14,
    price: 0,
    desc: 'Alimento natural coletado em pradarias e florestas. Acelera o crescimento biológico (bônus para herbívoros).'
  },
  fish: {
    id: 'fish',
    name: 'Peixes e Caça Fresca',
    short: 'Peixe/Caça',
    kind: 'food',
    diet: 'carnivore',
    growth: 1,
    heal: 16,
    price: 0,
    desc: 'Alimento natural coletado perto de rios e margens. Acelera o crescimento biológico (bônus para carnívoros e aquáticos).'
  },
  mushrooms: {
    id: 'mushrooms',
    name: 'Cogumelo Silvestre',
    short: 'Cogumelo',
    kind: 'ingredient',
    price: 0,
    desc: 'Cogumelo colhido em florestas e pântanos. Pode ser grelhado na Fogueira (F) ou Cabana (0,0).'
  },
  roastedBerry: {
    id: 'roastedBerry',
    name: 'Fruta Assada',
    short: 'Fruta Assada',
    kind: 'cooked',
    energy: 45,
    price: 0,
    desc: 'Fruta assada na brasa. Restaura +45 de Energia do Explorador (atalho Q).'
  },
  grilledMushroom: {
    id: 'grilledMushroom',
    name: 'Cogumelo Grelhado',
    short: 'Cog. Grelhado',
    kind: 'cooked',
    energy: 65,
    heal: 10,
    price: 0,
    desc: 'Cogumelo grelhado aromático. Restaura +65 de Energia e +10 HP ao companheiro (atalho Q).'
  }
};

export const MOVES = {
  investida:     { id: 'investida',     name: 'Investida',         type: 'rocha',  power: 35, acc: 98, pp: 25 },
  chicote:       { id: 'chicote',       name: 'Chicote Samambaia', type: 'planta', power: 42, acc: 95, pp: 20 },
  folhaNavalha:  { id: 'folhaNavalha',  name: 'Folha Navalha',     type: 'planta', power: 58, acc: 92, pp: 15 },
  chifrada:      { id: 'chifrada',      name: 'Chifrada Selvagem', type: 'planta', power: 76, acc: 90, pp: 10 },
  tempJurassica: { id: 'tempJurassica', name: 'Tempestade Verde',  type: 'planta', power: 92, acc: 86, pp: 8 },
  arranhao:      { id: 'arranhao',      name: 'Arranhão Ágil',     type: 'fogo',   power: 38, acc: 98, pp: 25 },
  brasa:         { id: 'brasa',         name: 'Brasa Vulcânica',   type: 'fogo',   power: 46, acc: 95, pp: 20 },
  garraFogo:     { id: 'garraFogo',     name: 'Garra Flamejante',  type: 'fogo',   power: 64, acc: 92, pp: 14 },
  mergulhoIgneo: { id: 'mergulhoIgneo', name: 'Mergulho Ígneo',    type: 'fogo',   power: 80, acc: 88, pp: 10 },
  furiaMagma:    { id: 'furiaMagma',    name: 'Fúria Magmática',   type: 'fogo',   power: 96, acc: 85, pp: 8 },
  jatoAgua:      { id: 'jatoAgua',      name: 'Jato d\'Água',      type: 'agua',   power: 42, acc: 96, pp: 22 },
  mordidaMar:    { id: 'mordidaMar',    name: 'Mordida Marinha',   type: 'agua',   power: 56, acc: 94, pp: 16 },
  ondaCretacea:  { id: 'ondaCretacea',  name: 'Onda Cretácea',     type: 'agua',   power: 74, acc: 90, pp: 12 },
  turbilhao:     { id: 'turbilhao',     name: 'Turbilhão Abissal', type: 'agua',   power: 92, acc: 86, pp: 8 },
  cabecada:      { id: 'cabecada',      name: 'Cabeçada Fóssil',   type: 'rocha',  power: 44, acc: 96, pp: 20 },
  lancaPedra:    { id: 'lancaPedra',    name: 'Lança-Pedras',      type: 'rocha',  power: 58, acc: 92, pp: 15 },
  caudaFerro:    { id: 'caudaFerro',    name: 'Cauda Blindada',    type: 'rocha',  power: 75, acc: 90, pp: 10 },
  impactoSismo:  { id: 'impactoSismo',  name: 'Impacto Sísmico',   type: 'rocha',  power: 94, acc: 86, pp: 8 }
};

/* ========================================================================
   2. CATÁLOGO DAS 20 ESPÉCIES × 46 ESTÁGIOS DE CRESCIMENTO BIOLÓGICO
      (Sem níveis numéricos: Filhote → Jovem → Adulto / Alfa)
   ======================================================================== */

export const SPECIES_LIST = [
  // 1. Triceratops (Inicial de Planta)
  {
    id: 1, speciesKey: 'triceratops', speciesName: 'Triceratops',
    name: 'Triceratops Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'planta', starter: true,
    base: { hp: 46, atk: 44, def: 50, spd: 36 }, catchRate: 0.78,
    evolveTo: 2, growthThreshold: 3,
    moves: ['investida', 'chicote', 'folhaNavalha'],
    habitat: 'Pradarias e Bosques',
    desc: 'Filhote curioso com pequenos brotos de chifres e gola flexível.',
    palette: { main: '#6E8547', dark: '#45572C', light: '#99AD6B', accent: '#B87B4B', belly: '#C7CCA2' }
  },
  {
    id: 2, speciesKey: 'triceratops', speciesName: 'Triceratops',
    name: 'Triceratops Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'planta',
    base: { hp: 66, atk: 64, def: 72, spd: 48 }, catchRate: 0.48,
    evolveTo: 3, growthThreshold: 5,
    moves: ['chicote', 'folhaNavalha', 'chifrada'],
    habitat: 'Pradarias e Bosques',
    desc: 'Já possui gola firme com pontas ósseas e chifres frontais definidos.',
    palette: { main: '#637A3E', dark: '#3D4E25', light: '#8EA35F', accent: '#C4814A', belly: '#BDC496' }
  },
  {
    id: 3, speciesKey: 'triceratops', speciesName: 'Triceratops',
    name: 'Triceratops Alfa', stage: 'alfa', stageLabel: 'Alfa Adulto',
    type: 'planta',
    base: { hp: 92, atk: 88, def: 98, spd: 62 }, catchRate: 0.26,
    evolveTo: null, growthThreshold: null,
    moves: ['folhaNavalha', 'chifrada', 'tempJurassica', 'impactoSismo'],
    habitat: 'Pradarias e Bosques',
    desc: 'Líder de manada com três chifres enormes, gola blindada e marcas de batalha.',
    palette: { main: '#576E36', dark: '#32421E', light: '#819655', accent: '#CE8A48', belly: '#B2BA8C' }
  },

  // 2. Velociraptor (Inicial de Fogo)
  {
    id: 4, speciesKey: 'velociraptor', speciesName: 'Velociraptor',
    name: 'Velociraptor Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'fogo', starter: true,
    base: { hp: 40, atk: 50, def: 36, spd: 56 }, catchRate: 0.78,
    evolveTo: 5, growthThreshold: 3,
    moves: ['arranhao', 'brasa', 'garraFogo'],
    habitat: 'Pradarias e Bosques',
    desc: 'Ágil e inquieto, aquece a plumagem alaranjada antes de dar saltos curtos.',
    palette: { main: '#C49558', dark: '#6E4A26', light: '#E3BA7D', accent: '#A86434', belly: '#EAD9B6' }
  },
  {
    id: 5, speciesKey: 'velociraptor', speciesName: 'Velociraptor',
    name: 'Velociraptor Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'fogo',
    base: { hp: 58, atk: 74, def: 52, spd: 80 }, catchRate: 0.48,
    evolveTo: 6, growthThreshold: 5,
    moves: ['brasa', 'garraFogo', 'mergulhoIgneo'],
    habitat: 'Pradarias e Bosques',
    desc: 'Caçador veloz de listras dorsais escuras e garras em foice aquecidas.',
    palette: { main: '#B8874B', dark: '#63401F', light: '#D8AD6E', accent: '#9B582C', belly: '#E2CEAA' }
  },
  {
    id: 6, speciesKey: 'velociraptor', speciesName: 'Velociraptor',
    name: 'Velociraptor Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'fogo',
    base: { hp: 80, atk: 98, def: 68, spd: 106 }, catchRate: 0.26,
    evolveTo: null, growthThreshold: null,
    moves: ['garraFogo', 'mergulhoIgneo', 'furiaMagma', 'caudaFerro'],
    habitat: 'Pradarias e Bosques',
    desc: 'Predador no auge com penacho flamejante, garras longas e cicatriz no focinho.',
    palette: { main: '#AA783E', dark: '#563619', light: '#CE9F62', accent: '#8F4D24', belly: '#DBC49D' }
  },

  // 3. Plesiossauro (Inicial de Água)
  {
    id: 7, speciesKey: 'plesiossauro', speciesName: 'Plesiossauro',
    name: 'Plesiossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'agua', starter: true,
    base: { hp: 48, atk: 42, def: 46, spd: 44 }, catchRate: 0.78,
    evolveTo: 8, growthThreshold: 3,
    moves: ['investida', 'jatoAgua', 'mordidaMar'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Filhote dócil de pescoço flexível que desliza por riachos cristalinos.',
    palette: { main: '#3D84A8', dark: '#1F516E', light: '#70B2D1', accent: '#62A4C4', belly: '#D8E8EE' }
  },
  {
    id: 8, speciesKey: 'plesiossauro', speciesName: 'Plesiossauro',
    name: 'Plesiossauro Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'agua',
    base: { hp: 68, atk: 62, def: 66, spd: 64 }, catchRate: 0.48,
    evolveTo: 9, growthThreshold: 5,
    moves: ['jatoAgua', 'mordidaMar', 'ondaCretacea'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Suas quatro nadadeiras já vencem correntezas fortes com facilidade.',
    palette: { main: '#337699', dark: '#194561', light: '#63A3C2', accent: '#5897B8', belly: '#CEE2EA' }
  },
  {
    id: 9, speciesKey: 'plesiossauro', speciesName: 'Plesiossauro',
    name: 'Plesiossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'agua',
    base: { hp: 96, atk: 84, def: 88, spd: 82 }, catchRate: 0.26,
    evolveTo: null, growthThreshold: null,
    moves: ['mordidaMar', 'ondaCretacea', 'turbilhao', 'caudaFerro'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Majestoso guardião aquático com barbatanas estriadas e crista marinha.',
    palette: { main: '#2B688A', dark: '#143A52', light: '#5693B5', accent: '#75B4CE', belly: '#C4DAE4' }
  },

  // 4. Estegossauro (Rocha — 3 estágios de estagios.png; ID 47 no Jovem mantém 100% dos IDs 1..46 compatíveis com saves antigos)
  {
    id: 10, speciesKey: 'estegossauro', speciesName: 'Estegossauro',
    name: 'Estegossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'rocha',
    base: { hp: 50, atk: 42, def: 56, spd: 32 }, catchRate: 0.74,
    evolveTo: 47, growthThreshold: 3,
    moves: ['cabecada', 'lancaPedra', 'caudaFerro'],
    habitat: 'Pradarias e Bosques',
    desc: 'Pequenas placas triangulares despontam no dorso para regular o calor.',
    palette: { main: '#7C858E', dark: '#4B535C', light: '#A5AEB8', accent: '#CC7342', belly: '#C8BFB2' }
  },
  {
    id: 47, speciesKey: 'estegossauro', speciesName: 'Estegossauro',
    name: 'Estegossauro Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'rocha',
    base: { hp: 68, atk: 60, def: 76, spd: 42 }, catchRate: 0.48,
    evolveTo: 11, growthThreshold: 5,
    moves: ['cabecada', 'lancaPedra', 'caudaFerro'],
    habitat: 'Pradarias e Bosques',
    desc: 'Placas dorsais duplas já firmes e cauda espinhosa pronta para defender o bando.',
    palette: { main: '#757E87', dark: '#464E57', light: '#9FA8B2', accent: '#C96E3D', belly: '#C3B9AC' }
  },
  {
    id: 11, speciesKey: 'estegossauro', speciesName: 'Estegossauro',
    name: 'Estegossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'rocha',
    base: { hp: 88, atk: 78, def: 96, spd: 52 }, catchRate: 0.30,
    evolveTo: null, growthThreshold: null,
    moves: ['lancaPedra', 'caudaFerro', 'impactoSismo'],
    habitat: 'Pradarias e Bosques',
    desc: 'Placas dorsais imponentes e quatro espinhos afiados na ponta da cauda.',
    palette: { main: '#6E7780', dark: '#414952', light: '#98A2AC', accent: '#C66939', belly: '#BEB4A6' }
  },

  // 5. Anquilossauro (Rocha)
  {
    id: 12, speciesKey: 'anquilossauro', speciesName: 'Anquilossauro',
    name: 'Anquilossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'rocha',
    base: { hp: 52, atk: 44, def: 62, spd: 28 }, catchRate: 0.70,
    evolveTo: 13, growthThreshold: 4,
    moves: ['cabecada', 'lancaPedra', 'caudaFerro'],
    habitat: 'Cânions de Âmbar',
    desc: 'Carapaça ainda arredondada, mas já consegue rebater pequenas pedras.',
    palette: { main: '#827668', dark: '#4C4339', light: '#AFA393', accent: '#C2B193', belly: '#C6BBA8' }
  },
  {
    id: 13, speciesKey: 'anquilossauro', speciesName: 'Anquilossauro',
    name: 'Anquilossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'rocha',
    base: { hp: 94, atk: 84, def: 112, spd: 44 }, catchRate: 0.28,
    evolveTo: null, growthThreshold: null,
    moves: ['lancaPedra', 'caudaFerro', 'impactoSismo'],
    habitat: 'Cânions de Âmbar',
    desc: 'Fortaleza viva com armadura espinhosa completa e clava caudal destruidora.',
    palette: { main: '#726659', dark: '#3F372F', light: '#9E9282', accent: '#B8A688', belly: '#B8AC99' }
  },

  // 6. Pteranodon (Fogo)
  {
    id: 14, speciesKey: 'pteranodon', speciesName: 'Pteranodon',
    name: 'Pteranodon Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'fogo',
    base: { hp: 42, atk: 46, def: 36, spd: 58 }, catchRate: 0.74,
    evolveTo: 15, growthThreshold: 4,
    moves: ['arranhao', 'brasa', 'garraFogo'],
    habitat: 'Cânions de Âmbar',
    desc: 'Plana baixo entre as samambaias treinando mergulhos rápidos.',
    palette: { main: '#B86E42', dark: '#703D1F', light: '#DD9868', accent: '#DCA860', belly: '#DFC5A0' }
  },
  {
    id: 15, speciesKey: 'pteranodon', speciesName: 'Pteranodon',
    name: 'Pteranodon Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'fogo',
    base: { hp: 78, atk: 86, def: 64, spd: 104 }, catchRate: 0.30,
    evolveTo: null, growthThreshold: null,
    moves: ['garraFogo', 'mergulhoIgneo', 'furiaMagma'],
    habitat: 'Cânions de Âmbar',
    desc: 'Domina correntes térmicas com enorme envergadura e crista afiada.',
    palette: { main: '#A85E36', dark: '#633219', light: '#CF8658', accent: '#D89E54', belly: '#D6B892' }
  },

  // 7. Braquiossauro (Planta)
  {
    id: 16, speciesKey: 'braquiossauro', speciesName: 'Braquiossauro',
    name: 'Braquiossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'planta',
    base: { hp: 58, atk: 40, def: 50, spd: 30 }, catchRate: 0.66,
    evolveTo: 17, growthThreshold: 4,
    moves: ['investida', 'chicote', 'folhaNavalha'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Filhote gentil que se alimenta dos brotos mais altos do vale.',
    palette: { main: '#A39980', dark: '#675F4C', light: '#CBC2A8', accent: '#BEB498', belly: '#DCD6C2' }
  },
  {
    id: 17, speciesKey: 'braquiossauro', speciesName: 'Braquiossauro',
    name: 'Braquiossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'planta',
    base: { hp: 114, atk: 80, def: 94, spd: 48 }, catchRate: 0.25,
    evolveTo: null, growthThreshold: null,
    moves: ['folhaNavalha', 'chifrada', 'tempJurassica', 'impactoSismo'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Colosso pacífico cujo pescoço se eleva acima das copas das árvores.',
    palette: { main: '#968D74', dark: '#5A5342', light: '#BFB69C', accent: '#B4AA8E', belly: '#D4CEB8' }
  },

  // 8. Espinossauro (Água — 3 estágios / também revivível na Bancada de Fósseis)
  {
    id: 18, speciesKey: 'espinossauro', speciesName: 'Espinossauro',
    name: 'Espinossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'agua', fossil: true,
    base: { hp: 48, atk: 52, def: 42, spd: 46 }, catchRate: 0.65,
    evolveTo: 19, growthThreshold: 3,
    moves: ['jatoAgua', 'mordidaMar', 'ondaCretacea'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Pequena vela dorsal colorida que corta a superfície dos rios.',
    palette: { main: '#427A85', dark: '#244A54', light: '#70A6B0', accent: '#C66A3A', belly: '#C8D8D6' }
  },
  {
    id: 19, speciesKey: 'espinossauro', speciesName: 'Espinossauro',
    name: 'Espinossauro Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'agua',
    base: { hp: 70, atk: 76, def: 60, spd: 68 }, catchRate: 0.42,
    evolveTo: 20, growthThreshold: 5,
    moves: ['mordidaMar', 'ondaCretacea', 'turbilhao'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Focinho alongado e vela serrilhada temidos por predadores fluviais.',
    palette: { main: '#396E79', dark: '#1E414A', light: '#649BA6', accent: '#C46334', belly: '#C0D2D0' }
  },
  {
    id: 20, speciesKey: 'espinossauro', speciesName: 'Espinossauro',
    name: 'Espinossauro Alfa', stage: 'alfa', stageLabel: 'Alfa Adulto',
    type: 'agua',
    base: { hp: 98, atk: 106, def: 82, spd: 88 }, catchRate: 0.22,
    evolveTo: null, growthThreshold: null,
    moves: ['ondaCretacea', 'turbilhao', 'caudaFerro', 'impactoSismo'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Soberano anfíbio com vela colossal em degradê solar e mandíbula esmagadora.',
    palette: { main: '#31626D', dark: '#193842', light: '#588E99', accent: '#BF5C2E', belly: '#B6C9C8' }
  },

  // 9. T-Rex (Fogo — 3 estágios / também revivível na Bancada de Fósseis)
  {
    id: 21, speciesKey: 'trex', speciesName: 'T-Rex',
    name: 'T-Rex Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'fogo', fossil: true,
    base: { hp: 50, atk: 56, def: 44, spd: 44 }, catchRate: 0.62,
    evolveTo: 22, growthThreshold: 3,
    moves: ['arranhao', 'brasa', 'garraFogo'],
    habitat: 'Terras Vulcânicas',
    desc: 'Cabeça grande e rugido estridente, sempre pronto para desafiar rivais.',
    palette: { main: '#B04A3A', dark: '#6B281E', light: '#D47664', accent: '#9E3D2E', belly: '#DCBCA0' }
  },
  {
    id: 22, speciesKey: 'trex', speciesName: 'T-Rex',
    name: 'T-Rex Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'fogo',
    base: { hp: 74, atk: 84, def: 64, spd: 66 }, catchRate: 0.40,
    evolveTo: 23, growthThreshold: 5,
    moves: ['garraFogo', 'mergulhoIgneo', 'caudaFerro'],
    habitat: 'Terras Vulcânicas',
    desc: 'Ágil, musculoso e marcado por listras de caça ao longo do dorso.',
    palette: { main: '#A34032', dark: '#5F2118', light: '#C86856', accent: '#8E3326', belly: '#D4B294' }
  },
  {
    id: 23, speciesKey: 'trex', speciesName: 'T-Rex',
    name: 'T-Rex Alfa', stage: 'alfa', stageLabel: 'Alfa Adulto',
    type: 'fogo',
    base: { hp: 104, atk: 114, def: 86, spd: 86 }, catchRate: 0.20,
    evolveTo: null, growthThreshold: null,
    moves: ['mergulhoIgneo', 'furiaMagma', 'impactoSismo', 'garraFogo'],
    habitat: 'Terras Vulcânicas',
    desc: 'Rei supremo das terras vulcânicas com cabeça massiva, dentes expostos e cicatriz antiga.',
    palette: { main: '#96372A', dark: '#541B14', light: '#BD5D4C', accent: '#C66A40', belly: '#CCA88A' }
  },

  // 10. Compsognato (Planta)
  {
    id: 24, speciesKey: 'compsognato', speciesName: 'Compsognato',
    name: 'Compsognato Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'planta',
    base: { hp: 38, atk: 42, def: 34, spd: 60 }, catchRate: 0.85,
    evolveTo: 25, growthThreshold: 3,
    moves: ['investida', 'chicote', 'folhaNavalha'],
    habitat: 'Pradarias e Bosques',
    desc: 'Pequenino e veloz, se camufla entre as samambaias das pradarias.',
    palette: { main: '#82A864', dark: '#4B6B36', light: '#AFCE8E', accent: '#A8B872', belly: '#DCE4C0' }
  },
  {
    id: 25, speciesKey: 'compsognato', speciesName: 'Compsognato',
    name: 'Compsognato Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'planta',
    base: { hp: 68, atk: 76, def: 58, spd: 102 }, catchRate: 0.36,
    evolveTo: null, growthThreshold: null,
    moves: ['folhaNavalha', 'chifrada', 'tempJurassica'],
    habitat: 'Pradarias e Bosques',
    desc: 'Líder de bando com crista folhosa vibrante e ataques relâmpago.',
    palette: { main: '#729A54', dark: '#405E2C', light: '#9EC27D', accent: '#B89A58', belly: '#D4DEB2' }
  },

  // 11. Paquicefalossauro (Rocha)
  {
    id: 26, speciesKey: 'paquicefalossauro', speciesName: 'Paquicefalossauro',
    name: 'Paquicefalossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'rocha',
    base: { hp: 46, atk: 50, def: 48, spd: 46 }, catchRate: 0.72,
    evolveTo: 27, growthThreshold: 4,
    moves: ['cabecada', 'lancaPedra', 'caudaFerro'],
    habitat: 'Cânions de Âmbar',
    desc: 'Treina cabeçadas contra troncos para endurecer o topo do crânio.',
    palette: { main: '#C29A5D', dark: '#73532C', light: '#E0BE84', accent: '#DCC89C', belly: '#EADBC0' }
  },
  {
    id: 27, speciesKey: 'paquicefalossauro', speciesName: 'Paquicefalossauro',
    name: 'Paquicefalossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'rocha',
    base: { hp: 82, atk: 94, def: 86, spd: 76 }, catchRate: 0.30,
    evolveTo: null, growthThreshold: null,
    moves: ['lancaPedra', 'caudaFerro', 'impactoSismo'],
    habitat: 'Cânions de Âmbar',
    desc: 'Cúpula craniana maciça rodeada por coroa de pontas capaz de partir basalto.',
    palette: { main: '#B68C4F', dark: '#674924', light: '#D6B174', accent: '#D8C294', belly: '#E2D0B2' }
  },

  // 12. Ictiossauro (Água)
  {
    id: 28, speciesKey: 'ictiossauro', speciesName: 'Ictiossauro',
    name: 'Ictiossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'agua',
    base: { hp: 44, atk: 44, def: 40, spd: 58 }, catchRate: 0.80,
    evolveTo: 29, growthThreshold: 4,
    moves: ['jatoAgua', 'mordidaMar', 'ondaCretacea'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Nadador hidrodinâmico de olhos grandes que salta sobre as águas.',
    palette: { main: '#4A758E', dark: '#274659', light: '#7CA3B8', accent: '#9ABED0', belly: '#D8E8EE' }
  },
  {
    id: 29, speciesKey: 'ictiossauro', speciesName: 'Ictiossauro',
    name: 'Ictiossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'agua',
    base: { hp: 78, atk: 82, def: 70, spd: 104 }, catchRate: 0.32,
    evolveTo: null, growthThreshold: null,
    moves: ['mordidaMar', 'ondaCretacea', 'turbilhao'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Cortador de ondas com barbatana dorsal alta e velocidade impressionante.',
    palette: { main: '#3E6882', dark: '#1F3B4D', light: '#6D95AC', accent: '#8CB2C6', belly: '#CFE2EA' }
  },

  // 13. Quetzalcoatlus Ancestral (Fogo — Também revivível na Bancada de Fósseis!)
  {
    id: 30, speciesKey: 'quetzalcoatlus', speciesName: 'Quetzalcoatlus',
    name: 'Quetzalcoatlus Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'fogo', fossil: true,
    base: { hp: 54, atk: 58, def: 46, spd: 64 }, catchRate: 0.45,
    evolveTo: 31, growthThreshold: 4,
    moves: ['brasa', 'garraFogo', 'mergulhoIgneo'],
    habitat: 'Cânions de Âmbar',
    desc: 'Lendário réptil alado revivido de âmbar ancestral; exibe crista real dourada.',
    palette: { main: '#BA986C', dark: '#725637', light: '#DCC096', accent: '#B8623E', belly: '#EADCC2' }
  },
  {
    id: 31, speciesKey: 'quetzalcoatlus', speciesName: 'Quetzalcoatlus',
    name: 'Quetzalcoatlus Alfa', stage: 'alfa', stageLabel: 'Alfa Adulto',
    type: 'fogo',
    base: { hp: 96, atk: 108, def: 82, spd: 116 }, catchRate: 0.20,
    evolveTo: null, growthThreshold: null,
    moves: ['garraFogo', 'mergulhoIgneo', 'furiaMagma', 'impactoSismo'],
    habitat: 'Cânions de Âmbar',
    desc: 'Soberano absoluto dos céus com envergadura colossal e brilho solar.',
    palette: { main: '#AE8B5E', dark: '#654B2E', light: '#D2B386', accent: '#C25E36', belly: '#E2D2B4' }
  },

  // 14. Parassaurolofo (Planta — Pradarias e Bosques)
  {
    id: 32, speciesKey: 'parassaurolofo', speciesName: 'Parassaurolofo',
    name: 'Parassaurolofo Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'planta',
    base: { hp: 48, atk: 42, def: 44, spd: 52 }, catchRate: 0.82,
    evolveTo: 33, growthThreshold: 4,
    moves: ['investida', 'chicote', 'folhaNavalha'],
    habitat: 'Pradarias e Bosques',
    desc: 'Herbívoro ágil cuja crista tubular começa a ecoar chamados suaves na pradaria.',
    palette: { main: '#B6773E', dark: '#6E421E', light: '#D8A068', accent: '#9B5828', belly: '#E4CCA6' }
  },
  {
    id: 33, speciesKey: 'parassaurolofo', speciesName: 'Parassaurolofo',
    name: 'Parassaurolofo Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'planta',
    base: { hp: 86, atk: 76, def: 78, spd: 88 }, catchRate: 0.34,
    evolveTo: null, growthThreshold: null,
    moves: ['chicote', 'folhaNavalha', 'chifrada', 'tempJurassica'],
    habitat: 'Pradarias e Bosques',
    desc: 'Líder de manada com crista tubular longa voltada para trás capaz de alertar toda a pradaria.',
    palette: { main: '#A86B34', dark: '#623918', light: '#CE945C', accent: '#8F4D22', belly: '#DCBE96' }
  },

  // 15. Baryonyx (Água — Rios, Lagos e Pântanos)
  {
    id: 34, speciesKey: 'baryonyx', speciesName: 'Baryonyx',
    name: 'Baryonyx Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'agua',
    base: { hp: 48, atk: 54, def: 42, spd: 54 }, catchRate: 0.72,
    evolveTo: 35, growthThreshold: 4,
    moves: ['jatoAgua', 'mordidaMar', 'ondaCretacea'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Pescador semiaquático de focinho estreito e garras curvas que patrulha vaus rasos.',
    palette: { main: '#4E6B73', dark: '#293E45', light: '#7A99A0', accent: '#62838A', belly: '#C8D6D0' }
  },
  {
    id: 35, speciesKey: 'baryonyx', speciesName: 'Baryonyx',
    name: 'Baryonyx Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'agua',
    base: { hp: 86, atk: 96, def: 74, spd: 88 }, catchRate: 0.30,
    evolveTo: null, growthThreshold: null,
    moves: ['mordidaMar', 'ondaCretacea', 'turbilhao', 'caudaFerro'],
    habitat: 'Rios, Lagos e Pântanos',
    desc: 'Caçador incansável de margens e rios rasos armado com garras pesadas em gancho.',
    palette: { main: '#425E66', dark: '#21333A', light: '#6E8D94', accent: '#56757D', belly: '#BECEC8' }
  },

  // 16. Dilofossauro (Planta — Floresta Densa)
  {
    id: 36, speciesKey: 'dilofossauro', speciesName: 'Dilofossauro',
    name: 'Dilofossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'planta',
    base: { hp: 42, atk: 52, def: 38, spd: 60 }, catchRate: 0.76,
    evolveTo: 37, growthThreshold: 4,
    moves: ['arranhao', 'chicote', 'folhaNavalha'],
    habitat: 'Floresta Densa',
    desc: 'Predador esguio da mata fechada com cristas duplas vibrantes que abrem em alerta.',
    palette: { main: '#5D8847', dark: '#335225', light: '#8BB36E', accent: '#C65736', belly: '#D6DBA6' }
  },
  {
    id: 37, speciesKey: 'dilofossauro', speciesName: 'Dilofossauro',
    name: 'Dilofossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'planta',
    base: { hp: 76, atk: 92, def: 68, spd: 98 }, catchRate: 0.34,
    evolveTo: null, growthThreshold: null,
    moves: ['folhaNavalha', 'chifrada', 'garraFogo', 'tempJurassica'],
    habitat: 'Floresta Densa',
    desc: 'Emboscador veloz sob as samambaias gigantes, famoso pelas cristas duplas escarlates.',
    palette: { main: '#517A3D', dark: '#2A471E', light: '#7EA662', accent: '#C44D2E', belly: '#CCD29A' }
  },

  // 17. Iguanodonte (Planta — Floresta Densa)
  {
    id: 38, speciesKey: 'iguanodonte', speciesName: 'Iguanodonte',
    name: 'Iguanodonte Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'planta',
    base: { hp: 52, atk: 46, def: 50, spd: 44 }, catchRate: 0.78,
    evolveTo: 39, growthThreshold: 4,
    moves: ['investida', 'chicote', 'cabecada'],
    habitat: 'Floresta Densa',
    desc: 'Herbívoro robusto que já exibe pequenos esporões nos polegares para defesa.',
    palette: { main: '#7B8E4C', dark: '#49582A', light: '#A5B872', accent: '#9E945F', belly: '#D8D8B2' }
  },
  {
    id: 39, speciesKey: 'iguanodonte', speciesName: 'Iguanodonte',
    name: 'Iguanodonte Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'planta',
    base: { hp: 94, atk: 84, def: 88, spd: 72 }, catchRate: 0.32,
    evolveTo: null, growthThreshold: null,
    moves: ['folhaNavalha', 'chifrada', 'caudaFerro', 'impactoSismo'],
    habitat: 'Floresta Densa',
    desc: 'Sentinela pesado das florestas densas capaz de repelir carnívoros com seus esporões.',
    palette: { main: '#6E8142', dark: '#3F4E23', light: '#98AC66', accent: '#8F8756', belly: '#CFCFA6' }
  },

  // 18. Alossauro (Rocha — Floresta Densa)
  {
    id: 40, speciesKey: 'alossauro', speciesName: 'Alossauro',
    name: 'Alossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'rocha',
    base: { hp: 46, atk: 56, def: 42, spd: 56 }, catchRate: 0.68,
    evolveTo: 41, growthThreshold: 3,
    moves: ['cabecada', 'arranhao', 'lancaPedra'],
    habitat: 'Floresta Densa',
    desc: 'Caçador ágil de cristas oculares marcadas que persegue presas entre as árvores.',
    palette: { main: '#57626B', dark: '#303840', light: '#818D96', accent: '#CC8440', belly: '#C79B68' }
  },
  {
    id: 41, speciesKey: 'alossauro', speciesName: 'Alossauro',
    name: 'Alossauro Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'rocha',
    base: { hp: 72, atk: 84, def: 64, spd: 78 }, catchRate: 0.42,
    evolveTo: 42, growthThreshold: 5,
    moves: ['lancaPedra', 'garraFogo', 'caudaFerro'],
    habitat: 'Floresta Densa',
    desc: 'Predador territorial que patrulha trilhas sombreadas na floresta jurássica.',
    palette: { main: '#4C5760', dark: '#293138', light: '#76828C', accent: '#C87C38', belly: '#BE915E' }
  },
  {
    id: 42, speciesKey: 'alossauro', speciesName: 'Alossauro',
    name: 'Alossauro Alfa', stage: 'alfa', stageLabel: 'Alfa Adulto',
    type: 'rocha',
    base: { hp: 98, atk: 112, def: 84, spd: 96 }, catchRate: 0.22,
    evolveTo: null, growthThreshold: null,
    moves: ['caudaFerro', 'impactoSismo', 'mergulhoIgneo', 'furiaMagma'],
    habitat: 'Floresta Densa',
    desc: 'Predador dominante da Floresta Densa, temido pela velocidade e mordida precisa.',
    palette: { main: '#424C55', dark: '#222930', light: '#6A7680', accent: '#C97832', belly: '#B58755' }
  },

  // 19. Carnotauro (Fogo — Terras Vulcânicas)
  {
    id: 43, speciesKey: 'carnotauro', speciesName: 'Carnotauro',
    name: 'Carnotauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'fogo',
    base: { hp: 48, atk: 58, def: 44, spd: 62 }, catchRate: 0.62,
    evolveTo: 44, growthThreshold: 4,
    moves: ['brasa', 'investida', 'garraFogo'],
    habitat: 'Terras Vulcânicas',
    desc: 'Velocista das terras quentes com pequenos chifres frontais nascendo acima dos olhos.',
    palette: { main: '#A83F3A', dark: '#63201E', light: '#CC6860', accent: '#D8B274', belly: '#D8B4A0' }
  },
  {
    id: 44, speciesKey: 'carnotauro', speciesName: 'Carnotauro',
    name: 'Carnotauro Alfa', stage: 'alfa', stageLabel: 'Alfa Adulto',
    type: 'fogo',
    base: { hp: 92, atk: 110, def: 78, spd: 108 }, catchRate: 0.22,
    evolveTo: null, growthThreshold: null,
    moves: ['garraFogo', 'mergulhoIgneo', 'furiaMagma', 'impactoSismo'],
    habitat: 'Terras Vulcânicas',
    desc: 'Touro carnívoro de chifres curtos e robustos que dispara como uma flecha sobre o basalto.',
    palette: { main: '#9A3430', dark: '#561A18', light: '#C05B54', accent: '#D6AA68', belly: '#CEA792' }
  },

  // 20. Giganotossauro (Fogo — Terras Vulcânicas)
  {
    id: 45, speciesKey: 'giganotossauro', speciesName: 'Giganotossauro',
    name: 'Giganotossauro Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'fogo',
    base: { hp: 78, atk: 90, def: 70, spd: 74 }, catchRate: 0.34,
    evolveTo: 46, growthThreshold: 5,
    moves: ['garraFogo', 'lancaPedra', 'mergulhoIgneo'],
    habitat: 'Terras Vulcânicas',
    desc: 'Colosso carnívoro de escamas vulcânicas que rivaliza com o próprio T-Rex.',
    palette: { main: '#6D6654', dark: '#3E3A2E', light: '#978F7B', accent: '#565040', belly: '#C4BDA6' }
  },
  {
    id: 46, speciesKey: 'giganotossauro', speciesName: 'Giganotossauro',
    name: 'Giganotossauro Alfa', stage: 'alfa', stageLabel: 'Alfa Adulto',
    type: 'fogo',
    base: { hp: 114, atk: 124, def: 92, spd: 86 }, catchRate: 0.16,
    evolveTo: null, growthThreshold: null,
    moves: ['mergulhoIgneo', 'furiaMagma', 'impactoSismo', 'caudaFerro'],
    habitat: 'Terras Vulcânicas',
    desc: 'Titã supremo das Terras Vulcânicas cuja mandíbula colossal estremece o solo.',
    palette: { main: '#5F5949', dark: '#343026', light: '#89826E', accent: '#494336', belly: '#BAB29B' }
  },
  // 21. Therizinosaurus (Planta — herbívoro territorial de 3 estágios)
  {
    id: 48, speciesKey: 'therizinosaurus', speciesName: 'Therizinosaurus',
    name: 'Therizinosaurus Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'planta',
    base: { hp: 50, atk: 58, def: 44, spd: 46 }, catchRate: 0.50,
    evolveTo: 49, growthThreshold: 3,
    moves: ['investida', 'chicote', 'arranhao'],
    habitat: 'Manguezal e Floresta Densa',
    desc: 'Filhote plumado de garras compridas que vigia as raízes úmidas do Manguezal.',
    palette: { main: '#5E5B3F', dark: '#353422', light: '#8D8960', accent: '#766A4A', belly: '#C6BA98' }
  },
  {
    id: 49, speciesKey: 'therizinosaurus', speciesName: 'Therizinosaurus',
    name: 'Therizinosaurus Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'planta',
    base: { hp: 72, atk: 84, def: 62, spd: 58 }, catchRate: 0.34,
    evolveTo: 50, growthThreshold: 5,
    moves: ['chicote', 'folhaNavalha', 'arranhao', 'cabecada'],
    habitat: 'Manguezal e Floresta Densa',
    desc: 'Herbívoro ágil cuja plumagem camufla seu corpo entre os troncos alagados.',
    palette: { main: '#58553B', dark: '#313020', light: '#86825A', accent: '#6F6445', belly: '#C0B492' }
  },
  {
    id: 50, speciesKey: 'therizinosaurus', speciesName: 'Therizinosaurus',
    name: 'Therizinosaurus Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'planta',
    base: { hp: 98, atk: 112, def: 82, spd: 68 }, catchRate: 0.22,
    evolveTo: null, growthThreshold: null,
    moves: ['folhaNavalha', 'chifrada', 'tempJurassica', 'caudaFerro'],
    habitat: 'Manguezal e Floresta Densa',
    desc: 'Gigante herbívoro territorial armado com garras enormes; pacífico à distância, mas feroz se invadido.',
    palette: { main: '#504D36', dark: '#2C2B1D', light: '#7C7853', accent: '#675C3F', belly: '#B8AC8A' }
  },
  // 22. Deinocheirus (Água — onívoro gigante semi-aquático de 3 estágios)
  {
    id: 51, speciesKey: 'deinocheirus', speciesName: 'Deinocheirus',
    name: 'Deinocheirus Filhote', stage: 'filhote', stageLabel: 'Filhote',
    type: 'agua',
    base: { hp: 56, atk: 48, def: 52, spd: 42 }, catchRate: 0.50,
    evolveTo: 52, growthThreshold: 3,
    moves: ['investida', 'jatoAgua', 'chicote'],
    habitat: 'Manguezal e Margens Úmidas',
    desc: 'Filhote dócil de bico largo que busca brotos e peixinhos nas poças do Manguezal.',
    palette: { main: '#6D634C', dark: '#3F382B', light: '#998D70', accent: '#5A5842', belly: '#BCAE8E' }
  },
  {
    id: 52, speciesKey: 'deinocheirus', speciesName: 'Deinocheirus',
    name: 'Deinocheirus Jovem', stage: 'jovem', stageLabel: 'Jovem',
    type: 'agua',
    base: { hp: 82, atk: 70, def: 74, spd: 52 }, catchRate: 0.34,
    evolveTo: 53, growthThreshold: 5,
    moves: ['jatoAgua', 'mordidaMar', 'folhaNavalha', 'cabecada'],
    habitat: 'Manguezal e Margens Úmidas',
    desc: 'Jovem de vela dorsal baixa que atravessa águas rasas com passadas tranquilas.',
    palette: { main: '#665C47', dark: '#3A3427', light: '#918569', accent: '#54523D', belly: '#B6A888' }
  },
  {
    id: 53, speciesKey: 'deinocheirus', speciesName: 'Deinocheirus',
    name: 'Deinocheirus Adulto', stage: 'adulto', stageLabel: 'Adulto',
    type: 'agua',
    base: { hp: 114, atk: 96, def: 98, spd: 60 }, catchRate: 0.22,
    evolveTo: null, growthThreshold: null,
    moves: ['ondaCretacea', 'turbilhao', 'caudaFerro', 'impactoSismo'],
    habitat: 'Manguezal e Margens Úmidas',
    desc: 'Colosso semi-aquático de corcova imponente e braços compridos; pacífico nas margens alagadas.',
    palette: { main: '#5E5541', dark: '#352F23', light: '#897D62', accent: '#4D4B38', belly: '#AEA081' }
  }
];

export const SPECIES_MAP = Object.fromEntries(SPECIES_LIST.map((s) => [s.id, s]));
export const TOTAL_SPECIES_COUNT = new Set(SPECIES_LIST.map((s) => s.speciesKey)).size; // 22 espécies

// Classificação ecológica oficial (sem tipos elementais) e tabela fixa de crescimento biológico por porte (em segundos, sem aleatoriedade)
export const GROWTH_SECONDS_BY_SIZE = {
  filhote: { pequeno: 300, medio: 345, grande: 390, gigante: 420 },
  jovem:   { pequeno: 540, medio: 580, grande: 620, gigante: 660 }
};

export const SIZE_TIER_LABELS = {
  pequeno: 'Pequeno',
  medio:   'Médio',
  grande:  'Grande',
  gigante: 'Gigante'
};

export const DIET_LABELS = {
  herbivoro: '🌿 Herbívoro',
  carnivoro: '🥩 Carnívoro',
  onivoro:   '🍎 Onívoro'
};

export const LOCOMOTION_LABELS = {
  terrestre: '🐾 Terrestre',
  aquatico:  '🌊 Aquático',
  voador:    '🪶 Voador'
};

export const SPECIES_ECO = {
  compsognato:       { sizeTier: 'pequeno', diet: 'carnivoro', locomotion: 'terrestre', biomeHint: 'Floresta Densa e Pradarias' },
  velociraptor:      { sizeTier: 'pequeno', diet: 'carnivoro', locomotion: 'terrestre', biomeHint: 'Pradarias, Floresta e Cânions' },
  dilofossauro:      { sizeTier: 'pequeno', diet: 'carnivoro', locomotion: 'terrestre', biomeHint: 'Floresta Densa e Pântanos' },
  anquilossauro:     { sizeTier: 'medio',   diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Cânions de Âmbar e Pradarias' },
  paquicefalossauro: { sizeTier: 'medio',   diet: 'onivoro',   locomotion: 'terrestre', biomeHint: 'Cânions de Âmbar e Tundra' },
  pteranodon:        { sizeTier: 'medio',   diet: 'carnivoro', locomotion: 'voador',    biomeHint: 'Cânions de Âmbar e Rios' },
  ictiossauro:       { sizeTier: 'medio',   diet: 'carnivoro', locomotion: 'aquatico',  biomeHint: 'Rios, Lagos e Tundra' },
  triceratops:       { sizeTier: 'grande',  diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Pradarias e Floresta Densa' },
  estegossauro:      { sizeTier: 'grande',  diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Pradarias e Bosques' },
  parassaurolofo:    { sizeTier: 'grande',  diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Pradarias e Margens de Rios' },
  iguanodonte:       { sizeTier: 'grande',  diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Pradarias e Floresta Densa' },
  baryonyx:          { sizeTier: 'grande',  diet: 'carnivoro', locomotion: 'aquatico',  biomeHint: 'Rios, Lagos e Pântanos' },
  alossauro:         { sizeTier: 'grande',  diet: 'carnivoro', locomotion: 'terrestre', biomeHint: 'Cânions e Terras Vulcânicas' },
  carnotauro:        { sizeTier: 'grande',  diet: 'carnivoro', locomotion: 'terrestre', biomeHint: 'Cânions de Âmbar e Vulcão' },
  plesiossauro:      { sizeTier: 'grande',  diet: 'carnivoro', locomotion: 'aquatico',  biomeHint: 'Rios, Lagos e Pântanos' },
  braquiossauro:     { sizeTier: 'gigante', diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Rios, Lagos e Pradarias' },
  espinossauro:      { sizeTier: 'gigante', diet: 'carnivoro', locomotion: 'aquatico',  biomeHint: 'Rios, Lagos e Pântanos' },
  trex:              { sizeTier: 'gigante', diet: 'carnivoro', locomotion: 'terrestre', biomeHint: 'Terras Vulcânicas e Cânions' },
  giganotossauro:    { sizeTier: 'gigante', diet: 'carnivoro', locomotion: 'terrestre', biomeHint: 'Terras Vulcânicas' },
  quetzalcoatlus:    { sizeTier: 'gigante', diet: 'carnivoro', locomotion: 'voador',    biomeHint: 'Cânions e Tundra Nevada' },
  therizinosaurus:   { sizeTier: 'grande',  diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Manguezal e Floresta Densa' },
  deinocheirus:      { sizeTier: 'gigante', diet: 'onivoro',   locomotion: 'aquatico',  biomeHint: 'Manguezal e Margens Úmidas' }
};

export function getSpeciesEco(speciesKeyOrId) {
  const key = typeof speciesKeyOrId === 'number'
    ? (SPECIES_MAP[speciesKeyOrId] && SPECIES_MAP[speciesKeyOrId].speciesKey)
    : speciesKeyOrId;
  return SPECIES_ECO[key] || { sizeTier: 'medio', diet: 'herbivoro', locomotion: 'terrestre', biomeHint: 'Mundo Aberto' };
}

export function getGrowthDurationSeconds(speciesId) {
  const sp = SPECIES_MAP[speciesId];
  if (!sp || !sp.evolveTo) return 0;
  const eco = getSpeciesEco(sp.speciesKey);
  const table = sp.stage === 'jovem' ? GROWTH_SECONDS_BY_SIZE.jovem : GROWTH_SECONDS_BY_SIZE.filhote;
  return table[eco.sizeTier] || 345;
}

export function formatDurationShort(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 ? `${m}m` : `${m}m${String(r).padStart(2, '0')}s`;
}
export const STARTER_IDS = [1, 4, 7];
export const LAB_RECIPES = [
  { speciesId: 30, tag: 'Fóssil Alado', note: 'Pterossauro ancestral que cresce até Quetzalcoatlus [Alfa Adulto].' },
  { speciesId: 18, tag: 'Raro dos Rios', note: 'Predador semiaquático de 3 estágios: Filhote → Jovem → Alfa Adulto.' },
  { speciesId: 21, tag: 'Predador Ápice', note: 'Rei pré-histórico de 3 estágios: Filhote → Jovem → Alfa Adulto.' }
];

export const BIOME_DEFS = {
  camp:     { id: 'camp',     name: 'Acampamento Base',        theme: 'camp',     battleTheme: 'valley'   },
  meadow:   { id: 'meadow',   name: 'Campos Abertos',          theme: 'valley',   battleTheme: 'valley'   },
  forest:   { id: 'forest',   name: 'Floresta Densa',          theme: 'forest',   battleTheme: 'forest'   },
  swamp:    { id: 'swamp',    name: 'Rios, Lagos e Pântanos',  theme: 'swamp',    battleTheme: 'swamp'    },
  mangue:   { id: 'mangue',   name: 'Manguezal / Floresta Alagada', theme: 'mangue', battleTheme: 'swamp' },
  canyon:   { id: 'canyon',   name: 'Cânions de Âmbar',        theme: 'canyon',   battleTheme: 'canyon'   },
  badlands: { id: 'badlands', name: 'Cânion / Badlands',       theme: 'badlands', battleTheme: 'badlands' },
  mystic:   { id: 'mystic',   name: 'Bosque de Cristal',       theme: 'mystic',   battleTheme: 'mystic'   },
  snow:     { id: 'snow',     name: 'Tundra Nevada',           theme: 'snow',     battleTheme: 'snow'     },
  volcano:  { id: 'volcano',  name: 'Terras Vulcânicas',       theme: 'volcano',  battleTheme: 'volcano'  }
};

// Estruturas fixas e interativas da Vila do Acampamento Base (0, 0) padronizadas 100% com objetos_base.jpeg
// Construções ampliadas (+24%) com espaçamento e colisões de base recalculados para zero sobreposição e Y-sorting 2.5D natural!
export const CAMP_STRUCTURES = [
  // 1. Cabana Principal (Centro-Norte: silhueta sólida 5×4 em x=-2..2, y=-8..-5)
  { x: -2, y: -5, propKind: 'camp_blocker', action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
  { x: -1, y: -5, propKind: 'camp_blocker', action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
  { x: 0,  y: -5, propKind: 'camp_cabin',   action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
  { x: 1,  y: -5, propKind: 'camp_blocker', action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
  { x: 2,  y: -5, propKind: 'camp_blocker', action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
  ...[-8, -7, -6].flatMap((by) => [-2, -1, 0, 1, 2].map((bx) => ({ x: bx, y: by, propKind: 'camp_blocker', action: null, label: '', name: 'Cabana Principal' }))),
  { x: -4, y: -5, propKind: 'camp_firewood',    v: 0, action: null, label: '', name: 'Pilha de Lenha' },
  { x: 3,  y: -5, propKind: 'prop_crate_stack', v: 0, action: null, label: '', name: 'Pilha de Caixas da Cabana' },
  { x: -4, y: -4, propKind: 'poste_lanterna',   v: 0, action: null, label: '', name: 'Poste com Lampião' },

  // 2. Laboratório DinoDex (Noroeste: silhueta sólida 5×4 em x=-10..-6, y=-7..-4; Dra. Helena em (-8, -3))
  { x: -10, y: -4, propKind: 'camp_blocker',      action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
  { x: -9,  y: -4, propKind: 'camp_blocker',      action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
  { x: -8,  y: -4, propKind: 'camp_lab',          action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
  { x: -7,  y: -4, propKind: 'camp_blocker',      action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
  { x: -6,  y: -4, propKind: 'camp_blocker',      action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
  ...[-7, -6, -5].flatMap((by) => [-10, -9, -8, -7, -6].map((bx) => ({ x: bx, y: by, propKind: 'camp_blocker', action: null, label: '', name: 'Laboratório DinoDex' }))),
  { x: -11, y: -4, propKind: 'prop_crate_single', v: 0, action: null, label: '', name: 'Caixa do Laboratório' },
  { x: -5,  y: -2, propKind: 'poste_lanterna',    v: 0, action: null, label: '', name: 'Poste com Lampião' },

  // 3. Clínica / Enfermaria (Oeste: silhueta sólida 5×3 em x=-10..-6, y=1..3; Médica em (-8, 4))
  { x: -10, y: 3, propKind: 'camp_blocker', action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
  { x: -9,  y: 3, propKind: 'camp_blocker', action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
  { x: -8,  y: 3, propKind: 'camp_clinic',  action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
  { x: -7,  y: 3, propKind: 'camp_blocker', action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
  { x: -6,  y: 3, propKind: 'camp_blocker', action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
  ...[1, 2].flatMap((by) => [-10, -9, -8, -7, -6].map((bx) => ({ x: bx, y: by, propKind: 'camp_blocker', action: null, label: '', name: 'Clínica / Enfermaria' }))),
  { x: -11, y: 3, propKind: 'camp_sign',    v: 0, action: 'sign', label: 'E: Placa da Clínica', name: 'Placa da Clínica' },

  // 4. Loja / Mercado (Leste: silhueta sólida 5×4 em x=6..10, y=-7..-4; Comerciante em (8, -3))
  { x: 6,  y: -4, propKind: 'camp_blocker',     action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
  { x: 7,  y: -4, propKind: 'camp_blocker',     action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
  { x: 8,  y: -4, propKind: 'camp_shop',        action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
  { x: 9,  y: -4, propKind: 'camp_blocker',     action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
  { x: 10, y: -4, propKind: 'camp_blocker',     action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
  ...[-7, -6, -5].flatMap((by) => [6, 7, 8, 9, 10].map((bx) => ({ x: bx, y: by, propKind: 'camp_blocker', action: null, label: '', name: 'Loja de Suprimentos' }))),
  { x: 5,  y: -4, propKind: 'prop_barrel_pair', v: 0, action: null, label: '', name: 'Par de Barris da Loja' },
  { x: 11, y: -4, propKind: 'prop_mixed_stack', v: 0, action: null, label: '', name: 'Pilha Mista da Loja' },

  // 5. Área de Tendas & Descanso (Sudeste: silhueta sólida completa das tendas + fogueira apagada + lenha + barril + poste)
  { x: 7,  y: 2, propKind: 'camp_blocker',       v: 0, action: 'cabin',    label: 'E: ⛺ Tenda de Expedição', name: 'Tenda Grande' },
  { x: 8,  y: 2, propKind: 'tenda_grande',       v: 0, action: 'cabin',    label: 'E: ⛺ Tenda de Expedição', name: 'Tenda Grande' },
  { x: 9,  y: 2, propKind: 'camp_blocker',       v: 0, action: 'cabin',    label: 'E: ⛺ Tenda de Expedição', name: 'Tenda Grande' },
  ...[7, 8, 9].map((bx) => ({ x: bx, y: 1, propKind: 'camp_blocker', v: 0, action: null, label: '', name: 'Tenda Grande' })),
  { x: 5,  y: 2, propKind: 'poste_lanterna',     v: 0, action: null,       label: '', name: 'Poste com Lampião' },
  { x: 9,  y: 5, propKind: 'camp_blocker',       v: 0, action: 'cabin',    label: 'E: ⛺ Tenda Auxiliar', name: 'Tenda Pequena' },
  { x: 10, y: 5, propKind: 'camp_tent_small',    v: 0, action: 'cabin',    label: 'E: ⛺ Tenda Auxiliar', name: 'Tenda Pequena' },
  { x: 11, y: 5, propKind: 'camp_blocker',       v: 0, action: 'cabin',    label: 'E: ⛺ Tenda Auxiliar', name: 'Tenda Pequena' },
  ...[9, 10, 11].map((bx) => ({ x: bx, y: 4, propKind: 'camp_blocker', v: 0, action: null, label: '', name: 'Tenda Pequena' })),
  { x: 7,  y: 5, propKind: 'camp_fire_out',      v: 0, action: 'campfire', label: 'E: 🔥 Fogueira de Pedras / Descansar', name: 'Fogueira de Pedras' },
  { x: 5,  y: 5, propKind: 'camp_firewood',      v: 1, action: null,       label: '', name: 'Pilha de Lenha' },
  { x: 5,  y: 3, propKind: 'prop_barrel_single', v: 0, action: null,       label: '', name: 'Barril de Água' },

  // 6. Pátio Central Aberto (0, 0) — Fogueira acesa com caldeirão, chocadeira, pilha de lenha, placa, quadro de encomendas e postes com lampião
  { x: 0,  y: 0,  propKind: 'camp_fire_lit',  v: 0, action: 'campfire',  label: 'E: 🔥 Fogueira com Caldeirão', name: 'Fogueira Central' },
  { x: -2, y: 0,  propKind: 'camp_incubator', v: 0, action: 'incubator', label: 'E: 🥚 Chocadeira / Incubadora', name: 'Chocadeira' },
  { x: 2,  y: 0,  propKind: 'camp_firewood',  v: 0, action: 'campfire',  label: 'E: 🔥 Lenha da Fogueira', name: 'Pilha de Lenha' },
  { x: -3, y: -1, propKind: 'poste_lanterna', v: 0, action: null,        label: '', name: 'Poste com Lampião' },
  { x: 3,  y: -1, propKind: 'poste_lanterna', v: 0, action: null,        label: '', name: 'Poste com Lampião' },
  { x: -4, y: 2,  propKind: 'poste_lanterna', v: 0, action: null,        label: '', name: 'Poste com Lampião' },
  { x: -2, y: 2,  propKind: 'camp_sign',      v: 0, action: 'sign',      label: 'E: Placa do Acampamento', name: 'Placa de Madeira' },
  { x: 2,  y: 2,  propKind: 'camp_board',     v: 0, action: 'board',     label: 'E: 📋 Quadro de Encomendas', name: 'Quadro de Encomendas' },

  // 7. Placa do Cercado Natural e Comedouro na área aberta dos dinossauros
  { x: -4, y: 4,  propKind: 'camp_sign',    v: 0, action: 'storage', label: 'E: 🦖 Cercado Natural', name: 'Placa do Cercado' },
  { x: 1,  y: 6,  propKind: 'camp_feeder',  v: 0, action: 'feeder',  label: 'E: 🌿 Comedouro dos Dinos', name: 'Comedouro' },
  { x: 2,  y: 6,  propKind: 'camp_blocker', v: 0, action: 'feeder',  label: 'E: 🌿 Comedouro dos Dinos', name: 'Comedouro' }
];

// Fontes fixas de luz noturna da Vila (raios contidos e suaves, sem estourar o branco na neve)
export const CAMP_NIGHT_LIGHTS = [
  { x: 0.5,  y: 0.4,  r: 82, str: 0.76, glowR: 42, rgb: [255, 168, 66],  alpha: 0.14, flicker: true },  // Fogueira Central com Caldeirão
  { x: -1.5, y: 0.2,  r: 46, str: 0.56, glowR: 22, rgb: [255, 178, 86],  alpha: 0.11, flicker: true },  // Chocadeira / Incubadora
  { x: -2.6, y: -1.1, r: 62, str: 0.68, glowR: 32, rgb: [255, 214, 118], alpha: 0.11, flicker: false }, // Poste Lampião NW
  { x: 3.4,  y: -1.1, r: 62, str: 0.68, glowR: 32, rgb: [255, 214, 118], alpha: 0.11, flicker: false }, // Poste Lampião NE
  { x: -3.6, y: 1.9,  r: 62, str: 0.68, glowR: 32, rgb: [255, 214, 118], alpha: 0.11, flicker: false }, // Poste Lampião SW
  { x: 5.4,  y: 1.9,  r: 62, str: 0.68, glowR: 32, rgb: [255, 214, 118], alpha: 0.11, flicker: false }, // Poste Lampião SE / Tendas
  { x: -3.6, y: -4.1, r: 58, str: 0.66, glowR: 30, rgb: [255, 214, 118], alpha: 0.10, flicker: false }, // Poste Lampião Cabana
  { x: -4.6, y: -2.1, r: 58, str: 0.66, glowR: 30, rgb: [255, 214, 118], alpha: 0.10, flicker: false }, // Poste Lampião Lab
  { x: 0.5,  y: -5.2, r: 72, str: 0.68, glowR: 36, rgb: [255, 216, 122], alpha: 0.11, flicker: true },  // Janelas/Lampião Cabana
  { x: -7.5, y: -4.1, r: 68, str: 0.68, glowR: 34, rgb: [194, 244, 214], alpha: 0.10, flicker: false }, // Laboratório + Terminal
  { x: -7.5, y: 2.9,  r: 68, str: 0.68, glowR: 34, rgb: [255, 224, 140], alpha: 0.10, flicker: false }, // Clínica
  { x: 8.5,  y: -4.1, r: 70, str: 0.68, glowR: 36, rgb: [255, 212, 116], alpha: 0.11, flicker: false }  // Loja
];

// Equipe de apoio do Acampamento Base posicionada na frente de sua própria construção
export const CAMP_NPCS = [
  { id: 'camp_nurse',    name: 'Centro de Cura',      x: -8, y: 4,  dir: 'down', style: 'nurse',    action: 'heal', label: 'E: Curar' },
  { id: 'camp_fossil',   name: 'Dra. Helena',         x: -8, y: -3, dir: 'down', style: 'helena',   action: 'lab',  label: 'E: Dra. Helena' },
  { id: 'camp_merchant', name: 'Loja de Expedição',   x: 8,  y: -3, dir: 'down', style: 'merchant', action: 'shop', label: 'E: Loja' }
];

export const CAMP_STRUCT_MAP = new Map(CAMP_STRUCTURES.map((s) => [`${s.x},${s.y}`, s]));

// Área livre ampla do Acampamento Base onde os dinossauros recrutados passeiam e descansam (sem cerca)
export const CAMP_PEN = {
  minTileX: -11,
  maxTileX: 11,
  minTileY: -3,
  maxTileY: 11
};

// Definições das 4 Vilas dos Biomas (geração determinística, >= 50 tiles entre si, raio seguro sem predadores)
// Espaçamento ampliado para circulação confortável do Explorador e do dino seguidor entre construções +24%
export const VILLAGE_DEFS = [
  {
    id: 'vila_asteca',
    name: 'Vila Asteca',
    targetBiomes: ['forest', 'meadow'],
    minDist: 42,
    maxDist: 140,
    groundTile: 2,
    borderGroundTile: 24,
    clearRadius: 15,
    safeRadius: 21,
    loreTitle: 'Totem da Vila Asteca',
    loreLines: [
      'Vila Asteca — Guardiões da Selva Antiga.',
      'Erguida em torno da pirâmide de pedra, esta aldeia convive em harmonia com Triceratops e Parassaurolofos pacíficos. O braseiro central restaura a força de qualquer explorador.'
    ],
    healMessage: '🔥 O Braseiro Sagrado da Vila Asteca aqueceu sua equipe! HP e PP 100% restaurados.',
    structures: [
      { dx: 0,  dy: -7, png: 'asteca_piramide',      spanX: [-3, 3], spanY: [-3, 0], action: null, label: '' },
      { dx: -9, dy: -3, png: 'asteca_casa',          spanX: [-2, 2], spanY: [-3, 0], action: null, label: '' },
      { dx: 9,  dy: -3, png: 'asteca_templo_menor',  spanX: [-2, 2], spanY: [-3, 0], action: null, label: '' },
      { dx: -9, dy: 5,  png: 'asteca_oca',           spanX: [-2, 1], spanY: [-3, 0], action: null, label: '' },
      { dx: 8,  dy: 5,  png: 'asteca_mercado',       spanX: [-2, 1], spanY: [-2, 0], action: null, label: '' },
      { dx: 9,  dy: 9,  png: 'asteca_plantacao',     spanX: [-1, 1], spanY: [0, 0],  action: null, label: '' },
      { dx: 0,  dy: 0,  png: 'asteca_fonte',         spanX: [-1, 0], spanY: [-1, 0], action: null, label: '' },
      { dx: -3, dy: 0,  png: 'asteca_braseiro',      spanX: [0, 0],  spanY: [0, 0],  action: 'village_heal', label: 'E: 🔥 Braseiro Sagrado (Curar)', light: true },
      { dx: 3,  dy: 0,  png: 'asteca_totem',         spanX: [0, 0],  spanY: [-1, 0], action: 'village_lore', label: 'E: 🗿 Totem da Vila Asteca' },
      { dx: -4, dy: -3, png: 'asteca_estatua_tri',   spanX: [-1, 0], spanY: [-1, 0], action: null, label: '' },
      { dx: 4,  dy: -3, png: 'asteca_estatua_raptor',spanX: [0, 1],  spanY: [-1, 0], action: null, label: '' },
      { dx: 0,  dy: 5,  png: 'asteca_obelisco_fogo', spanX: [0, 0],  spanY: [-1, 0], action: 'village_heal', label: 'E: 🔥 Obelisco do Fogo (Curar)', light: true },
      { dx: -4, dy: 8,  png: 'asteca_suprimentos',   spanX: [-1, 0], spanY: [0, 0],  action: null, label: '' }
    ],
    ambientDinos: [
      { speciesId: 2,  dx: -5, dy: 2 }, // Triceratops Jovem pacífico
      { speciesId: 33, dx: 4,  dy: 8 }  // Parassaurolofo Adulto pacífico
    ],
    npcs: [
      { id: 'asteca_1', name: 'Xamã Itzli',      sprite: 'npc_asteca_1', dx: -2, dy: 3,  lines: ['Bem-vindo à Vila Asteca! Nossos braseiros curam sua equipe gratuitamente.', 'Ninhos escondidos na selva às vezes guardam raros ovos dourados.'] },
      { id: 'asteca_2', name: 'Artesã Xochitl',  sprite: 'npc_asteca_2', dx: 4,  dy: 3,  lines: ['Nossos Triceratops e Parassaurolofos adoram pastar perto da fonte.', 'Explore trilhas antigas e biomas distantes em busca de depósitos raros de âmbar!'] },
      { id: 'asteca_3', name: 'Guardião Tlaloc', sprite: 'npc_asteca_3', dx: -4, dy: -1, lines: ['Os predadores da selva respeitam o raio sagrado da nossa aldeia.', 'Descanse aqui antes de avançar para os biomas mais distantes!'] }
    ]
  },
  {
    id: 'oasis_areia',
    name: 'Oásis de Areia',
    targetBiomes: ['canyon'],
    minDist: 44,
    maxDist: 175,
    // Piso dinâmico: respeita integralmente a areia natural onde a vila nasce (11 vermelha ou 29 clara)
    groundTile: null,
    borderGroundTile: null,
    clearRadius: 15,
    safeRadius: 21,
    loreTitle: 'Placa do Oásis de Areia',
    loreLines: [
      'Oásis de Areia — Entreposto dos Cânions de Âmbar.',
      'Caravanas ergueram tendas ao redor do poço de água fresca e das palmeiras. Aqui mercadores trocam histórias sobre pepitas e cristais de âmbar perdidos nas dunas.'
    ],
    healMessage: '🔥 A Fogueira do Oásis e a água fresca do poço restauraram 100% da sua equipe!',
    structures: [
      { dx: -7,  dy: -5, png: 'oasis_tenda',   spanX: [-2, 2], spanY: [-2, 0], action: null, label: '' },
      { dx: 7,   dy: -5, png: 'oasis_casa',    spanX: [-2, 2], spanY: [-2, 0], action: null, label: '' },
      { dx: 7,   dy: 5,  png: 'oasis_bazar',   spanX: [-2, 2], spanY: [-3, 0], action: null, label: '' },
      { dx: 0,   dy: 0,  png: 'oasis_poco',    spanX: [-1, 1], spanY: [-1, 0], action: null, label: '' },
      { dx: -5,  dy: 3,  png: 'oasis_jarros',  spanX: [-1, 0], spanY: [-1, 0], action: null, label: '' },
      { dx: 3,   dy: 0,  png: 'oasis_placa',   spanX: [0, 0],  spanY: [0, 0],  action: 'village_lore', label: 'E: 🪧 Placa do Oásis' },
      { dx: -3,  dy: 0,  png: 'camp_fire_lit', spanX: [0, 0],  spanY: [0, 0],  action: 'village_heal', label: 'E: 🔥 Fogueira do Oásis (Curar)', light: true },
      { dx: -10, dy: -7, propKind: 'tree_palm', theme: 'valley', spanX: [0, 0] },
      { dx: 10,  dy: -7, propKind: 'tree_palm', theme: 'valley', spanX: [0, 0] },
      { dx: -10, dy: 7,  propKind: 'tree_palm', theme: 'valley', spanX: [0, 0] },
      { dx: 10,  dy: 7,  propKind: 'tree_palm', theme: 'valley', spanX: [0, 0] },
      { dx: 0,   dy: -9, propKind: 'tree_palm', theme: 'valley', spanX: [0, 0] }
    ],
    ambientDinos: [
      { speciesId: 2, dx: -7, dy: 6 } // Triceratops pacífico do Oásis
    ],
    npcs: [
      { id: 'oasis_1', name: 'Ancião Samir',    sprite: 'npc_oasis_1', dx: 0,  dy: 3,  lines: ['A sombra das palmeiras protege o Oásis de Areia contra o calor dos cânions.', 'Aproxime-se da fogueira sempre que precisar curar seus dinossauros.'] },
      { id: 'oasis_2', name: 'Mercadora Layla', sprite: 'npc_oasis_2', dx: 3,  dy: 4,  lines: ['Os veios de âmbar no deserto agora escondem pepitas brilhantes no solo!', 'Dizem que ninhos na areia têm chance de abrigar um ovo dourado raríssimo.'] },
      { id: 'oasis_3', name: 'Guia Tariq',      sprite: 'npc_oasis_3', dx: -3, dy: -3, lines: ['Nosso Triceratops carrega os fardos da caravana sem medo das tempestades.', 'Nenhum predador ousa cruzar o perímetro seguro do Oásis.'] }
    ]
  },
  {
    id: 'refugio_glacial',
    name: 'Refúgio Glacial',
    targetBiomes: ['snow'],
    minDist: 74,
    maxDist: 220,
    groundTile: 33,
    borderGroundTile: 33,
    clearRadius: 15,
    safeRadius: 21,
    loreTitle: 'Marco do Refúgio Glacial',
    loreLines: [
      'Refúgio Glacial — Posto Avançado da Tundra Nevada.',
      'Mantido aceso dia e noite por exploradores polares, o Refúgio oferece calor na fogueira central, abrigo de lenha e proteção contra as nevascas e predadores do gelo.'
    ],
    healMessage: '🔥 A Fogueira Glacial aqueceu sua expedição! Toda a equipe foi curada (100% HP/PP).',
    structures: [
      { dx: -7, dy: -5, png: 'glacial_cabana',   spanX: [-2, 2], spanY: [-3, 0], action: null, label: '', light: true },
      { dx: 7,  dy: -5, png: 'glacial_iglu',     spanX: [-2, 2], spanY: [-2, 0], action: null, label: '' },
      { dx: 0,  dy: 0,  png: 'glacial_fogueira', spanX: [-1, 0], spanY: [-1, 0], action: 'village_heal', label: 'E: 🔥 Fogueira Glacial (Curar)', light: true },
      { dx: -8, dy: 4,  png: 'glacial_lenha',    spanX: [-1, 1], spanY: [-2, 0], action: null, label: '' },
      { dx: 7,  dy: 5,  png: 'glacial_treno',    spanX: [-1, 1], spanY: [-1, 0], action: null, label: '' },
      { dx: -3, dy: -2, png: 'glacial_poste',    spanX: [0, 0],  spanY: [0, 0],  action: null, label: '', light: true },
      { dx: 4,  dy: 0,  png: 'glacial_poste',    spanX: [0, 0],  spanY: [0, 0],  action: null, label: '', light: true },
      { dx: 3,  dy: 3,  png: 'camp_sign',        spanX: [0, 0],  spanY: [0, 0],  action: 'village_lore', label: 'E: 🪧 Marco do Refúgio Glacial' }
    ],
    ambientDinos: [],
    npcs: [
      { id: 'glacial_1', name: 'Ancião Boreas',     sprite: 'npc_glacial_1', dx: -2, dy: 3,  lines: ['O vento cortante da Tundra não atravessa a chama da nossa fogueira central.', 'Interaja com a fogueira acesa para recuperar toda a sua equipe.'] },
      { id: 'glacial_2', name: 'Lenhadora Freya',   sprite: 'npc_glacial_2', dx: -4, dy: 4,  lines: ['Empilhamos lenha seca sob o telhado para manter o Refúgio sempre aquecido.', 'Observe os ninhos de neve nas clareiras — ovos gelados sobrevivem ao frio!'] },
      { id: 'glacial_3', name: 'Explorador Kael',   sprite: 'npc_glacial_3', dx: 3,  dy: -2, lines: ['Nosso trenó traz suprimentos das expedições pelo gelo.', 'Dentro do Refúgio Glacial você está a salvo dos Alossauros e T-Rex da tundra.'] }
    ]
  },
  {
    id: 'ferreiro_cinza',
    name: 'Ferreiro da Cinza',
    targetBiomes: ['volcano'],
    minDist: 74,
    maxDist: 220,
    groundTile: 13,
    borderGroundTile: 13,
    clearRadius: 15,
    safeRadius: 21,
    loreTitle: 'Marco do Ferreiro da Cinza',
    loreLines: [
      'Ferreiro da Cinza — Forja das Terras Vulcânicas.',
      'Ferreiros e mineradores aproveitam o calor das fendas de magma para forjar picaretas resistentes e extrair minérios incandescentes longe dos grandes carnívoros.'
    ],
    healMessage: '🔥 O Braseiro da Forja revitalizou sua equipe! HP e PP 100% restaurados.',
    structures: [
      { dx: -7, dy: -5, png: 'cinza_forja',       spanX: [-2, 2], spanY: [-3, 0], action: null, label: '', light: true },
      { dx: 6,  dy: -5, png: 'cinza_bigorna',     spanX: [-1, 1], spanY: [-1, 0], action: null, label: '', light: true },
      { dx: -7, dy: 4,  png: 'cinza_ferramentas', spanX: [-1, 0], spanY: [-1, 0], action: null, label: '' },
      { dx: 7,  dy: 4,  png: 'cinza_barris',      spanX: [-1, 0], spanY: [-1, 0], action: null, label: '' },
      { dx: 0,  dy: 0,  png: 'cinza_braseiro',    spanX: [0, 0],  spanY: [0, 0],  action: 'village_heal', label: 'E: 🔥 Braseiro da Forja (Curar)', light: true },
      { dx: 3,  dy: 0,  png: 'camp_sign',         spanX: [0, 0],  spanY: [0, 0],  action: 'village_lore', label: 'E: 🪧 Marco do Ferreiro da Cinza' },
      { dx: 8,  dy: -1, png: 'cinza_minerio',     spanX: [0, 1],  spanY: [0, 0],  action: 'village_mine', label: 'E: ⛏ Minério Incandescente' },
      { dx: -9, dy: -1, propKind: 'amber_rock', theme: 'volcano', spanX: [0, 0] },
      { dx: -8, dy: 7,  propKind: 'amber_rock', theme: 'volcano', spanX: [0, 0] },
      { dx: 8,  dy: 7,  propKind: 'boulder',    theme: 'volcano', spanX: [0, 0] }
    ],
    ambientDinos: [],
    npcs: [
      { id: 'cinza_1', name: 'Mestre Brasa',    sprite: 'npc_cinza_1', dx: -2, dy: -2, lines: ['Nenhuma bigorna do continente supera o calor vulcânico da nossa forja!', 'Use o braseiro do pátio para curar sua equipe antes de enfrentar os Alfas.'] },
      { id: 'cinza_2', name: 'Aprendiz Téo',    sprite: 'npc_cinza_2', dx: 3,  dy: 3,  lines: ['As rochas escuras ao redor da oficina guardam fragmentos valiosos de âmbar.', 'Pode usar sua picareta nas pedras de mineração do pátio!'] },
      { id: 'cinza_3', name: 'Mineradora Kora', sprite: 'npc_cinza_3', dx: -3, dy: 4,  lines: ['Mantenha a calma na chuva de cinzas: a forja mantém os predadores afastados.', 'Já vi ninhos de pedra fumegante com ovos vulcânicos nos arredores.'] }
    ]
  }
];

export const WEATHER_DEFS = {
  clear:      { id: 'clear',      label: '⛅ Limpo',        cls: 'weather-clear',     severe: false, stealthBonus: 0,    drainMult: 1.0  },
  drizzle:    { id: 'drizzle',    label: '🌦 Garoa',        cls: 'weather-drizzle',   severe: false, stealthBonus: 0.12, drainMult: 1.0  },
  heavy_rain: { id: 'heavy_rain', label: '⛈ Chuva Forte',  cls: 'weather-storm',     severe: true,  stealthBonus: 0.30, drainMult: 1.12 },
  fog:        { id: 'fog',        label: '🌫 Neblina',      cls: 'weather-fog',       severe: false, stealthBonus: 0.16, drainMult: 1.0  },
  heat:       { id: 'heat',       label: '☀ Calor Seco',    cls: 'weather-heat',      severe: false, stealthBonus: 0,    drainMult: 1.15 },
  sandstorm:  { id: 'sandstorm',  label: '🌪 Temp. Areia',  cls: 'weather-sandstorm', severe: true,  stealthBonus: 0.34, drainMult: 1.55 },
  light_snow: { id: 'light_snow', label: '❄ Neve Leve',     cls: 'weather-snow',      severe: false, stealthBonus: 0.10, drainMult: 1.08 },
  blizzard:   { id: 'blizzard',   label: '🌨 Nevasca',      cls: 'weather-blizzard',  severe: true,  stealthBonus: 0.35, drainMult: 1.60 },
  ashfall:    { id: 'ashfall',    label: '🌋 Chuva Cinzas', cls: 'weather-ash',       severe: false, stealthBonus: 0.14, drainMult: 1.18 },
  sulfur_fog: { id: 'sulfur_fog', label: '🌫 Névoa Sulf.',  cls: 'weather-sulfur',    severe: false, stealthBonus: 0.20, drainMult: 1.12 }
};

export const WEATHER_CLASSES = [
  'weather-clear', 'weather-rain', 'weather-drizzle', 'weather-storm',
  'weather-fog', 'weather-heat', 'weather-sandstorm', 'weather-snow',
  'weather-blizzard', 'weather-ash', 'weather-sulfur'
];

export const BIOME_WEATHER_POOLS = {
  camp:     ['clear', 'drizzle', 'heavy_rain', 'fog'],
  meadow:   ['clear', 'drizzle', 'heavy_rain', 'fog'],
  forest:   ['clear', 'drizzle', 'heavy_rain', 'fog'],
  swamp:    ['clear', 'fog', 'drizzle', 'heavy_rain'],
  mangue:   ['clear', 'fog', 'drizzle', 'heavy_rain'],
  canyon:   ['heat', 'clear', 'sandstorm'],
  badlands: ['heat', 'clear', 'sandstorm'],
  mystic:   ['clear', 'fog', 'drizzle'],
  snow:     ['light_snow', 'blizzard'],
  volcano:  ['ashfall', 'sulfur_fog']
};

export const WEATHER_TARGETS = {
  clear:      { rain: 0,    storm: 0,   fog: 0,    heat: 0,   sand: 0,   snow: 0,    blizzard: 0,   ash: 0,    sulfur: 0,   wind: 0    },
  drizzle:    { rain: 0.52, storm: 0,   fog: 0.10, heat: 0,   sand: 0,   snow: 0,    blizzard: 0,   ash: 0,    sulfur: 0,   wind: 0.18 },
  heavy_rain: { rain: 1.0,  storm: 1.0, fog: 0.24, heat: 0,   sand: 0,   snow: 0,    blizzard: 0,   ash: 0,    sulfur: 0,   wind: 0.68 },
  fog:        { rain: 0,    storm: 0,   fog: 0.92, heat: 0,   sand: 0,   snow: 0,    blizzard: 0,   ash: 0,    sulfur: 0,   wind: 0.08 },
  heat:       { rain: 0,    storm: 0,   fog: 0,    heat: 0.9, sand: 0.16, snow: 0,   blizzard: 0,   ash: 0,    sulfur: 0,   wind: 0.22 },
  sandstorm:  { rain: 0,    storm: 0,   fog: 0,    heat: 0.4, sand: 1.0, snow: 0,    blizzard: 0,   ash: 0,    sulfur: 0,   wind: 0.95 },
  light_snow: { rain: 0,    storm: 0,   fog: 0.12, heat: 0,   sand: 0,   snow: 0.62, blizzard: 0,   ash: 0,    sulfur: 0,   wind: 0.26 },
  blizzard:   { rain: 0,    storm: 0,   fog: 0.30, heat: 0,   sand: 0,   snow: 1.0,  blizzard: 1.0, ash: 0,    sulfur: 0,   wind: 1.0  },
  ashfall:    { rain: 0,    storm: 0,   fog: 0,    heat: 0.25, sand: 0,  snow: 0,    blizzard: 0,   ash: 0.95, sulfur: 0.28, wind: 0.34 },
  sulfur_fog: { rain: 0,    storm: 0,   fog: 0,    heat: 0.2, sand: 0,   snow: 0,    blizzard: 0,   ash: 0.42, sulfur: 0.95, wind: 0.20 }
};

export function normalizeWeatherId(id) {
  if (id === 'rain') return 'drizzle';
  return WEATHER_DEFS[id] ? id : 'clear';
}

export const MINIMAP_COLORS = {
  camp: '#B68E56',
  meadow: '#58A84E',
  forest: '#245E32',
  swamp: '#2E7A74',
  mangue: '#465336',
  canyon: '#B88552',
  badlands: '#C4683B',
  mystic: '#6B4C9A',
  snow: '#D8EEFA',
  ice: '#8AD0E6',
  volcano: '#4D3840',
  water: '#3388B2',
  shallow: '#5DC2CC',
  lava: '#EB5E28'
};

export const WILD_POOLS = {
  near: {
    meadow:   [1, 4, 10, 24, 32],             // Filhotes dos Campos Abertos
    swamp:    [18, 34, 16, 7, 28, 51],        // Filhotes de Rios, Lagos e Pântanos (inclui Deinocheirus)
    mangue:   [48, 51, 34, 18],               // Filhotes do Manguezal (Therizinosaurus e Deinocheirus)
    forest:   [36, 38, 40, 48],               // Filhotes da Floresta Densa (inclui Therizinosaurus)
    canyon:   [12, 26, 14, 30],               // Filhotes dos Cânions de Âmbar
    badlands: [1, 12, 40, 21],                // Filhotes de Cânion / Badlands (Tricerátops, Anquilossauro, Alossauro, T-Rex)
    mystic:   [10, 32, 36, 38, 40, 1],        // Filhotes do Bosque de Cristal
    snow:     [10, 26, 40, 14, 30, 7, 28],    // Filhotes adaptados ao frio (Tundra Nevada)
    volcano:  [21, 43]                        // Filhotes das Terras Vulcânicas
  },
  mid: {
    meadow:   [2, 5, 47],                     // Jovens dos Campos Abertos (Triceratops, Velociraptor e Estegossauro)
    swamp:    [19, 8, 52],                    // Jovens de Rios, Lagos e Pântanos
    mangue:   [49, 52, 19, 35],               // Jovens do Manguezal
    forest:   [41, 41, 37, 39, 49],           // Jovens e fauna madura da Floresta Densa
    canyon:   [13, 27, 15],                   // Espécies maduras dos Cânions (espécies de 2 estágios)
    badlands: [2, 13, 41, 22],                // Jovens/adultos de Cânion / Badlands
    mystic:   [47, 33, 37, 39, 41, 2],        // Fauna intermediária do Bosque de Cristal
    snow:     [41, 8, 22, 47, 11, 27],        // Jovens e fauna adaptada ao frio da Tundra Nevada
    volcano:  [22, 45]                        // Jovens das Terras Vulcânicas (T-Rex e Giganotossauro)
  },
  far: {
    meadow:   [6, 11, 25, 33],                // Adultos normais dos Campos Abertos (sem Alfas)
    swamp:    [35, 17, 9, 29, 53],            // Adultos normais de Rios, Lagos e Pântanos
    mangue:   [50, 53, 35, 17],               // Adultos do Manguezal
    forest:   [37, 39, 50],                   // Adultos normais da Floresta Densa
    canyon:   [13, 27, 15],                   // Adultos normais dos Cânions
    badlands: [2, 13, 41, 22],                // Fauna madura de Cânion / Badlands
    mystic:   [11, 33, 37, 39, 25],           // Adultos do Bosque de Cristal
    snow:     [11, 27, 15, 9, 29],            // Adultos normais da Tundra Nevada
    volcano:  [22, 45]                        // Jovens robustos das Terras Vulcânicas (Alfas ficam apenas no pool alfa)
  },
  alfa: {
    meadow:   [3],                            // Triceratops Alfa
    swamp:    [20],                           // Espinossauro Alfa
    mangue:   [20, 50, 53],                   // Manguezal (Espinossauro Alfa, Therizinosaurus, Deinocheirus)
    forest:   [42],                           // Alossauro Alfa
    canyon:   [31],                           // Quetzalcoatlus Alfa
    badlands: [23, 42, 3],                    // Alfas de Cânion / Badlands (T-Rex, Alossauro, Tricerátops)
    mystic:   [42, 3, 20],                    // Alfas do Bosque de Cristal
    snow:     [42, 31, 23],                   // Alfas glaciais de alto risco (Alossauro, Quetzalcoatlus, T-Rex)
    volcano:  [23, 44, 46]                    // Alfas vulcânicos (T-Rex, Carnotauro, Giganotossauro)
  }
};

// ---- Estações do Acampamento Base (Chocadeira, Comedouro e Quadro de Encomendas) ----
export const CAMP_INCUBATOR_LEVELS = [
  { mult: 1.0,  cost: 0,    label: 'Nv. 1 (1.0×)' },
  { mult: 1.35, cost: 250,  label: 'Nv. 2 (1.35×)' },
  { mult: 1.75, cost: 550,  label: 'Nv. 3 (1.75×)' },
  { mult: 2.25, cost: 1000, label: 'Nv. 4 (2.25×)' }
];

export const CAMP_INCUBATOR_BASE_SEC = {
  common: 60,   // ~1 min para ovo comum
  rare:   180   // ~3 min para ovo raro/dourado (faixa 2–5 min)
};

export const CAMP_FEEDER_ITEMS = {
  berries:         { label: 'Frutas Silvestres', food: 25 },
  fish:            { label: 'Peixe / Carne',     food: 35 },
  mushrooms:       { label: 'Cogumelos',         food: 20 },
  roastedBerry:    { label: 'Fruta Assada',      food: 40 },
  grilledMushroom: { label: 'Cogumelo Grelhado', food: 40 }
};

export const CAMP_BOARD_POOL = [
  { id: 'find_egg_canion',   kind: 'find_egg',         title: 'Encontre 1 ovo no Cânion',        target: 1, reward: 220, meta: { biome: 'badlands' } },
  { id: 'sell_jovem',        kind: 'sell_dino',        title: 'Venda 1 dino Jovem',              target: 1, reward: 200, meta: { stage: 'jovem' } },
  { id: 'discover_albino',   kind: 'discover_variant', title: 'Descubra uma variante Albino',    target: 1, reward: 320, meta: { variant: 'albino' } },
  { id: 'find_egg_any',      kind: 'find_egg',         title: 'Colete 1 ovo de qualquer bioma',  target: 1, reward: 140, meta: {} },
  { id: 'sell_adulto',       kind: 'sell_dino',        title: 'Venda 1 dino Adulto',             target: 1, reward: 280, meta: { stage: 'adulto' } },
  { id: 'discover_melanico', kind: 'discover_variant', title: 'Descubra uma variante Melânico',  target: 1, reward: 320, meta: { variant: 'melanico' } },
  { id: 'hatch_egg',         kind: 'hatch_egg',        title: 'Choque 1 ovo na Chocadeira',      target: 1, reward: 160, meta: {} },
  { id: 'feed_trough',       kind: 'feed_trough',      title: 'Abasteça o Comedouro (2×)',       target: 2, reward: 120, meta: {} },
  { id: 'mine_amber',        kind: 'mine_amber',       title: 'Minere 2 veios de âmbar',         target: 2, reward: 150, meta: {} },
  { id: 'scan_dinos',        kind: 'scan_dino',        title: 'Escaneie 3 dinossauros',          target: 3, reward: 140, meta: {} }
];

// ---- Comportamentos de grupo por espécie (matilhas de carnívoros e manadas de herbívoros) ----
export const SPECIES_GROUP_CONFIG = {
  compsognato:       { kind: 'pack', min: 3, max: 5, speedMult: 1.55 },
  velociraptor:      { kind: 'pack', min: 2, max: 4, speedMult: 1.40 },
  dilofossauro:      { kind: 'pack', min: 2, max: 3, speedMult: 1.28 },
  parassaurolofo:    { kind: 'herd', min: 2, max: 4 },
  iguanodonte:       { kind: 'herd', min: 2, max: 4 },
  paquicefalossauro: { kind: 'herd', min: 2, max: 3 },
  estegossauro:      { kind: 'herd', min: 2, max: 3 },
  triceratops:       { kind: 'herd', min: 2, max: 3, family: true }
};

// ---- Símbolos do Puzzle dos 3 Totens (Cânion, Floresta e Deserto) ----
export const TOTEM_SYMBOLS = [
  { id: 'pegada', label: 'Pegada', icon: '🐾', color: '#E8A84C' },
  { id: 'sol',    label: 'Sol',    icon: '☀',  color: '#FFE066' },
  { id: 'folha',  label: 'Folha',  icon: '🍃', color: '#6AE07A' },
  { id: 'ovo',    label: 'Ovo',    icon: '🥚', color: '#FFF2C8' }
];
