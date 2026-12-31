# DinoDex • Mundo Infinito

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

Jogo **sandbox 16-bit de exploração livre em mundo aberto infinito**, feito em **HTML5, CSS3 e JavaScript puros (módulos ES nativos)**, sem dependências externas nem etapa de build, pronto para funcionar offline como **PWA**. Otimizado para **PC (`1366×768`, `1920×1080` e tela cheia)** com suporte completo a celular.

## Principais mecânicas
- **Crescimento biológico fixo por porte (sem níveis, XP ou aleatoriedade):** 20 espécies e 47 estágios (`Filhote → Jovem → Adulto / Alfa`) distribuídos em 6 biomas (*Pradarias*, *Floresta Densa*, *Rios/Lagos/Pântanos*, *Cânions de Âmbar*, *Tundra Nevada* e *Terras Vulcânicas*), com tempos fixos (*Filhote→Jovem*: Pequenos `5m`, Médios `5m45s`, Grandes `6m30s`, Gigantes `7m`; *Jovem→Adulto/Alfa*: `9m`, `9m40s`, `10m20s`, `11m`), barra discreta de crescimento na DinoDex/Cercado, **DinoDex ecológica** sem tipos elementais (filtros por Dieta, Locomoção, Cromáticos e Avistados, busca por nome, barra de progresso e silhuetas com dica de bioma) e **Mapa interativo** (`M`) com zoom (`+`/`-`/scroll/pinça), arrastar, centralização (Explorador/Acampamento) e legenda recolhível de alto contraste.
- **Mundo infinito por chunks (`16×16`):** geração determinística via `worldSeed`, `3×3` chunks ativos ao redor da câmera, Acampamento Base padronizado em `(0, 0)`, terreno plano e contínuo com transições orgânicas, formações rochosas/montanhas por bioma, **depósitos/pepitas coletáveis de âmbar**, **ninhos selvagens por bioma (com chance de Ovo Dourado)** e **4 Vilas determinísticas** (*Vila Asteca*, *Oásis de Areia*, *Refúgio Glacial* e *Ferreiro da Cinza*) com zona segura contra predadores, fogueira/braseiro de cura, placas/totens de lore, fauna pacífica e moradores patrulheiros.
- **Ciclo dia/noite real (10 min: 5 min dia / 5 min noite) e Lanterna automática:** escuridão noturna de até **74%** com transições suaves de amanhecer e entardecer; a **Lanterna (`L`)** inicia desligada de dia, **acende automaticamente ao anoitecer** e respeita o desligamento manual durante aquele ciclo.
- **Clima, áudio, eventos e comportamento ecológico:** 10 climas dinâmicos com fade suave (120s–240s) e limite adaptativo de partículas no mobile — chuva na selva reduz detecção de predadores e faz herbívoros deitarem sob árvores, tempestade de areia horizontal, nevasca com aura quente nas fogueiras das vilas e cinzas vulcânicas com brilho quente à noite. **Meteoro** com rastro no céu, tremor de tela, onda de choque, depósito rico de âmbar (chance de Ovo Dourado) e pulso breve no radar. **Web Audio API** com passos por terreno, variação de pitch, fogueira crepitante, grilos noturnos, chimes de descoberta e controle de volume/mudo direto no HUD. **IA ecológica** com herbívoros dormindo (`Zzz`) à noite, predadores noturnos ativos, proteção de ninhos por herbívoros grandes, ícones `?`/`!` em Modo Furtivo e tremor sutil nos passos de dinos gigantes.
- **Orientação inicial opcional (Dra. Helena):** convite não bloqueante com 3 objetivos livres (*escanear um dinossauro*, *cortar uma árvore* e *acender a fogueira*); concede `+50 CR` e `+2 Âmbar` e não reaparece após dispensar, concluir ou avançar no save.

## Controles
- **PC (principal):** `WASD`/Setas mover · `Shift` correr (`1.5×`) · `C` Modo Furtivo · `E`/`Espaço`/`Enter`/`Z` interagir/Picareta/Machado/Escanear (`A`) · `L` Lanterna · `F` Fogueira · `Q` alimento assado · `J` Missões · `M` Mapa · `H` Acampamento `(0, 0)` · `T` Equipe · `P` DinoDex · `Esc`/`X` voltar (`B`) · `F11`/`Alt+Enter` Tela Cheia · `☰ Opções`. Atalhos do jogo são ignorados quando `Ctrl` ou `Meta` estiver pressionado.
- **Celular / Touch:** `D-Pad`, `A`, `B`, `CORRER`, `FURTIVO`, `MAPA` e botão compacto `☰ MENU` (agrupando `LUZ`, `FOGUEIRA`, `EQUIPE` e `DINODEX`).

