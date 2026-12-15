# DESIGN.md — DinoDex

## 1. Direção Visual e Identidade (Estilo GBA)
**Conceito:** Console portátil de expedição paleontológica (*DinoDex Pocket*), combinando moldura ampla no desktop (`max-width: 1080px`) com palco `4:3` (`640×480` px internos) que preenche 100% da área útil sem faixas pretas e mantém ergonomia mobile-first.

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

## 2. Gráficos 16-bit Texturizados (SNES / Stardew)
Todo o visual é gerado por código **uma única vez** na memória (sem imagens externas, CDN ou dependências) e reaproveitado a cada quadro, para manter 60 FPS no celular.

- **Canvas `640×480` (`4:3`)** com tiles `32×32`; cada mapa é pré-renderizado em 2 quadros de animação (água, lava, capim) e desenhado com um único `drawImage` por quadro.
- **Tileset texturizado:** relva em traços finos, capim alto balançando, terra batida com seixos, solo de planalto, basalto com brasas, água com brilho, lava com crosta e penhasco estratificado. Cada tipo tem 3 variações escolhidas por hash da posição (sem repetição visível).
- **Transições orgânicas:** franjas de relva sobre a terra, margem com espuma na água, sombra de penhasco no chão, árvores com copa em camadas e sombra projetada.
- **Dinossauros `64×64` (batalha) e `48×48` (mapa):** motor de pintura por pixel com formas sombreadas em **4 tons** (brilho, cor base, sombra média e contorno escuro), dithering e grão. Anatomia por espécie (cabeça, mandíbula e dentes, olhos expressivos, tronco, cauda, patas, garras, chifres, placas e velas) e sombra no chão. O líder da equipe acompanha o jogador no mapa.
- **Crescimento visível:** Filhote (cabeça grande, traços suaves) → Jovem → Adulto/Alfa (chifres, placas, cristas, listras e cicatrizes).
- **Variantes `✦`:** as paletas Albina e Melânica reutilizam a mesma anatomia e o mesmo sombreamento em 4 tons.
- **Personagens `48×48`:** 4 direções × 3 quadros de caminhada, com sombra no chão.
- **Atmosfera:** folhas e poeira no vale, poeira no planalto e brasas no desfiladeiro, além de vinheta e tonalidade por área.
- **Cenários de batalha:** céu em faixas, nuvens animadas, montanhas ou mesas e vulcão fumegante, chão texturizado com os tiles e plataformas em relevo.

## 3. Narrativa em 3 Atos e Laboratório de Fósseis
1. **Ato 1 (Acampamento Base):** Dra. Helena apresenta a Ilha Pangeia, entrega o filhote inicial e pede investigação sobre a agitação ao norte.
2. **Ato 2 (Vale da Samambaia e Planalto das Cristas):** Pesquisadores e os rivais **Caçadores de Âmbar** revelam a extração de cristais pelo **Comandante Ignis**.
3. **Ato 3 (Desfiladeiro Vulcânico) → Modo Livre:** Derrotar o Comandante Ignis acalma o **T-Rex Alfa**, exibe a tela de conquista e libera o Modo Livre.
4. **Fósseis:** Fragmentos de Âmbar espalhados pelos mapas (e obtidos em batalhas) podem ser combinados (`3 fragmentos`) no **Laboratório da Dra. Helena** para reviver **Quetzalcoatlus Ancestral**, **Espinossauro** ou **T-Rex** Filhotes.
