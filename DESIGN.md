# DESIGN.md — DinoDex • Mundo Infinito (Sandbox Biológico 16-bit)

## 1. Direção Visual, Tela de PC e HUD
Console de expedição paleontológica em **pixel art 16-bit**, **HTML5/CSS3/JS puros com módulos ES nativos**, foco em **PC (`1366×768`, `1920×1080` e tela cheia)** aproveitando **100% da largura da janela (`max-width: none`)** sem faixas laterais, mantendo suporte completo a celular.

### Paleta Principal
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-basalt` | `#1E2428` | Fundo estrutural, barra superior e popover mobile |
| `--bg-shell` | `#2A3238` | Corpo do console e base do gamepad mobile |
| `--amber` | `#E6A832` | Destaques, Âmbar, botão `B` e bordas ativas |
| `--jungle` | `#2F6E49` | Ações principais, tipo Planta e botão Acampamento |
| `--parchment` | `#F2E8CF` | Cards de batalha, diálogos, Equipe e DinoDex |
| `--magma` | `#D94E34` | Botão `A`, tipo Fogo e Terras Vulcânicas |
| `--marine` | `#2C7DA0` | Tipo Água, rios, lagos e Laboratório |
| `--rock` | `#8C7A6B` | Tipo Rocha, pedras e molduras internas |

### Escalonamento Pixel-Perfect e Tela de PC
- **`resizeViewportCanvas()`:** prioriza escala inteira exata (`2×` em `1366×768` e `1920×1080`, `3×` em monitores maiores) dentro do limite seguro dos `3×3` chunks (`MAX_W = 960`, `MAX_H = 608`, `TARGET_H = 440`). Define `canvas.style.width` / `canvas.style.height` como múltiplos inteiros exatos e mantém `imageSmoothingEnabled = false` e `image-rendering: pixelated` sem distorção fracionária (fallback `100%` no mobile).
- **Barra superior em 1 linha (`@media (min-width: 1024px)`):** marca **DinoDex**, bioma atual, ciclo (`☀ Dia` / `🌇 Entardecer` / `🌙 Noite` / `🌅 Amanhecer`), clima, recursos (`Âmbar ✦ · Fósseis 🦴 · Madeira 🪵`), progresso `DinoDex: X/46`, créditos (`CR`) e botões **Equipe (`T`)**, **DinoDex (`P`)**, **Missões (`J`)**, **Acampamento (`H`)**, **Lanterna (`L`)** e **☰ Opções**, com `.bezel-caption` oculta no PC para ganhar altura útil de mapa.
- **Telas grandes (`@media (min-width: 1680px)`):** retrato ampliado (`64×64px`), minimapa `160×160px`, chips/botões proporcionais e `max-width: 960px` centralizado em `.dialogue-box` e `.battle-panel`.
- **Widgets sobre o `<canvas>`:**
  - **Retrato do Explorador** (canto superior esquerdo): `48×48px` (1:1 em `1366×768`) / `64×64px` (em `>= 1680px`), expressões dinâmicas, barra de energia e atalho rápido para alimento assado (`Q`).
  - **Minimapa clicável (`M`)** (canto superior direito): resolução interna 1:1 sincronizada automaticamente via `syncMinimapCanvasSize()` (`96×96` mobile, `128×128` em `1366×768`, `160×160` em `>= 1680px` com raio `3.8` chunks), exibindo coordenadas `X/Y`, biomas explorados, direção do Acampamento `(0, 0)` e marcadores.
- **Alerta `"!"` único:** quando vários predadores entram em alerta simultâneo na área visível (`alertTimer > 0`, `chase`, `roar` ou `protect`), apenas **1** alvo prioritário (estado crítico e menor distância do jogador) exibe o balão `"!"`, suprimindo também o `"!"` duplicado sobre o companheiro.
- **Menu `☰ Opções`:** concentra **Lanterna**, **Fogueira (`F`)**, **Furtivo (`C`)**, **Save & Backup**, **Gamepad**, **Som (`ON/OFF`)**, **Tela Cheia (`F11` / `Alt+Enter`)** e a tabela de controles.
- **Controles virtuais mobile (`#gamepad`):** exibe diretamente `D-Pad`, `A`, `B`, `CORRER`, `FURTIVO`, `MAPA` e `☰ MENU` (agrupando `LUZ`, `FOGUEIRA`, `EQUIPE` e `DINODEX`).
- **Atalhos de teclado:** `C` é a única tecla do **Modo Furtivo**. Atalhos do jogo são ignorados sempre que `Ctrl` ou `Meta` estiver pressionado.

## 2. Orientação Inicial Opcional (Dra. Helena)
- Ao iniciar uma nova expedição em um save limpo, um card flutuante não bloqueante oferece **Aceitar guia (3)** ou **Explorar sem guia** (`✕`), sem impedir a exploração livre.
- **3 objetivos:** **Escanear um dinossauro** (`C` + `E`), **Cortar uma árvore** (`E` com Machado) e **Acender a fogueira** (`F` fora da base com `2` Madeiras).
- Concluir os 3 passos concede **`+50 CR` e `+2 Âmbar`**. Não reaparece após dispensar, concluir ou carregar um save com progresso.

## 3. Ciclo Dia/Noite, Escuridão Real e Automação da Lanterna
- **Ciclo contínuo (10 min / `600s` — 5 min de dia `300s` + 5 min de noite `300s`):** Dia → Entardecer → **Noite escura real** (até **74%** de opacidade em offscreen canvas, sem `shadowBlur`) → Amanhecer.
- **Lanterna (`L`):** inicia desligada de dia (`lanternOn: false`), **acende automaticamente** ao entrar na fase `night` e sincroniza `HUD`, `☰ Opções` e menu mobile. Se desligada manualmente durante a noite, não reacende sozinha no mesmo ciclo noturno.
- **Outras fontes de luz:** lampiões, janelas e fogueira do Acampamento `(0, 0)`, fogueira portátil, lava, cristais de âmbar, cratera de meteoro e a passiva **Aura Luminosa** do companheiro.

