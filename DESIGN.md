# DESIGN.md — DinoDex

## 1. Direção Visual e Identidade (Estilo GBA)
**Conceito:** Console portátil de expedição paleontológica (*DinoDex Pocket*), combinando moldura ampla no desktop (`max-width: 1080px`) com palco `4:3` (`480×360` px internos) que preenche 100% da área útil sem faixas pretas e mantém ergonomia mobile-first.

### Paleta Principal
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-basalt` | `#1E2428` | Fundo estrutural e barra superior |
| `--bg-shell` | `#2A3238` | Corpo do console portátil e base do gamepad |
| `--amber` | `#E6A832` | Destaques, esferas/fragmentos de Âmbar e botão `B` |
| `--jungle` | `#2F6E49` | Ações principais, tipo Planta e vegetação |
| `--parchment` | `#F2E8CF` | Cards de batalha, diálogos e cartões da DinoDex |
| `--magma` | `#D94E34` | Botão `A`, tipo Fogo e insígnia vulcânica |
| `--marine` | `#2C7DA0` | Tipo Água, rios e laboratório |
| `--rock` | `#8C7A6B` | Tipo Rocha e molduras internas |

### Tipografia e Legibilidade
- **HUD de batalha, diálogos e ações:** fonte monoespaçada retrô local (`16px–18px` no desktop, `font-weight: 800–900`), exibida em cards nítidos sobre o palco para eliminar qualquer serrilhado ou corte de nomes/etiquetas (`ROCHA`, `FILHOTE`, `✦ ALBINO`, `HP`).
- **Rastreador de Objetivo:** faixa fixa discreta abaixo do cabeçalho indicando o Ato atual (`Ato 1` → `Ato 2` → `Ato 3` → `Modo Livre`).

## 2. Gráficos, Sprites `32×32` e Variantes Cromáticas (`✦`)
- **Sprites `32×32` (frente e costas):** contorno escuro 1px, 3 tons reais (luz, base, sombra), olhos expressivos e crescimento marcante (**Filhote → Jovem → Adulto/Alfa**) para todas as **13 espécies / 31 estágios**.
- **Cenários de batalha:** céu com nuvens, montanhas/mesas ou vulcão fumegante ao fundo, solo texturizado e plataformas sombreadas em camadas.
- **Variantes Cromáticas (`1/32`):** paletas alternativas **Albina** (marfim/dourado com olhos rubi) e **Melânica** (obsidiana com brilho âmbar), com partículas de entrada, selo `✦` e registro permanente na DinoDex.

## 3. Narrativa em 3 Atos e Laboratório de Fósseis
1. **Ato 1 (Acampamento Base):** Dra. Helena apresenta a Ilha Pangeia, entrega o filhote inicial e pede investigação sobre a agitação ao norte.
2. **Ato 2 (Vale da Samambaia e Planalto das Cristas):** Pesquisadores e os rivais **Caçadores de Âmbar** revelam a extração de cristais pelo **Comandante Ignis**.
3. **Ato 3 (Desfiladeiro Vulcânico) → Modo Livre:** Derrotar o Comandante Ignis acalma o **T-Rex Alfa**, exibe a tela de conquista e libera o Modo Livre.
4. **Fósseis:** Fragmentos de Âmbar espalhados pelos mapas (e obtidos em batalhas) podem ser combinados (`3 fragmentos`) no **Laboratório da Dra. Helena** para reviver **Quetzalcoatlus Ancestral**, **Espinossauro** ou **T-Rex** Filhotes.
