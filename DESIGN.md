# DESIGN.md — DinoDex

## 1. Direção Visual e Identidade
**Conceito:** Console portátil de expedição paleontológica (*DinoDex Pocket*), combinando moldura tátil retrô 16-bit com terreno jurássico de alto contraste e leitura imediata tanto no desktop quanto em celulares.

### Paleta Principal
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-basalt` | `#1E2428` | Fundo estrutural e barra superior |
| `--bg-shell` | `#2A3238` | Corpo do console portátil e base do gamepad |
| `--amber` | `#E6A832` | Destaques, Dino-Esferas de Âmbar e botões de ação secundários |
| `--jungle` | `#2F6E49` | Ações principais, tipo Planta e vegetação base |
| `--parchment` | `#F2E8CF` | Caixas de diálogo, HUD de batalha e cartões de catálogo |
| `--magma` | `#D94E34` | Botão `A`, tipo Fogo e alertas de perigo |
| `--marine` | `#2C7DA0` | Tipo Água e rios |
| `--rock` | `#8C7A6B` | Tipo Rocha e bordas internas de pergaminho |

### Tipografia
- **HUD, diálogos e batalha:** pilha monoespaçada retrô local (`"Courier New", "Lucida Console", ui-monospace, monospace`), zero dependência externa.
- **Descrições e modais:** `system-ui` para leitura confortável em telas pequenas.

## 2. Layout e Ergonomia (Desktop + Mobile-First)
- **Resolução interna do `<canvas>`:** `320×240` px (`20×15` tiles de `16×16`), escalado via `object-fit: contain` com `image-rendering: pixelated`.
- **Desktop:** Console centralizado (`max-width: 980px`), controle total por teclado (`Setas`/`WASD`, `Enter`/`Z`/`Espaço`, `Esc`/`X`) e botão **Gamepad** opcional no cabeçalho.
- **Mobile (`@media (pointer: coarse), (max-width: 820px)`):** Layout `100dvh` com palco na metade superior e gamepad estilo Game Boy na metade inferior (D-Pad com células de `48–50px`, botões `A`/`B` de `56–60px` e `env(safe-area-inset-bottom)`).

## 3. Evolução por Crescimento Natural e Sprites Pixel Art
- Todas as **12 espécies** evoluem por crescimento biológico da mesma espécie (**Filhote → Jovem → Adulto/Alfa**), somando **29 estágios** catalogados no DinoDex.
- Cada estágio possui sprite `24×24` exclusivo gerado por código (frente para inimigo/DinoDex, costas para o jogador em batalha e ícone de lista) com contorno pixelado 1px e aumento real de porte e detalhes (chifres, placas dorsais, cristas, velas, armadura e cicatrizes).

## 4. Progressão de Mundo por Idade
1. **Acampamento Base:** Prof. Fóssil, Centro de Cura (Enfermeira Maya), Terminal de Cercado (armazenamento) e Posto de Suprimentos (Mercador Téo).
2. **Vale da Samambaia (Nv. 2–7):** Mato alto verde habitado por **Filhotes** com taxa de captura elevada.
3. **Planalto das Cristas (Nv. 8–13):** Área média de transição com dinossauros **Jovens** e cura de campo.
4. **Desfiladeiro Vulcânico (Nv. 14–18):** Terreno de basalto/lava com **Adultos e Alfas** e o **Líder de Expedição Ignis**.
