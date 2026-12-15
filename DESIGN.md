# DESIGN.md — DinoDex

## 1. Direção Visual e Identidade (Console Portátil 16-bit)
**Conceito:** Console portátil de expedição paleontológica (*DinoDex Pocket*), mantendo largura ampla no desktop (`max-width: 1080px`) e **preenchimento de 100% da área interna do `<canvas>`** (sem margens ou faixas escuras no desktop ou no celular) graças à câmera suave centrada no jogador com resolução dinâmica de pixels quadrados.

### Paleta Principal
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-basalt` | `#1E2428` | Fundo estrutural e barra superior |
| `--bg-shell` | `#2A3238` | Corpo do console portátil e base do gamepad |
| `--amber` | `#E6A832` | Destaques, esferas/fragmentos de Âmbar e botão `B` |
| `--jungle` | `#2F6E49` | Ações principais, tipo Planta e vegetação |
| `--parchment` | `#F2E8CF` | Cards de batalha, diálogos, Caderno de Jornada e DinoDex |
| `--magma` | `#D94E34` | Botão `A`, tipo Fogo e Insígnia Ignis |
| `--marine` | `#2C7DA0` | Tipo Água, lagoas e laboratório |
| `--rock` | `#8C7A6B` | Tipo Rocha e molduras internas |

### Tipografia e Legibilidade
- **HUD de batalha, diálogos e ações:** fonte monoespaçada retrô local (`16px–18px` no desktop, `font-weight: 800–900`), exibida em cards nítidos sobre o palco.
- **Rastreador de Objetivo + Caderno de Jornada:** barra fixa abaixo do cabeçalho exibindo o Capítulo atual (`Cap. 1` → `Cap. 6` → `Pós-Jogo`), o próximo passo principal e pílula de atalho para as **Missões Secundárias** (`#modal-journal`).

## 2. Gráficos 16-bit Texturizados, Câmera e 7 Biomas
Todo o visual é gerado por código **uma única vez** em memória (sem imagens externas, CDN ou dependências) em fatias assíncronas curtas para manter 60 FPS no celular e no desktop.

- **Câmera Suave & 100% Viewport:** o buffer interno do `<canvas>` adapta sua proporção exata ao `.viewport-wrap` (mantendo pixels quadrados `image-rendering: pixelated`), enquanto a câmera segue o jogador suavemente com clamp nas bordas de mapas amplos (`32×24` a `36×28` tiles de `32×32` px).
- **7 Mapas Interconectados com Biomas Próprios:**
  1. **Acampamento Base (`32×24`)** — Centro de Cura, Posto de Suprimentos, Cercado, Laboratório de Fósseis da Dra. Helena e Colecionador Artur.
  2. **Vale da Samambaia (`36×28`)** — Relva florida, rios com pontes, filhotes selvagens, Botânica Íris e Batedor Dário.
  3. **Pântano Nebuloso (`36×28`)** — Solo úmido, água escura com vitórias-régias, juncos/taboas, névoa, Pescador Bento, Espinossauro Agitado e **Guardião Silva**.
  4. **Cânion de Âmbar (`36×28`)** — Arenito ocre, afloramentos gigantes de cristais de âmbar, pilares de ruínas antigas, Arqueóloga Sofia, **Rival Leo** (1º duelo) e **Guardião Rocha**.
  5. **Floresta Jurássica Densa (`36×28`)** — Solo musgoso escuro, samambaias fechadas, vagalumes, estágios Jovens, **Tenentes Lira e Vex** e cápsula do filhote raro roubado.
  6. **Desfiladeiro Vulcânico (`36×28`)** — Basalto, rios de lava com pontes de pedra, brasas, revanche contra o **Rival Leo** e **Comandante Ignis** (equipe Adulta/Alfa).
  7. **Santuário da Cratera (`34×26`)** — Flora ancestral esmeralda-dourada, fontes termais, **T-Rex Alfa Guardião** e encontros raros de pós-jogo com chance dobrada de variantes cromáticas `✦`.
- **Sprites `64×64` (batalha) e `48×48` (mapa):** sombreamento em **4 tons**, crescimento visível (**Filhote → Jovem → Adulto/Alfa**), paletas **Albina** e **Melânica** e 6 cenários de batalha exclusivos por bioma.

## 3. Campanha em 6 Capítulos, Diários e Missões Secundárias
1. **Cap. 1 — O Despertar da Ilha:** receber o inicial da Dra. Helena e derrotar o Batedor Dário no Vale da Samambaia.
2. **Cap. 2 — A Névoa do Pântano:** atravessar o Pântano Nebuloso e vencer o **Guardião Silva** (*Autorização de Trilha*).
3. **Cap. 3 — Os Segredos do Cânion:** superar o **Rival Leo** e conquistar o *Selo Litológico* com o **Guardião Rocha**.
4. **Cap. 4 — Infiltração na Floresta Jurássica:** derrotar os **Tenentes Lira e Vex** e resgatar o **Quetzalcoatlus Filhote** roubado.
5. **Cap. 5 — O Cerco ao Desfiladeiro:** vencer a revanche contra o **Rival Leo** e derrotar o **Comandante Ignis** (*Insígnia Ignis*).
6. **Cap. 6 — O Guardião da Cratera & Pós-Jogo:** acalmar o **T-Rex Alfa Guardião** no Santuário da Cratera, assistir ao epílogo e desbloquear o Pós-Jogo livre.
7. **Conteúdo de Exploração:** **7 Diários de Expedição** em pedestais, **12 Fragmentos de Âmbar** no mapa e **4 Missões Secundárias** opcionais com recompensas raras.
