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

### HUD Polida em Banner Superior Único (Estilo Mockup 16-bit)
- **Banner superior unificado:** barra escura com moldura sutil dourada, marca **DinoDex • Mundo Infinito**, coordenadas com sinal (`X: +0, Y: +2`), **Bioma Atual**, ícone de **cristal de âmbar brilhante** (`0 ✦`), **Progresso da DinoDex (`DinoDex: X/46`)**, badges de **Dia/Noite** e **Clima**, créditos (`CR`) e botões compactos (**Equipe**, **DinoDex**, **Acampamento (0,0)**, **Save**, **Gamepad** e **Som**).
- **Minimapa e Mapa de Exploração (`M`):** minimapa discreto no canto superior direito do `<canvas>` (clicável ou expandido pela tecla `M` / botão `MAPA` no mobile), mostrando biomas explorados (`exploredChunks`), seta direcional verde para o **Acampamento Base `(0, 0)`** e marcadores de pontos de interesse (`poiMarkers`: ninhos, cristais de âmbar e variantes raras `✦`).
- **O Explorador (Sprite 16-bit, Corrida, Ações de Campo, Lanterna Noturna e Retratos):**
  - **Visual da Ficha Oficial:** boné vermelho com aba (`#C23A2B`), cabelo castanho, jaqueta verde-oliva aberta (`#2D5A27`) sobre camiseta bege, **mochila de expedição marrom (`#6B4423`) com rolo de dormir no topo, fivelas douradas (`#F59E0B`) e cantil lateral**, calça jeans azul-escura (`#3B4B5A`) e botas marrons, com **3 quadros de caminhada** em Frente, Costas e Lado (espelhado horizontalmente).
  - **Corrida (`Shift` / botão `CORRER`):** aumenta a velocidade em `1.5×`, acelera o ciclo de passos com inclinação frontal, faz o dinossauro companheiro acompanhar no mesmo ritmo, gera **nuvens pixeladas de poeira** atrás das botas em terra/grama/areia e **respingos maiores** ao correr na água rasa.
  - **Ações de Campo e Lanterna Automática:** animação rápida de **Escavação** com picareta e terra voando em pontos de escavação, animação de **Descoberta (`✦`)** erguendo o cristal de âmbar com brilho dourado e **Lanterna de Mão Noturna** acendendo automaticamente à noite com cone direcional suave de luz quente acima do filtro azul.
  - **Retratos de Expressão (`56×56`):** retrato pixel art do Explorador na HUD (canto superior esquerdo) e nas caixas de diálogo, alternando entre **Neutro/Determinado**, **Entusiasmado (`✦ NOVO!`)** ao catalogar na DinoDex/minerar/evoluir e **Surpreso/Alerta (`ALERTA!`)** quando um predador territorial inicia perseguição.
- **Iluminação Atmosférica & Direção de Arte 16-bit Calorosa:** paleta orgânica de verdes-oliva/floresta profundos banhados por luz solar dourada, raios de sol diagonais suaves entre as folhas, terreno contínuo zero-grade com samambaias rasteiras, trevos, flores silvestres, água transparente com vitórias-régias e espumas brancas, pontes estreitas de troncos roliços amarrados, árvores monumentais com cipós pendentes, sombra alada sob pterossauros e rótulo elegante (`✦ <Espécie> Albino/Melânico`) abaixo de variantes cromáticas no mapa.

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
- **Variedade de Árvores e Flora por Bioma (`42×36` a `96×128` px, variação sutil de escala e tom, colisão apenas na base do tronco + Y-Sorting 2.5D):**
  - **Pradarias e Bosques:** árvores frondosas largas (`76×108`), **carvalhos antigos com raízes aparentes (`88×116`)** e **arbustos floridos (`42×36`)**.
  - **Floresta Densa:** pinheiros/araucárias altas (`72×112`), árvores colossais (`96×128`), **samambaias arbóreas gigantes jurássicas (`68×92`)** e troncos caídos com musgo.
  - **Margens de Rios e Pântanos:** **palmeiras tropicais inclinadas (`68×96`)**, **salgueiros com folhagem pendente (`84×112`)** e touceiras de juncos.
  - **Cânions e Terras Vulcânicas:** **árvores secas retorcidas (`66×92`)**, **suculentas pré-históricas (`44×44`)** e palmeiras de oásis.
- **Rios, Lagos, Pântanos, Cânions e Terras Vulcânicas:**
  - **Água Rasa Atravessável:** margens claras com pedrinhas e frequentes vaus rasos em todo rio têm colisão liberada (`solid: false`), permitindo caminhar na água com **ondinhas brancas animadas nos pés** e velocidade levemente reduzida (`4.35` tiles/s). Apenas o miolo profundo escuro bloqueia a travessia terrestre.
  - **Pontes de Troncos Estreitas (`2–3` tiles):** faixas transversais estreitas orientadas perpendicularmente ao curso do rio (horizontal ou vertical), ligando uma margem à outra sem preencher trechos longos do rio.
  - **Lava Limpa e Pontual nas Terras Vulcânicas:** lagos de lava reduzidos a poças e fendas pontuais cercadas por amplo solo basáltico caminhável, com remoção total de grades/pontes listradas sobre lava.
  - **Pedra Natural Rachada nos Cânions e Escarpas:** textura orgânica celular de pedra irregular com fissuras, grãos minerais e transição suave com o solo ao redor (arenito nos Cânions de Âmbar e basalto nas Terras Vulcânicas), além de **veios de âmbar coletáveis**.
