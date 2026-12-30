/* ==========================================================================
   DinoDex — Microdetalhes e microtexturas procedurais de terreno (Módulo ES)
   Stamps 4×4 a 12×12 pré-compilados em coordenadas absolutas de mundo,
   desenhados diretamente no ImageData 512×512 do chunk (camada de solo,
   sem colisão, sem sombra de elipse, abaixo do Y-sort de entidades).
   ========================================================================== */

function compileStamp(rows, palette) {
  const h = rows.length;
  const w = rows[0].length;
  const hw = w >> 1;
  const hh = h >> 1;
  const buf = [];
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      const a = col.length >= 4 ? col[3] : 1;
      buf.push(x - hw, y - hh, col[0], col[1], col[2], Math.round(a * 256));
    }
  }
  return { w, h, hw, hh, px: new Int16Array(buf) };
}

/* ---- 1. Planície / Grama (0, 28) ---- */
const STAMPS_GRASS_SMALL = [
  // tufinho A (6×4)
  compileStamp([
    '.l..l.',
    'lml.lm',
    '.dmmmd',
    '..dd..',
  ], { l: [148, 186, 86, 0.85], m: [108, 146, 62, 0.88], d: [72, 102, 42, 0.65] }),
  // tufinho B (8×5)
  compileStamp([
    '..l..l..',
    '.lm.l.l.',
    'lmmmmml.',
    '.dmmmmd.',
    '..dddd..',
  ], { l: [158, 194, 92, 0.82], m: [112, 148, 64, 0.84], d: [68, 96, 38, 0.62] }),
  // tufinho C (5×4)
  compileStamp([
    '.l.l.',
    'lmml.',
    'dmmmd',
    '.ddd.',
  ], { l: [142, 178, 82, 0.82], m: [98, 134, 56, 0.82], d: [66, 94, 38, 0.58] }),
  // trevo 3 folhas (6×5)
  compileStamp([
    '.l..l.',
    'lmd.ml',
    '..ll..',
    '.lmm..',
    '..dd..',
  ], { l: [106, 166, 70, 0.90], m: [74, 128, 48, 0.92], d: [44, 82, 30, 0.62] }),
  // trevo 4 folhas (7×6)
  compileStamp([
    '.ll.ll.',
    'lmmlmml',
    '.ddmdd.',
    '.lmmlm.',
    '.lm.ml.',
    '..d..d.',
  ], { l: [112, 174, 74, 0.88], m: [78, 134, 52, 0.90], d: [46, 86, 32, 0.60] }),
  // brotinho (5×5)
  compileStamp([
    'll.ll',
    'lm.ml',
    '.dmd.',
    '..m..',
    '..d..',
  ], { l: [138, 198, 86, 0.92], m: [86, 144, 56, 0.92], d: [52, 92, 36, 0.68] }),
  // florzinha amarela (5×5)
  compileStamp([
    '..y..',
    '.ywy.',
    '..y..',
    '.lml.',
    '..d..',
  ], { y: [242, 208, 82, 0.95], w: [255, 246, 196, 0.95], l: [108, 162, 66, 0.86], m: [78, 124, 48, 0.86], d: [48, 82, 32, 0.56] }),
  // florzinha rosa (6×6)
  compileStamp([
    '.p..p.',
    'pwp.pp',
    '.p..p.',
    '.l.ml.',
    '..mm..',
    '..dd..',
  ], { p: [236, 134, 168, 0.92], w: [255, 232, 192, 0.94], l: [110, 162, 68, 0.84], m: [78, 122, 48, 0.84], d: [48, 82, 32, 0.54] }),
  // florzinha branca (5×5)
  compileStamp([
    '..w..',
    '.wyw.',
    '..w..',
    '.lml.',
    '..d..',
  ], { w: [244, 244, 236, 0.90], y: [238, 198, 76, 0.95], l: [104, 158, 66, 0.82], m: [76, 122, 48, 0.82], d: [46, 78, 30, 0.52] }),
  // folhinhas caídas (7×4)
  compileStamp([
    '.oo..y.',
    'ob..yo.',
    '..oo...',
    '.b...b.',
  ], { o: [176, 118, 54, 0.85], y: [204, 158, 72, 0.82], b: [118, 76, 36, 0.72] }),
  // raminho seco (8×4)
  compileStamp([
    '.....l..',
    '.bbbbb..',
    'd..b..bd',
    '...d....',
  ], { l: [148, 114, 72, 0.86], b: [112, 82, 48, 0.90], d: [68, 48, 28, 0.68] }),
  // pedrinha miúda A (5×4)
  compileStamp([
    '.ll..',
    'lmml.',
    'dmmmd',
    '.ddd.',
  ], { l: [192, 192, 182, 0.88], m: [144, 146, 138, 0.90], d: [86, 88, 82, 0.68] }),
  // pedrinha miúda B (7×5)
  compileStamp([
    '.ll....',
    'lmml.l.',
    'dmmmdmd',
    '.ddd.d.',
    '.......',
  ], { l: [188, 188, 178, 0.86], m: [140, 142, 134, 0.88], d: [82, 84, 78, 0.64] }),
];