## Arquitetura (módulos ES nativos) e Save
- **`script.js`** — motor principal, mundo infinito, relevo, IA ecológica, batalha, HUD e controles.
- **`js/data.js`** — constantes globais, tipos, golpes, itens, catálogo das 20 espécies / 46 estágios, biomas, estruturas do acampamento, climas e pools.
- **`js/audio.js`** — áudio 8-bit sintetizado (Web Audio API).
- **`js/sprites.js`** — sprites de dinossauros, explorador, retratos, tiles, lava, flora e paredes orgânicas em offscreen canvas.
- **`js/save.js`** — criação, validação, limpeza de chaves legadas, `localStorage` e exportação/importação `.json`.
- **`js/weather.js`** — clima dinâmico por bioma, partículas recicladas, nuvens de névoa em degradê e vinheta severa.
- **`js/minimap.js`** — cache de mini-chunks, marcadores de POIs, minimapa 1:1 dinâmico e mapa expandido (`M`).
- **`js/modals.js`** — telas de título/inicial e modais DinoDex, Laboratório, Equipe & Cercado, Loja e Save & Backup.
- **Persistência (`dinodex_save_v11`, `version: 11`, `worldVersion: 11`):** limpeza automática de chaves antigas (`dinodex_save_v1`..`dinodex_save_v10` e `dinodex*` em `localStorage`/`sessionStorage`/`IndexedDB`); auto-save contínuo e em `visibilitychange` (`document.hidden === true`) e `pagehide`; confirmação obrigatória em **Nova Expedição** quando já houver save.

## Executar localmente e publicar
1. **Local:** sirva a raiz via HTTP (necessário para módulos ES), por exemplo: `python -m http.server 8080` ou `npx serve .` e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). `manifest.webmanifest`, `sw.js` e imports ES usam caminhos relativos (`./`).
   - Ao alterar arquivos publicados, incremente `CACHE_NAME` em `sw.js` (atualmente **`dinodex-cache-v112`**, com **221 ativos** em `PRECACHE_ASSETS`).
   - **`v112`:** correção do downscale pixel art (`crispResample` com média ponderada separando corpo e contorno, reforço sutil de borda e remoção de pixels isolados) e da ordem de `recolorVariantCanvas` (após o redimensionamento) para sprites em estágio filhote (normais, Albino e Melânico, em pé e dormindo).
   - **`v111`:** reajuste dos preços base de venda dos dinossauros (estágio × porte × raridade da espécie) com multiplicador exato de **`2×`** para variantes **Albino** e **Melânico**.
   - **`v110`:** ninhos e ovo dourado redesenhados em pixel art nítida `1:1` (`42×32 px` e `13×16 px`) com contorno escuro `1px`, textura de gravetos, folhas/detalhes por bioma e ovos sombreados com manchinhas; placas de nome compactas para dinos raros; opção de **Vender Dino** com confirmação rápida em 2 cliques no acampamento e em Equipe & Cercado (preservando a DinoDex).
   - **`v109`:** correção do ciclo de atualização do Service Worker — `updateViaCache: 'none'`, `SKIP_WAITING` + `controllerchange` com reload único sem loop, checagem ao retornar para a aba, **Network First** para HTML/JS/CSS/manifest e **Cache First** para sprites e ativos estáticos.
   - **`v108`:** remoção do cercado do acampamento (`camp_fence.png`) e ampliação da área livre dos dinossauros (`x ∈ [-11..11]`, `y ∈ [-3..11]`) com colisão sólida contra estruturas e NPCs; redução da escala dos cogumelos (`targetH: 14`) e aumento dos ninhos (`nestScale: 1.15`, ovo dourado `0.58`).
   - **`v107`:** remoção de 5 PNGs de terreno não utilizados (`lava_bubble_0..2`, `tile_lava`, `tile_snow`) e código morto (`paintLava`, `paintTerrainMicroVariant`, `recolorTerrainPieceCanvas`, `giant_skeleton`), otimizações de renderização 60 FPS (cache offscreen de gradientes radiais noturnos/auras, culling por chunk, pool de `actors`, *swap-and-pop* em `stepFx` e memoização do HUD contextual) e reset dos saves ativos (`dinodex_save_v11`).