- **Ecossistema Vivo, Clima Dinâmico, Áudio Ambiental e Vínculo com a Equipe:**
  - **Clima Dinâmico Natural:** eventos de **chuva leve** (mais frequentes perto de rios, pântanos e florestas, com gotas diagonais, respingos no solo e maior atividade de *Espinossauro* e *Baryonyx* nas margens) e **neblina matinal/noturna** nos pântanos e cânions.
  - **Áudio Ambiental Procedural (Web Audio API):** camada contínua e não repetitiva sem arquivos externos — brisa suave nas pradarias, água corrente perto de rios, som de chuva durante precipitações e grilos suaves à noite, respeitando o botão **Som: ON/OFF**.
  - **Dinossauro Companheiro Seguidor:** o primeiro dinossauro ativo da equipe caminha livremente atrás do jogador no overworld com animação de 4 quadros, escala proporcional e ondinhas na água rasa, recolhendo-se automaticamente ao entrar em batalha e atualizando-se ao alternar o líder.
  - **Bandos de Herbívoros, Predadores Territoriais e Interação entre Espécies:** *Triceratops*, *Estegossauro*, *Parassaurolofo* e *Braquiossauro* surgem em bandos de 2–3 indivíduos; carnívoros patrulham territórios com alerta **`!`** e ocasionalmente perseguem herbívoros menores no mapa; *Braquiossauros* param perto dos rios para beber água.
  - **Alimentação Natural para Crescimento:** pontos coletáveis de **Frutas/Samambaias** (`berry_bush`, pradarias/florestas) e **Peixes/Caça** (`fish_spot`, margens de rios) permitem alimentar a equipe e acelerar o crescimento biológico (**Filhote → Jovem → Adulto / Alfa**).
  - **Ciclo Dinâmico Dia / Entardecer / Noite (~6 minutos):** Dia quente e dourado com sombras definidas → Entardecer alaranjado com sombras alongadas → Noite azulada leve e legível com **vaga-lumes nas florestas**, **lava e cristais de âmbar brilhando no escuro**, **halo luminoso sutil em variantes `✦`** e maior presença de predadores noturnos (*Velociraptor*, *Dilofossauro*).
  - **Pegadas, Ninhos com Ovos, Escavações e Game Feel:** rastros de pegadas na areia/lama úmida, ninhos vigiados por adultos, pontos de escavação brilhantes (`dugSpots`), partículas de poeira nos pés em terra/areia e folhas farfalhando ao atravessar mato alto.
- **5 Ecossistemas Naturais (20 Espécies × 46 Estágios):**
  1. **Pradarias e Bosques** — *Triceratops*, *Estegossauro*, *Parassaurolofo*, *Compsognato* e *Velociraptor*.
  2. **Rios, Lagos e Pântanos** — *Espinossauro*, *Baryonyx*, *Braquiossauro*, *Plesiossauro* e *Ictiossauro*.
  3. **Floresta Densa** — *Dilofossauro*, *Iguanodonte* e *Alossauro*.
  4. **Cânions de Âmbar** — *Anquilossauro*, *Paquicefalossauro*, *Pteranodon* e *Quetzalcoatlus*.
  5. **Terras Vulcânicas** — *T-Rex*, *Carnotauro* e *Giganotossauro* (chance elevada de **Alfas** e variantes **Melânicas `✦`**).

## 4. Dinossauros Vivos Animados (4 Quadros), Silhuetas Exclusivas e Escala Real
- **Rotinas Procedurais Individuais (Sem Molde Genérico, 4 Quadros em Offscreen Canvas):**
  - **T-Rex:** crânio massivo e largo, mandíbula pesada com dentes salientes, tronco robusto e listras escuras no dorso.
  - **Velociraptor e Compsognato:** postura baixa e horizontal, focinho fino, cauda longa e reta para trás, garra curva erguida nos pés e manchas pintadas.
  - **Carnotauro:** focinho curto e alto, **dois chifres de touro bem visíveis** acima dos olhos e braços diminutos.
  - **Espinossauro:** focinho alongado estilo crocodilo e **vela dorsal semicircular alta e larga** com raios ósseos e faixas coloridas.
  - **Dilofossauro:** corpo esguio e **duas cristas curvas paralelas** no topo da cabeça.
  - **Triceratops:** escudo ósseo grande na nuca com borda ondulada e **3 chifres frontais** bem destacados.
  - **Estegossauro:** dorso arqueado, **duas fileiras alternadas de placas dorsais** contrastantes e 4 espigões caudais.
  - **Anquilossauro:** silhueta baixa, larga e couraçada com espinhos laterais e **clava óssea redonda** na ponta da cauda.
  - **Parassaurolofo:** **crista tubular longa** curvada para trás da cabeça e cauda achatada lateralmente.
  - **Braquiossauro:** pescoço muito longo erguido verticalmente, ombros altos e cauda longa descendente.
  - **Pteranodon e Quetzalcoatlus:** asas membranosas largas com 4 quadros reais de batimento de asas, bico longo, crista craniana destacada e sombra projetada separada abaixo no chão.
  - **Aquáticos (*Plesiossauro* e *Ictiossauro*):** remada de nadadeiras e marolas animadas.
- **Escala Realista (Humano = `1.0x` / `48px`):** Filhotes (`0.70x–0.85x`), Jovens (`1.10x–1.35x`), Adultos/Alfas (`1.65x–2.00x`) e Gigantes (`2.20x–2.50x`).
- **Variantes Cromáticas `✦`:** Albinas e Melânicas exibem partículas de brilho `✦` no overworld e na batalha.
- **DinoDex Ecológica:** exibe `"Habitat: ???"` até a espécie ser avistada ou capturada, revelando então seu ecossistema natural, porte e linha de crescimento biológico.