const STAMPS_GRASS_MED = [
  // mancha de terra batida A (10×7)
  compileStamp([
    '..eeeeee..',
    '.edmmmmde.',
    'edmlmmlmde',
    'dmmmmmmmmd',
    'edmmllmmd.',
    '.edddddde.',
    '..eeeeee..',
  ], { e: [132, 118, 68, 0.42], d: [118, 86, 56, 0.66], m: [152, 114, 76, 0.78], l: [176, 138, 94, 0.62] }),
  // mancha de terra batida B (12×8)
  compileStamp([
    '...eeeeee...',
    '..edmmmmd...',
    '.edmmlmmmde.',
    'edmmmmmmmmd.',
    'dmmlmmmmdmde',
    '.edmmmmmmde.',
    '..edddddde..',
    '...eeeeee...',
  ], { e: [130, 114, 66, 0.38], d: [114, 82, 54, 0.62], m: [148, 110, 74, 0.76], l: [174, 134, 90, 0.58] }),
];

/* ---- 2. Floresta (24) ---- */
const STAMPS_FOREST_SMALL = [
  // acúmulo folhas secas A (8×5)
  compileStamp([
    '.oo..yy.',
    'ob.oo.oy',
    '.y.b.oo.',
    '..oo.y..',
    '.b..b...',
  ], { o: [158, 96, 44, 0.86], y: [188, 138, 60, 0.80], b: [94, 58, 30, 0.78] }),
  // microgalho caído (9×4)
  compileStamp([
    '......l..',
    'lbbbbbbb.',
    '.d..b..bd',
    '....d....',
  ], { l: [132, 98, 62, 0.86], b: [94, 66, 38, 0.90], d: [52, 36, 22, 0.72] }),
  // pedrinha com musgo (7×5)
  compileStamp([
    '.ggll..',
    'gggmgl.',
    'dmmmmd.',
    '.dddd..',
    '.......',
  ], { g: [92, 146, 62, 0.88], l: [154, 160, 148, 0.84], m: [108, 114, 104, 0.88], d: [58, 62, 54, 0.70] }),
  // cogumelo silvestre marrom (6×6)
  compileStamp([
    '.llll.',
    'lmmmmd',
    '.dddd.',
    '..cc..',
    '..cs..',
    '..dd..',
  ], { l: [182, 128, 76, 0.92], m: [138, 86, 46, 0.92], d: [68, 44, 24, 0.76], c: [228, 212, 182, 0.92], s: [182, 164, 136, 0.88] }),
  // cogumelo silvestre vermelho (6×6)
  compileStamp([
    '.rwrr.',
    'rwrwrd',
    '.dddd.',
    '..cc..',
    '..cs..',
    '..dd..',
  ], { r: [192, 68, 56, 0.90], w: [242, 232, 216, 0.92], d: [72, 38, 30, 0.76], c: [228, 214, 188, 0.92], s: [178, 162, 136, 0.86] }),
  // tufo de mato escuro (7×5)
  compileStamp([
    '.l..l..',
    'lml.lml',
    'dmmmmm.',
    '.ddmdd.',
    '..ddd..',
  ], { l: [88, 138, 64, 0.84], m: [56, 98, 44, 0.86], d: [34, 62, 28, 0.68] }),
  // casca de árvore (7×5)
  compileStamp([
    '.ll.b..',
    'bmb.mb.',
    'dmmbmd.',
    '.dd.dd.',
    '.......',
  ], { l: [134, 96, 62, 0.82], m: [96, 66, 40, 0.86], b: [76, 52, 32, 0.86], d: [44, 30, 18, 0.72] }),
];

