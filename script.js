/* ==========================================================================
   DinoDex — RPG Clássico 2D Top-Down em Pixel Art (JavaScript Puro)
   Arquitetura em módulos internos:
   1. Constantes, Tipos Elementais, Itens e Golpes
   2. Catálogo das 12 Espécies × 29 Estágios de Crescimento (Filhote -> Jovem -> Adulto/Alfa)
   3. Gerador de Sprites Pixel Art (24x24 frente/costas/ícone) + Tileset 16x16
   4. Áudio 8-bit Sintetizado (Web Audio API)
   5. Mapas das 4 Áreas Interconectadas e NPCs
   6. Estado Global, Save Automático (dinodex_save_v1) e Export/Import JSON
   7. Motor de Batalha por Turnos, Captura com Âmbar e Evolução
   8. Renderização no Canvas, UI/Modais e Controles (Teclado + Touch Mobile)
   ========================================================================== */

(() => {
  'use strict';

  const SAVE_KEY = 'dinodex_save_v1';
  const TILE_SIZE = 16;
  const CANVAS_W = 320;
  const CANVAS_H = 240;

  /* ========================================================================
     1. TIPOS ELEMENTAIS, ITENS E GOLPES
     ======================================================================== */

  const TYPES = {
    planta: { label: 'Planta', color: '#2F6E49' },
    fogo:   { label: 'Fogo',   color: '#D94E34' },
    agua:   { label: 'Água',   color: '#2C7DA0' },
    rocha:  { label: 'Rocha',  color: '#8C7A6B' }
  };

  // Matriz de eficácia elemental
  const TYPE_CHART = {
    fogo:   { planta: 1.5, agua: 0.65, rocha: 0.65 },
    planta: { agua: 1.5, rocha: 1.5, fogo: 0.65 },
    agua:   { fogo: 1.5, rocha: 1.5, planta: 0.65 },
    rocha:  { fogo: 1.5, planta: 0.65, agua: 0.65 }
  };

  function getTypeMultiplier(atkType, defType) {
    return (TYPE_CHART[atkType] && TYPE_CHART[atkType][defType]) || 1;
  }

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
      desc: 'Âmbar refinado com alta taxa de captura para Jovens, Adultos e Alfas.'
    },
    potion: {
      id: 'potion',
      name: 'Poção de Cura',
      short: 'Poção',
      kind: 'heal',
      power: 28,
      price: 30,
      desc: 'Recupera até 28 de HP de um dinossauro.'
    },
    superPotion: {
      id: 'superPotion',
      name: 'Super Poção',
      short: 'Super Poção',
      kind: 'heal',
      power: 70,
      price: 70,
      desc: 'Recupera até 70 de HP de um dinossauro ferido.'
    }
  };

  const MOVES = {
    // Planta
    investida:     { id: 'investida',     name: 'Investida',          type: 'rocha',  power: 35, acc: 98, pp: 25 },
    chicote:       { id: 'chicote',       name: 'Chicote Samambaia',  type: 'planta', power: 42, acc: 95, pp: 20 },
    folhaNavalha:  { id: 'folhaNavalha',  name: 'Folha Navalha',      type: 'planta', power: 58, acc: 92, pp: 15 },
    chifrada:      { id: 'chifrada',      name: 'Chifrada Selvagem',  type: 'planta', power: 76, acc: 90, pp: 10 },
    tempJurassica: { id: 'tempJurassica', name: 'Tempestade Verde',   type: 'planta', power: 92, acc: 86, pp: 8 },
    // Fogo
    arranhao:      { id: 'arranhao',      name: 'Arranhão Ágil',      type: 'fogo',   power: 38, acc: 98, pp: 25 },
    brasa:         { id: 'brasa',         name: 'Brasa Vulcânica',    type: 'fogo',   power: 46, acc: 95, pp: 20 },
    garraFogo:     { id: 'garraFogo',     name: 'Garra Flamejante',   type: 'fogo',   power: 64, acc: 92, pp: 14 },
    mergulhoIgneo: { id: 'mergulhoIgneo', name: 'Mergulho Ígneo',     type: 'fogo',   power: 78, acc: 88, pp: 10 },
    furiaMagma:    { id: 'furiaMagma',    name: 'Fúria Magmática',    type: 'fogo',   power: 96, acc: 85, pp: 8 },
    // Água
    jatoAgua:      { id: 'jatoAgua',      name: 'Jato d\'Água',       type: 'agua',   power: 42, acc: 96, pp: 22 },
    mordidaMar:    { id: 'mordidaMar',    name: 'Mordida Marinha',    type: 'agua',   power: 56, acc: 94, pp: 16 },
    ondaCretacea:  { id: 'ondaCretacea',  name: 'Onda Cretácea',      type: 'agua',   power: 74, acc: 90, pp: 12 },
    turbilhao:     { id: 'turbilhao',     name: 'Turbilhão Abissal',  type: 'agua',   power: 92, acc: 86, pp: 8 },
    // Rocha
    cabecada:      { id: 'cabecada',      name: 'Cabeçada Fóssil',    type: 'rocha',  power: 44, acc: 96, pp: 20 },
    lancaPedra:    { id: 'lancaPedra',    name: 'Lança-Pedras',       type: 'rocha',  power: 58, acc: 92, pp: 15 },
    caudaFerro:    { id: 'caudaFerro',    name: 'Cauda Blindada',     type: 'rocha',  power: 75, acc: 90, pp: 10 },
    impactoSismo:  { id: 'impactoSismo',  name: 'Impacto Sísmico',    type: 'rocha',  power: 94, acc: 86, pp: 8 }
  };

  /* ========================================================================
     2. CATÁLOGO DAS 12 ESPÉCIES × 29 ESTÁGIOS DE CRESCIMENTO NATURAL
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
      desc: 'Filhote curioso com pequenos brotos de chifres e gola macia.',
      palette: { main: '#4FA663', dark: '#2E6E3E', light: '#8AD48E', accent: '#E8D595', belly: '#D8E8B8' }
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
      palette: { main: '#3C8C52', dark: '#205430', light: '#74C27D', accent: '#F0D075', belly: '#C7DCAA' }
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
      palette: { main: '#296E42', dark: '#153F25', light: '#57A86C', accent: '#F6C244', belly: '#B8CFA0' }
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
      palette: { main: '#E0683C', dark: '#9B3618', light: '#F59A5D', accent: '#F6CE62', belly: '#F4DFB4' }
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
      palette: { main: '#D44D2B', dark: '#872410', light: '#F08048', accent: '#F8D458', belly: '#ECD2A4' }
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
      palette: { main: '#B8331B', dark: '#6E160A', light: '#E66335', accent: '#FFD24C', belly: '#E5C48F' }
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
      palette: { main: '#4698BE', dark: '#225E7D', light: '#82CCE8', accent: '#E8F4FA', belly: '#CBEAF4' }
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
      palette: { main: '#2F7FA6', dark: '#184A66', light: '#65B8DC', accent: '#D6F0FF', belly: '#BBE0F0' }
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
      palette: { main: '#1E638A', dark: '#10374F', light: '#4DA3CC', accent: '#F2DC83', belly: '#A8D4E8' }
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
      palette: { main: '#9C8A6E', dark: '#5E503B', light: '#C8B89A', accent: '#D97B48', belly: '#E2D6BE' }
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
      palette: { main: '#7E6D53', dark: '#463A29', light: '#B09E82', accent: '#E69238', belly: '#CFC1A5' }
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
      palette: { main: '#8A7B70', dark: '#4E433C', light: '#B8AAA0', accent: '#E0B85A', belly: '#D8CFC5' }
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
      palette: { main: '#695C54', dark: '#38302B', light: '#998A80', accent: '#F0BC42', belly: '#C2B8AE' }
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
      palette: { main: '#D97C3E', dark: '#8E431A', light: '#F4AE6A', accent: '#F6D86B', belly: '#F2DFC0' }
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
      palette: { main: '#C44D24', dark: '#73240C', light: '#ED8247', accent: '#FFE066', belly: '#EAC99E' }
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
      palette: { main: '#65A86E', dark: '#386E41', light: '#99D49E', accent: '#DCE88E', belly: '#E2EED0' }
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
      palette: { main: '#428A52', dark: '#21522C', light: '#78BF83', accent: '#E8D86A', belly: '#CFE0B8' }
    },

    // 8. Espinossauro (Água — 3 estágios)
    {
      id: 18, speciesKey: 'espinossauro', speciesName: 'Espinossauro',
      name: 'Espinossauro Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'agua',
      base: { hp: 48, atk: 52, def: 42, spd: 46 }, catchRate: 0.65,
      evolveTo: 19, evolveLevel: 9,
      learnset: [{ lv: 1, move: 'jatoAgua' }, { lv: 1, move: 'mordidaMar' }, { lv: 7, move: 'ondaCretacea' }],
      habitat: 'Vale da Samambaia (Raro)',
      desc: 'Pequena vela dorsal colorida que corta a superfície dos rios.',
      palette: { main: '#3E8F9C', dark: '#1E5460', light: '#74C4CE', accent: '#E89B48', belly: '#C9E6E8' }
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
      palette: { main: '#2B7787', dark: '#154450', light: '#5AB0BF', accent: '#F08832', belly: '#B8DCE0' }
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
      palette: { main: '#1C5B6E', dark: '#0D3340', light: '#4492A8', accent: '#F6B838', belly: '#A4CFD6' }
    },

    // 9. T-Rex (Fogo — 3 estágios)
    {
      id: 21, speciesKey: 'trex', speciesName: 'T-Rex',
      name: 'T-Rex Filhote', stage: 'filhote', stageLabel: 'Filhote',
      type: 'fogo',
      base: { hp: 50, atk: 56, def: 44, spd: 44 }, catchRate: 0.62,
      evolveTo: 22, evolveLevel: 9,
      learnset: [{ lv: 1, move: 'arranhao' }, { lv: 1, move: 'brasa' }, { lv: 7, move: 'garraFogo' }],
      habitat: 'Planalto das Cristas (Raro)',
      desc: 'Cabeça grande e rugido estridente, sempre pronto para desafiar rivais.',
      palette: { main: '#C9543B', dark: '#7D2818', light: '#EB886B', accent: '#F5C452', belly: '#F0D9B5' }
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
      palette: { main: '#B03A24', dark: '#661A0D', light: '#DE6B4F', accent: '#F8BA38', belly: '#E6CAA0' }
    },
    {
      id: 23, speciesKey: 'trex', speciesName: 'T-Rex',
      name: 'T-Rex Alfa', stage: 'alfa', stageLabel: 'Alfa',
      type: 'fogo',
      base: { hp: 104, atk: 114, def: 86, spd: 86 }, catchRate: 0.20,
      evolveTo: null, evolveLevel: null,
      learnset: [{ lv: 1, move: 'mergulhoIgneo' }, { lv: 1, move: 'furiaMagma' }, { lv: 15, move: 'impactoSismo' }, { lv: 17, move: 'garraFogo' }],
      habitat: 'Desfiladeiro Vulcânico',
      desc: 'Rei supremo do desfiladeiro com crista óssea, dentes expostos e cicatriz antiga.',
      palette: { main: '#8F2316', dark: '#4A0E08', light: '#C74934', accent: '#FFD048', belly: '#D9B686' }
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
      palette: { main: '#72B854', dark: '#3E752A', light: '#A8E28A', accent: '#F2E072', belly: '#E6F2C4' }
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
      palette: { main: '#4B9639', dark: '#26591C', light: '#82CC6C', accent: '#F6CC46', belly: '#D4E8AE' }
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
      palette: { main: '#A68868', dark: '#664E38', light: '#D1B493', accent: '#E8C476', belly: '#EADBC8' }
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
      palette: { main: '#826449', dark: '#4B3624', light: '#B39372', accent: '#F6BA42', belly: '#DAC6B0' }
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
      palette: { main: '#4A89C4', dark: '#23517D', light: '#86BEED', accent: '#D8F2FF', belly: '#DCF0FA' }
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
      palette: { main: '#2B68A4', dark: '#143963', light: '#62A0DB', accent: '#F2E07A', belly: '#C4E2F5' }
    }
  ];

  const SPECIES_MAP = Object.fromEntries(SPECIES_LIST.map((s) => [s.id, s]));
  const STARTER_IDS = [1, 4, 7];

  /* ========================================================================
     3. GERADOR DE SPRITES PIXEL ART (24×24 DINOSSAUROS + 16×16 TILES/NPCS)
     ======================================================================== */

  const spriteCache = new Map();
  const iconDataUrlCache = new Map();

  function makeOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Adiciona contorno pixelado 1px ao redor dos pixels opacos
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

  // Utilitários de desenho pixel art sobre grade 24x24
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
          if (dx * dx + dy * dy <= 1.02) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    };
    return { px, rect, oval };
  }

  // Desenha sprite exclusivo 24x24 por espécie, estágio (porte + detalhes) e visão (front/back)
  function getDinoSprite(speciesId, view = 'front') {
    const key = `${speciesId}_${view}`;
    if (spriteCache.has(key)) return spriteCache.get(key);

    const sp = SPECIES_MAP[speciesId];
    const canvas = makeOffscreen(24, 24);
    const ctx = canvas.getContext('2d');
    const p = createPixelPainter(ctx);
    const pal = sp.palette;
    const isBaby = sp.stage === 'filhote';
    const isYoung = sp.stage === 'jovem';
    const isAdult = sp.stage === 'adulto' || sp.stage === 'alfa';
    const isAlfa = sp.stage === 'alfa';
    const isBack = view === 'back';

    // Fator de porte visual: Filhote (compacto) < Jovem (médio) < Adulto/Alfa (imponente)
    const size = isBaby ? 0 : isYoung ? 1 : 2;
    const baseY = 21;

    switch (sp.speciesKey) {
      case 'triceratops': {
        if (!isBack) {
          // Cauda
          p.rect(14 + size, baseY - 5 - size, 4 + size, 2, pal.dark);
          // Corpo
          p.oval(12, baseY - 5 - size, 4.5 + size * 1.3, 3.2 + size * 0.9, pal.main);
          p.oval(12, baseY - 3.5 - size * 0.6, 3.5 + size, 1.8 + size * 0.5, pal.belly);
          // Pernas
          p.rect(8 - size * 0.5, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(14 + size * 0.5, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          // Gola (cresce dramaticamente do Filhote para Alfa)
          p.oval(8 - size * 0.4, baseY - 8 - size * 1.4, 2.6 + size * 1.2, 3.0 + size * 1.2, pal.dark);
          p.oval(8 - size * 0.4, baseY - 8 - size * 1.4, 2.0 + size * 1.0, 2.2 + size * 1.0, pal.main);
          if (size >= 1) {
            // Pontas da gola
            p.px(6 - size, baseY - 11 - size * 2, pal.accent);
            p.px(9 - size * 0.3, baseY - 12 - size * 2, pal.accent);
            p.px(11, baseY - 10 - size * 2, pal.accent);
          }
          // Cabeça
          p.oval(6, baseY - 6.5 - size, 2.8 + size * 0.6, 2.4 + size * 0.5, pal.light);
          // Olho
          p.px(6, baseY - 7 - size, '#121618');
          if (isBaby) p.px(5, baseY - 7 - size, '#FFFFFF');
          // Chifres (brotinhos no filhote -> grandes no Alfa)
          if (isBaby) {
            p.px(4, baseY - 8, pal.accent);
            p.px(6, baseY - 9, pal.accent);
          } else if (isYoung) {
            p.rect(3, baseY - 9, 2, 1, pal.accent);
            p.rect(5, baseY - 11, 1, 2, pal.accent);
          } else {
            p.rect(2, baseY - 10, 3, 1, pal.accent);
            p.rect(4, baseY - 13, 2, 3, pal.accent);
            p.px(3, baseY - 14, '#FFF6D0');
            // Cicatriz de alfa
            p.px(11, baseY - 7, '#F0B69C');
            p.px(12, baseY - 6, '#F0B69C');
          }
        } else {
          // Costas do Triceratops: dorso, cauda e verso da gola com chifres saindo
          p.oval(12, baseY - 5 - size, 4.8 + size * 1.4, 3.6 + size, pal.main);
          p.oval(12, baseY - 6 - size, 3.4 + size, 2.2 + size * 0.6, pal.light);
          p.rect(8 - size * 0.5, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(14 + size * 0.5, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(16 + size * 0.6, baseY - 4 - size * 0.5, 4, 2, pal.dark);
          p.oval(10, baseY - 9 - size * 1.5, 3.2 + size * 1.2, 2.8 + size * 1.1, pal.dark);
          if (size >= 1) {
            p.rect(7 - size, baseY - 12 - size * 1.5, 2, 2, pal.accent);
            p.rect(12, baseY - 12 - size * 1.5, 2, 2, pal.accent);
          }
        }
        break;
      }

      case 'velociraptor': {
        if (!isBack) {
          // Cauda longa levantada
          p.rect(14, baseY - 7 - size * 1.2, 5 + size * 1.5, 2, pal.dark);
          if (isAdult) p.rect(19, baseY - 10, 3, 2, pal.accent); // penacho na cauda
          // Corpo ágil inclinado
          p.oval(11, baseY - 6 - size, 3.6 + size * 1.1, 2.6 + size * 0.7, pal.main);
          p.oval(10, baseY - 5 - size * 0.7, 2.4 + size * 0.7, 1.6 + size * 0.4, pal.belly);
          // Listras dorsais (Jovem e Adulto)
          if (size >= 1) {
            p.rect(10, baseY - 8 - size, 1, 2, pal.dark);
            p.rect(12, baseY - 8 - size, 1, 2, pal.dark);
            if (isAdult) p.rect(14, baseY - 9, 1, 2, pal.dark);
          }
          // Pernas e garra em foice
          p.rect(9, baseY - 3 - size * 0.5, 2, 3 + size * 0.5, pal.dark);
          p.rect(12, baseY - 3 - size * 0.5, 2, 3 + size * 0.5, pal.dark);
          p.px(8, baseY - 1, pal.accent); // garra falciforme
          // Pescoço e cabeça
          p.rect(7, baseY - 9 - size * 1.6, 2 + (isAdult ? 1 : 0), 4 + size, pal.main);
          p.oval(6, baseY - 10 - size * 2, 2.8 + size * 0.7, 2.0 + size * 0.5, pal.light);
          // Penacho flamejante na cabeça
          if (size >= 1) {
            p.rect(7, baseY - 12 - size * 2.2, 3 + size, 1, pal.accent);
            if (isAdult) p.rect(8, baseY - 14 - size, 3, 2, '#FFE066');
          }
          // Olho + cicatriz no adulto
          p.px(5, baseY - 10 - size * 2, '#121618');
          if (isAdult) p.px(6, baseY - 9 - size * 2, '#FFF2CC');
        } else {
          // Costas do Velociraptor
          p.rect(15, baseY - 8 - size, 5 + size, 2, pal.dark);
          p.oval(11, baseY - 6 - size, 3.8 + size * 1.1, 2.8 + size * 0.8, pal.main);
          p.rect(9, baseY - 3, 2, 3, pal.dark);
          p.rect(13, baseY - 3, 2, 3, pal.dark);
          p.oval(10, baseY - 10 - size * 1.8, 2.6 + size * 0.6, 2.2 + size * 0.6, pal.light);
          if (size >= 1) {
            p.rect(9, baseY - 13 - size * 2, 4, 2, pal.accent);
            p.rect(10, baseY - 7 - size, 4, 1, pal.dark);
          }
        }
        break;
      }

      case 'plesiossauro': {
        if (!isBack) {
          // Nadadeiras e corpo
          p.oval(13, baseY - 4 - size * 0.5, 4.5 + size * 1.2, 2.8 + size * 0.7, pal.main);
          p.oval(13, baseY - 3 - size * 0.3, 3.2 + size, 1.5 + size * 0.4, pal.belly);
          // Nadadeiras frontais/traseiras
          p.rect(8 - size, baseY - 2, 4 + size, 2, pal.dark);
          p.rect(15, baseY - 2, 4 + size, 2, pal.dark);
          // Pescoço longo em S
          const neckH = 5 + size * 2.5;
          p.rect(8, baseY - 5 - neckH, 2 + (isAdult ? 1 : 0), neckH, pal.main);
          p.rect(9, baseY - 5 - neckH, 1, neckH - 1, pal.light);
          // Cabeça
          p.oval(7, baseY - 6 - neckH, 2.4 + size * 0.6, 1.8 + size * 0.4, pal.light);
          p.px(6, baseY - 6 - neckH, '#121618');
          if (isAdult) {
            p.rect(8, baseY - 8 - neckH, 3, 1, pal.accent); // crista marinha
            p.px(12, baseY - 6, pal.accent);
            p.px(15, baseY - 6, pal.accent);
          }
        } else {
          p.oval(12, baseY - 4 - size * 0.5, 4.8 + size * 1.2, 3.0 + size * 0.7, pal.main);
          p.rect(6, baseY - 2, 4 + size, 2, pal.dark);
          p.rect(15, baseY - 2, 4 + size, 2, pal.dark);
          const neckH = 5 + size * 2.5;
          p.rect(11, baseY - 5 - neckH, 3, neckH, pal.main);
          p.oval(12, baseY - 6 - neckH, 2.4 + size * 0.5, 2.0 + size * 0.4, pal.light);
          if (isAdult) p.rect(12, baseY - 8 - neckH, 2, 2, pal.accent);
        }
        break;
      }

      case 'estegossauro': {
        if (!isBack) {
          // Cauda com espinhos (thagomizer no Adulto)
          p.rect(15, baseY - 5 - size, 5 + size, 2, pal.dark);
          if (isAdult) {
            p.px(19, baseY - 8, pal.accent);
            p.px(21, baseY - 8, pal.accent);
            p.px(20, baseY - 4, pal.accent);
          }
          // Corpo arqueado
          p.oval(12, baseY - 5 - size, 4.6 + size * 1.4, 3.4 + size, pal.main);
          p.oval(12, baseY - 3.5 - size * 0.5, 3.2 + size, 1.8 + size * 0.4, pal.belly);
          // Pernas
          p.rect(8, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(14, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          // Cabeça pequena baixa
          p.oval(5, baseY - 5 - size * 0.5, 2.2 + size * 0.4, 1.8 + size * 0.3, pal.light);
          p.px(4, baseY - 5 - size * 0.5, '#121618');
          // Placas dorsais (3 pequenas no filhote -> 5 altas no adulto)
          const plates = isAdult ? [7, 10, 13, 16] : [9, 12, 14];
          const ph = isAdult ? 4 : 2;
          plates.forEach((pxPos, idx) => {
            const h = idx === 1 || idx === 2 ? ph + 1 : ph;
            p.rect(pxPos, baseY - 8 - size * 2 - h + 2, 2, h, pal.accent);
          });
        } else {
          p.oval(12, baseY - 5 - size, 4.8 + size * 1.4, 3.6 + size, pal.main);
          p.rect(8, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(14, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          const ph = isAdult ? 5 : 2;
          for (let i = 0; i < (isAdult ? 4 : 3); i++) {
            p.rect(8 + i * 3, baseY - 9 - size - ph + 2, 2, ph, pal.accent);
          }
        }
        break;
      }

      case 'anquilossauro': {
        if (!isBack) {
          // Cauda com clava pesada
          p.rect(15, baseY - 4 - size * 0.5, 4 + size, 2, pal.dark);
          p.oval(19 + (isAdult ? 1 : 0), baseY - 4 - size * 0.5, isAdult ? 2.4 : 1.4, isAdult ? 2.0 : 1.2, pal.accent);
          // Carapaça blindada
          p.oval(11, baseY - 4 - size * 0.8, 5.2 + size * 1.4, 3.0 + size * 0.9, pal.dark);
          p.oval(11, baseY - 4.5 - size * 0.8, 4.4 + size * 1.1, 2.2 + size * 0.7, pal.main);
          // Espinhos da armadura
          for (let sx = 7; sx <= 15; sx += 2) {
            p.px(sx, baseY - 7 - size * 1.6, pal.accent);
            if (isAdult) p.px(sx, baseY - 5 - size, pal.light);
          }
          // Pernas curtas robustas
          p.rect(7, baseY - 2, 2 + (isAdult ? 1 : 0), 2, pal.dark);
          p.rect(13, baseY - 2, 2 + (isAdult ? 1 : 0), 2, pal.dark);
          // Cabeça blindada
          p.oval(5, baseY - 4 - size * 0.5, 2.4 + size * 0.5, 2.0 + size * 0.4, pal.light);
          p.px(4, baseY - 4 - size * 0.5, '#121618');
          if (isAdult) p.px(6, baseY - 6 - size, pal.accent);
        } else {
          p.oval(12, baseY - 4 - size * 0.8, 5.4 + size * 1.4, 3.2 + size * 0.9, pal.dark);
          p.oval(12, baseY - 4.5 - size * 0.8, 4.4 + size * 1.2, 2.3 + size * 0.7, pal.main);
          for (let sx = 7; sx <= 16; sx += 3) {
            p.rect(sx, baseY - 7 - size * 1.5, 2, isAdult ? 2 : 1, pal.accent);
          }
          p.oval(18, baseY - 3, isAdult ? 2.4 : 1.4, isAdult ? 2.0 : 1.2, pal.accent);
        }
        break;
      }

      case 'pteranodon': {
        const flyY = isAdult ? 11 : 13;
        const span = isAdult ? 9 : 5;
        if (!isBack) {
          // Asas abertas
          p.rect(12 - span, flyY - 1, span * 2, 3 + (isAdult ? 1 : 0), pal.main);
          p.rect(12 - span, flyY - 2, span * 2, 1, pal.dark);
          if (isAdult) {
            p.rect(12 - span, flyY + 2, 4, 2, pal.light);
            p.rect(12 + span - 4, flyY + 2, 4, 2, pal.light);
          }
          // Corpo central
          p.oval(12, flyY + 2, 2.4 + size * 0.6, 3.2 + size * 0.6, pal.light);
          // Cabeça, bico longo e crista cranial
          p.rect(8 - size, flyY - 3 - size, 4 + size, 2, pal.accent); // bico
          p.rect(12, flyY - 4 - size, 4 + size * 1.5, 2, pal.dark);  // crista traseira
          p.px(10, flyY - 3 - size, '#121618');
        } else {
          p.rect(12 - span, flyY - 1, span * 2, 3 + (isAdult ? 1 : 0), pal.dark);
          p.rect(12 - span + 1, flyY, span * 2 - 2, 2, pal.main);
          p.oval(12, flyY + 2, 2.6 + size * 0.6, 3.2 + size * 0.6, pal.main);
          p.rect(10, flyY - 4 - size, 5 + size, 2, pal.accent);
        }
        break;
      }

      case 'braquiossauro': {
        if (!isBack) {
          // Cauda
          p.rect(15, baseY - 4, 5, 2, pal.dark);
          // Corpo grande
          p.oval(13, baseY - 5 - size * 0.6, 4.4 + size * 1.2, 3.0 + size * 0.9, pal.main);
          p.oval(13, baseY - 3.5, 3.0 + size, 1.5 + size * 0.4, pal.belly);
          // Pernas colunares (frente mais alta que trás)
          p.rect(9, baseY - 4 - size * 0.5, 2 + (isAdult ? 1 : 0), 4 + size * 0.5, pal.dark);
          p.rect(14, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          // Pescoço altíssimo no adulto
          const neckH = isAdult ? 12 : 6;
          p.rect(8, baseY - 6 - neckH, 2 + (isAdult ? 1 : 0), neckH, pal.main);
          p.rect(9, baseY - 6 - neckH, 1, neckH, pal.light);
          // Cabeça com crista nasal
          p.oval(7, baseY - 7 - neckH, 2.4 + size * 0.5, 2.0 + size * 0.4, pal.light);
          p.px(6, baseY - 7 - neckH, '#121618');
          if (isAdult) {
            p.rect(6, baseY - 10 - neckH, 3, 2, pal.accent); // crista nasal
            p.px(12, baseY - 7, pal.accent);
            p.px(14, baseY - 6, pal.accent);
          }
        } else {
          p.oval(12, baseY - 5 - size * 0.6, 4.6 + size * 1.2, 3.2 + size * 0.9, pal.main);
          p.rect(9, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(14, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          const neckH = isAdult ? 12 : 6;
          p.rect(11, baseY - 6 - neckH, 3, neckH, pal.main);
          p.oval(12, baseY - 7 - neckH, 2.4 + size * 0.4, 2.0 + size * 0.4, pal.light);
          if (isAdult) p.rect(11, baseY - 10 - neckH, 3, 2, pal.accent);
        }
        break;
      }

      case 'espinossauro': {
        if (!isBack) {
          // Cauda aquática longa
          p.rect(15, baseY - 5 - size, 5 + size * 1.5, 2 + (isAlfa ? 1 : 0), pal.dark);
          // Vela dorsal característica (cresce muito até o Alfa!)
          const sailH = 3 + size * 2.5;
          p.oval(12, baseY - 8 - size - sailH * 0.4, 3.4 + size * 1.2, sailH * 0.7, pal.accent);
          p.oval(12, baseY - 7 - size - sailH * 0.25, 2.6 + size, sailH * 0.45, pal.light);
          // Corpo
          p.oval(12, baseY - 5 - size, 4.2 + size * 1.2, 2.8 + size * 0.8, pal.main);
          p.oval(11, baseY - 4 - size * 0.6, 2.8 + size * 0.8, 1.5 + size * 0.4, pal.belly);
          // Pernas
          p.rect(9, baseY - 3, 2 + (isAlfa ? 1 : 0), 3, pal.dark);
          p.rect(13, baseY - 3, 2 + (isAlfa ? 1 : 0), 3, pal.dark);
          // Focinho comprido de crocodiliano
          p.rect(3, baseY - 9 - size * 1.5, 5 + size, 2 + (isAlfa ? 1 : 0), pal.light);
          p.oval(7, baseY - 9 - size * 1.5, 2.2 + size * 0.5, 2.0 + size * 0.4, pal.main);
          p.px(6, baseY - 10 - size * 1.5, '#121618');
          if (isAlfa) {
            p.px(4, baseY - 7 - size * 1.5, '#FFFFFF'); // dente
            p.px(6, baseY - 7 - size * 1.5, '#FFFFFF');
          }
        } else {
          const sailH = 3 + size * 2.5;
          p.oval(12, baseY - 8 - size - sailH * 0.4, 3.6 + size * 1.2, sailH * 0.75, pal.accent);
          p.oval(12, baseY - 5 - size, 4.4 + size * 1.2, 3.0 + size * 0.8, pal.main);
          p.rect(9, baseY - 3, 2 + (isAlfa ? 1 : 0), 3, pal.dark);
          p.rect(14, baseY - 3, 2 + (isAlfa ? 1 : 0), 3, pal.dark);
        }
        break;
      }

      case 'trex': {
        if (!isBack) {
          // Cauda musculosa
          p.rect(15, baseY - 6 - size * 1.2, 5 + size * 1.5, 2 + (isAlfa ? 1 : 0), pal.dark);
          // Corpo bípede maciço
          p.oval(12, baseY - 6 - size * 1.2, 4.0 + size * 1.3, 3.2 + size, pal.main);
          p.oval(10, baseY - 5 - size, 2.6 + size * 0.8, 2.0 + size * 0.6, pal.belly);
          // Pernas fortes
          p.rect(9, baseY - 4, 3, 4, pal.dark);
          p.rect(13, baseY - 4, 3, 4, pal.dark);
          // Bracinhos curtos clássicos
          p.rect(7, baseY - 6 - size, 2, 1, pal.light);
          // Cabeça colossal
          p.rect(4 - size * 0.5, baseY - 12 - size * 2.2, 5 + size * 1.5, 4 + size, pal.main);
          p.rect(4 - size * 0.5, baseY - 12 - size * 2.2, 5 + size * 1.5, 1, pal.light);
          // Olho + crista óssea + dentes expostos no Jovem/Alfa
          p.px(6, baseY - 11 - size * 2.2, '#FFE066');
          p.px(5, baseY - 11 - size * 2.2, '#121618');
          if (size >= 1) {
            p.px(4, baseY - 9 - size * 1.4, '#FFFFFF');
            p.px(6, baseY - 9 - size * 1.4, '#FFFFFF');
            p.rect(11, baseY - 9 - size * 1.3, 1, 3, pal.dark);
            p.rect(13, baseY - 9 - size * 1.3, 1, 3, pal.dark);
          }
          if (isAlfa) {
            p.rect(6, baseY - 14 - size * 2, 3, 2, pal.accent); // crista superciliar Alfa
            p.px(7, baseY - 10 - size * 2, '#F7C2B0');         // cicatriz de batalha
            p.px(8, baseY - 9 - size * 2, '#F7C2B0');
          }
        } else {
          p.rect(15, baseY - 6 - size, 5 + size, 2 + (isAlfa ? 1 : 0), pal.dark);
          p.oval(12, baseY - 6 - size * 1.2, 4.2 + size * 1.3, 3.4 + size, pal.main);
          p.rect(9, baseY - 4, 3, 4, pal.dark);
          p.rect(13, baseY - 4, 3, 4, pal.dark);
          p.rect(8, baseY - 12 - size * 2.2, 6 + size, 4 + size, pal.main);
          if (isAlfa) {
            p.rect(9, baseY - 14 - size * 2, 4, 2, pal.accent);
            p.rect(11, baseY - 8 - size, 2, 4, pal.dark);
          }
        }
        break;
      }

      case 'compsognato': {
        if (!isBack) {
          p.rect(14, baseY - 5 - size, 6 + size, 1 + (isAdult ? 1 : 0), pal.dark);
          p.oval(11, baseY - 5 - size * 0.7, 3.0 + size, 2.2 + size * 0.6, pal.main);
          p.rect(10, baseY - 3, 1 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(12, baseY - 3, 1 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(8, baseY - 8 - size * 1.4, 2, 4 + size, pal.main);
          p.oval(7, baseY - 9 - size * 1.6, 2.2 + size * 0.5, 1.8 + size * 0.4, pal.light);
          p.px(6, baseY - 9 - size * 1.6, '#121618');
          if (isAdult) {
            p.rect(7, baseY - 12 - size * 1.5, 4, 2, pal.accent); // crista folhosa
          }
        } else {
          p.rect(14, baseY - 5 - size, 6, 2, pal.dark);
          p.oval(11, baseY - 5 - size * 0.7, 3.2 + size, 2.4 + size * 0.6, pal.main);
          p.oval(11, baseY - 9 - size * 1.5, 2.2 + size * 0.5, 2.0 + size * 0.4, pal.light);
          if (isAdult) p.rect(10, baseY - 12 - size * 1.5, 3, 2, pal.accent);
        }
        break;
      }

      case 'paquicefalossauro': {
        if (!isBack) {
          p.rect(14, baseY - 6 - size, 6, 2, pal.dark);
          p.oval(12, baseY - 6 - size, 3.8 + size * 1.1, 2.8 + size * 0.8, pal.main);
          p.rect(9, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(13, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          // Cabeça com domo espesso
          p.oval(6, baseY - 9 - size * 1.5, 2.8 + size * 0.8, 2.4 + size * 0.7, pal.light);
          p.oval(6, baseY - 10.5 - size * 1.8, 2.4 + size * 0.8, 1.4 + size * 0.5, pal.accent); // cúpula óssea
          p.px(5, baseY - 8 - size * 1.5, '#121618');
          if (isAdult) {
            p.px(8, baseY - 11 - size * 1.5, '#FFF2CC');
            p.px(9, baseY - 10 - size * 1.5, '#FFF2CC');
          }
        } else {
          p.oval(12, baseY - 6 - size, 4.0 + size * 1.1, 3.0 + size * 0.8, pal.main);
          p.oval(12, baseY - 10 - size * 1.6, 3.0 + size * 0.8, 2.2 + size * 0.6, pal.accent);
          p.rect(9, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
          p.rect(13, baseY - 3, 2 + (isAdult ? 1 : 0), 3, pal.dark);
        }
        break;
      }

      case 'ictiossauro': {
        const swimY = 14;
        if (!isBack) {
          // Cauda crescente
          p.rect(16 + size, swimY - 3 - size, 2, 6 + size * 2, pal.dark);
          // Barbatana dorsal alta no adulto
          p.rect(11, swimY - 4 - size * 1.8, 2 + (isAdult ? 1 : 0), 3 + size * 1.5, pal.dark);
          // Corpo hidrodinâmico
          p.oval(11, swimY, 5.0 + size * 1.4, 2.4 + size * 0.7, pal.main);
          p.oval(11, swimY + 1, 3.8 + size, 1.2 + size * 0.3, pal.belly);
          // Focinho pontudo
          p.rect(3 - (isAdult ? 1 : 0), swimY, 4 + size, 1 + (isAdult ? 1 : 0), pal.light);
          p.px(6, swimY - 1, '#121618');
          if (isAdult) p.px(12, swimY - 5, pal.accent);
        } else {
          p.oval(12, swimY, 5.2 + size * 1.4, 2.6 + size * 0.7, pal.main);
          p.rect(11, swimY - 4 - size * 1.8, 3, 3 + size * 1.5, pal.dark);
          p.rect(17, swimY - 3 - size, 2, 6 + size * 2, pal.dark);
        }
        break;
      }
    }

    addPixelOutline(ctx, 24, 24, '#121618');
    spriteCache.set(key, canvas);
    return canvas;
  }

  function getDinoIconUrl(speciesId) {
    if (iconDataUrlCache.has(speciesId)) return iconDataUrlCache.get(speciesId);
    const sprite = getDinoSprite(speciesId, 'front');
    const url = sprite.toDataURL();
    iconDataUrlCache.set(speciesId, url);
    return url;
  }

  /* Tileset 16x16 pré-renderizado em canvases offscreen */
  const tileCache = new Map();

  function getTileCanvas(tileId, animFrame = 0) {
    const key = `${tileId}_${animFrame}`;
    if (tileCache.has(key)) return tileCache.get(key);

    const c = makeOffscreen(TILE_SIZE, TILE_SIZE);
    const ctx = c.getContext('2d');

    const fill = (color) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 16, 16);
    };

    switch (tileId) {
      case 0: // Grama do acampamento/vale
        fill('#4D8C4A');
        ctx.fillStyle = '#5CA055';
        ctx.fillRect(2, 3, 2, 2);
        ctx.fillRect(10, 9, 2, 2);
        ctx.fillStyle = '#3F783D';
        ctx.fillRect(6, 12, 2, 1);
        ctx.fillRect(12, 2, 1, 2);
        break;

      case 1: // Mato alto (Vale da Samambaia — Filhotes)
        fill('#3B783A');
        ctx.fillStyle = '#255928';
        for (let x = 1; x < 15; x += 3) {
          ctx.fillRect(x, 3, 2, 11);
        }
        ctx.fillStyle = '#62B356';
        for (let x = 2; x < 15; x += 3) {
          ctx.fillRect(x, 2 + (animFrame % 2), 1, 8);
        }
        ctx.fillStyle = '#87D16B';
        ctx.fillRect(3, 4, 1, 2);
        ctx.fillRect(11, 6, 1, 2);
        break;

      case 2: // Trilha de terra
        fill('#C2A36B');
        ctx.fillStyle = '#B0905A';
        ctx.fillRect(2, 2, 3, 2);
        ctx.fillRect(10, 10, 4, 2);
        ctx.fillStyle = '#D4B77E';
        ctx.fillRect(7, 5, 2, 2);
        ctx.fillRect(3, 12, 2, 1);
        break;

      case 3: // Árvore jurássica (colisão)
        fill('#3E733B');
        ctx.fillStyle = '#5C3D24';
        ctx.fillRect(6, 10, 4, 6);
        ctx.fillStyle = '#1E4C28';
        ctx.fillRect(1, 2, 14, 9);
        ctx.fillStyle = '#2E6E3B';
        ctx.fillRect(2, 1, 12, 8);
        ctx.fillStyle = '#4E9952';
        ctx.fillRect(4, 2, 7, 4);
        break;

      case 4: // Água animada (colisão)
        fill('#257299');
        ctx.fillStyle = '#3D96BF';
        const wx = animFrame % 2 === 0 ? 2 : 5;
        ctx.fillRect(wx, 4, 5, 2);
        ctx.fillRect((wx + 6) % 12, 11, 5, 2);
        ctx.fillStyle = '#8CD2ED';
        ctx.fillRect(wx + 1, 4, 2, 1);
        break;

      case 5: // Rocha / paredão (colisão)
        fill('#5A524C');
        ctx.fillStyle = '#7A7068';
        ctx.fillRect(1, 2, 14, 12);
        ctx.fillStyle = '#998E84';
        ctx.fillRect(2, 2, 10, 4);
        ctx.fillStyle = '#3E3834';
        ctx.fillRect(1, 12, 14, 3);
        ctx.fillRect(12, 4, 3, 10);
        break;

      case 6: // Ponte de madeira
        fill('#257299');
        ctx.fillStyle = '#8C5B32';
        ctx.fillRect(0, 1, 16, 14);
        ctx.fillStyle = '#B07946';
        for (let x = 1; x < 16; x += 4) {
          ctx.fillRect(x, 2, 3, 12);
        }
        ctx.fillStyle = '#57361B';
        ctx.fillRect(0, 1, 16, 2);
        ctx.fillRect(0, 13, 16, 2);
        break;

      case 7: // Tenda Centro de Cura (colisão)
        fill('#4D8C4A');
        ctx.fillStyle = '#EDE2C8';
        ctx.fillRect(1, 4, 14, 11);
        ctx.fillStyle = '#2F6E49';
        ctx.fillRect(0, 1, 16, 5);
        ctx.fillStyle = '#D94E34';
        ctx.fillRect(7, 2, 2, 4);
        ctx.fillRect(6, 3, 4, 2);
        ctx.fillStyle = '#30383C';
        ctx.fillRect(6, 9, 4, 6);
        break;

      case 8: // Terminal de Cercado (colisão)
        fill('#C2A36B');
        ctx.fillStyle = '#39464E';
        ctx.fillRect(2, 1, 12, 14);
        ctx.fillStyle = animFrame % 2 === 0 ? '#5BD2F0' : '#3FA8C9';
        ctx.fillRect(4, 3, 8, 6);
        ctx.fillStyle = '#E6A832';
        ctx.fillRect(4, 11, 3, 2);
        ctx.fillRect(9, 11, 3, 2);
        break;

      case 9: // Posto de Suprimentos (colisão)
        fill('#4D8C4A');
        ctx.fillStyle = '#E6A832';
        ctx.fillRect(1, 1, 14, 5);
        ctx.fillStyle = '#B56E18';
        ctx.fillRect(3, 1, 2, 5);
        ctx.fillRect(9, 1, 2, 5);
        ctx.fillStyle = '#8C5B32';
        ctx.fillRect(2, 6, 12, 9);
        ctx.fillStyle = '#F2E8CF';
        ctx.fillRect(4, 8, 8, 4);
        break;

      case 10: // Placa de madeira (colisão interativa)
        fill('#4D8C4A');
        ctx.fillStyle = '#5E3D22';
        ctx.fillRect(7, 9, 2, 6);
        ctx.fillStyle = '#A87645';
        ctx.fillRect(2, 2, 12, 8);
        ctx.fillStyle = '#F2E8CF';
        ctx.fillRect(4, 4, 8, 1);
        ctx.fillRect(4, 6, 6, 1);
        break;

      case 11: // Solo do Planalto das Cristas
        fill('#9C8868');
        ctx.fillStyle = '#8A7658';
        ctx.fillRect(2, 3, 3, 2);
        ctx.fillRect(10, 11, 3, 2);
        ctx.fillStyle = '#B09C7A';
        ctx.fillRect(9, 4, 2, 2);
        break;

      case 12: // Mato médio dourado (Planalto — Jovens Nv. 8-13)
        fill('#8A7648');
        ctx.fillStyle = '#695428';
        for (let x = 1; x < 15; x += 3) {
          ctx.fillRect(x, 3, 2, 11);
        }
        ctx.fillStyle = '#D9B24C';
        for (let x = 2; x < 15; x += 3) {
          ctx.fillRect(x, 2 + (animFrame % 2), 1, 9);
        }
        break;

      case 13: // Solo de basalto (Desfiladeiro Vulcânico)
        fill('#3B393D');
        ctx.fillStyle = '#2B292D';
        ctx.fillRect(2, 3, 4, 2);
        ctx.fillRect(10, 10, 4, 3);
        ctx.fillStyle = '#4E4B52';
        ctx.fillRect(8, 3, 2, 2);
        break;

      case 14: // Lava animada (colisão)
        fill('#C73B1C');
        ctx.fillStyle = '#F07824';
        const lx = animFrame % 2 === 0 ? 1 : 4;
        ctx.fillRect(lx, 3, 6, 3);
        ctx.fillRect((lx + 6) % 11, 10, 6, 3);
        ctx.fillStyle = '#FFE066';
        ctx.fillRect(lx + 2, 4, 2, 1);
        ctx.fillRect((lx + 8) % 12, 11, 2, 1);
        break;

      case 15: // Mato vulcânico / cinzas (Desfiladeiro — Adultos/Alfas)
        fill('#4A322E');
        ctx.fillStyle = '#2E1B18';
        for (let x = 1; x < 15; x += 3) {
          ctx.fillRect(x, 3, 2, 11);
        }
        ctx.fillStyle = '#D95A34';
        for (let x = 2; x < 15; x += 3) {
          ctx.fillRect(x, 2 + (animFrame % 2), 1, 8);
        }
        ctx.fillStyle = '#F6B846';
        ctx.fillRect(5, 5, 1, 2);
        ctx.fillRect(11, 7, 1, 2);
        break;

      case 16: // Passagem / Portal de área
        fill('#C2A36B');
        ctx.fillStyle = animFrame % 2 === 0 ? '#F6CE62' : '#E6A832';
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#FFF5D1';
        ctx.fillRect(6, 6, 4, 4);
        break;

      case 17: // Fogueira do acampamento (animada, colisão)
        fill('#C2A36B');
        ctx.fillStyle = '#5E3D22';
        ctx.fillRect(3, 11, 10, 3);
        ctx.fillStyle = '#D94E34';
        ctx.fillRect(5, 5 + (animFrame % 2), 6, 7);
        ctx.fillStyle = '#F6CE62';
        ctx.fillRect(6, 7 - (animFrame % 2), 4, 4);
        break;
    }

    tileCache.set(key, c);
    return c;
  }

  // Desenha personagem 16x16 (protagonista ou NPC)
  function drawCharacter(ctx, x, y, style, dir = 'down', step = 0) {
    const px = Math.round(x);
    const py = Math.round(y);
    // Sombra no chão
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(px + 3, py + 13, 10, 3);

    const colors = {
      player:   { hat: '#D94E34', shirt: '#2F6E49', pants: '#2C4257', skin: '#F2C69B' },
      prof:     { hat: '#E8E4D8', shirt: '#F2EFE6', pants: '#5E4B3C', skin: '#ECC096' },
      nurse:    { hat: '#F2E8CF', shirt: '#3E9B6C', pants: '#2A5942', skin: '#F5CCA8' },
      merchant: { hat: '#E6A832', shirt: '#8C5B32', pants: '#3B2B1E', skin: '#E5B285' },
      scout:    { hat: '#2C7DA0', shirt: '#4C7A52', pants: '#3A3A3A', skin: '#DDA678' },
      leader:   { hat: '#1E2428', shirt: '#B52B1E', pants: '#1C1E21', skin: '#E8B88C' }
    }[style] || { hat: '#D94E34', shirt: '#2F6E49', pants: '#2C4257', skin: '#F2C69B' };

    // Pernas (animação de passo)
    const leftLegY = step % 2 === 1 ? 11 : 12;
    const rightLegY = step % 2 === 1 ? 12 : 11;
    ctx.fillStyle = '#121618';
    ctx.fillRect(px + 4, py + leftLegY, 3, 3);
    ctx.fillRect(px + 9, py + rightLegY, 3, 3);
    ctx.fillStyle = colors.pants;
    ctx.fillRect(px + 5, py + leftLegY, 2, 2);
    ctx.fillRect(px + 9, py + rightLegY, 2, 2);

    // Tronco
    ctx.fillStyle = '#121618';
    ctx.fillRect(px + 3, py + 7, 10, 5);
    ctx.fillStyle = colors.shirt;
    ctx.fillRect(px + 4, py + 8, 8, 4);

    // Cabeça e chapéu de explorador
    ctx.fillStyle = '#121618';
    ctx.fillRect(px + 3, py + 1, 10, 7);
    ctx.fillStyle = colors.skin;
    ctx.fillRect(px + 4, py + 3, 8, 4);
    ctx.fillStyle = colors.hat;
    ctx.fillRect(px + 3, py + 1, 10, 3);
    if (style === 'leader') {
      ctx.fillStyle = '#F6CE62';
      ctx.fillRect(px + 6, py + 2, 4, 1);
    }

    // Olhos conforme direção
    ctx.fillStyle = '#121618';
    if (dir === 'down') {
      ctx.fillRect(px + 5, py + 5, 1, 2);
      ctx.fillRect(px + 10, py + 5, 1, 2);
    } else if (dir === 'left') {
      ctx.fillRect(px + 5, py + 5, 1, 2);
    } else if (dir === 'right') {
      ctx.fillRect(px + 10, py + 5, 1, 2);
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
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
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
        tone(170, 0.04, 'triangle', 0.05, 0);
        tone(220, 0.03, 'triangle', 0.04, 0.03);
      },
      ui: () => tone(520, 0.05, 'square', 0.05),
      back: () => tone(320, 0.06, 'square', 0.05),
      encounter: () => {
        [330, 392, 494, 659, 523, 659, 784].forEach((f, i) => {
          tone(f, 0.07, 'square', 0.07, i * 0.06);
        });
      },
      hit: (superEff = false) => {
        tone(superEff ? 180 : 140, 0.11, 'sawtooth', 0.09, 0);
        if (superEff) {
          tone(520, 0.09, 'square', 0.07, 0.07);
          tone(720, 0.11, 'square', 0.07, 0.14);
        }
      },
      throwSphere: () => {
        tone(380, 0.06, 'triangle', 0.07, 0);
        tone(560, 0.08, 'triangle', 0.07, 0.07);
      },
      wobble: () => tone(260, 0.07, 'square', 0.05, 0),
      capture: () => {
        [440, 554, 659, 880].forEach((f, i) => tone(f, 0.12, 'square', 0.08, i * 0.1));
      },
      heal: () => {
        [392, 494, 587, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.08, i * 0.09));
      },
      evolve: () => {
        [330, 392, 440, 523, 587, 659, 784, 1046].forEach((f, i) => {
          tone(f, 0.11, 'square', 0.08, i * 0.085);
        });
      },
      victory: () => {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'square', 0.08, i * 0.11));
      }
    };
  })();

  /* ========================================================================
     5. MAPAS DAS 4 ÁREAS INTERCONECTADAS E NPCS
     ======================================================================== */

  const SOLID_TILES = new Set([3, 4, 5, 7, 8, 9, 10, 14, 17]);
  const ENCOUNTER_TILES = new Set([1, 12, 15]);

  // Legenda de caracteres para montar mapas legíveis 20x15
  const CHAR_TO_TILE = {
    '.': 0,  // grama
    'g': 1,  // mato alto verde (Filhotes)
    'p': 2,  // trilha
    'T': 3,  // árvore
    '~': 4,  // água
    '#': 5,  // rocha
    '=': 6,  // ponte
    'H': 7,  // tenda de cura
    'C': 8,  // terminal de cercado
    'S': 9,  // suprimentos
    '!': 10, // placa
    ',': 11, // solo planalto
    'm': 12, // mato médio dourado (Jovens)
    '_': 13, // solo basalto
    'L': 14, // lava
    'v': 15, // mato vulcânico (Adultos/Alfas)
    'P': 16, // portal de área
    'F': 17  // fogueira
  };

  function parseMap(rows) {
    return rows.map((row) => Array.from(row, (ch) => CHAR_TO_TILE[ch] ?? 0));
  }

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
        'T........pp........T',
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
            'Bem-vindo ao Centro de Cura! Vou restaurar o vigor de todos os seus dinossauros.',
            'Pronto! Sua equipe está 100% recuperada e seu progresso foi salvo automaticamente.'
          ]
        },
        {
          id: 'storage', name: 'Terminal de Cercado', style: 'scout', x: 12, y: 5, dir: 'down',
          action: 'storage',
          lines: [
            'Este terminal conecta você ao Cercado do Acampamento. Aqui você organiza sua equipe ativa de até 6 dinossauros.'
          ]
        },
        {
          id: 'merchant', name: 'Mercador Téo', style: 'merchant', x: 15, y: 2, dir: 'down',
          action: 'shop',
          lines: [
            'Olá, explorador! Tenho Poções e esferas de Âmbar para suas expedições.'
          ]
        },
        {
          id: 'prof', name: 'Prof. Fóssil', style: 'prof', x: 9, y: 9, dir: 'up',
          action: 'prof',
          lines: []
        },
        {
          id: 'sign_camp', name: 'Placa do Acampamento', style: null, x: 7, y: 4, dir: 'down',
          lines: [
            'NORTE: Vale da Samambaia (Filhotes Nv. 2–7). Fogo > Planta > Água > Fogo; Rocha vence Fogo!'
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
          id: 'bia', name: 'Exploradora Bia', style: 'scout', x: 8, y: 10, dir: 'right',
          lines: [
            'No mato alto do Vale da Samambaia vivem principalmente Filhotes! Eles são fáceis de capturar com Âmbar.',
            'Dica de campo: enfraqueça o HP do selvagem antes de lançar o Âmbar para aumentar muito a chance de captura!'
          ]
        },
        {
          id: 'leo', name: 'Rastreador Léo', style: 'scout', x: 11, y: 3, dir: 'left',
          trainerId: 'leo',
          trainerName: 'Rastreador Léo',
          rewardCredits: 90,
          team: [
            { speciesId: 24, level: 4 }, // Compsognato Filhote
            { speciesId: 10, level: 5 }  // Estegossauro Filhote
          ],
          lines: [
            'Ei! Quer testar seus Filhotes em um duelo amigável de treinamento?'
          ],
          afterLines: [
            'Ótima batalha! Continue para leste até o Planalto das Cristas quando seus dinos estiverem mais fortes.'
          ]
        },
        {
          id: 'sign_valley', name: 'Placa do Vale', style: null, x: 13, y: 11, dir: 'down',
          lines: [
            'SUL: Acampamento Base (Centro de Cura) · LESTE: Planalto das Cristas (Dinossauros Jovens Nv. 8–13).'
          ]
        }
      ],
      // Vale da Samambaia: apenas Filhotes (Nv. 2-7)
      encounters: [
        { speciesId: 24, minLv: 2, maxLv: 5, weight: 22 }, // Compsognato Filhote
        { speciesId: 10, minLv: 3, maxLv: 6, weight: 16 }, // Estegossauro Filhote
        { speciesId: 28, minLv: 3, maxLv: 6, weight: 15 }, // Ictiossauro Filhote
        { speciesId: 14, minLv: 3, maxLv: 6, weight: 15 }, // Pteranodon Filhote
        { speciesId: 12, minLv: 4, maxLv: 7, weight: 10 }, // Anquilossauro Filhote
        { speciesId: 26, minLv: 4, maxLv: 7, weight: 8 },  // Paquicefalossauro Filhote
        { speciesId: 16, minLv: 4, maxLv: 7, weight: 7 },  // Braquiossauro Filhote (raro)
        { speciesId: 18, minLv: 5, maxLv: 7, weight: 5 },  // Espinossauro Filhote (raro)
        { speciesId: 1,  minLv: 4, maxLv: 6, weight: 2 }   // Triceratops Filhote (muito raro)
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
            'No Planalto das Cristas os dinossauros já cresceram para o estágio Jovem! Deixe-me cuidar da sua equipe aqui no acampamento avançado.',
            'Equipe restaurada! Ao norte fica o Desfiladeiro Vulcânico, lar dos Adultos e Alfas.'
          ]
        },
        {
          id: 'caio', name: 'Caçador Caio', style: 'scout', x: 11, y: 4, dir: 'down',
          trainerId: 'caio',
          trainerName: 'Caçador Caio',
          rewardCredits: 160,
          team: [
            { speciesId: 5, level: 9 },  // Velociraptor Jovem
            { speciesId: 8, level: 10 }  // Plesiossauro Jovem
          ],
          lines: [
            'Meus dinossauros já cresceram para o estágio Jovem! Vamos ver se sua equipe dá conta!'
          ],
          afterLines: [
            'Impressionante! Com essa força você pode encarar o Desfiladeiro Vulcânico ao norte.'
          ]
        },
        {
          id: 'sign_plateau', name: 'Placa do Planalto', style: null, x: 13, y: 9, dir: 'down',
          lines: [
            'NORTE: Desfiladeiro Vulcânico (Adultos e Alfas Nv. 14+ e Líder Ignis) · OESTE: Vale da Samambaia.'
          ]
        }
      ],
      // Planalto das Cristas: estágios Jovens / transição (Nv. 8-13)
      encounters: [
        { speciesId: 2,  minLv: 8, maxLv: 12, weight: 16 }, // Triceratops Jovem
        { speciesId: 5,  minLv: 8, maxLv: 12, weight: 16 }, // Velociraptor Jovem
        { speciesId: 8,  minLv: 8, maxLv: 12, weight: 16 }, // Plesiossauro Jovem
        { speciesId: 19, minLv: 9, maxLv: 13, weight: 12 }, // Espinossauro Jovem
        { speciesId: 22, minLv: 9, maxLv: 13, weight: 10 }, // T-Rex Jovem
        { speciesId: 21, minLv: 8, maxLv: 10, weight: 8 },  // T-Rex Filhote (raro p/ criar desde filhote)
        { speciesId: 12, minLv: 8, maxLv: 11, weight: 8 },  // Anquilossauro Filhote
        { speciesId: 14, minLv: 8, maxLv: 11, weight: 7 },  // Pteranodon Filhote
        { speciesId: 26, minLv: 8, maxLv: 11, weight: 7 }   // Paquicefalossauro Filhote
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
          id: 'ignis', name: 'Líder Ignis', style: 'leader', x: 9, y: 2, dir: 'down',
          trainerId: 'ignis',
          isBoss: true,
          trainerName: 'Líder de Expedição Ignis',
          rewardCredits: 500,
          team: [
            { speciesId: 15, level: 15 }, // Pteranodon Adulto
            { speciesId: 13, level: 16 }, // Anquilossauro Adulto
            { speciesId: 23, level: 18 }  // T-Rex Alfa
          ],
          lines: [
            'Sou Ignis, Líder da Expedição Vulcânica! Apenas exploradores que dominaram o crescimento de sua equipe resistem ao calor daqui.',
            'Prepare-se para enfrentar meus dinossauros Adultos e meu T-Rex Alfa!'
          ],
          afterLines: [
            'Você provou ser um verdadeiro Mestre da Expedição! Quer uma revanche contra meus Alfas?'
          ]
        },
        {
          id: 'sign_volcano', name: 'Placa Vulcânica', style: null, x: 14, y: 10, dir: 'down',
          lines: [
            'PERIGO: Dinossauros Adultos e Alfas (Nv. 14–18). Ao norte aguarda o Líder de Expedição Ignis.'
          ]
        }
      ],
      // Desfiladeiro Vulcânico: Adultos e Alfas (Nv. 14-18)
      encounters: [
        { speciesId: 15, minLv: 14, maxLv: 17, weight: 16 }, // Pteranodon Adulto
        { speciesId: 13, minLv: 14, maxLv: 17, weight: 16 }, // Anquilossauro Adulto
        { speciesId: 27, minLv: 14, maxLv: 17, weight: 14 }, // Paquicefalossauro Adulto
        { speciesId: 11, minLv: 14, maxLv: 17, weight: 12 }, // Estegossauro Adulto
        { speciesId: 25, minLv: 14, maxLv: 16, weight: 10 }, // Compsognato Adulto
        { speciesId: 17, minLv: 15, maxLv: 18, weight: 10 }, // Braquiossauro Adulto
        { speciesId: 6,  minLv: 15, maxLv: 17, weight: 8 },  // Velociraptor Adulto
        { speciesId: 20, minLv: 15, maxLv: 18, weight: 7 },  // Espinossauro Alfa
        { speciesId: 23, minLv: 16, maxLv: 18, weight: 7 }   // T-Rex Alfa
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

  function createDinoInstance(speciesId, level) {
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

  function createFreshState() {
    return {
      version: 1,
      started: false,
      mapId: 'camp',
      player: { x: 9, y: 6, dir: 'down' },
      credits: 150,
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
      savedAt: null
    };
  }

  let state = createFreshState();

  function markSeen(speciesId) {
    if (!state.dexSeen.includes(speciesId)) state.dexSeen.push(speciesId);
  }

  function markCaught(speciesId) {
    markSeen(speciesId);
    if (!state.dexCaught.includes(speciesId)) state.dexCaught.push(speciesId);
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

  function loadRawSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return validateSaveData(parsed) ? parsed : null;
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
     7. MOTOR DE EXPLORAÇÃO, DIÁLOGOS E BATALHA POR TURNOS
     ======================================================================== */

  let mode = 'TITLE'; // TITLE | STARTER | EXPLORE | DIALOGUE | TRANSITION | BATTLE
  let animTick = 0;
  let lastFrameTime = 0;
  let toastTimer = null;

  // Movimento suave tile-a-tile
  const moveState = {
    moving: false,
    fromX: 9, fromY: 6,
    toX: 9, toY: 6,
    progress: 0,
    stepCount: 0,
    heldDirs: []
  };

  // Diálogo ativo
  const dialogueState = {
    speaker: '',
    lines: [],
    index: 0,
    onComplete: null
  };

  // Transição de batalha
  const transitionState = {
    timer: 0,
    duration: 0.65,
    pendingBattle: null
  };

  // Estado da batalha
  let battle = null;

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function updateTopHud() {
    const areaEl = document.getElementById('hud-area');
    const creditsEl = document.getElementById('hud-credits');
    const badgeEl = document.getElementById('hud-badge');
    areaEl.textContent = MAPS[state.mapId]?.name || 'DinoDex';
    creditsEl.textContent = `${state.credits} CR`;
    badgeEl.classList.toggle('hidden', !state.badgeIgnis);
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

  function interactFacing() {
    const map = MAPS[state.mapId];
    const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offsets[state.player.dir] || [0, 1];
    const tx = state.player.x + dx;
    const ty = state.player.y + dy;

    const npc = map.npcs.find((n) => n.x === tx && n.y === ty);
    if (!npc) return;

    // Vira NPC para o jogador
    const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
    if (npc.style) npc.dir = opposite[state.player.dir];

    if (npc.action === 'heal') {
      startDialogue(npc.name, npc.lines, () => healFullParty());
      return;
    }
    if (npc.action === 'storage') {
      startDialogue(npc.name, npc.lines, () => openPartyModal('storage'));
      return;
    }
    if (npc.action === 'shop') {
      // Proteção contra soft-lock: entrega Âmbar de emergência se o jogador zerar esferas e créditos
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
    if (npc.action === 'prof') {
      const speciesCaught = new Set(state.dexCaught.map((id) => SPECIES_MAP[id].speciesKey)).size;
      const lines = [
        `Excelente expedição! Você já catalogou ${state.dexCaught.length}/29 estágios (${speciesCaught}/12 espécies).`,
        'Lembre-se: Filhotes vivem no Vale da Samambaia, Jovens no Planalto das Cristas e Adultos/Alfas no Desfiladeiro Vulcânico.',
        state.badgeIgnis
          ? 'Parabéns pela Insígnia Ignis! Agora tente completar todo o DinoDex evoluindo seus dinossauros!'
          : 'Seu objetivo principal é fortalecer sua equipe e desafiar o Líder Ignis no Desfiladeiro Vulcânico!'
      ];
      startDialogue(npc.name, lines);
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

    const map = MAPS[state.mapId];

    // Verifica portal/transição entre áreas
    const warp = map.warps.find((w) => w.x === state.player.x && w.y === state.player.y);
    if (warp) {
      state.mapId = warp.targetMap;
      state.player.x = warp.tx;
      state.player.y = warp.ty;
      moveState.heldDirs = [];
      updateTopHud();
      Sound.ui();
      showToast(`Área: ${MAPS[state.mapId].name}`);
      saveGame(true);
      return;
    }

    // Verifica mato alto para encontro aleatório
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
      if (r <= 0) {
        pick = entry;
        break;
      }
    }
    const level = pick.minLv + Math.floor(Math.random() * (pick.maxLv - pick.minLv + 1));
    return createDinoInstance(pick.speciesId, level);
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
    const leadIdx = firstAlivePartyIndex();
    if (leadIdx < 0) {
      healFullParty();
    }
    const activeIdx = Math.max(0, firstAlivePartyIndex());
    const enemy = config.enemyTeam[0];
    markSeen(enemy.speciesId);

    battle = {
      kind: config.kind, // 'wild' | 'trainer'
      trainerId: config.trainerId || null,
      trainerName: config.trainerName || '',
      isBoss: Boolean(config.isBoss),
      rewardCredits: config.rewardCredits || 0,
      theme: MAPS[state.mapId].theme,
      playerIndex: activeIdx,
      enemyTeam: config.enemyTeam,
      enemyIndex: 0,
      phase: 'MESSAGE', // MESSAGE | MENU | ANIMATING | EVOLVE | END
      submenu: 'root',  // root | moves | bag | party
      focusIndex: 0,
      forcedSwitch: false,
      queue: [],
      message: '',
      // Estados visuais no canvas
      playerHpVis: state.party[activeIdx].hp,
      enemyHpVis: enemy.hp,
      playerXpVis: state.party[activeIdx].xp,
      shakeTimer: 0,
      flashTarget: null, // 'player' | 'enemy'
      flashTimer: 0,
      lungeTarget: null,
      lungeTimer: 0,
      captureAnim: null, // { t, stage, wobbles, success }
      evolveAnim: null   // { t, oldId, newId, dino }
    };

    mode = 'BATTLE';
    document.getElementById('battle-ui').classList.remove('hidden');

    const enemySp = SPECIES_MAP[enemy.speciesId];
    const intro = battle.kind === 'trainer'
      ? `${battle.trainerName} enviou ${enemySp.name} (Nv.${enemy.level})!`
      : `Um ${enemySp.name} selvagem (Nv.${enemy.level}) saltou do mato!`;

    enqueueBattleSteps([
      { text: intro },
      { action: () => openBattleMenu('root') }
    ]);
    runNextBattleStep();
  }

  function getActivePlayerDino() {
    return state.party[battle.playerIndex];
  }

  function getActiveEnemyDino() {
    return battle.enemyTeam[battle.enemyIndex];
  }

  function enqueueBattleSteps(steps) {
    battle.queue.push(...steps);
  }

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
    if (step.effect) step.effect();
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
    const sp = SPECIES_MAP[active.speciesId];
    if (sub === 'root') {
      battle.message = `O que ${sp.name} fará?`;
    } else if (sub === 'moves') {
      battle.message = 'Escolha um golpe:';
    } else if (sub === 'bag') {
      battle.message = 'Escolha um item da mochila:';
    } else if (sub === 'party') {
      battle.message = forced ? 'Escolha o próximo dinossauro:' : 'Trocar dinossauro ativo:';
    }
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
    const dmg = Math.max(1, Math.round(base * mult * stab * variance));
    return { dmg, mult };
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
    const eMoveSlot = enemyMoves.length
      ? enemyMoves[Math.floor(Math.random() * enemyMoves.length)]
      : eDino.moves[0];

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
          const atkName = SPECIES_MAP[attacker.speciesId].name;
          const { dmg, mult } = calcDamage(attacker, defender, slot.id);
          defender.hp = Math.max(0, defender.hp - dmg);

          battle.lungeTarget = isPlayer ? 'player' : 'enemy';
          battle.lungeTimer = 0.22;
          battle.flashTarget = isPlayer ? 'enemy' : 'player';
          battle.flashTimer = 0.28;
          if (mult > 1) battle.shakeTimer = 0.26;
          Sound.hit(mult > 1);

          let effText = '';
          if (mult > 1) effText = ' Foi super efetivo!';
          else if (mult < 1) effText = ' Não foi muito efetivo...';

          const subSteps = [{ text: `${atkName} usou ${move.name}! (-${dmg} HP)${effText}` }];
          if (defender.hp <= 0) {
            if (isPlayer) {
              subSteps.push({ action: () => handleEnemyFaint() });
            } else {
              subSteps.push({ action: () => handlePlayerFaint() });
            }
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
    const eSp = SPECIES_MAP[enemy.speciesId];
    const pDino = getActivePlayerDino();
    const xpGain = Math.round((enemy.level * 14) * (battle.kind === 'trainer' ? 1.35 : 1.0));
    const creditGain = battle.kind === 'wild' ? Math.max(15, enemy.level * 6) : 0;

    const steps = [{ text: `${eSp.name} inimigo foi derrotado!` }];

    // Ganho de XP, nível, novos golpes e evolução
    steps.push({
      action: () => {
        pDino.xp += xpGain;
        const gainMsgs = [`${SPECIES_MAP[pDino.speciesId].name} ganhou ${xpGain} XP!`];
        if (creditGain > 0) {
          state.credits += creditGain;
          updateTopHud();
          gainMsgs.push(`Você coletou ${creditGain} CR em fósseis.`);
        }

        const levelSteps = gainMsgs.map((t) => ({ text: t }));

        // Processa subida de nível e eventual evolução
        while (pDino.xp >= xpForNextLevel(pDino.level) && pDino.level < 30) {
          pDino.xp -= xpForNextLevel(pDino.level);
          pDino.level += 1;
          recalcDino(pDino, true);
          Sound.victory();
          levelSteps.push({ text: `${SPECIES_MAP[pDino.speciesId].name} subiu para o nível ${pDino.level}!` });

          // Novos golpes da forma atual
          const curSp = SPECIES_MAP[pDino.speciesId];
          for (const entry of curSp.learnset) {
            if (entry.lv === pDino.level && !pDino.moves.some((m) => m.id === entry.move)) {
              const mv = MOVES[entry.move];
              if (pDino.moves.length < 4) {
                pDino.moves.push({ id: mv.id, pp: mv.pp, maxPp: mv.pp });
              } else {
                pDino.moves[0] = { id: mv.id, pp: mv.pp, maxPp: mv.pp };
              }
              levelSteps.push({ text: `${curSp.name} aprendeu ${mv.name}!` });
            }
          }

          // Crescimento / evolução natural da mesma espécie
          if (curSp.evolveTo && pDino.level >= curSp.evolveLevel) {
            const oldId = pDino.speciesId;
            const newId = curSp.evolveTo;
            levelSteps.push({
              action: () => triggerEvolutionInBattle(pDino, oldId, newId)
            });
          }
        }

        // Verifica próximo inimigo ou fim da batalha
        levelSteps.push({
          action: () => {
            if (battle.enemyIndex + 1 < battle.enemyTeam.length) {
              battle.enemyIndex += 1;
              const nextE = getActiveEnemyDino();
              battle.enemyHpVis = nextE.hp;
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
      markCaught(newId);
      // Aprende golpes iniciais do novo estágio se ainda não possui
      for (const entry of newSp.learnset) {
        if (entry.lv <= dino.level && !dino.moves.some((m) => m.id === entry.move)) {
          const mv = MOVES[entry.move];
          if (dino.moves.length < 4) dino.moves.push({ id: mv.id, pp: mv.pp, maxPp: mv.pp });
          else dino.moves[0] = { id: mv.id, pp: mv.pp, maxPp: mv.pp };
        }
      }
      battle.evolveAnim = null;
      battle.playerHpVis = dino.hp;
      battle.queue.unshift({
        text: `Incrível! ${oldSp.name} cresceu e se tornou ${newSp.name}!`
      });
      runNextBattleStep();
    }, 1800);
  }

  function concludeBattleVictory() {
    Sound.victory();
    const msgs = [];
    if (battle.kind === 'trainer') {
      if (!state.defeatedTrainers.includes(battle.trainerId)) {
        state.defeatedTrainers.push(battle.trainerId);
      }
      state.credits += battle.rewardCredits;
      msgs.push(`Você venceu ${battle.trainerName} e ganhou ${battle.rewardCredits} CR!`);
      if (battle.isBoss && !state.badgeIgnis) {
        state.badgeIgnis = true;
        state.bag.amberGold += 3;
        msgs.push('Você conquistou a Insígnia Ignis e recebeu 3 Âmbares Dourados!');
      }
      updateTopHud();
    }
    msgs.push({ action: () => endBattle(true) });
    battle.queue = msgs.map((m) => (typeof m === 'string' ? { text: m } : m));
    runNextBattleStep();
  }

  function handlePlayerFaint() {
    const fallen = getActivePlayerDino();
    const nextIdx = firstAlivePartyIndex();
    if (nextIdx >= 0) {
      battle.queue = [
        { text: `${SPECIES_MAP[fallen.speciesId].name} ficou sem forças!` },
        { action: () => openBattleMenu('party', true) }
      ];
      runNextBattleStep();
    } else {
      battle.queue = [
        { text: `${SPECIES_MAP[fallen.speciesId].name} desmaiou! Toda a sua equipe foi derrotada.` },
        { text: 'A equipe de resgate levou você de volta ao Centro de Cura no Acampamento Base.' },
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
      const healed = dino.hp - before;
      Sound.heal();
      battle.queue = [
        { text: `Você usou ${item.short}! ${SPECIES_MAP[dino.speciesId].name} recuperou ${healed} HP.` },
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
      const chance = Math.min(0.95, Math.max(0.15, sp.catchRate * item.power * (0.45 + hpFactor * 0.95)));
      const success = Math.random() < chance;
      const wobbles = success ? 3 : Math.max(1, Math.floor(Math.random() * 3));

      Sound.throwSphere();
      battle.phase = 'ANIMATING';
      battle.captureAnim = { t: 0, wobbles, success, itemId };
      battle.message = `Você lançou ${item.short} em ${sp.name}!`;
      renderBattleUi();

      setTimeout(() => {
        if (!battle) return;
        battle.captureAnim = null;
        if (success) {
          Sound.capture();
          markCaught(enemy.speciesId);
          let destMsg;
          if (state.party.length < 6) {
            state.party.push(enemy);
            destMsg = `${sp.name} entrou para sua equipe ativa!`;
          } else {
            state.storage.push(enemy);
            destMsg = `Equipe cheia! ${sp.name} foi enviado ao Cercado do Acampamento.`;
          }
          battle.queue = [
            { text: `Captura bem-sucedida! ${sp.name} foi registrado no DinoDex.` },
            { text: destMsg },
            { action: () => endBattle(true) }
          ];
          runNextBattleStep();
        } else {
          Sound.back();
          battle.queue = [
            { text: `Ah! ${sp.name} se libertou do ${item.short}!` },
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
    if (mult > 1) effText = ' Foi super efetivo!';
    else if (mult < 1) effText = ' Não foi muito efetivo...';

    const steps = [{ text: `${SPECIES_MAP[enemy.speciesId].name} atacou com ${move.name}! (-${dmg} HP)${effText}` }];
    if (pDino.hp <= 0) {
      steps.push({ action: () => handlePlayerFaint() });
    } else {
      steps.push({ action: () => openBattleMenu('root') });
    }
    battle.queue = steps;
    runNextBattleStep();
  }

  function switchBattleDino(index) {
    if (index === battle.playerIndex) return;
    const target = state.party[index];
    if (!target || target.hp <= 0) return;

    const wasForced = battle.forcedSwitch;
    battle.playerIndex = index;
    battle.playerHpVis = target.hp;
    battle.playerXpVis = target.xp;
    battle.forcedSwitch = false;
    Sound.ui();

    const steps = [{ text: `Vai, ${SPECIES_MAP[target.speciesId].name}!` }];
    if (!wasForced) {
      steps.push({ action: () => enemyCounterTurn() });
    } else {
      steps.push({ action: () => openBattleMenu('root') });
    }
    battle.queue = steps;
    runNextBattleStep();
  }

  function tryRunFromBattle() {
    if (battle.kind === 'trainer') {
      battle.queue = [
        { text: 'Não é possível fugir de uma batalha contra outro explorador!' },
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
     8. RENDERIZAÇÃO NO CANVAS (EXPLORAÇÃO, TRANSIÇÃO E BATALHA)
     ======================================================================== */

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  function renderGame(dt) {
    animTick += dt;
    ctx.imageSmoothingEnabled = false;

    if (mode === 'EXPLORE' || mode === 'DIALOGUE' || mode === 'TITLE' || mode === 'STARTER') {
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
    const waterFrame = Math.floor(animTick * 2.5) % 2;

    // Posição interpolada do jogador
    const px = moveState.moving
      ? moveState.fromX + (moveState.toX - moveState.fromX) * moveState.progress
      : state.player.x;
    const py = moveState.moving
      ? moveState.fromY + (moveState.toY - moveState.fromY) * moveState.progress
      : state.player.y;

    // Mapa 20x15 encaixa perfeitamente nos 320x240px!
    for (let y = 0; y < map.grid.length; y++) {
      for (let x = 0; x < map.grid[y].length; x++) {
        const tileId = map.grid[y][x];
        const frame = (tileId === 4 || tileId === 14 || tileId === 16 || tileId === 17 || tileId === 8 || tileId === 1 || tileId === 12 || tileId === 15)
          ? waterFrame
          : 0;
        ctx.drawImage(getTileCanvas(tileId, frame), x * TILE_SIZE, y * TILE_SIZE);
      }
    }

    // Desenha NPCs e jogador ordenados por Y
    const actors = map.npcs
      .filter((n) => n.style)
      .map((n) => ({ x: n.x * TILE_SIZE, y: n.y * TILE_SIZE, style: n.style, dir: n.dir, step: 0, name: n.name, isBoss: n.isBoss }));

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
        // Coroa/indicador sobre Líder Ignis
        ctx.fillStyle = '#F6CE62';
        ctx.fillRect(Math.round(a.x) + 6, Math.round(a.y) - 4, 4, 2);
      }
    }

    // Dica discreta quando há algo interativo à frente
    if (mode === 'EXPLORE') {
      const offsets = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const [dx, dy] = offsets[state.player.dir] || [0, 1];
      const targetNpc = map.npcs.find((n) => n.x === state.player.x + dx && n.y === state.player.y + dy);
      if (targetNpc) {
        const bx = Math.min(CANVAS_W - 76, Math.max(4, Math.round(px * TILE_SIZE) - 24));
        const by = Math.max(4, Math.round(py * TILE_SIZE) - 14);
        ctx.fillStyle = 'rgba(20, 25, 28, 0.88)';
        ctx.fillRect(bx, by, 72, 12);
        ctx.strokeStyle = '#E6A832';
        ctx.strokeRect(bx + 0.5, by + 0.5, 71, 11);
        ctx.fillStyle = '#F6CE62';
        ctx.font = 'bold 8px monospace';
        ctx.fillText('A: Falar', bx + 14, by + 9);
      }
    }
  }

  function renderTransitionOverlay(dt) {
    transitionState.timer += dt;
    const t = transitionState.timer / transitionState.duration;

    // Efeito clássico de flash + persianas horizontais
    if (t < 0.35) {
      if (Math.floor(t * 20) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 248, 220, 0.72)';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
    } else {
      const p = Math.min(1, (t - 0.35) / 0.65);
      const bands = 8;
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

  function drawBattleHudCard(x, y, w, h, dino, hpVis, showXp) {
    const sp = SPECIES_MAP[dino.speciesId];
    // Moldura estilo pergaminho
    ctx.fillStyle = '#F2E8CF';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#121618';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

    // Nome da espécie sem corte + nível
    ctx.fillStyle = '#171D1F';
    ctx.font = 'bold 7px monospace';
    ctx.fillText(sp.speciesName, x + 5, y + 9);
    const lvText = `Nv.${dino.level}`;
    ctx.fillText(lvText, x + w - (lvText.length * 4.5) - 5, y + 9);

    // Badges de Tipo e Estágio de crescimento + HP numérico
    ctx.fillStyle = TYPES[sp.type].color;
    ctx.fillRect(x + 5, y + 12, 31, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 6px monospace';
    ctx.fillText(TYPES[sp.type].label.toUpperCase(), x + 7, y + 18);

    ctx.fillStyle = '#2E3739';
    ctx.fillRect(x + 38, y + 12, 34, 8);
    ctx.fillStyle = '#F6CE62';
    ctx.fillText(sp.stageLabel.toUpperCase(), x + 40, y + 18);

    ctx.fillStyle = '#2E3739';
    ctx.font = 'bold 7px monospace';
    const hpText = `${Math.ceil(hpVis)}/${dino.maxHp}`;
    ctx.fillText(hpText, x + w - (hpText.length * 4.5) - 5, y + 18);

    // Barra de HP larga e nítida
    const barX = x + 5;
    const barY = y + 23;
    const barW = w - 10;
    const ratio = Math.max(0, Math.min(1, hpVis / dino.maxHp));
    ctx.fillStyle = '#1E2428';
    ctx.fillRect(barX, barY, barW, 6);
    ctx.fillStyle = ratio > 0.5 ? '#48B56A' : ratio > 0.22 ? '#E6A832' : '#D94E34';
    ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * ratio), 4);

    // Barra de XP (jogador)
    if (showXp) {
      const nextXp = xpForNextLevel(dino.level);
      const xpRatio = Math.max(0, Math.min(1, battle.playerXpVis / nextXp));
      ctx.fillStyle = '#1E2428';
      ctx.fillRect(x + 5, y + h - 6, w - 10, 3);
      ctx.fillStyle = '#3B97C9';
      ctx.fillRect(x + 5, y + h - 6, Math.round((w - 10) * xpRatio), 3);
    }
  }

  function renderBattleScene(dt) {
    const pDino = getActivePlayerDino();
    const eDino = getActiveEnemyDino();

    // Suavização das barras de HP e XP
    battle.playerHpVis += (pDino.hp - battle.playerHpVis) * Math.min(1, dt * 8);
    battle.enemyHpVis += (eDino.hp - battle.enemyHpVis) * Math.min(1, dt * 8);
    battle.playerXpVis += (pDino.xp - battle.playerXpVis) * Math.min(1, dt * 6);
    if (Math.abs(battle.playerHpVis - pDino.hp) < 0.2) battle.playerHpVis = pDino.hp;
    if (Math.abs(battle.enemyHpVis - eDino.hp) < 0.2) battle.enemyHpVis = eDino.hp;

    if (battle.shakeTimer > 0) battle.shakeTimer = Math.max(0, battle.shakeTimer - dt);
    if (battle.flashTimer > 0) battle.flashTimer = Math.max(0, battle.flashTimer - dt);
    if (battle.lungeTimer > 0) battle.lungeTimer = Math.max(0, battle.lungeTimer - dt);

    ctx.save();
    if (battle.shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
    }

    // Céu e terreno temáticos (faixa superior 0..162 px acima do menu de batalha)
    const skyColors = {
      valley:  ['#8BC9A3', '#C9E8C4', '#4F8F4A'],
      plateau: ['#D6B17C', '#EFE0BA', '#8C7452'],
      volcano: ['#4D2420', '#8C3B24', '#383438']
    }[battle.theme] || ['#8BC9A3', '#C9E8C4', '#4F8F4A'];

    ctx.fillStyle = skyColors[0];
    ctx.fillRect(0, 0, CANVAS_W, 56);
    ctx.fillStyle = skyColors[1];
    ctx.fillRect(0, 56, CANVAS_W, 44);
    ctx.fillStyle = skyColors[2];
    ctx.fillRect(0, 100, CANVAS_W, 140);

    // Plataformas elípticas dos dinossauros
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(236, 98, 44, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(84, 150, 48, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dinossauro Inimigo (frente)
    const eBob = Math.sin(animTick * 4) * 1.5;
    const eLunge = battle.lungeTarget === 'enemy' && battle.lungeTimer > 0 ? -10 : 0;
    const eHiddenByFlash = battle.flashTarget === 'enemy' && battle.flashTimer > 0 && Math.floor(battle.flashTimer * 24) % 2 === 0;
    const eSprite = getDinoSprite(eDino.speciesId, 'front');

    if (battle.captureAnim) {
      battle.captureAnim.t += dt;
      const ct = battle.captureAnim.t;
      if (ct < 0.45) {
        // Esfera voando em arco até o alvo
        ctx.drawImage(eSprite, 200, 32 + eBob, 72, 72);
        const p = ct / 0.45;
        const sx = 90 + (236 - 90) * p;
        const sy = 136 - Math.sin(p * Math.PI) * 76 + (74 - 136) * p;
        drawAmberSphere(ctx, sx, sy, battle.captureAnim.itemId === 'amberGold');
      } else {
        // Esfera no chão balançando
        const wobbleAngle = Math.sin((ct - 0.45) * 18) * 3;
        drawAmberSphere(ctx, 236 + wobbleAngle, 86, battle.captureAnim.itemId === 'amberGold');
      }
    } else if (!eHiddenByFlash && eDino.hp > 0) {
      ctx.drawImage(eSprite, 200 + eLunge, 30 + eBob, 72, 72);
    }

    // Dinossauro do Jogador (costas) ou animação de Evolução
    const pBob = Math.sin(animTick * 4 + 1.4) * 1.5;
    const pLunge = battle.lungeTarget === 'player' && battle.lungeTimer > 0 ? 10 : 0;
    const pHiddenByFlash = battle.flashTarget === 'player' && battle.flashTimer > 0 && Math.floor(battle.flashTimer * 24) % 2 === 0;

    if (battle.evolveAnim) {
      battle.evolveAnim.t += dt;
      const showNew = Math.floor(battle.evolveAnim.t * 10) % 2 === 0;
      const evoSprite = getDinoSprite(showNew ? battle.evolveAnim.newId : battle.evolveAnim.oldId, 'back');
      ctx.fillStyle = 'rgba(246, 206, 98, 0.45)';
      ctx.beginPath();
      ctx.arc(84, 122, 34 + Math.sin(battle.evolveAnim.t * 16) * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(evoSprite, 48, 86, 72, 72);
    } else if (!pHiddenByFlash && pDino.hp > 0) {
      const pSprite = getDinoSprite(pDino.speciesId, 'back');
      ctx.drawImage(pSprite, 48 + pLunge, 84 + pBob, 72, 72);
    }

    // HUD Cards (inimigo no topo esquerdo, jogador à direita média)
    drawBattleHudCard(6, 6, 148, 34, eDino, battle.enemyHpVis, false);
    drawBattleHudCard(166, 114, 148, 40, pDino, battle.playerHpVis, true);

    ctx.restore();
  }

  function drawAmberSphere(ctx, cx, cy, isGold) {
    const x = Math.round(cx);
    const y = Math.round(cy);
    ctx.fillStyle = '#121618';
    ctx.fillRect(x - 6, y - 6, 12, 12);
    ctx.fillStyle = isGold ? '#FFE066' : '#E6A832';
    ctx.fillRect(x - 5, y - 5, 10, 5);
    ctx.fillStyle = '#F2E8CF';
    ctx.fillRect(x - 5, y + 1, 10, 4);
    ctx.fillStyle = '#2F6E49';
    ctx.fillRect(x - 5, y, 10, 1);
    ctx.fillStyle = '#D94E34';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  }

  /* ---- UI DOM de Batalha ---- */

  function renderBattleUi() {
    if (!battle) return;
    document.getElementById('battle-log').textContent = battle.message;
    const arrow = document.getElementById('battle-continue-arrow');
    arrow.classList.toggle('hidden', battle.phase !== 'MESSAGE');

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
      const btns = [...rootEl.querySelectorAll('.battle-btn')];
      btns.forEach((b, i) => b.classList.toggle('focused', i === battle.focusIndex));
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
        btn.style.borderLeft = `5px solid ${TYPES[mv.type].color}`;
        btn.disabled = slot.pp <= 0;
        btn.innerHTML = `<span>${mv.name}</span><span class="battle-move-meta">${TYPES[mv.type].label} · P${mv.power} · PP ${slot.pp}/${slot.maxPp}</span>`;
        btn.addEventListener('click', () => executePlayerMove(idx));
        grid.appendChild(btn);
      });
    } else if (battle.submenu === 'bag') {
      bagEl.classList.remove('hidden');
      const grid = document.getElementById('battle-bag-grid');
      grid.innerHTML = '';
      const keys = ['amber', 'amberGold', 'potion', 'superPotion'];
      keys.forEach((id, idx) => {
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
        const sp = SPECIES_MAP[d.speciesId];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `battle-party-item${idx === battle.focusIndex ? ' focused' : ''}`;
        btn.disabled = d.hp <= 0 || idx === battle.playerIndex;
        btn.innerHTML = `<span>${sp.name} Nv.${d.level}${idx === battle.playerIndex ? ' (Ativo)' : ''}</span><span>HP ${d.hp}/${d.maxHp}</span>`;
        btn.addEventListener('click', () => switchBattleDino(idx));
        list.appendChild(btn);
      });
    }
  }

  /* ========================================================================
     9. TELAS DE TÍTULO, ESCOLHA DO INICIAL E MODAIS (DINODEX, EQUIPE, LOJA, SAVE)
     ======================================================================== */

  let selectedStarterId = STARTER_IDS[0];

  function setupTitleScreen() {
    // Desenha T-Rex Alfa ou Triceratops na tela título
    const tc = document.getElementById('title-dino-canvas');
    const tctx = tc.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    tctx.clearRect(0, 0, 48, 48);
    tctx.drawImage(getDinoSprite(23, 'front'), 0, 0, 48, 48);

    const saved = loadRawSave();
    const btnCont = document.getElementById('btn-continue');
    btnCont.classList.toggle('hidden', !saved);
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
    const starter = createDinoInstance(selectedStarterId, 5);
    state.party.push(starter);
    markCaught(selectedStarterId);
    document.getElementById('starter-overlay').classList.add('hidden');
    updateTopHud();
    saveGame(true);
    Sound.capture();
    startDialogue('Prof. Fóssil', [
      `Ótima escolha! ${SPECIES_MAP[selectedStarterId].name} será seu parceiro de expedição.`,
      'Explore o Vale da Samambaia ao norte para capturar Filhotes com Âmbar e evolua sua equipe até enfrentar o Líder Ignis!'
    ]);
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
    summary.textContent = `${state.dexCaught.length}/${SPECIES_LIST.length} estágios capturados · ${speciesCount}/12 espécies`;

    list.innerHTML = '';
    const filtered = SPECIES_LIST.filter((s) => currentDexFilter === 'all' || s.type === currentDexFilter);
    filtered.forEach((sp) => {
      const seen = state.dexSeen.includes(sp.id);
      const caught = state.dexCaught.includes(sp.id);
      const nextSp = sp.evolveTo ? SPECIES_MAP[sp.evolveTo] : null;
      const evoNote = nextSp ? `Cresce no Nv.${sp.evolveLevel} → ${nextSp.name}` : 'Estágio final de crescimento';

      const card = document.createElement('article');
      card.className = `dex-card${seen ? '' : ' unseen'}`;
      card.innerHTML = `
        <div class="dex-sprite-wrap">
          <img src="${getDinoIconUrl(sp.id)}" alt="${seen ? sp.name : 'Espécie não encontrada'}">
        </div>
        <div class="dex-info">
          <div class="dex-name-row">
            <span class="dex-name">#${String(sp.id).padStart(2, '0')} ${seen ? sp.name : '???'}</span>
            <span>${caught ? '★' : seen ? '○' : ''}</span>
          </div>
          <div class="dex-meta">
            <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
            <span class="stage-badge">${sp.stageLabel}</span>
          </div>
          <p class="dex-desc">${seen ? sp.desc : `Habitat: ${sp.habitat}`}</p>
          <p class="dex-desc"><strong>${seen ? evoNote : 'Explore o mato alto para avistar.'}</strong></p>
        </div>
      `;
      list.appendChild(card);
    });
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
      ? 'No Acampamento Base: você pode mover dinossauros livremente entre Equipe e Cercado.'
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

        const card = document.createElement('article');
        card.className = `party-card${idx === 0 ? ' lead' : ''}`;
        card.innerHTML = `
          <div class="party-top">
            <img src="${getDinoIconUrl(d.speciesId)}" alt="${sp.name}">
            <div>
              <strong>${sp.name}</strong> ${idx === 0 ? '(Líder)' : ''}<br>
              <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
              <span class="stage-badge">${sp.stageLabel} · Nv.${d.level}</span>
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
        const card = document.createElement('article');
        card.className = 'party-card';
        card.innerHTML = `
          <div class="party-top">
            <img src="${getDinoIconUrl(d.speciesId)}" alt="${sp.name}">
            <div>
              <strong>${sp.name}</strong><br>
              <span class="type-badge type-${sp.type}">${TYPES[sp.type].label}</span>
              <span class="stage-badge">${sp.stageLabel} · Nv.${d.level}</span>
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
    summary.innerHTML = `
      <strong>Área atual:</strong> ${MAPS[state.mapId].name}<br>
      <strong>Equipe ativa:</strong> ${state.party.length}/6 · <strong>Cercado:</strong> ${state.storage.length}<br>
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
        state = { ...createFreshState(), ...parsed, started: true };
        saveGame(true);
        updateTopHud();
        document.getElementById('title-overlay').classList.add('hidden');
        document.getElementById('starter-overlay').classList.add('hidden');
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
        state = { ...createFreshState(), ...saved, started: true };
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
          const actions = ['fight', 'bag', 'party', 'run'];
          triggerRootBattleAction(actions[battle.focusIndex]);
        } else if (battle.submenu === 'moves') {
          executePlayerMove(battle.focusIndex);
        } else if (battle.submenu === 'bag') {
          const keys = ['amber', 'amberGold', 'potion', 'superPotion'];
          useBagItemInBattle(keys[battle.focusIndex]);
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
    if (!moveState.heldDirs.includes(dir)) {
      moveState.heldDirs.unshift(dir);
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
      if (e.code === 'Escape' || e.code === 'KeyX') {
        handleActionB();
      }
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

  // Liga eventos dos botões DOM
  function bindUiEvents() {
    document.getElementById('btn-continue').addEventListener('click', () => {
      const saved = loadRawSave();
      if (!saved) return;
      state = { ...createFreshState(), ...saved, started: true };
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
    document.getElementById('dialogue-box').addEventListener('click', advanceDialogue);

    // Batalha: cliques no log e botões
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

    // Barra superior e atalhos do gamepad
    document.getElementById('btn-party').addEventListener('click', () => openPartyModal('party'));
    document.getElementById('btn-dex').addEventListener('click', openDinoDexModal);
    document.getElementById('pad-btn-party').addEventListener('click', () => openPartyModal('party'));
    document.getElementById('pad-btn-dex').addEventListener('click', openDinoDexModal);
    document.getElementById('btn-save').addEventListener('click', openSaveModal);

    // Som Mute/Unmute
    const muteBtn = document.getElementById('btn-mute');
    muteBtn.addEventListener('click', () => {
      const nextMuted = !Sound.isMuted();
      Sound.setMuted(nextMuted);
      muteBtn.textContent = nextMuted ? 'Som: OFF' : 'Som: ON';
      muteBtn.classList.toggle('muted', nextMuted);
      muteBtn.setAttribute('aria-pressed', String(nextMuted));
    });

    // Alternar Gamepad virtual em desktop ou mobile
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

    // D-Pad e botões A/B (Pointer Events para resposta imediata no toque e mouse)
    document.querySelectorAll('.dpad-btn').forEach((btn) => {
      const dir = btn.dataset.dir;
      const start = (e) => {
        e.preventDefault();
        btn.classList.add('active');
        pushHeldDir(dir);
      };
      const end = () => {
        btn.classList.remove('active');
        releaseHeldDir(dir);
      };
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

    // Fechar modais
    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => btn.closest('dialog').close());
    });

    // Filtros DinoDex
    document.querySelectorAll('[data-dex-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentDexFilter = btn.dataset.dexFilter;
        document.querySelectorAll('[data-dex-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderDinoDex();
      });
    });

    // Abas Equipe / Cercado
    document.querySelectorAll('[data-party-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentPartyTab = btn.dataset.partyTab;
        renderPartyModal();
      });
    });

    // Save / Exportar / Importar / Novo Jogo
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

    // Atualiza movimentação contínua no mapa
    if (mode === 'EXPLORE') {
      if (moveState.moving) {
        moveState.progress += dt * 6.5; // ~150ms por tile
        if (moveState.progress >= 1) {
          finishStep();
        }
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
