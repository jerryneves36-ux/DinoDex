/* ==========================================================================
   DinoDex — RPG Clássico 2D Top-Down em Pixel Art Estilo GBA (JavaScript Puro)
   Arquitetura em módulos internos:
   1. Constantes, Tipos Elementais, Itens, Variantes Cromáticas e Golpes
   2. Catálogo das 13 Espécies × 31 Estágios (Filhote -> Jovem -> Adulto/Alfa)
   3. Gerador de Sprites Pixel Art 32x32 (3 tons + contorno) e Tileset 24x24
   4. Áudio 8-bit Sintetizado (Web Audio API)
   5. Mapas das 4 Áreas Interconectadas, História em 3 Atos e Fósseis
   6. Estado Global, Save Automático (dinodex_save_v1) e Export/Import JSON
   7. Motor de Exploração, Batalha por Turnos, Captura e Evolução
   8. Renderização GBA no Canvas (480x360), UI/Modais e Controles
   ========================================================================== */

(() => {
  'use strict';

  const SAVE_KEY = 'dinodex_save_v1';
  const TILE_SIZE = 24;
  const CANVAS_W = 480;
  const CANVAS_H = 360;
  const CHROMATIC_RATE = 1 / 32; // ~3,1% de chance de variante Albina ou Melânica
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
        main: '#F2EAD9',
        light: '#FFFFFF',
        dark: '#C4B79C',
        accent: '#F6C244',
        belly: '#FFFDF5',
        eye: '#D93B3B'
      }
    },
    melanico: {
      label: 'Melânico',
      badgeClass: 'variant-melanico',
      palette: {
        main: '#313642',
        light: '#5B6375',
        dark: '#161820',
        accent: '#F6A832',
        belly: '#474E5E',
        eye: '#FFE066'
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
     2. CATÁLOGO DAS 13 ESPÉCIES × 31 ESTÁGIOS DE CRESCIMENTO NATURAL
     ======================================================================== */

  const SPECIES_LIST = [
    // 1. Triceratops (Inicial de Planta)
    {
      id: 1, speciesKey: 'triceratops', speciesName: 'Triceratops',
      name: 'Triceratops Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'planta', starter: true,
      base: { hp: 46, atk: 44, def: 50, spd: 36 }, catchRate: 0.78,
      evolveTo: 2, evolveLevel: 8,
      learnset: [{ lv: 1, move: 'investida' }, { lv: 1, move: 'chicote' }, { lv: 6, move: 'folhaNavalha' }],
      habitat: 'Acampamento / Vale da Samambaia',
      desc: 'Filhote curioso com pequenos brotos de chifres e gola flexível.',
      palette: { main: '#4FA663', dark: '#2A6338', light: '#8AD992', accent: '#E8D595', belly: '#D8E8B8' }
    },
    {
      id: 2, speciesKey: 'triceratops', speciesName: 'Triceratops',
      name: 'Triceratops Jovem', stage: 'jovem', stageLabel: 'Jovem',
      type: 'planta',
      base: { hp: 66, atk: 64, def: 72, spd: 48 }, catchRate: 0.48,
      evolveTo: 3, evolveLevel: 14,
      learnset: [{ lv: 1, move: 'chicote' }, { lv: 1, move: 'folhaNavalha' }, { lv: 10, move: 'chifrada' }],
      habitat: 'Planalto das Cristas',
      desc: 'Já possui gola firme com pontas ósseas e chifres frontais definidos.',
      palette: { main: '#3C8C52', dark: '#1D4D2B', light: '#74C77E', accent: '#F0D075', belly: '#C7DCAA' }
    },
    {
      id: 3, speciesKey: 'triceratops', speciesName: 'Triceratops',
      name: 'Triceratops Alfa', stage: 'alfa', stageLabel: 'Alfa',
      type: 'planta',
      base: { hp: 92, atk: 88, def: 98, spd: 62 }, catchRate: 0.26,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'folhaNavalha' }, { lv: 1, move: 'chifrada' }, { lv: 14, move: 'tempJurassica' }, { lv: 16, move: 'impactoSismo' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Líder de manada com três chifres enormes, gola blindada e marcas de batalha.',
      palette: { main: '#296E42', dark: '#143B22', light: '#5CB373', accent: '#F6C244', belly: '#B8CFA0' }
    },

    // 2. Velociraptor (Inicial de Fogo)
    {
      id: 4, speciesKey: 'velociraptor', speciesName: 'Velociraptor',
      name: 'Velociraptor Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'fogo', starter: true,
      base: { hp: 40, atk: 50, def: 36, spd: 56 }, catchRate: 0.78,
      evolveTo: 5, evolveLevel: 8,
      learnset: [{ lv: 1, move: 'arranhao' }, { lv: 1, move: 'brasa' }, { lv: 6, move: 'garraFogo' }],
      habitat: 'Acampamento / Vale da Samambaia',
      desc: 'Ágil e inquieto, aquece a plumagem alaranjada antes de dar saltos curtos.',
      palette: { main: '#E0683C', dark: '#963214', light: '#F79F63', accent: '#F6CE62', belly: '#F4DFB4' }
    },
    {
      id: 5, speciesKey: 'velociraptor', speciesName: 'Velociraptor',
      name: 'Velociraptor Jovem', stage: 'jovem', stageLabel: 'Jovem',
      type: 'fogo',
      base: { hp: 58, atk: 74, def: 52, spd: 80 }, catchRate: 0.48,
      evolveTo: 6, evolveLevel: 14,
      learnset: [{ lv: 1, move: 'brasa' }, { lv: 1, move: 'garraFogo' }, { lv: 10, move: 'mergulhoIgneo' }],
      habitat: 'Planalto das Cristas',
      desc: 'Caçador veloz de listras dorsais escuras e garras em foice aquecidas.',
      palette: { main: '#D44D2B', dark: '#80200D', light: '#F5854E', accent: '#F8D458', belly: '#ECD2A4' }
    },
    {
      id: 6, speciesKey: 'velociraptor', speciesName: 'Velociraptor',
      name: 'Velociraptor Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'fogo',
      base: { hp: 80, atk: 98, def: 68, spd: 106 }, catchRate: 0.26,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'garraFogo' }, { lv: 1, move: 'mergulhoIgneo' }, { lv: 14, move: 'furiaMagma' }, { lv: 16, move: 'caudaFerro' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Predador no auge com penacho flamejante, garras longas e cicatriz no focinho.',
      palette: { main: '#B8331B', dark: '#691408', light: '#EB683A', accent: '#FFD24C', belly: '#E5C48F' }
    },

    // 3. Plesiossauro (Inicial de Água)
    {
      id: 7, speciesKey: 'plesiossauro', speciesName: 'Plesiossauro',
      name: 'Plesiossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'agua', starter: true,
      base: { hp: 48, atk: 42, def: 46, spd: 44 }, catchRate: 0.78,
      evolveTo: 8, evolveLevel: 8,
      learnset: [{ lv: 1, move: 'investida' }, { lv: 1, move: 'jatoAgua' }, { lv: 6, move: 'mordidaMar' }],
      habitat: 'Acampamento / Vale da Samambaia',
      desc: 'Filhote dócil de pescoço flexível que desliza por riachos cristalinos.',
      palette: { main: '#4698BE', dark: '#1F5878', light: '#87D2ED', accent: '#E8F4FA', belly: '#CBEAF4' }
    },
    {
      id: 8, speciesKey: 'plesiossauro', speciesName: 'Plesiossauro',
      name: 'Plesiossauro Jovem', stage: 'jovem', stageLabel: 'Jovem',
      type: 'agua',
      base: { hp: 68, atk: 62, def: 66, spd: 64 }, catchRate: 0.48,
      evolveTo: 9, evolveLevel: 14,
      learnset: [{ lv: 1, move: 'jatoAgua' }, { lv: 1, move: 'mordidaMar' }, { lv: 10, move: 'ondaCretacea' }],
      habitat: 'Planalto das Cristas',
      desc: 'Suas quatro nadadeiras já vencem correntezas fortes com facilidade.',
      palette: { main: '#2F7FA6', dark: '#164561', light: '#6BC0E3', accent: '#D6F0FF', belly: '#BBE0F0' }
    },
    {
      id: 9, speciesKey: 'plesiossauro', speciesName: 'Plesiossauro',
      name: 'Plesiossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'agua',
      base: { hp: 96, atk: 84, def: 88, spd: 82 }, catchRate: 0.26,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'mordidaMar' }, { lv: 1, move: 'ondaCretacea' }, { lv: 14, move: 'turbilhao' }, { lv: 16, move: 'caudaFerro' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Majestoso guardião aquático com barbatanas estriadas e crista marinha.',
      palette: { main: '#1E638A', dark: '#0E334A', light: '#54AAD4', accent: '#F2DC83', belly: '#A8D4E8' }
    },

    // 4. Estegossauro (Rocha)
    {
      id: 10, speciesKey: 'estegossauro', speciesName: 'Estegossauro',
      name: 'Estegossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'rocha',
      base: { hp: 50, atk: 42, def: 56, spd: 32 }, catchRate: 0.74,
      evolveTo: 11, evolveLevel: 11,
      learnset: [{ lv: 1, move: 'cabecada' }, { lv: 1, move: 'lancaPedra' }, { lv: 8, move: 'caudaFerro' }],
      habitat: 'Vale da Samambaia',
      desc: 'Pequenas placas triangulares despontam no dorso para regular o calor.',
      palette: { main: '#9C8A6E', dark: '#594A35', light: '#CFC0A3', accent: '#D97B48', belly: '#E2D6BE' }
    },
    {
      id: 11, speciesKey: 'estegossauro', speciesName: 'Estegossauro',
      name: 'Estegossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'rocha',
      base: { hp: 88, atk: 78, def: 96, spd: 52 }, catchRate: 0.30,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'lancaPedra' }, { lv: 1, move: 'caudaFerro' }, { lv: 12, move: 'impactoSismo' }],
      habitat: 'Planalto / Desfiladeiro',
      desc: 'Placas dorsais imponentes e quatro espinhos afiados na ponta da cauda.',
      palette: { main: '#7E6D53', dark: '#423625', light: '#B5A386', accent: '#E69238', belly: '#CFC1A5' }
    },

    // 5. Anquilossauro (Rocha)
    {
      id: 12, speciesKey: 'anquilossauro', speciesName: 'Anquilossauro',
      name: 'Anquilossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'rocha',
      base: { hp: 52, atk: 44, def: 62, spd: 28 }, catchRate: 0.70,
      evolveTo: 13, evolveLevel: 12,
      learnset: [{ lv: 1, move: 'cabecada' }, { lv: 1, move: 'lancaPedra' }, { lv: 9, move: 'caudaFerro' }],
      habitat: 'Vale da Samambaia / Planalto',
      desc: 'Carapaça ainda arredondada, mas já consegue rebater pequenas pedras.',
      palette: { main: '#8A7B70', dark: '#4A3F38', light: '#BFB1A6', accent: '#E0B85A', belly: '#D8CFC5' }
    },
    {
      id: 13, speciesKey: 'anquilossauro', speciesName: 'Anquilossauro',
      name: 'Anquilossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'rocha',
      base: { hp: 94, atk: 84, def: 112, spd: 44 }, catchRate: 0.28,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'lancaPedra' }, { lv: 1, move: 'caudaFerro' }, { lv: 13, move: 'impactoSismo' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Fortaleza viva com armadura espinhosa completa e clava caudal destruidora.',
      palette: { main: '#695C54', dark: '#332B26', light: '#9E8E84', accent: '#F0BC42', belly: '#C2B8AE' }
    },

    // 6. Pteranodon (Fogo)
    {
      id: 14, speciesKey: 'pteranodon', speciesName: 'Pteranodon',
      name: 'Pteranodon Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'fogo',
      base: { hp: 42, atk: 46, def: 36, spd: 58 }, catchRate: 0.74,
      evolveTo: 15, evolveLevel: 11,
      learnset: [{ lv: 1, move: 'arranhao' }, { lv: 1, move: 'brasa' }, { lv: 8, move: 'garraFogo' }],
      habitat: 'Vale da Samambaia / Planalto',
      desc: 'Plana baixo entre as samambaias treinando mergulhos rápidos.',
      palette: { main: '#D97C3E', dark: '#8A3F16', light: '#F7B470', accent: '#F6D86B', belly: '#F2DFC0' }
    },
    {
      id: 15, speciesKey: 'pteranodon', speciesName: 'Pteranodon',
      name: 'Pteranodon Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'fogo',
      base: { hp: 78, atk: 86, def: 64, spd: 104 }, catchRate: 0.30,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'garraFogo' }, { lv: 1, move: 'mergulhoIgneo' }, { lv: 13, move: 'furiaMagma' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Domina correntes térmicas vulcânicas com enorme envergadura e crista afiada.',
      palette: { main: '#C44D24', dark: '#6E210A', light: '#F2884D', accent: '#FFE066', belly: '#EAC99E' }
    },

    // 7. Braquiossauro (Planta)
    {
      id: 16, speciesKey: 'braquiossauro', speciesName: 'Braquiossauro',
      name: 'Braquiossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'planta',
      base: { hp: 58, atk: 40, def: 50, spd: 30 }, catchRate: 0.66,
      evolveTo: 17, evolveLevel: 12,
      learnset: [{ lv: 1, move: 'investida' }, { lv: 1, move: 'chicote' }, { lv: 8, move: 'folhaNavalha' }],
      habitat: 'Vale da Samambaia / Planalto',
      desc: 'Filhote gentil que se alimenta dos brotos mais altos do vale.',
      palette: { main: '#65A86E', dark: '#34693D', light: '#9ED9A3', accent: '#DCE88E', belly: '#E2EED0' }
    },
    {
      id: 17, speciesKey: 'braquiossauro', speciesName: 'Braquiossauro',
      name: 'Braquiossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'planta',
      base: { hp: 114, atk: 80, def: 94, spd: 48 }, catchRate: 0.25,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'folhaNavalha' }, { lv: 1, move: 'chifrada' }, { lv: 13, move: 'tempJurassica' }, { lv: 15, move: 'impactoSismo' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Colosso pacífico cujo pisão faz tremer todo o vale pré-histórico.',
      palette: { main: '#428A52', dark: '#1E4C28', light: '#7EC489', accent: '#E8D86A', belly: '#CFE0B8' }
    },

    // 8. Espinossauro (Água — 3 estágios / também revivível no Laboratório)
    {
      id: 18, speciesKey: 'espinossauro', speciesName: 'Espinossauro',
      name: 'Espinossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'agua', fossil: true,
      base: { hp: 48, atk: 52, def: 42, spd: 46 }, catchRate: 0.65,
      evolveTo: 19, evolveLevel: 9,
      learnset: [{ lv: 1, move: 'jatoAgua' }, { lv: 1, move: 'mordidaMar' }, { lv: 7, move: 'ondaCretacea' }],
      habitat: 'Laboratório de Fósseis / Vale (Raro)',
      desc: 'Pequena vela dorsal colorida que corta a superfície dos rios.',
      palette: { main: '#3E8F9C', dark: '#1B4E59', light: '#79CAD4', accent: '#E89B48', belly: '#C9E6E8' }
    },
    {
      id: 19, speciesKey: 'espinossauro', speciesName: 'Espinossauro',
      name: 'Espinossauro Jovem', stage: 'jovem', stageLabel: 'Jovem',
      type: 'agua',
      base: { hp: 70, atk: 76, def: 60, spd: 68 }, catchRate: 0.42,
      evolveTo: 20, evolveLevel: 15,
      learnset: [{ lv: 1, move: 'mordidaMar' }, { lv: 1, move: 'ondaCretacea' }, { lv: 12, move: 'turbilhao' }],
      habitat: 'Planalto das Cristas',
      desc: 'Focinho alongado e vela serrilhada temidos por predadores fluviais.',
      palette: { main: '#2B7787', dark: '#133F4A', light: '#5FB5C4', accent: '#F08832', belly: '#B8DCE0' }
    },
    {
      id: 20, speciesKey: 'espinossauro', speciesName: 'Espinossauro',
      name: 'Espinossauro Alfa', stage: 'alfa', stageLabel: 'Alfa',
      type: 'agua',
      base: { hp: 98, atk: 106, def: 82, spd: 88 }, catchRate: 0.22,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'ondaCretacea' }, { lv: 1, move: 'turbilhao' }, { lv: 15, move: 'caudaFerro' }, { lv: 17, move: 'impactoSismo' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Soberano anfíbio com vela colossal azul-dourada e mandíbula esmagadora.',
      palette: { main: '#1C5B6E', dark: '#0B2E3B', light: '#4B99B0', accent: '#F6B838', belly: '#A4CFD6' }
    },

    // 9. T-Rex (Fogo — 3 estágios / também revivível no Laboratório)
    {
      id: 21, speciesKey: 'trex', speciesName: 'T-Rex',
      name: 'T-Rex Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'fogo', fossil: true,
      base: { hp: 50, atk: 56, def: 44, spd: 44 }, catchRate: 0.62,
      evolveTo: 22, evolveLevel: 9,
      learnset: [{ lv: 1, move: 'arranhao' }, { lv: 1, move: 'brasa' }, { lv: 7, move: 'garraFogo' }],
      habitat: 'Laboratório de Fósseis / Planalto (Raro)',
      desc: 'Cabeça grande e rugido estridente, sempre pronto para desafiar rivais.',
      palette: { main: '#C9543B', dark: '#782414', light: '#F08D70', accent: '#F5C452', belly: '#F0D9B5' }
    },
    {
      id: 22, speciesKey: 'trex', speciesName: 'T-Rex',
      name: 'T-Rex Jovem', stage: 'jovem', stageLabel: 'Jovem',
      type: 'fogo',
      base: { hp: 74, atk: 84, def: 64, spd: 66 }, catchRate: 0.40,
      evolveTo: 23, evolveLevel: 15,
      learnset: [{ lv: 1, move: 'garraFogo' }, { lv: 1, move: 'mergulhoIgneo' }, { lv: 12, move: 'caudaFerro' }],
      habitat: 'Planalto das Cristas',
      desc: 'Ágil, musculoso e marcado por listras de caça ao longo do dorso.',
      palette: { main: '#B03A24', dark: '#61170B', light: '#E37154', accent: '#F8BA38', belly: '#E6CAA0' }
    },
    {
      id: 23, speciesKey: 'trex', speciesName: 'T-Rex',
      name: 'T-Rex Alfa', stage: 'alfa', stageLabel: 'Alfa',
      type: 'fogo',
      base: { hp: 104, atk: 114, def: 86, spd: 86 }, catchRate: 0.20,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'mergulhoIgneo' }, { lv: 1, move: 'furiaMagma' }, { lv: 15, move: 'impactoSismo' }, { lv: 17, move: 'garraFogo' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Rei supremo da cratera com crista óssea, dentes expostos e cicatriz antiga.',
      palette: { main: '#8F2316', dark: '#450C06', light: '#CC4E39', accent: '#FFD048', belly: '#D9B686' }
    },

    // 10. Compsognato (Planta)
    {
      id: 24, speciesKey: 'compsognato', speciesName: 'Compsognato',
      name: 'Compsognato Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'planta',
      base: { hp: 38, atk: 42, def: 34, spd: 60 }, catchRate: 0.85,
      evolveTo: 25, evolveLevel: 9,
      learnset: [{ lv: 1, move: 'investida' }, { lv: 1, move: 'chicote' }, { lv: 7, move: 'folhaNavalha' }],
      habitat: 'Vale da Samambaia',
      desc: 'Pequenino e veloz, se camufla entre as folhas do Vale da Samambaia.',
      palette: { main: '#72B854', dark: '#3A7026', light: '#ADE890', accent: '#F2E072', belly: '#E6F2C4' }
    },
    {
      id: 25, speciesKey: 'compsognato', speciesName: 'Compsognato',
      name: 'Compsognato Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'planta',
      base: { hp: 68, atk: 76, def: 58, spd: 102 }, catchRate: 0.36,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'folhaNavalha' }, { lv: 1, move: 'chifrada' }, { lv: 12, move: 'tempJurassica' }],
      habitat: 'Planalto / Desfiladeiro',
      desc: 'Líder de bando com crista folhosa vibrante e ataques relâmpago.',
      palette: { main: '#4B9639', dark: '#23541A', light: '#87D171', accent: '#F6CC46', belly: '#D4E8AE' }
    },

    // 11. Paquicefalossauro (Rocha)
    {
      id: 26, speciesKey: 'paquicefalossauro', speciesName: 'Paquicefalossauro',
      name: 'Paquicefalossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'rocha',
      base: { hp: 46, atk: 50, def: 48, spd: 46 }, catchRate: 0.72,
      evolveTo: 27, evolveLevel: 11,
      learnset: [{ lv: 1, move: 'cabecada' }, { lv: 1, move: 'lancaPedra' }, { lv: 8, move: 'caudaFerro' }],
      habitat: 'Vale / Planalto das Cristas',
      desc: 'Treina cabeçadas contra troncos para endurecer o topo do crânio.',
      palette: { main: '#A68868', dark: '#614A34', light: '#D6B998', accent: '#E8C476', belly: '#EADBC8' }
    },
    {
      id: 27, speciesKey: 'paquicefalossauro', speciesName: 'Paquicefalossauro',
      name: 'Paquicefalossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'rocha',
      base: { hp: 82, atk: 94, def: 86, spd: 76 }, catchRate: 0.30,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'lancaPedra' }, { lv: 1, move: 'caudaFerro' }, { lv: 13, move: 'impactoSismo' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Cúpula craniana maciça rodeada por coroa de pontas capaz de partir basalto.',
      palette: { main: '#826449', dark: '#453120', light: '#B89877', accent: '#F6BA42', belly: '#DAC6B0' }
    },

    // 12. Ictiossauro (Água)
    {
      id: 28, speciesKey: 'ictiossauro', speciesName: 'Ictiossauro',
      name: 'Ictiossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'agua',
      base: { hp: 44, atk: 44, def: 40, spd: 58 }, catchRate: 0.80,
      evolveTo: 29, evolveLevel: 10,
      learnset: [{ lv: 1, move: 'jatoAgua' }, { lv: 1, move: 'mordidaMar' }, { lv: 8, move: 'ondaCretacea' }],
      habitat: 'Vale da Samambaia',
      desc: 'Nadador hidrodinâmico de olhos grandes que salta sobre as águas.',
      palette: { main: '#4A89C4', dark: '#204C78', light: '#8AC3F2', accent: '#D8F2FF', belly: '#DCF0FA' }
    },
    {
      id: 29, speciesKey: 'ictiossauro', speciesName: 'Ictiossauro',
      name: 'Ictiossauro Adulto', stage: 'adulto', stageLabel: 'Adulto',
      type: 'agua',
      base: { hp: 78, atk: 82, def: 70, spd: 104 }, catchRate: 0.32,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'mordidaMar' }, { lv: 1, move: 'ondaCretacea' }, { lv: 12, move: 'turbilhao' }],
      habitat: 'Planalto / Desfiladeiro',
      desc: 'Cortador de ondas com barbatana dorsal alta e velocidade impressionante.',
      palette: { main: '#2B68A4', dark: '#12355E', light: '#67A5E0', accent: '#F2E07A', belly: '#C4E2F5' }
    },

    // 13. Quetzalcoatlus Ancestral (Fogo — Exclusivo do Laboratório de Fósseis!)
    {
      id: 30, speciesKey: 'quetzalcoatlus', speciesName: 'Quetzalcoatlus',
      name: 'Quetzalcoatlus Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'fogo', fossil: true,
      base: { hp: 54, atk: 58, def: 46, spd: 64 }, catchRate: 0.45,
      evolveTo: 31, evolveLevel: 13,
      learnset: [{ lv: 1, move: 'brasa' }, { lv: 1, move: 'garraFogo' }, { lv: 9, move: 'mergulhoIgneo' }],
      habitat: 'Laboratório da Dra. Helena (Fóssil)',
      desc: 'Lendário réptil alado revivido de âmbar ancestral; exibe crista real dourada.',
      palette: { main: '#B84C72', dark: '#6E223D', light: '#E683A4', accent: '#FFD24C', belly: '#F5DFC6' }
    },
    {
      id: 31, speciesKey: 'quetzalcoatlus', speciesName: 'Quetzalcoatlus',
      name: 'Quetzalcoatlus Alfa', stage: 'alfa', stageLabel: 'Alfa',
      type: 'fogo',
      base: { hp: 96, atk: 108, def: 82, spd: 116 }, catchRate: 0.20,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'garraFogo' }, { lv: 1, move: 'mergulhoIgneo' }, { lv: 13, move: 'furiaMagma' }, { lv: 16, move: 'impactoSismo' }],
      habitat: 'Evolução de Fóssil Ancestral',
      desc: 'Soberano absoluto dos céus da Ilha Pangeia com envergadura colossal e brilho solar.',
      palette: { main: '#962E55', dark: '#4F122A', light: '#D15C85', accent: '#FFE066', belly: '#EDD2B0' }
    }
  ];

  const SPECIES_MAP = Object.fromEntries(SPECIES_LIST.map((s) => [s.id, s]));
  const TOTAL_SPECIES_COUNT = new Set(SPECIES_LIST.map((s) => s.speciesKey)).size; // 13 espécies
  const STARTER_IDS = [1, 4, 7];
  const LAB_RECIPES = [
    { speciesId: 30, tag: 'Exclusivo de Fóssil', note: 'Lendário alado ancestral que evolui para Quetzalcoatlus Alfa (Nv. 13).' },
    { speciesId: 18, tag: 'Raro dos Rios', note: 'Predador anfíbio de 3 estágios que cresce até Espinossauro Alfa (Nv. 15).' },
    { speciesId: 21, tag: 'Predador Ápice', note: 'Rei pré-histórico de 3 estágios que cresce até T-Rex Alfa (Nv. 15).' }
  ];

  /* ========================================================================
     3. GERADOR DE SPRITES PIXEL ART 32×32 (3 TONS + CONTORNO) E TILES 24×24
     ======================================================================== */

  const spriteCache = new Map();
  const iconDataUrlCache = new Map();

  function makeOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function addPixelOutline(ctx, w, h, color = '#121618') {
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const isSolid = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      return data[(y * w + x) * 4 + 3] > 20;
    };
    const outlinePixels = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!isSolid(x, y)) {
          if (isSolid(x - 1, y) || isSolid(x + 1, y) || isSolid(x, y - 1) || isSolid(x, y + 1)) {
            outlinePixels.push([x, y]);
          }
        }
      }
    }
    ctx.fillStyle = color;
    for (const [x, y] of outlinePixels) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  function createPixelPainter(ctx) {
    const px = (x, y, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    };
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const oval = (cx, cy, rx, ry, color) => {
      ctx.fillStyle = color;
      const x0 = Math.floor(cx - rx);
      const x1 = Math.ceil(cx + rx);
      const y0 = Math.floor(cy - ry);
      const y1 = Math.ceil(cy + ry);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = (x - cx) / (rx || 1);
          const dy = (y - cy) / (ry || 1);
          if (dx * dx + dy * dy <= 1.02) ctx.fillRect(x, y, 1, 1);
        }
      }
    };
    // Oval sombreado com 3 tons reais (sombra embaixo, base no centro, luz no topo)
    const shadedOval = (cx, cy, rx, ry, pal) => {
      oval(cx, cy, rx, ry, pal.dark);
      oval(cx, cy - ry * 0.14, rx * 0.92, ry * 0.84, pal.main);
      oval(cx - rx * 0.12, cy - ry * 0.42, rx * 0.62, ry * 0.42, pal.light);
    };
    // Olho expressivo com pupila e brilho branco
    const eye = (x, y, pal, big = false) => {
      if (big) {
        rect(x, y, 2, 2, pal.eye || '#121618');
        px(x, y, '#FFFFFF');
      } else {
        px(x, y, pal.eye || '#121618');
        px(x + 1, y, '#FFFFFF');
      }
    };
    return { px, rect, oval, shadedOval, eye };
  }

  function getEffectivePalette(speciesId, variant = null) {
    const sp = SPECIES_MAP[speciesId];
    if (variant && VARIANT_META[variant]) {
      return VARIANT_META[variant].palette;
    }
    return { ...sp.palette, eye: '#121618' };
  }

  // Renderiza sprite exclusivo 32×32 com 3 tons, contorno escuro e crescimento por estágio
  function getDinoSprite(speciesId, view = 'front', variant = null) {
    const vKey = variant || 'normal';
    const key = `${speciesId}_${view}_${vKey}`;
    if (spriteCache.has(key)) return spriteCache.get(key);

    const sp = SPECIES_MAP[speciesId];
    const pal = getEffectivePalette(speciesId, variant);
    const canvas = makeOffscreen(32, 32);
    const ctx = canvas.getContext('2d');
    const p = createPixelPainter(ctx);

    const isBaby = sp.stage === 'filhote';
    const isYoung = sp.stage === 'jovem';
    const isAdult = sp.stage === 'adulto' || sp.stage === 'alfa';
    const isAlfa = sp.stage === 'alfa';
    const isBack = view === 'back';
    const size = isBaby ? 0 : isYoung ? 1 : 2;
    const baseY = 28;

    switch (sp.speciesKey) {
      case 'triceratops': {
        if (!isBack) {
          // Cauda
          p.rect(20 + size, baseY - 7 - size, 5 + size * 2, 3, pal.dark);
          p.rect(20 + size, baseY - 7 - size, 4 + size * 2, 1, pal.main);
          // Corpo sombreado 3 tons
          p.shadedOval(16, baseY - 7 - size * 1.2, 6 + size * 1.6, 4.4 + size * 1.2, pal);
          p.oval(16, baseY - 4.5 - size * 0.6, 4.5 + size * 1.2, 2.0 + size * 0.5, pal.belly);
          // Pernas robustas
          p.rect(10 - size * 0.5, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(18 + size * 0.5, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.px(10 - size * 0.5, baseY - 1, pal.accent);
          p.px(18 + size * 0.5, baseY - 1, pal.accent);
          // Gola cranial (cresce de filhote para escudo gigante no Alfa)
          p.oval(10 - size * 0.4, baseY - 11 - size * 1.8, 3.6 + size * 1.6, 4.2 + size * 1.5, pal.dark);
          p.oval(10 - size * 0.4, baseY - 11.4 - size * 1.8, 2.8 + size * 1.3, 3.3 + size * 1.2, pal.main);
          if (size >= 1) {
            p.rect(6 - size, baseY - 14 - size * 2.5, 2, 2, pal.accent);
            p.rect(10 - size * 0.2, baseY - 16 - size * 2.5, 2, 2, pal.accent);
            p.rect(14, baseY - 14 - size * 2.3, 2, 2, pal.accent);
          }
          // Cabeça com bico
          p.shadedOval(8, baseY - 8.5 - size * 1.3, 3.8 + size * 0.8, 3.0 + size * 0.7, pal);
          p.rect(4 - size * 0.4, baseY - 8 - size, 2, 2, pal.accent);
          p.eye(7, baseY - 9.5 - size * 1.3, pal, isBaby);
          // 3 Chifres crescendo
          if (isBaby) {
            p.px(5, baseY - 10, pal.accent);
            p.px(8, baseY - 11, pal.accent);
          } else if (isYoung) {
            p.rect(3, baseY - 11, 3, 1, pal.accent);
            p.rect(6, baseY - 14, 2, 3, pal.accent);
          } else {
            p.rect(2, baseY - 13, 4, 2, pal.accent);
            p.rect(5, baseY - 18, 2, 5, pal.accent);
            p.px(4, baseY - 19, '#FFF7D6');
            p.rect(14, baseY - 9, 2, 1, '#F2B8A0'); // cicatriz Alfa
          }
        } else {
          p.rect(21 + size, baseY - 6 - size, 5 + size, 3, pal.dark);
          p.shadedOval(16, baseY - 7 - size * 1.2, 6.2 + size * 1.6, 4.6 + size * 1.2, pal);
          p.rect(10 - size * 0.5, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(18 + size * 0.5, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.oval(13, baseY - 12 - size * 2, 4.2 + size * 1.5, 3.8 + size * 1.3, pal.dark);
          p.oval(13, baseY - 12.5 - size * 2, 3.4 + size * 1.2, 2.8 + size, pal.main);
          if (size >= 1) {
            p.rect(8 - size, baseY - 16 - size * 2, 2, 3, pal.accent);
            p.rect(16 + size * 0.5, baseY - 16 - size * 2, 2, 3, pal.accent);
          }
        }
        break;
      }

      case 'velociraptor': {
        if (!isBack) {
          // Cauda longa com penacho
          p.rect(19, baseY - 9 - size * 1.6, 7 + size * 2, 3, pal.dark);
          p.rect(19, baseY - 9 - size * 1.6, 6 + size * 2, 1, pal.main);
          if (isAdult) p.rect(25, baseY - 13, 4, 3, pal.accent);
          // Corpo ágil 3 tons + listras
          p.shadedOval(15, baseY - 8 - size * 1.3, 4.8 + size * 1.3, 3.5 + size * 0.9, pal);
          p.oval(14, baseY - 6.5 - size * 0.9, 3.0 + size * 0.8, 1.8 + size * 0.5, pal.belly);
          if (size >= 1) {
            p.rect(13, baseY - 11 - size * 1.3, 1, 3, pal.dark);
            p.rect(16, baseY - 11 - size * 1.3, 1, 3, pal.dark);
            if (isAdult) p.rect(19, baseY - 12, 1, 3, pal.dark);
          }
          // Pernas e garra em foice
          p.rect(12, baseY - 4 - size * 0.6, 3, 4 + size * 0.6, pal.dark);
          p.rect(16, baseY - 4 - size * 0.6, 3, 4 + size * 0.6, pal.dark);
          p.rect(10, baseY - 2, 2, 2, pal.accent); // garra em foice
          // Pescoço e cabeça
          p.rect(10, baseY - 13 - size * 2, 3 + (isAdult ? 1 : 0), 6 + size, pal.main);
          p.shadedOval(8, baseY - 14 - size * 2.4, 3.8 + size * 0.9, 2.5 + size * 0.6, pal);
          if (size >= 1) {
            p.rect(9, baseY - 17 - size * 2.6, 4 + size * 1.5, 2, pal.accent);
            if (isAdult) p.rect(10, baseY - 20 - size, 4, 2, '#FFE066');
          }
          p.eye(6, baseY - 14.5 - size * 2.4, pal, isBaby);
          if (size >= 1) {
            p.px(5, baseY - 12 - size * 2, '#FFFFFF');
            p.px(7, baseY - 12 - size * 2, '#FFFFFF');
          }
        } else {
          p.rect(20, baseY - 10 - size * 1.4, 7 + size, 3, pal.dark);
          p.shadedOval(15, baseY - 8 - size * 1.3, 5 + size * 1.3, 3.8 + size, pal);
          p.rect(12, baseY - 4, 3, 4, pal.dark);
          p.rect(17, baseY - 4, 3, 4, pal.dark);
          p.shadedOval(14, baseY - 14 - size * 2.2, 3.6 + size * 0.8, 2.8 + size * 0.7, pal);
          if (size >= 1) p.rect(13, baseY - 18 - size * 2.3, 5, 3, pal.accent);
        }
        break;
      }

      case 'plesiossauro': {
        if (!isBack) {
          p.shadedOval(17, baseY - 5.5 - size * 0.8, 6 + size * 1.5, 3.8 + size * 0.9, pal);
          p.oval(17, baseY - 4 - size * 0.4, 4.4 + size * 1.2, 1.8 + size * 0.5, pal.belly);
          // 4 nadadeiras
          p.rect(10 - size, baseY - 3, 5 + size * 1.5, 3, pal.dark);
          p.rect(20, baseY - 3, 5 + size * 1.5, 3, pal.dark);
          // Pescoço longo
          const neckH = 7 + size * 3.2;
          p.rect(10, baseY - 7 - neckH, 3 + (isAdult ? 1 : 0), neckH, pal.main);
          p.rect(11, baseY - 7 - neckH, 1, neckH - 1, pal.light);
          p.shadedOval(9, baseY - 8 - neckH, 3.4 + size * 0.8, 2.3 + size * 0.5, pal);
          p.eye(7, baseY - 8.5 - neckH, pal, isBaby);
          if (isAdult) {
            p.rect(10, baseY - 11 - neckH, 4, 2, pal.accent);
            p.px(16, baseY - 8, pal.accent);
            p.px(20, baseY - 8, pal.accent);
          }
        } else {
          p.shadedOval(16, baseY - 5.5 - size * 0.8, 6.2 + size * 1.5, 4 + size * 0.9, pal);
          p.rect(8, baseY - 3, 5 + size, 3, pal.dark);
          p.rect(20, baseY - 3, 5 + size, 3, pal.dark);
          const neckH = 7 + size * 3.2;
          p.rect(14, baseY - 7 - neckH, 4, neckH, pal.main);
          p.shadedOval(16, baseY - 8 - neckH, 3.2 + size * 0.7, 2.5 + size * 0.5, pal);
          if (isAdult) p.rect(15, baseY - 11 - neckH, 3, 2, pal.accent);
        }
        break;
      }

      case 'estegossauro': {
        if (!isBack) {
          p.rect(20, baseY - 7 - size, 7 + size, 3, pal.dark);
          if (isAdult) {
            p.rect(25, baseY - 11, 2, 3, pal.accent);
            p.rect(28, baseY - 10, 2, 3, pal.accent);
            p.rect(26, baseY - 5, 2, 2, pal.accent);
          }
          p.shadedOval(16, baseY - 7 - size * 1.2, 6.2 + size * 1.6, 4.6 + size * 1.2, pal);
          p.oval(16, baseY - 4.5, 4.4 + size * 1.2, 2.0 + size * 0.4, pal.belly);
          p.rect(10, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(18, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.shadedOval(6, baseY - 7 - size * 0.8, 3.0 + size * 0.6, 2.3 + size * 0.4, pal);
          p.eye(5, baseY - 7.5 - size * 0.8, pal, isBaby);
          // Placas dorsais em losango
          const xs = isAdult ? [9, 13, 17, 21] : [11, 15, 19];
          const ph = isAdult ? 6 : 3;
          xs.forEach((pxPos, idx) => {
            const h = idx === 1 || idx === 2 ? ph + 1 : ph;
            p.rect(pxPos, baseY - 11 - size * 2 - h + 2, 3, h, pal.accent);
            p.px(pxPos + 1, baseY - 12 - size * 2 - h + 2, '#FFF3CC');
          });
        } else {
          p.shadedOval(16, baseY - 7 - size * 1.2, 6.5 + size * 1.6, 4.8 + size * 1.2, pal);
          p.rect(10, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(18, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          const ph = isAdult ? 7 : 3;
          for (let i = 0; i < (isAdult ? 4 : 3); i++) {
            p.rect(10 + i * 4, baseY - 12 - size - ph + 2, 3, ph, pal.accent);
          }
        }
        break;
      }

      case 'anquilossauro': {
        if (!isBack) {
          p.rect(20, baseY - 5 - size * 0.6, 6 + size, 2, pal.dark);
          p.oval(26 + (isAdult ? 1 : 0), baseY - 5 - size * 0.6, isAdult ? 3.2 : 2.0, isAdult ? 2.6 : 1.6, pal.accent);
          p.oval(14, baseY - 5.5 - size, 7 + size * 1.6, 4.2 + size * 1.1, pal.dark);
          p.shadedOval(14, baseY - 6 - size, 6 + size * 1.4, 3.2 + size * 0.9, pal);
          for (let sx = 9; sx <= 20; sx += 3) {
            p.rect(sx, baseY - 10 - size * 2, 2, isAdult ? 3 : 2, pal.accent);
            if (isAdult) p.px(sx, baseY - 7 - size, pal.light);
          }
          p.rect(9, baseY - 3, 3 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(17, baseY - 3, 3 + (isAdult ? 1 : 0), 3, pal.dark);
          p.shadedOval(6, baseY - 5.5 - size * 0.6, 3.2 + size * 0.7, 2.5 + size * 0.5, pal);
          p.eye(5, baseY - 6 - size * 0.6, pal, isBaby);
        } else {
          p.oval(16, baseY - 5.5 - size, 7.2 + size * 1.6, 4.4 + size * 1.1, pal.dark);
          p.shadedOval(16, baseY - 6 - size, 6 + size * 1.4, 3.4 + size * 0.9, pal);
          for (let sx = 9; sx <= 21; sx += 4) {
            p.rect(sx, baseY - 10 - size * 2, 2, isAdult ? 3 : 2, pal.accent);
          }
          p.oval(25, baseY - 4, isAdult ? 3.2 : 2.0, isAdult ? 2.5 : 1.5, pal.accent);
        }
        break;
      }

      case 'pteranodon':
      case 'quetzalcoatlus': {
        const isQuetz = sp.speciesKey === 'quetzalcoatlus';
        const flyY = isAdult ? 14 : 17;
        const span = isAdult ? 13 : 8;
        if (!isBack) {
          // Asas em 3 tons
          p.rect(16 - span, flyY - 1, span * 2, 4 + (isAdult ? 1 : 0), pal.main);
          p.rect(16 - span, flyY - 3, span * 2, 2, pal.dark);
          p.rect(16 - span + 2, flyY, span * 2 - 4, 1, pal.light);
          if (isAdult) {
            p.rect(16 - span, flyY + 3, 5, 3, pal.light);
            p.rect(16 + span - 5, flyY + 3, 5, 3, pal.light);
          }
          // Corpo
          p.shadedOval(16, flyY + 3, 3.2 + size * 0.8, 4.2 + size * 0.8, pal);
          // Bico longo + crista real
          p.rect(9 - size * 1.5, flyY - 5 - size, 6 + size * 1.5, 3, pal.accent);
          p.rect(15, flyY - 6 - size, 6 + size * 2, isQuetz ? 4 : 3, pal.dark);
          if (isQuetz) {
            p.rect(14, flyY - 9 - size, 5 + size, 3, '#FFE066'); // coroa ancestral Quetzalcoatlus
          }
          p.eye(13, flyY - 5 - size, pal, isBaby);
        } else {
          p.rect(16 - span, flyY - 1, span * 2, 4 + (isAdult ? 1 : 0), pal.dark);
          p.rect(16 - span + 1, flyY, span * 2 - 2, 3, pal.main);
          p.shadedOval(16, flyY + 3, 3.4 + size * 0.8, 4.4 + size * 0.8, pal);
          p.rect(13, flyY - 7 - size, 7 + size, 3, pal.accent);
        }
        break;
      }

      case 'braquiossauro': {
        if (!isBack) {
          p.rect(20, baseY - 5, 7, 3, pal.dark);
          p.shadedOval(17, baseY - 6.5 - size, 5.8 + size * 1.5, 4.0 + size * 1.1, pal);
          p.oval(17, baseY - 4.5, 4 + size, 1.8 + size * 0.4, pal.belly);
          p.rect(12, baseY - 5 - size * 0.5, 3 + (isAdult ? 1 : 0), 5 + size * 0.5, pal.dark);
          p.rect(19, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          const neckH = isAdult ? 15 : 8;
          p.rect(10, baseY - 8 - neckH, 3 + (isAdult ? 1 : 0), neckH, pal.main);
          p.rect(11, baseY - 8 - neckH, 1, neckH, pal.light);
          p.shadedOval(9, baseY - 9 - neckH, 3.3 + size * 0.7, 2.5 + size * 0.5, pal);
          p.eye(7, baseY - 9.5 - neckH, pal, isBaby);
          if (isAdult) {
            p.rect(8, baseY - 13 - neckH, 4, 3, pal.accent);
            p.px(16, baseY - 9, pal.accent);
            p.px(19, baseY - 8, pal.accent);
          }
        } else {
          p.shadedOval(16, baseY - 6.5 - size, 6 + size * 1.5, 4.2 + size * 1.1, pal);
          p.rect(12, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(19, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          const neckH = isAdult ? 15 : 8;
          p.rect(14, baseY - 8 - neckH, 4, neckH, pal.main);
          p.shadedOval(16, baseY - 9 - neckH, 3.2 + size * 0.6, 2.5 + size * 0.5, pal);
          if (isAdult) p.rect(14, baseY - 13 - neckH, 4, 3, pal.accent);
        }
        break;
      }

      case 'espinossauro': {
        if (!isBack) {
          p.rect(20, baseY - 7 - size, 7 + size * 1.8, 3 + (isAlfa ? 1 : 0), pal.dark);
          const sailH = 4 + size * 3.4;
          p.oval(16, baseY - 11 - size - sailH * 0.4, 4.6 + size * 1.5, sailH * 0.75, pal.accent);
          p.oval(16, baseY - 10 - size - sailH * 0.25, 3.4 + size * 1.2, sailH * 0.5, pal.light);
          p.shadedOval(16, baseY - 7 - size * 1.2, 5.6 + size * 1.5, 3.8 + size, pal);
          p.oval(15, baseY - 5 - size * 0.8, 3.8 + size, 1.8 + size * 0.5, pal.belly);
          p.rect(12, baseY - 4, 3 + (isAlfa ? 1 : 0), 4, pal.dark);
          p.rect(17, baseY - 4, 3 + (isAlfa ? 1 : 0), 4, pal.dark);
          p.rect(4, baseY - 12 - size * 1.8, 7 + size * 1.4, 3 + (isAlfa ? 1 : 0), pal.light);
          p.shadedOval(10, baseY - 12 - size * 1.8, 3.0 + size * 0.6, 2.6 + size * 0.5, pal);
          p.eye(8, baseY - 13 - size * 1.8, pal, isBaby);
          if (size >= 1) {
            p.px(5, baseY - 9 - size * 1.8, '#FFFFFF');
            p.px(7, baseY - 9 - size * 1.8, '#FFFFFF');
          }
        } else {
          const sailH = 4 + size * 3.4;
          p.oval(16, baseY - 11 - size - sailH * 0.4, 4.8 + size * 1.5, sailH * 0.8, pal.accent);
          p.shadedOval(16, baseY - 7 - size * 1.2, 5.8 + size * 1.5, 4 + size, pal);
          p.rect(12, baseY - 4, 3 + (isAlfa ? 1 : 0), 4, pal.dark);
          p.rect(18, baseY - 4, 3 + (isAlfa ? 1 : 0), 4, pal.dark);
        }
        break;
      }

      case 'trex': {
        if (!isBack) {
          p.rect(20, baseY - 8 - size * 1.4, 7 + size * 1.8, 3 + (isAlfa ? 1 : 0), pal.dark);
          p.shadedOval(16, baseY - 8 - size * 1.4, 5.5 + size * 1.6, 4.4 + size * 1.2, pal);
          p.oval(13, baseY - 6.5 - size, 3.4 + size, 2.5 + size * 0.6, pal.belly);
          p.rect(12, baseY - 5, 4, 5, pal.dark);
          p.rect(17, baseY - 5, 4, 5, pal.dark);
          p.rect(9, baseY - 8 - size * 1.2, 3, 2, pal.light); // bracinhos clássicos
          // Cabeça imponente
          p.rect(5 - size * 0.6, baseY - 16 - size * 2.6, 7 + size * 2, 5 + size * 1.5, pal.main);
          p.rect(5 - size * 0.6, baseY - 16 - size * 2.6, 7 + size * 2, 2, pal.light);
          p.eye(7, baseY - 14.5 - size * 2.6, pal, isBaby);
          if (size >= 1) {
            p.px(5, baseY - 11 - size * 1.4, '#FFFFFF');
            p.px(7, baseY - 11 - size * 1.4, '#FFFFFF');
            p.px(9, baseY - 11 - size * 1.4, '#FFFFFF');
            p.rect(15, baseY - 12 - size * 1.4, 2, 4, pal.dark);
            p.rect(18, baseY - 12 - size * 1.4, 2, 4, pal.dark);
          }
          if (isAlfa) {
            p.rect(8, baseY - 19 - size * 2.4, 4, 3, pal.accent); // crista Alfa
            p.rect(9, baseY - 13 - size * 2.2, 2, 1, '#F7C2B0'); // cicatriz
          }
        } else {
          p.rect(20, baseY - 8 - size * 1.2, 7 + size, 3 + (isAlfa ? 1 : 0), pal.dark);
          p.shadedOval(16, baseY - 8 - size * 1.4, 5.8 + size * 1.6, 4.6 + size * 1.2, pal);
          p.rect(12, baseY - 5, 4, 5, pal.dark);
          p.rect(17, baseY - 5, 4, 5, pal.dark);
          p.rect(11, baseY - 16 - size * 2.6, 8 + size, 5 + size * 1.5, pal.main);
          p.rect(11, baseY - 16 - size * 2.6, 8 + size, 2, pal.light);
          if (isAlfa) p.rect(13, baseY - 19 - size * 2.4, 5, 3, pal.accent);
        }
        break;
      }

      case 'compsognato': {
        if (!isBack) {
          p.rect(19, baseY - 7 - size, 8 + size, 2, pal.dark);
          p.shadedOval(15, baseY - 7 - size, 4.0 + size * 1.2, 3.0 + size * 0.8, pal);
          p.rect(13, baseY - 4, 2 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(16, baseY - 4, 2 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(11, baseY - 11 - size * 1.6, 3, 5 + size, pal.main);
          p.shadedOval(9, baseY - 12 - size * 2, 3.0 + size * 0.7, 2.3 + size * 0.5, pal);
          p.eye(8, baseY - 12.5 - size * 2, pal, isBaby);
          if (isAdult) p.rect(9, baseY - 16 - size * 1.8, 5, 3, pal.accent);
        } else {
          p.rect(19, baseY - 7 - size, 8, 2, pal.dark);
          p.shadedOval(15, baseY - 7 - size, 4.2 + size * 1.2, 3.2 + size * 0.8, pal);
          p.shadedOval(15, baseY - 12 - size * 1.8, 3 + size * 0.7, 2.5 + size * 0.5, pal);
          if (isAdult) p.rect(13, baseY - 16 - size * 1.8, 4, 3, pal.accent);
        }
        break;
      }

      case 'paquicefalossauro': {
        if (!isBack) {
          p.rect(19, baseY - 8 - size, 8, 3, pal.dark);
          p.shadedOval(16, baseY - 8 - size * 1.2, 5.0 + size * 1.3, 3.8 + size, pal);
          p.rect(12, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(17, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.shadedOval(8, baseY - 12 - size * 1.8, 3.8 + size, 3.2 + size * 0.8, pal);
          p.oval(8, baseY - 14 - size * 2.2, 3.4 + size, 1.9 + size * 0.6, pal.accent);
          p.eye(6, baseY - 11 - size * 1.8, pal, isBaby);
          if (isAdult) {
            p.rect(11, baseY - 15 - size * 1.8, 2, 2, '#FFF2CC');
            p.rect(12, baseY - 13 - size * 1.8, 2, 2, '#FFF2CC');
          }
        } else {
          p.shadedOval(16, baseY - 8 - size * 1.2, 5.2 + size * 1.3, 4 + size, pal);
          p.oval(16, baseY - 13 - size * 2, 4.0 + size, 2.8 + size * 0.7, pal.accent);
          p.rect(12, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
          p.rect(17, baseY - 4, 3 + (isAdult ? 1 : 0), 4, pal.dark);
        }
        break;
      }

      case 'ictiossauro': {
        const swimY = 18;
        if (!isBack) {
          p.rect(22 + size, swimY - 4 - size, 3, 8 + size * 2.5, pal.dark);
          p.rect(15, swimY - 5 - size * 2, 3 + (isAdult ? 1 : 0), 4 + size * 1.8, pal.dark);
          p.shadedOval(15, swimY, 6.8 + size * 1.6, 3.2 + size * 0.8, pal);
          p.oval(15, swimY + 1.5, 5 + size, 1.4 + size * 0.3, pal.belly);
          p.rect(4 - (isAdult ? 1 : 0), swimY, 5 + size * 1.4, 2, pal.light);
          p.eye(9, swimY - 1, pal, isBaby);
          if (isAdult) p.rect(16, swimY - 7, 2, 2, pal.accent);
        } else {
          p.shadedOval(16, swimY, 7 + size * 1.6, 3.4 + size * 0.8, pal);
          p.rect(15, swimY - 5 - size * 2, 4, 4 + size * 1.8, pal.dark);
          p.rect(23, swimY - 4 - size, 3, 8 + size * 2.5, pal.dark);
        }
        break;
      }
    }

    addPixelOutline(ctx, 32, 32, '#121618');
    spriteCache.set(key, canvas);
    return canvas;
  }

  function getDinoIconUrl(speciesId, variant = null) {
    const key = `${speciesId}_${variant || 'normal'}`;
    if (iconDataUrlCache.has(key)) return iconDataUrlCache.get(key);
    const url = getDinoSprite(speciesId, 'front', variant).toDataURL();
    iconDataUrlCache.set(key, url);
    return url;
  }

  /* Tileset enriquecido 24×24 estilo GBA */
  const tileCache = new Map();

  function getTileCanvas(tileId, animFrame = 0) {
    const key = `${tileId}_${animFrame}`;
    if (tileCache.has(key)) return tileCache.get(key);

    const c = makeOffscreen(TILE_SIZE, TILE_SIZE);
    const ctx = c.getContext('2d');
    const fill = (color) => { ctx.fillStyle = color; ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE); };

    switch (tileId) {
      case 0: // Grama jurássica detalhada
        fill('#4D9149');
        ctx.fillStyle = '#5EA657';
        ctx.fillRect(3, 4, 3, 2);
        ctx.fillRect(15, 13, 3, 2);
        ctx.fillRect(9, 19, 2, 2);
        ctx.fillStyle = '#3C7A3A';
        ctx.fillRect(8, 7, 2, 2);
        ctx.fillRect(18, 4, 2, 3);
        ctx.fillRect(4, 17, 3, 2);
        break;

      case 1: // Mato alto verde (Vale da Samambaia — Filhotes)
        fill('#367536');
        for (let x = 2; x < 22; x += 4) {
          ctx.fillStyle = '#205224';
          ctx.fillRect(x, 6, 3, 16);
          ctx.fillStyle = '#5BB352';
          ctx.fillRect(x + 1, 3 + (animFrame % 2), 2, 13);
          ctx.fillStyle = '#8BE070';
          ctx.fillRect(x + 1, 3 + (animFrame % 2), 1, 4);
        }
        break;

      case 2: // Trilha de terra com seixos
        fill('#C4A56D');
        ctx.fillStyle = '#B09058';
        ctx.fillRect(3, 3, 5, 3);
        ctx.fillRect(14, 15, 6, 3);
        ctx.fillStyle = '#D9BE86';
        ctx.fillRect(11, 7, 3, 3);
        ctx.fillRect(5, 18, 3, 2);
        break;

      case 3: // Árvore jurássica 3 tons (colisão)
        fill('#3E7A3C');
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(3, 19, 18, 4);
        ctx.fillStyle = '#5E3D22';
        ctx.fillRect(9, 14, 6, 9);
        ctx.fillStyle = '#7A5230';
        ctx.fillRect(10, 14, 2, 8);
        ctx.fillStyle = '#1B4725';
        ctx.fillRect(2, 3, 20, 13);
        ctx.fillStyle = '#2E6E3B';
        ctx.fillRect(3, 1, 18, 12);
        ctx.fillStyle = '#53A357';
        ctx.fillRect(5, 3, 11, 6);
        ctx.fillStyle = '#7ACC72';
        ctx.fillRect(7, 4, 5, 3);
        break;

      case 4: // Água animada 3 tons (colisão)
        fill('#226E96');
        ctx.fillStyle = '#3891BD';
        const wx = animFrame % 2 === 0 ? 2 : 7;
        ctx.fillRect(wx, 5, 8, 3);
        ctx.fillRect((wx + 9) % 16, 16, 8, 3);
        ctx.fillStyle = '#8ED8F2';
        ctx.fillRect(wx + 2, 6, 4, 1);
        ctx.fillRect(((wx + 9) % 16) + 2, 17, 3, 1);
        break;

      case 5: // Rocha / paredão 3 tons (colisão)
        fill('#544D47');
        ctx.fillStyle = '#7A7068';
        ctx.fillRect(2, 2, 20, 19);
        ctx.fillStyle = '#A3978C';
        ctx.fillRect(3, 2, 14, 6);
        ctx.fillStyle = '#38322E';
        ctx.fillRect(2, 18, 20, 4);
        ctx.fillRect(18, 5, 4, 15);
        break;

      case 6: // Ponte de madeira
        fill('#226E96');
        ctx.fillStyle = '#8C5B32';
        ctx.fillRect(0, 2, 24, 20);
        ctx.fillStyle = '#B57D48';
        for (let x = 1; x < 24; x += 5) {
          ctx.fillRect(x, 4, 4, 16);
        }
        ctx.fillStyle = '#523218';
        ctx.fillRect(0, 2, 24, 3);
        ctx.fillRect(0, 19, 24, 3);
        break;

      case 7: // Tenda Centro de Cura (colisão)
        fill('#4D9149');
        ctx.fillStyle = '#EFE4CA';
        ctx.fillRect(2, 7, 20, 15);
        ctx.fillStyle = '#2F6E49';
        ctx.fillRect(1, 1, 22, 8);
        ctx.fillStyle = '#479466';
        ctx.fillRect(3, 2, 18, 3);
        ctx.fillStyle = '#D94E34';
        ctx.fillRect(10, 3, 4, 6);
        ctx.fillRect(9, 4, 6, 4);
        ctx.fillStyle = '#232B2E';
        ctx.fillRect(9, 13, 6, 9);
        break;

      case 8: // Terminal de Cercado (colisão)
        fill('#C4A56D');
        ctx.fillStyle = '#36434B';
        ctx.fillRect(3, 2, 18, 20);
        ctx.fillStyle = animFrame % 2 === 0 ? '#5BD2F0' : '#3CA8C9';
        ctx.fillRect(6, 5, 12, 9);
        ctx.fillStyle = '#E6A832';
        ctx.fillRect(6, 16, 4, 3);
        ctx.fillRect(14, 16, 4, 3);
        break;

      case 9: // Posto de Suprimentos (colisão)
        fill('#4D9149');
        ctx.fillStyle = '#E6A832';
        ctx.fillRect(1, 2, 22, 7);
        ctx.fillStyle = '#B56E18';
        ctx.fillRect(4, 2, 3, 7);
        ctx.fillRect(12, 2, 3, 7);
        ctx.fillRect(19, 2, 3, 7);
        ctx.fillStyle = '#8C5B32';
        ctx.fillRect(3, 9, 18, 13);
        ctx.fillStyle = '#F2E8CF';
        ctx.fillRect(6, 12, 12, 6);
        break;

      case 10: // Placa de madeira (colisão interativa)
        fill('#4D9149');
        ctx.fillStyle = '#5E3D22';
        ctx.fillRect(10, 14, 4, 8);
        ctx.fillStyle = '#AD7B48';
        ctx.fillRect(3, 3, 18, 12);
        ctx.fillStyle = '#F2E8CF';
        ctx.fillRect(6, 6, 12, 2);
        ctx.fillRect(6, 10, 9, 2);
        break;

      case 11: // Solo do Planalto das Cristas
        fill('#9E8A6A');
        ctx.fillStyle = '#877456';
        ctx.fillRect(3, 4, 4, 3);
        ctx.fillRect(15, 16, 5, 3);
        ctx.fillStyle = '#B8A482';
        ctx.fillRect(14, 6, 3, 3);
        break;

      case 12: // Mato médio dourado (Planalto — Jovens Nv. 8-13)
        fill('#8A7546');
        for (let x = 2; x < 22; x += 4) {
          ctx.fillStyle = '#634E24';
          ctx.fillRect(x, 6, 3, 16);
          ctx.fillStyle = '#DEB64E';
          ctx.fillRect(x + 1, 3 + (animFrame % 2), 2, 13);
          ctx.fillStyle = '#F7DA7E';
          ctx.fillRect(x + 1, 3 + (animFrame % 2), 1, 4);
        }
        break;

      case 13: // Solo de basalto (Desfiladeiro Vulcânico)
        fill('#3B393E');
        ctx.fillStyle = '#29272C';
        ctx.fillRect(3, 4, 6, 3);
        ctx.fillRect(14, 15, 6, 4);
        ctx.fillStyle = '#545059';
        ctx.fillRect(12, 5, 3, 3);
        break;

      case 14: // Lava animada borbulhante (colisão)
        fill('#C4381A');
        ctx.fillStyle = '#F27C24';
        const lx = animFrame % 2 === 0 ? 2 : 6;
        ctx.fillRect(lx, 4, 9, 4);
        ctx.fillRect((lx + 8) % 15, 15, 9, 4);
        ctx.fillStyle = '#FFE46B';
        ctx.fillRect(lx + 3, 5, 3, 2);
        ctx.fillRect(((lx + 8) % 15) + 3, 16, 3, 2);
        break;

      case 15: // Mato vulcânico / cinzas (Desfiladeiro — Adultos/Alfas)
        fill('#4A312D');
        for (let x = 2; x < 22; x += 4) {
          ctx.fillStyle = '#2B1815';
          ctx.fillRect(x, 6, 3, 16);
          ctx.fillStyle = '#DB5B35';
          ctx.fillRect(x + 1, 3 + (animFrame % 2), 2, 12);
          ctx.fillStyle = '#F6C04A';
          ctx.fillRect(x + 1, 4 + (animFrame % 2), 1, 3);
        }
        break;

      case 16: // Portal de passagem entre áreas
        fill('#C4A56D');
        ctx.fillStyle = animFrame % 2 === 0 ? '#F6CE62' : '#E6A832';
        ctx.fillRect(6, 6, 12, 12);
        ctx.fillStyle = '#FFF7D6';
        ctx.fillRect(9, 9, 6, 6);
        break;

      case 17: // Fogueira do acampamento (animada, colisão)
        fill('#C4A56D');
        ctx.fillStyle = '#5E3D22';
        ctx.fillRect(4, 16, 16, 4);
        ctx.fillStyle = '#D94E34';
        ctx.fillRect(7, 7 + (animFrame % 2), 10, 11);
        ctx.fillStyle = '#F6CE62';
        ctx.fillRect(9, 10 - (animFrame % 2), 6, 6);
        break;

      case 18: // Laboratório da Dra. Helena (colisão)
        fill('#4D9149');
        ctx.fillStyle = '#E8E3D5';
        ctx.fillRect(2, 7, 20, 15);
        ctx.fillStyle = '#2C7DA0';
        ctx.fillRect(1, 1, 22, 8);
        ctx.fillStyle = '#5CB2D6';
        ctx.fillRect(3, 2, 18, 3);
        ctx.fillStyle = '#F6CE62';
        ctx.fillRect(9, 3, 6, 4); // símbolo âmbar
        ctx.fillStyle = '#232B2E';
        ctx.fillRect(9, 13, 6, 9);
        break;
    }

    tileCache.set(key, c);
    return c;
  }

  function drawFossilPickup(ctx, tileX, tileY, animTickNow) {
    const px = tileX * TILE_SIZE;
    const py = tileY * TILE_SIZE + Math.round(Math.sin(animTickNow * 4) * 1.5);
    // Brilho dourado no chão
    ctx.fillStyle = 'rgba(246, 206, 98, 0.35)';
    ctx.fillRect(px + 4, py + 15, 16, 6);
    // Cristal de Âmbar / Fóssil
    ctx.fillStyle = '#121618';
    ctx.fillRect(px + 7, py + 5, 10, 12);
    ctx.fillStyle = '#E6A832';
    ctx.fillRect(px + 8, py + 6, 8, 10);
    ctx.fillStyle = '#FFE47A';
    ctx.fillRect(px + 9, py + 7, 4, 4);
    ctx.fillStyle = '#9C5610';
    ctx.fillRect(px + 11, py + 10, 3, 4); // inclusão fóssil
  }

  // Personagem 24×24 estilo GBA
  function drawCharacter(ctx, x, y, style, dir = 'down', step = 0) {
    const px = Math.round(x);
    const py = Math.round(y);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(px + 4, py + 19, 16, 4);

    const colors = {
      player:   { hat: '#D94E34', shirt: '#2F6E49', pants: '#2C4257', skin: '#F2C69B' },
      helena:   { hat: '#8C4E27', shirt: '#F5F2EA', pants: '#3D5666', skin: '#F2C7A2' },
      nurse:    { hat: '#F2E8CF', shirt: '#3E9B6C', pants: '#2A5942', skin: '#F5CCA8' },
      merchant: { hat: '#E6A832', shirt: '#8C5B32', pants: '#3B2B1E', skin: '#E5B285' },
      scout:    { hat: '#2C7DA0', shirt: '#4C7A52', pants: '#3A3A3A', skin: '#DDA678' },
      rival:    { hat: '#5C1E1B', shirt: '#9E3124', pants: '#242228', skin: '#E6B892' },
      leader:   { hat: '#1A1E22', shirt: '#B8291C', pants: '#17191C', skin: '#E8B88C' }
    }[style] || { hat: '#D94E34', shirt: '#2F6E49', pants: '#2C4257', skin: '#F2C69B' };

    const leftLegY = step % 2 === 1 ? 16 : 18;
    const rightLegY = step % 2 === 1 ? 18 : 16;

    // Pernas
    ctx.fillStyle = '#121618';
    ctx.fillRect(px + 6, py + leftLegY, 5, 5);
    ctx.fillRect(px + 13, py + rightLegY, 5, 5);
    ctx.fillStyle = colors.pants;
    ctx.fillRect(px + 7, py + leftLegY, 3, 4);
    ctx.fillRect(px + 14, py + rightLegY, 3, 4);

    // Tronco / jaleco / jaqueta
    ctx.fillStyle = '#121618';
    ctx.fillRect(px + 5, py + 10, 14, 8);
    ctx.fillStyle = colors.shirt;
    ctx.fillRect(px + 6, py + 11, 12, 6);
    if (style === 'rival' || style === 'leader') {
      ctx.fillStyle = '#F6CE62';
      ctx.fillRect(px + 10, py + 12, 4, 2); // emblema Caçadores de Âmbar
    }

    // Cabeça e chapéu/cabelo
    ctx.fillStyle = '#121618';
    ctx.fillRect(px + 5, py + 2, 14, 9);
    ctx.fillStyle = colors.skin;
    ctx.fillRect(px + 6, py + 5, 12, 5);
    ctx.fillStyle = colors.hat;
    ctx.fillRect(px + 5, py + 2, 14, 4);
    if (style === 'leader') {
      ctx.fillStyle = '#F6CE62';
      ctx.fillRect(px + 9, py + 3, 6, 2);
    }

    // Olhos
    ctx.fillStyle = '#121618';
    if (dir === 'down') {
      ctx.fillRect(px + 8, py + 7, 2, 2);
      ctx.fillRect(px + 14, py + 7, 2, 2);
    } else if (dir === 'left') {
      ctx.fillRect(px + 7, py + 7, 2, 2);
    } else if (dir === 'right') {
      ctx.fillRect(px + 15, py + 7, 2, 2);
    }
  }

  /* ========================================================================
     4. ÁUDIO 8-BIT SINTETIZADO (WEB AUDIO API)
     ======================================================================== */

  const Sound = (() => {
    let ctx = null;
    let muted = false;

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

    return {
      isMuted: () => muted,
      setMuted: (val) => { muted = Boolean(val); },
      stepGrass: () => {
        tone(175, 0.04, 'triangle', 0.05, 0);
        tone(225, 0.03, 'triangle', 0.04, 0.03);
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
     5. MAPAS DAS 4 ÁREAS INTERCONECTADAS, HISTÓRIA EM 3 ATOS E FÓSSEIS
     ======================================================================== */

  const SOLID_TILES = new Set([3, 4, 5, 7, 8, 9, 10, 14, 17, 18]);
  const ENCOUNTER_TILES = new Set([1, 12, 15]);

  const CHAR_TO_TILE = {
    '.': 0,  'g': 1,  'p': 2,  'T': 3,  '~': 4,  '#': 5,
    '=': 6,  'H': 7,  'C': 8,  'S': 9,  '!': 10, ',': 11,
    'm': 12, '_': 13, 'L': 14, 'v': 15, 'P': 16, 'F': 17, 'B': 18
  };

  function parseMap(rows) {
    return rows.map((row) => Array.from(row, (ch) => CHAR_TO_TILE[ch] ?? 0));
  }

  // 6 Fragmentos de Âmbar escondidos pelos mapas
  const WORLD_FOSSILS = [
    { id: 'fos_camp_1',    mapId: 'camp',    x: 17, y: 12 },
    { id: 'fos_valley_1',  mapId: 'valley',  x: 2,  y: 2  },
    { id: 'fos_valley_2',  mapId: 'valley',  x: 17, y: 2  },
    { id: 'fos_plateau_1', mapId: 'plateau', x: 2,  y: 12 },
    { id: 'fos_plateau_2', mapId: 'plateau', x: 17, y: 12 },
    { id: 'fos_volcano_1', mapId: 'volcano', x: 4,  y: 4  }
  ];

  const STORY_OBJECTIVES = {
    1: {
      act: 'Ato 1',
      text: 'Investigue a agitação no Vale da Samambaia ao norte e fale com a equipe de campo.'
    },
    2: {
      act: 'Ato 2',
      text: 'Os Caçadores de Âmbar avançam à cratera! Atravesse o Planalto das Cristas rumo ao vulcão.'
    },
    3: {
      act: 'Ato 3',
      text: 'Derrote o Comandante Ignis no Desfiladeiro Vulcânico e acalme o T-Rex Alfa da cratera!'
    },
    4: {
      act: 'Modo Livre',
      text: 'História concluída! Complete 100% da DinoDex, reviva fósseis com a Dra. Helena e busque variantes ✦.'
    }
  };

  const MAPS = {
    camp: {
      id: 'camp',
      name: 'Acampamento Base',
      theme: 'valley',
      grid: parseMap([
        'TTTTTTTTTppTTTTTTTTT',
        'T...H....pp....S...T',
        'T..ppp...pp...ppp..T',
        'T..p.p...pp...p.p..T',
        'T..ppp.!.pp.C.ppp..T',
        'T....pppppppppp....T',
        'T....p........p....T',
        'T....p...FF...p....T',
        'T....p........p....T',
        'T....pppppppppp....T',
        'T..B.....pp........T',
        'T..~~~~..pp..~~~~..T',
        'T..~~~~..pp..~~~~..T',
        'T..................T',
        'TTTTTTTTTTTTTTTTTTTT'
      ]),
      warps: [
        { x: 9, y: 0, targetMap: 'valley', tx: 9, ty: 13 },
        { x: 10, y: 0, targetMap: 'valley', tx: 10, ty: 13 }
      ],
      npcs: [
        {
          id: 'nurse', name: 'Enfermeira Maya', style: 'nurse', x: 4, y: 2, dir: 'down',
          action: 'heal',
          lines: [
            'Bem-vindo ao Centro de Cura da Ilha Pangeia! Vou restaurar todo o vigor da sua equipe.',
            'Pronto! Seus dinossauros estão 100% recuperados e o progresso foi salvo automaticamente.'
          ]
        },
        {
          id: 'storage', name: 'Terminal de Cercado', style: 'scout', x: 12, y: 5, dir: 'down',
          action: 'storage',
          lines: [
            'Terminal do Cercado conectado! Organize sua equipe ativa de até 6 dinossauros.'
          ]
        },
        {
          id: 'merchant', name: 'Mercador Téo', style: 'merchant', x: 15, y: 2, dir: 'down',
          action: 'shop',
          lines: [
            'Olá, explorador! Abasteça sua mochila com Poções e esferas de Âmbar antes de subir para o norte.'
          ]
        },
        {
          id: 'helena', name: 'Dra. Helena (Laboratório)', style: 'helena', x: 9, y: 9, dir: 'up',
          action: 'helena',
          lines: []
        },
        {
          id: 'sign_camp', name: 'Placa do Acampamento', style: null, x: 7, y: 4, dir: 'down',
          lines: [
            'NORTE: Vale da Samambaia (Filhotes Nv. 2–7). Dica: Fósseis dourados no chão podem ser revividos no Laboratório da Dra. Helena!'
          ]
        }
      ],
      encounters: []
    },

    valley: {
      id: 'valley',
      name: 'Vale da Samambaia',
      theme: 'valley',
      grid: parseMap([
        'TTTTTTTTTTTTTTTTTTTT',
        'Tgggggg..pp..ggggggT',
        'Tgggggg..pp..ggggggT',
        'Tgggg....pp....ggggT',
        'T~~~~====pp====~~~~T',
        'T~~~~....pp....~~~~T',
        'T........ppppppppppP',
        'T.ggggg..pp..ggggppP',
        'T.ggggg..pp..gggg..T',
        'T.ggggg..pp..gggg..T',
        'T........pp........T',
        'T..gggg..pp..!.gg..T',
        'T..gggg..pp..gggg..T',
        'T........pp........T',
        'TTTTTTTTTppTTTTTTTTT'
      ]),
      warps: [
        { x: 9, y: 14, targetMap: 'camp', tx: 9, ty: 1 },
        { x: 10, y: 14, targetMap: 'camp', tx: 10, ty: 1 },
        { x: 19, y: 6, targetMap: 'plateau', tx: 1, ty: 7 },
        { x: 19, y: 7, targetMap: 'plateau', tx: 1, ty: 8 }
      ],
      npcs: [
        {
          id: 'bia', name: 'Pesquisadora Bia', style: 'scout', x: 8, y: 10, dir: 'right',
          storyAdvanceTo: 2,
          lines: [
            'Você veio do Acampamento da Dra. Helena? Ainda bem! Vimos batedores dos Caçadores de Âmbar atravessando para o leste.',
            'Eles disseram que o Comandante Ignis está minerando cristais de âmbar na cratera vulcânica — isso está enfurecendo os Alfas!',
            'Dica: no mato alto daqui há Filhotes fáceis de capturar (e raras variantes cromáticas ✦). Siga para leste até o Planalto das Cristas!'
          ]
        },
        {
          id: 'leo', name: 'Batedor Léo (Caçadores de Âmbar)', style: 'rival', x: 11, y: 3, dir: 'left',
          trainerId: 'leo',
          trainerName: 'Batedor Léo (Caçadores de Âmbar)',
          storyAdvanceTo: 2,
          rewardCredits: 95,
          rewardFragments: 1,
          team: [
            { speciesId: 24, level: 4 },
            { speciesId: 10, level: 5 }
          ],
          lines: [
            'Alto lá! Esta área agora pertence aos Caçadores de Âmbar! O Comandante Ignis não quer pesquisadores atrapalhando a extração na cratera!'
          ],
          afterLines: [
            'Tsc... você é forte. Mas o Capitão Caio no Planalto das Cristas e o Comandante Ignis não vão facilitar!'
          ]
        },
        {
          id: 'sign_valley', name: 'Placa do Vale', style: null, x: 13, y: 11, dir: 'down',
          lines: [
            'SUL: Acampamento Base · LESTE: Planalto das Cristas (Dinossauros Jovens Nv. 8–13).'
          ]
        }
      ],
      encounters: [
        { speciesId: 24, minLv: 2, maxLv: 5, weight: 22 },
        { speciesId: 10, minLv: 3, maxLv: 6, weight: 16 },
        { speciesId: 28, minLv: 3, maxLv: 6, weight: 15 },
        { speciesId: 14, minLv: 3, maxLv: 6, weight: 15 },
        { speciesId: 12, minLv: 4, maxLv: 7, weight: 10 },
        { speciesId: 26, minLv: 4, maxLv: 7, weight: 8 },
        { speciesId: 16, minLv: 4, maxLv: 7, weight: 7 },
        { speciesId: 18, minLv: 5, maxLv: 7, weight: 5 },
        { speciesId: 1,  minLv: 4, maxLv: 6, weight: 2 }
      ]
    },

    plateau: {
      id: 'plateau',
      name: 'Planalto das Cristas',
      theme: 'plateau',
      grid: parseMap([
        '#########pp#########',
        '#mmmmmm,,pp,,mmmmmm#',
        '#mmmmmm,,pp,,mmmmmm#',
        '#mmm###,,pp,,###mmm#',
        '#,,,,,,pppppp,,,,,,#',
        '#,,mmmm,,pp,,mmmm,,#',
        '#,,mmmm,,pp,,mmmm,,#',
        'Ppppppppppp,,mmmm,,#',
        'Ppppppppppp,,,,,,,,#',
        '#,,,,,,,,pp,,!,,,,,#',
        '#,,mmmm,,pp,,mmmm,,#',
        '#,,mmmm,,pp,,mmmm,,#',
        '#,,mmmm,,,,,,mmmm,,#',
        '#,,,,,,,,,,,,,,,,,,#',
        '####################'
      ]),
      warps: [
        { x: 0, y: 7, targetMap: 'valley', tx: 18, ty: 6 },
        { x: 0, y: 8, targetMap: 'valley', tx: 18, ty: 7 },
        { x: 9, y: 0, targetMap: 'volcano', tx: 9, ty: 13 },
        { x: 10, y: 0, targetMap: 'volcano', tx: 10, ty: 13 }
      ],
      npcs: [
        {
          id: 'clara', name: 'Bióloga Clara', style: 'nurse', x: 7, y: 6, dir: 'down',
          action: 'heal',
          lines: [
            'O tremor na cratera ao norte ficou ainda mais forte! Os Caçadores de Âmbar estão extraindo cristais gigantes lá em cima.',
            'Curei sua equipe aqui no acampamento avançado! Suba ao norte para o Desfiladeiro Vulcânico quando estiver pronto.'
          ]
        },
        {
          id: 'caio', name: 'Capitão Caio (Caçadores de Âmbar)', style: 'rival', x: 11, y: 4, dir: 'down',
          trainerId: 'caio',
          trainerName: 'Capitão Caio (Caçadores de Âmbar)',
          storyAdvanceTo: 3,
          rewardCredits: 170,
          rewardFragments: 1,
          team: [
            { speciesId: 5, level: 9 },
            { speciesId: 8, level: 11 }
          ],
          lines: [
            'Ninguém passa para o Desfiladeiro Vulcânico! O Comandante Ignis já despertou o T-Rex Alfa da cratera com os cristais de âmbar!'
          ],
          afterLines: [
            'Você derrotou meus dinos Jovens... mas o Comandante Ignis e o T-Rex Alfa lá em cima estão em outro nível!'
          ]
        },
        {
          id: 'sign_plateau', name: 'Placa do Planalto', style: null, x: 13, y: 9, dir: 'down',
          lines: [
            'NORTE: Desfiladeiro Vulcânico (Adultos e Alfas Nv. 14+ · Comandante Ignis) · OESTE: Vale da Samambaia.'
          ]
        }
      ],
      encounters: [
        { speciesId: 2,  minLv: 8, maxLv: 12, weight: 16 },
        { speciesId: 5,  minLv: 8, maxLv: 12, weight: 16 },
        { speciesId: 8,  minLv: 8, maxLv: 12, weight: 16 },
        { speciesId: 19, minLv: 9, maxLv: 13, weight: 12 },
        { speciesId: 22, minLv: 9, maxLv: 13, weight: 10 },
        { speciesId: 21, minLv: 8, maxLv: 10, weight: 8 },
        { speciesId: 12, minLv: 8, maxLv: 11, weight: 8 },
        { speciesId: 14, minLv: 8, maxLv: 11, weight: 7 },
        { speciesId: 26, minLv: 8, maxLv: 11, weight: 7 }
      ]
    },

    volcano: {
      id: 'volcano',
      name: 'Desfiladeiro Vulcânico',
      theme: 'volcano',
      grid: parseMap([
        '####################',
        '#LLL____pppp____LLL#',
        '#LL____pppppp____LL#',
        '#L__vv__pppp__vv__L#',
        '#L__vv___pp___vv__L#',
        '#___vvv__pp__vvv___#',
        '#LLLL____pp____LLLL#',
        '#___vvv__pp__vvv___#',
        '#__vvvv__pp__vvvv__#',
        '#__vvvv__pp__vvvv__#',
        '#________pp___!____#',
        '#__vvv___pp___vvv__#',
        '#__vvv___pp___vvv__#',
        '#________pp________#',
        '#########pp#########'
      ]),
      warps: [
        { x: 9, y: 14, targetMap: 'plateau', tx: 9, ty: 1 },
        { x: 10, y: 14, targetMap: 'plateau', tx: 10, ty: 1 }
      ],
      npcs: [
        {
          id: 'ignis', name: 'Comandante Ignis', style: 'leader', x: 9, y: 2, dir: 'down',
          trainerId: 'ignis',
          isBoss: true,
          trainerName: 'Comandante Ignis',
          rewardCredits: 500,
          rewardFragments: 2,
          team: [
            { speciesId: 15, level: 15 },
            { speciesId: 13, level: 16 },
            { speciesId: 23, level: 18 }
          ],
          lines: [
            'Então a Dra. Helena mandou você até a cratera? Os cristais de âmbar deste vulcão pertencem aos Caçadores de Âmbar!',
            'Se quiser acalmar o T-Rex Alfa e encerrar nossa extração, terá que vencer toda a minha equipe de Alfas!'
          ],
          afterLines: [
            'Você acalmou o T-Rex Alfa e provou seu valor como Mestre da Ilha Pangeia. Aceita uma revanche amistosa?'
          ]
        },
        {
          id: 'sign_volcano', name: 'Placa Vulcânica', style: null, x: 14, y: 10, dir: 'down',
          lines: [
            'CRATERA VULCÂNICA: Dinossauros Adultos e Alfas (Nv. 14–18). Ao norte aguarda o Comandante Ignis.'
          ]
        }
      ],
      encounters: [
        { speciesId: 15, minLv: 14, maxLv: 17, weight: 16 },
        { speciesId: 13, minLv: 14, maxLv: 17, weight: 16 },
        { speciesId: 27, minLv: 14, maxLv: 17, weight: 14 },
        { speciesId: 11, minLv: 14, maxLv: 17, weight: 12 },
        { speciesId: 25, minLv: 14, maxLv: 16, weight: 10 },
        { speciesId: 17, minLv: 15, maxLv: 18, weight: 10 },
        { speciesId: 6,  minLv: 15, maxLv: 17, weight: 8 },
        { speciesId: 20, minLv: 15, maxLv: 18, weight: 7 },
        { speciesId: 23, minLv: 16, maxLv: 18, weight: 7 }
      ]
    }
  };

  /* ========================================================================
     6. INSTÂNCIAS DE DINOSSAUROS, ESTADO GLOBAL E SAVE (dinodex_save_v1)
     ======================================================================== */

  function calcStats(speciesId, level) {
    const b = SPECIES_MAP[speciesId].base;
    return {
      maxHp: Math.floor(((b.hp * 2) * level) / 50) + level + 14,
      atk:   Math.floor(((b.atk * 2) * level) / 50) + 7,
      def:   Math.floor(((b.def * 2) * level) / 50) + 7,
      spd:   Math.floor(((b.spd * 2) * level) / 50) + 7
    };
  }

  function xpForNextLevel(level) {
    return Math.floor(20 + level * level * 4.5);
  }

  function buildMovesFor(speciesId, level) {
    const sp = SPECIES_MAP[speciesId];
    const learned = sp.learnset.filter((m) => m.lv <= level).map((m) => m.move);
    const unique = [...new Set(learned)].slice(-4);
    if (unique.length === 0) unique.push('investida');
    return unique.map((id) => ({ id, pp: MOVES[id].pp, maxPp: MOVES[id].pp }));
  }

  function createDinoInstance(speciesId, level, variant = null) {
    const stats = calcStats(speciesId, level);
    return {
      uid: `d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      speciesId,
      level,
      xp: 0,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      atk: stats.atk,
      def: stats.def,
      spd: stats.spd,
      variant: variant || null, // null | 'albino' | 'melanico'
      moves: buildMovesFor(speciesId, level)
    };
  }

  function recalcDino(dino, keepRatio = false) {
    const oldMax = dino.maxHp || 1;
    const stats = calcStats(dino.speciesId, dino.level);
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
  }

  function formatDinoDisplayName(dino) {
    const sp = SPECIES_MAP[dino.speciesId];
    return dino.variant ? `${sp.name} ✦` : sp.name;
  }

  function createFreshState() {
    return {
      version: 2,
      started: false,
      mapId: 'camp',
      player: { x: 9, y: 6, dir: 'down' },
      credits: 150,
      fragments: 0,
      collectedFossils: [],
      storyAct: 1, // 1, 2, 3, 4 (Modo Livre)
      storyCompleted: false,
      badgeIgnis: false,
      defeatedTrainers: [],
      steps: 0,
      party: [],
      storage: [],
      bag: {
        amber: 8,
        amberGold: 1,
        potion: 5,
        superPotion: 1
      },
      dexSeen: [],
      dexCaught: [],
      dexVariants: {}, // { [speciesId]: ['albino', 'melanico'] }
      savedAt: null
    };
  }

  let state = createFreshState();

  function markSeen(speciesId) {
    if (!state.dexSeen.includes(speciesId)) state.dexSeen.push(speciesId);
  }

  function markCaught(speciesId, variant = null) {
    markSeen(speciesId);
    if (!state.dexCaught.includes(speciesId)) state.dexCaught.push(speciesId);
    if (variant) {
      if (!state.dexVariants) state.dexVariants = {};
      if (!state.dexVariants[speciesId]) state.dexVariants[speciesId] = [];
      if (!state.dexVariants[speciesId].includes(variant)) {
        state.dexVariants[speciesId].push(variant);
      }
    }
  }

  function advanceStoryAct(targetAct) {
    if (targetAct > state.storyAct) {
      state.storyAct = targetAct;
      updateTopHud();
      saveGame(true);
    }
  }

  function saveGame(silent = false) {
    if (!state.started) return;
    state.savedAt = new Date().toISOString();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      if (!silent) showToast('Progresso salvo automaticamente');
    } catch {
      if (!silent) showToast('Não foi possível salvar no navegador');
    }
  }

  function migrateLoadedState(parsed) {
    const base = createFreshState();
    const merged = {
      ...base,
      ...parsed,
      bag: { ...base.bag, ...(parsed.bag || {}) },
      dexVariants: parsed.dexVariants || {},
      collectedFossils: Array.isArray(parsed.collectedFossils) ? parsed.collectedFossils : [],
      fragments: typeof parsed.fragments === 'number' ? parsed.fragments : 0,
      storyAct: typeof parsed.storyAct === 'number' ? parsed.storyAct : (parsed.badgeIgnis ? 4 : 1),
      storyCompleted: Boolean(parsed.storyCompleted || parsed.badgeIgnis),
      started: true
    };
    for (const d of [...merged.party, ...merged.storage]) {
      if (typeof d.variant === 'undefined') d.variant = null;
    }
    return merged;
  }

  function loadRawSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return validateSaveData(parsed) ? migrateLoadedState(parsed) : null;
    } catch {
      return null;
    }
  }

  function validateSaveData(data) {
    if (!data || typeof data !== 'object') return false;
    if (!MAPS[data.mapId]) return false;
    if (!Array.isArray(data.party) || data.party.length === 0) return false;
    if (!data.player || typeof data.player.x !== 'number' || typeof data.player.y !== 'number') return false;
    for (const d of data.party) {
      if (!SPECIES_MAP[d.speciesId] || typeof d.level !== 'number') return false;
    }
    return true;
  }

  /* ========================================================================
     7. MOTOR DE EXPLORAÇÃO, DIÁLOGOS, FÓSSEIS E BATALHA POR TURNOS
     ======================================================================== */

  let mode = 'TITLE'; // TITLE | STARTER | EXPLORE | DIALOGUE | TRANSITION | BATTLE | VICTORY
  let animTick = 0;
  let lastFrameTime = 0;
  let toastTimer = null;

  const moveState = {
    moving: false,
    fromX: 9, fromY: 6,
    toX: 9, toY: 6,
    progress: 0,
    stepCount: 0,
    heldDirs: []
  };

  const dialogueState = {
    speaker: '',
    lines: [],
    index: 0,
    onComplete: null
  };

  const transitionState = {
    timer: 0,
    duration: 0.65,
    pendingBattle: null
  };

  let battle = null;

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function updateTopHud() {
    document.getElementById('hud-area').textContent = MAPS[state.mapId]?.name || 'DinoDex';
    document.getElementById('hud-credits').textContent = `${state.credits} CR`;
    document.getElementById('hud-fragments').textContent = `◆ ${state.fragments} Frag.`;
    document.getElementById('hud-badge').classList.toggle('hidden', !state.badgeIgnis);

    const obj = state.started
      ? (STORY_OBJECTIVES[state.storyAct] || STORY_OBJECTIVES[1])
      : { act: 'Ato 1', text: 'Escolha seu primeiro filhote com a Dra. Helena na Ilha Pangeia.' };
    document.getElementById('objective-act').textContent = obj.act;
    document.getElementById('objective-text').textContent = obj.text;
  }

  function startDialogue(speaker, lines, onComplete = null) {
    mode = 'DIALOGUE';
    dialogueState.speaker = speaker;
    dialogueState.lines = lines;
    dialogueState.index = 0;
    dialogueState.onComplete = onComplete;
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
    Sound.heal();
    saveGame(true);
    showToast('Equipe curada e jogo salvo!');
  }

  function getActiveMapFossils() {
    return WORLD_FOSSILS.filter((f) => f.mapId === state.mapId && !state.collectedFossils.includes(f.id));
  }

  function collectFossil(fossil) {
    state.collectedFossils.push(fossil.id);
    state.fragments += 1;
    Sound.fossil();
    updateTopHud();
    saveGame(true);
    showToast(`◆ Fragmento de Âmbar encontrado! (${state.fragments}/${FOSSIL_COST})`);
  }

  function interactFacing() {
    const map = MAPS[state.mapId];
    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offsets[state.player.dir] || [0, 1];
    const tx = state.player.x + dx;
    const ty = state.player.y + dy;

    // Verifica fóssil à frente
    const fossil = getActiveMapFossils().find((f) => f.x === tx && f.y === ty);
    if (fossil) {
      collectFossil(fossil);
      return;
    }

    // Verifica Laboratório (tile 18) à frente
    if (map.grid[ty] && map.grid[ty][tx] === 18) {
      openLabModal();
      return;
    }

    const npc = map.npcs.find((n) => n.x === tx && n.y === ty);
    if (!npc) return;

    const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
    if (npc.style) npc.dir = opposite[state.player.dir];

    if (npc.storyAdvanceTo) advanceStoryAct(npc.storyAdvanceTo);

    if (npc.action === 'heal') {
      startDialogue(npc.name, npc.lines, () => healFullParty());
      return;
    }
    if (npc.action === 'storage') {
      startDialogue(npc.name, npc.lines, () => openPartyModal('storage'));
      return;
    }
    if (npc.action === 'shop') {
      if (state.bag.amber === 0 && state.bag.amberGold === 0 && state.credits < ITEMS.amber.price) {
        state.bag.amber += 3;
        saveGame(true);
        startDialogue(npc.name, [
          'Você ficou sem Âmbar e sem créditos! Pegue 3 Âmbares de emergência por conta do Acampamento.',
          'Volte sempre que quiser comprar suprimentos!'
        ], () => openShopModal());
      } else {
        startDialogue(npc.name, npc.lines, () => openShopModal());
      }
      return;
    }
    if (npc.action === 'helena') {
      const speciesCaught = new Set(state.dexCaught.map((id) => SPECIES_MAP[id].speciesKey)).size;
      const lines = [
        `Ótimo trabalho na Ilha Pangeia! Sua DinoDex já registra ${state.dexCaught.length}/${SPECIES_LIST.length} estágios (${speciesCaught}/${TOTAL_SPECIES_COUNT} espécies).`,
        state.fragments >= FOSSIL_COST
          ? `Você possui ${state.fragments} Fragmentos de Âmbar! Vamos abrir meu Laboratório para reviver um dinossauro pré-histórico raro!`
          : `Você tem ${state.fragments}/${FOSSIL_COST} Fragmentos de Âmbar. Procure cristais brilhantes pelo mapa ou derrote Caçadores de Âmbar para reviver fósseis aqui!`
      ];
      startDialogue(npc.name, lines, () => openLabModal());
      return;
    }
    if (npc.trainerId) {
      const alreadyWon = state.defeatedTrainers.includes(npc.trainerId);
      const intro = alreadyWon ? npc.afterLines : npc.lines;
      startDialogue(npc.name, intro, () => {
        if (!alreadyWon || npc.isBoss) {
          triggerBattle({
            kind: 'trainer',
            trainerId: npc.trainerId,
            trainerName: npc.trainerName,
            isBoss: Boolean(npc.isBoss),
            rewardCredits: npc.rewardCredits,
            rewardFragments: npc.rewardFragments || 0,
            storyAdvanceTo: npc.storyAdvanceTo || null,
            enemyTeam: npc.team.map((t) => createDinoInstance(t.speciesId, t.level))
          });
        }
      });
      return;
    }

    startDialogue(npc.name, npc.lines);
  }

  function tryStartMove(dir) {
    if (mode !== 'EXPLORE' || moveState.moving) return;
    state.player.dir = dir;
    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offsets[dir];
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    const map = MAPS[state.mapId];

    if (ny < 0 || ny >= map.grid.length || nx < 0 || nx >= map.grid[0].length) return;
    const tile = map.grid[ny][nx];
    if (SOLID_TILES.has(tile)) return;
    if (map.npcs.some((n) => n.x === nx && n.y === ny)) return;

    moveState.moving = true;
    moveState.fromX = state.player.x;
    moveState.fromY = state.player.y;
    moveState.toX = nx;
    moveState.toY = ny;
    moveState.progress = 0;
    moveState.stepCount += 1;
  }

  function finishStep() {
    state.player.x = moveState.toX;
    state.player.y = moveState.toY;
    moveState.moving = false;
    state.steps += 1;

    // Coleta fóssil ao pisar sobre ele
    const fossil = getActiveMapFossils().find((f) => f.x === state.player.x && f.y === state.player.y);
    if (fossil) {
      collectFossil(fossil);
    }

    const map = MAPS[state.mapId];

    // Transição entre áreas + avanço de Ato
    const warp = map.warps.find((w) => w.x === state.player.x && w.y === state.player.y);
    if (warp) {
      state.mapId = warp.targetMap;
      state.player.x = warp.tx;
      state.player.y = warp.ty;
      moveState.heldDirs = [];
      if (state.mapId === 'plateau' && state.storyAct < 2) advanceStoryAct(2);
      if (state.mapId === 'volcano' && state.storyAct < 3) advanceStoryAct(3);
      updateTopHud();
      Sound.ui();
      showToast(`Área: ${MAPS[state.mapId].name}`);
      saveGame(true);
      return;
    }

    // Encontro aleatório no mato alto
    const tile = map.grid[state.player.y][state.player.x];
    if (ENCOUNTER_TILES.has(tile) && map.encounters.length > 0) {
      Sound.stepGrass();
      if (Math.random() < 0.24) {
        const wild = rollWildEncounter(map.encounters);
        moveState.heldDirs = [];
        triggerBattle({
          kind: 'wild',
          enemyTeam: [wild]
        });
      }
    }
  }

  function rollWildEncounter(table) {
    const total = table.reduce((acc, e) => acc + e.weight, 0);
    let r = Math.random() * total;
    let pick = table[0];
    for (const entry of table) {
      r -= entry.weight;
      if (r <= 0) { pick = entry; break; }
    }
    const level = pick.minLv + Math.floor(Math.random() * (pick.maxLv - pick.minLv + 1));
    let variant = null;
    if (Math.random() < CHROMATIC_RATE) {
      variant = Math.random() < 0.5 ? 'albino' : 'melanico';
    }
    return createDinoInstance(pick.speciesId, level, variant);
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

    battle = {
      kind: config.kind,
      trainerId: config.trainerId || null,
      trainerName: config.trainerName || '',
      isBoss: Boolean(config.isBoss),
      rewardCredits: config.rewardCredits || 0,
      rewardFragments: config.rewardFragments || 0,
      storyAdvanceTo: config.storyAdvanceTo || null,
      theme: MAPS[state.mapId].theme,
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
      captureAnim: null,
      evolveAnim: null
    };

    mode = 'BATTLE';
    document.getElementById('battle-ui').classList.remove('hidden');

    if (enemy.variant) Sound.chromatic();

    const enemySp = SPECIES_MAP[enemy.speciesId];
    let intro;
    if (battle.kind === 'trainer') {
      intro = `${battle.trainerName} enviou ${enemySp.name} (Nv.${enemy.level})!`;
    } else if (enemy.variant) {
      const vLabel = VARIANT_META[enemy.variant].label;
      intro = `✦ RARO! Um ${enemySp.name} ${vLabel} (Nv.${enemy.level}) brilhou no mato!`;
    } else {
      intro = `Um ${enemySp.name} selvagem (Nv.${enemy.level}) saltou do mato!`;
    }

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
    const base = (((2 * attacker.level) / 5 + 2) * move.power * (attacker.atk / Math.max(1, defender.def))) / 18 + 2;
    const variance = 0.88 + Math.random() * 0.16;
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
          battle.flashTarget = isPlayer ? 'enemy' : 'player';
          battle.flashTimer = 0.28;
          if (mult > 1) battle.shakeTimer = 0.26;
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
    const pDino = getActivePlayerDino();
    const xpGain = Math.round((enemy.level * 14) * (battle.kind === 'trainer' ? 1.35 : 1.0));
    const creditGain = battle.kind === 'wild' ? Math.max(15, enemy.level * 6) : 0;
    const foundFrag = battle.kind === 'wild' && Math.random() < 0.15;

    const steps = [{ text: `${formatDinoDisplayName(enemy)} adversário foi derrotado!` }];

    steps.push({
      action: () => {
        pDino.xp += xpGain;
        const gainMsgs = [`${formatDinoDisplayName(pDino)} ganhou ${xpGain} XP!`];
        if (creditGain > 0) {
          state.credits += creditGain;
          gainMsgs.push(`Você coletou ${creditGain} CR em fósseis.`);
        }
        if (foundFrag) {
          state.fragments += 1;
          gainMsgs.push(`◆ Você encontrou 1 Fragmento de Âmbar após a batalha!`);
        }
        updateTopHud();

        const levelSteps = gainMsgs.map((t) => ({ text: t }));

        while (pDino.xp >= xpForNextLevel(pDino.level) && pDino.level < 30) {
          pDino.xp -= xpForNextLevel(pDino.level);
          pDino.level += 1;
          recalcDino(pDino, true);
          Sound.victory();
          levelSteps.push({ text: `${formatDinoDisplayName(pDino)} subiu para o nível ${pDino.level}!` });

          const curSp = SPECIES_MAP[pDino.speciesId];
          for (const entry of curSp.learnset) {
            if (entry.lv === pDino.level && !pDino.moves.some((m) => m.id === entry.move)) {
              const mv = MOVES[entry.move];
              if (pDino.moves.length < 4) pDino.moves.push({ id: mv.id, pp: mv.pp, maxPp: mv.pp });
              else pDino.moves[0] = { id: mv.id, pp: mv.pp, maxPp: mv.pp };
              levelSteps.push({ text: `${curSp.name} aprendeu ${mv.name}!` });
            }
          }

          if (curSp.evolveTo && pDino.level >= curSp.evolveLevel) {
            const oldId = pDino.speciesId;
            const newId = curSp.evolveTo;
            levelSteps.push({ action: () => triggerEvolutionInBattle(pDino, oldId, newId) });
          }
        }

        levelSteps.push({
          action: () => {
            if (battle.enemyIndex + 1 < battle.enemyTeam.length) {
              battle.enemyIndex += 1;
              const nextE = getActiveEnemyDino();
              markSeen(nextE.speciesId);
              battle.queue.unshift(
                { text: `${battle.trainerName} enviou ${SPECIES_MAP[nextE.speciesId].name} (Nv.${nextE.level})!` },
                { action: () => openBattleMenu('root') }
              );
              runNextBattleStep();
            } else {
              concludeBattleVictory();
            }
          }
        });

        battle.queue = levelSteps;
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
    battle.message = `O quê?! ${oldSp.name} está crescendo...`;
    renderBattleUi();

    setTimeout(() => {
      if (!battle) return;
      dino.speciesId = newId;
      recalcDino(dino, true);
      markCaught(newId, dino.variant);
      for (const entry of newSp.learnset) {
        if (entry.lv <= dino.level && !dino.moves.some((m) => m.id === entry.move)) {
          const mv = MOVES[entry.move];
          if (dino.moves.length < 4) dino.moves.push({ id: mv.id, pp: mv.pp, maxPp: mv.pp });
          else dino.moves[0] = { id: mv.id, pp: mv.pp, maxPp: mv.pp };
        }
      }
      battle.evolveAnim = null;
      battle.queue.unshift({ text: `Incrível! ${oldSp.name} cresceu e se tornou ${newSp.name}!` });
      runNextBattleStep();
    }, 1800);
  }

  function concludeBattleVictory() {
    Sound.victory();
    const msgs = [];
    let showStoryFinale = false;

    if (battle.kind === 'trainer') {
      const firstTime = !state.defeatedTrainers.includes(battle.trainerId);
      if (firstTime) state.defeatedTrainers.push(battle.trainerId);
      if (battle.storyAdvanceTo) advanceStoryAct(battle.storyAdvanceTo);
      state.credits += battle.rewardCredits;
      msgs.push(`Você venceu ${battle.trainerName} e ganhou ${battle.rewardCredits} CR!`);
      if (firstTime && battle.rewardFragments > 0) {
        state.fragments += battle.rewardFragments;
        msgs.push(`Você recuperou ◆ ${battle.rewardFragments} Fragmento(s) de Âmbar dos Caçadores!`);
      }
      if (battle.isBoss && !state.storyCompleted) {
        state.badgeIgnis = true;
        state.storyCompleted = true;
        state.storyAct = 4;
        state.bag.amberGold += 3;
        showStoryFinale = true;
        msgs.push('O T-Rex Alfa da cratera se acalmou! Você conquistou a Insígnia Ignis e 3 Âmbares Dourados!');
      }
      updateTopHud();
    }

    msgs.push({
      action: () => {
        endBattle(true);
        if (showStoryFinale) openVictoryOverlay();
      }
    });
    battle.queue = msgs.map((m) => (typeof m === 'string' ? { text: m } : m));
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
        { text: 'A equipe da Dra. Helena levou você de volta ao Centro de Cura no Acampamento Base.' },
        {
          action: () => {
            state.mapId = 'camp';
            state.player.x = 4;
            state.player.y = 3;
            state.player.dir = 'down';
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
          { text: 'Você não pode capturar o dinossauro de outro explorador!' },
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
    battle.flashTarget = 'player';
    battle.flashTimer = 0.28;
    if (mult > 1) battle.shakeTimer = 0.25;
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
    if (battle.kind === 'trainer') {
      battle.queue = [
        { text: 'Não é possível fugir de uma batalha contra os Caçadores de Âmbar!' },
        { action: () => openBattleMenu('root') }
      ];
      runNextBattleStep();
      return;
    }
    Sound.back();
    battle.queue = [
      { text: 'Você escapou em segurança para a trilha!' },
      { action: () => endBattle(true) }
    ];
    runNextBattleStep();
  }

  function endBattle(shouldSave) {
    battle = null;
    mode = 'EXPLORE';
    document.getElementById('battle-ui').classList.add('hidden');
    if (shouldSave) saveGame(false);
    updateTopHud();
  }

  /* ========================================================================
     8. RENDERIZAÇÃO GBA NO CANVAS (480×360) E UI DOM DE BATALHA
     ======================================================================== */

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  function renderGame(dt) {
    animTick += dt;
    ctx.imageSmoothingEnabled = false;

    if (mode === 'EXPLORE' || mode === 'DIALOGUE' || mode === 'TITLE' || mode === 'STARTER' || mode === 'VICTORY') {
      renderOverworld();
    } else if (mode === 'TRANSITION') {
      renderOverworld();
      renderTransitionOverlay(dt);
    } else if (mode === 'BATTLE' && battle) {
      renderBattleScene(dt);
    }
  }

  function renderOverworld() {
    const map = MAPS[state.mapId] || MAPS.camp;
    const animFrame = Math.floor(animTick * 2.5) % 2;

    const px = moveState.moving
      ? moveState.fromX + (moveState.toX - moveState.fromX) * moveState.progress
      : state.player.x;
    const py = moveState.moving
      ? moveState.fromY + (moveState.toY - moveState.fromY) * moveState.progress
      : state.player.y;

    for (let y = 0; y < map.grid.length; y++) {
      for (let x = 0; x < map.grid[y].length; x++) {
        const tileId = map.grid[y][x];
        const frame = (tileId === 4 || tileId === 14 || tileId === 16 || tileId === 17 || tileId === 8 || tileId === 1 || tileId === 12 || tileId === 15)
          ? animFrame : 0;
        ctx.drawImage(getTileCanvas(tileId, frame), x * TILE_SIZE, y * TILE_SIZE);
      }
    }

    // Desenha Fragmentos de Âmbar / Fósseis ativos no mapa
    for (const fossil of getActiveMapFossils()) {
      drawFossilPickup(ctx, fossil.x, fossil.y, animTick);
    }

    // Personagens ordenados por Y
    const actors = map.npcs
      .filter((n) => n.style)
      .map((n) => ({ x: n.x * TILE_SIZE, y: n.y * TILE_SIZE, style: n.style, dir: n.dir, step: 0, isBoss: n.isBoss }));

    actors.push({
      x: px * TILE_SIZE,
      y: py * TILE_SIZE,
      style: 'player',
      dir: state.player.dir,
      step: moveState.moving ? moveState.stepCount : 0
    });

    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) {
      drawCharacter(ctx, a.x, a.y, a.style, a.dir, a.step);
      if (a.isBoss) {
        ctx.fillStyle = '#F6CE62';
        ctx.fillRect(Math.round(a.x) + 8, Math.round(a.y) - 5, 8, 3);
      }
    }

    // Dica nítida de interação à frente
    if (mode === 'EXPLORE') {
      const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const [dx, dy] = offsets[state.player.dir] || [0, 1];
      const fx = state.player.x + dx;
      const fy = state.player.y + dy;
      const hasNpc = map.npcs.some((n) => n.x === fx && n.y === fy);
      const hasFossil = getActiveMapFossils().some((f) => f.x === fx && f.y === fy);
      const hasLab = map.grid[fy] && map.grid[fy][fx] === 18;
      if (hasNpc || hasFossil || hasLab) {
        const label = hasFossil ? 'A: Pegar' : hasLab ? 'A: Lab' : 'A: Falar';
        const bx = Math.min(CANVAS_W - 88, Math.max(6, Math.round(px * TILE_SIZE) - 26));
        const by = Math.max(6, Math.round(py * TILE_SIZE) - 20);
        ctx.fillStyle = 'rgba(20, 25, 28, 0.92)';
        ctx.fillRect(bx, by, 82, 18);
        ctx.strokeStyle = '#E6A832';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, 80, 16);
        ctx.fillStyle = '#F6CE62';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(label, bx + 12, by + 13);
      }
    }
  }

  function renderTransitionOverlay(dt) {
    transitionState.timer += dt;
    const t = transitionState.timer / transitionState.duration;

    if (t < 0.35) {
      if (Math.floor(t * 20) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 248, 220, 0.72)';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
    } else {
      const p = Math.min(1, (t - 0.35) / 0.65);
      const bands = 10;
      const bandH = CANVAS_H / bands;
      ctx.fillStyle = '#121618';
      for (let i = 0; i < bands; i++) {
        const w = CANVAS_W * p;
        const x = i % 2 === 0 ? 0 : CANVAS_W - w;
        ctx.fillRect(x, i * bandH, w, bandH + 1);
      }
    }

    if (transitionState.timer >= transitionState.duration) {
      const cfg = transitionState.pendingBattle;
      transitionState.pendingBattle = null;
      beginBattle(cfg);
    }
  }

  // Cenário de batalha detalhado estilo GBA (nuvens, montanhas/vulcão, textura e plataformas)
  function drawBattleBackground(theme) {
    if (theme === 'volcano') {
      // Céu rubro vulcânico + nuvens de cinza + vulcão fumegante ao fundo
      ctx.fillStyle = '#3B1A19'; ctx.fillRect(0, 0, CANVAS_W, 52);
      ctx.fillStyle = '#6B2A20'; ctx.fillRect(0, 52, CANVAS_W, 54);
      ctx.fillStyle = '#A8482A'; ctx.fillRect(0, 106, CANVAS_W, 38);
      // Nuvens de cinza
      ctx.fillStyle = '#573634';
      ctx.fillRect(36, 22, 68, 12); ctx.fillRect(48, 14, 40, 10);
      ctx.fillRect(280, 18, 86, 12); ctx.fillRect(298, 10, 48, 10);
      // Silhueta do vulcão ao fundo + brilho na cratera
      ctx.fillStyle = '#2B1F22';
      ctx.beginPath();
      ctx.moveTo(140, 144); ctx.lineTo(220, 54); ctx.lineTo(268, 54); ctx.lineTo(352, 144);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FF9C38';
      ctx.fillRect(224, 52, 40, 6);
      ctx.fillStyle = '#FFE46B';
      ctx.fillRect(234, 48 + Math.round(Math.sin(animTick * 5) * 2), 20, 5);
      // Fumaça animada
      ctx.fillStyle = 'rgba(90, 74, 78, 0.7)';
      const sy = Math.round(Math.sin(animTick * 2) * 3);
      ctx.fillRect(230, 30 + sy, 28, 10);
      ctx.fillRect(242, 18 + sy, 34, 10);
      // Solo de basalto com fissuras de lava
      ctx.fillStyle = '#363238'; ctx.fillRect(0, 144, CANVAS_W, 216);
      ctx.fillStyle = '#272329';
      for (let x = 16; x < CANVAS_W; x += 64) ctx.fillRect(x, 168, 36, 6);
      ctx.fillStyle = '#E05B24';
      ctx.fillRect(48, 212, 42, 3);
      ctx.fillRect(340, 182, 54, 3);
    } else if (theme === 'plateau') {
      // Pôr do sol dourado + nuvens + mesas rochosas
      ctx.fillStyle = '#BD7E4F'; ctx.fillRect(0, 0, CANVAS_W, 50);
      ctx.fillStyle = '#E0AA6E'; ctx.fillRect(0, 50, CANVAS_W, 52);
      ctx.fillStyle = '#F2D69B'; ctx.fillRect(0, 102, CANVAS_W, 42);
      ctx.fillStyle = '#FFF2CF';
      ctx.fillRect(54, 24, 72, 12); ctx.fillRect(72, 16, 38, 10);
      ctx.fillRect(310, 32, 82, 12); ctx.fillRect(330, 22, 44, 10);
      // Mesas/cânions ao fundo
      ctx.fillStyle = '#996D4B';
      ctx.fillRect(18, 94, 110, 50); ctx.fillRect(190, 82, 140, 62); ctx.fillRect(370, 98, 96, 46);
      ctx.fillStyle = '#B88860';
      ctx.fillRect(18, 94, 110, 8); ctx.fillRect(190, 82, 140, 8);
      // Solo ocre texturizado
      ctx.fillStyle = '#9E855C'; ctx.fillRect(0, 144, CANVAS_W, 216);
      ctx.fillStyle = '#856E48';
      for (let x = 20; x < CANVAS_W; x += 56) {
        ctx.fillRect(x, 166, 26, 5);
        ctx.fillRect(x + 22, 204, 18, 4);
      }
    } else {
      // Vale da Samambaia: céu claro + nuvens + montanhas jurássicas + grama texturizada
      ctx.fillStyle = '#62B3D1'; ctx.fillRect(0, 0, CANVAS_W, 52);
      ctx.fillStyle = '#98D9DF'; ctx.fillRect(0, 52, CANVAS_W, 50);
      ctx.fillStyle = '#CCEBD1'; ctx.fillRect(0, 102, CANVAS_W, 42);
      // Nuvens pixeladas
      ctx.fillStyle = '#F5FAFC';
      ctx.fillRect(42, 20, 76, 12); ctx.fillRect(58, 12, 44, 10);
      ctx.fillRect(290, 28, 92, 12); ctx.fillRect(314, 18, 46, 12);
      // Montanhas distantes e copa de floresta
      ctx.fillStyle = '#4B8C68';
      ctx.beginPath();
      ctx.moveTo(0, 144); ctx.lineTo(76, 86); ctx.lineTo(164, 144);
      ctx.lineTo(256, 78); ctx.lineTo(356, 144); ctx.lineTo(432, 92); ctx.lineTo(480, 144);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#336E45';
      for (let x = 0; x < CANVAS_W; x += 28) ctx.fillRect(x, 130, 22, 16);
      // Solo de grama texturizada
      ctx.fillStyle = '#53994B'; ctx.fillRect(0, 144, CANVAS_W, 216);
      ctx.fillStyle = '#42823D';
      for (let x = 14; x < CANVAS_W; x += 48) {
        ctx.fillRect(x, 166, 24, 4);
        ctx.fillRect(x + 20, 202, 20, 4);
        ctx.fillRect(x + 6, 238, 28, 4);
      }
    }

    // Plataformas elípticas sombreadas sob os dinossauros
    const drawPlatform = (cx, cy, rx, ry) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, rx + 4, ry + 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = theme === 'volcano' ? '#524A52' : theme === 'plateau' ? '#C7AE7E' : '#7EC96D';
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.62, ry * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    };

    drawPlatform(352, 152, 74, 18);
    drawPlatform(128, 232, 82, 20);
  }

  function renderBattleScene(dt) {
    const pDino = getActivePlayerDino();
    const eDino = getActiveEnemyDino();

    if (battle.shakeTimer > 0) battle.shakeTimer = Math.max(0, battle.shakeTimer - dt);
    if (battle.flashTimer > 0) battle.flashTimer = Math.max(0, battle.flashTimer - dt);
    if (battle.lungeTimer > 0) battle.lungeTimer = Math.max(0, battle.lungeTimer - dt);
    if (battle.sparkleTimer > 0) battle.sparkleTimer = Math.max(0, battle.sparkleTimer - dt);

    ctx.save();
    if (battle.shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    }

    drawBattleBackground(battle.theme);

    // Dinossauro Inimigo (32x32 escalado 3.5x = 112x112 nítido!)
    const eBob = Math.sin(animTick * 4) * 2;
    const eLunge = battle.lungeTarget === 'enemy' && battle.lungeTimer > 0 ? -16 : 0;
    const eHidden = battle.flashTarget === 'enemy' && battle.flashTimer > 0 && Math.floor(battle.flashTimer * 24) % 2 === 0;
    const eSprite = getDinoSprite(eDino.speciesId, 'front', eDino.variant);

    if (battle.captureAnim) {
      battle.captureAnim.t += dt;
      const ct = battle.captureAnim.t;
      if (ct < 0.45) {
        ctx.drawImage(eSprite, 296, 46 + eBob, 112, 112);
        const p = ct / 0.45;
        const sx = 136 + (352 - 136) * p;
        const sy = 212 - Math.sin(p * Math.PI) * 116 + (136 - 212) * p;
        drawAmberSphere(ctx, sx, sy, battle.captureAnim.itemId === 'amberGold');
      } else {
        const wobble = Math.sin((ct - 0.45) * 18) * 5;
        drawAmberSphere(ctx, 352 + wobble, 138, battle.captureAnim.itemId === 'amberGold');
      }
    } else if (!eHidden && eDino.hp > 0) {
      ctx.drawImage(eSprite, 296 + eLunge, 46 + eBob, 112, 112);
      // Brilho visual cromático (✦) na entrada da batalha
      if (battle.sparkleTimer > 0) {
        for (let i = 0; i < 6; i++) {
          const angle = animTick * 5 + (i * Math.PI) / 3;
          const sx = Math.round(352 + Math.cos(angle) * 54);
          const sy = Math.round(102 + Math.sin(angle) * 44);
          ctx.fillStyle = i % 2 === 0 ? '#FFE875' : '#FFFFFF';
          ctx.fillRect(sx - 4, sy - 1, 9, 3);
          ctx.fillRect(sx - 1, sy - 4, 3, 9);
        }
      }
    }

    // Dinossauro do Jogador (costas 32x32 -> 118x118) ou cena de Evolução
    const pBob = Math.sin(animTick * 4 + 1.4) * 2;
    const pLunge = battle.lungeTarget === 'player' && battle.lungeTimer > 0 ? 16 : 0;
    const pHidden = battle.flashTarget === 'player' && battle.flashTimer > 0 && Math.floor(battle.flashTimer * 24) % 2 === 0;

    if (battle.evolveAnim) {
      battle.evolveAnim.t += dt;
      const showNew = Math.floor(battle.evolveAnim.t * 10) % 2 === 0;
      const evoSprite = getDinoSprite(showNew ? battle.evolveAnim.newId : battle.evolveAnim.oldId, 'back', pDino.variant);
      ctx.fillStyle = 'rgba(246, 206, 98, 0.45)';
      ctx.beginPath();
      ctx.arc(128, 184, 52 + Math.sin(battle.evolveAnim.t * 16) * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(evoSprite, 68, 124, 118, 118);
    } else if (!pHidden && pDino.hp > 0) {
      const pSprite = getDinoSprite(pDino.speciesId, 'back', pDino.variant);
      ctx.drawImage(pSprite, 68 + pLunge, 124 + pBob, 118, 118);
    }

    ctx.restore();
  }

  function drawAmberSphere(ctx, cx, cy, isGold) {
    const x = Math.round(cx);
    const y = Math.round(cy);
    ctx.fillStyle = '#121618';
    ctx.fillRect(x - 9, y - 9, 18, 18);
    ctx.fillStyle = isGold ? '#FFE066' : '#E6A832';
    ctx.fillRect(x - 7, y - 7, 14, 7);
    ctx.fillStyle = '#F2E8CF';
    ctx.fillRect(x - 7, y + 1, 14, 6);
    ctx.fillStyle = '#2F6E49';
    ctx.fillRect(x - 7, y - 1, 14, 2);
    ctx.fillStyle = '#D94E34';
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }

  /* ---- Atualiza Cards GBA de Status & Menus DOM de Batalha ---- */

  function updateBattleHudCards() {
    if (!battle) return;
    const fillCard = (prefix, dino, showXp) => {
      const sp = SPECIES_MAP[dino.speciesId];
      const nameEl = document.getElementById(`bhud-${prefix}-name`);
      const lvEl = document.getElementById(`bhud-${prefix}-lv`);
      const typeEl = document.getElementById(`bhud-${prefix}-type`);
      const stageEl = document.getElementById(`bhud-${prefix}-stage`);
      const varEl = document.getElementById(`bhud-${prefix}-variant`);
      const hpBar = document.getElementById(`bhud-${prefix}-hp-bar`);
      const hpText = document.getElementById(`bhud-${prefix}-hp-text`);

      nameEl.textContent = dino.variant ? `${sp.speciesName} ✦` : sp.speciesName;
      lvEl.textContent = `Nv.${dino.level}`;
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

      if (showXp) {
        const xpNext = xpForNextLevel(dino.level);
        const xpPct = Math.max(0, Math.min(100, Math.round((dino.xp / xpNext) * 100)));
        document.getElementById('bhud-player-xp-bar').style.width = `${xpPct}%`;
      }
    };

    fillCard('enemy', getActiveEnemyDino(), false);
    fillCard('player', getActivePlayerDino(), true);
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
        btn.innerHTML = `<span>${formatDinoDisplayName(d)} Nv.${d.level}${idx === battle.playerIndex ? ' (Ativo)' : ''}</span><span>HP ${d.hp}/${d.maxHp}</span>`;
        btn.addEventListener('click', () => switchBattleDino(idx));
        list.appendChild(btn);
      });
    }
  }

  /* ========================================================================
     9. TELAS DE TÍTULO, INICIAL, VITÓRIA DO ATO 3 E MODAIS
     ======================================================================== */

  let selectedStarterId = STARTER_IDS[0];

  function setupTitleScreen() {
    const tc = document.getElementById('title-dino-canvas');
    const tctx = tc.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    tctx.clearRect(0, 0, 64, 64);
    tctx.drawImage(getDinoSprite(23, 'front'), 0, 0, 64, 64);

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
          <div class="starter-name">${sp.name}</div>
          <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
          <span class="stage-badge">${sp.stageLabel}</span>
          <div class="starter-stats">HP ${sp.base.hp} · ATQ ${sp.base.atk} · VEL ${sp.base.spd}</div>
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
    state.storyAct = 1;
    const starter = createDinoInstance(selectedStarterId, 5);
    state.party.push(starter);
    markCaught(selectedStarterId);
    document.getElementById('starter-overlay').classList.add('hidden');
    updateTopHud();
    saveGame(true);
    Sound.capture();
    startDialogue('Dra. Helena', [
      `Excelente escolha! ${SPECIES_MAP[selectedStarterId].name} será seu companheiro na Ilha Pangeia.`,
      'Algo estranho deixou os dinossauros do norte muito agitados. Siga para o Vale da Samambaia e investigue com nossa equipe!',
      'Ah, se encontrar Fragmentos de Âmbar brilhando pelo chão, traga 3 deles ao meu Laboratório para revivermos fósseis raros!'
    ]);
  }

  function openVictoryOverlay() {
    mode = 'VICTORY';
    const speciesCount = new Set(state.dexCaught.map((id) => SPECIES_MAP[id].speciesKey)).size;
    const variantCount = Object.values(state.dexVariants || {}).reduce((acc, arr) => acc + arr.length, 0);
    document.getElementById('victory-stats').innerHTML = `
      DinoDex: ${state.dexCaught.length}/${SPECIES_LIST.length} estágios (${speciesCount}/${TOTAL_SPECIES_COUNT} espécies)<br>
      Equipe ativa: ${state.party.length}/6 · Cercado: ${state.storage.length}<br>
      Fragmentos de Âmbar: ◆ ${state.fragments} · Variantes ✦ capturadas: ${variantCount}
    `;
    document.getElementById('victory-overlay').classList.remove('hidden');
    Sound.evolve();
  }

  /* ---- Modal DinoDex ---- */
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
      list.innerHTML = '<p>Nenhuma variante cromática ✦ capturada ainda. Continue explorando o mato alto (chance rara de 1 em 32)!</p>';
      return;
    }

    filtered.forEach((sp) => {
      const seen = state.dexSeen.includes(sp.id);
      const caught = state.dexCaught.includes(sp.id);
      const variants = state.dexVariants?.[sp.id] || [];
      const previewVariant = (currentDexFilter === 'variant' && variants[0]) ? variants[0] : (variants[0] && caught ? variants[0] : null);
      const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
      const evoNote = nextSp ? `Cresce no Nv.${sp.evolveLevel} → ${nextSp.name}` : 'Estágio final de crescimento';
      const variantBadges = variants.map((v) => `<span class="variant-badge ${VARIANT_META[v].badgeClass}">✦ ${VARIANT_META[v].label}</span>`).join('');

      const card = document.createElement('article');
      card.className = `dex-card${seen ? '' : ' unseen'}`;
      card.innerHTML = `
        <div class="dex-sprite-wrap">
          <img src="${getDinoIconUrl(sp.id, previewVariant)}" alt="${seen ? sp.name : 'Espécie não encontrada'}">
        </div>
        <div class="dex-info">
          <div class="dex-name-row">
            <span class="dex-name">#${String(sp.id).padStart(2, '0')} ${seen ? sp.name : '???'}</span>
            <span>${caught ? '★' : seen ? '○' : ''}</span>
          </div>
          <div class="dex-meta">
            <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
            <span class="stage-badge">${sp.stageLabel}</span>
            ${variantBadges}
          </div>
          <p class="dex-desc">${seen ? sp.desc : `Habitat: ${sp.habitat}`}</p>
          <p class="dex-desc"><strong>${seen ? evoNote : 'Explore o mato alto ou o Laboratório de Fósseis.'}</strong></p>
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
      `Fragmentos de Âmbar: ◆ ${state.fragments} (${FOSSIL_COST} fragmentos revivem 1 dinossauro pré-histórico raro)`;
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
            <h3>${sp.name} <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span></h3>
            <p><strong>${rec.tag}:</strong> ${rec.note}</p>
          </div>
        </div>
        <button class="retro-btn retro-btn-amber" type="button" ${state.fragments < FOSSIL_COST ? 'disabled' : ''}>
          Reviver (◆ ${FOSSIL_COST})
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
    const revived = createDinoInstance(speciesId, 6, variant);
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
      `Extração concluída! ${formatDinoDisplayName(revived)} (Nv.6) foi revivido do âmbar ancestral e ${dest}`,
      'Ele já foi catalogado na sua DinoDex. Cuide bem dele para vê-lo crescer até o estágio Alfa!'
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

    const canTransfer = state.mapId === 'camp';
    document.getElementById('party-subtitle').textContent = canTransfer
      ? 'No Acampamento Base: mova dinossauros livremente entre Equipe e Cercado.'
      : 'Equipe ativa (máx. 6). Volte ao Acampamento Base para retirar dinos do Cercado.';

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
        const hpPct = Math.round((d.hp / d.maxHp) * 100);
        const hpClass = hpPct > 50 ? '' : hpPct > 22 ? ' mid' : ' low';
        const xpNext = xpForNextLevel(d.level);
        const xpPct = Math.min(100, Math.round((d.xp / xpNext) * 100));
        const varHtml = d.variant ? `<span class="variant-badge ${VARIANT_META[d.variant].badgeClass}">✦ ${VARIANT_META[d.variant].label}</span>` : '';

        const card = document.createElement('article');
        card.className = `party-card${idx === 0 ? ' lead' : ''}`;
        card.innerHTML = `
          <div class="party-top">
            <img src="${getDinoIconUrl(d.speciesId, d.variant)}" alt="${sp.name}">
            <div>
              <strong>${formatDinoDisplayName(d)}</strong> ${idx === 0 ? '(Líder)' : ''}<br>
              <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
              <span class="stage-badge">${sp.stageLabel} · Nv.${d.level}</span>
              ${varHtml}
            </div>
          </div>
          <div class="party-bars">
            <div>HP: ${d.hp}/${d.maxHp} · ATQ ${d.atk} · DEF ${d.def} · VEL ${d.spd}</div>
            <div class="bar-track"><div class="bar-fill-hp${hpClass}" style="width:${hpPct}%"></div></div>
            <div>XP: ${d.xp}/${xpNext}${sp.evolveTo ? ` · Cresce Nv.${sp.evolveLevel}` : ' · Máx.'}</div>
            <div class="bar-track"><div class="bar-fill-xp" style="width:${xpPct}%"></div></div>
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
            Sound.ui();
            saveGame(true);
            renderPartyModal();
          });
          actions.appendChild(btnLead);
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
              <span class="stage-badge">${sp.stageLabel} · Nv.${d.level}</span>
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
    const obj = STORY_OBJECTIVES[state.storyAct] || STORY_OBJECTIVES[1];
    summary.innerHTML = `
      <strong>Área atual:</strong> ${MAPS[state.mapId].name}<br>
      <strong>História:</strong> ${obj.act} — ${obj.text}<br>
      <strong>Equipe ativa:</strong> ${state.party.length}/6 · <strong>Cercado:</strong> ${state.storage.length} · <strong>Fragmentos:</strong> ◆ ${state.fragments}<br>
      <strong>DinoDex:</strong> ${state.dexCaught.length}/${SPECIES_LIST.length} estágios capturados<br>
      <strong>Insígnia Ignis:</strong> ${state.badgeIgnis ? 'Conquistada ★' : 'Pendente'}<br>
      <strong>Último save:</strong> ${savedAt}
    `;
    document.getElementById('reset-confirm-row').classList.add('hidden');
    document.getElementById('save-feedback').textContent = '';
    document.getElementById('modal-save').showModal();
  }

  function exportSaveJson() {
    if (!state.started) {
      document.getElementById('save-feedback').textContent = 'Inicie uma expedição antes de exportar.';
      return;
    }
    saveGame(true);
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dinodex-save.json';
    a.click();
    URL.revokeObjectURL(url);
    document.getElementById('save-feedback').textContent = 'Arquivo dinodex-save.json exportado!';
  }

  function importSaveJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!validateSaveData(parsed)) {
          document.getElementById('save-feedback').textContent = 'Arquivo JSON inválido para DinoDex.';
          return;
        }
        state = migrateLoadedState(parsed);
        saveGame(true);
        updateTopHud();
        document.getElementById('title-overlay').classList.add('hidden');
        document.getElementById('starter-overlay').classList.add('hidden');
        document.getElementById('victory-overlay').classList.add('hidden');
        document.getElementById('battle-ui').classList.add('hidden');
        battle = null;
        mode = 'EXPLORE';
        document.getElementById('modal-save').close();
        showToast('Save importado com sucesso!');
      } catch {
        document.getElementById('save-feedback').textContent = 'Erro ao ler o arquivo JSON.';
      }
    };
    reader.readAsText(file);
  }

  /* ========================================================================
     10. CONTROLES (TECLADO + GAMEPAD VIRTUAL MOBILE-FIRST)
     ======================================================================== */

  function isAnyDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function handleActionA() {
    if (isAnyDialogOpen()) return;
    if (mode === 'TITLE') {
      const saved = loadRawSave();
      if (saved) {
        state = saved;
        document.getElementById('title-overlay').classList.add('hidden');
        mode = 'EXPLORE';
        updateTopHud();
        Sound.ui();
      } else {
        openStarterScreen();
      }
      return;
    }
    if (mode === 'STARTER') {
      confirmStarterSelection();
      return;
    }
    if (mode === 'VICTORY') {
      document.getElementById('victory-overlay').classList.add('hidden');
      mode = 'EXPLORE';
      Sound.ui();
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
    if (mode === 'VICTORY') {
      document.getElementById('victory-overlay').classList.add('hidden');
      mode = 'EXPLORE';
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
    if (isAnyDialogOpen()) {
      if (e.code === 'Escape' || e.code === 'KeyX') handleActionB();
      return;
    }
    const dir = KEY_TO_DIR[e.code];
    if (dir) {
      e.preventDefault();
      if (!e.repeat || mode === 'EXPLORE') pushHeldDir(dir);
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') {
      e.preventDefault();
      handleActionA();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyX') {
      e.preventDefault();
      handleActionB();
      return;
    }
    if (mode === 'EXPLORE') {
      if (e.code === 'KeyE') openPartyModal('party');
      if (e.code === 'KeyP') openDinoDexModal();
    }
  });

  window.addEventListener('keyup', (e) => {
    const dir = KEY_TO_DIR[e.code];
    if (dir) releaseHeldDir(dir);
  });

  function bindUiEvents() {
    document.getElementById('btn-continue').addEventListener('click', () => {
      const saved = loadRawSave();
      if (!saved) return;
      state = saved;
      document.getElementById('title-overlay').classList.add('hidden');
      mode = 'EXPLORE';
      updateTopHud();
      Sound.ui();
    });

    document.getElementById('btn-new-game').addEventListener('click', () => {
      Sound.ui();
      openStarterScreen();
    });

    document.getElementById('btn-confirm-starter').addEventListener('click', confirmStarterSelection);
    document.getElementById('btn-victory-continue').addEventListener('click', () => {
      document.getElementById('victory-overlay').classList.add('hidden');
      mode = 'EXPLORE';
      Sound.ui();
    });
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

    document.getElementById('btn-party').addEventListener('click', () => openPartyModal('party'));
    document.getElementById('btn-dex').addEventListener('click', openDinoDexModal);
    document.getElementById('pad-btn-party').addEventListener('click', () => openPartyModal('party'));
    document.getElementById('pad-btn-dex').addEventListener('click', openDinoDexModal);
    document.getElementById('btn-save').addEventListener('click', openSaveModal);

    const muteBtn = document.getElementById('btn-mute');
    muteBtn.addEventListener('click', () => {
      const nextMuted = !Sound.isMuted();
      Sound.setMuted(nextMuted);
      muteBtn.textContent = nextMuted ? 'Som: OFF' : 'Som: ON';
      muteBtn.classList.toggle('muted', nextMuted);
      muteBtn.setAttribute('aria-pressed', String(nextMuted));
    });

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
      document.getElementById('save-feedback').textContent = 'Progresso salvo em dinodex_save_v1!';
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
      localStorage.removeItem(SAVE_KEY);
      state = createFreshState();
      battle = null;
      document.getElementById('battle-ui').classList.add('hidden');
      document.getElementById('dialogue-box').classList.add('hidden');
      document.getElementById('victory-overlay').classList.add('hidden');
      document.getElementById('modal-save').close();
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
      if (moveState.moving) {
        moveState.progress += dt * 6.5;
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
    bindUiEvents();
    updateTopHud();
    setupTitleScreen();
    registerPwa();
    requestAnimationFrame(gameLoop);
  }

  init();
})();