const STAMPS_FOREST_MED = [
  // acúmulo folhas secas B (10×6)
  compileStamp([
    '..oo..yy..',
    '.oybo.ooy.',
    'ooy.bo.oo.',
    '.b.oo.y.b.',
    '..yy..oo..',
    '...b..b...',
  ], { o: [152, 92, 42, 0.80], y: [184, 134, 58, 0.76], b: [88, 54, 28, 0.74] }),
  // raiz superficial brotando (10×5)
  compileStamp([
    '.bb.......',
    'dllbb..b..',
    '..dmlbbml.',
    '....dmmmd.',
    '.....ddd..',
  ], { l: [128, 92, 58, 0.84], m: [94, 64, 38, 0.88], b: [74, 50, 30, 0.84], d: [42, 28, 18, 0.68] }),
];

/* ---- 3. Manguezal / Pântano (39, 19) ---- */
const STAMPS_MUD_SMALL = [
  // plantinha aquática rasteira (6×5)
  compileStamp([
    '.l..l.',
    'lm.ml.',
    'dmmmm.',
    '.dmd..',
    '..d...',
  ], { l: [108, 132, 62, 0.84], m: [73, 92, 46, 0.86], d: [38, 48, 28, 0.68] }),
  // folhagem úmida em decomposição (8×5)
  compileStamp([
    '.oo..gg.',
    'ob.oo.gd',
    '.g.b.oo.',
    '..od.g..',
    '.d..d...',
  ], { o: [102, 76, 44, 0.78], g: [74, 82, 42, 0.76], b: [56, 44, 28, 0.78], d: [34, 28, 22, 0.68] }),
  // seixo escuro úmido (5×4)
  compileStamp([
    '.ll..',
    'lmml.',
    'dmmmd',
    '.ddd.',
  ], { l: [104, 102, 92, 0.82], m: [66, 62, 54, 0.88], d: [32, 28, 24, 0.74] }),
  // micro-nenúfar (apenas perto da água) (6×5)
  compileStamp([
    '.lll..',
    'lmmml.',
    'lmm.ml',
    '.dmmm.',
    '..ddd.',
  ], { l: [108, 152, 74, 0.88], m: [72, 114, 52, 0.90], d: [36, 62, 34, 0.66] }),
];

const STAMPS_MUD_MED = [
  // poça minúscula / mancha de umidade A (9×6)
  compileStamp([
    '..eeeee..',
    '.ehwwwwd.',
    'ewwwwwwwd',
    'ewwhwwwwd',
    '.dwwwwwd.',
    '..ddddd..',
  ], { e: [38, 34, 26, 0.45], w: [46, 58, 52, 0.68], h: [112, 130, 118, 0.42], d: [28, 26, 22, 0.56] }),
  // poça minúscula / mancha de umidade B (11×7)
  compileStamp([
    '...eeeee...',
    '..ewwwwwe..',
    '.ehwwwwwwd.',
    'ewwwwhwwwwd',
    'ewwwwwwwwwd',
    '.dwwwwwwwd.',
    '..ddddddd..',
  ], { e: [36, 32, 25, 0.42], w: [44, 56, 50, 0.64], h: [110, 128, 116, 0.38], d: [26, 24, 20, 0.52] }),
  // raminho / raiz aérea curta exposta (9×5)
  compileStamp([
    '..l......',
    '.blbb.b..',
    'd.dbmbbm.',
    '...d.dmd.',
    '......d..',
  ], { l: [108, 86, 58, 0.84], b: [76, 58, 38, 0.88], m: [64, 54, 34, 0.82], d: [32, 26, 20, 0.72] }),
  // textura lama seca/úmida (10×6)
  compileStamp([
    '..eeeeee..',
    '.emmmmmme.',
    'emmlmmmdme',
    '.emdmmmlm.',
    '..emddme..',
    '...eeee...',
  ], { e: [58, 48, 34, 0.32], m: [74, 60, 42, 0.50], l: [96, 80, 56, 0.44], d: [34, 28, 20, 0.52] }),
];

