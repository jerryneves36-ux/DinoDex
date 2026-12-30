/* ==========================================================================
   DinoDex • Módulo de Sprites, Tiles e Gráficos 16-bit (ES Module nativo)
   ========================================================================== */

export function createSpriteSystem({ TILE_SIZE, VARIANT_META, SPECIES_MAP }) {
  /* ========================================================================
     3. GRÁFICOS 16-BIT PRÉ-RENDERIZADOS: SPRITES 64×64 / 48×48 E TILES 32×32
        (tudo gerado uma única vez em memória; zero imagens externas)
     ======================================================================== */

  const OUTLINE = '#1c211f';
  const spriteCache = new Map();
  const iconDataUrlCache = new Map();
  const ovalShadowCache = new Map();
  const spriteCacheStats = { hits: 0, misses: 0 };

  function getOvalShadowSprite(rx, ry, alpha = 0.22) {
    const qRx = Math.max(4, Math.round(rx));
    const qRy = Math.max(2, Math.round(ry));
    const key = `sh3_${qRx}_${qRy}_${Math.round(alpha * 100)}`;
    if (ovalShadowCache.has(key)) return ovalShadowCache.get(key);
    const w = qRx * 2 + 6;
    const h = qRy * 2 + 6;
    const cv = makeOffscreen(w, h);
    const c = cv.getContext('2d');
    const aSoft = Math.min(0.24, alpha * 0.42);
    const aBase = Math.min(0.42, Math.max(0.32, alpha * 0.90));
    const aCore = Math.min(0.22, alpha * 0.34);
    // Penumbra externa de 1px + elipse escura nítida na base (rgba(0,0,0,0.36..0.42)) + núcleo de contato firme
    c.fillStyle = `rgba(0, 0, 0, ${aSoft.toFixed(3)})`;
    c.beginPath();
    c.ellipse(w / 2, h / 2, qRx + 1.5, qRy + 0.8, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = `rgba(0, 0, 0, ${aBase.toFixed(3)})`;
    c.beginPath();
    c.ellipse(w / 2, h / 2, qRx, qRy, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = `rgba(0, 0, 0, ${aCore.toFixed(3)})`;
    c.beginPath();
    c.ellipse(w / 2, h / 2, Math.max(2.5, qRx * 0.68), Math.max(1.5, qRy * 0.68), 0, 0, Math.PI * 2);
    c.fill();
    ovalShadowCache.set(key, cv);
    return cv;
  }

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
    const cleanShading = Boolean(cfg.cleanShading);
    const smoothHD = Boolean(cfg.smoothHD);
    const buf = new Uint32Array(w * h);
    const fams = {};
    const outHexBase = cfg.outlineHex || OUTLINE;
    const OUT = ci(outHexBase);
    const outRgb = hexToRgb(outHexBase);

    const X = (x) => (cx0 + (x - cx0) * g) * k;
    const Y = (y) => (gy0 - (gy0 - y) * g) * k;
    const S = (s) => s * g * k;

    const packRgba = (r, gC, b, a = 255) => (
      (((a & 255) << 24) | ((b & 255) << 16) | ((gC & 255) << 8) | (r & 255)) >>> 0
    );

    // Compositing suave Porter-Duff (source-over) para remover 100% do serrilhado nos dinossauros HD
    function blendPixel(idx, nr, ng, nb, alpha) {
      if (alpha <= 0.004) return;
      if (alpha >= 0.992) {
        buf[idx] = packRgba(nr, ng, nb, 255);
        return;
      }
      const dst = buf[idx];
      const da = (dst >>> 24) / 255;
      if (da <= 0.004) {
        buf[idx] = packRgba(nr, ng, nb, Math.round(alpha * 255));
        return;
      }
      const outA = alpha + da * (1 - alpha);
      const dr = dst & 255;
      const dg = (dst >>> 8) & 255;
      const db = (dst >>> 16) & 255;
      const r = Math.round((nr * alpha + dr * da * (1 - alpha)) / outA);
      const gC = Math.round((ng * alpha + dg * da * (1 - alpha)) / outA);
      const b = Math.round((nb * alpha + db * da * (1 - alpha)) / outA);
      buf[idx] = packRgba(r, gC, b, Math.round(outA * 255));
    }

    function defFam(name, hex, over = {}) {
      const hiHex = over.hi || mixHex(hex, '#fff8e2', 0.34);
      const shHex = over.sh || mixHex(hex, '#1d201c', 0.36);
      const edgeHex = over.edge || mixHex(hex, '#1a1e1a', 0.58);
      fams[name] = {
        base: ci(hex),
        hi: ci(hiHex),
        sh: ci(shHex),
        edge: ci(edgeHex),
        baseRgb: hexToRgb(hex),
        hiRgb: hexToRgb(hiHex),
        specRgb: hexToRgb(mixHex(hiHex, '#FFFDF2', 0.28)),
        shRgb: hexToRgb(shHex),
        deepRgb: hexToRgb(mixHex(shHex, outHexBase, 0.36)),
        edgeRgb: hexToRgb(edgeHex)
      };
    }

    const smoothstep = (e0, e1, v) => {
      const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    // Cel-shading ilustrado 2D HD: 3 faixas orgânicas (sombra inferior, base rica, luz superior) sem costuras internas de "balão"
    function smoothShadeRgb(f, s) {
      const tBase = smoothstep(0.08, 0.28, s);
      const tHi = smoothstep(0.56, 0.76, s);
      let r = f.shRgb[0] + (f.baseRgb[0] - f.shRgb[0]) * tBase;
      let gC = f.shRgb[1] + (f.baseRgb[1] - f.shRgb[1]) * tBase;
      let b = f.shRgb[2] + (f.baseRgb[2] - f.shRgb[2]) * tBase;
      r += (f.hiRgb[0] - r) * tHi;
      gC += (f.hiRgb[1] - gC) * tHi;
      b += (f.hiRgb[2] - b) * tHi;
      return [r, gC, b];
    }

    function tone(f, s, x, y, rim) {
      if (cleanShading) {
        // Sombreamento 16-bit limpo em 3 tons (luz superior suave, base natural, sombra inferior sem pixel clutter)
        if (s > 0.66) return f.hi;
        if (s > 0.19) return f.base;
        return f.sh;
      }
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
      const pad = smoothHD ? 1.5 : 0;
      const x0 = Math.max(0, Math.floor(ax - arx - pad));
      const x1 = Math.min(w - 1, Math.ceil(ax + arx + pad));
      const y0 = Math.max(0, Math.floor(ay - ary - pad));
      const y1 = Math.min(h - 1, Math.ceil(ay + ary + pad));
      const rmin = Math.min(arx, ary);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const nx = (x + 0.5 - ax) / arx;
          const ny = (y + 0.5 - ay) / ary;
          const d2 = nx * nx + ny * ny;
          if (smoothHD) {
            const dist = Math.sqrt(d2);
            const edgePx = (1 - dist) * rmin;
            if (edgePx <= -0.6) continue;
            const isMark = fam === 'mark' || fam === 'spot';
            const cov = (edgePx >= 0.9 ? 1 : (edgePx + 0.6) / 1.5) * (isMark ? 0.68 : 1);
            const s = lightOf(nx, ny, Math.sqrt(Math.max(0, 1 - d2)));
            let [r, gC, b] = smoothShadeRgb(f, s);
            if (bf && ny > 0.14) {
              const bt = Math.min(1, (ny - 0.14) / 0.30);
              const [br, bg, bb] = smoothShadeRgb(bf, s);
              r += (br - r) * bt;
              gC += (bg - gC) * bt;
              b += (bb - b) * bt;
            }
            blendPixel(y * w + x, Math.round(r), Math.round(gC), Math.round(b), cov);
            continue;
          }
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
      const mx = Math.max(ra, rb) + (smoothHD ? 1.5 : 0);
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
          if (smoothHD) {
            const dist = Math.sqrt(d2);
            const edgePx = (1 - dist) * r;
            if (edgePx <= -0.6) continue;
            const isMark = fam === 'mark' || fam === 'spot';
            const cov = (edgePx >= 0.9 ? 1 : (edgePx + 0.6) / 1.5) * (isMark ? 0.68 : 1);
            const s = lightOf(ox / r, oy / r, Math.sqrt(Math.max(0, 1 - d2)));
            const [cr, cg, cb] = smoothShadeRgb(f, s);
            blendPixel(y * w + x, Math.round(cr), Math.round(cg), Math.round(cb), cov);
            continue;
          }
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
      const pad = smoothHD ? 1.5 : 0;
      const x0 = Math.max(0, Math.floor(minx - pad));
      const x1 = Math.min(w - 1, Math.ceil(maxx + pad));
      const y0 = Math.max(0, Math.floor(miny - pad));
      const y1 = Math.min(h - 1, Math.ceil(maxy + pad));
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
          if (smoothHD) {
            if (!inside && minD > 0.75) continue;
            const isMark = fam === 'mark' || fam === 'spot';
            const cov = (inside ? (minD >= 0.9 ? 1 : 0.5 + minD * 0.55) : Math.max(0, 0.5 - minD * 0.66)) * (isMark ? 0.68 : 1);
            const nx = ((px - cx) / hx) * 0.85;
            const ny = ((py - cy) / hy) * 0.85;
            const nz = Math.sqrt(Math.max(0, 1 - (nx * nx + ny * ny) * 0.5));
            const s = lightOf(nx, ny, nz);
            const [cr, cg, cb] = smoothShadeRgb(f, s);
            blendPixel(y * w + x, Math.round(cr), Math.round(cg), Math.round(cb), Math.min(1, cov));
            continue;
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

    // Olho natural e compacto (em modo smoothHD usa discos suaves anti-aliased sem aparência pixelada!)
    function eye(x, y, big, eyeHex) {
      const lidCol = fams.body ? fams.body.sh : OUT;
      const upHex = eyeHex ? eyeHex.toUpperCase() : '';
      const isRuby = upHex === '#A64552' || upHex === '#C83B4A' || upHex === '#D92B3A';
      const irisHex = (eyeHex && eyeHex !== OUTLINE) ? eyeHex : '#5E4B35';
      if (smoothHD) {
        const cxE = X(x) + 0.5 * k;
        const cyE = Y(y) + 0.5 * k;
        const drawDisc = (dx0, dy0, rad, rgb, aMax = 1) => {
          const x0 = Math.max(0, Math.floor(dx0 - rad - 1));
          const x1 = Math.min(w - 1, Math.ceil(dx0 + rad + 1));
          const y0 = Math.max(0, Math.floor(dy0 - rad - 1));
          const y1 = Math.min(h - 1, Math.ceil(dy0 + rad + 1));
          for (let yy = y0; yy <= y1; yy++) {
            for (let xx = x0; xx <= x1; xx++) {
              const dist = Math.hypot(xx + 0.5 - dx0, yy + 0.5 - dy0);
              const cov = Math.min(1, Math.max(0, (rad - dist + 0.55) / 1.1)) * aMax;
              if (cov > 0.01) blendPixel(yy * w + xx, rgb[0], rgb[1], rgb[2], cov);
            }
          }
        };
        const lidRgb = fams.body ? fams.body.deepRgb : outRgb;
        const irisRgb = hexToRgb(isRuby ? '#A64552' : mixHex(irisHex, '#2A2118', 0.22));
        const pupilRgb = hexToRgb(isRuby ? '#421720' : '#161311');
        const glintRgb = hexToRgb(isRuby ? '#F2DFDB' : mixHex(irisHex, '#FFF7E0', big ? 0.58 : 0.42));
        const rBase = (big ? 1.24 : 1.05) * k;
        drawDisc(cxE, cyE - 0.35 * k, rBase * 1.18, lidRgb, 0.90);
        drawDisc(cxE, cyE, rBase, irisRgb, 1);
        drawDisc(cxE - rBase * 0.22, cyE + 0.06 * k, rBase * 0.62, pupilRgb, 1);
        drawDisc(cxE + rBase * 0.30, cyE - rBase * 0.32, Math.max(0.55, rBase * 0.32), glintRgb, 0.92);
        return;
      }

      const px = Math.round(X(x));
      const py = Math.round(Y(y));
      const put = (xx, yy, c) => {
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) buf[yy * w + xx] = c;
      };
      const iris = ci(isRuby ? '#A64552' : mixHex(irisHex, '#2A2118', 0.25));
      const pupil = ci(isRuby ? '#421720' : '#161311');
      const glint = ci(isRuby ? '#EAD6D2' : mixHex(irisHex, '#EFE8D4', big ? 0.50 : 0.36));

      const sz = Math.max(2, Math.round(2.0 * k));
      for (let xx = 0; xx < sz; xx++) put(px + xx, py - 1, lidCol);
      const frontCols = Math.max(1, sz >> 1);
      for (let yy = 0; yy < sz; yy++) {
        for (let xx = 0; xx < sz; xx++) {
          if (xx < frontCols) put(px + xx, py + yy, pupil);
          else put(px + xx, py + yy, isRuby ? iris : (big ? ci(mixHex(irisHex, '#1C1612', 0.38)) : iris));
        }
      }
      put(px + sz - 1, py, glint);
    }

    function outline(color = OUT) {
      if (smoothHD) {
        // Contorno suave e fino anti-aliased (sem blocos quadrados) usando a cor derivada da paleta
        const cr = color & 255;
        const cg = (color >>> 8) & 255;
        const cb = (color >>> 16) & 255;
        const src = new Uint32Array(buf);
        const rad = Math.max(1, Math.min(2, Math.round(k * 0.62)));
        const rNorm = Math.max(1.35, k * 0.68);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const curA = (src[idx] >>> 24) / 255;
            if (curA >= 0.96) continue;
            let best = 0;
            for (let oy = -rad; oy <= rad; oy++) {
              const yy = y + oy;
              if (yy < 0 || yy >= h) continue;
              for (let ox = -rad; ox <= rad; ox++) {
                const xx = x + ox;
                if (xx < 0 || xx >= w) continue;
                const na = (src[yy * w + xx] >>> 24) / 255;
                if (na < 0.35) continue;
                const dist = Math.hypot(ox, oy);
                const strength = Math.max(0, 1 - (dist - 0.5) / rNorm) * na;
                if (strength > best) best = strength;
              }
            }
            if (best > 0.08) {
              // Desenha o contorno nítido e fino ATRÁS do pixel semi-transparente (destination-over)
              const oA = Math.min(1, best * 1.55);
              if (curA <= 0.01) {
                buf[idx] = packRgba(cr, cg, cb, Math.round(oA * 255));
              } else {
                const invCur = 1 - curA;
                const outA = curA + oA * invCur;
                const sr = src[idx] & 255;
                const sg = (src[idx] >>> 8) & 255;
                const sb = (src[idx] >>> 16) & 255;
                buf[idx] = packRgba(
                  Math.round((sr * curA + cr * oA * invCur) / outA),
                  Math.round((sg * curA + cg * oA * invCur) / outA),
                  Math.round((sb * curA + cb * oA * invCur) / outA),
                  Math.round(outA * 255)
                );
              }
            }
          }
        }
        return;
      }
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
    if (src._footX !== undefined) c._footX = 1 - src._footX;
    if (src._footY !== undefined) c._footY = src._footY;
    if (src._scaleW !== undefined) c._scaleW = src._scaleW;
    if (src._scaleH !== undefined) c._scaleH = src._scaleH;
    if (src._isSmoothDino) c._isSmoothDino = true;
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

  function getHarmonicOutline(pal, variant = null) {
    if (variant === 'albino') return '#6E6359';
    if (variant === 'melanico') return '#1E232C';
    return mixHex(pal.dark, '#221E19', 0.50);
  }

  function harmonizeDinoPalette(rawPal, variant = null) {
    if (variant) return rawPal;
    // Suaviza saturação excessiva mantendo riqueza natural e leitura clara contra grama e árvores
    const warmNeutral = '#7A7263';
    return {
      ...rawPal,
      main: mixHex(rawPal.main, warmNeutral, 0.11),
      light: mixHex(rawPal.light, '#EAE4CC', 0.12),
      dark: mixHex(rawPal.dark, '#2B2822', 0.10),
      accent: mixHex(rawPal.accent, warmNeutral, 0.08),
      belly: mixHex(rawPal.belly, '#ECE4CE', 0.10)
    };
  }

  function getEffectivePalette(speciesId, variant = null) {
    const sp = SPECIES_MAP[speciesId];
    if (variant && VARIANT_META[variant]) return VARIANT_META[variant].palette;
    const isPred = sp.type === 'fogo' || sp.speciesKey === 'espinossauro' || sp.speciesKey === 'baryonyx' || sp.speciesKey === 'alossauro' || sp.speciesKey === 'dilofossauro';
    const pal = harmonizeDinoPalette(sp.palette, null);
    const defaultEye = sp.stage === 'alfa' ? '#C9963E' : (isPred ? '#B88438' : '#6E573B');
    return { ...pal, eye: defaultEye };
  }

  const STAGE_INDEX = { filhote: 0, jovem: 1, adulto: 2, alfa: 3 };
  const SPECIES_SCALE = { compsognato: 0.88, braquiossauro: 1.0, trex: 1, anquilossauro: 0.98 };

  // Escala adulta calibrada dos 20 dinossauros (+28% em relação ao Explorador 1.0x)
  const DINO_ADULT_TARGET_SCALE = {
    // Gigantes
    braquiossauro:     4.35,
    espinossauro:      2.24,
    giganotossauro:    2.18,
    deinocheirus:      2.10,
    trex:              2.05,
    quetzalcoatlus:    2.18,
    // Grandes
    therizinosaurus:   1.80,
    carnotauro:        1.72,
    alossauro:         1.72,
    baryonyx:          1.66,
    iguanodonte:       1.66,
    parassaurolofo:    1.66,
    estegossauro:      1.60,
    triceratops:       1.60,
    plesiossauro:      1.76,
    // Médios
    anquilossauro:     1.40,
    paquicefalossauro: 1.28,
    pteranodon:        1.44,
    ictiossauro:       1.30,
    // Pequenos
    dilofossauro:      1.15,
    velociraptor:      0.90,
    compsognato:       0.60
  };

  // Multiplicadores proporcionais por estágio (filhote/jovem proporcionais, adulto = 1.0x, Alfa ampliado com aura)
  const STAGE_SCALE_MUL = { filhote: 0.54, jovem: 0.76, adulto: 1.00, alfa: 1.12 };
  const MANGROVE_STAGE_MUL = { filhote: 0.35, jovem: 0.65, adulto: 1.00, alfa: 1.12 };

  function getDinoStageTargetScale(speciesId) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return 1.0;
    const adultScale = DINO_ADULT_TARGET_SCALE[sp.speciesKey] ?? 1.0;
    const stageMul = (sp.speciesKey === 'therizinosaurus' || sp.speciesKey === 'deinocheirus')
      ? (MANGROVE_STAGE_MUL[sp.stage] ?? 1.0)
      : (sp.speciesKey === 'compsognato' && sp.stage === 'filhote')
        ? 0.78
        : (sp.speciesKey === 'velociraptor' && sp.stage === 'filhote')
          ? 0.60
          : (STAGE_SCALE_MUL[sp.stage] ?? 1.0);
    return Math.round(adultScale * stageMul * 100) / 100;
  }

  // Fallback procedural alinhado às mesmas escalas calibradas (+28%) em relação ao Explorador (1.0x)
  const DINO_WORLD_SCALES = {
    1: 0.86,  2: 1.22,  3: 1.79, // Triceratops (Filhote → Jovem → Alfa)
    4: 0.54,  5: 0.68,  6: 0.90, // Velociraptor (Filhote → Jovem → Adulto)
    7: 0.95,  8: 1.34,  9: 1.76, // Plesiossauro (Filhote → Jovem → Adulto)
    10: 0.86, 47: 1.22, 11: 1.60,// Estegossauro (Filhote → Jovem → Adulto)
    12: 0.76, 13: 1.40,          // Anquilossauro (Filhote → Adulto)
    14: 0.78, 15: 1.44,          // Pteranodon (Filhote → Adulto)
    16: 2.35, 17: 4.35,          // Braquiossauro (Filhote → Adulto Gigante)
    18: 1.21, 19: 1.70, 20: 2.51,// Espinossauro (Filhote → Jovem → Alfa)
    21: 1.11, 22: 1.56, 23: 2.30,// T-Rex (Filhote → Jovem → Alfa)
    24: 0.47, 25: 0.60,          // Compsognato (Filhote → Adulto)
    26: 0.69, 27: 1.28,          // Paquicefalossauro (Filhote → Adulto)
    28: 0.70, 29: 1.30,          // Ictiossauro (Filhote → Adulto)
    30: 1.18, 31: 2.44,          // Quetzalcoatlus (Filhote → Alfa)
    32: 0.90, 33: 1.66,          // Parassaurolofo (Filhote → Adulto)
    34: 0.90, 35: 1.66,          // Baryonyx (Filhote → Adulto)
    36: 0.62, 37: 1.15,          // Dilofossauro (Filhote → Adulto)
    38: 0.90, 39: 1.66,          // Iguanodonte (Filhote → Adulto)
    40: 0.93, 41: 1.31, 42: 1.93,// Alossauro (Filhote → Jovem → Alfa)
    43: 0.93, 44: 1.93,          // Carnotauro (Filhote → Alfa)
    45: 1.66, 46: 2.44,          // Giganotossauro (Jovem → Alfa)
    48: 0.63, 49: 1.17, 50: 1.80,// Therizinosaurus (Filhote 35% → Jovem 65% → Adulto)
    51: 0.74, 52: 1.37, 53: 2.10 // Deinocheirus (Filhote 35% → Jovem 65% → Adulto)
  };

  function getDinoVisualScale(speciesId) {
    const pngScale = getDinoPngWorldScale(speciesId);
    if (pngScale) return pngScale;
    return getDinoStageTargetScale(speciesId) || DINO_WORLD_SCALES[speciesId] || 1.0;
  }

  // Escala da tabela calibrada (porte biológico) — usada para a categoria de tamanho (Pequeno/Médio/Grande/Gigante)
  function getDinoBaseScale(speciesId) {
    return getDinoStageTargetScale(speciesId) || DINO_WORLD_SCALES[speciesId] || 1.0;
  }

  // Fator de escala na tela de batalha calibrado ao canvas adaptativo para presença realista sem cortes
  function getDinoBattleScale(speciesId) {
    const ws = getDinoVisualScale(speciesId);
    const sp = SPECIES_MAP[speciesId];
    if (sp && sp.speciesKey === 'braquiossauro') return sp.stage === 'filhote' ? 0.80 : 1.06;
    if (sp && sp.speciesKey === 'compsognato') return sp.stage === 'filhote' ? 0.66 : 0.78;
    return Math.max(0.68, Math.min(1.26, 0.54 + ws * 0.28));
  }

  // Raio da hitbox nos pés/base (em tiles) proporcional à nova escala (+28%) de cada espécie/estágio
  function getDinoFootRadius(speciesId) {
    const ws = getDinoVisualScale(speciesId);
    const sp = SPECIES_MAP[speciesId];
    if (sp && sp.speciesKey === 'braquiossauro') return Math.round(Math.max(0.58, Math.min(1.38, 0.24 + ws * 0.25)) * 100) / 100;
    if (sp && sp.speciesKey === 'compsognato') return sp.stage === 'filhote' ? 0.24 : 0.28;
    return Math.max(0.26, Math.min(0.88, 0.16 + ws * 0.22));
  }

  const tipOf = (b, t, f) => [b[0] + (t[0] - b[0]) * f, b[1] + (t[1] - b[1]) * f];

  function defDinoFams(p, pal, outlineHex = OUTLINE, variant = null) {
    if (variant === 'albino') {
      // Paleta Albina natural de alto contraste em 3 tons (marfim #F5EFE6 · bege-gelo #E6DDD0 · taupe #C4B7A6 · contorno #6E6359)
      p.defFam('body', pal.main, {
        hi: pal.light,
        sh: pal.dark,
        edge: outlineHex
      });
      p.defFam('limb', '#CFC2B1', {
        hi: '#DDD2C4',
        sh: '#A99A88',
        edge: outlineHex
      });
      p.defFam('acc', pal.accent, {
        hi: '#E5C3B7',
        sh: '#A4786C',
        edge: outlineHex
      });
      p.defFam('belly', pal.belly, {
        hi: '#F5EFE6',
        sh: '#D0C3B4',
        edge: outlineHex
      });
      p.defFam('mark', '#D6C9B8', {
        hi: '#E6DDD0',
        sh: '#B8AA98',
        edge: outlineHex
      });
      p.defFam('spot', '#D5C5B8', {
        hi: '#E5D8CC',
        sh: '#BDA99B',
        edge: '#B5A294'
      });
      p.defFam('bone', '#DDD2C0', {
        hi: '#EFE8DC',
        sh: '#AEA08E',
        edge: outlineHex
      });
      p.defFam('claw', '#8B7D6F', {
        hi: '#B1A394',
        sh: '#5E534A',
        edge: outlineHex
      });
      p.defFam('hoof', '#9A8C7D', {
        hi: '#BEB1A2',
        sh: '#6E6359',
        edge: outlineHex
      });
      return;
    }

    // Sombreamento HD suave em 5 faixas (luz superior bem marcada, base rica, sombra inferior forte e membros internos profundos)
    const softDark = mixHex(pal.dark, outlineHex, 0.34);
    p.defFam('body', pal.main, {
      hi: mixHex(pal.light, '#FFF6D4', 0.26),
      sh: softDark,
      edge: outlineHex
    });
    p.defFam('limb', mixHex(pal.dark, pal.main, 0.12), {
      hi: mixHex(pal.main, pal.dark, 0.26),
      sh: mixHex(pal.dark, outlineHex, 0.48),
      edge: outlineHex
    });
    p.defFam('acc', pal.accent, {
      hi: mixHex(pal.accent, '#FFF6D4', 0.30),
      sh: mixHex(pal.accent, outlineHex, 0.40),
      edge: outlineHex
    });
    p.defFam('belly', pal.belly, {
      hi: mixHex(pal.belly, '#FFFDF4', 0.24),
      sh: mixHex(pal.belly, pal.dark, 0.34),
      edge: outlineHex
    });
    p.defFam('mark', mixHex(pal.main, pal.dark, 0.28), {
      hi: mixHex(pal.main, pal.dark, 0.12),
      sh: mixHex(pal.dark, outlineHex, 0.28),
      edge: outlineHex
    });
    const spotBase = mixHex(pal.main, pal.accent, 0.56);
    p.defFam('spot', spotBase, {
      hi: mixHex(spotBase, '#FFF4D6', 0.14),
      sh: mixHex(spotBase, pal.dark, 0.30),
      edge: mixHex(pal.main, spotBase, 0.35)
    });
    p.defFam('bone', '#EAE0C6', {
      hi: '#F7F1E0',
      sh: '#B2A282',
      edge: '#584B39'
    });
    p.defFam('claw', '#5E5142', {
      hi: '#8C7B66',
      sh: '#352D24',
      edge: outlineHex
    });
    p.defFam('hoof', '#786A57', {
      hi: '#A4947C',
      sh: '#463C30',
      edge: outlineHex
    });
  }

  // Helpers anatômicos de patas firmes e garras curvas proporcionais ao solo
  function drawHerbivoreFoot(p, fx, fy, rx, ry, fam = 'limb') {
    p.ellipse(fx, fy, rx, ry, fam);
    // 2 a 3 cascos curtos e arredondados integrados à borda frontal da pata (sem pixels soltos abaixo do chão)
    const toeY = fy + ry * 0.24;
    const span = rx * 0.62;
    p.ellipse(fx - span, toeY, Math.max(0.85, rx * 0.22), Math.max(0.75, ry * 0.48), 'hoof');
    p.ellipse(fx - span * 0.28, toeY + 0.15, Math.max(0.85, rx * 0.22), Math.max(0.75, ry * 0.48), 'hoof');
    if (rx >= 4.2) {
      p.ellipse(fx + span * 0.38, toeY, Math.max(0.8, rx * 0.20), Math.max(0.7, ry * 0.45), 'hoof');
    }
  }

  function drawCarnivoreFoot(p, ax, ay, scale = 1, isFar = false) {
    const s = scale;
    const footFam = 'limb';
    // Base do pé plantada firmemente no solo com dedos naturais à frente e pequeno dedo traseiro de apoio
    p.capsule(ax + 0.4 * s, ay + 0.5 * s, 2.0 * s, ax - 3.6 * s, ay + 1.3 * s, 1.45 * s, footFam);
    p.capsule(ax + 0.5 * s, ay + 0.7 * s, 1.0 * s, ax + 2.1 * s, ay + 1.3 * s, 0.72 * s, footFam);
    if (!isFar) {
      // Dedo lateral frontal + garras curvas curtas apoiadas naturalmente no chão
      p.capsule(ax - 1.2 * s, ay + 1.1 * s, 1.15 * s, ax - 4.4 * s, ay + 1.65 * s, 0.9 * s, footFam);
      p.capsule(ax - 3.9 * s, ay + 1.1 * s, 0.72 * s, ax - 5.3 * s, ay + 1.9 * s, 0.38 * s, 'claw');
      p.capsule(ax - 2.6 * s, ay + 1.55 * s, 0.65 * s, ax - 3.9 * s, ay + 2.2 * s, 0.35 * s, 'claw');
    } else {
      p.capsule(ax - 3.5 * s, ay + 1.2 * s, 0.65 * s, ax - 4.8 * s, ay + 1.9 * s, 0.35 * s, 'claw');
    }
  }

  /* ========================================================================
     1. HERBÍVOROS, BLINDADOS E SAURÓPODES (Anatomia 16-bit orgânica dedicada)
     ======================================================================== */

  // TRICERATOPS: Tronco quadrúpede firme, escudo ósseo progressivo com epoccipitais e 3 chifres proporcionais
  function drawTriceratops(c) {
    const { p, pal, back, sc, alfa, u, hs, big, st, outCol } = c;
    const fr = [0.64, 0.84, 1.02, 1.15][sc];
    const legA = st * 2.8;
    const legB = -st * 2.8;
    const liftA = st > 0 ? 1.8 : 0;
    const liftB = st < 0 ? 1.8 : 0;
    const bob = -Math.abs(st) * 0.45;

    // Cauda firme e fluida estendendo-se organicamente para trás (sem cortar no canvas 78×64)
    p.capsule(45, 42.2 + bob, 4.8, 56.5, 45.6 + st * 0.9, 2.9, 'body');
    p.capsule(56.5, 45.6 + st * 0.9, 2.9, 67.5, 46.8 + st * 1.4, 1.0, 'body');
    // Patas distantes
    p.capsule(45, 46, 4.6, 45.8 + legB, 56 - liftB, 3.4, 'limb');
    p.capsule(27.5, 46.5, 4.4, 27 + legA, 56 - liftA, 3.2, 'limb');
    // Tronco quadrúpede robusto e alongado (pele contínua suave em 3 tons, sem traços de costela)
    p.capsule(25.5, 41.5 + bob, 8.2, 43.8, 41.2 + bob, 8.8, 'body');
    p.ellipse(35.5, 43.2 + bob, 14.4, 7.6, 'body', { belly: true });
    if (sc >= 1) {
      // Manchas horizontais muito sutis de camuflagem no dorso
      p.ellipse(35.0, 36.8 + bob, 9.2, 2.0, 'mark');
      p.ellipse(47.2, 41.4 + bob, 4.4, 1.3, 'mark');
    }
    // Gola / escudo ósseo na nuca crescendo de Filhote → Jovem → Alfa
    const fx = 19.2;
    const fy = 31.5 + bob + st * 0.35;
    const frx = 7.4 * fr + 1.2;
    const fry = 10.6 * fr + 1.2;
    p.ellipse(fx, fy, frx, fry, 'acc');
    p.ellipse(fx + 0.7, fy + 0.7, 5.8 * fr + 0.6, 8.4 * fr + 0.6, 'body');
    const scallops = sc === 0 ? 5 : sc === 1 ? 7 : sc === 2 ? 8 : 9;
    for (let i = 0; i < scallops; i++) {
      const th = ((-78 + (i * 156) / (scallops - 1)) * Math.PI) / 180;
      const bx = fx + Math.sin(th) * (frx - 0.3);
      const by = fy - Math.cos(th) * (fry - 0.3);
      p.ellipse(bx, by, 1.5 + sc * 0.32, 1.5 + sc * 0.32, 'bone');
    }
    // 3 chifres frontais (brotinhos no filhote → longos e imponentes no Alfa)
    const hyOff = bob + st * 0.35;
    const browLen = 0.42 + 0.54 * u;
    const browFar = tipOf([14.8, 35.4 + hyOff], [3.6, 22.0 + hyOff], browLen);
    const browNear = tipOf([13.6, 36.0 + hyOff], [1.6, 24.0 + hyOff], browLen);
    p.capsule(15.6, 35.8 + hyOff, 1.5 + sc * 0.25, browFar[0], browFar[1], 0.5, 'bone');
    // Cabeça angular + bico herbívoro limpo
    p.ellipse(13.8, 40.5 + hyOff, 6.8 * hs, 5.0 * hs, 'body');
    p.capsule(9.5, 42.2 + hyOff, 3.2 * hs, 4.4, 44.8 + hyOff, 1.9 * hs, 'body');
    p.capsule(6.8, 44.2 + hyOff, 1.7 * hs, 4.0, 45.8 + hyOff, 1.2 * hs, 'acc');
    // Chifre frontal próximo + chifre nasal
    p.capsule(13.8, 36.2 + hyOff, 1.7 + sc * 0.32, browNear[0], browNear[1], 0.55, 'bone');
    const nose = tipOf([7.8, 40.8 + hyOff], [2.4, 34.4 + hyOff], 0.38 + 0.52 * u);
    p.capsule(8.0, 41.0 + hyOff, 1.4 + sc * 0.25, nose[0], nose[1], 0.5, 'bone');
    if (!back) {
      p.eye(12.2, 38.6 + hyOff, big, pal.eye);
      p.rect(4.6, 46.2 + hyOff, 4.4, 0.7, outCol);
    }
    // Pernas próximas robustas e arredondadas com cascos integrados
    p.ellipse(41.5 + legA * 0.3, 46, 6.4, 7.6, 'body');
    p.capsule(41.5 + legA * 0.3, 50, 4.2, 41.8 + legA, 55.6 - liftA, 3.5, 'limb');
    drawHerbivoreFoot(p, 41.0 + legA, 56.2 - liftA, 4.8, 2.0, 'limb');
    p.ellipse(25.2 + legB * 0.3, 46.5, 5.2, 6.2, 'body');
    p.capsule(25.2 + legB * 0.3, 50.5, 3.6, 24.8 + legB, 55.6 - liftB, 3.2, 'limb');
    drawHerbivoreFoot(p, 24.2 + legB, 56.2 - liftB, 4.3, 1.9, 'limb');
    if (alfa) {
      // Detalhe discreto de veterano na borda superior da gola (nunca risco de osso no tronco)
      p.ellipse(fx - 1.4, fy - 4.2 * fr, 1.8, 1.2, 'acc');
    }
  }

  // ESTEGOSSAURO (canvas 100×68, cx=36, gy=60): Dorso arqueado limpo (zero costelas), placas losangulares terracota em 2 fileiras e CAUDA BEM LONGA com afunilamento suave + thagomizer de 4 espigões destacados
  function drawStegosaurus(c) {
    const { p, pal, back, sc, alfa, u, hs, big, st, outCol } = c;
    const legA = st * 2.6;
    const legB = -st * 2.6;
    const liftA = st > 0 ? 1.8 : 0;
    const liftB = st < 0 ? 1.8 : 0;
    const bob = -Math.abs(st) * 0.45;
    const tw = st * 1.5;

    // CAUDA BEM LONGA E FLUIDA estendendo-se de x=47 → 94 com afunilamento suave e leve curva erguida + 4 espigões destacados (thagomizer!)
    p.capsule(47.0, 42.5 + bob, 5.6, 61.5, 44.6 + tw * 0.35, 3.8, 'body');
    p.capsule(61.5, 44.6 + tw * 0.35, 3.8, 75.0, 44.8 + tw * 0.65, 2.4, 'body');
    p.capsule(75.0, 44.8 + tw * 0.65, 2.4, 86.2, 42.6 + tw * 0.90, 1.4, 'body');
    p.capsule(86.2, 42.6 + tw * 0.90, 1.4, 94.2, 39.2 + tw, 0.85, 'body');
    // 4 espigões ósseos afiados em leque diagonal (thagomizer) bem destacados na ponta erguida da cauda
    const spkL = 4.6 + 4.4 * u;
    p.capsule(80.8, 43.2 + tw * 0.80, 1.20, 78.6, 43.2 + tw * 0.80 - spkL * 0.94, 0.35, 'bone');
    p.capsule(84.8, 42.2 + tw * 0.88, 1.20, 86.2, 42.2 + tw * 0.88 - spkL * 1.00, 0.35, 'bone');
    p.capsule(88.6, 41.0 + tw * 0.96, 1.12, 92.8, 41.0 + tw * 0.96 - spkL * 0.84, 0.35, 'bone');
    p.capsule(91.8, 39.8 + tw, 1.02, 97.2, 39.8 + tw - spkL * 0.48, 0.32, 'bone');

    // Patas distantes (traseira mais alta)
    p.capsule(45.5, 47.0, 4.8, 46.2 + legB, 58.6 - liftB, 3.5, 'limb');
    drawHerbivoreFoot(p, 45.8 + legB, 59.0 - liftB, 4.1, 1.8, 'limb');
    p.capsule(24.5, 51.0, 3.8, 24.0 + legA, 58.6 - liftA, 2.9, 'limb');
    drawHerbivoreFoot(p, 23.6 + legA, 59.0 - liftA, 3.6, 1.7, 'limb');

    // Duas fileiras alternadas de placas dorsais losangulares terracota (crescendo sobre o quadril e diminuindo até a cauda)
    const ytop = (x) => 42.8 + bob - 10.6 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 37.5) / 18.0, 2)));
    const xs = sc === 0 ? [22.0, 28.0, 34.5, 41.5, 48.5] : [20.5, 26.2, 32.2, 38.4, 44.6, 51.0, 57.2];
    const hmul = [0.56, 0.78, 1.02, 1.14][sc];
    const hts = [6.8, 10.6, 13.8, 15.2, 13.4, 9.6, 6.2];
    xs.forEach((x, i) => {
      const H = hts[Math.round((i * (hts.length - 1)) / Math.max(1, xs.length - 1))] * hmul;
      const yb = x <= 53 ? (ytop(x) + 1.5) : (42.8 + bob + (x - 53) * 0.35);
      p.poly([
        [x - 2.8, yb + 1.8], [x - 3.6, yb - H * 0.45], [x - 0.4, yb - H], [x + 2.6, yb - H * 0.45], [x + 2.2, yb + 1.8]
      ], 'limb');
    });
    xs.forEach((x, i) => {
      const x2 = x + 2.4;
      const H = hts[Math.round((i * (hts.length - 1)) / Math.max(1, xs.length - 1))] * hmul * 0.94;
      const yb = x2 <= 53 ? (ytop(Math.min(53, x2)) + 1.9) : (43.0 + bob + (x2 - 53) * 0.35);
      p.poly([
        [x2 - 2.7, yb + 1.8], [x2 - 3.3, yb - H * 0.45], [x2 + 0.1, yb - H], [x2 + 3.1, yb - H * 0.45], [x2 + 2.2, yb + 1.8]
      ], 'acc');
    });

    // Tronco arqueado orgânico limpo (pele contínua em 3 tons, zero traços de costela)
    p.capsule(24.5, 47.0 + bob, 6.8, 38.5, 41.4 + bob, 9.5, 'body');
    p.capsule(38.5, 41.4 + bob, 9.2, 49.0, 44.0 + bob, 6.8, 'body');
    p.ellipse(37.2, 46.0 + bob, 14.5, 7.0, 'body', { belly: true });
    if (sc >= 1) {
      // Manchas orgânicas horizontais/dorsais suaves acompanhando as placas (como na folha de referência, zero costelas)
      p.ellipse(36.0, 39.2 + bob, 8.2, 2.0, 'mark');
      p.ellipse(47.0, 41.5 + bob, 4.8, 1.5, 'mark');
      p.ellipse(29.8, 41.8 + bob, 2.4, 1.3, 'spot');
      p.ellipse(36.8, 39.8 + bob, 2.9, 1.4, 'spot');
      p.ellipse(43.8, 41.2 + bob, 2.5, 1.3, 'spot');
      p.ellipse(53.5, 43.4 + bob, 2.3, 1.1, 'spot');
    }

    // Pescoço baixo e cabeça pequena alongada
    const hyOff = bob + st * 0.45;
    p.capsule(22.5, 47.2 + bob, 4.5, 14.2, 49.6 + hyOff, 3.2, 'body');
    p.ellipse(10.8, 50.4 + hyOff, 4.3 * hs, 3.0 * hs, 'body');
    p.capsule(7.8, 51.2 + hyOff, 1.9 * hs, 4.2, 52.2 + hyOff, 1.2 * hs, 'acc');
    if (!back) {
      p.eye(10.0, 49.4 + hyOff, big, pal.eye);
      p.rect(4.4, 53.0 + hyOff, 3.4, 0.65, outCol);
    }

    // Pernas próximas robustas e arredondadas com cascos integrados
    p.ellipse(43.8 + legA * 0.3, 48.0, 7.0, 8.6, 'body');
    p.capsule(43.8 + legA * 0.3, 52.8, 4.3, 44.2 + legA, 58.6 - liftA, 3.5, 'limb');
    drawHerbivoreFoot(p, 43.4 + legA, 59.2 - liftA, 4.7, 2.0, 'limb');
    p.ellipse(24.8 + legB * 0.3, 51.2, 4.8, 5.6, 'body');
    p.capsule(24.8 + legB * 0.3, 54.4, 3.3, 24.4 + legB, 58.6 - liftB, 3.0, 'limb');
    drawHerbivoreFoot(p, 23.8 + legB, 59.2 - liftB, 4.1, 1.9, 'limb');
  }

  // ANQUILOSSAURO: Corpo baixo e arredondado (sem quinas quadradas), osteodermas ósseos organizados e porrete caudal duplo arredondado
  function drawAnkylosaurus(c) {
    const { p, pal, back, sc, alfa, u, hs, big, st, outCol } = c;
    const cl = [0.74, 0.90, 1.05, 1.15][sc];
    const legA = st * 2.0;
    const legB = -st * 2.0;
    const liftA = st > 0 ? 1.3 : 0;
    const liftB = st < 0 ? 1.3 : 0;
    const bob = -Math.abs(st) * 0.3;
    const tailY = st * 1.2;

    // Cauda blindada arqueando suavemente para cima + PORRETE ÓSSEO DUPLO ARREDONDADO (igual à referência!)
    p.capsule(45.5, 47.4 + bob, 3.8, 56.5, 46.6 + tailY * 0.5, 2.5, 'body');
    p.capsule(56.5, 46.6 + tailY * 0.5, 2.5, 64.2, 40.6 + tailY, 1.9, 'limb');
    // Placas transversais ao longo da cauda
    p.ellipse(53.0, 46.2 + tailY * 0.3, 1.5, 1.1, 'bone');
    p.ellipse(58.5, 44.4 + tailY * 0.6, 1.3, 1.0, 'bone');
    // Porrete duplo arredondado na ponta da cauda
    p.ellipse(65.4, 37.8 + tailY, 3.7 * cl, 3.4 * cl, 'bone');
    p.ellipse(69.2, 39.2 + tailY, 3.3 * cl, 3.1 * cl, 'bone');
    p.ellipse(67.2, 38.6 + tailY, 2.6 * cl, 2.2 * cl, 'acc');

    // Patas curtas distantes
    p.capsule(43, 51, 3.8, 43 + legB, 56.5 - liftB, 3.0, 'limb');
    p.capsule(23.5, 51, 3.6, 23.5 + legA, 56.5 - liftA, 2.8, 'limb');

    // Couraça oval arredondada em domo suave (orgânica, zero cantos quadrados)
    p.ellipse(34.5, 47.6 + bob, 19.2, 8.2, 'limb');
    p.ellipse(34.5, 45.2 + bob, 17.8, 7.6, 'body');
    // Fileira superior e lateral de osteodermas ósseas cônicas limpas
    const rows = sc === 0 ? 5 : sc === 1 ? 6 : 7;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      const x = 19.8 + t * 29.2;
      const arch = Math.sqrt(Math.max(0, 1 - Math.pow((x - 34.5) / 17.8, 2)));
      const yTop = 45.2 + bob - 7.4 * arch + 1.1;
      p.poly([[x - 1.7, yTop + 1.5], [x, yTop - 1.8 - sc * 0.7], [x + 1.7, yTop + 1.5]], 'bone');
      // Segunda fileira organizada no meio da couraça
      p.ellipse(x + 0.6, yTop + 4.0, 1.45, 1.1, 'bone');
    }
    // Pequenos espinhos laterais arredondados na borda da couraça
    const rimPts = [18.5, 25.0, 32.0, 39.0, 46.0, 51.0];
    rimPts.forEach((rx, idx) => {
      const ry = 49.4 + bob - Math.sin((idx / (rimPts.length - 1)) * Math.PI) * 1.4;
      p.poly([[rx - 1.4, ry - 0.8], [rx + (idx < 3 ? -1.4 : 1.4), ry + 1.6 + u * 0.6], [rx + 1.4, ry - 0.8]], 'bone');
    });

    // Patas curtas próximas robustas e arredondadas com cascos integrados
    p.ellipse(40.2 + legA * 0.25, 51.2, 5.2, 4.8, 'body');
    p.capsule(40.2 + legA * 0.25, 53.2, 3.6, 40.2 + legA, 56.0 - liftA, 3.1, 'limb');
    drawHerbivoreFoot(p, 39.6 + legA, 56.5 - liftA, 4.2, 1.9, 'limb');
    p.ellipse(24.5 + legB * 0.25, 51.0, 4.8, 4.8, 'body');
    p.capsule(24.5 + legB * 0.25, 53.2, 3.3, 24.5 + legB, 56.0 - liftB, 2.9, 'limb');
    drawHerbivoreFoot(p, 24.0 + legB, 56.5 - liftB, 4.0, 1.8, 'limb');

    // Cabeça blindada baixa com chifres triangulares limpos
    p.capsule(20.0, 48.6 + bob, 4.0, 14.5, 49.4 + bob, 3.4, 'body');
    p.ellipse(12.2, 49.4 + bob, 5.4 * hs, 3.6 * hs, 'body');
    p.ellipse(12.2, 47.4 + bob, 4.0 * hs, 1.5 * hs, 'acc');
    p.poly([[15.4, 46.4 + bob], [19.2, 42.6 + bob - sc * 0.7], [19.0, 47.6 + bob]], 'bone');
    if (!back) {
      p.eye(10.2, 48.4 + bob, big, pal.eye);
      p.rect(6.2, 51.4 + bob, 3.8, 0.7, outCol);
    }
  }

  // PARASSAUROLOFO: Corpo atlético de hadrossauro (pele contínua sem costelas), cauda longa fluida e crista tubular proporcional e suavemente curvada para trás
  function drawParasaurolophus(c) {
    const { p, pal, back, sc, u, hs, big, st, outCol } = c;
    const legA = st * 3.0;
    const legB = -st * 3.0;
    const liftA = st > 0 ? 1.8 : 0;
    const liftB = st < 0 ? 1.8 : 0;
    const bob = -Math.abs(st) * 0.45;
    const tw = st * 1.3;

    // Cauda longa e fluida estendendo-se até x=71 (sem cortar!)
    p.capsule(42.5, 40.6 + bob, 5.2, 56.5, 42.0 + tw * 0.5, 3.1, 'body');
    p.capsule(56.5, 42.0 + tw * 0.5, 3.1, 71.0, 40.6 + tw, 1.0, 'body');
    // Patas distantes
    p.capsule(43.5, 46, 4.4, 43.5 + legB, 55.6 - liftB, 3.1, 'limb');
    drawHerbivoreFoot(p, 42.8 + legB, 56.2 - liftB, 3.8, 1.7, 'limb');
    p.capsule(27.5, 46.5, 3.4, 27 + legA, 55.6 - liftA, 2.5, 'limb');
    drawHerbivoreFoot(p, 26.4 + legA, 56.2 - liftA, 3.2, 1.5, 'limb');
    // Corpo atlético alongado com pele contínua suave (zero traços de costela)
    p.capsule(26.5, 42.0 + bob, 6.8, 42.5, 40.8 + bob, 8.2, 'body');
    p.ellipse(35.5, 42.5 + bob, 13.0, 7.0, 'body', { belly: true });
    if (sc >= 1) {
      p.ellipse(35.5, 36.8 + bob, 8.8, 1.8, 'mark');
    }
    // Pescoço curvado em S gracioso
    const hyOff = bob + st * 0.5;
    p.capsule(26.0, 38.0 + bob, 4.2, 20.0, 29.0 + hyOff, 3.3, 'body');
    p.capsule(20.0, 29.0 + hyOff, 3.3, 15.8, 24.4 + hyOff, 2.8, 'body');
    // Crista tubular proporcional, curta e suavemente curvada para trás (integrada ao crânio)
    const cLen = 4.0 + 4.4 * u;
    p.capsule(15.6, 22.8 + hyOff, 1.55, 15.6 + cLen * 0.55, 20.6 - sc * 0.45 + hyOff, 1.2, 'acc');
    p.capsule(15.6 + cLen * 0.55, 20.6 - sc * 0.45 + hyOff, 1.2, 15.8 + cLen, 19.6 - sc * 0.65 + hyOff, 0.85, 'acc');
    // Cabeça + bico de pato orgânico
    p.ellipse(14.8, 24.8 + hyOff, 4.5 * hs, 3.2 * hs, 'body');
    p.capsule(11.6, 25.8 + hyOff, 2.4 * hs, 6.2, 27.8 + hyOff, 1.75 * hs, 'acc');
    p.capsule(11.6, 27.2 + hyOff, 1.3 * hs, 7.0, 28.6 + hyOff, 1.0 * hs, 'limb');
    if (!back) {
      p.eye(13.6, 23.8 + hyOff, big, pal.eye);
      p.rect(6.4, 28.6 + hyOff, 4.0, 0.6, outCol);
    }
    // Pernas próximas robustas e arredondadas com cascos integrados
    p.ellipse(41.0 + legA * 0.3, 46, 6.2, 7.6, 'body');
    p.capsule(41.0 + legA * 0.3, 50, 3.8, 41 + legA, 55.6 - liftA, 3.1, 'limb');
    drawHerbivoreFoot(p, 40.0 + legA, 56.2 - liftA, 4.4, 1.9, 'limb');
    p.ellipse(25.8 + legB * 0.3, 46.8, 4.4, 5.4, 'body');
    p.capsule(25.8 + legB * 0.3, 50.5, 2.9, 25.2 + legB, 55.6 - liftB, 2.5, 'limb');
    drawHerbivoreFoot(p, 24.4 + legB, 56.2 - liftB, 3.6, 1.7, 'limb');
  }

  // BRAQUIOSSAURO (canvas gigante 118×96, cx=40, gy=89): Porte colossal de saurópode gigante, corpo/patas robustos, pescoço altíssimo e liso, e CAUDA SUBSTANCIALMENTE ALONGADA E FLUIDA
  function drawBrachiosaurus(c) {
    const { p, pal, back, sc, alfa, hs, big, st, outCol } = c;
    const nk = [0.68, 0.86, 1.02, 1.08][sc];
    const legA = st * 2.4;
    const legB = -st * 2.4;
    const liftA = st > 0 ? 1.6 : 0;
    const liftB = st < 0 ? 1.6 : 0;
    const bob = -Math.abs(st) * 0.35;
    const tw = st * 1.45;

    // CAUDA MUITO LONGA, FLUIDA E AFILADA descendo organicamente em curva elegante (x=52.5 → 112.5)
    p.capsule(52.5, 64.0 + bob, 6.6, 68.0, 71.0 + tw * 0.28, 4.7, 'body');
    p.capsule(68.0, 71.0 + tw * 0.28, 4.7, 84.5, 77.6 + tw * 0.56, 3.0, 'body');
    p.capsule(84.5, 77.6 + tw * 0.56, 3.0, 100.0, 82.2 + tw * 0.82, 1.75, 'body');
    p.capsule(100.0, 82.2 + tw * 0.82, 1.75, 112.8, 84.6 + tw, 0.85, 'body');

    // Patas distantes em coluna massiva (dianteira bem mais alta que traseira)
    p.capsule(51.2, 69.0, 5.3, 51.8 + legB, 87.2 - liftB, 4.3, 'limb');
    p.ellipse(51.0 + legB, 87.8 - liftB, 4.9, 2.1, 'limb');
    p.capsule(32.5, 59.5, 5.9, 32.0 + legA, 87.2 - liftA, 4.6, 'limb');
    p.ellipse(31.2 + legA, 87.8 - liftA, 5.3, 2.2, 'limb');

    // Tronco colossal inclinado de saurópode (ombros altos e largos → garupa sólida, pele contínua em 3 tons sem ruído visual)
    p.capsule(30.8, 54.5 + bob, 11.8, 50.8, 64.0 + bob, 9.0, 'body');
    p.ellipse(41.2, 62.2 + bob, 15.2, 8.9, 'body', { belly: true });
    if (sc >= 1) {
      p.ellipse(40.8, 54.4 + bob, 9.2, 2.2, 'mark');
    }

    // Pescoço altíssimo, liso e gracioso em S suave
    const base = [29.0, 51.6 + bob];
    const swayX = st * 1.4;
    const N = [
      [28.5, 51.2, 7.1],
      [23.6 + swayX * 0.3, 37.8, 5.5],
      [19.8 + swayX * 0.65, 24.4, 4.3],
      [17.6 + swayX, 11.8, 3.3]
    ];
    for (let i = 0; i < N.length - 1; i++) {
      const a = N[i];
      const b = N[i + 1];
      p.capsule(
        base[0] + (a[0] - base[0]) * nk, base[1] + (a[1] - base[1]) * nk, a[2],
        base[0] + (b[0] - base[0]) * nk, base[1] + (b[1] - base[1]) * nk, b[2], 'body'
      );
    }
    // Faixa clara suave na garganta acompanhando a frente do pescoço
    for (let i = 0; i < N.length - 1; i++) {
      const a = N[i];
      const b = N[i + 1];
      const ax = base[0] + (a[0] - base[0]) * nk - a[2] * 0.56;
      const ay = base[1] + (a[1] - base[1]) * nk + 1.0;
      const bx = base[0] + (b[0] - base[0]) * nk - b[2] * 0.56;
      const by = base[1] + (b[1] - base[1]) * nk + 1.0;
      p.capsule(ax, ay, Math.max(1.1, a[2] * 0.28), bx, by, Math.max(0.9, b[2] * 0.26), 'belly');
    }

    // Cabeça limpa com crista nasal arredondada característica
    const hd = N[N.length - 1];
    const hx = base[0] + (hd[0] - base[0]) * nk - 3.0;
    const hy = base[1] + (hd[1] - base[1]) * nk - 1.0;
    p.ellipse(hx, hy, 4.7 * hs, 3.3 * hs, 'body');
    p.ellipse(hx + 0.3, hy - 2.8 * hs, 2.3 * hs, 2.2 * hs, 'acc');
    p.capsule(hx - 2.0, hy + 0.6, 2.2 * hs, hx - 5.9, hy + 1.8, 1.4 * hs, 'body');
    if (!back) {
      p.eye(hx - 0.3, hy - 1.0, big, pal.eye);
      p.rect(hx - 6.1, hy + 2.6, 3.8, 0.65, outCol);
    }

    // Patas próximas em coluna massiva arredondada (ombro largo + perna dianteira alta + traseira firme com cascos integrados)
    p.ellipse(49.2 + legA * 0.25, 69.2, 6.9, 8.4, 'body');
    p.capsule(49.2 + legA * 0.25, 74.2, 5.3, 49.4 + legA, 86.8 - liftA, 4.5, 'limb');
    drawHerbivoreFoot(p, 48.6 + legA, 87.4 - liftA, 5.3, 2.2, 'limb');
    p.ellipse(29.6 + legB * 0.25, 61.0, 7.4, 10.8, 'body');
    p.capsule(29.6 + legB * 0.25, 67.8, 5.7, 29.2 + legB, 86.8 - liftB, 4.9, 'limb');
    drawHerbivoreFoot(p, 28.4 + legB, 87.4 - liftB, 5.6, 2.3, 'limb');
  }

  // PAQUICEFALOSSAURO: Bípede herbívoro equilibrado com domo craniano alto, coroa de nódulos ósseos e cauda longa (sem costelas)
  function drawPachycephalosaurus(c) {
    const { p, pal, back, sc, u, hs, big, st, outCol } = c;
    const nearStep = st * 4.2;
    const farStep = -st * 4.2;
    const nearLift = st > 0 ? 2.2 : 0;
    const farLift = st < 0 ? 2.2 : 0;
    const bob = -Math.abs(st) * 0.7;
    const wag = st * 1.4;

    // Cauda longa de contrapeso horizontal (estendendo-se até x=71)
    p.capsule(41, 39.5 + bob, 4.4, 55, 39.8 + wag * 0.5, 2.7, 'body');
    p.capsule(55, 39.8 + wag * 0.5, 2.7, 70.5, 37.8 + wag, 1.0, 'body');
    // Perna distante
    const fAx = 36.5 + farStep;
    const fAy = 54.6 - farLift;
    p.capsule(38 + farStep * 0.25, 46, 3.6, fAx, fAy, 2.4, 'limb');
    drawHerbivoreFoot(p, fAx - 1.8, fAy + 1.3, 3.6, 1.6, 'limb');
    // Tronco inclinado para frente em postura de cabeçada (pele contínua suave)
    p.capsule(27.5, 38.0 + bob, 6.2, 40.5, 40.0 + bob, 6.8, 'body');
    p.ellipse(34.5, 40.2 + bob, 10.6, 5.8, 'body', { belly: true });
    if (sc >= 1) p.ellipse(34.5, 35.6 + bob, 7.2, 1.6, 'mark');
    // Perna próxima forte com pé firme arredondado
    const nAx = 32.5 + nearStep;
    const nAy = 54.6 - nearLift;
    p.ellipse(36.2 + nearStep * 0.25, 45.5 + bob * 0.4, 5.8, 7.0, 'body');
    p.capsule(35.2 + nearStep * 0.25, 49, 3.6, nAx, nAy, 2.4, 'limb');
    drawHerbivoreFoot(p, nAx - 1.8, nAy + 1.3, 3.8, 1.7, 'limb');
    // Braços curtos
    p.capsule(26.5, 41.0 + bob, 1.6, 22.0, 45.2 + bob, 1.1, 'limb');
    // Pescoço grosso em S projetado à frente
    p.capsule(26.5, 36.5 + bob, 4.4, 20.5, 32.2 + bob, 4.0, 'body');
    // Cabeça + DOMO ÓSSEO ALTO com coroa de nódulos ao redor
    const hx = 16.4;
    const hy = 31.0 + bob;
    p.ellipse(hx, hy, 5.6 * hs, 4.0 * hs, 'body');
    const domeH = (2.6 + 2.2 * u) * hs;
    p.ellipse(hx + 0.2, hy - 3.6 * hs, 5.4 * hs, domeH, 'acc');
    p.ellipse(hx - 0.2, hy - 4.2 * hs, 3.8 * hs, domeH * 0.65, 'bone');
    // Coroa de nódulos/espinhos atrás do domo
    const knobs = sc === 0 ? 3 : 5;
    for (let i = 0; i < knobs; i++) {
      const kx = hx - 2.6 + i * 2.2;
      const ky = hy - 2.4 * hs;
      p.poly([[kx - 0.9, ky + 0.6], [kx + 0.8, ky - 2.2 - sc * 0.9], [kx + 1.6, ky + 1.0]], 'bone');
    }
    // Focinho herbívoro curto
    p.capsule(hx - 2.8, hy + 1.2, 2.6 * hs, 7.6, hy + 2.6, 1.6 * hs, 'body');
    p.capsule(hx - 3.0, hy + 2.8, 1.4 * hs, 8.6, hy + 3.6, 1.0 * hs, 'limb');
    if (!back) {
      p.eye(hx - 1.6, hy - 0.4, big, pal.eye);
      p.rect(8.0, hy + 3.6, 3.6, 0.6, outCol);
    }
  }

  // IGUANODONTE: Herbívoro corpulento equilibrado (pele contínua sem costelas), focinho longo com bico, cauda fluida e esporão natural no polegar
  function drawIguanodon(c) {
    const { p, pal, back, sc, hs, big, st, outCol } = c;
    const nearStep = st * 3.6;
    const farStep = -st * 3.6;
    const nearLift = st > 0 ? 2.0 : 0;
    const farLift = st < 0 ? 2.0 : 0;
    const bob = -Math.abs(st) * 0.55;
    const wag = st * 1.4;

    // Cauda longa e robusta horizontal (x=42.5 → 71.5)
    p.capsule(42.5, 38.2 + bob, 5.0, 56.5, 39.4 + wag * 0.5, 3.1, 'body');
    p.capsule(56.5, 39.4 + wag * 0.5, 3.1, 71.5, 38.4 + wag, 1.05, 'body');
    // Perna traseira distante
    const fAx = 38 + farStep;
    const fAy = 54.6 - farLift;
    p.capsule(39.5 + farStep * 0.25, 46, 4.2, fAx, fAy, 2.8, 'limb');
    drawHerbivoreFoot(p, fAx - 1.8, fAy + 1.4, 3.9, 1.7, 'limb');
    // Tronco corpulento alongado (pele contínua suave)
    p.capsule(26.0, 38.0 + bob, 7.2, 41.5, 38.8 + bob, 8.2, 'body');
    p.ellipse(34.5, 39.8 + bob, 12.6, 6.8, 'body', { belly: true });
    if (sc >= 1) p.ellipse(34.8, 34.0 + bob, 8.6, 1.8, 'mark');
    // Perna traseira próxima forte com pata arredondada e cascos integrados
    const nAx = 34 + nearStep;
    const nAy = 54.6 - nearLift;
    p.ellipse(37.5 + nearStep * 0.25, 45.5 + bob * 0.4, 6.8, 8.0, 'body');
    p.capsule(36.5 + nearStep * 0.25, 49.5, 4.2, nAx, nAy, 2.8, 'limb');
    drawHerbivoreFoot(p, nAx - 1.8, nAy + 1.4, 4.3, 1.8, 'limb');
    // Braço forte semi-quadrúpede + esporão cônico proporcional no polegar
    const armOff = -st * 1.8;
    p.capsule(25.5, 40.5 + bob, 2.6, 20.5 + armOff, 47.6 + bob, 2.0, 'limb');
    p.ellipse(19.6 + armOff, 48.2 + bob, 2.4, 1.8, 'limb');
    p.capsule(19.2 + armOff, 47.4 + bob, 0.9, 16.4 + armOff - sc * 0.35, 45.6 + bob, 0.42, 'bone');
    // Pescoço forte e cabeça alongada de bico herbívoro
    p.capsule(25.5, 35.0 + bob, 4.8, 19.5, 28.5 + bob, 4.0, 'body');
    const hx = 15.6;
    const hy = 27.6 + bob;
    p.ellipse(hx, hy, 5.4 * hs, 3.8 * hs, 'body');
    p.capsule(hx - 1.8, hy + 0.8, 3.2 * hs, 6.6, hy + 2.6, 2.1 * hs, 'body');
    p.capsule(hx - 2.0, hy + 2.8, 1.8 * hs, 7.6, hy + 4.0, 1.3 * hs, 'acc');
    if (!back) {
      p.eye(hx - 1.0, hy - 0.8, big, pal.eye);
      p.rect(7.2, hy + 3.8, 4.8, 0.7, outCol);
    }
  }

  /* ========================================================================
     2. GRANDES PREDADORES, TERÓPODES E SEMIAQUÁTICOS (Silhuetas 16-bit dedicadas)
     ======================================================================== */

  // T-REX: Postura horizontal equilibrada pela cauda longa, musculatura contínua sem costelas, garras curvas naturais e crânio massivo
  function drawTRex(c) {
    const { p, pal, back, sc, hs, big, alfa, st, outCol } = c;
    const nearStep = st * 4.0;
    const farStep = -st * 4.0;
    const nearLift = st > 0 ? 2.2 : 0;
    const farLift = st < 0 ? 2.2 : 0;
    const hBob = -Math.abs(st) * 0.7;
    const tailWag = st * 1.6;

    // Cauda longa e musculosa equilibrando o corpo com ponta suavemente erguida (sem corte no canvas 78×64)
    p.capsule(42.5, 36.2 + hBob * 0.4, 6.2, 57.0, 36.6 + tailWag * 0.4, 3.8, 'body');
    p.capsule(57.0, 36.6 + tailWag * 0.4, 3.8, 72.2, 33.4 + tailWag, 1.2, 'body');
    // Perna distante robusta
    const fAx = 38.5 + farStep;
    const fAy = 54.4 - farLift;
    p.capsule(40.5 + farStep * 0.25, 46.5, 4.6, fAx, fAy, 3.1, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, 1.05, true);
    // Tronco horizontal musculoso (pele contínua em 3 tons, zero traços de costela)
    p.capsule(26.5, 35.5 + hBob * 0.4, 7.6, 42.5, 36.5 + hBob * 0.4, 8.6, 'body');
    p.ellipse(35.0, 38.4 + hBob * 0.4, 12.2, 6.4, 'body', { belly: true });
    if (sc >= 1) {
      // Padrão dorsal longitudinal sutil de camuflagem (horizontal, nunca costelas verticais)
      p.ellipse(34.5, 30.8 + hBob * 0.4, 8.6, 2.0, 'mark');
      p.ellipse(48.0, 34.4 + hBob * 0.4, 5.2, 1.4, 'mark');
    }
    // Perna próxima musculosa com garras curvas naturais no solo
    const nAx = 34.2 + nearStep;
    const nAy = 54.4 - nearLift;
    p.ellipse(38.0 + nearStep * 0.25, 45.2 + hBob * 0.35, 7.4, 8.6, 'body');
    p.capsule(37.0 + nearStep * 0.25, 49.0, 4.6, nAx, nAy, 3.1, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, 1.12, false);
    // Braços diminutos característicos do T-Rex com 2 pequenas garras curvas naturais
    p.capsule(26.2, 40.0 + hBob * 0.4, 1.5, 23.0, 43.2 + hBob * 0.4, 1.0, 'limb');
    p.capsule(23.0, 43.2 + hBob * 0.4, 0.55, 21.8, 44.3 + hBob * 0.4, 0.3, 'claw');
    p.capsule(22.6, 42.7 + hBob * 0.4, 0.5, 21.3, 43.5 + hBob * 0.4, 0.3, 'claw');
    // Pescoço grosso em S curto
    p.capsule(27.0, 32.5 + hBob, 6.4, 21.2, 27.2 + hBob, 5.8, 'body');
    // Crânio massivo quadrado + focinho alto + mandíbula proporcional
    const hx = 16.5;
    const hy = 25.4 + hBob;
    p.ellipse(hx, hy, 7.8 * hs, 6.2 * hs, 'body');
    p.capsule(hx - 2.0, hy + 0.2, 5.4 * hs, 6.2, hy + 1.6, 4.2 * hs, 'body');
    p.capsule(hx - 1.2, hy + 4.4, 2.8 * hs, 7.0, hy + 5.2, 2.0 * hs, 'limb');
    // Crista supraorbital robusta (mais pronunciada no Adulto e Alfa)
    p.capsule(hx + 1.4, hy - 4.8 * hs, 1.7 + sc * 0.2, hx - 4.2, hy - 3.8 * hs, 1.4, 'acc');
    if (alfa) {
      p.poly([[hx - 1.6, hy - 5.2 * hs], [hx + 0.4, hy - 8.2 * hs], [hx + 2.4, hy - 5.0 * hs]], 'acc');
    }
    if (!back) {
      p.eye(hx - 1.4, hy - 1.8, big, pal.eye);
      p.rect(6.6, hy + 3.8, 8.6, 0.8, outCol);
      for (let i = 0; i < 4; i++) {
        p.rect(7.2 + i * 2.0, hy + 4.0, 0.9, i % 2 ? 1.1 : 1.5, 'bone');
      }
    }
  }

  // GIGANOTOSSAURO (GIGA): Predador colossal com crânio alongado, fileira de espinhos dorsais, musculatura contínua sem costelas e garras curvas naturais
  function drawGiganotosaurus(c) {
    const { p, pal, back, sc, hs, big, alfa, st, outCol } = c;
    const nearStep = st * 4.0;
    const farStep = -st * 4.0;
    const nearLift = st > 0 ? 2.2 : 0;
    const farLift = st < 0 ? 2.2 : 0;
    const hBob = -Math.abs(st) * 0.7;
    const tailWag = st * 1.6;

    // Cauda longa, pesada e equilibrada (x=43 → 73)
    p.capsule(43, 35.8 + hBob * 0.4, 6.2, 58.0, 36.4 + tailWag * 0.4, 3.8, 'body');
    p.capsule(58.0, 36.4 + tailWag * 0.4, 3.8, 73.2, 39.2 + tailWag, 1.15, 'body');
    // Fileira contínua de espinhos dorsais serrilhados (assinatura do Giga!)
    const spineCount = 6 + Math.min(2, sc);
    for (let i = 0; i < spineCount; i++) {
      const sx = 24.5 + i * 4.2;
      const sy = 28.4 + hBob * 0.4 + (i > 4 ? (i - 4) * 1.4 : 0);
      const spH = 2.6 + sc * 1.05 + (i >= 1 && i <= 3 ? 1.4 : 0);
      p.poly([[sx - 1.8, sy + 2.2], [sx + 0.4, sy - spH], [sx + 2.2, sy + 2.4]], 'acc');
    }
    // Perna distante
    const fAx = 38.5 + farStep;
    const fAy = 54.4 - farLift;
    p.capsule(40.5 + farStep * 0.25, 46.5, 4.8, fAx, fAy, 3.2, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, 1.08, true);
    // Tronco colossal horizontal (pele contínua suave, sem traços verticais de costela)
    p.capsule(26.0, 35.2 + hBob * 0.4, 7.8, 43.0, 36.0 + hBob * 0.4, 8.8, 'body');
    p.ellipse(35.0, 38.2 + hBob * 0.4, 12.6, 6.5, 'body', { belly: true });
    p.ellipse(34.5, 31.2 + hBob * 0.4, 9.0, 2.0, 'mark');
    p.ellipse(49.0, 34.4 + hBob * 0.4, 5.5, 1.5, 'mark');
    // Perna próxima musculosa com garras curvas naturais
    const nAx = 34.0 + nearStep;
    const nAy = 54.4 - nearLift;
    p.ellipse(38.0 + nearStep * 0.25, 45.2 + hBob * 0.35, 7.6, 8.8, 'body');
    p.capsule(37.0 + nearStep * 0.25, 49.0, 4.8, nAx, nAy, 3.2, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, 1.15, false);
    // Braços dianteiros com 3 garras curvas naturais
    p.capsule(26.0, 39.8 + hBob * 0.4, 1.9, 21.8, 44.0 + hBob * 0.4, 1.3, 'limb');
    p.capsule(21.8, 44.0 + hBob * 0.4, 0.6, 20.2, 45.4 + hBob * 0.4, 0.32, 'claw');
    p.capsule(21.3, 43.5 + hBob * 0.4, 0.55, 19.6, 44.4 + hBob * 0.4, 0.3, 'claw');
    // Pescoço grosso + crânio longo e angular com crista nasal
    p.capsule(26.8, 32.0 + hBob, 6.5, 20.6, 26.8 + hBob, 5.8, 'body');
    const hx = 16.0;
    const hy = 25.0 + hBob;
    p.ellipse(hx, hy, 7.6 * hs, 5.8 * hs, 'body');
    p.capsule(hx - 2.0, hy + 0.4, 5.0 * hs, 4.6, hy + 1.8, 3.6 * hs, 'body');
    p.capsule(hx - 1.4, hy + 4.4, 2.7 * hs, 5.4, hy + 5.2, 1.9 * hs, 'limb');
    // Crista nasal serrilhada + chifres supraorbitais no Alfa
    p.capsule(hx - 0.5, hy - 4.4 * hs, 1.6, 7.2, hy - 2.4 * hs, 1.1, 'acc');
    if (alfa) {
      p.poly([[hx - 1.8, hy - 4.8 * hs], [hx + 0.6, hy - 8.8 * hs], [hx + 2.8, hy - 4.6 * hs]], 'acc');
    }
    if (!back) {
      p.eye(hx - 1.4, hy - 1.6, big, pal.eye);
      p.rect(5.2, hy + 3.8, 9.8, 0.8, outCol);
      for (let i = 0; i < 5; i++) {
        p.rect(5.8 + i * 1.9, hy + 4.0, 0.9, i % 2 ? 1.1 : 1.5, 'bone');
      }
    }
  }

  // CARNOTAURO: Corpo atlético inclinado horizontalmente (pele contínua sem costelas), cauda longa afilada, 2 chifres curtos acima dos olhos e garras curvas naturais
  function drawCarnotaurus(c) {
    const { p, pal, back, sc, u, hs, big, alfa, st, outCol } = c;
    const nearStep = st * 4.6;
    const farStep = -st * 4.6;
    const nearLift = st > 0 ? 2.4 : 0;
    const farLift = st < 0 ? 2.4 : 0;
    const hBob = -Math.abs(st) * 0.65;
    const wag = st * 1.4;

    // Cauda longa, atlética e afilada estendida para trás (x=40.5 → 72.6, lisa sem faixas verticais)
    p.capsule(40.5, 35.8 + hBob * 0.4, 4.9, 54.0, 34.4 + wag * 0.4, 3.0, 'body');
    p.capsule(54.0, 34.4 + wag * 0.4, 3.0, 64.5, 33.4 + wag * 0.75, 1.7, 'body');
    p.capsule(64.5, 33.4 + wag * 0.75, 1.7, 72.6, 34.2 + wag, 0.75, 'body');

    // Perna distante musculosa
    const fAx = 36.5 + farStep;
    const fAy = 54.4 - farLift;
    p.capsule(38.2 + farStep * 0.25, 45.2, 3.8, fAx, fAy, 2.4, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, 0.92, true);

    // Tronco esguio e atlético inclinado para frente (musculatura contínua em 3 tons, faixa dorsal horizontal suave)
    p.capsule(24.8, 35.2 + hBob * 0.4, 5.2, 40.5, 36.2 + hBob * 0.4, 6.0, 'body');
    p.ellipse(33.2, 38.0 + hBob * 0.4, 10.6, 4.4, 'body', { belly: true });
    p.capsule(26.5, 31.4 + hBob * 0.4, 1.4, 40.5, 32.0 + hBob * 0.4, 1.2, 'mark');

    // Perna próxima forte com garras curvas naturais no chão
    const nAx = 31.8 + nearStep;
    const nAy = 54.4 - nearLift;
    p.ellipse(35.8 + nearStep * 0.25, 44.6 + hBob * 0.35, 6.4, 7.8, 'body');
    p.capsule(34.8 + nearStep * 0.25, 48.6, 3.8, nAx, nAy, 2.5, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, 0.98, false);

    // Braços diminutos característicos do Carnotauro
    p.capsule(24.2, 39.6 + hBob * 0.4, 1.1, 22.8, 41.8 + hBob * 0.4, 0.75, 'limb');

    // Pescoço musculoso projetado para frente
    p.capsule(24.5, 32.0 + hBob, 5.0, 18.6, 26.8 + hBob, 4.5, 'body');

    // Crânio compacto de touro + focinho curto e forte
    const hx = 14.6;
    const hy = 25.8 + hBob;
    p.ellipse(hx, hy, 5.4 * hs, 4.8 * hs, 'body');
    p.capsule(hx - 1.6, hy + 0.2, 3.9 * hs, hx - 5.8, hy + 1.0, 3.1 * hs, 'body');
    p.capsule(hx - 1.6, hy + 3.6, 2.1 * hs, hx - 5.0, hy + 4.4, 1.5 * hs, 'limb');

    // DOIS CHIFRES CURTOS, ROBUSTOS E COMPACTOS ACIMA DOS OLHOS (como na referência do Carnotauro!)
    const hLen = 2.2 + 2.4 * u;
    p.poly([
      [hx + 0.4, hy - 3.5 * hs],
      [hx + 1.8 + sc * 0.3, hy - 3.6 * hs - hLen * 0.88],
      [hx + 2.6, hy - 2.9 * hs]
    ], 'bone');
    p.poly([
      [hx - 2.2, hy - 3.5 * hs],
      [hx - 3.4 - sc * 0.35, hy - 3.5 * hs - hLen],
      [hx + 0.0, hy - 3.3 * hs]
    ], 'bone');
    if (alfa) p.capsule(hx - 1.2, hy - 3.5 * hs, 0.9, hx - 3.0 - sc * 0.3, hy - 3.4 * hs - hLen * 0.88, 0.4, 'acc');

    if (!back) {
      p.eye(hx - 1.6, hy - 1.2, big, pal.eye);
      p.rect(hx - 6.8, hy + 2.8, 5.8, 0.7, outCol);
      for (let i = 0; i < 4; i++) p.rect(hx - 6.2 + i * 1.4, hy + 3.0, 0.75, i % 2 ? 0.95 : 1.25, 'bone');
    }
  }

  // ALOSSAURO: Predador jurássico ágil cinza-ardósia com ventre quente, duas cristas oculares triangulares e pele contínua (sem costelas)
  function drawAllosaurus(c) {
    const { p, pal, back, sc, u, hs, big, alfa, st, outCol } = c;
    const nearStep = st * 4.3;
    const farStep = -st * 4.3;
    const nearLift = st > 0 ? 2.3 : 0;
    const farLift = st < 0 ? 2.3 : 0;
    const hBob = -Math.abs(st) * 0.7;
    const wag = st * 1.6;

    // Cauda longa e equilibrada afinando naturalmente (x=42.5 → 72.5)
    p.capsule(42.5, 36.8 + hBob * 0.4, 5.0, 57.5, 36.8 + wag * 0.5, 3.1, 'body');
    p.capsule(57.5, 36.8 + wag * 0.5, 3.1, 72.5, 39.2 + wag, 1.0, 'body');
    // Perna distante
    const fAx = 38.0 + farStep;
    const fAy = 54.6 - farLift;
    p.capsule(39.8 + farStep * 0.25, 45.8, 4.0, fAx, fAy, 2.6, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, 0.95, true);
    // Tronco ágil horizontal com pele contínua em 3 tons e faixa dorsal suave
    p.capsule(26.5, 36.2 + hBob * 0.4, 6.8, 42.0, 36.8 + hBob * 0.4, 7.6, 'body');
    p.ellipse(34.8, 38.6 + hBob * 0.4, 11.4, 5.8, 'body', { belly: true });
    if (sc >= 1) {
      p.ellipse(34.5, 32.0 + hBob * 0.4, 8.2, 1.8, 'mark');
    }
    // Perna próxima forte com garras curvas naturais
    const nAx = 33.4 + nearStep;
    const nAy = 54.6 - nearLift;
    p.ellipse(37.2 + nearStep * 0.25, 45.2 + hBob * 0.35, 6.8, 8.0, 'body');
    p.capsule(36.2 + nearStep * 0.25, 49.0, 4.0, nAx, nAy, 2.6, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, 1.02, false);
    // Braços fortes com garras curvas naturais
    p.capsule(26.0, 39.8 + hBob * 0.4, 1.9, 21.2, 44.2 + hBob * 0.4, 1.3, 'limb');
    p.capsule(21.2, 44.2 + hBob * 0.4, 0.6, 19.6, 45.6 + hBob * 0.4, 0.32, 'claw');
    p.capsule(20.6, 43.7 + hBob * 0.4, 0.55, 19.0, 44.8 + hBob * 0.4, 0.3, 'claw');
    // Pescoço ágil + garganta quente + crânio estilizado
    p.capsule(26.8, 32.8 + hBob, 5.2, 21.0, 27.6 + hBob, 4.6, 'body');
    p.capsule(23.5, 34.6 + hBob, 1.8, 18.8, 30.2 + hBob, 1.5, 'belly');
    const hx = 16.5;
    const hy = 26.2 + hBob;
    p.ellipse(hx, hy, 6.4 * hs, 4.6 * hs, 'body');
    p.capsule(hx - 1.8, hy + 0.6, 4.2 * hs, 6.8, hy + 2.0, 2.8 * hs, 'body');
    p.capsule(hx - 1.6, hy + 3.6, 2.2 * hs, 7.6, hy + 4.4, 1.5 * hs, 'belly');
    // Cristas oculares triangulares laranja características
    const crH = 2.4 + 4.4 * u;
    p.poly([[hx - 3.0, hy - 3.2 * hs], [hx - 0.6, hy - 3.6 * hs - crH], [hx + 1.4, hy - 3.0 * hs]], 'acc');
    if (sc >= 2) {
      p.poly([[hx + 0.8, hy - 3.4 * hs], [hx + 3.2, hy - 3.4 * hs - crH * 0.8], [hx + 4.2, hy - 2.6 * hs]], 'limb');
    }
    if (!back) {
      p.eye(hx - 1.2, hy - 1.2, big, pal.eye);
      p.rect(7.2, hy + 3.4, 7.8, 0.7, outCol);
      for (let i = 0; i < 4; i++) p.rect(7.8 + i * 1.8, hy + 3.6, 0.8, 1.2, 'bone');
    }
  }

  // VELOCIRAPTOR & COMPSOGNATO: Postura baixa e horizontal (pele contínua sem costelas), cauda reta longa, garra em foice proporcional e plumas limpas
  function drawRaptor(c, isCompy) {
    const { p, pal, back, sc, u, hs, big, alfa, st, outCol } = c;
    const nearStep = st * 4.6;
    const farStep = -st * 4.6;
    const nearLift = st > 0 ? 2.5 : 0;
    const farLift = st < 0 ? 2.5 : 0;
    const hBob = -Math.abs(st) * 0.7;
    const wag = st * 1.1;

    // Cauda muito longa e reta esticada para equilíbrio em alta velocidade (x=37.5 → 72.5)
    const tailY = isCompy ? 40.5 : 38.6;
    p.capsule(37.5, tailY + hBob * 0.4, isCompy ? 2.8 : 3.5, 55.0, tailY - 1.2 + wag * 0.4, isCompy ? 1.8 : 2.3, 'body');
    p.capsule(55.0, tailY - 1.2 + wag * 0.4, isCompy ? 1.8 : 2.3, 72.4, tailY - 2.0 + wag, 0.85, 'body');
    if (!isCompy && sc >= 1) {
      // Leque de penas caudal limpo no Velociraptor (igual à referência)
      const pf = 0.65 + 0.35 * u;
      p.poly([
        [60.0, tailY - 1.4 + wag * 0.6],
        [72.6, tailY - 4.4 * pf + wag],
        [70.2, tailY + 2.4 * pf + wag]
      ], 'acc');
    }
    // Perna distante ágil
    const fAx = 34 + farStep;
    const fAy = 54.6 - farLift;
    p.capsule(36.2 + farStep * 0.25, 45.2, isCompy ? 2.3 : 2.9, fAx, fAy, isCompy ? 1.6 : 1.9, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, isCompy ? 0.68 : 0.80, true);
    // Tronco baixo, esguio e horizontal (pele contínua em 3 tons + faixa dorsal horizontal suave)
    const by = (isCompy ? 40.5 : 38.6) + hBob * 0.4;
    p.capsule(24.5, by + 0.2, isCompy ? 3.8 : 4.6, 37.5, by, isCompy ? 4.4 : 5.2, 'body');
    p.ellipse(31.2, by + 1.2, isCompy ? 8.8 : 10.4, isCompy ? 3.6 : 4.2, 'body', { belly: true });
    p.ellipse(31.5, by - 2.2, isCompy ? 5.6 : 7.0, 1.3, 'mark');
    if (sc >= 1) {
      // Marcações dorsais curtas e suaves no alto do dorso/cauda (nunca listras verticais de costela)
      p.ellipse(27.8, by - 1.9, isCompy ? 1.5 : 2.0, 0.9, 'spot');
      p.ellipse(34.2, by - 2.1, isCompy ? 1.5 : 2.0, 0.9, 'spot');
      p.ellipse(45.5, tailY - 1.0 + wag * 0.25, isCompy ? 1.8 : 2.4, 0.85, 'spot');
    }
    // Perna próxima ágil com pé firme no solo e garra curva em foice proporcional
    const nAx = 30.6 + nearStep;
    const nAy = 54.6 - nearLift;
    p.ellipse(34.0 + nearStep * 0.25, 44.8 + hBob * 0.35, isCompy ? 4.4 : 5.5, isCompy ? 5.2 : 6.4, 'body');
    p.capsule(33.0 + nearStep * 0.25, 48.2, isCompy ? 2.3 : 2.9, nAx, nAy, isCompy ? 1.6 : 1.9, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, isCompy ? 0.72 : 0.85, false);
    if (!isCompy) {
      // Garra em foice curva, orgânica e proporcional (integrada ao dedo interno, sem exagerar!)
      const clawH = 2.1 + 1.15 * u;
      p.capsule(nAx - 2.2, nAy + 0.1, 0.82, nAx - 4.5, nAy - clawH * 0.72, 0.45, 'claw');
      p.capsule(nAx - 4.5, nAy - clawH * 0.72, 0.45, nAx - 5.4, nAy - clawH * 0.15, 0.28, 'claw');
    }
    // Braços raptores com garras curvas naturais proporcionais
    p.capsule(23.0, by + 1.8, 1.5, 18.4, by + 5.0, 1.0, 'limb');
    if (!isCompy && sc >= 1) p.poly([[22.5, by + 2.2], [18.4, by + 4.8], [20.5, by + 6.4]], 'acc');
    p.capsule(18.4, by + 5.0, 0.58, 16.9, by + 6.2, 0.28, 'claw');
    p.capsule(17.9, by + 4.5, 0.50, 16.5, by + 5.4, 0.26, 'claw');
    // Pescoço baixo projetado para frente
    const ny = (isCompy ? 36.2 : 34.0) + hBob;
    p.capsule(23.0, by - 0.8, isCompy ? 2.9 : 3.5, 17.2, ny, isCompy ? 2.4 : 2.9, 'body');
    // Cabeça esguia + focinho fino
    const hx = 14.2;
    const hy = ny - 1.0;
    p.ellipse(hx, hy, (isCompy ? 4.2 : 5.0) * hs, (isCompy ? 2.8 : 3.3) * hs, 'body');
    p.capsule(hx - 1.6, hy + 0.5, (isCompy ? 2.1 : 2.7) * hs, 4.8, hy + 1.8, (isCompy ? 1.1 : 1.5) * hs, 'body');
    p.capsule(hx - 1.8, hy + 2.2, (isCompy ? 1.2 : 1.5) * hs, 6.0, hy + 3.0, 0.8 * hs, 'limb');
    if (!isCompy) {
      const pLen = 2.6 + 3.4 * u;
      p.capsule(hx + 2.2, hy - 1.8 * hs, 0.95, hx + 2.2 + pLen, hy - 3.4 - sc * 0.9, 0.38, 'acc');
    }
    if (!back) {
      p.eye(hx - 0.8, hy - 1.1, big, pal.eye);
      p.rect(5.4, hy + 2.2, 6.4, 0.6, outCol);
      for (let i = 0; i < 3; i++) p.dot(6.0 + i * 1.8, hy + 2.4, 'bone');
    }
  }

  // DILOFOSSAURO: Corpo verde-musgo esguio e ágil (pele contínua sem costelas), cauda elegante longa e DUAS CRISTAS ARREDONDADAS TERRACOTA no topo da cabeça
  function drawDilophosaurus(c) {
    const { p, pal, back, sc, u, hs, big, st, outCol } = c;
    const nearStep = st * 4.4;
    const farStep = -st * 4.4;
    const nearLift = st > 0 ? 2.3 : 0;
    const farLift = st < 0 ? 2.3 : 0;
    const hBob = -Math.abs(st) * 0.7;
    const wag = st * 1.4;

    // Cauda fina, longa e fluida (x=40.5 → 72.0)
    p.capsule(40.5, 38.6 + hBob * 0.4, 3.5, 56.0, 36.2 + wag * 0.5, 2.2, 'body');
    p.capsule(56.0, 36.2 + wag * 0.5, 2.2, 72.0, 32.8 + wag, 0.85, 'body');
    // Perna distante
    const fAx = 36 + farStep;
    const fAy = 54.6 - farLift;
    p.capsule(37.5 + farStep * 0.25, 45.2, 3.0, fAx, fAy, 1.9, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, 0.80, true);
    // Corpo esguio horizontal (pele contínua em 3 tons, mancha dorsal suave)
    p.capsule(26.5, 38.4 + hBob * 0.4, 4.8, 39.5, 38.6 + hBob * 0.4, 5.4, 'body');
    p.ellipse(33.5, 39.4 + hBob * 0.4, 9.2, 4.6, 'body', { belly: true });
    p.ellipse(33.5, 35.4 + hBob * 0.4, 6.4, 1.4, 'mark');
    // Perna próxima esguia com garras curvas naturais
    const nAx = 32 + nearStep;
    const nAy = 54.6 - nearLift;
    p.ellipse(35.2 + nearStep * 0.25, 45.0 + hBob * 0.35, 5.2, 6.4, 'body');
    p.capsule(34.2 + nearStep * 0.25, 48.5, 3.0, nAx, nAy, 1.9, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, 0.84, false);
    // Braços finos com pequenas garras curvas
    p.capsule(25.5, 39.8 + hBob * 0.4, 1.4, 21.0, 43.8 + hBob * 0.4, 0.95, 'limb');
    p.capsule(21.0, 43.8 + hBob * 0.4, 0.5, 19.8, 44.8 + hBob * 0.4, 0.28, 'claw');
    // Pescoço fino e limpo em S
    p.capsule(26.5, 35.4 + hBob, 3.5, 22.0, 29.0 + hBob, 2.9, 'body');
    p.capsule(22.0, 29.0 + hBob, 2.9, 17.8, 25.0 + hBob, 2.7, 'body');
    // Cabeça esguia + focinho fino
    const hx = 16.2;
    const hy = 25.0 + hBob;
    p.ellipse(hx, hy, 4.6 * hs, 3.3 * hs, 'body');
    p.capsule(hx - 1.5, hy + 0.6, 2.6 * hs, 6.8, hy + 2.2, 1.6 * hs, 'body');
    p.capsule(hx - 1.6, hy + 2.6, 1.4 * hs, 7.6, hy + 3.4, 0.9 * hs, 'limb');
    // Duas cristas arredondadas paralelas terracota bem nítidas no topo da cabeça
    const crH = 3.8 + 4.2 * u;
    p.ellipse(15.2, hy - crH * 0.55 - 1.0, 4.2, crH * 0.56, 'limb');
    p.ellipse(13.2, hy - crH * 0.52 - 0.8, 4.3, crH * 0.58, 'acc');
    if (!back) {
      p.eye(hx - 0.6, hy - 0.8, big, pal.eye);
      p.rect(7.2, hy + 2.8, 6.8, 0.6, outCol);
      for (let i = 0; i < 3; i++) p.dot(7.8 + i * 2.0, hy + 3.0, 'bone');
    }
  }

  // ESPINOSSAURO: Semiaquático longo, focinho crocodiliano, cauda fluida e VELA DORSAL SEMICIRCULAR terracota com raios ósseos
  function drawSpinosaurus(c) {
    const { p, pal, back, sc, u, hs, big, alfa, st, outCol } = c;
    const nearStep = st * 3.8;
    const farStep = -st * 3.8;
    const nearLift = st > 0 ? 2.1 : 0;
    const farLift = st < 0 ? 2.1 : 0;
    const hBob = -Math.abs(st) * 0.6;
    const wag = st * 1.6;

    // Vela dorsal semicircular crescendo de Filhote → Jovem → Alfa!
    const sailBaseY = 36.8 + hBob * 0.4;
    const sailH = 9.0 + 14.5 * u;
    const sailXs = [];
    for (let i = 0; i < 9; i++) sailXs.push(25.5 + (i * 22.0) / 8);
    const topPts = sailXs.map((x, i) => {
      const t = i / 8;
      const arch = Math.sin(Math.PI * (0.08 + t * 0.84));
      return [x, sailBaseY - 3 - sailH * arch];
    });
    p.poly([...topPts, [47.5, sailBaseY + 2], [25.5, sailBaseY + 2]], 'acc');
    const baseBandPts = sailXs.map((x, i) => {
      const t = i / 8;
      const arch = Math.sin(Math.PI * (0.08 + t * 0.84));
      return [x, sailBaseY - 2.2 - sailH * 0.34 * arch];
    });
    p.poly([...baseBandPts, [47.0, sailBaseY + 1], [26.0, sailBaseY + 1]], 'body');
    sailXs.forEach((x, i) => p.capsule(x, sailBaseY + 1, 0.72, x, topPts[i][1] + 0.6, 0.36, 'limb'));

    // Cauda longa e hidrodinâmica afinada (x=43.5 → 72.8)
    p.capsule(43.5, 38.6 + hBob * 0.4, 4.8, 58.0, 38.4 + wag * 0.5, 2.9, 'body');
    p.capsule(58.0, 38.4 + wag * 0.5, 2.9, 72.8, 39.8 + wag, 1.0, 'body');
    // Perna distante
    const fAx = 38 + farStep;
    const fAy = 54.6 - farLift;
    p.capsule(39.8 + farStep * 0.25, 46, 3.8, fAx, fAy, 2.6, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, 0.94, true);
    // Tronco longo e esguio semiaquático (pele contínua suave com manchas dorsais quentes sutis)
    p.capsule(26.5, 38.6 + hBob * 0.4, 6.2, 43.0, 38.8 + hBob * 0.4, 6.8, 'body');
    p.ellipse(35.8, 40.0 + hBob * 0.4, 12.0, 5.4, 'body', { belly: true });
    if (sc >= 1) {
      p.ellipse(31.8, 36.8 + hBob * 0.4, 2.2, 1.1, 'spot');
      p.ellipse(39.4, 37.0 + hBob * 0.4, 2.4, 1.1, 'spot');
      p.ellipse(50.2, 38.2 + wag * 0.25, 2.1, 0.95, 'spot');
    }
    // Perna próxima com garras curvas naturais
    const nAx = 34 + nearStep;
    const nAy = 54.6 - nearLift;
    p.ellipse(37.6 + nearStep * 0.25, 45.6 + hBob * 0.35, 6.2, 7.2, 'body');
    p.capsule(36.6 + nearStep * 0.25, 49.0, 3.8, nAx, nAy, 2.6, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, 1.0, false);
    // Braços fortes pescadores com garras curvas proporcionais
    p.capsule(26.5, 40.8 + hBob * 0.4, 2.1, 21.6, 46.0 + hBob * 0.4, 1.4, 'limb');
    p.capsule(21.6, 46.0 + hBob * 0.4, 0.65, 19.6, 47.6 + hBob * 0.4, 0.34, 'claw');
    p.capsule(20.9, 45.5 + hBob * 0.4, 0.58, 18.8, 46.7 + hBob * 0.4, 0.32, 'claw');
    // Pescoço alongado + cabeça estreita + focinho fino de crocodilo
    p.capsule(26.5, 35.8 + hBob, 4.4, 20.6, 30.0 + hBob, 3.6, 'body');
    const hx = 17.6;
    const hy = 29.0 + hBob;
    p.ellipse(hx, hy, 4.6 * hs, 3.3 * hs, 'body');
    p.poly([[hx - 2.2, hy - 2.2], [hx - 4.8, hy - 4.4 - sc * 0.8], [hx - 5.2, hy - 1.4]], 'acc');
    p.capsule(hx - 1.6, hy + 0.5, 2.6 * hs, 2.8, hy + 2.6, 1.6 * hs, 'body');
    p.capsule(hx - 1.8, hy + 2.6, 1.5 * hs, 3.8, hy + 4.0, 1.0 * hs, 'limb');
    if (!back) {
      p.eye(hx - 0.4, hy - 1.1, big, pal.eye);
      p.rect(3.4, hy + 3.0, 11.4, 0.6, outCol);
      for (let i = 0; i < 5; i++) {
        p.rect(4.0 + i * 2.1, hy + 3.1 - i * 0.12, 0.8, i % 2 ? 1.0 : 1.35, 'bone');
      }
    }
  }

  // BARYONYX: Semiaquático ribeirinho ágil (pele contínua sem costelas), focinho estreito crocodiliano, cauda longa e garra em gancho proporcional
  function drawBaryonyx(c) {
    const { p, pal, back, sc, u, hs, big, st, outCol } = c;
    const nearStep = st * 4.1;
    const farStep = -st * 4.1;
    const nearLift = st > 0 ? 2.2 : 0;
    const farLift = st < 0 ? 2.2 : 0;
    const hBob = -Math.abs(st) * 0.65;
    const wag = st * 1.5;

    // Cauda longa e afinada (x=42.5 → 72.4)
    p.capsule(42.5, 38.2 + hBob * 0.4, 4.4, 57.5, 38.0 + wag * 0.5, 2.8, 'body');
    p.capsule(57.5, 38.0 + wag * 0.5, 2.8, 72.4, 39.2 + wag, 0.95, 'body');
    if (sc >= 1) {
      for (let i = 0; i < 5; i++) {
        const sx = 28 + i * 3.6;
        p.poly([[sx - 1.4, 33.4 + hBob * 0.4], [sx, 31.2 - sc * 0.6 + hBob * 0.4], [sx + 1.4, 33.4 + hBob * 0.4]], 'acc');
      }
    }
    // Perna distante
    const fAx = 37.6 + farStep;
    const fAy = 54.6 - farLift;
    p.capsule(39.4 + farStep * 0.25, 45.8, 3.6, fAx, fAy, 2.4, 'limb');
    drawCarnivoreFoot(p, fAx, fAy, 0.90, true);
    // Tronco esguio e baixo (pele contínua em 3 tons, faixa dorsal horizontal suave)
    p.capsule(26.5, 38.2 + hBob * 0.4, 5.8, 42.0, 38.4 + hBob * 0.4, 6.4, 'body');
    p.ellipse(34.8, 39.6 + hBob * 0.4, 11.0, 5.0, 'body', { belly: true });
    p.ellipse(34.8, 35.2 + hBob * 0.4, 7.6, 1.5, 'mark');
    // Perna próxima com garras curvas naturais
    const nAx = 33.6 + nearStep;
    const nAy = 54.6 - nearLift;
    p.ellipse(37.2 + nearStep * 0.25, 45.4 + hBob * 0.35, 6.0, 7.0, 'body');
    p.capsule(36.2 + nearStep * 0.25, 48.8, 3.6, nAx, nAy, 2.4, 'limb');
    drawCarnivoreFoot(p, nAx, nAy, 0.94, false);
    // Braços fortes + garra curva em gancho proporcional e natural
    p.capsule(26.5, 40.4 + hBob * 0.4, 2.1, 21.2, 45.6 + hBob * 0.4, 1.5, 'limb');
    const hook = 1.9 + 1.1 * u;
    p.capsule(21.2, 45.6 + hBob * 0.4, 0.72, 21.2 - hook, 46.2 + hook * 0.45 + hBob * 0.4, 0.36, 'claw');
    p.capsule(21.2 - hook, 46.2 + hook * 0.45 + hBob * 0.4, 0.38, 21.6 - hook * 0.85, 47.4 + hook * 0.55 + hBob * 0.4, 0.26, 'claw');
    // Pescoço fino + focinho crocodiliano longo
    p.capsule(26.8, 35.4 + hBob, 4.1, 21.0, 30.2 + hBob, 3.4, 'body');
    const hx = 17.6;
    const hy = 29.2 + hBob;
    p.ellipse(hx, hy, 4.5 * hs, 3.2 * hs, 'body');
    p.capsule(hx - 1.6, hy + 0.6, 2.5 * hs, 4.2, hy + 2.4, 1.5 * hs, 'body');
    p.capsule(hx - 1.8, hy + 2.6, 1.4 * hs, 5.2, hy + 3.6, 0.95 * hs, 'limb');
    if (!back) {
      p.eye(hx - 0.5, hy - 1.0, big, pal.eye);
      p.rect(4.8, hy + 2.8, 10.2, 0.6, outCol);
      for (let i = 0; i < 4; i++) p.rect(5.4 + i * 2.2, hy + 2.9, 0.8, 1.1, 'bone');
    }
  }

  /* ========================================================================
     3. AÉREOS E AQUÁTICOS (Voo em 4 quadros e nado hidrodinâmico na água)
     ======================================================================== */

  // PTERANODON & QUETZALCOATLUS: Asas membranosas largas com batimento fluido, bico longo e crista craniana
  function drawFlyer(c, quetz) {
    const { p, pal, back, sc, alfa, u, hs, big, st, outCol } = c;
    const wf = [0.68, 0.84, 1.00, 1.10][sc] * (quetz ? 1.06 : 1);
    const sh = [34, 34];
    const flapY = st * -11.0;
    const W = (pts) => pts.map(([x, y]) => {
      const rx = sh[0] + (x - sh[0]) * wf;
      const distRatio = Math.min(1, Math.abs(x - sh[0]) / 26);
      const ry = sh[1] + (y - sh[1]) * wf + flapY * distRatio;
      return [rx, ry];
    });
    const bodyY = st * 1.4;
    // Asa distante membranosa
    p.poly(W([[38, 33], [45, 19], [56, 7], [63, 10], [58, 17], [59, 25], [52, 28], [46, 33], [41, 37]]), 'limb');
    const fb = W([[38, 33], [57, 9]]);
    p.capsule(fb[0][0], fb[0][1], 1.6, fb[1][0], fb[1][1], 0.8, 'bone');
    // Pernas traseiras recolhidas em voo
    p.capsule(44.5, 41 + bodyY, 1.6, 50.0, 45.2 + bodyY, 0.9, 'limb');
    // Corpo aerodinâmico
    p.ellipse(36.2, 38.5 + bodyY, 7.0, 4.6, 'body', { belly: true });
    // Asa próxima membranosa ampla com membrana interna iluminada
    p.poly(W([[34, 34], [26, 20], [13, 6], [3, 8], [8, 16], [6, 24], [14, 27], [12, 33], [22, 33], [26, 38]]), 'body');
    p.poly(W([[32, 33], [24, 22], [15, 11], [10, 17], [12, 24], [19, 28], [26, 35]]), 'acc');
    const nb = W([[34, 34], [13, 8]]);
    p.capsule(nb[0][0], nb[0][1], 1.9, nb[1][0], nb[1][1], 0.85, 'bone');
    // Pescoço e cabeça
    const neckEnd = quetz ? [21.5, 25 + bodyY] : [24.8, 29.2 + bodyY];
    p.capsule(31, 35.8 + bodyY, 2.7, neckEnd[0], neckEnd[1], 2.2, 'body');
    const hx = neckEnd[0] - 2.2;
    const hy = neckEnd[1] - 1.2;
    p.ellipse(hx, hy, 3.8 * hs, 2.7 * hs, 'body');
    // Crista craniana crescendo por estágio
    if (quetz) {
      p.poly([[hx - 1.4, hy - 1.8], [hx + 3.2, hy - 7.5 - 6.0 * u], [hx + 7.2, hy - 2.8], [hx + 2.4, hy + 0.8]], 'acc');
      p.poly([[hx + 1.0, hy - 2.0], [hx + 7.5 + 4.5 * u, hy - 4.5 - sc], [hx + 5.2, hy + 0.4]], 'bone');
    } else {
      p.poly([[hx, hy - 2.2], [hx + 8.5 + 8.5 * u, hy - 5.8 - sc * 1.4], [hx + 4.2, hy + 1.2]], 'acc');
    }
    // Bico longo e afiado
    p.capsule(hx - 1.6, hy + 0.4, 2.0 * hs, 2.8, hy + 2.8, 0.7, 'acc');
    p.capsule(hx - 1.6, hy + 1.8, 1.1 * hs, 4.8, hy + 3.8, 0.5, 'limb');
    if (!back) {
      p.eye(hx - 0.4, hy - 0.8, big, pal.eye);
      p.rect(3.8, hy + 3.2, 3.6, 0.6, outCol);
    }
  }

  // PLESIOSSAURO (ÁGUA): Corpo hidrodinâmico nadando na água, 4 nadadeiras remando, pescoço longo flexível e cauda limpa
  function drawPlesiosaur(c) {
    const { p, pal, back, sc, alfa, hs, big, st, outCol } = c;
    const nk = [0.54, 0.78, 0.98, 1.06][sc];
    const fin = st * 3.4;
    const bob = Math.sin(st * 1.2) * 1.0;

    // Nadadeiras do lado distante
    p.poly([[45, 45 + bob], [55 + fin * 0.8, 49 - fin * 0.4], [58 + fin, 52 - fin * 0.3], [50, 52 + bob], [42, 48 + bob]], 'limb');
    p.poly([[31, 44 + bob], [22 - fin * 0.8, 49 + fin * 0.4], [18 - fin, 52 + fin * 0.3], [26, 52 + bob], [33, 47 + bob]], 'limb');
    // Cauda hidrodinâmica fluida
    p.capsule(48.5, 43.2 + bob, 3.5, 65.5, 43.6 + st * 1.8, 1.0, 'body');
    // Corpo hidrodinâmico de gota
    p.ellipse(38.0, 43.4 + bob, 13.6, 6.4, 'body', { belly: true });
    // Nadadeiras próximas longas e elegantes
    p.poly([[43, 46 + bob], [52 - fin, 54 + fin * 0.4], [57 - fin, 56 + fin * 0.3], [48 - fin * 0.4, 56], [40, 49 + bob]], 'body');
    p.poly([[29, 46 + bob], [17 + fin, 53 - fin * 0.4], [12 + fin, 56 - fin * 0.3], [21 + fin * 0.4, 56], [32, 49 + bob]], 'body');
    // Pescoço longo e flexível em S suave
    const base = [29.5, 40.2 + bob];
    const N = [
      [29.0, 40.2, 4.0],
      [23.2 + st * 0.7, 32.5, 3.3],
      [19.6 + st * 1.3, 23.8, 2.8],
      [17.8 + st * 1.7, 15.2, 2.4]
    ];
    for (let i = 0; i < N.length - 1; i++) {
      const a = N[i];
      const b = N[i + 1];
      p.capsule(
        base[0] + (a[0] - base[0]) * nk, base[1] + (a[1] - base[1]) * nk, a[2],
        base[0] + (b[0] - base[0]) * nk, base[1] + (b[1] - base[1]) * nk, b[2], 'body'
      );
    }
    const hd = N[N.length - 1];
    const hx = base[0] + (hd[0] - base[0]) * nk - 2.0;
    const hy = base[1] + (hd[1] - base[1]) * nk - 2.0;
    p.ellipse(hx, hy, 4.0 * hs, 2.7 * hs, 'body');
    p.capsule(hx - 1.8, hy + 0.5, 1.9 * hs, hx - 6.8, hy + 1.8, 1.1 * hs, 'body');
    p.capsule(hx - 1.8, hy + 1.9, 1.0 * hs, hx - 6.2, hy + 2.8, 0.75 * hs, 'limb');
    if (sc >= 1) {
      p.ellipse(36.5, 40.5 + bob, 2.0, 1.3, 'acc');
      p.ellipse(41.5, 41.2 + bob, 1.7, 1.1, 'acc');
      if (sc >= 2) p.poly([[hx + 1.0, hy - 2.0], [hx + 5.2, hy - 5.2 - (alfa ? 1.5 : 0)], [hx + 4.4, hy + 0.2]], 'acc');
    }
    if (!back) {
      p.eye(hx + 0.2, hy - 0.9, big, pal.eye);
      p.rect(hx - 6.2, hy + 2.1, 4.6, 0.5, outCol);
    }
  }

  // ICTIOSSAURO (ÁGUA): Corpo fusiforme hidrodinâmico de nadador veloz, 4 nadadeiras, barbatana dorsal e cauda em crescente
  function drawIchthyosaur(c) {
    const { p, pal, back, sc, alfa, u, hs, big, st, outCol } = c;
    const wag = st * 2.6;
    const bob = Math.sin(st * 1.2) * 0.9;

    // Cauda em crescente vertical poderosa (usando a margem extra até x=70)
    p.poly([[58, 39 + bob + wag * 0.4], [69, 27 + bob + wag], [65.5, 39 + bob + wag * 0.5], [69, 50 + bob + wag]], 'limb');
    p.capsule(48, 40.5 + bob, 3.4, 60, 39.2 + bob + wag * 0.4, 1.5, 'body');
    // Barbatana dorsal falcada crescendo por estágio
    p.poly([[33.5, 35.5 + bob], [39.5 + u, 26.0 - 4.8 * u + bob], [44.5, 35.5 + bob]], 'acc');
    // Corpo hidrodinâmico afilado
    p.ellipse(35.5, 40.5 + bob, 15.2, 6.0, 'body', { belly: true });
    // Focinho longo e fino de predador marinho
    p.capsule(22.5, 40.6 + bob, 3.2 * hs, 6.8, 42.4 + bob, 1.1 * hs, 'body');
    p.capsule(22.5, 42.4 + bob, 1.7 * hs, 8.8, 43.8 + bob, 0.8 * hs, 'limb');
    // 4 nadadeiras (peitoral próxima + pélvica traseira)
    p.poly([[30.5, 43.5 + bob], [25.5 - st * 2.4, 52.5 + st * 1.1], [34.5, 47.0 + bob]], 'limb');
    p.poly([[44.0, 44.0 + bob], [42.0 + st * 1.8, 50.5 - st * 0.8], [47.5, 46.2 + bob]], 'limb');
    if (sc >= 1) p.ellipse(32, 38.5 + bob, 2.2, 1.2, 'acc');
    if (!back) {
      p.eye(19.8, 39.0 + bob, big, pal.eye);
      p.rect(8.4, 43.4 + bob, 11.4, 0.6, outCol);
      for (let i = 0; i < 4; i++) p.dot(9.4 + i * 2.4, 43.6 + bob, 'bone');
    }
  }

  // Registro unificado das 20 espécies — zero molde genérico legado!
  const DINO_DRAWERS = {
    triceratops:       (c) => drawTriceratops(c),
    estegossauro:      (c) => drawStegosaurus(c),
    anquilossauro:     (c) => drawAnkylosaurus(c),
    braquiossauro:     (c) => drawBrachiosaurus(c),
    parassaurolofo:    (c) => drawParasaurolophus(c),
    paquicefalossauro: (c) => drawPachycephalosaurus(c),
    iguanodonte:       (c) => drawIguanodon(c),
    trex:              (c) => drawTRex(c),
    giganotossauro:    (c) => drawGiganotosaurus(c),
    carnotauro:        (c) => drawCarnotaurus(c),
    alossauro:         (c) => drawAllosaurus(c),
    velociraptor:      (c) => drawRaptor(c, false),
    compsognato:       (c) => drawRaptor(c, true),
    dilofossauro:      (c) => drawDilophosaurus(c),
    espinossauro:      (c) => drawSpinosaurus(c),
    baryonyx:          (c) => drawBaryonyx(c),
    pteranodon:        (c) => drawFlyer(c, false),
    quetzalcoatlus:    (c) => drawFlyer(c, true),
    plesiossauro:      (c) => drawPlesiosaur(c),
    ictiossauro:       (c) => drawIchthyosaur(c)
  };

  const AQUATIC = new Set(['plesiossauro', 'ictiossauro', 'mosassauro']);
  const FLYING = new Set(['pteranodon', 'quetzalcoatlus']);
  const SEMI_AQUATIC = new Set(['espinossauro', 'baryonyx', 'deinocheirus']);

  const WALK_STRIDES = [0, 1, 0, -1];

  // Dimensões adaptativas do offscreen canvas por morfologia — evita qualquer corte de cauda longa ou pescoço gigante
  const DINO_CANVAS_SPECS = {
    braquiossauro: { lw: 118, lh: 96, cx: 40, gy: 89 },
    estegossauro:  { lw: 100, lh: 68, cx: 36, gy: 60 },
    default:       { lw: 78,  lh: 64, cx: 32, gy: 57 }
  };

  function drawSpriteFit(targetCtx, spr, boxW, boxH, pad = 2) {
    if (!spr || !spr.width || !spr.height) return;
    const availW = Math.max(1, boxW - pad * 2);
    const availH = Math.max(1, boxH - pad * 2);
    const ratio = Math.min(availW / spr.width, availH / spr.height);
    if (spr._png) {
      // PNG: redução nítida (pixel-art) ou ampliação inteira — nunca suavizado
      let img = spr;
      let dw = spr.width;
      let dh = spr.height;
      if (ratio < 1) {
        if (!spr._fitCache) spr._fitCache = new Map();
        const fk = `${Math.round(spr.width * ratio)}x${Math.round(spr.height * ratio)}`;
        if (!spr._fitCache.has(fk)) spr._fitCache.set(fk, crispResample(spr, spr.width * ratio, spr.height * ratio));
        img = spr._fitCache.get(fk);
        dw = img.width;
        dh = img.height;
      } else {
        const k = Math.max(1, Math.floor(ratio));
        dw = spr.width * k;
        dh = spr.height * k;
      }
      targetCtx.imageSmoothingEnabled = false;
      targetCtx.drawImage(img, 0, 0, img.width, img.height, Math.round((boxW - dw) / 2), Math.round((boxH - dh) / 2), dw, dh);
      return;
    }
    const dw = Math.max(1, Math.round(spr.width * ratio));
    const dh = Math.max(1, Math.round(spr.height * ratio));
    const dx = Math.round((boxW - dw) / 2);
    const dy = Math.round((boxH - dh) / 2);
    if (spr._isSmoothDino) {
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.imageSmoothingQuality = 'high';
    } else {
      targetCtx.imageSmoothingEnabled = false;
    }
    targetCtx.drawImage(spr, 0, 0, spr.width, spr.height, dx, dy, dw, dh);
    targetCtx.imageSmoothingEnabled = false;
  }

  function renderDinoCanvas(speciesId, view, variant, size, walkFrame = 0, omitShadow = false) {
    const sp = SPECIES_MAP[speciesId];
    const pal = getEffectivePalette(speciesId, variant);
    const outlineHex = getHarmonicOutline(pal, variant);
    const sc = STAGE_INDEX[sp.stage] ?? 0;
    const spec = DINO_CANVAS_SPECS[sp.speciesKey] || DINO_CANVAS_SPECS.default;
    const k = size / 64;
    const pw = Math.round(spec.lw * k);
    const ph = Math.round(spec.lh * k);
    const flyer = FLYING.has(sp.speciesKey);
    const growth = flyer ? [0.72, 0.86, 0.96, 1.03][sc] : [0.66, 0.82, 0.96, 1.03][sc];
    const g = growth * (SPECIES_SCALE[sp.speciesKey] || 1);
    const p = createPainter(pw, ph, {
      k, g, cx: spec.cx, gy: spec.gy,
      seed: speciesId * 31 + (variant ? 7 : 0),
      grain: false,
      cleanShading: false,
      smoothHD: true,
      outlineHex
    });
    defDinoFams(p, pal, outlineHex, variant);
    const ctxD = {
      p, pal, sc,
      back: view === 'back',
      alfa: sp.stage === 'alfa',
      u: [0.30, 0.62, 0.94, 1.14][sc],
      hs: [1.28, 1.08, 0.98, 1.03][sc],
      big: sc === 0,
      st: WALK_STRIDES[walkFrame & 3],
      outCol: outlineHex
    };
    DINO_DRAWERS[sp.speciesKey](ctxD);
    p.outline(ci(outlineHex));
    let cv = p.toCanvas();
    cv._footX = spec.cx / spec.lw;
    cv._footY = spec.gy / spec.lh;
    cv._scaleW = spec.lw / 64;
    cv._scaleH = spec.lh / 64;
    cv._isSmoothDino = true;
    if (view === 'back') cv = flipCanvasH(cv);
    const aquatic = AQUATIC.has(sp.speciesKey);
    const cc = cv.getContext('2d');
    const anchorPxX = cv._footX * pw;
    const anchorPxY = spec.gy * k;

    // Aura dourada muito sutil atrás do sprite (destination-over) nos estágios Alfa — nunca lava ou esconde o sprite
    if (sp.stage === 'alfa' && !omitShadow) {
      cc.save();
      cc.globalCompositeOperation = 'destination-over';
      const auraCy = anchorPxY - 21 * k;
      const aPeak = variant === 'albino' ? 0.13 : 0.19;
      const aMid = variant === 'albino' ? 0.06 : 0.08;
      const auraGrad = cc.createRadialGradient(anchorPxX, auraCy, 5 * k, anchorPxX, auraCy, 26 * k);
      auraGrad.addColorStop(0, `rgba(246, 212, 118, ${aPeak})`);
      auraGrad.addColorStop(0.65, `rgba(238, 182, 72, ${aMid})`);
      auraGrad.addColorStop(1, 'rgba(238, 182, 72, 0)');
      cc.fillStyle = auraGrad;
      cc.fillRect(0, 0, pw, ph);
      cc.restore();
    }

    if (aquatic) {
      // Marolas concêntricas animadas ao redor do corpo aquático nadando na superfície
      const rBoost = (walkFrame & 1) ? 1.8 : 0;
      cc.save();
      cc.strokeStyle = 'rgba(220, 248, 255, 0.72)';
      cc.lineWidth = Math.max(1, k);
      cc.beginPath();
      cc.ellipse(anchorPxX, (spec.gy - 3.5) * k, (22 + rBoost) * g * k, (3.6 + rBoost * 0.25) * g * k, 0, 0, Math.PI * 2);
      cc.stroke();
      cc.strokeStyle = 'rgba(130, 212, 238, 0.48)';
      cc.beginPath();
      cc.ellipse(anchorPxX, (spec.gy - 1.8) * k, (16 + rBoost * 0.7) * g * k, (2.4 + rBoost * 0.15) * g * k, 0, 0, Math.PI * 2);
      cc.stroke();
      cc.restore();
      if (!omitShadow) addGroundShadow(cv, anchorPxX, (spec.gy - 1.5) * k, 24 * g * k, 4.2 * g * k, 0.20);
    } else if (!omitShadow) {
      if (flyer) addGroundShadow(cv, anchorPxX, (spec.gy + 0.4) * k, 14 * g * k, 2.4 * g * k, 0.2);
      else addGroundShadow(cv, anchorPxX, (spec.gy + 0.6) * k, (sp.speciesKey === 'braquiossauro' ? 28 : 24) * g * k, 3.8 * g * k, 0.30);
    }
    return cv;
  }

  /* ========================================================================
     Sprites PNG próprios (assets/sprites/dinos, dinos_deitados, npcs, camp, objects)
     — pré-carregados antes do loop. Base sempre virada para a ESQUERDA;
     se um PNG falhar, cai automaticamente no desenho procedural.
     ======================================================================== */
  const DINO_PNG_DIR = './assets/sprites/dinos/';
  const DINO_SLEEP_PNG_DIR = './assets/sprites/dinos_deitados/';
  const NPC_PNG_DIR = './assets/sprites/npcs/';
  const CAMP_PNG_DIR = './assets/sprites/camp/';
  const OBJECT_PNG_DIR = './assets/sprites/objects/';

  // [larguraQuadro, alturaQuadro, âncoraX, âncoraY, alinhamento, nomeArquivoOpcional]
  // Todas as 20 espécies possuem tira horizontal animada de 4 quadros (incluindo T-Rex, Triceratops e Estegossauro de estagios_walk.jpeg!)
  const DINO_STRIP_DEFS = {
    velociraptor:      [78, 40, 35, 37, 'terrestrial'],
    plesiossauro:      [108, 50, 54, 26, 'aquatic'],
    anquilossauro:     [96, 40, 39, 37, 'terrestrial'],
    pteranodon:        [90, 58, 46, 26, 'flyer'],
    braquiossauro:     [148, 94, 69, 91, 'terrestrial'],
    espinossauro:      [120, 58, 61, 55, 'terrestrial'],
    compsognato:       [50, 24, 24, 21, 'terrestrial'],
    paquicefalossauro: [80, 40, 38, 37, 'terrestrial'],
    ictiossauro:       [94, 44, 46, 23, 'aquatic'],
    quetzalcoatlus:    [128, 76, 62, 36, 'flyer'],
    parassaurolofo:    [102, 48, 44, 45, 'terrestrial'],
    baryonyx:          [104, 40, 50, 37, 'terrestrial'],
    dilofossauro:      [84, 38, 39, 35, 'terrestrial'],
    iguanodonte:       [104, 40, 44, 37, 'terrestrial'],
    alossauro:         [116, 46, 55, 43, 'terrestrial'],
    carnotauro:        [102, 44, 47, 41, 'terrestrial'],
    giganotossauro:    [136, 64, 66, 61, 'terrestrial'],
    trex:              [142, 70, 71, 67, 'terrestrial', 'trex_walk'],
    triceratops:       [134, 68, 62, 65, 'terrestrial', 'triceratops_walk'],
    estegossauro:      [136, 76, 62, 73, 'terrestrial', 'estegossauro_walk'],
    therizinosaurus:   [81, 68, 41, 66, 'terrestrial', 'therizinosaurus_adulto_walk'],
    deinocheirus:      [134, 70, 67, 68, 'terrestrial', 'deinocheirus_adulto_walk']
  };
  // Fallback de estágios estáticos (estagios.png) usado apenas caso alguma tira *_walk falhe ao carregar
  const DINO_STAGE_DEFS = {
    trex:            { filhote: [55, 35, 28, 32], jovem: [93, 46, 45, 43], adulto: [138, 64, 67, 61] },
    triceratops:     { filhote: [53, 32, 26, 29], jovem: [82, 43, 38, 40], adulto: [129, 57, 61, 54] },
    estegossauro:    { filhote: [56, 31, 25, 28], jovem: [91, 46, 39, 43], adulto: [133, 63, 54, 60] },
    therizinosaurus: { adulto: [84, 66, 42, 65] },
    deinocheirus:    { adulto: [129, 68, 62, 67] }
  };
  // Referência geométrica sqrt(fw*fh) correspondente à escala 1.0x relativa ao Explorador (48×52 px)
  const DINO_VISUAL_REF_PX = 58;
  const DINO_SLEEP_REF_PX = 54;

  const dinoPngImages = new Map(); // chave/arquivo -> HTMLImageElement carregado
  const dinoPngStatus = { requested: 0, loaded: 0, failed: [] };

  const DINO_SLEEP_FILES = Object.keys(DINO_STRIP_DEFS);
  const dinoSleepPngImages = new Map();
  const dinoSleepPngStatus = { requested: 0, loaded: 0, failed: [] };

  const NPC_STYLE_TO_FILE = {
    helena:   'npc_cientista',
    nurse:    'npc_medica',
    merchant: 'npc_comerciante'
  };
  const NPC_PNG_FILES = ['npc_cientista', 'npc_medica', 'npc_comerciante'];
  const npcPngImages = new Map();
  const npcPngStatus = { requested: 0, loaded: 0, failed: [] };

  const CAMP_PNG_FILES = [
    'camp_cabin', 'camp_lab', 'camp_clinic', 'camp_shop',
    'tenda_grande', 'poste_lanterna', 'camp_tent_small',
    'camp_firewood', 'camp_sign', 'camp_fence'
  ];
  const campPngImages = new Map();
  const campPngStatus = { requested: 0, loaded: 0, failed: [] };

  const PROP_PNG_DIR = './assets/sprites/props/';
  const PROP_PNG_FILES = [
    'caixa_unica', 'pilha_caixas', 'barril_unico', 'par_barris', 'pilha_mista'
  ];
  const propPngImages = new Map();
  const propPngStatus = { requested: 0, loaded: 0, failed: [] };

  const MOUNTAIN_PNG_DIR = './assets/sprites/montanhas/';
  const MOUNTAIN_PNG_FILES = [
    'pico_01', 'pico_02', 'pico_03', 'pico_04',
    'cordilheira_media', 'cordilheira_larga', 'cordilheira_macico'
  ];
  const mountainPngImages = new Map();
  const mountainPngStatus = { requested: 0, loaded: 0, failed: [] };

  const RUINAS_AMBAR_DIR = './assets/sprites/ruinas_ambar/';
  const AMBAR_PNG_FILES = [
    'ambar_veio_rocha', 'ambar_afloramento', 'ambar_mosquito', 'ambar_aglomerado', 'ambar_pepita', 'ambar_cristal'
  ];
  const RUINAS_AMBAR_FILES = [...AMBAR_PNG_FILES];
  const ruinasAmbarPngImages = new Map();
  const ruinasAmbarPngStatus = { requested: 0, loaded: 0, failed: [] };

  const NINHOS_OVOS_DIR = './assets/sprites/ninhos_ovos/';
  const NINHOS_OVOS_FILES = [
    'ninho_floresta', 'ninho_deserto', 'ninho_pantano', 'ninho_gelo', 'ninho_vulcao',
    'ovo_dourado'
  ];
  const ninhosOvosPngImages = new Map();
  const ninhosOvosPngStatus = { requested: 0, loaded: 0, failed: [] };

  const VILA_ASTECA_DIR = './assets/sprites/vila_asteca/';
  const VILA_ASTECA_FILES = [
    'asteca_casa', 'asteca_oca', 'asteca_templo_menor', 'asteca_mercado', 'asteca_plantacao',
    'asteca_piramide', 'asteca_totem', 'asteca_fonte', 'asteca_estatua_tri', 'asteca_estatua_raptor',
    'asteca_obelisco_fogo', 'asteca_braseiro', 'asteca_suprimentos',
    'npc_asteca_1', 'npc_asteca_2', 'npc_asteca_3'
  ];
  const vilaAstecaPngImages = new Map();
  const vilaAstecaPngStatus = { requested: 0, loaded: 0, failed: [] };

  const VILAS_BIOMAS_DIR = './assets/sprites/vilas_biomas/';
  const VILAS_BIOMAS_FILES = [
    'oasis_tenda', 'oasis_casa', 'oasis_bazar', 'oasis_poco', 'oasis_jarros', 'oasis_placa',
    'glacial_iglu', 'glacial_cabana', 'glacial_fogueira', 'glacial_lenha', 'glacial_treno', 'glacial_poste',
    'cinza_forja', 'cinza_bigorna', 'cinza_ferramentas', 'cinza_minerio', 'cinza_barris', 'cinza_braseiro'
  ];
  const vilasBiomasPngImages = new Map();
  const vilasBiomasPngStatus = { requested: 0, loaded: 0, failed: [] };

  const NPCS_VILAS_DIR = './assets/sprites/npcs_vilas/';
  const NPCS_VILAS_FILES = [
    'npc_oasis_1', 'npc_oasis_2', 'npc_oasis_3',
    'npc_glacial_1', 'npc_glacial_2', 'npc_glacial_3',
    'npc_cinza_1', 'npc_cinza_2', 'npc_cinza_3'
  ];
  const npcsVilasPngImages = new Map();
  const npcsVilasPngStatus = { requested: 0, loaded: 0, failed: [] };

  const OBJECT_PNG_FILES = [
    'campfire_lit', 'campfire_out', 'rock_large', 'rock_medium'
  ];
  const objectPngImages = new Map();
  const objectPngStatus = { requested: 0, loaded: 0, failed: [] };

  const EXPLORER_PNG_PATH = './assets/sprites/explorer/explorer.png';
  let explorerPngImage = null;
  const explorerPngStatus = { requested: 1, loaded: 0, failed: [] };

  const TERRAIN_PNG_DIR = './assets/sprites/terrain/';
  const TERRAIN_PNG_FILES = [
    'lava_bubble_0', 'lava_bubble_1', 'lava_bubble_2',
    'tile_dirt_path', 'tile_grass_0', 'tile_lava', 'tile_snow'
  ];
  const terrainPngImages = new Map();
  const terrainPngStatus = { requested: 0, loaded: 0, failed: [] };

  const PLANT_PNG_DIR = './assets/sprites/plants/';
  const PLANT_PNG_FILES = [
    'tree_birch', 'tree_leaf', 'tree_giant', 'tree_ancient', 'tree_pine',
    'tree_palm', 'tree_round', 'tree_cycad', 'tree_palm_curved',
    'tree_dead', 'tree_dead_tall', 'tree_dead_acacia',
    'vines_hanging', 'trunk_vines', 'stump', 'fallen_log',
    'bush_flowers', 'bush_berries', 'fern', 'agave', 'reeds',
    'sprout', 'grass_tuft', 'grass_tuft_2', 'grass_tuft_3', 'grass_tuft_4',
    'wildflower_yellow', 'wildflower_white', 'wildflower_pink', 'wildflower_purple', 'clover_new',
    'mushroom_red', 'mushroom_brown', 'mushroom_white',
    'pebbles_moss', 'pebbles_small', 'root_ground', 'twig_log',
    'low_bush_berries', 'low_bush_leaf', 'low_bush_scrub', 'low_bush_round',
    'mossy_rock'
  ];
  const plantPngImages = new Map();
  const plantPngStatus = { requested: 0, loaded: 0, failed: [] };

  const BIOME_PROP_PNG_DIR = './assets/sprites/biomes/';
  const BIOME_PROP_PNG_FILES = [
    'canion_rocha', 'canion_arco', 'canion_fossil_cranio', 'canion_fossil_costelas',
    'canion_mato_1', 'canion_mato_2', 'canion_arvore_1', 'canion_arvore_2',
    'mistico_cogumelos', 'mistico_cristal', 'mistico_ametista', 'mistico_tronco',
    'mistico_mato_1', 'mistico_mato_2', 'mistico_arvore_1', 'mistico_arvore_2',
    'mangue_arvore_1', 'mangue_arvore_2', 'mangue_raizes', 'mangue_tronco',
    'mangue_mato_1', 'mangue_mato_2', 'mangue_nenufar'
  ];
  const biomePropPngImages = new Map();
  const biomePropPngStatus = { requested: 0, loaded: 0, failed: [] };

  function loadImageSafe(src, timeoutMs = 12000) {
    return new Promise((resolve) => {
      const img = new Image();
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ ok: ok && img.naturalWidth > 0, img });
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      img.onload = () => finish(true);
      img.onerror = () => finish(false);
      img.decoding = 'async';
      img.src = src;
    });
  }

  function listDinoPngFiles() {
    const files = Object.entries(DINO_STRIP_DEFS).map(([k, def]) => def[5] || k);
    files.push('trex_filhote', 'trex_jovem', 'trex_adulto', 'trex_adulto_walk');
    files.push('triceratops_filhote', 'triceratops_jovem', 'triceratops_adulto');
    files.push('estegossauro_filhote', 'estegossauro_jovem', 'estegossauro_adulto');
    files.push('therizinosaurus_adulto', 'deinocheirus_adulto');
    return files;
  }

  // Pré-carrega todos os PNGs de dinossauros, dinos deitados, plantas, NPCs, acampamento, objetos, terrenos e Explorador. Nunca rejeita; falhas usam fallback procedural.
  async function preloadSpriteAssets() {
    const dinoFiles = listDinoPngFiles();
    dinoPngStatus.requested = dinoFiles.length;
    dinoPngStatus.loaded = 0;
    dinoPngStatus.failed = [];

    dinoSleepPngStatus.requested = DINO_SLEEP_FILES.length;
    dinoSleepPngStatus.loaded = 0;
    dinoSleepPngStatus.failed = [];

    plantPngStatus.requested = PLANT_PNG_FILES.length;
    plantPngStatus.loaded = 0;
    plantPngStatus.failed = [];

    npcPngStatus.requested = NPC_PNG_FILES.length;
    npcPngStatus.loaded = 0;
    npcPngStatus.failed = [];

    campPngStatus.requested = CAMP_PNG_FILES.length;
    campPngStatus.loaded = 0;
    campPngStatus.failed = [];

    propPngStatus.requested = PROP_PNG_FILES.length;
    propPngStatus.loaded = 0;
    propPngStatus.failed = [];

    mountainPngStatus.requested = MOUNTAIN_PNG_FILES.length;
    mountainPngStatus.loaded = 0;
    mountainPngStatus.failed = [];

    ruinasAmbarPngStatus.requested = RUINAS_AMBAR_FILES.length;
    ruinasAmbarPngStatus.loaded = 0;
    ruinasAmbarPngStatus.failed = [];

    ninhosOvosPngStatus.requested = NINHOS_OVOS_FILES.length;
    ninhosOvosPngStatus.loaded = 0;
    ninhosOvosPngStatus.failed = [];

    vilaAstecaPngStatus.requested = VILA_ASTECA_FILES.length;
    vilaAstecaPngStatus.loaded = 0;
    vilaAstecaPngStatus.failed = [];

    vilasBiomasPngStatus.requested = VILAS_BIOMAS_FILES.length;
    vilasBiomasPngStatus.loaded = 0;
    vilasBiomasPngStatus.failed = [];

    npcsVilasPngStatus.requested = NPCS_VILAS_FILES.length;
    npcsVilasPngStatus.loaded = 0;
    npcsVilasPngStatus.failed = [];

    objectPngStatus.requested = OBJECT_PNG_FILES.length;
    objectPngStatus.loaded = 0;
    objectPngStatus.failed = [];

    terrainPngStatus.requested = TERRAIN_PNG_FILES.length;
    terrainPngStatus.loaded = 0;
    terrainPngStatus.failed = [];

    biomePropPngStatus.requested = BIOME_PROP_PNG_FILES.length;
    biomePropPngStatus.loaded = 0;
    biomePropPngStatus.failed = [];

    explorerPngStatus.requested = 1;
    explorerPngStatus.loaded = 0;
    explorerPngStatus.failed = [];
    explorerPngImage = null;

    const [
      dinoResults, sleepResults, plantResults, npcResults, campResults, propResults, mountainResults,
      ruinasAmbarResults, ninhosOvosResults, vilaAstecaResults, vilasBiomasResults, npcsVilasResults,
      objResults, terrainResults, biomePropResults, explorerResult
    ] = await Promise.all([
      Promise.all(dinoFiles.map((name) => loadImageSafe(`${DINO_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(DINO_SLEEP_FILES.map((name) => loadImageSafe(`${DINO_SLEEP_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(PLANT_PNG_FILES.map((name) => loadImageSafe(`${PLANT_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(NPC_PNG_FILES.map((name) => loadImageSafe(`${NPC_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(CAMP_PNG_FILES.map((name) => loadImageSafe(`${CAMP_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(PROP_PNG_FILES.map((name) => loadImageSafe(`${PROP_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(MOUNTAIN_PNG_FILES.map((name) => loadImageSafe(`${MOUNTAIN_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(RUINAS_AMBAR_FILES.map((name) => loadImageSafe(`${RUINAS_AMBAR_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(NINHOS_OVOS_FILES.map((name) => loadImageSafe(`${NINHOS_OVOS_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(VILA_ASTECA_FILES.map((name) => loadImageSafe(`${VILA_ASTECA_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(VILAS_BIOMAS_FILES.map((name) => loadImageSafe(`${VILAS_BIOMAS_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(NPCS_VILAS_FILES.map((name) => loadImageSafe(`${NPCS_VILAS_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(OBJECT_PNG_FILES.map((name) => loadImageSafe(`${OBJECT_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(TERRAIN_PNG_FILES.map((name) => loadImageSafe(`${TERRAIN_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      Promise.all(BIOME_PROP_PNG_FILES.map((name) => loadImageSafe(`${BIOME_PROP_PNG_DIR}${name}.png`).then((r) => ({ name, ...r })))),
      loadImageSafe(EXPLORER_PNG_PATH)
    ]);

    const applyBatch = (results, targetMap, statusObj) => {
      for (const r of results) {
        if (r.ok) {
          targetMap.set(r.name, r.img);
          statusObj.loaded += 1;
        } else {
          statusObj.failed.push(r.name);
        }
      }
    };
    applyBatch(dinoResults, dinoPngImages, dinoPngStatus);
    applyBatch(sleepResults, dinoSleepPngImages, dinoSleepPngStatus);
    applyBatch(plantResults, plantPngImages, plantPngStatus);
    applyBatch(npcResults, npcPngImages, npcPngStatus);
    applyBatch(campResults, campPngImages, campPngStatus);
    applyBatch(propResults, propPngImages, propPngStatus);
    applyBatch(mountainResults, mountainPngImages, mountainPngStatus);
    applyBatch(ruinasAmbarResults, ruinasAmbarPngImages, ruinasAmbarPngStatus);
    applyBatch(ninhosOvosResults, ninhosOvosPngImages, ninhosOvosPngStatus);
    applyBatch(vilaAstecaResults, vilaAstecaPngImages, vilaAstecaPngStatus);
    applyBatch(vilasBiomasResults, vilasBiomasPngImages, vilasBiomasPngStatus);
    applyBatch(npcsVilasResults, npcsVilasPngImages, npcsVilasPngStatus);
    applyBatch(objResults, objectPngImages, objectPngStatus);
    applyBatch(terrainResults, terrainPngImages, terrainPngStatus);
    applyBatch(biomePropResults, biomePropPngImages, biomePropPngStatus);

    if (explorerResult && explorerResult.ok) {
      explorerPngImage = explorerResult.img;
      explorerPngStatus.loaded = 1;
    } else {
      explorerPngStatus.failed.push('explorer');
    }

    // Limpa tileCache e spriteCache de personagens/terrenos caso algo tivesse sido consultado antes do preload
    tileCache.clear();

    return {
      dinos: { ...dinoPngStatus, failed: [...dinoPngStatus.failed] },
      dinosSleep: { ...dinoSleepPngStatus, failed: [...dinoSleepPngStatus.failed] },
      plants: { ...plantPngStatus, failed: [...plantPngStatus.failed] },
      npcs: { ...npcPngStatus, failed: [...npcPngStatus.failed] },
      camp: { ...campPngStatus, failed: [...campPngStatus.failed] },
      props: { ...propPngStatus, failed: [...propPngStatus.failed] },
      montanhas: { ...mountainPngStatus, failed: [...mountainPngStatus.failed] },
      ruinasAmbar: { ...ruinasAmbarPngStatus, failed: [...ruinasAmbarPngStatus.failed] },
      ninhosOvos: { ...ninhosOvosPngStatus, failed: [...ninhosOvosPngStatus.failed] },
      vilaAsteca: { ...vilaAstecaPngStatus, failed: [...vilaAstecaPngStatus.failed] },
      vilasBiomas: { ...vilasBiomasPngStatus, failed: [...vilasBiomasPngStatus.failed] },
      npcsVilas: { ...npcsVilasPngStatus, failed: [...npcsVilasPngStatus.failed] },
      objects: { ...objectPngStatus, failed: [...objectPngStatus.failed] },
      terrain: { ...terrainPngStatus, failed: [...terrainPngStatus.failed] },
      biomes: { ...biomePropPngStatus, failed: [...biomePropPngStatus.failed] },
      explorer: { ...explorerPngStatus, failed: [...explorerPngStatus.failed] }
    };
  }

  function getDinoPngStatus() {
    return {
      ...dinoPngStatus,
      failed: [...dinoPngStatus.failed],
      sleepLoaded: dinoSleepPngStatus.loaded,
      sleepRequested: dinoSleepPngStatus.requested,
      npcsLoaded: npcPngStatus.loaded,
      campLoaded: campPngStatus.loaded,
      propsLoaded: propPngStatus.loaded,
      propsRequested: propPngStatus.requested,
      propsFailed: [...propPngStatus.failed],
      montanhasLoaded: mountainPngStatus.loaded,
      montanhasRequested: mountainPngStatus.requested,
      montanhasFailed: [...mountainPngStatus.failed],
      ruinasAmbarLoaded: ruinasAmbarPngStatus.loaded,
      ruinasAmbarRequested: ruinasAmbarPngStatus.requested,
      ruinasAmbarFailed: [...ruinasAmbarPngStatus.failed],
      ninhosOvosLoaded: ninhosOvosPngStatus.loaded,
      ninhosOvosRequested: ninhosOvosPngStatus.requested,
      ninhosOvosFailed: [...ninhosOvosPngStatus.failed],
      vilaAstecaLoaded: vilaAstecaPngStatus.loaded,
      vilaAstecaRequested: vilaAstecaPngStatus.requested,
      vilaAstecaFailed: [...vilaAstecaPngStatus.failed],
      vilasBiomasLoaded: vilasBiomasPngStatus.loaded,
      vilasBiomasRequested: vilasBiomasPngStatus.requested,
      vilasBiomasFailed: [...vilasBiomasPngStatus.failed],
      npcsVilasLoaded: npcsVilasPngStatus.loaded,
      npcsVilasRequested: npcsVilasPngStatus.requested,
      npcsVilasFailed: [...npcsVilasPngStatus.failed],
      objectsLoaded: objectPngStatus.loaded,
      terrainLoaded: terrainPngStatus.loaded,
      terrainRequested: terrainPngStatus.requested,
      terrainFailed: [...terrainPngStatus.failed],
      explorerLoaded: explorerPngStatus.loaded,
      explorerFailed: [...explorerPngStatus.failed]
    };
  }

  function getPlantPngStatus() {
    return { ...plantPngStatus, failed: [...plantPngStatus.failed] };
  }

  const TREX_ADULT_WALK_DEF = [139, 68, 70, 65, 'terrestrial', 'trex_adulto_walk'];

  // Descreve a fonte PNG de um estágio.
  // - T-Rex adulto/alfa usa trex_adulto_walk.png (4 quadros) no mapa/seguidor e trex_adulto.png (138×64) na batalha/UI.
  // - Em batalha/UI (opts.preferStageSprite), prioriza sempre DINO_STAGE_DEFS para todas as espécies com estágios dedicados.
  function getDinoPngSource(speciesId, opts = {}) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return null;
    const key = sp.speciesKey;
    const targetScale = getDinoStageTargetScale(speciesId);
    const stageDefs = DINO_STAGE_DEFS[key];
    const stageName = sp.stage === 'alfa' ? 'adulto' : sp.stage;
    const isTrexAdultOrAlfa = key === 'trex' && (sp.stage === 'adulto' || sp.stage === 'alfa');
    const isMangroveRightFacing = key === 'therizinosaurus' || key === 'deinocheirus';
    if (isMangroveRightFacing) {
      if (opts.preferStageSprite && stageDefs && stageDefs.adulto) {
        const def = stageDefs.adulto;
        const img = dinoPngImages.get(`${key}_adulto`);
        if (img) {
          const fw = (img.naturalWidth > 0) ? img.naturalWidth : def[0];
          const fh = (img.naturalHeight > 0) ? img.naturalHeight : def[1];
          const ax = def[2] * (fw / def[0]);
          const ay = def[3] * (fh / def[1]);
          const geomRef = Math.sqrt(fw * fh);
          const mul = opts.nativeScale ? 1 : ((targetScale * DINO_VISUAL_REF_PX) / geomRef);
          return {
            img, frames: 1, fw, fh, ax, ay,
            align: 'terrestrial', mul, targetScale, singleFrame: true, stageFile: `${key}_adulto`,
            nativeFaceRight: true
          };
        }
      }
      const strip = DINO_STRIP_DEFS[key];
      const stripImg = strip ? dinoPngImages.get(strip[5]) : null;
      if (strip && stripImg) {
        const geomRef = Math.sqrt(strip[0] * strip[1]);
        const mul = opts.nativeScale ? 1 : ((targetScale * DINO_VISUAL_REF_PX) / geomRef);
        return {
          img: stripImg, frames: 4, fw: strip[0], fh: strip[1], ax: strip[2], ay: strip[3],
          align: strip[4], mul, targetScale, singleFrame: false, stripFile: strip[5],
          nativeFaceRight: true
        };
      }
    }
    if (isTrexAdultOrAlfa && !opts.preferStageSprite) {
      const adultWalkImg = dinoPngImages.get('trex_adulto_walk');
      if (adultWalkImg) {
        const fw = (adultWalkImg.naturalWidth > 0) ? Math.round(adultWalkImg.naturalWidth / 4) : TREX_ADULT_WALK_DEF[0];
        const fh = (adultWalkImg.naturalHeight > 0) ? adultWalkImg.naturalHeight : TREX_ADULT_WALK_DEF[1];
        const ax = Math.round(TREX_ADULT_WALK_DEF[2] * (fw / TREX_ADULT_WALK_DEF[0]));
        const ay = Math.round(TREX_ADULT_WALK_DEF[3] * (fh / TREX_ADULT_WALK_DEF[1]));
        const geomRef = Math.sqrt(fw * fh);
        const mul = opts.nativeScale ? 1 : ((targetScale * DINO_VISUAL_REF_PX) / geomRef);
        return {
          img: adultWalkImg, frames: 4, fw, fh, ax, ay,
          align: 'terrestrial', mul, targetScale, singleFrame: false, stripFile: 'trex_adulto_walk',
          nativeFaceRight: true
        };
      }
    }
    const preferStage = Boolean(opts.preferStageSprite) || isTrexAdultOrAlfa;
    if (preferStage && stageDefs) {
      const def = stageDefs[stageName];
      const img = def ? dinoPngImages.get(`${key}_${stageName}`) : null;
      if (img) {
        const fw = (img.naturalWidth > 0) ? img.naturalWidth : def[0];
        const fh = (img.naturalHeight > 0) ? img.naturalHeight : def[1];
        const ax = def[2] * (fw / def[0]);
        const ay = def[3] * (fh / def[1]);
        const geomRef = Math.sqrt(fw * fh);
        const mul = opts.nativeScale ? 1 : ((targetScale * DINO_VISUAL_REF_PX) / geomRef);
        return {
          img, frames: 1, fw, fh, ax, ay,
          align: 'terrestrial', mul, targetScale, singleFrame: true, stageFile: `${key}_${stageName}`
        };
      }
    }
    const strip = DINO_STRIP_DEFS[key];
    const stripFile = strip ? (strip[5] || key) : null;
    const stripImg = stripFile ? dinoPngImages.get(stripFile) : null;
    if (strip && stripImg) {
      const geomRef = Math.sqrt(strip[0] * strip[1]);
      const mul = opts.nativeScale ? 1 : ((targetScale * DINO_VISUAL_REF_PX) / geomRef);
      return {
        img: stripImg, frames: 4, fw: strip[0], fh: strip[1], ax: strip[2], ay: strip[3],
        align: strip[4], mul, targetScale, singleFrame: false, stripFile
      };
    }
    if (stageDefs) {
      const def = stageDefs[stageName];
      const img = def ? dinoPngImages.get(`${key}_${stageName}`) : null;
      if (!img) return null;
      const fw = (img.naturalWidth > 0) ? img.naturalWidth : def[0];
      const fh = (img.naturalHeight > 0) ? img.naturalHeight : def[1];
      const ax = def[2] * (fw / def[0]);
      const ay = def[3] * (fh / def[1]);
      const geomRef = Math.sqrt(fw * fh);
      const mul = opts.nativeScale ? 1 : ((targetScale * DINO_VISUAL_REF_PX) / geomRef);
      return {
        img, frames: 1, fw, fh, ax, ay,
        align: 'terrestrial', mul, targetScale, singleFrame: true, stageFile: `${key}_${stageName}`
      };
    }
    return null;
  }

  function hasDinoPng(speciesId) {
    return Boolean(getDinoPngSource(speciesId));
  }

  // Escala visual calibrada relativa ao Explorador (1.0x) para cada espécie e estágio
  function getDinoPngWorldScale(speciesId) {
    const src = getDinoPngSource(speciesId);
    if (!src) return null;
    return src.targetScale;
  }

  /* ---- Reamostragem pixel-art nítida (sem novas cores, contorno escuro preservado) ---- */
  function crispResample(src, dw, dh) {
    const sw = src.width;
    const sh = src.height;
    dw = Math.max(1, Math.round(dw));
    dh = Math.max(1, Math.round(dh));
    const sData = src.getContext('2d').getImageData(0, 0, sw, sh).data;
    const out = makeOffscreen(dw, dh);
    const oc = out.getContext('2d');
    const oImg = oc.createImageData(dw, dh);
    const o = oImg.data;
    const darkIdx = new Int32Array(dw * dh).fill(-1);
    const darkFrac = new Float32Array(dw * dh);
    const fx = sw / dw;
    const fy = sh / dh;
    const downscale = fx > 1.001 || fy > 1.001;
    // Protege sprites pequenos (ex.: Compsognato e Velociraptor Filhote): preserva contorno escuro nítido sem engolir o corpo colorido
    const isSmallTarget = Math.min(dw, dh) <= 36;
    const alphaCut = isSmallTarget ? 0.34 : 0.50;
    const darkRatioCut = isSmallTarget ? 0.44 : 0.34;
    for (let ty = 0; ty < dh; ty++) {
      const y0 = ty * fy;
      const y1 = y0 + fy;
      for (let tx = 0; tx < dw; tx++) {
        const x0 = tx * fx;
        const x1 = x0 + fx;
        let total = 0;
        let opaqueW = 0;
        let darkW = 0;
        let bestW = -1;
        let bestI = -1;
        let bestColorW = -1;
        let bestColorI = -1;
        let darkestL = 999;
        let darkestI = -1;
        // Acumula pesos por pixel de origem (agrupa cores iguais para eleger a dominante)
        const weights = new Map();
        for (let sy = Math.floor(y0); sy < Math.min(sh, Math.ceil(y1)); sy++) {
          const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
          if (wy <= 0) continue;
          for (let sx = Math.floor(x0); sx < Math.min(sw, Math.ceil(x1)); sx++) {
            const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
            if (wx <= 0) continue;
            const w = wx * wy;
            total += w;
            const i = (sy * sw + sx) * 4;
            if (sData[i + 3] < 128) continue;
            opaqueW += w;
            const lum = sData[i] * 0.299 + sData[i + 1] * 0.587 + sData[i + 2] * 0.114;
            if (lum < 72) darkW += w;
            if (lum < darkestL) { darkestL = lum; darkestI = i; }
            const ck = (sData[i] << 16) | (sData[i + 1] << 8) | sData[i + 2];
            const acc = (weights.get(ck) || 0) + w;
            weights.set(ck, acc);
            if (acc > bestW) { bestW = acc; bestI = i; }
            if (lum >= 62 && acc > bestColorW) { bestColorW = acc; bestColorI = i; }
          }
        }
        const oi = (ty * dw + tx) * 4;
        if (total <= 0 || opaqueW / total < alphaCut || bestI < 0) continue;
        const dRatio = darkW / opaqueW;
        let pick;
        if (downscale && dRatio >= darkRatioCut) {
          pick = darkestI;
        } else if (isSmallTarget && bestColorI >= 0 && dRatio < 0.44) {
          // Em sprites pequenos, prioriza a cor viva do corpo em vez de deixar o contorno dominar o interior
          pick = bestColorI;
        } else {
          pick = bestI;
        }
        o[oi] = sData[pick];
        o[oi + 1] = sData[pick + 1];
        o[oi + 2] = sData[pick + 2];
        o[oi + 3] = 255;
        darkIdx[ty * dw + tx] = darkestI;
        darkFrac[ty * dw + tx] = dRatio;
      }
    }
    // Reforça o contorno escuro na silhueta após reduzir (em sprites pequenos, preserva contorno contínuo sem escurecer o miolo colorido!)
    if (downscale) {
      const isOpaque = (x, y) => x >= 0 && y >= 0 && x < dw && y < dh && o[(y * dw + x) * 4 + 3] > 0;
      const isInterior = (x, y) => isOpaque(x, y) && isOpaque(x - 1, y) && isOpaque(x + 1, y) && isOpaque(x, y - 1) && isOpaque(x, y + 1);
      const edges = [];
      for (let y = 0; y < dh; y++) {
        for (let x = 0; x < dw; x++) {
          if (!isOpaque(x, y)) continue;
          if (isInterior(x, y)) continue;
          const di = darkIdx[y * dw + x];
          if (di < 0) continue;
          if (isSmallTarget) {
            const touchesInterior = isInterior(x - 1, y) || isInterior(x + 1, y) || isInterior(x, y - 1) || isInterior(x, y + 1);
            const lumD = sData[di] * 0.299 + sData[di + 1] * 0.587 + sData[di + 2] * 0.114;
            if (lumD >= 68) continue;
            if (!touchesInterior && darkFrac[y * dw + x] < 0.30) continue;
          }
          edges.push([(y * dw + x) * 4, di]);
        }
      }
      for (const [oi, di] of edges) {
        const lumO = o[oi] * 0.299 + o[oi + 1] * 0.587 + o[oi + 2] * 0.114;
        const lumD = sData[di] * 0.299 + sData[di + 1] * 0.587 + sData[di + 2] * 0.114;
        if (lumD < lumO) {
          o[oi] = sData[di];
          o[oi + 1] = sData[di + 1];
          o[oi + 2] = sData[di + 2];
        }
      }
    }
    oc.putImageData(oImg, 0, 0);
    return out;
  }

  /* ---- Recoloração Albina / Melânica (uma vez por chave no spriteCache) ---- */
  const VARIANT_RAMPS = {
    albino: {
      outline: [64, 56, 50],
      body: ['#8A7C70', '#BFB2A1', '#E6DDD0', '#FAF6F0'],
      accent: ['#9C5C58', '#D48C84', '#F0C4BC'],
      light: [255, 253, 248]
    },
    melanico: {
      outline: [12, 14, 20],
      body: ['#1C202A', '#2E3442', '#495266', '#6A758E'],
      accent: ['#9A6218', '#E8A234', '#FFD67A'],
      light: [232, 224, 208]
    }
  };

  function rampColor(stops, t) {
    const n = stops.length - 1;
    const x = Math.max(0, Math.min(0.9999, t)) * n;
    const i = Math.floor(x);
    const a = hexToRgb(stops[i]);
    const b = hexToRgb(stops[Math.min(n, i + 1)]);
    const f = x - i;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  function rgbToHueSat(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    const sat = max === 0 ? 0 : d / max;
    let hue = 0;
    if (d > 0) {
      if (max === r) hue = ((g - b) / d) % 6;
      else if (max === g) hue = (b - r) / d + 2;
      else hue = (r - g) / d + 4;
      hue *= 60;
      if (hue < 0) hue += 360;
    }
    return [hue, sat];
  }

  function recolorVariantCanvas(cv, variant) {
    const ramp = VARIANT_RAMPS[variant];
    if (!ramp) return cv;
    const c = cv.getContext('2d');
    const img = c.getImageData(0, 0, cv.width, cv.height);
    const d = img.data;
    // Matiz dominante da espécie (média vetorial ponderada pela saturação)
    let hx = 0;
    let hy = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const [h, s] = rgbToHueSat(d[i], d[i + 1], d[i + 2]);
      const rad = (h * Math.PI) / 180;
      hx += Math.cos(rad) * s;
      hy += Math.sin(rad) * s;
    }
    const domHue = ((Math.atan2(hy, hx) * 180) / Math.PI + 360) % 360;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const [h, s] = rgbToHueSat(r, g, b);
      let out;
      if (lum < 56) {
        out = ramp.outline;
      } else if (lum > 226 && s < 0.14) {
        out = ramp.light; // dentes, garras claras e brilho dos olhos
      } else {
        let dh = Math.abs(h - domHue);
        if (dh > 180) dh = 360 - dh;
        const isAccent = s > 0.36 && dh > 38 && lum < 232;
        const t = (lum - 56) / (226 - 56);
        out = isAccent ? rampColor(ramp.accent, t) : rampColor(ramp.body, t);
      }
      d[i] = Math.round(out[0]);
      d[i + 1] = Math.round(out[1]);
      d[i + 2] = Math.round(out[2]);
    }
    c.putImageData(img, 0, 0);
    return cv;
  }

  function tagPngCanvas(cv, src, sp, ax, ay) {
    cv._png = true;
    cv._isSmoothDino = false;
    cv._anchorPxX = Math.round(ax);
    cv._anchorPxY = Math.round(ay);
    cv._footX = cv._anchorPxX / cv.width;
    cv._footY = cv._anchorPxY / cv.height;
    cv._align = src.align;
    cv._singleFrame = src.singleFrame;
    cv._alfa = sp.stage === 'alfa';
    // Âncora de batalha: aquáticos parcialmente "submersos" e voadores pairando acima da plataforma
    cv._battleAnchorY = src.align === 'aquatic'
      ? Math.round(cv.height * 0.82)
      : src.align === 'flyer'
        ? cv.height + 8
        : cv._anchorPxY;
    return cv;
  }

  // Espécies cuja pose neutra/parada (todas as patas firmes no chão) está no quadro 1 da tira de 4 quadros
  const DINO_IDLE_FRAME_SWAP = new Set(['velociraptor', 'compsognato', 'braquiossauro']);
  function resolveDinoPngFrameIndex(speciesId, logicalFrame) {
    const sp = SPECIES_MAP[speciesId];
    const f = Math.abs(logicalFrame | 0) & 3;
    if (sp && DINO_IDLE_FRAME_SWAP.has(sp.speciesKey)) {
      if (f === 0) return 1;
      if (f === 1) return 0;
    }
    return f;
  }

  // Quadro PNG final (estágio + variante) em escala de exibição ou nativa 1:1 (batalha/UI), cacheado em spriteCache
  function getDinoPngFrame(speciesId, variant, frame, opts = {}) {
    const src = getDinoPngSource(speciesId, opts);
    if (!src) return null;
    const f = src.frames > 1 ? (frame % src.frames) : 0;
    const srcFrame = src.frames === 4 ? resolveDinoPngFrameIndex(speciesId, f) : f;
    const isNative = Boolean(opts.nativeScale);
    const key = isNative
      ? `pngbat_${speciesId}_${variant || 'normal'}_f${f}`
      : `png_${speciesId}_${variant || 'normal'}_f${f}`;
    if (spriteCache.has(key)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(key);
    }
    spriteCacheStats.misses += 1;
    const sp = SPECIES_MAP[speciesId];
    let cv = makeOffscreen(src.fw, src.fh);
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingEnabled = false;
    if (src.nativeFaceRight) {
      c.save();
      c.translate(src.fw, 0);
      c.scale(-1, 1);
      c.drawImage(src.img, srcFrame * src.fw, 0, src.fw, src.fh, 0, 0, src.fw, src.fh);
      c.restore();
    } else {
      c.drawImage(src.img, srcFrame * src.fw, 0, src.fw, src.fh, 0, 0, src.fw, src.fh);
    }
    if (variant && VARIANT_RAMPS[variant]) recolorVariantCanvas(cv, variant);
    let ax = src.nativeFaceRight ? (src.fw - src.ax) : src.ax;
    let ay = src.ay;
    // Alinha rigorosamente a sola das patas do Braquiossauro entre os 4 quadros (zero salto vertical!)
    if (sp && sp.speciesKey === 'braquiossauro') {
      const fData = c.getImageData(0, 0, cv.width, cv.height).data;
      let maxFootY = -1;
      const startY = Math.floor(cv.height * 0.5);
      for (let yy = cv.height - 1; yy >= startY && maxFootY === -1; yy--) {
        for (let xx = 0; xx < cv.width; xx++) {
          if (fData[(yy * cv.width + xx) * 4 + 3] >= 128) {
            maxFootY = yy;
            break;
          }
        }
      }
      if (maxFootY >= startY) ay = maxFootY + 1;
    }
    if (!isNative && Math.abs(src.mul - 1) > 0.04) {
      const dw = Math.round(src.fw * src.mul);
      const dh = Math.round(src.fh * src.mul);
      const scaled = crispResample(cv, dw, dh);
      ax = ax * (dw / src.fw);
      ay = ay * (dh / src.fh);
      cv = scaled;
    }
    tagPngCanvas(cv, src, sp, ax, ay);
    cv._sourceFile = src.stageFile || src.stripFile || '';
    spriteCache.set(key, cv);
    return cv;
  }

  function flipPngCanvas(srcCv) {
    const c = makeOffscreen(srcCv.width, srcCv.height);
    const cc = c.getContext('2d');
    cc.imageSmoothingEnabled = false;
    cc.translate(srcCv.width, 0);
    cc.scale(-1, 1);
    cc.drawImage(srcCv, 0, 0);
    for (const k of ['_png', '_isSmoothDino', '_anchorPxY', '_align', '_singleFrame', '_alfa', '_battleAnchorY', '_footY', '_sourceFile']) c[k] = srcCv[k];
    c._anchorPxX = srcCv.width - srcCv._anchorPxX;
    c._footX = c._anchorPxX / c.width;
    return c;
  }

  // Versão reescalada nítida (ex.: Cercado com teto de tamanho ou retração na transição), cacheada por degrau de 5%
  function getScaledPngSprite(cv, mul) {
    const q = Math.max(0.05, Math.round(mul * 20) / 20);
    if (Math.abs(q - 1) < 0.001) return cv;
    if (!cv._scaledCache) cv._scaledCache = new Map();
    if (cv._scaledCache.has(q)) return cv._scaledCache.get(q);
    const dw = Math.max(1, Math.round(cv.width * q));
    const dh = Math.max(1, Math.round(cv.height * q));
    const out = crispResample(cv, dw, dh);
    for (const k of ['_png', '_isSmoothDino', '_align', '_singleFrame', '_alfa', '_sourceFile']) out[k] = cv[k];
    out._anchorPxX = Math.round(cv._anchorPxX * (dw / cv.width));
    out._anchorPxY = Math.round(cv._anchorPxY * (dh / cv.height));
    out._battleAnchorY = Math.round((cv._battleAnchorY ?? cv._anchorPxY) * (dh / cv.height));
    cv._scaledCache.set(q, out);
    return out;
  }

  // Quadro de mapa: voadores alternam só entre asa para cima (0) e para baixo (1)
  function getDinoPngMapFrameIndex(speciesId, walkFrame) {
    const sp = SPECIES_MAP[speciesId];
    if (sp && FLYING.has(sp.speciesKey)) return walkFrame & 1;
    return walkFrame & 3;
  }

  // Sprite de batalha/UI unificado (prioriza sprite dedicado de estágio em resolução nativa 1:1 sem dupla reamostragem)
  function getDinoSprite(speciesId, view = 'front', variant = null) {
    if (hasDinoPng(speciesId)) {
      const pngKey = `pngview_${speciesId}_${view}_${variant || 'normal'}`;
      if (spriteCache.has(pngKey)) {
        spriteCacheStats.hits += 1;
        return spriteCache.get(pngKey);
      }
      const base = getDinoPngFrame(speciesId, variant, 0, { preferStageSprite: true, nativeScale: true });
      const out = view === 'back' ? flipPngCanvas(base) : base;
      spriteCache.set(pngKey, out);
      return out;
    }
    const key = `${speciesId}_${view}_${variant || 'normal'}_192`;
    if (spriteCache.has(key)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(key);
    }
    spriteCacheStats.misses += 1;
    const cv = renderDinoCanvas(speciesId, view, variant, 192, 0, false);
    spriteCache.set(key, cv);
    return cv;
  }

  // Sprite de mapa em alta resolução (4 quadros no spriteCache, 60 FPS)
  function getDinoMapSprite(speciesId, variant = null, walkFrame = 0) {
    if (hasDinoPng(speciesId)) {
      return getDinoPngFrame(speciesId, variant, getDinoPngMapFrameIndex(speciesId, walkFrame));
    }
    const f = walkFrame & 3;
    const key = `map_hd_${speciesId}_${variant || 'normal'}_f${f}`;
    if (spriteCache.has(key)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(key);
    }
    spriteCacheStats.misses += 1;
    const cv = renderDinoCanvas(speciesId, 'front', variant, 192, f, true);
    spriteCache.set(key, cv);
    return cv;
  }

  // Cache do perfil cromático (quantis de luminosidade do corpo e acento) do sprite em pé de cada espécie
  const standingPaletteCache = new Map();

  function buildPaletteBands(pixels, binCount) {
    if (!pixels || pixels.length === 0) return null;
    pixels.sort((a, b) => a[3] - b[3]);
    const bands = [];
    const n = pixels.length;
    for (let b = 0; b < binCount; b++) {
      const i0 = Math.floor((b / binCount) * n);
      const i1 = Math.max(i0 + 1, Math.floor(((b + 1) / binCount) * n));
      let sr = 0, sg = 0, sb = 0, sl = 0, cnt = 0;
      for (let i = i0; i < i1 && i < n; i++) {
        sr += pixels[i][0];
        sg += pixels[i][1];
        sb += pixels[i][2];
        sl += pixels[i][3];
        cnt++;
      }
      if (cnt > 0) bands.push([sr / cnt, sg / cnt, sb / cnt, sl / cnt]);
    }
    return bands.length > 0 ? bands : null;
  }

  function samplePaletteBand(bands, t) {
    const n = bands.length - 1;
    if (n <= 0) return bands[0];
    const x = Math.max(0, Math.min(0.9999, t)) * n;
    const i = Math.floor(x);
    const f = x - i;
    const a = bands[i];
    const b = bands[Math.min(n, i + 1)];
    return [
      a[0] + (b[0] - a[0]) * f,
      a[1] + (b[1] - a[1]) * f,
      a[2] + (b[2] - a[2]) * f,
      a[3] + (b[3] - a[3]) * f
    ];
  }

  function extractSpriteColorClusters(imgData) {
    const d = imgData.data;
    let hx = 0, hy = 0;
    const colored = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      if (lum < 50) continue; // preserva contornos escuros e sombras profundas
      const [h, s] = rgbToHueSat(r, g, b);
      if (lum > 228 && s < 0.14) continue; // preserva dentes e brilho ocular branco
      const rad = (h * Math.PI) / 180;
      hx += Math.cos(rad) * s;
      hy += Math.sin(rad) * s;
      colored.push([r, g, b, lum, h, s, i]);
    }
    const domHue = ((Math.atan2(hy, hx) * 180) / Math.PI + 360) % 360;
    const body = [];
    const accent = [];
    for (let k = 0; k < colored.length; k++) {
      const p = colored[k];
      let dh = Math.abs(p[4] - domHue);
      if (dh > 180) dh = 360 - dh;
      if (p[5] > 0.34 && dh > 36 && p[3] < 224) accent.push(p);
      else body.push(p);
    }
    return { colored, body, accent, domHue };
  }

  function getStandingPaletteProfile(speciesId) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return null;
    const cacheKey = speciesId;
    if (standingPaletteCache.has(cacheKey)) return standingPaletteCache.get(cacheKey);
    const src = getDinoPngSource(speciesId);
    if (!src || !src.img) return null;
    const tmp = makeOffscreen(src.fw, src.fh);
    const tc = tmp.getContext('2d', { willReadFrequently: true });
    tc.imageSmoothingEnabled = false;
    tc.drawImage(src.img, 0, 0, src.fw, src.fh, 0, 0, src.fw, src.fh);
    const clusters = extractSpriteColorClusters(tc.getImageData(0, 0, src.fw, src.fh));
    const hasAccent = clusters.accent.length >= Math.max(12, clusters.colored.length * 0.035);
    const profile = {
      allBands: buildPaletteBands(clusters.colored.slice(), 16),
      bodyBands: buildPaletteBands(clusters.body.slice(), 16),
      accentBands: hasAccent ? buildPaletteBands(clusters.accent.slice(), 8) : null
    };
    standingPaletteCache.set(cacheKey, profile);
    return profile;
  }

  // Espécies cuja vela/crista dorsal possui cor de acento marcante no topo do corpo
  const DORSAL_ACCENT_SPECIES = new Set([
    'espinossauro', 'estegossauro', 'dilofossauro', 'parassaurolofo', 'pteranodon', 'quetzalcoatlus'
  ]);

  // Calcula área opaca real e bounding box visível de um canvas (para igualar massa visual entre em pé e deitado)
  const standingVisualMetricsCache = new Map();
  function measureCanvasVisualMass(cv) {
    const c = cv.getContext('2d', { willReadFrequently: true });
    const d = c.getImageData(0, 0, cv.width, cv.height).data;
    const w = cv.width;
    const h = cv.height;
    let minX = w, maxX = -1, minY = h, maxY = -1, opaqueArea = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] < 128) continue;
        opaqueArea += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const visW = maxX >= minX ? (maxX - minX + 1) : w;
    const visH = maxY >= minY ? (maxY - minY + 1) : h;
    return { opaqueArea: Math.max(1, opaqueArea), visW, visH };
  }

  function getStandingVisualMetrics(speciesId) {
    if (standingVisualMetricsCache.has(speciesId)) return standingVisualMetricsCache.get(speciesId);
    const standCv = getDinoPngFrame(speciesId, null, 0);
    if (!standCv) return null;
    const m = measureCanvasVisualMass(standCv);
    standingVisualMetricsCache.set(speciesId, m);
    return m;
  }

  // Alinha automaticamente a paleta do sprite deitado ao sprite em pé da mesma espécie (tom, saturação e brilho por quantil)
  // mantendo contornos escuros, sombras e micro-contraste pixel art — executado ANTES de variantes Albina/Melânica
  function matchSleepPaletteToStanding(cv, speciesId) {
    const sp = SPECIES_MAP[speciesId];
    const profile = getStandingPaletteProfile(speciesId);
    if (!profile || !profile.allBands) return cv;
    const c = cv.getContext('2d', { willReadFrequently: true });
    const imgData = c.getImageData(0, 0, cv.width, cv.height);
    const d = imgData.data;
    const w = cv.width;
    const h = cv.height;
    const sleepClusters = extractSpriteColorClusters(imgData);
    if (sleepClusters.colored.length < 16) return cv;

    const useSplit = Boolean(
      profile.bodyBands &&
      profile.accentBands &&
      sleepClusters.body.length >= 16 &&
      sleepClusters.accent.length >= Math.max(8, sleepClusters.colored.length * 0.03)
    );

    const remapCluster = (srcList, targetBands, binCount) => {
      const srcBands = buildPaletteBands(srcList.slice(), binCount);
      if (!srcBands || !targetBands) return;
      srcList.sort((a, b) => a[3] - b[3]);
      const denom = Math.max(1, srcList.length - 1);
      for (let k = 0; k < srcList.length; k++) {
        const p = srcList[k];
        const t = k / denom;
        const tgt = samplePaletteBand(targetBands, t);
        const src = samplePaletteBand(srcBands, t);
        const idx = p[6];
        // Preserva o sombreamento local (micro-contraste das escamas/dobras) enquanto adota exatamente o matiz/saturação/brilho da espécie em pé
        const localDeltaLum = (p[3] - src[3]) * 0.50;
        const nr = Math.max(24, Math.min(252, Math.round(tgt[0] + localDeltaLum)));
        const ng = Math.max(24, Math.min(252, Math.round(tgt[1] + localDeltaLum)));
        const nb = Math.max(24, Math.min(252, Math.round(tgt[2] + localDeltaLum)));
        d[idx]     = nr;
        d[idx + 1] = ng;
        d[idx + 2] = nb;
      }
    };

    if (useSplit) {
      remapCluster(sleepClusters.body, profile.bodyBands, 16);
      remapCluster(sleepClusters.accent, profile.accentBands, 8);
    } else if (profile.bodyBands && profile.accentBands && sp && DORSAL_ACCENT_SPECIES.has(sp.speciesKey)) {
      // Folha deitada monocromática em espécie com vela/crista dorsal (ex.: Espinossauro):
      // mapeia a vela/crista superior (y < 44% e maior saturação) para accentBands e o corpo inteiro para bodyBands!
      const dorsalAcc = [];
      const bodyOnly = [];
      for (let k = 0; k < sleepClusters.colored.length; k++) {
        const p = sleepClusters.colored[k];
        const pxY = Math.floor((p[6] / 4) / w);
        const isDorsalCrest = pxY < h * 0.44 && p[5] >= 0.34 && p[3] >= 74;
        if (isDorsalCrest) dorsalAcc.push(p);
        else bodyOnly.push(p);
      }
      if (bodyOnly.length >= 16) remapCluster(bodyOnly, profile.bodyBands, 16);
      else remapCluster(sleepClusters.colored, profile.bodyBands, 16);
      if (dorsalAcc.length >= 10) remapCluster(dorsalAcc, profile.accentBands, 8);
    } else {
      // Sempre prefere bodyBands (cor dominante da pele em pé) em vez de allBands misturado
      remapCluster(sleepClusters.colored, profile.bodyBands || profile.allBands, 16);
    }
    c.putImageData(imgData, 0, 0);
    return cv;
  }

  const NATIVE_FACE_RIGHT_SLEEP = new Set(['therizinosaurus', 'deinocheirus']);

  // Sprite deitado / dormindo (assets/sprites/dinos_deitados/<speciesKey>.png), normalizado pela massa real do sprite em pé e alinhado à paleta da espécie
  function getDinoSleepSprite(speciesId, variant = null) {
    const sp = SPECIES_MAP[speciesId];
    if (!sp) return null;
    const keyName = sp.speciesKey;
    const img = dinoSleepPngImages.get(keyName);
    if (!img) return null;
    const cacheKey = `png_sleep3_${speciesId}_${variant || 'normal'}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;

    const sw = img.naturalWidth;
    const sh = img.naturalHeight;
    let cv = makeOffscreen(sw, sh);
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingEnabled = false;
    if (NATIVE_FACE_RIGHT_SLEEP.has(keyName)) {
      c.save();
      c.translate(sw, 0);
      c.scale(-1, 1);
      c.drawImage(img, 0, 0);
      c.restore();
    } else {
      c.drawImage(img, 0, 0);
    }
    // Padroniza automaticamente as cores do sprite deitado para a paleta do sprite em pé ANTES de gerar variantes Albina/Melânica
    matchSleepPaletteToStanding(cv, speciesId);
    if (variant && VARIANT_RAMPS[variant]) recolorVariantCanvas(cv, variant);

    // Normaliza largura/altura/massa diretamente a partir do sprite em pé da mesma espécie e estágio (sem encolher nem inflar ao deitar!)
    const standMetrics = getStandingVisualMetrics(speciesId);
    // Therizinosaurus e Deinocheirus já escalam o próprio standMetrics para 35%/65%/100%, mantendo proporção exata sem dupla redução
    const stageSleepScale = NATIVE_FACE_RIGHT_SLEEP.has(keyName)
      ? 1.0
      : (sp.stage === 'filhote' ? 0.85 : sp.stage === 'jovem' ? 0.92 : 1.0);
    let mulW = 1;
    let mulH = 1;
    if (standMetrics) {
      const sleepMetrics = measureCanvasVisualMass(cv);
      // Preserva a área corporal opaca respeitando a largura/altura do sprite em pé e o porte de filhotes/jovens
      const isSauropod = keyName === 'braquiossauro';
      const isCurledRaptor = keyName === 'velociraptor';
      if (isCurledRaptor) {
        // Sprite enrolado (70×58, preenchimento ~70%) vs. em pé (esguio, 78×40): leve achatamento na postura deitada
        // para preservar largura equilibrada (66%–70% de visW) e altura abaixo de em pé (78%–80% de visH) sem inflar a área opaca!
        const targetW = standMetrics.visW * (sp.stage === 'filhote' ? 0.66 : sp.stage === 'jovem' ? 0.68 : 0.70);
        const targetH = standMetrics.visH * (sp.stage === 'filhote' ? 0.78 : sp.stage === 'jovem' ? 0.79 : 0.80);
        mulW = targetW / Math.max(1, sleepMetrics.visW);
        mulH = targetH / Math.max(1, sleepMetrics.visH);
      } else {
        const massMul = Math.sqrt((standMetrics.opaqueArea * 0.96) / Math.max(1, sleepMetrics.opaqueArea)) * stageSleepScale;
        const minW = standMetrics.visW * (isSauropod ? 0.84 : 0.78) * stageSleepScale;
        const maxW = standMetrics.visW * (isSauropod ? 1.16 : 1.12) * stageSleepScale;
        const maxH = standMetrics.visH * (isSauropod ? 0.90 : 0.92) * stageSleepScale;
        let mul = massMul;
        if (sleepMetrics.visW * mul < minW) mul = minW / Math.max(1, sleepMetrics.visW);
        if (sleepMetrics.visW * mul > maxW) mul = maxW / Math.max(1, sleepMetrics.visW);
        if (sleepMetrics.visH * mul > maxH) mul = Math.min(mul, maxH / Math.max(1, sleepMetrics.visH));
        mulW = mul;
        mulH = mul;
      }
    } else {
      const targetScale = getDinoStageTargetScale(speciesId);
      const sleepGeom = Math.sqrt(sw * sh);
      const mul = ((targetScale * DINO_SLEEP_REF_PX) / sleepGeom) * stageSleepScale;
      mulW = mul;
      mulH = mul;
    }

    let ax = Math.round(sw * 0.50);
    let ay = Math.max(1, sh - 2);
    if (Math.abs(mulW - 1) > 0.015 || Math.abs(mulH - 1) > 0.015) {
      const dw = Math.max(1, Math.round(sw * mulW));
      const dh = Math.max(1, Math.round(sh * mulH));
      cv = crispResample(cv, dw, dh);
      ax = Math.round(ax * (dw / sw));
      ay = Math.max(1, dh - 2);
    }

    const align = AQUATIC.has(keyName) ? 'aquatic' : 'terrestrial';
    tagPngCanvas(cv, { align, singleFrame: true }, sp, ax, ay);
    cv._sleepPng = true;
    spriteCache.set(cacheKey, cv);
    return cv;
  }

  function prewarmCommonDinoSprites() {
    // Pré-aquece apenas os 3 iniciais no quadro 0 para abertura instantânea; demais frames/espécies ficam em spriteCache sob demanda
    const commonIds = [1, 4, 7];
    for (const sid of commonIds) {
      if (!SPECIES_MAP[sid]) continue;
      getDinoMapSprite(sid, null, 0);
    }
  }

  function getDinoIconUrl(speciesId, variant = null) {
    const key = `${speciesId}_${variant || 'normal'}`;
    if (iconDataUrlCache.has(key)) return iconDataUrlCache.get(key);
    const spr = getDinoSprite(speciesId, 'front', variant);
    const box = makeOffscreen(96, 72);
    drawSpriteFit(box.getContext('2d'), spr, 96, 72, 2);
    const url = box.toDataURL();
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

  // Sprite 16-bit detalhado do Explorador (seguindo a ficha oficial DinoDex • O Explorador)
  function drawExplorerCanvas(dir, frame = 0, opts = {}) {
    const baseDir = dir === 'right' ? 'left' : dir;
    const side = baseDir === 'left';
    const up = baseDir === 'up';
    const sprint = Boolean(opts.sprint);
    const stealth = Boolean(opts.stealth);
    const action = opts.action || null; // 'dig' | 'axe' | 'discover' | 'lantern' | null

    const p = createPainter(48, 48, { cx: 24, gy: 45, seed: 17 });
    p.defFam('skin',   '#F2BE96', { hi: '#FFE0C2', sh: '#C28A64' });
    p.defFam('hair',   '#5E381E', { hi: '#8A5632', sh: '#331D0E' });
    p.defFam('cap',    '#C23A2B', { hi: '#EA5B44', sh: '#7A1F16' });
    p.defFam('capTop', '#EFE4C8', { hi: '#FFFBF0', sh: '#B8A886' });
    p.defFam('jacket', '#2D5A27', { hi: '#4E8640', sh: '#183615' });
    p.defFam('tee',    '#DFCFA8', { hi: '#F6EED2', sh: '#A8946D' });
    p.defFam('pack',   '#6B4423', { hi: '#9A683B', sh: '#3B2310' });
    p.defFam('roll',   '#C8B084', { hi: '#EDE0BC', sh: '#8A734E' });
    p.defFam('canteen','#6E7852', { hi: '#98A476', sh: '#3E462C' });
    p.defFam('jeans',  '#3B4B5A', { hi: '#5A7084', sh: '#202A34' });
    p.defFam('boots',  '#6E4422', { hi: '#9E683B', sh: '#38210E' });
    p.defFam('gold',   '#F59E0B', { hi: '#FFE27A', sh: '#9C5C08' });
    p.defFam('steel',  '#9FB0BC', { hi: '#E6F2FA', sh: '#4E5D66' });

    const swing = frame === 0 ? 0 : frame === 1 ? 1 : -1;
    const stride = stealth ? 1.8 : (sprint ? 4.4 : 3.0);
    const leanX = (sprint && side) ? -1.8 : ((action === 'dig' || action === 'axe' || stealth) && side ? -2.2 : 0);
    const bodyDip = (action === 'dig' || action === 'axe') ? 2.4 : stealth ? 4.0 : (sprint && swing !== 0 ? 1.2 : 0);

    // 1. Mochila de expedição por trás (no perfil ou espreitando atrás na frente)
    if (side) {
      // Rolo de dormir no topo da mochila + corpo marrom + cantil verde-oliva na base
      p.ellipse(30.4 + leanX * 0.4, 21.8 + bodyDip, 4.4, 2.5, 'roll');
      p.ellipse(30.2 + leanX * 0.4, 27.6 + bodyDip, 4.6, 5.8, 'pack');
      p.rect(28.5 + leanX * 0.4, 26.2 + bodyDip, 3, 1.4, 'gold');
      p.ellipse(30.6 + leanX * 0.4, 33.0 + bodyDip, 2.5, 2.8, 'canteen');
    } else if (!up) {
      // Rolo de dormir e alças visíveis atrás dos ombros
      p.capsule(16.6, 22.0 + bodyDip, 2.2, 31.4, 22.0 + bodyDip, 2.2, 'roll');
    }

    // 2. Pernas (calça jeans azul-escura) e botas marrons de expedição
    if (side) {
      const fLeg = 24 + swing * stride;
      const bLeg = 24 - swing * stride;
      const fLift = swing !== 0 ? (sprint ? 2.6 : 1.5) : 0;
      p.capsule(24 + leanX * 0.3, 35.5 + bodyDip, 3.1, bLeg, 42.2 - (swing < 0 ? fLift : 0), 2.7, 'jeans');
      p.ellipse(bLeg - 1.5, 43.8 - (swing < 0 ? fLift : 0), 4.0, 2.1, 'boots');
      p.capsule(24 + leanX * 0.3, 35.5 + bodyDip, 3.2, fLeg, 42.2 - (swing > 0 ? fLift : 0), 2.8, 'jeans');
      p.ellipse(fLeg - 1.6, 43.8 - (swing > 0 ? fLift : 0), 4.1, 2.1, 'boots');
    } else {
      const liftAmt = sprint ? 3.2 : 2.3;
      const lifts = [swing === 1 ? liftAmt : 0, swing === -1 ? liftAmt : 0];
      [20.6, 27.4].forEach((lx, i) => {
        p.capsule(lx, 35.5 + bodyDip, 3.2, lx, 42.2 - lifts[i], 2.8, 'jeans');
        p.ellipse(lx, 43.8 - lifts[i], 3.7, 2.1, 'boots');
      });
    }

    // 3. Tronco: jaqueta verde-oliva aberta sobre camiseta bege + cinto com fivela dourada
    p.ellipse(24 + leanX * 0.5, 28.4 + bodyDip, 7.6, 7.8, 'jacket');
    if (!up && !side) {
      // Camiseta bege aberta no centro + alças da mochila + cinto
      p.rect(21.4, 22.2 + bodyDip, 5.2, 12.2, 'tee');
      p.rect(18.0, 22.6 + bodyDip, 1.8, 9.8, 'pack');
      p.rect(28.2, 22.6 + bodyDip, 1.8, 9.8, 'pack');
      p.rect(18.0, 28.4 + bodyDip, 1.8, 1.2, 'gold');
      p.rect(28.2, 28.4 + bodyDip, 1.8, 1.2, 'gold');
      p.rect(17.2, 34.0 + bodyDip, 13.6, 1.6, '#3A2412');
      p.rect(22.8, 34.0 + bodyDip, 2.4, 1.6, 'gold');
    } else if (side) {
      // Borda da camiseta bege na frente da jaqueta aberta + cinto
      p.rect(18.2 + leanX * 0.5, 23.2 + bodyDip, 2.6, 10.6, 'tee');
      p.rect(18.0 + leanX * 0.5, 34.0 + bodyDip, 11.4, 1.5, '#3A2412');
      p.rect(19.0 + leanX * 0.5, 34.0 + bodyDip, 2.0, 1.5, 'gold');
    } else {
      // Costas: mochila de expedição marrom completa com rolo de dormir no topo, bolsos, fivelas e cantil!
      p.capsule(17.0, 21.8 + bodyDip, 2.6, 31.0, 21.8 + bodyDip, 2.6, 'roll');
      p.ellipse(24, 29.0 + bodyDip, 6.4, 6.8, 'pack');
      p.rect(19.0, 27.6 + bodyDip, 10.0, 1.2, '#3B2310');
      p.rect(20.0, 27.2 + bodyDip, 1.8, 2.0, 'gold');
      p.rect(26.2, 27.2 + bodyDip, 1.8, 2.0, 'gold');
      p.ellipse(31.2, 31.4 + bodyDip, 2.4, 2.8, 'canteen');
      p.dot(31.2, 28.8 + bodyDip, 'gold');
    }

    // 4. Braços + Ferramentas de Campo (Picareta, Descoberta ✦ ou Lanterna)
    if (action === 'discover') {
      // Braço erguido celebrando a descoberta de âmbar/fóssil acima da cabeça!
      p.capsule(16.6, 24.0, 2.5, 13.8, 17.0, 2.2, 'jacket');
      p.ellipse(13.8, 15.8, 2.0, 2.0, 'skin');
      p.capsule(31.4, 24.0, 2.5, 33.4, 15.2, 2.2, 'jacket');
      p.ellipse(33.4, 13.8, 2.0, 2.0, 'skin');
      // Cristal de âmbar erguido cintilante
      p.poly([[33.4, 3.0], [37.4, 8.2], [35.6, 14.0], [31.2, 14.0], [29.4, 8.2]], 'gold');
      p.dot(33.0, 6.5, '#FFFFFF');
    } else if (action === 'dig') {
      const digSwing = frame % 2 === 0 ? -4.5 : 3.5;
      if (side) {
        p.capsule(22.5 + leanX, 24.4 + bodyDip, 2.5, 15.6 + leanX, 29.0 + bodyDip + digSwing * 0.5, 2.1, 'jacket');
        p.ellipse(15.2 + leanX, 29.6 + bodyDip + digSwing * 0.5, 2.0, 2.0, 'skin');
        // Picareta de Âmbar
        p.capsule(15.2 + leanX, 29.6 + bodyDip + digSwing * 0.5, 1.1, 7.2 + leanX, 23.0 + bodyDip + digSwing, 1.0, 'pack');
        p.capsule(5.2 + leanX, 19.6 + bodyDip + digSwing, 1.4, 10.6 + leanX, 26.8 + bodyDip + digSwing, 1.2, 'steel');
        p.dot(7.5 + leanX, 23.0 + bodyDip + digSwing, 'gold');
      } else {
        p.capsule(16.6, 24.0 + bodyDip, 2.5, 15.6, 30.8 + bodyDip, 2.1, 'jacket');
        p.ellipse(15.6, 32.0 + bodyDip, 1.9, 1.9, 'skin');
        p.capsule(31.2, 24.0 + bodyDip, 2.5, 34.4, 27.6 + bodyDip + digSwing * 0.6, 2.1, 'jacket');
        p.ellipse(34.6, 28.4 + bodyDip + digSwing * 0.6, 1.9, 1.9, 'skin');
        p.capsule(34.6, 28.4 + bodyDip + digSwing * 0.6, 1.1, 41.0, 21.8 + bodyDip + digSwing, 1.0, 'pack');
        p.capsule(38.0, 18.4 + bodyDip + digSwing, 1.4, 43.2, 24.6 + bodyDip + digSwing, 1.2, 'steel');
      }
    } else if (action === 'axe') {
      // Machado de Expedição (golpe diagonal rápido para cortar árvores e troncos)
      const axeSwing = frame % 2 === 0 ? -5.0 : 4.2;
      if (side) {
        p.capsule(22.5 + leanX, 24.4 + bodyDip, 2.5, 15.4 + leanX, 28.6 + bodyDip + axeSwing * 0.55, 2.1, 'jacket');
        p.ellipse(15.0 + leanX, 29.2 + bodyDip + axeSwing * 0.55, 2.0, 2.0, 'skin');
        p.capsule(15.0 + leanX, 29.2 + bodyDip + axeSwing * 0.55, 1.15, 7.6 + leanX, 21.4 + bodyDip + axeSwing, 1.1, 'pack');
        p.poly([
          [4.2 + leanX, 18.0 + bodyDip + axeSwing],
          [10.2 + leanX, 20.6 + bodyDip + axeSwing],
          [8.4 + leanX, 26.2 + bodyDip + axeSwing],
          [3.6 + leanX, 23.8 + bodyDip + axeSwing]
        ], 'steel');
        p.dot(4.6 + leanX, 20.8 + bodyDip + axeSwing, '#FFFFFF');
      } else {
        p.capsule(16.6, 24.0 + bodyDip, 2.5, 15.6, 30.8 + bodyDip, 2.1, 'jacket');
        p.ellipse(15.6, 32.0 + bodyDip, 1.9, 1.9, 'skin');
        p.capsule(31.2, 24.0 + bodyDip, 2.5, 34.4, 27.6 + bodyDip + axeSwing * 0.6, 2.1, 'jacket');
        p.ellipse(34.6, 28.4 + bodyDip + axeSwing * 0.6, 1.9, 1.9, 'skin');
        p.capsule(34.6, 28.4 + bodyDip + axeSwing * 0.6, 1.15, 41.2, 20.8 + bodyDip + axeSwing, 1.1, 'pack');
        p.poly([
          [38.6, 17.6 + bodyDip + axeSwing],
          [44.4, 20.2 + bodyDip + axeSwing],
          [43.4, 25.4 + bodyDip + axeSwing],
          [38.2, 22.8 + bodyDip + axeSwing]
        ], 'steel');
      }
    } else if (side) {
      const armSwing = swing * (sprint ? 3.8 : 2.5);
      if (action === 'lantern') {
        p.capsule(22.8 + leanX, 24.0 + bodyDip, 2.6, 16.4 + leanX, 28.4 + bodyDip, 2.2, 'jacket');
        p.ellipse(15.8 + leanX, 29.0 + bodyDip, 2.0, 2.0, 'skin');
        // Lanterna de mão acesa
        p.rect(11.6 + leanX, 27.8 + bodyDip, 4.4, 2.4, 'steel');
        p.rect(10.6 + leanX, 27.4 + bodyDip, 1.6, 3.2, '#FFF7B8');
      } else {
        p.capsule(23.5 + leanX, 23.8 + bodyDip, 2.6, 23.5 + leanX - armSwing, 31.2 + bodyDip, 2.2, 'jacket');
        p.ellipse(23.5 + leanX - armSwing, 32.6 + bodyDip, 2.0, 2.0, 'skin');
      }
    } else {
      const armSwing = swing * (sprint ? 2.2 : 1.3);
      p.capsule(16.6, 23.8 + bodyDip, 2.6, 15.6, 31.0 + bodyDip + armSwing, 2.2, 'jacket');
      p.ellipse(15.6, 32.4 + bodyDip + armSwing, 2.0, 2.0, 'skin');
      if (action === 'lantern' && !up) {
        p.capsule(31.4, 23.8 + bodyDip, 2.6, 33.4, 29.6 + bodyDip, 2.2, 'jacket');
        p.ellipse(33.6, 30.8 + bodyDip, 2.0, 2.0, 'skin');
        p.rect(32.2, 31.4 + bodyDip, 2.8, 3.4, 'steel');
        p.rect(32.0, 34.4 + bodyDip, 3.2, 1.6, '#FFF7B8');
      } else {
        p.capsule(31.4, 23.8 + bodyDip, 2.6, 32.4, 31.0 + bodyDip - armSwing, 2.2, 'jacket');
        p.ellipse(32.4, 32.4 + bodyDip - armSwing, 2.0, 2.0, 'skin');
      }
    }

    // 5. Cabeça, cabelo castanho e boné vermelho com aba característica
    const hx = 24 + leanX;
    const hy = 15.8 + bodyDip;
    if (side) {
      p.ellipse(hx, hy, 7.8, 7.4, 'skin');
      // Cabelo castanho saindo atrás e na nuca
      p.ellipse(hx + 3.2, hy - 0.8, 5.4, 6.2, 'hair');
      p.capsule(hx + 4.4, hy + 2.8, 2.2, hx + 6.4, hy + 5.2, 1.3, 'hair');
      // Boné vermelho com painel frontal creme e aba longa para a frente
      p.ellipse(hx - 0.4, hy - 4.8, 8.6, 5.0, 'cap');
      p.ellipse(hx - 4.4, hy - 4.8, 3.0, 2.8, 'capTop');
      p.capsule(hx - 10.2, hy - 2.0, 1.4, hx - 1.6, hy - 2.6, 1.4, 'cap');
      // Olho expressivo e sorriso leve
      p.rect(hx - 4.8, hy + 0.2, 1.7, 2.7, '#2A180D');
      p.dot(hx - 4.8, hy + 0.2, '#FFFFFF');
      p.dot(hx - 7.0, hy + 2.6, '#C28A64');
      p.dot(hx - 3.6, hy + 4.6, '#8A4A3A');
    } else if (up) {
      p.ellipse(hx, hy, 8.0, 7.4, 'skin');
      p.ellipse(hx, hy + 0.2, 8.4, 7.6, 'hair');
      p.ellipse(hx, hy - 4.6, 8.8, 5.4, 'cap');
      p.rect(hx - 2.4, hy - 1.4, 4.8, 1.4, '#3B2310'); // fecho traseiro do boné
    } else {
      p.ellipse(hx, hy, 8.0, 7.4, 'skin');
      // Franja e mechas laterais castanhas
      p.ellipse(hx - 7.0, hy + 0.2, 2.2, 4.8, 'hair');
      p.ellipse(hx + 7.0, hy + 0.2, 2.2, 4.8, 'hair');
      p.poly([[hx - 6.0, hy - 2.4], [hx - 3.0, hy - 0.4], [hx - 0.6, hy - 2.4]], 'hair');
      p.poly([[hx + 0.8, hy - 2.4], [hx + 3.4, hy - 0.2], [hx + 6.0, hy - 2.4]], 'hair');
      // Boné vermelho com painel frontal creme e aba frontal
      p.ellipse(hx, hy - 5.0, 9.0, 5.2, 'cap');
      p.ellipse(hx, hy - 5.2, 4.2, 2.8, 'capTop');
      p.capsule(hx - 7.8, hy - 2.2, 1.4, hx + 7.8, hy - 2.2, 1.4, 'cap');
      // Olhos expressivos e bochechas saudáveis
      [hx - 3.6, hx + 2.4].forEach((ex) => {
        p.rect(ex, hy + 0.4, 1.7, 2.8, '#2A180D');
        p.dot(ex, hy + 0.4, '#FFFFFF');
      });
      if (action === 'discover') {
        p.rect(hx - 1.4, hy + 4.4, 2.8, 1.8, '#A63A32'); // sorriso aberto entusiasmado
      } else {
        p.rect(hx - 1.2, hy + 4.6, 2.4, 0.9, '#8A4A3A');
      }
      p.dot(hx - 5.6, hy + 3.4, '#E89B84');
      p.dot(hx + 5.4, hy + 3.4, '#E89B84');
    }

    p.outline('#1A1410');
    let cv = p.toCanvas();
    if (dir === 'right') cv = flipCanvasH(cv);
    addGroundShadow(cv, 24, 45.6, 10.8, 2.9, 0.32);
    return cv;
  }

  function getExplorerActionSprite(action, dir, frame = 0, sprint = false, stealth = false) {
    const isGrid6x4 = Boolean(explorerPngImage && explorerPngImage.naturalWidth >= 288 && explorerPngImage.naturalHeight >= 208);
    const hasPng = isGrid6x4 || Boolean(explorerPngImage && explorerPngImage.naturalWidth >= 192 && explorerPngImage.naturalHeight >= 156);
    const fIdx = isGrid6x4 ? (Math.abs(frame | 0) % 6) : (Math.abs(frame | 0) & 3);
    const key = `explorer_${hasPng ? (isGrid6x4 ? 'png6' : 'png') : 'proc'}_${action || 'walk'}_${dir}_${fIdx}_${sprint ? 1 : 0}_${stealth ? 1 : 0}`;
    if (spriteCache.has(key)) return spriteCache.get(key);

    if (hasPng) {
      const cv = makeOffscreen(48, 52);
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      const dipY = 0;

      if (isGrid6x4) {
        const row = dir === 'up' ? 1 : dir === 'right' ? 2 : dir === 'left' ? 3 : 0;
        const col = action === 'discover' ? 0 : fIdx;
        c.drawImage(explorerPngImage, col * 48, row * 52, 48, 52, 0, dipY, 48, 52);
      } else {
        const row = dir === 'up' ? 1 : (dir === 'left' || dir === 'right') ? 2 : 0;
        const col = action === 'discover' ? 0 : fIdx;
        c.save();
        if (dir === 'right') {
          c.translate(48, 0);
          c.scale(-1, 1);
        }
        c.drawImage(explorerPngImage, col * 48, row * 52, 48, 52, 0, dipY, 48, 52);
        c.restore();
      }

      // Sobreposições pixel-art nítidas para ferramentas e ações de campo (Picareta, Machado, Descoberta e Lanterna)
      const pxTool = (x, y, w, h, colHex) => {
        c.fillStyle = colHex;
        c.fillRect(Math.round(x), Math.round(y), w, h);
      };
      if (action === 'dig' || action === 'axe') {
        const swingDown = (fIdx & 1) === 1;
        const isSide = dir === 'left' || dir === 'right';
        c.save();
        if (dir === 'right') {
          c.translate(48, 0);
          c.scale(-1, 1);
        }
        const hx = isSide ? (swingDown ? 7 : 10) : 34;
        const hy = (swingDown ? 27 : 20) + dipY;
        // Cabo de madeira com contorno escuro
        pxTool(hx - 1, hy - 1, 8, 3, '#22150C');
        pxTool(hx, hy, 6, 1, '#9E683A');
        if (action === 'dig') {
          // Lâmina curva de picareta
          pxTool(hx - 3, hy - 4, 4, 8, '#1E242B');
          pxTool(hx - 2, hy - 3, 2, 6, '#B8CADE');
          pxTool(hx - 2, hy - 3, 1, 2, '#EEF7FF');
        } else {
          // Lâmina larga de machado
          pxTool(hx - 4, hy - 4, 6, 7, '#1E242B');
          pxTool(hx - 3, hy - 3, 4, 5, '#C4D4E4');
          pxTool(hx - 3, hy - 3, 1, 5, '#FFFFFF');
        }
        c.restore();
      } else if (action === 'discover') {
        // Cristal de âmbar erguido acima do Explorador
        pxTool(20, 0, 8, 8, '#3B1E08');
        pxTool(21, 1, 6, 6, '#F5A623');
        pxTool(22, 2, 3, 3, '#FFF5B8');
        pxTool(22, 2, 1, 1, '#FFFFFF');
      } else if (action === 'lantern' && dir !== 'up') {
        const lx = dir === 'left' ? 9 : dir === 'right' ? 35 : 33;
        const ly = 29 + dipY;
        pxTool(lx - 1, ly - 1, 6, 8, '#231C14');
        pxTool(lx, ly, 4, 2, '#788896');
        pxTool(lx, ly + 2, 4, 4, '#FFE47A');
        pxTool(lx + 1, ly + 3, 2, 2, '#FFFDF0');
      }

      cv._pngExplorer = true;
      cv._footY = 50;
      spriteCache.set(key, cv);
      return cv;
    }

    const cv = drawExplorerCanvas(dir, frame % 3, { action, sprint, stealth });
    spriteCache.set(key, cv);
    return cv;
  }

  // Retratos Pixel Art 56×56 do Explorador para Diálogos e HUD (neutral | happy | alert) — usa o busto 2× nítido de explorer.png quando disponível
  function getExplorerPortrait(mood = 'neutral') {
    const hasPng = Boolean(explorerPngImage && explorerPngImage.naturalWidth >= 192 && explorerPngImage.naturalHeight >= 156);
    const key = `portrait_explorer_${hasPng ? 'png' : 'proc'}_${mood}`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    if (hasPng) {
      const cv = makeOffscreen(56, 56);
      const cc = cv.getContext('2d');
      cc.imageSmoothingEnabled = false;
      cc.fillStyle = mood === 'alert' ? '#3D2220' : mood === 'happy' ? '#2A3B28' : '#25312D';
      cc.fillRect(0, 0, 56, 56);
      // Recorte 28×28 centrado na cabeça e torso superior do quadro 0 frontal -> escala inteira 2× (56×56)
      cc.drawImage(explorerPngImage, 10, 4, 28, 28, 0, 0, 56, 56);
      if (mood === 'happy') {
        cc.fillStyle = '#FFE47A';
        cc.fillRect(5, 7, 5, 1); cc.fillRect(7, 5, 1, 5);
        cc.fillRect(46, 10, 5, 1); cc.fillRect(48, 8, 1, 5);
      } else if (mood === 'alert') {
        cc.fillStyle = '#E8422C';
        cc.fillRect(45, 5, 6, 14);
        cc.fillStyle = '#FFF6D8';
        cc.fillRect(47, 7, 2, 6);
        cc.fillRect(47, 15, 2, 2);
      }
      spriteCache.set(key, cv);
      return cv;
    }
    const p = createPainter(56, 56, { cx: 28, gy: 54, seed: 42 });
    p.defFam('skin',   '#F2BE96', { hi: '#FFE0C2', sh: '#C28A64' });
    p.defFam('hair',   '#5E381E', { hi: '#8A5632', sh: '#331D0E' });
    p.defFam('cap',    '#C23A2B', { hi: '#EA5B44', sh: '#7A1F16' });
    p.defFam('capTop', '#EFE4C8', { hi: '#FFFBF0', sh: '#B8A886' });
    p.defFam('jacket', '#2D5A27', { hi: '#4E8640', sh: '#183615' });
    p.defFam('tee',    '#DFCFA8', { hi: '#F6EED2', sh: '#A8946D' });
    p.defFam('pack',   '#6B4423', { hi: '#9A683B', sh: '#3B2310' });
    p.defFam('roll',   '#C8B084', { hi: '#EDE0BC', sh: '#8A734E' });
    p.defFam('gold',   '#F59E0B', { hi: '#FFE27A', sh: '#9C5C08' });
    p.defFam('blush',  '#E88E7A', { hi: '#F5ADA0', sh: '#C96D5A' });
    p.defFam('mouth',  '#8A2B24', { hi: '#A83830', sh: '#5A1914' });
    p.defFam('tongue', '#E06B5E', { hi: '#F29285', sh: '#B84A3E' });

    // Ombros, jaqueta verde-oliva, camiseta bege, alças da mochila e rolo de dormir atrás
    p.capsule(10, 44, 4.0, 46, 44, 4.0, 'roll');
    p.ellipse(28, 52, 20, 13, 'jacket');
    p.rect(22, 42, 12, 14, 'tee');
    p.rect(14, 42, 4, 14, 'pack');
    p.rect(38, 42, 4, 14, 'pack');
    p.rect(14, 49, 4, 2, 'gold');
    p.rect(38, 49, 4, 2, 'gold');
    p.capsule(28, 44, 5.2, 28, 37, 4.8, 'skin');

    // Cabeça + orelhas + cabelo repicado
    p.ellipse(14.5, 29, 3.0, 4.2, 'skin');
    p.ellipse(41.5, 29, 3.0, 4.2, 'skin');
    p.ellipse(28, 28, 13.5, 13.2, 'skin');
    p.ellipse(15.2, 25, 3.6, 8.2, 'hair');
    p.ellipse(40.8, 25, 3.6, 8.2, 'hair');
    // Franja detalhada sob a aba do boné
    p.poly([[15, 20], [19, 25], [23, 20]], 'hair');
    p.poly([[23, 20], [28, 24], [32, 20]], 'hair');
    p.poly([[32, 20], [37, 25], [41, 20]], 'hair');

    // Boné vermelho grande e bem marcado
    p.ellipse(28, 14.2, 15.8, 8.8, 'cap');
    p.ellipse(28, 13.8, 7.6, 4.6, 'capTop');
    p.capsule(11.5, 19.6, 2.2, 44.5, 19.6, 2.2, 'cap');

    // Expressões faciais da ficha (Neutro/Determinado, Entusiasmado!, Surpreso/Alerta!)
    if (mood === 'alert') {
      // Olhos bem arregalados + sobrancelhas altas + boca em "O"
      p.rect(19, 22, 5, 1.5, '#3A2010');
      p.rect(32, 22, 5, 1.5, '#3A2010');
      [20, 32].forEach((ex) => {
        p.rect(ex, 25.5, 4.5, 5.5, '#FFFFFF');
        p.rect(ex + 1.2, 27.0, 2.2, 3.0, '#2A180D');
        p.dot(ex + 1.2, 27.0, '#FFFFFF');
      });
      p.ellipse(28, 36.2, 3.2, 3.6, 'mouth');
      p.ellipse(28, 36.8, 2.0, 2.2, 'tongue');
    } else if (mood === 'happy') {
      // Olhos brilhantes + bochechas rosadas + sorriso aberto entusiasmado
      p.rect(19, 23.2, 5, 1.4, '#3A2010');
      p.rect(32, 23.2, 5, 1.4, '#3A2010');
      [20.2, 32.2].forEach((ex) => {
        p.rect(ex, 26.2, 3.6, 4.2, '#2A180D');
        p.dot(ex + 0.5, 26.5, '#FFFFFF');
        p.dot(ex + 2.2, 29.0, '#D49456');
      });
      p.ellipse(17.5, 32.5, 2.6, 1.5, 'blush');
      p.ellipse(38.5, 32.5, 2.6, 1.5, 'blush');
      p.poly([[23, 34.4], [33, 34.4], [31.5, 38.6], [24.5, 38.6]], 'mouth');
      p.rect(24.2, 34.6, 7.6, 1.4, '#FFFFFF');
    } else {
      // Neutro / Determinado (sobrancelhas firmes + sorriso confiante)
      p.rect(19, 24.0, 5.2, 1.5, '#3A2010');
      p.rect(31.8, 24.0, 5.2, 1.5, '#3A2010');
      [20.2, 32.2].forEach((ex) => {
        p.rect(ex, 26.5, 3.4, 4.2, '#2A180D');
        p.dot(ex + 0.5, 26.8, '#FFFFFF');
      });
      p.ellipse(18.0, 32.5, 2.2, 1.2, 'blush');
      p.ellipse(38.0, 32.5, 2.2, 1.2, 'blush');
      p.rect(24.5, 35.6, 7.0, 1.4, '#7E3D2E');
      p.dot(31.4, 34.8, '#7E3D2E');
    }

    p.outline('#1A1410');
    const cv = p.toCanvas();
    const cc = cv.getContext('2d');
    // Fundo temático sutil + ícone de estado nos cantos
    cc.globalCompositeOperation = 'destination-over';
    cc.fillStyle = mood === 'alert' ? '#3D2220' : mood === 'happy' ? '#2A3B28' : '#25312D';
    cc.fillRect(0, 0, 56, 56);
    cc.globalCompositeOperation = 'source-over';
    if (mood === 'happy') {
      cc.fillStyle = '#FFE47A';
      cc.fillRect(6, 7, 5, 1); cc.fillRect(8, 5, 1, 5);
      cc.fillRect(46, 10, 5, 1); cc.fillRect(48, 8, 1, 5);
    } else if (mood === 'alert') {
      cc.fillStyle = '#E8422C';
      cc.fillRect(45, 5, 6, 14);
      cc.fillStyle = '#FFF6D8';
      cc.fillRect(47, 7, 2, 6);
      cc.fillRect(47, 15, 2, 2);
    }
    spriteCache.set(key, cv);
    return cv;
  }

  function getCharacterSprite(style, dir, frame = 0) {
    if (style === 'player') return getExplorerActionSprite(null, dir, frame, false);
    const npcFile = NPC_STYLE_TO_FILE[style];
    const npcImg = npcFile ? npcPngImages.get(npcFile) : null;
    if (npcImg) {
      // Folha 384×52 (8 quadros de 48×52 alinhados pelos pés em y=50): 0..1 baixo, 2..3 cima, 4..5 esq, 6..7 dir
      const dirBase = dir === 'up' ? 2 : dir === 'left' ? 4 : dir === 'right' ? 6 : 0;
      const col = dirBase + (Math.abs(frame | 0) & 1);
      const key = `char_png_${npcFile}_c${col}`;
      if (spriteCache.has(key)) return spriteCache.get(key);
      const cv = makeOffscreen(48, 52);
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(npcImg, col * 48, 0, 48, 52, 0, 0, 48, 52);
      cv._pngNpc = true;
      cv._footY = 50;
      spriteCache.set(key, cv);
      return cv;
    }
    const key = `char_${style}_${dir}_${frame}`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const cv = drawCharacterCanvas(style, dir, frame);
    spriteCache.set(key, cv);
    return cv;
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
      seed: 101, base: '#619234',
      patches: ['#6B9D3C', '#57872D', '#73A442', '#528028'],
      blades: ['#467324', '#507F2A', '#79AB46', '#8EBC56'],
      bladeN: 11, patchN: 6, pebble: false, flowers: true, clovers: true
    },
    swamp: {
      seed: 155, base: '#315D43',
      patches: ['#2A533B', '#39684B', '#264C36'],
      blades: ['#214530', '#447654', '#5B8D63'],
      bladeN: 10, patchN: 6, pebble: false, puddles: true
    },
    plateau: {
      seed: 202, base: '#BD864D',
      patches: ['#C69056', '#B17A42', '#CE9A60', '#A7723C'],
      blades: ['#966232', '#D4A870', '#87572B'],
      bladeN: 6, patchN: 6, pebble: false, flowers: false, rockySoil: true
    },
    forest: {
      seed: 255, base: '#2F5B28',
      patches: ['#285022', '#37662E', '#244A1F'],
      blades: ['#1F421A', '#447834', '#5D9141'],
      bladeN: 12, patchN: 6, pebble: false, fallenLeaves: true, clovers: true
    },
    basalt: {
      seed: 303, base: '#35303A',
      patches: ['#3E3844', '#2D2932', '#443E4B'],
      blades: ['#25212A', '#4D4655', '#5C463E'],
      bladeN: 6, patchN: 6, pebble: false, flowers: false, embers: true
    },
    sanctuary: {
      seed: 365, base: '#52944B',
      patches: ['#5DA055', '#498843', '#66A85D'],
      blades: ['#3C7438', '#74B464', '#94C974'],
      bladeN: 10, patchN: 6, pebble: false, sacredFlowers: true
    },
    dirt: {
      seed: 404, base: '#B68047',
      patches: ['#C08B52', '#AA753D', '#C9955B'],
      blades: ['#926130', '#CCA068', '#835629'],
      bladeN: 6, patchN: 6, pebble: false, flowers: false
    },
    sand: {
      seed: 465, base: '#D7AB60',
      patches: ['#E0B76E', '#CCA055', '#E5C07B'],
      blades: ['#B88B44', '#EAD092', '#A87D3B'],
      bladeN: 5, patchN: 5, pebble: false, flowers: false
    },
    snow: {
      seed: 525, base: '#DCECF5',
      patches: ['#E5F2F9', '#D1E4F0', '#ECF6FB'],
      blades: ['#BFD7E7', '#F2FAFF', '#B2CDE0'],
      bladeN: 6, patchN: 6, pebble: false, flowers: false
    }
  };

  function paintSoil(c, th, v) {
    const rng = mulberry32(th.seed + v * 977);
    c.fillStyle = th.base;
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    for (let i = 0; i < th.patchN; i++) {
      c.fillStyle = pick(rng, th.patches);
      // Manchas largas e suaves de baixo contraste para acalmar a leitura do terreno
      const px = (rng() * 32) | 0;
      const py = (rng() * 32) | 0;
      const pw = 7 + ((rng() * 8) | 0);
      const ph = 5 + ((rng() * 5) | 0);
      wrapRect(c, px, py, pw, ph);
      wrapRect(c, px + 2, py - 1, Math.max(3, pw - 4), ph + 2);
    }
    if (th.rockySoil) {
      // Poucos grãos discretos e fissura suave no platô/cânion
      for (let i = 0; i < 4; i++) {
        c.fillStyle = pick(rng, th.blades);
        wrapRect(c, (rng() * 32) | 0, (rng() * 32) | 0, 2, 1);
      }
      if (v === 0) {
        c.fillStyle = 'rgba(115, 74, 40, 0.34)';
        const cx = 8 + ((rng() * 12) | 0);
        const cy = 8 + ((rng() * 12) | 0);
        wrapRect(c, cx, cy, 3, 1);
        wrapRect(c, cx + 3, cy + 1, 2, 1);
      }
    }
    if (th.puddles && v === 0) {
      c.fillStyle = '#295149';
      wrapRect(c, 9, 12, 8, 4);
      c.fillStyle = '#4E827B';
      wrapRect(c, 11, 13, 4, 1);
    }
    // Folhas de grama discretas e esparsas para destacar personagens e dinossauros
    for (let i = 0; i < th.bladeN; i++) {
      const x = (rng() * 32) | 0;
      const y = (rng() * 32) | 0;
      const h = 1 + ((rng() * 2.4) | 0);
      c.fillStyle = pick(rng, th.blades);
      wrapRect(c, x, y, 1, h);
      if (rng() < 0.28) wrapRect(c, x + (rng() < 0.5 ? -1 : 1), y, 1, Math.max(1, h - 1));
    }
    // Micro-trevo ocasional muito discreto apenas em v===0
    if (th.clovers && v === 0) {
      const tx = 8 + ((rng() * 14) | 0);
      const ty = 8 + ((rng() * 14) | 0);
      c.fillStyle = '#4C7A32';
      c.fillRect(tx, ty, 2, 1);
      c.fillStyle = '#8FB052';
      c.fillRect(tx + 1, ty, 1, 1);
    }
    if (th.flowers && v === 0) {
      c.fillStyle = '#F2EECA'; c.fillRect(10, 20, 2, 1);
      c.fillStyle = '#DFC96B'; c.fillRect(11, 20, 1, 1);
    }
    if (th.fallenLeaves && v === 0) {
      c.fillStyle = '#9D6834'; c.fillRect(9, 18, 2, 1);
    }
    if (th.sacredFlowers && v === 0) {
      c.fillStyle = '#84DDD6'; c.fillRect(11, 15, 2, 1);
      c.fillStyle = '#E8CF76'; c.fillRect(21, 22, 1, 1);
    }
    if (th.embers && v === 0) {
      c.fillStyle = '#9B4622'; wrapRect(c, 12, 19, 2, 1);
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

  // Água cristalina profunda de rio/lago (azul-oceano vibrante e nítido, sem aspecto lavado)
  function paintWater(c, v, frame) {
    const rng = mulberry32(720 + v * 43);
    for (let y = 0; y < 32; y += 2) {
      c.fillStyle = mixHex('#165E8A', '#2076A8', (y / 32) * 0.72);
      c.fillRect(0, y, 32, 2);
    }
    // Faixas orgânicas amplas e suaves de profundidade
    c.fillStyle = 'rgba(8, 36, 58, 0.24)';
    for (let i = 0; i < 2; i++) wrapRect(c, (rng() * 32) | 0, (rng() * 32) | 0, 12 + ((rng() * 8) | 0), 4 + ((rng() * 3) | 0));
    // Correnteza longa e limpa em contraste suave
    const sh = frame ? 5 : 0;
    for (let i = 0; i < 2; i++) {
      const x = (((rng() * 32) | 0) + sh) % 32;
      const y = 7 + i * 14 + ((rng() * 2) | 0);
      c.fillStyle = 'rgba(98, 206, 232, 0.44)';
      wrapRect(c, x, y, 10 + ((rng() * 6) | 0), 1);
      c.fillStyle = 'rgba(222, 250, 255, 0.56)';
      wrapRect(c, x + 3, y, 4, 1);
    }
  }

  // Água escura profunda do Pântano com reflexos esmeralda suaves e limpos
  function paintSwampWater(c, v, frame) {
    const rng = mulberry32(760 + v * 41);
    for (let y = 0; y < 32; y += 2) {
      c.fillStyle = mixHex('#133938', '#22544E', (y / 32) * 0.68);
      c.fillRect(0, y, 32, 2);
    }
    const sh = frame ? 5 : 0;
    c.fillStyle = 'rgba(84, 152, 140, 0.34)';
    for (let i = 0; i < 2; i++) {
      wrapRect(c, (((rng() * 32) | 0) + sh) % 32, 8 + i * 13, 10, 1);
    }
  }

  // Vau raso atravessável em azul-turquesa vivo e translúcido (zero aspecto lavado)
  function paintShallowWater(c, v, frame) {
    const rng = mulberry32(820 + v * 37);
    for (let y = 0; y < 32; y += 2) {
      c.fillStyle = mixHex('#32B4CA', '#4FCDE0', (y / 32) * 0.68);
      c.fillRect(0, y, 32, 2);
    }
    // Fundo arenoso dourado muito sutil visível sob a água rasa
    c.fillStyle = 'rgba(232, 212, 160, 0.14)';
    for (let i = 0; i < 2; i++) {
      wrapRect(c, (rng() * 24) | 0, (rng() * 24) | 0, 10 + ((rng() * 8) | 0), 5 + ((rng() * 4) | 0));
    }
    // Ondinhas longas e nítidas
    const sh = frame ? 5 : 0;
    c.fillStyle = 'rgba(242, 254, 255, 0.56)';
    for (let i = 0; i < 2; i++) {
      wrapRect(c, (((rng() * 32) | 0) + sh) % 32, 8 + i * 14, 8, 1);
    }
  }

  // Água rasa esverdeada translúcida do Pântano (limpa e suave)
  function paintShallowSwampWater(c, v, frame) {
    const rng = mulberry32(842 + v * 41);
    for (let y = 0; y < 32; y += 2) {
      c.fillStyle = mixHex('#387F6E', '#529D83', (y / 32) * 0.65);
      c.fillRect(0, y, 32, 2);
    }
    c.fillStyle = 'rgba(138, 178, 116, 0.16)';
    for (let i = 0; i < 2; i++) {
      wrapRect(c, (rng() * 24) | 0, (rng() * 24) | 0, 10 + ((rng() * 6) | 0), 4 + ((rng() * 4) | 0));
    }
    const sh = frame ? 4 : 0;
    c.fillStyle = 'rgba(196, 238, 214, 0.34)';
    for (let i = 0; i < 2; i++) {
      wrapRect(c, (((rng() * 32) | 0) + sh) % 32, 9 + i * 13, 8, 1);
    }
  }

  function paintLava(c, v, frame) {
    const phase = frame ? Math.PI * 0.58 : 0;
    const vOff = v * 1.15;
    const twoPi = Math.PI * 2;
    // Campo térmico contínuo periódicamente em 32×32 (sem costura entre tiles adjacentes)
    for (let y = 0; y < 32; y += 2) {
      const ny = (y / 32) * twoPi;
      for (let x = 0; x < 32; x += 2) {
        const nx = (x / 32) * twoPi;
        const w1 = Math.sin(nx + ny + phase + vOff);
        const w2 = Math.cos(nx * 2 - ny + phase * 0.65 - vOff * 0.5);
        const w3 = Math.sin(ny * 2 - nx - phase * 0.45 + vOff * 0.8);
        const heat = w1 * 0.46 + w2 * 0.32 + w3 * 0.22;
        if (heat < -0.60) c.fillStyle = '#331717';
        else if (heat < -0.44) c.fillStyle = '#5B2016';
        else if (heat < -0.14) c.fillStyle = '#992312';
        else if (heat < 0.28) c.fillStyle = '#CC3D16';
        else if (heat < 0.60) c.fillStyle = '#F27920';
        else if (heat < 0.80) c.fillStyle = '#FFBD3E';
        else c.fillStyle = '#FFF1A6';
        c.fillRect(x, y, 2, 2);
      }
    }
    // Pequenas ilhas arredondadas de crosta vulcânica flutuante (evita blocos quadrados grandes)
    const rng = mulberry32(940 + v * 31);
    for (let i = 0; i < 2; i++) {
      const ix = (((rng() * 26) | 0) + (frame ? 2 : 0)) % 28;
      const iy = ((rng() * 26) | 0);
      c.fillStyle = '#6E2416';
      wrapRect(c, ix, iy, 5, 3);
      wrapRect(c, ix + 1, iy - 1, 3, 5);
      c.fillStyle = '#2A1415';
      wrapRect(c, ix + 1, iy, 3, 3);
    }
    // Bolhas incandescentes suaves alternando entre os dois quadros
    const bubbles = frame
      ? [[6, 10], [21, 24], [15, 5]]
      : [[8, 9], [19, 25], [14, 7]];
    for (let i = 0; i < bubbles.length; i++) {
      const bx = (bubbles[i][0] + v * 7) % 30;
      const by = (bubbles[i][1] + v * 5) % 30;
      c.fillStyle = '#FFBD3E';
      wrapRect(c, bx, by, 3, 2);
      c.fillStyle = '#FFF6BE';
      wrapRect(c, bx + 1, by, 1, 1);
    }
  }

  // Lago/rio congelado da Tundra Nevada: base uniforme, estática e 100% seamless (micro-detalhes em coordenadas de mundo no bakeChunkCanvas)
  function paintIce(c) {
    c.fillStyle = '#89CBE0';
    c.fillRect(0, 0, 32, 32);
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

  const ANIMATED_GROUND = new Set();
  const tileCache = new Map();

  /* ========================================================================
     Etapa 4: Terrenos Sem Emendas, Transições, Penhascos e Escadas PNG
     (assets/sprites/terrain/*.png — pré-processados em tileCache a 1:1)
     ======================================================================== */
  const terrainRefAvgCache = new Map();
  function getTerrainRefAvg(refName) {
    if (!refName) return null;
    if (terrainRefAvgCache.has(refName)) return terrainRefAvgCache.get(refName);
    const refImg = terrainPngImages.get(refName);
    if (!refImg) return null;
    const rc = makeOffscreen(TILE_SIZE, TILE_SIZE).getContext('2d', { willReadFrequently: true });
    rc.imageSmoothingEnabled = false;
    rc.drawImage(refImg, 0, 0, TILE_SIZE, TILE_SIZE);
    const rd = rc.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    for (let i = 0; i < rd.length; i += 4) {
      if (rd[i + 3] < 32) continue;
      sr += rd[i]; sg += rd[i + 1]; sb += rd[i + 2]; cnt++;
    }
    const avg = cnt > 0 ? [sr / cnt, sg / cnt, sb / cnt] : null;
    terrainRefAvgCache.set(refName, avg);
    return avg;
  }

  function makeSeamlessTerrainTile(name, opts = {}) {
    const refName = opts.matchRef || '';
    const borderBlend = opts.borderBlend ?? 0;
    const borderBlendWeight = opts.borderBlendWeight ?? 0.48;
    const contrastSoften = opts.contrastSoften ?? 0;
    const flatOpt = opts.flattenGrad !== undefined ? opts.flattenGrad : (name === 'tile_water' ? 0.78 : 0.62);
    const spanOpt = opts.seamlessSpan ?? 3;
    const cacheKey = `ter_base_${name}_${opts.pureCenter || 0}_${opts.mode || 'raw'}_${refName}_${borderBlend}_${Math.round(borderBlendWeight * 100)}_${Math.round(contrastSoften * 100)}_${Math.round(flatOpt * 100)}_${spanOpt}`;
    if (tileCache.has(cacheKey)) return tileCache.get(cacheKey);
    const img = terrainPngImages.get(name);
    if (!img) return null;
    const w = TILE_SIZE;
    const h = TILE_SIZE;
    const srcCv = makeOffscreen(w, h);
    const sc = srcCv.getContext('2d', { willReadFrequently: true });
    sc.imageSmoothingEnabled = false;
    if (opts.pureCenter) {
      // Extrai o miolo puro de terra/água sem cantos de grama/margem e reamostra de forma pixel-art nítida
      const pad = opts.pureCenter;
      const tmp = makeOffscreen(w - pad * 2, h - pad * 2);
      const tc = tmp.getContext('2d', { willReadFrequently: true });
      tc.imageSmoothingEnabled = false;
      tc.drawImage(img, pad, pad, w - pad * 2, h - pad * 2, 0, 0, w - pad * 2, h - pad * 2);
      const crisp = crispResample(tmp, w, h);
      sc.drawImage(crisp, 0, 0);
    } else {
      sc.drawImage(img, 0, 0, w, h);
    }

    const imgData = sc.getImageData(0, 0, w, h);
    const d = imgData.data;

    // 0. Equalização da média RGB com o tile de referência (elimina quadrados escuros/claros entre variantes)
    if (refName) {
      const refAvg = getTerrainRefAvg(refName);
      if (refAvg) {
        let cr = 0, cg = 0, cb = 0, cCnt = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 32) continue;
          cr += d[i]; cg += d[i + 1]; cb += d[i + 2]; cCnt++;
        }
        if (cCnt > 0) {
          const dr = refAvg[0] - (cr / cCnt);
          const dg = refAvg[1] - (cg / cCnt);
          const db = refAvg[2] - (cb / cCnt);
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 32) continue;
            d[i]     = Math.max(0, Math.min(255, Math.round(d[i] + dr)));
            d[i + 1] = Math.max(0, Math.min(255, Math.round(d[i + 1] + dg)));
            d[i + 2] = Math.max(0, Math.min(255, Math.round(d[i + 2] + db)));
          }
        }
      }
    }

    // 1. Nivelamento suave de gradiente de baixa frequência (linhas/colunas) para permitir espelhamento flipX/flipY 100% sem xadrez
    const flatStrength = flatOpt;
    if (flatStrength > 0) {
      let totR = 0, totG = 0, totB = 0;
      const rowR = new Float32Array(h), rowG = new Float32Array(h), rowB = new Float32Array(h);
      const colR = new Float32Array(w), colG = new Float32Array(w), colB = new Float32Array(w);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          totR += d[i]; totG += d[i + 1]; totB += d[i + 2];
          rowR[y] += d[i]; rowG[y] += d[i + 1]; rowB[y] += d[i + 2];
          colR[x] += d[i]; colG[x] += d[i + 1]; colB[x] += d[i + 2];
        }
      }
      const nPx = w * h;
      const mR = totR / nPx, mG = totG / nPx, mB = totB / nPx;
      // Suaviza médias por janela de 5px antes de subtrair a deriva macro
      const smooth1D = (arr, len, div) => {
        const out = new Float32Array(len);
        for (let k = 0; k < len; k++) {
          let s = 0;
          for (let j = -2; j <= 2; j++) s += arr[(k + j + len) % len] / div;
          out[k] = s / 5;
        }
        return out;
      };
      const sRR = smooth1D(rowR, h, w), sRG = smooth1D(rowG, h, w), sRB = smooth1D(rowB, h, w);
      const sCR = smooth1D(colR, w, h), sCG = smooth1D(colG, w, h), sCB = smooth1D(colB, w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const dR = ((sRR[y] - mR) + (sCR[x] - mR)) * flatStrength;
          const dG = ((sRG[y] - mG) + (sCG[x] - mG)) * flatStrength;
          const dB = ((sRB[y] - mB) + (sCB[x] - mB)) * flatStrength;
          d[i]     = Math.max(0, Math.min(255, Math.round(d[i] - dR)));
          d[i + 1] = Math.max(0, Math.min(255, Math.round(d[i + 1] - dG)));
          d[i + 2] = Math.max(0, Math.min(255, Math.round(d[i + 2] - dB)));
        }
      }
    }

    // 2. Equalização suave de borda toroidal (últimos 3–4px de cada lado) para eliminar qualquer costura 1px em grade 16×16
    const copy = new Uint8ClampedArray(d);
    const pxAt = (x, y) => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return (wy * w + wx) * 4;
    };
    const span = spanOpt;
    if (span > 0) {
      for (let y = 0; y < h; y++) {
        for (let k = 0; k < span; k++) {
          const wMix = (span - k) / (span * 2 + 1);
          const iL = (y * w + k) * 4;
          const iR = (y * w + (w - 1 - k)) * 4;
          const oppL = pxAt(k - 1, y);
          const oppR = pxAt(w - k, y);
          for (let ch = 0; ch < 3; ch++) {
            d[iL + ch] = Math.round(copy[iL + ch] * (1 - wMix) + copy[oppL + ch] * wMix);
            d[iR + ch] = Math.round(copy[iR + ch] * (1 - wMix) + copy[oppR + ch] * wMix);
          }
        }
      }
      const copyH = new Uint8ClampedArray(d);
      for (let x = 0; x < w; x++) {
        for (let k = 0; k < span; k++) {
          const wMix = (span - k) / (span * 2 + 1);
          const iT = (k * w + x) * 4;
          const iB = ((h - 1 - k) * w + x) * 4;
          const oppT = ((h - 1) * w + x) * 4;
          const oppB = x * 4;
          for (let ch = 0; ch < 3; ch++) {
            d[iT + ch] = Math.round(copyH[iT + ch] * (1 - wMix) + copyH[oppT + ch] * wMix);
            d[iB + ch] = Math.round(copyH[iB + ch] * (1 - wMix) + copyH[oppB + ch] * wMix);
          }
        }
      }
    }

    // 2b. Suavização opcional de contraste + feather nas bordas externas em direção à média RGB final (zera costuras entre variantes adjacentes)
    if (borderBlend > 0 || contrastSoften > 0) {
      let aR = 0, aG = 0, aB = 0, aCnt = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 32) continue;
        aR += d[i]; aG += d[i + 1]; aB += d[i + 2]; aCnt++;
      }
      if (aCnt > 0) {
        const avgR = aR / aCnt, avgG = aG / aCnt, avgB = aB / aCnt;
        if (contrastSoften > 0) {
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 32) continue;
            d[i]     = Math.round(d[i] * (1 - contrastSoften) + avgR * contrastSoften);
            d[i + 1] = Math.round(d[i + 1] * (1 - contrastSoften) + avgG * contrastSoften);
            d[i + 2] = Math.round(d[i + 2] * (1 - contrastSoften) + avgB * contrastSoften);
          }
        }
        if (borderBlend > 0) {
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const dEdge = Math.min(x, y, (w - 1) - x, (h - 1) - y);
              if (dEdge >= borderBlend) continue;
              const i = (y * w + x) * 4;
              if (d[i + 3] < 32) continue;
              const wB = ((borderBlend - dEdge) / borderBlend) * borderBlendWeight;
              d[i]     = Math.round(d[i] * (1 - wB) + avgR * wB);
              d[i + 1] = Math.round(d[i + 1] * (1 - wB) + avgG * wB);
              d[i + 2] = Math.round(d[i + 2] * (1 - wB) + avgB * wB);
            }
          }
        }
      }
    }

    // Adaptações harmônicas de paleta por bioma mantendo os pixels e grãos originais de terrenos.jpeg
    const mode = opts.mode || 'raw';
    if (mode !== 'raw') {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 32) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (mode === 'forest_grass') {
          d[i]     = Math.min(255, Math.max(18, Math.round(r * 0.75 + 6)));
          d[i + 1] = Math.min(255, Math.max(32, Math.round(g * 0.86 + 6)));
          d[i + 2] = Math.min(255, Math.max(18, Math.round(b * 0.77 + 4)));
        } else if (mode === 'sanctuary_grass') {
          d[i]     = Math.max(18, Math.round(r * 0.76));
          d[i + 1] = Math.min(255, Math.round(g * 0.98 + 8));
          d[i + 2] = Math.min(255, Math.round(b * 0.96 + 14));
        } else if (mode === 'canyon_soil') {
          d[i]     = Math.min(255, Math.round(r * 1.04 + 6));
          d[i + 1] = Math.max(24, Math.round(g * 0.88));
          d[i + 2] = Math.max(16, Math.round(b * 0.76));
        } else if (mode === 'shallow_water') {
          d[i]     = Math.min(255, Math.round(r * 1.16 + 18));
          d[i + 1] = Math.min(255, Math.round(g * 1.28 + 34));
          d[i + 2] = Math.min(255, Math.round(b * 1.18 + 26));
        } else if (mode === 'swamp_deep') {
          d[i]     = Math.max(10, Math.round(r * 0.58));
          d[i + 1] = Math.max(26, Math.round(g * 0.84 + 8));
          d[i + 2] = Math.max(22, Math.round(b * 0.62));
        } else if (mode === 'swamp_shallow') {
          d[i]     = Math.max(18, Math.round(r * 0.82 + 8));
          d[i + 1] = Math.min(255, Math.round(g * 1.06 + 20));
          d[i + 2] = Math.max(30, Math.round(b * 0.78 + 8));
        }
      }
    }

    sc.putImageData(imgData, 0, 0);
    tileCache.set(cacheKey, srcCv);
    return srcCv;
  }

  // Desenha o tile base 32×32 com espelhamento horizontal e/ou vertical determinístico por hash (v bits 2 e 3) para eliminar repetição visual
  function drawSeamlessVariant(c, baseCv, v = 0, allowFlipH = true, allowFlipV = true) {
    c.imageSmoothingEnabled = false;
    const flipX = allowFlipH && Boolean((v | 0) & 4);
    const flipY = allowFlipV && Boolean((v | 0) & 8);
    if (!flipX && !flipY) {
      c.drawImage(baseCv, 0, 0);
      return;
    }
    c.save();
    c.translate(flipX ? TILE_SIZE : 0, flipY ? TILE_SIZE : 0);
    c.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    c.drawImage(baseCv, 0, 0);
    c.restore();
  }

  // Adiciona micro-variações determinísticas pixel-art (4 variantes sutis × 4 espelhamentos = 16 combinações em tileCache)
  // quebrando o efeito grade em Grama, Areia/Terra e Neve sem custar FPS em tempo de execução
  function paintTerrainMicroVariant(c, kind, v = 0) {
    const varIdx = (v | 0) & 3;
    const sub = ((v | 0) >>> 2) & 3;
    const rng = mulberry32((9419 + kind.length * 313 + (v | 0) * 977) >>> 0);
    const rx = (min, max) => min + ((rng() * (max - min + 1)) | 0);

    if (kind === 'grass' || kind === 'forest_grass' || kind === 'sanctuary_grass') {
      const isForest = kind === 'forest_grass';
      const bladeDark = isForest ? '#22461E' : '#4C742B';
      const bladeMid  = isForest ? '#386B2E' : '#65943B';
      const bladeHi   = isForest ? '#649E48' : '#9DC258';
      const mossSh    = isForest ? 'rgba(14, 30, 14, 0.26)' : 'rgba(38, 62, 22, 0.20)';
      const patchLt   = isForest ? 'rgba(92, 148, 70, 0.11)' : 'rgba(166, 206, 92, 0.11)';
      const patchDk   = isForest ? 'rgba(14, 32, 14, 0.12)' : 'rgba(44, 72, 22, 0.11)';
      const grainLt   = isForest ? 'rgba(104, 158, 76, 0.24)' : 'rgba(168, 206, 96, 0.24)';
      const grainDk   = isForest ? 'rgba(20, 44, 18, 0.28)' : 'rgba(54, 84, 28, 0.22)';

      // Pequenas manchas suaves de variação de tom (>=4px das bordas para manter costura zero)
      for (let p = 0; p < 2 + (varIdx & 1); p++) {
        const px0 = rx(4, 23), py0 = rx(4, 24);
        const pw0 = 3 + (p & 1);
        c.fillStyle = (p & 1) === 0 ? patchLt : patchDk;
        c.fillRect(px0, py0, pw0, 2);
      }

      // Grãos discretos de folhagem/solo (>=4px das bordas)
      const grainCount = 5 + (varIdx % 3);
      for (let g = 0; g < grainCount; g++) {
        const gx = rx(4, 26), gy = rx(4, 26);
        c.fillStyle = (g & 1) === 0 ? grainDk : grainLt;
        c.fillRect(gx, gy, (g === 0) ? 2 : 1, 1);
      }

      // Pontinhos discretos de musgo/sombra (>=4px das bordas)
      for (let m = 0; m < 2 + (varIdx & 1); m++) {
        const mx = rx(5, 25), my = rx(5, 25);
        c.fillStyle = mossSh;
        c.fillRect(mx, my, 2, 1);
        if (m === 0) c.fillRect(mx + 1, my + 1, 1, 1);
      }

      // 2 a 3 micro-tufos curtos de capim com 2 formatos sutis (>=4px das bordas)
      const tuftCount = 2 + ((varIdx + sub) & 1);
      for (let t = 0; t < tuftCount; t++) {
        const tx = rx(5, 24), ty = rx(6, 25);
        if ((t + varIdx) & 1) {
          c.fillStyle = bladeDark;
          c.fillRect(tx, ty, 3, 1);
          c.fillStyle = bladeMid;
          c.fillRect(tx, ty - 1, 1, 1);
          c.fillRect(tx + 2, ty - 1, 1, 1);
          c.fillStyle = bladeHi;
          c.fillRect(tx + 1, ty - 2, 1, 2);
        } else {
          c.fillStyle = bladeDark;
          c.fillRect(tx, ty, 2, 1);
          c.fillStyle = bladeMid;
          c.fillRect(tx, ty - 1, 1, 1);
          c.fillStyle = bladeHi;
          c.fillRect(tx + 1, ty - 1, 1, 1);
        }
      }

      // Florzinhas miúdas esparsas apenas em parte das variantes (varIdx === 2 e sub par na pradaria/santuário)
      if (!isForest && varIdx === 2 && (sub & 1) === 0) {
        const fx = rx(6, 24), fy = rx(6, 24);
        c.fillStyle = bladeDark;
        c.fillRect(fx, fy + 1, 1, 1);
        c.fillStyle = sub === 0 ? '#F6E27A' : '#F4F0E2';
        c.fillRect(fx, fy, 2, 1);
        c.fillRect(fx + 1, fy - 1, 1, 1);
      }
    } else if (kind === 'sand' || kind === 'dirt' || kind === 'canyon') {
      const isSand = kind === 'sand';
      const isCanyon = kind === 'canyon';
      const ripSh = isSand ? 'rgba(176, 142, 88, 0.34)' : isCanyon ? 'rgba(110, 68, 38, 0.32)' : 'rgba(104, 82, 48, 0.30)';
      const ripHi = isSand ? 'rgba(255, 238, 192, 0.38)' : 'rgba(228, 198, 146, 0.28)';
      const pebDark = isSand ? '#A68858' : isCanyon ? '#6E462A' : '#6C5A3C';
      const pebHi   = isSand ? '#FFF0C6' : '#D6BE94';

      // Ondulações suaves de vento na areia / marcas de solo na terra (afastadas >=5px das bordas)
      if (varIdx === 1 || varIdx === 3) {
        const wx = rx(5, 18), wy = rx(6, 24);
        const wLen = 5 + (sub & 1) * 2;
        c.fillStyle = ripSh;
        c.fillRect(wx, wy, wLen, 1);
        c.fillRect(wx + 2, wy + 1, wLen - 2, 1);
        c.fillStyle = ripHi;
        c.fillRect(wx + 1, wy - 1, wLen - 1, 1);
      }

      // Rachadura leve ressecada em terra/cânion ou ondulação extra na areia (varIdx === 2)
      if (varIdx === 2) {
        const cx0 = rx(6, 20), cy0 = rx(6, 22);
        c.fillStyle = ripSh;
        c.fillRect(cx0, cy0, 2, 1);
        c.fillRect(cx0 + 2, cy0 + 1, 2, 1);
        c.fillRect(cx0 + 3, cy0 + 2, 2, 1);
      }

      // Pequenas pedrinhas naturais (1 a 2 por variante, >=5px das bordas)
      const pebCount = varIdx === 3 ? 2 : 1;
      for (let p = 0; p < pebCount; p++) {
        const px = rx(5, 24), py = rx(5, 24);
        c.fillStyle = pebDark;
        c.fillRect(px, py, 2, 2);
        c.fillStyle = pebHi;
        c.fillRect(px, py, 1, 1);
      }
    } else if (kind === 'snow') {
      // Marcas e ondulações suaves de vento na neve (afastadas >=6px das bordas para zero costura)
      const wx = rx(6, 17), wy = rx(7, 23);
      c.fillStyle = 'rgba(154, 188, 212, 0.36)';
      c.fillRect(wx, wy, 7, 1);
      c.fillRect(wx + 2, wy + 1, 4, 1);
      c.fillStyle = 'rgba(255, 255, 255, 0.62)';
      c.fillRect(wx + 1, wy - 1, 6, 1);

      if (varIdx === 1 || varIdx === 0) {
        // Pequeno montinho de neve acumulada (crista branca + base azul-gelo suave)
        const mx = rx(6, 19), my = rx(7, 22);
        c.fillStyle = 'rgba(146, 180, 206, 0.42)';
        c.fillRect(mx, my + 1, 6, 2);
        c.fillStyle = '#F7FCFF';
        c.fillRect(mx + 1, my - 1, 4, 2);
        c.fillRect(mx, my, 6, 1);
      } else if (varIdx === 2 && (sub & 1) === 0) {
        // Pedrinha fria semi-coberta saindo da neve
        const px = rx(6, 22), py = rx(6, 22);
        c.fillStyle = '#5D7386';
        c.fillRect(px, py, 3, 2);
        c.fillStyle = '#9EB6C8';
        c.fillRect(px, py, 2, 1);
        c.fillStyle = '#F4FBFF';
        c.fillRect(px + 1, py - 1, 2, 1);
      } else if (varIdx === 3 && (sub & 1) === 1) {
        // Tufinho seco gelado despontando da neve
        const tx = rx(6, 22), ty = rx(7, 22);
        c.fillStyle = '#6A726C';
        c.fillRect(tx, ty, 3, 1);
        c.fillRect(tx, ty - 1, 1, 1);
        c.fillRect(tx + 2, ty - 1, 1, 1);
        c.fillStyle = '#DCECF6';
        c.fillRect(tx + 1, ty - 2, 1, 1);
      }
    } else if (kind === 'volcanic') {
    }
  }

// Adapta peças de penhasco e escadas de pedra de terrenos.jpeg à paleta de cada bioma (Cânion, Neve, Vulcânico, Floresta)
  function recolorTerrainPieceCanvas(cv, biomeKey) {
    if (!biomeKey || biomeKey === 'meadow' || biomeKey === 'camp' || biomeKey === 'valley') return cv;
    const c = cv.getContext('2d', { willReadFrequently: true });
    const imgData = c.getImageData(0, 0, cv.width, cv.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 24) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const isGreen = g > r + 10 && g > b + 16;
      if (biomeKey === 'forest') {
        if (isGreen) {
          d[i]     = Math.max(12, Math.round(r * 0.58));
          d[i + 1] = Math.max(24, Math.round(g * 0.74));
          d[i + 2] = Math.max(14, Math.round(b * 0.66));
        } else {
          d[i]     = Math.max(14, Math.round(r * 0.78));
          d[i + 1] = Math.max(14, Math.round(g * 0.78));
          d[i + 2] = Math.min(255, Math.round(b * 0.86 + 6));
        }
      } else if (biomeKey === 'canyon') {
        if (isGreen) {
          // Converte grama de topo em arenito/ocre quente do Cânion
          d[i]     = Math.min(255, Math.round(lum * 1.24 + 28));
          d[i + 1] = Math.min(255, Math.round(lum * 0.94 + 14));
          d[i + 2] = Math.min(255, Math.round(lum * 0.62 + 6));
        } else {
          d[i]     = Math.min(255, Math.round(r * 1.12 + 10));
          d[i + 1] = Math.min(255, Math.round(g * 0.95 + 2));
          d[i + 2] = Math.max(12, Math.round(b * 0.76));
        }
      } else if (biomeKey === 'snow') {
        if (isGreen) {
          // Cobertura de neve fria no topo do penhasco/escada
          d[i]     = Math.min(255, Math.round(176 + lum * 0.52));
          d[i + 1] = Math.min(255, Math.round(198 + lum * 0.44));
          d[i + 2] = Math.min(255, Math.round(214 + lum * 0.36));
        } else {
          // Rocha glacial azul-acinzentada
          d[i]     = Math.min(255, Math.round(lum * 0.78 + 14));
          d[i + 1] = Math.min(255, Math.round(lum * 0.94 + 22));
          d[i + 2] = Math.min(255, Math.round(lum * 1.12 + 34));
        }
      } else if (biomeKey === 'volcano') {
        // Basalto vulcânico escuro
        const vLum = lum * 0.54;
        d[i]     = Math.min(255, Math.round(vLum + 14));
        d[i + 1] = Math.min(255, Math.round(vLum + 11));
        d[i + 2] = Math.min(255, Math.round(vLum + 17));
      }
    }
    c.putImageData(imgData, 0, 0);
    return cv;
  }

  const NATURAL_WATER_PALETTES = {
    deep:          { base: '#2E6E8B', shade: 'rgba(22, 60, 84, 0.09)',  soft: 'rgba(136, 206, 228, 0.13)', glint: 'rgba(202, 240, 248, 0.16)' },
    shallow:       { base: '#4A9CB0', shade: 'rgba(36, 104, 124, 0.08)', soft: 'rgba(174, 232, 242, 0.14)', glint: 'rgba(220, 248, 255, 0.17)' },
    swamp_deep:    { base: '#295E56', shade: 'rgba(18, 50, 44, 0.10)',  soft: 'rgba(98, 158, 134, 0.11)',  glint: 'rgba(146, 198, 168, 0.13)' },
    swamp_shallow: { base: '#468270', shade: 'rgba(30, 82, 70, 0.09)',  soft: 'rgba(132, 196, 166, 0.13)', glint: 'rgba(178, 224, 196, 0.14)' }
  };

  // Água 100% estática, lisa e natural (zero diagonais de 45°, zero espelhamento flipX/losangos, bordas uniformes sem emenda 32×32)
  function paintNaturalWaterTile(c, kind, v = 0) {
    const pal = NATURAL_WATER_PALETTES[kind] || NATURAL_WATER_PALETTES.deep;
    const rng = mulberry32((7103 + kind.length * 419 + (v | 0) * 1307) >>> 0);
    c.fillStyle = pal.base;
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // 2 manchas horizontais suaves afastadas >=3px das bordas
    c.fillStyle = pal.shade;
    for (let i = 0; i < 2; i++) {
      const mx = 3 + ((rng() * 16) | 0);
      const my = 4 + ((rng() * 23) | 0);
      const mw = 6 + ((rng() * 6) | 0);
      c.fillRect(mx, my, mw, 2);
    }

    // 2 faixas horizontais leves
    c.fillStyle = pal.soft;
    for (let i = 0; i < 2; i++) {
      const lx = 3 + ((rng() * 17) | 0);
      const ly = 4 + ((rng() * 23) | 0);
      const lw = 5 + ((rng() * 6) | 0);
      c.fillRect(lx, ly, lw, 1);
    }

    // 1 micro-brilho horizontal discreto em metade das variantes
    if ((v & 1) === 0) {
      const gx = 5 + ((rng() * 18) | 0);
      const gy = 5 + ((rng() * 21) | 0);
      const gw = 3 + ((rng() * 3) | 0);
      c.fillStyle = pal.glint;
      c.fillRect(gx, gy, gw, 1);
    }
  }

  // Areia 100% contínua e uniforme (micro-detalhes em coordenadas de mundo no bakeChunkCanvas)
  function paintNaturalSand(c) {
    c.fillStyle = '#DFC285';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  // Terra escura/lama do Pântano 100% contínua e uniforme (micro-detalhes úmidos/musgo em coordenadas de mundo no bakeChunkCanvas)
  function paintNaturalSwampMud(c) {
    c.fillStyle = '#534937';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  // Rocha vulcânica / basalto 100% contínua e uniforme (micro-detalhes e rachaduras ramificadas em coordenadas de mundo no bakeChunkCanvas)
  function paintNaturalVolcanicRock(c) {
    c.fillStyle = '#3B373D';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  // Arenito estratificado do Cânion / Badlands 100% contínuo (estratos, rachaduras e pedregulhos em coordenadas de mundo no bakeChunkCanvas)
  function paintNaturalBadlandsStone(c) {
    c.fillStyle = '#B96D43';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  // Musgo místico azul-escuro/verde-azulado do Bosque de Cristal 100% contínuo (manchas e esporos em coordenadas de mundo no bakeChunkCanvas)
  function paintNaturalMysticMoss(c) {
    c.fillStyle = '#2C3A4E';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  // Lama marrom-escura úmida do Manguezal amostrada literalmente da base de arte/mangue_raizes.png (#352E22)
  function paintNaturalMangroveMud(c) {
    c.fillStyle = '#352E22';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  // Neve suave em tom branco-azulado/cinza-gelo calmo (-12% brilho para destacar Explorador, dinos e sombras)
  function paintNaturalSnow(c) {
    c.fillStyle = '#B8CBD9';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  // Lava base estática e limpa (preenchimento procedural contínuo sem grade 4×2 no bakeChunkCanvas)
  function paintNaturalLavaBase(c) {
    c.fillStyle = '#C83E14';
    c.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
  }

  function paintPngGroundTile(c, id, f, v) {
    if (terrainPngImages.size === 0) return false;
    c.imageSmoothingEnabled = false;
    if (id === 0 || id === 28) {
      // Base suave sem moldura 32×32 (micro-detalhes contínuos em coordenadas de mundo no bakeChunkCanvas)
      const opts = { seamlessSpan: 5, flattenGrad: 0.98, borderBlend: 8, borderBlendWeight: 1.0, contrastSoften: 0.72 };
      if (id === 28) opts.mode = 'sanctuary_grass';
      const base = makeSeamlessTerrainTile('tile_grass_0', opts);
      if (!base) return false;
      drawSeamlessVariant(c, base, v, true, true);
      return true;
    }
    if (id === 24) {
      // Grama escura clareada para reduzir contraste exagerado com a grama clara
      const opts = { mode: 'forest_grass', seamlessSpan: 5, flattenGrad: 0.98, borderBlend: 8, borderBlendWeight: 1.0, contrastSoften: 0.74 };
      const base = makeSeamlessTerrainTile('tile_grass_0', opts);
      if (!base) return false;
      drawSeamlessVariant(c, base, v, true, true);
      return true;
    }
    if (id === 2) {
      // Base de terra uniforme sem diferenças de brilho entre tiles vizinhos
      const base = makeSeamlessTerrainTile('tile_dirt_path', { pureCenter: 6, seamlessSpan: 5, flattenGrad: 0.98, borderBlend: 8, borderBlendWeight: 1.0, contrastSoften: 0.86 });
      if (!base) return false;
      drawSeamlessVariant(c, base, v, true, true);
      return true;
    }
    if (id === 11) {
      // Base de areia vermelha uniforme (micro-detalhes contínuos aplicados no bakeChunkCanvas)
      const base = makeSeamlessTerrainTile('tile_dirt_path', { pureCenter: 6, mode: 'canyon_soil', seamlessSpan: 5, flattenGrad: 0.98, borderBlend: 8, borderBlendWeight: 1.0, contrastSoften: 0.86 });
      if (!base) return false;
      drawSeamlessVariant(c, base, v, true, true);
      return true;
    }
    if (id === 29) {
      paintNaturalSand(c, v);
      return true;
    }
    if (id === 33) {
      paintNaturalSnow(c);
      return true;
    }
    if (id === 13 || id === 26) {
      paintNaturalVolcanicRock(c, v);
      return true;
    }
    if (id === 19) {
      paintNaturalSwampMud(c, v);
      return true;
    }
    if (id === 4) {
      paintNaturalWaterTile(c, 'deep', v);
      return true;
    }
    if (id === 30) {
      paintNaturalWaterTile(c, 'shallow', v);
      return true;
    }
    if (id === 20) {
      paintNaturalWaterTile(c, 'swamp_deep', v);
      return true;
    }
    if (id === 36) {
      paintNaturalWaterTile(c, 'swamp_shallow', v);
      return true;
    }
    if (id === 14) {
      // Lava 100% estática e contínua (sem grade 4×2; preenchimento procedural contínuo em coordenadas de mundo no bakeChunkCanvas)
      paintNaturalLavaBase(c);
      return true;
    }
    if (id === 37) {
      paintNaturalBadlandsStone(c);
      return true;
    }
    if (id === 38) {
      paintNaturalMysticMoss(c);
      return true;
    }
    if (id === 39) {
      paintNaturalMangroveMud(c);
      return true;
    }
    return false;
  }

  function getGroundTile(id, frame = 0, v = 0) {
    const f = ANIMATED_GROUND.has(id) ? frame : 0;
    const key = `g${id}_${f}_${v}`;
    if (tileCache.has(key)) return tileCache.get(key);
    const cv = makeOffscreen(TILE_SIZE, TILE_SIZE);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    if (paintPngGroundTile(c, id, f, v)) {
      tileCache.set(key, cv);
      return cv;
    }
    switch (id) {
      case 0:  paintSoil(c, SOIL_THEMES.grass, v); break;
      case 1:  paintTall(c, v, f, TALL_TONES[1]); break;
      case 2:  paintSoil(c, SOIL_THEMES.dirt, v); break;
      case 4:  paintWater(c, v, f); break;
      case 11: paintSoil(c, SOIL_THEMES.plateau, v); break;
      case 12: paintTall(c, v, f, TALL_TONES[12]); break;
      case 13: paintSoil(c, SOIL_THEMES.basalt, v); break;
      case 14: paintNaturalLavaBase(c); break;
      case 15: paintTall(c, v, f, TALL_TONES[15]); break;
      case 16: paintPortal(c, f); break;
      case 19: paintSoil(c, SOIL_THEMES.swamp, v); break;
      case 20: paintSwampWater(c, v, f); break;
      case 21: paintTall(c, v, f, TALL_TONES[21]); break;
      case 24: paintSoil(c, SOIL_THEMES.forest, v); break;
      case 25: paintTall(c, v, f, TALL_TONES[25]); break;
      case 26: paintSoil(c, SOIL_THEMES.basalt, v); break;
      case 27: paintTall(c, v, f, TALL_TONES[27]); break;
      case 28: paintSoil(c, SOIL_THEMES.sanctuary, v); break;
      case 29: paintSoil(c, SOIL_THEMES.sand, v); break;
      case 30: paintShallowWater(c, v, f); break;
      case 33: paintNaturalSnow(c); break;
      case 34: paintIce(c, v, f); break;
      case 36: paintShallowSwampWater(c, v, f); break;
      case 37: paintNaturalBadlandsStone(c); break;
      case 38: paintNaturalMysticMoss(c); break;
      case 39: paintNaturalMangroveMud(c); break;
      default: paintSoil(c, SOIL_THEMES.grass, v);
    }
    tileCache.set(key, cv);
    return cv;
  }

  // Árvores 16-bit grandes e imponentes (76×108 frondosa e 96×128 colossal de floresta; 5 variantes reais de silhueta e cor)
  function getTreeSprite(v = 0, theme = 'valley', giant = false) {
    const var5 = ((v | 0) % 5 + 5) % 5;
    const key = `tree_big_${giant ? 'giant' : 'leaf'}_${theme}_${var5}`;
    if (tileCache.has(key)) return tileCache.get(key);
    const W = giant ? 96 : 76;
    const H = giant ? 128 : 108;
    const cx = W / 2;
    const gy = H - 6;
    const sc = giant ? 1.22 : 1.0;
    const p = createPainter(W, H, { cx, gy, seed: 44 + var5 * 19 + (giant ? 31 : 0), grain: true });

    // Paletas vibrantes 16-bit com 5 matizes harmônicos por tema
    if (theme === 'swamp') {
      const mCols = ['#246246', '#2D6E4E', '#1F563E', '#2A6B52', '#347348'];
      const lCols = ['#5FA464', '#70B26C', '#52965C', '#67AC72', '#7BB868'];
      p.defFam('bark', '#5A361E', { hi: '#96613A', sh: '#26150A' });
      p.defFam('moss', '#3F7A42', { hi: '#B0DC78', sh: '#17381F' });
      p.defFam('leafD', '#102C20', { hi: '#22523D', sh: '#0A1C14' });
      p.defFam('leafM', mCols[var5], { hi: '#4E9864', sh: '#14382A' });
      p.defFam('leafL', lCols[var5], { hi: '#D4EC8A', sh: '#2D6C46' });
    } else if (theme === 'forest') {
      const mCols = ['#2B6D2B', '#357930', '#246028', '#3E7A2D', '#235A30'];
      const lCols = ['#74B03C', '#86BE46', '#66A238', '#96C244', '#5EA04A'];
      p.defFam('bark', '#683C1C', { hi: '#A66C3B', sh: '#2B1709' });
      p.defFam('moss', '#468632', { hi: '#BCE068', sh: '#1B3D14' });
      p.defFam('leafD', '#122E15', { hi: '#265624', sh: '#0A1C0C' });
      p.defFam('leafM', mCols[var5], { hi: '#559B3E', sh: '#173B18' });
      p.defFam('leafL', lCols[var5], { hi: '#E2F084', sh: '#357028' });
    } else {
      const mCols = ['#357C32', '#3F8836', '#2D702E', '#488830', '#2C6F3C'];
      const lCols = ['#84BA40', '#96C848', '#74AA3B', '#A8C846', '#68AC4C'];
      p.defFam('bark', '#6F401D', { hi: '#AC713C', sh: '#2E1909' });
      p.defFam('moss', '#4E8A34', { hi: '#CAE672', sh: '#1E4215' });
      p.defFam('leafD', '#143318', { hi: '#2B5E29', sh: '#0C200F' });
      p.defFam('leafM', mCols[var5], { hi: '#68AC42', sh: '#1B441B' });
      p.defFam('leafL', lCols[var5], { hi: '#ECDC7E', sh: '#447F2D' });
    }

    // Variações sutis de inclinação, largura e altura da copa
    const lean = [0, -2.6, 2.2, -1.4, 3.0][var5] * sc;
    const spreadX = [1.0, 0.92, 1.08, 0.88, 1.06][var5];
    const crownShiftY = [0, -3.5, 2.5, -2.0, 1.5][var5] * sc;

    // Tronco robusto com casca texturizada, raízes visíveis e galhos fortes
    const baseY = gy - 2;
    const topTrunkY = baseY - 36 * sc + crownShiftY * 0.5;
    p.capsule(cx, baseY, 9.6 * sc, cx + lean, topTrunkY, 6.5 * sc, 'bark');
    p.capsule(cx - 4.2 * sc, baseY - 2, 5.6 * sc, cx - 18.5 * sc, baseY + 2.5, 2.5 * sc, 'bark');
    p.capsule(cx + 4.2 * sc, baseY - 2, 5.6 * sc, cx + 18.5 * sc, baseY + 2.5, 2.5 * sc, 'bark');
    p.capsule(cx - 1.5 * sc, baseY - 1, 4.8 * sc, cx - 9.5 * sc, baseY + 3.5, 2.2 * sc, 'bark');
    p.capsule(cx + 1.5 * sc, baseY - 1, 4.8 * sc, cx + 9.5 * sc, baseY + 3.5, 2.2 * sc, 'bark');
    p.capsule(cx + lean - 2 * sc, topTrunkY + 7 * sc, 4.4 * sc, cx + lean - 18 * sc * spreadX, topTrunkY - 10 * sc, 2.6 * sc, 'bark');
    p.capsule(cx + lean + 2 * sc, topTrunkY + 7 * sc, 4.4 * sc, cx + lean + 18 * sc * spreadX, topTrunkY - 10 * sc, 2.6 * sc, 'bark');

    // Textura detalhada de casca + musgo na base das raízes
    for (let y = Math.round(topTrunkY + 2); y <= Math.round(baseY - 1); y += 2) {
      p.dot(cx + lean * 0.4 - 4.4 * sc, y, '#2E1C0F');
      p.dot(cx + lean * 0.4 - 2.0 * sc, y + 1, '#AB7D52');
      p.dot(cx + lean * 0.4 + 0.6 * sc, y, '#4A2F1B');
      p.dot(cx + lean * 0.4 + 2.6 * sc, y + 1, '#342012');
      p.dot(cx + lean * 0.4 + 4.8 * sc, y, '#26170C');
    }
    p.rect(cx - 1 * sc, baseY - 16 * sc, 2, 3, '#2D1A0E');
    p.ellipse(cx - 8.5 * sc, baseY, 5.2 * sc, 2.5 * sc, 'moss');
    p.ellipse(cx + 9.2 * sc, baseY, 4.6 * sc, 2.2 * sc, 'moss');

    // Cipós e folhagens pendentes variando entre as 5 silhuetas
    const ccx = cx + lean;
    const cyMid = topTrunkY - 14 * sc + crownShiftY * 0.5;
    const vineXs = var5 === 0 || var5 === 4
      ? [ccx - 17 * sc * spreadX, ccx - 9 * sc, ccx + 11 * sc, ccx + 19 * sc * spreadX]
      : var5 === 2
        ? [ccx - 15 * sc * spreadX, ccx + 14 * sc * spreadX]
        : [ccx - 12 * sc, ccx + 8 * sc, ccx + 18 * sc * spreadX];
    vineXs.forEach((vx, idx) => {
      const vLen = (9 + ((idx + var5) % 2) * 7) * sc;
      p.capsule(vx, cyMid + 14 * sc, 1.3, vx + (idx % 2 ? 1.5 : -1.5), cyMid + 14 * sc + vLen, 0.85, 'leafD');
      p.dot(vx, cyMid + 16 * sc + vLen * 0.5, '#769B4A');
    });

    // Helper de tufo folhoso artesanal recortado em 7 lóbulos assimétricos
    const paintLeafCluster = (lx, ly, rx, ry, fam, seedK) => {
      p.ellipse(lx, ly, rx * 0.92, ry * 0.90, fam);
      const bumps = 7;
      for (let b = 0; b < bumps; b++) {
        const ang = (b / bumps) * Math.PI * 2 + seedK * 0.83;
        const j = 0.86 + ((b * 3 + seedK) % 3) * 0.14;
        const bx = lx + Math.cos(ang) * (rx * 0.68 * j);
        const by = ly + Math.sin(ang) * (ry * 0.64 * j);
        p.ellipse(bx, by, rx * 0.42 * j, ry * 0.40 * j, fam);
      }
    };

    const sOff = var5 * 2;
    // Camada 1: verde-musgo profundo sombreado na base inferior da copa
    paintLeafCluster(ccx - 19 * sc * spreadX, cyMid + 14 * sc, 15.5 * sc, 11.5 * sc, 'leafD', 1 + sOff);
    paintLeafCluster(ccx + 19 * sc * spreadX, cyMid + 14 * sc, 15.5 * sc, 11.5 * sc, 'leafD', 2 + sOff);
    paintLeafCluster(ccx, cyMid + 16 * sc, 22 * sc * spreadX, 12.5 * sc, 'leafD', 3 + sOff);

    // Camada 2: massa intermediária em tufos sobrepostos irregulares
    paintLeafCluster(ccx - 22 * sc * spreadX, cyMid + 3 * sc, 14.5 * sc, 12 * sc, 'leafM', 4 + sOff);
    paintLeafCluster(ccx + 22 * sc * spreadX, cyMid + 4 * sc, 14.5 * sc, 12 * sc, 'leafM', 5 + sOff);
    paintLeafCluster(ccx - 8 * sc, cyMid + 5 * sc, 16.5 * sc, 13 * sc, 'leafM', 6 + sOff);
    paintLeafCluster(ccx + 9 * sc, cyMid + 6 * sc, 15.5 * sc, 12.5 * sc, 'leafM', 7 + sOff);

    // Camada 3: tufos superiores iluminados
    paintLeafCluster(ccx - 14 * sc * spreadX, cyMid - 9 * sc, 13.5 * sc, 10.5 * sc, 'leafL', 8 + sOff);
    paintLeafCluster(ccx + 12 * sc * spreadX, cyMid - 8 * sc, 13 * sc, 10 * sc, 'leafM', 9 + sOff);
    paintLeafCluster(ccx - 2 * sc, cyMid - 16 * sc, 15.5 * sc, 11.5 * sc, 'leafL', 10 + sOff);
    paintLeafCluster(ccx - 6 * sc, cyMid - 21 * sc, 10.5 * sc, 7.8 * sc, 'leafL', 11 + sOff);
    if (giant || var5 === 1 || var5 === 3) {
      const sideX = var5 === 3 ? -12 : 8;
      paintLeafCluster(ccx + sideX * sc, cyMid - (var5 === 1 ? 23 : 19) * sc, 10 * sc, 7.2 * sc, 'leafL', 12 + sOff);
    }

    // Frutinhas ou flores discretas ocasionais na copa (apenas em valley, variante 2)
    if (theme === 'valley' && var5 === 2) {
      const spots = [[-14, -6], [-4, -14], [9, -2], [-10, 6], [13, 7], [2, 1]];
      spots.forEach(([fx, fy], idx) => {
        p.rect(ccx + fx * sc, cyMid + fy * sc, 2, 2, idx % 2 === 0 ? '#F2D272' : '#E88A74');
      });
    }

    // Folhinhas pixeladas individuais (brilho solar suave no topo + fendas escuras nas dobras inferiores)
    const sunCol = theme === 'swamp' ? '#CBE4A8' : '#EBE89B';
    const shCol = theme === 'swamp' ? '#122A22' : '#163019';
    for (let i = 0; i < (giant ? 44 : 32); i++) {
      const sx = ccx - 22 * sc * spreadX + ((i * 11 + var5 * 5) % Math.round(42 * sc));
      const sy = cyMid - 25 * sc + ((i * 7) % Math.round(18 * sc));
      p.rect(sx, sy, 2, 1, sunCol);
      p.rect(ccx - 24 * sc * spreadX + ((i * 13 + var5 * 3) % Math.round(48 * sc)), cyMid + 8 * sc + ((i * 5) % Math.round(15 * sc)), 2, 1, shCol);
    }

    // Contorno escuro orgânico suave
    p.outline(ci('#18291A'));
    const cv = p.toCanvas();
    const cc = cv.getContext('2d');
    cc.globalCompositeOperation = 'destination-over';
    cc.fillStyle = 'rgba(18, 28, 16, 0.32)';
    cc.beginPath(); cc.ellipse(cx + 7 * sc, gy + 1, 33 * sc * spreadX, 10 * sc, 0, 0, Math.PI * 2); cc.fill();
    cc.fillStyle = 'rgba(16, 24, 14, 0.28)';
    cc.beginPath(); cc.ellipse(cx + 1 * sc, gy + 1, 18 * sc, 5.8 * sc, 0, 0, Math.PI * 2); cc.fill();
    cc.globalCompositeOperation = 'source-over';
    tileCache.set(key, cv);
    return cv;
  }

  // Sprites 16-bit HD-2D de flora, árvores imponentes, samambaias radiais, pedras, troncos e POIs adaptados por bioma
  function getBiomeAssetPalette(theme = 'valley') {
    if (theme === 'canyon') {
      return {
        hasMoss: false, hasSnow: false, arid: true,
        rock: '#9E7855', rockHi: '#D4B288', rockSh: '#5E4229', rockOut: '#352518',
        wood: '#896A4F', woodHi: '#BC9B7A', woodSh: '#4E3826', woodOut: '#2E2016',
        woodCut: '#D4B68C', woodCutHi: '#EED6B0', woodCutSh: '#8B6B46',
        ruin: '#B4936B', ruinHi: '#E0C49A', ruinSh: '#6E5438', ruinOut: '#382A1C',
        dirt: '#B98C57', dirtHi: '#E2B982', dirtSh: '#79552F',
        moss: '#B69458', mossHi: '#DEC284', mossSh: '#745932',
        grass: '#A6884A', grassHi: '#D8BE7A',
        amberRock: '#5B4534', amberRockHi: '#886950', amberRockSh: '#32241A', amberRockOut: '#241911'
      };
    }
    if (theme === 'volcano') {
      return {
        hasMoss: false, hasSnow: false, volcanic: true,
        rock: '#4C474E', rockHi: '#79727B', rockSh: '#28252B', rockOut: '#1B181E',
        wood: '#564F4E', woodHi: '#807775', woodSh: '#2F2A2A', woodOut: '#1E1A1A',
        woodCut: '#7D7470', woodCutHi: '#A49B96', woodCutSh: '#46403E',
        ruin: '#5A545B', ruinHi: '#88808A', ruinSh: '#332F35', ruinOut: '#201D22',
        dirt: '#5C4E48', dirtHi: '#85736A', dirtSh: '#362D29',
        moss: '#6B5C54', mossHi: '#948379', mossSh: '#3D3430',
        grass: '#6E5A4C', grassHi: '#9A7D68',
        amberRock: '#413B3F', amberRockHi: '#6C6368', amberRockSh: '#221E21', amberRockOut: '#181518'
      };
    }
    if (theme === 'snow') {
      return {
        hasMoss: false, hasSnow: true,
        rock: '#788E9F', rockHi: '#B8CDE0', rockSh: '#44586A', rockOut: '#263442',
        wood: '#695E5A', woodHi: '#9A8D87', woodSh: '#3C3432', woodOut: '#241F1F',
        woodCut: '#BDB3A6', woodCutHi: '#E2DAD0', woodCutSh: '#7B7268',
        ruin: '#8B9BA8', ruinHi: '#C8D9E6', ruinSh: '#536472', ruinOut: '#2A3540',
        dirt: '#9EB3C2', dirtHi: '#DDF0FA', dirtSh: '#677C8C',
        moss: '#EBF5FC', mossHi: '#FFFFFF', mossSh: '#B3CCE0',
        grass: '#8DA9BA', grassHi: '#D4E9F5',
        amberRock: '#4E5B68', amberRockHi: '#7A8C9E', amberRockSh: '#2B3540', amberRockOut: '#1E262E'
      };
    }
    // valley / forest / swamp: musgo, grama e madeira úmida
    const isSwamp = theme === 'swamp';
    return {
      hasMoss: true, hasSnow: false,
      rock: isSwamp ? '#727A76' : '#858886', rockHi: isSwamp ? '#AAB5AD' : '#C4C8C2', rockSh: isSwamp ? '#404845' : '#4C5052', rockOut: '#292F32',
      wood: isSwamp ? '#634832' : '#744D2F', woodHi: isSwamp ? '#957152' : '#A97A50', woodSh: '#3D2615', woodOut: '#291A0F',
      woodCut: '#CDA674', woodCutHi: '#EAD0A4', woodCutSh: '#87623A',
      ruin: isSwamp ? '#898B7E' : '#9B9584', ruinHi: isSwamp ? '#BDC2B2' : '#D2CCB7', ruinSh: isSwamp ? '#52574D' : '#5E594D', ruinOut: '#2E2C26',
      dirt: '#8F6A42', dirtHi: '#BF9766', dirtSh: '#573D23',
      moss: isSwamp ? '#43744A' : '#56833A', mossHi: isSwamp ? '#87B872' : '#9EC25B', mossSh: '#244620',
      grass: isSwamp ? '#3C6E44' : '#4B7B36', grassHi: isSwamp ? '#86B874' : '#95BD5A',
      amberRock: '#4C433D', amberRockHi: '#786B61', amberRockSh: '#2A2420', amberRockOut: '#1E1916'
    };
  }

  /* ========================================================================
     Etapa 3: Vegetação, Pedras e Troncos PNG (assets/sprites/plants)
     - Variações em offscreen canvas (spriteCache): flipX + escala 85%–115% + paleta por bioma
     - Fallback automático para o desenho procedural caso algum PNG falhe
     ======================================================================== */
  const PLANT_SCALE_STEPS = [0.93, 0.96, 1.00, 1.04, 1.07];
  // Dimensões-alvo padronizadas por sprite para manter a mesma proporção visual entre TODOS os biomas (inclusive Vulcânico)
  const PLANT_PNG_TARGET = {
    tree_leaf:         { targetH: 118 },
    tree_round:        { targetH: 118 },
    tree_birch:        { targetH: 118 },
    tree_pine:         { targetH: 118 },
    tree_palm:         { targetH: 118 },
    tree_palm_curved:  { targetH: 118 },
    tree_dead:         { targetH: 118 },
    tree_dead_tall:    { targetH: 118 },
    tree_dead_acacia:  { targetH: 104, maxW: 122 },
    tree_cycad:        { targetH: 104 },
    tree_giant:        { targetH: 128, maxW: 136 },
    tree_ancient:      { targetH: 128, maxW: 134 },
    stump:             { targetH: 30 },
    fallen_log:        { targetW: 54 },
    mossy_rock:        { targetW: 36 },
    bush_berries:      { targetH: 26 },
    bush_flowers:      { targetH: 26 },
    fern:              { targetH: 26 },
    agave:             { targetH: 26 },
    low_bush_berries:  { targetH: 24 },
    low_bush_leaf:     { targetH: 24 },
    low_bush_round:    { targetH: 24 },
    low_bush_scrub:    { targetH: 24 },
    reeds:             { targetH: 34 },
    grass_tuft:        { targetH: 20 },
    grass_tuft_2:      { targetH: 20 },
    grass_tuft_3:      { targetH: 20 },
    grass_tuft_4:      { targetH: 20 },
    wildflower_yellow: { targetH: 20 },
    wildflower_white:  { targetH: 20 },
    wildflower_pink:   { targetH: 20 },
    wildflower_purple: { targetH: 20 },
    clover_new:        { targetH: 20 },
    mushroom_red:      { targetH: 20 },
    mushroom_brown:    { targetH: 20 },
    mushroom_white:    { targetH: 20 },
    sprout:            { targetH: 20 },
    pebbles_moss:      { targetH: 20 },
    pebbles_small:     { targetH: 20 },
    root_ground:       { targetH: 20 },
    twig_log:          { targetH: 20 }
  };
  const BIOME_PROP_TARGET = {
    canion_arvore_1:   { targetH: 118 },
    canion_arvore_2:   { targetH: 118 },
    mistico_arvore_1:  { targetH: 118 },
    mistico_arvore_2:  { targetH: 118 },
    mangue_arvore_1:   { targetH: 118 },
    mangue_arvore_2:   { targetH: 118 },
    mistico_tronco:    { targetH: 36 },
    mangue_raizes:     { targetH: 38 },
    mangue_tronco:     { targetW: 54 },
    mistico_cristal:   { targetW: 34 },
    mistico_ametista:  { targetW: 38 },
    canion_mato_1:     { targetH: 20 },
    canion_mato_2:     { targetH: 20 },
    mistico_mato_1:    { targetH: 20 },
    mistico_mato_2:    { targetH: 20 },
    mistico_cogumelos: { targetH: 20 },
    mangue_mato_1:     { targetH: 20 },
    mangue_mato_2:     { targetH: 20 }
  };
  function computeTargetScale(spec, nw, nh) {
    if (!spec || nw <= 0 || nh <= 0) return null;
    let s;
    if (spec.targetW && spec.targetH) s = Math.min(spec.targetW / nw, spec.targetH / nh);
    else if (spec.targetW) s = spec.targetW / nw;
    else if (spec.targetH) s = spec.targetH / nh;
    else return null;
    if (spec.maxW) s = Math.min(s, spec.maxW / nw);
    if (spec.maxH) s = Math.min(s, spec.maxH / nh);
    return s;
  }
  // Fallback caso um sprite novo não esteja em PLANT_PNG_TARGET
  const PLANT_KIND_BASE_SCALE = {
    stump:           0.80,
    fallen_log:      0.62,
    boulder:         0.48,
    river_rock:      0.48,
    berry_bush:      0.70,
    flower_bush:     0.72,
    fern_ground:     0.65,
    grass_tuft:      0.65,
    succulent:       0.65,
    mushrooms:       0.65,
    reeds:           0.78,
    tree_leaf:       1.30,
    tree_oak:        1.30,
    tree_broad:      1.30,
    tree_birch:      1.30,
    tree_pine:       1.32,
    tree_giant:      1.28,
    tree_willow:     1.28,
    tree_dead:       1.28,
    tree_fern:       1.28,
    tree_fern_giant: 1.30,
    tree_palm:       1.40
  };

  function themeToBiomeGroup(theme) {
    if (theme === 'canyon' || theme === 'arid' || theme === 'desert') return 'arid';
    if (theme === 'volcano') return 'volcano';
    if (theme === 'snow') return 'snow';
    return 'lush'; // valley, forest, swamp, camp, meadow
  }

  function hsvToRgb(h, s, v) {
    const c = v * s;
    const hp = ((h % 360) + 360) % 360 / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0;
    let g = 0;
    let b = 0;
    if (hp < 1) { r = c; g = x; }
    else if (hp < 2) { r = x; g = c; }
    else if (hp < 3) { g = c; b = x; }
    else if (hp < 4) { g = x; b = c; }
    else if (hp < 5) { r = x; b = c; }
    else { r = c; b = x; }
    const m = v - c;
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  // Aplica leve toque pixel-art de geada/neve no topo exposto de copas, arbustos, pedras e troncos na Tundra Nevada
  function applyTopFrostHighlight(d, w, h, strength = 1.0) {
    const isOp = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 128;
    const frostMarks = [];
    const maxY = Math.round(h * 0.68);
    for (let y = 1; y < maxY; y++) {
      for (let x = 1; x < w - 1; x++) {
        if (!isOp(x, y)) continue;
        // Preserva 1px de contorno escuro externo intocado
        if (!isOp(x - 1, y) || !isOp(x + 1, y) || !isOp(x, y - 1) || !isOp(x, y + 1)) continue;
        const i = (y * w + x) * 4;
        const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        if (lum < 58) continue;
        // Está logo abaixo da crista superior de um tufo/galho/pedra?
        const nearTop = !isOp(x, y - 2) || !isOp(x, y - 3) || (!isOp(x, y - 4) && ((x + y) & 1) === 0);
        if (!nearTop && !(lum > 164 && y < h * 0.42 && ((x * 3 + y) % 3 === 0))) continue;
        const crest = !isOp(x, y - 2);
        frostMarks.push([i, crest ? 0.78 * strength : 0.48 * strength]);
      }
    }
    for (const [i, mix] of frostMarks) {
      d[i] = Math.round(d[i] + (238 - d[i]) * mix);
      d[i + 1] = Math.round(d[i + 1] + (248 - d[i + 1]) * mix);
      d[i + 2] = Math.round(d[i + 2] + (255 - d[i + 2]) * mix);
    }
  }

  // Adapta paleta de folhagem por bioma (Floresta/Pradaria verde vibrante, Deserto/Cânions oliva/ocre, Vulcânico cinza-esverdeado escuro, Neve pinho frio + geada)
  function recolorFoliageBiomeCanvas(cv, biomeGroup, pngName) {
    if (biomeGroup === 'lush') return cv;
    const c = cv.getContext('2d');
    const img = c.getImageData(0, 0, cv.width, cv.height);
    const d = img.data;
    const isDeadTree = pngName === 'tree_dead' || pngName === 'tree_dead_tall' || pngName === 'tree_dead_acacia';

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      if (lum < 44) {
        if (biomeGroup === 'snow') {
          d[i] = Math.min(255, Math.round(r * 0.85 + 8));
          d[i + 1] = Math.min(255, Math.round(g * 0.95 + 14));
          d[i + 2] = Math.min(255, Math.round(b * 1.05 + 24));
        }
        continue;
      }
      const [hue, sat] = rgbToHueSat(r, g, b);
      const val = Math.max(r, g, b) / 255;
      // Folhagem verde ou azul-esverdeada (agave/pinheiro/grama/copa)
      const isGreenish = (hue >= 54 && hue <= 186 && sat > 0.13) || (g > r * 0.94 && g > b * 1.04);

      if (biomeGroup === 'arid') {
        if (isGreenish) {
          // Verde-oliva seco e ocre (desloca 60..175° -> 42..74°, reduz saturação, aquece ocre)
          const t = Math.max(0, Math.min(1, (hue - 58) / 112));
          const newHue = 40 + t * 34;
          const newSat = Math.min(0.68, sat * 0.74 + 0.05);
          const newVal = Math.min(0.95, val * 0.98 + 0.02);
          const [nr, ng, nb] = hsvToRgb(newHue, newSat, newVal);
          d[i] = nr;
          d[i + 1] = ng;
          d[i + 2] = nb;
        } else if (!isDeadTree && hue >= 14 && hue < 54) {
          // Casca/madeira ligeiramente mais seca e clara sob sol árido
          d[i] = Math.min(255, Math.round(r * 1.06));
          d[i + 1] = Math.min(255, Math.round(g * 1.03));
          d[i + 2] = Math.min(255, Math.round(b * 0.96));
        }
      } else if (biomeGroup === 'volcano') {
        if (isGreenish) {
          // Folhagem escurecida / cinza-esverdeada vulcânica
          const newHue = 88 + Math.max(0, Math.min(1, (hue - 60) / 110)) * 36;
          const newSat = Math.min(0.36, sat * 0.40);
          const newVal = Math.max(0.14, val * 0.74);
          const [nr, ng, nb] = hsvToRgb(newHue, newSat, newVal);
          d[i] = nr;
          d[i + 1] = ng;
          d[i + 2] = nb;
        } else {
          // Troncos, árvores secas e detalhes: tom queimado/cinza-vulcânico
          const gray = lum * 0.76;
          d[i] = Math.round(gray * 0.58 + r * 0.28);
          d[i + 1] = Math.round(gray * 0.56 + g * 0.26);
          d[i + 2] = Math.round(gray * 0.60 + b * 0.26);
        }
      } else if (biomeGroup === 'snow') {
        if (isGreenish) {
          // Verde-pinho frio azulado
          const t = Math.max(0, Math.min(1, (hue - 58) / 115));
          const newHue = 138 + t * 30;
          const newSat = Math.min(0.56, sat * 0.66 + 0.06);
          const newVal = Math.min(0.92, val * 0.92 + 0.03);
          const [nr, ng, nb] = hsvToRgb(newHue, newSat, newVal);
          d[i] = nr;
          d[i + 1] = ng;
          d[i + 2] = nb;
        } else if (hue >= 12 && hue <= 52) {
          // Casca fria levemente acinzentada
          d[i] = Math.round(r * 0.86 + lum * 0.12);
          d[i + 1] = Math.round(g * 0.88 + lum * 0.14);
          d[i + 2] = Math.min(255, Math.round(b * 0.92 + lum * 0.20));
        }
      }
    }

    if (biomeGroup === 'snow') {
      applyTopFrostHighlight(d, cv.width, cv.height, isDeadTree ? 0.65 : 0.92);
    }
    c.putImageData(img, 0, 0);
    return cv;
  }

  // Recolore Pedra (mossy_rock), Toco (stump) e Tronco Caído (fallen_log) por bioma:
  // - lush: cor original com musgo verde
  // - arid: terracota/areia e madeira seca (SEM musgo verde)
  // - volcano: basalto escuro/cinza-carvão e madeira queimada/seca (SEM musgo verde)
  // - snow: pedra fria acinzentada e madeira clara com geada/neve no topo
  const ROCK_WOOD_RAMPS = {
    arid: {
      outline: [44, 28, 18],
      rock: ['#683A22', '#9F5E3B', '#CD8E5E', '#EAB98B'],
      rockTop: ['#8E5634', '#BF7E4F', '#E2AA76', '#F4CFA0'],
      wood: ['#543822', '#886240', '#B68E66', '#DEC096'],
      woodCut: ['#96704B', '#C49C70', '#E4C49A', '#F6DFBC']
    },
    volcano: {
      outline: [18, 17, 22],
      rock: ['#1E1D24', '#33313C', '#4D4A57', '#6B6776'],
      rockTop: ['#26242C', '#3C3946', '#575362', '#747080'],
      wood: ['#1B1719', '#30282A', '#4B3F3E', '#6A5A56'],
      woodCut: ['#2B2424', '#473C3A', '#675854', '#887770']
    },
    snow: {
      outline: [30, 42, 54],
      rock: ['#36485A', '#586E84', '#7E96AE', '#AEC4D8'],
      rockTop: ['#9EC0D8', '#C8E0F2', '#E6F4FC', '#F7FCFF'],
      wood: ['#4A484E', '#76747C', '#A4A2AC', '#D0D6E0'],
      woodCut: ['#787A82', '#A6ACBA', '#D2DCE6', '#EEF6FC']
    }
  };

  function recolorRockOrWoodBiomeCanvas(cv, biomeGroup, isRock) {
    if (biomeGroup === 'lush') return cv;
    const pal = ROCK_WOOD_RAMPS[biomeGroup];
    if (!pal) return cv;
    const c = cv.getContext('2d');
    const img = c.getImageData(0, 0, cv.width, cv.height);
    const d = img.data;

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      if (lum < 44) {
        d[i] = pal.outline[0];
        d[i + 1] = pal.outline[1];
        d[i + 2] = pal.outline[2];
        continue;
      }
      const [hue, sat] = rgbToHueSat(r, g, b);
      const isMoss = (hue >= 54 && hue <= 175 && sat > 0.15) || (g > r * 1.02 && g > b * 1.08);
      const t = Math.max(0, Math.min(1, (lum - 44) / (230 - 44)));
      let out;
      if (isRock) {
        out = rampColor(isMoss ? pal.rockTop : pal.rock, t);
      } else if (isMoss) {
        // No gelo/neve o musgo superior vira camada de neve/geada; no deserto/vulcão vira casca seca/queimada sem verde!
        out = rampColor(biomeGroup === 'snow' ? pal.rockTop : pal.wood, biomeGroup === 'snow' ? Math.min(1, t * 0.85 + 0.20) : t);
      } else {
        const isLightCut = lum > 158 && hue >= 24 && hue <= 54;
        out = rampColor(isLightCut ? pal.woodCut : pal.wood, t);
      }
      d[i] = Math.round(out[0]);
      d[i + 1] = Math.round(out[1]);
      d[i + 2] = Math.round(out[2]);
    }

    if (biomeGroup === 'snow') {
      applyTopFrostHighlight(d, cv.width, cv.height, 0.55);
    }
    c.putImageData(img, 0, 0);
    return cv;
  }

  // Escolhe qual PNG de assets/sprites/plants representa cada prop + sub-variante determinística
  function resolvePlantPngName(kind, v, biomeGroup, varSlot, theme = '') {
    switch (kind) {
      case 'boulder':
      case 'river_rock':
        return 'mossy_rock';
      case 'stump':
        return 'stump';
      case 'fallen_log':
        return 'fallen_log';
      case 'tree_birch':
        return 'tree_birch';
      case 'tree_pine':
        return 'tree_pine';
      case 'tree_dead': {
        const deadPool = ['tree_dead_tall', 'tree_dead_acacia', 'tree_dead'];
        return deadPool[(v + varSlot) % deadPool.length];
      }
      case 'tree_fern':
      case 'tree_fern_giant':
        return 'tree_cycad';
      case 'tree_palm':
        return ((v + varSlot) & 1) === 0 ? 'tree_palm' : 'tree_palm_curved';
      case 'tree_giant':
        return ((v + varSlot) % 3 === 0) ? 'tree_ancient' : 'tree_giant';
      case 'tree_willow':
        return 'tree_ancient';
      case 'tree_oak':
      case 'tree_broad':
        return ((v + varSlot) % 3 === 0) ? 'tree_birch' : (((v + varSlot) & 1) === 0 ? 'tree_round' : 'tree_leaf');
      case 'tree_leaf':
        return ((v + varSlot) & 1) === 0 ? 'tree_leaf' : 'tree_round';
      case 'flower_bush': {
        if (biomeGroup === 'lush') {
          const bPool = ['bush_flowers', 'low_bush_berries', 'low_bush_round'];
          return bPool[(v + varSlot) % bPool.length];
        }
        return 'bush_flowers';
      }
      case 'berry_bush':
        return 'bush_berries';
      case 'fern_ground':
        return 'fern';
      case 'succulent':
        return 'agave';
      case 'reeds':
        return 'reeds';
      case 'mushrooms': {
        const mPool = theme === 'swamp'
          ? ['mushroom_brown', 'mushroom_red']
          : ['mushroom_red', 'mushroom_brown', 'mushroom_white'];
        return mPool[(v + varSlot) % mPool.length];
      }
      case 'grass_tuft': {
        if (theme === 'swamp') {
          const pool = ['grass_tuft', 'grass_tuft_2', 'grass_tuft_3', 'reeds'];
          return pool[(v + varSlot) % pool.length];
        }
        if (biomeGroup === 'arid') {
          const pool = ['grass_tuft', 'grass_tuft_2', 'grass_tuft_3', 'pebbles_small', 'twig_log', 'root_ground'];
          return pool[(v + varSlot) % pool.length];
        }
        if (biomeGroup === 'volcano') {
          const pool = ['grass_tuft_2', 'pebbles_small', 'twig_log', 'root_ground'];
          return pool[(v + varSlot) % pool.length];
        }
        if (biomeGroup === 'snow') {
          const pool = ['grass_tuft', 'grass_tuft_3', 'pebbles_small', 'low_bush_scrub'];
          return pool[(v + varSlot) % pool.length];
        }
        const pool = [
          'grass_tuft', 'grass_tuft_2', 'grass_tuft_3', 'grass_tuft_4',
          'wildflower_yellow', 'wildflower_white', 'wildflower_pink', 'wildflower_purple', 'clover_new',
          'pebbles_moss', 'root_ground', 'twig_log', 'low_bush_leaf', 'low_bush_scrub', 'sprout'
        ];
        return pool[(v + varSlot) % pool.length];
      }
      default:
        return null;
    }
  }

  // Gera e cacheia em spriteCache o offscreen canvas final (escala 85%-115% nítida + flipX + paleta por bioma) para desenho 1:1
  function getPlantPropVariant(kind, v = 0, theme = 'valley', tx = null, ty = null) {
    const biomeGroup = themeToBiomeGroup(theme);
    const hasCoords = typeof tx === 'number' && typeof ty === 'number';
    const hBits = hasCoords
      ? Math.abs((Math.imul(tx | 0, 73856093) ^ Math.imul(ty | 0, 19349663) ^ Math.imul((v | 0) + 1, 83492791)) | 0)
      : Math.abs((v | 0) * 37);
    const scaleIdx = hasCoords ? (hBits % PLANT_SCALE_STEPS.length) : 2; // 2 => 1.00 quando sem coords
    const flipX = hasCoords ? (((hBits >>> 3) & 1) === 1) : false;
    const subSlot = (hBits >>> 4) & 7;

    const pngName = resolvePlantPngName(kind, Math.abs(v | 0), biomeGroup, subSlot, theme);
    if (!pngName || !plantPngImages.has(pngName)) {
      // Fallback automático para o desenho procedural caso o PNG não exista ou tenha falhado
      return getNaturePropSpriteProcedural(kind, v, theme);
    }

    const withVines = biomeGroup === 'lush' && (theme === 'forest' || theme === 'swamp') &&
      (kind === 'tree_willow' || (kind === 'tree_giant' && (subSlot & 1) === 1));
    const img = plantPngImages.get(pngName);
    const normBase = computeTargetScale(PLANT_PNG_TARGET[pngName], img.naturalWidth, img.naturalHeight);
    const kindBaseScale = normBase !== null ? normBase : (PLANT_KIND_BASE_SCALE[kind] ?? 1.0);
    const sc = Math.round(PLANT_SCALE_STEPS[scaleIdx] * kindBaseScale * 1000) / 1000;
    const cacheKey = `plt_${pngName}_${biomeGroup}_sc${Math.round(sc * 100)}_${flipX ? 'f' : 'n'}${withVines ? '_v' : ''}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;

    let baseCv = makeOffscreen(img.naturalWidth, img.naturalHeight);
    const bc = baseCv.getContext('2d', { willReadFrequently: true });
    bc.imageSmoothingEnabled = false;

    // Composição sutil de cipós (trunk_vines / vines_hanging) em árvores ancestrais/gigantes de Floresta Densa e Pântano
    if (withVines) {
      const trunkV = plantPngImages.get('trunk_vines');
      const hangV = plantPngImages.get('vines_hanging');
      bc.drawImage(img, 0, 0);
      if (hangV && pngName === 'tree_giant') {
        const vx = Math.round((baseCv.width - hangV.naturalWidth) / 2);
        bc.drawImage(hangV, 0, 0, hangV.naturalWidth, Math.min(44, hangV.naturalHeight), vx, 46, hangV.naturalWidth, Math.min(44, hangV.naturalHeight));
      } else if (trunkV && pngName === 'tree_ancient') {
        const vx = Math.round((baseCv.width - trunkV.naturalWidth) / 2);
        bc.save();
        bc.globalAlpha = 0.85;
        bc.drawImage(trunkV, 0, 18, trunkV.naturalWidth, 46, vx, 58, trunkV.naturalWidth, 46);
        bc.restore();
      }
    } else {
      bc.drawImage(img, 0, 0);
    }

    const isRock = pngName === 'mossy_rock';
    const isWood = pngName === 'stump' || pngName === 'fallen_log';
    if (isRock || isWood) {
      recolorRockOrWoodBiomeCanvas(baseCv, biomeGroup, isRock);
    } else {
      recolorFoliageBiomeCanvas(baseCv, biomeGroup, pngName);
    }

    let outCv = baseCv;
    if (Math.abs(sc - 1) > 0.001) {
      outCv = crispResample(baseCv, Math.max(1, Math.round(baseCv.width * sc)), Math.max(1, Math.round(baseCv.height * sc)));
    }
    if (flipX) {
      const fl = makeOffscreen(outCv.width, outCv.height);
      const fc = fl.getContext('2d');
      fc.imageSmoothingEnabled = false;
      fc.translate(outCv.width, 0);
      fc.scale(-1, 1);
      fc.drawImage(outCv, 0, 0);
      outCv = fl;
    }

    outCv._pngPlant = true;
    outCv._pngName = pngName;
    outCv._biomeGroup = biomeGroup;
    outCv._scaleFactor = sc;
    outCv._flipped = flipX;
    outCv._groundMat = pngName === 'pebbles_moss' || pngName === 'pebbles_small' || pngName === 'root_ground' || pngName === 'twig_log' || pngName === 'clover_new';
    spriteCache.set(cacheKey, outCv);
    return outCv;
  }

  // Pré-aquece no carregamento as variantes principais de pedras e troncos nos 4 biomas em spriteCache
  function prewarmPlantBiomeVariants() {
    const biomes = ['valley', 'canyon', 'volcano', 'snow'];
    const coreKinds = ['boulder', 'stump', 'fallen_log'];
    for (const th of biomes) {
      for (const k of coreKinds) {
        getPlantPropVariant(k, 0, th, 0, 0);
        getPlantPropVariant(k, 1, th, 4, 8);
      }
    }
  }

  // Retorna PNG de estrutura/objeto do Acampamento Base e props isolados (caixas_barris.png) cacheado em spriteCache, ou null (fallback procedural)
  const CAMP_KIND_TO_PNG = {
    camp_cabin:         { map: 'camp', name: 'camp_cabin' },
    camp_lab:           { map: 'camp', name: 'camp_lab' },
    camp_clinic:        { map: 'camp', name: 'camp_clinic' },
    camp_shop:          { map: 'camp', name: 'camp_shop' },
    tenda_grande:       { map: 'camp', name: 'tenda_grande' },
    camp_tent:          { map: 'camp', name: 'tenda_grande' },
    camp_tent_small:    { map: 'camp', name: 'camp_tent_small' },
    poste_lanterna:     { map: 'camp', name: 'poste_lanterna' },
    camp_lamp:          { map: 'camp', name: 'poste_lanterna' },
    prop_crate_single:  { map: 'prop', name: 'caixa_unica' },
    prop_crate_stack:   { map: 'prop', name: 'pilha_caixas' },
    prop_barrel_single: { map: 'prop', name: 'barril_unico' },
    prop_barrel_pair:   { map: 'prop', name: 'par_barris' },
    prop_mixed_stack:   { map: 'prop', name: 'pilha_mista' },
    camp_crates:        { map: 'prop', name: 'pilha_caixas' },
    camp_barrels:       { map: 'prop', name: 'par_barris' },
    camp_firewood:      { map: 'camp', name: 'camp_firewood' },
    camp_sign:          { map: 'camp', name: 'camp_sign' },
    camp_fence:         { map: 'camp', name: 'camp_fence' },
    camp_fire_lit:      { map: 'obj',  name: 'campfire_lit' },
    camp_fire_out:      { map: 'obj',  name: 'campfire_out' }
  };

  const CAMP_BUILDING_SCALE = {
    camp_cabin:      1.24,
    camp_lab:        1.24,
    camp_clinic:     1.24,
    camp_shop:       1.24,
    tenda_grande:    1.24,
    camp_tent:       1.24,
    camp_tent_small: 1.24
  };

  function getCampPropPngCanvas(kind, flipX = false) {
    const entry = CAMP_KIND_TO_PNG[kind];
    if (!entry) return null;
    const img = entry.map === 'obj'
      ? objectPngImages.get(entry.name)
      : entry.map === 'prop'
        ? propPngImages.get(entry.name)
        : campPngImages.get(entry.name);
    if (!img) return null;
    const bScale = CAMP_BUILDING_SCALE[kind] || 1.0;
    const cacheKey = `camp_png_${entry.map}_${entry.name}_sc${Math.round(bScale * 100)}_${flipX ? 'f' : 'n'}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;
    let cv = makeOffscreen(img.naturalWidth, img.naturalHeight);
    const c = cv.getContext('2d', { willReadFrequently: bScale !== 1 });
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0);
    if (Math.abs(bScale - 1) > 0.001) {
      cv = crispResample(cv, Math.max(1, Math.round(cv.width * bScale)), Math.max(1, Math.round(cv.height * bScale)));
    }
    if (flipX) {
      const fl = makeOffscreen(cv.width, cv.height);
      const fc = fl.getContext('2d');
      fc.imageSmoothingEnabled = false;
      fc.translate(cv.width, 0);
      fc.scale(-1, 1);
      fc.drawImage(cv, 0, 0);
      cv = fl;
    }
    cv._pngCamp = true;
    cv._pngProp = entry.map === 'prop';
    cv._pngName = entry.name;
    cv._scaleFactor = bScale;
    spriteCache.set(cacheKey, cv);
    return cv;
  }

  // Recoloração sutil por bioma para formações rochosas e montanhas (assets/sprites/montanhas/) via spriteCache:
  // - lush (Selva/Floresta/Pradaria/Pântano): mantém rocha natural com musgo sutil nas cristas e fendas
  // - arid (Deserto/Cânion): arenito quente/ocre ensolarado
  // - snow (Glacial/Neve): rocha fria azulada com camada de neve nos topos planos
  // - volcano (Vulcânico): rocha basáltica escura de alto contraste
  function recolorMountainBiomeCanvas(cv, biomeGroup) {
    const c = cv.getContext('2d');
    const img = c.getImageData(0, 0, cv.width, cv.height);
    const d = img.data;
    const w = cv.width;
    const h = cv.height;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] < 128) continue;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const lum = r * 0.299 + g * 0.587 + b * 0.114;

        // Preserva contornos escuros nítidos da arte pixel art (ajustando apenas o matiz do contorno)
        if (lum < 48) {
          if (biomeGroup === 'snow') {
            d[i] = Math.round(r * 0.78 + 10);
            d[i + 1] = Math.round(g * 0.88 + 16);
            d[i + 2] = Math.min(255, Math.round(b * 1.05 + 24));
          } else if (biomeGroup === 'volcano') {
            d[i] = Math.round(r * 0.58);
            d[i + 1] = Math.round(g * 0.56);
            d[i + 2] = Math.round(b * 0.64);
          } else if (biomeGroup === 'arid') {
            d[i] = Math.min(255, Math.round(r * 1.10 + 4));
            d[i + 1] = Math.round(g * 0.90);
            d[i + 2] = Math.round(b * 0.72);
          }
          continue;
        }

        const isOriginalMoss = (g > r * 1.02 && g > b * 1.18) || ((g - b) > 22 && g >= r * 0.96);

        if (biomeGroup === 'lush') {
          // Preserva o musgo verde original das montanhas e reforça levemente nas cristas/platôs superiores
          const upClear = (y < 2) || (d[((y - 2) * w + x) * 4 + 3] < 128);
          const upClearFar = (y < 5) || (d[((y - 5) * w + x) * 4 + 3] < 128);
          const isFlatTop = lum >= 132 && (upClearFar || (((x * 7 + y * 13) & 15) < 4 && y < h * 0.72));
          if (isOriginalMoss) {
            d[i] = Math.round(r * 0.90);
            d[i + 1] = Math.min(255, Math.round(g * 1.08 + 6));
            d[i + 2] = Math.round(b * 0.84);
          } else if (upClear || isFlatTop) {
            const mossMix = upClear ? 0.36 : 0.22;
            const mr = Math.round(lum * 0.48);
            const mg = Math.min(255, Math.round(lum * 0.78 + 16));
            const mb = Math.round(lum * 0.34);
            d[i] = Math.round(r + (mr - r) * mossMix);
            d[i + 1] = Math.round(g + (mg - g) * mossMix);
            d[i + 2] = Math.round(b + (mb - b) * mossMix);
          } else {
            d[i] = Math.round(r * 0.96);
            d[i + 1] = Math.min(255, Math.round(g * 1.01));
            d[i + 2] = Math.round(b * 0.93);
          }
        } else if (biomeGroup === 'arid') {
          // Arenito quente / ocre-terracota do Deserto/Cânion (converte musgo verde em areia/rocha seca)
          if (isOriginalMoss) {
            d[i] = Math.min(255, Math.round(lum * 1.24 + 14));
            d[i + 1] = Math.min(255, Math.round(lum * 0.96 + 4));
            d[i + 2] = Math.max(0, Math.round(lum * 0.62 - 6));
          } else {
            d[i] = Math.min(255, Math.round(r * 1.20 + 12));
            d[i + 1] = Math.min(255, Math.round(g * 0.98 + 2));
            d[i + 2] = Math.max(0, Math.round(b * 0.70 - 6));
          }
        } else if (biomeGroup === 'volcano') {
          // Basalto vulcânico escuro de carvão/ardósia (remove qualquer musgo verde)
          const darkLum = lum * 0.54;
          d[i] = Math.max(18, Math.round(darkLum * 0.98 + (isOriginalMoss ? 0 : r * 0.06)));
          d[i + 1] = Math.max(17, Math.round(darkLum * 0.94 + (isOriginalMoss ? 0 : g * 0.04)));
          d[i + 2] = Math.max(22, Math.round(darkLum * 1.06 + (isOriginalMoss ? 4 : b * 0.08)));
        } else if (biomeGroup === 'snow') {
          // Rocha fria glacial azulada; áreas de musgo plano viram acúmulo de neve branca
          if (isOriginalMoss) {
            const snowBase = Math.min(255, Math.round(lum * 0.52 + 168));
            d[i] = Math.min(255, Math.round(snowBase * 0.94));
            d[i + 1] = Math.min(255, Math.round(snowBase * 0.98 + 4));
            d[i + 2] = Math.min(255, snowBase + 10);
          } else {
            const cool = lum * 0.96;
            d[i] = Math.min(255, Math.round(cool * 0.80 + 10));
            d[i + 1] = Math.min(255, Math.round(cool * 0.90 + 18));
            d[i + 2] = Math.min(255, Math.round(cool * 1.04 + 28));
          }
        }
      }
    }

    if (biomeGroup === 'snow') {
      // Camada nítida de neve sobre as cristas e platôs iluminados da montanha glacial
      applyTopFrostHighlight(d, w, h, 0.94);
      for (let y = 1; y < Math.floor(h * 0.78); y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          if (d[i + 3] < 128) continue;
          const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
          if (lum > 142 && y < h * 0.65) {
            const mix = Math.min(0.82, ((lum - 142) / 90) * 0.82);
            d[i] = Math.round(d[i] + (242 - d[i]) * mix);
            d[i + 1] = Math.round(d[i + 1] + (250 - d[i + 1]) * mix);
            d[i + 2] = Math.round(d[i + 2] + (255 - d[i + 2]) * mix);
          }
        }
      }
    }

    c.putImageData(img, 0, 0);
    return cv;
  }

  function getMountainBaseCanvas(pngName, biomeGroup, img) {
    const baseKey = `mtn_base_${pngName}_${biomeGroup}`;
    if (spriteCache.has(baseKey)) return spriteCache.get(baseKey);
    const rawCv = makeOffscreen(img.naturalWidth, img.naturalHeight);
    const rc = rawCv.getContext('2d', { willReadFrequently: true });
    rc.imageSmoothingEnabled = false;
    rc.drawImage(img, 0, 0);
    recolorMountainBiomeCanvas(rawCv, biomeGroup);

    // Trim automático de margens transparentes nos 4 lados e cálculo real da base sólida (_footY / _baseHalfW)
    const rawW = rawCv.width;
    const rawH = rawCv.height;
    const rawData = rc.getImageData(0, 0, rawW, rawH).data;
    let minX = rawW;
    let maxX = -1;
    let minY = rawH;
    let maxY = -1;
    for (let y = 0; y < rawH; y++) {
      for (let x = 0; x < rawW; x++) {
        if (rawData[(y * rawW + x) * 4 + 3] >= 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const MOUNTAIN_VISUAL_SCALE = 1.30; // +10% sobre 1.18 (1.18 × 1.10 = 1.298) com base/sombra recalculadas após o trim
    let cv = rawCv;
    if (maxX >= minX && maxY >= minY && (minX > 0 || minY > 0 || maxX < rawW - 1 || maxY < rawH - 1)) {
      const tw = maxX - minX + 1;
      const th = maxY - minY + 1;
      cv = makeOffscreen(tw, th);
      const tc = cv.getContext('2d', { willReadFrequently: true });
      tc.imageSmoothingEnabled = false;
      tc.drawImage(rawCv, minX, minY, tw, th, 0, 0, tw, th);
    }
    cv = crispResample(
      cv,
      Math.max(1, Math.round(cv.width * MOUNTAIN_VISUAL_SCALE)),
      Math.max(1, Math.round(cv.height * MOUNTAIN_VISUAL_SCALE))
    );
    const w = cv.width;
    const h = cv.height;
    const td = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const rowCounts = new Int32Array(h);
    const rowSpans = new Int32Array(h);
    let maxRowW = 0;
    const halfY = Math.floor(h * 0.5);
    for (let y = 0; y < h; y++) {
      let cOp = 0;
      let lx = w;
      let rx = -1;
      for (let x = 0; x < w; x++) {
        if (td[(y * w + x) * 4 + 3] >= 128) {
          cOp++;
          if (x < lx) lx = x;
          if (x > rx) rx = x;
        }
      }
      rowCounts[y] = cOp;
      rowSpans[y] = rx >= lx ? (rx - lx + 1) : 0;
      if (y >= halfY && cOp > maxRowW) maxRowW = cOp;
    }
    const footMinY = Math.max(Math.floor(h * 0.86), h - 10);
    let footRow = h - 1;
    const thresh = maxRowW * 0.22;
    for (let y = h - 1; y >= footMinY; y--) {
      if (rowCounts[y] >= thresh) {
        footRow = y;
        break;
      }
    }
    let spanSum = 0;
    let spanN = 0;
    for (let y = Math.max(0, footRow - 6); y <= footRow; y++) {
      if (rowSpans[y] > 0) {
        spanSum += rowSpans[y];
        spanN++;
      }
    }
    const baseHalfW = spanN > 0 ? (spanSum / spanN) * 0.5 : w * 0.34;
    cv._footY = footRow + 1;
    cv._baseHalfW = Math.max(12, Math.round(baseHalfW));
    cv._pngMountain = true;
    cv._pngName = pngName;
    cv._biomeGroup = biomeGroup;
    cv._flipped = false;
    spriteCache.set(baseKey, cv);
    return cv;
  }

  function getMountainPropVariant(v = 0, theme = 'valley', tx = 0, ty = 0) {
    const biomeGroup = themeToBiomeGroup(theme);
    const idx = ((Math.abs(v | 0) % MOUNTAIN_PNG_FILES.length) + MOUNTAIN_PNG_FILES.length) % MOUNTAIN_PNG_FILES.length;
    const pngName = MOUNTAIN_PNG_FILES[idx];
    const flipX = (Math.abs((Math.imul(tx | 0, 73856093) ^ Math.imul(ty | 0, 19349663)) | 0) & 1) === 1;
    const cacheKey = `mtn_${pngName}_${biomeGroup}_${flipX ? 'f' : 'n'}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;

    const img = mountainPngImages.get(pngName);
    if (!img) {
      return getNaturePropSpriteProcedural('boulder', v, theme);
    }
    const baseCv = getMountainBaseCanvas(pngName, biomeGroup, img);
    if (!flipX) {
      spriteCache.set(cacheKey, baseCv);
      return baseCv;
    }
    const fl = makeOffscreen(baseCv.width, baseCv.height);
    const fc = fl.getContext('2d');
    fc.imageSmoothingEnabled = false;
    fc.translate(baseCv.width, 0);
    fc.scale(-1, 1);
    fc.drawImage(baseCv, 0, 0);
    fl._footY = baseCv._footY;
    fl._baseHalfW = baseCv._baseHalfW;
    fl._pngMountain = true;
    fl._pngName = pngName;
    fl._biomeGroup = biomeGroup;
    fl._flipped = true;
    spriteCache.set(cacheKey, fl);
    return fl;
  }

  /* ---- Novos props dos biomas Cânion / Badlands, Bosque de Cristal e Manguezal + halo roxo bioluminescente cacheado ---- */
  function getBiomePropSprite(name, tx = 0, ty = 0) {
    const img = biomePropPngImages.get(name);
    if (!img) return null;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const allowFlip = name !== 'canion_fossil_cranio';
    const hBits = Math.abs((Math.imul(tx | 0, 73856093) ^ Math.imul(ty | 0, 19349663) ^ name.length) | 0);
    const flipX = allowFlip && (hBits & 1) === 1;
    const targetSpec = BIOME_PROP_TARGET[name] || null;
    const isBiomeTree = name.includes('_arvore_');
    const stepMul = isBiomeTree ? PLANT_SCALE_STEPS[hBits % PLANT_SCALE_STEPS.length] : 1.0;
    const baseSc = targetSpec ? computeTargetScale(targetSpec, w, h) : 1.0;
    const sc = Math.round((baseSc !== null ? baseSc : 1.0) * stepMul * 1000) / 1000;
    const cacheKey = `bp_${name}_sc${Math.round(sc * 100)}_${flipX ? 'f' : 'n'}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;
    let rawCv = makeOffscreen(w, h);
    const rc = rawCv.getContext('2d', { willReadFrequently: true });
    rc.imageSmoothingEnabled = false;
    rc.drawImage(img, 0, 0, w, h);
    const dw = Math.max(1, Math.round(w * sc));
    const dh = Math.max(1, Math.round(h * sc));
    if (dw !== w || dh !== h) {
      rawCv = crispResample(rawCv, dw, dh);
    }
    let cv = rawCv;
    if (flipX) {
      cv = makeOffscreen(dw, dh);
      const fc = cv.getContext('2d', { willReadFrequently: true });
      fc.imageSmoothingEnabled = false;
      fc.translate(dw, 0);
      fc.scale(-1, 1);
      fc.drawImage(rawCv, 0, 0);
    }
    // Calcula largura útil da base para sombra discreta (principalmente canion_rocha e canion_arco)
    let baseHalfW = Math.round(dw * 0.34);
    if (name === 'canion_rocha' || name === 'canion_arco') {
      const c = cv.getContext('2d', { willReadFrequently: true });
      const d = c.getImageData(0, 0, dw, dh).data;
      const yStart = Math.max(0, dh - Math.max(6, Math.round(dh * 0.08)));
      let spanSum = 0, spanN = 0;
      for (let y = yStart; y < dh; y++) {
        let minX = dw, maxX = -1;
        for (let x = 0; x < dw; x++) {
          if (d[(y * dw + x) * 4 + 3] >= 64) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
        if (maxX >= minX) { spanSum += (maxX - minX + 1); spanN++; }
      }
      if (spanN > 0) baseHalfW = Math.max(12, Math.round((spanSum / spanN) * 0.5));
    }
    cv._pngBiomeProp = true;
    cv._pngName = name;
    cv._footY = dh;
    cv._baseHalfW = baseHalfW;
    cv._scaleFactor = sc;
    cv._flipped = flipX;
    cv._groundMat = false;
    spriteCache.set(cacheKey, cv);
    return cv;
  }

  const purpleGlowCache = new Map();
  function getPurpleGlowCanvas(radius = 40, tone = 'violet') {
    const qR = Math.max(16, Math.min(96, Math.round(radius / 4) * 4));
    const key = `${tone}_${qR}`;
    if (purpleGlowCache.has(key)) return purpleGlowCache.get(key);
    const size = qR * 2;
    const cv = makeOffscreen(size, size);
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(qR, qR, 2, qR, qR, qR);
    if (tone === 'cyan') {
      g.addColorStop(0, 'rgba(130, 210, 255, 0.85)');
      g.addColorStop(0.35, 'rgba(146, 98, 255, 0.48)');
      g.addColorStop(0.70, 'rgba(110, 48, 210, 0.16)');
      g.addColorStop(1, 'rgba(90, 30, 180, 0)');
    } else {
      g.addColorStop(0, 'rgba(196, 118, 255, 0.86)');
      g.addColorStop(0.38, 'rgba(148, 66, 240, 0.44)');
      g.addColorStop(0.72, 'rgba(104, 38, 198, 0.14)');
      g.addColorStop(1, 'rgba(84, 24, 168, 0)');
    }
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    purpleGlowCache.set(key, cv);
    return cv;
  }



  // Construções das 4 vilas escaladas em +24% (+20% a +30% pedido) mantendo props menores em escala 1:1
  const VILLAGE_BUILDING_SET = new Set([
    'asteca_piramide', 'asteca_casa', 'asteca_templo_menor', 'asteca_oca', 'asteca_mercado',
    'oasis_tenda', 'oasis_casa', 'oasis_bazar',
    'glacial_cabana', 'glacial_iglu',
    'cinza_forja'
  ]);

  // Recolore apenas a areia clara externa da base de sprites oasis_* para areia vermelha/cânion (#BD864D),
  // usando flood-fill a partir das bordas transparentes na metade inferior para nunca alterar paredes/telhados/listras creme
  function recolorOasisSandBaseToRed(cv) {
    const c = cv.getContext('2d', { willReadFrequently: true });
    const w = cv.width;
    const h = cv.height;
    const imgData = c.getImageData(0, 0, w, h);
    const d = imgData.data;
    const startY = Math.floor(h * 0.45);
    const isLightSandPixel = (i) => {
      const a = d[i + 3];
      if (a < 40) return false;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      // Exclui tufinhos verdes (ex.: poço e placa) e contornos escuros
      if (g > r + 4 && g > b + 4) return false;
      if (r < 155 || g < 118 || b < 70) return false;
      const diff = r - b;
      return r >= g - 4 && g > b && diff >= 24 && diff <= 110;
    };
    const visited = new Uint8Array(w * h);
    const queue = [];
    const enqueueIfSand = (x, y) => {
      if (x < 0 || x >= w || y < startY || y >= h) return;
      const idx = y * w + x;
      if (visited[idx]) return;
      if (!isLightSandPixel(idx * 4)) return;
      visited[idx] = 1;
      queue.push(idx);
    };
    for (let y = startY; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (d[idx * 4 + 3] < 40) {
          enqueueIfSand(x - 1, y);
          enqueueIfSand(x + 1, y);
          enqueueIfSand(x, y - 1);
          enqueueIfSand(x, y + 1);
        } else if (y === h - 1 || x === 0 || x === w - 1) {
          enqueueIfSand(x, y);
        }
      }
    }
    let head = 0;
    // Evita espalhar para paredes/toldo claro: interrompe quando um pixel está muito acima da base e tem contorno escuro
    while (head < queue.length) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;
      const pi = idx * 4;
      const r = d[pi], g = d[pi + 1], b = d[pi + 2];
      // Mapeia areia clara (#D7AB60 ≈ 215,171,96) -> areia vermelha/cânion (#BD864D ≈ 189,134,77) mantendo textura/sombra
      d[pi] = Math.max(0, Math.min(255, Math.round(r * 0.88)));
      d[pi + 1] = Math.max(0, Math.min(255, Math.round(g * 0.78)));
      d[pi + 2] = Math.max(0, Math.min(255, Math.round(b * 0.80)));
      // Só propaga para vizinhos dentro da faixa da base (evita subir por paredes bege encostadas no chão)
      if (y >= Math.floor(h * 0.56)) {
        enqueueIfSand(x - 1, y);
        enqueueIfSand(x + 1, y);
        enqueueIfSand(x, y - 1);
        enqueueIfSand(x, y + 1);
      }
    }
    c.putImageData(imgData, 0, 0);
  }

  // Retorna PNG de estrutura/objeto das 4 vilas (vila_asteca / vilas_biomas / camp) cacheado em spriteCache
  function getVillagePropPngCanvas(pngName, theme = null, groundTile = null) {
    if (!pngName) return null;
    if (CAMP_KIND_TO_PNG[pngName]) {
      const baseCamp = getCampPropPngCanvas(pngName, false);
      if (pngName === 'camp_sign' && baseCamp && theme && theme !== 'valley' && theme !== 'forest' && theme !== 'camp' && theme !== 'meadow') {
        const signKey = `vlg_png_camp_sign_${theme}`;
        if (spriteCache.has(signKey)) {
          spriteCacheStats.hits += 1;
          return spriteCache.get(signKey);
        }
        spriteCacheStats.misses += 1;
        const cv = makeOffscreen(baseCamp.width, baseCamp.height);
        const c = cv.getContext('2d', { willReadFrequently: true });
        c.imageSmoothingEnabled = false;
        c.drawImage(baseCamp, 0, 0);
        // Remove o tufinho verde da base da placa para apoiar direto sobre areia, neve ou rocha vulcânica
        const imgData = c.getImageData(0, 0, cv.width, cv.height);
        const d = imgData.data;
        const w = cv.width;
        const h = cv.height;
        const startY = Math.floor(h * 0.72);
        for (let y = startY; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (d[i + 3] < 64) continue;
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (g > r + 6 && g > b + 6) d[i + 3] = 0;
          }
        }
        c.putImageData(imgData, 0, 0);
        cv._pngVillage = true;
        cv._pngName = pngName;
        spriteCache.set(signKey, cv);
        return cv;
      }
      return baseCamp;
    }
    const img = vilaAstecaPngImages.get(pngName) || vilasBiomasPngImages.get(pngName);
    if (!img) return null;
    const vScale = VILLAGE_BUILDING_SET.has(pngName) ? 1.24 : 1.0;
    const isRedSandOasis = pngName.startsWith('oasis_') && groundTile === 11;
    const cacheKey = `vlg_png_${pngName}_sc${Math.round(vScale * 100)}${isRedSandOasis ? '_g11' : ''}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;
    let cv = makeOffscreen(img.naturalWidth, img.naturalHeight);
    const c = cv.getContext('2d', { willReadFrequently: vScale !== 1 || isRedSandOasis });
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0);
    if (isRedSandOasis) {
      // Adapta a areia clara da base para areia vermelha antes de reescalar para preservar pixels nítidos
      recolorOasisSandBaseToRed(cv);
    }
    if (Math.abs(vScale - 1) > 0.001) {
      cv = crispResample(cv, Math.max(1, Math.round(cv.width * vScale)), Math.max(1, Math.round(cv.height * vScale)));
    }
    cv._pngVillage = true;
    cv._pngName = pngName;
    cv._scaleFactor = vScale;
    spriteCache.set(cacheKey, cv);
    return cv;
  }

  // Retorna sprite 48×52 alinhado pelos pés de um morador de vila (npcs_vilas / vila_asteca: 3 direções -> 4 direções com espelhamento)
  function getVillageNpcSprite(npcKey, dir = 'down') {
    const img = npcsVilasPngImages.get(npcKey) || vilaAstecaPngImages.get(npcKey);
    if (!img) return getCharacterSprite('scout', dir, 0);
    const dKey = (dir === 'up' || dir === 'left' || dir === 'right') ? dir : 'down';
    const cacheKey = `vnpc_${npcKey}_${dKey}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;
    const fw = Math.round(img.naturalWidth / 3);
    const fh = img.naturalHeight;
    const frameIdx = dKey === 'up' ? 2 : (dKey === 'down' ? 0 : 1);
    const flipX = dKey === 'left';
    const cv = makeOffscreen(fw, fh);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    if (flipX) {
      c.translate(fw, 0);
      c.scale(-1, 1);
    }
    c.drawImage(img, frameIdx * fw, 0, fw, fh, 0, 0, fw, fh);
    cv._pngNpc = true;
    cv._pngVillageNpc = true;
    spriteCache.set(cacheKey, cv);
    return cv;
  }

// Retorna PNG de objeto de campo (ruinas_ambar, ninhos_ovos, objetos_base) adaptado por bioma em spriteCache
  function getFieldObjectPngCanvas(kind, v = 0, theme = 'valley') {
    const biomeGroup = themeToBiomeGroup(theme);

    // L2 de ruinas_ambar.jpeg: uso exclusivo para TODOS os veios, depósitos e pedras de âmbar (reduzidos a ~65%)
    if (kind === 'amber_node' || kind === 'amber_rock' || kind === 'amber_crater') {
      const veinNames = kind === 'amber_rock'
        ? ['ambar_veio_rocha', 'ambar_afloramento', 'ambar_aglomerado', 'ambar_cristal']
        : ['ambar_veio_rocha', 'ambar_afloramento', 'ambar_mosquito', 'ambar_aglomerado', 'ambar_cristal'];
      const pickName = kind === 'amber_crater'
        ? 'ambar_mosquito'
        : veinNames[Math.abs(v | 0) % veinNames.length];
      const img = ruinasAmbarPngImages.get(pickName);
      if (img) {
        const amberScale = 0.65;
        const cacheKey = `ra_amber_${pickName}_sc${Math.round(amberScale * 100)}`;
        if (spriteCache.has(cacheKey)) { spriteCacheStats.hits += 1; return spriteCache.get(cacheKey); }
        spriteCacheStats.misses += 1;
        const base = makeOffscreen(img.naturalWidth, img.naturalHeight);
        const bc = base.getContext('2d', { willReadFrequently: true });
        bc.imageSmoothingEnabled = false;
        bc.drawImage(img, 0, 0);
        const cv = crispResample(base, Math.max(16, Math.round(img.naturalWidth * amberScale)), Math.max(16, Math.round(img.naturalHeight * amberScale)));
        cv._pngObj = true;
        cv._pngName = pickName;
        spriteCache.set(cacheKey, cv);
        return cv;
      }
    }

    if (kind === 'amber_nugget') {
      const img = ruinasAmbarPngImages.get('ambar_pepita') || ruinasAmbarPngImages.get('ambar_cristal');
      if (img) {
        const flipX = Boolean((v | 0) & 1);
        const cacheKey = `ra_nugget_sc48_${flipX ? 'f' : 'n'}`;
        if (spriteCache.has(cacheKey)) { spriteCacheStats.hits += 1; return spriteCache.get(cacheKey); }
        spriteCacheStats.misses += 1;
        let base = makeOffscreen(img.naturalWidth, img.naturalHeight);
        const bc = base.getContext('2d', { willReadFrequently: true });
        bc.imageSmoothingEnabled = false;
        bc.drawImage(img, 0, 0);
        let cv = crispResample(base, Math.max(14, Math.round(img.naturalWidth * 0.48)), Math.max(14, Math.round(img.naturalHeight * 0.48)));
        if (flipX) {
          const fl = makeOffscreen(cv.width, cv.height);
          const fc = fl.getContext('2d');
          fc.imageSmoothingEnabled = false;
          fc.translate(cv.width, 0); fc.scale(-1, 1); fc.drawImage(cv, 0, 0);
          cv = fl;
        }
        cv._pngObj = true;
        cv._pngName = 'ambar_pepita';
        spriteCache.set(cacheKey, cv);
        return cv;
      }
    }

    // L1 de ninhos_ovos.jpeg: ninhos selvagens por bioma reduzidos a ~60% (com variante de ovo dourado quando v >= 10!)
    if (kind === 'nest') {
      const nestFile = theme === 'canyon'
        ? 'ninho_deserto'
        : theme === 'swamp'
          ? 'ninho_pantano'
          : theme === 'snow'
            ? 'ninho_gelo'
            : theme === 'volcano'
              ? 'ninho_vulcao'
              : 'ninho_floresta';
      const img = ninhosOvosPngImages.get(nestFile);
      if (img) {
        const hasGolden = (v | 0) >= 10;
        const flipX = Boolean((v | 0) & 1);
        const nestScale = 0.60;
        const cacheKey = `nest_bio_${nestFile}_sc${Math.round(nestScale * 100)}_${hasGolden ? 'gold' : 'std'}_${flipX ? 'f' : 'n'}`;
        if (spriteCache.has(cacheKey)) { spriteCacheStats.hits += 1; return spriteCache.get(cacheKey); }
        spriteCacheStats.misses += 1;
        const base = makeOffscreen(img.naturalWidth, img.naturalHeight);
        const bc = base.getContext('2d', { willReadFrequently: true });
        bc.imageSmoothingEnabled = false;
        if (flipX) { bc.translate(base.width, 0); bc.scale(-1, 1); }
        bc.drawImage(img, 0, 0);
        const cv = crispResample(base, Math.max(16, Math.round(img.naturalWidth * nestScale)), Math.max(12, Math.round(img.naturalHeight * nestScale)));
        const c = cv.getContext('2d');
        c.imageSmoothingEnabled = false;
        if (hasGolden) {
          const gEgg = ninhosOvosPngImages.get('ovo_dourado');
          if (gEgg) {
            const ew = Math.max(7, Math.round(gEgg.naturalWidth * 0.34));
            const eh = Math.max(9, Math.round(gEgg.naturalHeight * 0.34));
            c.drawImage(gEgg, Math.round((cv.width - ew) / 2), Math.max(1, Math.round(cv.height * 0.12)), ew, eh);
          }
        }
        cv._pngObj = true;
        cv._pngName = nestFile;
        cv._goldenNest = hasGolden;
        spriteCache.set(cacheKey, cv);
        return cv;
      }
    }

    let objName = null;
    let scale = 1.0;
    let flipX = false;
    let recolorRock = false;

    if (kind === 'mining_rock_large') {
      objName = 'rock_large';
      scale = 0.69;
      flipX = Boolean((v | 0) & 1);
      recolorRock = true;
    } else if (kind === 'mining_rock_medium') {
      objName = 'rock_medium';
      scale = 0.77;
      flipX = Boolean((v | 0) & 1);
      recolorRock = true;
    }
    if (!objName) return null;
    const img = objectPngImages.get(objName);
    if (!img) return null;

    const cacheKey = `obj_png_${objName}_${recolorRock ? biomeGroup : 'raw'}_sc${Math.round(scale * 100)}_${flipX ? 'f' : 'n'}`;
    if (spriteCache.has(cacheKey)) {
      spriteCacheStats.hits += 1;
      return spriteCache.get(cacheKey);
    }
    spriteCacheStats.misses += 1;

    let cv = makeOffscreen(img.naturalWidth, img.naturalHeight);
    const c = cv.getContext('2d', { willReadFrequently: recolorRock || scale !== 1 });
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0);

    if (recolorRock && biomeGroup !== 'lush') {
      recolorRockOrWoodBiomeCanvas(cv, biomeGroup, true);
    }
    if (Math.abs(scale - 1) > 0.001) {
      cv = crispResample(cv, Math.max(1, Math.round(cv.width * scale)), Math.max(1, Math.round(cv.height * scale)));
    }
    if (flipX) {
      const fl = makeOffscreen(cv.width, cv.height);
      const fc = fl.getContext('2d');
      fc.imageSmoothingEnabled = false;
      fc.translate(cv.width, 0);
      fc.scale(-1, 1);
      fc.drawImage(cv, 0, 0);
      cv = fl;
    }
    cv._pngObj = true;
    cv._pngName = objName;
    spriteCache.set(cacheKey, cv);
    return cv;
  }

  function getNaturePropSprite(kind, v = 0, theme = 'valley') {
    const campCv = getCampPropPngCanvas(kind, Boolean(v & 1) && (kind === 'camp_crates' || kind === 'camp_barrels' || kind === 'camp_firewood'));
    if (campCv) return campCv;
    const objCv = getFieldObjectPngCanvas(kind, v, theme);
    if (objCv) return objCv;
    // Pedras mineráveis pelo mapa alternam entre rock_medium / rock_large (objetos_base.jpeg) e mossy_rock (plantas.jpeg)
    if (kind === 'boulder' && objectPngImages.has('rock_medium') && objectPngImages.has('rock_large')) {
      const slot = Math.abs(v | 0) % 3;
      if (slot === 1) return getFieldObjectPngCanvas('mining_rock_medium', v, theme);
      if (slot === 2) return getFieldObjectPngCanvas('mining_rock_large', v, theme);
    }
    const biomeGroup = themeToBiomeGroup(theme);
    const pngName = resolvePlantPngName(kind, Math.abs(v | 0), biomeGroup, Math.abs(v | 0) & 7, theme);
    if (pngName && plantPngImages.has(pngName)) {
      return getPlantPropVariant(kind, v, theme, v * 4, v * 8);
    }
    return getNaturePropSpriteProcedural(kind, v, theme);
  }

  function getNaturePropSpriteProcedural(kind, v = 0, theme = 'valley') {
    const key = `nat_hd3_${kind}_${theme}_${v}`;
    if (tileCache.has(key)) return tileCache.get(key);
    const bp = getBiomeAssetPalette(theme);

    if (kind === 'tree_leaf') return getTreeSprite(v, theme, false);
    if (kind === 'tree_giant') return getTreeSprite(v, theme, true);

    // Helper compartilhado de tufo folhoso orgânico para arbustos e copas
    const paintOrganicCluster = (p, lx, ly, rx, ry, fam, seedK) => {
      p.ellipse(lx, ly, rx * 0.9, ry * 0.88, fam);
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2 + seedK * 0.77;
        const j = 0.88 + ((b + seedK) % 3) * 0.11;
        p.ellipse(lx + Math.cos(ang) * rx * 0.64 * j, ly + Math.sin(ang) * ry * 0.60 * j, rx * 0.42 * j, ry * 0.40 * j, fam);
      }
    };

    // Mato Alto / Gramíneas Pré-Históricas (44×30 — 5 variantes de tufos, alturas e microflores)
    if (kind === 'grass_tuft') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const cv = makeOffscreen(44, 30);
      const c = cv.getContext('2d');
      const rng = mulberry32(3107 + var5 * 149 + (theme === 'swamp' ? 9 : theme === 'forest' ? 23 : theme === 'canyon' ? 41 : theme === 'volcano' ? 67 : 0));
      const pal = theme === 'snow'
        ? { sh: '#4E6676', base: '#7B94A6', sage: '#99B2C2', mid: '#BDD2DF', tip: '#EEF6FA' }
        : theme === 'swamp'
        ? { sh: '#132D22', base: '#215442', sage: '#357359', mid: '#4E946C', tip: '#B2E09C' }
        : theme === 'forest'
          ? { sh: '#122914', base: '#205024', sage: '#367536', mid: '#569A42', tip: '#C0E272' }
          : theme === 'canyon'
            ? { sh: '#4E3218', base: '#84592B', sage: '#A6783C', mid: '#C8984C', tip: '#F0D684' }
            : theme === 'volcano'
              ? { sh: '#241B19', base: '#4B3630', sage: '#6B493A', mid: '#8C5B40', tip: '#DE884C' }
              : { sh: '#163518', base: '#285F24', sage: '#438438', mid: '#64A83E', tip: '#D6EB76' };

      // Sombra de contato macia na base do mato
      c.fillStyle = 'rgba(18, 28, 16, 0.24)';
      c.beginPath(); c.ellipse(22, 26, var5 === 2 ? 13 : 16, 3.8, 0, 0, Math.PI * 2); c.fill();

      // Sub-tufos variados entre 3, 4 e 5 agrupamentos orgânicos
      const clusterLayouts = [
        [[11, 25], [18, 27], [26, 26], [33, 25]],
        [[12, 26], [22, 27], [32, 25]],
        [[10, 26], [16, 25], [22, 27], [28, 25], [34, 26]],
        [[13, 25], [20, 26], [29, 27]],
        [[11, 26], [19, 24], [26, 27], [33, 25]]
      ];
      const clusters = clusterLayouts[var5];
      clusters.forEach(([bx, by], ciIdx) => {
        const blades = 4 + ((rng() * 3) | 0);
        const useSage = (ciIdx + var5) % 2 === 1;
        for (let i = 0; i < blades; i++) {
          const spread = ((i / Math.max(1, blades - 1)) - 0.5) * (var5 === 2 ? 12 : 16) + (rng() - 0.5) * 2.4;
          const h = (var5 === 1 ? 10 : 7) + ((rng() * 10) | 0);
          for (let s = 0; s < h; s++) {
            const t = s / h;
            const curve = spread * t * t;
            const px = Math.round(bx + curve);
            const py = Math.round(by - s + (t > 0.82 ? 1 : 0));
            c.fillStyle = t < 0.26 ? pal.sh : t < 0.58 ? (useSage ? pal.sage : pal.base) : t < 0.86 ? pal.mid : pal.tip;
            c.fillRect(px, py, s < 3 ? 2 : 1, 2);
          }
        }
      });

      // Microflores ocasionais em apenas 2 de 5 variantes para manter o chão calmo
      if ((theme === 'valley' || theme === 'forest') && (var5 === 0 || var5 === 3)) {
        const fx = var5 === 0 ? 15 : 26;
        const fy = var5 === 0 ? 16 : 17;
        c.fillStyle = var5 === 0 ? '#F7DF7C' : '#F4F3E6';
        c.fillRect(fx, fy, 2, 2);
        c.fillStyle = var5 === 0 ? '#FFF9DA' : '#E8C55A';
        c.fillRect(fx, fy, 1, 1);
      }
      tileCache.set(key, cv);
      return cv;
    }

    // Samambaia Pré-Histórica Rasteira (46×32 px — 5 variantes de leque, abertura e matiz)
    if (kind === 'fern_ground') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const p = createPainter(46, 32, { cx: 23, gy: 28, seed: 355 + var5 * 23, grain: false });
      const isSwamp = theme === 'swamp';
      const isSnow = theme === 'snow';
      const hueShift = var5 === 3 ? '#2F6F36' : var5 === 4 ? '#427A34' : '#3A743B';
      p.defFam('fernD', isSnow ? '#3A5864' : isSwamp ? '#1B4638' : '#1F4926', { hi: isSnow ? '#5B7E8C' : isSwamp ? '#316C57' : '#356E38', sh: '#102614' });
      p.defFam('fernM', isSnow ? '#5E8290' : isSwamp ? '#326E58' : hueShift, { hi: isSnow ? '#95B8C4' : isSwamp ? '#5CA07B' : '#6AA351', sh: '#193C1E' });
      p.defFam('fernL', isSnow ? '#8EB2BF' : isSwamp ? '#589A75' : (var5 === 2 ? '#78A64A' : '#659A4B'), { hi: isSnow ? '#DCEEF4' : '#BFE08A', sh: '#2D6031' });
      const veinCol = isSnow ? '#DCEEF4' : isSwamp ? '#A6D6A2' : '#C6DE82';

      const drawRadialFrond = (tx, ty, fam, withVein) => {
        const cx0 = 23;
        const cy0 = 22;
        const dx = tx - cx0;
        const dy = ty - cy0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        p.capsule(cx0, cy0, 2.2, tx, ty, 0.9, fam);
        for (let k = 1; k <= 4; k++) {
          const u = k / 5.2;
          const fx = cx0 + dx * u;
          const fy = cy0 + dy * u;
          const w = (1 - u * 0.55) * 4.6;
          p.capsule(fx, fy, 1.35, fx + nx * w + dx * 0.08, fy + ny * w + dy * 0.08, 0.65, fam);
          p.capsule(fx, fy, 1.35, fx - nx * w + dx * 0.08, fy - ny * w + dy * 0.08, 0.65, fam);
          if (withVein && k <= 3) p.dot(Math.round(fx), Math.round(fy), veinCol);
        }
      };

      const tilt = (var5 - 2) * 1.4;
      const openW = var5 === 1 ? 2 : var5 === 4 ? -2 : 0;
      drawRadialFrond(4 - openW, 24 + tilt * 0.5, 'fernD', false);
      drawRadialFrond(42 + openW, 24 - tilt * 0.5, 'fernD', false);
      drawRadialFrond(11, 28, 'fernD', false);
      drawRadialFrond(35, 28, 'fernD', false);
      drawRadialFrond(7 - openW * 0.5, 13 + tilt, 'fernM', true);
      drawRadialFrond(39 + openW * 0.5, 13 - tilt, 'fernM', true);
      if (var5 !== 2) {
        drawRadialFrond(15, 6 + (var5 === 4 ? 2 : 0), 'fernL', true);
        drawRadialFrond(31, 6 + (var5 === 1 ? 2 : 0), 'fernL', true);
      } else {
        drawRadialFrond(12, 9, 'fernL', true);
        drawRadialFrond(34, 9, 'fernL', true);
      }
      drawRadialFrond(23 + tilt * 0.7, 4 + (var5 === 3 ? 2 : 0), 'fernL', true);
      p.ellipse(23, 22, 4.2, 2.8, 'fernD');
      p.dot(23, 21, veinCol);

      p.outline(ci('#172B1A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 14, 0.32)';
      cc.beginPath(); cc.ellipse(23, 26, 18, 4.8, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Pinheiro Jurássico Artesanal (78×116 px — 5 variantes de matiz, largura e inclinação do ápice)
    if (kind === 'tree_pine') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const p = createPainter(78, 116, { cx: 39, gy: 110, seed: 84 + var5 * 19, grain: false });
      const isSnow = theme === 'snow';
      p.defFam('bark', isSnow ? '#523F38' : '#6A3D1C', { hi: isSnow ? '#856E63' : '#A66C3B', sh: '#281509' });
      const toneSets = isSnow
        ? [['#1C3947', '#2F5768', '#507F8F', '#D5EBF6'], ['#183444', '#2A5164', '#4B7B8C', '#CBE5F4'], ['#223D48', '#355D6A', '#568592', '#DEF0F8'], ['#1A353E', '#2D5460', '#4A7B86', '#D0E8F2'], ['#203A4D', '#325670', '#547F9B', '#E2F2FA']]
        : theme === 'swamp'
          ? [['#0E2E24', '#1E5242', '#367A62', '#62B284'], ['#0C2A20', '#1A4B3C', '#30725B', '#58A87B'], ['#123326', '#245844', '#3D8266', '#6AB88A'], ['#0F2B28', '#1C4E48', '#32746C', '#5EA99A'], ['#143422', '#265B3A', '#418252', '#70BA7C']]
          : [['#12331E', '#205832', '#3C8442', '#78BA48'], ['#0F2E22', '#1B4F3B', '#327858', '#68AC70'], ['#16361A', '#265C2A', '#47883A', '#88BE46'], ['#102D1C', '#1D4D2E', '#35743C', '#6EAA44'], ['#18341E', '#285934', '#448448', '#7EC050']];
      const [tone1, tone2, tone3, tone4] = toneSets[var5];
      const widthMult = [1.0, 0.88, 1.09, 0.94, 1.05][var5];
      const tipShift = [0, -2, 2, -1, 1.5][var5];
      p.defFam('pineD', tone1, { hi: tone2, sh: '#0E2218' });
      p.defFam('pineM', tone2, { hi: tone3, sh: tone1 });
      p.defFam('pineL', tone3, { hi: tone4, sh: tone2 });
      p.defFam('pineTop', tone4, { hi: isSnow ? '#FFFFFF' : '#DCE48E', sh: isSnow ? '#9BC2D6' : tone3 });
      if (isSnow) p.defFam('snowCap', '#EEF7FC', { hi: '#FFFFFF', sh: '#B4D2E4' });

      p.capsule(39, 108, 7.6, 39 + tipShift * 0.4, 73, 5.2, 'bark');
      p.capsule(35, 106, 4.0, 23, 110, 1.8, 'bark');
      p.capsule(43, 106, 4.0, 55, 110, 1.8, 'bark');
      p.capsule(37, 107, 3.2, 31, 111, 1.6, 'bark');
      p.capsule(41, 107, 3.2, 47, 111, 1.6, 'bark');
      for (let y = 75; y <= 106; y += 2) {
        p.dot(36, y, '#2B1A0E');
        p.dot(39, y + 1, '#A4754B');
        p.dot(42, y, '#321F11');
      }

      const paintPineTier = (topY, botY, halfW, lobes, famDark, famLit, seedT) => {
        const hw = Math.min(36, halfW * widthMult);
        const cxT = 39 + tipShift * (1 - topY / 90);
        p.poly([[cxT, topY], [cxT + hw * 0.92, botY - 2], [cxT, botY + 3], [cxT - hw * 0.92, botY - 2]], famDark);
        for (let i = 0; i < lobes; i++) {
          const t = lobes === 1 ? 0 : (i / (lobes - 1)) * 2 - 1;
          const asym = ((i + var5 + seedT) % 3 - 1) * 1.3;
          const tipX = cxT + t * hw + asym;
          const tipY = botY + (1 - Math.abs(t)) * 5.2 + ((i + seedT) % 2) * 2.2;
          const rootX = cxT + t * hw * 0.35;
          const rootY = topY + 3 + Math.abs(t) * 4;
          p.poly([
            [rootX - 3.3, rootY],
            [rootX + 3.3, rootY],
            [tipX + (t >= 0 ? 3.2 : 1.6), tipY],
            [tipX, tipY + 3.4],
            [tipX - (t <= 0 ? 3.2 : 1.6), tipY]
          ], i === 0 || i === lobes - 1 ? famDark : famLit);
        }
        const snowDensity = isSnow ? (var5 === 2 ? lobes : Math.max(2, lobes - 1)) : Math.max(2, lobes - 1);
        for (let i = 0; i < snowDensity; i++) {
          const t = (i / Math.max(1, snowDensity - 1)) * 1.4 - 0.85;
          const hx = cxT + t * hw * 0.72;
          const hy = topY + 5 + Math.abs(t) * 7;
          if (isSnow) {
            p.ellipse(hx, hy + 1, var5 === 1 ? 3.8 : 4.8, 2.2, 'snowCap');
          } else {
            p.rect(hx, hy, 2, 1, '#C4DA7C');
          }
        }
      };

      paintPineTier(58, 86, 33, 7, 'pineD', 'pineM', 1);
      paintPineTier(44, 72, 28, 7, 'pineD', 'pineM', 2);
      paintPineTier(30, 56, 23, 5, 'pineM', 'pineL', 3);
      paintPineTier(17, 40, 17, 5, 'pineM', 'pineL', 4);
      paintPineTier(5,  26, 11, 3, 'pineL', 'pineTop', 5);
      p.poly([[39 + tipShift, 2], [43 + tipShift, 12], [35 + tipShift, 12]], isSnow ? 'snowCap' : 'pineTop');
      p.dot(38 + tipShift, 6, isSnow ? '#FFFFFF' : '#EAEB98');
      p.dot(37 + tipShift, 10, isSnow ? '#E6F5FC' : '#D6DF8A');

      p.outline(ci('#15261A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 16, 0.34)';
      cc.beginPath(); cc.ellipse(41, 110, 30 * widthMult, 8.6, 0, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = 'rgba(12, 22, 14, 0.24)';
      cc.beginPath(); cc.ellipse(39, 110, 16, 4.8, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Palmeira / Cicadácea Pré-Histórica (82×106 px — 5 curvaturas, alturas e matizes de frondes)
    if (kind === 'tree_palm') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const p = createPainter(82, 106, { cx: 41, gy: 100, seed: 124 + var5 * 17, grain: true });
      const fM = theme === 'canyon'
        ? ['#4C7E2E', '#588632', '#42722A', '#5E8A38', '#4A7938'][var5]
        : ['#3A7C32', '#448636', '#327034', '#4B8A30', '#347A40'][var5];
      const fL = theme === 'canyon'
        ? ['#78A840', '#86B446', '#6C9A3A', '#8FB84C', '#74A248'][var5]
        : ['#6AAE40', '#78BA46', '#5FA240', '#84BE44', '#60AE50'][var5];
      p.defFam('trunk', '#8C5828', { hi: '#C89154', sh: '#3E220D' });
      p.defFam('frondD', theme === 'canyon' ? '#2F581E' : '#1E4F22', { hi: '#467E32', sh: '#0F2A12' });
      p.defFam('frondM', fM, { hi: fL, sh: '#1C441A' });
      p.defFam('frondL', fL, { hi: '#E4EE7C', sh: '#306B28' });
      p.defFam('crown', var5 === 3 ? '#8C6226' : '#4D321B', { hi: var5 === 3 ? '#C89C44' : '#7D5432', sh: '#29190C' });

      const bend = [8.5, -8.5, 0, 5.5, -5.5][var5];
      const crownY = [32, 35, 30, 37, 33][var5];
      const midX = 41 + bend;
      const crownX = 41 + bend * 0.2;
      p.capsule(41, 98, 7.2, midX, 66, 5.2, 'trunk');
      p.capsule(midX, 66, 5.2, crownX, crownY, 3.8, 'trunk');
      p.capsule(37, 97, 3.6, 27, 100, 1.8, 'trunk');
      p.capsule(45, 97, 3.6, 55, 100, 1.8, 'trunk');
      p.capsule(40, 98, 2.8, 35, 101, 1.5, 'trunk');
      for (let y = crownY + 5; y <= 93; y += 5) {
        const u = (y - crownY) / (98 - crownY);
        const segX = u < 0.5 ? (crownX + (midX - crownX) * (u * 2)) : (midX + (41 - midX) * ((u - 0.5) * 2));
        const ringW = Math.round(6 + u * 4);
        p.rect(Math.round(segX - ringW / 2), y, ringW, 1, '#3E2614');
        p.rect(Math.round(segX - ringW / 2 + 1), y + 1, Math.max(3, ringW - 2), 1, '#C5986A');
      }

      const drawPalmFrond = (tx, ty, archY, fam, lit) => {
        const mx = (crownX + tx) * 0.5;
        const my = (crownY + ty) * 0.5 - archY;
        p.capsule(crownX, crownY, 3.0, mx, my, 2.2, fam);
        p.capsule(mx, my, 2.2, tx, ty, 1.0, fam);
        const side = tx < crownX ? -1 : 1;
        for (let k = 1; k <= 6; k++) {
          const u = k / 7;
          const inv = 1 - u;
          const fx = inv * inv * crownX + 2 * inv * u * mx + u * u * tx;
          const fy = inv * inv * crownY + 2 * inv * u * my + u * u * ty;
          const drop = 5.5 + (1 - Math.abs(u - 0.5) * 1.4) * 5.2;
          p.capsule(fx, fy, 1.45, fx + side * (2.6 + u * 2.2), fy + drop, 0.55, fam);
          if (lit && k <= 4) p.dot(Math.round(fx), Math.round(fy - 1), '#D6DE86');
        }
      };

      const span = var5 === 1 ? -2 : var5 === 4 ? 2 : 0;
      drawPalmFrond(6 - span, crownY + 22, 8, 'frondD', false);
      drawPalmFrond(76 + span, crownY + 22, 8, 'frondD', false);
      drawPalmFrond(13, crownY + 28, 5, 'frondD', false);
      drawPalmFrond(69, crownY + 28, 5, 'frondD', false);
      drawPalmFrond(7 - span, crownY, 11, 'frondM', true);
      drawPalmFrond(75 + span, crownY, 11, 'frondM', true);
      drawPalmFrond(16, crownY - 20, 9, 'frondL', true);
      drawPalmFrond(66, crownY - 20, 9, 'frondL', true);
      drawPalmFrond(31, crownY - 26, 6, 'frondL', true);
      drawPalmFrond(51, crownY - 26, 6, 'frondL', true);
      p.ellipse(crownX, crownY + 1, 5.2, 3.8, 'frondD');
      p.ellipse(crownX - 3, crownY + 3, 2.8, 2.8, 'crown');
      p.ellipse(crownX + 3, crownY + 3, 2.8, 2.8, 'crown');
      if (var5 === 0 || var5 === 3) p.ellipse(crownX, crownY + 5, 2.5, 2.5, 'crown');

      p.outline(ci('#18291A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(16, 26, 16, 0.32)';
      cc.beginPath(); cc.ellipse(44, 100, 27, 7.4, 0, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = 'rgba(14, 22, 14, 0.22)';
      cc.beginPath(); cc.ellipse(41, 100, 14, 4.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Samambaia Pré-Histórica Média (56×56 px — frondes radiais recortadas com nervuras claras)
    if (kind === 'tree_fern') {
      const p = createPainter(56, 56, { cx: 28, gy: 52, seed: 164 + v * 9, grain: true });
      p.defFam('stem', '#543A26', { hi: '#825E40', sh: '#2A1C12' });
      p.defFam('fernD', '#1E4C2A', { hi: '#347440', sh: '#112B17' });
      p.defFam('fernM', '#3B783D', { hi: '#68A352', sh: '#1D4422' });
      p.defFam('fernL', '#659C4B', { hi: '#D4E082', sh: '#326634' });
      p.capsule(28, 51, 4.6, 28, 32, 3.4, 'stem');
      p.capsule(25, 50, 2.4, 20, 52, 1.3, 'stem');
      p.capsule(31, 50, 2.4, 36, 52, 1.3, 'stem');
      for (let y = 35; y <= 49; y += 4) p.rect(26, y, 4, 1, '#2B1C11');
      const drawTreeFernFrond = (tx, ty, fam, vein) => {
        p.capsule(28, 31, 2.8, tx, ty, 1.2, fam);
        for (let k = 1; k <= 4; k++) {
          const u = k / 5;
          const fx = 28 + (tx - 28) * u;
          const fy = 31 + (ty - 31) * u;
          p.capsule(fx, fy, 1.5, fx + (tx < 28 ? -2 : 2), fy + 4.8 * (1 - u * 0.35), 0.65, fam);
          if (vein) p.dot(Math.round(fx), Math.round(fy), '#C6DE82');
        }
      };
      drawTreeFernFrond(5, 35, 'fernD', false);
      drawTreeFernFrond(51, 35, 'fernD', false);
      drawTreeFernFrond(7, 17, 'fernM', true);
      drawTreeFernFrond(49, 17, 'fernM', true);
      drawTreeFernFrond(17, 8, 'fernL', true);
      drawTreeFernFrond(39, 8, 'fernL', true);
      drawTreeFernFrond(28, 5, 'fernL', true);
      p.ellipse(28, 30, 5.8, 3.8, 'fernD');
      p.outline(ci('#172B1A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 14, 0.30)';
      cc.beginPath(); cc.ellipse(29, 52, 20, 5.4, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Troncos Caídos (2 variações fiéis às referências, adaptadas por bioma: 64×40 px)
    // v%2===0: Tronco oco com musgo no dorso e 3 cogumelos na lateral | v%2===1: Tronco rachado/desgastado com broto verde saindo da fenda
    if (kind === 'fallen_log') {
      const varIdx = Math.abs(v | 0) % 2;
      const p = createPainter(64, 40, { cx: 32, gy: 35, seed: 192 + varIdx * 31, grain: false, cleanShading: true, outlineHex: bp.woodOut });
      p.defFam('bark', bp.wood, { hi: bp.woodHi, sh: bp.woodSh, edge: bp.woodOut });
      p.defFam('wood', bp.woodCut, { hi: bp.woodCutHi, sh: bp.woodCutSh, edge: bp.woodOut });
      p.defFam('hollow', '#26180E', { hi: '#442C1B', sh: '#170E08', edge: bp.woodOut });
      p.defFam('moss', bp.moss, { hi: bp.mossHi, sh: bp.mossSh, edge: bp.woodOut });
      p.defFam('mushCap', '#A65B38', { hi: '#D68D60', sh: '#5E2F1A', edge: bp.woodOut });
      p.defFam('mushStem', '#DFCFB4', { hi: '#F7EFE0', sh: '#9C8B72', edge: bp.woodOut });
      p.defFam('sprout', '#558B3B', { hi: '#9BC964', sh: '#284C1E', edge: '#1C3018' });

      if (varIdx === 0) {
        // Variação 1 — Tronco oco inclinado com abertura à esquerda, musgo no dorso e 3 cogumelos na lateral
        p.capsule(16, 26, 8.6, 51, 15, 7.2, 'bark');
        // Dois toquinhos de galho quebrado
        p.capsule(40, 14, 2.4, 45, 7, 1.1, 'bark');
        p.capsule(40, 22, 2.2, 48, 25, 1.0, 'bark');
        // Ponta direita lascada
        p.capsule(51, 13, 3.2, 56, 12, 1.6, 'bark');
        p.capsule(51, 17, 3.0, 57, 18, 1.5, 'bark');
        // Textura longitudinal da casca
        for (let i = 0; i < 7; i++) {
          const u = 0.16 + i * 0.12;
          const bx = 16 + 35 * u;
          const by = 26 - 11 * u;
          p.rect(bx - 3, by - 2 + (i % 2) * 3, 6, 1, bp.woodSh);
          p.rect(bx - 2, by - 4, 4, 1, bp.woodHi);
        }
        // Abertura oca chanfrada à esquerda com parede de madeira e cavidade escura
        p.ellipse(15, 26, 5.4, 8.4, 'wood');
        p.ellipse(15.5, 26.5, 3.6, 6.2, 'hollow');
        if (bp.hasMoss) {
          paintOrganicCluster(p, 26, 17, 6.2, 2.6, 'moss', 1);
          paintOrganicCluster(p, 38, 13, 5.0, 2.2, 'moss', 2);
          paintOrganicCluster(p, 48, 14, 4.2, 1.9, 'moss', 3);
          paintOrganicCluster(p, 28, 28, 4.6, 2.0, 'moss', 4);
          // 3 cogumelos marrons brotando na lateral direita
          p.rect(41, 21, 2, 3, 'mushStem'); p.ellipse(42, 20, 3.2, 1.6, 'mushCap');
          p.rect(39, 23, 2, 2, 'mushStem'); p.ellipse(40, 23, 2.5, 1.3, 'mushCap');
          p.rect(44, 23, 1, 2, 'mushStem'); p.ellipse(44.5, 22.5, 1.9, 1.1, 'mushCap');
        } else if (bp.hasSnow) {
          paintOrganicCluster(p, 28, 16, 6.8, 2.6, 'moss', 1);
          paintOrganicCluster(p, 42, 12, 6.0, 2.4, 'moss', 2);
        }
      } else {
        // Variação 2 — Tronco rachado/desgastado com casca fendida, madeira clara exposta e broto verde saindo da fenda
        p.capsule(13, 14, 6.8, 49, 29, 8.2, 'bark');
        // Ponta esquerda lascada + galho lateral esquerdo
        p.capsule(12, 11, 2.6, 7, 9, 1.2, 'bark');
        p.capsule(11, 16, 2.8, 6, 16, 1.3, 'bark');
        p.capsule(22, 21, 2.4, 14, 24, 1.1, 'bark');
        // Casca fendida mostrando madeira clara e cavidade oca na ponta direita
        p.capsule(36, 23, 3.6, 48, 29, 4.8, 'wood');
        p.ellipse(50, 29, 5.2, 7.6, 'wood');
        p.ellipse(50.5, 29.5, 3.4, 5.4, 'hollow');
        // Fenda escura central no dorso do tronco
        p.capsule(28, 17, 1.4, 38, 21, 1.7, 'hollow');
        for (let i = 0; i < 6; i++) {
          const u = 0.15 + i * 0.13;
          const bx = 13 + 36 * u;
          const by = 14 + 15 * u;
          p.rect(bx - 2, by + (i % 2) * 2, 5, 1, bp.woodSh);
          p.rect(bx - 1, by - 3, 4, 1, bp.woodHi);
        }
        // Broto verde delicado saindo da fenda central (em biomas férteis) ou cobertura de neve (Tundra)
        if (bp.hasMoss) {
          p.capsule(35, 19, 0.9, 39, 11, 0.7, 'sprout');
          p.ellipse(36, 13, 2.6, 1.5, 'sprout');
          p.ellipse(42, 14, 2.6, 1.5, 'sprout');
          p.ellipse(40, 9, 2.4, 1.7, 'sprout');
          p.ellipse(38, 10, 2.0, 1.4, 'sprout');
        } else if (bp.hasSnow) {
          paintOrganicCluster(p, 24, 14, 6.2, 2.3, 'moss', 3);
          paintOrganicCluster(p, 41, 22, 5.8, 2.2, 'moss', 4);
        }
      }

      p.outline(ci(bp.woodOut));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 20, 14, 0.30)';
      cc.beginPath(); cc.ellipse(32, 32, 27, 6.2, varIdx === 0 ? -0.18 : 0.20, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Pedras (2 variações fiéis às referências, adaptadas por bioma)
    // v%2===0: Pedra arredondada com musgo no topo e base | v%2===1: Conjunto de pedras angulares em camadas com tufos de grama
    if (kind === 'boulder' || kind === 'river_rock') {
      const isRiverRock = kind === 'river_rock';
      const varIdx = isRiverRock ? 0 : (Math.abs(v | 0) % 2);
      const W = varIdx === 1 ? 56 : 48;
      const H = varIdx === 1 ? 44 : 40;
      const cx = W / 2;
      const gy = H - 5;
      const p = createPainter(W, H, { cx, gy, seed: 214 + varIdx * 37, grain: false, cleanShading: true, outlineHex: bp.rockOut });
      p.defFam('rock', bp.rock, { hi: bp.rockHi, sh: bp.rockSh, edge: bp.rockOut });
      p.defFam('rockDark', mixHex(bp.rock, bp.rockSh, 0.38), { hi: bp.rock, sh: mixHex(bp.rockSh, bp.rockOut, 0.4), edge: bp.rockOut });
      p.defFam('moss', bp.moss, { hi: bp.mossHi, sh: bp.mossSh, edge: bp.rockOut });
      p.defFam('grass', bp.grass, { hi: bp.grassHi, sh: bp.mossSh, edge: bp.rockOut });

      if (varIdx === 0) {
        // Variação 1 — Pedra arredondada/facetada com musgo no topo e tufos na base (48×40 px)
        p.poly([[7, 30], [9, 17], [17, 10], [28, 9], [38, 15], [42, 24], [39, 32], [23, 34], [11, 33]], 'rock');
        // Facetas volumosas suaves e fendas de rocha
        p.poly([[11, 18], [19, 10], [31, 12], [35, 19], [23, 21]], 'rock');
        p.poly([[23, 21], [35, 19], [41, 26], [35, 32], [24, 31]], 'rockDark');
        p.poly([[9, 24], [19, 22], [23, 32], [11, 32]], 'rock');
        p.capsule(22, 17, 0.65, 25, 29, 0.55, 'rockDark');
        p.capsule(13, 21, 0.55, 22, 23, 0.50, 'rockDark');
        p.rect(19, 12, 8, 2, bp.rockHi);
        if (!isRiverRock && bp.hasMoss) {
          paintOrganicCluster(p, 16, 13, 4.6, 2.2, 'moss', 1);
          paintOrganicCluster(p, 32, 16, 4.2, 2.2, 'moss', 2);
          paintOrganicCluster(p, 37, 25, 2.8, 1.6, 'moss', 3);
          // Tufinhos de grama/musgo abraçando a base esquerda e direita
          p.rect(8, 31, 6, 2, 'grass'); p.rect(9, 29, 2, 2, 'grass'); p.rect(12, 30, 2, 2, 'grass');
          p.rect(34, 31, 6, 2, 'grass'); p.rect(37, 29, 2, 2, 'grass');
        } else if (!isRiverRock && bp.hasSnow) {
          paintOrganicCluster(p, 23, 12, 9.2, 3.6, 'moss', 1);
          paintOrganicCluster(p, 34, 17, 4.8, 2.2, 'moss', 2);
        }
      } else {
        // Variação 2 — Conjunto de pedras angulares em blocos escalonados 3D com tufos de grama entre fendas (56×44 px)
        const drawBlock = (bx, by, bw, bh, famSide = 'rockDark') => {
          // Topo plano iluminado + frente/lado sombreados
          p.poly([[bx, by], [bx + bw * 0.5, by - bh * 0.42], [bx + bw, by], [bx + bw * 0.5, by + bh * 0.42]], 'rock');
          p.poly([[bx, by], [bx + bw * 0.5, by + bh * 0.42], [bx + bw * 0.5, by + bh], [bx, by + bh * 0.58]], famSide);
          p.poly([[bx + bw * 0.5, by + bh * 0.42], [bx + bw, by], [bx + bw, by + bh * 0.58], [bx + bw * 0.5, by + bh]], 'rockDark');
          p.rect(bx + bw * 0.32, by - bh * 0.12, Math.max(3, bw * 0.34), 2, bp.rockHi);
        };
        // Camada traseira / topo
        drawBlock(22, 12, 16, 12, 'rock');
        drawBlock(11, 18, 15, 12, 'rock');
        drawBlock(34, 19, 14, 11, 'rockDark');
        // Camada média
        drawBlock(17, 21, 18, 12, 'rock');
        drawBlock(5, 25, 13, 10, 'rock');
        drawBlock(39, 26, 12, 10, 'rockDark');
        // Camada frontal
        drawBlock(12, 29, 15, 10, 'rock');
        drawBlock(29, 28, 18, 11, 'rock');
        drawBlock(24, 33, 11, 8, 'rockDark');
        if (bp.hasMoss) {
          // Pequenos tufos de grama saindo das frestas entre os blocos
          const tufts = [[20, 14], [14, 24], [32, 25], [39, 22], [23, 33]];
          tufts.forEach(([gx, gy0]) => {
            p.rect(gx, gy0 - 3, 1, 4, 'grass');
            p.rect(gx + 2, gy0 - 4, 1, 5, 'grass');
            p.rect(gx - 1, gy0 - 2, 1, 3, bp.grassHi);
          });
        } else if (bp.hasSnow) {
          p.ellipse(30, 11, 5.5, 2.2, 'moss');
          p.ellipse(26, 20, 6.2, 2.4, 'moss');
          p.ellipse(38, 27, 5.5, 2.2, 'moss');
        }
      }

      p.outline(ci(bp.rockOut));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      if (isRiverRock) {
        cc.fillStyle = 'rgba(225, 250, 255, 0.68)';
        cc.beginPath(); cc.ellipse(cx, gy, 19, 5.0, 0, 0, Math.PI * 2); cc.fill();
      } else {
        cc.fillStyle = 'rgba(14, 20, 14, 0.30)';
        cc.beginPath(); cc.ellipse(cx + 1, gy, varIdx === 1 ? 24 : 20, 5.8, 0, 0, Math.PI * 2); cc.fill();
      }
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Carvalho Antigo com raízes aparentes e copa em tufos orgânicos recortados (88×116 px — 5 variantes)
    if (kind === 'tree_oak') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const p = createPainter(88, 116, { cx: 44, gy: 110, seed: 288 + var5 * 29, grain: true });
      const midTones = ['#2F722D', '#3B7E32', '#28682C', '#487A2A', '#246638'];
      const topTones = ['#78B23C', '#8AC246', '#6AA43C', '#A4BE44', '#5EA852'];
      const lean = [0, -2.5, 2.2, -1.2, 2.8][var5];
      const spX = [1.0, 0.93, 1.07, 0.90, 1.05][var5];
      const topOff = [0, -3, 2, -2, 1][var5];
      p.defFam('bark', '#683D1B', { hi: '#A66E3A', sh: '#2A1608' });
      p.defFam('moss', '#468630', { hi: '#C2E46E', sh: '#1A3E14' });
      p.defFam('leafD', '#133217', { hi: '#275A26', sh: '#0A1E0D' });
      p.defFam('leafM', midTones[var5], { hi: '#5FA240', sh: '#18401B' });
      p.defFam('leafL', topTones[var5], { hi: '#ECF082', sh: '#38722C' });
      // Tronco largo antigo com casca texturizada e 4 raízes espraiadas
      p.capsule(44, 106, 11.4, 44 + lean, 67 + topOff, 8.2, 'bark');
      p.capsule(38, 102, 5.8, 21, 109, 2.6, 'bark');
      p.capsule(50, 102, 5.8, 67, 109, 2.6, 'bark');
      p.capsule(41, 104, 4.8, 32, 111, 2.3, 'bark');
      p.capsule(47, 104, 4.8, 57, 111, 2.3, 'bark');
      p.capsule(40 + lean, 72 + topOff, 4.8, 21 + lean, 56 + topOff, 3.0, 'bark');
      p.capsule(48 + lean, 72 + topOff, 4.8, 67 + lean, 56 + topOff, 3.0, 'bark');
      for (let y = 70; y <= 104; y += 2) {
        p.dot(39 + lean * 0.4, y, '#2D1B0E');
        p.dot(43 + lean * 0.4, y + 1, '#A4754B');
        p.dot(47 + lean * 0.4, y, '#321E10');
        p.dot(50 + lean * 0.4, y + 1, '#26160B');
      }
      p.ellipse(34, 106, 5.4, 2.6, 'moss');
      p.ellipse(54, 106, 4.6, 2.2, 'moss');
      // Copa larga em tufos orgânicos sobrepostos (variando silhueta por var5)
      const cxO = 44 + lean;
      const sk = var5 * 3;
      paintOrganicCluster(p, cxO - 22 * spX, 58 + topOff, 18, 12.5, 'leafD', 1 + sk);
      paintOrganicCluster(p, cxO + 22 * spX, 58 + topOff, 18, 12.5, 'leafD', 2 + sk);
      paintOrganicCluster(p, cxO, 62 + topOff, 24 * spX, 13.5, 'leafD', 3 + sk);
      paintOrganicCluster(p, cxO - 25 * spX, 44 + topOff, 16, 14, 'leafM', 4 + sk);
      paintOrganicCluster(p, cxO + 25 * spX, 44 + topOff, 16, 14, 'leafM', 5 + sk);
      paintOrganicCluster(p, cxO - 9, 44 + topOff, 19, 15, 'leafM', 6 + sk);
      paintOrganicCluster(p, cxO + 10, 45 + topOff, 18, 14.5, 'leafM', 7 + sk);
      paintOrganicCluster(p, cxO - 17 * spX, 29 + topOff, 15.5, 12.5, 'leafL', 8 + sk);
      paintOrganicCluster(p, cxO + 14 * spX, 30 + topOff, 14.5, 11.5, 'leafM', 9 + sk);
      paintOrganicCluster(p, cxO - 1, 21 + topOff, 18, 13, 'leafL', 10 + sk);
      paintOrganicCluster(p, cxO - (var5 === 2 ? -6 : 6), 14 + topOff, 11.5, 8.2, 'leafL', 11 + sk);
      for (let i = 0; i < 28; i++) {
        p.rect(18 + ((i * 11 + var5 * 7) % 50), 10 + topOff + ((i * 5) % 20), 2, 1, var5 === 3 ? '#F2E688' : '#EAE89A');
      }
      p.outline(ci('#18291A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 14, 0.34)';
      cc.beginPath(); cc.ellipse(46, 110, 35 * spX, 10.2, 0, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = 'rgba(14, 22, 14, 0.24)';
      cc.beginPath(); cc.ellipse(44, 110, 20, 6.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Arbusto Florido Orgânico (44×36 px — 5 variantes de folhagem, silhueta e paletas florais)
    if (kind === 'flower_bush') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const p = createPainter(44, 36, { cx: 22, gy: 32, seed: 312 + var5 * 23, grain: true });
      const leafSets = [
        ['#153A1B', '#327B32', '#72B042'],
        ['#12341F', '#296E3C', '#62A650'],
        ['#193B1A', '#3B7F2D', '#80B644'],
        ['#183622', '#316E46', '#6AA65E'],
        ['#163C1A', '#35782F', '#74AE40']
      ];
      const [lD, lM, lL] = leafSets[var5];
      p.defFam('leafD', lD, { hi: '#2B6830', sh: '#0B220F' });
      p.defFam('leafM', lM, { hi: '#68AC48', sh: '#19471E' });
      p.defFam('leafL', lL, { hi: '#E2EE7A', sh: '#347430' });
      if (var5 === 1 || var5 === 4) {
        // Silhueta larga e baixa
        paintOrganicCluster(p, 11, 25, 9.8, 6.6, 'leafD', 1 + var5);
        paintOrganicCluster(p, 33, 25, 9.8, 6.6, 'leafD', 2 + var5);
        paintOrganicCluster(p, 22, 26, 12.2, 7.2, 'leafM', 3 + var5);
        paintOrganicCluster(p, 16, 19, 8.6, 5.8, 'leafM', 4 + var5);
        paintOrganicCluster(p, 28, 19, 8.6, 5.8, 'leafM', 5 + var5);
        paintOrganicCluster(p, 22, 16, 8.2, 5.4, 'leafL', 6 + var5);
      } else if (var5 === 3) {
        // Silhueta assimétrica em 2 copinhas
        paintOrganicCluster(p, 13, 24, 9.2, 7.2, 'leafD', 10);
        paintOrganicCluster(p, 30, 25, 9.4, 6.4, 'leafD', 11);
        paintOrganicCluster(p, 19, 25, 10.6, 7.6, 'leafM', 12);
        paintOrganicCluster(p, 14, 16, 8.0, 6.8, 'leafM', 13);
        paintOrganicCluster(p, 29, 19, 7.6, 5.6, 'leafM', 14);
        paintOrganicCluster(p, 16, 12, 7.4, 5.8, 'leafL', 15);
      } else {
        // Silhueta arredondada compacta
        paintOrganicCluster(p, 13, 24, 9.0, 7.0, 'leafD', 1 + var5);
        paintOrganicCluster(p, 31, 24, 9.0, 7.0, 'leafD', 2 + var5);
        paintOrganicCluster(p, 22, 25, 11.0, 7.8, 'leafM', 3 + var5);
        paintOrganicCluster(p, 15, 17, 7.8, 6.4, 'leafM', 4 + var5);
        paintOrganicCluster(p, 29, 18, 7.4, 6.0, 'leafM', 5 + var5);
        paintOrganicCluster(p, 22, 14, 8.8, 6.4, 'leafL', 6 + var5);
      }
      const flowerPalettes = [
        ['#F5DF78', '#F8F6E8', '#E498A8'],
        ['#F2A2B4', '#F8F6E8', '#F5DF78'],
        ['#A8CBEB', '#F8F6E8', '#EBD98A'],
        ['#F2AE5C', '#F8E37C', '#FFF7E0'],
        ['#C9A8E8', '#F8F4EC', '#F2DC84']
      ];
      const fCols = flowerPalettes[var5];
      const pointSets = [
        [[12, 18], [17, 13], [23, 11], [29, 15], [26, 22], [16, 24], [32, 21]],
        [[10, 21], [16, 16], [22, 14], [28, 17], [34, 21], [20, 24]],
        [[13, 17], [19, 12], [26, 13], [31, 18], [24, 21], [15, 23]],
        [[12, 13], [18, 10], [16, 20], [27, 17], [31, 22], [22, 23]],
        [[11, 20], [17, 15], [24, 15], [30, 18], [27, 23], [15, 24], [33, 22]]
      ];
      pointSets[var5].forEach(([fx, fy], idx) => {
        p.rect(fx, fy, 2, 2, fCols[idx % fCols.length]);
        p.dot(fx, fy, '#FFFDF2');
      });
      p.outline(ci('#182B1B'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 14, 0.28)';
      cc.beginPath(); cc.ellipse(22, 32, var5 === 1 || var5 === 4 ? 17.5 : 16, 4.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Samambaia Arbórea Gigante Jurássica (Floresta Densa: 72×94 px — frondes recortadas com nervuras claras)
    if (kind === 'tree_fern_giant') {
      const p = createPainter(72, 94, { cx: 36, gy: 89, seed: 344 + v * 19, grain: true });
      p.defFam('stem', '#5B3E26', { hi: '#8A6443', sh: '#2C1D11' });
      p.defFam('fernD', '#1A4526', { hi: '#2F6A3B', sh: '#0E2615' });
      p.defFam('fernM', '#33703C', { hi: '#609D52', sh: '#1C4423' });
      p.defFam('fernL', '#5F9A4D', { hi: '#D6E284', sh: '#346E36' });
      const curve = v % 2 === 0 ? 4.0 : -4.0;
      p.capsule(36, 88, 5.8, 36 + curve, 58, 4.5, 'stem');
      p.capsule(36 + curve, 58, 4.5, 36, 36, 3.6, 'stem');
      p.capsule(33, 87, 3.0, 26, 90, 1.5, 'stem');
      p.capsule(39, 87, 3.0, 46, 90, 1.5, 'stem');
      for (let y = 40; y <= 84; y += 5) {
        p.rect(34, y, 5, 1, '#2D1D11');
        p.rect(34, y + 1, 4, 1, '#946C49');
      }
      const drawGiantFrond = (tx, ty, fam, vein) => {
        p.capsule(36, 36, 3.2, tx, ty, 1.3, fam);
        for (let k = 1; k <= 5; k++) {
          const u = k / 6;
          const fx = 36 + (tx - 36) * u;
          const fy = 36 + (ty - 36) * u;
          p.capsule(fx, fy, 1.6, fx + (tx < 36 ? -2.2 : 2.2), fy + 6.2 * (1 - u * 0.35), 0.7, fam);
          if (vein) p.dot(Math.round(fx), Math.round(fy), '#C6DE84');
        }
      };
      drawGiantFrond(5, 50, 'fernD', false);
      drawGiantFrond(67, 50, 'fernD', false);
      drawGiantFrond(6, 31, 'fernM', true);
      drawGiantFrond(66, 31, 'fernM', true);
      drawGiantFrond(14, 15, 'fernL', true);
      drawGiantFrond(58, 15, 'fernL', true);
      drawGiantFrond(29, 7, 'fernL', true);
      drawGiantFrond(44, 8, 'fernL', true);
      p.ellipse(36, 35, 7.2, 4.6, 'fernD');
      p.outline(ci('#162919'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 14, 0.32)';
      cc.beginPath(); cc.ellipse(37, 89, 25, 6.8, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Árvore de Copa Cheia e Limpa (84×112 px — 5 variantes de matiz e silhueta)
    if (kind === 'tree_willow') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const p = createPainter(84, 112, { cx: 42, gy: 106, seed: 378 + var5 * 31, grain: false });
      p.defFam('bark', '#6C4222', { hi: '#A26B3E', sh: '#321D0E', edge: '#1C1008' });
      const toneShift = ['#2A6D4C', '#2E7250', '#266848', '#337444', '#226052'][var5];
      const lightShift = ['#5FA26E', '#6AAE74', '#569868', '#72AE60', '#509A7A'][var5];
      const topShift = ['#92C280', '#9EC886', '#84BA7A', '#A8CC76', '#80BA92'][var5];
      const wOff = [0, -3, 3, -1.5, 2][var5];
      const hOff = [0, -3, 2, 1, -2][var5];
      p.defFam('leafD', '#14382A', { hi: '#245A44', sh: '#0B2118', edge: '#0C1E16' });
      p.defFam('leafM', toneShift, { hi: '#4E986C', sh: '#163D2C', edge: '#10281E' });
      p.defFam('leafL', lightShift, { hi: '#A8D28C', sh: '#286042', edge: '#142F22' });
      p.defFam('leafTop', topShift, { hi: '#CBE49E', sh: '#569462', edge: '#224832' });

      p.capsule(42, 102, 8.8, 42 + wOff * 0.4, 62 + hOff, 7.2, 'bark');
      p.capsule(38, 99, 4.6, 22, 105, 1.8, 'bark');
      p.capsule(46, 99, 4.6, 62, 105, 1.8, 'bark');
      p.capsule(40, 101, 4.0, 32, 108, 1.8, 'bark');
      p.capsule(44, 101, 4.0, 52, 108, 1.8, 'bark');
      p.capsule(42, 102, 3.2, 41, 107, 1.6, 'bark');
      p.capsule(39 + wOff * 0.4, 68 + hOff, 4.4, 30 + wOff, 58 + hOff, 3.0, 'bark');
      p.capsule(45 + wOff * 0.4, 68 + hOff, 4.4, 54 + wOff, 58 + hOff, 3.0, 'bark');
      for (let y = 64; y <= 102; y += 2) {
        const sft = (y >> 1) & 1;
        p.dot(37 + sft, y, '#38251A');
        p.dot(40 + sft, y + 1, '#8F6A50');
        p.dot(43 - sft, y, '#3D291D');
        p.dot(46, y + 1, '#2D1E15');
      }

      const drawFullTuft = (tx, ty, rx, ry, famMain, famRim = 'leafD') => {
        p.ellipse(tx, ty + 2.2, rx + 0.8, ry + 0.6, famRim);
        p.ellipse(tx, ty, rx, ry, famMain);
      };

      const cxW = 42 + wOff;
      drawFullTuft(cxW - 22, 56 + hOff, 12, 9, 'leafD', 'leafD');
      drawFullTuft(cxW + 22, 56 + hOff, 12, 9, 'leafD', 'leafD');
      drawFullTuft(cxW - 9, 58 + hOff, 13, 9, 'leafD', 'leafD');
      drawFullTuft(cxW + 9, 58 + hOff, 13, 9, 'leafD', 'leafD');
      drawFullTuft(cxW - 25, 45 + hOff, 11.5, 9.5, 'leafM', 'leafD');
      drawFullTuft(cxW + 25, 45 + hOff, 11.5, 9.5, 'leafM', 'leafD');
      drawFullTuft(cxW - 11, 48 + hOff, 13.5, 10, 'leafM', 'leafD');
      drawFullTuft(cxW + 10, 48 + hOff, 13.5, 10, 'leafM', 'leafD');
      drawFullTuft(cxW, 42 + hOff, 14, 10.5, 'leafM', 'leafD');
      drawFullTuft(cxW - 21, 33 + hOff, 11.5, 9.2, 'leafM', 'leafD');
      drawFullTuft(cxW + 21, 33 + hOff, 11.5, 9.2, 'leafM', 'leafD');
      drawFullTuft(cxW - 8, 34 + hOff, 12.5, 9.5, 'leafL', 'leafD');
      drawFullTuft(cxW + 8, 34 + hOff, 12.5, 9.5, 'leafL', 'leafD');
      drawFullTuft(cxW - 15, 22 + hOff, 10.5, 8.2, 'leafL', 'leafM');
      drawFullTuft(cxW + 14, 23 + hOff, 10.2, 8.0, 'leafL', 'leafM');
      drawFullTuft(cxW - 1, 22 + hOff, 12.5, 9.0, 'leafTop', 'leafM');
      drawFullTuft(cxW - (var5 === 2 ? -5 : 9), 15 + hOff, 9.5, 7.2, 'leafTop', 'leafL');
      drawFullTuft(cxW + (var5 === 1 ? -4 : 5), 16 + hOff, 9.2, 7.0, 'leafTop', 'leafL');

      for (let i = 0; i < 16; i++) {
        p.rect(24 + ((i * 7 + var5 * 5) % 36), 10 + hOff + ((i * 3) % 14), 2, 1, '#B8CCB0');
      }

      p.outline(ci('#1B2C25'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 18, 0.30)';
      cc.beginPath(); cc.ellipse(42, 106, 28, 7.8, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Árvores Secas (3 variações distintas via v=0,1,2 para Cânions e Terras Vulcânicas: Tronco Retorcido, Tronco Bifurcado e Clássica)
    if (kind === 'tree_dead') {
      const isVolc = theme === 'volcano';
      const variant = ((v | 0) % 3 + 3) % 3;
      const W = variant === 2 ? 74 : 84;
      const H = variant === 2 ? 98 : 108;
      const cx = Math.round(W / 2);
      const gy = H - 6;
      const p = createPainter(W, H, { cx, gy, seed: 412 + variant * 37, grain: true });
      const baseCol = isVolc ? '#564C4D' : '#6A4E3B';
      const hiCol   = isVolc ? '#827677' : '#96745A';
      const shCol   = isVolc ? '#322B2C' : '#3E2C20';
      const outCol  = isVolc ? '#221D1E' : '#281C15';
      const knotCol = isVolc ? '#1E191A' : '#251811';
      p.defFam('dead', baseCol, { hi: hiCol, sh: shCol, edge: outCol });
      p.defFam('knot', knotCol, { hi: shCol, sh: '#17100B', edge: outCol });

      const paintBarkDither = (xMid, yTop, yBot, spread = 4) => {
        for (let y = yTop; y <= yBot; y += 2) {
          const j = ((y >> 1) % 3) - 1;
          p.dot(xMid - spread * 0.55 + j, y, shCol);
          p.dot(xMid + spread * 0.2, y + 1, hiCol);
          p.dot(xMid + spread * 0.65 - j * 0.5, y, shCol);
        }
      };

      if (variant === 0) {
        // Variação A — Tronco Retorcido (curva em S, nós escuros na casca, raízes largas retorcidas e galhos assimétricos)
        // 6 raízes largas retorcidas na base
        p.capsule(cx - 4, gy - 6, 4.4, cx - 22, gy - 1, 1.5, 'dead');
        p.capsule(cx - 2, gy - 4, 3.8, cx - 15, gy + 2, 1.3, 'dead');
        p.capsule(cx + 1, gy - 4, 3.4, cx - 5, gy + 2, 1.2, 'dead');
        p.capsule(cx + 3, gy - 4, 3.8, cx + 12, gy + 2, 1.3, 'dead');
        p.capsule(cx + 5, gy - 6, 4.4, cx + 23, gy - 1, 1.5, 'dead');
        p.capsule(cx + 1, gy - 5, 3.2, cx + 20, gy + 1, 1.1, 'dead');
        // Tronco grosso curvado em S
        p.capsule(cx, gy - 4, 9.6, cx - 5.5, gy - 26, 7.6, 'dead');
        p.capsule(cx - 5.5, gy - 26, 7.6, cx - 7.5, gy - 44, 6.8, 'dead');
        p.capsule(cx - 7.5, gy - 44, 6.6, cx + 1.5, gy - 62, 5.2, 'dead');
        p.capsule(cx + 1.5, gy - 62, 5.0, cx + 7.5, gy - 78, 3.2, 'dead');
        // Galhos assimétricos principais e sub-galhos secos finos
        // Esquerda inferior
        p.capsule(cx - 6, gy - 48, 3.6, cx - 23, gy - 56, 2.0, 'dead');
        p.capsule(cx - 23, gy - 56, 2.0, cx - 34, gy - 66, 0.9, 'dead');
        p.capsule(cx - 21, gy - 55, 1.5, cx - 33, gy - 52, 0.7, 'dead');
        p.capsule(cx - 17, gy - 54, 1.6, cx - 22, gy - 69, 0.75, 'dead');
        // Esquerda superior
        p.capsule(cx - 2, gy - 66, 2.9, cx - 15, gy - 81, 1.4, 'dead');
        p.capsule(cx - 15, gy - 81, 1.4, cx - 22, gy - 90, 0.7, 'dead');
        p.capsule(cx - 12, gy - 78, 1.2, cx - 21, gy - 76, 0.65, 'dead');
        // Direita inferior
        p.capsule(cx + 2, gy - 53, 3.4, cx + 21, gy - 59, 1.9, 'dead');
        p.capsule(cx + 21, gy - 59, 1.9, cx + 34, gy - 64, 0.85, 'dead');
        p.capsule(cx + 18, gy - 58, 1.6, cx + 26, gy - 71, 0.75, 'dead');
        p.capsule(cx + 14, gy - 56, 1.4, cx + 25, gy - 49, 0.7, 'dead');
        // Topo e direita superior
        p.capsule(cx + 7.5, gy - 78, 2.6, cx + 11, gy - 96, 0.85, 'dead');
        p.capsule(cx + 8.5, gy - 84, 1.4, cx + 3, gy - 93, 0.65, 'dead');
        p.capsule(cx + 6, gy - 74, 2.1, cx + 22, gy - 84, 0.8, 'dead');
        p.capsule(cx + 14, gy - 79, 1.2, cx + 21, gy - 89, 0.65, 'dead');
        // 2 nós ovais escuros na casca + textura vertical
        paintBarkDither(cx - 3, gy - 58, gy - 12, 6);
        p.ellipse(cx - 9.5, gy - 38, 2.8, 4.2, 'knot');
        p.ellipse(cx + 2.5, gy - 24, 2.2, 3.4, 'knot');
      } else if (variant === 1) {
        // Variação B — Tronco Bifurcado em Y (tronco ereto com nó lateral, raízes expostas e dois ramos principais no topo)
        // 5 raízes expostas na base
        p.capsule(cx - 4, gy - 6, 4.4, cx - 20, gy - 1, 1.4, 'dead');
        p.capsule(cx - 2, gy - 4, 3.6, cx - 12, gy + 2, 1.2, 'dead');
        p.capsule(cx + 1, gy - 4, 3.4, cx + 3, gy + 2, 1.2, 'dead');
        p.capsule(cx + 4, gy - 4, 3.6, cx + 13, gy + 2, 1.2, 'dead');
        p.capsule(cx + 5, gy - 6, 4.4, cx + 21, gy - 1, 1.4, 'dead');
        // Tronco ereto robusto até a bifurcação em Y
        p.capsule(cx, gy - 4, 9.2, cx, gy - 44, 6.8, 'dead');
        // Ramo esquerdo do Y
        p.capsule(cx - 2, gy - 42, 5.4, cx - 13, gy - 62, 3.8, 'dead');
        p.capsule(cx - 13, gy - 62, 3.6, cx - 12, gy - 84, 2.1, 'dead');
        p.capsule(cx - 12, gy - 84, 2.0, cx - 13, gy - 96, 0.75, 'dead');
        p.capsule(cx - 12, gy - 62, 2.8, cx - 28, gy - 68, 1.3, 'dead');
        p.capsule(cx - 28, gy - 68, 1.2, cx - 35, gy - 76, 0.65, 'dead');
        p.capsule(cx - 23, gy - 66, 1.2, cx - 34, gy - 62, 0.65, 'dead');
        p.capsule(cx - 13, gy - 75, 2.2, cx - 27, gy - 86, 0.85, 'dead');
        p.capsule(cx - 22, gy - 82, 1.2, cx - 32, gy - 84, 0.65, 'dead');
        p.capsule(cx - 11, gy - 72, 1.4, cx - 4, gy - 82, 0.65, 'dead');
        // Ramo direito do Y
        p.capsule(cx + 2, gy - 42, 5.4, cx + 13, gy - 62, 3.8, 'dead');
        p.capsule(cx + 13, gy - 62, 3.6, cx + 14, gy - 83, 2.1, 'dead');
        p.capsule(cx + 14, gy - 83, 2.0, cx + 11, gy - 96, 0.75, 'dead');
        p.capsule(cx + 13, gy - 63, 2.8, cx + 28, gy - 69, 1.3, 'dead');
        p.capsule(cx + 28, gy - 69, 1.2, cx + 35, gy - 78, 0.65, 'dead');
        p.capsule(cx + 24, gy - 67, 1.2, cx + 34, gy - 63, 0.65, 'dead');
        p.capsule(cx + 14, gy - 76, 2.2, cx + 28, gy - 87, 0.85, 'dead');
        p.capsule(cx + 12, gy - 72, 1.5, cx + 4, gy - 83, 0.65, 'dead');
        // Casca texturizada + nó lateral direito
        paintBarkDither(cx, gy - 42, gy - 10, 6);
        p.ellipse(cx + 5.2, gy - 26, 2.1, 3.5, 'knot');
      } else {
        // Variação C — Árvore Seca Clássica Refinada
        const twist = 4.5;
        p.capsule(cx, gy - 4, 7.6, cx + twist, gy - 34, 5.0, 'dead');
        p.capsule(cx + twist, gy - 34, 5.0, cx - twist * 0.4, gy - 62, 3.2, 'dead');
        p.capsule(cx - 4, gy - 5, 3.8, cx - 16, gy, 1.5, 'dead');
        p.capsule(cx + 4, gy - 5, 3.8, cx + 17, gy, 1.5, 'dead');
        p.capsule(cx - 1, gy - 4, 3.0, cx - 7, gy + 2, 1.2, 'dead');
        p.capsule(cx + 2, gy - 4, 3.0, cx + 9, gy + 2, 1.2, 'dead');
        p.capsule(cx + twist * 0.5, gy - 40, 3.2, cx - 18, gy - 58, 1.5, 'dead');
        p.capsule(cx - 18, gy - 58, 1.5, cx - 24, gy - 72, 0.8, 'dead');
        p.capsule(cx + twist * 0.4, gy - 46, 3.0, cx + 20, gy - 64, 1.5, 'dead');
        p.capsule(cx + 20, gy - 64, 1.5, cx + 26, gy - 76, 0.8, 'dead');
        p.capsule(cx - twist * 0.4, gy - 62, 2.8, cx - 8, gy - 82, 1.0, 'dead');
        p.capsule(cx - twist * 0.4, gy - 62, 2.4, cx + 12, gy - 84, 1.0, 'dead');
        paintBarkDither(cx + 2, gy - 58, gy - 10, 5);
      }

      p.outline(ci(outCol));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(18, 16, 14, 0.28)';
      cc.beginPath(); cc.ellipse(cx, gy, 24, 6.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Suculenta Pré-Histórica em roseta (Cânions e Terras Vulcânicas: 44×44 px)
    if (kind === 'succulent') {
      const p = createPainter(44, 44, { cx: 22, gy: 40, seed: 448 + v * 13, grain: true });
      const isVolc = theme === 'volcano';
      p.defFam('sucD', isVolc ? '#3A5448' : '#2D6E52', { hi: isVolc ? '#5C826E' : '#4EA378', sh: '#16362A' });
      p.defFam('sucL', isVolc ? '#6A9478' : '#5AB57C', { hi: '#D4F2A8', sh: '#2A6B4D' });
      p.defFam('bloom', isVolc ? '#F27C38' : '#F6C244', { hi: '#FFF2A8', sh: '#A84818' });
      // Folhas carnudas pontiagudas em roseta
      p.poly([[22, 36], [5, 30], [15, 24]], 'sucD');
      p.poly([[22, 36], [39, 30], [29, 24]], 'sucD');
      p.poly([[22, 35], [7, 18], [19, 22]], 'sucL');
      p.poly([[22, 35], [37, 18], [25, 22]], 'sucL');
      p.poly([[22, 34], [15, 10], [23, 21]], 'sucL');
      p.poly([[22, 34], [29, 10], [21, 21]], 'sucL');
      p.poly([[22, 33], [22, 6], [26, 22], [18, 22]], 'sucL');
      p.ellipse(22, 29, 6.2, 4.4, 'sucD');
      if (v === 0) p.ellipse(22, 11, 3.2, 3.2, 'bloom');
      p.outline(ci('#12241A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(10, 14, 12, 0.28)';
      cc.beginPath(); cc.ellipse(22, 40, 15, 4.0, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Ruínas Antigas (2 variações fiéis às referências, adaptadas por bioma; bit 0 = variação, bit 1 = saqueada)
    // varIdx===0: Pilar quebrado rúnico + muro de blocos com cipós | varIdx===1: Arco de pedra antigo com colunas, musgo e samambaias
    if (kind === 'ancient_ruins') {
      const varIdx = (v | 0) & 1;
      const looted = Boolean((v | 0) & 2);
      const W = varIdx === 1 ? 72 : 68;
      const H = varIdx === 1 ? 68 : 64;
      const cx = W / 2;
      const gy = H - 6;
      const p = createPainter(W, H, { cx, gy, seed: 821 + varIdx * 41, grain: false, cleanShading: true, outlineHex: bp.ruinOut });
      p.defFam('stone', bp.ruin, { hi: bp.ruinHi, sh: bp.ruinSh, edge: bp.ruinOut });
      p.defFam('stoneD', mixHex(bp.ruin, bp.ruinSh, 0.38), { hi: bp.ruin, sh: mixHex(bp.ruinSh, bp.ruinOut, 0.42), edge: bp.ruinOut });
      p.defFam('moss', bp.moss, { hi: bp.mossHi, sh: bp.mossSh, edge: bp.ruinOut });
      p.defFam('gold', '#E4A838', { hi: '#FFF2A8', sh: '#8C5414', edge: bp.ruinOut });

      if (varIdx === 0) {
        // Variação 1 — Pilar quebrado com entalhes geométricos + muro de blocos escalonados coberto de cipós
        // Muro de tijolos escalonados à direita
        const bricks = [
          [32, 34, 9, 6], [41, 32, 9, 6], [50, 29, 9, 6],
          [32, 40, 10, 6], [42, 38, 10, 6], [52, 35, 8, 6],
          [33, 46, 10, 6], [43, 44, 10, 6], [53, 41, 7, 6],
          [37, 27, 9, 5], [46, 24, 9, 6], [49, 19, 8, 5]
        ];
        bricks.forEach(([bx, by, bw, bh], bi) => {
          p.rect(bx, by, bw, bh, bi % 3 === 0 ? 'stoneD' : 'stone');
          p.rect(bx + 1, by, bw - 2, 1, bp.ruinHi);
          p.rect(bx, by + bh - 1, bw, 1, bp.ruinSh);
        });
        // Pedestal quadrado e pilar quebrado alto com entalhes rúnicos à esquerda
        p.poly([[8, 48], [22, 41], [35, 48], [22, 56]], 'stone');
        p.poly([[8, 48], [22, 56], [22, 60], [8, 52]], 'stoneD');
        p.poly([[22, 56], [35, 48], [35, 52], [22, 60]], 'stoneD');
        p.rect(14, 41, 15, 7, 'stone');
        p.rect(16, 13, 11, 29, 'stone');
        p.rect(17, 10, 8, 5, 'stone');
        p.rect(24, 14, 3, 27, 'stoneD');
        // Entalhes geométricos no pilar
        for (let ry = 18; ry <= 36; ry += 5) {
          p.rect(18, ry, 5, 1, bp.ruinSh);
          p.rect(19, ry + 2, 3, 1, bp.ruinSh);
        }
        // Pedrinhas caídas na frente
        p.rect(34, 52, 6, 4, 'stone'); p.rect(42, 51, 5, 4, 'stoneD'); p.rect(52, 49, 6, 4, 'stone');
        if (bp.hasMoss) {
          // Cipós subindo no pilar e pendendo no muro
          p.capsule(16, 42, 1.3, 25, 25, 1.1, 'moss');
          p.capsule(14, 34, 1.2, 23, 39, 1.0, 'moss');
          paintOrganicCluster(p, 49, 21, 5.0, 2.4, 'moss', 1);
          p.capsule(40, 26, 1.1, 39, 41, 0.9, 'moss');
          p.capsule(52, 24, 1.1, 53, 38, 0.9, 'moss');
          p.rect(11, 46, 4, 2, 'moss'); p.rect(28, 45, 4, 2, 'moss');
        } else if (bp.hasSnow) {
          p.ellipse(21, 11, 4.5, 2.0, 'moss');
          p.ellipse(49, 20, 6.2, 2.2, 'moss');
          p.ellipse(22, 46, 7.0, 2.4, 'moss');
        }
        if (!looted) {
          p.ellipse(31, 50, 3.8, 2.8, 'gold');
          p.dot(31, 49, '#FFF8CC');
        }
      } else {
        // Variação 2 — Arco de pedra antigo com 2 colunas clássicas, aduelas no topo, musgo e samambaias nas bases
        // Colunas esquerda e direita com capitéis e bases
        p.rect(17, 25, 11, 30, 'stone'); p.rect(24, 26, 4, 29, 'stoneD');
        p.rect(45, 29, 11, 29, 'stone'); p.rect(52, 30, 4, 28, 'stoneD');
        // Capitéis e bases das colunas
        p.rect(15, 23, 15, 4, 'stone'); p.rect(15, 53, 15, 4, 'stoneD');
        p.rect(43, 27, 15, 4, 'stone'); p.rect(43, 56, 15, 4, 'stoneD');
        // Arco semicircular com aduelas de pedra no topo
        for (let a = 0; a <= 8; a++) {
          const ang = Math.PI + (a / 8) * Math.PI;
          const ax = 36 + Math.cos(ang) * 16;
          const ay = 27 + Math.sin(ang) * 14;
          p.ellipse(ax, ay, 4.6, 4.2, a % 2 === 0 ? 'stone' : 'stoneD');
          p.dot(Math.round(ax), Math.round(ay - 2), bp.ruinHi);
        }
        // Blocos caídos ao lado das bases
        p.rect(8, 49, 9, 6, 'stone'); p.rect(11, 54, 8, 5, 'stoneD');
        p.rect(55, 48, 8, 10, 'stoneD'); p.rect(57, 56, 7, 5, 'stone');
        p.rect(39, 57, 7, 4, 'stone');
        // Rachaduras sutis nas colunas
        p.capsule(20, 33, 0.5, 23, 42, 0.5, 'stoneD');
        p.capsule(49, 36, 0.5, 52, 46, 0.5, 'stoneD');
        if (bp.hasMoss) {
          paintOrganicCluster(p, 25, 16, 4.4, 2.2, 'moss', 1);
          paintOrganicCluster(p, 48, 19, 4.6, 2.2, 'moss', 2);
          // Samambaias nas bases esquerda e direita
          p.capsule(10, 48, 1.3, 5, 43, 0.7, 'moss');
          p.capsule(12, 48, 1.3, 8, 42, 0.7, 'moss');
          p.capsule(60, 52, 1.3, 66, 47, 0.7, 'moss');
          p.capsule(40, 56, 1.2, 36, 51, 0.7, 'moss');
        } else if (bp.hasSnow) {
          p.ellipse(36, 12, 11, 3.0, 'moss');
          p.ellipse(19, 23, 5.0, 2.0, 'moss');
          p.ellipse(50, 27, 5.0, 2.0, 'moss');
        }
        if (!looted) {
          p.ellipse(36, 52, 4.2, 3.0, 'gold');
          p.dot(36, 51, '#FFF8CC');
        }
      }

      p.outline(ci(bp.ruinOut));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 20, 14, 0.30)';
      cc.beginPath(); cc.ellipse(cx, gy, W * 0.40, 7.0, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Fósseis / Esqueletos (2 variações fiéis às referências, adaptadas por bioma; bit 0 = variação, bit 1 = escavado)
    // varIdx===0: Crânio + costelas de dinossauro enterrados em areia/terra | varIdx===1: Placa de pedra com amonite espiralado e pegada
    if (kind === 'giant_skeleton') {
      const varIdx = (v | 0) & 1;
      const looted = Boolean((v | 0) & 2);
      const W = varIdx === 0 ? 68 : 64;
      const H = varIdx === 0 ? 46 : 44;
      const cx = W / 2;
      const gy = H - 6;
      const p = createPainter(W, H, { cx, gy, seed: 853 + varIdx * 37, grain: false, cleanShading: true, outlineHex: '#352A20' });
      p.defFam('bone', '#E6DEC4', { hi: '#FFFDF4', sh: '#A89B7C', edge: '#3E3326' });
      p.defFam('boneD', '#C6BBA0', { hi: '#E6DEC4', sh: '#83765C', edge: '#3E3326' });
      p.defFam('dirt', bp.dirt, { hi: bp.dirtHi, sh: bp.dirtSh, edge: '#38281A' });
      p.defFam('slab', bp.ruin, { hi: bp.ruinHi, sh: bp.ruinSh, edge: bp.ruinOut });
      p.defFam('slabD', mixHex(bp.ruin, bp.ruinSh, 0.44), { hi: bp.ruin, sh: mixHex(bp.ruinSh, bp.ruinOut, 0.45), edge: bp.ruinOut });

      if (varIdx === 0) {
        // Variação 1 — Monte de terra/areia com crânio de terópode, coluna/costelas arqueadas e ossos soltos
        p.ellipse(34, 30, 29, 11.5, 'dirt');
        p.ellipse(22, 32, 16, 8.5, 'dirt');
        p.ellipse(47, 30, 15, 8.2, 'dirt');
        // Coluna vertebral arqueada e 7 costelas curvas saindo da terra
        p.capsule(26, 20, 2.4, 38, 15, 2.6, 'bone');
        p.capsule(38, 15, 2.6, 51, 20, 2.0, 'bone');
        const ribs = [
          [29, 20, 31, 28], [33, 17, 36, 29], [37, 16, 40, 29],
          [41, 16, 44, 28], [45, 17, 47, 27], [49, 19, 50, 26]
        ];
        ribs.forEach(([x1, y1, x2, y2]) => {
          p.capsule(x1, y1, 1.5, x2, y2, 1.2, 'bone');
          p.rect(x1 - 1, y1 - 3, 2, 3, 'bone'); // espinha dorsal
        });
        // Crânio de terópode à esquerda (completo se ainda não escavado; parcial se já escavado)
        if (!looted) {
          p.capsule(23, 21, 5.2, 13, 26, 3.6, 'bone'); // crânio superior + focinho
          p.capsule(24, 26, 2.8, 16, 31, 1.8, 'boneD'); // mandíbula inferior entreaberta
          p.ellipse(22, 21, 2.2, 2.4, 'dirt'); // órbita
          p.ellipse(17, 23, 1.6, 1.6, 'dirt'); // fenestra
          // Dentinhos finos
          for (let t = 0; t < 5; t++) {
            p.dot(14 + t * 2, 28, '#FFFDF4');
            p.dot(15 + t * 2, 29, '#3E3326');
          }
        } else {
          p.ellipse(19, 26, 4.2, 2.8, 'boneD');
        }
        // Fêmur + vértebra soltos na frente
        p.capsule(28, 36, 1.4, 35, 32, 1.4, 'bone');
        p.ellipse(27, 36, 2.0, 1.6, 'bone'); p.ellipse(36, 32, 2.0, 1.6, 'bone');
        p.capsule(40, 35, 2.0, 46, 33, 1.8, 'boneD');
      } else {
        // Variação 2 — Placa de pedra achatada e rachada com amonite espiralado à esquerda e pegada tridáctila à direita
        p.poly([[8, 28], [10, 16], [23, 9], [43, 11], [56, 18], [57, 30], [44, 36], [20, 36]], 'slab');
        p.poly([[8, 28], [20, 36], [44, 36], [57, 30], [56, 34], [43, 39], [19, 39], [9, 32]], 'slabD');
        // Rachaduras naturais na placa de pedra
        p.capsule(24, 35, 0.55, 33, 24, 0.55, 'slabD');
        p.capsule(36, 12, 0.55, 39, 20, 0.5, 'slabD');
        // Amonite espiralado segmentado à esquerda
        p.ellipse(22, 22, 9.2, 8.6, 'bone');
        for (let k = 0; k < 18; k++) {
          const ang = k * 0.48;
          const r = 1.4 + k * 0.42;
          const sx = 22 + Math.cos(ang) * r;
          const sy = 22 + Math.sin(ang) * r * 0.92;
          p.dot(Math.round(sx), Math.round(sy), k % 2 === 0 ? '#7D6A50' : '#FFFDF4');
        }
        p.ellipse(22, 22, 2.4, 2.2, 'boneD');
        // Pegada tridáctila de dinossauro em baixo-relevo à direita
        p.ellipse(43, 26, 5.2, 4.4, 'slabD');
        p.capsule(41, 24, 2.4, 37, 16, 1.6, 'slabD');
        p.capsule(43, 23, 2.6, 44, 14, 1.7, 'slabD');
        p.capsule(46, 25, 2.3, 51, 19, 1.5, 'slabD');
        // Garras marcadas na ponta dos 3 dedos
        p.dot(36, 14, bp.ruinOut); p.dot(45, 12, bp.ruinOut); p.dot(53, 18, bp.ruinOut);
        if (!looted) {
          p.dot(20, 17, '#FFFDF4');
          p.dot(25, 16, '#FFF7C4');
        }
      }

      p.outline(ci(varIdx === 0 ? '#3A2B1D' : bp.ruinOut));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 18, 14, 0.28)';
      cc.beginPath(); cc.ellipse(cx, gy, W * 0.43, 6.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Fonte Termal Fumegante (Tundra e Terras Vulcânicas: piscina transitável 54×42 px)
    if (kind === 'hot_spring') {
      const cv = makeOffscreen(54, 42);
      const c = cv.getContext('2d');
      // Borda mineral rochosa arredondada
      c.fillStyle = theme === 'snow' ? '#7E909C' : '#584B4A';
      c.beginPath(); c.ellipse(27, 24, 24, 13, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = theme === 'snow' ? '#CBDCE6' : '#8A766E';
      c.beginPath(); c.ellipse(27, 23, 21, 11, 0, 0, Math.PI * 2); c.fill();
      // Água termal turquesa luminosa
      c.fillStyle = '#25A8BA';
      c.beginPath(); c.ellipse(27, 23, 17.5, 8.8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#6BEAF5';
      c.beginPath(); c.ellipse(26, 22, 12.5, 5.8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#D8FFFF';
      c.fillRect(19, 19, 6, 2);
      c.fillRect(29, 23, 5, 2);
      tileCache.set(key, cv);
      return cv;
    }

    // Cratera / Afloramento de Âmbar (Cânion: 52×40 px)
    if (kind === 'amber_crater') {
      const cv = makeOffscreen(52, 40);
      const c = cv.getContext('2d');
      c.fillStyle = 'rgba(34, 20, 10, 0.42)';
      c.beginPath(); c.ellipse(26, 23, 23, 12, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#7D5432';
      c.beginPath(); c.ellipse(26, 22, 20, 10.2, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#4B2E18';
      c.beginPath(); c.ellipse(26, 23, 14, 6.8, 0, 0, Math.PI * 2); c.fill();
      // Veios dourados de âmbar no fundo da cratera
      c.fillStyle = '#E89B24';
      c.fillRect(19, 20, 5, 4); c.fillRect(28, 22, 6, 3); c.fillRect(23, 25, 4, 3);
      c.fillStyle = '#FFF09E';
      c.fillRect(20, 20, 2, 2); c.fillRect(30, 22, 2, 1);
      tileCache.set(key, cv);
      return cv;
    }

    // Cratera de Meteoro Noturno com núcleo incandescente (44×36 px)
    if (kind === 'meteor_crater') {
      const cv = makeOffscreen(44, 36);
      const c = cv.getContext('2d');
      c.fillStyle = 'rgba(18, 12, 10, 0.55)';
      c.beginPath(); c.ellipse(22, 21, 19, 10, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#463A38';
      c.beginPath(); c.ellipse(22, 20, 16, 8.2, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#241E20';
      c.beginPath(); c.ellipse(22, 20, 10.5, 5.5, 0, 0, Math.PI * 2); c.fill();
      // Fragmento meteórico brilhando no centro
      c.fillStyle = '#D95D2B';
      c.fillRect(18, 16, 8, 7);
      c.fillStyle = '#FFD966';
      c.fillRect(20, 17, 4, 4);
      c.fillStyle = '#FFFFFF';
      c.fillRect(21, 18, 2, 2);
      tileCache.set(key, cv);
      return cv;
    }

    // Ninho de Dinossauro (48×38 px — gravetos entrelaçados com folhas secas e 3 ovos manchados: creme e azul-claro)
    if (kind === 'nest') {
      const p = createPainter(48, 38, { cx: 24, gy: 33, seed: 512 + v * 17, grain: false, cleanShading: true, outlineHex: '#332011' });
      p.defFam('twig', bp.wood, { hi: bp.woodHi, sh: bp.woodSh, edge: '#332011' });
      p.defFam('twigD', mixHex(bp.wood, bp.woodSh, 0.45), { hi: bp.wood, sh: '#28180C', edge: '#332011' });
      p.defFam('dryLeaf', '#B9783B', { hi: '#DFA45D', sh: '#6B401B', edge: '#332011' });
      p.defFam('greenLeaf', bp.moss, { hi: bp.mossHi, sh: bp.mossSh, edge: '#24351C' });
      p.defFam('eggCream', '#EFE4CB', { hi: '#FFFDF6', sh: '#C5B392', edge: '#5A4A35' });
      p.defFam('eggPale', '#E4E8DB', { hi: '#FAFDF5', sh: '#B4BCAA', edge: '#525A4B' });
      p.defFam('eggBlue', '#B4D6CE', { hi: '#E4F6F1', sh: '#7EA8A0', edge: '#3C5854' });

      // Base larga de gravetos trançados + interior fundo sombreado
      p.ellipse(24, 24, 19.5, 10.5, 'twig');
      p.ellipse(24, 21, 14.5, 7.2, 'twigD');
      // Pontas de gravetos entrelaçados saindo da borda
      const twigs = [
        [7, 20, 16, 14], [41, 20, 32, 14], [5, 25, 15, 28], [43, 25, 33, 28],
        [10, 15, 23, 12], [38, 15, 25, 12], [8, 29, 22, 33], [40, 29, 26, 33]
      ];
      twigs.forEach(([x1, y1, x2, y2], idx) => {
        p.capsule(x1, y1, 1.35, x2, y2, 1.25, idx % 2 === 0 ? 'twig' : 'twigD');
      });

      // 3 ovos manchados (creme-esverdeado atrás, creme quente à esquerda, azul-claro à direita)
      p.ellipse(25.0, 17.5, 4.4, 5.4, 'eggPale');
      p.ellipse(18.5, 20.5, 4.6, 5.7, 'eggCream');
      p.ellipse(28.5, 22.0, 4.8, 5.6, 'eggBlue');
      // Manchas orgânicas suaves e brilhos especulares nos ovos
      p.dot(24, 16, '#9FA694'); p.dot(27, 19, '#9FA694'); p.dot(24, 15, '#FFFFFF');
      p.dot(16, 20, '#B89E7A'); p.dot(20, 23, '#B89E7A'); p.dot(18, 18, '#B89E7A'); p.dot(17, 17, '#FFFFFF');
      p.dot(26, 22, '#6E9690'); p.dot(30, 24, '#6E9690'); p.dot(31, 20, '#6E9690'); p.dot(28, 19, '#FFFFFF');

      // Borda frontal entrelaçada + folhinhas secas e verdes na trama
      p.capsule(8, 27, 2.2, 24, 31.5, 2.4, 'twig');
      p.capsule(24, 31.5, 2.4, 40, 27, 2.2, 'twig');
      p.capsule(12, 30, 1.4, 34, 30.5, 1.4, 'twigD');
      p.ellipse(13, 27, 2.2, 1.2, 'dryLeaf');
      p.ellipse(30, 30, 2.4, 1.2, 'dryLeaf');
      p.ellipse(32, 14, 2.0, 1.1, 'dryLeaf');
      if (bp.hasMoss) {
        p.ellipse(10, 25, 2.0, 1.1, 'greenLeaf');
        p.ellipse(37, 26, 2.0, 1.1, 'greenLeaf');
      } else if (bp.hasSnow) {
        p.ellipse(10, 24, 2.8, 1.2, 'eggPale');
        p.ellipse(38, 24, 2.8, 1.2, 'eggPale');
      }

      p.outline(ci('#332011'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(18, 16, 12, 0.30)';
      cc.beginPath(); cc.ellipse(24, 31, 21, 6.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Ponto de Escavação Brilhante no solo (34×32 px)
    if (kind === 'dig_spot') {
      const cv = makeOffscreen(34, 32);
      const c = cv.getContext('2d');
      c.fillStyle = 'rgba(28, 18, 10, 0.35)';
      c.beginPath(); c.ellipse(17, 21, 13, 6.5, 0, 0, Math.PI * 2); c.fill();
      // Terra revirada com fissuras
      c.fillStyle = '#6E4C2B';
      c.beginPath(); c.ellipse(17, 20, 11, 5.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#9C7144';
      c.fillRect(10, 17, 14, 4);
      c.fillStyle = '#3B2512';
      c.fillRect(12, 19, 3, 2);
      c.fillRect(18, 21, 4, 2);
      // Pontinha de âmbar/fóssil espreitando
      c.fillStyle = '#F5B82E';
      c.fillRect(15, 16, 4, 4);
      c.fillStyle = '#FFF7B8';
      c.fillRect(16, 16, 2, 2);
      tileCache.set(key, cv);
      return cv;
    }

    // Pegadas Pré-Históricas na areia ou lama úmida (32×32 px)
    if (kind === 'footprints') {
      const cv = makeOffscreen(32, 32);
      const c = cv.getContext('2d');
      const col = theme === 'swamp' ? 'rgba(18, 34, 28, 0.56)' : 'rgba(92, 68, 38, 0.52)';
      const rim = theme === 'swamp' ? 'rgba(96, 140, 120, 0.35)' : 'rgba(248, 232, 188, 0.45)';
      const drawTrack = (ox, oy, large) => {
        c.fillStyle = rim;
        c.fillRect(ox - 1, oy + 4, 8, 2);
        c.fillStyle = col;
        if (large) {
          // Pegada arredondada de herbívoro/saurópode
          c.fillRect(ox, oy + 1, 6, 4);
          c.fillRect(ox + 1, oy, 4, 6);
          c.fillRect(ox + 1, oy - 1, 1, 1);
          c.fillRect(ox + 4, oy - 1, 1, 1);
        } else {
          // Pegada tridáctila de terópode
          c.fillRect(ox + 2, oy + 2, 3, 4);
          c.fillRect(ox, oy, 2, 3);
          c.fillRect(ox + 3, oy - 1, 1, 4);
          c.fillRect(ox + 5, oy, 2, 3);
        }
      };
      const isLarge = v === 2;
      drawTrack(6, 17, isLarge);
      drawTrack(18, 7, isLarge);
      tileCache.set(key, cv);
      return cv;
    }

    // Ponto de coleta: Frutas & Brotos de Samambaia (40×34 px — 5 variantes de folhagem e frutificação)
    if (kind === 'berry_bush') {
      const var5 = ((v | 0) % 5 + 5) % 5;
      const p = createPainter(40, 34, { cx: 20, gy: 30, seed: 544 + var5 * 23, grain: true });
      const leafSets = [
        ['#14381A', '#2F7A33', '#68AA3E'],
        ['#12341F', '#276D3A', '#5AA050'],
        ['#183B18', '#387F2C', '#78B240'],
        ['#16361D', '#2D723B', '#64A64A'],
        ['#15391E', '#317632', '#70AC42']
      ];
      const [lD, lM, lL] = leafSets[var5];
      p.defFam('leafD', lD, { hi: '#2A662F', sh: '#0A200E' });
      p.defFam('leafM', lM, { hi: '#64AC48', sh: '#17451D' });
      p.defFam('leafL', lL, { hi: '#E0EC74', sh: '#30702D' });
      if (var5 === 1 || var5 === 4) {
        paintOrganicCluster(p, 11, 23, 8.8, 6.0, 'leafD', 1 + var5);
        paintOrganicCluster(p, 29, 23, 8.8, 6.0, 'leafD', 2 + var5);
        paintOrganicCluster(p, 20, 24, 11.0, 6.8, 'leafM', 3 + var5);
        paintOrganicCluster(p, 15, 17, 7.6, 5.4, 'leafM', 4 + var5);
        paintOrganicCluster(p, 25, 17, 7.6, 5.4, 'leafM', 5 + var5);
        paintOrganicCluster(p, 20, 14, 7.8, 5.2, 'leafL', 6 + var5);
      } else {
        paintOrganicCluster(p, 12, 22, 8.2, 6.4, 'leafD', 1 + var5);
        paintOrganicCluster(p, 28, 22, 8.2, 6.4, 'leafD', 2 + var5);
        paintOrganicCluster(p, 20, 23, 10.2, 7.2, 'leafM', 3 + var5);
        paintOrganicCluster(p, 14, 15, 7.0, 5.8, 'leafM', 4 + var5);
        paintOrganicCluster(p, 26, 16, 7.0, 5.6, 'leafM', 5 + var5);
        paintOrganicCluster(p, 20, 12, 8.0, 6.0, 'leafL', 6 + var5);
      }
      const berrySets = [
        ['#D94A3E', '#EE7B62', '#D94A3E'],
        ['#E8BA3C', '#F5D66A', '#DE9A2E'],
        ['#8A4CA8', '#B478CE', '#703A8E'],
        ['#E67E2E', '#F5A64A', '#D95D28'],
        ['#D94A3E', '#EBC95E', '#8A4CA8']
      ];
      const bCols = berrySets[var5];
      const pointSets = [
        [[11, 18], [16, 12], [21, 15], [26, 13], [28, 20], [17, 22], [23, 23]],
        [[10, 20], [15, 16], [22, 13], [27, 16], [30, 21], [19, 23]],
        [[12, 17], [18, 12], [25, 14], [27, 20], [15, 22], [22, 22]],
        [[11, 16], [17, 14], [22, 11], [27, 15], [29, 21], [16, 23]],
        [[10, 19], [16, 15], [21, 13], [26, 17], [28, 22], [18, 23]]
      ];
      pointSets[var5].forEach(([bx, by], i) => {
        p.rect(bx, by, 3, 3, bCols[i % bCols.length]);
        p.dot(bx, by, '#FFF6D4');
      });
      p.outline(ci('#172A1A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(14, 24, 14, 0.30)';
      cc.beginPath(); cc.ellipse(20, 30, 15, 4.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Ponto de coleta: Cardume de Peixes / Caça na margem de rios (32×32 px)
    if (kind === 'fish_spot') {
      const cv = makeOffscreen(32, 32);
      const c = cv.getContext('2d');
      // Ondinhas claras ao redor do cardume
      c.strokeStyle = 'rgba(220, 250, 255, 0.65)';
      c.lineWidth = 1;
      c.beginPath(); c.ellipse(16, 17, 12, 6.5, 0, 0, Math.PI * 2); c.stroke();
      // Dois peixes prateados/dourados visíveis na água rasa
      const drawFish = (fx, fy, col, hi) => {
        c.fillStyle = '#18364A';
        c.fillRect(fx - 1, fy, 8, 4);
        c.fillStyle = col;
        c.fillRect(fx, fy + 1, 6, 2);
        c.fillRect(fx + 6, fy, 2, 4); // cauda
        c.fillStyle = hi;
        c.fillRect(fx + 1, fy + 1, 3, 1);
      };
      drawFish(7, 13, '#6CD2EB', '#E8FCFF');
      drawFish(16, 18, '#F2B84B', '#FFF5C4');
      tileCache.set(key, cv);
      return cv;
    }

    // Cabana Principal do Explorador 16-bit (136×118 px — troncos, chaminé de pedra, lona verde sobre lenha, varanda com 2 lampiões e trepadeira)
    if (kind === 'camp_cabin') {
      const p = createPainter(136, 118, { cx: 68, gy: 112, seed: 701, grain: false, cleanShading: true, outlineHex: '#23140A' });
      p.defFam('log', '#7D4E2B', { hi: '#B88250', sh: '#432612', edge: '#23140A' });
      p.defFam('plank', '#9E6C3E', { hi: '#D6A672', sh: '#5B391C', edge: '#23140A' });
      p.defFam('roof', '#694022', { hi: '#9C683D', sh: '#382010', edge: '#23140A' });
      p.defFam('tarp', '#49733C', { hi: '#78A862', sh: '#26441E', edge: '#182A14' });
      p.defFam('moss', '#558B38', { hi: '#9ED25E', sh: '#264818', edge: '#182E10' });
      p.defFam('stone', '#7E7A72', { hi: '#B8B3A6', sh: '#46433E', edge: '#242220' });
      p.defFam('gold', '#F4B436', { hi: '#FFF7B8', sh: '#A86210', edge: '#361E08' });
      p.defFam('cut', '#DFC08B', { hi: '#F6E3BC', sh: '#9E7644', edge: '#2A180A' });

      // Lona verde lateral à esquerda apoiada em estaca sobre pilha de lenha
      p.rect(8, 60, 3, 40, 'log');
      p.poly([[7, 60], [26, 48], [30, 72], [11, 74]], 'tarp');
      p.rect(10, 58, 18, 2, '#86B86C');
      // Pilha de lenha empilhada sob a lona esquerda + lenha extra à direita
      const stackLogs = [[14, 94], [19, 94], [24, 94], [16, 89], [21, 89], [18, 84], [23, 84], [20, 79]];
      for (const [lx, ly] of stackLogs) {
        p.capsule(lx, ly, 2.5, lx + 8, ly - 1, 2.5, 'log');
        p.ellipse(lx, ly, 2.2, 2.4, 'cut');
      }
      for (let i = 0; i < 4; i++) {
        p.ellipse(116 + (i % 2) * 5, 92 - Math.floor(i / 2) * 4, 2.4, 2.2, 'cut');
      }

      // Chaminé de pedra à direita
      p.rect(94, 10, 12, 28, 'stone');
      p.rect(92, 8, 16, 5, 'stone');
      for (let cy = 14; cy < 34; cy += 5) p.rect(94, cy, 12, 1, '#3A3732');

      // Varanda de tábuas + degraus frontais
      p.rect(28, 94, 80, 14, 'plank');
      for (let x = 32; x < 106; x += 7) p.rect(x, 94, 1, 14, '#4E2E16');
      p.rect(56, 104, 24, 8, 'plank');
      p.rect(56, 107, 24, 1, '#4E2E16');

      // Paredes de troncos horizontais
      p.rect(30, 52, 76, 44, 'log');
      for (let y = 55; y <= 91; y += 6) {
        p.rect(28, y, 80, 1, '#3A210F');
        p.rect(30, y - 2, 76, 1, '#C48F5C');
        p.ellipse(29, y - 1, 2.2, 2.5, 'cut');
        p.ellipse(107, y - 1, 2.2, 2.5, 'cut');
      }

      // Porta rústica com dobradiças de ferro + 2 janelas quentes iluminadas + janela do sótão
      p.rect(58, 66, 20, 30, '#2B180C');
      p.rect(60, 68, 16, 28, 'plank');
      p.rect(64, 68, 1, 28, '#543318');
      p.rect(71, 68, 1, 28, '#543318');
      p.rect(60, 74, 6, 2, '#343A40');
      p.rect(60, 86, 6, 2, '#343A40');
      p.rect(73, 81, 2, 3, 'gold');

      [[36, 69, 14, 13], [86, 69, 14, 13], [61, 44, 14, 11]].forEach(([wx, wy, ww, wh]) => {
        p.rect(wx - 1, wy - 1, ww + 2, wh + 2, '#2B180C');
        p.rect(wx, wy, ww, wh, '#FFD978');
        p.rect(wx + 1, wy + 1, ww - 2, Math.max(3, Math.floor(wh * 0.4)), '#FFF7CC');
        p.rect(wx + Math.floor(ww / 2) - 1, wy, 2, wh, '#5E381C');
        p.rect(wx, wy + Math.floor(wh / 2), ww, 2, '#5E381C');
      });

      // 2 Lampiões acesos ladeando a porta
      [[52, 71], [80, 71]].forEach(([lx, ly]) => {
        p.rect(lx, ly - 1, 5, 2, '#2B180C');
        p.rect(lx, ly + 1, 5, 7, 'gold');
        p.rect(lx + 1, ly + 2, 3, 4, '#FFFBE2');
        p.rect(lx, ly + 8, 5, 2, '#3A281A');
      });

      // Balaustrada da varanda (esquerda e direita dos degraus)
      p.rect(28, 92, 28, 3, 'plank');
      p.rect(80, 92, 28, 3, 'plank');
      for (const rx of [30, 37, 44, 51, 83, 90, 97, 104]) p.rect(rx, 94, 3, 12, 'log');

      // Telhado inclinado duas águas com telhas de madeira e musgo
      p.poly([[20, 58], [68, 12], [116, 58], [111, 62], [68, 20], [25, 62]], 'roof');
      p.poly([[26, 58], [68, 17], [110, 58]], 'roof');
      // Sótão triangular frontal de madeira
      p.poly([[42, 56], [68, 30], [94, 56]], 'log');
      p.rect(61, 44, 14, 11, '#FFD978');
      p.rect(62, 45, 12, 4, '#FFF7CC');
      p.rect(67, 44, 2, 11, '#5E381C');
      p.rect(61, 49, 14, 2, '#5E381C');
      // Beirais grossos + telhas
      p.capsule(22, 58, 2.2, 68, 14, 2.2, 'plank');
      p.capsule(114, 58, 2.2, 68, 14, 2.2, 'plank');
      // Musgo orgânico no telhado + trepadeira verde subindo no lado direito da cabana
      p.ellipse(42, 44, 9, 3.6, 'moss');
      p.ellipse(94, 46, 10, 3.8, 'moss');
      p.ellipse(54, 32, 6, 2.6, 'moss');
      [[102, 88], [100, 80], [98, 72], [103, 66], [92, 62], [84, 60]].forEach(([vx, vy]) => {
        p.ellipse(vx, vy, 3.6, 2.6, 'moss');
      });

      p.outline(ci('#23140A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.34)';
      cc.beginPath(); cc.ellipse(68, 111, 56, 9, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Clínica / Enfermaria 16-bit (124×110 px — madeira clara, base de pedra, placa com cruz vermelha, toldo verde/branco e caixas médicas)
    if (kind === 'camp_clinic') {
      const p = createPainter(124, 110, { cx: 60, gy: 104, seed: 702, grain: false, cleanShading: true, outlineHex: '#24180E' });
      p.defFam('cream', '#DDD0B4', { hi: '#F6EEDB', sh: '#9F9072', edge: '#24180E' });
      p.defFam('wood', '#8B5B32', { hi: '#C28D5A', sh: '#4E2F16', edge: '#24180E' });
      p.defFam('roof', '#7A5430', { hi: '#B08252', sh: '#462D16', edge: '#24180E' });
      p.defFam('moss', '#588C38', { hi: '#A0D460', sh: '#284A1A', edge: '#182E10' });
      p.defFam('stone', '#8A867C', { hi: '#C2BEB2', sh: '#504D46', edge: '#262422' });
      p.defFam('green', '#3A8F58', { hi: '#6AC484', sh: '#1E5432', edge: '#143220' });
      p.defFam('white', '#F4F1E8', { hi: '#FFFFFF', sh: '#BFC4BC', edge: '#3A3E3A' });
      p.defFam('red', '#D64236', { hi: '#F47668', sh: '#8C221A', edge: '#36100E' });

      // Varanda de madeira + degraus frontais
      p.rect(18, 88, 82, 12, 'wood');
      for (let x = 22; x < 98; x += 8) p.rect(x, 88, 1, 12, '#4A2C15');
      p.rect(47, 98, 24, 8, 'wood');
      p.rect(47, 101, 24, 1, '#4A2C15');

      // Fachada de madeira clara + rodapé de pedras arredondadas + vigas de enxaimel
      p.rect(22, 48, 74, 42, 'cream');
      p.rect(22, 76, 74, 14, 'stone');
      for (let sx = 24; sx < 94; sx += 10) p.ellipse(sx + 4, 83, 4.4, 4.2, 'stone');
      p.rect(22, 48, 4, 42, 'wood');
      p.rect(92, 48, 4, 42, 'wood');
      p.rect(46, 48, 3, 42, 'wood');
      p.rect(69, 48, 3, 42, 'wood');

      // Frontão triangular claro com placa de Cruz Vermelha discreta
      p.poly([[22, 50], [59, 20], [96, 50]], 'cream');
      p.rect(47, 34, 24, 13, 'white');
      p.rect(57, 36, 4, 9, 'red');
      p.rect(54, 39, 10, 3, 'red');

      // Porta central + 2 janelas quentes iluminadas
      p.rect(50, 62, 18, 28, '#2C1A0E');
      p.rect(52, 64, 14, 26, 'wood');
      p.rect(54, 67, 10, 7, '#FFE08A');
      p.rect(63, 78, 2, 2, '#F4C44E');
      [[29, 64], [75, 64]].forEach(([wx, wy]) => {
        p.rect(wx - 1, wy - 1, 15, 14, '#2C1A0E');
        p.rect(wx, wy, 13, 12, '#FFE08A');
        p.rect(wx + 1, wy + 1, 11, 4, '#FFF8D4');
        p.rect(wx + 6, wy, 1, 12, '#5E381C');
        p.rect(wx, wy + 6, 13, 1, '#5E381C');
      });

      // Toldo listrado verde e branco sobre a porta (assinatura visual da Clínica!)
      for (let i = 0; i < 6; i++) {
        p.rect(44 + i * 5, 51, 5, 12, i % 2 === 0 ? 'green' : 'white');
        p.ellipse(46.5 + i * 5, 63, 2.6, 2.0, i % 2 === 0 ? 'green' : 'white');
      }
      // Pilares finos do toldo
      p.rect(44, 62, 2, 28, 'wood');
      p.rect(72, 62, 2, 28, 'wood');

      // Telhado duas águas com musgo
      p.poly([[12, 54], [59, 12], [106, 54], [100, 57], [59, 21], [18, 57]], 'roof');
      p.capsule(14, 54, 2.2, 59, 14, 2.2, 'wood');
      p.capsule(104, 54, 2.2, 59, 14, 2.2, 'wood');
      p.ellipse(34, 42, 9, 3.2, 'moss');
      p.ellipse(84, 40, 8, 3.2, 'moss');

      // Caixote esquerdo, vaso de planta à direita e caixas médicas empilhadas na lateral direita
      p.rect(22, 82, 11, 10, 'wood');
      p.rect(81, 86, 9, 8, '#B85D34');
      p.ellipse(85, 81, 6, 5, 'moss');
      // Caixas médicas externas com cruz vermelha
      p.rect(98, 78, 16, 14, 'wood');
      p.rect(98, 66, 14, 12, 'white');
      p.rect(104, 69, 2, 6, 'red');
      p.rect(102, 71, 6, 2, 'red');

      p.outline(ci('#24180E'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.34)';
      cc.beginPath(); cc.ellipse(62, 103, 52, 8.5, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Laboratório / Centro DinoDex 16-bit (132×118 px — pedra + enxaimel, telhado azul, antena + parabólica + painel solar e terminal verde externo)
    if (kind === 'camp_lab') {
      const p = createPainter(132, 118, { cx: 64, gy: 112, seed: 703, grain: false, cleanShading: true, outlineHex: '#1D222B' });
      p.defFam('stone', '#8E8A82', { hi: '#C6C2B8', sh: '#524F4A', edge: '#1D222B' });
      p.defFam('plaster', '#C9BFA8', { hi: '#EFE7D4', sh: '#8C826E', edge: '#1D222B' });
      p.defFam('wood', '#7D512C', { hi: '#B48252', sh: '#462A14', edge: '#1D222B' });
      p.defFam('roofB', '#4B6984', { hi: '#7B9CB8', sh: '#283C52', edge: '#172230' });
      p.defFam('metal', '#7D8B98', { hi: '#C2D0DC', sh: '#424E5A', edge: '#1A222A' });
      p.defFam('solar', '#2B5382', { hi: '#6AA2DC', sh: '#162C4A', edge: '#101E34' });
      p.defFam('glass', '#6AE0A8', { hi: '#D4FFF0', sh: '#1C7852', edge: '#10241C' });

      // Varanda de madeira + degraus à esquerda
      p.rect(14, 92, 84, 12, 'wood');
      p.rect(24, 101, 24, 8, 'wood');

      // Corpo esquerdo de pedra + corpo direito de enxaimel
      p.rect(18, 54, 40, 40, 'stone');
      for (let sy = 58; sy < 90; sy += 8) {
        for (let sx = 20; sx < 54; sx += 11) p.ellipse(sx + ((sy % 16) ? 3 : 0), sy, 4.6, 3.6, 'stone');
      }
      p.rect(58, 56, 38, 38, 'plaster');
      p.rect(18, 54, 4, 40, 'wood');
      p.rect(55, 54, 4, 40, 'wood');
      p.rect(93, 56, 4, 38, 'wood');

      // Porta esquerda de madeira + janela quente à direita
      p.rect(28, 66, 18, 28, '#23160C');
      p.rect(30, 68, 14, 26, 'wood');
      p.rect(34, 72, 6, 5, '#FFE08A');
      p.rect(68, 65, 18, 15, '#23160C');
      p.rect(70, 67, 14, 11, '#FFE08A');
      p.rect(71, 68, 12, 4, '#FFF8D4');
      p.rect(76, 67, 2, 11, '#5E381C');
      p.rect(70, 72, 14, 2, '#5E381C');

      // Frontão de enxaimel esquerdo
      p.poly([[18, 56], [38, 34], [58, 56]], 'plaster');
      p.capsule(22, 54, 1.4, 38, 36, 1.4, 'wood');
      p.capsule(54, 54, 1.4, 38, 36, 1.4, 'wood');
      p.rect(36, 37, 3, 18, 'wood');

      // Telhado azul em duas alas (esquerda triangular + direita inclinada)
      p.poly([[10, 58], [38, 22], [62, 56], [56, 59], [38, 30], [16, 60]], 'roofB');
      p.poly([[44, 34], [96, 34], [102, 58], [56, 58]], 'roofB');
      for (let ry = 40; ry <= 54; ry += 5) p.rect(48, ry, 50, 1, '#223446');

      // Antena de rádio + Antena parabólica no telhado + Painel Solar lateral
      p.rect(68, 12, 2, 24, 'metal');
      p.rect(62, 16, 14, 2, 'metal');
      p.rect(64, 21, 10, 2, 'metal');
      p.rect(82, 24, 3, 12, 'metal');
      p.ellipse(84, 18, 7, 5, 'metal');
      p.capsule(84, 18, 1.1, 89, 13, 1.0, 'metal');
      // Painel Solar inclinado à direita
      p.poly([[98, 42], [112, 46], [112, 60], [98, 56]], 'solar');
      p.rect(104, 44, 1, 14, '#A8D6FF');
      p.rect(99, 50, 12, 1, '#A8D6FF');

      // Terminal / Monitor externo cinza com tela verde ondulada à direita (icônico da Ref. 2!)
      p.rect(98, 66, 20, 34, 'metal');
      p.rect(101, 70, 14, 10, '#132820');
      p.rect(102, 71, 12, 8, 'glass');
      p.rect(103, 75, 3, 1, '#123828');
      p.rect(106, 73, 2, 3, '#123828');
      p.rect(109, 75, 4, 1, '#123828');
      p.rect(101, 83, 14, 4, '#3A4652');
      p.dot(103, 89, '#52E890');
      p.dot(107, 89, '#F4C44E');
      p.dot(111, 89, '#E85444');

      // Caixa de ferramentas + frascos de amostras na varanda
      p.rect(52, 84, 15, 11, 'wood');
      p.rect(55, 80, 2, 5, 'metal');
      p.rect(60, 79, 2, 6, 'metal');
      p.rect(74, 85, 6, 9, '#C8E4EC');
      p.rect(82, 85, 6, 9, '#D8C894');

      p.outline(ci('#1D222B'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.34)';
      cc.beginPath(); cc.ellipse(65, 111, 56, 9, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Loja / Mercadinho 16-bit (136×108 px — quiosque amplo, placa bolsa de moedas, toldo listrado amarelo/laranja-vermelho, prateleiras, barris e 2 banquinhos)
    if (kind === 'camp_shop') {
      const p = createPainter(136, 108, { cx: 68, gy: 102, seed: 704, grain: false, cleanShading: true, outlineHex: '#25150B' });
      p.defFam('wood', '#8C5B32', { hi: '#C6905A', sh: '#4E2E14', edge: '#25150B' });
      p.defFam('plank', '#A67240', { hi: '#DCA970', sh: '#623B1B', edge: '#25150B' });
      p.defFam('darkIn', '#3A2315', { hi: '#593924', sh: '#1E1109', edge: '#180D06' });
      p.defFam('stripeY', '#F2C648', { hi: '#FFF0A0', sh: '#B4821C', edge: '#362208' });
      p.defFam('stripeR', '#D85432', { hi: '#F5845E', sh: '#8C2A14', edge: '#361208' });
      p.defFam('barrel', '#7A4D2A', { hi: '#B07B4C', sh: '#402410', edge: '#221208' });
      p.defFam('iron', '#5B6770', { hi: '#9AA8B2', sh: '#2B3238', edge: '#181D20' });
      p.defFam('gold', '#F5B83C', { hi: '#FFF8B8', sh: '#A66212', edge: '#341D06' });

      // Teto plano de tábuas do quiosque + testeira frontal
      p.rect(28, 16, 84, 18, 'plank');
      for (let ty = 20; ty < 34; ty += 5) p.rect(28, ty, 84, 1, '#583518');
      p.rect(26, 32, 88, 10, 'wood');

      // Placa central de madeira com ícone de bolsa de moedas
      p.rect(52, 26, 36, 14, '#E8D2A4');
      p.rect(54, 28, 32, 10, '#D4B680');
      p.ellipse(70, 34, 4.2, 3.6, 'wood');
      p.rect(68, 29, 4, 2, 'gold');

      // Ala lateral esquerda coberta + interior escuro com prateleiras cheias de suprimentos
      p.rect(12, 54, 20, 36, 'wood');
      p.rect(32, 54, 78, 34, 'darkIn');
      // Prateleiras internas + poções, bolsas e lanternas à venda
      p.rect(36, 65, 70, 3, 'wood');
      p.rect(36, 76, 70, 3, 'wood');
      [[42, 60, '#4CA86A'], [49, 60, '#D85432'], [56, 61, '#E6B23C'], [82, 59, '#F5B83C'], [91, 60, '#58A8C8'], [98, 60, '#D48A46'],
       [43, 71, '#B46A34'], [52, 71, '#4C8E58'], [86, 71, '#E6C27A'], [96, 71, '#C45A42']].forEach(([ix, iy, col]) => {
        p.rect(ix, iy, 5, 5, col);
        p.dot(ix + 1, iy + 1, '#FFF8D8');
      });

      // Balcão frontal amplo + itens sobre o balcão
      p.rect(30, 82, 82, 18, 'wood');
      p.rect(28, 80, 86, 4, 'plank');
      for (let bx = 36; bx < 108; bx += 9) p.rect(bx, 84, 1, 15, '#4A2B14');

      // Toldo listrado amarelo e vermelho-laranja (aba lateral esquerda + frente larga)
      for (let i = 0; i < 4; i++) {
        p.poly([[8 + i * 5, 56], [26 + i * 2, 34], [28 + i * 2, 34], [13 + i * 5, 56]], i % 2 === 0 ? 'stripeY' : 'stripeR');
      }
      for (let i = 0; i < 12; i++) {
        const sx = 28 + i * 7;
        p.rect(sx, 41, 7, 16, i % 2 === 0 ? 'stripeR' : 'stripeY');
        p.ellipse(sx + 3.5, 57, 3.6, 2.4, i % 2 === 0 ? 'stripeR' : 'stripeY');
      }

      // Barris à esquerda + 2 banquinhos na frente do balcão + caixote e lampião pendurado à direita
      p.ellipse(26, 94, 7, 10, 'barrel');
      p.rect(20, 89, 12, 2, 'iron');
      p.rect(20, 97, 12, 2, 'iron');
      p.ellipse(40, 96, 5.5, 7, 'barrel');
      // 2 banquinhos rústicos
      [[78, 94], [93, 94]].forEach(([sx, sy]) => {
        p.rect(sx - 3, sy + 2, 2, 8, 'wood');
        p.rect(sx + 2, sy + 2, 2, 8, 'wood');
        p.ellipse(sx, sy + 1, 5.5, 2.6, 'plank');
      });
      // Braço com lampião aceso à direita + caixa de suprimentos
      p.rect(112, 46, 12, 3, 'wood');
      p.rect(118, 49, 2, 4, 'iron');
      p.rect(116, 53, 6, 8, 'gold');
      p.rect(117, 54, 4, 5, '#FFFCE2');
      p.rect(112, 82, 13, 14, 'plank');

      p.outline(ci('#25150B'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.34)';
      cc.beginPath(); cc.ellipse(68, 101, 58, 9, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Barraca de Exploração / Expedição 16-bit robusta e acolhedora (84×64 px — lona verde-musgo/bege-terracota em 3 tons, dobras naturais, toldo aberto com saco de dormir e travesseiro, sem contorno preto puro)
    if (kind === 'camp_tent') {
      const p = createPainter(84, 64, { cx: 42, gy: 58, seed: 709, grain: false, cleanShading: true, outlineHex: '#2B2116' });
      p.defFam('canvas',   '#587D44', { hi: '#8EB56E', sh: '#324E26', edge: '#2B2116' });
      p.defFam('canvasSh', '#436334', { hi: '#6B9252', sh: '#253D1C', edge: '#2B2116' });
      p.defFam('trim',     '#D9C394', { hi: '#F6E9C8', sh: '#9A8256', edge: '#342818' });
      p.defFam('terra',    '#BC5E3C', { hi: '#E68B64', sh: '#78341E', edge: '#341A10' });
      p.defFam('wood',     '#86562E', { hi: '#BE8A56', sh: '#4A2B14', edge: '#2B2116' });
      p.defFam('inside',   '#2B231C', { hi: '#42362B', sh: '#1C1612', edge: '#2B2116' });
      p.defFam('rug',      '#C6A672', { hi: '#E8CFA0', sh: '#866A40', edge: '#342616' });
      p.defFam('pillow',   '#F2E9D6', { hi: '#FFFFFF', sh: '#BEB39B', edge: '#4A4030' });
      p.defFam('rope',     '#E4CFA0', { hi: '#FAF0D2', sh: '#9A8256', edge: '#3A2E1C' });

      // Corpo principal arredondado/orgânico da barraca de lona verde-musgo em perspectiva 2.5D
      p.poly([[11, 52], [14, 34], [32, 14], [64, 15], [73, 34], [75, 52]], 'canvas');
      // Parede lateral direita sombreada com dobras verticais naturais da lona
      p.poly([[45, 52], [44, 30], [64, 15], [73, 34], [75, 52]], 'canvasSh');
      // Dobras sutis e faixa terracota reforçada na lateral da barraca
      p.capsule(52, 24, 1.3, 55, 49, 1.4, 'canvas');
      p.capsule(62, 20, 1.3, 66, 49, 1.4, 'canvas');
      p.poly([[46, 48], [74, 48], [75, 52], [45, 52]], 'terra');

      // Fachada frontal em bege/lona clara com aba/toldo aberto acolhedor
      p.poly([[11, 52], [15, 34], [32, 14], [46, 34], [47, 52]], 'trim');
      // Interior acolhedor aberto em arco
      p.poly([[17, 52], [20, 35], [31, 24], [41, 35], [43, 52]], 'inside');

      // Tapete/esteira + Saco de dormir terracota + Travesseiro creme bem visíveis lá dentro!
      p.poly([[18, 52], [21, 43], [40, 43], [42, 52]], 'rug');
      p.capsule(24, 47, 3.6, 35, 45, 3.4, 'terra');
      p.rect(22, 46, 14, 2, '#E68B64'); // dobra superior do saco de dormir
      p.ellipse(35, 43, 3.6, 2.2, 'pillow'); // travesseiro fofo

      // Abas laterais dobradas e amarradas com corda na entrada
      p.poly([[13, 52], [17, 34], [24, 25], [20, 44]], 'canvas');
      p.poly([[44, 52], [41, 34], [34, 25], [39, 44]], 'canvas');
      p.rect(16, 41, 4, 2, 'terra');
      p.rect(39, 41, 4, 2, 'terra');

      // Toldo/sobreteto inclinado sobre a cumeeira + barra de madeira superior
      p.poly([[27, 15], [64, 14], [69, 25], [43, 27], [31, 18]], 'canvas');
      p.capsule(30, 14, 1.5, 65, 14, 1.5, 'wood');
      p.rect(30, 11, 3, 5, 'wood');
      p.rect(62, 11, 3, 5, 'wood');
      // Borda/faixa terracota decorativa sob a aba do toldo frontal
      p.poly([[15, 34], [32, 16], [46, 34], [44, 36], [32, 20], [17, 36]], 'terra');

      // Cordas laterais tensionadas e estacas de madeira discretas cravadas no chão
      p.capsule(12, 49, 0.7, 5, 55, 0.7, 'rope');
      p.capsule(15, 35, 0.7, 7, 51, 0.7, 'rope');
      p.capsule(74, 49, 0.7, 80, 55, 0.7, 'rope');
      p.capsule(72, 35, 0.7, 78, 51, 0.7, 'rope');
      p.rect(4, 53, 2, 4, 'wood');
      p.rect(6, 49, 2, 4, 'wood');
      p.rect(79, 53, 2, 4, 'wood');
      p.rect(77, 49, 2, 4, 'wood');

      // Contorno marrom/verde-escuro derivado da paleta (ZERO preto puro!)
      p.outline(ci('#2B2116'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(18, 22, 14, 0.32)';
      cc.beginPath(); cc.ellipse(42, 55, 35, 7.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Fogueira Acesa 16-bit (38×38 px — anel de pedras redondas + lenha cruzada + chamas vivas em 3 tons)
    if (kind === 'camp_fire_lit') {
      const p = createPainter(38, 38, { cx: 19, gy: 32, seed: 711, grain: false, cleanShading: true, outlineHex: '#251D1A' });
      p.defFam('stone', '#84868A', { hi: '#C2C6CC', sh: '#4A4D52', edge: '#251D1A' });
      p.defFam('wood', '#7E4C24', { hi: '#B87840', sh: '#42220E', edge: '#25140A' });
      p.defFam('fireO', '#E85A1C', { hi: '#FF8C36', sh: '#A6280E', edge: '#4A1208' });
      p.defFam('fireY', '#FFC83C', { hi: '#FFF8B8', sh: '#E8821C', edge: '#5A2408' });
      p.defFam('ash', '#4E382A', { hi: '#785840', sh: '#2A1D16', edge: '#1C1410' });
      p.defFam('core', '#FFF8C8', { hi: '#FFFFFF', sh: '#FFE278', edge: '#E89220' });
      // Fundo de cinzas quentes
      p.ellipse(19, 26, 12, 5.4, 'ash');
      // Anel de pedras traseiras
      [[9, 23], [14, 21], [19, 20], [24, 21], [29, 23]].forEach(([sx, sy]) => p.ellipse(sx, sy, 3.2, 2.3, 'stone'));
      // Lenha cruzada acesa
      p.capsule(12, 27, 1.8, 26, 22, 1.8, 'wood');
      p.capsule(26, 27, 1.8, 12, 22, 1.8, 'wood');
      // Chamas em camadas limpas
      p.poly([[12, 24], [15, 13], [19, 6], [23, 13], [26, 24]], 'fireO');
      p.poly([[15, 24], [17, 15], [19, 10], [22, 16], [23, 24]], 'fireY');
      p.ellipse(19, 21, 3.0, 4.2, 'core');
      // Anel de pedras frontais
      [[8, 27], [13, 30], [19, 31], [25, 30], [30, 27]].forEach(([sx, sy]) => p.ellipse(sx, sy, 3.4, 2.4, 'stone'));
      p.outline(ci('#251D1A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(255, 154, 48, 0.24)';
      cc.beginPath(); cc.ellipse(19, 27, 17, 7.5, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Fogueira Apagada 16-bit (38×30 px — anel de pedras + cinzas + troncos carbonizados)
    if (kind === 'camp_fire_out') {
      const p = createPainter(38, 30, { cx: 19, gy: 24, seed: 712, grain: false, cleanShading: true, outlineHex: '#222428' });
      p.defFam('stone', '#84888E', { hi: '#C0C5CC', sh: '#4A4E54', edge: '#222428' });
      p.defFam('char', '#3D3736', { hi: '#6C6460', sh: '#1E1A1A', edge: '#161414' });
      p.defFam('ash', '#5A5550', { hi: '#827C74', sh: '#34302E', edge: '#201E1C' });
      p.ellipse(19, 17, 12, 5.6, 'ash');
      [[9, 14], [14, 12], [19, 11], [24, 12], [29, 14]].forEach(([sx, sy]) => p.ellipse(sx, sy, 3.2, 2.3, 'stone'));
      p.capsule(12, 18, 1.6, 26, 14, 1.6, 'char');
      p.capsule(26, 18, 1.6, 12, 14, 1.6, 'char');
      [[8, 18], [13, 21], [19, 22], [25, 21], [30, 18]].forEach(([sx, sy]) => p.ellipse(sx, sy, 3.4, 2.4, 'stone'));
      p.outline(ci('#222428'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.28)';
      cc.beginPath(); cc.ellipse(19, 22, 15, 5, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Caldeirão em Tripé 16-bit (38×44 px — tripé aberto vazado de ferro + corrente + caldeirão com ensopado sobre fogueira)
    if (kind === 'camp_cauldron') {
      const p = createPainter(38, 44, { cx: 19, gy: 39, seed: 714, grain: false, cleanShading: true, outlineHex: '#1C1D22' });
      p.defFam('iron', '#4B525A', { hi: '#8A949E', sh: '#24292E', edge: '#16181C' });
      p.defFam('stone', '#84868A', { hi: '#C2C6CC', sh: '#4A4D52', edge: '#222428' });
      p.defFam('soup', '#8A8468', { hi: '#C6BF9C', sh: '#54503C', edge: '#26241C' });
      p.defFam('ash', '#4A3424', { hi: '#74543B', sh: '#281B12', edge: '#1C130C' });
      p.defFam('fireO', '#F07824', { hi: '#FFA648', sh: '#A83210', edge: '#461408' });
      p.defFam('fireY', '#FFE278', { hi: '#FFFBE0', sh: '#F0A42C', edge: '#5A2A08' });
      // Base de pedras e foguinho baixo
      p.ellipse(19, 37, 10, 3.8, 'ash');
      [[11, 37], [15, 39], [19, 40], [23, 39], [27, 37]].forEach(([sx, sy]) => p.ellipse(sx, sy, 2.5, 1.8, 'stone'));
      p.poly([[15, 37], [19, 31], [23, 37]], 'fireO');
      p.poly([[17, 37], [19, 33], [21, 37]], 'fireY');
      // Tripé bem aberto com hastes finas e vazadas + corrente central + caldeirão
      p.capsule(19, 5, 0.75, 4, 39, 0.85, 'iron');
      p.capsule(19, 5, 0.75, 34, 39, 0.85, 'iron');
      p.rect(18, 6, 2, 13, '#30363C');
      p.ellipse(19, 26, 7.2, 5.8, 'iron');
      p.ellipse(19, 21, 6.2, 2.2, 'soup');
      p.dot(17, 21, '#FFF4C4');
      p.dot(21, 20, '#E6DCA8');
      p.outline(ci('#1C1D22'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.30)';
      cc.beginPath(); cc.ellipse(19, 39, 15, 4.5, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Banco Rústico de Madeira com Encosto 16-bit (46×32 px)
    if (kind === 'camp_bench') {
      const p = createPainter(46, 32, { cx: 23, gy: 28, seed: 733, grain: false, cleanShading: true, outlineHex: '#24150B' });
      p.defFam('wood', '#8E5F34', { hi: '#C8955E', sh: '#4E3016', edge: '#24150B' });
      p.defFam('plank', '#AA7644', { hi: '#E2B27A', sh: '#663E1E', edge: '#24150B' });
      p.defFam('cut', '#E2C490', { hi: '#F8E6BE', sh: '#A67E4A', edge: '#24150B' });
      // Pés de troncos arredondados
      p.capsule(11, 21, 3.0, 11, 26, 3.0, 'wood');
      p.capsule(35, 21, 3.0, 35, 26, 3.0, 'wood');
      p.ellipse(11, 26, 2.8, 2.2, 'cut');
      p.ellipse(35, 26, 2.8, 2.2, 'cut');
      // Encosto de tábuas
      p.rect(11, 7, 3, 12, 'wood');
      p.rect(32, 7, 3, 12, 'wood');
      p.rect(6, 7, 34, 6, 'plank');
      // Assento largo
      p.rect(5, 16, 36, 7, 'plank');
      p.rect(5, 21, 36, 2, 'wood');
      p.outline(ci('#24150B'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.28)';
      cc.beginPath(); cc.ellipse(23, 27, 19, 4.4, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Tronco Caído do Acampamento 16-bit (42×26 px — madeira quente com anéis cortados)
    if (kind === 'camp_log') {
      const p = createPainter(42, 26, { cx: 21, gy: 22, seed: 734, grain: false, cleanShading: true, outlineHex: '#24150B' });
      p.defFam('bark', '#7D502C', { hi: '#B88454', sh: '#422612', edge: '#24150B' });
      p.defFam('cut', '#E2C38E', { hi: '#F8E6C0', sh: '#A27B46', edge: '#24150B' });
      p.capsule(9, 15, 5.2, 33, 13, 4.8, 'bark');
      p.ellipse(9, 15, 3.6, 4.8, 'cut');
      p.ellipse(9, 15, 1.8, 2.4, 'bark');
      p.capsule(16, 11, 1.4, 19, 8, 1.2, 'bark');
      p.outline(ci('#24150B'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.28)';
      cc.beginPath(); cc.ellipse(21, 21, 17, 4.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Toco de Árvore com Raízes e Musgo 16-bit (36×34 px)
    if (kind === 'camp_stump') {
      const p = createPainter(36, 34, { cx: 18, gy: 29, seed: 735, grain: false, cleanShading: true, outlineHex: '#24150B' });
      p.defFam('bark', '#7A4E2B', { hi: '#B48050', sh: '#3F2411', edge: '#24150B' });
      p.defFam('cut', '#E2C48E', { hi: '#F8E8C2', sh: '#A47D48', edge: '#24150B' });
      p.defFam('moss', '#558B38', { hi: '#9ED25E', sh: '#264818', edge: '#182E10' });
      p.capsule(12, 16, 4.5, 8, 27, 4.2, 'bark');
      p.capsule(24, 16, 4.5, 28, 27, 4.2, 'bark');
      p.rect(10, 12, 16, 15, 'bark');
      p.ellipse(18, 12, 8.6, 4.2, 'cut');
      p.ellipse(18, 12, 5.2, 2.4, 'bark');
      p.ellipse(18, 12, 3.2, 1.4, 'cut');
      p.ellipse(10, 26, 3.6, 2.2, 'moss');
      p.ellipse(26, 26, 3.6, 2.2, 'moss');
      p.outline(ci('#24150B'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.28)';
      cc.beginPath(); cc.ellipse(18, 29, 13, 3.8, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Barris de Madeira 16-bit (v=0: em pé; v=1: deitado; v=2: pilha de 3 barris)
    if (kind === 'camp_barrels') {
      const p = createPainter(42, 38, { cx: 21, gy: 34, seed: 736 + v * 11, grain: false, cleanShading: true, outlineHex: '#23140A' });
      p.defFam('wood', '#84542E', { hi: '#BE8854', sh: '#462812', edge: '#23140A' });
      p.defFam('iron', '#5C6770', { hi: '#9AA8B4', sh: '#2C3238', edge: '#181C20' });
      p.defFam('top', '#B48250', { hi: '#DEC092', sh: '#704824', edge: '#23140A' });
      const drawStanding = (cx, cy) => {
        p.ellipse(cx, cy, 8.2, 11.2, 'wood');
        p.ellipse(cx, cy - 8, 6.8, 2.8, 'top');
        p.rect(cx - 8, cy - 5, 16, 2, 'iron');
        p.rect(cx - 8, cy + 4, 16, 2, 'iron');
      };
      const drawLying = (cx, cy) => {
        p.capsule(cx - 7, cy, 6.5, cx + 6, cy - 1, 6.5, 'wood');
        p.ellipse(cx - 7, cy, 4.2, 6.4, 'top');
        p.rect(cx - 2, cy - 6, 2, 12, 'iron');
        p.rect(cx + 4, cy - 6, 2, 12, 'iron');
      };
      if (v === 1) drawLying(21, 24);
      else if (v === 2) {
        drawLying(14, 25);
        drawLying(27, 26);
        drawLying(21, 14);
      } else drawStanding(21, 22);
      p.outline(ci('#23140A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.30)';
      cc.beginPath(); cc.ellipse(21, 33, v === 2 ? 17 : 12, 4.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Caixotes de Suprimentos 16-bit (v=0: simples em X; v=1: pilha de 3 com pano; v=2: aberto com ferramentas)
    if (kind === 'camp_crates') {
      const p = createPainter(40, 38, { cx: 20, gy: 34, seed: 719 + v * 13, grain: false, cleanShading: true, outlineHex: '#23140A' });
      p.defFam('crate', '#9C6B3B', { hi: '#D4A26B', sh: '#56361A', edge: '#23140A' });
      p.defFam('frame', '#7D502A', { hi: '#B48252', sh: '#422612', edge: '#23140A' });
      p.defFam('cloth', '#DFC9A0', { hi: '#F7EAD0', sh: '#9C8660', edge: '#342A1C' });
      p.defFam('metal', '#7D8B96', { hi: '#C6D4DE', sh: '#3E4850', edge: '#181E22' });
      const drawCrate = (x, y, sz) => {
        p.rect(x, y, sz, sz, 'frame');
        p.rect(x + 2, y + 2, sz - 4, sz - 4, 'crate');
        p.capsule(x + 2, y + 2, 0.9, x + sz - 3, y + sz - 3, 0.9, 'frame');
        p.capsule(x + sz - 3, y + 2, 0.9, x + 2, y + sz - 3, 0.9, 'frame');
      };
      if (v === 1) {
        drawCrate(4, 18, 16);
        drawCrate(20, 18, 16);
        drawCrate(12, 6, 16);
        p.poly([[11, 7], [27, 7], [28, 14], [22, 12], [17, 15], [11, 12]], 'cloth');
      } else if (v === 2) {
        // Caixa aberta cheia de ferramentas, pá, rolo de mapa e frascos
        p.rect(7, 16, 26, 17, 'crate');
        p.rect(7, 15, 26, 3, 'frame');
        p.rect(9, 17, 22, 5, '#3E2412');
        p.capsule(12, 18, 1.4, 9, 8, 1.4, 'metal'); // pá
        p.rect(15, 11, 5, 8, '#D64A38');           // frasco
        p.rect(21, 9, 4, 10, 'cloth');             // mapa enrolado
        p.capsule(27, 18, 1.2, 30, 10, 1.2, 'frame');
      } else {
        drawCrate(10, 13, 20);
      }
      p.outline(ci('#23140A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.30)';
      cc.beginPath(); cc.ellipse(20, 33, v === 1 ? 17 : 13, 4.0, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Placas de Madeira 16-bit (v=0: direcional WELCOME; v=1: mural de avisos com bilhetes; v=2: placa exclamação !)
    if (kind === 'camp_sign') {
      const p = createPainter(38, 40, { cx: 19, gy: 36, seed: 737 + v * 7, grain: false, cleanShading: true, outlineHex: '#23140A' });
      p.defFam('wood', '#8B5B32', { hi: '#C48F5A', sh: '#4A2B14', edge: '#23140A' });
      p.defFam('plank', '#AE7A46', { hi: '#E4B47C', sh: '#68401E', edge: '#23140A' });
      p.defFam('paper', '#F4EAD0', { hi: '#FFFFFF', sh: '#BDAE8A', edge: '#463C2C' });
      p.defFam('grass', '#4F8436', { hi: '#92C858', sh: '#244218', edge: '#162810' });
      if (v === 1) {
        // Mural de avisos com 2 postes e bilhetes pregados
        p.rect(6, 8, 4, 28, 'wood');
        p.rect(28, 8, 4, 28, 'wood');
        p.rect(4, 10, 30, 19, 'wood');
        p.rect(7, 13, 24, 13, 'plank');
        p.rect(9, 15, 6, 7, 'paper');
        p.rect(17, 17, 5, 6, 'paper');
        p.rect(23, 14, 6, 7, 'paper');
        p.dot(12, 15, '#D84232');
        p.dot(25, 14, '#D84232');
        p.ellipse(8, 34, 4, 2, 'grass');
        p.ellipse(30, 34, 4, 2, 'grass');
      } else if (v === 2) {
        // Placa de atenção com exclamação !
        p.rect(17, 16, 4, 20, 'wood');
        p.rect(7, 8, 24, 15, 'plank');
        p.rect(18, 11, 3, 6, '#3A210F');
        p.rect(18, 18, 3, 3, '#3A210F');
        p.ellipse(19, 34, 5, 2, 'grass');
      } else {
        // Placa direcional dupla (estilo WELCOME)
        p.rect(17, 6, 4, 30, 'wood');
        p.poly([[7, 9], [28, 9], [33, 13], [28, 17], [7, 17]], 'plank');
        p.poly([[30, 20], [10, 20], [5, 24], [10, 28], [30, 28]], 'plank');
        p.rect(11, 12, 15, 2, '#4A2B14');
        p.rect(13, 23, 13, 2, '#4A2B14');
        p.ellipse(19, 34, 5, 2, 'grass');
      }
      p.outline(ci('#23140A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.28)';
      cc.beginPath(); cc.ellipse(19, 35, 12, 3.4, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Estante de Pesquisa com Mapas, Frascos, Mochila e Corda 16-bit (42×46 px)
    if (kind === 'camp_rack') {
      const p = createPainter(42, 46, { cx: 21, gy: 42, seed: 727, grain: false, cleanShading: true, outlineHex: '#23140A' });
      p.defFam('wood', '#84542E', { hi: '#BC8854', sh: '#462812', edge: '#23140A' });
      p.defFam('map', '#F4E6C4', { hi: '#FFFBF0', sh: '#BCA880', edge: '#3A3020' });
      p.defFam('bag', '#9B6436', { hi: '#D2965C', sh: '#563218', edge: '#24140A' });
      p.defFam('rope', '#DEC48E', { hi: '#F8E8BC', sh: '#8E7444', edge: '#342814' });
      p.rect(6, 8, 4, 34, 'wood');
      p.rect(30, 8, 4, 34, 'wood');
      p.rect(6, 12, 28, 4, 'wood');
      p.rect(6, 24, 28, 3, 'wood');
      p.rect(6, 35, 28, 3, 'wood');
      // Mapa desenrolado no topo + frascos + mochila + baú + rolo de corda pendurado
      p.rect(9, 7, 20, 6, 'map');
      p.rect(13, 9, 8, 2, '#5E9852');
      p.rect(10, 17, 4, 7, '#7EC6D4');
      p.rect(15, 18, 4, 6, '#D8A24A');
      p.rect(22, 16, 7, 8, 'bag');
      p.rect(10, 28, 9, 7, '#7A725A');
      p.rect(21, 29, 8, 6, 'bag');
      p.ellipse(35, 19, 3.2, 5.2, 'rope');
      p.outline(ci('#23140A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.30)';
      cc.beginPath(); cc.ellipse(21, 41, 15, 4.0, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Mesa de Campo com Mapa e Lupa 16-bit (38×34 px)
    if (kind === 'camp_table') {
      const p = createPainter(38, 34, { cx: 19, gy: 30, seed: 713, grain: false, cleanShading: true, outlineHex: '#23140A' });
      p.defFam('wood', '#8B5C34', { hi: '#C28D5A', sh: '#4A2C14', edge: '#23140A' });
      p.defFam('map', '#F4E7C6', { hi: '#FFFBF0', sh: '#BBA980', edge: '#3A3020' });
      p.defFam('gold', '#F5A623', { hi: '#FFF3A8', sh: '#9C580A', edge: '#361E08' });
      p.defFam('glass', '#B8EEFF', { hi: '#FFFFFF', sh: '#68B4CE', edge: '#204252' });
      p.rect(6, 17, 4, 13, 'wood');
      p.rect(28, 17, 4, 13, 'wood');
      p.rect(4, 10, 30, 10, 'wood');
      p.rect(8, 11, 20, 8, 'map');
      p.rect(11, 13, 6, 2, '#4A9652');
      p.rect(18, 15, 6, 2, '#4A92B0');
      p.ellipse(27, 14, 3, 3, 'gold');
      p.ellipse(27, 14, 1.5, 1.5, 'glass');
      p.capsule(29, 16, 0.9, 32, 19, 0.8, 'wood');
      p.outline(ci('#23140A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.30)';
      cc.beginPath(); cc.ellipse(19, 29, 15, 4, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Sacos de Dormir Enrolados & Kit de Expedição 16-bit (v=0: saco enrolado na lona; v=1: mochila + caixote + saco + toco com cantil)
    if (kind === 'camp_bedroll') {
      const p = createPainter(44, 36, { cx: 22, gy: 32, seed: 738 + v * 9, grain: false, cleanShading: true, outlineHex: '#251D14' });
      p.defFam('roll', '#CBB98E', { hi: '#F2E6C4', sh: '#8B7B56', edge: '#251D14' });
      p.defFam('strap', '#6C4422', { hi: '#A26E40', sh: '#38200E', edge: '#1E1008' });
      p.defFam('bag', '#9B6C3E', { hi: '#D4A26A', sh: '#58381A', edge: '#24150A' });
      p.defFam('crate', '#8E5F34', { hi: '#C4905A', sh: '#4E3016', edge: '#24150A' });
      p.defFam('cut', '#DFC08B', { hi: '#F6E4BC', sh: '#9C7644', edge: '#24150A' });
      p.defFam('rollSh', '#A4926B', { hi: '#CBB98E', sh: '#685B40', edge: '#251D14' });
      if (v === 1) {
        p.rect(15, 12, 16, 16, 'crate');
        p.capsule(18, 10, 3.0, 28, 10, 3.0, 'roll');
        p.rect(20, 7, 2, 6, 'strap');
        p.rect(26, 7, 2, 6, 'strap');
        p.ellipse(12, 23, 6.2, 7.6, 'bag'); // mochila encostada
        p.rect(9, 19, 6, 3, 'strap');
        p.rect(28, 21, 9, 10, 'crate');    // toco com cantil
        p.ellipse(32, 21, 5.2, 2.2, 'cut');
        p.rect(30, 14, 5, 7, '#58744A');    // cantil verde
      } else {
        p.poly([[8, 24], [22, 18], [37, 24], [24, 31]], 'roll');
        p.capsule(13, 18, 4.6, 29, 16, 4.4, 'roll');
        p.ellipse(13, 18, 3.0, 4.4, 'rollSh');
        p.rect(17, 13, 2, 10, 'strap');
        p.rect(25, 12, 2, 9, 'strap');
      }
      p.outline(ci('#251D14'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(12, 18, 10, 0.28)';
      cc.beginPath(); cc.ellipse(22, 31, 17, 4.4, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Poste de Lampião / Lanterna do Acampamento 16-bit (v=0: poste alto com lampião pendurado; v=1: lampião sobre caixote)
    if (kind === 'camp_lamp') {
      const p = createPainter(34, 52, { cx: 17, gy: 48, seed: 739 + v * 5, grain: false, cleanShading: true, outlineHex: '#23140A' });
      p.defFam('wood', '#84542E', { hi: '#BE8854', sh: '#462812', edge: '#23140A' });
      p.defFam('iron', '#4B545C', { hi: '#8C9AA6', sh: '#24292E', edge: '#161A1E' });
      p.defFam('glow', '#F6C042', { hi: '#FFFAD0', sh: '#B46E12', edge: '#382008' });
      p.defFam('grass', '#4F8436', { hi: '#92C858', sh: '#244218', edge: '#162810' });
      if (v === 1) {
        p.rect(9, 30, 16, 16, 'wood');
        p.rect(11, 32, 12, 12, '#A2703E');
        p.rect(13, 22, 8, 9, 'glow');
        p.rect(14, 23, 6, 6, '#FFFCE0');
        p.rect(12, 20, 10, 2, 'iron');
        p.rect(12, 30, 10, 2, 'iron');
      } else {
        // Poste rústico com braço lateral e lampião aceso pendurado
        p.rect(10, 10, 4, 37, 'wood');
        p.rect(8, 14, 18, 4, 'wood');
        p.rect(22, 18, 2, 4, 'iron');
        p.rect(19, 22, 8, 2, 'iron');
        p.rect(20, 24, 6, 8, 'glow');
        p.rect(21, 25, 4, 5, '#FFFCE2');
        p.rect(19, 32, 8, 2, 'iron');
        p.ellipse(12, 46, 5, 2.2, 'grass');
      }
      p.outline(ci('#23140A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(255, 214, 112, 0.24)';
      cc.beginPath(); cc.arc(v === 1 ? 17 : 23, v === 1 ? 26 : 28, 12, 0, Math.PI * 2); cc.fill();
      cc.fillStyle = 'rgba(12, 18, 10, 0.28)';
      cc.beginPath(); cc.ellipse(15, 47, 10, 3.2, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Veio de Âmbar para Mineração (50×46 px — rocha escura facetada com grandes cristais e veios brilhantes de âmbar dourado/alaranjado)
    if (kind === 'amber_rock' || kind === 'amber_node') {
      const p = createPainter(50, 46, { cx: 25, gy: 41, seed: 331 + v * 23, grain: false, cleanShading: true, outlineHex: bp.amberRockOut });
      p.defFam('rock', bp.amberRock, { hi: bp.amberRockHi, sh: bp.amberRockSh, edge: bp.amberRockOut });
      p.defFam('rockD', mixHex(bp.amberRock, bp.amberRockSh, 0.45), { hi: bp.amberRock, sh: '#1C1714', edge: bp.amberRockOut });
      p.defFam('amber', '#EC961E', { hi: '#FFF3A8', sh: '#A8440A', edge: '#4A2008' });
      p.defFam('amberHot', '#F7B733', { hi: '#FFFFFF', sh: '#C4580E', edge: '#4A2008' });

      // Massa de rocha escura em blocos facetados empilhados
      p.poly([[6, 35], [10, 22], [17, 13], [27, 9], [37, 14], [43, 25], [44, 36], [32, 40], [16, 39]], 'rock');
      p.poly([[8, 35], [14, 24], [25, 25], [22, 38]], 'rockD');
      p.poly([[25, 25], [38, 21], [44, 34], [33, 39]], 'rockD');
      p.poly([[16, 15], [27, 10], [36, 16], [28, 23]], 'rock');
      // Divisões facetadas dos blocos de rocha
      p.capsule(15, 22, 0.55, 26, 26, 0.55, 'rockD');
      p.capsule(28, 17, 0.55, 36, 28, 0.55, 'rockD');
      p.capsule(21, 30, 0.55, 30, 38, 0.55, 'rockD');

      // Grande cristal facetado central de âmbar dourado/alaranjado em destaque
      p.poly([[15, 29], [16, 20], [23, 16], [27, 21], [23, 31], [17, 32]], 'amber');
      p.poly([[17, 21], [23, 17], [25, 21], [20, 24]], 'amberHot');
      p.rect(19, 18, 4, 2, '#FFF9C8');
      p.dot(21, 18, '#FFFFFF');

      // Veios e cristais secundários brilhantes espalhados na rocha
      p.poly([[15, 14], [18, 11], [21, 13], [18, 17]], 'amberHot'); // topo esquerdo
      p.poly([[27, 17], [31, 13], [33, 16], [29, 20]], 'amber');    // topo direito
      p.poly([[28, 31], [31, 25], [35, 28], [32, 33]], 'amberHot'); // médio direito
      p.poly([[13, 36], [16, 33], [19, 36], [16, 38]], 'amber');    // base esquerda
      p.poly([[34, 36], [37, 32], [40, 35], [37, 38]], 'amber');    // base direita
      p.ellipse(38, 24, 2.4, 2.4, 'amber');
      p.dot(18, 12, '#FFFBE0');
      p.dot(31, 26, '#FFFBE0');
      p.dot(16, 34, '#FFF6B8');
      if (bp.hasSnow) {
        p.ellipse(27, 10, 5.2, 2.0, bp.moss);
      }

      p.outline(ci(bp.amberRockOut));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(20, 16, 12, 0.32)';
      cc.beginPath(); cc.ellipse(25, 40, 21, 5.8, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Toco de madeira deixado após derrubar uma árvore com o Machado (32×26 px — caminhável, regenera após ciclos)
    if (kind === 'stump') {
      const p = createPainter(32, 26, { cx: 16, gy: 23, seed: 307 + v * 11, grain: false });
      p.defFam('bark', theme === 'snow' ? '#5A4A42' : '#6E4627', { hi: '#A47247', sh: '#351F0E' });
      p.defFam('cut', '#DEC08A', { hi: '#F6E2B8', sh: '#A67C46' });
      p.capsule(11, 14, 4.5, 10, 21, 5.2, 'bark');
      p.capsule(21, 14, 4.5, 22, 21, 5.2, 'bark');
      p.rect(10, 12, 12, 10, 'bark');
      p.ellipse(16, 12, 7.6, 3.6, 'cut');
      p.ellipse(16, 12, 4.4, 2.0, 'bark');
      p.ellipse(16, 12, 2.8, 1.2, 'cut');
      // Lasquinhas claras caídas no chão ao lado
      p.rect(5, 21, 3, 2, 'cut');
      p.rect(24, 20, 3, 2, 'cut');
      p.outline(ci('#1A120A'));
      const cv = p.toCanvas();
      const cc = cv.getContext('2d');
      cc.globalCompositeOperation = 'destination-over';
      cc.fillStyle = 'rgba(10, 18, 12, 0.28)';
      cc.beginPath(); cc.ellipse(16, 22, 11, 3.4, 0, 0, Math.PI * 2); cc.fill();
      cc.globalCompositeOperation = 'source-over';
      tileCache.set(key, cv);
      return cv;
    }

    // Juncos e taboas finas arqueadas na beira da água rasa (38×40 px — atravessáveis com sombra suave)
    const cv = makeOffscreen(38, 40);
    const c = cv.getContext('2d');
    c.fillStyle = 'rgba(14, 28, 22, 0.28)';
    c.beginPath(); c.ellipse(19, 37, 14, 3.4, 0, 0, Math.PI * 2); c.fill();
    const stalks = [
      { x: 7, h: 17, lean: -3, cat: false },
      { x: 11, h: 24, lean: -1, cat: true },
      { x: 16, h: 20, lean: -2, cat: false },
      { x: 20, h: 27, lean: 1, cat: true },
      { x: 25, h: 21, lean: 2, cat: false },
      { x: 29, h: 23, lean: 3, cat: v !== 2 }
    ];
    stalks.forEach((st, idx) => {
      const h = st.h + ((idx * 3 + v * 2) % 5) - 2;
      for (let s = 0; s < h; s++) {
        const t = s / h;
        const rx = Math.round(st.x + st.lean * t * t);
        const ry = 37 - s;
        c.fillStyle = t < 0.3 ? '#1C3F30' : t < 0.72 ? '#3F7656' : t < 0.9 ? '#6BA165' : '#BED482';
        c.fillRect(rx, ry, s < 4 ? 2 : 1, 2);
      }
      if (st.cat) {
        const tipX = Math.round(st.x + st.lean * 0.72);
        const tipY = 37 - h + 2;
        c.fillStyle = '#3D2210';
        c.fillRect(tipX - 1, tipY - 1, 4, 8);
        c.fillStyle = '#7C4924';
        c.fillRect(tipX, tipY, 2, 6);
        c.fillStyle = '#B87E4A';
        c.fillRect(tipX, tipY + 1, 1, 4);
      }
    });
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
      // Formação natural pequena e assimétrica de cristais de âmbar incrustados em pedra (sem parecer vela/coroa)
      rect(6, 26, 20, 4, 'rgba(14, 18, 12, 0.34)');
      c.fillStyle = f ? 'rgba(255, 210, 82, 0.24)' : 'rgba(246, 178, 52, 0.14)';
      c.beginPath(); c.arc(16, 20, 11, 0, Math.PI * 2); c.fill();
      rect(7, 23, 18, 5, '#6B5C4A'); rect(8, 22, 15, 2, '#9A886E');
      rect(10, 26, 12, 2, '#3E3328');
      const shard = (pts, colDark, colMid, colHi) => {
        c.fillStyle = '#361A06';
        c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
        c.fillStyle = colDark;
        c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y + 1) : c.moveTo(x, y + 1))); c.closePath(); c.fill();
        c.fillStyle = colMid;
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1] + 2);
        c.lineTo(pts[1][0] - 1, pts[1][1] + 1);
        c.lineTo(pts[2][0] - 1, pts[2][1] - 1);
        c.lineTo(pts[0][0] - 1, pts[2][1] - 1);
        c.closePath();
        c.fill();
        c.fillStyle = colHi;
        c.fillRect(pts[0][0] - 1, pts[0][1] + 2, 1, 4);
      };
      shard([[10, 14], [14, 18], [13, 25], [8, 24], [8, 18]], '#BD540C', '#F2961C', '#FFE07A');
      shard([[17, 10], [21, 16], [19, 25], [13, 25], [13, 16]], '#D96D12', '#FFB82C', '#FFF6B8');
      shard([[23, 16], [26, 20], [24, 25], [19, 25], [19, 20]], '#C95E0E', '#F7A422', '#FFE888');
      rect(17, 11, 1, 3, '#FFFFFF');
      if (f) {
        rect(16, 8, 3, 1, '#FFF8C4'); rect(17, 7, 1, 3, '#FFF8C4');
      }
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

  return {
    OUTLINE,
    spriteCache,
    ovalShadowCache,
    spriteCacheStats,
    getOvalShadowSprite,
    makeOffscreen,
    mulberry32,
    hash2,
    lerp,
    mixHex,
    getDinoVisualScale,
    getDinoBaseScale,
    getDinoBattleScale,
    getDinoFootRadius,
    AQUATIC,
    FLYING,
    SEMI_AQUATIC,
    drawSpriteFit,
    getDinoSprite,
    getDinoMapSprite,
    getDinoSleepSprite,
    preloadSpriteAssets,
    getDinoPngStatus,
    getPlantPngStatus,
    hasDinoPng,
    getScaledPngSprite,
    prewarmCommonDinoSprites,
    prewarmPlantBiomeVariants,
    getPlantPropVariant,
    getMountainPropVariant,
    getBiomePropSprite,
    getPurpleGlowCanvas,
    getVillagePropPngCanvas,
    getVillageNpcSprite,
    getCampPropPngCanvas,
    getDinoIconUrl,
    getExplorerActionSprite,
    getExplorerPortrait,
    getCharacterSprite,
    pick,
    tileCache,
    getGroundTile,
    getNaturePropSprite,
    getObjectTile
  };
}