## 4. Biologia, Mundo Infinito, Relevo, Visual e Clima
- **Sem níveis numéricos nem XP:** evolução biológica (**Filhote → Jovem → Adulto / Alfa**). **20 espécies × 46 estágios** em sprites anatômicos de 4 quadros em offscreen canvas, com variantes **Albina** e **Melânica**.
- **Distribuição e raridade:** `MAX_ACTIVE_WILD_DINOS = 20` nos `3×3` chunks ativos, respawn fora da tela (~**45% Jovens**, **35% Adultos**, **20% Filhotes**), **1,6%** para **Alfas `✦`** nos biomas extremos (*Tundra Nevada* e *Terras Vulcânicas*), **0,75%** para cromáticos e **0,3%** para combinações lendárias.
- **Mundo por chunks (`16×16`) com `worldSeed` determinística:**
  - **Acampamento Base `(0, 0)`:** Cabana Principal, Laboratório da Dra. Helena, Clínica, Loja, Área de Descanso & Pesquisa e Cercado Natural.
  - **6 biomas:** *Pradarias*, *Floresta Densa*, *Rios/Lagos/Pântanos*, *Cânions de Âmbar*, *Tundra Nevada* e *Terras Vulcânicas*.
- **Relevo 2.5D e escadas:** paredes orgânicas em **8 variantes** sem padrão repetitivo de tijolo; recortes laterais/cantos alinhados sem cortar a boca das escadas; rampas multi-lado (2–3 tiles) sempre alcançáveis, bloqueio lateral em rampas sul e deslize suave nas quinas (*corner assist*).
- **Chão, lava e flora:**
  - **Solo calmo:** `SOIL_THEMES` e `paintSoil` com menor ruído e contraste suave para destacar personagens e dinossauros.
  - **Lava orgânica:** campo térmico periódico sem emendas (grade pixelada `2×2`, 2 quadros), ilhas arredondadas de crosta basáltica, bolhas incandescentes, cantos internos/externos arredondados e halo quente suave nas margens.
  - **Flora variada:** árvores e arbustos em **5 variantes reais (`v = 0..4`)** (`tree_leaf`/`tree_giant`, `tree_oak`, `tree_pine`, `tree_palm`, `tree_willow`, `flower_bush`, `berry_bush`, `grass_tuft`, `fern_ground`) com variação de escala (`TREE_SCALES` / `BUSH_SCALES`) e espelhamento horizontal determinístico por `(tx, ty)`.
- **Clima sazonal dinâmico (10 estados):** *Limpo*, *Garoa*, *Chuva Forte*, *Neblina*, *Calor Seco*, *Tempestade de Areia*, *Neve Leve*, *Nevasca*, *Chuva de Cinzas* e *Névoa Sulfurosa*. `fog` e `sulfur_fog` usam **degradês lineares suaves + nuvens com gradientes radiais em parallax** (zero faixas retangulares), com partículas zero-alocação e áudio procedural via Web Audio API.
- **Atividades e DinoDex:** Picareta/Machado (`E`), Fogueira Portátil (`F`, `2` Madeiras, culinária consumível via `Q`), POIs (*Ruínas Antigas*, *Esqueletos Gigantes*, *Fontes Termais*, *Crateras de Âmbar*), ninhos/incubação, eventos de mundo, **5 Missões de Campo** (`J`) e DinoDex ecológica com `Habitat: ???` até avistar a espécie.

## 5. Arquitetura de Módulos ES, Persistência e PWA
- **8 módulos ES nativos (sem build e sem dependências externas):**
  - `script.js`: motor principal, mundo, relevo, IA, batalha, HUD e controles.
  - `js/data.js`: constantes globais, tipos, golpes, itens, catálogo das 20 espécies / 46 estágios, biomas, acampamento, definições climáticas, cores do minimapa e `WILD_POOLS`.
  - `js/audio.js`: sistema de áudio 8-bit sintetizado (`Sound`, Web Audio API).
  - `js/sprites.js`: sprites, tiles, lava, flora, paredes orgânicas, props e caches em offscreen canvas.
  - `js/save.js`: criação, validação, sanitização, limpeza de chaves legadas, `localStorage` e exportação/importação `.json`.
  - `js/weather.js`: clima dinâmico, partículas recicladas, névoas em degradê e vinheta severa.
  - `js/minimap.js`: mini-chunks, marcadores de POIs, minimapa 1:1 dinâmico e mapa expandido (`M`).
  - `js/modals.js`: telas de título/inicial e modais DinoDex, Laboratório, Equipe & Cercado, Loja e Save & Backup.
- **6 APIs globais expostas em `window`:** `window.__dinodexWeather`, `window.__dinodexEcology`, `window.__dinodexWorldEvents`, `window.__dinodexCamp`, `window.__dinodexSprites` e `window.__dinodexField`.
- **Save (`dinodex_save_v4`, `version: 6`, `worldVersion: 6`):** limpa chaves antigas (`dinodex_save_v1`, `dinodex_save_v2`, `dinodex_save_v3`, `dinodex_*`), salva automaticamente de forma contínua e em `visibilitychange` (`document.hidden === true`) e `pagehide`, e exige confirmação em **Nova Expedição** quando há save válido.
- **PWA (GitHub Pages):** caminhos relativos `./` em `index.html`, `manifest.webmanifest`, `sw.js` e imports ES; Service Worker *Network-First* com precache de **159 ativos** sob `CACHE_NAME = 'dinodex-cache-v57'`.