/* ---- 4. Deserto / Praia / Areia (29 clara, 11 vermelha) ---- */
const STAMPS_SAND_LIGHT_SMALL = [
  // pedrinha clara (5×4)
  compileStamp([
    '.ll..',
    'lmml.',
    'dmmmd',
    '.ddd.',
  ], { l: [248, 232, 186, 0.86], m: [208, 178, 122, 0.86], d: [148, 118, 74, 0.62] }),
  // seixos desérticos (7×5)
  compileStamp([
    '.ll....',
    'lmml.l.',
    'dmmmdmd',
    '.ddd.d.',
    '.......',
  ], { l: [242, 224, 178, 0.84], m: [198, 168, 114, 0.84], d: [142, 112, 70, 0.58] }),
  // capim seco (6×5)
  compileStamp([
    'l..l.l',
    '.l.ml.',
    '.mmdm.',
    '..ddd.',
    '..d...',
  ], { l: [208, 182, 102, 0.82], m: [164, 134, 68, 0.82], d: [112, 86, 44, 0.56] }),
  // conchinha quebrada (apenas perto da água) (6×5)
  compileStamp([
    '.www..',
    'wppww.',
    '.ppdw.',
    '..dd..',
    '......',
  ], { w: [250, 240, 224, 0.90], p: [226, 182, 166, 0.84], d: [148, 122, 92, 0.60] }),
];

const STAMPS_SAND_LIGHT_MED = [
  // ondulação de vento (10×4)
  compileStamp([
    '..hhhhh...',
    'hh.....hh.',
    '.ssssssss.',
    '...ssss...',
  ], { h: [250, 236, 192, 0.42], s: [182, 148, 92, 0.36] }),
  // graveto retorcido (9×5)
  compileStamp([
    '.....l...',
    '..bbbl...',
    'db...bb..',
    '..d...bd.',
    '.......d.',
  ], { l: [164, 128, 78, 0.82], b: [122, 90, 52, 0.86], d: [78, 56, 32, 0.62] }),
  // mancha de areia seca/úmida/fofa (10×6)
  compileStamp([
    '..eeeeee..',
    '.emmmlmme.',
    'emmmmmmmme',
    '.emmdmmme.',
    '..eemmee..',
    '...eeee...',
  ], { e: [198, 164, 104, 0.24], m: [188, 152, 92, 0.36], l: [248, 228, 174, 0.34], d: [168, 134, 82, 0.30] }),
];

const STAMPS_SAND_RED_SMALL = [
  compileStamp([
    '.ll..',
    'lmml.',
    'dmmmd',
    '.ddd.',
  ], { l: [226, 170, 114, 0.84], m: [168, 108, 62, 0.86], d: [108, 62, 34, 0.64] }),
  compileStamp([
    '.ll....',
    'lmml.l.',
    'dmmmdmd',
    '.ddd.d.',
    '.......',
  ], { l: [220, 164, 108, 0.82], m: [162, 102, 58, 0.84], d: [104, 60, 32, 0.60] }),
  compileStamp([
    'l..l.l',
    '.l.ml.',
    '.mmdm.',
    '..ddd.',
    '..d...',
  ], { l: [198, 154, 78, 0.80], m: [148, 106, 52, 0.80], d: [98, 66, 34, 0.58] }),
];

const STAMPS_SAND_RED_MED = [
  compileStamp([
    '..hhhhh...',
    'hh.....hh.',
    '.ssssssss.',
    '...ssss...',
  ], { h: [232, 176, 120, 0.38], s: [128, 72, 40, 0.36] }),
  compileStamp([
    '.....l...',
    '..bbbl...',
    'db...bb..',
    '..d...bd.',
    '.......d.',
  ], { l: [152, 106, 62, 0.82], b: [110, 74, 42, 0.86], d: [68, 44, 26, 0.62] }),
  compileStamp([
    '..eeeeee..',
    '.emmmlmme.',
    'emmmmmmmme',
    '.emmdmmme.',
    '..eemmee..',
    '...eeee...',
  ], { e: [158, 98, 56, 0.24], m: [144, 86, 48, 0.34], l: [226, 166, 108, 0.32], d: [122, 68, 38, 0.30] }),
];

