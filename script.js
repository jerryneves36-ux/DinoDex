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

  const TILE_SIZE = 32;
  const CANVAS_W = 640;
  const CANVAS_H = 480;
  const CHROMATIC_RATE = 0.0075;      // 0,75% (0,5%–1%) para Albinos e Melânicos genuinamente raros
  const ALPHA_EXTREME_RATE = 0.016;   // 1,6% (1%–2%) para Alfas ✦ em biomas distantes/extremos (Neve e Vulcão)
  const LEGENDARY_COMBO_RATE = 0.003; // < 0,5% para combinação única Alfa + Cromático
  const MAX_ACTIVE_WILD_DINOS = 20;   // Limite global ativo nos 3x3 chunks (~45–50% menos superlotação)
  const FOSSIL_COST = 3;

  /* ========================================================================
     1. TIPOS ELEMENTAIS, VARIANTES CROMÁTICAS, ITENS E GOLPES
     ======================================================================== */

  const TYPES = {
    planta: { label: 'Planta', color: '#2F6E49' },
    fogo:   { label: 'Fogo',   color: '#D94E34' },
    agua:   { label: 'Água',   color: '#2C7DA0' },
    rocha:  { label: 'Rocha',  color: '#8C7A6B' }
  };

  const TYPE_CHART = {
    fogo:   { planta: 1.5, agua: 0.65, rocha: 0.65 },
    planta: { agua: 1.5, rocha: 1.5, fogo: 0.65 },
    agua:   { fogo: 1.5, rocha: 1.5, planta: 0.65 },
    rocha:  { fogo: 1.5, planta: 0.65, agua: 0.65 }
  };

  function getTypeMultiplier(atkType, defType) {
    return (TYPE_CHART[atkType] && TYPE_CHART[atkType][defType]) || 1;
  }

  const VARIANT_META = {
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

  const ITEMS = {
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

  const MOVES = {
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

  const SPECIES_LIST = [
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

    // 4. Estegossauro (Rocha)
    {
      id: 10, speciesKey: 'estegossauro', speciesName: 'Estegossauro',
      name: 'Estegossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'rocha',
      base: { hp: 50, atk: 42, def: 56, spd: 32 }, catchRate: 0.74,
      evolveTo: 11, growthThreshold: 4,
      moves: ['cabecada', 'lancaPedra', 'caudaFerro'],
      habitat: 'Pradarias e Bosques',
      desc: 'Pequenas placas triangulares despontam no dorso para regular o calor.',
      palette: { main: '#7C858E', dark: '#4B535C', light: '#A5AEB8', accent: '#CC7342', belly: '#C8BFB2' }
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
    }
  ];

  const SPECIES_MAP = Object.fromEntries(SPECIES_LIST.map((s) => [s.id, s]));
  const TOTAL_SPECIES_COUNT = new Set(SPECIES_LIST.map((s) => s.speciesKey)).size; // 20 espécies
  const STARTER_IDS = [1, 4, 7];
  const LAB_RECIPES = [
    { speciesId: 30, tag: 'Fóssil Alado', note: 'Pterossauro ancestral que cresce até Quetzalcoatlus [Alfa Adulto].' },
    { speciesId: 18, tag: 'Raro dos Rios', note: 'Predador semiaquático de 3 estágios: Filhote → Jovem → Alfa Adulto.' },
    { speciesId: 21, tag: 'Predador Ápice', note: 'Rei pré-histórico de 3 estágios: Filhote → Jovem → Alfa Adulto.' }
  ];

  /* ========================================================================
     3. GRÁFICOS 16-BIT PRÉ-RENDERIZADOS (módulo ./js/sprites.js)
     ======================================================================== */

  const {
    OUTLINE, spriteCache, ovalShadowCache, spriteCacheStats,
    getOvalShadowSprite, makeOffscreen, mulberry32, hash2, lerp, mixHex,
    getDinoVisualScale, getDinoBattleScale, getDinoFootRadius,
    AQUATIC, FLYING, SEMI_AQUATIC,
    drawSpriteFit, getDinoSprite, getDinoMapSprite, prewarmCommonDinoSprites, getDinoIconUrl,
    getExplorerActionSprite, getExplorerPortrait, getCharacterSprite,
    pick, tileCache, getGroundTile, getCliffPalette, getCliffWallTile, getCliffStairsTile,
    getNaturePropSprite, getObjectTile
  } = createSpriteSystem({ TILE_SIZE, VARIANT_META, SPECIES_MAP });

  /* ========================================================================
     4. ÁUDIO 8-BIT SINTETIZADO (WEB AUDIO API)
     ======================================================================== */

  const Sound = (() => {
    let ctx = null;
    let muted = false;
    let ambientReady = false;
    let ambientMaster = null;
    let breezeGain = null;
    let riverGain = null;
    let rainGain = null;
    let windGain = null;
    let breezeFilter = null;
    let windFilter = null;
    let cricketTimer = 1.6;
    let ambientClock = 0;

    function ensureContext() {
      if (muted) return null;
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function ensureAmbientGraph() {
      if (ambientReady || muted || !ctx || ctx.state !== 'running') return;
      try {
        // Buffer de ruído suave em loop (2s) compartilhado entre brisa, água corrente, chuva e vento forte
        const len = Math.max(22050, Math.floor(ctx.sampleRate * 2));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.06 * white) / 1.06;
          data[i] = Math.max(-1, Math.min(1, last * 2.4 + white * 0.22));
        }

        ambientMaster = ctx.createGain();
        ambientMaster.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
        ambientMaster.connect(ctx.destination);

        const makeNoiseBed = (filterType, freq, q) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = filterType;
          filter.frequency.setValueAtTime(freq, ctx.currentTime);
          filter.Q.setValueAtTime(q, ctx.currentTime);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, ctx.currentTime);
          src.connect(filter);
          filter.connect(gain);
          gain.connect(ambientMaster);
          src.start();
          return { filter, gain };
        };

        const b = makeNoiseBed('bandpass', 420, 0.9);
        const r = makeNoiseBed('bandpass', 780, 1.3);
        const rn = makeNoiseBed('bandpass', 1850, 0.7);
        const wd = makeNoiseBed('bandpass', 260, 1.5);
        breezeFilter = b.filter;
        breezeGain = b.gain;
        riverGain = r.gain;
        rainGain = rn.gain;
        windFilter = wd.filter;
        windGain = wd.gain;
        ambientReady = true;
      } catch {
        ambientReady = false;
      }
    }

    function playDistantThunder() {
      if (muted || !ctx || ctx.state !== 'running') return;
      try {
        const now = ctx.currentTime;
        const dur = 1.65 + Math.random() * 0.7;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(76 + Math.random() * 18, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + dur);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(160, now);
        filter.frequency.exponentialRampToValueAtTime(62, now + dur);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.055, now + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ambientMaster || ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      } catch {}
    }

    function tone(freq, duration, type = 'square', gainVal = 0.08, delay = 0) {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    }

    function playCricketChirp() {
      if (muted || !ctx || ctx.state !== 'running') return;
      const base = 3900 + Math.random() * 550;
      const pulses = 2 + ((Math.random() * 2) | 0);
      for (let i = 0; i < pulses; i++) {
        tone(base + i * 35, 0.045, 'sine', 0.011, i * 0.075);
      }
    }

    function updateAmbient(dt, env) {
      if (muted) {
        if (ambientMaster && ctx) {
          ambientMaster.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        }
        return;
      }
      if (!ctx || ctx.state !== 'running') return;
      ensureAmbientGraph();
      if (!ambientReady) return;

      ambientClock += dt;
      const now = ctx.currentTime;
      const active = env && env.explore;
      ambientMaster.gain.setTargetAtTime(active ? 1 : 0.18, now, 0.25);

      const rainAmt = active ? Math.max(0, Math.min(1, env.rain || 0)) : 0;
      const stormAmt = active ? Math.max(0, Math.min(1, env.storm || 0)) : 0;
      const windAmt = active ? Math.max(0, Math.min(1, env.wind || 0)) : 0;
      const riverAmt = active ? Math.max(0, Math.min(1, env.nearWater || 0)) : 0;
      const windWave = 0.65 + 0.35 * Math.sin(ambientClock * 0.42) * Math.cos(ambientClock * 0.19);
      const gustWave = 0.72 + 0.28 * Math.sin(ambientClock * 1.15) * Math.sin(ambientClock * 0.47 + 1.2);
      const isOpenBiome = env && (env.biome === 'meadow' || env.biome === 'canyon' || env.biome === 'camp' || env.biome === 'forest' || env.biome === 'snow');
      const breezeTarget = active ? (isOpenBiome ? 0.022 : 0.012) * windWave : 0.0001;
      const riverTarget = active ? 0.0001 + riverAmt * 0.044 : 0.0001;
      const rainTarget = active ? 0.0001 + rainAmt * 0.036 + stormAmt * 0.044 : 0.0001;
      const windTarget = active ? 0.0001 + windAmt * 0.058 * gustWave : 0.0001;

      breezeFilter.frequency.setTargetAtTime(340 + windWave * 210, now, 0.35);
      breezeGain.gain.setTargetAtTime(breezeTarget, now, 0.3);
      riverGain.gain.setTargetAtTime(riverTarget, now, 0.28);
      rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
      if (windFilter && windGain) {
        windFilter.frequency.setTargetAtTime(220 + windAmt * 320 * gustWave, now, 0.3);
        windGain.gain.setTargetAtTime(windTarget, now, 0.32);
      }

      // Grilos noturnos suaves e não repetitivos (pausados durante clima severo, chuva, neve ou vulcão)
      if (active && env.isNight && rainAmt < 0.28 && windAmt < 0.35 && env.biome !== 'volcano' && env.biome !== 'snow') {
        cricketTimer -= dt;
        if (cricketTimer <= 0) {
          playCricketChirp();
          cricketTimer = 2.1 + Math.random() * 3.4;
        }
      }
    }

    return {
      isMuted: () => muted,
      setMuted: (val) => {
        muted = Boolean(val);
        if (ambientMaster && ctx) {
          ambientMaster.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
        }
      },
      unlock: () => {
        ensureContext();
        ensureAmbientGraph();
      },
      updateAmbient,
      thunder: playDistantThunder,
      roar: (giant = false) => {
        if (muted) return;
        const base = giant ? 82 : 128;
        tone(base, giant ? 0.36 : 0.22, 'sawtooth', giant ? 0.11 : 0.075, 0);
        tone(base * 0.72, giant ? 0.44 : 0.24, 'triangle', giant ? 0.10 : 0.065, 0.12);
        if (giant) tone(48, 0.52, 'sine', 0.10, 0.22);
      },
      companionAlert: (kind = 'fossil') => {
        if (muted) return;
        if (kind === 'rare') {
          tone(784, 0.07, 'sine', 0.07, 0);
          tone(1046, 0.09, 'sine', 0.075, 0.07);
          tone(1318, 0.12, 'triangle', 0.07, 0.14);
        } else if (kind === 'danger') {
          tone(460, 0.07, 'square', 0.065, 0);
          tone(350, 0.09, 'sawtooth', 0.065, 0.08);
        } else {
          tone(620, 0.06, 'triangle', 0.06, 0);
          tone(830, 0.08, 'sine', 0.065, 0.065);
        }
      },
      stepGrass: () => {
        tone(175, 0.04, 'triangle', 0.045, 0);
        tone(225, 0.03, 'triangle', 0.035, 0.03);
      },
      forage: () => {
        tone(523, 0.06, 'triangle', 0.07, 0);
        tone(659, 0.07, 'triangle', 0.07, 0.055);
        tone(784, 0.09, 'sine', 0.07, 0.11);
      },
      eat: () => {
        tone(340, 0.05, 'triangle', 0.07, 0);
        tone(440, 0.06, 'triangle', 0.07, 0.07);
        tone(587, 0.09, 'sine', 0.08, 0.14);
      },
      chop: () => {
        tone(160, 0.06, 'square', 0.09, 0);
        tone(110, 0.08, 'triangle', 0.08, 0.04);
      },
      treeFall: () => {
        tone(190, 0.09, 'sawtooth', 0.08, 0);
        tone(125, 0.12, 'triangle', 0.09, 0.08);
        tone(82, 0.16, 'sine', 0.10, 0.17);
      },
      campfire: () => {
        [294, 370, 440, 587].forEach((f, i) => tone(f, 0.10, 'triangle', 0.07, i * 0.07));
      },
      scan: () => {
        tone(740, 0.06, 'sine', 0.06, 0);
        tone(988, 0.08, 'sine', 0.07, 0.06);
        tone(1318, 0.10, 'triangle', 0.06, 0.12);
      },
      ui: () => tone(540, 0.05, 'square', 0.05),
      back: () => tone(320, 0.06, 'square', 0.05),
      fossil: () => {
        [587, 740, 880, 1174].forEach((f, i) => tone(f, 0.09, 'triangle', 0.08, i * 0.07));
      },
      chromatic: () => {
        [880, 1174, 1396, 1760].forEach((f, i) => tone(f, 0.11, 'sine', 0.09, i * 0.075));
      },
      encounter: () => {
        [330, 392, 494, 659, 523, 659, 784].forEach((f, i) => tone(f, 0.07, 'square', 0.07, i * 0.06));
      },
      hit: (superEff = false) => {
        tone(superEff ? 185 : 140, 0.11, 'sawtooth', 0.09, 0);
        if (superEff) {
          tone(520, 0.09, 'square', 0.07, 0.07);
          tone(740, 0.11, 'square', 0.07, 0.14);
        }
      },
      throwSphere: () => {
        tone(380, 0.06, 'triangle', 0.07, 0);
        tone(580, 0.08, 'triangle', 0.07, 0.07);
      },
      capture: () => {
        [440, 554, 659, 880].forEach((f, i) => tone(f, 0.12, 'square', 0.08, i * 0.1));
      },
      heal: () => {
        [392, 494, 587, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.08, i * 0.09));
      },
      evolve: () => {
        [330, 392, 440, 523, 587, 659, 784, 1046].forEach((f, i) => tone(f, 0.11, 'square', 0.08, i * 0.085));
      },
      victory: () => {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'square', 0.08, i * 0.11));
      }
    };
  })();

  /* ========================================================================
     5. MUNDO ABERTO INFINITO POR CHUNKS (16x16), BIOMAS ORGÂNICOS E DINOSSAUROS VIVOS
     ======================================================================== */

  const CHUNK_SIZE = 16;

  const BIOME_DEFS = {
    camp:    { id: 'camp',    name: 'Acampamento Base',        theme: 'camp',    battleTheme: 'valley'  },
    meadow:  { id: 'meadow',  name: 'Campos Abertos',          theme: 'valley',  battleTheme: 'valley'  },
    forest:  { id: 'forest',  name: 'Floresta Densa',          theme: 'forest',  battleTheme: 'forest'  },
    swamp:   { id: 'swamp',   name: 'Rios, Lagos e Pântanos',  theme: 'swamp',   battleTheme: 'swamp'   },
    canyon:  { id: 'canyon',  name: 'Cânions de Âmbar',        theme: 'canyon',  battleTheme: 'canyon'  },
    snow:    { id: 'snow',    name: 'Tundra Nevada',           theme: 'snow',    battleTheme: 'snow'    },
    volcano: { id: 'volcano', name: 'Terras Vulcânicas',       theme: 'volcano', battleTheme: 'volcano' }
  };

  // Estruturas fixas e interativas da Vila do Acampamento Base (0, 0): 1 construção individual por serviço, bem espaçadas e ligadas por trilhas
  const CAMP_STRUCTURES = [
    // 1. Cabana Principal do Explorador (Centro-Norte: base sólida 3×2 em x=-1..1, y=-5..-4, 100% visível do pátio!)
    { x: -1, y: -5, propKind: 'camp_blocker', action: null, label: '', name: 'Cabana Principal' },
    { x: 0,  y: -5, propKind: 'camp_blocker', action: null, label: '', name: 'Cabana Principal' },
    { x: 1,  y: -5, propKind: 'camp_blocker', action: null, label: '', name: 'Cabana Principal' },
    { x: -1, y: -4, propKind: 'camp_blocker', action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
    { x: 0,  y: -4, propKind: 'camp_cabin',   action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
    { x: 1,  y: -4, propKind: 'camp_blocker', action: 'cabin', label: 'E: 🏡 Cabana / Equipamentos', name: 'Cabana Principal' },
    { x: -3, y: -4, propKind: 'camp_stump',   v: 0, action: null, label: '', name: 'Toco de Lenha' },
    { x: 2,  y: -4, propKind: 'camp_crates',  v: 0, action: null, label: '', name: 'Caixote de Suprimentos' },
    { x: -3, y: -3, propKind: 'camp_lamp',    v: 1, action: null, label: '', name: 'Lampião da Cabana' },

    // 2. Laboratório / Centro DinoDex (Noroeste: base sólida 3×2 em x=-8..-6, y=-4..-3)
    { x: -8, y: -4, propKind: 'camp_blocker', action: null, label: '', name: 'Laboratório DinoDex' },
    { x: -7, y: -4, propKind: 'camp_blocker', action: null, label: '', name: 'Laboratório DinoDex' },
    { x: -6, y: -4, propKind: 'camp_blocker', action: null, label: '', name: 'Laboratório DinoDex' },
    { x: -8, y: -3, propKind: 'camp_blocker', action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
    { x: -7, y: -3, propKind: 'camp_lab',     action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
    { x: -6, y: -3, propKind: 'camp_blocker', action: 'lab', label: 'E: 🔬 Laboratório / Fósseis', name: 'Laboratório DinoDex' },
    { x: -5, y: -3, propKind: 'camp_rack',    v: 0, action: 'lab', label: 'E: 🔬 Estante de Amostras', name: 'Estante do Laboratório' },
    { x: -9, y: -3, propKind: 'camp_crates',  v: 2, action: null,  label: '', name: 'Caixa de Ferramentas' },

    // 3. Clínica / Enfermaria (Oeste: base sólida 3×2 em x=-8..-6, y=2..3)
    { x: -8, y: 2,  propKind: 'camp_blocker', action: null, label: '', name: 'Clínica / Enfermaria' },
    { x: -7, y: 2,  propKind: 'camp_blocker', action: null, label: '', name: 'Clínica / Enfermaria' },
    { x: -6, y: 2,  propKind: 'camp_blocker', action: null, label: '', name: 'Clínica / Enfermaria' },
    { x: -8, y: 3,  propKind: 'camp_blocker', action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
    { x: -7, y: 3,  propKind: 'camp_clinic',  action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
    { x: -6, y: 3,  propKind: 'camp_blocker', action: 'heal', label: 'E: 💚 Curar Equipe', name: 'Clínica / Enfermaria' },
    { x: -5, y: 3,  propKind: 'camp_bench',   v: 0, action: 'heal', label: 'E: 💚 Descansar na Clínica', name: 'Banco da Clínica' },
    { x: -9, y: 3,  propKind: 'camp_sign',    v: 2, action: 'sign', label: 'E: Placa de Aviso', name: 'Placa de Aviso' },

    // 4. Loja / Mercadinho (Leste: base sólida 3×2 em x=6..8, y=-4..-3)
    { x: 6,  y: -4, propKind: 'camp_blocker', action: null, label: '', name: 'Loja de Suprimentos' },
    { x: 7,  y: -4, propKind: 'camp_blocker', action: null, label: '', name: 'Loja de Suprimentos' },
    { x: 8,  y: -4, propKind: 'camp_blocker', action: null, label: '', name: 'Loja de Suprimentos' },
    { x: 6,  y: -3, propKind: 'camp_blocker', action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
    { x: 7,  y: -3, propKind: 'camp_shop',    action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
    { x: 8,  y: -3, propKind: 'camp_blocker', action: 'shop', label: 'E: 🛒 Loja de Suprimentos', name: 'Loja de Suprimentos' },
    { x: 5,  y: -3, propKind: 'camp_barrels', v: 2, action: null, label: '', name: 'Barris Empilhados' },
    { x: 5,  y: -2, propKind: 'camp_barrels', v: 0, action: null, label: '', name: 'Barril da Loja' },
    { x: 9,  y: -3, propKind: 'camp_crates',  v: 1, action: null, label: '', name: 'Pilha de Caixotes' },

    // 5. Área de Descanso & Pesquisa (Sudeste: bem separada da Loja)
    { x: 7,  y: 2,  propKind: 'camp_tent',     v: 0, action: 'cabin',    label: 'E: ⛺ Barraca / Descanso', name: 'Barraca de Expedição' },
    { x: 8,  y: 2,  propKind: 'camp_blocker',  v: 0, action: 'cabin',    label: 'E: ⛺ Barraca / Descanso', name: 'Barraca de Expedição' },
    { x: 6,  y: 2,  propKind: 'camp_lamp',     v: 0, action: null,       label: '', name: 'Lampião do Acampamento' },
    { x: 5,  y: 3,  propKind: 'camp_rack',     v: 0, action: 'lab',      label: 'E: 🔬 Estante de Pesquisa', name: 'Estante de Pesquisa' },
    { x: 5,  y: 4,  propKind: 'camp_table',    v: 0, action: 'map',      label: 'E: 🗺 Mesa de Mapas', name: 'Mesa de Mapas' },
    { x: 6,  y: 3,  propKind: 'camp_bedroll',  v: 0, action: 'campfire', label: 'E: 🏕 Descansar', name: 'Saco de Dormir' },
    { x: 7,  y: 4,  propKind: 'camp_fire_out', v: 0, action: 'campfire', label: 'E: 🔥 Acender / Descansar', name: 'Fogueira de Campo' },
    { x: 8,  y: 4,  propKind: 'camp_bedroll',  v: 1, action: 'cabin',    label: 'E: 🎒 Kit de Expedição', name: 'Kit de Expedição' },
    { x: 9,  y: 3,  propKind: 'camp_barrels',  v: 1, action: null,       label: '', name: 'Barril de Água' },

    // 6. Pátio Central Aberto (0, 0) — Fogueira acesa, caldeirão, banco, tronco, placas e postes de lampião
    { x: 0,  y: 0,  propKind: 'camp_fire_lit', v: 0, action: 'campfire', label: 'E: 🔥 Fogueira Central', name: 'Fogueira Central' },
    { x: 1,  y: -1, propKind: 'camp_cauldron', v: 0, action: 'campfire', label: 'E: 🍲 Caldeirão / Descansar', name: 'Caldeirão de Campo' },
    { x: -2, y: 0,  propKind: 'camp_bench',    v: 0, action: 'campfire', label: 'E: 🔥 Descansar no Banco', name: 'Banco de Madeira' },
    { x: 2,  y: 0,  propKind: 'camp_log',      v: 0, action: 'campfire', label: 'E: 🔥 Descansar no Tronco', name: 'Tronco da Fogueira' },
    { x: -2, y: -2, propKind: 'camp_lamp',     v: 0, action: null,       label: '', name: 'Poste de Lampião' },
    { x: 2,  y: -2, propKind: 'camp_lamp',     v: 0, action: null,       label: '', name: 'Poste de Lampião' },
    { x: -4, y: 2,  propKind: 'camp_lamp',     v: 0, action: null,       label: '', name: 'Poste de Lampião' },
    { x: 4,  y: 2,  propKind: 'camp_lamp',     v: 0, action: null,       label: '', name: 'Poste de Lampião' },
    { x: -2, y: 2,  propKind: 'camp_sign',     v: 0, action: 'sign',     label: 'E: Placa de Boas-Vindas', name: 'Placa de Boas-Vindas' },
    { x: 3,  y: -2, propKind: 'camp_sign',     v: 1, action: 'sign',     label: 'E: Mural de Avisos', name: 'Mural de Avisos' },

    // 7. Terminal do Cercado Natural (ao lado esquerdo do cercado sul)
    { x: -4, y: 4,  tile: 8, action: 'storage', label: 'E: Cercado', name: 'Terminal do Cercado' }
  ];

  // Fontes fixas de luz noturna da Vila (fogueira, caldeirão, postes de lampião e janelas das 4 construções)
  const CAMP_NIGHT_LIGHTS = [
    { x: 0.5,  y: 0.4,  r: 148, str: 0.96, glowR: 88,  rgb: [255, 168, 66],  alpha: 0.36, flicker: true },  // Fogueira Central
    { x: 1.5,  y: -0.6, r: 86,  str: 0.84, glowR: 48,  rgb: [255, 174, 72],  alpha: 0.28, flicker: true },  // Caldeirão
    { x: -1.8, y: -2.2, r: 112, str: 0.90, glowR: 64,  rgb: [255, 214, 118], alpha: 0.28, flicker: false }, // Lampião NW
    { x: 2.2,  y: -2.2, r: 112, str: 0.90, glowR: 64,  rgb: [255, 214, 118], alpha: 0.28, flicker: false }, // Lampião NE
    { x: -3.8, y: 1.8,  r: 110, str: 0.88, glowR: 62,  rgb: [255, 214, 118], alpha: 0.26, flicker: false }, // Lampião SW
    { x: 4.2,  y: 1.8,  r: 110, str: 0.88, glowR: 62,  rgb: [255, 214, 118], alpha: 0.26, flicker: false }, // Lampião SE
    { x: 6.2,  y: 1.8,  r: 108, str: 0.86, glowR: 60,  rgb: [255, 214, 118], alpha: 0.26, flicker: false }, // Lampião Descanso
    { x: -2.5, y: -3.2, r: 92,  str: 0.84, glowR: 54,  rgb: [255, 214, 118], alpha: 0.24, flicker: false }, // Lampião Cabana
    { x: 0.5,  y: -4.2, r: 126, str: 0.90, glowR: 76,  rgb: [255, 216, 122], alpha: 0.28, flicker: true },  // Janelas/Lampiões Cabana
    { x: -6.5, y: -3.1, r: 116, str: 0.88, glowR: 68,  rgb: [194, 244, 214], alpha: 0.24, flicker: false }, // Laboratório + Terminal
    { x: -6.5, y: 2.9,  r: 116, str: 0.88, glowR: 68,  rgb: [255, 224, 140], alpha: 0.26, flicker: false }, // Clínica
    { x: 7.5,  y: -3.1, r: 122, str: 0.90, glowR: 72,  rgb: [255, 212, 116], alpha: 0.28, flicker: false }  // Loja + Lampião
  ];

  // Equipe de apoio do Acampamento Base posicionada na frente de sua própria construção
  const CAMP_NPCS = [
    { id: 'camp_nurse',    name: 'Centro de Cura',      x: -7, y: 4,  dir: 'down', style: 'nurse',    action: 'heal', label: 'E: Curar' },
    { id: 'camp_fossil',   name: 'Dra. Helena',         x: -7, y: -2, dir: 'down', style: 'helena',   action: 'lab',  label: 'E: Dra. Helena' },
    { id: 'camp_merchant', name: 'Loja de Expedição',   x: 7,  y: -2, dir: 'down', style: 'merchant', action: 'shop', label: 'E: Loja' }
  ];

  const CAMP_STRUCT_MAP = new Map(CAMP_STRUCTURES.map((s) => [`${s.x},${s.y}`, s]));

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
    return Math.abs(tx) <= 11 && Math.abs(ty) <= 8;
  }

  // Cercado Principal Expandido (Área Natural dos Dinossauros) na parte sul da Vila, totalmente livre das construções
  // Interior caminhável: x ∈ [-3..2] (6 tiles = 192px) × y ∈ [4..6] (3 tiles = 96px) -> 18 tiles abertos
  // Portão aberto largo na borda Norte: x = -1 e x = 0 (2 tiles = 64px) voltado ao Pátio Central
  const CAMP_PEN = {
    minTileX: -3,
    maxTileX: 2,
    minTileY: 4,
    maxTileY: 6,
    gateTilesX: [-1, 0]
  };

  function isInCampPen(tx, ty) {
    return tx >= CAMP_PEN.minTileX && tx <= CAMP_PEN.maxTileX && ty >= CAMP_PEN.minTileY && ty <= CAMP_PEN.maxTileY;
  }

  function isInCampPenClearance(tx, ty) {
    return tx >= CAMP_PEN.minTileX - 1 && tx <= CAMP_PEN.maxTileX + 1 && ty >= CAMP_PEN.minTileY - 1 && ty <= CAMP_PEN.maxTileY + 2;
  }

  // Colisão exata alinhada às linhas visuais da cerca de madeira (permite entrar/sair apenas pelo vão largo do portão Norte)
  function isCampFenceEdgeBlocked(fx, fy, nx, ny) {
    const fromIn = isInCampPen(fx, fy);
    const toIn = isInCampPen(nx, ny);
    if (fromIn === toIn) return false;
    const crossingNorthGate = ((fy === CAMP_PEN.minTileY - 1 && ny === CAMP_PEN.minTileY) || (fy === CAMP_PEN.minTileY && ny === CAMP_PEN.minTileY - 1))
      && fx === nx
      && CAMP_PEN.gateTilesX.includes(fx);
    return !crossingNorthGate;
  }

  function getWorldSeed() {
    return (state && typeof state.worldSeed === 'number') ? state.worldSeed : 133742;
  }

  function getBiomeAt(tx, ty) {
    if (isInCampBounds(tx, ty)) return 'camp';
    const seed = getWorldSeed();
    const dist = Math.hypot(tx, ty);
    const moisture = fbm2D(tx * 0.016, ty * 0.016, seed + 101, 3);
    const heat = fbm2D(tx * 0.014, ty * 0.014, seed + 307, 3);

    // Campos Abertos / Pradarias amplas ao redor do Acampamento (0, 0)
    if (dist < 30) {
      return moisture > 0.72 ? 'forest' : 'meadow';
    }
    // Biomas extremos raros e distantes (expedições de alto risco/recompensa)
    if (dist >= 72 && heat > 0.67) return 'volcano';
    if (dist >= 72 && heat < 0.34) return 'snow';

    // Biomas intermediários cercados por Campos Abertos amplos
    if (dist >= 34 && heat > 0.60) return 'canyon';
    if (dist >= 28 && moisture > 0.65) return 'swamp';
    if (moisture > 0.59) return 'forest';
    return 'meadow';
  }

  function getBiomeDefAt(tx, ty) {
    return BIOME_DEFS[getBiomeAt(tx, ty)] || BIOME_DEFS.meadow;
  }

  // Amostra pura (sem recursão) para saber se (tx, ty) faz parte do campo de água (rio ou lago)
  function sampleWaterMask(tx, ty, seed) {
    if (isInCampBounds(tx, ty) || isInCampPenClearance(tx, ty)) return { water: false, river: false, lake: false, frozen: false };
    const dist = Math.hypot(tx, ty);
    if (dist < 14.5) return { water: false, river: false, lake: false, frozen: false };
    const biome = getBiomeAt(tx, ty);
    if (biome === 'volcano') return { water: false, river: false, lake: false, frozen: false };
    const riverField = fbm2D(tx * 0.024, ty * 0.024, seed + 701, 3);
    const riverBand = Math.abs(riverField - 0.5) * 2;
    const lakeNoise = fbm2D(tx * 0.044, ty * 0.044, seed + 503, 2);
    const river = riverBand < 0.112;
    const lake = biome !== 'canyon' && lakeNoise > 0.752;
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

  // Verifica se (tx, ty) pertence a um estreito de rio entre 2 e 6 tiles ligando exatamente duas margens de terra firme
  function isValidNarrowBridgeSpan(tx, ty, vertical, seed) {
    const dx = vertical ? 0 : 1;
    const dy = vertical ? 1 : 0;
    let neg = 0;
    let pos = 0;
    let foundNegBank = false;
    let foundPosBank = false;
    for (let s = 1; s <= 7; s++) {
      const m = sampleWaterMask(tx - dx * s, ty - dy * s, seed);
      if (m.lake) return false;
      if (!m.water) { foundNegBank = true; break; }
      neg += 1;
    }
    for (let s = 1; s <= 7; s++) {
      const m = sampleWaterMask(tx + dx * s, ty + dy * s, seed);
      if (m.lake) return false;
      if (!m.water) { foundPosBank = true; break; }
      pos += 1;
    }
    if (!foundNegBank || !foundPosBank) return false;
    const span = neg + pos + 1;
    return span >= 2 && span <= 6;
  }

  /* ---- Profundidade 2.5D: Montanhas Multi-Nível (1, 2 e 3 tiles), Patamares Arredondados e Escadas Largas (2–3 tiles) ---- */
  function isFlatProtectedForPlateau(tx, ty, seed) {
    if (Math.hypot(tx, ty) < 20.5) return true; // Protege toda a Vila do Acampamento Base (0,0), estradas e Cercado
    const biome = getBiomeAt(tx, ty);
    if (biome === 'camp' || biome === 'swamp') return true;
    if (biome === 'volcano') {
      const lavaPool = fbm2D(tx * 0.165, ty * 0.165, seed + 887, 2);
      if (lavaPool > 0.72) return true;
    } else {
      const riverField = fbm2D(tx * 0.024, ty * 0.024, seed + 701, 3);
      const riverBand = Math.abs(riverField - 0.5) * 2;
      if (riverBand < 0.19) return true; // Protege rios, margens e pontes
      if (biome !== 'canyon') {
        const lakeNoise = fbm2D(tx * 0.044, ty * 0.044, seed + 503, 2);
        if (lakeNoise > 0.69) return true; // Protege lagos e margens
      }
      if (biome === 'meadow') {
        const trailField = fbm2D(tx * 0.032, ty * 0.032, seed + 1237, 2);
        if (Math.abs(trailField - 0.5) < 0.048) return true; // Protege trilhas principais
      }
    }
    return false;
  }

  function getRawPlateauHeight(tx, ty, seed) {
    if (isFlatProtectedForPlateau(tx, ty, seed)) return 0;
    const biome = getBiomeAt(tx, ty);
    // Ruído suave em escala larga gerando platôs baixos (1), médios (2) e montanhas/cumes de 3 níveis (3)!
    const elevN = fbm2D(tx * 0.044, ty * 0.044, seed + 619, 3);
    const t1 = (biome === 'canyon' || biome === 'volcano') ? 0.566 : biome === 'snow' ? 0.578 : 0.588;
    if (elevN <= t1) return 0;
    const t2 = t1 + 0.068;
    const t3 = t2 + 0.062;
    if (elevN > t3) return 3;
    if (elevN > t2) return 2;
    return 1;
  }

  // Altura efetiva do terreno em 4 níveis (0 = base, 1 = patamar 1, 2 = patamar 2, 3 = cume), eliminando pilares e bicos finos de 1 tile
  function getPlateauHeightAt(tx, ty, seed) {
    let h = getRawPlateauHeight(tx, ty, seed);
    if (h === 0) return 0;
    // Garante massa orgânica arredondada em cada andar (>= 2 vizinhos cardeais e largura horizontal >= 2 para sempre caber rampa de 2–3 tiles!)
    for (let lvl = h; lvl >= 1; lvl--) {
      const hasL = getRawPlateauHeight(tx - 1, ty, seed) >= lvl;
      const hasR = getRawPlateauHeight(tx + 1, ty, seed) >= lvl;
      const hasU = getRawPlateauHeight(tx, ty - 1, seed) >= lvl;
      const hasD = getRawPlateauHeight(tx, ty + 1, seed) >= lvl;
      const nCount = (hasL ? 1 : 0) + (hasR ? 1 : 0) + (hasU ? 1 : 0) + (hasD ? 1 : 0);
      if (nCount >= 2 && (hasL || hasR)) {
        h = lvl;
        break;
      }
      h = lvl - 1;
    }
    if (h === 0) return 0;
    // Em faces sul íngremes, promove falésias dramáticas de 2 e 3 tiles de altura direta; fora delas mantém terraços escalonados arredondados (1–3 níveis)!
    const steepZone = valueNoise2D(tx * 0.046, ty * 0.046, seed + 1409) > 0.53;
    if (steepZone && h < 3) {
      const hN1 = getRawPlateauHeight(tx, ty - 1, seed);
      const hN2 = getRawPlateauHeight(tx, ty - 2, seed);
      const hN3 = getRawPlateauHeight(tx, ty - 3, seed);
      if (hN1 === 3 || hN2 === 3 || hN3 === 3) return 0; // Cria falésias verticais imponentes de 3 tiles!
      if (h === 1 && (hN1 === 2 || hN2 === 2)) return 0; // Cria falésias verticais de 2 tiles!
    }
    // Nunca deixa uma queda de penhasco invadir rio/estrada/vila imediatamente ao sul
    if (getRawPlateauHeight(tx, ty + 1, seed) === 0 && isFlatProtectedForPlateau(tx, ty + 1, seed)) return 0;
    if (h >= 2 && getRawPlateauHeight(tx, ty + 1, seed) < h && isFlatProtectedForPlateau(tx, ty + 2, seed)) h = Math.min(h, 1);
    return h;
  }

  // Cache determinístico de rampas multi-lado por célula e componentes já planejados (60 FPS estáveis!)
  const plateauStairCache = new Map();    // `${seed}:cell:${tx},${ty}` -> { dir, width, edge, part, wallRows, topElev, baseElev, biome }
  const plateauCompDoneCache = new Set(); // `${seed}:${topElev}:${tx},${ty}` -> componente conexo já planejado
  const plateauCompAccessCache = new Map(); // `${seed}:${topElev}:${tx},${ty}` -> { hasStair, baseElev, exitX, exitY }

  // Calcula o vão vertical de parede gerado imediatamente abaixo de (tx, topY), retornando 1, 2 ou 3 tiles de altura
  function getCliffWallSpanAt(tx, topY, seed) {
    const topElev = getPlateauHeightAt(tx, topY, seed);
    if (topElev <= 0) return null;
    const south1Elev = getPlateauHeightAt(tx, topY + 1, seed);
    if (south1Elev >= topElev || isFlatProtectedForPlateau(tx, topY + 1, seed)) return null;

    const desiredDrop = Math.min(3, topElev - south1Elev);
    let wallRows = 1;
    let baseElev = south1Elev;

    if (desiredDrop >= 2) {
      const e2 = getPlateauHeightAt(tx, topY + 2, seed);
      if (!isFlatProtectedForPlateau(tx, topY + 2, seed) && e2 <= south1Elev) {
        wallRows = 2;
        baseElev = e2;
        if (desiredDrop >= 3) {
          const e3 = getPlateauHeightAt(tx, topY + 3, seed);
          if (!isFlatProtectedForPlateau(tx, topY + 3, seed) && e3 <= e2) {
            wallRows = 3;
            baseElev = e3;
          }
        }
      }
    }
    const exitElev = getPlateauHeightAt(tx, topY + wallRows + 1, seed);
    if (exitElev > baseElev && wallRows > 1) {
      wallRows -= 1;
      baseElev = getPlateauHeightAt(tx, topY + wallRows, seed);
    }
    return { topY, topElev, baseElev, wallRows };
  }

  // Verifica se (tx, ty) pertence a uma queda/parede vertical sul de algum platô acima (sem recursão de escadas)
  function isSouthWallFootprint(tx, ty, seed) {
    if (isFlatProtectedForPlateau(tx, ty, seed)) return false;
    const hSelf = getPlateauHeightAt(tx, ty, seed);
    for (let d = 1; d <= 3; d++) {
      const topY = ty - d;
      const span = getCliffWallSpanAt(tx, topY, seed);
      if (!span || d > span.wallRows) continue;
      if (hSelf > span.baseElev) continue;
      let blockedAbove = false;
      for (let k = 1; k < d; k++) {
        if (getPlateauHeightAt(tx, topY + k, seed) > span.baseElev || isFlatProtectedForPlateau(tx, topY + k, seed)) {
          blockedAbove = true;
          break;
        }
      }
      if (!blockedAbove) return true;
    }
    return false;
  }

  // Planeja determinísticamente as rampas de 2 ou 3 tiles de um componente conexo (elev >= topElev):
  // - Exige área mínima (>= 18 tiles e bounding box >= 4×4): platôs pequenos demais ficam sólidos sem rampa!
  // - Avalia TODOS os 4 lados (south, east, west, north) e escolhe de forma variada pela seed (e 2 lados opostos em platôs amplos!)
  function ensurePlateauComponentStairs(startX, startY, topElev, seed) {
    const compKey = `${seed}:${topElev}:${startX},${startY}`;
    if (plateauCompDoneCache.has(compKey)) return;

    if (plateauCompDoneCache.size > 24000) {
      plateauCompDoneCache.clear();
      plateauStairCache.clear();
      plateauCompAccessCache.clear();
    }

    // 1. BFS pelo componente conexo de tiles com elev >= topElev (calcula área real e dimensões do topo)
    const visited = new Set([`${startX},${startY}`]);
    const queue = [[startX, startY]];
    const compTopCells = [];
    let minX = startX, maxX = startX, minY = startY, maxY = startY;
    const southByY = new Map();
    const northByY = new Map();
    const eastByX = new Map();
    const westByX = new Map();

    const isFreeFlatCell = (x, y, expectedElev) => {
      if (isFlatProtectedForPlateau(x, y, seed)) return false;
      if (getPlateauHeightAt(x, y, seed) !== expectedElev) return false;
      const wm = sampleWaterMask(x, y, seed);
      if (wm.water || wm.frozen) return false;
      if (isSouthWallFootprint(x, y, seed)) return false;
      return true;
    };

    for (let qi = 0; qi < queue.length && visited.size < 950; qi++) {
      const [cx, cy] = queue[qi];
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      plateauCompDoneCache.add(`${seed}:${topElev}:${cx},${cy}`);

      const myH = getPlateauHeightAt(cx, cy, seed);
      if (myH === topElev) {
        compTopCells.push([cx, cy]);
        // Candidato SUL (face vertical de 1–3 tiles)
        const sp = getCliffWallSpanAt(cx, cy, seed);
        if (sp && sp.topElev === topElev) {
          const exitY = cy + sp.wallRows + 1;
          const exitElev = getPlateauHeightAt(cx, exitY, seed);
          const exitWater = sampleWaterMask(cx, exitY, seed);
          const exitProt = isFlatProtectedForPlateau(cx, exitY, seed);
          const ok = !exitProt && !exitWater.water && !exitWater.frozen && exitElev === sp.baseElev;
          if (ok) {
            if (!southByY.has(cy)) southByY.set(cy, []);
            southByY.get(cy).push({ coord: cx, sp });
          }
        }
        // Candidato LESTE (degrau lateral 1 nível: rampa em cx+1, saída em cx+2)
        if (isFreeFlatCell(cx + 1, cy, topElev - 1) && isFreeFlatCell(cx + 2, cy, topElev - 1)) {
          if (!eastByX.has(cx)) eastByX.set(cx, []);
          eastByX.get(cx).push({ coord: cy });
        }
        // Candidato OESTE (degrau lateral 1 nível: rampa em cx-1, saída em cx-2)
        if (isFreeFlatCell(cx - 1, cy, topElev - 1) && isFreeFlatCell(cx - 2, cy, topElev - 1)) {
          if (!westByX.has(cx)) westByX.set(cx, []);
          westByX.get(cx).push({ coord: cy });
        }
        // Candidato NORTE (degrau norte 1 nível: rampa em cy-1, saída em cy-2)
        if (isFreeFlatCell(cx, cy - 1, topElev - 1) && isFreeFlatCell(cx, cy - 2, topElev - 1)) {
          if (!northByY.has(cy)) northByY.set(cy, []);
          northByY.get(cy).push({ coord: cx });
        }
      }

      const nbs = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
      for (const [nx, ny] of nbs) {
        const nk = `${nx},${ny}`;
        if (visited.has(nk)) continue;
        if (getPlateauHeightAt(nx, ny, seed) >= topElev) {
          visited.add(nk);
          queue.push([nx, ny]);
        }
      }
    }

    // 2. ÁREA MÍNIMA: elevações muito pequenas (< 18 tiles ou menores que 4×4) ficam fechadas como rochas/platôs sólidos sem rampa!
    const area = visited.size;
    const spanW = maxX - minX + 1;
    const spanH = maxY - minY + 1;
    if (area < 18 || spanW < 4 || spanH < 4) {
      for (const keyXY of visited) plateauCompAccessCache.set(`${seed}:${topElev}:${keyXY}`, { hasStair: false });
      return;
    }

    // 3. Agrupa trechos contíguos de largura >= 2 em cada um dos 4 lados do perímetro
    const collectSideRuns = (mapByAxis, side) => {
      const runs = [];
      for (const [axis, list] of mapByAxis.entries()) {
        list.sort((a, b) => a.coord - b.coord);
        let i = 0;
        while (i < list.length) {
          let j = i;
          while (
            j + 1 < list.length &&
            list[j + 1].coord === list[j].coord + 1 &&
            (side !== 'south' || (list[j + 1].sp.wallRows === list[i].sp.wallRows && list[j + 1].sp.baseElev === list[i].sp.baseElev))
          ) {
            j++;
          }
          const len = j - i + 1;
          if (len >= 2) {
            runs.push({
              side,
              axis,
              start: list[i].coord,
              end: list[j].coord,
              len,
              wallRows: side === 'south' ? list[i].sp.wallRows : 1,
              baseElev: side === 'south' ? list[i].sp.baseElev : (topElev - 1)
            });
          }
          i = j + 1;
        }
      }
      return runs;
    };

    const runsBySide = {
      south: collectSideRuns(southByY, 'south'),
      east:  collectSideRuns(eastByX, 'east'),
      west:  collectSideRuns(westByX, 'west'),
      north: collectSideRuns(northByY, 'north')
    };

    // Função auxiliar para gravar uma rampa de 2 ou 3 tiles no cache (sem sobrescrever outra rampa existente)
    let firstExit = null;
    const placeRunStair = (run) => {
      const hasFrame = run.len >= 4;
      const innerL = hasFrame ? (run.start + 1) : run.start;
      const innerR = hasFrame ? (run.end - 1) : run.end;
      const avail = innerR - innerL + 1;
      if (avail < 2) return false;
      const prefer3 = avail >= 3 && hashInt2(innerL, run.axis, seed + 739 + topElev * 31) < 0.52;
      const w = (prefer3 && avail >= 3) ? 3 : 2;
      const s0 = innerL + Math.floor((avail - w) / 2);

      // Verifica se todas as células da rampa estão livres de conflito no cache
      const cellsToWrite = [];
      for (let k = 0; k < w; k++) {
        const edge = k === 0 ? 'left' : (k === w - 1 ? 'right' : 'mid');
        if (run.side === 'south') {
          const topX = s0 + k;
          const topY = run.axis;
          const biome = getBiomeAt(topX, topY);
          for (let d = 1; d <= run.wallRows; d++) {
            const part = run.wallRows === 1 ? 'single' : run.wallRows === 2 ? (d === 1 ? 'top2' : 'bot2') : (d === 1 ? 'top3' : d === 2 ? 'mid3' : 'bot3');
            const ck = `${seed}:cell:${topX},${topY + d}`;
            if (plateauStairCache.has(ck)) return false;
            cellsToWrite.push([ck, { dir: 'south', width: w, edge, part, wallRows: run.wallRows, topElev, baseElev: run.baseElev, biome }]);
          }
        } else if (run.side === 'north') {
          const rx = s0 + k;
          const ry = run.axis - 1;
          const ck = `${seed}:cell:${rx},${ry}`;
          if (plateauStairCache.has(ck)) return false;
          cellsToWrite.push([ck, { dir: 'north', width: w, edge, part: 'single', wallRows: 1, topElev, baseElev: run.baseElev, biome: getBiomeAt(rx, run.axis) }]);
        } else if (run.side === 'east') {
          const rx = run.axis + 1;
          const ry = s0 + k;
          const ck = `${seed}:cell:${rx},${ry}`;
          if (plateauStairCache.has(ck)) return false;
          cellsToWrite.push([ck, { dir: 'east', width: w, edge, part: 'single', wallRows: 1, topElev, baseElev: run.baseElev, biome: getBiomeAt(run.axis, ry) }]);
        } else if (run.side === 'west') {
          const rx = run.axis - 1;
          const ry = s0 + k;
          const ck = `${seed}:cell:${rx},${ry}`;
          if (plateauStairCache.has(ck)) return false;
          cellsToWrite.push([ck, { dir: 'west', width: w, edge, part: 'single', wallRows: 1, topElev, baseElev: run.baseElev, biome: getBiomeAt(run.axis, ry) }]);
        }
      }
      for (const [ck, info] of cellsToWrite) plateauStairCache.set(ck, info);
      if (!firstExit) {
        if (run.side === 'south') firstExit = { baseElev: run.baseElev, exitX: s0, exitY: run.axis + run.wallRows + 1 };
        else if (run.side === 'north') firstExit = { baseElev: run.baseElev, exitX: s0, exitY: run.axis - 2 };
        else if (run.side === 'east') firstExit = { baseElev: run.baseElev, exitX: run.axis + 2, exitY: s0 };
        else if (run.side === 'west') firstExit = { baseElev: run.baseElev, exitX: run.axis - 2, exitY: s0 };
      }
      return true;
    };

    // 4. Ordem de lados VARIADA deterministicamente pela seed/posição/andar (alterna entre sul, leste, oeste e norte!)
    const allSides = ['south', 'east', 'west', 'north'];
    const hRot = Math.floor(hashInt2(minX * 3 + topElev * 17, minY * 5 + topElev * 29, seed + 1607) * 4) % 4;
    const sideOrder = [0, 1, 2, 3].map((i) => allSides[(hRot + i) % 4]);

    const pickBestRunOnSide = (side) => {
      const list = runsBySide[side];
      if (!list || list.length === 0) return null;
      list.sort((a, b) => (b.len - a.len) || (a.wallRows - b.wallRows) || (a.axis - b.axis));
      return list[0];
    };

    // Coloca 1ª rampa no 1º lado disponível segundo a ordem variada; em platôs amplos (>= 55 tiles), coloca uma 2ª rampa em outro lado (preferindo o lado oposto!)
    let placedSides = [];
    for (const s of sideOrder) {
      const best = pickBestRunOnSide(s);
      if (best && placeRunStair(best)) {
        placedSides.push(s);
        break;
      }
    }
    if (area >= 55 && placedSides.length === 1) {
      const oppositeOf = { south: 'north', north: 'south', east: 'west', west: 'east' };
      const firstSide = placedSides[0];
      const secondPrefs = [oppositeOf[firstSide], ...sideOrder.filter((s) => s !== firstSide && s !== oppositeOf[firstSide])];
      for (const s of secondPrefs) {
        const best = pickBestRunOnSide(s);
        if (best && placeRunStair(best)) {
          placedSides.push(s);
          break;
        }
      }
    }

    // 5. Fallback relaxado (SOMENTE quando nenhum lado estrito funcionou em um platô válido >= 4×4):
    // permite sair em margem/trilha seca fora do Acampamento Base, garantindo 100% dos platôs válidos com rampa de 2–3 tiles!
    if (placedSides.length === 0) {
      const isDryWalkableCell = (x, y, expectedElev, allowLower = false) => {
        if (Math.hypot(x, y) < 15.5 || isInCampBounds(x, y) || isInCampPenClearance(x, y)) return false;
        const eh = getPlateauHeightAt(x, y, seed);
        if (allowLower ? (eh >= topElev) : (eh !== expectedElev)) return false;
        const wm = sampleWaterMask(x, y, seed);
        if (wm.water || wm.frozen) return false;
        if (getBiomeAt(x, y) === 'volcano') {
          const lavaPool = fbm2D(x * 0.165, y * 0.165, seed + 887, 2);
          if (lavaPool > 0.72) return false;
        }
        return true;
      };

      const relSouth = new Map();
      const relEast = new Map();
      const relWest = new Map();
      const relNorth = new Map();

      for (const [cx, cy] of compTopCells) {
        const sp = getCliffWallSpanAt(cx, cy, seed);
        if (sp && sp.topElev === topElev && isDryWalkableCell(cx, cy + sp.wallRows + 1, sp.baseElev)) {
          if (!relSouth.has(cy)) relSouth.set(cy, []);
          relSouth.get(cy).push({ coord: cx, sp });
        }
        if (isDryWalkableCell(cx + 1, cy, topElev - 1) && !isSouthWallFootprint(cx + 1, cy, seed) && isDryWalkableCell(cx + 2, cy, topElev - 1)) {
          if (!relEast.has(cx)) relEast.set(cx, []);
          relEast.get(cx).push({ coord: cy });
        }
        if (isDryWalkableCell(cx - 1, cy, topElev - 1) && !isSouthWallFootprint(cx - 1, cy, seed) && isDryWalkableCell(cx - 2, cy, topElev - 1)) {
          if (!relWest.has(cx)) relWest.set(cx, []);
          relWest.get(cx).push({ coord: cy });
        }
        if (isDryWalkableCell(cx, cy - 1, topElev - 1) && !isSouthWallFootprint(cx, cy - 1, seed) && isDryWalkableCell(cx, cy - 2, topElev - 1)) {
          if (!relNorth.has(cy)) relNorth.set(cy, []);
          relNorth.get(cy).push({ coord: cx });
        }
      }

      const relRuns = {
        south: collectSideRuns(relSouth, 'south'),
        east:  collectSideRuns(relEast, 'east'),
        west:  collectSideRuns(relWest, 'west'),
        north: collectSideRuns(relNorth, 'north')
      };

      for (const s of sideOrder) {
        const list = relRuns[s];
        if (!list || list.length === 0) continue;
        list.sort((a, b) => (b.len - a.len) || (a.wallRows - b.wallRows) || (a.axis - b.axis));
        if (placeRunStair(list[0])) {
          placedSides.push(s);
          break;
        }
      }

      // Último recurso: aceita rampa Leste/Oeste/Norte para qualquer chão seco abaixo do topo (< topElev)
      if (placedSides.length === 0) {
        const lastEast = new Map();
        const lastWest = new Map();
        const lastNorth = new Map();
        const pushLast = (map, axis, coord, baseElev) => {
          if (!map.has(axis)) map.set(axis, []);
          map.get(axis).push({ coord, sp: { wallRows: 1, baseElev } });
        };
        for (const [cx, cy] of compTopCells) {
          if (isDryWalkableCell(cx + 1, cy, topElev - 1, true) && !isSouthWallFootprint(cx + 1, cy, seed)) {
            const b1 = getPlateauHeightAt(cx + 1, cy, seed);
            if (isDryWalkableCell(cx + 2, cy, b1, true) && getPlateauHeightAt(cx + 2, cy, seed) <= b1) pushLast(lastEast, cx, cy, b1);
          }
          if (isDryWalkableCell(cx - 1, cy, topElev - 1, true) && !isSouthWallFootprint(cx - 1, cy, seed)) {
            const b1 = getPlateauHeightAt(cx - 1, cy, seed);
            if (isDryWalkableCell(cx - 2, cy, b1, true) && getPlateauHeightAt(cx - 2, cy, seed) <= b1) pushLast(lastWest, cx, cy, b1);
          }
          if (isDryWalkableCell(cx, cy - 1, topElev - 1, true) && !isSouthWallFootprint(cx, cy - 1, seed)) {
            const b1 = getPlateauHeightAt(cx, cy - 1, seed);
            if (isDryWalkableCell(cx, cy - 2, b1, true) && getPlateauHeightAt(cx, cy - 2, seed) <= b1) pushLast(lastNorth, cy, cx, b1);
          }
        }
        const lastCollect = (mapByAxis, side) => {
          const runs = [];
          for (const [axis, list] of mapByAxis.entries()) {
            list.sort((a, b) => a.coord - b.coord);
            let i = 0;
            while (i < list.length) {
              let j = i;
              while (j + 1 < list.length && list[j + 1].coord === list[j].coord + 1 && list[j + 1].sp.baseElev === list[i].sp.baseElev) j++;
              if (j - i + 1 >= 2) {
                runs.push({ side, axis, start: list[i].coord, end: list[j].coord, len: j - i + 1, wallRows: 1, baseElev: list[i].sp.baseElev });
              }
              i = j + 1;
            }
          }
          return runs;
        };
        const lastRuns = {
          east: lastCollect(lastEast, 'east'),
          west: lastCollect(lastWest, 'west'),
          north: lastCollect(lastNorth, 'north')
        };
        for (const s of sideOrder) {
          if (s === 'south') continue;
          const list = lastRuns[s];
          if (!list || list.length === 0) continue;
          list.sort((a, b) => b.len - a.len);
          if (placeRunStair(list[0])) {
            placedSides.push(s);
            break;
          }
        }
      }
    }

    const accessInfo = (placedSides.length > 0 && firstExit)
      ? { hasStair: true, ...firstExit }
      : { hasStair: false };
    for (const keyXY of visited) plateauCompAccessCache.set(`${seed}:${topElev}:${keyXY}`, accessInfo);
  }

  // Verifica em cadeia se (tx, ty) em um platô elevado tem rampa acessível até o nível do solo (elev === 0)
  function isPlateauAccessibleToGround(tx, ty, seed = getWorldSeed()) {
    let cx = tx;
    let cy = ty;
    for (let depth = 0; depth < 4; depth++) {
      const h = getPlateauHeightAt(cx, cy, seed);
      if (h <= 0) return true;
      ensurePlateauComponentStairs(cx, cy, h, seed);
      const info = plateauCompAccessCache.get(`${seed}:${h}:${cx},${cy}`);
      if (!info || !info.hasStair) return false;
      if ((info.baseElev || 0) <= 0) return true;
      cx = info.exitX;
      cy = info.exitY;
    }
    return false;
  }

  function getCliffCellRole(tx, ty, seed) {
    const hSelf = getPlateauHeightAt(tx, ty, seed);
    if (!isFlatProtectedForPlateau(tx, ty, seed)) {
      // 1. Verifica se (tx, ty) faz parte de uma parede vertical sul ou escada sul (1, 2 ou 3 tiles) descendo de um patamar acima
      for (let d = 1; d <= 3; d++) {
        const topY = ty - d;
        const span = getCliffWallSpanAt(tx, topY, seed);
        if (!span || d > span.wallRows) continue;
        if (hSelf > span.baseElev) continue;
        let blockedAbove = false;
        for (let k = 1; k < d; k++) {
          if (getPlateauHeightAt(tx, topY + k, seed) > span.baseElev || isFlatProtectedForPlateau(tx, topY + k, seed)) {
            blockedAbove = true;
            break;
          }
        }
        if (blockedAbove) continue;
        ensurePlateauComponentStairs(tx, topY, span.topElev, seed);
        const stairInfo = plateauStairCache.get(`${seed}:cell:${tx},${ty}`);
        const isSouthStair = Boolean(stairInfo && stairInfo.dir === 'south');
        const part = span.wallRows === 1
          ? 'single'
          : span.wallRows === 2
            ? (d === 1 ? 'top2' : 'bot2')
            : (d === 1 ? 'top3' : d === 2 ? 'mid3' : 'bot3');
        return {
          elev: span.baseElev,
          cliffWall: !isSouthStair,
          cliffStairs: isSouthStair,
          cliffPart: part,
          wallRows: span.wallRows,
          cliffTopElev: span.topElev,
          cliffBaseElev: span.baseElev,
          cliffBiome: getBiomeAt(tx, topY),
          stairDir: isSouthStair ? 'south' : null,
          stairEdge: isSouthStair ? stairInfo.edge : null,
          stairWidth: isSouthStair ? stairInfo.width : 0
        };
      }

      // 2. Verifica se (tx, ty) é uma rampa lateral (Leste/Oeste) ou Norte ligada a um platô vizinho (movido para fora de isFlatProtectedForPlateau para suportar o fallback)
    }
    if (hSelf < 3 && Math.hypot(tx, ty) >= 15.5 && !isInCampBounds(tx, ty) && !isInCampPenClearance(tx, ty)) {
      const adjDirs = [[tx - 1, ty, 'east'], [tx + 1, ty, 'west'], [tx, ty + 1, 'north']];
      for (const [nx, ny, expectedDir] of adjDirs) {
        const nh = getPlateauHeightAt(nx, ny, seed);
        if (nh > hSelf) {
          ensurePlateauComponentStairs(nx, ny, nh, seed);
          const info = plateauStairCache.get(`${seed}:cell:${tx},${ty}`);
          if (info && info.dir === expectedDir && info.topElev === nh) {
            return {
              elev: hSelf,
              cliffWall: false,
              cliffStairs: true,
              cliffPart: 'single',
              wallRows: 1,
              cliffTopElev: info.topElev,
              cliffBaseElev: info.baseElev,
              cliffBiome: info.biome,
              stairDir: info.dir,
              stairEdge: info.edge,
              stairWidth: info.width
            };
          }
        }
      }
    }
    return {
      elev: hSelf,
      cliffWall: false,
      cliffStairs: false,
      cliffPart: null,
      wallRows: 0,
      cliffTopElev: hSelf,
      cliffBaseElev: hSelf,
      cliffBiome: null,
      stairDir: null,
      stairEdge: null,
      stairWidth: 0
    };
  }

  function isStairLandingClear(tx, ty, seed) {
    const nbs = [
      getCliffCellRole(tx, ty + 1, seed),
      getCliffCellRole(tx, ty - 1, seed),
      getCliffCellRole(tx - 1, ty, seed),
      getCliffCellRole(tx + 1, ty, seed)
    ];
    for (const r of nbs) {
      if (r && r.cliffStairs) return true;
    }
    return false;
  }

  function isElevationTransitionBlocked(fromCell, toCell) {
    if (!fromCell || !toCell) return false;
    if (fromCell.cliffStairs && toCell.cliffStairs) return false;
    if (fromCell.cliffStairs && !toCell.cliffStairs) {
      const te = toCell.elev || 0;
      return te !== (fromCell.cliffTopElev ?? 1) && te !== (fromCell.cliffBaseElev ?? 0);
    }
    if (!fromCell.cliffStairs && toCell.cliffStairs) {
      const fe = fromCell.elev || 0;
      return fe !== (toCell.cliffTopElev ?? 1) && fe !== (toCell.cliffBaseElev ?? 0);
    }
    return (fromCell.elev || 0) !== (toCell.elev || 0);
  }

  // Gera deterministicamente o terreno, colisão e objeto natural de qualquer coordenada (tx, ty)
  function sampleWorldTile(tx, ty) {
    const seed = getWorldSeed();
    const biome = getBiomeAt(tx, ty);
    const dist = Math.hypot(tx, ty);

    // 0. Interior do Cercado Expandido (Área Natural dos Dinossauros): sempre limpo e transitável
    if (isInCampPen(tx, ty)) {
      return { ground: 0, biome: 'camp', solid: false, prop: null, water: false, shallow: false };
    }

    // 1. Vila do Acampamento Base expandida centrada em (0, 0), conectada por trilhas largas e pátio central aberto
    if (isInCampBounds(tx, ty)) {
      const struct = CAMP_STRUCT_MAP.get(`${tx},${ty}`);
      const onCentralPlaza = Math.abs(tx) <= 2 && Math.abs(ty) <= 2;
      const onNSRoad = Math.abs(tx) <= 1 && ty >= -4 && ty <= 8;
      const onEWRoad = Math.abs(ty) <= 1 && tx >= -11 && tx <= 11;
      const onLabSpur = (tx >= -8 && tx <= -2 && ty === -2) || (tx >= -8 && tx <= -6 && ty === -3);
      const onShopSpur = (tx >= 2 && tx <= 8 && ty === -2) || (tx >= 6 && tx <= 8 && ty === -3);
      const onClinicSpur = (tx >= -8 && tx <= -4 && ty === 4) || (tx >= -8 && tx <= -6 && ty === 1);
      const onRestSpur = (tx >= 4 && tx <= 7 && ty === 1) || (tx >= 4 && tx <= 5 && ty >= 2 && ty <= 4);
      const onPath = onCentralPlaza || onNSRoad || onEWRoad || onLabSpur || onShopSpur || onClinicSpur || onRestSpur;
      const isBorder = Math.abs(tx) === 11 || Math.abs(ty) === 8;
      const gateOpen = Math.abs(tx) <= 1 || Math.abs(ty) <= 1;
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
        // Anel arborizado amplo em volta da vila, sem bloquear as 4 entradas nem o cercado
        const nearPenSouth = ty === 8 && tx >= -4 && tx <= 3;
        if (!nearPenSouth && ((Math.abs(tx + ty) % 3) === 0)) {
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
    if (dist < 13.8 && (Math.abs(tx) <= 1 || Math.abs(ty) <= 1)) {
      return { ground: 2, biome, solid: false, prop: null, water: false, shallow: false };
    }

    // Faixa de proteção ao redor do Cercado Expandido (impede árvores ou obstáculos colados na cerca)
    if (isInCampPenClearance(tx, ty)) {
      return { ground: 0, biome: 'meadow', solid: false, prop: null, water: false, shallow: false };
    }

    const theme = BIOME_DEFS[biome].theme;
    const rMain = hashInt2(tx, ty, seed + 419);
    const rSub  = hashInt2(tx, ty, seed + 577);

    // 2. Terras Vulcânicas: apenas poças e fendas pontuais pequenas de lava (sem lagos grandes e ZERO faixas/grades listradas!)
    if (biome === 'volcano' && dist >= 10) {
      const lavaPool = fbm2D(tx * 0.165, ty * 0.165, seed + 887, 2);
      const lavaCracks = fbm2D(tx * 0.24, ty * 0.24, seed + 911, 2);
      if (lavaPool > 0.815 || (lavaPool > 0.755 && lavaCracks > 0.83)) {
        return { ground: 14, biome, solid: true, prop: null, water: false, shallow: false, lava: true };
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
      const isLakeDeep     = biome !== 'canyon' && lakeNoise > 0.808;
      const isLakeShallow  = biome !== 'canyon' && lakeNoise > 0.752 && !isLakeDeep;
      const isLakeWater    = isLakeDeep || isLakeShallow;
      const isLakeBank     = biome !== 'canyon' && lakeNoise > 0.718;

      if (isRiverWater || isLakeWater) {
        // Pontes estreitas (2 a 6 tiles de largura) orientadas perpendicularmente ao curso do rio
        const bCell = 26;
        const bcx = Math.floor(tx / bCell);
        const bcy = Math.floor(ty / bCell);
        const hasBridgeInCell = hashInt2(bcx, bcy, seed + 839) < 0.62;
        let isNarrowBridge = false;
        let bridgeVertical = false;

        if (isRiverWater && !isLakeWater && biome !== 'snow' && hasBridgeInCell) {
          const bx = bcx * bCell + 7 + Math.floor(hashInt2(bcx, bcy, seed + 811) * 12);
          const by = bcy * bCell + 7 + Math.floor(hashInt2(bcx, bcy, seed + 823) * 12);
          // Ponte rústica SOMENTE em estreitos de 2 a 6 tiles conectando duas margens de terra firme frente a frente!
          const gx = Math.abs(fbm2D((tx + 1) * 0.024, ty * 0.024, seed + 701, 3) - fbm2D((tx - 1) * 0.024, ty * 0.024, seed + 701, 3));
          const gy = Math.abs(fbm2D(tx * 0.024, (ty + 1) * 0.024, seed + 701, 3) - fbm2D(tx * 0.024, (ty - 1) * 0.024, seed + 701, 3));
          if (gx >= gy) {
            if (ty === by && isValidNarrowBridgeSpan(tx, ty, false, seed)) {
              isNarrowBridge = true;
              bridgeVertical = false;
            }
          } else {
            if (tx === bx && isValidNarrowBridgeSpan(tx, ty, true, seed)) {
              isNarrowBridge = true;
              bridgeVertical = true;
            }
          }
        }

        if (isNarrowBridge) {
          return { ground: bridgeVertical ? 31 : 6, biome, solid: false, prop: null, water: false, shallow: false };
        }

        // Na Tundra Nevada, lagos e rios congelam CONTINUAMENTE formando um único corpo de gelo translúcido (zero buracos redondos!)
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
          return {
            ground: biome === 'swamp' ? 36 : 30,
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
        const waterGround = biome === 'swamp' ? 20 : 4;
        const prop = null;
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
        const bankGround = biome === 'snow' ? 33 : biome === 'swamp' ? 19 : 29; // Neve, lama úmida ou areia na margem
        const bankCliff = getCliffCellRole(tx, ty, seed);
        if (bankCliff.cliffStairs) {
          return {
            ground: bankGround, biome, solid: false, prop: null, water: false, shallow: false,
            elev: bankCliff.cliffBaseElev || 0, cliffWall: false, cliffStairs: true,
            cliffPart: bankCliff.cliffPart, cliffBiome: bankCliff.cliffBiome || biome,
            cliffTopElev: bankCliff.cliffTopElev, cliffBaseElev: bankCliff.cliffBaseElev,
            wallRows: bankCliff.wallRows,
            stairDir: bankCliff.stairDir || 'south',
            stairEdge: bankCliff.stairEdge || 'mid',
            stairWidth: bankCliff.stairWidth || 2
          };
        }
        if (isStairLandingClear(tx, ty, seed)) {
          return { ground: bankGround, biome, solid: false, prop: null, water: false, shallow: false, elev: 0 };
        }
        const bankPatch = fbm2D(tx * 0.24, ty * 0.24, seed + 1483, 2);
        let prop = null;
        let solid = false;
        const canBankTree = ((tx & 1) === 0 && (ty & 1) === 0);
        if (canBankTree && rMain < 0.068) {
          const bKind = biome === 'snow' ? 'tree_pine' : biome === 'canyon' ? 'tree_palm' : (rSub < 0.50 ? 'tree_willow' : 'tree_palm');
          prop = { kind: bKind, tx, ty, v: (rSub * 3) | 0, theme: biome === 'snow' ? 'snow' : biome === 'swamp' ? 'swamp' : theme };
          solid = true;
        } else if (biome !== 'snow' && bankPatch > 0.54 && rMain < 0.26) {
          prop = { kind: rSub < 0.62 ? 'reeds' : 'fern_ground', tx, ty, v: (rSub * 3) | 0, theme };
        } else if (rMain < 0.21) {
          // Rastros de pegadas frescas na margem ou neve
          const trackSpecies = biome === 'snow'
            ? (rSub < 0.5 ? 'Alossauro' : 'Estegossauro')
            : biome === 'canyon'
            ? (rSub < 0.5 ? 'Anquilossauro' : 'Pteranodon')
            : (rSub < 0.34 ? 'Espinossauro' : rSub < 0.67 ? 'Baryonyx' : 'Braquiossauro');
          prop = { kind: 'footprints', tx, ty, v: trackSpecies === 'Braquiossauro' ? 2 : ((rSub * 2) | 0), theme, trackSpecies };
        } else if (bankPatch > 0.44 && rMain < 0.34) {
          prop = { kind: (biome !== 'canyon' && biome !== 'volcano' && rSub > 0.55) ? 'fern_ground' : 'grass_tuft', tx, ty, v: (rSub * 3) | 0, theme };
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
    else if (biome === 'canyon') ground = 11;
    else if (biome === 'snow') ground = 33;
    else if (biome === 'volcano') ground = 13;

    // Caminhos naturais sinuosos de terra batida atravessando os Campos Abertos (meadow)
    if (biome === 'meadow' && dist >= 13.5) {
      const trailField = fbm2D(tx * 0.032, ty * 0.032, seed + 1237, 2);
      if (Math.abs(trailField - 0.5) < 0.024) {
        const trailCliff = getCliffCellRole(tx, ty, seed);
        if (trailCliff.cliffStairs) {
          return {
            ground: 2, biome, solid: false, prop: null, water: false, shallow: false,
            elev: trailCliff.cliffBaseElev || 0, cliffWall: false, cliffStairs: true,
            cliffPart: trailCliff.cliffPart, cliffBiome: trailCliff.cliffBiome || biome,
            cliffTopElev: trailCliff.cliffTopElev, cliffBaseElev: trailCliff.cliffBaseElev,
            wallRows: trailCliff.wallRows,
            stairDir: trailCliff.stairDir || 'south',
            stairEdge: trailCliff.stairEdge || 'mid',
            stairWidth: trailCliff.stairWidth || 2
          };
        }
        return { ground: 2, biome, solid: false, prop: null, water: false, shallow: false };
      }
    }

    // 4. Elevações 2.5D multi-nível (1–3 tiles): platôs transitáveis, paredes verticais de penhasco e escadas/rampas largas (2–3 tiles)
    const cliffRole = getCliffCellRole(tx, ty, seed);
    const elev = cliffRole.elev;
    if (cliffRole.cliffWall) {
      return {
        ground, biome, solid: true, prop: null, water: false, shallow: false,
        elev: cliffRole.cliffBaseElev || 0, cliffWall: true, cliffStairs: false,
        cliffPart: cliffRole.cliffPart, cliffBiome: cliffRole.cliffBiome || biome,
        cliffTopElev: cliffRole.cliffTopElev, cliffBaseElev: cliffRole.cliffBaseElev,
        wallRows: cliffRole.wallRows
      };
    }
    if (cliffRole.cliffStairs) {
      return {
        ground, biome, solid: false, prop: null, water: false, shallow: false,
        elev: cliffRole.cliffBaseElev || 0, cliffWall: false, cliffStairs: true,
        cliffPart: cliffRole.cliffPart, cliffBiome: cliffRole.cliffBiome || biome,
        cliffTopElev: cliffRole.cliffTopElev, cliffBaseElev: cliffRole.cliffBaseElev,
        wallRows: cliffRole.wallRows,
        stairDir: cliffRole.stairDir || 'south',
        stairEdge: cliffRole.stairEdge || 'mid',
        stairWidth: cliffRole.stairWidth || 2
      };
    }
    // Mantém entrada superior e saída inferior de qualquer escada natural 100% livres de obstáculos
    if (isStairLandingClear(tx, ty, seed)) {
      return { ground, biome, solid: false, prop: null, water: false, shallow: false, elev };
    }

    // 5. Cristais de âmbar RAROS e ESPARSOS apenas no solo plano transitável do Cânion (máx. 1 por área 11×11, nunca em grade nem sobre penhascos!)
    if (biome === 'canyon' && dist >= 14 && elev === 0) {
      const aCell = 11;
      const acx = Math.floor(tx / aCell);
      const acy = Math.floor(ty / aCell);
      if (hashInt2(acx, acy, seed + 919) < 0.52) {
        const ax = acx * aCell + 2 + Math.floor(hashInt2(acx, acy, seed + 929) * (aCell - 4));
        const ay = acy * aCell + 2 + Math.floor(hashInt2(acx, acy, seed + 941) * (aCell - 4));
        if (tx === ax && ty === ay) {
          const key = `${tx},${ty}`;
          const mined = isPropBrokenAt(tx, ty) || (state.minedAmber && state.minedAmber.includes(key));
          if (!mined) {
            return { ground, biome, solid: true, prop: { kind: 'amber_node', tx, ty, key }, amberKey: key, water: false, shallow: false, elev };
          }
        }
      }
    }

    // 5b. Pontos de Escavação Brilhantes (desenterrar âmbar ou suprimentos direto no solo)
    if (dist >= 10 && hashInt2(tx, ty, seed + 967) < 0.0085) {
      const key = `${tx},${ty}`;
      const dug = isPropBrokenAt(tx, ty) || (state.dugSpots && state.dugSpots.includes(key));
      if (!dug) {
        return { ground, biome, solid: false, prop: { kind: 'dig_spot', tx, ty, key, v: (rSub * 3) | 0, theme }, digKey: key, water: false, shallow: false, elev };
      }
    }

    // 5c. Ninhos com Ovos em clareiras (vigiados por um adulto da espécie do bioma)
    const cluster = fbm2D(tx * 0.11, ty * 0.11, seed + 223, 2);
    const v = (rSub * 3) | 0;
    if (dist >= 13 && biome !== 'volcano' && cluster < 0.45 && hashInt2(tx, ty, seed + 983) < 0.0055) {
      const nestPool = biome === 'forest' ? [37, 39] : biome === 'swamp' ? [17, 20] : biome === 'canyon' ? [13, 27] : [3, 11, 33];
      const guardSpeciesId = nestPool[(hashInt2(tx, ty, seed + 991) * nestPool.length) | 0];
      return { ground, biome, solid: true, prop: { kind: 'nest', tx, ty, v, theme, guardSpeciesId }, nestGuardId: guardSpeciesId, water: false, shallow: false, elev };
    }

    // 5d. Pontos de coleta natural: Frutas & Brotos de Samambaia (Pradarias e Floresta Densa)
    if (dist >= 10 && (biome === 'meadow' || biome === 'forest') && hashInt2(tx, ty, seed + 1031) < 0.020) {
      const fKey = `${tx},${ty}`;
      const taken = state.foragedSpots && state.foragedSpots.includes(fKey);
      if (!taken) {
        return {
          ground, biome, solid: false,
          prop: { kind: 'berry_bush', tx, ty, key: fKey, forageKind: 'berries', v, theme },
          forageKey: fKey, forageKind: 'berries', water: false, shallow: false, elev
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
      // Campos Abertos amplos: clareiras largas com bosques suaves e moitas orgânicas perto de troncos/trilhas
      if (canPlaceBigTree && cluster > 0.62 && rMain < 0.30) {
        const kind = rSub < 0.34 ? 'tree_leaf' : rSub < 0.60 ? 'tree_oak' : rSub < 0.84 ? 'tree_pine' : 'tree_palm';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      if (!canPlaceBigTree && (cluster > 0.56 || fernPatch > 0.62) && rMain < 0.14) {
        const bKind = rSub < 0.44 ? 'fern_ground' : rSub < 0.82 ? 'flower_bush' : 'tree_fern';
        return { ground, biome, solid: bKind === 'tree_fern', prop: { kind: bKind, tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.972) return { ground, biome, solid: true, prop: { kind: 'fallen_log', tx, ty, v, theme }, water: false, shallow: false, elev };
      if (canPlaceSparseRockOrLog && rMain > 0.946 && rMain <= 0.972 && !isPropBrokenAt(tx, ty)) return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false, elev };
      if (foliagePatch > 0.56 && rMain < 0.36) {
        const gKind = (fernPatch > 0.60 && rSub > 0.62) ? 'fern_ground' : 'grass_tuft';
        return { ground, biome, solid: false, prop: { kind: gKind, tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false, elev };
    }

    if (biome === 'snow') {
      // Tundra Pré-Histórica Nevada: pinheiros com neve, poucas rochas geladas bem espaçadas e moitas agrupadas
      if (canPlaceBigTree && cluster > 0.56 && rMain < 0.34) {
        return { ground, biome, solid: true, prop: { kind: 'tree_pine', tx, ty, v, theme: 'snow' }, water: false, shallow: false, elev };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.945 && !isPropBrokenAt(tx, ty)) return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme: 'snow' }, water: false, shallow: false, elev };
      if (foliagePatch > 0.58 && rMain < 0.28) {
        return { ground, biome, solid: false, prop: { kind: rSub > 0.72 ? 'fern_ground' : 'grass_tuft', tx, ty, v, theme: 'snow' }, water: false, shallow: false, elev };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false, elev };
    }

    if (biome === 'forest') {
      if (canPlaceBigTree && cluster > 0.45 && rMain < 0.56) {
        const kind = rSub < 0.28 ? 'tree_pine' : rSub < 0.54 ? 'tree_giant' : rSub < 0.78 ? 'tree_fern_giant' : 'tree_leaf';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      if (!canPlaceBigTree && fernPatch > 0.54 && rMain < 0.26) {
        const fKind = rSub < 0.68 ? 'fern_ground' : 'tree_fern';
        return { ground, biome, solid: fKind === 'tree_fern', prop: { kind: fKind, tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.955) return { ground, biome, solid: true, prop: { kind: 'fallen_log', tx, ty, v, theme }, water: false, shallow: false, elev };
      if (canPlaceSparseRockOrLog && rMain > 0.925 && rMain <= 0.955 && !isPropBrokenAt(tx, ty)) return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false, elev };
      if (foliagePatch > 0.52 && rMain < 0.42) {
        const gKind = (fernPatch > 0.56 && rSub > 0.48) ? 'fern_ground' : 'grass_tuft';
        return { ground, biome, solid: false, prop: { kind: gKind, tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false, elev };
    }

    if (biome === 'swamp') {
      if (canPlaceBigTree && cluster > 0.50 && rMain < 0.42) {
        const kind = rSub < 0.50 ? 'tree_willow' : rSub < 0.80 ? 'tree_palm' : 'tree_fern_giant';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v, theme }, water: false, shallow: false, elev: 0 };
      }
      if (foliagePatch > 0.56 && rMain > 0.84 && rMain <= 0.965) {
        return { ground, biome, solid: false, prop: { kind: rSub < 0.65 ? 'reeds' : 'fern_ground', tx, ty, v, theme }, water: false, shallow: false, elev: 0 };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.962) return { ground, biome, solid: true, prop: { kind: 'fallen_log', tx, ty, v, theme }, water: false, shallow: false, elev: 0 };
      if (foliagePatch > 0.52 && rMain < 0.36) {
        return { ground, biome, solid: false, prop: { kind: fernPatch > 0.55 ? 'fern_ground' : 'grass_tuft', tx, ty, v, theme }, water: false, shallow: false, elev: 0 };
      }
      return { ground, biome, solid: false, prop: null, water: false, shallow: false, elev: 0 };
    }

    if (biome === 'canyon') {
      if (canPlaceBigTree && rMain < 0.088) {
        const kind = rSub < 0.58 ? 'tree_dead' : 'tree_palm';
        return { ground, biome, solid: true, prop: { kind, tx, ty, v: kind === 'tree_dead' ? deadVar : v, theme }, water: false, shallow: false, elev };
      }
      if (rMain >= 0.088 && rMain < 0.125) {
        return { ground, biome, solid: false, prop: { kind: 'succulent', tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      if (canPlaceSparseRockOrLog && rMain > 0.944 && rMain <= 0.974 && !isPropBrokenAt(tx, ty)) {
        return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      if (rMain > 0.974 && dist >= 13 && !isPropBrokenAt(tx, ty)) {
        return { ground, biome, solid: true, prop: { kind: 'amber_rock', tx, ty, v, theme }, water: false, shallow: false, elev };
      }
      if (foliagePatch > 0.56 && rMain < 0.34) return { ground, biome, solid: false, prop: { kind: 'grass_tuft', tx, ty, v, theme }, water: false, shallow: false, elev };
      return { ground, biome, solid: false, prop: null, water: false, shallow: false, elev };
    }

    // volcano: solo basáltico caminhável amplo com 3 variações de árvores secas, suculentas e poucas rochas espaçadas
    if (canPlaceBigTree && rMain < 0.068) {
      return { ground, biome, solid: true, prop: { kind: 'tree_dead', tx, ty, v: deadVar, theme }, water: false, shallow: false, elev };
    }
    if (rMain >= 0.068 && rMain < 0.098) {
      return { ground, biome, solid: false, prop: { kind: 'succulent', tx, ty, v, theme }, water: false, shallow: false, elev };
    }
    if (canPlaceSparseRockOrLog && rMain > 0.950 && !isPropBrokenAt(tx, ty)) {
      return { ground, biome, solid: true, prop: { kind: 'boulder', tx, ty, v, theme }, water: false, shallow: false, elev };
    }
    if (foliagePatch > 0.58 && rMain < 0.28) return { ground, biome, solid: false, prop: { kind: 'grass_tuft', tx, ty, v, theme }, water: false, shallow: false, elev };
    return { ground, biome, solid: false, prop: null, water: false, shallow: false, elev };
  }

  // Comportamento ecológico da fauna no overworld
  const HERBIVORE_HERD = new Set(['triceratops', 'estegossauro', 'parassaurolofo', 'braquiossauro']);
  const PREDATOR_TERRITORIAL = new Set(['velociraptor', 'trex', 'carnotauro', 'espinossauro', 'dilofossauro', 'alossauro', 'giganotossauro']);
  const NOCTURNAL_PREDATORS = {
    near: [4, 36],   // Velociraptor Filhote, Dilofossauro Filhote
    mid:  [5, 37],   // Velociraptor Jovem, Dilofossauro Adulto
    far:  [6, 37]    // Velociraptor Alfa, Dilofossauro Adulto
  };

  // Ciclo dinâmico de Dia, Entardecer e Noite (~6 minutos = 360 segundos por ciclo completo)
  const DAY_CYCLE_DURATION = 360;
  let dayTimeOffset = 0;
  let lastHudTimePhase = '';
  let lanternManualOffCycle = null;
  let lanternAutoTriggeredCycle = null;

  function getCurrentNightCycleIndex() {
    return Math.floor(((animTick + dayTimeOffset) / DAY_CYCLE_DURATION) + 0.14);
  }

  function getTimeOfDayInfo() {
    const raw = ((animTick + dayTimeOffset) / DAY_CYCLE_DURATION + 0.14) % 1;
    const t = raw < 0 ? raw + 1 : raw;

    if (t < 0.48) {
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
    if (t < 0.66) {
      const k = Math.sin(((t - 0.48) / 0.18) * Math.PI);
      const lateDusk = Math.max(0, (t - 0.54) / 0.12);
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
    if (t < 0.92) {
      // Noite realmente escura (até 74% de opacidade) para dar propósito real à Lanterna (L) e Fogueiras
      const u = (t - 0.66) / 0.26;
      const env = u < 0.14 ? (u / 0.14) : u > 0.86 ? ((1 - u) / 0.14) : 1;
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
    const k = Math.sin(((t - 0.92) / 0.08) * Math.PI);
    const earlyDawn = Math.max(0, (0.97 - t) / 0.05);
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
    'boulder', 'amber_rock', 'amber_node', 'dig_spot', 'giant_skeleton', 'amber_crater'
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
  const WEATHER_DEFS = {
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

  const WEATHER_CLASSES = [
    'weather-clear', 'weather-rain', 'weather-drizzle', 'weather-storm',
    'weather-fog', 'weather-heat', 'weather-sandstorm', 'weather-snow',
    'weather-blizzard', 'weather-ash', 'weather-sulfur'
  ];

  const BIOME_WEATHER_POOLS = {
    camp:    ['clear', 'drizzle', 'heavy_rain', 'fog'],
    meadow:  ['clear', 'drizzle', 'heavy_rain', 'fog'],
    forest:  ['clear', 'drizzle', 'heavy_rain', 'fog'],
    swamp:   ['clear', 'fog', 'drizzle', 'heavy_rain'],
    canyon:  ['heat', 'clear', 'sandstorm'],
    snow:    ['light_snow', 'blizzard'],
    volcano: ['ashfall', 'sulfur_fog']
  };

  const WEATHER_TARGETS = {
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

  function normalizeWeatherId(id) {
    if (id === 'rain') return 'drizzle';
    return WEATHER_DEFS[id] ? id : 'clear';
  }

  const weatherState = {
    current: 'clear',
    lastBiome: 'camp',
    changeTimer: 36,
    forcedWeather: null,
    // Intensidades interpoladas suavemente (0..1)
    rainIntensity: 0,
    stormIntensity: 0,
    fogIntensity: 0,
    heatIntensity: 0,
    sandIntensity: 0,
    snowIntensity: 0,
    blizzardIntensity: 0,
    ashIntensity: 0,
    sulfurIntensity: 0,
    windIntensity: 0,
    severity: 0,
    // Relâmpago e trovão distante na Chuva Forte
    thunderTimer: 9,
    lightningFlash: 0,
    // Pools pré-alocados (zero alocação por frame)
    poolsReady: false,
    rainPool: [],
    splashPool: [],
    splashCursor: 0,
    sandPool: [],
    snowPool: [],
    ashPool: [],
    rainSplashTick: 0,
    lastHudKey: ''
  };

  let severeVignetteCanvas = null;

  function getSevereVignette() {
    if (severeVignetteCanvas && severeVignetteCanvas.width === viewW && severeVignetteCanvas.height === viewH) {
      return severeVignetteCanvas;
    }
    severeVignetteCanvas = makeOffscreen(viewW, viewH);
    const c = severeVignetteCanvas.getContext('2d');
    const cx = viewW / 2;
    const cy = viewH / 2;
    const innerR = Math.min(viewW, viewH) * 0.22;
    const outerR = Math.max(viewW, viewH) * 0.66;
    const grad = c.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(10, 14, 22, 0)');
    grad.addColorStop(0.58, 'rgba(10, 14, 22, 0.28)');
    grad.addColorStop(1, 'rgba(10, 14, 22, 0.72)');
    c.fillStyle = grad;
    c.fillRect(0, 0, viewW, viewH);
    return severeVignetteCanvas;
  }

  function ensureWeatherPools() {
    if (weatherState.poolsReady) return;
    weatherState.poolsReady = true;
    const rng = mulberry32(9091);

    for (let i = 0; i < 140; i++) {
      weatherState.rainPool.push({
        x: rng() * 960,
        y: rng() * 640,
        len: 7 + rng() * 9,
        speed: 310 + rng() * 190
      });
    }
    for (let i = 0; i < 36; i++) {
      weatherState.splashPool.push({
        active: false,
        x: 0,
        y: 0,
        t: 0,
        dur: 0.32,
        big: false
      });
    }
    for (let i = 0; i < 130; i++) {
      weatherState.sandPool.push({
        x: rng() * 960,
        y: rng() * 640,
        speed: 220 + rng() * 260,
        w: 2 + ((rng() * 5) | 0),
        h: rng() > 0.75 ? 2 : 1,
        vy: -18 + rng() * 44,
        phase: rng() * 6.28
      });
    }
    for (let i = 0; i < 150; i++) {
      weatherState.snowPool.push({
        x: rng() * 960,
        y: rng() * 640,
        speed: 44 + rng() * 64,
        size: rng() > 0.65 ? 3 : 2,
        phase: rng() * 6.28,
        drift: 14 + rng() * 26
      });
    }
    for (let i = 0; i < 90; i++) {
      weatherState.ashPool.push({
        x: rng() * 960,
        y: rng() * 640,
        speed: 22 + rng() * 36,
        ember: rng() < 0.34,
        size: rng() > 0.7 ? 2 : 1,
        phase: rng() * 6.28
      });
    }
  }

  function getWeatherStealthFactor() {
    // Redução contínua do raio de detecção auditiva dos dinossauros em climas severos/adversos
    const stormRed = weatherState.stormIntensity * 0.30;
    const sandRed = weatherState.sandIntensity * 0.34;
    const blizRed = weatherState.blizzardIntensity * 0.35;
    const drizzleRed = weatherState.rainIntensity * 0.12;
    const fogRed = weatherState.fogIntensity * 0.16;
    const snowRed = weatherState.snowIntensity * 0.10;
    const ashRed = weatherState.ashIntensity * 0.14;
    const sulfurRed = weatherState.sulfurIntensity * 0.20;
    const bestBonus = Math.max(stormRed, sandRed, blizRed, drizzleRed, fogRed, snowRed, ashRed, sulfurRed);
    return Math.max(0.62, 1 - bestBonus);
  }

  function getWeatherEnergyDrainMult() {
    // Tempestade de Areia e Nevasca drenam energia mais rápido ao correr com Shift
    const harsh = Math.max(weatherState.blizzardIntensity * 0.60, weatherState.sandIntensity * 0.55);
    const moderate = Math.max(weatherState.heatIntensity * 0.15, weatherState.ashIntensity * 0.18, weatherState.stormIntensity * 0.12);
    return 1 + Math.max(harsh, moderate);
  }

  function applyWeatherImmediate(weatherId, opts = {}) {
    const id = normalizeWeatherId(weatherId);
    weatherState.current = id;
    if (opts.force) weatherState.forcedWeather = id;
    else if (opts.force === false) weatherState.forcedWeather = null;
    if (typeof opts.changeTimer === 'number' && Number.isFinite(opts.changeTimer)) {
      weatherState.changeTimer = Math.max(4, opts.changeTimer);
    }
    if (opts.biome) weatherState.lastBiome = opts.biome;

    if (opts.instant) {
      const t = WEATHER_TARGETS[id] || WEATHER_TARGETS.clear;
      const isSwampRain = (opts.biome || weatherState.lastBiome) === 'swamp' && (id === 'heavy_rain' || id === 'drizzle');
      weatherState.rainIntensity = t.rain;
      weatherState.stormIntensity = t.storm;
      weatherState.fogIntensity = isSwampRain ? Math.max(t.fog, id === 'heavy_rain' ? 0.55 : 0.32) : t.fog;
      weatherState.heatIntensity = t.heat;
      weatherState.sandIntensity = t.sand;
      weatherState.snowIntensity = t.snow;
      weatherState.blizzardIntensity = t.blizzard;
      weatherState.ashIntensity = t.ash;
      weatherState.sulfurIntensity = t.sulfur;
      weatherState.windIntensity = t.wind;
      weatherState.severity = Math.max(t.storm, t.sand, t.blizzard);
    }
    updateHudWeatherIndicator();
  }

  function pickBiomeWeather(biome, nearWater, timeInfo) {
    const b = BIOME_WEATHER_POOLS[biome] ? biome : 'meadow';
    const seedVal = Math.sin((animTick + dayTimeOffset + 17) * 0.041 + getWorldSeed() * 0.0017) * 0.5 + 0.5;
    const roll = (seedVal * 0.55 + Math.random() * 0.45);
    const isMistHour = timeInfo && (timeInfo.phase === 'dawn' || timeInfo.phase === 'night');

    if (b === 'snow') {
      return roll > 0.66 ? 'blizzard' : 'light_snow';
    }
    if (b === 'canyon') {
      if (roll > 0.72) return 'sandstorm';
      if (roll > 0.24) return 'heat';
      return 'clear';
    }
    if (b === 'volcano') {
      return roll > 0.56 ? 'sulfur_fog' : 'ashfall';
    }
    if (b === 'swamp') {
      const wet = roll + nearWater * 0.18;
      if (wet > 0.82) return 'heavy_rain';
      if (wet > 0.58) return 'drizzle';
      if (isMistHour || roll > 0.30) return 'fog';
      return 'clear';
    }
    // camp, meadow, forest
    const wetBias = (b === 'forest' ? 0.16 : 0.06) + nearWater * 0.16;
    if (roll + wetBias > 0.88) return 'heavy_rain';
    if (roll + wetBias > 0.66) return 'drizzle';
    if (isMistHour && roll > 0.44 && b !== 'camp') return 'fog';
    return 'clear';
  }

  function measureNearWater(tx, ty) {
    let waterHits = 0;
    let total = 0;
    for (let dy = -5; dy <= 5; dy += 2) {
      for (let dx = -5; dx <= 5; dx += 2) {
        total += 1;
        const c = getWorldTileData(tx + dx, ty + dy);
        if (c && c.water) waterHits += 1;
      }
    }
    return Math.min(1, waterHits / Math.max(1, total * 0.35));
  }

  function updateHudWeatherIndicator() {
    const def = WEATHER_DEFS[weatherState.current] || WEATHER_DEFS.clear;
    const key = `${def.id}:${def.cls}`;
    if (key === weatherState.lastHudKey) return;
    weatherState.lastHudKey = key;
    const el = document.getElementById('hud-weather');
    if (!el) return;
    el.textContent = def.label;
    for (const c of WEATHER_CLASSES) el.classList.remove(c);
    el.classList.add(def.cls);
    const stealthPct = Math.round((1 - getWeatherStealthFactor()) * 100);
    el.title = def.severe
      ? `${def.label} — Clima severo: visão reduzida, furtividade +${Math.max(25, stealthPct)}%${def.drainMult > 1.2 ? ' e corrida gasta mais energia' : ''}`
      : `${def.label} — Clima dinâmico do bioma atual`;
  }

  function updateWeather(dt, biome, nearWater, timeInfo) {
    const resolvedBiome = BIOME_WEATHER_POOLS[biome] ? biome : 'meadow';
    const biomeChanged = resolvedBiome !== weatherState.lastBiome;
    weatherState.lastBiome = resolvedBiome;

    if (weatherState.forcedWeather) {
      weatherState.current = normalizeWeatherId(weatherState.forcedWeather);
    } else {
      const pool = BIOME_WEATHER_POOLS[resolvedBiome];
      weatherState.changeTimer -= dt;
      if ((biomeChanged && !pool.includes(weatherState.current)) || weatherState.changeTimer <= 0) {
        weatherState.current = pickBiomeWeather(resolvedBiome, nearWater, timeInfo);
        weatherState.changeTimer = 32 + Math.random() * 24;
      }
    }

    const t = WEATHER_TARGETS[weatherState.current] || WEATHER_TARGETS.clear;
    const swampFogBonus = resolvedBiome === 'swamp' && (weatherState.current === 'heavy_rain' || weatherState.current === 'drizzle')
      ? (weatherState.current === 'heavy_rain' ? 0.54 : 0.30)
      : 0;
    const targetFog = Math.max(t.fog, swampFogBonus);
    const lerp = Math.min(1, dt * 0.85);

    weatherState.rainIntensity += (t.rain - weatherState.rainIntensity) * lerp;
    weatherState.stormIntensity += (t.storm - weatherState.stormIntensity) * lerp;
    weatherState.fogIntensity += (targetFog - weatherState.fogIntensity) * lerp;
    weatherState.heatIntensity += (t.heat - weatherState.heatIntensity) * lerp;
    weatherState.sandIntensity += (t.sand - weatherState.sandIntensity) * lerp;
    weatherState.snowIntensity += (t.snow - weatherState.snowIntensity) * lerp;
    weatherState.blizzardIntensity += (t.blizzard - weatherState.blizzardIntensity) * lerp;
    weatherState.ashIntensity += (t.ash - weatherState.ashIntensity) * lerp;
    weatherState.sulfurIntensity += (t.sulfur - weatherState.sulfurIntensity) * lerp;
    weatherState.windIntensity += (t.wind - weatherState.windIntensity) * lerp;
    weatherState.severity = Math.max(weatherState.stormIntensity, weatherState.sandIntensity, weatherState.blizzardIntensity);

    // Trovões distantes ocasionais e clarão sutil durante Chuva Forte
    if (weatherState.lightningFlash > 0) {
      weatherState.lightningFlash = Math.max(0, weatherState.lightningFlash - dt * 2.4);
    }
    if (weatherState.stormIntensity > 0.55 && state.started && mode === 'EXPLORE') {
      weatherState.thunderTimer -= dt;
      if (weatherState.thunderTimer <= 0) {
        weatherState.thunderTimer = 8.5 + Math.random() * 11;
        weatherState.lightningFlash = 0.24;
        Sound.thunder();
      }
    }

    // Rastreia sobrevivência em Nevasca na Tundra para Missão de Campo
    if (state.started && mode === 'EXPLORE' && weatherState.blizzardIntensity > 0.55 && resolvedBiome === 'snow') {
      weatherState.blizzardSurviveSec = (weatherState.blizzardSurviveSec || 0) + dt;
      if (weatherState.blizzardSurviveSec >= 4.0) {
        progressMission('survive_blizzard', 1);
      }
    } else if (weatherState.blizzardIntensity < 0.2) {
      weatherState.blizzardSurviveSec = 0;
    }

    updateHudWeatherIndicator();
  }

  function drawWeatherOverlay(dt, timeInfo) {
    ensureWeatherPools();

    // 1. Calor seco do Cânion: ondas sutis de distorção térmica e brilho quente
    if (weatherState.heatIntensity > 0.03) {
      const h = weatherState.heatIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(255, 190, 86, ${(h * 0.09).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      for (let i = 0; i < 4; i++) {
        const y = Math.round(((i + 0.45) / 4) * viewH + Math.sin(animTick * 2.1 + i * 1.7) * 6);
        const shift = Math.round(Math.sin(animTick * 3.4 + i * 2.3) * 18);
        ctx.fillStyle = `rgba(255, 224, 150, ${(h * 0.055).toFixed(3)})`;
        ctx.fillRect(shift, y, viewW, 3);
        ctx.fillRect(-shift, y + 6, viewW, 2);
      }
      ctx.restore();
    }

    // 2. Neblina baixa (Pântano, amanhecer/noite, ou acoplada à Chuva Forte no Pântano)
    if (weatherState.fogIntensity > 0.03) {
      const f = weatherState.fogIntensity;
      ctx.save();
      ctx.fillStyle = timeInfo.phase === 'night'
        ? `rgba(162, 198, 214, ${(f * 0.14).toFixed(3)})`
        : `rgba(220, 238, 232, ${(f * 0.18).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      for (let i = 0; i < 6; i++) {
        const bandW = 240 + (i % 3) * 90;
        const mx = ((animTick * (10 + i * 3.2) + i * 173) % (viewW + bandW)) - bandW;
        const my = Math.round(((i + 0.5) / 6) * viewH + Math.sin(animTick * 0.6 + i) * 14);
        ctx.fillStyle = timeInfo.phase === 'night'
          ? `rgba(195, 224, 236, ${(f * 0.13).toFixed(3)})`
          : `rgba(240, 248, 244, ${(f * 0.17).toFixed(3)})`;
        ctx.fillRect(Math.round(mx), my, bandW, 18 + (i % 2) * 10);
        ctx.fillRect(Math.round(mx + 28), my + 5, bandW - 56, 10);
      }
      ctx.restore();
    }

    // 3. Névoa sulfurosa das Terras Vulcânicas
    if (weatherState.sulfurIntensity > 0.03) {
      const sf = weatherState.sulfurIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(148, 136, 44, ${(sf * 0.13).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      for (let i = 0; i < 5; i++) {
        const bandW = 210 + (i % 3) * 80;
        const mx = ((animTick * (8 + i * 2.5) + i * 149) % (viewW + bandW)) - bandW;
        const my = Math.round(((i + 0.4) / 5) * viewH + Math.sin(animTick * 0.8 + i) * 12);
        ctx.fillStyle = `rgba(198, 186, 76, ${(sf * 0.12).toFixed(3)})`;
        ctx.fillRect(Math.round(mx), my, bandW, 16);
      }
      ctx.restore();
    }

    // 4. Garoa leve e Chuva forte (pool reciclado + poças/ondulações + clarão de relâmpago)
    if (weatherState.rainIntensity > 0.03) {
      const r = weatherState.rainIntensity;
      const st = weatherState.stormIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(14, 28, 52, ${(r * 0.14 + st * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      const windTilt = 0.24 + st * 0.16;
      const speedMult = 1 + st * 0.42;
      const count = Math.max(16, Math.min(weatherState.rainPool.length, Math.round(weatherState.rainPool.length * (0.28 + r * 0.72))));
      ctx.strokeStyle = st > 0.4
        ? `rgba(202, 232, 255, ${(0.34 + r * 0.42).toFixed(2)})`
        : `rgba(198, 234, 255, ${(0.24 + r * 0.36).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const d = weatherState.rainPool[i];
        d.x -= d.speed * windTilt * speedMult * dt;
        d.y += d.speed * speedMult * dt;
        if (d.y > viewH + 14) {
          d.y = -10 - (i % 19);
          d.x = ((d.x + i * 53) % (viewW + 140) + (viewW + 140)) % (viewW + 140);
        }
        if (d.x < -24) d.x = viewW + 24;
        const rx = d.x | 0;
        const ry = d.y | 0;
        const len = d.len + st * 4;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - Math.round(3 + st * 3), ry + len);
      }
      ctx.stroke();

      // Pool fixo de respingos e ondulações de poças (zero alocação por frame)
      weatherState.rainSplashTick += dt * (r * 22 + st * 28);
      const spPool = weatherState.splashPool;
      while (weatherState.rainSplashTick >= 1) {
        weatherState.rainSplashTick -= 1;
        const slot = spPool[weatherState.splashCursor];
        weatherState.splashCursor = (weatherState.splashCursor + 1) % spPool.length;
        slot.active = true;
        slot.x = Math.random() * viewW;
        slot.y = Math.random() * viewH;
        slot.t = 0;
        slot.dur = 0.26 + Math.random() * 0.22;
        slot.big = st > 0.35 && Math.random() < 0.5;
      }
      for (let i = 0; i < spPool.length; i++) {
        const sp = spPool[i];
        if (!sp.active) continue;
        sp.t += dt;
        if (sp.t >= sp.dur) {
          sp.active = false;
          continue;
        }
        const u = sp.t / sp.dur;
        const rad = (sp.big ? 3.5 : 2) + u * (sp.big ? 7.5 : 4.5);
        ctx.strokeStyle = `rgba(218, 244, 255, ${(0.52 * (1 - u) * r).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(sp.x | 0, sp.y | 0, rad, Math.max(1, rad * 0.42), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (weatherState.lightningFlash > 0.01) {
        ctx.fillStyle = `rgba(232, 245, 255, ${weatherState.lightningFlash.toFixed(3)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }
      ctx.restore();
    }

    // 5. Poeira seca e Tempestade de Areia (Cânion/Âmbar)
    if (weatherState.sandIntensity > 0.03) {
      const sa = weatherState.sandIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(182, 128, 62, ${(sa * 0.26).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      // Faixas de poeira varrendo em rajadas
      if (sa > 0.25) {
        for (let i = 0; i < 4; i++) {
          const bandW = 260 + (i % 2) * 110;
          const mx = viewW - (((animTick * (140 + i * 32) + i * 211) % (viewW + bandW)));
          const my = Math.round(((i + 0.35) / 4) * viewH + Math.sin(animTick * 2.2 + i) * 16);
          ctx.fillStyle = `rgba(228, 178, 108, ${(sa * 0.14).toFixed(3)})`;
          ctx.fillRect(mx | 0, my, bandW, 18);
        }
      }

      const count = Math.max(16, Math.min(weatherState.sandPool.length, Math.round(weatherState.sandPool.length * sa)));
      const speedMult = 0.45 + sa * 1.15;
      ctx.fillStyle = `rgba(244, 206, 142, ${(0.35 + sa * 0.48).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        const g = weatherState.sandPool[i];
        g.x -= g.speed * speedMult * dt;
        g.y += (g.vy + Math.sin(animTick * 3.1 + g.phase) * 18) * dt;
        if (g.x < -12) {
          g.x = viewW + 8 + (i % 17);
          g.y = ((g.y + i * 37) % viewH + viewH) % viewH;
        }
        if (g.y < -8) g.y = viewH + 6;
        else if (g.y > viewH + 8) g.y = -6;
        const wLen = g.w + (sa > 0.55 ? 4 : 0);
        ctx.fillRect(g.x | 0, g.y | 0, wLen, g.h);
      }
      ctx.restore();
    }

    // 6. Neve leve contínua e Nevasca intensa (Tundra Nevada)
    if (weatherState.snowIntensity > 0.03) {
      const sn = weatherState.snowIntensity;
      const bz = weatherState.blizzardIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(204, 228, 250, ${(sn * 0.06 + bz * 0.22).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      const count = Math.max(24, Math.min(weatherState.snowPool.length, Math.round(weatherState.snowPool.length * (0.35 + sn * 0.65))));
      const vxBase = -22 - bz * 240;
      const vyMult = 1 + bz * 1.45;
      ctx.fillStyle = `rgba(244, 252, 255, ${(0.58 + sn * 0.34).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        const fl = weatherState.snowPool[i];
        fl.x += (vxBase + Math.sin(animTick * 1.8 + fl.phase) * fl.drift) * dt;
        fl.y += fl.speed * vyMult * dt;
        if (fl.y > viewH + 8) {
          fl.y = -6 - (i % 13);
          fl.x = ((fl.x + i * 47) % (viewW + 120) + (viewW + 120)) % (viewW + 120);
        }
        if (fl.x < -10) fl.x = viewW + 8;
        else if (fl.x > viewW + 12) fl.x = -8;
        ctx.fillRect(fl.x | 0, fl.y | 0, fl.size + (bz > 0.5 ? 1 : 0), fl.size);
      }
      ctx.restore();
    }

    // 7. Chuva de cinzas e brasas flutuantes (Terras Vulcânicas)
    if (weatherState.ashIntensity > 0.03) {
      const ash = weatherState.ashIntensity;
      ctx.save();
      ctx.fillStyle = `rgba(64, 30, 22, ${(ash * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      const count = Math.max(18, Math.min(weatherState.ashPool.length, Math.round(weatherState.ashPool.length * ash)));
      for (let i = 0; i < count; i++) {
        const a = weatherState.ashPool[i];
        a.x += (Math.sin(animTick * 1.3 + a.phase) * 20 - 12) * dt;
        a.y += (a.ember ? -a.speed * 0.85 : a.speed) * dt;
        if (a.y > viewH + 8) {
          a.y = -6;
          a.x = ((a.x + i * 41) % viewW + viewW) % viewW;
        } else if (a.y < -8) {
          a.y = viewH + 6;
          a.x = ((a.x + i * 29) % viewW + viewW) % viewW;
        }
        if (a.x < -8) a.x = viewW + 6;
        else if (a.x > viewW + 8) a.x = -6;
        if (a.ember) {
          const glow = 0.65 + 0.35 * Math.sin(animTick * 6 + a.phase);
          ctx.fillStyle = `rgba(255, 148, 52, ${(glow * ash).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(182, 174, 168, ${(0.55 * ash).toFixed(2)})`;
        }
        ctx.fillRect(a.x | 0, a.y | 0, a.size, a.size);
      }
      ctx.restore();
    }

    // 8. Redução de raio de visão em climas severos via offscreen canvas pré-renderizado
    if (weatherState.severity > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.88, weatherState.severity * 0.82);
      ctx.drawImage(getSevereVignette(), 0, 0);
      ctx.restore();
    }
  }

  /* ---- Minimapa, Mapa Expandido (M) e Marcadores de Exploração ---- */
  const MINIMAP_COLORS = {
    camp: '#B68E56',
    meadow: '#58A84E',
    forest: '#245E32',
    swamp: '#2E7A74',
    canyon: '#B88552',
    snow: '#D8EEFA',
    ice: '#8AD0E6',
    volcano: '#4D3840',
    water: '#3388B2',
    shallow: '#5DC2CC',
    lava: '#EB5E28'
  };
  const miniChunkCache = new Map();
  let minimapLastRedraw = 0;

  function recordExploredChunk(cx, cy) {
    if (!state.started) return;
    if (!Array.isArray(state.exploredChunks)) state.exploredChunks = [];
    const k = `${cx},${cy}`;
    if (!state.exploredChunks.includes(k)) {
      state.exploredChunks.push(k);
      if (state.exploredChunks.length > 600) state.exploredChunks.shift();
    }
  }

  function registerPoiMarker(type, tx, ty, label = '') {
    if (!state.started) return;
    if (!Array.isArray(state.poiMarkers)) state.poiMarkers = [];
    const key = `${type}:${tx},${ty}`;
    if (state.poiMarkers.some((m) => m.k === key)) return;
    state.poiMarkers.push({ k: key, type, x: tx, y: ty, label });
    if (state.poiMarkers.length > 260) state.poiMarkers.shift();
  }

  function removePoiMarker(type, tx, ty) {
    if (!Array.isArray(state.poiMarkers)) return;
    const key = `${type}:${tx},${ty}`;
    state.poiMarkers = state.poiMarkers.filter((m) => m.k !== key);
  }

  // Gera sprite 8×8 de um chunk (1 pixel por 2×2 tiles) para renderização ultraleve do minimapa
  function getMiniChunkCanvas(cx, cy) {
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
        mc.fillStyle = '#33140A'; mc.fillRect(mx - 4, my - 4, 8, 8);
        mc.fillStyle = '#FF8A4C'; mc.fillRect(mx - 2, my - 2, 4, 4);
        mc.fillStyle = '#FFF4A8'; mc.fillRect(mx - 1, my - 1, 2, 2);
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
    const el = document.getElementById('minimap-btn');
    if (!el) return;
    const show = state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE');
    el.classList.toggle('hidden', !show);
  }

  function renderMinimap(force = false) {
    updateMinimapVisibility();
    if (!state.started || (mode !== 'EXPLORE' && mode !== 'DIALOGUE')) return;
    if (!force && animTick - minimapLastRedraw < 0.18) return;
    minimapLastRedraw = animTick;
    drawMapOnCanvas(document.getElementById('minimap-canvas'), 3.2, false);
    const mapDialog = document.getElementById('modal-map');
    if (mapDialog && mapDialog.open) {
      drawMapOnCanvas(document.getElementById('fullmap-canvas'), 7.5, true);
    }
  }

  function openMapModal() {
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

  // Tabelas exclusivas de fauna por ecossistema/bioma (incluindo Tundra Nevada) com separação real entre Filhotes, Jovens, Adultos normais e Alfas ✦
  const WILD_POOLS = {
    near: {
      meadow:  [1, 4, 10, 24, 32],             // Filhotes dos Campos Abertos
      swamp:   [18, 34, 16, 7, 28],            // Filhotes de Rios, Lagos e Pântanos
      forest:  [36, 38, 40],                   // Filhotes da Floresta Densa
      canyon:  [12, 26, 14, 30],               // Filhotes dos Cânions de Âmbar
      snow:    [10, 26, 40, 14, 30, 7, 28],    // Filhotes adaptados ao frio (Tundra Nevada)
      volcano: [21, 43]                        // Filhotes das Terras Vulcânicas
    },
    mid: {
      meadow:  [2, 5],                         // Jovens dos Campos Abertos (Triceratops e Velociraptor)
      swamp:   [19, 8],                        // Jovens de Rios, Lagos e Pântanos (Espinossauro e Plesiossauro)
      forest:  [41, 41, 37, 39],               // Jovens e fauna madura da Floresta Densa
      canyon:  [13, 27, 15],                   // Espécies maduras dos Cânions (espécies de 2 estágios)
      snow:    [41, 8, 22, 11, 27],            // Jovens e fauna adaptada ao frio da Tundra Nevada
      volcano: [22, 45]                        // Jovens das Terras Vulcânicas (T-Rex e Giganotossauro)
    },
    far: {
      meadow:  [6, 11, 25, 33],                // Adultos normais dos Campos Abertos (sem Alfas)
      swamp:   [35, 17, 9, 29],                // Adultos normais de Rios, Lagos e Pântanos
      forest:  [37, 39],                       // Adultos normais da Floresta Densa
      canyon:  [13, 27, 15],                   // Adultos normais dos Cânions
      snow:    [11, 27, 15, 9, 29],            // Adultos normais da Tundra Nevada
      volcano: [22, 45]                        // Jovens robustos das Terras Vulcânicas (Alfas ficam apenas no pool alfa)
    },
    alfa: {
      meadow:  [3],                            // Triceratops Alfa
      swamp:   [20],                           // Espinossauro Alfa
      forest:  [42],                           // Alossauro Alfa
      canyon:  [31],                           // Quetzalcoatlus Alfa
      snow:    [42, 31, 23],                   // Alfas glaciais de alto risco (Alossauro, Quetzalcoatlus, T-Rex)
      volcano: [23, 44, 46]                    // Alfas vulcânicos (T-Rex, Carnotauro, Giganotossauro)
    }
  };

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
    'tree_palm', 'tree_leaf', 'tree_broad', 'tree_oak', 'tree_pine',
    'tree_willow', 'tree_giant', 'tree_fern_giant', 'tree_fern', 'tree_dead'
  ]);
  const SOLID_OBJECT_PROPS = new Set([
    'boulder', 'amber_rock', 'amber_node', 'fallen_log', 'nest', 'struct', 'river_rock',
    'ancient_ruins', 'giant_skeleton', 'meteor_crater',
    'camp_cabin', 'camp_clinic', 'camp_lab', 'camp_shop', 'camp_tent', 'camp_blocker',
    'camp_table', 'camp_crates', 'camp_rack', 'camp_bench',
    'camp_fire_lit', 'camp_fire_out', 'camp_cauldron', 'camp_log', 'camp_stump',
    'camp_barrels', 'camp_sign', 'camp_bedroll', 'camp_lamp'
  ]);
  const WALKABLE_LOW_FLORA = new Set([
    'succulent', 'flower_bush', 'berry_bush', 'grass_tuft', 'fern_ground', 'reeds', 'stump', 'footprints', 'dig_spot', 'fish_spot',
    'hot_spring', 'amber_crater'
  ]);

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
    // Separação explícita de colisão: Água Rasa e Escadas de penhasco são transitáveis; Água Profunda, lava e paredes de penhasco bloqueiam!
    if (cell.cliffStairs) return false;
    const terrainSolid = (
      isDeepWaterCell(cell) ||
      Boolean(cell.cliffWall) ||
      cell.ground === 14 || cell.ground === 5 || cell.ground === 32 || cell.ground === 35 ||
      Boolean(cell.lava)
    );
    if (cell.prop && cell.prop.kind) {
      const k = cell.prop.kind;
      if (SOLID_TRUNK_PROPS.has(k) || SOLID_OBJECT_PROPS.has(k)) return true;
      if (WALKABLE_LOW_FLORA.has(k)) return terrainSolid;
    }
    return terrainSolid;
  }

  function clearWorldChunks() {
    chunkCache.clear();
    plateauStairCache.clear();
    plateauCompDoneCache.clear();
    miniChunkCache.clear();
  }

  function isTileSolidWorld(tx, ty) {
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

  // Pré-renderiza o terreno, transições orgânicas de borda, margens úmidas e decoração do solo (60 FPS em offscreen canvas)
  function bakeChunkCanvas(chunk, frame) {
    const pxW = CHUNK_SIZE * TILE_SIZE;
    const cv = makeOffscreen(pxW, pxW);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const ox = chunk.cx * CHUNK_SIZE;
    const oy = chunk.cy * CHUNK_SIZE;

    const neighborGround = (lx, ly) => {
      if (lx >= 0 && lx < CHUNK_SIZE && ly >= 0 && ly < CHUNK_SIZE) return chunk.cells[ly][lx];
      return sampleWorldTile(ox + lx, oy + ly);
    };

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const cell = chunk.cells[ly][lx];
        const tx = ox + lx;
        const ty = oy + ly;
        const px = lx * TILE_SIZE;
        const py = ly * TILE_SIZE;
        const v = Math.abs((tx * 17 + ty * 31) % 3);
        c.drawImage(getGroundTile(cell.ground, frame, v), px, py);

        // 0. Variação orgânica contínua de luz solar dourada e sombra de nuvem (elimina sensação de grade repetitiva)
        if (!cell.water && cell.ground !== 14) {
          const sunPatch = fbm2D(tx * 0.13, ty * 0.13, getWorldSeed() + 311, 2);
          if (sunPatch > 0.57) {
            const a = Math.min(0.14, (sunPatch - 0.57) * 0.42);
            c.fillStyle = `rgba(255, 226, 128, ${a.toFixed(3)})`;
            c.fillRect(px, py, 32, 32);
          } else if (sunPatch < 0.41) {
            const a = Math.min(0.15, (0.41 - sunPatch) * 0.45);
            c.fillStyle = `rgba(18, 36, 20, ${a.toFixed(3)})`;
            c.fillRect(px, py, 32, 32);
          }
        }

        // 1. Autotiling orgânico de 8 direções: barrancos terrosos em relevo 2.5D, espuma na água, estacas da ponte e trilhas com pedrinhas
        const nU = neighborGround(lx, ly - 1);
        const nD = neighborGround(lx, ly + 1);
        const nL = neighborGround(lx - 1, ly);
        const nR = neighborGround(lx + 1, ly);
        const nUL = neighborGround(lx - 1, ly - 1);
        const nUR = neighborGround(lx + 1, ly - 1);
        const nDL = neighborGround(lx - 1, ly + 1);
        const nDR = neighborGround(lx + 1, ly + 1);

        const isWaterOrBridge = (nb) => Boolean(nb && (nb.water || nb.ground === 34 || nb.ground === 6 || nb.ground === 31));
        const landTintOf = (nb) => {
          if (!nb) return '#759244';
          if (nb.ground === 33) return '#DAEBF5';
          if (nb.ground === 34) return '#92CFE2';
          if (nb.ground === 29) return '#B89462';
          if (nb.ground === 2) return '#A88252';
          if (nb.ground === 19) return '#3A5E47';
          if (nb.ground === 24) return '#3B6330';
          if (nb.ground === 11) return '#B28454';
          if (nb.ground === 13) return '#38343B';
          return '#6A8B3C';
        };

        // 1a. Estacas de madeira e âncoras de corda nas extremidades das pontes pênseis (4 estacas por ponte!)
        if (cell.ground === 6 || cell.ground === 31) {
          const drawBridgePost = (bx, by) => {
            c.fillStyle = 'rgba(12, 22, 16, 0.42)';
            c.fillRect(bx - 1, by + 7, 7, 3);
            c.fillStyle = '#2A170A';
            c.fillRect(bx, by, 5, 9);
            c.fillStyle = '#7A4E2A';
            c.fillRect(bx + 1, by + 1, 3, 7);
            c.fillStyle = '#BA8954';
            c.fillRect(bx + 1, by + 1, 1, 6);
            c.fillStyle = '#E0B982';
            c.fillRect(bx + 1, by + 1, 2, 1); // topo cortado da estaca
            // Nó de corda enrolado na estaca
            c.fillStyle = '#3B2512';
            c.fillRect(bx, by + 3, 5, 2);
            c.fillStyle = '#DEC08A';
            c.fillRect(bx + 1, by + 3, 3, 1);
          };
          if (cell.ground === 6) {
            if (!isWaterOrBridge(nL)) { drawBridgePost(1, 0); drawBridgePost(1, 18); }
            if (!isWaterOrBridge(nR)) { drawBridgePost(26, 0); drawBridgePost(26, 18); }
          } else {
            if (!isWaterOrBridge(nU)) { drawBridgePost(1, 1); drawBridgePost(25, 1); }
            if (!isWaterOrBridge(nD)) { drawBridgePost(1, 22); drawBridgePost(25, 22); }
          }
        } else if (cell.water || cell.ground === 34) {
          // Borda plana e orgânica para TODAS as águas e lagos congelados (zero quinas de 90° ou cortes retos!)
          const isIce = cell.ground === 34;
          const isSwamp = !isIce && cell.biome === 'swamp';
          const shoreLineCol = isIce ? 'rgba(130, 188, 214, 0.45)' : isSwamp ? '#1B2E24' : '#315D6E';
          const foamSoftCol = isIce ? 'rgba(240, 252, 255, 0.62)' : isSwamp ? 'rgba(170, 224, 202, 0.44)' : 'rgba(228, 248, 255, 0.58)';
          const wetTintFor = (nb) => {
            if (isIce) return '#C0E2F2';
            if (isSwamp) return '#273A2B';
            if (nb && (nb.ground === 0 || nb.ground === 24)) return '#4A632C';
            if (nb && nb.ground === 33) return '#B8DDF0';
            return '#886842';
          };

          // 1a-gelo. Superfície contínua translúcida + rachaduras orgânicas esparsas e únicas (em coordenadas de mundo, sem repetição!)
          if (isIce) {
            const worldSeed = getWorldSeed();
            const iceDepth = fbm2D(tx * 0.16, ty * 0.16, worldSeed + 1601, 2);
            const iceFrost = fbm2D(tx * 0.24, ty * 0.24, worldSeed + 1627, 2);
            if (iceDepth < 0.44) {
              const a = Math.min(0.20, (0.44 - iceDepth) * 0.55);
              c.fillStyle = `rgba(38, 96, 128, ${a.toFixed(3)})`;
              c.fillRect(px, py, 32, 32);
            } else if (iceFrost > 0.58) {
              const a = Math.min(0.22, (iceFrost - 0.58) * 0.58);
              c.fillStyle = `rgba(232, 248, 255, ${a.toFixed(3)})`;
              c.fillRect(px, py, 32, 32);
            }

            // Variação orgânica suave entre tiles com manchas translúcidas e rachaduras naturais esparsas
            const crackHash = hashInt2(tx, ty, worldSeed + 1657);
            if (crackHash < 0.30) {
              const crng = mulberry32((((tx * 73856093) ^ (ty * 19349663) ^ (worldSeed + 1699)) >>> 0));
              let cx0 = 6 + ((crng() * 18) | 0);
              let cy0 = 6 + ((crng() * 18) | 0);
              let dirX = crng() < 0.5 ? 1 : -1;
              let dirY = crng() < 0.5 ? 1 : -1;
              const steps = 6 + ((crng() * 8) | 0);
              for (let s = 0; s < steps; s++) {
                if (cx0 >= 2 && cx0 <= 29 && cy0 >= 2 && cy0 <= 29) {
                  c.fillStyle = 'rgba(54, 114, 144, 0.30)';
                  c.fillRect(px + cx0, py + cy0 + 1, 1, 1);
                  c.fillStyle = 'rgba(236, 251, 255, 0.58)';
                  c.fillRect(px + cx0, py + cy0, 1, 1);
                }
                // Pequena ramificação orgânica ocasional
                if (s === 3 && crng() < 0.55) {
                  let bx = cx0;
                  let by = cy0;
                  const bDirX = -dirX;
                  for (let b = 0; b < 4; b++) {
                    bx += (crng() < 0.7 ? bDirX : 0);
                    by += (crng() < 0.7 ? dirY : 0);
                    if (bx >= 2 && bx <= 29 && by >= 2 && by <= 29) {
                      c.fillStyle = 'rgba(230, 248, 255, 0.42)';
                      c.fillRect(px + bx, py + by, 1, 1);
                    }
                  }
                }
                if (crng() < 0.65) cx0 += dirX;
                if (crng() < 0.58) cy0 += dirY;
                if (crng() < 0.14) dirY = -dirY;
              }
            }
            // Cintilação cristalina discreta e esparsa (em apenas ~14% dos tiles)
            if (hashInt2(tx, ty, worldSeed + 1721) < 0.14) {
              const gx = px + 5 + ((Math.abs(tx * 19 + ty * 11 + (frame ? 3 : 0))) % 22);
              const gy = py + 5 + ((Math.abs(tx * 13 + ty * 23)) % 22);
              c.fillStyle = frame ? 'rgba(255, 255, 255, 0.72)' : 'rgba(236, 252, 255, 0.45)';
              c.fillRect(gx, gy, 2, 1);
              if (frame) c.fillRect(gx, gy - 1, 1, 3);
            }
          }

          // 1b. Transição suave (dithering + degradê) entre Água Limpa (azul) e Água do Pântano (esverdeada)
          if (!isIce) {
            const isSwampW = (nb) => Boolean(nb && nb.water && nb.biome === 'swamp');
            const blendWaterBiomeSide = (side, toSwamp) => {
              const colA = toSwamp ? 'rgba(42, 114, 96, 0.52)' : 'rgba(72, 166, 190, 0.48)';
              const colB = toSwamp ? 'rgba(54, 134, 108, 0.28)' : 'rgba(92, 188, 208, 0.25)';
              for (let i = 0; i < 32; i += 2) {
                const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
                const wave = Math.round(Math.sin(gCoord * 0.14) * 3);
                const spanA = Math.max(4, 9 + wave);
                const spanB = spanA + 6;
                for (let d = 0; d < spanB; d += 2) {
                  const dither = d < spanA ? true : (((tx + ty + (i >> 1) + (d >> 1)) & 1) === 0);
                  if (!dither) continue;
                  c.fillStyle = d < spanA ? colA : colB;
                  if (side === 'u') c.fillRect(px + i, py + d, 2, 2);
                  if (side === 'd') c.fillRect(px + i, py + 30 - d, 2, 2);
                  if (side === 'l') c.fillRect(px + d, py + i, 2, 2);
                  if (side === 'r') c.fillRect(px + 30 - d, py + i, 2, 2);
                }
              }
            };
            const blendWaterBiomeCorner = (cxOff, cyOff, toSwamp) => {
              const col = toSwamp ? 'rgba(46, 120, 100, 0.42)' : 'rgba(78, 172, 196, 0.38)';
              const R = 14;
              c.fillStyle = col;
              for (let dy = 0; dy < R; dy += 2) {
                for (let dx = 0; dx < R; dx += 2) {
                  const dist = Math.hypot(dx, dy);
                  if (dist > R || (dist > R * 0.62 && (((dx + dy) >> 1) & 1) === 1)) continue;
                  const rx = cxOff === 0 ? px + dx : px + 30 - dx;
                  const ry = cyOff === 0 ? py + dy : py + 30 - dy;
                  c.fillRect(rx, ry, 2, 2);
                }
              }
            };
            if (nU.water && isSwampW(nU) !== isSwamp) blendWaterBiomeSide('u', isSwampW(nU));
            if (nD.water && isSwampW(nD) !== isSwamp) blendWaterBiomeSide('d', isSwampW(nD));
            if (nL.water && isSwampW(nL) !== isSwamp) blendWaterBiomeSide('l', isSwampW(nL));
            if (nR.water && isSwampW(nR) !== isSwamp) blendWaterBiomeSide('r', isSwampW(nR));
            if (nUL.water && isSwampW(nUL) !== isSwamp && (!nU.water || isSwampW(nU) === isSwamp) && (!nL.water || isSwampW(nL) === isSwamp)) blendWaterBiomeCorner(0, 0, isSwampW(nUL));
            if (nUR.water && isSwampW(nUR) !== isSwamp && (!nU.water || isSwampW(nU) === isSwamp) && (!nR.water || isSwampW(nR) === isSwamp)) blendWaterBiomeCorner(1, 0, isSwampW(nUR));
            if (nDL.water && isSwampW(nDL) !== isSwamp && (!nD.water || isSwampW(nD) === isSwamp) && (!nL.water || isSwampW(nL) === isSwamp)) blendWaterBiomeCorner(0, 1, isSwampW(nDL));
            if (nDR.water && isSwampW(nDR) !== isSwamp && (!nD.water || isSwampW(nD) === isSwamp) && (!nR.water || isSwampW(nR) === isSwamp)) blendWaterBiomeCorner(1, 1, isSwampW(nDR));

            // 1b-gelo. Gelo flutuante/quebrado + dithering suave na água aberta quando encosta em tiles de Gelo (34)
            const drawFloatingIceIntoWater = (side) => {
              for (let i = 0; i < 32; i += 2) {
                const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
                const wave = Math.round(Math.sin(gCoord * 0.17) * 2.4 + Math.cos(gCoord * 0.41) * 1.6);
                const ditherSpan = Math.max(4, 7 + wave);
                for (let d = 0; d < ditherSpan; d += 2) {
                  const dense = d < 3;
                  const keepDither = dense
                    ? (((tx + ty + (i >> 1) + (d >> 1)) & 1) === 0)
                    : (((tx * 3 + ty * 5 + (i >> 1) + (d >> 1)) % 3) === 0);
                  if (!keepDither) continue;
                  c.fillStyle = dense ? 'rgba(202, 240, 252, 0.56)' : 'rgba(182, 232, 246, 0.34)';
                  if (side === 'u') c.fillRect(px + i, py + d, 2, 2);
                  if (side === 'd') c.fillRect(px + i, py + 30 - d, 2, 2);
                  if (side === 'l') c.fillRect(px + d, py + i, 2, 2);
                  if (side === 'r') c.fillRect(px + 30 - d, py + i, 2, 2);
                }
                // Pequenas lascas/placas irregulares de gelo flutuando à deriva na água aberta
                if (((Math.abs(gCoord * 7 + tx * 13 + ty * 17)) % 9) === 0) {
                  const floeDist = Math.min(18, ditherSpan + 2 + (Math.abs(gCoord) % 6));
                  const fw = 4 + (Math.abs(gCoord >> 1) % 4);
                  const fh = 3 + (Math.abs(gCoord >> 2) % 2);
                  const fx = side === 'l' ? px + floeDist : side === 'r' ? px + 31 - floeDist - fw : px + Math.min(25, i);
                  const fy = side === 'u' ? py + floeDist : side === 'd' ? py + 31 - floeDist - fh : py + Math.min(25, i);
                  c.fillStyle = 'rgba(30, 82, 108, 0.44)';
                  c.fillRect(fx, fy + fh - 1, fw, 2);
                  c.fillStyle = '#B4E3F3';
                  c.fillRect(fx, fy, fw, fh);
                  c.fillStyle = '#EAF9FF';
                  c.fillRect(fx + 1, fy, Math.max(1, fw - 2), 1);
                }
              }
            };
            const drawFloatingIceCorner = (cxOff, cyOff) => {
              const R = 10;
              for (let dy = 0; dy < R; dy += 2) {
                for (let dx = 0; dx < R; dx += 2) {
                  const dist = Math.hypot(dx, dy);
                  if (dist > R) continue;
                  if ((((dx + dy) >> 1) & 1) !== 0) continue;
                  const rx = cxOff === 0 ? px + dx : px + 30 - dx;
                  const ry = cyOff === 0 ? py + dy : py + 30 - dy;
                  c.fillStyle = dist < R * 0.55 ? 'rgba(206, 242, 254, 0.56)' : 'rgba(182, 232, 246, 0.34)';
                  c.fillRect(rx, ry, 2, 2);
                }
              }
            };
            if (nU.ground === 34) drawFloatingIceIntoWater('u');
            if (nD.ground === 34) drawFloatingIceIntoWater('d');
            if (nL.ground === 34) drawFloatingIceIntoWater('l');
            if (nR.ground === 34) drawFloatingIceIntoWater('r');
            if (nUL.ground === 34 && nU.ground !== 34 && nL.ground !== 34) drawFloatingIceCorner(0, 0);
            if (nUR.ground === 34 && nU.ground !== 34 && nR.ground !== 34) drawFloatingIceCorner(1, 0);
            if (nDL.ground === 34 && nD.ground !== 34 && nL.ground !== 34) drawFloatingIceCorner(0, 1);
            if (nDR.ground === 34 && nD.ground !== 34 && nR.ground !== 34) drawFloatingIceCorner(1, 1);

            // Transição orgânica suave em 3 camadas + cantos convexos e côncavos amplos (R=18) onde água profunda encontra água rasa
            if (!cell.shallow) {
              const shallowFill = isSwamp ? '#448B76' : '#5EB5C5';
              const turqStrong = isSwamp ? 'rgba(66, 146, 122, 0.60)' : 'rgba(92, 188, 206, 0.58)';
              const turqMid = isSwamp ? 'rgba(66, 146, 122, 0.36)' : 'rgba(92, 188, 206, 0.34)';
              const turqSoft = isSwamp ? 'rgba(66, 146, 122, 0.16)' : 'rgba(92, 188, 206, 0.16)';
              const shU = Boolean(nU && nU.water && nU.shallow);
              const shD = Boolean(nD && nD.water && nD.shallow);
              const shL = Boolean(nL && nL.water && nL.shallow);
              const shR = Boolean(nR && nR.water && nR.shallow);
              const shUL = Boolean(nUL && nUL.water && nUL.shallow);
              const shUR = Boolean(nUR && nUR.water && nUR.shallow);
              const shDL = Boolean(nDL && nDL.water && nDL.shallow);
              const shDR = Boolean(nDR && nDR.water && nDR.shallow);
              const drawShallowGrad = (side) => {
                for (let i = 0; i < 32; i += 2) {
                  const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
                  const w1 = Math.max(4, 6 + Math.round(Math.sin(gCoord * 0.13) * 2.4 + Math.cos(gCoord * 0.27) * 1.1));
                  const w2 = w1 + 5;
                  const w3 = w2 + 5;
                  c.fillStyle = turqSoft;
                  if (side === 'u') c.fillRect(px + i, py, 2, w3);
                  if (side === 'd') c.fillRect(px + i, py + 32 - w3, 2, w3);
                  if (side === 'l') c.fillRect(px, py + i, w3, 2);
                  if (side === 'r') c.fillRect(px + 32 - w3, py + i, w3, 2);
                  c.fillStyle = turqMid;
                  if (side === 'u') c.fillRect(px + i, py, 2, w2);
                  if (side === 'd') c.fillRect(px + i, py + 32 - w2, 2, w2);
                  if (side === 'l') c.fillRect(px, py + i, w2, 2);
                  if (side === 'r') c.fillRect(px + 32 - w2, py + i, w2, 2);
                  c.fillStyle = turqStrong;
                  if (side === 'u') c.fillRect(px + i, py, 2, w1);
                  if (side === 'd') c.fillRect(px + i, py + 32 - w1, 2, w1);
                  if (side === 'l') c.fillRect(px, py + i, w1, 2);
                  if (side === 'r') c.fillRect(px + 32 - w1, py + i, w1, 2);
                }
              };
              const roundDeepCorner = (cxOff, cyOff) => {
                const R = 18;
                for (let dy = 0; dy < R; dy += 2) {
                  for (let dx = 0; dx < R; dx += 2) {
                    const wob = Math.sin(tx * 5 + ty * 3 + dx * 0.22 + dy * 0.22) * 0.7;
                    const dist = Math.hypot(R - dx, R - dy) + wob;
                    if (dist < R - 8.5) continue;
                    const rx = cxOff === 0 ? px + dx : px + 30 - dx;
                    const ry = cyOff === 0 ? py + dy : py + 30 - dy;
                    c.fillStyle = dist > R - 0.5 ? shallowFill : dist > R - 3.2 ? turqStrong : dist > R - 6.0 ? turqMid : turqSoft;
                    c.fillRect(rx, ry, 2, 2);
                  }
                }
              };
              const roundDeepInnerCorner = (cxOff, cyOff) => {
                const R = 14;
                for (let dy = 0; dy < R; dy += 2) {
                  for (let dx = 0; dx < R; dx += 2) {
                    const dist = Math.hypot(dx, dy);
                    if (dist > R) continue;
                    const rx = cxOff === 0 ? px + dx : px + 30 - dx;
                    const ry = cyOff === 0 ? py + dy : py + 30 - dy;
                    c.fillStyle = dist < R - 8.0 ? turqStrong : dist < R - 4.0 ? turqMid : turqSoft;
                    c.fillRect(rx, ry, 2, 2);
                  }
                }
              };
              if (shU) drawShallowGrad('u');
              if (shD) drawShallowGrad('d');
              if (shL) drawShallowGrad('l');
              if (shR) drawShallowGrad('r');
              if (shU && shL) roundDeepCorner(0, 0);
              if (shU && shR) roundDeepCorner(1, 0);
              if (shD && shL) roundDeepCorner(0, 1);
              if (shD && shR) roundDeepCorner(1, 1);
              if (!shU && !shL && shUL) roundDeepInnerCorner(0, 0);
              if (!shU && !shR && shUR) roundDeepInnerCorner(1, 0);
              if (!shD && !shL && shDL) roundDeepInnerCorner(0, 1);
              if (!shD && !shR && shDR) roundDeepInnerCorner(1, 1);
            }
          } else {
            // 1b-gelo-aberto. Borda irregular de gelo quebrado/flutuante onde Gelo (34) encontra Água Aberta (sem linha reta!)
            const waterTintOf = (nb) => {
              if (nb && nb.biome === 'swamp') return nb.shallow ? '#3E826E' : '#245B56';
              return (nb && nb.shallow) ? '#55AAB9' : '#3C8BA2';
            };
            const drawBrokenIceEdge = (side, nb) => {
              const wCol = waterTintOf(nb);
              const subIce = 'rgba(34, 88, 116, 0.56)';
              const rimHi = '#E8F9FF';
              const slush = 'rgba(176, 228, 244, 0.48)';
              for (let i = 0; i < 32; i += 2) {
                const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
                const d = Math.max(3, 6 + Math.round(Math.sin(gCoord * 0.15) * 2.6 + Math.cos(gCoord * 0.34) * 1.6));
                if (side === 'u') {
                  c.fillStyle = wCol;   c.fillRect(px + i, py, 2, d);
                  c.fillStyle = subIce; c.fillRect(px + i, py + d - 1, 2, 2);
                  c.fillStyle = rimHi;  c.fillRect(px + i, py + d + 1, 2, 2);
                  if ((((tx + (i >> 1)) & 1) === 0)) { c.fillStyle = slush; c.fillRect(px + i, py + d - 3, 2, 2); }
                } else if (side === 'd') {
                  c.fillStyle = wCol;   c.fillRect(px + i, py + 32 - d, 2, d);
                  c.fillStyle = subIce; c.fillRect(px + i, py + 31 - d, 2, 2);
                  c.fillStyle = rimHi;  c.fillRect(px + i, py + 29 - d, 2, 2);
                  if ((((tx + (i >> 1)) & 1) === 0)) { c.fillStyle = slush; c.fillRect(px + i, py + 33 - d, 2, 2); }
                } else if (side === 'l') {
                  c.fillStyle = wCol;   c.fillRect(px, py + i, d, 2);
                  c.fillStyle = subIce; c.fillRect(px + d - 1, py + i, 2, 2);
                  c.fillStyle = rimHi;  c.fillRect(px + d + 1, py + i, 2, 2);
                  if ((((ty + (i >> 1)) & 1) === 0)) { c.fillStyle = slush; c.fillRect(px + d - 3, py + i, 2, 2); }
                } else if (side === 'r') {
                  c.fillStyle = wCol;   c.fillRect(px + 32 - d, py + i, d, 2);
                  c.fillStyle = subIce; c.fillRect(px + 31 - d, py + i, 2, 2);
                  c.fillStyle = rimHi;  c.fillRect(px + 29 - d, py + i, 2, 2);
                  if ((((ty + (i >> 1)) & 1) === 0)) { c.fillStyle = slush; c.fillRect(px + 33 - d, py + i, 2, 2); }
                }
              }
            };
            const roundBrokenIceOuter = (cxOff, cyOff, nbRef) => {
              const R = 17;
              const wCol = waterTintOf(nbRef);
              for (let dy = 0; dy < R; dy++) {
                for (let dx = 0; dx < R; dx++) {
                  const wob = Math.sin(tx * 7 + ty * 5 + dx * 0.28 + dy * 0.24) * 1.4;
                  const dist = Math.hypot(R - dx, R - dy) + wob;
                  const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                  const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                  if (dist > R + 0.2) { c.fillStyle = wCol; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 1.3) { c.fillStyle = 'rgba(34, 88, 116, 0.52)'; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 3.0) { c.fillStyle = '#E6F8FF'; c.fillRect(rx, ry, 1, 1); }
                }
              }
            };
            const roundBrokenIceInner = (cxOff, cyOff, nbDiag) => {
              const r = 13;
              const wCol = waterTintOf(nbDiag);
              for (let dy = 0; dy < r; dy++) {
                for (let dx = 0; dx < r; dx++) {
                  const wob = Math.sin(tx * 5 + ty * 7 + dx * 0.3 + dy * 0.25) * 0.9;
                  const d = Math.hypot(dx, dy) + wob;
                  const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                  const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                  if (d < r - 3.5) { c.fillStyle = wCol; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r - 2.0) { c.fillStyle = 'rgba(34, 88, 116, 0.50)'; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r - 0.4) { c.fillStyle = '#E6F8FF'; c.fillRect(rx, ry, 1, 1); }
                }
              }
            };
            const waterU = Boolean(nU && nU.water);
            const waterD = Boolean(nD && nD.water);
            const waterL = Boolean(nL && nL.water);
            const waterR = Boolean(nR && nR.water);
            if (waterU) drawBrokenIceEdge('u', nU);
            if (waterD) drawBrokenIceEdge('d', nD);
            if (waterL) drawBrokenIceEdge('l', nL);
            if (waterR) drawBrokenIceEdge('r', nR);
            if (waterU && waterL) roundBrokenIceOuter(0, 0, nU);
            if (waterU && waterR) roundBrokenIceOuter(1, 0, nU);
            if (waterD && waterL) roundBrokenIceOuter(0, 1, nD);
            if (waterD && waterR) roundBrokenIceOuter(1, 1, nD);
            if (!waterU && !waterL && nUL && nUL.water) roundBrokenIceInner(0, 0, nUL);
            if (!waterU && !waterR && nUR && nUR.water) roundBrokenIceInner(1, 0, nUR);
            if (!waterD && !waterL && nDL && nDL.water) roundBrokenIceInner(0, 1, nDL);
            if (!waterD && !waterR && nDR && nDR.water) roundBrokenIceInner(1, 1, nDR);
          }

          // 1c. Margem plana e orgânica: para Gelo ↔ Neve/Terra usa autotiling arredondado com dithering suave de neve/geada!
          const openU = !isWaterOrBridge(nU);
          const openD = !isWaterOrBridge(nD);
          const openL = !isWaterOrBridge(nL);
          const openR = !isWaterOrBridge(nR);

          const drawOrganicShore = (side, nb) => {
            const outerCol = isIce ? (nb && nb.ground === 33 ? '#DAEBF5' : landTintOf(nb)) : landTintOf(nb);
            const wetCol = wetTintFor(nb);
            for (let i = 0; i < 32; i += 2) {
              const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
              const d = isIce
                ? Math.max(4, 7 + Math.round(Math.sin(gCoord * 0.14) * 2.4 + Math.cos(gCoord * 0.29) * 1.2))
                : Math.max(4, 6 + Math.round(Math.sin(gCoord * 0.15) * 2));
              if (isIce) {
                // Transição suave neve/terra → geada dithered → gelo translúcido (zero linha azul dura!)
                const dith1 = (((tx + ty + (i >> 1)) & 1) === 0);
                if (side === 'u') {
                  c.fillStyle = outerCol; c.fillRect(px + i, py, 2, Math.max(2, d - 3));
                  c.fillStyle = wetCol;   c.fillRect(px + i, py + d - 3, 2, 3);
                  if (dith1) { c.fillStyle = foamSoftCol; c.fillRect(px + i, py + d, 2, 2); }
                  else { c.fillStyle = 'rgba(182, 226, 244, 0.45)'; c.fillRect(px + i, py + d, 2, 2); }
                  if (!dith1) { c.fillStyle = 'rgba(218, 242, 252, 0.34)'; c.fillRect(px + i, py + d + 2, 2, 2); }
                } else if (side === 'd') {
                  c.fillStyle = outerCol; c.fillRect(px + i, py + 32 - Math.max(2, d - 3), 2, Math.max(2, d - 3));
                  c.fillStyle = wetCol;   c.fillRect(px + i, py + 32 - d, 2, 3);
                  if (dith1) { c.fillStyle = foamSoftCol; c.fillRect(px + i, py + 30 - d, 2, 2); }
                  else { c.fillStyle = 'rgba(182, 226, 244, 0.45)'; c.fillRect(px + i, py + 30 - d, 2, 2); }
                  if (!dith1) { c.fillStyle = 'rgba(218, 242, 252, 0.34)'; c.fillRect(px + i, py + 28 - d, 2, 2); }
                } else if (side === 'l') {
                  c.fillStyle = outerCol; c.fillRect(px, py + i, Math.max(2, d - 3), 2);
                  c.fillStyle = wetCol;   c.fillRect(px + d - 3, py + i, 3, 2);
                  if (dith1) { c.fillStyle = foamSoftCol; c.fillRect(px + d, py + i, 2, 2); }
                  else { c.fillStyle = 'rgba(182, 226, 244, 0.45)'; c.fillRect(px + d, py + i, 2, 2); }
                  if (!dith1) { c.fillStyle = 'rgba(218, 242, 252, 0.34)'; c.fillRect(px + d + 2, py + i, 2, 2); }
                } else if (side === 'r') {
                  c.fillStyle = outerCol; c.fillRect(px + 32 - Math.max(2, d - 3), py + i, Math.max(2, d - 3), 2);
                  c.fillStyle = wetCol;   c.fillRect(px + 32 - d, py + i, 3, 2);
                  if (dith1) { c.fillStyle = foamSoftCol; c.fillRect(px + 30 - d, py + i, 2, 2); }
                  else { c.fillStyle = 'rgba(182, 226, 244, 0.45)'; c.fillRect(px + 30 - d, py + i, 2, 2); }
                  if (!dith1) { c.fillStyle = 'rgba(218, 242, 252, 0.34)'; c.fillRect(px + 28 - d, py + i, 2, 2); }
                }
                continue;
              }
              if (side === 'u') {
                // Transição terra → água ao norte (2.5D Ref. 3): borda orgânica + barranco + ESPUMA BRANCA CONTÍNUA + sombra gradual
                const bankCol = isSwamp ? '#2D4A32' : (nb && nb.biome === 'canyon' ? '#925A2E' : '#80522A');
                const bankDark = isSwamp ? '#16291D' : (nb && nb.biome === 'canyon' ? '#4F2B14' : '#402512');
                const bankH = Math.max(2, d - 4);
                c.fillStyle = outerCol;  c.fillRect(px + i, py, 2, bankH);
                c.fillStyle = isSwamp ? '#1F4228' : (nb && nb.biome === 'canyon' ? '#B27C44' : '#467422');
                c.fillRect(px + i, py + bankH, 2, 1);
                c.fillStyle = bankCol;   c.fillRect(px + i, py + bankH + 1, 2, 2);
                c.fillStyle = bankDark;  c.fillRect(px + i, py + bankH + 3, 2, 2);
                c.fillStyle = shoreLineCol; c.fillRect(px + i, py + bankH + 5, 2, 1);
                // Sombra escura forte logo abaixo da margem norte para profundidade imediata
                c.fillStyle = isSwamp ? 'rgba(4, 18, 14, 0.50)' : 'rgba(6, 26, 44, 0.46)';
                c.fillRect(px + i, py + bankH + 6, 2, 3);
                c.fillStyle = isSwamp ? 'rgba(4, 18, 14, 0.28)' : 'rgba(6, 26, 44, 0.26)';
                c.fillRect(px + i, py + bankH + 9, 2, 3);
                c.fillStyle = isSwamp ? 'rgba(4, 18, 14, 0.12)' : 'rgba(6, 26, 44, 0.12)';
                c.fillRect(px + i, py + bankH + 12, 2, 3);
                // Linha fina e CONTÍNUA de espuma branca acompanhando toda a borda (sem buracos!)
                const pulseH = (((tx + (i >> 1) + frame) % 5) === 0) ? 2 : 1;
                c.fillStyle = isSwamp ? 'rgba(216, 248, 232, 0.78)' : 'rgba(248, 254, 255, 0.92)';
                c.fillRect(px + i, py + bankH + 5, 2, pulseH);
              } else if (side === 'd') {
                c.fillStyle = outerCol;     c.fillRect(px + i, py + 32 - Math.max(1, d - 3), 2, Math.max(1, d - 3));
                c.fillStyle = wetCol;       c.fillRect(px + i, py + 32 - d, 2, 3);
                c.fillStyle = 'rgba(6, 26, 44, 0.24)';
                c.fillRect(px + i, py + 29 - d, 2, 2);
                c.fillStyle = shoreLineCol; c.fillRect(px + i, py + 31 - d, 2, 1);
                const pulseH = (((tx + (i >> 1) + frame) % 5) === 0) ? 2 : 1;
                c.fillStyle = isSwamp ? 'rgba(214, 246, 230, 0.72)' : 'rgba(248, 254, 255, 0.88)';
                c.fillRect(px + i, py + 31 - d - pulseH + 1, 2, pulseH);
              } else if (side === 'l') {
                c.fillStyle = outerCol;     c.fillRect(px, py + i, Math.max(1, d - 3), 2);
                c.fillStyle = wetCol;       c.fillRect(px + d - 3, py + i, 3, 2);
                c.fillStyle = 'rgba(6, 26, 44, 0.26)';
                c.fillRect(px + d + 1, py + i, 2, 2);
                c.fillStyle = shoreLineCol; c.fillRect(px + d, py + i, 1, 2);
                const pulseW = (((ty + (i >> 1) + frame) % 5) === 0) ? 2 : 1;
                c.fillStyle = isSwamp ? 'rgba(214, 246, 230, 0.72)' : 'rgba(248, 254, 255, 0.88)';
                c.fillRect(px + d, py + i, pulseW, 2);
              } else if (side === 'r') {
                c.fillStyle = outerCol;     c.fillRect(px + 32 - Math.max(1, d - 3), py + i, Math.max(1, d - 3), 2);
                c.fillStyle = wetCol;       c.fillRect(px + 32 - d, py + i, 3, 2);
                c.fillStyle = 'rgba(6, 26, 44, 0.24)';
                c.fillRect(px + 29 - d, py + i, 2, 2);
                c.fillStyle = shoreLineCol; c.fillRect(px + 31 - d, py + i, 1, 2);
                const pulseW = (((ty + (i >> 1) + frame) % 5) === 0) ? 2 : 1;
                c.fillStyle = isSwamp ? 'rgba(214, 246, 230, 0.72)' : 'rgba(248, 254, 255, 0.88)';
                c.fillRect(px + 31 - d - pulseW + 1, py + i, pulseW, 2);
              }
            }
          };
          if (openU) drawOrganicShore('u', nU);
          if (openD) drawOrganicShore('d', nD);
          if (openL) drawOrganicShore('l', nL);
          if (openR) drawOrganicShore('r', nR);

          // Cantos externos arredondados (R=16) — com dithering de neve/geada no gelo e zero quinas de 90°!
          const roundShoreOuter = (cxOff, cyOff, nbRef) => {
            const R = 16;
            const outerCol = isIce ? (nbRef && nbRef.ground === 33 ? '#DAEBF5' : landTintOf(nbRef)) : landTintOf(nbRef);
            const wetCol = wetTintFor(nbRef);
            for (let dy = 0; dy < R; dy++) {
              for (let dx = 0; dx < R; dx++) {
                const wob = Math.sin(tx * 5 + ty * 3 + dx * 0.25 + dy * 0.25) * (isIce ? 1.0 : 0.7);
                const dist = Math.hypot(R - dx, R - dy) + wob;
                const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                if (isIce) {
                  if (dist > R + 0.2) { c.fillStyle = outerCol; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 2.8) { c.fillStyle = wetCol; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 5.2 && (((rx + ry) & 1) === 0)) { c.fillStyle = foamSoftCol; c.fillRect(rx, ry, 1, 1); }
                } else {
                  if (dist > R + 0.3) { c.fillStyle = outerCol; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 2.6) { c.fillStyle = wetCol; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 4.1) { c.fillStyle = isSwamp ? 'rgba(216, 248, 232, 0.78)' : 'rgba(248, 254, 255, 0.90)'; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 5.8) { c.fillStyle = isSwamp ? 'rgba(4, 18, 14, 0.30)' : 'rgba(6, 26, 44, 0.28)'; c.fillRect(rx, ry, 1, 1); }
                }
              }
            }
          };
          if (openU && openL) roundShoreOuter(0, 0, nU);
          if (openU && openR) roundShoreOuter(1, 0, nU);
          if (openD && openL) roundShoreOuter(0, 1, nD);
          if (openD && openR) roundShoreOuter(1, 1, nD);

          // Cantos internos côncavos (2 faces são água/gelo e a diagonal é terra → curva suave r=11..12)
          const roundShoreInner = (cxOff, cyOff, nbDiag) => {
            const r = isIce ? 12 : 11;
            const outerCol = isIce ? (nbDiag && nbDiag.ground === 33 ? '#DAEBF5' : landTintOf(nbDiag)) : landTintOf(nbDiag);
            const wetCol = wetTintFor(nbDiag);
            for (let dy = 0; dy < r; dy++) {
              for (let dx = 0; dx < r; dx++) {
                const d = Math.hypot(dx, dy);
                const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                if (isIce) {
                  if (d < r - 5.6) { c.fillStyle = outerCol; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r - 2.8) { c.fillStyle = wetCol; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r && (((rx + ry) & 1) === 0)) { c.fillStyle = foamSoftCol; c.fillRect(rx, ry, 1, 1); }
                } else {
                  if (d < r - 5.4) { c.fillStyle = outerCol; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r - 2.6) { c.fillStyle = wetCol; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r - 1.1) { c.fillStyle = isSwamp ? 'rgba(216, 248, 232, 0.78)' : 'rgba(248, 254, 255, 0.90)'; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r + 0.4) { c.fillStyle = isSwamp ? 'rgba(4, 18, 14, 0.30)' : 'rgba(6, 26, 44, 0.28)'; c.fillRect(rx, ry, 1, 1); }
                }
              }
            }
          };
          if (!openU && !openL && !isWaterOrBridge(nUL)) roundShoreInner(0, 0, nUL);
          if (!openU && !openR && !isWaterOrBridge(nUR)) roundShoreInner(1, 0, nUR);
          if (!openD && !openL && !isWaterOrBridge(nDL)) roundShoreInner(0, 1, nDL);
          if (!openD && !openR && !isWaterOrBridge(nDR)) roundShoreInner(1, 1, nDR);

          // Vegetação subaquática discreta na água rasa (perto da margem, translúcida e limpa)
          if (!isIce && cell.shallow && !openU && !cell.prop) {
            const weedHash = hashInt2(tx, ty, 7907);
            if (weedHash < 0.082) {
              const wx = px + 9 + ((Math.abs(tx * 13 + ty * 7)) % 13);
              const wy = py + 12 + ((Math.abs(tx * 5 + ty * 11)) % 10);
              const sw = frame ? 1 : 0;
              c.fillStyle = isSwamp ? 'rgba(30, 84, 62, 0.44)' : 'rgba(34, 102, 86, 0.36)';
              c.fillRect(wx + sw, wy - 4, 2, 5);
              c.fillRect(wx + 3 - sw, wy - 2, 2, 4);
              c.fillRect(wx - 2, wy - 1, 2, 3);
              c.fillStyle = isSwamp ? 'rgba(84, 150, 108, 0.34)' : 'rgba(78, 162, 134, 0.32)';
              c.fillRect(wx + sw, wy - 4, 1, 2);
              c.fillRect(wx + 3 - sw, wy - 2, 1, 2);
            }
          }

          // Detalhes aquáticos limpos (ZERO pedras/blocos soltos dentro do rio; apenas ondulações sutis e vitórias-régias raras no pântano)
          if (!isIce && !openU && !openD && !openL && !openR && !cell.prop) {
            const waterDecor = hashInt2(tx, ty, 7823);
            if (!isSwamp && waterDecor < 0.032) {
              // Ondulação sutil de superfície (sem pedra submersa)
              const rx = px + 16;
              const ry = py + 16;
              c.strokeStyle = frame ? 'rgba(224, 250, 255, 0.42)' : 'rgba(224, 250, 255, 0.24)';
              c.lineWidth = 1;
              c.beginPath(); c.ellipse(rx, ry, frame ? 7.0 : 5.2, frame ? 2.6 : 2.0, 0, 0, Math.PI * 2); c.stroke();
            } else if (isSwamp && waterDecor >= 0.032 && waterDecor < 0.075) {
              // Vitória-régia ocasional apenas no pântano
              const lx = px + 16;
              const ly = py + 15;
              c.fillStyle = 'rgba(14, 48, 62, 0.32)';
              c.fillRect(lx - 4, ly, 9, 4);
              c.fillStyle = '#336E34';
              c.fillRect(lx - 4, ly - 2, 8, 5);
              c.fillStyle = '#64A84C';
              c.fillRect(lx - 3, ly - 2, 6, 3);
              c.fillStyle = '#A8D466';
              c.fillRect(lx - 2, ly - 1, 3, 1);
            }
          }
        } else if (cell.ground === 14) {
          // Poças de lava arredondadas (zero retângulos!): margem de rocha basáltica escurecida/derretida + anel incandescente
          const isLava = (nb) => Boolean(nb && nb.ground === 14);
          const basaltCol = '#38343B';
          const crustDark = '#241B20';
          const crustHot = '#5B2218';
          const magmaEdge = '#F07820';
          const magmaGlow = '#FFC94A';
          const openU = !isLava(nU);
          const openD = !isLava(nD);
          const openL = !isLava(nL);
          const openR = !isLava(nR);

          const drawLavaBank = (side) => {
            for (let i = 0; i < 32; i += 2) {
              const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
              const d = Math.max(4, 6 + Math.round(Math.sin(gCoord * 0.16) * 2));
              if (side === 'u') {
                c.fillStyle = basaltCol; c.fillRect(px + i, py, 2, Math.max(1, d - 3));
                c.fillStyle = crustDark; c.fillRect(px + i, py + d - 3, 2, 2);
                c.fillStyle = crustHot;  c.fillRect(px + i, py + d - 1, 2, 2);
                c.fillStyle = magmaEdge; c.fillRect(px + i, py + d + 1, 2, 1);
              } else if (side === 'd') {
                c.fillStyle = basaltCol; c.fillRect(px + i, py + 32 - Math.max(1, d - 3), 2, Math.max(1, d - 3));
                c.fillStyle = crustDark; c.fillRect(px + i, py + 32 - d + 1, 2, 2);
                c.fillStyle = crustHot;  c.fillRect(px + i, py + 32 - d - 1, 2, 2);
                c.fillStyle = magmaGlow; c.fillRect(px + i, py + 31 - d - 1, 2, 1);
              } else if (side === 'l') {
                c.fillStyle = basaltCol; c.fillRect(px, py + i, Math.max(1, d - 3), 2);
                c.fillStyle = crustDark; c.fillRect(px + d - 3, py + i, 2, 2);
                c.fillStyle = crustHot;  c.fillRect(px + d - 1, py + i, 2, 2);
                c.fillStyle = magmaEdge; c.fillRect(px + d + 1, py + i, 1, 2);
              } else if (side === 'r') {
                c.fillStyle = basaltCol; c.fillRect(px + 32 - Math.max(1, d - 3), py + i, Math.max(1, d - 3), 2);
                c.fillStyle = crustDark; c.fillRect(px + 32 - d + 1, py + i, 2, 2);
                c.fillStyle = crustHot;  c.fillRect(px + 32 - d - 1, py + i, 2, 2);
                c.fillStyle = magmaEdge; c.fillRect(px + 31 - d - 1, py + i, 1, 2);
              }
            }
          };
          if (openU) drawLavaBank('u');
          if (openD) drawLavaBank('d');
          if (openL) drawLavaBank('l');
          if (openR) drawLavaBank('r');

          // Cantos externos arredondados (R=16) expondo basalto vulcânico fora da curva
          const roundLavaCorner = (cxOff, cyOff) => {
            const R = 16;
            for (let dy = 0; dy < R; dy++) {
              for (let dx = 0; dx < R; dx++) {
                const wob = Math.sin(tx * 5 + ty * 3 + dx * 0.25 + dy * 0.25) * 0.7;
                const dist = Math.hypot(R - dx, R - dy) + wob;
                const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                if (dist > R + 0.2) { c.fillStyle = basaltCol; c.fillRect(rx, ry, 1, 1); }
                else if (dist > R - 1.8) { c.fillStyle = crustDark; c.fillRect(rx, ry, 1, 1); }
                else if (dist > R - 3.6) { c.fillStyle = crustHot; c.fillRect(rx, ry, 1, 1); }
                else if (dist > R - 4.8) { c.fillStyle = magmaEdge; c.fillRect(rx, ry, 1, 1); }
              }
            }
          };
          if (openU && openL) roundLavaCorner(0, 0);
          if (openU && openR) roundLavaCorner(1, 0);
          if (openD && openL) roundLavaCorner(0, 1);
          if (openD && openR) roundLavaCorner(1, 1);
        } else if (cell.cliffWall || cell.cliffStairs) {
          // Parede vertical de penhasco 2.5D multi-nível (1–3 tiles) ou Rampa/Escada natural deitada (2–3 tiles) pré-renderizada no tileCache
          const cBiome = cell.cliffBiome || cell.biome;
          const cPart = cell.cliffPart || 'single';
          const cSpr = cell.cliffStairs
            ? getCliffStairsTile(cBiome, cPart, cell.stairEdge || 'mid', v, cell.stairDir || 'south')
            : getCliffWallTile(cBiome, cPart, v);
          c.drawImage(cSpr, px, py);
          // Acabamento orgânico ARREDONDADO nas bordas laterais da parede (zero cantos 90°!) + sombra de encaixe da escada
          if (cell.cliffWall) {
            const cp = getCliffPalette(cBiome);
            const wallTop = cell.cliffTopElev || 1;
            const sameWallOrHigher = (nb) => Boolean(nb && (nb.cliffWall || nb.cliffStairs || (nb.elev || 0) >= wallTop));
            const leftOpen = !sameWallOrHigher(nL);
            const rightOpen = !sameWallOrHigher(nR);
            const isWallTop = cPart === 'single' || cPart === 'top2' || cPart === 'top3';
            const isWallBot = cPart === 'single' || cPart === 'bot2' || cPart === 'bot3';
            const lowerSoilCol = cell.ground === 24 ? '#3B6330' : cell.ground === 19 ? '#3A5E47' : cell.ground === 11 ? '#B28454' : cell.ground === 13 ? '#38343B' : cell.ground === 33 ? '#DAEBF5' : '#6A8B3C';

            if (leftOpen) {
              // Recorte suave inclinado/arredondado na lateral esquerda do paredão
              for (let y = 0; y < 32; y += 2) {
                const topCurve = isWallTop && y < 10 ? Math.round(((10 - y) / 10) * 6) : 0;
                const botCurve = isWallBot && y > 20 ? Math.round(((y - 20) / 12) * 5) : 0;
                const rec = 2 + Math.max(topCurve, botCurve);
                c.fillStyle = lowerSoilCol; c.fillRect(px, py + y, rec, 2);
                c.fillStyle = cp.crack;     c.fillRect(px + rec, py + y, 1, 2);
                c.fillStyle = cp.rockHi;    c.fillRect(px + rec + 1, py + y, 2, 2);
              }
            }
            if (rightOpen) {
              // Recorte suave inclinado/arredondado na lateral direita do paredão
              for (let y = 0; y < 32; y += 2) {
                const topCurve = isWallTop && y < 10 ? Math.round(((10 - y) / 10) * 6) : 0;
                const botCurve = isWallBot && y > 20 ? Math.round(((y - 20) / 12) * 5) : 0;
                const rec = 2 + Math.max(topCurve, botCurve);
                c.fillStyle = lowerSoilCol; c.fillRect(px + 32 - rec, py + y, rec, 2);
                c.fillStyle = cp.crack;     c.fillRect(px + 31 - rec, py + y, 1, 2);
                c.fillStyle = cp.rockSh;    c.fillRect(px + 29 - rec, py + y, 2, 2);
              }
            }
            if (nR && nR.cliffStairs) {
              c.fillStyle = 'rgba(14, 10, 18, 0.26)';
              c.fillRect(px + 29, py, 3, 32);
            }
            if (nL && nL.cliffStairs) {
              c.fillStyle = 'rgba(14, 10, 18, 0.22)';
              c.fillRect(px, py, 3, 32);
            }
          }
        } else if (cell.ground === 5 || cell.ground === 32 || cell.ground === 35) {
          // Morros, colinas rochosas e pequenas montanhas 16-bit com relevo real (paredão vertical/inclinado, topo arredondado e zero quinas 90°!)
          const isVolc = cell.ground === 32;
          const isSnowR = cell.ground === 35;
          const soilBg = isVolc ? '#38343B' : isSnowR ? '#DAEBF5' : '#B28454';
          const crestHi = isVolc ? '#9A8EA4' : isSnowR ? '#F4FBFF' : '#F0D29E';
          const topMid = isVolc ? '#5C5464' : isSnowR ? '#8AA6BC' : '#C68D54';
          const wallMid = isVolc ? '#3F3848' : isSnowR ? '#5A758C' : '#945B32';
          const wallSh = isVolc ? '#241F2B' : isSnowR ? '#364B5E' : '#5E341A';
          const crackCol = isVolc ? '#130F18' : isSnowR ? '#1B2836' : '#30180A';
          const isRock = (nb) => Boolean(nb && (nb.ground === 5 || nb.ground === 32 || nb.ground === 35));
          const openU = !isRock(nU);
          const openD = !isRock(nD);
          const openL = !isRock(nL);
          const openR = !isRock(nR);

          // Sem "tijolos" repetitivos no topo: apenas a textura natural orgânica de pedra rachada!

          // Topo norte: recuo ondulado expondo solo natural + crista iluminada em camadas contínuas
          if (openU) {
            for (let i = 0; i < 32; i += 2) {
              const gCoord = tx * 32 + i;
              const rec = Math.max(3, 5 + Math.round(Math.sin(gCoord * 0.14) * 2));
              c.fillStyle = soilBg; c.fillRect(px + i, py, 2, rec);
              c.fillStyle = crackCol; c.fillRect(px + i, py + rec, 2, 1);
              c.fillStyle = crestHi; c.fillRect(px + i, py + rec + 1, 2, 3);
              c.fillStyle = topMid; c.fillRect(px + i, py + rec + 4, 2, 3);
            }
          }

          // Laterais inclinadas (taludes rochosos contínuos)
          if (openL) {
            for (let i = 0; i < 32; i += 2) {
              const gCoord = ty * 32 + i;
              const rec = Math.max(3, 5 + Math.round(Math.sin(gCoord * 0.15) * 2));
              c.fillStyle = soilBg; c.fillRect(px, py + i, rec, 2);
              c.fillStyle = crackCol; c.fillRect(px + rec, py + i, 1, 2);
              c.fillStyle = crestHi; c.fillRect(px + rec + 1, py + i, 2, 2);
              c.fillStyle = wallMid; c.fillRect(px + rec + 3, py + i, 3, 2);
            }
          }
          if (openR) {
            for (let i = 0; i < 32; i += 2) {
              const gCoord = ty * 32 + i;
              const rec = Math.max(3, 5 + Math.round(Math.sin(gCoord * 0.15 + 1.2) * 2));
              c.fillStyle = soilBg; c.fillRect(px + 32 - rec, py + i, rec, 2);
              c.fillStyle = crackCol; c.fillRect(px + 31 - rec, py + i, 1, 2);
              c.fillStyle = wallSh; c.fillRect(px + 28 - rec, py + i, 3, 2);
              c.fillStyle = wallMid; c.fillRect(px + 26 - rec, py + i, 2, 2);
            }
          }

          // Face frontal sul: PAREDÃO DE PENHASCO CONTÍNUO (16px de relevo 2.5D sem cortes nem degraus interrompidos!)
          if (openD) {
            for (let i = 0; i < 32; i += 2) {
              const gCoord = tx * 32 + i;
              const ridgeY = 13 + Math.round(Math.sin(gCoord * 0.12) * 1.5);
              const baseY = 29 + Math.round(Math.cos(gCoord * 0.15) * 1.0);
              const isColCrack = ((Math.abs(gCoord) >> 1) % 6) === 0;
              c.fillStyle = crestHi; c.fillRect(px + i, py + ridgeY, 2, 2);
              c.fillStyle = topMid;  c.fillRect(px + i, py + ridgeY + 2, 2, 2);
              c.fillStyle = isColCrack ? crackCol : wallMid;
              c.fillRect(px + i, py + ridgeY + 4, 2, Math.max(3, (baseY - ridgeY) - 8));
              c.fillStyle = isColCrack ? crackCol : wallSh;
              c.fillRect(px + i, py + baseY - 4, 2, 4);
              c.fillStyle = crackCol; c.fillRect(px + i, py + baseY, 2, 1);
              if (baseY + 1 < 32) {
                c.fillStyle = soilBg;
                c.fillRect(px + i, py + baseY + 1, 2, 32 - (baseY + 1));
              }
            }
          }

          // Cantos externos arredondados (R=15) e cantos internos côncavos para emenda 100% contínua ao redor da elevação!
          const roundMountainCorner = (cxOff, cyOff, isFront) => {
            const R = 15;
            for (let dy = 0; dy < R; dy++) {
              for (let dx = 0; dx < R; dx++) {
                const wob = Math.sin(tx * 5 + ty * 7 + dx * 0.24 + dy * 0.24) * 0.6;
                const dist = Math.hypot(R - dx, R - dy) + wob;
                const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                if (dist > R + 0.5) { c.fillStyle = soilBg; c.fillRect(rx, ry, 1, 1); }
                else if (dist > R - 0.8) { c.fillStyle = crackCol; c.fillRect(rx, ry, 1, 1); }
                else if (dist > R - 3.2) { c.fillStyle = isFront ? wallSh : (cxOff === 0 ? crestHi : wallSh); c.fillRect(rx, ry, 1, 1); }
                else if (dist > R - 5.4) { c.fillStyle = isFront ? wallMid : topMid; c.fillRect(rx, ry, 1, 1); }
              }
            }
          };
          const roundMountainInnerCorner = (cxOff, cyOff) => {
            const r = 10;
            for (let dy = 0; dy < r; dy++) {
              for (let dx = 0; dx < r; dx++) {
                const d = Math.hypot(dx, dy);
                const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                if (d < r - 5.2) { c.fillStyle = soilBg; c.fillRect(rx, ry, 1, 1); }
                else if (d < r - 4.0) { c.fillStyle = crackCol; c.fillRect(rx, ry, 1, 1); }
                else if (d < r - 1.6) { c.fillStyle = cyOff === 1 ? wallSh : crestHi; c.fillRect(rx, ry, 1, 1); }
              }
            }
          };
          if (openU && openL) roundMountainCorner(0, 0, false);
          if (openU && openR) roundMountainCorner(1, 0, false);
          if (openD && openL) roundMountainCorner(0, 1, true);
          if (openD && openR) roundMountainCorner(1, 1, true);
          if (!openU && !openL && !isRock(nUL)) roundMountainInnerCorner(0, 0);
          if (!openU && !openR && !isRock(nUR)) roundMountainInnerCorner(1, 0);
          if (!openD && !openL && !isRock(nDL)) roundMountainInnerCorner(0, 1);
          if (!openD && !openR && !isRock(nDR)) roundMountainInnerCorner(1, 1);
        } else if (!cell.water && cell.ground !== 34 && cell.ground !== 6 && cell.ground !== 31 && cell.ground !== 26 && cell.ground !== 14) {
          // Faixa suave de solo úmido junto à linha d'água (ou dithering suave de geada na neve junto ao gelo!)
          const wetSoilSoft = cell.biome === 'swamp' ? 'rgba(36, 56, 40, 0.44)' : cell.ground === 33 ? 'rgba(164, 214, 236, 0.42)' : 'rgba(116, 86, 50, 0.36)';
          const drawWetApron = (side, nearIce = false) => {
            for (let i = 0; i < 32; i += 2) {
              const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
              const d = Math.max(3, 5 + Math.round(Math.sin(gCoord * 0.14) * 2));
              if (nearIce && cell.ground === 33) {
                const dith = (((tx + ty + (i >> 1)) & 1) === 0);
                c.fillStyle = 'rgba(166, 216, 238, 0.46)';
                if (side === 'u') c.fillRect(px + i, py, 2, Math.max(2, d - 2));
                if (side === 'd') c.fillRect(px + i, py + 32 - Math.max(2, d - 2), 2, Math.max(2, d - 2));
                if (side === 'l') c.fillRect(px, py + i, Math.max(2, d - 2), 2);
                if (side === 'r') c.fillRect(px + 32 - Math.max(2, d - 2), py + i, Math.max(2, d - 2), 2);
                if (dith) {
                  c.fillStyle = 'rgba(188, 228, 246, 0.36)';
                  if (side === 'u') c.fillRect(px + i, py + Math.max(2, d - 2), 2, 2);
                  if (side === 'd') c.fillRect(px + i, py + 30 - Math.max(2, d - 2), 2, 2);
                  if (side === 'l') c.fillRect(px + Math.max(2, d - 2), py + i, 2, 2);
                  if (side === 'r') c.fillRect(px + 30 - Math.max(2, d - 2), py + i, 2, 2);
                }
                continue;
              }
              c.fillStyle = wetSoilSoft;
              if (side === 'u') c.fillRect(px + i, py, 2, d);
              if (side === 'd') c.fillRect(px + i, py + 32 - d, 2, d);
              if (side === 'l') c.fillRect(px, py + i, d, 2);
              if (side === 'r') c.fillRect(px + 32 - d, py + i, d, 2);
            }
          };
          if (nU.water || nU.ground === 34) drawWetApron('u', nU.ground === 34);
          if (nD.water || nD.ground === 34) drawWetApron('d', nD.ground === 34);
          if (nL.water || nL.ground === 34) drawWetApron('l', nL.ground === 34);
          if (nR.water || nR.ground === 34) drawWetApron('r', nR.ground === 34);

          // Transição orgânica suave entre solos secos distintos (Floresta, Pradaria, Areia e Terra batida — sem linhas retas!)
          if ((cell.elev || 0) === 0 && !cell.cliffWall && !cell.cliffStairs) {
            const dryPrio = (g) => (g === 24 ? 4 : g === 0 ? 3 : g === 2 ? 2 : g === 29 ? 1 : 0);
            const dryCol = (g) => (g === 24 ? '#2D5A24' : g === 0 ? '#5E932F' : g === 2 ? '#B87F43' : g === 29 ? '#D9AA5A' : null);
            const dryHi  = (g) => (g === 24 ? '#468432' : g === 0 ? '#84BA40' : g === 2 ? '#D4A060' : g === 29 ? '#F0CE84' : null);
            const myP = dryPrio(cell.ground);
            const blendDryEdge = (side, nb) => {
              if (!nb || nb.water || nb.lava || nb.cliffWall || nb.cliffStairs || (nb.elev || 0) !== 0) return;
              const nP = dryPrio(nb.ground);
              if (!myP || !nP || nP <= myP) return;
              const col = dryCol(nb.ground);
              const hi = dryHi(nb.ground);
              for (let i = 0; i < 32; i += 2) {
                const gc = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
                const wv = Math.max(2, 4 + Math.round(Math.sin(gc * 0.19) * 2.2 + Math.cos(gc * 0.43) * 1.1));
                c.fillStyle = col;
                if (side === 'u') c.fillRect(px + i, py, 2, wv);
                else if (side === 'd') c.fillRect(px + i, py + 32 - wv, 2, wv);
                else if (side === 'l') c.fillRect(px, py + i, wv, 2);
                else if (side === 'r') c.fillRect(px + 32 - wv, py + i, wv, 2);
                // Tufinho orgânico espaçado suavizando ainda mais a costura
                if (((i + tx * 3 + ty * 5) % 6) === 0) {
                  c.fillStyle = hi;
                  if (side === 'u') c.fillRect(px + i, py + wv - 1, 2, 1);
                  else if (side === 'd') c.fillRect(px + i, py + 32 - wv, 2, 1);
                  else if (side === 'l') c.fillRect(px + wv - 1, py + i, 1, 2);
                  else if (side === 'r') c.fillRect(px + 32 - wv, py + i, 1, 2);
                }
              }
            };
            blendDryEdge('u', nU);
            blendDryEdge('d', nD);
            blendDryEdge('l', nL);
            blendDryEdge('r', nR);
          }

          // Pedrinha ocasional bem esparsa em caminhos de terra batida e margens (>90% menos pedrinhas para solo limpo)
          if (cell.ground === 2 || cell.ground === 29) {
            const stoneHash = hashInt2(tx, ty, 7717);
            if (stoneHash < 0.08) {
              const sx = px + 6 + ((Math.abs(tx * 17 + ty * 29)) % 18);
              const sy = py + 6 + ((Math.abs(tx * 23 + ty * 13)) % 18);
              const sw = 4;
              const sh = 3;
              c.fillStyle = 'rgba(46, 36, 24, 0.28)';
              c.fillRect(sx, sy + sh - 1, sw + 1, 1);
              c.fillStyle = '#7E7C70';
              c.fillRect(sx, sy, sw, sh);
              c.fillStyle = '#B8B5A4';
              c.fillRect(sx + 1, sy, sw - 2, 1);
            }
          }

          // Saia/avanço inclinado na saída da rampa sul (nU.cliffStairs) e sombra projetada 2.5D em 3 níveis na base das paredes
          const myElev = cell.elev || 0;
          if (nU && nU.cliffStairs && (nU.stairDir || 'south') === 'south' && (nU.cliffBaseElev || 0) === myElev) {
            const cp = getCliffPalette(nU.cliffBiome || cell.biome);
            const stEdge = nU.stairEdge || 'mid';
            const xL = stEdge === 'left' ? 3 : 0;
            const xR = stEdge === 'right' ? 29 : 32;
            const wApron = xR - xL;
            // Degrau final "deitado" avançando 5px sobre o chão/patamar inferior
            c.fillStyle = cp.stepHi;
            c.fillRect(px + xL, py, wApron, 3);
            c.fillStyle = cp.stepMid;
            c.fillRect(px + xL, py + 3, wApron, 2);
            c.fillStyle = 'rgba(14, 10, 18, 0.28)';
            c.fillRect(px + xL, py + 5, wApron, 2);
            c.fillStyle = 'rgba(14, 10, 18, 0.12)';
            c.fillRect(px + xL, py + 7, wApron, 2);
          } else if (nU && ((nU.cliffWall && (nU.cliffBaseElev || 0) === myElev) || ((nU.ground === 5 || nU.ground === 32 || nU.ground === 35) && myElev === 0))) {
            for (let i = 0; i < 32; i += 2) {
              const gCoord = tx * 32 + i;
              const sh = Math.max(8, 11 + Math.round(Math.sin(gCoord * 0.14) * 2));
              c.fillStyle = 'rgba(14, 10, 18, 0.42)';
              c.fillRect(px + i, py, 2, 4);
              c.fillStyle = 'rgba(14, 10, 18, 0.22)';
              c.fillRect(px + i, py + 4, 2, Math.max(2, sh - 7));
              c.fillStyle = 'rgba(14, 10, 18, 0.09)';
              c.fillRect(px + i, py + Math.max(6, sh - 3), 2, 4);
            }
          }
          // Sombra lateral suave projetada à direita de um patamar mais alto ou parede de penhasco
          if (nL && (((nL.elev || 0) > myElev) || (nL.cliffWall && (nL.cliffTopElev || 1) > myElev))) {
            c.fillStyle = 'rgba(16, 12, 18, 0.24)';
            c.fillRect(px, py, 3, 32);
            c.fillStyle = 'rgba(16, 12, 18, 0.10)';
            c.fillRect(px + 3, py, 2, 32);
          }

          // Bordas ARREDONDADAS e orgânicas de platôs/montanhas em TODOS os níveis (1, 2 e 3 — zero quinas 90°!)
          if (myElev > 0) {
            const cp = getCliffPalette(cell.biome);
            // Realce solar progressivo por andar (1 = +5%, 2 = +9%, 3 = +13% de luminosidade de altitude!)
            const elevBoost = myElev >= 3 ? 0.125 : myElev === 2 ? 0.088 : 0.052;
            c.fillStyle = `rgba(255, 250, 224, ${elevBoost})`;
            c.fillRect(px, py, 32, 32);

            const isSameOrAbove = (nb) => Boolean(nb && !nb.cliffWall && !nb.cliffStairs && (nb.elev || 0) >= myElev);
            const dropU = !isSameOrAbove(nU) && !(nU && nU.cliffStairs && nU.stairDir === 'north' && nU.cliffTopElev === myElev);
            const dropL = !isSameOrAbove(nL) && !(nL && nL.cliffStairs && nL.stairDir === 'west' && nL.cliffTopElev === myElev);
            const dropR = !isSameOrAbove(nR) && !(nR && nR.cliffStairs && nR.stairDir === 'east' && nR.cliffTopElev === myElev);
            const dropD = Boolean(nD && (nD.cliffWall || (nD.cliffStairs && (nD.stairDir || 'south') === 'south') || (nD.elev || 0) < myElev));
            const lowerBg = cell.ground === 24 ? '#3B6330' : cell.ground === 19 ? '#3A5E47' : cell.ground === 11 ? '#B28454' : cell.ground === 13 ? '#38343B' : cell.ground === 33 ? '#DAEBF5' : '#6A8B3C';

            if (dropU) {
              for (let i = 0; i < 32; i += 2) {
                const wob = Math.round(Math.sin((tx * 32 + i) * 0.17) * 1.4);
                const rY = Math.max(2, 3 + wob);
                c.fillStyle = lowerBg;   c.fillRect(px + i, py, 2, Math.max(1, rY - 1));
                c.fillStyle = cp.crack;  c.fillRect(px + i, py + rY - 1, 2, 1);
                c.fillStyle = cp.rockSh; c.fillRect(px + i, py + rY, 2, 2);
                c.fillStyle = cp.topHi;  c.fillRect(px + i, py + rY + 2, 2, 2);
              }
            }
            if (dropL) {
              for (let i = 0; i < 32; i += 2) {
                const wob = Math.round(Math.sin((ty * 32 + i) * 0.17) * 1.3);
                const rX = Math.max(2, 3 + wob);
                c.fillStyle = lowerBg;    c.fillRect(px, py + i, Math.max(1, rX - 1), 2);
                c.fillStyle = cp.crack;   c.fillRect(px + rX - 1, py + i, 1, 2);
                c.fillStyle = cp.rockMid; c.fillRect(px + rX, py + i, 2, 2);
                c.fillStyle = cp.topHi;   c.fillRect(px + rX + 2, py + i, 2, 2);
              }
            }
            if (dropR) {
              for (let i = 0; i < 32; i += 2) {
                const wob = Math.round(Math.sin((ty * 32 + i) * 0.17 + 1.1) * 1.3);
                const rX = Math.max(2, 3 + wob);
                c.fillStyle = lowerBg;   c.fillRect(px + 33 - rX, py + i, Math.max(1, rX - 1), 2);
                c.fillStyle = cp.crack;  c.fillRect(px + 32 - rX, py + i, 1, 2);
                c.fillStyle = cp.rockSh; c.fillRect(px + 30 - rX, py + i, 2, 2);
                c.fillStyle = cp.topSh;  c.fillRect(px + 28 - rX, py + i, 2, 2);
              }
            }
            if (dropD && nD && nD.cliffWall) {
              c.fillStyle = cp.topHi;
              c.fillRect(px, py + 30, 32, 2);
            }

            // Cantos EXTERNOS CONVEXOS arredondados (R=14 — remove 100% os ângulos retos de 90° em todos os níveis!)
            const roundPlateauOuter = (cxOff, cyOff, isFrontCorner) => {
              const R = 14;
              for (let dy = 0; dy < R; dy++) {
                for (let dx = 0; dx < R; dx++) {
                  const wob = Math.sin(tx * 5 + ty * 7 + dx * 0.26 + dy * 0.26) * 0.6;
                  const dist = Math.hypot(R - dx, R - dy) + wob;
                  const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                  const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                  if (dist > R + 0.2) { c.fillStyle = lowerBg; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 1.1) { c.fillStyle = cp.crack; c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 3.0) { c.fillStyle = isFrontCorner ? cp.topSh : (cxOff === 0 ? cp.rockMid : cp.rockSh); c.fillRect(rx, ry, 1, 1); }
                  else if (dist > R - 5.0) { c.fillStyle = cp.topHi; c.fillRect(rx, ry, 1, 1); }
                }
              }
            };
            // Cantos INTERNOS CÔNCAVOS arredondados (r=10 — curvas suaves em "L" entre platôs!)
            const roundPlateauInner = (cxOff, cyOff) => {
              const r = 10;
              for (let dy = 0; dy < r; dy++) {
                for (let dx = 0; dx < r; dx++) {
                  const d = Math.hypot(dx, dy);
                  const rx = cxOff === 0 ? px + dx : px + 31 - dx;
                  const ry = cyOff === 0 ? py + dy : py + 31 - dy;
                  if (d < r - 4.8) { c.fillStyle = lowerBg; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r - 3.6) { c.fillStyle = cp.crack; c.fillRect(rx, ry, 1, 1); }
                  else if (d < r - 1.6) { c.fillStyle = cyOff === 1 ? cp.rockSh : cp.topHi; c.fillRect(rx, ry, 1, 1); }
                }
              }
            };
            const isStairAttached = (nb) => Boolean(nb && nb.cliffStairs && nb.cliffTopElev === myElev);
            if (dropU && dropL) roundPlateauOuter(0, 0, false);
            if (dropU && dropR) roundPlateauOuter(1, 0, false);
            if (dropD && dropL) roundPlateauOuter(0, 1, true);
            if (dropD && dropR) roundPlateauOuter(1, 1, true);
            if (!dropU && !dropL && !isSameOrAbove(nUL) && !isStairAttached(nU) && !isStairAttached(nL) && !isStairAttached(nUL)) roundPlateauInner(0, 0);
            if (!dropU && !dropR && !isSameOrAbove(nUR) && !isStairAttached(nU) && !isStairAttached(nR) && !isStairAttached(nUR)) roundPlateauInner(1, 0);
            if (!dropD && !dropL && !isSameOrAbove(nDL) && !isStairAttached(nD) && !isStairAttached(nL) && !isStairAttached(nDL)) roundPlateauInner(0, 1);
            if (!dropD && !dropR && !isSameOrAbove(nDR) && !isStairAttached(nD) && !isStairAttached(nR) && !isStairAttached(nDR)) roundPlateauInner(1, 1);
          }

          // Suaviza transições orgânicas entre TODOS os biomas (grama, bosque, pântano, areia, cânion, neve, gelo e basalto — zero grade!)
          const blendColorOf = (g) => {
            if (g === 0) return '#6A8B3C';
            if (g === 24) return '#3B6330';
            if (g === 19) return '#3A5E47';
            if (g === 29) return '#C2A675';
            if (g === 2) return '#AD8754';
            if (g === 11) return '#B28454';
            if (g === 13) return '#38343B';
            if (g === 33) return '#DAEBF5';
            if (g === 34) return '#92CFE2';
            if (g === 5) return '#8C6646';
            if (g === 32) return '#38343C';
            if (g === 35) return '#5D768A';
            return null;
          };
          const drawSoftBorder = (nb, side) => {
            if (!nb || nb.ground === cell.ground || nb.water || nb.ground === 14 || nb.cliffWall || nb.cliffStairs) return;
            if ((nb.elev || 0) !== (cell.elev || 0)) return;
            const col = blendColorOf(nb.ground);
            if (!col) return;
            if (nb.ground !== 5 && nb.ground !== 32 && nb.ground !== 35 && nb.ground > cell.ground) return;
            c.fillStyle = col;
            for (let i = 0; i < 32; i += 2) {
              const gCoord = (side === 'u' || side === 'd') ? (tx * 32 + i) : (ty * 32 + i);
              const w = Math.max(3, 6 + Math.round(Math.sin(gCoord * 0.17) * 2.5 + Math.cos(gCoord * 0.31) * 1.2));
              if (side === 'u') c.fillRect(px + i, py, 2, w);
              if (side === 'd') c.fillRect(px + i, py + 32 - w, 2, w);
              if (side === 'l') c.fillRect(px, py + i, w, 2);
              if (side === 'r') c.fillRect(px + 32 - w, py + i, w, 2);
            }
            // Tufos de grama e pedrinhas avançando organicamente sobre a borda entre grama e terra/areia
            if (nb.ground === 0 || nb.ground === 24 || nb.ground === 19) {
              const tuftDark = nb.ground === 0 ? '#4B6F2B' : nb.ground === 24 ? '#264720' : '#264434';
              const tuftHi = nb.ground === 0 ? '#9DC054' : nb.ground === 24 ? '#588C40' : '#588262';
              for (let i = 3; i < 29; i += 6) {
                const h = 3 + (Math.abs(tx * 7 + ty * 11 + i) % 3);
                c.fillStyle = tuftDark;
                if (side === 'u') { c.fillRect(px + i, py + 4, 2, h); c.fillStyle = tuftHi; c.fillRect(px + i, py + 3, 1, 2); }
                if (side === 'd') { c.fillRect(px + i, py + 28 - h, 2, h); c.fillStyle = tuftHi; c.fillRect(px + i, py + 27 - h, 1, 2); }
                if (side === 'l') { c.fillRect(px + 4, py + i, h, 2); c.fillStyle = tuftHi; c.fillRect(px + 3, py + i, 2, 1); }
                if (side === 'r') { c.fillRect(px + 28 - h, py + i, h, 2); c.fillStyle = tuftHi; c.fillRect(px + 27 - h, py + i, 2, 1); }
              }
            }
            if ((cell.ground === 2 || cell.ground === 29 || nb.ground === 2 || nb.ground === 29) && ((Math.abs(tx * 13 + ty * 7) % 16) === 0)) {
              const pOff = 8 + (Math.abs(tx * 5 + ty * 17) % 14);
              const pebX = side === 'l' ? px + 4 : side === 'r' ? px + 24 : px + pOff;
              const pebY = side === 'u' ? py + 4 : side === 'd' ? py + 25 : py + pOff;
              c.fillStyle = '#6C685C'; c.fillRect(pebX, pebY, 3, 2);
              c.fillStyle = '#CFCAB6'; c.fillRect(pebX + 1, pebY, 1, 1);
            }
          };
          const drawSoftCorner = (nbA, nbB, cxOff, cyOff) => {
            if (!nbA || !nbB || nbA.ground !== nbB.ground || nbA.ground === cell.ground || nbA.water || nbA.ground === 14 || nbA.cliffWall || nbA.cliffStairs || nbB.cliffWall || nbB.cliffStairs) return;
            if ((nbA.elev || 0) !== (cell.elev || 0) || (nbB.elev || 0) !== (cell.elev || 0)) return;
            const col = blendColorOf(nbA.ground);
            if (!col) return;
            if (nbA.ground !== 5 && nbA.ground !== 32 && nbA.ground !== 35 && nbA.ground > cell.ground) return;
            const R = 14;
            c.fillStyle = col;
            for (let dy = 0; dy < R; dy += 2) {
              for (let dx = 0; dx < R; dx += 2) {
                if (Math.hypot(R - dx, R - dy) < R - 1) continue;
                const rx = cxOff === 0 ? px + dx : px + 30 - dx;
                const ry = cyOff === 0 ? py + dy : py + 30 - dy;
                c.fillRect(rx, ry, 2, 2);
              }
            }
          };
          drawSoftBorder(nU, 'u');
          drawSoftBorder(nD, 'd');
          drawSoftBorder(nL, 'l');
          drawSoftBorder(nR, 'r');
          drawSoftCorner(nU, nL, 0, 0);
          drawSoftCorner(nU, nR, 1, 0);
          drawSoftCorner(nD, nL, 0, 1);
          drawSoftCorner(nD, nR, 1, 1);
        }

        // 2. Decoração orgânica limpa do solo (redução >85% de pedrinhas e pontinhos repetidos; ZERO flores em neve ou gelo!)
        if (!cell.solid && !cell.water && cell.ground !== 2 && cell.ground !== 6 && cell.ground !== 31 && cell.ground !== 26 && cell.ground !== 33 && cell.ground !== 34 && cell.biome !== 'snow') {
          const r = hashInt2(tx, ty, 4441);
          const theme = BIOME_DEFS[cell.biome].theme;
          if ((theme === 'valley' || theme === 'forest' || theme === 'swamp') && r < 0.032) {
            // Samambaia rasteira delicada bem esparsa pelo gramado
            const fx = px + 8 + ((Math.abs(tx * 7 + ty * 13)) % 14);
            const fy = py + 10 + ((Math.abs(tx * 11 + ty * 5)) % 12);
            c.fillStyle = '#24441D';
            c.fillRect(fx - 4, fy + 2, 10, 2);
            c.fillStyle = '#4B7B32';
            c.fillRect(fx - 5, fy, 4, 2); c.fillRect(fx + 2, fy, 4, 2);
            c.fillRect(fx - 2, fy - 2, 5, 3);
            c.fillStyle = '#A8C858';
            c.fillRect(fx - 3, fy - 1, 2, 1); c.fillRect(fx + 2, fy - 1, 2, 1);
          } else {
            let kind = null;
            if (theme === 'swamp') {
              if (r >= 0.032 && r < 0.12) kind = r < 0.07 ? 'root' : 'shroom';
            } else if (theme === 'forest') {
              if (r >= 0.032 && r < 0.14) kind = r < 0.095 ? 'leaf' : 'shroom';
            } else if (theme === 'canyon') {
              if (r < 0.026) kind = 'pebble';
              else if (r >= 0.026 && r < 0.056) kind = 'bones';
            } else if (theme === 'volcano') {
              if (r < 0.09) kind = 'crack';
              else if (r >= 0.09 && r < 0.114) kind = 'pebble';
            } else {
              if (r >= 0.032 && r < 0.14) kind = 'flower';
              else if (r >= 0.14 && r < 0.185) kind = 'tuft';
              else if (r >= 0.185 && r < 0.197) kind = 'pebble';
            }
            if (kind) paintDecor(c, kind, px, py, theme, hashInt2(tx, ty, 5557));
          }
        }
      }
    }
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
  // - Água rasa (shallow_water): transitável para terrestres, semiaquáticos e aquáticos
  // - Água profunda (deep_water): restrita a espécies aquáticas (Plesiossauro, Ictiossauro, Mosassauro) e semiaquáticas (Espinossauro, Baryonyx)
  function canDinoStandAt(speciesKey, x, y, footRadius = 0.42) {
    if (FLYING.has(speciesKey)) return true;
    const isAqua = AQUATIC.has(speciesKey);
    const isSemi = SEMI_AQUATIC.has(speciesKey);
    const seed = getWorldSeed();
    const centerTile = getWorldTileData(Math.floor(x), Math.floor(y));
    if (!centerTile) return false;
    const checkPoint = (px, py) => {
      const ttx = Math.floor(px);
      const tty = Math.floor(py);
      const t = getWorldTileData(ttx, tty);
      if (!t) return false;
      const tDeep = isDeepWaterCell(t);
      const tShallow = isShallowWaterCell(t);
      const tPropSolid = Boolean(t.prop && t.prop.kind && (SOLID_TRUNK_PROPS.has(t.prop.kind) || SOLID_OBJECT_PROPS.has(t.prop.kind)));
      const tCliffOrLava = Boolean(t.cliffWall) || t.ground === 14 || t.ground === 5 || t.ground === 32 || t.ground === 35 || Boolean(t.lava);
      if (isAqua) return (tDeep || tShallow) && !tPropSolid;
      // Bloqueia platôs/montanhas isoladas sem rampa acessível até o nível do solo (elev === 0)
      if ((t.elev || 0) > 0 && !isPlateauAccessibleToGround(ttx, tty, seed)) return false;
      if (isElevationTransitionBlocked(centerTile, t)) return false;
      if (isSemi) return !tCliffOrLava && !tPropSolid;
      // Terrestre: caminha em terra firme, platôs acessíveis, escadas e água rasa; bloqueado por água profunda, lava, paredes de penhasco e props sólidos
      return !tDeep && !tCliffOrLava && !tPropSolid;
    };
    if (!checkPoint(x, y)) return false;
    const r = isAqua ? 0.24 : Math.min(0.46, Math.max(0.28, footRadius * 0.72));
    return (
      checkPoint(x - r, y) &&
      checkPoint(x + r, y) &&
      checkPoint(x, y - r) &&
      checkPoint(x, y + r)
    );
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
    const maxChunkDinos = Math.min(3, Math.max(1, MAX_ACTIVE_WILD_DINOS - existingCount));
    const targetGroups = centerDist < 18 ? 1 : (rng() < 0.55 ? 1 : 2); // 1 a 2 núcleos espaçados por chunk (redução de ~50%)
    let chunkHasSpecial = hasActiveSpecialRare(); // Garante nunca gerar vários especiais juntos!

    const rollRareVariant = (isAlfaStage) => {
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
        const c = chunk.cells[ly][lx];
        if (c.solid || c.water || c.shallow || c.cliffWall || c.biome === 'camp') continue;
        if ((c.elev || 0) > 0 && !isPlateauAccessibleToGround(ox + lx, oy + ly, seed)) continue;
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
      if (dist < 10.5) continue; // Faixa tranquila ao redor do Acampamento Base
      if (requireOffscreen && !isTileOffscreen(tx, ty, 1)) continue;

      const cell = chunk.cells[ly][lx];
      if (cell.biome === 'camp') continue;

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

      if (!isFlyer) {
        if (!isAqua && (cell.cliffWall || ((cell.elev || 0) > 0 && !isPlateauAccessibleToGround(tx, ty, seed)))) continue;
        if (!canDinoStandAt(sp.speciesKey, tx + 0.5, ty + 0.5, getDinoFootRadius(speciesId))) continue;
      }
      // Distância mínima ampliada (6.2 tiles) entre núcleos para acabar com superlotação
      if (dinos.some((d) => Math.hypot(d.x - (tx + 0.5), d.y - (ty + 0.5)) < 6.2)) continue;

      const isAlfaStage = sp.stage === 'alfa';
      const variant = rollRareVariant(isAlfaStage);
      const herdId = HERBIVORE_HERD.has(sp.speciesKey) ? `herd_${chunk.cx}_${chunk.cy}_${groupsSpawned}` : null;
      dinos.push(makeDinoObj(speciesId, variant, tx, ty, {
        herdId,
        herdX: tx + 0.5,
        herdY: ty + 0.5
      }));
      groupsSpawned += 1;

      // Bando compacto: manadas de herbívoros têm boa chance de incluir pelo menos 1 Adulto ao lado de Jovens ou Filhotes
      if (dinos.length < maxChunkDinos && !isAqua && !isFlyer && (herdId || (sp.stage !== 'filhote' && rng() < 0.34))) {
        const babyId = getBabyStageId(speciesId);
        const adultId = getNormalAdultStageId(speciesId);
        const juvId = getJuvenileStageId(speciesId);
        let companionId;
        if (herdId) {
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
        for (const [hdx, hdy] of [[2, 1], [-2, 1], [1, -2], [-1, 2], [2, -1]]) {
          const hlx = lx + hdx;
          const hly = ly + hdy;
          if (hlx < 1 || hlx >= CHUNK_SIZE - 1 || hly < 1 || hly >= CHUNK_SIZE - 1) continue;
          const htx = ox + hlx;
          const hty = oy + hly;
          if (Math.hypot(htx, hty) < 10.5) continue;
          const hc = chunk.cells[hly][hlx];
          if (hc.solid || hc.water || hc.shallow || hc.cliffWall || hc.biome === 'camp') continue;
          if ((hc.elev || 0) > 0 && !isPlateauAccessibleToGround(htx, hty, seed)) continue;
          if (!canDinoStandAt(SPECIES_MAP[companionId].speciesKey, htx + 0.5, hty + 0.5, getDinoFootRadius(companionId))) continue;
          if (dinos.some((d) => Math.hypot(d.x - (htx + 0.5), d.y - (hty + 0.5)) < 1.8)) continue;
          dinos.push(makeDinoObj(companionId, null, htx, hty, {
            herdId,
            herdX: tx + 0.5,
            herdY: ty + 0.5,
            homeX: tx + 0.5,
            homeY: ty + 0.5
          }));
          break;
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
          if (wc.water && wc.biome !== 'volcano' && wc.biome !== 'camp' && Math.hypot(wtx, wty) >= 10.5 && (!requireOffscreen || isTileOffscreen(wtx, wty, 1))) {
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

  // Árvores e troncos derrubáveis com o Machado (2–3 golpes → toco caminhável + Madeira + chance de Frutas + regeneração após ciclos)
  const CHOPPABLE_PROPS = new Set([
    'tree_leaf', 'tree_broad', 'tree_oak', 'tree_pine', 'tree_palm',
    'tree_fern', 'tree_fern_giant', 'tree_giant', 'tree_willow', 'tree_dead', 'fallen_log'
  ]);
  const TREE_REGROW_CYCLES = 2.5;
  const chopProgressMap = new Map(); // key "tx,ty" -> { hits, maxHits, shakeT }
  const mineProgressMap = new Map(); // key "tx,ty" -> { hits, maxHits, shakeT, flashT, kind }
  let mineBumpCooldown = 0; // Impede que segurar tecla direcional contra um veio de âmbar aplique múltiplos golpes em 1 único toque

  // Durabilidade de mineração em múltiplos golpes antes de desaparecer do mapa (compatível com upgrades de ferramenta)
  function getResourceMaxHits(kind) {
    const toolsLv = (state.upgrades && state.upgrades.tools) || 0;
    if (kind === 'boulder') return Math.max(2, 3 - (toolsLv >= 2 ? 1 : 0)); // Pedra: 3 golpes padrão (mín. 2)
    if (kind === 'giant_skeleton' || kind === 'dig_spot') return Math.max(2, 4 - Math.min(2, toolsLv)); // Fóssil: 4 golpes padrão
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
    const isFossil = kind === 'giant_skeleton' || kind === 'dig_spot';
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
      Sound.chop();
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
        if (cell.prop && CHOPPABLE_PROPS.has(cell.prop.kind) && Object.prototype.hasOwnProperty.call(choppedMap, cKey)) {
          const stamped = choppedMap[cKey];
          if (curCycle - stamped >= TREE_REGROW_CYCLES) {
            // Regenera naturalmente após alguns ciclos de dia/noite quando o jogador retorna ao chunk!
            delete choppedMap[cKey];
          } else {
            cell.solid = false;
            cell.prop = cell.prop.kind === 'fallen_log'
              ? null
              : { kind: 'stump', tx, ty, v: cell.prop.v || 0, theme: cell.prop.theme };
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

    const chunk = { cx, cy, cells, solid, props, canvases: null, dinos: [] };
    chunk.canvases = [bakeChunkCanvas(chunk, 0), bakeChunkCanvas(chunk, 1)];
    chunk.dinos = spawnChunkDinos(chunk);
    return chunk;
  }

  const POI_META = {
    ancient_ruins:  { markerType: 'ruins',    name: 'Ruínas Antigas' },
    giant_skeleton: { markerType: 'skeleton', name: 'Esqueleto Gigante' },
    hot_spring:     { markerType: 'spring',   name: 'Fonte Termal' },
    amber_crater:   { markerType: 'crater',   name: 'Cratera de Âmbar' }
  };

  function injectChunkProceduralPoi(cx, cy, ox, oy, cells, solid, props) {
    const centerDist = Math.hypot(ox + CHUNK_SIZE / 2, oy + CHUNK_SIZE / 2);
    if (centerDist < 20) return; // Sempre longe do Acampamento Base (0, 0)

    const seed = getWorldSeed();
    const roll = hashInt2(cx * 31 + 7, cy * 47 + 13, (seed ^ 0x5A17) >>> 0);
    if (roll > 0.16) return; // Raro e orgânico (~16% dos chunks distantes)

    // Posição fora de grade dentro do chunk (margem de 3 tiles)
    const lx = 3 + Math.floor(hashInt2(cx + 19, cy - 11, seed + 101) * (CHUNK_SIZE - 6));
    const ly = 3 + Math.floor(hashInt2(cx - 23, cy + 29, seed + 211) * (CHUNK_SIZE - 6));
    const cell = cells[ly] && cells[ly][lx];
    if (!cell || cell.water || cell.shallow || cell.lava || cell.biome === 'camp' || cell.cliffWall || cell.cliffStairs) return;
    if (cell.ground === 14 || cell.ground === 5 || cell.ground === 32 || cell.ground === 35) return;

    const tx = ox + lx;
    const ty = oy + ly;
    const b = cell.biome;
    let poiKind = 'ancient_ruins';
    const subRoll = hashInt2(tx, ty, seed + 307);
    if (b === 'snow' || b === 'volcano') {
      poiKind = subRoll < 0.56 ? 'hot_spring' : (subRoll < 0.80 ? 'giant_skeleton' : 'ancient_ruins');
    } else if (b === 'canyon') {
      poiKind = subRoll < 0.52 ? 'amber_crater' : (subRoll < 0.82 ? 'giant_skeleton' : 'ancient_ruins');
    } else {
      poiKind = subRoll < 0.54 ? 'ancient_ruins' : 'giant_skeleton';
    }

    const poiKey = `${poiKind}:${tx},${ty}`;
    const alreadyLooted = Array.isArray(state.lootedPois) && state.lootedPois.includes(poiKey);
    const brokenHere = isPropBrokenAt(tx, ty);
    const theme = BIOME_DEFS[b] ? BIOME_DEFS[b].theme : 'valley';

    // Fósseis (giant_skeleton) e crateras de âmbar (amber_crater) já minerados/quebrados não reaparecem ao revisitar o chunk
    if ((poiKind === 'giant_skeleton' || poiKind === 'amber_crater') && (alreadyLooted || brokenHere)) {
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

    // Cratera de Âmbar no Cânion gera 2–3 cristais de âmbar extras nas bordas transitáveis!
    if (poiKind === 'amber_crater') {
      const amberOffsets = [[1, 0], [-1, 1], [0, -1], [1, -1]];
      let placed = 0;
      for (const [adx, ady] of amberOffsets) {
        if (placed >= 3) break;
        const ax = lx + adx;
        const ay = ly + ady;
        const ac = cells[ay] && cells[ay][ax];
        if (!ac || ac.water || ac.lava || ac.prop) continue;
        const atx = ox + ax;
        const aty = oy + ay;
        const coordKey = `${atx},${aty}`;
        const legacyKey = `amber:${atx},${aty}`;
        if (isPropBrokenAt(atx, aty) || (Array.isArray(state.minedAmber) && (state.minedAmber.includes(coordKey) || state.minedAmber.includes(legacyKey)))) continue;
        const aProp = { kind: 'amber_node', tx: atx, ty: aty, key: coordKey, v: placed % 2, theme };
        ac.prop = aProp;
        ac.amberKey = coordKey;
        ac.solid = isCellSolidByRule(ac);
        solid[ay][ax] = ac.solid;
        props.push(aProp);
        placed++;
      }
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
              if (p.kind === 'nest') registerPoiMarker('nest', p.tx, p.ty);
              else if (p.kind === 'amber_node') registerPoiMarker('amber', p.tx, p.ty);
            }
            for (const d of ch.dinos) {
              if (d.variant) registerPoiMarker('rare', Math.floor(d.x), Math.floor(d.y), SPECIES_MAP[d.speciesId].speciesName);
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
        return;
      }
    }
  }

  // IA ecológica aprofundada: ciclo circadiano com vigia noturno, rugido territorial de gigantes, proteção de filhotes, afinidade por espécie e migração para água rasa
  const SMALL_PREY_KEYS = new Set(['compsognato', 'parassaurolofo', 'triceratops', 'iguanodonte', 'paquicefalossauro']);
  const NOCTURNAL_EYE_KEYS = new Set(['velociraptor', 'dilofossauro', 'carnotauro']);
  const GIANT_TERRITORIAL_KEYS = new Set(['trex', 'giganotossauro']);
  const SKITTISH_KEYS = new Set(['triceratops', 'estegossauro', 'parassaurolofo', 'braquiossauro', 'compsognato', 'iguanodonte', 'paquicefalossauro', 'anquilossauro']);
  const GRAZE_PROPS = new Set(['grass_tuft', 'fern_ground', 'flower_bush', 'berry_bush', 'tree_broad', 'tree_oak', 'tree_fern', 'tree_willow']);
  const dynamicTracks = []; // Pegadas temporárias proporcionais deixadas por dinossauros em movimento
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
    if (!c || c.water || c.lava || c.cliffWall) return;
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
      dur: 18 + Math.random() * 7
    });
    if (dynamicTracks.length > 110) dynamicTracks.shift();
  }

  function updateWildDinos(dt, playerX, playerY) {
    if (encounterCooldown > 0) encounterCooldown = Math.max(0, encounterCooldown - dt);
    // Atualiza tempo de vida das pegadas temporárias
    for (let i = dynamicTracks.length - 1; i >= 0; i--) {
      dynamicTracks[i].t += dt;
      if (dynamicTracks[i].t >= dynamicTracks[i].dur) dynamicTracks.splice(i, 1);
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

    // 1. Mapeia manadas herbívoras, elege exatamente 1 adulto de vigia noturno por manada e registra posição pré-frame (para zerar andar de ré e deslizamento!)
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
      // Elege 1 adulto (maior porte não-filhote) como vigia noturno da manada
      if (isNight && members.length > 0) {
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
      if (d.isPredator) d.hunger = Math.min(1.5, (d.hunger ?? (0.35 + (d.phase % 0.4))) + dt * 0.032);

      // Aviso sutil na HUD + faísca discreta ✦ ao avistar um espécime raro (Alfa ou Variante Cromática) próximo ao jogador
      if (!d.spottedNotified && (d.variant || sp.stage === 'alfa') && distToPlayer < 9.5 && !isTileOffscreen(Math.floor(d.x), Math.floor(d.y), 0)) {
        d.spottedNotified = true;
        registerPoiMarker('rare', Math.floor(d.x), Math.floor(d.y), sp.speciesName);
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
        Sound.chromatic();
        explorerState.triggerMood('happy', 3.0);
        const varLabel = d.variant && VARIANT_META[d.variant] ? ` ${VARIANT_META[d.variant].label}` : '';
        const stageTxt = sp.stage === 'alfa' ? ' [Alfa Adulto]' : '';
        showToast(`✦ Avistamento raro próximo: ${sp.speciesName}${stageTxt}${varLabel} ✦`);
      }

      // 0. Proteção de Filhotes: adultos/jovens da mesma espécie entram em alerta (!) e assumem postura defensiva contra a ameaça
      if (sp.stage !== 'filhote' && !isAqua && !isFlyer && playerOutsideCamp && !isAnyDialogOpen() && encounterCooldown <= 0 && !sameSpeciesCalm) {
        const myThreatBaby = threatenedBabies.find((tb) => tb.speciesKey === sp.speciesKey && Math.hypot(tb.x - d.x, tb.y - d.y) < 11.2);
        if (myThreatBaby) {
          if (d.aiState !== 'protect') {
            d.aiState = 'protect';
            d.alertTimer = 1.25;
            if ((d.roarCooldown || 0) <= 0) {
              d.roarCooldown = 5.5;
              Sound.roar(false);
            }
            showToast(`⚠ ${sp.speciesName} está protegendo o filhote! Use Furtivo (C) para não assustá-los.`);
          }
          d.protectTimer = 4.4;
        }
      }

      if (d.aiState === 'protect') {
        if (d.protectTimer > 0 && distToPlayer < 8.8 && playerOutsideCamp && !isAnyDialogOpen() && encounterCooldown <= 0 && !sameSpeciesCalm) {
          const protAng = Math.atan2(pCenterY - d.y, pCenterX - d.x);
          const protSpeed = d.scale > 1.75 ? 1.85 : 2.15;
          d.vx = Math.cos(protAng) * protSpeed;
          d.vy = Math.sin(protAng) * protSpeed;
          if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
        } else {
          d.aiState = 'idle';
          d.aiTimer = 1.4;
          d.vx = 0;
          d.vy = 0;
        }
      }

      // A. Comportamento de Espécies Ariscas e Bandos Herbívoros (recuam se correr perto; ficam calmos em Furtivo na grama alta ou com companheiro da mesma espécie)
      if ((d.isHerbivoreHerd || isSkittish) && !d.isNestGuard && d.aiState !== 'protect' && !sameSpeciesCalm && !inStealthCover) {
        const sprintFleeRange = (playerSprinting ? 5.2 : 3.6) * detectMult;
        const triggerFlee = (d.herdId && panickedHerds.has(d.herdId))
          || (distToPlayer < sprintFleeRange && (playerSprinting || (playerRunning && !isStealth)));
        if (triggerFlee && encounterCooldown <= 0.5) {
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
          if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
        } else {
          d.aiState = 'idle';
          d.aiTimer = 1.2 + Math.random() * 1.8;
          d.vx = 0;
          d.vy = 0;
        }
      }

      // B. Comportamento de Predadores Territoriais (Gigantes rugem antes de investir; noturnos mais ativos à noite/entardecer)
      if (d.isPredator && !isAqua && d.aiState !== 'protect' && playerOutsideCamp && !isAnyDialogOpen() && encounterCooldown <= 0 && !sameSpeciesCalm) {
        const nightSightBoost = (isNocturnalPred && (isNight || isDusk)) ? 1.20 : (isNight && !isNocturnalPred ? 0.72 : 1.0);
        const sightRange = (isGiantTerritorial ? 6.2 : 5.6) * nightSightBoost * detectMult;
        const territoryLimit = isGiantTerritorial ? 9.2 : 8.8;
        const chaseRange = (isStealth ? 4.8 : 8.0);
        const inSight = distToPlayer < sightRange && distHome < territoryLimit;
        const keepChase = d.aiState === 'chase' && distToPlayer < chaseRange && distHome < (territoryLimit + 1.4);

        if (d.aiState === 'roar') {
          d.vx = 0;
          d.vy = 0;
          if (Math.abs(pCenterX - d.x) > 0.15) d.faceRight = pCenterX > d.x;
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
          d.preyTargetId = null;
          if (isGiantTerritorial && (d.roarCooldown || 0) <= 0) {
            // Gigantes (T-Rex / Giganotossauro) rugem em postura territorial antes de investir!
            d.aiState = 'roar';
            d.roarTimer = 0.78;
            d.roarCooldown = 6.5;
            d.alertTimer = 1.1;
            d.vx = 0;
            d.vy = 0;
            if (Math.abs(pCenterX - d.x) > 0.15) d.faceRight = pCenterX > d.x;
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
          if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
        } else if (d.aiState === 'chase') {
          d.aiState = 'walk';
          d.aiTimer = 2.0;
          const backAng = Math.atan2(d.homeY - d.y, d.homeX - d.x);
          d.vx = Math.cos(backAng) * 1.35;
          d.vy = Math.sin(backAng) * 1.35;
          if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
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
            if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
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

      // B2b. Rotinas Noturnas: manadas herbívoras agrupam-se em áreas abertas e dormem com 1 adulto de vigia ativo; predadores noturnos ficam mais ativos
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
              if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
            } else {
              // Patrulha sutil / olha ao redor vigiando a manada
              const patrolAng = animTick * 0.45 + d.phase;
              d.vx = Math.cos(patrolAng) * 0.32;
              d.vy = Math.sin(patrolAng) * 0.32;
              if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
            }
          } else {
            // Demais membros da manada aproximam-se do centro do grupo antes de dormir
            const gx = d.herdX ?? d.homeX;
            const gy = d.herdY ?? d.homeY;
            const distGroup = Math.hypot(d.x - gx, d.y - gy);
            if (d.herdId && distGroup > 2.8 && d.aiState !== 'sleep') {
              d.aiState = 'walk';
              const ang = Math.atan2(gy - d.y, gx - d.x);
              d.vx = Math.cos(ang) * 1.15;
              d.vy = Math.sin(ang) * 1.15;
              d.aiTimer = 1.2;
              if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
            } else if (d.aiState !== 'sleep') {
              d.aiState = 'sleep';
              d.aiTimer = 10 + Math.random() * 8;
              d.vx = 0;
              d.vy = 0;
            }
          }
        } else if (d.isPredator && !isNocturnalPred && !isGiantTerritorial && d.aiState !== 'rest' && Math.random() < dt * 0.35) {
          const tx = Math.floor(d.x);
          const ty = Math.floor(d.y);
          let nearRock = false;
          for (const [rx, ry] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
            const rc = getWorldTileData(tx + rx, ty + ry);
            if (rc && (rc.ground === 19 || rc.ground === 26 || rc.ground === 35 || (rc.prop && rc.prop.kind === 'boulder'))) {
              nearRock = true;
              break;
            }
          }
          if (nearRock || distHome < 3.5) {
            d.aiState = 'rest';
            d.aiTimer = 7 + Math.random() * 7;
            d.vx = 0;
            d.vy = 0;
          }
        }
      } else if (!isNight && (d.aiState === 'sleep' || d.aiState === 'rest' || d.aiState === 'watch')) {
        d.aiState = 'idle';
        d.aiTimer = 1.2 + Math.random() * 1.5;
        d.vx = 0;
        d.vy = 0;
      }

      // B2c. Filhotes seguem adultos da mesma espécie a 1–2 tiles de distância
      if (sp.stage === 'filhote' && !isAqua && !isFlyer && d.aiState !== 'flee' && d.aiState !== 'sleep' && d.aiState !== 'drink' && d.aiState !== 'migrate_water') {
        let nearestParent = null;
        let bestParentDist = 10.5;
        for (const cand of allActive) {
          if (cand.id === d.id) continue;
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
          if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
        } else if (d.aiState === 'follow_parent') {
          d.aiState = 'idle';
          d.aiTimer = 1.2 + Math.random() * 1.4;
          d.vx = 0;
          d.vy = 0;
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
            if (Math.abs(herdWater.waterX - d.x) > 0.15) d.faceRight = herdWater.waterX > d.x;
          } else {
            d.aiState = 'migrate_water';
            const ang = Math.atan2(herdWater.bankY - d.y, herdWater.bankX - d.x);
            const migSpeed = d.scale > 1.7 ? 1.0 : 1.32;
            d.vx = Math.cos(ang) * migSpeed;
            d.vy = Math.sin(ang) * migSpeed;
            if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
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
            if (Math.abs(foundWater.x - d.x) > 0.2) d.faceRight = foundWater.x > d.x;
          }
        }
      } else if (d.aiState === 'migrate_water' || d.aiState === 'drink') {
        d.aiState = isNight ? 'sleep' : 'idle';
        d.vx = 0;
        d.vy = 0;
      }

      // B4. Pastagem natural de herbívoros próximos a arbustos, flores ou árvores
      if (!d.isPredator && !isAqua && !isFlyer && !isNight && d.aiState === 'idle' && Math.random() < dt * 0.28) {
        const tx = Math.floor(d.x);
        const ty = Math.floor(d.y);
        for (const [gx, gy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const gc = getWorldTileData(tx + gx, ty + gy);
          if (gc && gc.prop && GRAZE_PROPS.has(gc.prop.kind)) {
            d.aiState = 'graze';
            d.aiTimer = 2.6 + Math.random() * 2.4;
            d.vx = 0;
            d.vy = 0;
            if (gx !== 0) d.faceRight = gx > 0;
            break;
          }
        }
      }

      // C. Patrulha / pastagem padrão (quando não está em estado dirigido)
      if (d.aiState !== 'chase' && d.aiState !== 'roar' && d.aiState !== 'flee' && d.aiState !== 'protect' && d.aiState !== 'hunt_prey' && d.aiState !== 'drink' && d.aiState !== 'migrate_water' && d.aiState !== 'watch' && d.aiState !== 'follow_parent') {
        d.aiTimer -= dt;
        if (d.aiTimer <= 0) {
          if (d.aiState === 'idle' || d.aiState === 'graze' || d.aiState === 'sleep' || d.aiState === 'rest') {
            if (isNight && !d.isPredator && !isAqua && !isFlyer && !d.isNightWatch) {
              // Mantém herbívoros dormindo em grupo à noite
              d.aiState = 'sleep';
              d.aiTimer = 8 + Math.random() * 6;
              d.vx = 0;
              d.vy = 0;
            } else {
              d.aiState = 'walk';
              const rainBoost = (isRaining && isSemi) ? 1.25 : 1.0;
              const noctBoost = (isNocturnalPred && (isNight || isDusk)) ? 1.18 : 1.0;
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
              if (Math.abs(d.vx) > 0.08) d.faceRight = d.vx > 0;
            }
          } else {
            d.aiState = 'idle';
            const idleScale = ((isRaining && isSemi) || (isNocturnalPred && (isNight || isDusk))) ? 0.60 : 1.0;
            d.aiTimer = (1.4 + Math.random() * 2.6) * idleScale;
            d.vx = 0;
            d.vy = 0;
          }
        }
      }

      if (d.aiState === 'walk' || d.aiState === 'chase' || d.aiState === 'flee' || d.aiState === 'protect' || d.aiState === 'hunt_prey' || d.aiState === 'watch' || d.aiState === 'follow_parent' || d.aiState === 'migrate_water') {
        if (Math.abs(d.vx) > 0.01) d.faceRight = d.vx > 0;
        const curTile = getWorldTileData(Math.floor(d.x), Math.floor(d.y));
        const wadeSlow = (!isFlyer && !isAqua && !isSemi && isShallowWaterCell(curTile)) ? 0.78 : 1.0;
        const stepDx = d.vx * dt * wadeSlow;
        const stepDy = d.vy * dt * wadeSlow;
        const nx = d.x + stepDx;
        const ny = d.y + stepDy;
        const distCamp = Math.hypot(nx, ny);
        const blockedByCamp = distCamp < 13.5 || isInCampBounds(Math.floor(nx), Math.floor(ny));
        const nextTileD = getWorldTileData(Math.floor(nx), Math.floor(ny));
        const blockedByElev = !isFlyer && !isAqua && isElevationTransitionBlocked(curTile, nextTileD);
        const blockedByTerrain = blockedByElev || !canDinoStandAt(sp.speciesKey, nx, ny, d.footRadius);

        const recordWildTrackStep = (movedDist) => {
          if (isFlyer || isAqua || movedDist <= 0.0001) return;
          d.trackStepDist = (d.trackStepDist || 0) + movedDist;
          const strideNeed = getTrackStrideFor(d.speciesId, d.scale);
          if (d.trackStepDist >= strideNeed) {
            d.trackStepDist = 0;
            pushDynamicTrack(d);
          }
        };

        if (blockedByCamp || blockedByTerrain) {
          if (d.aiState === 'chase' || d.aiState === 'flee' || d.aiState === 'protect' || d.aiState === 'hunt_prey' || d.aiState === 'follow_parent' || d.aiState === 'migrate_water') {
            const tileX = getWorldTileData(Math.floor(d.x + stepDx), Math.floor(d.y));
            const tileY = getWorldTileData(Math.floor(d.x), Math.floor(d.y + stepDy));
            const canX = (!isFlyer && !isAqua && isElevationTransitionBlocked(curTile, tileX)) ? false : canDinoStandAt(sp.speciesKey, d.x + stepDx, d.y, d.footRadius);
            const canY = (!isFlyer && !isAqua && isElevationTransitionBlocked(curTile, tileY)) ? false : canDinoStandAt(sp.speciesKey, d.x, d.y + stepDy, d.footRadius);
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
            }
          } else {
            d.vx = -d.vx;
            d.vy = -d.vy;
            if (Math.abs(d.vx) > 0.01) d.faceRight = d.vx > 0;
            d.aiTimer = Math.min(d.aiTimer, 0.5);
          }
        } else {
          d.x = nx;
          d.y = ny;
          recordWildTrackStep(Math.hypot(stepDx, stepDy));
        }
      }

      // Garantia extra: se um dinossauro estritamente terrestre acabou em água profunda, platô sem rampa ou obstáculo sólido, retorna ao tile transitável acessível mais próximo
      if (!isFlyer && !isAqua && !isSemi) {
        const curTCheck = getWorldTileData(Math.floor(d.x), Math.floor(d.y));
        const trappedOnIsolated = Boolean(curTCheck && (curTCheck.elev || 0) > 0 && !isPlateauAccessibleToGround(Math.floor(d.x), Math.floor(d.y), getWorldSeed()));
        if (trappedOnIsolated || !canDinoStandAt(sp.speciesKey, d.x, d.y, d.footRadius * 0.6)) {
          const bx = Math.floor(d.x);
          const by = Math.floor(d.y);
          let rescued = false;
          for (let rad = 1; rad <= 3 && !rescued; rad++) {
            for (let ry = -rad; ry <= rad && !rescued; ry++) {
              for (let rx = -rad; rx <= rad && !rescued; rx++) {
                if (Math.abs(rx) !== rad && Math.abs(ry) !== rad) continue;
                const rt = getWorldTileData(bx + rx, by + ry);
                if (!rt) continue;
                if ((rt.elev || 0) > 0 && !isPlateauAccessibleToGround(bx + rx, by + ry, getWorldSeed())) continue;
                if (canDinoStandAt(sp.speciesKey, bx + rx + 0.5, by + ry + 0.5, d.footRadius)) {
                  d.x = bx + rx + 0.5;
                  d.y = by + ry + 0.5;
                  rescued = true;
                }
              }
            }
          }
        }
      }

      // Verifica colisão da base/pés com o jogador + afastamento físico confortável (impede sobreposição ao Explorador!)
      const distPlayerNow = Math.hypot(d.x - pCenterX, d.y - pCenterY);
      const minComfortSep = isFlyer ? 0 : (d.footRadius + 0.68);
      if (encounterCooldown <= 0 && !isAnyDialogOpen()) {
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
        const curTileP = getWorldTileData(Math.floor(d.x), Math.floor(d.y));
        const nextTileP = getWorldTileData(Math.floor(rx), Math.floor(ry));
        const elevBlockedP = !isAqua && isElevationTransitionBlocked(curTileP, nextTileP);
        if (!elevBlockedP && Math.hypot(rx, ry) >= 13.5 && !isInCampBounds(Math.floor(rx), Math.floor(ry)) && canDinoStandAt(sp.speciesKey, rx, ry, d.footRadius)) {
          d.x = rx;
          d.y = ry;
        }
      }
    }

    // D. Separação/repulsão reforçada entre dinossauros (impede sobreposição especialmente em criaturas grandes e nunca empurra terrestres para a água ou penhasco sem rampa)
    const canOccupy = (dino, tx, ty) => {
      if (Math.hypot(tx, ty) < 13.5 || isInCampBounds(Math.floor(tx), Math.floor(ty))) return false;
      const sk = SPECIES_MAP[dino.speciesId].speciesKey;
      if (!FLYING.has(sk) && !AQUATIC.has(sk)) {
        const fromT = getWorldTileData(Math.floor(dino.x), Math.floor(dino.y));
        const toT = getWorldTileData(Math.floor(tx), Math.floor(ty));
        if (isElevationTransitionBlocked(fromT, toT)) return false;
      }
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

      // Orientação horizontal sempre alinhada ao movimento real (nunca anda de ré!)
      if (Math.abs(realDx) > 0.0012) {
        d.faceRight = realDx > 0;
      } else if (Math.abs(d.vx || 0) > 0.015 && (d.aiState === 'walk' || d.aiState === 'chase' || d.aiState === 'flee' || d.aiState === 'protect' || d.aiState === 'hunt_prey' || d.aiState === 'watch' || d.aiState === 'follow_parent' || d.aiState === 'migrate_water')) {
        d.faceRight = d.vx > 0;
      }

      // Animação contínua de passadas sincronizada à distância percorrida (trava em idle ao parar mantendo a última direção!)
      if (realSpeed > 0.045) {
        d._isActuallyMoving = true;
        d._moveHoldT = 0.08;
        d._lastMoveSpeed = realSpeed;
        d.walkAnimPhase = (d.walkAnimPhase || 0) + Math.max(dt * 4.8, realDist * 4.2);
      } else {
        d._moveHoldT = Math.max(0, (d._moveHoldT || 0) - dt);
        const wantsMove = Math.hypot(d.vx || 0, d.vy || 0) > 0.04;
        d._isActuallyMoving = d._moveHoldT > 0 && wantsMove;
        if (!d._isActuallyMoving) d._lastMoveSpeed = 0;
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
    const sc = getDinoVisualScale(speciesId);
    if (sc < 0.95) return 'Pequeno';
    if (sc < 1.45) return 'Médio';
    if (sc < 2.15) return 'Grande';
    return 'Colossal';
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

  function markSeen(speciesId) {
    if (!state.dexSeen.includes(speciesId)) state.dexSeen.push(speciesId);
  }

  function markCaught(speciesId, variant = null) {
    markSeen(speciesId);
    const isNew = !state.dexCaught.includes(speciesId);
    if (isNew) {
      state.dexCaught.push(speciesId);
      if (typeof explorerState !== 'undefined' && state.started) {
        explorerState.triggerMood('happy', 3.0);
      }
    }
    if (variant) {
      if (!state.dexVariants) state.dexVariants = {};
      if (!state.dexVariants[speciesId]) state.dexVariants[speciesId] = [];
      if (!state.dexVariants[speciesId].includes(variant)) {
        state.dexVariants[speciesId].push(variant);
        if (typeof explorerState !== 'undefined' && state.started) {
          explorerState.triggerMood('happy', 3.0);
        }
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
    heldDirs: []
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
    lastHudKey: '',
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
    duration: 0.85,
    pendingBattle: null
  };

  let battle = null;

  function showToast(msg) {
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
        if (distCamp < 12 || !isTileOffscreen(tx, ty, 2)) continue; // Gera apenas fora da tela!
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

  // Crescimento biológico do companheiro por exploração (passos/descobertas) além de batalhas e frutas
  function grantCompanionExploreGrowth(amount = 1, sourceLabel = 'exploração') {
    const lead = getActiveLeadCompanion();
    if (!lead) return;
    const sp = SPECIES_MAP[lead.speciesId];
    if (!sp || !sp.evolveTo || !sp.growthThreshold) return;
    lead.growth = (lead.growth || 0) + amount;
    if (lead.growth >= sp.growthThreshold) {
      const nextId = sp.evolveTo;
      const wasBaby = sp.stage === 'filhote';
      lead.speciesId = nextId;
      lead.growth = 0;
      lead.moves = buildMovesFor(nextId);
      recalcDino(lead, true);
      markCaught(nextId, lead.variant);
      companion.notifyLeaderChanged();
      explorerState.triggerMood('happy', 3.4);
      Sound.evolve();
      updateTopHud();
      const pass = getCompanionPassive(lead);
      const passTxt = (wasBaby && pass && pass.active) ? ` Desbloqueou ${pass.name}!` : '';
      showToast(`✦ Companheiro cresceu por ${sourceLabel}! Agora é ${formatDinoDisplayName(lead)}!${passTxt}`);
      saveGame(true);
    }
  }

  // Fogueira Portátil (F): consome 2 Madeiras (ou reabre se já estiver perto), cura, avança ciclo dia/noite e aprimora equipamentos
  function setDayPhaseTarget(targetPhase) {
    const cur = getTimeOfDayInfo();
    // Amanhecer/Dia = 0.14, Anoitecer/Noite = 0.72
    const targetNorm = targetPhase === 'night' ? 0.72 : 0.14;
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
      Sound.campfire();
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
    const [dx, dy] = offsets[state.player.dir] || [0, 1];
    const fx = state.player.x + dx;
    const fy = state.player.y + dy;
    const frontCell = getWorldTileData(fx, fy);
    const placeX = (frontCell && !frontCell.solid && !frontCell.water && !frontCell.lava) ? fx : state.player.x;
    const placeY = (frontCell && !frontCell.solid && !frontCell.water && !frontCell.lava) ? fy : state.player.y;

    state.wood -= woodCost;
    state.activeCampfire = { x: placeX, y: placeY };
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

  function getBackpackCaps() {
    const lv = Math.max(0, Math.min(3, (state.upgrades && state.upgrades.backpack) || 0));
    return BACKPACK_TIERS[lv];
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
    return 6.5 * terrainMult * bootsBonus * stanceMult;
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

  // Pré-renderização em offscreen canvas do Cercado Expandido 16-bit (cercas rústicas de troncos com musgo e grama na base)
  function getCampPenSprites() {
    const key = 'camp_pen_sprites_v4';
    if (tileCache.has(key)) return tileCache.get(key);

    const zx = CAMP_PEN.minTileX * TILE_SIZE;
    const zy = CAMP_PEN.minTileY * TILE_SIZE;
    const zw = (CAMP_PEN.maxTileX - CAMP_PEN.minTileX + 1) * TILE_SIZE;
    const zh = (CAMP_PEN.maxTileY - CAMP_PEN.minTileY + 1) * TILE_SIZE;
    const padX = 16;
    const padTop = 24;
    const padBot = 16;
    const W = zw + padX * 2;
    const H = zh + padTop + padBot;
    const ox = padX;
    const oy = padTop;

    const gateX1 = ox + (CAMP_PEN.gateTilesX[0] - CAMP_PEN.minTileX) * TILE_SIZE;
    const gateX2 = ox + (CAMP_PEN.gateTilesX[CAMP_PEN.gateTilesX.length - 1] - CAMP_PEN.minTileX + 1) * TILE_SIZE;

    const drawHSegment = (c, x1, x2, fy) => {
      const w = x2 - x1;
      if (w <= 2) return;
      c.fillStyle = 'rgba(20, 30, 18, 0.24)';
      c.fillRect(x1, fy + 1, w, 3);
      // Duas travessas rústicas de madeira com sombreamento em 3 tons e toque sutil de musgo
      for (const railY of [fy - 11, fy - 5]) {
        c.fillStyle = '#2A180B';
        c.fillRect(x1, railY, w, 4);
        c.fillStyle = '#8C5B32';
        c.fillRect(x1, railY + 1, w, 2);
        c.fillStyle = '#C4905B';
        c.fillRect(x1, railY + 1, w, 1);
      }
      // Pontos discretos de musgo nas travessas
      for (let mx = x1 + 10; mx < x2 - 8; mx += 22) {
        c.fillStyle = '#538638';
        c.fillRect(mx, fy - 11, 5, 2);
        c.fillStyle = '#8FC254';
        c.fillRect(mx + 1, fy - 11, 3, 1);
      }
    };
    const drawPost = (c, pxPos, pyPos, isGatePost) => {
      const pw = isGatePost ? 6 : 5;
      const ph = isGatePost ? 18 : 15;
      const lx = Math.round(pxPos - pw / 2);
      c.fillStyle = 'rgba(20, 30, 18, 0.28)';
      c.fillRect(lx, pyPos, pw + 1, 3);
      c.fillStyle = '#2A180B';
      c.fillRect(lx, pyPos - ph, pw, ph + 1);
      c.fillStyle = '#7E4F2A';
      c.fillRect(lx + 1, pyPos - ph + 1, pw - 2, ph - 1);
      c.fillStyle = '#C89660';
      c.fillRect(lx + 1, pyPos - ph + 1, pw - 2, 2);
      // Tufinho de grama orgânica na base do mourão
      c.fillStyle = '#3E702A';
      c.fillRect(lx - 1, pyPos - 2, 2, 3);
      c.fillRect(lx + pw - 1, pyPos - 2, 2, 3);
      c.fillStyle = '#88BE52';
      c.fillRect(lx - 1, pyPos - 2, 1, 2);
      if (isGatePost) {
        c.fillStyle = '#9BA8AE';
        c.fillRect(lx + 1, pyPos - 10, pw - 2, 2);
        c.fillRect(lx + 1, pyPos - 5, pw - 2, 2);
      }
    };
    const drawSide = (c, sx, yTop, yBot) => {
      const h = yBot - yTop;
      c.fillStyle = 'rgba(20, 30, 18, 0.22)';
      c.fillRect(sx - 1, yTop, 5, h);
      c.fillStyle = '#3A2312';
      c.fillRect(sx - 2, yTop - 9, 4, h + 6);
      c.fillStyle = '#8B5932';
      c.fillRect(sx - 1, yTop - 8, 2, h + 4);
      for (let pyStep = yTop + 22; pyStep < yBot - 10; pyStep += 26) {
        drawPost(c, sx, pyStep, false);
      }
    };

    // 1. Camada de chão + detalhes internos (pasto, trilha no portão largo, bebedouro, palha/ninho de descanso) + cercas laterais
    const groundCv = makeOffscreen(W, H);
    const gc = groundCv.getContext('2d');
    gc.fillStyle = 'rgba(76, 132, 62, 0.26)';
    gc.fillRect(ox + 3, oy + 2, zw - 6, zh - 4);
    gc.fillStyle = 'rgba(126, 174, 84, 0.20)';
    gc.fillRect(ox + 9, oy + 8, zw - 18, zh - 16);

    // Caminho de terra batida atravessando o portão aberto largo (64px)
    gc.fillStyle = 'rgba(194, 156, 106, 0.62)';
    gc.fillRect(gateX1 + 4, oy - 10, (gateX2 - gateX1) - 8, 26);
    gc.fillStyle = 'rgba(166, 128, 80, 0.48)';
    gc.fillRect(gateX1 + 10, oy - 6, 8, 4);
    gc.fillRect(gateX2 - 22, oy + 4, 7, 3);
    gc.fillRect(gateX1 + 26, oy + 9, 6, 3);

    // Tufos sutis de grama, trevos e microflores orgânicas espalhadas no interior
    const tufts = [
      [ox + 16, oy + 26, true], [ox + 44, oy + 96, false], [ox + 88, oy + 62, true],
      [ox + 132, oy + 34, false], [ox + 158, oy + 88, true], [ox + 108, oy + 106, false],
      [ox + 26, oy + 72, false], [ox + 168, oy + 52, true]
    ];
    tufts.forEach(([tx, ty, flower]) => {
      gc.fillStyle = '#4B823E';
      gc.fillRect(tx, ty, 5, 2);
      gc.fillRect(tx + 1, ty - 2, 3, 2);
      gc.fillStyle = '#84B558';
      gc.fillRect(tx + 1, ty - 2, 2, 1);
      if (flower) {
        gc.fillStyle = '#F2DC78';
        gc.fillRect(tx + 3, ty - 3, 2, 2);
      }
    });

    // Bebedouro rústico de madeira amplo no canto nordeste interno
    const troughX = ox + zw - 34;
    const troughY = oy + 12;
    gc.fillStyle = 'rgba(18, 28, 16, 0.28)';
    gc.fillRect(troughX - 1, troughY + 9, 24, 3);
    gc.fillStyle = '#3A2312';
    gc.fillRect(troughX, troughY, 22, 11);
    gc.fillStyle = '#8A5830';
    gc.fillRect(troughX + 1, troughY + 1, 20, 9);
    gc.fillStyle = '#4A9ECE';
    gc.fillRect(troughX + 3, troughY + 3, 16, 5);
    gc.fillStyle = '#92D6F2';
    gc.fillRect(troughX + 4, troughY + 3, 8, 1);

    // Pequena área seca de descanso/palha no canto sudeste interno
    gc.fillStyle = 'rgba(196, 162, 92, 0.36)';
    gc.beginPath(); gc.ellipse(ox + zw - 36, oy + zh - 24, 22, 10, 0, 0, Math.PI * 2); gc.fill();
    gc.fillStyle = '#C9A258';
    gc.fillRect(ox + zw - 46, oy + zh - 26, 6, 2);
    gc.fillRect(ox + zw - 30, oy + zh - 22, 7, 2);

    // Cercas laterais (Oeste e Leste)
    drawSide(gc, ox, oy, oy + zh);
    drawSide(gc, ox + zw, oy, oy + zh);

    // 2. Camada da Cerca Norte (traseira com portão aberto largo em x=3..4) — inserida em actors com y = zy + 1
    const northCv = makeOffscreen(W, 30);
    const nc = northCv.getContext('2d');
    const ny = 22;
    drawHSegment(nc, ox, gateX1, ny);
    drawHSegment(nc, gateX2, ox + zw, ny);
    drawPost(nc, ox, ny, false);
    drawPost(nc, gateX1, ny, true);
    drawPost(nc, gateX2, ny, true);
    for (let pxStep = gateX2 + 32; pxStep < ox + zw - 12; pxStep += 32) {
      drawPost(nc, pxStep, ny, false);
    }
    drawPost(nc, ox + zw, ny, false);

    // 3. Camada da Cerca Sul (frontal contínua) — inserida em actors com y = zy + zh + 1
    const southCv = makeOffscreen(W, 30);
    const sc = southCv.getContext('2d');
    const sy = 22;
    drawHSegment(sc, ox, ox + zw, sy);
    for (let s = 0; s <= 6; s++) {
      drawPost(sc, ox + Math.round((zw * s) / 6), sy, false);
    }

    const pack = { groundCv, northCv, southCv, zx, zy, zw, zh, padX, padTop, nyOffset: 22 };
    tileCache.set(key, pack);
    return pack;
  }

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

  function clampCampDinoToPen(d, z) {
    // Margens internas alinhadas à madeira da cerca para que nem espécies Adultas/grandes atravessem a cerca
    const padX = Math.max(0.58, Math.min(1.05, d.footRadius + 0.30));
    const padTop = Math.max(0.52, Math.min(0.95, d.footRadius + 0.24));
    const padBot = Math.max(0.45, Math.min(0.85, d.footRadius + 0.18));
    const minX = z.minX + padX;
    const maxX = z.maxX - padX;
    const minY = z.minY + padTop;
    const maxY = z.maxY - padBot;
    let bounced = false;
    if (d.x < minX) { d.x = minX; if (d.vx < 0) { d.vx = Math.abs(d.vx) * 0.7; bounced = true; } }
    else if (d.x > maxX) { d.x = maxX; if (d.vx > 0) { d.vx = -Math.abs(d.vx) * 0.7; bounced = true; } }
    if (d.y < minY) { d.y = minY; if (d.vy < 0) { d.vy = Math.abs(d.vy) * 0.7; bounced = true; } }
    else if (d.y > maxY) { d.y = maxY; if (d.vy > 0) { d.vy = -Math.abs(d.vy) * 0.7; bounced = true; } }
    if (bounced && Math.abs(d.vx) > 0.05) d.faceRight = d.vx > 0;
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
      const sc = Math.min(1.68, getDinoVisualScale(inst.speciesId));
      const fRad = Math.max(0.32, sc * 0.30);
      if (!existing) {
        const col = idx % 4;
        const row = Math.floor(idx / 4) % 2;
        const sx = z.minX + 0.95 + col * 1.35;
        const sy = z.minY + 0.85 + row * 1.65;
        const entry = {
          uid: inst.uid,
          speciesId: inst.speciesId,
          variant: inst.variant || null,
          zoneIdx: 0,
          x: sx,
          y: sy,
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
      }
    });
    return Array.from(campDinoMap.values());
  }

  function updateCampDinos(dt, px, py, timeInfo) {
    if (!state.started || Math.hypot(px, py) > 24) return [];
    const list = syncCampDinos();
    if (list.length === 0) return list;

    const pCenterX = px + 0.5;
    const pCenterY = py + 0.5;
    const isNight = timeInfo && timeInfo.phase === 'night';
    const z = CAMP_NATURAL_ZONES[0];

    for (const d of list) {
      d._prevX = d.x;
      d._prevY = d.y;
      if (d.reactTimer > 0) d.reactTimer = Math.max(0, d.reactTimer - dt);
      const distP = Math.hypot(d.x - pCenterX, d.y - pCenterY);

      // Reação amigável ao Explorador se aproximar (só vira para olhar se estiver parado!)
      if (distP < 2.65) {
        if (d.aiState !== 'walk' && Math.abs(pCenterX - d.x) > 0.12) d.faceRight = pCenterX > d.x;
        if (d.reactTimer <= 0.15) d.reactTimer = 1.8;
        if (d.aiState === 'sleep' && distP < 1.85) {
          d.aiState = 'idle';
          d.aiTimer = 2.0;
        }
      }

      if (isNight && distP >= 1.85) {
        d.aiState = 'sleep';
        d.vx = 0;
        d.vy = 0;
      } else {
        if (d.aiState === 'sleep') {
          d.aiState = 'idle';
          d.aiTimer = 1.0 + Math.random() * 1.4;
        }
        d.aiTimer -= dt;
        if (d.aiTimer <= 0) {
          if (d.aiState === 'idle') {
            d.aiState = 'walk';
            d.aiTimer = 1.4 + Math.random() * 1.9;
            const padX = Math.max(0.75, d.footRadius + 0.45);
            const padY = Math.max(0.65, d.footRadius + 0.35);
            const tx = z.minX + padX + Math.random() * Math.max(0.4, (z.maxX - z.minX) - padX * 2);
            const ty = z.minY + padY + Math.random() * Math.max(0.4, (z.maxY - z.minY) - padY * 2);
            const ang = Math.atan2(ty - d.y, tx - d.x);
            const spd = 0.56 + Math.random() * 0.24;
            d.vx = Math.cos(ang) * spd;
            d.vy = Math.sin(ang) * spd;
            if (Math.abs(d.vx) > 0.05) d.faceRight = d.vx > 0;
          } else {
            d.aiState = 'idle';
            d.aiTimer = 1.8 + Math.random() * 2.5;
            d.vx = 0;
            d.vy = 0;
          }
        }
      }

      if (d.aiState === 'walk') {
        const prevX = d.x;
        const prevY = d.y;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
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

      // Repulsão suave em relação ao Explorador (nunca trava o jogador dentro do cercado!)
      const minPlayerSep = d.footRadius + 0.65;
      if (distP < minPlayerSep) {
        const pushAng = distP > 0.001 ? Math.atan2(d.y - pCenterY, d.x - pCenterX) : (d.phase || 0.7);
        const step = Math.min(0.24, (minPlayerSep - distP) * Math.min(1, dt * 8) + 0.02);
        d.x += Math.cos(pushAng) * step;
        d.y += Math.sin(pushAng) * step;
        clampCampDinoToPen(d, z);
      }
    }

    // Repulsão física reforçada entre dinossauros da área natural (zero empilhamento mesmo com espécies Adultas)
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
          a.x -= Math.cos(ang) * push;
          a.y -= Math.sin(ang) * push;
          b.x += Math.cos(ang) * push;
          b.y += Math.sin(ang) * push;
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
      if (Math.abs(realDx) > 0.0012) {
        d.faceRight = realDx > 0;
      } else if (d.aiState === 'walk' && Math.abs(d.vx || 0) > 0.015) {
        d.faceRight = d.vx > 0;
      }
      if (realSpeed > 0.045) {
        d._isActuallyMoving = true;
        d._moveHoldT = 0.08;
        d.walkAnimPhase = (d.walkAnimPhase || 0) + Math.max(dt * 4.5, realDist * 4.2);
      } else {
        d._moveHoldT = Math.max(0, (d._moveHoldT || 0) - dt);
        d._isActuallyMoving = d._moveHoldT > 0 && d.aiState === 'walk';
      }
    }

    return list;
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

  function openCampDinoModal(campDino) {
    const dlg = document.getElementById('modal-camp-dino');
    const title = document.getElementById('camp-dino-title');
    const sub = document.getElementById('camp-dino-subtitle');
    const body = document.getElementById('camp-dino-body');
    if (!dlg || !body) return;
    const inst = state.party.find((d) => d.uid === campDino.uid) || state.storage.find((d) => d.uid === campDino.uid);
    if (!inst) return;
    const sp = SPECIES_MAP[inst.speciesId];

    if (title) title.textContent = `🦖 ${formatDinoDisplayName(inst)}`;
    if (sub) sub.textContent = `Área Natural do Acampamento · HP ${inst.hp}/${inst.maxHp}`;
    body.innerHTML = '';

    const info = document.createElement('div');
    info.className = 'nest-info-box';
    info.textContent = `${sp.speciesName} está descansando em segurança na Área Natural do Acampamento Base. Você pode chamá-lo como companheiro ativo ou fazer um carinho!`;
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
      Sound.eat();
      showToast(`♥ ${sp.speciesName} adorou o carinho no Acampamento!`);
      dlg.close();
    });
    actions.appendChild(btnPet);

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
        explorerState.triggerMood('happy', 2.0);
        showToast(`⛏ Rocha quebrada! Encontrou 🦴 +1 Fóssil (${state.fossils})!`);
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
    const isLight = cell.prop.kind === 'fallen_log' || cell.prop.kind === 'tree_fern' || cell.prop.kind === 'tree_dead';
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
    const isTree = cell.prop.kind !== 'fallen_log';
    const propTheme = (cell.prop && cell.prop.theme) || 'meadow';
    // Partículas de lascas de madeira e folhas caindo
    for (let i = 0; i < 8; i++) {
      stepFx.push({
        kind: i < 5 ? 'dirt' : 'leaf',
        x: pxW + (Math.random() - 0.5) * 14,
        y: (i < 5 ? pyW + 4 : pyW - 18) + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 68,
        vy: -34 - Math.random() * 30,
        t: 0,
        dur: 0.46 + Math.random() * 0.22,
        col: i < 5 ? (i % 2 === 0 ? '#D8AF74' : '#8A5A2F') : (propTheme === 'snow' ? '#E4F4FC' : '#58A846')
      });
    }

    if (rec.hits < rec.maxHits) {
      Sound.chop();
      showToast(`🪓 Cortando com o Machado (${rec.hits}/${rec.maxHits})...`);
      return true;
    }

    // Derrubou a árvore ou tronco caído!
    chopProgressMap.delete(key);
    const woodGain = (isLight ? 2 : 3) + toolsLv;
    state.wood = (state.wood || 0) + woodGain;
    const droppedBerry = Math.random() < 0.38;
    if (droppedBerry) state.bag.berries = (state.bag.berries || 0) + 1;

    if (!state.choppedTrees || typeof state.choppedTrees !== 'object') state.choppedTrees = {};
    state.choppedTrees[key] = getCurrentDayCycleFloat();

    // Atualiza o chunk em memória: passagem liberada e toco de madeira no lugar
    const { cx, cy } = worldToChunk(tx, ty);
    const ch = chunkCache.get(chunkKey(cx, cy));
    if (ch) {
      const lx = tx - cx * CHUNK_SIZE;
      const ly = ty - cy * CHUNK_SIZE;
      const oldProp = ch.cells[ly][lx].prop;
      ch.cells[ly][lx].solid = false;
      ch.solid[ly][lx] = false;
      ch.props = ch.props.filter((p) => !(p.tx === tx && p.ty === ty));
      if (isTree) {
        const stump = { kind: 'stump', tx, ty, v: (oldProp && oldProp.v) || 0, theme: (oldProp && oldProp.theme) || 'meadow' };
        ch.cells[ly][lx].prop = stump;
        ch.props.push(stump);
      } else {
        ch.cells[ly][lx].prop = null;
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
    explorerState.triggerMood('happy', 1.8);
    updateTopHud();
    const berryTxt = droppedBerry ? ' + 1 Fruta Silvestre!' : '!';
    showToast(`🪓 Caminho aberto! +${woodGain} Madeiras (${state.wood} 🪵)${berryTxt}`);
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
    const isCarn = CARNIVORE_DIET.has(sp.speciesKey);
    const preferred = (foodId === 'fish' && isCarn) || (foodId === 'berries' && !isCarn);
    const growthGain = preferred ? 2 : 1;

    state.bag[foodId] -= 1;
    dino.hp = Math.min(dino.maxHp, dino.hp + item.heal);
    Sound.eat();

    if (sp.evolveTo && sp.growthThreshold) {
      dino.growth = (dino.growth || 0) + growthGain;
      if (dino.growth >= sp.growthThreshold) {
        const nextId = sp.evolveTo;
        dino.speciesId = nextId;
        dino.growth = 0;
        dino.moves = buildMovesFor(nextId);
        recalcDino(dino, true);
        markCaught(nextId, dino.variant);
        explorerState.triggerMood('happy', 3.0);
        Sound.evolve();
        updateTopHud();
        showToast(`Crescimento natural! Tornou-se ${formatDinoDisplayName(dino)}!`);
      } else {
        showToast(`${sp.speciesName} adorou ${item.short}${preferred ? ' (dieta ideal!)' : ''}! Crescimento avançou.`);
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

    // 2. Estruturas interativas do Acampamento Base
    const struct = CAMP_STRUCT_MAP.get(`${fx},${fy}`);
    if (struct) {
      triggerCampAction(struct.action);
      return;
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

    // 3. Cristal de âmbar minerável à frente
    const underCell = getWorldTileData(state.player.x, state.player.y);
    const cell = getWorldTileData(fx, fy);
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
    if (underCell && underCell.prop && POI_META[underCell.prop.kind]) {
      interactPoiAt(underCell.prop, state.player.x, state.player.y);
      return;
    }
    if (cell && cell.prop && POI_META[cell.prop.kind]) {
      interactPoiAt(cell.prop, fx, fy);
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
      if (kind === 'ancient_ruins') showToast('🏛 Ruínas Antigas já exploradas. As inscrições pré-históricas permanecem intactas.');
      else if (kind === 'giant_skeleton') showToast('🦴 Esqueleto Gigante já escavado.');
      else if (kind === 'amber_crater') showToast('✦ Cratera de Âmbar já minerada. Verifique os cristais ao redor!');
      return;
    }

    // Fósseis (giant_skeleton) e crateras de âmbar (amber_crater) exigem múltiplos golpes antes de quebrar e sumir do mapa
    if (kind === 'giant_skeleton' || kind === 'amber_crater') {
      const res = hitBreakableResourceAt(tx, ty, kind);
      if (!res.broken) return;
    }

    state.lootedPois.push(key);
    prop.v = ((prop.v | 0) & 1) | 2;

    if (kind === 'ancient_ruins') {
      const r = hashInt2(tx, ty, getWorldSeed() + 991);
      const bonusCr = 45 + Math.floor(r * 45);
      state.credits = (state.credits || 0) + bonusCr;
      let extraMsg = '';
      if (r < 0.45) {
        state.fragments = (state.fragments || 0) + 2;
        extraMsg = ' e +2 Âmbar ✦';
      } else {
        state.fossils = (state.fossils || 0) + 1;
        extraMsg = ' e +1 Fóssil Raro 🦴';
      }
      explorerState.triggerAction('discover', 0.85);
      explorerState.triggerMood('happy', 2.6);
      Sound.fossil();
      updateTopHud();
      showToast(`🏛 Tesouro das Ruínas Antigas! +${bonusCr} CR${extraMsg}.`);
      saveGame(true);
      return;
    }

    if (kind === 'giant_skeleton') {
      const toolsLv = (state.upgrades && state.upgrades.tools) || 0;
      const fossilsGain = 2 + (toolsLv > 0 || hashInt2(tx, ty, getWorldSeed() + 733) > 0.55 ? 1 : 0);
      const bonusCr = 30;
      addCappedResource('fossils', fossilsGain);
      state.credits = (state.credits || 0) + bonusCr;
      // Remove imediatamente o fóssil do mapa (sprite, colisão e interação) e salva no estado do mundo
      removeBreakablePropAt(tx, ty, { poiType: 'giant_skeleton' });
      const fx = tx * TILE_SIZE + 16;
      const fy = ty * TILE_SIZE + 18;
      for (let i = 0; i < 7; i++) {
        stepFx.push({
          kind: 'dirt',
          x: fx + (Math.random() - 0.5) * 14,
          y: fy + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 56,
          vy: -30 - Math.random() * 24,
          t: 0,
          dur: 0.32 + Math.random() * 0.12,
          col: i % 2 === 0 ? '#EAE0C6' : '#8E7354'
        });
      }
      if (stepFx.length > 64) stepFx.splice(0, stepFx.length - 64);
      explorerState.triggerAction('dig', 0.55);
      explorerState.triggerMood('happy', 2.4);
      Sound.fossil();
      updateTopHud();
      showToast(`⛏ Fóssil escavado e removido! +${fossilsGain} Fósseis 🦴 e +${bonusCr} CR!`);
      saveGame(true);
      return;
    }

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

    if (title) title.textContent = `🥚 Ninho de ${sp.speciesName}`;
    if (sub) sub.textContent = isStealth
      ? 'Modo Furtivo ativo: você pode escanear sem enfurecer os adultos!'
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
      registerPoiMarker('nest', nestProp.tx, nestProp.ty, sp.speciesName);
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
      : eggs.length >= 3
        ? '🥚 Incubadora Cheia (3/3)'
        : '🥚 Coletar Ovo';
    btnCollect.disabled = alreadyCollected || eggs.length >= 3;
    btnCollect.addEventListener('click', () => {
      if (!Array.isArray(state.incubatingEggs)) state.incubatingEggs = [];
      if (!Array.isArray(state.lootedPois)) state.lootedPois = [];
      const babyId = getBabyStageId(sp.id);
      const varRoll = Math.random();
      const variant = varRoll < CHROMATIC_RATE ? (Math.random() < 0.5 ? 'albino' : 'melanico') : null;
      const curCycle = state.dayCycles || 0;
      state.incubatingEggs.push({
        id: `egg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speciesId: babyId,
        speciesName: sp.speciesName,
        collectedCycle: curCycle,
        readyCycle: curCycle + 1,
        variant
      });
      state.lootedPois.push(nestKey);
      markSeen(babyId);
      const alerted = alertAdultsNearNest(sp.speciesKey, nestProp.tx, nestProp.ty);
      Sound.fossil();
      updateTopHud();
      showToast(alerted > 0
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
    Sound.evolve();
    explorerState.triggerMood('happy', 3.4);
    updateTopHud();
    showToast(`🐣 Um ${formatDinoDisplayName(dino)} chocou e entrou para ${where}!`);
    progressMission('hatch_egg_1', 1);
    saveGame(true);
    return dino;
  }

  /* ---- Pequenos Eventos de Mundo (Manadas, Meteoro Noturno e Sombras de Pterossauros) ---- */
  const worldEventsState = {
    pteroTimer: 26,
    pteroActive: false,
    pteroPool: [], // 6 sombras pré-alocadas (zero alocação por frame)
    meteorTimer: 44,
    meteorAnim: null, // { sx, sy, ex, ey, t, dur, targetTx, targetTy }
    herdEventTimer: 52,
    activeHerdRoute: null // { herdId, vx, vy, timer }
  };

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
    for (let attempt = 0; attempt < 28; attempt++) {
      const ang = (attempt / 28) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 5 + (attempt % 5);
      const tx = Math.round(px + Math.cos(ang) * dist);
      const ty = Math.round(py + Math.sin(ang) * dist);
      if (Math.hypot(tx, ty) < 9.5) continue; // Nunca no Acampamento Base
      const c = getWorldTileData(tx, ty);
      if (!c || c.water || c.shallow || c.lava || c.solid || c.prop) continue;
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
      sx: endScreenX - 240,
      sy: Math.max(-40, endScreenY - 260),
      ex: endScreenX,
      ey: endScreenY,
      t: 0,
      dur: 1.25,
      targetTx: spot.tx,
      targetTy: spot.ty
    };
    Sound.chromatic();
    showToast('☄ Um meteoro cruzou o céu noturno! Procure a cratera brilhante por perto.');
    return spot;
  }

  function spawnMeteorCraterAt(tx, ty) {
    if (!state.worldEvents) state.worldEvents = { meteorCrater: null };
    if (state.worldEvents.meteorCrater) {
      removePoiMarker('meteor', state.worldEvents.meteorCrater.x, state.worldEvents.meteorCrater.y);
    }
    state.worldEvents.meteorCrater = {
      x: tx,
      y: ty,
      createdCycle: state.dayCycles || 0,
      collected: false
    };
    registerPoiMarker('meteor', tx, ty, 'Cratera de Meteoro');
    saveGame(true);
  }

  function collectMeteorCrater() {
    const mc = state.worldEvents && state.worldEvents.meteorCrater;
    if (!mc || mc.collected) return;
    mc.collected = true;
    removePoiMarker('meteor', mc.x, mc.y);
    state.worldEvents.meteorCrater = null;
    state.fragments = (state.fragments || 0) + 2;
    state.fossils = (state.fossils || 0) + 1;
    explorerState.triggerAction('dig', 0.85);
    explorerState.triggerMood('happy', 3.0);
    Sound.fossil();
    updateTopHud();
    showToast('☄ Cratera de Meteoro escavada! +2 Âmbar ✦ e +1 Fóssil Raro 🦴!');
    saveGame(true);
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

    // 2. Meteoro Noturno (rastro no céu → cratera temporária acessível com Âmbar/Fóssil)
    if (worldEventsState.meteorAnim) {
      const m = worldEventsState.meteorAnim;
      m.t += dt;
      if (m.t >= m.dur) {
        const tx = m.targetTx;
        const ty = m.targetTy;
        worldEventsState.meteorAnim = null;
        spawnMeteorCraterAt(tx, ty);
        Sound.thunder();
      }
    } else if (timeInfo.phase === 'night' && !(state.worldEvents && state.worldEvents.meteorCrater)) {
      worldEventsState.meteorTimer -= dt;
      if (worldEventsState.meteorTimer <= 0) {
        worldEventsState.meteorTimer = 55 + Math.random() * 45;
        triggerMeteorEvent();
      }
    }

    // Expira cratera antiga após 2 ciclos completos sem coleta
    const mc = state.worldEvents && state.worldEvents.meteorCrater;
    if (mc && (state.dayCycles || 0) - (mc.createdCycle || 0) >= 2) {
      removePoiMarker('meteor', mc.x, mc.y);
      state.worldEvents.meteorCrater = null;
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

    // 2. Meteoro Noturno cruzando o céu com rastro luminoso
    if (worldEventsState.meteorAnim) {
      const m = worldEventsState.meteorAnim;
      const u = Math.min(1, m.t / m.dur);
      const mx = m.sx + (m.ex - m.sx) * u;
      const my = m.sy + (m.ey - m.sy) * u;
      const tx = m.sx + (m.ex - m.sx) * Math.max(0, u - 0.26);
      const ty = m.sy + (m.ey - m.sy) * Math.max(0, u - 0.26);
      ctx.save();
      const grad = ctx.createLinearGradient(tx, ty, mx, my);
      grad.addColorStop(0, 'rgba(120, 200, 255, 0)');
      grad.addColorStop(0.6, 'rgba(255, 186, 82, 0.72)');
      grad.addColorStop(1, 'rgba(255, 252, 224, 0.98)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 6, 6);
      ctx.restore();
    }
  }

  function tryStartMove(dir) {
    if (mode !== 'EXPLORE' || moveState.moving) return;
    state.player.dir = dir;
    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offsets[dir];
    let nx = state.player.x + dx;
    let ny = state.player.y + dy;

    // Física exata da cerca de madeira do Cercado (0, 0) + deslize suave nas quinas do portão aberto
    if (isCampFenceEdgeBlocked(state.player.x, state.player.y, nx, ny)) {
      const gateMin = CAMP_PEN.gateTilesX[0];
      const gateMax = CAMP_PEN.gateTilesX[CAMP_PEN.gateTilesX.length - 1];
      const onGateApproach = (dir === 'down' && state.player.y === CAMP_PEN.minTileY - 1) || (dir === 'up' && state.player.y === CAMP_PEN.minTileY);
      if (onGateApproach && state.player.x === gateMin - 1 && !isTileSolidWorld(gateMin, state.player.y) && !CAMP_NPCS.some((n) => n.x === gateMin && n.y === state.player.y)) {
        nx = gateMin;
        ny = state.player.y;
      } else if (onGateApproach && state.player.x === gateMax + 1 && !isTileSolidWorld(gateMax, state.player.y) && !CAMP_NPCS.some((n) => n.x === gateMax && n.y === state.player.y)) {
        nx = gateMax;
        ny = state.player.y;
      } else {
        return;
      }
    }

    if (CAMP_NPCS.some((n) => n.x === nx && n.y === ny)) return;
    const curCell = getWorldTileData(state.player.x, state.player.y);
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
    if (isElevationTransitionBlocked(curCell, nextCell)) return;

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
      if (isShallowWaterCell(cell) || hasFoliage || cell.ground === 1 || cell.ground === 12 || cell.ground === 15 || cell.ground === 21 || cell.ground === 25) {
        Sound.stepGrass();
      }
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

    if (enemy.variant) Sound.chromatic();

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
      showToast('Sem PP neste golpe!');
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

        if (curSp.evolveTo && curSp.growthThreshold) {
          pDino.growth = (pDino.growth || 0) + enemyBio.growthYield;
          if (pDino.growth >= curSp.growthThreshold) {
            shouldGrow = true;
          } else {
            gainMsgs.push(`${formatDinoDisplayName(pDino)} se fortaleceu com o encontro e está amadurecendo!`);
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
        showToast('HP já está cheio!');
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

  function tryRunFromBattle() {
    Sound.back();
    encounterCooldown = 2.4;
    battle.queue = [
      { text: 'Você escapou em segurança para a trilha!' },
      { action: () => endBattle(true) }
    ];
    runNextBattleStep();
  }

  function endBattle(shouldSave) {
    battle = null;
    mode = 'EXPLORE';
    encounterCooldown = Math.max(encounterCooldown, 1.4);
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

  const camera = {
    x: 0,
    y: 0,
    snap: true
  };

  let vignetteCanvas = null;
  const battleBgCache = {};
  let particleTheme = '';

  function resizeViewportCanvas() {
    const wrap = canvas.parentElement;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    if (rect.width < 32 || rect.height < 32) return;

    // Mantém resolução lógica dentro dos 3x3 chunks ativos (1024x1024 px garantidos)
    // priorizando escala inteira nítida para pixel art sem distorcer o aspect ratio
    const MIN_W = 352;
    const MAX_W = 960;
    const MIN_H = 320;
    const MAX_H = 640;
    const TARGET_H = 460;

    const minIntScale = Math.max(1, Math.ceil(Math.max(rect.width / MAX_W, rect.height / MAX_H)));
    const maxIntScale = Math.floor(Math.min(rect.width / MIN_W, rect.height / MIN_H));

    let w;
    let h;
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
      w = Math.round(rect.width / bestScale);
      h = Math.round(rect.height / bestScale);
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
    }

    w = Math.max(MIN_W, Math.min(MAX_W, w));
    h = Math.max(MIN_H, Math.min(MAX_H, h));

    if (w !== viewW || h !== viewH || canvas.width !== w || canvas.height !== h) {
      viewW = w;
      viewH = h;
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingEnabled = false;
      vignetteCanvas = null;
      severeVignetteCanvas = null;
      Object.keys(battleBgCache).forEach((k) => delete battleBgCache[k]);
      particleTheme = '';
      camera.snap = true;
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
    resizeViewportCanvas();
    requestAnimationFrame(() => resizeViewportCanvas());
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
    forest:    [['mushroom', 0.07], ['root', 0.09], ['leaves', 0.07], ['flower', 0.03]],
    volcano:   [['crack', 0.10], ['ember', 0.04], ['bone', 0.015], ['pebble', 0.02]],
    sanctuary: [['flower', 0.14], ['crystal', 0.05], ['tuft', 0.05]]
  };

  const DECOR_FLOWERS = {
    valley:    ['#F6E27A', '#FFFFFF', '#E88AA8', '#9CC8F2'],
    forest:    ['#8FB8F2', '#D8A8F0', '#F6E27A'],
    sanctuary: ['#FFE47A', '#7AF0E8', '#FFFFFF']
  };

  const DECOR_TUFT = {
    valley:    ['#2C6733', '#7CC66D'],
    swamp:     ['#1F382E', '#60997A'],
    canyon:    ['#8A6A3C', '#DEC48E'],
    forest:    ['#1B4022', '#5BA660'],
    volcano:   ['#2A282D', '#58545D'],
    sanctuary: ['#316641', '#9CE0A6']
  };

  const DECOR_STONE = {
    valley: '#8A8F8C', swamp: '#5E7570', canyon: '#A8825A', forest: '#6E7A6A', volcano: '#4A474E', sanctuary: '#B0B7A8'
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
    const n = theme === 'volcano' ? 36 : theme === 'snow' ? 42 : theme === 'swamp' ? 22 : theme === 'sanctuary' ? 28 : 24;
    for (let i = 0; i < n; i++) {
      particles.push({ x: rng() * viewW, y: rng() * viewH, s: rng(), p: rng() * 6.28, k: (rng() * 3) | 0 });
    }
  }

  function updateDrawParticles(dt, theme) {
    ensureParticles(theme);
    const t = animTick;
    for (const q of particles) {
      if (theme === 'snow') {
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
        q.y -= (16 + q.s * 26) * dt;
        q.x += Math.sin(t * 1.6 + q.p) * 12 * dt;
        if (q.y < -4) { q.y = viewH + 4; q.x = Math.random() * viewW; }
        const a = 0.35 + 0.45 * Math.abs(Math.sin(t * 4 + q.p));
        ctx.globalAlpha = q.k === 2 ? a * 0.55 : a;
        ctx.fillStyle = q.k === 0 ? '#FF9A3C' : q.k === 1 ? '#FFD25A' : '#8A7A80';
        const sz = q.k === 2 ? 3 : 2;
        ctx.fillRect(Math.round(q.x), Math.round(q.y), sz, sz);
      } else if (theme === 'swamp') {
        // Faixas sutis de névoa e esporos aquáticos
        q.x += (10 + q.s * 14) * dt;
        q.y += Math.sin(t * 0.9 + q.p) * 4 * dt;
        if (q.x > viewW + 30) { q.x = -30; q.y = Math.random() * viewH; }
        if (q.k === 0) {
          // névoa macia: 3 faixas sobrepostas com opacidade baixa
          const mx = Math.round(q.x);
          const my = Math.round(q.y);
          ctx.fillStyle = '#B8ECE4';
          ctx.globalAlpha = 0.05 + 0.03 * q.s;
          ctx.fillRect(mx - 10, my - 2, 56, 8);
          ctx.globalAlpha = 0.07 + 0.04 * q.s;
          ctx.fillRect(mx, my, 36, 5);
          ctx.globalAlpha = 0.09 + 0.04 * q.s;
          ctx.fillRect(mx + 8, my + 1, 20, 3);
        } else {
          ctx.globalAlpha = 0.38;
          ctx.fillStyle = '#9CF0D8';
          ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
        }
      } else if (theme === 'canyon') {
        q.x += (18 + q.s * 22) * dt;
        q.y += Math.sin(t * 1.3 + q.p) * 5 * dt;
        if (q.x > viewW + 4) { q.x = -4; q.y = Math.random() * viewH; }
        if (q.k === 0) {
          // brilhos cintilantes dos cristais de âmbar
          const tw = Math.max(0, Math.sin(t * 3.4 + q.p * 3));
          ctx.globalAlpha = 0.25 + 0.75 * tw;
          ctx.fillStyle = '#FFF2B8';
          const gx = Math.round(q.x);
          const gy = Math.round(q.y);
          ctx.fillRect(gx, gy, 2, 2);
          if (tw > 0.6) {
            ctx.fillRect(gx - 2, gy, 6, 1);
            ctx.fillRect(gx, gy - 2, 1, 6);
          }
        } else {
          ctx.globalAlpha = 0.32 + 0.32 * q.s;
          ctx.fillStyle = q.k === 1 ? '#FFE29A' : '#E2BA78';
          ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
        }
      } else if (theme === 'forest') {
        // Vagalumes dourados e folhas sob a copa densa
        q.x += Math.sin(t * 1.5 + q.p) * 10 * dt + 6 * dt;
        q.y += (8 + q.s * 9) * dt;
        if (q.y > viewH + 4) { q.y = -4; q.x = Math.random() * viewW; }
        if (q.x > viewW + 4) q.x = -4;
        ctx.globalAlpha = 0.45 + 0.35 * Math.abs(Math.sin(t * 3 + q.p));
        ctx.fillStyle = q.k === 0 ? '#D8FF8A' : q.k === 1 ? '#78C868' : '#E0A448';
        ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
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

  /* ---- Dinossauro companheiro que segue o Explorador mantendo distância confortável (1 a 2 tiles atrás/ao lado, sem sobrepor!) ---- */
  function findCompanionOffsetSpot(px, py, dir = 'down', desiredSteps = 1) {
    // Prioriza posições laterais/diagonais ou a 2 tiles verticalmente para o companheiro nunca ficar escondido atrás do boné do Explorador!
    const backMap = {
      up:    [[-1, 1], [1, 1], [0, 2], [-1, 0], [1, 0], [0, 1]],
      down:  [[-1, -1], [1, -1], [-1, 0], [1, 0], [0, -2], [0, -1]],
      left:  [[1, 0], [2, 0], [1, 1], [1, -1], [0, 1], [0, -1]],
      right: [[-1, 0], [-2, 0], [-1, 1], [-1, -1], [0, 1], [0, -1]]
    };
    const baseList = backMap[dir] || backMap.down;
    // Se o companheiro for médio/grande, prefere ficar a ~2 tiles atrás/diagonal para não cobrir o Explorador
    const list = desiredSteps >= 2
      ? [[baseList[0][0] * 2, baseList[0][1] * 2], [baseList[1][0] * 2, baseList[1][1] * 2], [baseList[2][0], baseList[2][1]], ...baseList]
      : baseList;
    for (const [ox, oy] of list) {
      const tx = px + ox;
      const ty = py + oy;
      if (!isTileSolidWorld(tx, ty)) return { x: tx, y: ty };
    }
    return { x: px + baseList[0][0], y: py + baseList[0][1] };
  }

  const companion = {
    mapId: '', x: -1, y: 2, fromX: -1, fromY: 2, toX: -1, toY: 2, moving: false, faceRight: true,
    leadUid: '', swapPulse: 0, trail: [],
    reaction: null,     // { kind: 'rare'|'predator'|'fossil', label: string, color: string, border: string, timer: number }
    scanTimer: 0,
    alertedKeys: new Set(),
    getDesiredGap() {
      const lead = getActiveLeadCompanion();
      const sc = lead ? getDinoVisualScale(lead.speciesId) : 0.7;
      return sc >= 1.15 ? 2 : 1; // Filhotes: 1 tile; Jovens/Adultos/Alfas: 2 tiles de folga!
    },
    reset(mapId, px, py) {
      this.mapId = mapId;
      const gap = this.getDesiredGap();
      const spot = findCompanionOffsetSpot(px, py, state.player.dir || 'down', gap);
      this.x = spot.x;
      this.y = spot.y;
      this.fromX = spot.x;
      this.fromY = spot.y;
      this.toX = spot.x;
      this.toY = spot.y;
      this.moving = false;
      this.trail = [{ x: px, y: py }];
      this.faceRight = px >= spot.x;
    },
    begin(prevPx, prevPy) {
      this.trail.push({ x: prevPx, y: prevPy });
      if (this.trail.length > 5) this.trail.shift();
      const gap = this.getDesiredGap();
      const distToNewPlayer = Math.hypot(this.x - moveState.toX, this.y - moveState.toY);
      // Só avança se estiver além da distância de folga confortável (1–2 tiles), sem nunca invadir o tile do Explorador!
      if (distToNewPlayer <= gap + 0.15) {
        this.moving = false;
        this.fromX = this.x;
        this.fromY = this.y;
        this.toX = this.x;
        this.toY = this.y;
        return;
      }
      const targetIdx = Math.max(0, this.trail.length - gap);
      let target = this.trail[targetIdx] || { x: prevPx, y: prevPy };
      if ((target.x === moveState.toX && target.y === moveState.toY) || isTileSolidWorld(target.x, target.y)) {
        target = findCompanionOffsetSpot(moveState.toX, moveState.toY, state.player.dir || 'down', gap);
      }
      this.fromX = this.x;
      this.fromY = this.y;
      this.toX = target.x;
      this.toY = target.y;
      this.moving = (this.toX !== this.fromX || this.toY !== this.fromY);
      if (this.toX > this.fromX) this.faceRight = true;
      else if (this.toX < this.fromX) this.faceRight = false;
    },
    end() {
      if (this.moving) {
        const prevX = this.fromX;
        const prevY = this.fromY;
        this.x = this.toX;
        this.y = this.toY;
        this.moving = false;
        // O dinossauro companheiro (Filhote, Jovem, Adulto ou Alfa) também deixa pegadas proporcionais na neve/areia/lama/terra!
        const lead = getActiveLeadCompanion();
        if (lead) {
          const moved = Math.hypot(this.x - prevX, this.y - prevY);
          const sc = getDinoVisualScale(lead.speciesId);
          this._trackStepDist = (this._trackStepDist || 0) + moved;
          if (this._trackStepDist >= getTrackStrideFor(lead.speciesId, sc)) {
            this._trackStepDist = 0;
            pushDynamicTrack({
              speciesId: lead.speciesId,
              x: this.x + 0.5,
              y: this.y + 0.5,
              vx: this.x - prevX,
              vy: this.y - prevY,
              faceRight: this.faceRight,
              scale: sc,
              _trackFootSide: this._trackFootSide || 1
            });
            this._trackFootSide = -(this._trackFootSide || 1);
          }
        }
      }
      // Garantia extra: se por qualquer motivo ficar colado no mesmo tile do jogador, desliza 1 tile atrás
      if (this.x === state.player.x && this.y === state.player.y) {
        const spot = findCompanionOffsetSpot(state.player.x, state.player.y, state.player.dir || 'down', this.getDesiredGap());
        this.x = spot.x;
        this.y = spot.y;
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
    const tooFar = distP > 3.5;
    const overlapping = distP < 0.85;
    if (companion.mapId !== 'world' || ((tooFar || overlapping) && !moveState.moving)) {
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
    const stepRate = 7.6 * speedMult;
    const isSleepPose = pose === 'sleep';
    const isDrinkPose = pose === 'drink';
    const isRoarPose = pose === 'roar';
    // Ciclo contínuo de passadas sincronizado ao deslocamento real: [1, 0, 3, 2] inicia já com passada aberta (zero deslize em idle!)
    const WALK_CYCLE = [1, 0, 3, 2];
    const walkStepIdx = walkPhase !== null
      ? (Math.floor(walkPhase) & 3)
      : (Math.floor(animTick * stepRate + phase * 2) & 3);
    const walkFrame = (flyer || aquatic)
      ? (Math.floor(animTick * (flyer ? 7.2 : 4.2) * speedMult + phase * 2) & 3)
      : (walking ? WALK_CYCLE[walkStepIdx] : 0);
    const sprite = getDinoMapSprite(speciesId, variant, walkFrame);
    const drawSize = Math.round(48 * scale);
    const drawW = Math.round(drawSize * (sprite._scaleW || 1));
    const drawH = Math.round(drawSize * (sprite._scaleH || 1));
    const anchorX = Math.round(drawW * (sprite._footX || 0.5));
    const anchorY = Math.round(drawH * (sprite._footY || 0.89));
    const stepSin = walkPhase !== null ? Math.sin(walkPhase * (Math.PI * 0.5)) : Math.sin(animTick * stepRate + phase);
    const bob = flyer
      ? Math.round(Math.sin(animTick * 4.5 + phase) * 3.5) - Math.round(22 * scale)
      : aquatic
        ? Math.round(Math.sin(animTick * 3.2 + phase) * 1.6)
        : isSleepPose
          ? 3
          : (walking ? Math.round(Math.abs(stepSin) * -2.2) : Math.round(Math.sin(animTick * 2.4 + phase) * 0.6));

    const dy = Math.round(footPxY - anchorY + bob);
    const isAlfa = sp.stage === 'alfa';

    // Feixe/halo traseiro discreto (10–14% de opacidade) desenhado ATRÁS do sprite (respeita Y-sorting sem nunca ofuscar a anatomia)
    if (variant) {
      const rarePulse = 0.88 + 0.12 * Math.sin(animTick * 2.8 + phase);
      const beamW = Math.round(drawSize * 0.44 * rarePulse);
      const beamH = Math.round(drawH * 0.92);
      const bx = Math.round(footPxX);
      const by = Math.round(footPxY - Math.round(drawSize * 0.08));
      const beamTopY = by - beamH;
      ctx.save();
      const beamGrad = ctx.createLinearGradient(bx, beamTopY, bx, by);
      if (variant === 'albino') {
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
        variant === 'albino' ? 'rgba(245, 239, 230, 0.14)' : 'rgba(255, 214, 96, 0.15)'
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
    const scaleY = isSleepPose
      ? (0.78 + Math.sin(animTick * 1.35 + phase) * 0.035) // Deitado com respiração lenta
      : isRoarPose
        ? (1.06 + Math.sin(animTick * 14) * 0.03)
        : 1;
    const tiltRad = isDrinkPose
      ? (0.14 + Math.abs(Math.sin(animTick * 2.4 + phase)) * 0.10) * (faceRight ? 1 : -1)
      : isRoarPose
        ? -0.09 * (faceRight ? 1 : -1)
        : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = Boolean(sprite._isSmoothDino);
    if (sprite._isSmoothDino) ctx.imageSmoothingQuality = 'high';
    ctx.translate(Math.round(footPxX), Math.round(footPxY + bob));
    if (tiltRad !== 0) ctx.rotate(tiltRad);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(sprite, 0, 0, sprite.width, sprite.height, -anchorX, -anchorY, drawW, drawH);
    ctx.restore();

    // Estrelinhas discretas ✦ orbitando na borda externa de Alfas (sem cobrir o sprite)
    if (isAlfa && !variant) {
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
      ctx.fillStyle = '#141a1c';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('✦', Math.round(cx - 4), Math.round(dy + 6));
      ctx.fillStyle = '#FFD858';
      ctx.fillText('✦', Math.round(cx - 5), Math.round(dy + 5));
    }

    // Estrelinhas discretas (✦) ao redor de variantes Albinas e Melânicas (nunca ofuscam o sprite!)
    if (variant) {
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
        ctx.fillStyle = variant === 'albino' ? '#E8DEC8' : '#F2C652';
        ctx.fillRect(sx - 2, sy, 5, 1);
        ctx.fillRect(sx, sy - 2, 1, 5);
        ctx.fillStyle = variant === 'albino' ? '#F5EFE6' : '#FFF3C4';
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.fillStyle = '#141a1c';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('✦', Math.round(cx - 4), Math.round(dy + 5));
      ctx.fillStyle = variant === 'albino' ? '#F5EFE6' : '#FFE066';
      ctx.fillText('✦', Math.round(cx - 5), Math.round(dy + 4));

      // Rótulo elegante de variante rara abaixo da criatura (estilo REF6ED4004.jpg)
      const varMeta = VARIANT_META[variant];
      if (varMeta) {
        const tagText = `✦ ${sp.speciesName} ${varMeta.label}`;
        ctx.font = 'bold 11px system-ui, sans-serif';
        const twPx = Math.ceil(ctx.measureText(tagText).width) + 14;
        const tx = Math.round(footPxX - twPx / 2);
        const ty = Math.round(footPxY + 6);
        ctx.fillStyle = 'rgba(22, 28, 28, 0.86)';
        ctx.fillRect(tx, ty, twPx, 17);
        ctx.strokeStyle = variant === 'albino' ? '#D6C8B4' : '#F2B844';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx + 0.5, ty + 0.5, twPx - 1, 16);
        ctx.fillStyle = variant === 'albino' ? '#F5EFE6' : '#FFE28A';
        ctx.fillText(tagText, tx + 7, ty + 12);
      }
    }
  }

  let lightMaskCanvas = null;
  let lightMaskCtx = null;

  function renderOverworld(dt = 0) {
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

    const camX = Math.round(camera.x);
    const camY = Math.round(camera.y);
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

    // Atualiza IA dos dinossauros vivos nos chunks ativos
    updateWildDinos(dt, px, py);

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

    // 1b. Detalhes planos no solo (pegadas na areia/lama, cardumes na água rasa e pontos de escavação brilhantes)
    const SWAY_TREES = new Set(['tree_giant', 'tree_leaf', 'tree_oak', 'tree_pine', 'tree_palm', 'tree_willow', 'tree_fern_giant', 'tree_dead', 'tree_fern']);
    const TREE_SCALES = [0.93, 1.0, 1.07];
    const actors = [];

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
        ctx.fillStyle = 'rgba(16, 20, 22, 0.88)';
        ctx.fillRect(barX - 1, barY - 1, bw + 2, 5);
        ctx.fillStyle = isAmberBar ? '#F4C64E' : '#E69B38';
        ctx.fillRect(barX, barY, Math.round(bw * hpRatio), 3);
      }
    };

    for (const ch of activeChunks) {
      for (const p of ch.props) {
        const sx = p.tx * TILE_SIZE;
        const sy = p.ty * TILE_SIZE;
        if (sx < camX - 150 || sx > camX + viewW + 150 || sy < camY - 160 || sy > camY + viewH + 160) continue;

        if (p.kind === 'camp_blocker') continue;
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
        if (p.kind === 'ancient_ruins' || p.kind === 'giant_skeleton') {
          if (state.started && Math.hypot(px - p.tx, py - p.ty) < 8.5) discoverPoiAt(p.kind, p.tx, p.ty);
        }
        if (p.kind === 'dig_spot') {
          const spr = getNaturePropSprite('dig_spot', p.v, p.theme);
          const mineRec = mineProgressMap.get(`${p.tx},${p.ty}`);
          drawBreakableWithFx(spr, sx - 1, sy, mineRec, sx + 3, sy - 4, false);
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

        actors.push({
          y: sy + 30,
          draw: () => {
            if (p.kind === 'struct') {
              ctx.drawImage(getObjectTile(p.tile, frame), sx, sy - 2);
            } else if (p.kind === 'amber_node') {
              const glow = 0.20 + Math.sin(animTick * 4 + p.tx + p.ty) * 0.09;
              pixelEllipse(ctx, sx + 16, sy + 27, 17, 5, `rgba(246, 198, 86, ${glow.toFixed(2)})`);
              const aSpr = getNaturePropSprite('amber_node', p.v || 0, p.theme || 'canyon');
              const mineRec = mineProgressMap.get(`${p.tx},${p.ty}`);
              drawBreakableWithFx(
                aSpr,
                sx + Math.round((TILE_SIZE - aSpr.width) / 2),
                sy + TILE_SIZE - aSpr.height + 4,
                mineRec, sx + 3, sy - 4, true
              );
            } else if (p.kind === 'grass_tuft' || p.kind === 'fern_ground' || p.kind === 'flower_bush' || p.kind === 'berry_bush' || p.kind === 'reeds' || p.kind === 'succulent') {
              const spr = getNaturePropSprite(p.kind, p.v, p.theme);
              const distP = Math.hypot(px - p.tx, py - p.ty);
              const nearP = distP < 1.18;
              const stealthNear = nearP && explorerState.isStealth();
              const rustle = nearP
                ? Math.sin(animTick * (stealthNear ? 12 : 18) + p.tx) * (stealthNear ? 3.2 : 2.3) + (stealthNear ? (px < p.tx ? 1.5 : -1.5) : 0)
                : Math.sin(animTick * 2.1 + p.tx * 0.7 + p.ty * 0.5) * 1.1;
              const sway = Math.round(rustle);
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = TILE_SIZE - spr.height + (p.kind === 'grass_tuft' || p.kind === 'fern_ground' ? 4 : 2);
              const split = Math.max(8, Math.round(spr.height * 0.58));
              ctx.drawImage(spr, 0, 0, spr.width, split, sx + ox + sway, sy + oy, spr.width, split);
              ctx.drawImage(spr, 0, split, spr.width, spr.height - split, sx + ox, sy + oy + split, spr.width, spr.height - split);
            } else if (SWAY_TREES.has(p.kind)) {
              const spr = getNaturePropSprite(p.kind, p.v, p.theme);
              const sc = p.kind === 'tree_fern' ? 1.0 : TREE_SCALES[(Math.abs(p.tx * 7 + p.ty * 13 + (p.v || 0))) % 3];
              const dw = Math.round(spr.width * sc);
              const dh = Math.round(spr.height * sc);
              const chopRec = chopProgressMap.get(`${p.tx},${p.ty}`);
              const chopShake = chopRec && chopRec.shakeT > 0
                ? Math.round(Math.sin(animTick * 48) * 3.4 * (chopRec.shakeT / 0.36))
                : 0;
              const windAmp = p.kind === 'tree_palm' ? 1.85 : 1.0;
              const windFreq = p.kind === 'tree_palm' ? 1.85 : 1.4;
              const sway = (p.kind === 'tree_dead' ? 0 : Math.round(Math.sin(animTick * windFreq + p.tx * 0.9 + p.ty * 0.5) * windAmp)) + chopShake;
              const ox = Math.round((TILE_SIZE - dw) / 2);
              const oy = TILE_SIZE - dh + 4;
              const splitSrc = Math.round(spr.height * (p.kind === 'tree_palm' ? 0.58 : 0.68));
              const splitDst = Math.round(dh * (p.kind === 'tree_palm' ? 0.58 : 0.68));
              ctx.drawImage(spr, 0, 0, spr.width, splitSrc, sx + ox + sway, sy + oy, dw, splitDst);
              ctx.drawImage(spr, 0, splitSrc, spr.width, spr.height - splitSrc, sx + ox + Math.round(chopShake * 0.4), sy + oy + splitDst, dw, dh - splitDst);
              if (chopRec && chopRec.hits > 0) {
                // Barra de progresso discreta do Machado sobre a base da árvore
                const bw = 28;
                const bx = sx + 2;
                const by = sy + 2;
                ctx.fillStyle = 'rgba(16, 20, 22, 0.88)';
                ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
                ctx.fillStyle = '#E6A832';
                ctx.fillRect(bx, by, Math.round(bw * (chopRec.hits / chopRec.maxHits)), 4);
              }
            } else if (p.kind === 'camp_cabin' || p.kind === 'camp_clinic' || p.kind === 'camp_lab' || p.kind === 'camp_shop') {
              const spr = getNaturePropSprite(p.kind, 0, 'valley');
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = TILE_SIZE - spr.height + 8;
              ctx.drawImage(spr, sx + ox, sy + oy);
              // Fumaça animada suave saindo da chaminé da Cabana Principal
              if (p.kind === 'camp_cabin') {
                for (let si = 0; si < 3; si++) {
                  const sp = (animTick * 0.42 + si * 0.33) % 1;
                  const smx = Math.round(sx + ox + 100 + Math.sin(animTick * 1.4 + si * 2.1) * 4 + sp * 10);
                  const smy = Math.round(sy + oy + 8 - sp * 18);
                  const rad = 3 + sp * 4;
                  ctx.fillStyle = `rgba(232, 236, 240, ${(0.45 * (1 - sp)).toFixed(2)})`;
                  ctx.beginPath();
                  ctx.arc(smx, smy, rad, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            } else if (p.kind === 'camp_tent') {
              const spr = getNaturePropSprite('camp_tent', 0, 'valley');
              ctx.drawImage(spr, sx - 8, sy + TILE_SIZE - spr.height + 8);
            } else if (p.kind === 'camp_fire_lit') {
              const pulse = 0.24 + 0.10 * Math.sin(animTick * 8);
              pixelEllipse(ctx, sx + 16, sy + 24, 18, 6.5, `rgba(255, 162, 54, ${pulse.toFixed(2)})`);
              const spr = getNaturePropSprite('camp_fire_lit', 0, 'valley');
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = TILE_SIZE - spr.height + 4;
              ctx.drawImage(spr, sx + ox, sy + oy);
              // Ponta de chama animada + brasinha subindo
              const flShift = Math.round(Math.sin(animTick * 11) * 1.4);
              ctx.fillStyle = frame ? '#FFE488' : '#FFA636';
              ctx.fillRect(sx + 15 + flShift, sy + oy + 6 - (frame ? 2 : 0), 3, 4);
              const eY = sy + 6 - Math.round((animTick * 16) % 16);
              ctx.fillStyle = '#FFE488';
              ctx.fillRect(sx + 15 + Math.round(Math.sin(animTick * 6) * 3), eY, 2, 2);
            } else if (p.kind === 'camp_cauldron') {
              const spr = getNaturePropSprite('camp_cauldron', 0, 'valley');
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = TILE_SIZE - spr.height + 4;
              ctx.drawImage(spr, sx + ox, sy + oy);
              const sp = (animTick * 0.75) % 1;
              ctx.fillStyle = `rgba(235, 244, 240, ${(0.50 * (1 - sp)).toFixed(2)})`;
              ctx.fillRect(Math.round(sx + 14 + Math.sin(animTick * 3) * 2), Math.round(sy + 4 - sp * 10), 3, 3);
            } else if (p.kind === 'camp_lamp') {
              const spr = getNaturePropSprite('camp_lamp', p.v || 0, 'valley');
              const ox = Math.round((TILE_SIZE - spr.width) / 2);
              const oy = TILE_SIZE - spr.height + 4;
              ctx.drawImage(spr, sx + ox, sy + oy);
              const lPulse = 0.22 + 0.08 * Math.sin(animTick * 6 + p.tx);
              pixelEllipse(ctx, sx + (p.v === 1 ? 16 : 21), sy + (p.v === 1 ? 10 : 12), 11, 11, `rgba(255, 224, 130, ${lPulse.toFixed(2)})`);
            } else {
              const spr = getNaturePropSprite(p.kind, p.v, p.theme);
              const mineRec = BREAKABLE_RESOURCE_PROPS.has(p.kind) ? mineProgressMap.get(`${p.tx},${p.ty}`) : null;
              if (mineRec) {
                const ox = Math.round((TILE_SIZE - spr.width) / 2);
                const oy = TILE_SIZE - spr.height + 2;
                drawBreakableWithFx(spr, sx + ox, sy + oy, mineRec, sx + 3, sy - 5, p.kind === 'amber_rock');
              } else {
                const chopRec = p.kind === 'fallen_log' ? chopProgressMap.get(`${p.tx},${p.ty}`) : null;
                const shakeX = chopRec && chopRec.shakeT > 0 ? Math.round(Math.sin(animTick * 46) * 2.5) : 0;
                const ox = Math.round((TILE_SIZE - spr.width) / 2) + shakeX;
                const oy = TILE_SIZE - spr.height + (p.kind === 'stump' ? 4 : 2);
                ctx.drawImage(spr, sx + ox, sy + oy);
                if (chopRec && chopRec.hits > 0) {
                  const bw = 28;
                  ctx.fillStyle = 'rgba(16, 20, 22, 0.88)';
                  ctx.fillRect(sx + 1, sy - 4, bw + 2, 6);
                  ctx.fillStyle = '#E6A832';
                  ctx.fillRect(sx + 2, sy - 3, Math.round(bw * (chopRec.hits / chopRec.maxHits)), 4);
                }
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
      const baseAlpha = tr.snow ? 0.68 : tr.grass ? 0.74 : 0.56;
      const alpha = life * baseAlpha;
      const r = Math.max(2, Math.round(2.6 * tr.scale));
      ctx.save();
      ctx.translate(Math.round(tr.x), Math.round(tr.y));
      ctx.rotate(tr.angle);
      if (tr.snow) {
        // Borda sutil de neve deslocada ao redor da pegada afundada
        ctx.fillStyle = `rgba(248, 253, 255, ${(life * 0.44).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 1, Math.max(2.5, r * 1.35), Math.max(2, r * 1.05), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(54, 82, 112, ${alpha.toFixed(2)})`;
      } else if (tr.grass) {
        // Borda sutil de relva amassada mais clara para destacar a pegada escura sobre a grama da Pradaria/Floresta
        ctx.fillStyle = tr.forest
          ? `rgba(92, 134, 62, ${(life * 0.46).toFixed(2)})`
          : `rgba(154, 182, 86, ${(life * 0.48).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0.5, Math.max(2.4, r * 1.28), Math.max(2, r * 1.02), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = tr.forest
          ? `rgba(22, 34, 16, ${alpha.toFixed(2)})`
          : `rgba(34, 46, 20, ${alpha.toFixed(2)})`;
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

    // Decai tremor de árvores (Machado) e tremor/flash de impacto em pedras, fósseis e veios de âmbar (Picareta)
    if (mineBumpCooldown > 0) mineBumpCooldown = Math.max(0, mineBumpCooldown - dt);
    for (const rec of chopProgressMap.values()) {
      if (rec.shakeT > 0) rec.shakeT = Math.max(0, rec.shakeT - dt);
    }
    for (const rec of mineProgressMap.values()) {
      if (rec.shakeT > 0) rec.shakeT = Math.max(0, rec.shakeT - dt);
      if (rec.flashT > 0) rec.flashT = Math.max(0, rec.flashT - dt);
    }

    // 2c. Fogueira Portátil acesa no mundo aberto (com chamas animadas e brasas)
    if (state.activeCampfire) {
      const cfX = state.activeCampfire.x * TILE_SIZE;
      const cfY = state.activeCampfire.y * TILE_SIZE;
      if (cfX >= camX - 48 && cfX <= camX + viewW + 48 && cfY >= camY - 48 && cfY <= camY + viewH + 48) {
        actors.push({
          y: cfY + 30,
          draw: () => {
            const pulse = 0.24 + 0.10 * Math.sin(animTick * 8);
            pixelEllipse(ctx, cfX + 16, cfY + 26, 17, 6, `rgba(255, 162, 54, ${pulse.toFixed(2)})`);
            ctx.drawImage(getObjectTile(17, frame), cfX, cfY - 2);
            // Brasas suaves subindo
            const eY = cfY + 6 - Math.round(((animTick * 18) % 16));
            ctx.fillStyle = '#FFE488';
            ctx.fillRect(cfX + 15 + Math.round(Math.sin(animTick * 6) * 3), eY, 2, 2);
          }
        });
      }
    }

    // 2d. Cratera temporária de Meteoro Noturno (com brilho quente e interagível com Picareta)
    const activeMeteorCrater = state.worldEvents && state.worldEvents.meteorCrater;
    if (activeMeteorCrater && !activeMeteorCrater.collected) {
      const msx = activeMeteorCrater.x * TILE_SIZE;
      const msy = activeMeteorCrater.y * TILE_SIZE;
      if (msx >= camX - 64 && msx <= camX + viewW + 64 && msy >= camY - 64 && msy <= camY + viewH + 64) {
        const mSpr = getNaturePropSprite('meteor_crater', 0, 'canyon');
        ctx.drawImage(mSpr, msx - Math.round((mSpr.width - TILE_SIZE) / 2), msy - Math.round((mSpr.height - TILE_SIZE) / 2));
        const pulseM = 0.5 + 0.5 * Math.sin(animTick * 6.0);
        ctx.fillStyle = `rgba(255, 224, 118, ${(0.38 + pulseM * 0.45).toFixed(2)})`;
        ctx.fillRect(msx + 14, msy + 14, 4, 4);
      }
    }

    // 3. NPCs de serviço do Acampamento Base
    for (const n of CAMP_NPCS) {
      const nx = n.x * TILE_SIZE;
      const ny = n.y * TILE_SIZE;
      if (nx < camX - 48 || nx > camX + viewW + 48 || ny < camY - 48 || ny > camY + viewH + 48) continue;
      actors.push({
        y: ny + 30,
        shadow: [nx + 16, ny + 31, 13, 4],
        draw: () => ctx.drawImage(getCharacterSprite(n.style, n.dir || 'down', 0), nx - 8, ny - 13)
      });
    }

    // Helper de alerta ! acima da cabeça de predadores territoriais
    const drawPredatorAlert = (ax, ay, pulse) => {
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

    // 3b. Área Natural Expandida (Cercado de Madeira pré-renderizado em offscreen canvas, sempre visível mesmo vazio)
    const campDinosList = updateCampDinos(dt, px, py, timeInfo);
    if (Math.hypot(px, py) < 24) {
      const pen = getCampPenSprites();
      if (!(pen.zx + pen.zw < camX - 48 || pen.zx > camX + viewW + 48 || pen.zy + pen.zh < camY - 48 || pen.zy > camY + viewH + 48)) {
        // Piso, detalhes internos e cercas laterais
        ctx.drawImage(pen.groundCv, pen.zx - pen.padX, pen.zy - pen.padTop);
        // Cerca Norte (com portão largo aberto em x=3..4) em actors para Y-sorting exato (Explorador atrás em y=2, na frente em y=3)
        actors.push({
          y: pen.zy + 1,
          shadow: null,
          draw: () => {
            ctx.drawImage(pen.northCv, pen.zx - pen.padX, pen.zy - pen.nyOffset);
          }
        });
        // Cerca Sul (frente contínua) em actors para Y-sorting exato (Explorador e dinos atrás em y=6, na frente em y=7)
        actors.push({
          y: pen.zy + pen.zh + 1,
          shadow: null,
          draw: () => {
            ctx.drawImage(pen.southCv, pen.zx - pen.padX, pen.zy + pen.zh - pen.nyOffset);
          }
        });
      }
    }

    if (campDinosList.length > 0) {
      for (const cd of campDinosList) {
        const cfx = cd.x * TILE_SIZE;
        const cfy = cd.y * TILE_SIZE + 12;
        if (cfx < camX - 170 || cfx > camX + viewW + 170 || cfy < camY - 170 || cfy > camY + viewH + 170) continue;
        const cdSp = SPECIES_MAP[cd.speciesId];
        const cdWide = cdSp && cdSp.speciesKey === 'braquiossauro' ? 1.24 : 1;
        const cdSleeping = cd.aiState === 'sleep';
        const cdMoving = Boolean(cd._isActuallyMoving);
        actors.push({
          y: cfy,
          shadow: [cfx, cfy, Math.round(15 * cd.scale * cdWide), Math.max(3, Math.round(5 * cd.scale))],
          draw: () => {
            drawWorldDino(cd.speciesId, cd.variant, cfx, cfy, cd.faceRight, cd.scale, cd.phase, cdMoving, 0.72, cdSleeping ? 'sleep' : null, cd.walkAnimPhase ?? 0);
            if (cdSleeping) {
              const zProg = (animTick * 0.65 + cd.phase) % 1;
              const topY = cfy - Math.round(30 * cd.scale) - Math.round(zProg * 12);
              ctx.save();
              ctx.globalAlpha = Math.max(0.15, (1 - zProg) * 0.88);
              ctx.fillStyle = '#D4EEFF';
              ctx.font = 'bold 11px monospace';
              ctx.fillText(zProg < 0.5 ? 'z' : 'Z', Math.round(cfx + 6), topY);
              ctx.restore();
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

    // 4. Dinossauros vivos andando, pastando, dormindo em grupo com vigia, protegendo filhotes, rugindo, fugindo, caçando ou migrando para água rasa
    let predatorAlertActive = false;
    for (const ch of activeChunks) {
      for (const d of ch.dinos) {
        if (d.aiState === 'drink' && state.started && Math.hypot(d.x - px, d.y - py) < 11) {
          progressMission('spot_drinking', 1);
        }
        if (d.alertTimer > 0 || d.aiState === 'chase' || d.aiState === 'roar' || d.aiState === 'protect') predatorAlertActive = true;
        const fx = d.x * TILE_SIZE;
        const fy = d.y * TILE_SIZE + 12;
        if (fx < camX - 200 || fx > camX + viewW + 200 || fy < camY - 200 || fy > camY + viewH + 200) continue;
        const spWild = SPECIES_MAP[d.speciesId];
        const isFlyer = FLYING.has(spWild.speciesKey);
        const isAqua = AQUATIC.has(spWild.speciesKey);
        const wildCell = (!isFlyer && !isAqua) ? getWorldTileData(Math.floor(d.x), Math.floor(d.y)) : null;
        const wildInWater = Boolean(wildCell && (isShallowWaterCell(wildCell) || isDeepWaterCell(wildCell)));
        const wildWide = spWild.speciesKey === 'braquiossauro' ? 1.25 : 1;
        const shRx = Math.round((isFlyer ? 16 : 17) * d.scale * wildWide);
        const shRy = Math.max(3, Math.round((isFlyer ? 5 : 5.5) * d.scale));
        const isMoving = Boolean(d._isActuallyMoving);
        const isSleeping = d.aiState === 'sleep' || d.aiState === 'rest';
        const dinoPose = isSleeping ? 'sleep' : d.aiState === 'drink' ? 'drink' : d.aiState === 'roar' ? 'roar' : null;
        actors.push({
          y: fy,
          shadow: (isAqua || wildInWater) ? null : [fx, fy, shRx, shRy, isFlyer ? (d.faceRight ? 1 : -1) : 0],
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
              // Partículas suaves zZ enquanto dorme em grupo / descansa à noite
              const zProg = (animTick * 0.65 + d.phase) % 1;
              const topY = fy - Math.round(30 * d.scale) - Math.round(zProg * 14);
              const zx = Math.round(fx + (d.faceRight ? 8 : -10) + Math.sin(animTick * 2.1 + d.phase) * 3);
              ctx.save();
              ctx.globalAlpha = Math.max(0.15, (1 - zProg) * 0.9);
              ctx.fillStyle = '#D4EEFF';
              ctx.font = 'bold 11px monospace';
              ctx.fillText(zProg < 0.5 ? 'z' : 'Z', zx, topY);
              ctx.restore();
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
            if (d.alertTimer > 0 || d.aiState === 'chase' || d.aiState === 'roar' || d.aiState === 'protect') {
              const topY = fy - Math.round(48 * d.scale * 0.85);
              drawPredatorAlert(fx, topY, d.alertTimer > 0 || (Math.floor(animTick * 6) % 2 === 0));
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
    let compGlowPos = null;
    if (companion.swapPulse > 0) companion.swapPulse = Math.max(0, companion.swapPulse - dt);
    const activeLead = getActiveLeadCompanion();
    const showCompanion = state.started && activeLead && mode !== 'BATTLE';
    if (showCompanion) {
      syncCompanion();
      const lead = activeLead;
      let cx = companion.x;
      let cy = companion.y;
      if (companion.moving) {
        cx = companion.fromX + (companion.toX - companion.fromX) * moveState.progress;
        cy = companion.fromY + (companion.toY - companion.fromY) * moveState.progress;
      }
      // Recolhimento suave ao entrar na transição de batalha
      const retractFactor = mode === 'TRANSITION'
        ? Math.max(0.05, 1 - Math.min(1, transitionState.timer / 0.35))
        : 1;
      const compScale = getDinoVisualScale(lead.speciesId) * retractFactor;
      const leadSpKey = SPECIES_MAP[lead.speciesId].speciesKey;
      const isFlyer = FLYING.has(leadSpKey);
      const isAquaComp = AQUATIC.has(leadSpKey);
      const compCell = getWorldTileData(Math.round(cx), Math.round(cy));
      const compInShallow = !isFlyer && isShallowWaterCell(compCell);
      const footX = cx * TILE_SIZE + 16;
      const footY = cy * TILE_SIZE + 30;
      const compPassive = getCompanionPassive(lead);
      if ((lead.variant || (compPassive && compPassive.kind === 'illuminate')) && retractFactor > 0.3) {
        compGlowPos = {
          x: footX,
          y: footY - Math.round(20 * compScale),
          r: Math.round((compPassive && compPassive.kind === 'illuminate' ? 68 : 28) * Math.max(0.85, compScale)),
          variant: lead.variant || 'aura'
        };
      }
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
          const pingX = Math.round(footX + Math.cos(angS) * 20);
          const pingY = Math.round(footY - 12 + Math.sin(angS) * 16);
          const pulseS = 0.45 + 0.55 * Math.sin(animTick * 6.5);
          actors.push({
            y: footY + 4,
            draw: () => {
              ctx.save();
              ctx.fillStyle = `rgba(128, 255, 192, ${(0.82 * pulseS).toFixed(2)})`;
              ctx.fillRect(pingX - 3, pingY - 1, 7, 2);
              ctx.fillRect(pingX - 1, pingY - 3, 2, 7);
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
        const compSprinting = explorerState.isSprinting() && companion.moving;
        if (companion.moving) {
          companion.walkAnimPhase = (companion.walkAnimPhase || 0) + dt * (compSprinting ? 11.2 : 7.6);
        }
        actors.push({
          y: footY - 1,
          shadow: (compInShallow || isAquaComp) ? null : [footX, footY, Math.round((isFlyer ? 9 : 14) * compScale), Math.max(3, Math.round((isFlyer ? 3 : 4.5) * compScale))],
          draw: () => {
            if (isAquaComp && !compInShallow) {
              // Pequena poça cristalina sob companheiro aquático em terra (para nunca parecer andando como bípede)
              pixelEllipse(ctx, footX, footY, Math.round(16 * compScale), Math.round(5.5 * compScale), 'rgba(64, 168, 206, 0.56)');
              pixelEllipse(ctx, footX, footY - 1, Math.round(12 * compScale), Math.round(3.8 * compScale), 'rgba(164, 232, 248, 0.44)');
            }
            drawWorldDino(lead.speciesId, lead.variant, footX, footY, companion.faceRight, compScale, 0.4, companion.moving, compSprinting ? 1.48 : 1, null, companion.walkAnimPhase ?? 0);
            if (compInShallow) drawWaterRipples(footX, footY + 1, Math.max(0.85, compScale * (compSprinting ? 1.1 : 0.9)), companion.moving);
            if (companion.reaction && companion.reaction.timer > 0) {
              const r = companion.reaction;
              const rx = Math.round(footX - 9);
              const ry = Math.round(footY - Math.round(46 * compScale) - 10 + Math.sin(animTick * 7) * 1.5);
              ctx.save();
              ctx.fillStyle = r.border;
              ctx.fillRect(rx - 1, ry - 1, 20, 17);
              ctx.fillStyle = r.bg;
              ctx.fillRect(rx, ry, 18, 15);
              ctx.fillStyle = r.fg;
              ctx.font = 'bold 11px monospace';
              ctx.fillText(r.label, rx + 5, ry + 11);
              ctx.restore();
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

    // 6. Personagem Jogador ("O Explorador" — 3 quadros direcionais, corrida, modo furtivo agachado, picareta, machado e lanterna noturna)
    const isStealthNow = explorerState.isStealth() && mode === 'EXPLORE';
    const isSprinting = explorerState.isSprinting() && moveState.moving;
    const isNightLantern = state.started && isLanternEnabled() && timeInfo.nightAlpha > 0.14 && mode === 'EXPLORE';
    const activeAction = explorerState.actionTimer > 0
      ? explorerState.action
      : (isNightLantern ? 'lantern' : null);
    const walkFrame = (activeAction === 'dig' || activeAction === 'axe')
      ? (Math.floor(animTick * 12) % 2 === 0 ? 1 : 2)
      : activeAction === 'discover'
        ? 0
        : (moveState.moving ? (1 + ((isSprinting ? Math.floor(animTick * 15) : moveState.stepCount) & 1)) : 0);
    const drawDir = activeAction === 'discover' ? 'down' : state.player.dir;
    const playerCell = getWorldTileData(Math.round(px), Math.round(py));
    const playerInShallow = isShallowWaterCell(playerCell);
    const inCoverStealth = isStealthNow && isPlayerInCover();
    const pFootX = Math.round(px * TILE_SIZE) + 16;
    const pFootY = Math.round(py * TILE_SIZE) + 31;
    actors.push({
      y: py * TILE_SIZE + 30,
      shadow: playerInShallow ? null : [pFootX, pFootY, isStealthNow ? 11 : 13, 4],
      draw: () => {
        const spr = getExplorerActionSprite(activeAction, drawDir, walkFrame, isSprinting && explorerState.actionTimer <= 0, isStealthNow && explorerState.actionTimer <= 0);
        const drawX = Math.round(px * TILE_SIZE) - 8;
        const drawY = Math.round(py * TILE_SIZE) - 13;
        ctx.save();
        if (inCoverStealth) ctx.globalAlpha = 0.72; // Camuflado na grama alta / arbustos
        if (playerInShallow) {
          // Desenha o Explorador com botas parcialmente imersas e ondinhas/respingos nos pés
          ctx.drawImage(spr, 0, 0, 48, 43, drawX, drawY + 3, 48, 43);
          drawWaterRipples(pFootX, pFootY + 1, isSprinting ? 1.24 : 1.0, moveState.moving);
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

    // Y-sorting para profundidade 2.5D + sombras projetadas longas, direcionais e silhueta de asas para pterossauros
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) {
      if (!a.shadow) continue;
      const [sx, sy, rx, ry, flyerDir] = a.shadow;
      const sRx = Math.round(rx * (1.12 * timeInfo.shadowScaleX));
      const sOffX = Math.round(4 + timeInfo.shadowStretchX * 0.65);
      if (flyerDir) {
        // Sombra alada nítida no chão sob Pteranodon / Quetzalcoatlus planando (estilo REF6ED4004.jpg)
        const cxS = Math.round(sx + sOffX);
        const cyS = Math.round(sy + 4);
        ctx.save();
        ctx.translate(cxS, cyS);
        ctx.scale(flyerDir, 1);
        ctx.fillStyle = 'rgba(12, 22, 12, 0.28)';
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
      } else {
        const shOuter = getOvalShadowSprite(sRx + 2, ry + 1, 0.22);
        const shSpr = getOvalShadowSprite(sRx, ry, 0.40);
        ctx.drawImage(shOuter, Math.round(sx + sOffX - shOuter.width / 2), Math.round(sy + 1 - shOuter.height / 2));
        ctx.drawImage(shSpr, Math.round(sx + sOffX - shSpr.width / 2), Math.round(sy + 1 - shSpr.height / 2));
      }
    }
    ctx.imageSmoothingEnabled = false;
    for (const a of actors) a.draw();

    // 6b. Partículas de passos, nuvens de poeira da corrida, respingos na água, terra da escavação e faíscas ✦
    for (let i = stepFx.length - 1; i >= 0; i--) {
      const pf = stepFx[i];
      pf.t += dt;
      if (pf.t >= pf.dur) {
        stepFx.splice(i, 1);
        continue;
      }
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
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
    Sound.updateAmbient(dt, {
      explore: state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE'),
      biome: currentBiomeDef.id,
      nearWater: nearWaterAmt,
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
      const cutRadial = (gx, gy, r, strength = 0.94) => {
        if (gx < -r || gx > viewW + r || gy < -r || gy > viewH + r) return;
        const g = lc.createRadialGradient(gx, gy, Math.max(2, r * 0.08), gx, gy, r);
        g.addColorStop(0, `rgba(0,0,0,${strength.toFixed(3)})`);
        g.addColorStop(0.52, `rgba(0,0,0,${(strength * 0.64).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lc.fillStyle = g;
        lc.beginPath();
        lc.arc(gx, gy, r, 0, Math.PI * 2);
        lc.fill();
      };

      const firePulse = 0.90 + 0.10 * Math.sin(animTick * 7.5);

      // Iluminação acolhedora da Vila do Acampamento Base (0,0): fogueira central, caldeirão, postes de lampião e janelas das 4 construções
      if (Math.hypot(px, py) < 28) {
        for (const cl of CAMP_NIGHT_LIGHTS) {
          const lx = cl.x * TILE_SIZE - camX;
          const ly = cl.y * TILE_SIZE - camY;
          const mult = cl.flicker ? firePulse : (0.96 + 0.04 * Math.sin(animTick * 5.2 + cl.x));
          cutRadial(lx, ly, cl.r * mult, cl.str);
        }
        // Halo ambiente suave no cercado sul para legibilidade dos dinos recrutados à noite
        cutRadial((-0.5) * TILE_SIZE - camX, 5.2 * TILE_SIZE - camY, 116, 0.56);
      }

      if (state.activeCampfire) {
        const pFireX = state.activeCampfire.x * TILE_SIZE + 16 - camX;
        const pFireY = state.activeCampfire.y * TILE_SIZE + 14 - camY;
        cutRadial(pFireX, pFireY, 152 * firePulse, 0.96);
      }
      if (state.worldEvents && state.worldEvents.meteorCrater && !state.worldEvents.meteorCrater.collected) {
        const mcX = state.worldEvents.meteorCrater.x * TILE_SIZE + 16 - camX;
        const mcY = state.worldEvents.meteorCrater.y * TILE_SIZE + 16 - camY;
        cutRadial(mcX, mcY, 94 * firePulse, 0.86);
      }

      // Lanterna do Explorador (recorta escuridão apenas quando LIGADA; quando desligada mantém círculo mínimo)
      const lanternOnNow = state.started && isLanternEnabled() && (mode === 'EXPLORE' || mode === 'DIALOGUE');
      let lanternBeam = null;
      if (state.started && (mode === 'EXPLORE' || mode === 'DIALOGUE')) {
        const dirHand = { right: [10, -14], left: [-10, -14], down: [6, -12], up: [7, -15] }[state.player.dir] || [6, -12];
        const lOriginX = pFootX + dirHand[0] - camX;
        const lOriginY = pFootY + dirHand[1] - camY;
        if (lanternOnNow) {
          const lStats = getLanternStats();
          const dirAngles = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
          const lAng = dirAngles[state.player.dir] ?? (Math.PI / 2);
          const lPulse = 0.96 + 0.04 * Math.sin(animTick * 9.5);
          const haloR = (68 + lStats.level * 18) * lPulse;
          const coneLen = (185 + lStats.level * 52) * lPulse;
          const halfSpread = lStats.halfSpread;
          lanternBeam = { ox: lOriginX, oy: lOriginY, ang: lAng, spread: halfSpread, len: coneLen, haloR, lv: lStats.level };

          // Círculo nítido ao redor do jogador + cone de luz suave em 2 passes angulares (sem shadowBlur!)
          cutRadial(lOriginX, lOriginY, haloR, 0.95);
          for (const [spMult, str] of [[1.18, 0.50], [0.90, 0.93]]) {
            lc.save();
            lc.beginPath();
            lc.moveTo(lOriginX, lOriginY);
            lc.arc(lOriginX, lOriginY, coneLen, lAng - halfSpread * spMult, lAng + halfSpread * spMult);
            lc.closePath();
            const cg = lc.createRadialGradient(lOriginX, lOriginY, 8, lOriginX, lOriginY, coneLen);
            cg.addColorStop(0, `rgba(0,0,0,${str})`);
            cg.addColorStop(0.62, `rgba(0,0,0,${(str * 0.78).toFixed(3)})`);
            cg.addColorStop(1, 'rgba(0,0,0,0)');
            lc.fillStyle = cg;
            lc.fill();
            lc.restore();
          }
        } else {
          // Lanterna desligada: apenas halo bem fechado de percepção imediata ao redor do Explorador
          cutRadial(pFootX - camX, pFootY - 12 - camY, 34, 0.34);
        }
      }

      // Recortes de luz de lava, cristais/veios de âmbar e Aura Luminosa do companheiro
      for (const ch of activeChunks) {
        const ox = ch.cx * CHUNK_SIZE;
        const oy = ch.cy * CHUNK_SIZE;
        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
          for (let lx = 0; lx < CHUNK_SIZE; lx++) {
            const c = ch.cells[ly][lx];
            if (!c.lava) continue;
            const lxPx = (ox + lx) * TILE_SIZE + 16 - camX;
            const lyPx = (oy + ly) * TILE_SIZE + 16 - camY;
            if (lxPx < -60 || lxPx > viewW + 60 || lyPx < -60 || lyPx > viewH + 60) continue;
            const lPulse = 0.88 + 0.12 * Math.sin(animTick * 4 + ox + lx + oy + ly);
            cutRadial(lxPx, lyPx, 58 * lPulse, 0.72);
          }
        }
        for (const p of ch.props) {
          if (p.kind !== 'amber_node' && p.kind !== 'dig_spot' && p.kind !== 'amber_rock' && p.kind !== 'amber_crater') continue;
          const pxS = p.tx * TILE_SIZE + 16 - camX;
          const pyS = p.ty * TILE_SIZE + 16 - camY;
          const aPulse = 0.90 + 0.10 * Math.sin(animTick * 4.5 + p.tx + p.ty);
          cutRadial(pxS, pyS, (p.kind === 'dig_spot' ? 32 : 48) * aPulse, p.kind === 'dig_spot' ? 0.40 : 0.54);
        }
      }
      if (compGlowPos && compGlowPos.variant === 'aura') {
        cutRadial(compGlowPos.x - camX, compGlowPos.y - camY, compGlowPos.r * 1.55, 0.84);
      }

      // Aplica a máscara de escuridão já recortada sobre o mundo
      ctx.drawImage(lightMaskCanvas, 0, 0);

      // Toque quente leve ('lighter') nas fontes de luz (sem qualquer overlay vermelho/brilhante nos olhos dos dinossauros!)
      const glowFactor = Math.min(1, nightDarkness * 1.65);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const drawSoftGlow = (gx, gy, r, rCol, gCol, bCol, alpha) => {
        if (gx < -r || gx > viewW + r || gy < -r || gy > viewH + r) return;
        const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
        grad.addColorStop(0, `rgba(${rCol},${gCol},${bCol},${(alpha * glowFactor).toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(${rCol},${gCol},${bCol},${(alpha * 0.38 * glowFactor).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rCol},${gCol},${bCol},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(Math.round(gx - r), Math.round(gy - r), Math.round(r * 2), Math.round(r * 2));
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
        drawSoftGlow(pFireX, pFireY, 96 * firePulse, 255, 174, 72, 0.38);
      }
      if (state.worldEvents && state.worldEvents.meteorCrater && !state.worldEvents.meteorCrater.collected) {
        const mcX = state.worldEvents.meteorCrater.x * TILE_SIZE + 16 - camX;
        const mcY = state.worldEvents.meteorCrater.y * TILE_SIZE + 16 - camY;
        drawSoftGlow(mcX, mcY, 64 * firePulse, 255, 160, 74, 0.34);
      }
      if (lanternBeam) {
        drawSoftGlow(lanternBeam.ox, lanternBeam.oy, lanternBeam.haloR * 0.85, 255, 224, 146, 0.22);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(lanternBeam.ox, lanternBeam.oy);
        ctx.arc(lanternBeam.ox, lanternBeam.oy, lanternBeam.len, lanternBeam.ang - lanternBeam.spread, lanternBeam.ang + lanternBeam.spread);
        ctx.closePath();
        const coneGrad = ctx.createRadialGradient(lanternBeam.ox, lanternBeam.oy, 4, lanternBeam.ox, lanternBeam.oy, lanternBeam.len);
        coneGrad.addColorStop(0, `rgba(255, 236, 172, ${(0.18 * glowFactor).toFixed(3)})`);
        coneGrad.addColorStop(0.55, `rgba(255, 210, 122, ${(0.09 * glowFactor).toFixed(3)})`);
        coneGrad.addColorStop(1, 'rgba(255, 196, 92, 0)');
        ctx.fillStyle = coneGrad;
        ctx.fill();
        ctx.restore();
      }
      for (const ch of activeChunks) {
        const ox = ch.cx * CHUNK_SIZE;
        const oy = ch.cy * CHUNK_SIZE;
        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
          for (let lx = 0; lx < CHUNK_SIZE; lx++) {
            const c = ch.cells[ly][lx];
            if (!c.lava) continue;
            const lxPx = (ox + lx) * TILE_SIZE + 16 - camX;
            const lyPx = (oy + ly) * TILE_SIZE + 16 - camY;
            if (lxPx < -48 || lxPx > viewW + 48 || lyPx < -48 || lyPx > viewH + 48) continue;
            const lPulse = 0.85 + 0.15 * Math.sin(animTick * 4 + ox + lx + oy + ly);
            drawSoftGlow(lxPx, lyPx, 36 * lPulse, 255, 118, 36, 0.32);
          }
        }
        for (const p of ch.props) {
          if (p.kind !== 'amber_node' && p.kind !== 'dig_spot' && p.kind !== 'amber_rock' && p.kind !== 'amber_crater') continue;
          const pxS = p.tx * TILE_SIZE + 16 - camX;
          const pyS = p.ty * TILE_SIZE + 16 - camY;
          const aPulse = 0.86 + 0.14 * Math.sin(animTick * 4.5 + p.tx + p.ty);
          drawSoftGlow(pxS, pyS, (p.kind === 'dig_spot' ? 24 : 36) * aPulse, 255, 206, 78, 0.28);
        }
      }
      if (compGlowPos && compGlowPos.variant === 'aura') {
        drawSoftGlow(compGlowPos.x - camX, compGlowPos.y - camY, compGlowPos.r, 255, 222, 134, 0.22);
      }

      // Vaga-lumes brilhando à noite nas florestas, pradarias e pântanos
      if (currentBiomeDef.id === 'forest' || currentBiomeDef.id === 'meadow' || currentBiomeDef.id === 'swamp' || currentBiomeDef.id === 'camp') {
        const fireflyCount = currentBiomeDef.id === 'forest' ? 26 : 14;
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
    const ctxHintEl = document.getElementById('hud-context-action');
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
      const hasAmber = Boolean(cell && cell.amberKey);
      const hasDig = Boolean((underCell && underCell.digKey) || (cell && cell.digKey));
      const forageKind = (underCell && underCell.forageKey) ? underCell.forageKind : (cell && cell.forageKey) ? cell.forageKind : null;
      const hasMeteor = Boolean(state.worldEvents && state.worldEvents.meteorCrater && !state.worldEvents.meteorCrater.collected && (
        (state.worldEvents.meteorCrater.x === fx && state.worldEvents.meteorCrater.y === fy) ||
        (state.worldEvents.meteorCrater.x === state.player.x && state.worldEvents.meteorCrater.y === state.player.y)
      ));
      const poiProp = (underCell && underCell.prop && POI_META[underCell.prop.kind])
        ? underCell.prop
        : (cell && cell.prop && POI_META[cell.prop.kind])
          ? cell.prop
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
      let label = '';
      if (hasMeteor) label = 'E: ☄ Meteoro';
      else if (nearbyCampDino) label = `E: 🦖 ${SPECIES_MAP[nearbyCampDino.speciesId].speciesName}`;
      else if (poiProp && poiProp.kind === 'giant_skeleton') label = 'E: ⛏ Esqueleto';
      else if (poiProp && poiProp.kind === 'ancient_ruins') label = 'E: 🏛 Ruínas';
      else if (poiProp && poiProp.kind === 'hot_spring') label = 'E: ♨ Fonte Termal';
      else if (poiProp && poiProp.kind === 'amber_crater') label = 'E: ✦ Cratera';
      else if (hasAmber || hasAmberRock) label = 'E: ⛏ Minerar Âmbar';
      else if (hasDig) label = 'E: ⛏ Escavar';
      else if (nearCampfire) label = 'E: 🔥 Fogueira';
      else if (forageKind === 'fish') label = 'E: Pescar';
      else if (forageKind === 'berries') label = 'E: Colher';
      else if (hasNest) label = 'E: 🥚 Ninho';
      else if (stealthScan) label = 'E: 🔍 Escanear';
      else if (hasChop) label = 'E: 🪓 Machado';
      else if (hasBoulder) label = 'E: ⛏ Quebrar Pedra';
      else if (hasTracks) label = 'E: Pegadas';
      else if (npc) label = npc.label;
      else if (struct) label = struct.label;
      else if (isOnCabinPorch(state.player.x, state.player.y)) label = 'E: 🏡 Cabana / Equipamentos';

      if (ctxHintEl) {
        if (label) {
          ctxHintEl.textContent = label;
          ctxHintEl.classList.remove('hidden');
        } else {
          ctxHintEl.classList.add('hidden');
        }
      }

      if (label) {
        const screenPx = Math.round(px * TILE_SIZE - camX);
        const screenPy = Math.round(py * TILE_SIZE - camY);
        const bw = Math.max(132, label.length * 10 + 18);
        const bx = Math.min(viewW - bw - 6, Math.max(6, screenPx - Math.round(bw / 2) + 16));
        const by = Math.max(6, screenPy - 36);
        ctx.fillStyle = 'rgba(20, 25, 28, 0.94)';
        ctx.fillRect(bx, by, bw, 26);
        ctx.strokeStyle = '#E6A832';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, bw - 2, 24);
        ctx.fillStyle = '#F6CE62';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(label, bx + 10, by + 18);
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

    if (t < 0.42) {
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
      drawBlinds((t - 0.42) / 0.58);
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
    const theme = rawTheme === 'plateau' ? 'canyon' : (rawTheme || 'valley');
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
      // Volcano
      const vx = Math.round(372 * sx);
      pixelCircle(c, vx, horizon - 8, 110, 'rgba(255, 110, 40, 0.12)');
      drawSkyline(c, makeRidge([[60, 130, 56], [200, 120, 70], [560, 130, 76], [620, 90, 60]], 8, 11), horizon, '#4A2A2A', '#331C1E');
      drawSkyline(c, makeRidge([[372, 210, 146]], 14, 17), horizon, '#3A2A2E', '#241A1E');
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
    c.fillStyle = 'rgba(0,0,0,0.16)';
    c.fillRect(0, viewH - 70, viewW, 70);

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
      const vx = Math.round(372 * sx);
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
    c.drawImage(spr, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, spr.width, spr.height);
    whiteSpriteCache.set(spr, w);
    return w;
  }

  function drawBattleDino(spr, cx, groundY, size, o) {
    const breath = Math.sin(animTick * 2.4 + o.phase);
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
    ctx.imageSmoothingEnabled = Boolean(spr._isSmoothDino);
    if (spr._isSmoothDino) ctx.imageSmoothingQuality = 'high';
    ctx.translate(Math.round(cx + o.dx), Math.round(groundY + o.dy));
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
    if (battle.shakeTimer > 0) ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);

    ctx.drawImage(getBattleBg(battle.theme), 0, 0);
    drawBattleBackdropMotion(battle.theme);

    const spriteScale = battleSpriteScale();
    const eDrawSize = Math.round(146 * spriteScale * getDinoBattleScale(eDino.speciesId));
    const pDrawSize = Math.round(202 * spriteScale * getDinoBattleScale(pDino.speciesId));

    const introE = Math.min(1, battle.introT / 0.55);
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
      if (eDino.variant) {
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

    // persianas abrindo na entrada da batalha
    if (battle.introT < 0.45) drawBlinds(1 - battle.introT / 0.45);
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
      typeEl.textContent = TYPES[sp.type].label;
      typeEl.className = `type-badge type-${sp.type}`;
      stageEl.textContent = sp.stageLabel;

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

  let selectedStarterId = STARTER_IDS[0];

  function setupTitleScreen() {
    const tc = document.getElementById('title-dino-canvas');
    const tctx = tc.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    tctx.clearRect(0, 0, 64, 64);
    drawSpriteFit(tctx, getDinoSprite(23, 'front'), 64, 64, 2);

    const saved = loadRawSave();
    document.getElementById('btn-continue').classList.toggle('hidden', !saved);
    document.getElementById('title-overlay').classList.remove('hidden');
    mode = 'TITLE';
  }

  function openStarterScreen() {
    mode = 'STARTER';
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
    state = createFreshState();
    state.started = true;
    lanternManualOffCycle = null;
    lanternAutoTriggeredCycle = null;
    clearWorldChunks();
    const starter = createDinoInstance(selectedStarterId);
    state.party.push(starter);
    markCaught(selectedStarterId);
    companion.reset('world', state.player.x, state.player.y);
    camera.snap = true;
    document.getElementById('starter-overlay').classList.add('hidden');
    mode = 'EXPLORE';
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

      const card = document.createElement('article');
      card.className = `dex-card${seen ? '' : ' unseen'}`;
      card.innerHTML = `
        <div class="dex-sprite-wrap">
          <img src="${getDinoIconUrl(sp.id, previewVariant)}" alt="${seen ? sp.name : 'Espécie não encontrada'}">
        </div>
        <div class="dex-info">
          <div class="dex-name-row">
            <span class="dex-name">#${String(sp.id).padStart(2, '0')} ${seen ? `${sp.speciesName} [${sp.stageLabel}]` : '???'}</span>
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
    const result = saveSystem.exportSaveFile(state);
    document.getElementById('save-feedback').textContent = result.message;
  }

  function importSaveJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const result = saveSystem.parseImportedSaveText(reader.result);
      if (!result.ok) {
        document.getElementById('save-feedback').textContent = result.message;
        return;
      }
      state = result.state;
      clearWorldChunks();
      companion.reset('world', state.player.x, state.player.y);
      camera.snap = true;
      saveGame(true);
      updateTopHud();
      document.getElementById('title-overlay').classList.add('hidden');
      document.getElementById('starter-overlay').classList.add('hidden');
      document.getElementById('battle-ui').classList.add('hidden');
      battle = null;
      mode = 'EXPLORE';
      syncHelenaTutorialUi(true);
      document.getElementById('modal-save').close();
      showToast('Save importado com sucesso!');
    };
    reader.readAsText(file);
  }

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
      const idx = STARTER_IDS.indexOf(selectedStarterId);
      const delta = (dir === 'right' || dir === 'down') ? 1 : -1;
      selectedStarterId = STARTER_IDS[(idx + delta + STARTER_IDS.length) % STARTER_IDS.length];
      Sound.ui();
      renderStarterGrid();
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
    if (!moveState.heldDirs.includes(dir)) moveState.heldDirs.unshift(dir);
    if (mode === 'EXPLORE' && !moveState.moving && !isAnyDialogOpen()) {
      tryStartMove(dir);
    }
  }

  function releaseHeldDir(dir) {
    moveState.heldDirs = moveState.heldDirs.filter((d) => d !== dir);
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
      const mapDlg = document.getElementById('modal-map');
      if (e.code === 'KeyM' && mapDlg && mapDlg.open) {
        e.preventDefault();
        openMapModal();
        return;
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
      if (!e.repeat || mode === 'EXPLORE') pushHeldDir(dir);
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
    window.addEventListener('resize', resizeViewportCanvas);
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      new ResizeObserver(() => resizeViewportCanvas()).observe(canvas.parentElement);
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
    muteBtn.addEventListener('click', () => {
      const nextMuted = !Sound.isMuted();
      Sound.setMuted(nextMuted);
      muteBtn.textContent = nextMuted ? '🔇 Som: OFF' : '🔊 Som: ON';
      muteBtn.classList.toggle('muted', nextMuted);
      muteBtn.setAttribute('aria-pressed', String(nextMuted));
    });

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
      resizeViewportCanvas();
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
        currentDexFilter = btn.dataset.dexFilter;
        document.querySelectorAll('[data-dex-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderDinoDex();
      });
    });

    document.querySelectorAll('[data-party-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentPartyTab = btn.dataset.partyTab;
        renderPartyModal();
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

  function gameLoop(timestamp) {
    const dt = lastFrameTime ? Math.min(0.05, (timestamp - lastFrameTime) / 1000) : 0.016;
    lastFrameTime = timestamp;

    if (mode === 'EXPLORE') {
      explorerState.updateEnergy(dt);
      if (moveState.moving) {
        const destCell = getWorldTileData(moveState.toX, moveState.toY);
        const curCell = getWorldTileData(moveState.fromX, moveState.fromY);
        const inShallow = isShallowWaterCell(destCell) || isShallowWaterCell(curCell);
        const inSnow = (destCell && destCell.biome === 'snow') || (curCell && curCell.biome === 'snow');
        const speed = getExplorerMoveSpeed(inShallow, inSnow);
        moveState.progress += dt * speed;
        if (moveState.progress >= 1) finishStep();
      }
      if (!moveState.moving && moveState.heldDirs.length > 0 && !isAnyDialogOpen()) {
        tryStartMove(moveState.heldDirs[0]);
      }
    }

    renderGame(dt);
    requestAnimationFrame(gameLoop);
  }

  function registerPwa() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function init() {
    // Limpa resquícios de saves antigos do DinoDex para iniciar mundo limpo em dinodex_save_v3
    cleanupLegacyStorage();
    clearWorldChunks();
    resizeViewportCanvas();
    bindUiEvents();
    updateTopHud();
    preloadGraphics();
    setupTitleScreen();
    registerPwa();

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
          companionReaction: companion.reaction ? { kind: companion.reaction.kind, label: companion.reaction.label } : null,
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
        const skelKey = `giant_skeleton:${px + 1},${py}`;
        placeAt(px + 1, py, { kind: 'giant_skeleton', tx: px + 1, ty: py, v: 0, theme: 'valley', poiKey: skelKey, poiType: 'giant_skeleton' });
        const sprKey = `hot_spring:${px},${py + 1}`;
        placeAt(px, py + 1, { kind: 'hot_spring', tx: px, ty: py + 1, v: 0, theme: 'snow', poiKey: sprKey, poiType: 'hot_spring' });
        const stegoAdultId = Object.values(SPECIES_MAP).find((s) => s.speciesKey === 'estegossauro' && s.stage === 'adulto')?.id || 10;
        placeAt(px - 1, py, { kind: 'nest', tx: px - 1, ty: py, v: 0, theme: 'valley', guardSpeciesId: stegoAdultId });
        return {
          skeleton: { x: px + 1, y: py },
          hotSpring: { x: px, y: py + 1 },
          nest: { x: px - 1, y: py, guardSpeciesId: stegoAdultId }
        };
      },
      triggerMeteor: () => triggerMeteorEvent(),
      triggerPteroFlock: () => triggerPteroFlockEvent(),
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
      testCappedWoodAdd: (amount) => addCappedResource('wood', amount),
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

    // Pré-aquece os 4 quadros dos dinossauros mais comuns em spriteCache e expõe métricas de cache / vitrine visual
    prewarmCommonDinoSprites();
    window.__dinodexSprites = {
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
      spawnShowcaseInPen: () => {
        // Coloca Estegossauro Adulto, Braquiossauro Gigante, Anquilossauro, T-Rex Alfa, Carnotauro e Velociraptor Albino no Cercado para inspeção visual e teste de 60 FPS
        const specs = [
          { sid: 11, variant: null },       // Estegossauro Adulto (cauda longa + thagomizer)
          { sid: 17, variant: null },       // Braquiossauro Adulto (saurópode gigante + cauda longa)
          { sid: 13, variant: null },       // Anquilossauro Adulto (couraça arredondada + porrete duplo)
          { sid: 23, variant: null },       // T-Rex Alfa
          { sid: 44, variant: null },       // Carnotauro Adulto (~30% menor que T-Rex)
          { sid: 5, variant: 'albino' }     // Velociraptor Jovem Albino
        ];
        const lead = getActiveLeadCompanion();
        state.party = lead ? [lead] : [createDinoInstance(1, null)];
        state.storage = [];
        for (const s of specs) {
          const inst = createDinoInstance(s.sid, s.variant);
          state.storage.push(inst);
          markCaught(s.sid, s.variant);
        }
        syncCampDinos();
        updateTopHud();
        return specs.length;
      },
      spawnWildShowcaseNearPlayer: () => {
        // Posiciona Estegossauro Adulto, Braquiossauro Gigante, Anquilossauro, T-Rex Alfa, Carnotauro e Espinossauro no campo aberto com folga do Explorador
        const px = state.player.x;
        const py = state.player.y;
        const { cx, cy } = worldToChunk(px, py);
        const ch = getChunk(cx, cy);
        const lineup = [
          { sid: 11, variant: null, dx: -5.4, dy: -2.2, faceRight: false }, // Estegossauro Adulto (escala real 1.68)
          { sid: 17, variant: null, dx: -0.2, dy: -2.4, faceRight: false }, // Braquiossauro Gigante (escala real 2.18)
          { sid: 13, variant: null, dx:  5.0, dy: -1.8, faceRight: false }, // Anquilossauro Adulto
          { sid: 23, variant: null, dx: -4.8, dy:  2.8, faceRight: true  }, // T-Rex Alfa
          { sid: 44, variant: null, dx:  0.0, dy:  2.8, faceRight: true  }, // Carnotauro Adulto (~30% menor)
          { sid: 20, variant: null, dx:  4.8, dy:  2.8, faceRight: false }  // Espinossauro Alfa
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
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.fillStyle = '#EFE9DD';
        g.fillRect(0, 0, cv.width, cv.height);
        g.fillStyle = '#3B3025';
        g.font = 'bold 18px sans-serif';
        g.textAlign = 'center';
        g.fillText('DinoDex v43 — 20 Espécies + Variantes/Filhotes (HD Suave)', cv.width / 2, 26);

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
            const maxW = cellW - 24;
            const maxH = cellH - 38;
            const scale = Math.min(maxW / spr.width, maxH / spr.height, 2.0);
            const dw = Math.round(spr.width * scale);
            const dh = Math.round(spr.height * scale);
            const dx = Math.round(x0 + (cellW - dw) / 2);
            const dy = Math.round(y0 + cellH - 26 - dh);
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
        const items = mode === 'biomes'
          ? [
              // Adaptação por bioma (Planície | Cânion | Vulcão | Neve)
              { dx: -4, dy: -2, kind: 'boulder', v: 0, theme: 'valley' },
              { dx: -2, dy: -2, kind: 'boulder', v: 0, theme: 'canyon' },
              { dx:  0, dy: -2, kind: 'boulder', v: 0, theme: 'volcano' },
              { dx:  2, dy: -2, kind: 'boulder', v: 0, theme: 'snow' },
              { dx: -4, dy:  1, kind: 'fallen_log', v: 0, theme: 'valley' },
              { dx: -2, dy:  1, kind: 'fallen_log', v: 1, theme: 'canyon' },
              { dx:  0, dy:  1, kind: 'fallen_log', v: 0, theme: 'volcano' },
              { dx:  2, dy:  1, kind: 'fallen_log', v: 1, theme: 'snow' },
              { dx:  4, dy: -2, kind: 'ancient_ruins', v: 1, theme: 'snow' },
              { dx:  4, dy:  1, kind: 'giant_skeleton', v: 0, theme: 'canyon' }
            ]
          : [
              // Linha superior: 2 Ruínas, 2 Fósseis, Ninho e Veio de Âmbar
              { dx: -5, dy: -2, kind: 'ancient_ruins', v: 0, theme: 'valley' },
              { dx: -3, dy: -2, kind: 'ancient_ruins', v: 1, theme: 'valley' },
              { dx: -1, dy: -2, kind: 'giant_skeleton', v: 0, theme: 'canyon' },
              { dx:  1, dy: -2, kind: 'giant_skeleton', v: 1, theme: 'valley' },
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
          { dx: 1, dy: 0, kind: 'giant_skeleton', dir: 'right', extra: { poiKey: `giant_skeleton:${px + 1},${py}`, poiType: 'giant_skeleton', v: 0, theme: 'valley' } },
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
          cell.poiKind = t.kind === 'giant_skeleton' ? 'giant_skeleton' : null;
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
          propKind: c && c.prop ? c.prop.kind : null,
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
      setNightModeForTest: (isNight) => {
        // Ajusta dayTimeOffset para dia claro (t=0.22) ou noite plena (t=0.78)
        const targetT = isNight ? 0.78 : 0.22;
        const base = ((animTick / DAY_CYCLE_DURATION) + 0.14) % 1;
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
      findPlateauWithStairs: (targetBiome = null, maxRadius = 170, minWallRows = 1) => {
        // Varre em anéis quadrados completos para achar um relevo 2.5D (1, 2 ou 3 níveis) com rampa/escada de 2–3 tiles
        const seed = getWorldSeed();
        const tryCoord = (tx, ty) => {
          const role = getCliffCellRole(tx, ty, seed);
          const isBotPart = role.cliffPart === 'single' || role.cliffPart === 'bot2' || role.cliffPart === 'bot3';
          if (!role.cliffStairs || !isBotPart || role.stairEdge !== 'left') return null;
          const wallRows = role.wallRows || (role.cliffPart === 'bot3' ? 3 : role.cliffPart === 'bot2' ? 2 : 1);
          if (wallRows < minWallRows) return null;
          const cBiome = role.cliffBiome || getBiomeAt(tx, ty);
          if (targetBiome && cBiome !== targetBiome) return null;
          const exitY = ty + 1;
          const topY = ty - wallRows;
          const exitCell = sampleWorldTile(tx, exitY);
          const leftBaseCell = sampleWorldTile(tx - 1, exitY);
          const topCell = sampleWorldTile(tx, topY);
          const wallLeft = sampleWorldTile(tx - 1, ty);
          if (!exitCell || exitCell.solid || exitCell.water || exitCell.lava) return null;
          if (!leftBaseCell || leftBaseCell.solid || leftBaseCell.water || leftBaseCell.lava) return null;
          if (!topCell || topCell.solid || (topCell.elev || 0) <= (exitCell.elev || 0)) return null;
          if (!wallLeft || !wallLeft.cliffWall) return null;
          state.player.x = tx;
          state.player.y = exitY;
          state.player.dir = 'up';
          moveState.moving = false;
          companion.reset('world', tx, exitY);
          camera.snap = true;
          const { cx, cy } = worldToChunk(tx, exitY);
          ensureActiveChunks(cx, cy);
          return {
            biome: cBiome,
            wallRows,
            topElev: topCell.elev || 1,
            baseElev: exitCell.elev || 0,
            stairWidth: role.stairWidth,
            stairEdge: role.stairEdge,
            stairX: tx,
            stairBottomY: ty,
            topY,
            exitY,
            wallLeftX: tx - 1,
            wallLeftY: ty
          };
        };
        const minR = targetBiome === 'snow' || targetBiome === 'volcano' ? 72 : 21;
        for (let r = minR; r <= maxRadius; r++) {
          for (let x = -r; x <= r; x++) {
            const res1 = tryCoord(x, -r);
            if (res1) return res1;
            const res2 = tryCoord(x, r);
            if (res2) return res2;
          }
          for (let y = -r + 1; y <= r - 1; y++) {
            const res3 = tryCoord(-r, y);
            if (res3) return res3;
            const res4 = tryCoord(r, y);
            if (res4) return res4;
          }
        }
        return null;
      },
      findMultiTierMountain: (maxRadius = 180) => {
        // Encontra uma montanha arredondada com 2 ou 3 níveis empilhados (elev >= 2 ou 3) e escada visível no enquadramento
        const seed = getWorldSeed();
        for (let r = 22; r <= maxRadius; r += 2) {
          for (let x = -r; x <= r; x += 2) {
            for (const ty of [-r, r]) {
              const role = getCliffCellRole(x, ty, seed);
              if (!role.cliffStairs || role.stairEdge !== 'left') continue;
              const isBotPart = role.cliffPart === 'single' || role.cliffPart === 'bot2' || role.cliffPart === 'bot3';
              if (!isBotPart) continue;
              // Verifica se há elevação 2 ou 3 logo ao norte (nos próximos 12 tiles)
              let maxElevNear = role.cliffTopElev || 1;
              for (let dy = -12; dy <= 0; dy++) {
                for (let dx = -6; dx <= 6; dx++) {
                  const h = getPlateauHeightAt(x + dx, ty + dy, seed);
                  if (h > maxElevNear) maxElevNear = h;
                }
              }
              if (maxElevNear < 2) continue;
              const exitY = ty + 1;
              const exitCell = sampleWorldTile(x, exitY);
              if (!exitCell || exitCell.solid || exitCell.water) continue;
              state.player.x = x;
              state.player.y = exitY;
              state.player.dir = 'up';
              moveState.moving = false;
              companion.reset('world', x, exitY);
              camera.snap = true;
              const { cx, cy } = worldToChunk(x, exitY);
              ensureActiveChunks(cx, cy);
              return {
                x, y: exitY,
                biome: role.cliffBiome || getBiomeAt(x, ty),
                maxElevNear,
                wallRows: role.wallRows || 1,
                stairWidth: role.stairWidth,
                topElev: role.cliffTopElev,
                baseElev: role.cliffBaseElev
              };
            }
          }
        }
        return null;
      },
      auditStairWidths: (radius = 120) => {
        // Audita todas as escadas geradas num raio amplo para comprovar que NENHUMA tem largura 1 (apenas 2 ou 3 tiles!) e conta alturas 1/2/3
        const seed = getWorldSeed();
        const counts = { width1: 0, width2: 0, width3: 0, other: 0, elev1: 0, elev2: 0, elev3: 0, wall1: 0, wall2: 0, wall3: 0 };
        for (let ty = -radius; ty <= radius; ty++) {
          let run = 0;
          for (let tx = -radius; tx <= radius + 1; tx++) {
            const r = tx <= radius ? getCliffCellRole(tx, ty, seed) : null;
            if (r) {
              if (!r.cliffWall && !r.cliffStairs) {
                if (r.elev === 1) counts.elev1++;
                else if (r.elev === 2) counts.elev2++;
                else if (r.elev === 3) counts.elev3++;
              } else if (r.cliffWall) {
                if (r.wallRows === 1) counts.wall1++;
                else if (r.wallRows === 2) counts.wall2++;
                else if (r.wallRows === 3) counts.wall3++;
              }
            }
            const isBotStair = Boolean(r && r.cliffStairs && (r.cliffPart === 'single' || r.cliffPart === 'bot2' || r.cliffPart === 'bot3'));
            if (isBotStair) {
              run++;
            } else if (run > 0) {
              if (run === 1) counts.width1++;
              else if (run === 2) counts.width2++;
              else if (run === 3) counts.width3++;
              else counts.other++;
              run = 0;
            }
          }
        }
        return counts;
      },
      auditAllPlateausHaveStairs: (radius = 100) => {
        // Percorre TODOS os componentes conexos de platôs/patamares (níveis 1, 2 e 3) inteiramente contidos no raio e verifica se 100% possuem rampa de 2–3 tiles!
        const seed = getWorldSeed();
        const stats = { totalComponents: 0, withStairs: 0, withoutStairs: 0, byLevel: { 1: { total: 0, ok: 0 }, 2: { total: 0, ok: 0 }, 3: { total: 0, ok: 0 } }, missingSamples: [] };
        for (let lvl = 1; lvl <= 3; lvl++) {
          const seen = new Set();
          for (let ty = -radius + 2; ty <= radius - 2; ty++) {
            for (let tx = -radius + 2; tx <= radius - 2; tx++) {
              const k = `${tx},${ty}`;
              if (seen.has(k)) continue;
              if (getPlateauHeightAt(tx, ty, seed) < lvl) continue;
              // BFS do componente em >= lvl
              const q = [[tx, ty]];
              seen.add(k);
              let touchesEdge = false;
              let hasStair = false;
              let size = 0;
              for (let qi = 0; qi < q.length; qi++) {
                const [cx, cy] = q[qi];
                size++;
                if (Math.abs(cx) >= radius - 1 || Math.abs(cy) >= radius - 1) touchesEdge = true;
                const southRole = getCliffCellRole(cx, cy + 1, seed);
                if (southRole && southRole.cliffStairs && southRole.cliffTopElev >= lvl && southRole.cliffBaseElev < lvl && southRole.stairWidth >= 2) {
                  hasStair = true;
                }
                for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
                  const nk = `${nx},${ny}`;
                  if (seen.has(nk) || Math.abs(nx) > radius || Math.abs(ny) > radius) continue;
                  if (getPlateauHeightAt(nx, ny, seed) >= lvl) {
                    seen.add(nk);
                    q.push([nx, ny]);
                  }
                }
              }
              if (touchesEdge || size < 4) continue; // Ignora componentes cortados pela borda da janela de auditoria
              stats.totalComponents++;
              stats.byLevel[lvl].total++;
              if (hasStair) {
                stats.withStairs++;
                stats.byLevel[lvl].ok++;
              } else {
                stats.withoutStairs++;
                if (stats.missingSamples.length < 5) stats.missingSamples.push({ lvl, x: tx, y: ty, size });
              }
            }
          }
        }
        return stats;
      },
      auditV42: (radius = 120) => {
        const seed = getWorldSeed();
        let waterTilesChecked = 0;
        let waterRocksFound = 0;
        for (let ty = -radius; ty <= radius; ty += 1) {
          for (let tx = -radius; tx <= radius; tx += 1) {
            const tile = sampleWorldTile(tx, ty);
            if (!tile || (!tile.water && !tile.shallow)) continue;
            waterTilesChecked += 1;
            if (tile.prop && (tile.prop.kind === 'river_rock' || tile.prop.kind === 'boulder')) {
              waterRocksFound += 1;
            }
          }
        }
        let isolatedPlateauDinos = 0;
        let totalLandDinosChecked = 0;
        let isolatedPlateausChecked = 0;
        for (let cy = -5; cy <= 5; cy++) {
          for (let cx = -5; cx <= 5; cx++) {
            const ch = getChunk(cx, cy);
            if (!ch) continue;
            for (let ly = 0; ly < CHUNK_SIZE; ly++) {
              for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                const c = ch.cells[ly][lx];
                if (c && (c.elev || 0) > 0 && !isPlateauAccessibleToGround(cx * CHUNK_SIZE + lx, cy * CHUNK_SIZE + ly, seed)) {
                  isolatedPlateausChecked += 1;
                }
              }
            }
            for (const d of (ch.dinos || [])) {
              const sp = SPECIES_MAP[d.speciesId];
              if (!sp || FLYING.has(sp.speciesKey) || AQUATIC.has(sp.speciesKey)) continue;
              totalLandDinosChecked += 1;
              const dtx = Math.floor(d.x);
              const dty = Math.floor(d.y);
              const dt = getWorldTileData(dtx, dty);
              if (dt && (dt.elev || 0) > 0 && !isPlateauAccessibleToGround(dtx, dty, seed)) {
                isolatedPlateauDinos += 1;
              }
            }
          }
        }
        return {
          waterTilesChecked,
          waterRocksFound,
          isolatedPlateausChecked,
          totalLandDinosChecked,
          isolatedPlateauDinos
        };
      },
      testNoSpawnOnIsolatedPlateau: () => {
        const seed = getWorldSeed();
        for (let r = 20; r <= 120; r++) {
          for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
              const h = getPlateauHeightAt(dx, dy, seed);
              if (h <= 0 || isPlateauAccessibleToGround(dx, dy, seed)) continue;
              const canTri = canDinoStandAt('triceratops', dx + 0.5, dy + 0.5, 0.45);
              const canTrex = canDinoStandAt('trex', dx + 0.5, dy + 0.5, 0.55);
              // Teleporta o Explorador para uma área plana adjacente próxima
              for (let off = 2; off <= 5; off++) {
                const px = dx;
                const py = dy + off;
                const pt = getWorldTileData(px, py);
                if (pt && !pt.solid && !pt.water && (pt.elev || 0) === 0) {
                  state.player.x = px;
                  state.player.y = py;
                  state.player.dir = 'up';
                  moveState.moving = false;
                  companion.reset('world', px, py);
                  camera.snap = true;
                  const { cx, cy } = worldToChunk(px, py);
                  ensureActiveChunks(cx, cy);
                  return { tx: dx, ty: dy, elev: h, playerX: px, playerY: py, canTri, canTrex, biome: getBiomeAt(dx, dy) };
                }
              }
            }
          }
        }
        return null;
      },
      setupGrassTracksTest: () => {
        // Teleporta para uma clareira de grama aberta (ground === 0) e posiciona 3 estágios andando para validar contraste das pegadas na grama
        const spots = [
          [26, 26], [30, 18], [18, 30], [-26, 24], [24, -26]
        ];
        let ox = 26, oy = 26;
        for (const [sx, sy] of spots) {
          const t = getWorldTileData(sx, sy);
          if (t && t.ground === 0 && !t.solid && !t.water && (t.elev || 0) === 0) {
            ox = sx; oy = sy; break;
          }
        }
        state.player.x = ox;
        state.player.y = oy + 2;
        state.player.dir = 'up';
        moveState.moving = false;
        companion.reset('world', ox, oy + 2);
        camera.snap = true;
        const { cx, cy } = worldToChunk(ox, oy);
        ensureActiveChunks(cx, cy);
        const touchedChunks = new Set();
        // Garante faixa limpa de grama (ground === 0) para os 3 dinos
        for (let dy = -4; dy <= 3; dy++) {
          for (let dx = -6; dx <= 6; dx++) {
            const tx = ox + dx, ty = oy + dy;
            const c = getWorldTileData(tx, ty);
            if (c) {
              c.ground = 0; c.water = false; c.shallow = false; c.lava = false;
              c.cliffWall = false; c.cliffStairs = false; c.elev = 0;
              c.prop = null; c.solid = false;
              const wc = worldToChunk(tx, ty);
              touchedChunks.add(`${wc.cx},${wc.cy}`);
            }
          }
        }
        for (const ck of touchedChunks) {
          const [tcx, tcy] = ck.split(',').map(Number);
          const tch = getChunk(tcx, tcy);
          if (tch) tch.canvases = [bakeChunkCanvas(tch, 0), bakeChunkCanvas(tch, 1)];
        }
        const ch = getChunk(cx, cy);
        ch.dinos = ch.dinos.filter((d) => !String(d.id).startsWith('v42_grass_'));
        dynamicTracks.length = 0;
        const specs = [
          { id: 'v42_grass_baby', sid: 1, dx: -3.5, dy: -1.6, vx: 1.35 },   // Triceratops Filhote
          { id: 'v42_grass_juv',  sid: 5, dx: -3.2, dy:  0.0, vx: 1.55 },   // Velociraptor Jovem
          { id: 'v42_grass_alfa', sid: 23, dx: -3.5, dy: -3.2, vx: 1.40 }   // T-Rex Alfa Adulto
        ];
        for (const sp of specs) {
          ch.dinos.push({
            id: sp.id, speciesId: sp.sid, variant: null,
            x: ox + sp.dx, y: oy + sp.dy, homeX: ox + sp.dx, homeY: oy + sp.dy,
            vx: sp.vx, vy: 0, faceRight: true, aiState: 'walk', aiTimer: 12,
            phase: 0, scale: getDinoVisualScale(sp.sid), footRadius: getDinoFootRadius(sp.sid),
            isPredator: sp.sid !== 1, trackStepDist: 0, alertTimer: 0
          });
        }
        encounterCooldown = 30;
        return { ox, oy, count: specs.length };
      },
      auditMultiSideStairs: (radius = 110) => {
        // Audita área mínima (0 rampas em platôs pequenos!), variação nos 4 lados (south, east, west, north) e larguras (width1 === 0)
        const seed = getWorldSeed();
        const res = {
          bySide: { south: 0, east: 0, west: 0, north: 0 },
          width1: 0, width2: 0, width3: 0,
          smallPlateaus: 0, smallPlateausWithStairs: 0,
          validPlateaus: 0, validPlateausWithStairs: 0
        };
        const countedStairStarts = new Set();
        for (let lvl = 1; lvl <= 3; lvl++) {
          const seen = new Set();
          for (let ty = -radius + 2; ty <= radius - 2; ty++) {
            for (let tx = -radius + 2; tx <= radius - 2; tx++) {
              const k = `${tx},${ty}`;
              if (seen.has(k) || getPlateauHeightAt(tx, ty, seed) < lvl) continue;
              const q = [[tx, ty]];
              seen.add(k);
              let touchesEdge = false;
              let minX = tx, maxX = tx, minY = ty, maxY = ty;
              let hasStair = false;
              for (let qi = 0; qi < q.length; qi++) {
                const [cx, cy] = q[qi];
                if (cx < minX) minX = cx;
                if (cx > maxX) maxX = cx;
                if (cy < minY) minY = cy;
                if (cy > maxY) maxY = cy;
                if (Math.abs(cx) >= radius - 1 || Math.abs(cy) >= radius - 1) touchesEdge = true;
                for (const [ax, ay, expDir] of [[cx, cy + 1, 'south'], [cx, cy - 1, 'north'], [cx + 1, cy, 'east'], [cx - 1, cy, 'west']]) {
                  const r = getCliffCellRole(ax, ay, seed);
                  if (r && r.cliffStairs && r.stairDir === expDir && r.cliffTopElev >= lvl && r.cliffBaseElev < lvl) {
                    hasStair = true;
                    if (r.stairEdge === 'left' && (r.cliffPart === 'single' || r.cliffPart === 'bot2' || r.cliffPart === 'bot3')) {
                      const sk = `${ax},${ay},${r.stairDir}`;
                      if (!countedStairStarts.has(sk)) {
                        countedStairStarts.add(sk);
                        res.bySide[r.stairDir] = (res.bySide[r.stairDir] || 0) + 1;
                        if (r.stairWidth === 1) res.width1++;
                        else if (r.stairWidth === 2) res.width2++;
                        else if (r.stairWidth === 3) res.width3++;
                      }
                    }
                  }
                }
                for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
                  const nk = `${nx},${ny}`;
                  if (seen.has(nk) || Math.abs(nx) > radius || Math.abs(ny) > radius) continue;
                  if (getPlateauHeightAt(nx, ny, seed) >= lvl) {
                    seen.add(nk);
                    q.push([nx, ny]);
                  }
                }
              }
              if (touchesEdge) continue;
              const area = q.length;
              const isSmall = area < 18 || (maxX - minX + 1) < 4 || (maxY - minY + 1) < 4;
              if (isSmall) {
                res.smallPlateaus++;
                if (hasStair) res.smallPlateausWithStairs++;
              } else {
                res.validPlateaus++;
                if (hasStair) res.validPlateausWithStairs++;
              }
            }
          }
        }
        return res;
      },
      findRampBySide: (targetSide, targetBiome = null, maxRadius = 150) => {
        const seed = getWorldSeed();
        const tryAt = (tx, ty) => {
          const r = getCliffCellRole(tx, ty, seed);
          if (!r || !r.cliffStairs || r.stairDir !== targetSide || r.stairEdge !== 'left') return null;
          if (r.cliffPart === 'top2' || r.cliffPart === 'top3' || r.cliffPart === 'mid3') return null;
          const cBiome = r.cliffBiome || getBiomeAt(tx, ty);
          if (targetBiome && cBiome !== targetBiome) return null;
          // Posiciona o Explorador na entrada inferior da rampa virado para subir
          const entryOff = { south: [0, 1, 'up'], north: [0, -1, 'down'], east: [1, 0, 'left'], west: [-1, 0, 'right'] }[targetSide];
          const ex = tx + entryOff[0];
          const ey = ty + entryOff[1];
          const eCell = sampleWorldTile(ex, ey);
          if (!eCell || eCell.solid || eCell.water || eCell.lava) return null;
          state.player.x = ex;
          state.player.y = ey;
          state.player.dir = entryOff[2];
          moveState.moving = false;
          companion.reset('world', ex, ey);
          camera.snap = true;
          const { cx, cy } = worldToChunk(ex, ey);
          ensureActiveChunks(cx, cy);
          return { side: targetSide, biome: cBiome, x: tx, y: ty, entryX: ex, entryY: ey, dirToClimb: entryOff[2], stairWidth: r.stairWidth, topElev: r.cliffTopElev, baseElev: r.cliffBaseElev };
        };
        const minR = targetBiome === 'snow' || targetBiome === 'volcano' ? 72 : 21;
        for (let rad = minR; rad <= maxRadius; rad++) {
          for (let x = -rad; x <= rad; x++) {
            const a = tryAt(x, -rad); if (a) return a;
            const b = tryAt(x, rad);  if (b) return b;
          }
          for (let y = -rad + 1; y <= rad - 1; y++) {
            const c = tryAt(-rad, y); if (c) return c;
            const d = tryAt(rad, y);  if (d) return d;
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
                if (!c || c.solid || c.water || c.lava || (c.elev || 0) !== 0 || isInCampBounds(tx + dx, ty + dy)) { ok = false; break; }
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
            if (!c || c.biome !== 'snow' || c.ground !== 33 || c.solid || c.water || (c.elev || 0) !== 0) continue;
            // Confere uma área 9×7 livre na neve ao redor
            let clear = true;
            for (let dy = -3; dy <= 3 && clear; dy++) {
              for (let dx = -4; dx <= 4; dx++) {
                const nb = sampleWorldTile(tx + dx, ty + dy);
                if (!nb || nb.ground !== 33 || nb.solid || nb.water || (nb.elev || 0) !== 0) { clear = false; break; }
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
          elev: c ? (c.elev || 0) : 0,
          cliffWall: Boolean(c && c.cliffWall),
          cliffStairs: Boolean(c && c.cliffStairs),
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

    requestAnimationFrame(gameLoop);
  }

  init();
