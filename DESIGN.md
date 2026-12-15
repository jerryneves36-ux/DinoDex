# DESIGN.md — DinoDex (Mundo Aberto Infinito)

## 1. Direção Visual e Identidade (Console Portátil 16-bit)
**Conceito:** Console portátil de expedição paleontológica (*DinoDex Pocket*) em formato **sandbox de exploração livre em mundo aberto infinito**, mantendo largura ampla no desktop (`max-width: 1080px`) e **preenchimento de 100% da área interna do `<canvas>`** (sem margens ou faixas escuras no desktop ou no celular) com câmera suave sem limites centrada no jogador.

### Paleta Principal
| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--bg-basalt` | `#1E2428` | Fundo estrutural e barra superior |
| `--bg-shell` | `#2A3238` | Corpo do console portátil e base do gamepad |
| `--amber` | `#E6A832` | Destaques, esferas/fragmentos de Âmbar e botão `B` |
| `--jungle` | `#2F6E49` | Ações principais, tipo Planta, vegetação e botão Acampamento |
| `--parchment` | `#F2E8CF` | Cards de batalha, diálogos, Equipe e DinoDex |
| `--magma` | `#D94E34` | Botão `A`, tipo Fogo e Terras Vulcânicas |
| `--marine` | `#2C7DA0` | Tipo Água, rios, lagos e Bancada de Fósseis |
| `--rock` | `#8C7A6B` | Tipo Rocha, pedras e molduras internas |

### HUD Limpa de Exploração
- **Barra superior:** marca **DinoDex**, créditos (`CR`) e atalhos rápidos (**Equipe**, **DinoDex**, **Save**, **Gamepad** e **Som**).
- **Barra discreta de exploração (`.explore-bar`):** exibe **Bioma Atual**, **Coordenadas (`X, Y`)**, **Fragmentos de Âmbar (`◆`)**, **Progresso da DinoDex (`X/31`)** e o botão rápido **`⌂ Acampamento`** (atalho `H`) sempre acessível para retornar a `(0, 0)`.

## 2. Mundo Infinito por Chunks (`16×16`) e Biomas Orgânicos 16-bit
Todo o visual é gerado por código em memória (sem imagens externas ou dependências), mantendo 60 FPS no celular e no desktop:

- **Geração Procedural Determinística (`worldSeed`):** salva em `dinodex_save_v1`, garantindo que o terreno, rios e biomas permaneçam idênticos ao retornar pelo mesmo caminho.
- **Janela de `3×3` Chunks Ativos:** apenas os 9 chunks `16×16` ao redor da câmera ficam carregados em memória (com pré-renderização em 2 quadros animados por chunk e descarte automático dos distantes).
- **Acampamento Base `(0, 0)`:** clareira segura no centro do mundo com **Centro de Cura**, **Bancada de Reviver Fósseis** (3 Fragmentos de Âmbar = 1 filhote raro), **Loja de Suprimentos**, fogueira e acesso ao **Cercado**.
- **Biomas Orgânicos com Transição Suave (FBM 2D):**
  1. **Pradaria Verdejante** — grama texturizada, flores, árvores frondosas, pinheiros esparsos, troncos caídos e pedrinhas.
  2. **Bosque Jurássico** — solo musgoso, árvores frondosas densas, pinheiros, palmeiras, samambaias gigantes, cogumelos e vagalumes.
  3. **Pântano Nebuloso** — solo úmido, águas escuras com vitórias-régias, ciprestes, samambaias, juncos/taboas e névoa suave.
  4. **Cânion de Âmbar** — arenito ocre, paredões rochosos, palmeiras secas, pilares e alta densidade de **cristais de âmbar mineráveis no chão**.
  5. **Terras Vulcânicas** — basalto, rios de lava com pontes de pedra, rochas vulcânicas, cristais de âmbar e brasas.
- **Rios, Lagos e Travessias:** cursos d'água contínuos com margens de areia/cascalho, pedras emergindo na água, **vaus rasos atravessáveis** e **pontes naturais** de madeira ou pedra.

## 3. Dinossauros Vivos no Mapa e Escala Proporcional Realista
- **Ecossistema em Tempo Real:** cada chunk fora do Acampamento gera dinossauros vivos que caminham, pastam e patrulham o terreno com IA simples e desvio de obstáculos. Variantes **Albinas** e **Melânicas** exibem brilho `✦` animado no mapa.
- **Escala Proporcional Realista (Humano = `1.0x` / `48px`):**
  - **Filhotes e espécies pequenas** (*Compsognato*, *Velociraptor Filhote*, etc.): `0.70x` a `0.85x`.
  - **Jovens e espécies médias** (*Velociraptor Adulto*, *Pteranodon*, *Triceratops Jovem*, etc.): `1.12x` a `1.40x`.
  - **Adultos e Alfas robustos** (*Triceratops Alfa*, *Anquilossauro*, *Estegossauro*, *Espinossauro*, *T-Rex Alfa*): `1.70x` a `2.00x`.
  - **Gigantes** (*Braquiossauro Adulto*): `2.42x`, com o pescoço longo destacando-se acima das copas das árvores via Y-sorting 2.5D.
- **Hitbox na Base/Pés:** colisão e início de batalha ao encostar ajustados aos pés de cada dinossauro, evitando travamentos em árvores.
- **Distribuição por Distância de `(0, 0)`:** **Filhotes** nas áreas próximas (`d < 28`), **Jovens/Médios** na distância média (`28 <= d < 62`) e **Adultos/Alfas/Gigantes** nas regiões distantes (`d >= 62`).
- **Batalha por Turnos:** sprites maiores com escala proporcional à espécie/estágio, respiração contínua, avanço ao atacar, partículas elementais e captura com Âmbar para completar 100% da DinoDex (31 estágios em 13 espécies).