/* ---- 5. Vulcânico (13, 26) ---- */
const STAMPS_VOLCANO_SMALL = [
  // fragmentos de basalto A (6×4)
  compileStamp([
    '.ll...',
    'dmm.l.',
    '.ddmd.',
    '...d..',
  ], { l: [108, 102, 114, 0.84], m: [66, 62, 72, 0.90], d: [24, 20, 26, 0.78] }),
  // fragmentos de basalto B (8×5)
  compileStamp([
    '.ll..l..',
    'dmm.lml.',
    '.dd..dd.',
    '...l....',
    '..dmd...',
  ], { l: [102, 96, 108, 0.82], m: [62, 58, 68, 0.88], d: [22, 18, 24, 0.76] }),
  // pedra-pomes porosa (7×5)
  compileStamp([
    '.lhl...',
    'lmhmhl.',
    'dmmmd..',
    '.ddd...',
    '.......',
  ], { h: [142, 134, 138, 0.84], l: [112, 104, 108, 0.84], m: [78, 72, 76, 0.88], d: [34, 28, 32, 0.70] }),
  // líquen resistente (5×4)
  compileStamp([
    '.oo..',
    'omol.',
    '.dmd.',
    '..d..',
  ], { o: [134, 128, 78, 0.76], l: [112, 114, 72, 0.74], m: [84, 86, 56, 0.76], d: [42, 38, 32, 0.60] }),
];

const STAMPS_VOLCANO_MED = [
  // rachadura sutil no solo seco (7×5)
  compileStamp([
    'd......',
    '.dd.e..',
    '..dd...',
    '..e.dd.',
    '......d',
  ], { d: [20, 16, 20, 0.84], e: [88, 56, 44, 0.48] }),
  // mancha de cinza escura (10×6)
  compileStamp([
    '..eeeeee..',
    '.edmmmmde.',
    'edmmmmmmde',
    '.edmdmmde.',
    '..edddde..',
    '...eeee...',
  ], { e: [30, 26, 32, 0.36], m: [84, 78, 92, 0.42], d: [22, 18, 24, 0.48] }),
  // mancha cinza-avermelhada (10×6)
  compileStamp([
    '..eeeeee..',
    '.emmmmmme.',
    'emmlmmmdme',
    '.emdmmme..',
    '..eeeee...',
    '..........',
  ], { e: [64, 44, 38, 0.30], m: [86, 56, 46, 0.42], l: [108, 72, 56, 0.34], d: [42, 28, 26, 0.44] }),
];

/* ---- 6. Neve / Gelo (33) ---- */
const STAMPS_SNOW_SMALL = [
  // pegadas congeladas sutis (7×5)
  compileStamp([
    '.ss....',
    '.sh.ss.',
    '....sh.',
    '.ss....',
    '..h....',
  ], { s: [122, 150, 180, 0.46], h: [212, 228, 240, 0.46] }),
  // seixos nevados (6×5)
  compileStamp([
    '.ww...',
    'wmw.w.',
    'dmdmmd',
    '.d..d.',
    '......',
  ], { w: [218, 232, 242, 0.88], m: [116, 128, 144, 0.82], d: [72, 86, 104, 0.64] }),
  // musgo/capim congelado (6×5)
  compileStamp([
    '.w..l.',
    'lml.wl',
    'dmmmm.',
    '.dmd..',
    '..d...',
  ], { w: [214, 228, 240, 0.82], l: [108, 146, 122, 0.78], m: [74, 108, 92, 0.80], d: [46, 72, 66, 0.60] }),
  // galho congelado (8×4)
  compileStamp([
    '....ww..',
    '.bbbbb..',
    'd..w..bd',
    '...d....',
  ], { w: [218, 232, 242, 0.82], b: [108, 96, 86, 0.84], d: [68, 62, 60, 0.62] }),
];

const STAMPS_SNOW_MED = [
  // pequena elevação / ondulação de neve (10×5)
  compileStamp([
    '..hhhhhh..',
    '.hh....hh.',
    'h........h',
    '.ssssssss.',
    '..ssssss..',
  ], { h: [216, 230, 242, 0.48], s: [128, 156, 184, 0.36] }),
  // gelo cristalino brilhante (8×5)
  compileStamp([
    '..ceec..',
    '.cwccce.',
    'ecccwcce',
    '.eeecee.',
    '..eeee..',
  ], { c: [148, 206, 232, 0.56], w: [228, 246, 255, 0.70], e: [108, 162, 198, 0.38] }),
  // neve compactada / fofa (11×6)
  compileStamp([
    '..hhhhhhh..',
    '.hmmmmmmmh.',
    'hmmmsssmmmh',
    '.mmsssssmm.',
    '..sssssss..',
    '...........',
  ], { h: [212, 226, 238, 0.38], m: [164, 188, 208, 0.28], s: [128, 156, 184, 0.32] }),
];

