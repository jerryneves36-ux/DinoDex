# DESIGN.md — DinoDex • Mundo Infinito (Sandbox Biológico 16-bit)

## 1. Direção Visual e Identidade (Console Portátil 16-bit)
**Conceito:** Console portátil de expedição paleontológica (*DinoDex Pocket*) em formato **sandbox de exploração livre em mundo aberto infinito**, sem níveis numéricos nem XP — focado em **biologia, crescimento natural (`Filhote → Jovem → Adulto / Alfa`), ecossistema vivo e completude da DinoDex**. Mantém largura ampla no desktop (`max-width: 1080px`) e **preenchimento de 100% da área interna do `<canvas>`** com câmera suave sem limites centrada no jogador.

### Paleta Principal
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-basalt` | `#1E2428` | Fundo estrutural e barra superior |
| `--bg-shell` | `#2A3238` | Corpo do console portátil e base do gamepad |
| `--amber` | `#E6A832` | Destaques, fragmentos/esferas de Âmbar e botão `B` |
| `--jungle` | `#2F6E49` | Ações principais, tipo Planta, vegetação e botão Acampamento |
| `--parchment` | `#F2E8CF` | Cards de batalha, diálogos, Equipe e DinoDex |
| `--magma` | `#D94E34` | Botão `A`, tipo Fogo e Terras Vulcânicas |
| `--marine` | `#2C7DA0` | Tipo Água, rios, lagos e Bancada de Fósseis |
| `--rock` | `#8C7A6B` | Tipo Rocha, pedras e molduras internas |

### HUD Limpa de Exploração
- **Barra superior:** marca **DinoDex • Mundo Infinito**, créditos (`CR`) e atalhos rápidos (**Equipe**, **DinoDex**, **Save**, **Gamepad** e **Som**).
- **Barra de exploração (`.explore-bar`):** exibe **Bioma Atual**, **Coordenadas (`X, Y`)**, **Âmbar (`✦`)**, **Progresso da DinoDex (`DinoDex X/46`)** e o botão rápido **`⌂ Acampamento (0,0)`** (atalho `H`).

## 2. Remoção Total de Níveis Numéricos e Biologia Natural
- **Zero Níveis / Zero XP:** não existem `Nv.`, pontos de experiência ou números artificiais no overworld, na batalha, na Equipe ou na DinoDex.
- **Crescimento Biológico (`Filhote → Jovem → Adulto / Alfa`):** atributos (`HP`, `Força`, `Defesa`, `Velocidade`) e golpes decorrem diretamente da espécie e do estágio de vida. Companheiros da equipe amadurecem naturalmente após encontros de campo até crescerem para o estágio seguinte.
- **Desafio Ecológico Natural:** filhotes e espécies pequenas perto do Acampamento Base `(0, 0)` são pacíficos e acessíveis; adultos robustos e predadores Alfas em regiões distantes exigem preparação tática, vantagem elemental e equipe amadurecida.
- **Exibição em Batalha e Status:** cards mostram nome + estágio biológico + variante e porte físico — ex.: **`Triceratops [Filhote]`** (`Pequeno`), **`T-Rex [Alfa Adulto] ✦`** (`Grande`), **`Braquiossauro [Adulto]`** (`Colossal`).

## 3. Mundo Infinito por Chunks (`16×16`), Natureza Rica e Árvores Grandes
Todo o visual é pré-renderizado em offscreen canvas em memória (zero imagens externas), mantendo **60 FPS** constantes no celular e no desktop:

