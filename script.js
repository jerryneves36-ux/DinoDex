/* ==========================================================================
   DinoDex — RPG Clássico 2D Top-Down em Pixel Art 16-bit (JavaScript Puro)
   Arquitetura em módulos internos:
   1. Constantes, Tipos Elementais, Itens, Variantes Cromáticas e Golpes
   2. Catálogo das 13 Espécies × 31 Estágios (Filhote -> Jovem -> Adulto/Alfa)
   3. Gráficos 16-bit pré-renderizados: sprites 64x64/48x48 em 4 tons e tiles 32x32
   4. Áudio 8-bit Sintetizado (Web Audio API)
   5. Mundo Expandido (7 Biomas Interconectados), 6 Capítulos, Diários e Missões
   6. Estado Global, Save Automático (dinodex_save_v1) e Retrocompatibilidade
   7. Motor de Exploração, Missões, Diários, Batalha por Turnos e Evolução
   8. Câmera Suave Centrada no Jogador (100% Viewport), 6 Arenas, UI e Controles
   ========================================================================== */

(() => {
  'use strict';

  const SAVE_KEY = 'dinodex_save_v1';
  const TILE_SIZE = 32;
  const CANVAS_W = 640;
  const CANVAS_H = 480;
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
     3. GRÁFICOS 16-BIT PRÉ-RENDERIZADOS: SPRITES 64×64 / 48×48 E TILES 32×32
        (tudo gerado uma única vez em memória; zero imagens externas)
     ======================================================================== */

  const OUTLINE = '#141a1c';
  const spriteCache = new Map();
  const iconDataUrlCache = new Map();

  function makeOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /* ---- Utilidades determinísticas (mesmo resultado em todo carregamento) ---- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, s = 0) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  const colorIntCache = new Map();
  function ci(hex) {
    let v = colorIntCache.get(hex);
    if (v === undefined) {
      const [r, g, b] = hexToRgb(hex);
      v = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      colorIntCache.set(hex, v);
    }
    return v;
  }

  function mixHex(a, b, t) {
    const A = hexToRgb(a);
    const B = hexToRgb(b);
    const m = A.map((v, i) => Math.round(v + (B[i] - v) * t));
    return `#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }

  /* ========================================================================
     Motor de pintura por pixel: formas sombreadas em 4 tons
     (brilho · cor base · sombra média · contorno escuro) com dithering e grão
     ======================================================================== */
  function createPainter(w, h, cfg = {}) {
    const k = cfg.k || 1;
    const g = cfg.g || 1;
    const cx0 = cfg.cx === undefined ? 32 : cfg.cx;
    const gy0 = cfg.gy === undefined ? 57 : cfg.gy;
    const seed = cfg.seed || 1;
    const grain = Boolean(cfg.grain);
    const buf = new Uint32Array(w * h);
    const fams = {};
    const OUT = ci(OUTLINE);

    const X = (x) => (cx0 + (x - cx0) * g) * k;
    const Y = (y) => (gy0 - (gy0 - y) * g) * k;
    const S = (s) => s * g * k;

    function defFam(name, hex, over = {}) {
      fams[name] = {
        base: ci(hex),
        hi: ci(over.hi || mixHex(hex, '#ffffff', 0.4)),
        sh: ci(over.sh || mixHex(hex, '#0a0e12', 0.4)),
        edge: ci(over.edge || mixHex(hex, '#0a0e12', 0.68))
      };
    }

    function tone(f, s, x, y, rim) {
      const d = ((x + y) & 1) === 0;
      const T1 = 0.74;
      const T2 = 0.2;
      const B = 0.07;
      let c;
      if (s > T1 + B) c = f.hi;
      else if (s > T1 - B) c = d ? f.hi : f.base;
      else if (s > T2 + B) c = f.base;
      else if (s > T2 - B) c = d ? f.base : f.sh;
      else c = f.sh;
      if (rim && s < 0.45) c = f.edge;
      if (grain) {
        const n = hash2(x, y, seed);
        if (n < 0.045 && c === f.base) c = f.hi;
        else if (n > 0.955 && c === f.sh) c = f.edge;
        else if (n > 0.965 && c === f.base) c = f.sh;
      }
      return c;
    }

    function lightOf(nx, ny, nz) {
      return nx * -0.5 + ny * -0.65 + nz * 0.57;
    }

    function ellipse(cx, cy, rx, ry, fam = 'body', o = {}) {
      const f = fams[fam];
      const bf = o.belly ? fams.belly : null;
      const ax = X(cx);
      const ay = Y(cy);
      const arx = Math.max(1, S(rx));
      const ary = Math.max(1, S(ry));
      const x0 = Math.max(0, Math.floor(ax - arx));
      const x1 = Math.min(w - 1, Math.ceil(ax + arx));
      const y0 = Math.max(0, Math.floor(ay - ary));
      const y1 = Math.min(h - 1, Math.ceil(ay + ary));
      const rmin = Math.min(arx, ary);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const nx = (x + 0.5 - ax) / arx;
          const ny = (y + 0.5 - ay) / ary;
          const d2 = nx * nx + ny * ny;
          if (d2 > 1) continue;
          const dist = Math.sqrt(d2);
          const s = lightOf(nx, ny, Math.sqrt(1 - d2));
          const rim = (1 - dist) * rmin < 1.05;
          buf[y * w + x] = tone(bf && ny > 0.3 ? bf : f, s, x, y, rim);
        }
      }
    }

    function capsule(x1, y1, r1, x2, y2, r2, fam = 'body') {
      const f = fams[fam];
      const ax = X(x1);
      const ay = Y(y1);
      const bx = X(x2);
      const by = Y(y2);
      const ra = Math.max(0.9, S(r1));
      const rb = Math.max(0.9, S(r2));
      const mx = Math.max(ra, rb);
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - mx));
      const xe = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + mx));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - mx));
      const ye = Math.min(h - 1, Math.ceil(Math.max(ay, by) + mx));
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      for (let y = y0; y <= ye; y++) {
        for (let x = x0; x <= xe; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          let t = ((px - ax) * dx + (py - ay) * dy) / len2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const r = ra + (rb - ra) * t;
          const ox = px - (ax + dx * t);
          const oy = py - (ay + dy * t);
          const d2 = (ox * ox + oy * oy) / (r * r);
          if (d2 > 1) continue;
          const dist = Math.sqrt(d2);
          const s = lightOf(ox / r, oy / r, Math.sqrt(1 - d2));
          const rim = (1 - dist) * r < 1.05;
          buf[y * w + x] = tone(f, s, x, y, rim);
        }
      }
    }

    function poly(pts, fam = 'acc') {
      const f = fams[fam];
      const P = pts.map(([x, y]) => [X(x), Y(y)]);
      let minx = Infinity;
      let maxx = -Infinity;
      let miny = Infinity;
      let maxy = -Infinity;
      for (const [x, y] of P) {
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
      }
      const cx = (minx + maxx) / 2;
      const cy = (miny + maxy) / 2;
      const hx = Math.max(1, (maxx - minx) / 2);
      const hy = Math.max(1, (maxy - miny) / 2);
      const x0 = Math.max(0, Math.floor(minx));
      const x1 = Math.min(w - 1, Math.ceil(maxx));
      const y0 = Math.max(0, Math.floor(miny));
      const y1 = Math.min(h - 1, Math.ceil(maxy));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          let inside = false;
          let minD = 99;
          for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
            const [xi, yi] = P[i];
            const [xj, yj] = P[j];
            if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
            const ex = xj - xi;
            const ey = yj - yi;
            const l2 = ex * ex + ey * ey || 1;
            let t = ((px - xi) * ex + (py - yi) * ey) / l2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const dd = Math.hypot(px - (xi + ex * t), py - (yi + ey * t));
            if (dd < minD) minD = dd;
          }
          if (!inside) continue;
          const nx = ((px - cx) / hx) * 0.85;
          const ny = ((py - cy) / hy) * 0.85;
          const nz = Math.sqrt(Math.max(0, 1 - (nx * nx + ny * ny) * 0.5));
          buf[y * w + x] = tone(f, lightOf(nx, ny, nz), x, y, minD < 0.95);
        }
      }
    }

    const colorOf = (c) => (typeof c === 'number' ? c : (fams[c] ? fams[c].base : ci(c)));

    function dot(x, y, c) {
      const px = Math.round(X(x));
      const py = Math.round(Y(y));
      if (px >= 0 && py >= 0 && px < w && py < h) buf[py * w + px] = colorOf(c);
    }

    function rect(x, y, rw, rh, c) {
      const px = Math.round(X(x));
      const py = Math.round(Y(y));
      const pw = Math.max(1, Math.round(S(rw)));
      const ph = Math.max(1, Math.round(S(rh)));
      const col = colorOf(c);
      for (let yy = py; yy < py + ph; yy++) {
        for (let xx = px; xx < px + pw; xx++) {
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) buf[yy * w + xx] = col;
        }
      }
    }

    // Olho expressivo: contorno, esclera, pupila voltada para frente e brilho
    function eye(x, y, big, eyeHex) {
      const px = Math.round(X(x));
      const py = Math.round(Y(y));
      const sz = Math.max(2, Math.round((big ? 4.6 : 3.4) * k * Math.max(g, 0.85)));
      const put = (xx, yy, c) => {
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) buf[yy * w + xx] = c;
      };
      const white = ci('#fbf8ee');
      const pupil = ci(eyeHex || OUTLINE);
      for (let yy = -1; yy <= sz; yy++) {
        for (let xx = -1; xx <= sz; xx++) {
          const edge = yy === -1 || xx === -1 || yy === sz || xx === sz;
          put(px + xx, py + yy, edge ? OUT : white);
        }
      }
      for (let yy = 1; yy < sz; yy++) {
        for (let xx = 0; xx < sz - 1; xx++) put(px + xx, py + yy, pupil);
      }
      if (sz >= 3) put(px, py + 1, white);
    }

    function outline(color = OUT) {
      const copy = new Uint32Array(buf);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (buf[y * w + x] >>> 24) continue;
          if (
            (x > 0 && buf[y * w + x - 1] >>> 24) ||
            (x < w - 1 && buf[y * w + x + 1] >>> 24) ||
            (y > 0 && buf[(y - 1) * w + x] >>> 24) ||
            (y < h - 1 && buf[(y + 1) * w + x] >>> 24)
          ) copy[y * w + x] = color;
        }
      }
      buf.set(copy);
    }

    function toCanvas() {
      const c = makeOffscreen(w, h);
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.buffer), w, h), 0, 0);
      return c;
    }

    return { defFam, ellipse, capsule, poly, dot, rect, eye, outline, toCanvas, X, Y, S, buf, w, h };
  }

  function flipCanvasH(src) {
    const c = makeOffscreen(src.width, src.height);
    const cc = c.getContext('2d');
    cc.translate(src.width, 0);
    cc.scale(-1, 1);
    cc.drawImage(src, 0, 0);
    return c;
  }

  function addGroundShadow(canvas, cx, cy, rx, ry, alpha) {
    const cc = canvas.getContext('2d');
    cc.globalCompositeOperation = 'destination-over';
    cc.fillStyle = `rgba(8, 12, 10, ${alpha})`;
    cc.beginPath();
    cc.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    cc.fill();
    cc.globalCompositeOperation = 'source-over';
  }

  /* ========================================================================
     Dinossauros: anatomia por espécie, crescimento Filhote → Jovem → Adulto/Alfa
     ======================================================================== */

  function getEffectivePalette(speciesId, variant = null) {
    const sp = SPECIES_MAP[speciesId];
    if (variant && VARIANT_META[variant]) return VARIANT_META[variant].palette;
    return { ...sp.palette, eye: OUTLINE };
  }

  const STAGE_INDEX = { filhote: 0, jovem: 1, adulto: 2, alfa: 2 };
  const SPECIES_SCALE = { compsognato: 0.88, braquiossauro: 0.94, trex: 1, anquilossauro: 0.98 };
  const tipOf = (b, t, f) => [b[0] + (t[0] - b[0]) * f, b[1] + (t[1] - b[1]) * f];

  function defDinoFams(p, pal) {
    p.defFam('body', pal.main, { hi: pal.light, sh: pal.dark, edge: mixHex(pal.dark, OUTLINE, 0.55) });
    p.defFam('limb', mixHex(pal.dark, pal.main, 0.12), {
      hi: mixHex(pal.main, pal.dark, 0.3),
      sh: mixHex(pal.dark, OUTLINE, 0.4),
      edge: mixHex(pal.dark, OUTLINE, 0.72)
    });
    p.defFam('acc', pal.accent);
    p.defFam('belly', pal.belly, {
      hi: mixHex(pal.belly, '#ffffff', 0.5),
      sh: mixHex(pal.belly, pal.dark, 0.42),
      edge: mixHex(pal.dark, OUTLINE, 0.5)
    });
    p.defFam('bone', '#efe6c8');
  }

  function drawTriceratops(c) {
    const { p, pal, back, sc, alfa, u, hs, big } = c;
    const fr = [0.58, 0.82, 1][sc];
    p.capsule(44, 41, 5.4, 54, 46, 3.4, 'body');
    p.capsule(54, 46, 3.4, 61, 51, 1.3, 'body');
    p.capsule(46, 46, 5, 47, 56, 3.8, 'limb');
    p.capsule(28, 46, 4.8, 28, 56, 3.6, 'limb');
    p.ellipse(35, 40, 17, 11.2, 'body', { belly: true });
    if (sc >= 1) {
      for (let i = 0; i < 4 + sc; i++) p.capsule(25 + i * 4.6, 31.6, 0.9, 26.5 + i * 4.6, 37, 0.6, 'limb');
    }
    // gola óssea com borda de espinhos
    const fx = 17;
    const fy = 31;
    const frx = 8.8 * fr + 0.8;
    const fry = 11.4 * fr + 0.8;
    p.ellipse(fx, fy, frx, fry, 'acc');
    p.ellipse(fx + 0.6, fy + 0.6, 6.9 * fr, 9.4 * fr, 'body');
    if (sc >= 1) {
      const n = sc === 1 ? 5 : 7;
      for (let i = 0; i < n; i++) {
        const th = ((-72 + (i * 144) / (n - 1)) * Math.PI) / 180;
        const bx = fx + Math.sin(th) * frx;
        const by = fy - Math.cos(th) * fry;
        const nx = Math.sin(th);
        const ny = -Math.cos(th);
        const tx = Math.cos(th);
        const ty = Math.sin(th);
        const len = 2.6 + 2.2 * u;
        p.poly([[bx - tx * 1.8, by - ty * 1.8], [bx + nx * len, by + ny * len], [bx + tx * 1.8, by + ty * 1.8]], 'acc');
      }
    }
    // chifre distante, cabeça e chifres
    const brow = tipOf([13, 36], [5, 25], u);
    p.capsule(15, 36.5, 1.8, brow[0] + 3, brow[1] + 1, 0.5, 'limb');
    p.ellipse(12, 41, 8.3 * hs, 6.6 * hs, 'body');
    p.capsule(6.6, 43.6, 3.4 * hs, 2.6, 45.6, 2 * hs, 'acc');
    p.capsule(13, 36, 2.3, brow[0], brow[1], 0.55, 'acc');
    const nose = tipOf([7, 41], [1.2, 36.4], u);
    p.capsule(7.4, 41.4, 2.2, nose[0], nose[1], 0.5, 'acc');
    if (!back) {
      p.eye(11.4, 38.2, big, pal.eye);
      p.rect(3.4, 47.2, 5, 0.8, OUTLINE);
      if (sc >= 1) p.rect(9.6, 36.6, 3.6, 0.9, OUTLINE);
    }
    // perna e pata próximas
    p.ellipse(41, 46, 7.4, 8.4, 'body');
    p.capsule(41, 50, 4.6, 41.5, 56, 3.8, 'limb');
    p.ellipse(40.5, 56.4, 5.2, 2.2, 'limb');
    p.ellipse(25, 46, 5.8, 6.8, 'body');
    p.capsule(25, 50, 4, 24.5, 56, 3.4, 'limb');
    p.ellipse(24, 56.4, 4.6, 2.1, 'limb');
    for (let i = 0; i < 3; i++) {
      p.dot(37.8 + i * 2.4, 57.6, 'bone');
      p.dot(21.6 + i * 2.2, 57.6, 'bone');
    }
    if (alfa) {
      p.capsule(24, 33, 0.8, 30, 40, 0.8, 'bone');
      p.dot(8.4, 40.2, '#f0b69c');
      p.dot(9.6, 41.4, '#f0b69c');
      p.dot(10.6, 42.4, '#f0b69c');
    }
  }

  function drawStegosaurus(c) {
    const { p, pal, back, sc, alfa, u, hs, big } = c;
    p.capsule(47, 42, 5.2, 56, 44, 3.4, 'body');
    p.capsule(56, 44, 3.4, 61, 41, 1.6, 'body');
    if (sc >= 1) {
      const L = 8 * u;
      p.capsule(55.5, 43, 1.6, 55, 43 - L, 0.5, 'acc');
      p.capsule(59, 41.6, 1.5, 61.6, 41.6 - L * 0.86, 0.5, 'acc');
      if (sc === 2) p.capsule(57.2, 43.4, 1.4, 62.2, 36, 0.5, 'acc');
    }
    p.capsule(47, 46, 5, 47.5, 56, 3.8, 'limb');
    p.capsule(24, 47, 4, 23.5, 56, 3.2, 'limb');
    const ytop = (x) => 41 - 10.8 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 35) / 16.5, 2)));
    const xs = sc === 0 ? [27, 33, 39, 45] : sc === 1 ? [24, 29.5, 35, 40.5, 46] : [22, 27, 32, 37, 42, 47];
    const hmul = [0.42, 0.74, 1][sc];
    const hts = [6, 10, 12.5, 12, 9.5, 5.5];
    xs.forEach((x, i) => {
      const H = hts[Math.round((i * (hts.length - 1)) / Math.max(1, xs.length - 1))] * hmul;
      const yb = ytop(x) + 1;
      p.poly([[x - 3.3, yb + 2], [x - 0.4, yb - H], [x + 3.4, yb + 2]], 'limb');
      p.poly([[x - 2.4 + 1.6, yb + 2], [x + 0.6, yb - H * 0.88], [x + 3.2 + 1.6, yb + 2]], 'acc');
    });
    p.ellipse(35, 41, 16.5, 10.8, 'body', { belly: true });
    if (sc >= 1) for (let i = 0; i < 5; i++) p.capsule(27 + i * 4, 33, 0.8, 28 + i * 4, 38.4, 0.6, 'limb');
    p.capsule(21, 42, 5.4, 15, 46, 4.4, 'body');
    p.ellipse(11.5, 46.6, 5.6 * hs, 4.5 * hs, 'body');
    p.capsule(7.6, 47.9, 2.8 * hs, 4.2, 49, 1.7 * hs, 'acc');
    if (!back) {
      p.eye(10.6, 44.4, big, pal.eye);
      p.rect(3.6, 50.2, 4, 0.8, OUTLINE);
    }
    p.ellipse(43, 47, 7.2, 8, 'body');
    p.capsule(43, 51, 4.4, 43.5, 56, 3.6, 'limb');
    p.ellipse(42, 56.4, 5, 2.2, 'limb');
    p.ellipse(25.5, 46.4, 5.6, 6.5, 'body');
    p.capsule(25.5, 50, 3.8, 25, 56, 3.2, 'limb');
    p.ellipse(24, 56.4, 4.4, 2, 'limb');
    for (let i = 0; i < 3; i++) {
      p.dot(39.6 + i * 2.4, 57.6, 'bone');
      p.dot(21.8 + i * 2.2, 57.6, 'bone');
    }
    if (alfa) {
      p.poly([[24, 38], [22, 32], [27, 37]], 'acc');
      p.dot(9.4, 46.6, '#f0b69c');
      p.dot(10.4, 47.6, '#f0b69c');
    }
  }

  function drawAnkylosaurus(c) {
    const { p, pal, back, sc, alfa, u, hs, big } = c;
    const cl = [0.6, 0.82, 1][sc];
    p.capsule(45, 46, 4.4, 56, 48, 2.8, 'limb');
    p.ellipse(59.4, 48, 4.8 * cl + 0.6, 4.4 * cl + 0.6, 'acc');
    if (sc >= 1) {
      p.poly([[57, 44], [59, 40 - sc], [61, 44]], 'bone');
      p.poly([[57, 52], [59, 56 + sc * 0.5], [61, 52]], 'bone');
    }
    p.capsule(44, 50, 4.2, 44, 56, 3.4, 'limb');
    p.capsule(24, 50, 4, 24, 56, 3.2, 'limb');
    p.ellipse(35, 44, 19.4, 10.8, 'limb');
    p.ellipse(35, 41.8, 17.4, 9.2, 'body');
    // placas ósseas em fileiras
    const rows = sc === 0 ? 4 : sc === 1 ? 6 : 8;
    for (let i = 0; i < rows; i++) {
      const x = 22 + (i * 26) / (rows - 1);
      const y = 41.8 - 9.2 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 35) / 17.4, 2))) + 1.8;
      p.ellipse(x, y, 1.6 + 0.6 * cl, 1.3 + 0.5 * cl, 'bone');
      p.ellipse(x + 2, y + 5.2, 1.2 + 0.4 * cl, 1 + 0.4 * cl, 'acc');
    }
    if (sc >= 1) {
      const sp = [[17.4, 41], [18.6, 46], [51.6, 41], [50.4, 46]];
      sp.forEach(([x, y], i) => {
        const dir = i < 2 ? -1 : 1;
        p.poly([[x, y - 1.6], [x + dir * (3 + 3 * u), y + 0.4], [x, y + 1.8]], 'bone');
      });
    }
    p.ellipse(41, 50, 6.2, 6.2, 'body');
    p.capsule(41, 52, 4.2, 41, 56, 3.5, 'limb');
    p.ellipse(40.5, 56.4, 4.8, 2.1, 'limb');
    p.ellipse(25, 49, 5.4, 5.8, 'body');
    p.capsule(25, 52, 3.8, 25, 56, 3.3, 'limb');
    p.ellipse(24, 56.4, 4.4, 2, 'limb');
    p.capsule(21, 46, 5, 15, 48.4, 4.2, 'body');
    p.ellipse(12.6, 48.4, 6.2 * hs, 4.6 * hs, 'body');
    p.ellipse(12.4, 45.8, 4.6 * hs, 2 * hs, 'acc');
    p.poly([[16.4, 44], [20.4, 38 - sc], [20.6, 46]], 'bone');
    if (!back) {
      p.eye(10.8, 47, big, pal.eye);
      p.rect(5.4, 51.2, 4.6, 0.8, OUTLINE);
    }
    for (let i = 0; i < 3; i++) {
      p.dot(37.4 + i * 2.2, 57.6, 'bone');
      p.dot(21.8 + i * 2.2, 57.6, 'bone');
    }
    if (alfa) p.dot(8.6, 46.6, '#f0b69c');
  }

  function drawBrachiosaurus(c) {
    const { p, pal, back, sc, alfa, hs, big } = c;
    const nk = [0.48, 0.74, 1][sc];
    p.capsule(48, 42.4, 5.4, 56, 46.6, 3.2, 'body');
    p.capsule(56, 46.6, 3.2, 61.6, 51, 1.2, 'body');
    p.capsule(46, 46, 5.2, 46, 56, 4.2, 'limb');
    p.capsule(29, 46, 5, 28.5, 56, 4, 'limb');
    p.ellipse(38, 41, 13.4, 9.6, 'body', { belly: true });
    // pescoço longo em curva
    const base = [29, 36];
    const N = [[28, 37, 6.2], [23.6, 28, 4.9], [19.4, 18.4, 4], [16.4, 11, 3.3]];
    for (let i = 0; i < N.length - 1; i++) {
      const a = N[i];
      const b = N[i + 1];
      p.capsule(
        base[0] + (a[0] - base[0]) * nk, base[1] + (a[1] - base[1]) * nk, a[2],
        base[0] + (b[0] - base[0]) * nk, base[1] + (b[1] - base[1]) * nk, b[2], 'body'
      );
    }
    const hd = N[N.length - 1];
    const hx = base[0] + (hd[0] - base[0]) * nk - 3.6;
    const hy = base[1] + (hd[1] - base[1]) * nk - 2.4;
    p.ellipse(hx, hy, 4.8 * hs, 3.6 * hs, 'body');
    p.ellipse(hx + 0.6, hy - 3.2 * hs, 2.5 * hs, 2.2 * hs, 'acc');
    p.capsule(hx - 2, hy + 0.8, 2.6 * hs, hx - 5.6, hy + 1.8, 1.8 * hs, 'body');
    if (!back) {
      p.eye(hx - 0.2, hy - 1.4, big, pal.eye);
      p.rect(hx - 6.6, hy + 3.2, 4.6, 0.8, OUTLINE);
    }
    p.ellipse(45, 47.6, 6.6, 8, 'body');
    p.capsule(45, 51, 5.2, 45, 56, 4.4, 'limb');
    p.ellipse(44, 56.4, 5.4, 2.2, 'limb');
    p.ellipse(28.6, 47, 6.2, 7.6, 'body');
    p.capsule(28.6, 51, 4.8, 28.4, 56, 4, 'limb');
    p.ellipse(27.4, 56.4, 5, 2.1, 'limb');
    for (let i = 0; i < 3; i++) {
      p.dot(41.6 + i * 2.6, 57.6, 'bone');
      p.dot(24.4 + i * 2.4, 57.6, 'bone');
    }
    if (sc >= 1) for (let i = 0; i < 4; i++) p.capsule(30 + i * 4.8, 32.4, 1, 31 + i * 4.8, 39, 0.7, 'limb');
    if (alfa) p.dot(hx - 1.6, hy + 0.4, '#f0b69c');
  }

  /* Terópodes bípedes: Velociraptor, T-Rex, Compsognato, Espinossauro, Paquicefalossauro */
  function drawTheropod(c, cfg) {
    const { p, pal, back, sc, u, hs, big, alfa } = c;
    const T = cfg.tail;
    const [bx, by, brx, bry] = cfg.body;
    const L = cfg.leg;
    const th = cfg.thigh;
    if (cfg.sail) {
      const xs = [];
      for (let i = 0; i < 8; i++) xs.push(bx - brx * 0.62 + (i * brx * 1.3) / 7);
      const top = (x) => by - bry * Math.sqrt(Math.max(0, 1 - Math.pow((x - bx) / brx, 2)));
      const H = (i) => (7 + 9 * Math.sin((Math.PI * (i + 0.6)) / 8.2)) * (0.45 + 0.55 * u);
      const pts = xs.map((x, i) => [x, top(x) - H(i)]);
      p.poly([...pts, ...xs.slice().reverse().map((x) => [x, top(x) + 2.4])], 'acc');
      xs.forEach((x, i) => p.capsule(x, top(x) + 2, 1.1, x, pts[i][1], 0.55, 'limb'));
    }
    for (let i = 0; i < T.length - 1; i++) p.capsule(T[i][0], T[i][1], T[i][2], T[i + 1][0], T[i + 1][1], T[i + 1][2], 'body');
    const tip = T[T.length - 1];
    if (cfg.tailFin && sc >= 1) p.poly([[tip[0] - 7, tip[1]], [tip[0] + 1.6, tip[1] - 8 * u], [tip[0] + 2.6, tip[1] + 6 * u]], 'acc');
    if (cfg.plume && sc >= 1) {
      p.capsule(tip[0] - 5, tip[1] + 0.4, 1.4, tip[0] + 1.6, tip[1] - 6, 0.5, 'acc');
      p.capsule(tip[0] - 5, tip[1] + 1, 1.4, tip[0] + 2.6, tip[1] - 1.6, 0.5, 'acc');
      p.capsule(tip[0] - 4, tip[1] + 1.6, 1.3, tip[0] + 2.2, tip[1] + 3.6, 0.5, 'acc');
    }
    p.capsule(th[0] + L.farDx - 1, th[1] + 2, L.r1, L.ankleX + L.farDx, L.ankleY, L.r2, 'limb');
    p.capsule(L.ankleX + L.farDx, L.ankleY + 0.8, L.r2, L.ankleX + L.farDx - L.foot, L.ankleY + 1.6, L.r2 * 0.7, 'limb');
    p.ellipse(bx, by, brx, bry, 'body', { belly: true });
    if (cfg.stripes && sc >= 1) {
      for (let i = 0; i < 2 + sc; i++) p.capsule(bx - 6 + i * 4.4, by - bry * 0.85, 0.95, bx - 5 + i * 4.4, by + bry * 0.1, 0.65, 'limb');
    }
    p.ellipse(th[0], th[1], th[2], th[3], 'body');
    p.capsule(th[0] - 1, th[1] + th[3] * 0.4, L.r1, L.ankleX, L.ankleY, L.r2, 'limb');
    p.capsule(L.ankleX, L.ankleY + 0.8, L.r2, L.ankleX - L.foot, L.ankleY + 1.6, L.r2 * 0.7, 'limb');
    p.rect(L.ankleX - L.foot - 1.6, L.ankleY + 0.6, 1.8, 1.2, 'bone');
    p.rect(L.ankleX - L.foot - 0.6, L.ankleY + 2.4, 1.8, 1, 'bone');
    if (cfg.sickle) p.capsule(L.ankleX - L.foot + 2.2, L.ankleY - 1.4, 1.3, L.ankleX - L.foot - 3, L.ankleY - 5.8, 0.4, 'bone');
    const N = cfg.neck;
    for (let i = 0; i < N.length - 1; i++) p.capsule(N[i][0], N[i][1], N[i][2], N[i + 1][0], N[i + 1][1], N[i + 1][2], 'body');
    const [hx, hy, hrx, hry] = cfg.head;
    p.ellipse(hx, hy, hrx * hs, hry * hs, 'body');
    const s = cfg.snout;
    p.capsule(s[0], s[1], s[2] * hs, s[3], s[4], s[5] * hs, 'body');
    const j = cfg.jaw;
    p.capsule(j[0], j[1], j[2] * hs, j[3], j[4], j[5] * hs, 'limb');
    if (cfg.dome) {
      p.ellipse(hx - 0.4, hy - 4.6 * hs, 5.8 * hs, 3.8 * hs, 'acc');
      for (let i = 0; i < 4; i++) p.dot(hx - 5.4 + i * 3, hy - 1.4 * hs, 'bone');
      if (sc >= 1) for (let i = 0; i < 5; i++) p.poly([[hx - 5 + i * 2.8, hy - 3], [hx - 4.2 + i * 2.8, hy - 6.4 - sc], [hx - 3.4 + i * 2.8, hy - 3]], 'bone');
    }
    if (cfg.crest && sc >= 1) {
      p.capsule(hx + 3, hy - 3.4 * hs, 1.3, hx + 9.4, hy - 9.4, 0.5, 'acc');
      p.capsule(hx + 4, hy - 2.6 * hs, 1.3, hx + 11.4, hy - 6.4, 0.5, 'acc');
      if (sc === 2) p.capsule(hx + 2, hy - 4 * hs, 1.3, hx + 6.6, hy - 12.4, 0.5, 'acc');
    }
    if (cfg.hornsAlfa && alfa) {
      p.poly([[hx - 3, hy - 6.4 * hs], [hx - 1.4, hy - 11.6], [hx + 1, hy - 6.4 * hs]], 'acc');
      p.poly([[hx + 2, hy - 6.8 * hs], [hx + 4.6, hy - 12.6], [hx + 6, hy - 6]], 'acc');
    }
    const A = cfg.arm;
    p.capsule(A[0], A[1], A[2], A[3], A[4], A[5], 'limb');
    p.dot(A[3] - 1, A[4] + 1.2, 'bone');
    p.dot(A[3] - 2, A[4] + 0.6, 'bone');
    if (!back) {
      p.eye(cfg.eye[0], cfg.eye[1], big, pal.eye);
      if (sc >= 1) p.rect(cfg.eye[0] - 1.6, cfg.eye[1] - 2, 4.4 + (alfa ? 1 : 0), 1, OUTLINE);
      for (let i = 0; i <= cfg.teeth; i++) {
        const t = (i + 0.5) / (cfg.teeth + 1);
        const x = lerp(s[0], s[3], t);
        const y = lerp(s[1], s[4], t) + lerp(s[2], s[5], t) * 0.78 * hs;
        p.rect(x, y, 0.9, i % 2 ? 1.3 : 1.9, '#f4efe0');
        p.dot(x + 0.2, y - 0.8, OUTLINE);
      }
    }
    if (alfa && cfg.scar) p.capsule(cfg.scar[0], cfg.scar[1], 0.5, cfg.scar[0] + 3, cfg.scar[1] + 2.6, 0.5, 'bone');
  }

  const THEROPOD = {
    velociraptor: {
      body: [34, 37, 10.5, 6.8],
      tail: [[42, 37, 4.2], [52, 34, 2.8], [61, 29, 1.1]],
      thigh: [36, 44, 6, 7.4],
      leg: { ankleX: 31, ankleY: 54.5, r1: 3.4, r2: 2.2, foot: 5.6, farDx: 4 },
      neck: [[27, 33, 4.4], [21, 27, 3.8]],
      head: [16, 24.4, 6.4, 4.6],
      snout: [14.6, 25.8, 4, 7, 27.6, 2.6],
      jaw: [13.6, 28.8, 2.2, 8, 30, 1.4],
      arm: [26, 38, 1.7, 21, 41, 1.1],
      eye: [15, 22],
      teeth: 4,
      sickle: true,
      stripes: true,
      plume: true,
      crest: true,
      scar: [12, 25]
    },
    trex: {
      body: [35, 36, 12.5, 9],
      tail: [[43, 37, 6.5], [53, 40, 4.4], [62, 45, 1.4]],
      thigh: [38, 46, 7.6, 8.8],
      leg: { ankleX: 34, ankleY: 54.5, r1: 4.6, r2: 3.2, foot: 6.2, farDx: 5 },
      neck: [[27, 32, 6.8], [21, 27, 6.4]],
      head: [16, 26, 9.4, 7.2],
      snout: [14, 27.5, 6.4, 6.5, 29.5, 4.8],
      jaw: [13, 32, 3.6, 6.8, 33, 2.4],
      arm: [26, 39, 1.8, 22, 43.5, 1.2],
      eye: [14.5, 22.6],
      teeth: 5,
      stripes: true,
      hornsAlfa: true,
      scar: [9, 24]
    },
    compsognato: {
      body: [34, 39, 8.2, 5.6],
      tail: [[40, 39, 3.4], [50, 37, 2.2], [60, 33, 1]],
      thigh: [36, 46, 4.8, 6],
      leg: { ankleX: 32.5, ankleY: 54.8, r1: 2.8, r2: 1.8, foot: 4.6, farDx: 3 },
      neck: [[28, 36, 3.4], [23, 31, 3]],
      head: [19, 27.5, 5.6, 4.2],
      snout: [17.5, 28.5, 3.2, 10, 30, 2],
      jaw: [16.5, 31, 1.8, 11, 31.8, 1.2],
      arm: [28, 41, 1.4, 24, 44, 0.9],
      eye: [18.2, 25.4],
      teeth: 3,
      crest: true,
      stripes: true
    },
    espinossauro: {
      sail: true,
      tailFin: true,
      body: [35, 38, 11.5, 7.4],
      tail: [[43, 38, 5.2], [52, 38, 3.6], [61, 37, 1.6]],
      thigh: [38, 45.5, 6.8, 7.6],
      leg: { ankleX: 34, ankleY: 54.6, r1: 4, r2: 2.8, foot: 5.8, farDx: 4.4 },
      neck: [[28, 34, 5], [22, 30, 4.2]],
      head: [16.8, 28.4, 5.4, 4],
      snout: [15.6, 29.2, 3.8, 5, 31, 2.2],
      jaw: [14.8, 32, 2, 6, 33.4, 1.4],
      arm: [27.5, 40, 2, 23, 44.6, 1.4],
      eye: [17, 26.4],
      teeth: 5,
      scar: [11, 29]
    },
    paquicefalossauro: {
      dome: true,
      body: [34, 38, 10, 7.4],
      tail: [[42, 39, 5.4], [51, 41, 3.4], [60, 40, 1.2]],
      thigh: [37, 46, 6.4, 7.6],
      leg: { ankleX: 33, ankleY: 54.8, r1: 3.8, r2: 2.6, foot: 5.4, farDx: 4.5 },
      neck: [[27, 34, 5], [22, 31, 4.6]],
      head: [17.4, 28.6, 6.6, 5.2],
      snout: [15.6, 30.6, 3.6, 8.8, 32.4, 2.4],
      jaw: [14.8, 33.4, 2, 9.6, 34.4, 1.4],
      arm: [27, 40, 1.7, 23, 44, 1.2],
      eye: [16.6, 26.8],
      teeth: 2,
      stripes: true
    }
  };

  /* Pterossauros: Pteranodon e Quetzalcoatlus (asas abertas, crista e bico longo) */
  function drawFlyer(c, quetz) {
    const { p, pal, back, sc, alfa, hs, big } = c;
    const wf = [0.62, 0.84, 1][sc] * (quetz ? 1.06 : 1);
    const sh = [33, 33];
    const W = (pts) => pts.map(([x, y]) => [sh[0] + (x - sh[0]) * wf, sh[1] + (y - sh[1]) * wf]);
    p.poly(W([[38, 32], [43, 20], [52, 9], [61, 10], [56, 15], [58, 22], [51, 24], [53, 30], [45, 31], [41, 36]]), 'limb');
    const fb = W([[38, 32], [54, 12]]);
    p.capsule(fb[0][0], fb[0][1], 1.8, fb[1][0], fb[1][1], 0.9, 'limb');
    p.capsule(46, 41, 1.8, 47.4, 49, 1, 'limb');
    p.capsule(42, 40.4, 2.2, 49.6, 44.6, 1, 'body');
    p.ellipse(36, 38, 7.2, 5.2, 'body', { belly: true });
    p.capsule(35, 42, 1.9, 36.4, 50, 1, 'limb');
    p.poly(W([[34, 33], [28, 22], [16, 9], [5, 7], [9, 13], [7, 19], [14, 22], [11, 29], [21, 29], [24, 36]]), 'body');
    const nb = W([[33, 33], [16, 10]]);
    p.capsule(nb[0][0], nb[0][1], 2, nb[1][0], nb[1][1], 1, 'acc');
    p.capsule(31, 35, 3.1, 24, 29, 2.6, 'body');
    p.ellipse(21, 27, 4.2 * hs, 3.2 * hs, 'body');
    const crestScale = quetz ? 1.35 : 1;
    p.poly([[22, 24.4], [31 + 3 * (crestScale - 1) * 3, 18.4 - 5 * (crestScale - 1)], [27.4, 24], [24, 29]], quetz ? 'bone' : 'acc');
    if (quetz && sc >= 1) p.poly([[20, 24], [26, 12 - sc * 1.4], [25, 24.6]], 'acc');
    p.capsule(19, 27.8, 2.3 * hs, 4.4, 30.6, 0.9, 'acc');
    p.capsule(19, 29.4, 1.4 * hs, 7, 31.8, 0.7, 'limb');
    if (!back) {
      p.eye(20.4, 25.4, big, pal.eye);
      p.rect(5.2, 31.6, 3.4, 0.7, OUTLINE);
    }
    if (alfa) p.capsule(21, 30, 0.6, 24, 32.6, 0.6, 'bone');
  }

  /* Aquáticos: Plesiossauro e Ictiossauro (com marolas) */
  function drawPlesiosaur(c) {
    const { p, pal, back, sc, alfa, hs, big } = c;
    const nk = [0.52, 0.78, 1][sc];
    p.poly([[44, 48], [55, 55], [60, 57], [52, 57], [42, 52]], 'limb');
    p.capsule(50, 42, 3.6, 60, 46, 1.2, 'body');
    p.ellipse(38, 43, 14, 7.8, 'body', { belly: true });
    p.poly([[28, 46], [17, 53], [13, 57], [21, 56], [31, 51]], 'limb');
    const base = [30, 38];
    const N = [[29, 38, 4.4], [23, 31, 3.8], [19, 23, 3.3], [17, 15, 2.9]];
    for (let i = 0; i < N.length - 1; i++) {
      const a = N[i];
      const b = N[i + 1];
      p.capsule(
        base[0] + (a[0] - base[0]) * nk, base[1] + (a[1] - base[1]) * nk, a[2],
        base[0] + (b[0] - base[0]) * nk, base[1] + (b[1] - base[1]) * nk, b[2], 'body'
      );
    }
    const hd = N[N.length - 1];
    const hx = base[0] + (hd[0] - base[0]) * nk - 2.2;
    const hy = base[1] + (hd[1] - base[1]) * nk - 2.6;
    p.ellipse(hx, hy, 4.4 * hs, 3.1 * hs, 'body');
    p.capsule(hx - 2, hy + 0.6, 2.2 * hs, hx - 7.2, hy + 2, 1.3 * hs, 'body');
    p.capsule(hx - 2, hy + 2, 1.2 * hs, hx - 6.6, hy + 3.4, 0.9 * hs, 'limb');
    if (sc >= 1) {
      p.poly([[34, 36], [37, 30 - sc * 2], [42, 36]], 'acc');
      p.poly([[hx + 1, hy - 2.4], [hx + 6, hy - 6.4 - sc], [hx + 5, hy]], 'acc');
    }
    if (!back) {
      p.eye(hx + 0.4, hy - 1.4, big, pal.eye);
      for (let i = 0; i < 3; i++) p.dot(hx - 4.6 + i * 1.6, hy + 2.6, '#f4efe0');
    }
    if (alfa) p.capsule(30, 38, 0.8, 38, 36.6, 0.8, 'bone');
  }

  function drawIchthyosaur(c) {
    const { p, pal, back, sc, alfa, u, hs, big } = c;
    p.poly([[56, 36], [63, 27], [61, 36], [63, 45]], 'limb');
    p.capsule(50, 38, 3.4, 58, 36, 1.6, 'body');
    p.poly([[34, 32], [39 + u, 21 - u * 3], [45, 32]], 'acc');
    p.ellipse(36, 38, 16, 6.8, 'body', { belly: true });
    p.capsule(22, 38.4, 3.6, 7, 40.6, 1.3, 'body');
    p.capsule(22, 40.4, 2, 9, 42.4, 0.9, 'limb');
    p.poly([[30, 42], [26, 51], [34, 46]], 'limb');
    if (sc >= 1) p.poly([[44, 34], [47, 29], [49, 35]], 'acc');
    if (!back) {
      p.eye(19.6, 36, big, pal.eye);
      for (let i = 0; i < 4; i++) p.dot(9 + i * 2.2, 42.2, '#f4efe0');
    }
    if (alfa) p.capsule(25, 36, 0.7, 33, 37.4, 0.7, 'bone');
  }

  const DINO_DRAWERS = {
    triceratops: (c) => drawTriceratops(c),
    estegossauro: (c) => drawStegosaurus(c),
    anquilossauro: (c) => drawAnkylosaurus(c),
    braquiossauro: (c) => drawBrachiosaurus(c),
    velociraptor: (c) => drawTheropod(c, THEROPOD.velociraptor),
    trex: (c) => drawTheropod(c, THEROPOD.trex),
    compsognato: (c) => drawTheropod(c, THEROPOD.compsognato),
    espinossauro: (c) => drawTheropod(c, THEROPOD.espinossauro),
    paquicefalossauro: (c) => drawTheropod(c, THEROPOD.paquicefalossauro),
    pteranodon: (c) => drawFlyer(c, false),
    quetzalcoatlus: (c) => drawFlyer(c, true),
    plesiossauro: (c) => drawPlesiosaur(c),
    ictiossauro: (c) => drawIchthyosaur(c)
  };

  const AQUATIC = new Set(['plesiossauro', 'ictiossauro']);
  const FLYING = new Set(['pteranodon', 'quetzalcoatlus']);

  function renderDinoCanvas(speciesId, view, variant, size) {
    const sp = SPECIES_MAP[speciesId];
    const pal = getEffectivePalette(speciesId, variant);
    const sc = STAGE_INDEX[sp.stage];
    const k = size / 64;
    const flyer = FLYING.has(sp.speciesKey);
    const growth = flyer ? [0.78, 0.9, 1][sc] : [0.72, 0.87, 1][sc];
    const g = growth * (SPECIES_SCALE[sp.speciesKey] || 1);
    const p = createPainter(size, size, { k, g, cx: 32, gy: 57, seed: speciesId * 31 + (variant ? 7 : 0), grain: true });
    defDinoFams(p, pal);
    const ctxD = {
      p, pal, sc,
      back: view === 'back',
      alfa: sp.stage === 'alfa',
      u: [0.45, 0.75, 1][sc],
      hs: [1.3, 1.14, 1][sc],
      big: sc === 0
    };
    DINO_DRAWERS[sp.speciesKey](ctxD);
    p.outline();
    let cv = p.toCanvas();
    if (view === 'back') cv = flipCanvasH(cv);
    const aquatic = AQUATIC.has(sp.speciesKey);
    const cc = cv.getContext('2d');
    if (aquatic) {
      // marolas ao redor do corpo aquático
      cc.strokeStyle = 'rgba(210, 240, 255, 0.55)';
      cc.lineWidth = Math.max(1, k);
      cc.beginPath();
      cc.ellipse(32 * k, 57 * k, 24 * g * k, 3.4 * g * k, 0, 0, Math.PI * 2);
      cc.stroke();
      addGroundShadow(cv, 32 * k, 57.4 * k, 25 * g * k, 3.8 * g * k, 0.22);
    } else if (flyer) {
      addGroundShadow(cv, 32 * k, 57.4 * k, 14 * g * k, 2.4 * g * k, 0.2);
    } else {
      addGroundShadow(cv, 32 * k, 57.6 * k, 25 * g * k, 3.6 * g * k, 0.32);
    }
    return cv;
  }

  // Sprite de batalha 64×64 (frente = adversário, costas = jogador)
  function getDinoSprite(speciesId, view = 'front', variant = null) {
    const key = `${speciesId}_${view}_${variant || 'normal'}_64`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const cv = renderDinoCanvas(speciesId, view, variant, 64);
    spriteCache.set(key, cv);
    return cv;
  }

  // Sprite de mapa 48×48 (dinossauro acompanhante)
  function getDinoMapSprite(speciesId, variant = null) {
    const key = `${speciesId}_map_${variant || 'normal'}_48`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const cv = renderDinoCanvas(speciesId, 'front', variant, 48);
    spriteCache.set(key, cv);
    return cv;
  }

  function getDinoIconUrl(speciesId, variant = null) {
    const key = `${speciesId}_${variant || 'normal'}`;
    if (iconDataUrlCache.has(key)) return iconDataUrlCache.get(key);
    const url = getDinoSprite(speciesId, 'front', variant).toDataURL();
    iconDataUrlCache.set(key, url);
    return url;
  }

  /* ========================================================================
     Personagens 48×48 (4 direções × 3 quadros de caminhada)
     ======================================================================== */

  const CHAR_STYLES = {
    player:   { hat: '#D94E34', hair: '#4a2f1e', shirt: '#2F6E49', pants: '#2C4257', skin: '#F2C69B', cap: true },
    helena:   { hat: null, hair: '#7b4a2a', shirt: '#EFEBE0', pants: '#3D5666', skin: '#F2C7A2', coat: true, glasses: true, ponytail: true },
    nurse:    { hat: '#F4EEDC', hair: '#5a3a22', shirt: '#3E9B6C', pants: '#2A5942', skin: '#F5CCA8', cap: true, cross: true },
    merchant: { hat: '#E6A832', hair: '#3b2a1d', shirt: '#8C5B32', pants: '#3B2B1E', skin: '#E5B285', cap: true, wide: true, apron: true },
    scout:    { hat: '#2C7DA0', hair: '#2e2418', shirt: '#4C7A52', pants: '#3A3A3A', skin: '#DDA678', cap: true, pack: true },
    leo:      { hat: '#254E7A', hair: '#1B222C', shirt: '#356BA3', pants: '#1F2833', skin: '#F0C39A', cap: true, pack: true },
    guardian: { hat: '#234F37', hair: '#2E2218', shirt: '#3B7D56', pants: '#25382E', skin: '#E2B084', cap: true, wide: true, cape: true, capeColor: '#1D4730', emblem: true },
    rival:    { hat: '#5C1E1B', hair: '#201816', shirt: '#9E3124', pants: '#242228', skin: '#E6B892', cap: true, emblem: true },
    leader:   { hat: '#1A1E22', hair: '#17191C', shirt: '#B8291C', pants: '#17191C', skin: '#E8B88C', cap: true, emblem: true, cape: true }
  };

  function drawCharacterCanvas(style, dir, frame) {
    const cfg = CHAR_STYLES[style] || CHAR_STYLES.player;
    const baseDir = dir === 'right' ? 'left' : dir;
    const side = baseDir === 'left';
    const up = baseDir === 'up';
    const p = createPainter(48, 48, { cx: 24, gy: 45, seed: 5 });
    p.defFam('skin', cfg.skin);
    p.defFam('hair', cfg.hair);
    p.defFam('hat', cfg.hat || cfg.hair);
    p.defFam('shirt', cfg.shirt);
    p.defFam('pants', cfg.pants);
    p.defFam('shoes', '#3a2f2a');
    p.defFam('white', '#f4f0e6');
    p.defFam('gold', '#F6CE62');
    p.defFam('cape', cfg.capeColor || '#5a1410');
    const swing = frame === 0 ? 0 : frame === 1 ? 1 : -1;

    if (cfg.cape) p.ellipse(24, 31, 10.4, 12.6, 'cape');
    if (cfg.pack && side) p.ellipse(29.6, 28, 4.4, 6, 'pants');

    // pernas e sapatos
    if (side) {
      [[24 + swing * 3, 0], [24 - swing * 3, 1]].forEach(([lx, far]) => {
        p.capsule(24, 36, 3.2, lx, 42.6, 2.8, far ? 'pants' : 'pants');
        p.ellipse(lx - 1.6, 44, 4, 2, 'shoes');
      });
    } else {
      const lifts = [swing === 1 ? 2.4 : 0, swing === -1 ? 2.4 : 0];
      [20.6, 27.4].forEach((lx, i) => {
        p.capsule(lx, 36, 3.3, lx, 42.6 - lifts[i], 2.9, 'pants');
        p.ellipse(lx, 44 - lifts[i], 3.7, 2, 'shoes');
      });
    }

    // tronco, jaleco, avental, emblema
    p.ellipse(24, 28.4, 7.7, 8.2, 'shirt');
    if (cfg.coat) {
      p.ellipse(24, 32.4, 8.7, 9.8, 'white');
      p.rect(23.4, 24, 1.2, 15, '#9aa3a8');
    }
    if (cfg.apron && !up) p.ellipse(24, 33, 5.2, 7, 'white');
    if (cfg.emblem && !up) {
      p.rect(22, 26, 4, 3, '#F6CE62');
      p.rect(23, 27, 2, 1, '#9E3124');
    }
    if (cfg.cross && !up) {
      p.rect(23.2, 25.4, 1.6, 5, '#d94e34');
      p.rect(21.6, 27.2, 4.8, 1.6, '#d94e34');
    }
    p.rect(17, 34.4, 14, 1.2, '#2a2420');
    if (cfg.pack && up) p.ellipse(24, 28.6, 6.4, 7.4, 'pants');

    // braços
    if (side) {
      p.capsule(24, 23.6, 2.7, 24 - swing * 2.2, 31, 2.3, 'shirt');
      p.ellipse(24 - swing * 2.2, 32.4, 2, 2, 'skin');
    } else {
      p.capsule(16.8, 23.6, 2.7, 15.8, 31 + swing * 1.2, 2.3, 'shirt');
      p.ellipse(15.8, 32.4 + swing * 1.2, 2, 2, 'skin');
      p.capsule(31.2, 23.6, 2.7, 32.2, 31 - swing * 1.2, 2.3, 'shirt');
      p.ellipse(32.2, 32.4 - swing * 1.2, 2, 2, 'skin');
    }

    // cabeça
    if (side) {
      p.ellipse(24, 16, 8, 7.6, 'skin');
      if (cfg.ponytail) p.capsule(31.4, 12.4, 2, 33.6, 21.6, 1.6, 'hair');
      p.ellipse(27, 14.4, 5.6, 6.4, 'hair');
      p.ellipse(23.6, 10.8, 8.8, 5.4, cfg.cap ? 'hat' : 'hair');
      if (cfg.cap) p.capsule(14.4, 13.6, 1.3, cfg.wide ? 21 : 22, 12.8, 1.3, 'hat');
      if (cfg.wide) p.capsule(15, 13.4, 1.8, 30, 13.2, 1.8, 'hat');
      p.rect(19.4, 16.2, 1.6, 2.6, '#1b1512');
      p.dot(19.4, 16.2, '#ffffff');
      p.dot(16.4, 18.6, mixHex(cfg.skin, '#9a6048', 0.5));
      p.dot(20.4, 20.8, '#8a4a3a');
      if (cfg.glasses) p.rect(17.6, 15.8, 4, 0.9, '#2a2a2a');
    } else if (up) {
      p.ellipse(24, 16, 8.2, 7.6, 'skin');
      p.ellipse(24, 15.6, 8.6, 7.8, 'hair');
      if (cfg.ponytail) p.capsule(24, 18, 2, 24.6, 26, 1.6, 'hair');
      if (cfg.cap) p.ellipse(24, 11, 9.2, 5.8, 'hat');
      if (cfg.wide) p.capsule(14, 13.4, 1.8, 34, 13.4, 1.8, 'hat');
    } else {
      p.ellipse(24, 16, 8.2, 7.6, 'skin');
      p.ellipse(16.6, 15.6, 2.2, 5, 'hair');
      p.ellipse(31.4, 15.6, 2.2, 5, 'hair');
      p.ellipse(24, 10.6, 9.2, 5.4, cfg.cap ? 'hat' : 'hair');
      if (cfg.cap && cfg.wide) p.capsule(13.4, 13.4, 1.8, 34.6, 13.4, 1.8, 'hat');
      else if (cfg.cap) p.capsule(16.6, 13.4, 1.3, 31.4, 13.4, 1.3, 'hat');
      if (cfg.ponytail) p.capsule(31, 12.4, 2, 33.4, 20, 1.6, 'hair');
      [20.4, 27.4].forEach((ex) => {
        p.rect(ex, 16.4, 1.6, 2.8, '#1b1512');
        p.dot(ex, 16.4, '#ffffff');
      });
      p.dot(24, 20.6, '#8a4a3a');
      p.dot(18.4, 19.4, '#e9a08a');
      p.dot(30, 19.4, '#e9a08a');
      if (cfg.glasses) {
        p.rect(18.6, 16, 5, 0.9, '#2a2a2a');
        p.rect(25.2, 16, 5, 0.9, '#2a2a2a');
      }
      if (cfg.emblem) p.rect(22.8, 8.4, 2.4, 1.6, '#F6CE62');
    }

    p.outline();
    let cv = p.toCanvas();
    if (dir === 'right') cv = flipCanvasH(cv);
    addGroundShadow(cv, 24, 45.6, 10.5, 2.8, 0.3);
    return cv;
  }

  function getCharacterSprite(style, dir, frame) {
    const key = `char_${style}_${dir}_${frame}`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const cv = drawCharacterCanvas(style, dir, frame);
    spriteCache.set(key, cv);
    return cv;
  }

  // Fragmento de Âmbar: cristal facetado com inclusão fóssil
  let fossilSpriteCache = null;
  function getFossilSprite() {
    if (fossilSpriteCache) return fossilSpriteCache;
    const p = createPainter(32, 32, { cx: 16, gy: 28, seed: 9 });
    p.defFam('amber', '#E6A832', { hi: '#FFE98A', sh: '#A8620F', edge: '#5a3208' });
    p.defFam('deep', '#B8741A', { hi: '#E6A832', sh: '#6a3a08', edge: '#3a1e04' });
    p.poly([[16, 3], [24, 10], [22, 24], [16, 28], [9, 23], [8, 10]], 'amber');
    p.poly([[16, 3], [24, 10], [16, 14]], 'amber');
    p.poly([[16, 14], [22, 24], [16, 28]], 'deep');
    p.capsule(13, 14, 1.4, 16, 21, 1.2, 'deep');
    p.capsule(16, 21, 1.2, 19, 17, 0.8, 'deep');
    p.dot(12, 9, '#fff6c2');
    p.dot(13, 10, '#fff6c2');
    p.outline();
    fossilSpriteCache = p.toCanvas();
    return fossilSpriteCache;
  }

  // Diário de Expedição: caderno de couro com fecho dourado sobre pedestal
  let journalSpriteCache = null;
  function getJournalSprite() {
    if (journalSpriteCache) return journalSpriteCache;
    const p = createPainter(32, 32, { cx: 16, gy: 29, seed: 23 });
    p.defFam('stone', '#787166', { hi: '#A89F92', sh: '#4A453D', edge: '#292622' });
    p.defFam('leather', '#7A3E24', { hi: '#A85C3A', sh: '#4D2312', edge: '#2A1208' });
    p.defFam('pages', '#F5EED8', { hi: '#FFFFFF', sh: '#CFC4A4', edge: '#8C8062' });
    p.defFam('gold', '#F6CE62', { hi: '#FFF5BD', sh: '#B88418', edge: '#694808' });
    p.rect(11, 20, 10, 9, 'stone');
    p.rect(9, 27, 14, 3, 'stone');
    p.poly([[6, 10], [26, 10], [24, 21], [8, 21]], 'leather');
    p.poly([[8, 11], [15, 12], [15, 19], [9, 19]], 'pages');
    p.poly([[17, 12], [24, 11], [23, 19], [17, 19]], 'pages');
    p.rect(15, 11, 2, 9, 'leather');
    p.rect(15, 14, 2, 3, 'gold');
    p.rect(10, 14, 4, 1, '#5C5040');
    p.rect(10, 16, 3, 1, '#5C5040');
    p.rect(18, 14, 4, 1, '#5C5040');
    p.rect(18, 16, 4, 1, '#5C5040');
    p.outline();
    journalSpriteCache = p.toCanvas();
    return journalSpriteCache;
  }

  /* ========================================================================
     Tileset de terreno 32×32 (7 biomas 16-bit, 3 variações por tipo)
     ======================================================================== */

  function wrapRect(c, x, y, w, h) {
    for (const ox of [-TILE_SIZE, 0, TILE_SIZE]) {
      for (const oy of [-TILE_SIZE, 0, TILE_SIZE]) {
        c.fillRect(x + ox, y + oy, w, h);
      }
    }
  }

  const pick = (rng, arr) => arr[(rng() * arr.length) | 0];

  const SOIL_THEMES = {
    grass: {
      seed: 101, base: '#4B9247',
      patches: ['#52A04D', '#448840', '#58A850'],
      blades: ['#33703A', '#3C8040', '#67B35A', '#7CC66D', '#2C6733'],
      bladeN: 54, patchN: 9, pebble: false, flowers: true
    },
    swamp: {
      seed: 155, base: '#375E4D',
      patches: ['#2E5042', '#426E59', '#2A473C'],
      blades: ['#233F34', '#4F8268', '#60997A', '#1F382E'],
      bladeN: 46, patchN: 11, pebble: false, puddles: true
    },
    plateau: {
      seed: 202, base: '#B07F52',
      patches: ['#BD8B5C', '#9E6E43', '#C99868'],
      blades: ['#8C5F36', '#D6A878', '#78502C', '#E3BA8C'],
      bladeN: 30, patchN: 10, pebble: true, flowers: false
    },
    forest: {
      seed: 255, base: '#2F6638',
      patches: ['#275730', '#387542', '#224C2A'],
      blades: ['#1B4022', '#478C4F', '#5BA660', '#8C6232'],
      bladeN: 58, patchN: 10, pebble: false, fallenLeaves: true
    },
    basalt: {
      seed: 303, base: '#3B393E',
      patches: ['#434046', '#312F34', '#47444B'],
      blades: ['#2A282D', '#4E4B53', '#262429', '#58545D'],
      bladeN: 26, patchN: 10, pebble: true, flowers: false, embers: true
    },
    sanctuary: {
      seed: 365, base: '#498A5C',
      patches: ['#559B69', '#3E7A50', '#62AB76'],
      blades: ['#316641', '#78C78A', '#9CE0A6', '#E8C864'],
      bladeN: 52, patchN: 9, pebble: false, sacredFlowers: true
    },
    dirt: {
      seed: 404, base: '#B8945E',
      patches: ['#C09C66', '#AC8852', '#C6A66E'],
      blades: ['#9C7A47', '#D2B67E', '#8A6A3C', '#DEC48E'],
      bladeN: 34, patchN: 10, pebble: true, flowers: false
    }
  };

  function paintSoil(c, th, v) {
    const rng = mulberry32(th.seed + v * 977);
    c.fillStyle = th.base;
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    for (let i = 0; i < th.patchN; i++) {
      c.fillStyle = pick(rng, th.patches);
      wrapRect(c, (rng() * 32) | 0, (rng() * 32) | 0, 6 + ((rng() * 10) | 0), 2 + ((rng() * 5) | 0));
    }
    if (th.puddles) {
      c.fillStyle = '#244A4A';
      wrapRect(c, 5 + v * 7, 10 + v * 4, 8, 4);
      c.fillStyle = '#4B7D78';
      wrapRect(c, 7 + v * 7, 11 + v * 4, 4, 1);
    }
    for (let i = 0; i < th.bladeN; i++) {
      const x = (rng() * 32) | 0;
      const y = (rng() * 32) | 0;
      const h = 2 + ((rng() * 3) | 0);
      c.fillStyle = pick(rng, th.blades);
      wrapRect(c, x, y, 1, h);
      if (rng() < 0.5) wrapRect(c, x + (rng() < 0.5 ? -1 : 1), y, 1, 1);
    }
    if (th.pebble) {
      for (let i = 0; i < 4; i++) {
        const x = 2 + ((rng() * 27) | 0);
        const y = 2 + ((rng() * 27) | 0);
        const s = 2 + ((rng() * 2) | 0);
        c.fillStyle = 'rgba(0,0,0,0.28)';
        c.fillRect(x + 1, y + s, s + 1, 1);
        c.fillStyle = mixHex(th.base, '#000000', 0.34);
        c.fillRect(x, y, s + 1, s);
        c.fillStyle = mixHex(th.base, '#ffffff', 0.34);
        c.fillRect(x, y, s, 1);
      }
    }
    if (th.flowers && v === 1) {
      c.fillStyle = '#F6E27A'; c.fillRect(10, 22, 2, 2);
      c.fillStyle = '#ffffff'; c.fillRect(24, 8, 2, 2);
      c.fillStyle = '#E88AA8'; c.fillRect(6, 6, 2, 2);
    }
    if (th.fallenLeaves) {
      c.fillStyle = '#C97A34'; c.fillRect(6 + v * 6, 18 - v * 3, 2, 2);
      c.fillStyle = '#E0A448'; c.fillRect(21 - v * 4, 8 + v * 5, 2, 1);
    }
    if (th.sacredFlowers) {
      c.fillStyle = '#7AF0E8'; c.fillRect(8 + v * 6, 14, 2, 2);
      c.fillStyle = '#FFE47A'; c.fillRect(22 - v * 4, 23 - v * 4, 2, 2);
    }
    if (th.embers) {
      c.fillStyle = '#C8501E'; wrapRect(c, 6 + v * 7, 20 - v * 4, 2, 1);
      c.fillStyle = '#F0903A'; wrapRect(c, 22 - v * 3, 9 + v * 5, 1, 1);
    }
  }

  function paintTall(c, v, frame, tone) {
    const rng = mulberry32(tone.seed + v * 613);
    c.fillStyle = tone.base;
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    const sway = frame ? 1 : -1;
    for (let layer = 0; layer < 4; layer++) {
      const baseY = 8 + layer * 8;
      for (let x = -1; x < 33; x += 2) {
        const bx = x + ((rng() * 2) | 0);
        const hh = 6 + ((rng() * 5) | 0);
        const top = baseY - hh;
        const tipShift = sway * (layer % 2 ? 1 : -1);
        c.fillStyle = tone.dark;
        wrapRect(c, bx, top + 2, 1, hh);
        c.fillStyle = layer < 2 ? tone.mid : tone.mid2;
        wrapRect(c, bx + 1, top + 1, 1, hh - 1);
        c.fillStyle = tone.light;
        wrapRect(c, bx + tipShift, top - 1, 1, 3);
        if (rng() < 0.14) {
          c.fillStyle = tone.fleck;
          wrapRect(c, bx, top - 1, 1, tone.cattail ? 3 : 1);
        }
      }
    }
  }

  const TALL_TONES = {
    1:  { seed: 11, base: '#27602C', dark: '#1B4722', mid: '#3F8F44', mid2: '#348039', light: '#7CCB6C', fleck: '#F2E27A' },
    12: { seed: 12, base: '#6B5A30', dark: '#4E4022', mid: '#B8963F', mid2: '#A08236', light: '#EBCB6A', fleck: '#FFF1B0' },
    15: { seed: 15, base: '#2E1D1A', dark: '#1C100E', mid: '#6E3226', mid2: '#55261D', light: '#E06A38', fleck: '#FFC24A' },
    21: { seed: 21, base: '#21473C', dark: '#153028', mid: '#3B7560', mid2: '#2F6250', light: '#7ABFA0', fleck: '#7A4924', cattail: true },
    25: { seed: 25, base: '#1B4726', dark: '#102E18', mid: '#2E6E3B', mid2: '#255B30', light: '#66BA6E', fleck: '#B8F09C' },
    27: { seed: 27, base: '#2A6B4A', dark: '#1A4731', mid: '#459E6D', mid2: '#39875C', light: '#8DF0B4', fleck: '#FFE878' }
  };

  function paintWater(c, v, frame) {
    const rng = mulberry32(700 + v * 31);
    for (let y = 0; y < 32; y += 4) {
      c.fillStyle = mixHex('#1B628D', '#2A80AB', (y / 32) * 0.6);
      c.fillRect(0, y, 32, 4);
    }
    c.fillStyle = 'rgba(8, 40, 70, 0.28)';
    for (let i = 0; i < 4; i++) wrapRect(c, (rng() * 32) | 0, (rng() * 32) | 0, 7 + ((rng() * 7) | 0), 3 + ((rng() * 4) | 0));
    const sh = frame ? 9 : 0;
    for (let i = 0; i < 5; i++) {
      const x = (((rng() * 32) | 0) + sh) % 32;
      const y = 3 + i * 6 + ((rng() * 3) | 0);
      c.fillStyle = '#4FA8D2';
      wrapRect(c, x, y, 8 + ((rng() * 5) | 0), 1);
      c.fillStyle = '#9ADBF2';
      wrapRect(c, x + 2, y, 3, 1);
    }
    c.fillStyle = '#E5F8FF';
    for (let i = 0; i < 3; i++) {
      const x = (((rng() * 32) | 0) + (frame ? 14 : 0)) % 32;
      const y = (rng() * 30) | 0;
      c.fillRect(x, y, 2, 1);
      c.fillRect(x + 1, y - 1, 1, 3);
    }
  }

  // Água escura do Pântano com vitórias-régias e bolhas
  function paintSwampWater(c, v, frame) {
    const rng = mulberry32(760 + v * 41);
    for (let y = 0; y < 32; y += 4) {
      c.fillStyle = mixHex('#163D3B', '#245852', (y / 32) * 0.6);
      c.fillRect(0, y, 32, 4);
    }
    const sh = frame ? 6 : 0;
    c.fillStyle = '#36756C';
    for (let i = 0; i < 4; i++) {
      wrapRect(c, (((rng() * 32) | 0) + sh) % 32, 4 + i * 7, 7, 1);
    }
    // Vitória-régia
    if (v !== 2) {
      const lx = 8 + v * 8;
      const ly = 11 + v * 5;
      c.fillStyle = '#1E4A2C';
      c.fillRect(lx - 4, ly - 2, 9, 6);
      c.fillStyle = '#4A9658';
      c.fillRect(lx - 3, ly - 3, 8, 5);
      c.fillStyle = '#78C77C';
      c.fillRect(lx - 2, ly - 2, 4, 2);
      if (v === 0) {
        c.fillStyle = '#F5B8D0';
        c.fillRect(lx + 1, ly - 3, 2, 2);
      }
    }
    c.fillStyle = '#8CD4C8';
    c.fillRect((12 + sh + v * 5) % 30, 6 + v * 7, 2, 1);
  }

  function paintLava(c, v, frame) {
    const rng = mulberry32(900 + v * 17);
    c.fillStyle = '#B42E14';
    c.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = pick(rng, ['#D9461C', '#F07820', '#C23A18']);
      wrapRect(c, (((rng() * 32) | 0) + (frame ? 5 : 0)) % 32, (rng() * 32) | 0, 6 + ((rng() * 9) | 0), 3 + ((rng() * 4) | 0));
    }
    c.fillStyle = '#FFD25A';
    for (let i = 0; i < 4; i++) wrapRect(c, (((rng() * 30) | 0) + (frame ? 7 : 0)) % 32, (rng() * 30) | 0, 3 + ((rng() * 3) | 0), 1);
    c.fillStyle = '#FFF0A0';
    wrapRect(c, frame ? 20 : 8, frame ? 6 : 22, 2, 1);
    c.fillStyle = '#4A1A12';
    for (let i = 0; i < 3; i++) wrapRect(c, (rng() * 32) | 0, (rng() * 32) | 0, 5 + ((rng() * 5) | 0), 2);
  }

  function paintBridge(c, v, frame) {
    paintWater(c, v, frame);
    c.fillStyle = 'rgba(0,0,0,0.3)';
    c.fillRect(0, 6, 32, 24);
    c.fillStyle = '#7A4E28';
    c.fillRect(0, 4, 32, 24);
    for (let x = 0; x < 32; x += 8) {
      c.fillStyle = '#B07A44'; c.fillRect(x + 1, 5, 6, 22);
      c.fillStyle = '#C9945A'; c.fillRect(x + 1, 5, 6, 2);
      c.fillStyle = '#5A3818'; c.fillRect(x + 7, 5, 1, 22);
      c.fillStyle = '#8C5C30'; c.fillRect(x + 3, 11, 1, 6);
      c.fillStyle = '#3a2410'; c.fillRect(x + 2, 7, 1, 1); c.fillRect(x + 2, 24, 1, 1);
    }
    c.fillStyle = '#4A2E14';
    c.fillRect(0, 4, 32, 2);
    c.fillRect(0, 26, 32, 2);
  }

  // Ponte de basalto sobre lava
  function paintStoneBridge(c, v, frame) {
    paintLava(c, v, frame);
    c.fillStyle = 'rgba(0,0,0,0.42)';
    c.fillRect(0, 5, 32, 24);
    c.fillStyle = '#46424A';
    c.fillRect(0, 4, 32, 24);
    for (let x = 0; x < 32; x += 8) {
      c.fillStyle = '#5E5963'; c.fillRect(x + 1, 6, 6, 20);
      c.fillStyle = '#78727E'; c.fillRect(x + 1, 6, 6, 2);
      c.fillStyle = '#2B282E'; c.fillRect(x + 7, 6, 1, 20);
    }
    c.fillStyle = '#262329';
    c.fillRect(0, 4, 32, 2);
    c.fillRect(0, 26, 32, 2);
  }

  function paintCliff(c, v) {
    const rng = mulberry32(1300 + v * 53);
    c.fillStyle = '#5B534D';
    c.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) {
      c.fillStyle = pick(rng, ['#675E57', '#6F665F', '#5F5750']);
      c.fillRect(0, y, 32, 5);
      c.fillStyle = '#3F3934'; c.fillRect(0, y + 5, 32, 1);
      c.fillStyle = '#8C8279'; c.fillRect(0, y, 32, 1);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = pick(rng, ['#4C453F', '#7A7068', '#8C8279']);
        wrapRect(c, (rng() * 32) | 0, y + 1 + ((rng() * 3) | 0), 2 + ((rng() * 5) | 0), 1);
      }
    }
    c.fillStyle = '#2E2925';
    for (let i = 0; i < 2; i++) {
      const x = 4 + ((rng() * 22) | 0);
      const y = (rng() * 20) | 0;
      c.fillRect(x, y, 1, 4);
      c.fillRect(x + 1, y + 4, 1, 3);
    }
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, 0, 3, 32);
    c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(29, 0, 3, 32);
  }

  function paintPortal(c, frame) {
    paintSoil(c, SOIL_THEMES.dirt, 0);
    c.fillStyle = frame ? 'rgba(246, 206, 98, 0.5)' : 'rgba(246, 206, 98, 0.32)';
    c.beginPath(); c.ellipse(16, 18, 13, 9, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#F6CE62'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(16, 18, 9, 6, 0, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#FFF5C8';
    c.fillRect(14, 15 + (frame ? 1 : 0), 4, 4);
  }

  const ANIMATED_GROUND = new Set([1, 4, 6, 12, 14, 15, 16, 20, 21, 25, 26, 27]);
  const tileCache = new Map();

  function getGroundTile(id, frame = 0, v = 0) {
    const f = ANIMATED_GROUND.has(id) ? frame : 0;
    const key = `g${id}_${f}_${v}`;
    if (tileCache.has(key)) return tileCache.get(key);
    const cv = makeOffscreen(TILE_SIZE, TILE_SIZE);
    const c = cv.getContext('2d');
    switch (id) {
      case 0:  paintSoil(c, SOIL_THEMES.grass, v); break;
      case 1:  paintTall(c, v, f, TALL_TONES[1]); break;
      case 2:  paintSoil(c, SOIL_THEMES.dirt, v); break;
      case 4:  paintWater(c, v, f); break;
      case 5:  paintCliff(c, v); break;
      case 6:  paintBridge(c, v, f); break;
      case 11: paintSoil(c, SOIL_THEMES.plateau, v); break;
      case 12: paintTall(c, v, f, TALL_TONES[12]); break;
      case 13: paintSoil(c, SOIL_THEMES.basalt, v); break;
      case 14: paintLava(c, v, f); break;
      case 15: paintTall(c, v, f, TALL_TONES[15]); break;
      case 16: paintPortal(c, f); break;
      case 19: paintSoil(c, SOIL_THEMES.swamp, v); break;
      case 20: paintSwampWater(c, v, f); break;
      case 21: paintTall(c, v, f, TALL_TONES[21]); break;
      case 24: paintSoil(c, SOIL_THEMES.forest, v); break;
      case 25: paintTall(c, v, f, TALL_TONES[25]); break;
      case 26: paintStoneBridge(c, v, f); break;
      case 27: paintTall(c, v, f, TALL_TONES[27]); break;
      case 28: paintSoil(c, SOIL_THEMES.sanctuary, v); break;
      default: paintSoil(c, SOIL_THEMES.grass, v);
    }
    tileCache.set(key, cv);
    return cv;
  }

  // Árvore 16-bit adaptada ao bioma (cipreste pantanoso, mata densa, santuário dourado ou vale)
  function getTreeSprite(v = 0, theme = 'valley') {
    const key = `tree_${theme}_${v}`;
    if (tileCache.has(key)) return tileCache.get(key);
    const p = createPainter(32, 44, { cx: 16, gy: 42, seed: 40 + v, grain: true });
    if (theme === 'swamp') {
      p.defFam('bark', '#524034', { hi: '#705A4A', sh: '#30241D' });
      p.defFam('leafD', '#1B4A40', { hi: '#2B695B', sh: '#102E28' });
      p.defFam('leafM', '#296354', { hi: '#458C77', sh: '#183D34' });
      p.defFam('leafL', '#478C76', { hi: '#78C2A8', sh: '#296354' });
    } else if (theme === 'forest') {
      p.defFam('bark', '#54351E', { hi: '#754C2D', sh: '#301D10' });
      p.defFam('leafD', '#144220', { hi: '#216130', sh: '#0B2913' });
      p.defFam('leafM', '#1F5E2C', { hi: '#398A46', sh: '#133D1C' });
      p.defFam('leafL', '#398A46', { hi: '#6EC274', sh: '#1F5E2C' });
    } else if (theme === 'sanctuary') {
      p.defFam('bark', '#6E4C2C', { hi: '#946A42', sh: '#422C18' });
      p.defFam('leafD', '#1F5E3F', { hi: '#32825A', sh: '#133B27' });
      p.defFam('leafM', '#358A5C', { hi: '#5BB882', sh: '#20593B' });
      p.defFam('leafL', '#6CC47E', { hi: '#C6F29B', sh: '#3A8C56' });
    } else {
      p.defFam('bark', '#6A4426', { hi: '#8C6038', sh: '#3E2614' });
      p.defFam('leafD', '#1F5A2C', { hi: '#2F7A3A', sh: '#123A1C' });
      p.defFam('leafM', '#2F7A38', { hi: '#4FA350', sh: '#1B5226' });
      p.defFam('leafL', '#4FA350', { hi: '#86D070', sh: '#2F7A38' });
    }
    p.capsule(16, 40, 4.2, 16, 28, 3.2, 'bark');
    p.ellipse(11, 41, 4, 2, 'bark');
    p.ellipse(21, 41, 4, 2, 'bark');
    p.ellipse(10, 20, 8, 7.4, 'leafD');
    p.ellipse(22, 20, 8, 7.4, 'leafD');
    p.ellipse(16, 15, 11, 9, 'leafM');
    p.ellipse(10.5, 11.6, 6.4, 5.6, 'leafL');
    p.ellipse(21, 12, 6, 5.4, 'leafM');
    p.ellipse(15, 7.4, 7, 5.6, 'leafL');
    for (let i = 0; i < 9; i++) {
      p.dot(6 + ((i * 7) % 20), 9 + ((i * 5) % 14), i % 2 ? (theme === 'sanctuary' ? '#FFE885' : '#9BE07A') : '#1B5226');
    }
    p.outline(ci('#12301a'));
    const cv = p.toCanvas();
    const cc = cv.getContext('2d');
    cc.globalCompositeOperation = 'destination-over';
    cc.fillStyle = 'rgba(0, 0, 0, 0.26)';
    cc.beginPath(); cc.ellipse(16, 42, 13, 3.2, 0, 0, Math.PI * 2); cc.fill();
    cc.globalCompositeOperation = 'source-over';
    tileCache.set(key, cv);
    return cv;
  }

  function getObjectTile(id, frame = 0) {
    const f = (id === 17 || id === 8 || id === 22) ? frame : 0;
    const key = `o${id}_${f}`;
    if (tileCache.has(key)) return tileCache.get(key);
    const cv = makeOffscreen(TILE_SIZE, TILE_SIZE + 4);
    const c = cv.getContext('2d');
    const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const shadow = () => rect(3, 28, 26, 4, 'rgba(0,0,0,0.26)');
    if (id === 7) {
      shadow();
      rect(2, 12, 28, 18, '#E9DEC0'); rect(2, 12, 28, 2, '#F6EEDB'); rect(2, 28, 28, 2, '#B8AA86');
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? '#2A5E40' : '#3C8558';
        c.beginPath(); c.moveTo(1 + i * 7.5, 13); c.lineTo(16, 1); c.lineTo(8.5 + i * 7.5, 13); c.closePath(); c.fill();
      }
      rect(1, 12, 30, 2, '#1F4A32'); rect(13, 4, 6, 8, '#F4EEDC');
      rect(15, 5, 2, 6, '#D94E34'); rect(14, 7, 4, 2, '#D94E34');
      rect(11, 18, 10, 12, '#2B3338'); rect(12, 19, 8, 11, '#161C20'); rect(11, 18, 1, 12, '#566168');
    } else if (id === 8) {
      shadow();
      rect(5, 3, 22, 27, '#39464E'); rect(5, 3, 22, 2, '#5C6C76'); rect(5, 28, 22, 2, '#222B31');
      rect(8, 7, 16, 11, '#0F1519'); rect(9, 8, 14, 9, f ? '#68DDF5' : '#46B8D8');
      rect(9, 8, 14, 2, 'rgba(255,255,255,0.4)');
      rect(11, 12, 6, 1, '#0F1519'); rect(11, 14, 9, 1, '#0F1519');
      rect(8, 21, 5, 4, '#E6A832'); rect(8, 21, 5, 1, '#FFD36A');
      rect(18, 21, 5, 4, '#D94E34'); rect(18, 21, 5, 1, '#FF8A6A');
    } else if (id === 9) {
      shadow();
      rect(3, 12, 26, 18, '#8C5B32'); rect(3, 12, 26, 2, '#B07A44');
      rect(5, 18, 22, 10, '#6A4220'); rect(6, 19, 20, 3, '#F2E8CF');
      rect(7, 22, 5, 5, '#D94E34'); rect(14, 22, 5, 5, '#3E9B6C'); rect(21, 22, 5, 5, '#E6A832');
      for (let i = 0; i < 5; i++) {
        rect(2 + i * 5.6, 2, 3, 11, i % 2 ? '#F6EEDB' : '#E6A832');
        rect(2 + i * 5.6 + 3, 2, 2.6, 11, i % 2 ? '#E6A832' : '#F6EEDB');
      }
      rect(1, 11, 30, 2, '#9C6A1A'); rect(1, 2, 30, 1, '#FFE08A');
    } else if (id === 10) {
      rect(8, 28, 16, 3, 'rgba(0,0,0,0.26)');
      rect(14, 15, 4, 15, '#5A3A1E'); rect(14, 15, 1, 15, '#7C5530');
      rect(3, 4, 26, 14, '#3E2812'); rect(4, 5, 24, 12, '#B07F4A'); rect(4, 5, 24, 2, '#CFA06A');
      rect(7, 9, 18, 2, '#F2E8CF'); rect(7, 13, 12, 2, '#F2E8CF'); rect(4, 15, 24, 2, '#8C5F30');
    } else if (id === 17) {
      rect(4, 27, 24, 4, 'rgba(0,0,0,0.28)');
      c.fillStyle = f ? 'rgba(255, 170, 60, 0.30)' : 'rgba(255, 150, 40, 0.20)';
      c.beginPath(); c.arc(16, 20, 15, 0, Math.PI * 2); c.fill();
      rect(5, 22, 22, 6, '#4A2E16'); rect(5, 22, 22, 2, '#6E4824');
      rect(8, 21, 4, 6, '#2A1A0C'); rect(20, 21, 4, 6, '#2A1A0C');
      const fl = f ? 1 : 0;
      c.fillStyle = '#C53A18'; c.beginPath(); c.moveTo(8, 22); c.lineTo(16, 4 + fl * 2); c.lineTo(24, 22); c.closePath(); c.fill();
      c.fillStyle = '#F07A20'; c.beginPath(); c.moveTo(11, 22); c.lineTo(16, 9 - fl * 2); c.lineTo(21, 22); c.closePath(); c.fill();
      c.fillStyle = '#FFD25A'; c.beginPath(); c.moveTo(13.5, 22); c.lineTo(16, 14 + fl * 2); c.lineTo(18.5, 22); c.closePath(); c.fill();
      rect(f ? 20 : 11, f ? 6 : 8, 1, 1, '#FFE9A0');
    } else if (id === 18) {
      shadow();
      rect(3, 12, 26, 18, '#E8E3D5'); rect(3, 12, 26, 2, '#FFFFFF'); rect(3, 28, 26, 2, '#B9B29C');
      rect(1, 3, 30, 10, '#2C7DA0'); rect(1, 3, 30, 3, '#5CB2D6'); rect(1, 11, 30, 2, '#1B556F');
      c.fillStyle = '#F6CE62'; c.beginPath(); c.arc(16, 8, 3.4, 0, Math.PI * 2); c.fill();
      rect(15, 6, 2, 4, '#A8620F');
      rect(6, 16, 6, 6, '#8FD0E8'); rect(6, 16, 6, 1, '#E6F8FF');
      rect(20, 16, 6, 6, '#8FD0E8'); rect(20, 16, 6, 1, '#E6F8FF');
      rect(13, 19, 6, 11, '#2B3338'); rect(14, 20, 4, 10, '#161C20');
    } else if (id === 22) {
      // Afloramento de Cristais de Âmbar Gigantes
      rect(5, 27, 22, 4, 'rgba(0,0,0,0.28)');
      c.fillStyle = f ? 'rgba(255, 210, 90, 0.28)' : 'rgba(246, 180, 60, 0.16)';
      c.beginPath(); c.arc(16, 16, 14, 0, Math.PI * 2); c.fill();
      // Cristal central + 2 laterais
      const shard = (pts, col1, col2) => {
        c.fillStyle = '#2A1806';
        c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
        c.fillStyle = col1;
        c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y + 1) : c.moveTo(x, y + 1))); c.closePath(); c.fill();
        c.fillStyle = col2;
        c.fillRect(pts[0][0] - 1, pts[0][1] + 3, 2, 7);
      };
      shard([[9, 10], [13, 16], [12, 28], [5, 27], [5, 16]], '#D98C1E', '#FFD970');
      shard([[23, 11], [27, 17], [26, 28], [19, 28], [19, 17]], '#C97B16', '#FFCC58');
      shard([[16, 2], [22, 11], [20, 29], [11, 29], [10, 11]], '#F0A828', '#FFF2A6');
      if (f) rect(15, 5, 2, 2, '#FFFFFF');
    } else if (id === 23) {
      // Pilar / Ruína Antiga Esculpida
      rect(5, 27, 22, 4, 'rgba(0,0,0,0.30)');
      rect(6, 24, 20, 5, '#8F7A60'); rect(6, 24, 20, 2, '#BDA688');
      rect(8, 5, 16, 20, '#A89174'); rect(8, 5, 4, 20, '#C7B092'); rect(20, 5, 4, 20, '#78654D');
      rect(6, 3, 20, 4, '#BDA688'); rect(6, 3, 20, 1, '#DECAA8');
      // Entalhes pré-históricos
      rect(12, 10, 8, 1, '#5E4D3A'); rect(12, 14, 8, 1, '#5E4D3A'); rect(14, 18, 4, 3, '#E6A832');
    }
    tileCache.set(key, cv);
    return cv;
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
     5. MUNDO EXPANDIDO (7 BIOMAS INTERCONECTADOS), 6 CAPÍTULOS, DIÁRIOS E MISSÕES
     ======================================================================== */

  const SOLID_TILES = new Set([3, 4, 5, 7, 8, 9, 10, 14, 17, 18, 20, 22, 23]);
  const ENCOUNTER_TILES = new Set([1, 12, 15, 21, 25, 27]);

  const CHAR_TO_TILE = {
    '.': 0,  'g': 1,  'p': 2,  'T': 3,  '~': 4,  '#': 5,
    '=': 6,  'H': 7,  'C': 8,  'S': 9,  '!': 10, ',': 11,
    'm': 12, '_': 13, 'L': 14, 'v': 15, 'P': 16, 'F': 17, 'B': 18,
    's': 19, 'w': 20, 'j': 21, 'A': 22, 'R': 23, 'f': 24, 'd': 25,
    'b': 26, 'a': 27, 'q': 28
  };

  function parseMap(rows) {
    const w = rows[0].length;
    return rows.map((row, idx) => {
      if (row.length !== w) throw new Error(`Linha ${idx} com largura ${row.length} != ${w}`);
      return Array.from(row, (ch) => CHAR_TO_TILE[ch] ?? 0);
    });
  }

  // 12 Fragmentos de Âmbar / Fósseis espalhados pelos 7 mapas
  const WORLD_FOSSILS = [
    { id: 'fos_camp_1',      mapId: 'camp',      x: 28, y: 20 },
    { id: 'fos_valley_1',    mapId: 'valley',    x: 4,  y: 23 },
    { id: 'fos_valley_2',    mapId: 'valley',    x: 31, y: 4  },
    { id: 'fos_swamp_1',     mapId: 'swamp',     x: 4,  y: 23 },
    { id: 'fos_swamp_2',     mapId: 'swamp',     x: 31, y: 23 },
    { id: 'fos_canyon_1',    mapId: 'canyon',    x: 31, y: 22 },
    { id: 'fos_canyon_2',    mapId: 'canyon',    x: 15, y: 4  },
    { id: 'fos_forest_1',    mapId: 'forest',    x: 4,  y: 4  },
    { id: 'fos_forest_2',    mapId: 'forest',    x: 31, y: 5  },
    { id: 'fos_volcano_1',   mapId: 'volcano',   x: 5,  y: 15 },
    { id: 'fos_volcano_2',   mapId: 'volcano',   x: 30, y: 5  },
    { id: 'fos_sanctuary_1', mapId: 'sanctuary', x: 7,  y: 8  }
  ];

  // 7 Diários de Expedição com lore da Ilha Pangeia
  const WORLD_JOURNALS = [
    {
      id: 'j1', mapId: 'camp', x: 11, y: 15,
      title: 'Diário #1 — Chegada à Ilha Pangeia',
      area: 'Acampamento Base',
      pages: [
        'Diário #1 (Dra. Helena): "Estabelecemos o Acampamento Base ao sul da Ilha Pangeia. Aqui os filhotes vivem sem medo entre lagoas cristalinas."',
        '"Nos últimos dias, porém, tremores vindos da cratera norte agitaram as manadas. Precisamos enviar alguém de confiança pelo Vale da Samambaia."'
      ]
    },
    {
      id: 'j2', mapId: 'valley', x: 5, y: 5,
      title: 'Diário #2 — Crescimento Natural',
      area: 'Vale da Samambaia',
      pages: [
        'Diário #2 (Equipe de Campo): "Os dinossauros desta ilha não sofrem mutações bruscas: cada Filhote amadurece para Jovem e depois Adulto ou Alfa."',
        '"Vimos homens de uniforme rubro — os Caçadores de Âmbar — rumando para leste, em direção ao Pântano Nebuloso."'
      ]
    },
    {
      id: 'j3', mapId: 'swamp', x: 5, y: 5,
      title: 'Diário #3 — Águas que Guardam a Ilha',
      area: 'Pântano Nebuloso',
      pages: [
        'Diário #3 (Guardião Silva): "O Pântano Nebuloso filtra as águas termais que descem do Cânion. Plesiossauros e Espinossauros nidificam entre os juncos."',
        '"Somente exploradores aprovados recebem a Autorização de Trilha para subir às escarpas do Cânion de Âmbar."'
      ]
    },
    {
      id: 'j4', mapId: 'canyon', x: 5, y: 5,
      title: 'Diário #4 — Veios de Âmbar Ancestral',
      area: 'Cânion de Âmbar',
      pages: [
        'Diário #4 (Arqueóloga Sofia): "As colunas esculpidas no Cânion provam que antigos exploradores reverenciavam um Guardião colossal na cratera."',
        '"Os cristais de âmbar daqui amplificam a energia vital dos dinossauros — por isso o Comandante Ignis os cobiça."'
      ]
    },
    {
      id: 'j5', mapId: 'forest', x: 26, y: 22,
      title: 'Diário #5 — Ordem Interceptada de Ignis',
      area: 'Floresta Jurássica Densa',
      pages: [
        'Diário #5 (Documento dos Caçadores): "Tenentes Vex e Lira: mantenham a base na Floresta Densa e guardem o espécime alado confiscado do laboratório."',
        '"Ninguém deve alcançar o Desfiladeiro Vulcânico antes de concluirmos a extração no coração da cratera!"'
      ]
    },
    {
      id: 'j6', mapId: 'volcano', x: 28, y: 15,
      title: 'Diário #6 — Fúria Sob o Basalto',
      area: 'Desfiladeiro Vulcânico',
      pages: [
        'Diário #6 (Médico Marco): "As perfuratrizes de Ignis romperam o selo térmico do Desfiladeiro. Apenas dinossauros Adultos e Alfas suportam este calor."',
        '"O jovem explorador Leo subiu sozinho tentando deter Ignis, mas quer testar sua força contra nosso campeão antes do topo."'
      ]
    },
    {
      id: 'j7', mapId: 'sanctuary', x: 26, y: 8,
      title: 'Diário #7 — O Pacto do Santuário',
      area: 'Santuário da Cratera',
      pages: [
        'Diário #7 (Inscrição Ancestral): "No centro da caldeira repousa o T-Rex Alfa Guardião, protetor do equilíbrio de toda a Ilha Pangeia."',
        '"Quando sua fúria é aplacada em combate honrado, espécies lendárias e variantes cromáticas ✦ despertam por todo o Santuário."'
      ]
    }
  ];

  // 6 Capítulos da Campanha Principal + Pós-Jogo (7)
  const CHAPTERS = [
    {
      num: 1,
      act: 'Cap. 1',
      title: 'Capítulo 1 — O Despertar da Ilha',
      goal: 'Explore o Vale da Samambaia ao norte e derrote o Batedor Dário dos Caçadores de Âmbar.',
      summary: 'Receba seu primeiro filhote da Dra. Helena, investigue a agitação no Vale da Samambaia e libere a passagem leste.'
    },
    {
      num: 2,
      act: 'Cap. 2',
      title: 'Capítulo 2 — A Névoa do Pântano',
      goal: 'Atravesse o Pântano Nebuloso a leste do Vale e vença o Guardião Silva ao norte.',
      summary: 'Ajude os pesquisadores entre os juncos nebulosos e conquiste a Autorização de Trilha com o Guardião Silva.'
    },
    {
      num: 3,
      act: 'Cap. 3',
      title: 'Capítulo 3 — Os Segredos do Cânion',
      goal: 'No Cânion de Âmbar, vença o Rival Leo e derrote o Guardião Rocha no anfiteatro.',
      summary: 'Enfrente o Rival Leo entre as ruínas de cristal, colete fósseis e obtenha o Selo Litológico com o Guardião Rocha.'
    },
    {
      num: 4,
      act: 'Cap. 4',
      title: 'Capítulo 4 — Infiltração na Floresta Jurássica',
      goal: 'Na Floresta Densa, derrote os Tenentes Lira e Vex e resgate o filhote raro na clareira norte.',
      summary: 'Infiltre-se na base avançada dos Caçadores de Âmbar, derrote os dois Tenentes e salve o Quetzalcoatlus Filhote.'
    },
    {
      num: 5,
      act: 'Cap. 5',
      title: 'Capítulo 5 — O Cerco ao Desfiladeiro',
      goal: 'Vença a revanche contra o Rival Leo e derrote o Comandante Ignis no Desfiladeiro Vulcânico.',
      summary: 'Supere a equipe evoluída do Rival Leo e desmonte a operação do Comandante Ignis na borda da cratera.'
    },
    {
      num: 6,
      act: 'Cap. 6',
      title: 'Capítulo 6 — O Guardião da Cratera',
      goal: 'Entre no Santuário da Cratera ao norte e acalme o T-Rex Alfa Guardião!',
      summary: 'Enfrente o lendário T-Rex Alfa Guardião no altar ancestral para restaurar a paz na Ilha Pangeia.'
    },
    {
      num: 7,
      act: 'Pós-Jogo',
      title: 'Pós-Jogo — Mestre da Ilha Pangeia',
      goal: 'Modo livre! Complete 100% da DinoDex, conclua as 4 missões secundárias e cace variantes ✦ no Santuário.',
      summary: 'Encontros raros de alto nível ativos no Santuário da Cratera, revanches liberadas e caça a variantes cromáticas.'
    }
  ];

  // 4 Missões Secundárias Opcionais
  const SIDE_QUESTS = [
    {
      id: 'q_gentle_giant',
      title: 'Gigante Gentil',
      giver: 'Colecionador Artur (Acampamento Base)',
      desc: 'Registre na DinoDex um Estegossauro (#10/#11) ou um Braquiossauro (#16/#17) e mostre ao Artur.',
      rewardText: '2 Âmbares Dourados + 150 CR'
    },
    {
      id: 'q_amber_samples',
      title: 'Amostras Brilhantes',
      giver: 'Botânica Íris (Vale da Samambaia)',
      desc: 'Entregue 2 Fragmentos de Âmbar para a pesquisa botânica da Íris no Vale da Samambaia.',
      rewardText: '3 Âmbares Dourados + 2 Super Poções + 200 CR'
    },
    {
      id: 'q_swamp_alpha',
      title: 'Predador das Águas',
      giver: 'Pescador Bento (Pântano Nebuloso)',
      desc: 'Acalme em batalha o Espinossauro Selvagem Agitado na margem nordeste do Pântano Nebuloso.',
      rewardText: '2 Fragmentos de Âmbar + 220 CR'
    },
    {
      id: 'q_lost_diaries',
      title: 'Memórias de Pangeia',
      giver: 'Arqueóloga Sofia (Cânion de Âmbar)',
      desc: 'Encontre e leia pelo menos 4 Diários de Expedição espalhados pelos biomas da ilha.',
      rewardText: '3 Fragmentos de Âmbar + 2 Âmbares Dourados + 250 CR'
    }
  ];

  const MAPS = {
    // 1. ACAMPAMENTO BASE (32x24)
    camp: {
      id: 'camp',
      name: 'Acampamento Base',
      theme: 'valley',
      spawn: { x: 15, y: 11, dir: 'down' },
      grid: parseMap([
        'TTTTTTTTTTTTTTTppTTTTTTTTTTTTTTT',
        'T..............pp..............T',
        'T..TTTT........pp........TTTT..T',
        'T..T..T........pp........T..T..T',
        'T.....H........pp........S.....T',
        'T...ppppp......pp......ppppp...T',
        'T...p...p......pp......p...p...T',
        'T...ppppp...!..pp..C...ppppp...T',
        'T.....p........pp........p.....T',
        'T.....pppppppppppppppppppp.....T',
        'T.....p..................p.....T',
        'T.....p..................p.....T',
        'T.....p.......FFFF.......p.....T',
        'T.....p..................p.....T',
        'T.....pppppppppppppppppppp.....T',
        'T.......B......pp..............T',
        'T....pppppppppppppppppp........T',
        'T....p.........pp.....p........T',
        'T..~~~~~~......pp...~~~~~~.....T',
        'T..~~~~~~......pp...~~~~~~.....T',
        'T..~~~~~~......pp...~~~~~~.....T',
        'T..............pp..............T',
        'T..............................T',
        'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT'
      ]),
      warps: [
        { x: 15, y: 0, targetMap: 'valley', tx: 17, ty: 26 },
        { x: 16, y: 0, targetMap: 'valley', tx: 18, ty: 26 }
      ],
      npcs: [
        {
          id: 'nurse', name: 'Enfermeira Maya', style: 'nurse', x: 7, y: 5, dir: 'down',
          action: 'heal',
          lines: [
            'Bem-vindo ao Centro de Cura da Ilha Pangeia! Vou restaurar o HP e o PP de toda a sua equipe.',
            'Pronto! Seus dinossauros estão 100% recuperados e o jogo foi salvo automaticamente.'
          ]
        },
        {
          id: 'merchant', name: 'Mercador Téo', style: 'merchant', x: 24, y: 5, dir: 'down',
          action: 'shop',
          lines: [
            'A jornada pela ilha ficou longa! Leve Poções e esferas de Âmbar extras antes de avançar pelos biomas.'
          ]
        },
        {
          id: 'storage', name: 'Operador do Cercado', style: 'scout', x: 19, y: 8, dir: 'down',
          action: 'storage',
          lines: [
            'Conectando ao Cercado Central! Organize sua equipe ativa de até 6 dinossauros.'
          ]
        },
        {
          id: 'helena', name: 'Dra. Helena (Laboratório)', style: 'helena', x: 15, y: 15, dir: 'up',
          action: 'helena',
          lines: []
        },
        {
          id: 'artur', name: 'Colecionador Artur', style: 'merchant', x: 23, y: 15, dir: 'left',
          questId: 'q_gentle_giant',
          lines: []
        },
        {
          id: 'sign_camp', name: 'Placa Central', style: null, x: 12, y: 7, dir: 'down',
          lines: [
            'NORTE: Vale da Samambaia (Cap. 1). Abra o botão JORNADA no topo para acompanhar os 6 capítulos, missões e diários!'
          ]
        }
      ],
      encounters: []
    },

    // 2. VALE DA SAMAMBAIA (36x28)
    valley: {
      id: 'valley',
      name: 'Vale da Samambaia',
      theme: 'valley',
      spawn: { x: 17, y: 25, dir: 'up' },
      grid: parseMap([
        'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
        'T..................................T',
        'T..ggggggg.......pp.......ggggggg..T',
        'T..ggggggg.......pp.......ggggggg..T',
        'T..ggggggg.......pp.......ggggggg..T',
        'T..ggg...........pp...........ggg..T',
        'T........pppppppppppppppp..........T',
        'T........p..............p..........T',
        'T..gggg..p...gggggggg...p....gggg..T',
        'T..gggg..p...gggggggg...p....gggg..T',
        'T..~~~~==p===~~~~~~~~===p====~~~~..T',
        'T..~~~~==p===~~~~~~~~===p====~~~~..T',
        'T........p..............p..........T',
        'T........ppppppppppppppppppppppppppP',
        'T........p.......pp..............ppP',
        'T..gggg..p.......pp.....ggggggg....T',
        'T..gggg..p.......pp.....ggggggg....T',
        'T........p.......pp.....ggggggg....T',
        'T...pppppp.......pp................T',
        'T...p............pp....gggggg......T',
        'T...p...gggggg...pp....gggggg......T',
        'T...p...gggggg...pp....gggggg......T',
        'T.......gggggg...pp................T',
        'T................pp...!............T',
        'T...gggggg.......pp.......gggggg...T',
        'T...gggggg.......pp.......gggggg...T',
        'T................pp................T',
        'TTTTTTTTTTTTTTTTTppTTTTTTTTTTTTTTTTT'
      ]),
      warps: [
        { x: 17, y: 27, targetMap: 'camp', tx: 15, ty: 1 },
        { x: 18, y: 27, targetMap: 'camp', tx: 16, ty: 1 },
        {
          x: 35, y: 13, targetMap: 'swamp', tx: 1, ty: 13,
          reqChapter: 2,
          blockSpeaker: 'Guarda-Florestal',
          blockText: 'A trilha leste para o Pântano Nebuloso está bloqueada pelos Caçadores de Âmbar! Derrote o Batedor Dário logo aqui na estrada primeiro.'
        },
        {
          x: 35, y: 14, targetMap: 'swamp', tx: 1, ty: 14,
          reqChapter: 2,
          blockSpeaker: 'Guarda-Florestal',
          blockText: 'A trilha leste para o Pântano Nebuloso está bloqueada pelos Caçadores de Âmbar! Derrote o Batedor Dário logo aqui na estrada primeiro.'
        }
      ],
      npcs: [
        {
          id: 'bia', name: 'Pesquisadora Bia', style: 'scout', x: 16, y: 22, dir: 'right',
          lines: [
            'Que bom que a Dra. Helena enviou você! Os Caçadores de Âmbar montaram bloqueio na saída leste do Vale.',
            'Capture alguns Filhotes no capim alto para reforçar sua equipe e vença o Batedor Dário na trilha leste!'
          ]
        },
        {
          id: 'iris', name: 'Botânica Íris', style: 'helena', x: 7, y: 17, dir: 'down',
          questId: 'q_amber_samples',
          lines: []
        },
        {
          id: 'rui', name: 'Explorador Rui', style: 'scout', x: 9, y: 7, dir: 'down',
          trainerId: 'rui',
          trainerName: 'Explorador Rui',
          rewardCredits: 80,
          team: [
            { speciesId: 24, level: 3 },
            { speciesId: 28, level: 4 }
          ],
          lines: ['Vamos aquecer seus filhotes com uma batalha amistosa antes de enfrentar os Caçadores!'],
          afterLines: ['Boa sorte contra o Batedor Dário na saída leste para o Pântano Nebuloso!']
        },
        {
          id: 'dario', name: 'Batedor Dário (Caçadores de Âmbar)', style: 'rival', x: 31, y: 13, dir: 'left',
          trainerId: 'dario',
          trainerName: 'Batedor Dário (Caçadores de Âmbar)',
          advanceChapterTo: 2,
          rewardCredits: 110,
          rewardFragments: 1,
          team: [
            { speciesId: 14, level: 5 },
            { speciesId: 10, level: 6 }
          ],
          lines: [
            'Parado aí, ajudante da Dra. Helena! Os Caçadores de Âmbar fecharam a rota para o Pântano Nebuloso!',
            'Se quiser passar para leste, vai ter que derrotar meus dinossauros!'
          ],
          afterLines: [
            'Argh! Pode passar para o Pântano Nebuloso a leste... mas nossos Tenentes e o Comandante Ignis já dominam o norte!'
          ]
        },
        {
          id: 'sign_valley', name: 'Placa do Vale', style: null, x: 22, y: 23, dir: 'down',
          lines: ['SUL: Acampamento Base · LESTE: Pântano Nebuloso (Cap. 2 — Dinossauros de Água e Planta).']
        }
      ],
      encounters: [
        { speciesId: 24, minLv: 2, maxLv: 5, weight: 22 },
        { speciesId: 10, minLv: 3, maxLv: 6, weight: 16 },
        { speciesId: 28, minLv: 3, maxLv: 6, weight: 15 },
        { speciesId: 14, minLv: 3, maxLv: 6, weight: 15 },
        { speciesId: 12, minLv: 4, maxLv: 6, weight: 10 },
        { speciesId: 26, minLv: 4, maxLv: 6, weight: 8 },
        { speciesId: 16, minLv: 4, maxLv: 6, weight: 7 },
        { speciesId: 1,  minLv: 4, maxLv: 6, weight: 4 },
        { speciesId: 4,  minLv: 4, maxLv: 6, weight: 3 }
      ]
    },

    // 3. PÂNTANO NEBULOSO (36x28 — Cap. 2)
    swamp: {
      id: 'swamp',
      name: 'Pântano Nebuloso',
      theme: 'swamp',
      spawn: { x: 2, y: 14, dir: 'right' },
      grid: parseMap([
        'TTTTTTTTTTTTTTTTTppTTTTTTTTTTTTTTTTT',
        'TssssssssssssssssppssssssssssssssssT',
        'TssjjjjjjssssssssppssssssssjjjjjjssT',
        'TssjjjjjjssppppppppppppppssjjjjjjssT',
        'TssjjjjjjssppssssssssssppssjjjjjjssT',
        'TssssssssssppsswwwwwwssppssssssssssT',
        'Tsswwwwww==ppsswwwwwwssppsssssjjjssT',
        'Tsswwwwww==ppsssssssssspppppppjjjssT',
        'TsswwwwwwssppsssssssssssssssspjjjssT',
        'TssssssssssppppppppppssssssssppssssT',
        'TssjjjjjjsssssssssppsssssssssppssssT',
        'Tssjjjjjjsswwww===pp===wwwwssppssssT',
        'Tssjjjjjjsswwww===pp===wwwwssppssssT',
        'PppppppppppsssssssppsssssssssppssssT',
        'PppppppppppsssssssppsssssssssppssssT',
        'TssssssssppppppppppppssssssssppssssT',
        'TssjjjjssppssssssssssppssssssppssssT',
        'TssjjjjssppsjjjjjjjjsppssssssppssssT',
        'TssjjjjssppsjjjjjjjjsppppppppppssssT',
        'TssssssssppsjjjjjjjjsssssssssssssssT',
        'Tsswwwwssppssssssssssss!sssssjjjjssT',
        'TsswwwwssppppppppppppppssssssjjjjssT',
        'TssssssssssssssssssssppssssssjjjjssT',
        'TssssssssjjjjjjssssssppssssssssssssT',
        'TssssssssjjjjjjssssssppssssssssssssT',
        'TssssssssssssssssssssssssssssssssssT',
        'TssssssssssssssssssssssssssssssssssT',
        'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT'
      ]),
      warps: [
        { x: 0, y: 13, targetMap: 'valley', tx: 34, ty: 13 },
        { x: 0, y: 14, targetMap: 'valley', tx: 34, ty: 14 },
        {
          x: 17, y: 0, targetMap: 'canyon', tx: 17, ty: 26,
          reqChapter: 3,
          blockSpeaker: 'Guardião Silva',
          blockText: 'Alto lá, jovem explorador! As escarpas do Cânion de Âmbar são perigosas. Vença meu teste aqui no altar norte do Pântano para receber a Autorização de Trilha!'
        },
        {
          x: 18, y: 0, targetMap: 'canyon', tx: 18, ty: 26,
          reqChapter: 3,
          blockSpeaker: 'Guardião Silva',
          blockText: 'Alto lá, jovem explorador! As escarpas do Cânion de Âmbar são perigosas. Vença meu teste aqui no altar norte do Pântano para receber a Autorização de Trilha!'
        }
      ],
      npcs: [
        {
          id: 'otavio', name: 'Pesquisador Otávio', style: 'nurse', x: 9, y: 15, dir: 'up',
          action: 'heal',
          lines: [
            'Que neblina densa! Os sensores hidrotermais mostram que a extração de âmbar ao norte está aquecendo as águas do Pântano.',
            'Restaurei o vigor da sua equipe! Suba as passarelas e fale com o Guardião Silva para obter a Autorização de Trilha.'
          ]
        },
        {
          id: 'mara', name: 'Batedora Mara (Caçadores de Âmbar)', style: 'rival', x: 18, y: 10, dir: 'down',
          trainerId: 'mara',
          trainerName: 'Batedora Mara (Caçadores de Âmbar)',
          rewardCredits: 130,
          team: [
            { speciesId: 28, level: 6 },
            { speciesId: 14, level: 7 }
          ],
          lines: ['Essa lama toda atrasou nossa patrulha! Não vou deixar você chegar ao Cânion antes de nós!'],
          afterLines: ['Droga! O Guardião Silva logo ao norte também não nos deixou subir sem a tal Autorização...']
        },
        {
          id: 'bento', name: 'Pescador Bento', style: 'merchant', x: 24, y: 20, dir: 'up',
          questId: 'q_swamp_alpha',
          lines: []
        },
        {
          id: 'swamp_wild_alpha', name: 'Espinossauro Agitado', style: null, dinoSpeciesId: 19, x: 29, y: 8, dir: 'left',
          wildQuestTarget: 'q_swamp_alpha',
          lines: ['GRAAAWWR! O Espinossauro Jovem agitado pelas vibrações da cratera avança sobre você!']
        },
        {
          id: 'silva', name: 'Guardião Silva', style: 'guardian', x: 17, y: 2, dir: 'down',
          trainerId: 'silva',
          isBoss: true,
          trainerName: 'Guardião Silva',
          advanceChapterTo: 3,
          rewardCredits: 240,
          rewardFragments: 1,
          team: [
            { speciesId: 28, level: 7 },
            { speciesId: 16, level: 8 },
            { speciesId: 8,  level: 9 }
          ],
          lines: [
            'Sou Silva, Guardião do Pântano Nebuloso. Protejo a passagem para o Cânion de Âmbar.',
            'Mostre-me que você e seus dinossauros têm harmonia suficiente para enfrentar os perigos das terras altas!'
          ],
          afterLines: [
            'Bela demonstração! Entreguei a você a Autorização de Trilha. Siga ao norte para o Cânion de Âmbar!'
          ]
        },
        {
          id: 'sign_swamp', name: 'Placa do Pântano', style: null, x: 23, y: 20, dir: 'down',
          lines: ['OESTE: Vale da Samambaia · NORTE: Cânion de Âmbar (Requer Autorização de Trilha do Guardião Silva).']
        }
      ],
      encounters: [
        { speciesId: 7,  minLv: 5, maxLv: 7, weight: 18 },
        { speciesId: 28, minLv: 5, maxLv: 8, weight: 20 },
        { speciesId: 24, minLv: 5, maxLv: 8, weight: 16 },
        { speciesId: 16, minLv: 6, maxLv: 8, weight: 14 },
        { speciesId: 18, minLv: 6, maxLv: 8, weight: 12 },
        { speciesId: 1,  minLv: 5, maxLv: 7, weight: 10 },
        { speciesId: 8,  minLv: 8, maxLv: 9, weight: 10 }
      ]
    },

    // 4. CÂNION DE ÂMBAR (36x28 — Cap. 3)
    canyon: {
      id: 'canyon',
      name: 'Cânion de Âmbar',
      theme: 'canyon',
      spawn: { x: 17, y: 25, dir: 'up' },
      grid: parseMap([
        '####################################',
        '#,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,#',
        '#,,A,,,mmmmmm,,,,RR,,,,mmmmmm,,,A,,#',
        '#,,,,,,mmmmmm,,,,,,,,,,mmmmmm,,,,,,#',
        '#,,R,,,mmmmmm,,pppppp,,mmmmmm,,,R,,#',
        '#,,,,,,,,,,,,,,p,,,,p,,,,,,,,,,,,,,#',
        '#,,,,,pppppppppp,,,,pppppppppp,,,,,#',
        '#,,,,,p,,,,,,,,,,,,,,,,,,,,,,p,,,,,#',
        '#,,A,,p,,,R,,,,,,pp,,,,,,R,,,p,,A,,#',
        '#,,,,,p,,,,,,,,,,pp,,,,,,,,,,p,,,,,#',
        '#,,,,,p,,,mmmm,,,pp,,,mmmm,,,p,,,,,#',
        '#,,,,,p,,,mmmm,,,pp,,,mmmm,,,p,,,,,#',
        '#,,,,,pppppppppppppppppppppppp,,,,,#',
        '#,,,,,,,,,,,,,,,,pp,,,,,,,,,,,,,,,pP',
        '#,,,###,,,A,,,,,,pp,,,,,,A,,,###pppP',
        '#,,,###,,,,,,,,,,pp,,,,,,,,,,###,,,#',
        '#,,,,,,,,,mmmm,,,pp,,,mmmm,,,,,,,,,#',
        '#,,R,,,,,,mmmm,,,pp,,,mmmm,,,,,,R,,#',
        '#,,,,,,,,,mmmm,,,pp,,,mmmm,,,,,,,,,#',
        '#,,,,,,,,,,,,,,,,pp,,,,,,,,,,,,,,,,#',
        '#,,,,pppppppppppppppppppppp,,,,,,,,#',
        '#,,,,p,,,,,,,,,,,pp,,,,,,,p,,,A,,,,#',
        '#,,,,p,,,mmmm,,,,pp,,,!,,,p,,,,,,,,#',
        '#,,,,p,,,mmmm,,,,pp,,,,,,,p,,,,,,,,#',
        '#,,,,,,,,mmmm,,,,pp,,,,,,,,,,,,,,,,#',
        '#,,,,,,,,,,,,,,,,pp,,,,,,,,,,,,,,,,#',
        '#,,,,,,,,,,,,,,,,pp,,,,,,,,,,,,,,,,#',
        '#################pp#################'
      ]),
      warps: [
        { x: 17, y: 27, targetMap: 'swamp', tx: 17, ty: 1 },
        { x: 18, y: 27, targetMap: 'swamp', tx: 18, ty: 1 },
        {
          x: 35, y: 13, targetMap: 'forest', tx: 1, ty: 13,
          reqChapter: 4,
          blockSpeaker: 'Sentinela do Cânion',
          blockText: 'A passagem leste leva à Floresta Jurássica Densa! Antes de avançar, vença o Rival Leo na trilha central e conquiste o Selo Litológico com o Guardião Rocha ao norte.'
        },
        {
          x: 35, y: 14, targetMap: 'forest', tx: 1, ty: 14,
          reqChapter: 4,
          blockSpeaker: 'Sentinela do Cânion',
          blockText: 'A passagem leste leva à Floresta Jurássica Densa! Antes de avançar, vença o Rival Leo na trilha central e conquiste o Selo Litológico com o Guardião Rocha ao norte.'
        }
      ],
      npcs: [
        {
          id: 'lia', name: 'Enfermeira Lia', style: 'nurse', x: 13, y: 20, dir: 'down',
          action: 'heal',
          lines: [
            'Bem-vindo ao acampamento do Cânion de Âmbar! Aqui o ar seco exige bastante hidratação dos dinossauros.',
            'Equipe 100% curada e progresso salvo!'
          ]
        },
        {
          id: 'sofia', name: 'Arqueóloga Sofia', style: 'helena', x: 8, y: 9, dir: 'right',
          questId: 'q_lost_diaries',
          lines: []
        },
        {
          id: 'leo_canyon', name: 'Rival Leo', style: 'leo', x: 17, y: 15, dir: 'down',
          trainerId: 'leo_canyon',
          trainerName: 'Rival Leo',
          rewardCredits: 210,
          rewardFragments: 1,
          team: [
            { speciesId: 26, level: 9 },
            { speciesId: 8,  level: 9 },
            { speciesId: 5,  level: 10 }
          ],
          lines: [
            'Ei! Então a Dra. Helena também recrutou você? Sou o Leo — vim na frente rastreando os Caçadores de Âmbar!',
            'Meus filhotes já evoluíram para o estágio Jovem. Vamos ver quem está mais preparado para desafiar o Guardião Rocha!'
          ],
          afterLines: [
            'Uau, sua equipe cresceu rápido! Vou treinar pesado para a nossa revanche lá perto do vulcão. Agora vença o Guardião Rocha ao norte!'
          ]
        },
        {
          id: 'rocha', name: 'Guardião Rocha', style: 'guardian', x: 27, y: 6, dir: 'left',
          trainerId: 'rocha',
          isBoss: true,
          trainerName: 'Guardião Rocha',
          requiresTrainer: 'leo_canyon',
          requiresMsg: 'Vejo que o jovem Leo espera por você na trilha central do Cânion. Meça forças com ele primeiro e depois venha buscar o Selo Litológico!',
          advanceChapterTo: 4,
          rewardCredits: 300,
          rewardFragments: 1,
          team: [
            { speciesId: 27, level: 11 },
            { speciesId: 11, level: 11 },
            { speciesId: 13, level: 12 }
          ],
          lines: [
            'Sou o Guardião Rocha, protetor das ruínas e dos cristais ancestrais deste cânion!',
            'Os Caçadores de Âmbar montaram uma base secreta na Floresta Densa a leste. Prove que tem firmeza de rocha para detê-los!'
          ],
          afterLines: [
            'Firme como granito! Receba o Selo Litológico. A trilha leste para a Floresta Jurássica Densa está aberta!'
          ]
        },
        {
          id: 'sign_canyon', name: 'Placa do Cânion', style: null, x: 22, y: 22, dir: 'down',
          lines: ['SUL: Pântano Nebuloso · NORTE: Anfiteatro do Guardião Rocha · LESTE: Floresta Jurássica Densa (Cap. 4).']
        }
      ],
      encounters: [
        { speciesId: 10, minLv: 8,  maxLv: 10, weight: 18 },
        { speciesId: 12, minLv: 8,  maxLv: 11, weight: 18 },
        { speciesId: 26, minLv: 8,  maxLv: 11, weight: 18 },
        { speciesId: 14, minLv: 8,  maxLv: 10, weight: 14 },
        { speciesId: 2,  minLv: 9,  maxLv: 11, weight: 10 },
        { speciesId: 5,  minLv: 9,  maxLv: 11, weight: 10 },
        { speciesId: 11, minLv: 11, maxLv: 12, weight: 6 },
        { speciesId: 27, minLv: 11, maxLv: 12, weight: 6 }
      ]
    },

    // 5. FLORESTA JURÁSSICA DENSA (36x28 — Cap. 4)
    forest: {
      id: 'forest',
      name: 'Floresta Jurássica Densa',
      theme: 'forest',
      spawn: { x: 2, y: 14, dir: 'right' },
      grid: parseMap([
        'TTTTTTTTTTTTTTTTTppTTTTTTTTTTTTTTTTT',
        'TffffffffffffffffppffffffffffffffffT',
        'TfddddTTfffffffffppfffffffffTTddddfT',
        'TfddddTTfffppppppppppppppfffTTddddfT',
        'TfddddfffffpffffffffffffpfffffddddfT',
        'TfffffffffppffffffffffffppfffffffffT',
        'TffTTTTfffppffffffffffffppfffTTTTffT',
        'TffTTTTfffppppppppppppppppfffTTTTffT',
        'TfffffffffffffffppppfffffffffffffffT',
        'TffddddddfffffffppppfffffffddddddffT',
        'TffddddddffffffffppffffffffddddddffT',
        'TffddddddfffTTTffppffTTTfffddddddffT',
        'TfffffffffffTTTffppffTTTfffffffffffT',
        'PppppppppppppppppppffffffffffffffffT',
        'PppppppppppppppppppfffdddddddffffffT',
        'TffffffpfffffffffppfffdddddddffffffT',
        'TffffffpfffffffffppfffdddddddffffffT',
        'TffffffppppppppppppffffffffffffffffT',
        'TffddddddffffffffppffffffffddddddffT',
        'TffddddddffffffffppffffffffddddddffT',
        'Tffddddddffffffffppfff!ffffddddddffT',
        'TffffffffffffffffppffffffffffffffffT',
        'TffffTTTffffffffppppffffffffTTTffffT',
        'TffffTTTfffddddffffffffddddfTTTffffT',
        'TffffffffffddddffffffffddddffffffffT',
        'TffffffffffffffffffffffffffffffffffT',
        'TffffffffffffffffffffffffffffffffffT',
        'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT'
      ]),
      warps: [
        { x: 0, y: 13, targetMap: 'canyon', tx: 34, ty: 13 },
        { x: 0, y: 14, targetMap: 'canyon', tx: 34, ty: 14 },
        {
          x: 17, y: 0, targetMap: 'volcano', tx: 17, ty: 26,
          reqChapter: 5,
          blockSpeaker: 'Alerta de Expedição',
          blockText: 'Você não pode deixar a Floresta ainda! Derrote os Tenentes Lira e Vex e resgate o filhote raro roubado na clareira norte!'
        },
        {
          x: 18, y: 0, targetMap: 'volcano', tx: 18, ty: 26,
          reqChapter: 5,
          blockSpeaker: 'Alerta de Expedição',
          blockText: 'Você não pode deixar a Floresta ainda! Derrote os Tenentes Lira e Vex e resgate o filhote raro roubado na clareira norte!'
        }
      ],
      npcs: [
        {
          id: 'clara', name: 'Bióloga Clara', style: 'nurse', x: 7, y: 16, dir: 'up',
          action: 'heal',
          lines: [
            'Ainda bem que você chegou! Os Tenentes Lira e Vex montaram guarda na clareira norte com o filhote ancestral roubado do laboratório!',
            'Curei todos os seus dinossauros. Derrote os dois Tenentes e resgate o filhote antes de subir ao Desfiladeiro!'
          ]
        },
        {
          id: 'lira', name: 'Tenente Lira (Caçadores de Âmbar)', style: 'rival', x: 15, y: 7, dir: 'down',
          trainerId: 'lira',
          trainerName: 'Tenente Lira (Caçadores de Âmbar)',
          rewardCredits: 260,
          rewardFragments: 1,
          team: [
            { speciesId: 25, level: 12 },
            { speciesId: 19, level: 13 },
            { speciesId: 15, level: 13 }
          ],
          lines: [
            'Intruso na Base da Floresta! Eu sou a Tenente Lira — minhas asas rápidas vão cortar seu avanço aqui mesmo!'
          ],
          afterLines: [
            'Como perdeu minha formação aérea?! Vex, não deixe que toquem na cápsula de âmbar!'
          ]
        },
        {
          id: 'vex', name: 'Tenente Vex (Caçadores de Âmbar)', style: 'rival', x: 20, y: 7, dir: 'down',
          trainerId: 'vex',
          trainerName: 'Tenente Vex (Caçadores de Âmbar)',
          rewardCredits: 280,
          rewardFragments: 1,
          team: [
            { speciesId: 2,  level: 12 },
            { speciesId: 22, level: 13 },
            { speciesId: 13, level: 14 }
          ],
          lines: [
            'Sou o Tenente Vex! Este filhote raro será entregue ao Comandante Ignis na cratera. Prepare-se para ser esmagado!'
          ],
          afterLines: [
            'Impossível... recuar para o Desfiladeiro Vulcânico! O Comandante Ignis dará um fim em você!'
          ]
        },
        {
          id: 'stolen_pod', name: 'Cápsula do Filhote Roubado', style: null, dinoSpeciesId: 30, x: 17, y: 4, dir: 'down',
          action: 'rescue_pod',
          lines: []
        },
        {
          id: 'sign_forest', name: 'Placa da Floresta', style: null, x: 22, y: 20, dir: 'down',
          lines: ['OESTE: Cânion de Âmbar · CLAREIRA NORTE: Base Avançada dos Caçadores e passagem para o Desfiladeiro Vulcânico.']
        }
      ],
      encounters: [
        { speciesId: 2,  minLv: 11, maxLv: 13, weight: 16 },
        { speciesId: 5,  minLv: 11, maxLv: 13, weight: 16 },
        { speciesId: 8,  minLv: 11, maxLv: 13, weight: 16 },
        { speciesId: 19, minLv: 11, maxLv: 14, weight: 14 },
        { speciesId: 22, minLv: 11, maxLv: 14, weight: 12 },
        { speciesId: 25, minLv: 11, maxLv: 14, weight: 12 },
        { speciesId: 16, minLv: 10, maxLv: 12, weight: 8 },
        { speciesId: 21, minLv: 10, maxLv: 12, weight: 6 }
      ]
    },

    // 6. DESFILADEIRO VULCÂNICO (36x28 — Cap. 5)
    volcano: {
      id: 'volcano',
      name: 'Desfiladeiro Vulcânico',
      theme: 'volcano',
      spawn: { x: 17, y: 25, dir: 'up' },
      grid: parseMap([
        '#################pp#################',
        '#LLLLL___________pp___________LLLLL#',
        '#LLLL________pppppppppp________LLLL#',
        '#LLL___vvvv__p________p__vvvv___LLL#',
        '#LL____vvvv__p________p__vvvv____LL#',
        '#L_____vvvv__pppppppppp__vvvv_____L#',
        '#_________________pp_______________#',
        '#LLLLLLLLLLLLbbb__pp__bbbLLLLLLLLLL#',
        '#LLLLLLLLLLLLbbb__pp__bbbLLLLLLLLLL#',
        '#____________p____pp____p__________#',
        '#___vvvvvv___pppppppppppp___vvvv___#',
        '#___vvvvvv________pp________vvvv___#',
        '#___vvvvvv________pp________vvvv___#',
        '#_________________pp_______________#',
        '#____pppppppppppppppppppppppp______#',
        '#____p____________pp________p______#',
        '#____p___LLLLL____pp___LLLL_p______#',
        '#____p___LLLLL____pp___LLLL_p______#',
        '#________LLLLL____pp___LLLL________#',
        '#_________________pp_______________#',
        '#___vvvvvv________pp___!___vvvvvv__#',
        '#___vvvvvv________pp_______vvvvvv__#',
        '#___vvvvvv___pppppppppp____vvvvvv__#',
        '#____________p________p____________#',
        '#____________p________p____________#',
        '#_________________pp_______________#',
        '#_________________pp_______________#',
        '#################pp#################'
      ]),
      warps: [
        { x: 17, y: 27, targetMap: 'forest', tx: 17, ty: 1 },
        { x: 18, y: 27, targetMap: 'forest', tx: 18, ty: 1 },
        {
          x: 17, y: 0, targetMap: 'sanctuary', tx: 16, ty: 24,
          reqChapter: 6,
          blockSpeaker: 'Comandante Ignis',
          blockText: 'O portão para o Santuário da Cratera está sob controle dos Caçadores de Âmbar! Vença o Rival Leo e derrote o Comandante Ignis primeiro!'
        },
        {
          x: 18, y: 0, targetMap: 'sanctuary', tx: 17, ty: 24,
          reqChapter: 6,
          blockSpeaker: 'Comandante Ignis',
          blockText: 'O portão para o Santuário da Cratera está sob controle dos Caçadores de Âmbar! Vença o Rival Leo e derrote o Comandante Ignis primeiro!'
        }
      ],
      npcs: [
        {
          id: 'marco', name: 'Médico Marco', style: 'nurse', x: 13, y: 23, dir: 'right',
          action: 'heal',
          lines: [
            'Este é o último abrigo antes da cratera! Tanto o Rival Leo quanto o Comandante Ignis estão logo adiante.',
            'Pronto! Sua equipe está 100% restaurada para as batalhas decisivas.'
          ]
        },
        {
          id: 'leo_volcano', name: 'Rival Leo (Revanche)', style: 'leo', x: 17, y: 14, dir: 'down',
          trainerId: 'leo_volcano',
          trainerName: 'Rival Leo',
          rewardCredits: 360,
          rewardFragments: 1,
          team: [
            { speciesId: 27, level: 15 },
            { speciesId: 9,  level: 15 },
            { speciesId: 6,  level: 16 }
          ],
          lines: [
            'Sabia que você chegaria até aqui! Meus companheiros atingiram a forma Adulta treinando nas encostas de basalto.',
            'Quem vencer agora terá a honra de enfrentar o Comandante Ignis e salvar o Santuário da Cratera!'
          ],
          afterLines: [
            'Que batalha memorável! Você merece liderar o ataque final. Vá em frente e detenha o Comandante Ignis!'
          ]
        },
        {
          id: 'ignis', name: 'Comandante Ignis', style: 'leader', x: 17, y: 3, dir: 'down',
          trainerId: 'ignis',
          isBoss: true,
          trainerName: 'Comandante Ignis',
          requiresTrainer: 'leo_volcano',
          requiresMsg: ' O jovem Leo está esperando por você na passarela central do Desfiladeiro! Resolva seu duelo com ele antes de me desafiar.',
          advanceChapterTo: 6,
          grantBadgeIgnis: true,
          rewardCredits: 550,
          rewardFragments: 2,
          team: [
            { speciesId: 15, level: 16 },
            { speciesId: 13, level: 16 },
            { speciesId: 20, level: 17 },
            { speciesId: 6,  level: 18 }
          ],
          lines: [
            'Sou o Comandante Ignis! Com a energia dos cristais da cratera, os Caçadores de Âmbar comandarão todos os Alfas da Ilha Pangeia!',
            'Mas o T-Rex Alfa Guardião no Santuário logo atrás de mim perdeu o controle... Vença minha elite se acha que pode acalmá-lo!'
          ],
          afterLines: [
            'Você superou toda a minha equipe... Desliguei nossas perfuratrizes! Entre no Santuário ao norte e acalme o T-Rex Alfa Guardião!'
          ]
        },
        {
          id: 'sign_volcano', name: 'Placa Vulcânica', style: null, x: 23, y: 20, dir: 'down',
          lines: ['SUL: Floresta Jurássica Densa · NORTE: Comandante Ignis e entrada para o Santuário da Cratera (Cap. 6).']
        }
      ],
      encounters: [
        { speciesId: 15, minLv: 14, maxLv: 17, weight: 16 },
        { speciesId: 13, minLv: 14, maxLv: 17, weight: 16 },
        { speciesId: 27, minLv: 14, maxLv: 17, weight: 15 },
        { speciesId: 11, minLv: 14, maxLv: 17, weight: 14 },
        { speciesId: 25, minLv: 14, maxLv: 16, weight: 12 },
        { speciesId: 17, minLv: 15, maxLv: 17, weight: 10 },
        { speciesId: 6,  minLv: 15, maxLv: 17, weight: 9 },
        { speciesId: 9,  minLv: 15, maxLv: 17, weight: 8 }
      ]
    },

    // 7. SANTUÁRIO DA CRATERA (34x26 — Cap. 6 & Pós-Jogo)
    sanctuary: {
      id: 'sanctuary',
      name: 'Santuário da Cratera',
      theme: 'sanctuary',
      spawn: { x: 16, y: 23, dir: 'up' },
      grid: parseMap([
        '##################################',
        '#qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq#',
        '#qqAqqqRqqqqqqppppppqqqqqqRqqqAqq#',
        '#qqqqqqqqqqqqqpqqqqpqqqqqqqqqqqqq#',
        '#qqaaaaqqqAqqqpqqqqpqqqAqqqaaaaqq#',
        '#qqaaaaqqqqqqqppppppqqqqqqqaaaaqq#',
        '#qqaaaaqqqqqqqqqppqqqqqqqqqaaaaqq#',
        '#qqqqqqqq~~~~qqqppqqq~~~~qqqqqqqq#',
        '#qqqqqqqq~~~~qqqppqqq~~~~qqqqqqqq#',
        '#qqRqqqqq~~~~===pp===~~~~qqqqqRqq#',
        '#qqqqqqqqqqqqqqqppqqqqqqqqqqqqqqq#',
        '#qqqqaaaaqqqqqqqppqqqqqqqaaaaqqqq#',
        '#qqqqaaaaqqqAqqqppqqqAqqqaaaaqqqq#',
        '#qqqqaaaaqqqqqqqppqqqqqqqaaaaqqqq#',
        '#qqqqqqqqqqqqppppppppqqqqqqqqqqqq#',
        '#qq~~~~qqqqqqpqqqqqqpqqqqqq~~~~qq#',
        '#qq~~~~qqqqqqpqqqqqqpqqqqqq~~~~qq#',
        '#qq~~~~qqqqqqppppppppqqqqqq~~~~qq#',
        '#qqqqqqqqqqqqqqqppqqqqqqqqqqqqqqq#',
        '#qqaaaaqqqRqqqqqppqqqqqRqqqaaaaqq#',
        '#qqaaaaqqqqqqqqqppqqqqqqqqqaaaaqq#',
        '#qqaaaaqqqqqqqqqppqq!qqqqqqaaaaqq#',
        '#qqqqqqqqqqqqqqqppqqqqqqqqqqqqqqq#',
        '#qqAqqqqqqqqqqqqppqqqqqqqqqqqqAqq#',
        '#qqqqqqqqqqqqqqqppqqqqqqqqqqqqqqq#',
        '################pp################'
      ]),
      warps: [
        { x: 16, y: 25, targetMap: 'volcano', tx: 17, ty: 1 },
        { x: 17, y: 25, targetMap: 'volcano', tx: 18, ty: 1 }
      ],
      npcs: [
        {
          id: 'helena_sanctuary', name: 'Dra. Helena', style: 'helena', x: 14, y: 21, dir: 'right',
          action: 'heal',
          lines: [
            'Conseguimos chegar ao lendário Santuário da Cratera! Olhe como o âmbar puro mantém uma flora pré-histórica intacta aqui dentro.',
            'Restaurei toda a sua equipe! Suba ao altar central e acalme o T-Rex Alfa Guardião para salvar a Ilha Pangeia!'
          ]
        },
        {
          id: 'guardian_trex', name: 'T-Rex Alfa Guardião', style: null, dinoSpeciesId: 23, isBoss: true, x: 16, y: 5, dir: 'down',
          action: 'guardian_trex',
          lines: []
        },
        {
          id: 'sign_sanctuary', name: 'Monólito do Santuário', style: null, x: 20, y: 21, dir: 'down',
          lines: ['SANTUÁRIO DA CRATERA: Lar do T-Rex Alfa Guardião e refúgio das espécies Alfas e variantes cromáticas ✦ mais raras da ilha.']
        }
      ],
      // Encontros de nível alto (especialmente recompensadores no Pós-Jogo!)
      encounters: [
        { speciesId: 3,  minLv: 17, maxLv: 20, weight: 14 },
        { speciesId: 6,  minLv: 17, maxLv: 20, weight: 14 },
        { speciesId: 9,  minLv: 17, maxLv: 20, weight: 14 },
        { speciesId: 17, minLv: 17, maxLv: 21, weight: 13 },
        { speciesId: 20, minLv: 18, maxLv: 21, weight: 13 },
        { speciesId: 23, minLv: 18, maxLv: 22, weight: 12 },
        { speciesId: 30, minLv: 14, maxLv: 17, weight: 10 },
        { speciesId: 31, minLv: 19, maxLv: 22, weight: 10 }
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
      variant: variant || null,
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
      version: 3,
      worldVersion: 3,
      started: false,
      mapId: 'camp',
      player: { x: 15, y: 11, dir: 'down' },
      credits: 150,
      fragments: 0,
      collectedFossils: [],
      journalsRead: [],
      sideQuests: {}, // { [questId]: 'active' | 'done' }
      swampAlphaCalmed: false,
      podRescued: false,
      guardianCalmed: false,
      storyAct: 1, // Capítulos 1..6 e 7 = Pós-Jogo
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
      dexVariants: {},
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

  function advanceStoryAct(targetChapter) {
    if (targetChapter > state.storyAct) {
      state.storyAct = targetChapter;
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

  // Retrocompatibilidade total com saves v1/v2 de mapas antigos (incluindo 'plateau' -> 'canyon')
  function migrateLoadedState(parsed) {
    const base = createFreshState();
    const mappedMapId = parsed.mapId === 'plateau' ? 'canyon' : (MAPS[parsed.mapId] ? parsed.mapId : 'camp');
    const isLegacyWorld = !parsed.worldVersion || parsed.worldVersion < 3;
    const mapDef = MAPS[mappedMapId];

    let chapter = typeof parsed.storyAct === 'number' ? parsed.storyAct : 1;
    if (isLegacyWorld) {
      if (parsed.storyCompleted || parsed.badgeIgnis) chapter = 6; // permite jogar o novo Santuário da Cratera!
      else if (parsed.storyAct === 3) chapter = 5;
      else if (parsed.storyAct === 2) chapter = 2;
    }

    let playerPos = parsed.player;
    const outOfBounds = !playerPos ||
      playerPos.y < 0 || playerPos.y >= mapDef.grid.length ||
      playerPos.x < 0 || playerPos.x >= mapDef.grid[0].length ||
      SOLID_TILES.has(mapDef.grid[playerPos.y][playerPos.x]);

    if (isLegacyWorld || outOfBounds) {
      playerPos = { ...mapDef.spawn };
    }

    const merged = {
      ...base,
      ...parsed,
      version: 3,
      worldVersion: 3,
      mapId: mappedMapId,
      player: playerPos,
      bag: { ...base.bag, ...(parsed.bag || {}) },
      dexVariants: parsed.dexVariants || {},
      collectedFossils: Array.isArray(parsed.collectedFossils) ? parsed.collectedFossils : [],
      journalsRead: Array.isArray(parsed.journalsRead) ? parsed.journalsRead : [],
      sideQuests: parsed.sideQuests && typeof parsed.sideQuests === 'object' ? parsed.sideQuests : {},
      swampAlphaCalmed: Boolean(parsed.swampAlphaCalmed),
      podRescued: Boolean(parsed.podRescued),
      guardianCalmed: Boolean(parsed.guardianCalmed),
      fragments: typeof parsed.fragments === 'number' ? parsed.fragments : 0,
      storyAct: chapter,
      storyCompleted: Boolean(parsed.guardianCalmed),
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
    if (!MAPS[data.mapId] && data.mapId !== 'plateau') return false;
    if (!Array.isArray(data.party) || data.party.length === 0) return false;
    if (!data.player || typeof data.player.x !== 'number' || typeof data.player.y !== 'number') return false;
    for (const d of data.party) {
      if (!SPECIES_MAP[d.speciesId] || typeof d.level !== 'number') return false;
    }
    return true;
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
    onComplete: null
  };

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

  function getChapterInfo() {
    return CHAPTERS.find((c) => c.num === state.storyAct) || CHAPTERS[0];
  }

  function updateTopHud() {
    document.getElementById('hud-area').textContent = MAPS[state.mapId]?.name || 'DinoDex';
    document.getElementById('hud-credits').textContent = `${state.credits} CR`;
    document.getElementById('hud-fragments').textContent = `◆ ${state.fragments} Frag.`;
    document.getElementById('hud-badge').classList.toggle('hidden', !state.badgeIgnis);

    const ch = state.started
      ? getChapterInfo()
      : { act: 'Cap. 1', goal: 'Escolha seu primeiro filhote com a Dra. Helena na Ilha Pangeia.' };
    document.getElementById('objective-act').textContent = ch.act;
    document.getElementById('objective-text').textContent = ch.goal;

    const doneQuests = Object.values(state.sideQuests || {}).filter((s) => s === 'done').length;
    const activeQuests = Object.values(state.sideQuests || {}).filter((s) => s === 'active').length;
    const sidePill = document.getElementById('objective-side-pill');
    if (sidePill) {
      sidePill.textContent = activeQuests > 0
        ? `${activeQuests} ativa · ${doneQuests}/${SIDE_QUESTS.length} Missões`
        : `${doneQuests}/${SIDE_QUESTS.length} Missões`;
    }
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

  function getMapJournals() {
    return WORLD_JOURNALS.filter((j) => j.mapId === state.mapId);
  }

  function getVisibleMapNpcs(map) {
    return map.npcs.filter((n) => {
      if (n.wildQuestTarget === 'q_swamp_alpha' && state.swampAlphaCalmed) return false;
      if (n.action === 'rescue_pod' && state.podRescued) return false;
      if (n.action === 'guardian_trex' && state.guardianCalmed) return false;
      return true;
    });
  }

  function collectFossil(fossil) {
    state.collectedFossils.push(fossil.id);
    state.fragments += 1;
    Sound.fossil();
    updateTopHud();
    saveGame(true);
    showToast(`◆ Fragmento de Âmbar encontrado! (${state.fragments}/${FOSSIL_COST})`);
  }

  function readJournal(journal) {
    const isNew = !state.journalsRead.includes(journal.id);
    if (isNew) {
      state.journalsRead.push(journal.id);
      state.credits += 40;
      Sound.fossil();
      updateTopHud();
      saveGame(true);
    } else {
      Sound.ui();
    }
    const extra = isNew
      ? [`[Registrado no Caderno de Jornada! +40 CR · Diários lidos: ${state.journalsRead.length}/${WORLD_JOURNALS.length}]`]
      : [];
    startDialogue(journal.title, [...journal.pages, ...extra]);
  }

  // Lógica das 4 Missões Secundárias Opcionais
  function handleSideQuestNpc(npc) {
    const qid = npc.questId;
    const status = state.sideQuests[qid] || 'available';

    if (qid === 'q_gentle_giant') {
      const hasGiant = [10, 11, 16, 17].some((id) => state.dexCaught.includes(id));
      if (status === 'done') {
        startDialogue(npc.name, ['Que alegria ver herbívoros majestosos catalogados na sua DinoDex! Cuide bem deles.']);
      } else if (hasGiant) {
        state.sideQuests[qid] = 'done';
        state.bag.amberGold += 2;
        state.credits += 150;
        Sound.victory();
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          'Incrível! Você registrou um grande herbívoro pré-histórico na sua DinoDex!',
          'Missão "Gigante Gentil" concluída! Receba 2 Âmbares Dourados e 150 CR como agradecimento.'
        ]);
      } else {
        state.sideQuests[qid] = 'active';
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          'Sou fascinado pelos gigantes pacíficos da Ilha Pangeia! Quero estudar um Estegossauro ou um Braquiossauro.',
          'Missão Secundária ativada: capture um Estegossauro ou Braquiossauro no Vale/Pântano e volte para me mostrar!'
        ]);
      }
      return;
    }

    if (qid === 'q_amber_samples') {
      if (status === 'done') {
        startDialogue(npc.name, ['As inclusões vegetais naqueles fragmentos revelaram pólens de milhões de anos! Muito obrigada!']);
      } else if (status === 'active' && state.fragments >= 2) {
        state.fragments -= 2;
        state.sideQuests[qid] = 'done';
        state.bag.amberGold += 3;
        state.bag.superPotion += 2;
        state.credits += 200;
        Sound.victory();
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          'Perfeito! Esses 2 Fragmentos de Âmbar contêm esporos de samambaias extintas!',
          'Missão "Amostras Brilhantes" concluída! Receba 3 Âmbares Dourados, 2 Super Poções e 200 CR!'
        ]);
      } else {
        state.sideQuests[qid] = 'active';
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          'Estou pesquisando sementes fossilizadas em cristais de resina! Preciso de 2 Fragmentos de Âmbar.',
          `Você tem ◆ ${state.fragments}/2 no momento. Quando tiver 2 fragmentos sobrando, traga para mim!`
        ]);
      }
      return;
    }

    if (qid === 'q_swamp_alpha') {
      if (status === 'done') {
        startDialogue(npc.name, ['As águas do Pântano voltaram à calmaria! Os cardumes até retornaram às pontes.']);
      } else if (state.swampAlphaCalmed) {
        state.sideQuests[qid] = 'done';
        state.fragments += 2;
        state.credits += 220;
        Sound.victory();
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          'Você acalmou aquele Espinossauro furioso na margem nordeste! Você salvou nosso posto de pesca!',
          'Missão "Predador das Águas" concluída! Receba ◆ 2 Fragmentos de Âmbar e 220 CR!'
        ]);
      } else {
        state.sideQuests[qid] = 'active';
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          'Socorro, explorador! Um Espinossauro agitado bloqueou o pesqueiro a nordeste daqui (perto dos juncos superiores)!',
          'Missão Secundária ativada: enfrente o Espinossauro Agitado a nordeste e volte para receber sua recompensa!'
        ]);
      }
      return;
    }

    if (qid === 'q_lost_diaries') {
      if (status === 'done') {
        startDialogue(npc.name, [`Graças a você recuperamos a memória das expedições antigas (${state.journalsRead.length}/${WORLD_JOURNALS.length} diários lidos)!`]);
      } else if (state.journalsRead.length >= 4) {
        state.sideQuests[qid] = 'done';
        state.fragments += 3;
        state.bag.amberGold += 2;
        state.credits += 250;
        Sound.victory();
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          `Maravilha! Você já catalogou ${state.journalsRead.length} Diários de Expedição pela Ilha Pangeia!`,
          'Missão "Memórias de Pangeia" concluída! Receba ◆ 3 Fragmentos de Âmbar, 2 Âmbares Dourados e 250 CR!'
        ]);
      } else {
        state.sideQuests[qid] = 'active';
        updateTopHud();
        saveGame(true);
        startDialogue(npc.name, [
          'Antigos pesquisadores deixaram Diários de Expedição em pedestais pelos 7 biomas da ilha.',
          `Missão Secundária ativada: encontre e leia pelo menos 4 Diários (você leu ${state.journalsRead.length}/4) e volte aqui!`
        ]);
      }
    }
  }

  function interactFacing() {
    const map = MAPS[state.mapId];
    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offsets[state.player.dir] || [0, 1];
    const tx = state.player.x + dx;
    const ty = state.player.y + dy;

    const fossil = getActiveMapFossils().find((f) => f.x === tx && f.y === ty);
    if (fossil) {
      collectFossil(fossil);
      return;
    }

    const journal = getMapJournals().find((j) => j.x === tx && j.y === ty);
    if (journal) {
      readJournal(journal);
      return;
    }

    if (map.grid[ty] && map.grid[ty][tx] === 18) {
      openLabModal();
      return;
    }

    const npc = getVisibleMapNpcs(map).find((n) => n.x === tx && n.y === ty);
    if (!npc) return;

    const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
    if (npc.style) npc.dir = opposite[state.player.dir];

    if (npc.questId) {
      handleSideQuestNpc(npc);
      return;
    }

    if (npc.wildQuestTarget === 'q_swamp_alpha') {
      if (!state.sideQuests.q_swamp_alpha) state.sideQuests.q_swamp_alpha = 'active';
      startDialogue(npc.name, npc.lines, () => {
        triggerBattle({
          kind: 'wild',
          onWinFlag: 'swampAlpha',
          enemyTeam: [createDinoInstance(19, 10)]
        });
      });
      return;
    }

    if (npc.action === 'rescue_pod') {
      const defeatedBoth = state.defeatedTrainers.includes('lira') && state.defeatedTrainers.includes('vex');
      if (!defeatedBoth) {
        startDialogue('Cápsula Trancada', [
          'A cápsula de contenção está protegida pelos códigos dos Tenentes Lira e Vex! Derrote ambos logo abaixo primeiro.'
        ]);
        return;
      }
      state.podRescued = true;
      state.fragments += 1;
      const rescued = createDinoInstance(30, 10);
      markCaught(30);
      const dest = state.party.length < 6
        ? (state.party.push(rescued), 'se juntou à sua equipe ativa!')
        : (state.storage.push(rescued), 'foi enviado em segurança ao Cercado do Acampamento!');
      advanceStoryAct(5);
      Sound.evolve();
      updateTopHud();
      saveGame(true);
      startDialogue('Resgate Concluído!', [
        `Você abriu a cápsula e libertou o raro Quetzalcoatlus Filhote (Nv.10)! Ele ${dest}`,
        'Você também recuperou ◆ 1 Fragmento de Âmbar! O caminho norte para o Desfiladeiro Vulcânico (Capítulo 5) está liberado!'
      ]);
      return;
    }

    if (npc.action === 'guardian_trex') {
      startDialogue('T-Rex Alfa Guardião', [
        'ROOOAAAR!! O colossal T-Rex Alfa Guardião do Santuário ergue a cabeça, ainda agitado pelos tremores recentes da cratera!',
        'Vença-o em um combate honrado para acalmar seu espírito ancestral e restaurar a paz na Ilha Pangeia!'
      ], () => {
        triggerBattle({
          kind: 'trainer',
          trainerId: 'guardian_trex',
          trainerName: 'Guardião Ancestral do Santuário',
          isFinalGuardian: true,
          rewardCredits: 600,
          rewardFragments: 2,
          enemyTeam: [createDinoInstance(23, 20)]
        });
      });
      return;
    }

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
      const ch = getChapterInfo();
      const lines = [
        `Progresso na Ilha Pangeia: ${ch.title}. DinoDex: ${state.dexCaught.length}/${SPECIES_LIST.length} estágios (${speciesCaught}/${TOTAL_SPECIES_COUNT} espécies).`,
        state.fragments >= FOSSIL_COST
          ? `Você trouxe ◆ ${state.fragments} Fragmentos de Âmbar! Vamos abrir o Laboratório para reviver um fóssil raro!`
          : `Você possui ◆ ${state.fragments}/${FOSSIL_COST} Fragmentos de Âmbar. Colete cristais pelos 7 mapas ou conclua missões secundárias para reviver fósseis!`
      ];
      startDialogue(npc.name, lines, () => openLabModal());
      return;
    }
    if (npc.trainerId) {
      if (npc.requiresTrainer && !state.defeatedTrainers.includes(npc.requiresTrainer)) {
        startDialogue(npc.name, [npc.requiresMsg]);
        return;
      }
      const alreadyWon = state.defeatedTrainers.includes(npc.trainerId);
      const intro = alreadyWon ? npc.afterLines : npc.lines;
      startDialogue(npc.name, intro, () => {
        if (!alreadyWon || (npc.isBoss && state.storyCompleted)) {
          triggerBattle({
            kind: 'trainer',
            trainerId: npc.trainerId,
            trainerName: npc.trainerName,
            isBoss: Boolean(npc.isBoss),
            grantBadgeIgnis: Boolean(npc.grantBadgeIgnis),
            rewardCredits: npc.rewardCredits,
            rewardFragments: npc.rewardFragments || 0,
            advanceChapterTo: npc.advanceChapterTo || null,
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
    if (getVisibleMapNpcs(map).some((n) => n.x === nx && n.y === ny)) return;
    if (getMapJournals().some((j) => j.x === nx && j.y === ny)) return;

    // Verifica bloqueio narrativo antes de pisar no portal
    const blockedWarp = map.warps.find((w) => w.x === nx && w.y === ny && w.reqChapter && state.storyAct < w.reqChapter);
    if (blockedWarp) {
      moveState.heldDirs = [];
      Sound.back();
      startDialogue(blockedWarp.blockSpeaker || 'Passagem Bloqueada', [blockedWarp.blockText]);
      return;
    }

    moveState.moving = true;
    moveState.fromX = state.player.x;
    moveState.fromY = state.player.y;
    moveState.toX = nx;
    moveState.toY = ny;
    moveState.progress = 0;
    moveState.stepCount += 1;
    companion.begin(moveState.fromX, moveState.fromY);
  }

  function finishStep() {
    state.player.x = moveState.toX;
    state.player.y = moveState.toY;
    moveState.moving = false;
    state.steps += 1;
    companion.end();

    const fossil = getActiveMapFossils().find((f) => f.x === state.player.x && f.y === state.player.y);
    if (fossil) collectFossil(fossil);

    const map = MAPS[state.mapId];
    const warp = map.warps.find((w) => w.x === state.player.x && w.y === state.player.y);
    if (warp) {
      state.mapId = warp.targetMap;
      state.player.x = warp.tx;
      state.player.y = warp.ty;
      moveState.heldDirs = [];
      companion.reset(state.mapId, state.player.x, state.player.y);
      camera.snap = true;
      updateTopHud();
      Sound.ui();
      showToast(`Área: ${MAPS[state.mapId].name}`);
      saveGame(true);
      return;
    }

    const tile = map.grid[state.player.y][state.player.x];
    if (ENCOUNTER_TILES.has(tile) && map.encounters.length > 0) {
      Sound.stepGrass();
      if (Math.random() < 0.22) {
        const bonusChromatic = state.mapId === 'sanctuary' ? CHROMATIC_RATE * 2 : CHROMATIC_RATE;
        const wild = rollWildEncounter(map.encounters, bonusChromatic);
        moveState.heldDirs = [];
        triggerBattle({ kind: 'wild', enemyTeam: [wild] });
      }
    }
  }

  function rollWildEncounter(table, chromaticChance = CHROMATIC_RATE) {
    const total = table.reduce((acc, e) => acc + e.weight, 0);
    let r = Math.random() * total;
    let pick = table[0];
    for (const entry of table) {
      r -= entry.weight;
      if (r <= 0) { pick = entry; break; }
    }
    const level = pick.minLv + Math.floor(Math.random() * (pick.maxLv - pick.minLv + 1));
    let variant = null;
    if (Math.random() < chromaticChance) {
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
      grantBadgeIgnis: Boolean(config.grantBadgeIgnis),
      isFinalGuardian: Boolean(config.isFinalGuardian),
      onWinFlag: config.onWinFlag || null,
      rewardCredits: config.rewardCredits || 0,
      rewardFragments: config.rewardFragments || 0,
      advanceChapterTo: config.advanceChapterTo || null,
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

    const enemySp = SPECIES_MAP[enemy.speciesId];
    let intro;
    if (battle.isFinalGuardian) {
      intro = `O lendário ${enemySp.name} Guardião (Nv.${enemy.level}) rugiu no altar do Santuário!`;
    } else if (battle.kind === 'trainer') {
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
          gainMsgs.push('◆ Você encontrou 1 Fragmento de Âmbar após a batalha!');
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

    if (battle.onWinFlag === 'swampAlpha' && !state.swampAlphaCalmed) {
      state.swampAlphaCalmed = true;
      msgs.push('O Espinossauro Agitado se acalmou e mergulhou nas águas profundas! Volte ao Pescador Bento.');
    }

    if (battle.kind === 'trainer') {
      const firstTime = !state.defeatedTrainers.includes(battle.trainerId);
      if (firstTime) state.defeatedTrainers.push(battle.trainerId);
      if (battle.advanceChapterTo) advanceStoryAct(battle.advanceChapterTo);
      state.credits += battle.rewardCredits;
      msgs.push(`Você venceu ${battle.trainerName} e ganhou ${battle.rewardCredits} CR!`);
      if (firstTime && battle.rewardFragments > 0) {
        state.fragments += battle.rewardFragments;
        msgs.push(`Você recebeu ◆ ${battle.rewardFragments} Fragmento(s) de Âmbar!`);
      }
      if (battle.grantBadgeIgnis && !state.badgeIgnis) {
        state.badgeIgnis = true;
        state.bag.amberGold += 2;
        msgs.push('Você conquistou a Insígnia Ignis (+2 Âmbares Dourados)! O portão norte para o Santuário da Cratera foi aberto!');
      }
      if (battle.isFinalGuardian && !state.guardianCalmed) {
        state.guardianCalmed = true;
        state.storyCompleted = true;
        state.storyAct = 7;
        state.bag.amberGold += 3;
        showStoryFinale = true;
        msgs.push('O T-Rex Alfa Guardião inclinou a cabeça em respeito! A paz retornou à Ilha Pangeia (+3 Âmbares Dourados)!');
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
            state.player.x = 7;
            state.player.y = 6;
            state.player.dir = 'up';
            companion.reset('camp', 7, 6);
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
          markCaught(enemy.speciesId, enemy.variant);
          let destMsg;
          if (state.party.length < 6) {
            state.party.push(enemy);
            destMsg = `${formatDinoDisplayName(enemy)} entrou para sua equipe ativa!`;
          } else {
            state.storage.push(enemy);
            destMsg = `Equipe cheia! ${formatDinoDisplayName(enemy)} foi enviado ao Cercado do Acampamento.`;
          }
          const extraSteps = [];
          if (battle.onWinFlag === 'swampAlpha' && !state.swampAlphaCalmed) {
            state.swampAlphaCalmed = true;
            extraSteps.push({ text: 'As águas do Pântano voltaram à calmaria! Fale com o Pescador Bento para receber sua recompensa.' });
          }
          battle.queue = [
            { text: `Captura bem-sucedida! ${formatDinoDisplayName(enemy)} foi registrado na DinoDex.` },
            { text: destMsg },
            ...extraSteps,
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
    if (battle.kind === 'trainer') {
      battle.queue = [
        { text: 'Não é possível fugir de um duelo oficial de expedição!' },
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

    const aspect = rect.width / rect.height;
    let w;
    let h;
    if (aspect >= 1) {
      h = 448;
      w = Math.round(h * aspect);
      if (w > 896) {
        w = 896;
        h = Math.round(w / aspect);
      }
    } else {
      w = 416;
      h = Math.round(w / aspect);
      if (h > 672) {
        h = 672;
        w = Math.round(h * aspect);
      }
    }
    // Todos os mapas têm no mínimo 32x24 tiles (1024x768 px), garantindo 100% de preenchimento sem bordas escuras
    w = Math.max(352, Math.min(960, w & ~1));
    h = Math.max(352, Math.min(704, h & ~1));

    if (w !== viewW || h !== viewH || canvas.width !== w || canvas.height !== h) {
      viewW = w;
      viewH = h;
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingEnabled = false;
      vignetteCanvas = null;
      Object.keys(battleBgCache).forEach((k) => delete battleBgCache[k]);
      particleTheme = '';
      camera.snap = true;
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

  /* ---- Mapa pré-renderizado (2 quadros de animação por mapa) ---- */
  const FRINGE_STYLES = {
    0:  ['#4B9247', '#6BB85D', '#2F6B35'],
    1:  ['#27602C', '#7CCB6C', '#173F1E'],
    11: ['#B07F52', '#D6A878', '#78502C'],
    12: ['#8A7546', '#EBCB6A', '#4E4022'],
    13: ['#3B393E', '#5A565F', '#1F1D22'],
    15: ['#2E1D1A', '#E06A38', '#150B09'],
    19: ['#375E4D', '#60997A', '#1F382E'],
    21: ['#21473C', '#7ABFA0', '#153028'],
    24: ['#2F6638', '#5BA660', '#1B4022'],
    25: ['#1B4726', '#66BA6E', '#102E18'],
    27: ['#2A6B4A', '#8DF0B4', '#1A4731'],
    28: ['#498A5C', '#9CE0A6', '#316641']
  };

  const THEME_BASE_GROUND = {
    valley: 0,
    swamp: 19,
    canyon: 11,
    plateau: 11,
    forest: 24,
    volcano: 13,
    sanctuary: 28
  };

  const OBJECT_TILES = new Set([3, 7, 8, 9, 10, 17, 18, 22, 23]);

  function groundIdFor(tile, theme) {
    if (tile === 8 || tile === 17) return 2;
    if (OBJECT_TILES.has(tile)) return THEME_BASE_GROUND[theme] ?? 0;
    return tile;
  }

  function drawFringe(c, x0, y0, side, style, seed) {
    const [base, tip, dark] = style;
    const put = (i, d, col) => {
      c.fillStyle = col;
      if (side === 'top') c.fillRect(x0 + i, y0 + d, 1, 1);
      else if (side === 'bottom') c.fillRect(x0 + i, y0 + 31 - d, 1, 1);
      else if (side === 'left') c.fillRect(x0 + d, y0 + i, 1, 1);
      else c.fillRect(x0 + 31 - d, y0 + i, 1, 1);
    };
    for (let i = 0; i < 32; i++) {
      const depth = 2 + ((hash2(i, seed, side.length) * 4) | 0) + (hash2(i, seed + 1, 9) > 0.86 ? 2 : 0);
      for (let d = 0; d < depth; d++) put(i, d, base);
      put(i, depth - 1, dark);
      if (hash2(i, seed + 2, 4) > 0.55) put(i, Math.max(0, depth - 2), tip);
    }
  }

  const mapLayerCache = new Map();

  function bakeMapFrame(map, frame) {
    const rows = map.grid.length;
    const cols = map.grid[0].length;
    const cv = makeOffscreen(cols * TILE_SIZE, rows * TILE_SIZE);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const tileAt = (x, y) => (y < 0 || x < 0 || y >= rows || x >= cols ? 5 : map.grid[y][x]);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const gid = groundIdFor(map.grid[y][x], map.theme);
        const v = (hash2(x, y, 3) * 3) | 0;
        c.drawImage(getGroundTile(gid, frame, v), x * TILE_SIZE, y * TILE_SIZE);
      }
    }
    bakeDecor(c, map, rows, cols);

    const sides = [['top', 0, -1], ['bottom', 0, 1], ['left', -1, 0], ['right', 1, 0]];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const t = map.grid[y][x];
        const x0 = x * TILE_SIZE;
        const y0 = y * TILE_SIZE;
        if (t === 2) {
          for (const [side, dx, dy] of sides) {
            const nid = groundIdFor(tileAt(x + dx, y + dy), map.theme);
            if (FRINGE_STYLES[nid]) drawFringe(c, x0, y0, side, FRINGE_STYLES[nid], x * 31 + y * 17);
          }
        } else if (t === 4 || t === 20) {
          const isSwampW = t === 20;
          for (const [side, dx, dy] of sides) {
            const nt = tileAt(x + dx, y + dy);
            if (nt === t || nt === 6) continue;
            for (let i = 0; i < 32; i++) {
              const px = side === 'top' ? [x0 + i, y0] : side === 'bottom' ? [x0 + i, y0 + 30] : side === 'left' ? [x0, y0 + i] : [x0 + 30, y0 + i];
              const w = side === 'top' || side === 'bottom';
              c.fillStyle = isSwampW ? 'rgba(10, 32, 28, 0.36)' : 'rgba(8, 40, 70, 0.28)';
              c.fillRect(px[0], px[1], w ? 1 : 2, w ? 2 : 1);
              c.fillStyle = isSwampW
                ? (hash2(i, x + y, 8) > 0.5 ? '#8AD4C4' : '#4E9486')
                : (hash2(i, x + y, 8) > 0.5 ? '#EAF9FF' : '#9ADBF2');
              const off = side === 'top' ? [x0 + i, y0 + 2] : side === 'bottom' ? [x0 + i, y0 + 28] : side === 'left' ? [x0 + 2, y0 + i] : [x0 + 28, y0 + i];
              c.fillRect(off[0], off[1], 1, 1);
            }
          }
        } else if (t === 5) {
          if (tileAt(x, y - 1) !== 5) {
            c.fillStyle = '#B2A598';
            c.fillRect(x0, y0, 32, 3);
            c.fillStyle = '#E0D6C8';
            c.fillRect(x0, y0, 32, 1);
          }
          if (tileAt(x, y + 1) !== 5) {
            c.fillStyle = 'rgba(0,0,0,0.38)';
            c.fillRect(x0, y0 + 27, 32, 5);
            c.fillStyle = '#1F1B18';
            c.fillRect(x0, y0 + 31, 32, 1);
          }
        } else if (t !== 14 && tileAt(x, y - 1) === 5) {
          c.fillStyle = 'rgba(0,0,0,0.22)';
          c.fillRect(x0, y0, 32, 5);
          c.fillStyle = 'rgba(0,0,0,0.12)';
          c.fillRect(x0, y0 + 5, 32, 4);
        }
      }
    }

    // Apenas objetos baixos (barracas, terminal, laboratório...) ficam no mapa pré-renderizado.
    // Árvores, cristais e pilares são desenhados com Y-sorting (veja getMapProps).
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const t = map.grid[y][x];
        if (DYNAMIC_TILES.has(t)) continue;
        if (OBJECT_TILES.has(t)) c.drawImage(getObjectTile(t, frame), x * TILE_SIZE, y * TILE_SIZE);
      }
    }
    return cv;
  }

  /* ---- Decoração do solo (flores, pedrinhas, raízes, ossos...) e sombras de árvores ---- */
  const DYNAMIC_TILES = new Set([3, 22, 23]);
  const DECOR_BASE_TILES = new Set([0, 19, 24, 28, 11, 13]);

  const DECOR_TABLE = {
    valley:    [['flower', 0.12], ['tuft', 0.08], ['pebble', 0.06], ['bone', 0.015]],
    swamp:     [['mushroom', 0.07], ['root', 0.06], ['tuft', 0.10], ['pebble', 0.04]],
    canyon:    [['pebble', 0.10], ['bone', 0.05], ['tuft', 0.05], ['crack', 0.05]],
    forest:    [['mushroom', 0.07], ['root', 0.09], ['leaves', 0.07], ['flower', 0.03]],
    volcano:   [['pebble', 0.08], ['crack', 0.10], ['ember', 0.04], ['bone', 0.015]],
    sanctuary: [['flower', 0.14], ['crystal', 0.05], ['tuft', 0.05], ['pebble', 0.02]]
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
      rect(-1, 4, 8, 1, 'rgba(0,0,0,0.24)');
      rect(0, 1, 5, 3, mixHex(col, '#000000', 0.25));
      rect(0, 1, 4, 2, col);
      rect(0, 1, 2, 1, mixHex(col, '#ffffff', 0.4));
      if (r > 0.4) { rect(6, 3, 3, 2, mixHex(col, '#000000', 0.2)); rect(6, 3, 2, 1, mixHex(col, '#ffffff', 0.3)); }
    } else if (kind === 'bone') {
      rect(-4, 4, 12, 1, 'rgba(0,0,0,0.22)');
      if (r > 0.5) {
        // fêmur
        rect(-5, 1, 10, 2, '#EFE6C8'); rect(-6, 0, 2, 4, '#EFE6C8'); rect(4, 0, 2, 4, '#EFE6C8');
        rect(-5, 3, 10, 1, '#BDB190');
      } else {
        // costelas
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
    } else if (kind === 'mushroom') {
      const cap = r > 0.5 ? '#D94E34' : '#8FB8F2';
      rect(-1, 5, 6, 1, 'rgba(0,0,0,0.22)');
      rect(1, 2, 2, 3, '#E8DDC0');
      rect(-1, 0, 6, 2, cap); rect(0, -1, 4, 1, cap);
      rect(0, 0, 1, 1, '#FFFFFF'); rect(3, 1, 1, 1, '#FFFFFF');
    } else if (kind === 'leaves') {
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

  function bakeDecor(c, map, rows, cols) {
    const table = DECOR_TABLE[map.theme] || DECOR_TABLE.valley;
    const noDecor = new Set();
    for (const w of map.warps) noDecor.add(`${w.x},${w.y}`);
    noDecor.add(`${map.spawn.x},${map.spawn.y}`);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const t = map.grid[y][x];
        if (t === 3) {
          // sombra projetada suave e deslocada das árvores
          c.fillStyle = 'rgba(0,0,0,0.20)';
          c.beginPath();
          c.ellipse(x * TILE_SIZE + 23, y * TILE_SIZE + 31, 17, 6, 0, 0, Math.PI * 2);
          c.fill();
          continue;
        }
        if (!DECOR_BASE_TILES.has(t) || noDecor.has(`${x},${y}`)) continue;
        const roll = hash2(x, y, 41);
        let acc = 0;
        for (const [kind, prob] of table) {
          acc += prob;
          if (roll < acc) {
            const px = x * TILE_SIZE + 6 + ((hash2(x, y, 43) * 18) | 0);
            const py = y * TILE_SIZE + 6 + ((hash2(x, y, 47) * 16) | 0);
            paintDecor(c, kind, px, py, map.theme, hash2(x, y, 53));
            break;
          }
        }
      }
    }
  }

  /* ---- Objetos altos (árvores, cristais, pilares) com Y-sorting + ondas da água ---- */
  const mapPropsCache = new Map();
  function getMapProps(map) {
    let entry = mapPropsCache.get(map.id);
    if (entry) return entry;
    const props = [];
    const water = [];
    for (let y = 0; y < map.grid.length; y++) {
      for (let x = 0; x < map.grid[0].length; x++) {
        const t = map.grid[y][x];
        if (DYNAMIC_TILES.has(t)) props.push({ x, y, t, v: (hash2(x, y, 6) * 3) | 0 });
        else if (t === 4 || t === 20) water.push({ x, y, swamp: t === 20 });
      }
    }
    entry = { props, water };
    mapPropsCache.set(map.id, entry);
    return entry;
  }

  function drawWaterWaves(map, camX, camY) {
    const { water } = getMapProps(map);
    const t = animTick;
    const x0v = camX - TILE_SIZE;
    const x1v = camX + viewW;
    const y0v = camY - TILE_SIZE;
    const y1v = camY + viewH;
    for (const w of water) {
      const wx = w.x * TILE_SIZE;
      const wy = w.y * TILE_SIZE;
      if (wx < x0v || wx > x1v || wy < y0v || wy > y1v) continue;
      const ph = (t * 10 + w.x * 7 + w.y * 11) % 24;
      ctx.fillStyle = w.swamp ? 'rgba(170, 235, 220, 0.32)' : 'rgba(255, 255, 255, 0.38)';
      ctx.fillRect(wx + (ph | 0), wy + 7 + ((w.x * 5 + w.y) % 3) * 6, 8, 1);
      ctx.fillRect(wx + (((ph + 12) % 24) | 0), wy + 19 + ((w.y * 3 + w.x) % 2) * 5, 6, 1);
      if (Math.sin(t * 2.2 + w.x * 1.7 + w.y * 2.3) > 0.93) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(wx + 8 + ((w.x * 13) % 14), wy + 6 + ((w.y * 7) % 16), 2, 2);
      }
    }
  }

  function getMapLayers(mapId) {
    let layers = mapLayerCache.get(mapId);
    if (!layers) {
      layers = [bakeMapFrame(MAPS[mapId], 0), bakeMapFrame(MAPS[mapId], 1)];
      mapLayerCache.set(mapId, layers);
    }
    return layers;
  }

  /* ---- Atmosfera: vinheta, tonalidade e partículas por bioma ---- */
  function getVignette() {
    if (vignetteCanvas) return vignetteCanvas;
    vignetteCanvas = makeOffscreen(viewW, viewH);
    const c = vignetteCanvas.getContext('2d');
    const g = c.createRadialGradient(viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.36, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(6,10,12,0.38)');
    c.fillStyle = g;
    c.fillRect(0, 0, viewW, viewH);
    return vignetteCanvas;
  }

  const THEME_TINT = {
    valley:    'rgba(255, 238, 170, 0.05)',
    swamp:     'rgba(120, 210, 195, 0.09)',
    canyon:    'rgba(255, 190, 105, 0.08)',
    forest:    'rgba(40, 120, 65, 0.08)',
    volcano:   'rgba(255, 70, 20, 0.10)',
    sanctuary: 'rgba(255, 230, 130, 0.07)'
  };

  const particles = [];

  function ensureParticles(theme) {
    if (particleTheme === theme && particles.length > 0) return;
    particleTheme = theme;
    particles.length = 0;
    const rng = mulberry32(77);
    const n = theme === 'volcano' ? 36 : theme === 'swamp' ? 22 : theme === 'sanctuary' ? 28 : 24;
    for (let i = 0; i < n; i++) {
      particles.push({ x: rng() * viewW, y: rng() * viewH, s: rng(), p: rng() * 6.28, k: (rng() * 3) | 0 });
    }
  }

  function updateDrawParticles(dt, theme) {
    ensureParticles(theme);
    const t = animTick;
    for (const q of particles) {
      if (theme === 'volcano') {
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

  /* ---- Dinossauro companheiro (48×48) que segue o jogador no mapa ---- */
  const companion = {
    mapId: '', x: 0, y: 0, fromX: 0, fromY: 0, toX: 0, toY: 0, moving: false, faceRight: false,
    reset(mapId, x, y) {
      this.mapId = mapId; this.x = x; this.y = y; this.moving = false;
    },
    begin(px, py) {
      this.fromX = this.x; this.fromY = this.y; this.toX = px; this.toY = py; this.moving = true;
      if (this.toX > this.fromX) this.faceRight = true;
      else if (this.toX < this.fromX) this.faceRight = false;
    },
    end() {
      if (this.moving) { this.x = this.toX; this.y = this.toY; this.moving = false; }
    }
  };

  function syncCompanion() {
    const far = Math.abs(companion.x - state.player.x) + Math.abs(companion.y - state.player.y) > 2;
    if (companion.mapId !== state.mapId || (far && !moveState.moving)) {
      companion.reset(state.mapId, state.player.x, state.player.y);
    }
  }

  function drawFossilGlow(tx, ty) {
    const x = tx * TILE_SIZE;
    const y = ty * TILE_SIZE;
    const bob = Math.round(Math.sin(animTick * 4 + tx) * 2);
    pixelEllipse(ctx, x + 16, y + 28, 12, 4, 'rgba(246, 206, 98, 0.30)');
    ctx.drawImage(getFossilSprite(), x, y - 6 + bob);
    const tw = Math.floor(animTick * 3 + tx) % 3;
    ctx.fillStyle = '#FFF6C2';
    const sx = [x + 6, x + 24, x + 14][tw];
    const sy = [y + 4, y + 10, y + 1][tw];
    ctx.fillRect(sx, sy, 2, 2);
    ctx.fillRect(sx - 1, sy, 4, 1);
    ctx.fillRect(sx, sy - 1, 1, 4);
  }

  function drawJournalPedestal(journal) {
    const x = journal.x * TILE_SIZE;
    const y = journal.y * TILE_SIZE;
    const alreadyRead = state.journalsRead.includes(journal.id);
    pixelEllipse(ctx, x + 16, y + 29, 12, 4, alreadyRead ? 'rgba(90, 190, 120, 0.25)' : 'rgba(246, 206, 98, 0.34)');
    ctx.drawImage(getJournalSprite(), x, y - 2);
    if (!alreadyRead) {
      const bob = Math.round(Math.sin(animTick * 5 + journal.x) * 2);
      ctx.fillStyle = '#FFF4B8';
      ctx.fillRect(x + 14, y - 6 + bob, 4, 4);
      ctx.fillStyle = '#E6A832';
      ctx.fillRect(x + 15, y - 5 + bob, 2, 2);
    }
  }

  function renderGame(dt) {
    animTick += dt;
    ctx.imageSmoothingEnabled = false;

    if (mode === 'EXPLORE' || mode === 'DIALOGUE' || mode === 'TITLE' || mode === 'STARTER' || mode === 'VICTORY') {
      renderOverworld(dt);
    } else if (mode === 'TRANSITION') {
      renderOverworld(dt);
      renderTransitionOverlay(dt);
    } else if (mode === 'BATTLE' && battle) {
      renderBattleScene(dt);
    }
  }

  function renderOverworld(dt = 0) {
    const map = MAPS[state.mapId] || MAPS.camp;
    const frame = Math.floor(animTick * 2.5) % 2;

    const px = moveState.moving
      ? moveState.fromX + (moveState.toX - moveState.fromX) * moveState.progress
      : state.player.x;
    const py = moveState.moving
      ? moveState.fromY + (moveState.toY - moveState.fromY) * moveState.progress
      : state.player.y;

    // Câmera suave centrada no jogador e limitada às bordas do mapa
    const mapPxW = map.grid[0].length * TILE_SIZE;
    const mapPxH = map.grid.length * TILE_SIZE;
    const maxCamX = Math.max(0, mapPxW - viewW);
    const maxCamY = Math.max(0, mapPxH - viewH);
    const targetX = Math.max(0, Math.min(maxCamX, px * TILE_SIZE + 16 - viewW / 2));
    const targetY = Math.max(0, Math.min(maxCamY, py * TILE_SIZE + 16 - viewH / 2));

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
    const layer = getMapLayers(map.id)[frame];
    const sw = Math.min(viewW, layer.width - camX);
    const sh = Math.min(viewH, layer.height - camY);

    ctx.fillStyle = '#131B16';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.drawImage(layer, camX, camY, sw, sh, 0, 0, sw, sh);

    ctx.save();
    ctx.translate(-camX, -camY);

    for (const fossil of getActiveMapFossils()) drawFossilGlow(fossil.x, fossil.y);
    drawWaterWaves(map, camX, camY);

    const actors = [];

    // Árvores, cristais e pilares entram no Y-sorting: jogador e dinossauro passam por trás das copas
    for (const p of getMapProps(map).props) {
      const sx = p.x * TILE_SIZE;
      const sy = p.y * TILE_SIZE;
      if (sx < camX - 40 || sx > camX + viewW + 8 || sy < camY - 8 || sy > camY + viewH + 60) continue;
      actors.push({
        y: sy,
        draw: () => {
          if (p.t === 3) {
            const spr = getTreeSprite(p.v, map.theme);
            const sway = Math.round(Math.sin(animTick * 1.4 + p.x * 0.9 + p.y * 0.5));
            ctx.drawImage(spr, 0, 0, 32, 30, sx + sway, sy - 10, 32, 30);
            ctx.drawImage(spr, 0, 30, 32, 14, sx, sy + 20, 32, 14);
          } else {
            ctx.drawImage(getObjectTile(p.t, frame), sx, sy);
          }
        }
      });
    }

    for (const j of getMapJournals()) {
      actors.push({
        y: j.y * TILE_SIZE,
        draw: () => drawJournalPedestal(j)
      });
    }

    const visibleNpcs = getVisibleMapNpcs(map);
    for (const n of visibleNpcs) {
      if (n.style) {
        actors.push({
          y: n.y * TILE_SIZE,
          shadow: [n.x * TILE_SIZE + 16, n.y * TILE_SIZE + 31, 13, 4],
          draw: () => ctx.drawImage(getCharacterSprite(n.style, n.dir || 'down', 0), n.x * TILE_SIZE - 8, n.y * TILE_SIZE - 13),
          boss: n.isBoss,
          bx: n.x * TILE_SIZE,
          by: n.y * TILE_SIZE
        });
      } else if (n.dinoSpeciesId) {
        actors.push({
          y: n.y * TILE_SIZE,
          boss: n.isBoss,
          bx: n.x * TILE_SIZE,
          by: n.y * TILE_SIZE - (n.action === 'guardian_trex' ? 14 : 0),
          draw: () => {
            const wx = n.x * TILE_SIZE;
            const wy = n.y * TILE_SIZE;
            const bob = Math.round(Math.sin(animTick * 4 + n.x) * 2);
            if (n.action === 'rescue_pod') {
              pixelEllipse(ctx, wx + 16, wy + 28, 16, 6, 'rgba(72, 210, 235, 0.30)');
              ctx.fillStyle = '#39464E';
              ctx.fillRect(wx + 2, wy + 24, 28, 6);
              ctx.drawImage(getDinoMapSprite(n.dinoSpeciesId), wx - 8, wy - 16 + bob);
              ctx.fillStyle = 'rgba(110, 230, 255, 0.22)';
              ctx.fillRect(wx + 2, wy - 10, 28, 34);
              ctx.strokeStyle = '#7AF0FF';
              ctx.lineWidth = 2;
              ctx.strokeRect(wx + 2, wy - 10, 28, 34);
            } else if (n.action === 'guardian_trex') {
              pixelEllipse(ctx, wx + 16, wy + 26, 26, 9, 'rgba(246, 206, 98, 0.34)');
              ctx.drawImage(getDinoSprite(n.dinoSpeciesId, 'front'), wx - 16, wy - 32 + bob);
            } else {
              pixelEllipse(ctx, wx + 16, wy + 27, 17, 6, 'rgba(220, 80, 50, 0.32)');
              ctx.drawImage(getDinoMapSprite(n.dinoSpeciesId), wx - 8, wy - 14 + bob);
            }
          }
        });
      }
    }

    if (state.started && state.party.length > 0) {
      syncCompanion();
      const lead = state.party[0];
      let cx = companion.x;
      let cy = companion.y;
      if (companion.moving) {
        cx = companion.fromX + (companion.toX - companion.fromX) * moveState.progress;
        cy = companion.fromY + (companion.toY - companion.fromY) * moveState.progress;
      }
      const sprite = getDinoMapSprite(lead.speciesId, lead.variant);
      const flyer = FLYING.has(SPECIES_MAP[lead.speciesId].speciesKey);
      const hover = flyer ? Math.round(Math.sin(animTick * 5) * 2) - 6 : Math.round(Math.sin(animTick * 4) * 0.8);
      actors.push({
        y: cy * TILE_SIZE - 1,
        shadow: [cx * TILE_SIZE + 16, cy * TILE_SIZE + 32, flyer ? 9 : 15, flyer ? 3 : 5],
        draw: () => {
          const dx = Math.round(cx * TILE_SIZE) - 8;
          const dy = Math.round(cy * TILE_SIZE) - 11 + hover;
          if (companion.faceRight) {
            ctx.save();
            ctx.translate(dx + 48, dy);
            ctx.scale(-1, 1);
            ctx.drawImage(sprite, 0, 0);
            ctx.restore();
          } else {
            ctx.drawImage(sprite, dx, dy);
          }
        }
      });
    }

    const walkFrame = moveState.moving ? 1 + (moveState.stepCount & 1) : 0;
    actors.push({
      y: py * TILE_SIZE,
      shadow: [Math.round(px * TILE_SIZE) + 16, Math.round(py * TILE_SIZE) + 31, 13, 4],
      draw: () => ctx.drawImage(getCharacterSprite('player', state.player.dir, walkFrame), Math.round(px * TILE_SIZE) - 8, Math.round(py * TILE_SIZE) - 13)
    });

    actors.sort((a, b) => a.y - b.y);
    // sombras suaves no chão (antes dos sprites, para nunca cobrir copas ou personagens)
    for (const a of actors) {
      if (!a.shadow) continue;
      const [sx, sy, rx, ry] = a.shadow;
      pixelEllipse(ctx, sx, sy, rx, ry, 'rgba(0, 0, 0, 0.10)');
      pixelEllipse(ctx, sx, sy, Math.round(rx * 0.68), Math.max(1, Math.round(ry * 0.68)), 'rgba(0, 0, 0, 0.12)');
    }
    for (const a of actors) {
      a.draw();
      if (a.boss) {
        const bob = Math.round(Math.sin(animTick * 4) * 2);
        ctx.fillStyle = '#141a1c';
        ctx.fillRect(a.bx + 10, a.by - 22 + bob, 12, 8);
        ctx.fillStyle = '#F6CE62';
        ctx.fillRect(a.bx + 11, a.by - 21 + bob, 10, 6);
        ctx.fillStyle = '#D94E34';
        ctx.fillRect(a.bx + 15, a.by - 19 + bob, 2, 2);
      }
    }

    ctx.restore();

    // Atmosfera e iluminação em coordenadas de tela
    if (THEME_TINT[map.theme]) {
      ctx.fillStyle = THEME_TINT[map.theme];
      ctx.fillRect(0, 0, viewW, viewH);
    }
    updateDrawParticles(dt, map.theme);
    ctx.drawImage(getVignette(), 0, 0);

    // Dica contextual de interação à frente
    if (mode === 'EXPLORE') {
      const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const [dx, dy] = offsets[state.player.dir] || [0, 1];
      const fx = state.player.x + dx;
      const fy = state.player.y + dy;
      const facingNpc = visibleNpcs.find((n) => n.x === fx && n.y === fy);
      const hasFossil = getActiveMapFossils().some((f) => f.x === fx && f.y === fy);
      const hasJournal = getMapJournals().some((j) => j.x === fx && j.y === fy);
      const hasLab = map.grid[fy] && map.grid[fy][fx] === 18;
      if (facingNpc || hasFossil || hasJournal || hasLab) {
        let label = 'A: Falar';
        if (hasFossil) label = 'A: Pegar';
        else if (hasJournal) label = 'A: Diário';
        else if (hasLab) label = 'A: Lab';
        else if (facingNpc?.action === 'rescue_pod') label = 'A: Salvar';
        else if (facingNpc?.dinoSpeciesId) label = 'A: Desafiar';

        const screenPx = Math.round(px * TILE_SIZE - camX);
        const screenPy = Math.round(py * TILE_SIZE - camY);
        const bw = 122;
        const bx = Math.min(viewW - bw - 6, Math.max(6, screenPx - 42));
        const by = Math.max(6, screenPy - 36);
        ctx.fillStyle = 'rgba(20, 25, 28, 0.94)';
        ctx.fillRect(bx, by, bw, 26);
        ctx.strokeStyle = '#E6A832';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, bw - 2, 24);
        ctx.fillStyle = '#F6CE62';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(label, bx + 12, by + 18);
      }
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
      volcano: '#6A6068',
      sanctuary: '#A8F0BE'
    };
    const earthMap = {
      valley: '#6B4B2B',
      swamp: '#243D36',
      canyon: '#7A5432',
      forest: '#3A2B1C',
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

    // textura de primeiro plano: flores, pedras, ossos, cogumelos... conforme o bioma
    const decorKinds = (DECOR_TABLE[theme] || DECOR_TABLE.valley).map((e) => e[0]);
    const drng = mulberry32(900 + theme.length * 17 + viewW);
    for (let i = 0; i < 70; i++) {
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
    ctx.save();
    ctx.translate(Math.round(cx + o.dx), Math.round(groundY + o.dy));
    ctx.scale(1 - breath * 0.014, 1 + breath * 0.028);
    ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    ctx.drawImage(o.white ? getWhiteSprite(spr) : spr, -size / 2, -size * 0.89, size, size);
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
    const eDrawSize = Math.round(128 * spriteScale);
    const pDrawSize = Math.round(192 * spriteScale);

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
      drawBattleDino(eSprite, enemyBase.x, enemyBase.y, eDrawSize, {
        phase: 0,
        dx: (1 - easeIn) * 260 - eL * 38 + (eHurt ? Math.sin(battle.flashTimer * 90) * 6 : 0),
        dy: eL * 17 + eFaintK * 30,
        white: eHurt && Math.floor(battle.flashTimer * 26) % 2 === 0,
        alpha: 1 - eFaintK
      });
      if (battle.sparkleTimer > 0) {
        for (let i = 0; i < 7; i++) {
          const ang = animTick * 5 + (i * Math.PI * 2) / 7;
          const sx0 = Math.round(enemyBase.x + Math.cos(ang) * 70 * spriteScale);
          const sy0 = Math.round(enemyBase.y - 56 * spriteScale + Math.sin(ang) * 54 * spriteScale);
          ctx.fillStyle = i % 2 === 0 ? '#FFE875' : '#FFFFFF';
          ctx.fillRect(sx0 - 6, sy0 - 1, 13, 3);
          ctx.fillRect(sx0 - 1, sy0 - 6, 3, 13);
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
    getMapLayers(state.mapId || 'camp');
    getDinoSprite(23, 'front');
    STARTER_IDS.forEach((id) => getDinoIconUrl(id));
    getVignette();

    const jobs = [];
    Object.keys(MAPS).forEach((id) => jobs.push(() => getMapLayers(id)));
    ['valley', 'swamp', 'canyon', 'forest', 'volcano', 'sanctuary'].forEach((t) => jobs.push(() => getBattleBg(t)));
    Object.keys(CHAR_STYLES).forEach((s) => {
      ['down', 'up', 'left', 'right'].forEach((d) => [0, 1, 2].forEach((f) => jobs.push(() => getCharacterSprite(s, d, f))));
    });
    SPECIES_LIST.forEach((sp) => {
      jobs.push(() => getDinoSprite(sp.id, 'front'));
      jobs.push(() => getDinoSprite(sp.id, 'back'));
      jobs.push(() => getDinoMapSprite(sp.id));
    });
    [0, 1, 2].forEach((i) => jobs.push(() => getCloud(i)));
    jobs.push(() => getFossilSprite());
    jobs.push(() => getJournalSprite());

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
     9. TELAS DE TÍTULO, INICIAL, EPÍLOGO DO CAP. 6 E MODAIS (JORNADA, DEX, LAB)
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
    companion.reset(state.mapId, state.player.x, state.player.y);
    camera.snap = true;
    document.getElementById('starter-overlay').classList.add('hidden');
    updateTopHud();
    saveGame(true);
    Sound.capture();
    startDialogue('Dra. Helena', [
      `Excelente escolha! ${SPECIES_MAP[selectedStarterId].name} será seu parceiro pelos 7 biomas da Ilha Pangeia.`,
      'Capítulo 1 — O Despertar da Ilha: os dinossauros ficaram agitados e os Caçadores de Âmbar fecharam a saída do Vale da Samambaia.',
      'Explore os Diários de Expedição em pedestais, ajude pesquisadores em missões secundárias e siga ao norte para enfrentar o Batedor Dário!'
    ]);
  }

  function openVictoryOverlay() {
    mode = 'VICTORY';
    const speciesCount = new Set(state.dexCaught.map((id) => SPECIES_MAP[id].speciesKey)).size;
    const variantCount = Object.values(state.dexVariants || {}).reduce((acc, arr) => acc + arr.length, 0);
    const doneQuests = Object.values(state.sideQuests || {}).filter((s) => s === 'done').length;
    document.getElementById('victory-stats').innerHTML = `
      Campanha: 6/6 Capítulos Concluídos ★<br>
      DinoDex: ${state.dexCaught.length}/${SPECIES_LIST.length} estágios (${speciesCount}/${TOTAL_SPECIES_COUNT} espécies)<br>
      Missões Secundárias: ${doneQuests}/${SIDE_QUESTS.length} · Diários de Expedição: ${state.journalsRead.length}/${WORLD_JOURNALS.length}<br>
      Fragmentos de Âmbar: ◆ ${state.fragments} · Variantes ✦ capturadas: ${variantCount}
    `;
    document.getElementById('victory-overlay').classList.remove('hidden');
    Sound.evolve();
  }

  /* ---- Modal Caderno de Jornada (6 Capítulos, 4 Missões Secundárias, 7 Diários) ---- */
  let currentJournalTab = 'chapters';

  function openJournalModal(tab = currentJournalTab) {
    currentJournalTab = tab;
    renderJournalModal();
    document.getElementById('modal-journal').showModal();
  }

  function getSideQuestProgressNote(qid) {
    if (qid === 'q_gentle_giant') {
      const ok = [10, 11, 16, 17].some((id) => state.dexCaught.includes(id));
      return ok ? 'Progresso: Herbívoro gigante registrado! Fale com Artur no Acampamento Base.' : 'Progresso: Capture um Estegossauro ou Braquiossauro.';
    }
    if (qid === 'q_amber_samples') {
      return `Progresso: ◆ ${Math.min(2, state.fragments)}/2 Fragmentos de Âmbar na mochila.`;
    }
    if (qid === 'q_swamp_alpha') {
      return state.swampAlphaCalmed
        ? 'Progresso: Espinossauro Agitado acalmado! Fale com o Pescador Bento no Pântano.'
        : 'Progresso: Enfrente o Espinossauro Agitado na margem nordeste do Pântano Nebuloso.';
    }
    if (qid === 'q_lost_diaries') {
      return `Progresso: ${Math.min(4, state.journalsRead.length)}/4 Diários de Expedição lidos (total: ${state.journalsRead.length}/${WORLD_JOURNALS.length}).`;
    }
    return '';
  }

  function renderJournalModal() {
    document.querySelectorAll('[data-journal-tab]').forEach((btn) => {
      const active = btn.dataset.journalTab === currentJournalTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const doneQuests = Object.values(state.sideQuests || {}).filter((s) => s === 'done').length;
    const chapProgress = state.storyCompleted ? '6/6 concluídos (Pós-Jogo)' : `Cap. ${Math.min(6, state.storyAct)}/6`;
    document.getElementById('journal-subtitle').textContent =
      `${chapProgress} · ${doneQuests}/${SIDE_QUESTS.length} missões · ${state.journalsRead.length}/${WORLD_JOURNALS.length} diários`;

    const container = document.getElementById('journal-content');
    container.innerHTML = '';

    if (currentJournalTab === 'chapters') {
      CHAPTERS.forEach((ch) => {
        if (ch.num === 7 && !state.storyCompleted) return;
        const isDone = state.storyCompleted ? ch.num <= 6 : ch.num < state.storyAct;
        const isCurrent = !isDone && ch.num === state.storyAct;
        const statusLabel = isDone ? 'Concluído ★' : isCurrent ? 'Atual' : 'Bloqueado';
        const statusClass = isDone ? 'j-done' : isCurrent ? 'j-active' : 'j-locked';

        const card = document.createElement('article');
        card.className = `journal-card${isCurrent ? ' active-step' : ''}${(!isDone && !isCurrent) ? ' locked' : ''}`;
        card.innerHTML = `
          <div class="journal-card-head">
            <h3>${ch.title}</h3>
            <span class="j-status ${statusClass}">${statusLabel}</span>
          </div>
          <p>${ch.summary}</p>
          ${(isCurrent || (ch.num === 7 && state.storyCompleted)) ? `<p><strong>Objetivo:</strong> ${ch.goal}</p>` : ''}
        `;
        container.appendChild(card);
      });
      return;
    }

    if (currentJournalTab === 'quests') {
      SIDE_QUESTS.forEach((q) => {
        const st = state.sideQuests?.[q.id] || 'available';
        const statusLabel = st === 'done' ? 'Concluída ★' : st === 'active' ? 'Em Andamento' : 'Disponível';
        const statusClass = st === 'done' ? 'j-done' : st === 'active' ? 'j-active' : 'j-locked';

        const card = document.createElement('article');
        card.className = `journal-card${st === 'active' ? ' active-step' : ''}`;
        card.innerHTML = `
          <div class="journal-card-head">
            <h3>${q.title}</h3>
            <span class="j-status ${statusClass}">${statusLabel}</span>
          </div>
          <p><strong>NPC:</strong> ${q.giver}</p>
          <p>${q.desc}</p>
          ${st !== 'done' ? `<p><em>${getSideQuestProgressNote(q.id)}</em></p>` : ''}
          <p><strong>Recompensa:</strong> ${q.rewardText}</p>
        `;
        container.appendChild(card);
      });
      return;
    }

    // Aba Diários de Expedição
    WORLD_JOURNALS.forEach((j, idx) => {
      const read = state.journalsRead.includes(j.id);
      const card = document.createElement('article');
      card.className = `journal-card${read ? '' : ' locked'}`;
      if (read) {
        card.innerHTML = `
          <div class="journal-card-head">
            <h3>${j.title}</h3>
            <span class="j-status j-done">Lido ★ (${j.area})</span>
          </div>
          ${j.pages.map((pg) => `<p>${pg}</p>`).join('')}
        `;
      } else {
        card.innerHTML = `
          <div class="journal-card-head">
            <h3>Diário #${idx + 1} — Registro Não Descoberto</h3>
            <span class="j-status j-locked">Pendente</span>
          </div>
          <p>Procure o pedestal de leitura em: <strong>${j.area}</strong> (+40 CR ao encontrar).</p>
        `;
      }
      container.appendChild(card);
    });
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
      list.innerHTML = '<p>Nenhuma variante cromática ✦ capturada ainda. Explore o mato alto (1/32, ou chance dobrada no Santuário da Cratera)!</p>';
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
          <p class="dex-desc"><strong>${seen ? evoNote : 'Explore os 7 biomas ou o Laboratório de Fósseis.'}</strong></p>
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
    const ch = getChapterInfo();
    const doneQuests = Object.values(state.sideQuests || {}).filter((s) => s === 'done').length;
    summary.innerHTML = `
      <strong>Bioma atual:</strong> ${MAPS[state.mapId].name}<br>
      <strong>Campanha:</strong> ${ch.title}<br>
      <strong>Missões Secundárias:</strong> ${doneQuests}/${SIDE_QUESTS.length} · <strong>Diários:</strong> ${state.journalsRead.length}/${WORLD_JOURNALS.length}<br>
      <strong>Equipe ativa:</strong> ${state.party.length}/6 · <strong>Cercado:</strong> ${state.storage.length} · <strong>Fragmentos:</strong> ◆ ${state.fragments}<br>
      <strong>DinoDex:</strong> ${state.dexCaught.length}/${SPECIES_LIST.length} estágios capturados<br>
      <strong>Insígnia Ignis:</strong> ${state.badgeIgnis ? 'Conquistada ★' : 'Pendente'} · <strong>Santuário:</strong> ${state.guardianCalmed ? 'Em Paz ★' : 'Agitado'}<br>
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
        companion.reset(state.mapId, state.player.x, state.player.y);
        camera.snap = true;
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

  function resumeFromSaved(saved) {
    state = saved;
    companion.reset(state.mapId, state.player.x, state.player.y);
    camera.snap = true;
    document.getElementById('title-overlay').classList.add('hidden');
    mode = 'EXPLORE';
    updateTopHud();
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
      if (e.code === 'KeyJ') openJournalModal('chapters');
      if (e.code === 'KeyE') openPartyModal('party');
      if (e.code === 'KeyP') openDinoDexModal();
    }
  });

  window.addEventListener('keyup', (e) => {
    const dir = KEY_TO_DIR[e.code];
    if (dir) releaseHeldDir(dir);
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

    document.getElementById('btn-journal').addEventListener('click', () => openJournalModal('chapters'));
    document.getElementById('objective-side-pill').addEventListener('click', () => openJournalModal('quests'));
    document.getElementById('btn-party').addEventListener('click', () => openPartyModal('party'));
    document.getElementById('btn-dex').addEventListener('click', openDinoDexModal);
    document.getElementById('pad-btn-party').addEventListener('click', () => openPartyModal('party'));
    document.getElementById('pad-btn-dex').addEventListener('click', openDinoDexModal);
    document.getElementById('btn-save').addEventListener('click', openSaveModal);

    document.querySelectorAll('[data-journal-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentJournalTab = btn.dataset.journalTab;
        renderJournalModal();
      });
    });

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
      companion.reset(state.mapId, state.player.x, state.player.y);
      camera.snap = true;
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
    resizeViewportCanvas();
    bindUiEvents();
    updateTopHud();
    preloadGraphics();
    setupTitleScreen();
    registerPwa();
    requestAnimationFrame(gameLoop);
  }

  init();
})();