/* ---- 7. Cânion / Badlands (37) ---- */
const STAMPS_BADLANDS_SMALL = [
  // cascalho / pedregulhos (8×5)
  compileStamp([
    '.ll..l..',
    'lmml.ml.',
    'dmmmdmd.',
    '.ddd.d..',
    '........',
  ], { l: [226, 158, 92, 0.86], m: [164, 92, 52, 0.88], d: [98, 52, 28, 0.68] }),
  // capim seco espinhoso (6×6)
  compileStamp([
    'l..l.l',
    '.l.ml.',
    '.lmm.l',
    '..mmm.',
    '..ddd.',
    '...d..',
  ], { l: [198, 156, 82, 0.84], m: [148, 108, 52, 0.84], d: [92, 62, 32, 0.64] }),
  // arenito quebrado (7×5)
  compileStamp([
    '.lll...',
    'lmmml..',
    'dmmmmd.',
    '.dd..d.',
    '.......',
  ], { l: [228, 166, 102, 0.86], m: [176, 98, 56, 0.88], d: [108, 56, 32, 0.68] }),
];

const STAMPS_BADLANDS_MED = [
  // rachadura na terra seca (8×5)
  compileStamp([
    'd.......',
    '.dd..dd.',
    '..ddd...',
    '..d..dd.',
    '.......d',
  ], { d: [98, 48, 26, 0.68] }),
  // pequena formação rochosa rasa (10×6)
  compileStamp([
    '..llllll..',
    '.llmmmmll.',
    'lmmmmmmmml',
    'dmmmmmmmmd',
    '.dddddddd.',
    '..dddddd..',
  ], { l: [224, 154, 88, 0.80], m: [162, 88, 48, 0.84], d: [102, 52, 28, 0.64] }),
  // faixa sedimentar estratificada (11×5)
  compileStamp([
    '..lllllll..',
    '.lllllllll.',
    'mmmmmmmmmmm',
    '.sssssssss.',
    '..sssssss..',
  ], { l: [228, 164, 98, 0.34], m: [172, 98, 56, 0.34], s: [128, 68, 38, 0.32] }),
];

/* ---- 8. Cristal / Cogumelos (38) ---- */
const STAMPS_MYSTIC_SMALL = [
  // fragmentos de cristal ciano (6×6)
  compileStamp([
    '..w...',
    '.wc.c.',
    '.cc.cc',
    '..c.w.',
    '.dcdc.',
    '..dd..',
  ], { w: [212, 252, 255, 0.90], c: [108, 224, 244, 0.86], d: [44, 108, 134, 0.68] }),
  // fragmentos de cristal violeta (6×6)
  compileStamp([
    '...w..',
    '.v.vv.',
    'vv.vw.',
    '.v.vv.',
    '.dvdv.',
    '..dd..',
  ], { w: [242, 212, 255, 0.90], v: [182, 114, 248, 0.86], d: [86, 48, 132, 0.68] }),
  // cogumelos pequeninos luminescentes (6×6)
  compileStamp([
    '.vwvv.',
    'vcccvd',
    '.dddd.',
    '..ll..',
    '..ls..',
    '..dd..',
  ], { w: [242, 224, 255, 0.92], v: [194, 128, 255, 0.90], c: [132, 238, 255, 0.86], l: [196, 178, 222, 0.86], s: [134, 112, 168, 0.80], d: [48, 34, 68, 0.72] }),
  // tufo de musgo roxo/azul (7×5)
  compileStamp([
    '.v..c..',
    'vml.cml',
    'dmmmmm.',
    '.ddmdd.',
    '..ddd..',
  ], { v: [132, 92, 178, 0.82], c: [64, 146, 158, 0.80], l: [96, 108, 164, 0.80], m: [54, 72, 108, 0.82], d: [28, 34, 58, 0.66] }),
];

const STAMPS_MYSTIC_MED = [
  // raiz brilhante sutil (10×5)
  compileStamp([
    '.vv.......',
    'd.vc..c...',
    '...dcvvcv.',
    '.....d..d.',
    '..........',
  ], { v: [164, 108, 232, 0.62], c: [110, 214, 232, 0.56], d: [44, 34, 72, 0.64] }),
  // mancha de micélio / solo escuro místico (10×6)
  compileStamp([
    '..eeeeee..',
    '.emmvmmme.',
    'emmcmmmmee',
    '.emmmvmme.',
    '..eemmee..',
    '...eeee...',
  ], { e: [36, 30, 56, 0.36], m: [64, 48, 92, 0.44], v: [142, 96, 206, 0.42], c: [76, 168, 184, 0.36] }),
];