- **Seed Determinística (`worldSeed`):** salva em `dinodex_save_v1` (`version: 5`), garantindo persistência exata do terreno, rios, paredões e biomas ao retornar pelo mesmo caminho.
- **Streaming Dinâmico (`3×3` Chunks):** apenas os 9 chunks `16×16` ao redor da câmera ficam carregados (2 quadros animados por chunk), com descarte automático dos distantes.
- **Acampamento Base `(0, 0)`:** clareira segura na origem com **Dra. Helena** e **Bancada de Reviver Fósseis** (3 Fragmentos de Âmbar `✦` = 1 filhote raro), **Centro de Cura**, **Loja de Expedição**, fogueira e **Terminal do Cercado**.
- **Árvores Grandes e Imponentes (`68×96` a `96×128` px, `2×3` tiles visuais):**
  - Árvores frondosas (`76×108`), pinheiros jurássicos (`72×112`), palmeiras (`68×96`), samambaias gigantes (`54×56`) e árvores colossais da Floresta Densa (`96×128`) com troncos texturizados, raízes, copas largas em camadas sob luz solar dourada e sombras projetadas densas.
  - **Y-Sorting 2.5D:** jogador e dinossauros passam naturalmente por trás das copas, enquanto *Braquiossauros* adultos elevam o pescoço acima delas.
- **Rios, Lagos, Pântanos e Cânions:** cursos d'água sinuosos com margens úmidas, areia, vaus rasos, **pontes de troncos naturais** e paredões de rocha com **veios de âmbar coletáveis** nos Cânions de Âmbar.
- **5 Ecossistemas Naturais (20 Espécies × 46 Estágios):**
  1. **Pradarias e Bosques** — *Triceratops*, *Estegossauro*, *Parassaurolofo*, *Compsognato* e *Velociraptor*.
  2. **Rios, Lagos e Pântanos** — *Espinossauro*, *Baryonyx*, *Braquiossauro*, *Plesiossauro* e *Ictiossauro*.
  3. **Floresta Densa** — *Dilofossauro*, *Iguanodonte* e *Alossauro*.
  4. **Cânions de Âmbar** — *Anquilossauro*, *Paquicefalossauro*, *Pteranodon* e *Quetzalcoatlus*.
  5. **Terras Vulcânicas** — *T-Rex*, *Carnotauro* e *Giganotossauro* (chance elevada de **Alfas** e variantes **Melânicas `✦`**).

## 4. Dinossauros Vivos Animados (4 Quadros), Anatomia Distinta e Escala Real
- **Ciclos de Animação em 4 Quadros (Offscreen Canvas Cacheado):**
  - **Terópodes Bípedes** (*T-Rex*, *Velociraptor*, *Carnotauro*, *Espinossauro*, *Alossauro*, *Giganotossauro*, etc.): alternância de passos nas pernas musculosas, balanço da cauda de equilíbrio e detalhes anatômicos únicos (cabeça massiva do T-Rex, garra curva do Velociraptor, chifres curtos do Carnotauro, focinho longo e vela dorsal alta do Espinossauro).
  - **Quadrúpedes Únicos** (*Triceratops*, *Estegossauro*, *Anquilossauro*, *Parassaurolofo*): marcha diagonal de 4 patas, escudo ósseo/3 chifres, placas dorsais/espinhos caudais, carapaça blindada com clava e crista tubular longa voltada para trás.
  - **Saurópodes Colossais** (*Braquiossauro*): passos pesados e pescoço muito longo acima das copas.
  - **Pterossauros** (*Pteranodon* e *Quetzalcoatlus*): 4 quadros reais de batimento de asas voando no ar com sombra projetada separada abaixo no chão.
  - **Aquáticos** (*Plesiossauro* e *Ictiossauro*): remada de nadadeiras e marolas animadas.
- **Escala Realista (Humano = `1.0x` / `48px`):** Filhotes (`0.70x–0.85x`), Jovens (`1.10x–1.35x`), Adultos/Alfas (`1.65x–2.00x`) e Gigantes (`2.20x–2.50x`).
- **Variantes Cromáticas `✦`:** Albinas e Melânicas exibem partículas de brilho `✦` no overworld e na batalha.
- **DinoDex Ecológica:** exibe `"Habitat: ???"` até a espécie ser avistada ou capturada, revelando então seu ecossistema natural, porte e linha de crescimento biológico.
