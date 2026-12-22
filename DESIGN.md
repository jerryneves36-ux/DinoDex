# DESIGN.md — DinoDex • Mundo Infinito (Sandbox Biológico 16-bit)

## 1. Direção Visual, Paleta e HUD
Console portátil de expedição paleontológica (*DinoDex Pocket*) em **pixel art 16-bit**, **HTML5/CSS3/JS puros com módulos ES nativos**, largura ampla no desktop (`max-width: 1080px`) e **preenchimento de 100% da área interna do `<canvas>`** sem faixas pretas.

### Paleta Principal
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-basalt` | `#1E2428` | Fundo estrutural, barra superior e popover mobile |
| `--bg-shell` | `#2A3238` | Corpo do console portátil e base do gamepad |
| `--amber` | `#E6A832` | Destaques, Âmbar, botão `B` e bordas ativas |
| `--jungle` | `#2F6E49` | Ações principais, tipo Planta e botão Acampamento |
| `--parchment` | `#F2E8CF` | Cards de batalha, diálogos, Equipe e DinoDex |
| `--magma` | `#D94E34` | Botão `A`, tipo Fogo e Terras Vulcânicas |
| `--marine` | `#2C7DA0` | Tipo Água, rios, lagos e Laboratório |
| `--rock` | `#8C7A6B` | Tipo Rocha, pedras e molduras internas |

### Barra Superior, Widgets e Controles
- **Barra superior unificada:** marca **DinoDex**, bioma atual, ciclo (`☀ Dia` / `🌇 Entardecer` / `🌙 Noite` / `🌅 Amanhecer`), clima atual, recursos (`Âmbar ✦ · Fósseis 🦴 · Madeira 🪵`), progresso `DinoDex: X/46`, créditos (`CR`) e botões **Equipe (`T`)**, **DinoDex (`P`)**, **Missões (`J`)**, **Acampamento (`H`)**, **Lanterna (`L`)** e **☰ Opções**.
- **Menu `☰ Opções`:** concentra **Lanterna**, **Fogueira (`F`)**, **Furtivo (`C`)**, **Save & Backup**, **Gamepad**, **Som (`ON/OFF`)**, **Tela Cheia (`F11` / `Alt+Enter`)** e a tabela de controles.
- **Widgets sobre o `<canvas>`:**
  - **Retrato do Explorador** (canto superior esquerdo) com expressões dinâmicas, barra de energia de corrida e atalho rápido para alimento assado (`Q`).
  - **Minimapa clicável (`M`)** (canto superior direito) com coordenadas `X/Y`, biomas explorados, direção do Acampamento `(0, 0)` e marcadores de POIs/ninhos/âmbar/raros `✦`.
- **Controles virtuais mobile (`#gamepad`):** exibe diretamente apenas **`D-Pad`**, **`A`**, **`B`**, **`CORRER`**, **`FURTIVO`**, **`MAPA`** e **`☰ MENU`** em layout compacto (`390px+`). **`LUZ`**, **`FOGUEIRA`**, **`EQUIPE`** e **`DINODEX`** ficam agrupados em um popover flutuante acima do gamepad, que fecha ao selecionar um item, tocar fora ou pressionar `Esc`.
- **Atalhos de teclado:** `C` é a única tecla do **Modo Furtivo**. Qualquer atalho do jogo é ignorado enquanto `Ctrl` ou `Meta` estiver pressionado para não conflitar com atalhos do navegador.

## 2. Orientação Inicial Opcional (Dra. Helena)
- Ao iniciar uma nova expedição em um save limpo, um card flutuante não bloqueante aparece no canto inferior esquerdo com duas opções: **Aceitar guia (3)** ou **Explorar sem guia** (`✕`).
- O movimento e a exploração livre nunca são bloqueados.
- **3 objetivos simples:**
  1. **Escanear um dinossauro** (`C` + `E` próximo a uma criatura selvagem).
  2. **Cortar uma árvore** (`E` com Machado em árvore/tronco).
  3. **Acender a fogueira** (`F` fora do Acampamento Base com `2` Madeiras).
- Concluir os 3 passos concede **`+50 CR` e `+2 Âmbar`** e marca o guia como concluído.
- A orientação não reaparece para jogadores que dispensaram, concluíram ou carregaram um save que já apresente progresso (passos, madeira, árvores cortadas, fogueira, escavações, chunks explorados ou mais de 1 espécie vista/capturada).

## 3. Ciclo Dia/Noite, Escuridão Real e Automação da Lanterna
- **Ciclo contínuo (~6 min / `360s`):** Dia → Entardecer (sombras alongadas) → **Noite escura real** (até **74%** de opacidade em offscreen canvas, sem `shadowBlur`) → Amanhecer.
- **Lanterna do Explorador (`L` / UI):**
  - Inicia **desligada** em saves novos durante o dia (`lanternOn: false`).
  - **Acende automaticamente** ao entrar na fase `night`, exibindo aviso discreto e sincronizando todos os botões (`HUD`, `☰ Opções` e menu mobile).
  - Pode ser desligada/ligada manualmente a qualquer momento. Se o jogador desligar manualmente durante a noite, ela **não reacende sozinha naquele mesmo ciclo noturno**; volta a acender automaticamente apenas no próximo ciclo noturno.