/* ---- Terra batida / estradas (2) ---- */
const STAMPS_DIRT_SMALL = [
  compileStamp([
    '.ll..',
    'lmml.',
    'dmmmd',
    '.ddd.',
  ], { l: [204, 174, 132, 0.72], m: [148, 118, 84, 0.76], d: [92, 70, 48, 0.56] }),
];

function stampGroupMatches(gg, target) {
  if (gg === 255 || gg === 14 || gg === 34 || gg === -1) return false;
  if (target === 'grass') return gg === 0 || gg === 28;
  if (target === 'forest') return gg === 24;
  if (target === 'mud') return gg === 39 || gg === 19;
  if (target === 'sand_light') return gg === 29;
  if (target === 'sand_red') return gg === 11;
  if (target === 'volcano') return gg === 13 || gg === 26;
  if (target === 'snow') return gg === 33;
  if (target === 'badlands') return gg === 37;
  if (target === 'mystic') return gg === 38;
  if (target === 'dirt') return gg === 2;
  return false;
}

function getBiomeGroupForGround(g) {
  if (g === 0 || g === 28) return 'grass';
  if (g === 24) return 'forest';
  if (g === 39 || g === 19) return 'mud';
  if (g === 29) return 'sand_light';
  if (g === 11) return 'sand_red';
  if (g === 13 || g === 26) return 'volcano';
  if (g === 33) return 'snow';
  if (g === 37) return 'badlands';
  if (g === 38) return 'mystic';
  if (g === 2) return 'dirt';
  return null;
}

function drawStamp(dst, pxW, sharedChunkWarpedG, cx, cy, stamp, group, flipX) {
  const hw = stamp.hw;
  const hh = stamp.hh;
  const xMin = cx - hw - 1;
  const xMax = cx + hw + 1;
  const yMin = cy - hh - 1;
  const yMax = cy + hh + 1;
  if (xMin < 0 || yMin < 0 || xMax >= pxW || yMax >= pxW) return;

  // Garante que todo o stamp esteja dentro do mesmo bioma/solo (zero vazamento em bordas/água/lava)
  const g00 = sharedChunkWarpedG[(yMin << 9) + xMin];
  const g10 = sharedChunkWarpedG[(yMin << 9) + xMax];
  const g01 = sharedChunkWarpedG[(yMax << 9) + xMin];
  const g11 = sharedChunkWarpedG[(yMax << 9) + xMax];
  const gC  = sharedChunkWarpedG[(cy << 9) + cx];
  if (
    !stampGroupMatches(g00 === 255 ? -1 : g00, group) ||
    !stampGroupMatches(g10 === 255 ? -1 : g10, group) ||
    !stampGroupMatches(g01 === 255 ? -1 : g01, group) ||
    !stampGroupMatches(g11 === 255 ? -1 : g11, group) ||
    !stampGroupMatches(gC  === 255 ? -1 : gC,  group)
  ) {
    return;
  }

  const px = stamp.px;
  const len = px.length;
  for (let i = 0; i < len; i += 6) {
    const dx = flipX ? -px[i] : px[i];
    const dy = px[i + 1];
    const tx = cx + dx;
    const ty = cy + dy;
    if (tx < 0 || ty < 0 || tx >= pxW || ty >= pxW) continue;
    const idx = (ty << 9) + tx;
    const gg = sharedChunkWarpedG[idx];
    if (!stampGroupMatches(gg === 255 ? -1 : gg, group)) continue;
    const di = idx << 2;
    const a = px[i + 5];
    dst[di]     += ((px[i + 2] - dst[di]) * a) >> 8;
    dst[di + 1] += ((px[i + 3] - dst[di + 1]) * a) >> 8;
    dst[di + 2] += ((px[i + 4] - dst[di + 2]) * a) >> 8;
    dst[di + 3] = 255;
  }
}

function hasWaterNear(wx, wy, sampleWorldTile) {
  const tx = Math.floor(wx / 32);
  const ty = Math.floor(wy / 32);
  const c1 = sampleWorldTile(tx + 1, ty);
  if (c1 && c1.water) return true;
  const c2 = sampleWorldTile(tx - 1, ty);
  if (c2 && c2.water) return true;
  const c3 = sampleWorldTile(tx, ty + 1);
  if (c3 && c3.water) return true;
  const c4 = sampleWorldTile(tx, ty - 1);
  if (c4 && c4.water) return true;
  return false;
}

export function paintWorldGroundMicroDetails({
  dst,
  pxW,
  worldPx0,
  worldPy0,
  worldSeed,
  sharedChunkWarpedG,
  hashInt2,
  sampleWorldTile
}) {
  const runPass = (step, salt, isMed) => {
    const gx0 = Math.floor((worldPx0 - step) / step);
    const gx1 = Math.floor((worldPx0 + pxW + step) / step);
    const gy0 = Math.floor((worldPy0 - step) / step);
    const gy1 = Math.floor((worldPy0 + pxW + step) / step);

    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const h1 = hashInt2(gx, gy, worldSeed + salt);
        const h2 = hashInt2(gx, gy, worldSeed + salt + 97);
        const h3 = hashInt2(gx, gy, worldSeed + salt + 211);
        const h4 = hashInt2(gx, gy, worldSeed + salt + 353);
        const wx = gx * step + Math.floor(h1 * (step - 4)) + 2;
        const wy = gy * step + Math.floor(h2 * (step - 4)) + 2;
        const lx = wx - worldPx0;
        const ly = wy - worldPy0;
        if (lx < 7 || lx >= pxW - 7 || ly < 7 || ly >= pxW - 7) continue;
        const rawG = sharedChunkWarpedG[(ly << 9) + lx];
        if (rawG === 255 || rawG === 14 || rawG === 34) continue;
        const group = getBiomeGroupForGround(rawG);
        if (!group) continue;

        let list = null;
        let chance = 0;
        if (!isMed) {
          switch (group) {
            case 'grass':      list = STAMPS_GRASS_SMALL;      chance = 0.56; break;
            case 'forest':     list = STAMPS_FOREST_SMALL;     chance = 0.54; break;
            case 'mud':        list = STAMPS_MUD_SMALL;        chance = 0.44; break;
            case 'sand_light': list = STAMPS_SAND_LIGHT_SMALL; chance = 0.42; break;
            case 'sand_red':   list = STAMPS_SAND_RED_SMALL;   chance = 0.40; break;
            case 'volcano':    list = STAMPS_VOLCANO_SMALL;    chance = 0.44; break;
            case 'snow':       list = STAMPS_SNOW_SMALL;       chance = 0.42; break;
            case 'badlands':   list = STAMPS_BADLANDS_SMALL;   chance = 0.46; break;
            case 'mystic':     list = STAMPS_MYSTIC_SMALL;     chance = 0.50; break;
            case 'dirt':       list = STAMPS_DIRT_SMALL;       chance = 0.16; break;
          }
        } else {
          switch (group) {
            case 'grass':      list = STAMPS_GRASS_MED;      chance = 0.24; break;
            case 'forest':     list = STAMPS_FOREST_MED;     chance = 0.42; break;
            case 'mud':        list = STAMPS_MUD_MED;        chance = 0.48; break;
            case 'sand_light': list = STAMPS_SAND_LIGHT_MED; chance = 0.44; break;
            case 'sand_red':   list = STAMPS_SAND_RED_MED;   chance = 0.42; break;
            case 'volcano':    list = STAMPS_VOLCANO_MED;    chance = 0.46; break;
            case 'snow':       list = STAMPS_SNOW_MED;       chance = 0.42; break;
            case 'badlands':   list = STAMPS_BADLANDS_MED;   chance = 0.46; break;
            case 'mystic':     list = STAMPS_MYSTIC_MED;     chance = 0.44; break;
          }
        }
        if (!list || h3 >= chance) continue;

        let idx = Math.floor((h3 / chance) * list.length);
        if (idx >= list.length) idx = list.length - 1;
        // Conchinha quebrada (sand_light) e micro-nenúfar (mud) aparecem apenas perto da água
        if (!isMed && group === 'sand_light' && idx === 3 && !hasWaterNear(wx, wy, sampleWorldTile)) {
          idx = 0;
        }
        if (!isMed && group === 'mud' && idx === 3 && !hasWaterNear(wx, wy, sampleWorldTile)) {
          idx = 0;
        }
        drawStamp(dst, pxW, sharedChunkWarpedG, lx, ly, list[idx], group, h4 >= 0.5);
      }
    }
  };

  runPass(23, 9403, false);
  runPass(43, 9619, true);
}