- **Outras fontes de luz noturna:** postes de lampião, janelas e fogueira do Acampamento Base `(0, 0)`, fogueira portátil, lava, cristais de âmbar, cratera de meteoro e a passiva **Aura Luminosa** do companheiro.

## 4. Biologia Natural, Ecossistema e Mundo Infinito
- **Sem níveis numéricos nem XP:** evolução puramente biológica (**Filhote → Jovem → Adulto / Alfa**). Status e golpes derivam da espécie e do estágio de vida.
- **20 espécies × 46 estágios** com sprites anatômicos unificados de **4 quadros** em offscreen canvas (overworld, batalha e DinoDex) e variantes cromáticas **Albina** e **Melânica**.
- **Distribuição e raridade:** limite `MAX_ACTIVE_WILD_DINOS = 20` nos `3×3` chunks ativos, respawn fora da tela, proporção natural (~**45% Jovens**, **35% Adultos**, **20% Filhotes**), **1,6%** para **Alfas `✦`** apenas em biomas extremos distantes (*Tundra Nevada* e *Terras Vulcânicas*), **0,75%** para cromáticos e **0,3%** para combinações lendárias.
- **Mundo por chunks (`16×16`) com `worldSeed` determinística:**
  - **Acampamento Base `(0, 0)`:** Cabana Principal (descanso, incubadora e melhorias), Laboratório da Dra. Helena (reviver fósseis), Clínica, Loja, Área de Descanso & Pesquisa e Área Natural (Cercado).
  - **6 biomas:** *Pradarias*, *Floresta Densa*, *Rios/Lagos/Pântanos*, *Cânions de Âmbar*, *Tundra Nevada* e *Terras Vulcânicas*.
  - **Relevo 2.5D e água:** patamares arredondados multi-nível com escadas/rampas largas (2–3 tiles), água rasa transitável e água profunda exclusiva para espécies aquáticas/semiaquáticas.
- **Clima sazonal dinâmico (10 estados):** *Limpo*, *Garoa*, *Chuva Forte*, *Neblina*, *Calor Seco*, *Tempestade de Areia*, *Neve Leve*, *Nevasca*, *Chuva de Cinzas* e *Névoa Sulfurosa* — com partículas zero-alocação, impacto em furtividade/energia e áudio ambiental procedural via Web Audio API.
- **Atividades e recursos:**
  - **Ferramentas (`E`):** Picareta em rochas/fósseis/veios de âmbar (múltiplos golpes com remoção persistente) e Machado em árvores/troncos caídos (toco caminhável, drop de Madeira e regeneração após ciclos).
  - **Fogueira Portátil (`F`):** consome `2` Madeiras, recupera energia, avança ciclo dia/noite, cozinha **Frutas Assadas** e **Cogumelos Grelhados** (consumíveis via `Q` ou botão sob o retrato) e oferece melhorias de campo.
  - **POIs, ninhos e missões:** Ruínas Antigas, Esqueletos Gigantes, Fontes Termais, Crateras de Âmbar, Ninhos escaneáveis/coletáveis para incubação, eventos de mundo (manadas em deslocamento, meteoros noturnos, bandos de pterossauros) e **5 Missões de Campo** (`J`).
- **DinoDex Ecológica:** exibe `Habitat: ???` até a espécie ser avistada, revelando habitat, porte e linha biológica ao catalogar.

## 5. Arquitetura de Módulos ES, Persistência e PWA
- **Sem build e sem dependências externas:**
  - `script.js`: motor principal, mundo, IA, batalha, HUD e controles (módulo ES nativo).
  - `js/sprites.js`: sistema de sprites, tiles, relevos, props e caches em offscreen canvas.
  - `js/save.js`: criação, validação, sanitização, limpeza de chaves legadas, `localStorage` e exportação/importação `.json`.
- **APIs globais de inspeção:** `window.__dinodexWeather`, `window.__dinodexEcology`, `window.__dinodexWorldEvents`, `window.__dinodexCamp`, `window.__dinodexSprites` e `window.__dinodexField`.
- **Save (`dinodex_save_v3`, `version: 6`, `worldVersion: 6`):**
  - Limpa automaticamente `dinodex_save_v1`, `dinodex_save_v2` e quaisquer chaves legadas `dinodex_*` ao inicializar.
  - Auto-save contínuo e adicionalmente nos eventos `visibilitychange` (`document.hidden === true`) e `pagehide`.
  - **Nova Expedição** exige confirmação explícita (`#modal-confirm-new-game`) quando já há save válido.
- **PWA (GitHub Pages):** caminhos relativos `./` em `index.html`, `manifest.webmanifest`, `sw.js` e imports ES; Service Worker com estratégia *Network-First* e precache dos **9 ativos** ativos sob `CACHE_NAME = 'dinodex-cache-v48'`.
