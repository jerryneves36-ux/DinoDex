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
- **Banner superior unificado:** barra escura com moldura sutil dourada, marca **DinoDex • Mundo Infinito**, coordenadas com sinal (`X: +0, Y: +2`), **Bioma Atual**, ícone de **cristal de âmbar brilhante** (`0 ✦`), **Madeira (`🪵 0`)**, **Progresso da DinoDex (`DinoDex: X/46`)**, badges de **Dia/Noite** e **Clima**, créditos (`CR`) e botões compactos (**Furtivo**, **Fogueira**, **Equipe**, **DinoDex**, **Acampamento (0,0)**, **Save**, **Gamepad** e **Som**), além de barra discreta de dicas de controle e ação contextual no rodapé.
- **Minimapa e Mapa de Exploração (`M`):** minimapa discreto no canto superior direito do `<canvas>` (clicável ou expandido pela tecla `M` / botão `MAPA` no mobile), mostrando biomas explorados (`exploredChunks`), seta direcional verde para o **Acampamento Base `(0, 0)`** e marcadores de pontos de interesse (`poiMarkers`: ninhos, cristais de âmbar e variantes raras `✦`).
- **O Explorador (Sprite 16-bit, Corrida, Modo Furtivo, Picareta, Machado, Lanterna Noturna e Retratos):**
  - **Visual da Ficha Oficial:** boné vermelho com aba (`#C23A2B`), cabelo castanho, jaqueta verde-oliva aberta (`#2D5A27`) sobre camiseta bege, **mochila de expedição marrom (`#6B4423`) com rolo de dormir no topo, fivelas douradas (`#F59E0B`) e cantil lateral**, calça jeans azul-escura (`#3B4B5A`) e botas marrons, com **3 quadros de caminhada** em Frente, Costas e Lado (espelhado horizontalmente).
  - **Corrida (`Shift` / botão `CORRER`) e Modo Furtivo (`C`/`Ctrl` / botão `Furtivo`):** correr aumenta a velocidade em `1.5×` com nuvens pixeladas de poeira e respingos na água rasa; o **Modo Furtivo** agacha o Explorador (com camuflagem na grama alta/arbustos), reduz o raio de detecção dos dinossauros e permite **escanear (`E`)** espécies ariscas ou Alfas na DinoDex sem assustá-las.
  - **Ferramentas Contextuais (`E`) e Fogueira Portátil (`F`):**
    - **Picareta:** escava pontos brilhantes e garimpa rochas soltas com partículas de terra para desenterrar âmbar, fósseis e frutas silvestres.
    - **Machado:** corta árvores e troncos caídos em 2–3 machadadas (com barra de progresso discreta, balanço da copa e lascas/folhas), abrindo passagem livre com um **toco de madeira**, dropando **Madeira** (+ chance de frutas) e regenerando após alguns ciclos dia/noite longe do chunk (`choppedTrees`).
    - **Fogueira Portátil (`F`):** consome 2 Madeiras para acender uma fogueira animada com luz quente no mapa, permitindo recuperar energia, avançar o ciclo do dia (**Amanhecer / Anoitecer**), trocar companheiro / abrir DinoDex e aprimorar **Lanterna** e **Botas de Velocidade** (`upgrades`).
  - **Lanterna Automática e Retratos de Expressão (`56×56`):** lanterna de mão acende automaticamente à noite com cone quente (alcance ampliável via oficina da fogueira); retrato na HUD e diálogos alterna entre **Neutro/Determinado**, **Entusiasmado (`✦ NOVO!`)**, **Furtivo** e **Surpreso/Alerta (`ALERTA!`)**.
- **Iluminação Atmosférica & Direção de Arte 16-bit Artesanal:** autotiling de **8 direções** com **barrancos terrosos em relevo 2.5D** ao redor dos rios (zero quinas de 90°), pedras submersas com anéis de ondulação, vitórias-régias, taboas na beira, caminhos de terra batida com pedrinhas espalhadas, **pontes pênseis rústicas estreitas** de troncos paralelos com 4 estacas e corrimãos de corda tensionada, **pinheiros jurássicos** em camadas serrilhadas de 4 tons, **árvores frondosas** com copas recortadas e raízes aparentes, **troncos caídos ocos** com musgo e sombras projetadas suaves em todos os elementos.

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
  - **Pontes de Troncos em Estreitos (`2–5` tiles):** geradas estritamente quando duas margens de terra firme ficam frente a frente sobre um canal estreito de rio (sem pontes soltas ou longas em lagos abertos).
  - **Fronteira Suave Água Limpa ↔ Pântano e Margens Orgânicas 8-Direções:** curvas contínuas sem degraus de 90° com areia/solo úmido mais escuro, espuma translúcida sutil, tufos/pedrinhas nas transições grama-terra, dithering suave entre água azul e água pantanosa, **formações rochosas naturais de arenito e âmbar** no Cânion (substituindo o antigo pilar geométrico) e bloqueio estrito que impede dinossauros terrestres de nascerem ou entrarem na água.
  - **Lava Arredondada e Pontual nas Terras Vulcânicas:** poças e fendas pontuais de lava com cantos orgânicos arredondados, margem de rocha derretida/escurecida e brilho quente sutil, cercadas por amplo solo basáltico caminhável.
  - **Morros, Colinas e Pequenas Montanhas 16-bit:** elevações rochosas no Cânion, Terras Vulcânicas e Tundra com paredão frontal vertical/inclinado em relevo, camadas escalonadas, crista superior arredondada sem quinas de 90° e sombra projetada longa na base, além de **veios e formações rochosas naturais de âmbar**.
  - **Colisão Canônica por Sprite e Afastamento Confortável:** qualquer palmeira ou árvore com tronco vertical possui colisão sólida na base do tronco (com Y-sorting nas copas), enquanto arbustos pontiagudos rasteiros (`succulent`), flores, juncos e tufos são sempre atravessáveis com farfalhar; o dino companheiro mantém folga de 1–2 tiles atrás/ao lado do Explorador e os dinossauros selvagens aplicam colisão física e repulsão suave contra sobreposição.
- **Ecossistema Vivo, Clima Dinâmico, Áudio Ambiental e Vínculo com a Equipe:**
  - **Clima Dinâmico Natural:** eventos de **chuva leve** (mais frequentes perto de rios, pântanos e florestas, com gotas diagonais, respingos no solo e maior atividade de *Espinossauro* e *Baryonyx* nas margens) e **neblina matinal/noturna** nos pântanos e cânions.
  - **Áudio Ambiental Procedural (Web Audio API):** camada contínua e não repetitiva sem arquivos externos — brisa suave nas pradarias, água corrente perto de rios, som de chuva durante precipitações e grilos suaves à noite, respeitando o botão **Som: ON/OFF**.
  - **Dinossauro Companheiro Seguidor & Habilidades Passivas:** o primeiro dinossauro ativo da equipe caminha livremente atrás do jogador no overworld, cresce ao explorar, vencer encontros e comer frutas (**Filhote → Jovem → Adulto**) e desbloqueia habilidade passiva de campo (**Faro de Escavações** com pulso indicador ou **Aura Luminosa Noturna**).
  - **Cadeia Alimentar, Proteção de Filhotes e Rotinas Noturnas:** herbívoros pastam próximos a arbustos/árvores e dormem em grupo à noite (`zZ`); predadores caçam herbívoros quando com fome e descansam perto de rochas à noite; aproximar-se sem furtividade ou correr perto de um **Filhote** faz adultos da mesma espécie entrarem em alerta (`!`) e avançarem para protegê-lo; predadores noturnos (*Velociraptor*, *Dilofossauro*) exibem **olhos brilhantes no escuro**; dinossauros em movimento deixam **pegadas temporárias proporcionais** na areia/lama/terra; repulsão reforçada impede sobreposição entre criaturas grandes e **Carnotauro** possui escala realista de predador médio/corredor (~28% menor que T-Rex e Giga).
  - **Alimentação Natural para Crescimento:** pontos coletáveis de **Frutas/Samambaias** (`berry_bush`, pradarias/florestas) e **Peixes/Caça** (`fish_spot`, margens de rios) permitem alimentar a equipe e acelerar o crescimento biológico (**Filhote → Jovem → Adulto / Alfa**).
  - **Ciclo Dinâmico Dia / Entardecer / Noite (~6 minutos):** Dia quente e dourado com sombras definidas → Entardecer alaranjado com sombras alongadas → Noite azulada leve e legível com **vaga-lumes nas florestas**, **lava e cristais de âmbar brilhando no escuro**, **halo luminoso sutil em variantes `✦`** e maior presença de predadores noturnos (*Velociraptor*, *Dilofossauro*).
  - **Pegadas, Ninhos com Ovos, Escavações e Game Feel:** rastros de pegadas na areia/lama úmida, ninhos vigiados por adultos, pontos de escavação brilhantes (`dugSpots`), partículas de poeira nos pés em terra/areia e folhas farfalhando ao atravessar mato alto.
- **6 Ecossistemas Naturais com Transições Suaves (20 Espécies × 46 Estágios):**
  1. **Campos Abertos / Pradarias** (amplos ao redor do Acampamento e entre florestas, com clareiras largas, flores silvestres, caminhos de terra batida e árvores esparsas) — *Triceratops*, *Estegossauro*, *Parassaurolofo*, *Compsognato* e *Velociraptor*.
  2. **Rios, Lagos e Pântanos** — *Espinossauro*, *Baryonyx*, *Braquiossauro*, *Plesiossauro* e *Ictiossauro*.
  3. **Floresta Densa** — *Dilofossauro*, *Iguanodonte* e *Alossauro*.
  4. **Cânions de Âmbar** — *Anquilossauro*, *Paquicefalossauro*, *Pteranodon* e *Quetzalcoatlus*.
  5. **Tundra Nevada (Bioma Raro e Distante `>= 72m`):** solo nevado, pinheiros cobertos de neve, rochas geladas, lagos congelados translúcidos, flocos de neve suaves e fauna adaptada ao frio (*Estegossauro*, *Paquicefalossauro*, *Alossauro*, *Pteranodon*, *Quetzalcoatlus*, *Plesiossauro*, *Ictiossauro* e raros *Alfas* de alto risco).
  6. **Terras Vulcânicas (Bioma Raro e Distante `>= 72m`):** *T-Rex*, *Carnotauro* e *Giganotossauro* (expedição de alto risco/recompensa com maior concentração de cristais de âmbar e chance rara de **Alfas `✦`**).
- **Densidade Equilibrada, Respawn Fora da Tela e Raridade Real:**
  - Teto reduzido de dinossauros ativos simultaneamente (`MAX_ACTIVE_WILD_DINOS = 20` nos `3×3` chunks, distância mínima `6.2` tiles entre grupos), com cooldown de respawn (`22–36s`) gerando novas criaturas **exclusivamente fora da tela** nas bordas dos chunks externos.
  - **Filhotes** e **Jovens** são os encontros mais comuns e **Adultos** são ocasionais.
  - **Raridade genuína (máx. 1 espécime especial ativo no raio de chunks):** **1%–2%** (`1.6%`) para **Alfas (`✦`)** apenas em biomas extremos distantes (**Neve** e **Vulcão**, `0%` perto de `(0, 0)`), **0,5%–1%** (`0.75%`) para **Albinos** e **Melânicos** e `< 0,5%` (`0.3%`) para combinações lendárias; ao avistar um espécime raro próximo ao jogador, dispara faíscas discretas (`✦`) e um aviso sutil na HUD.

## 4. Dinossauros Vivos Animados (4 Quadros), Anatomia 16-bit Dedicada e 46 Estágios
- **Anatomia 16-bit Orgânica Individualizada (Zero Molde Genérico, 4 Quadros em Offscreen Canvas, Unificada em Overworld, Batalha e DinoDex):**
  - Olhos proporcionais e expressivos (compactos com brilho nos Filhotes; estreitos com sobrancelha definida e íris colorida nos Jovens, Adultos e Alfas — íris rubi em Albinos e brasa em Melânicos) e sombreamento limpo em 3 tons.
  - **Grandes Predadores e Terópodes:** **T-Rex** (postura horizontal equilibrada pela cauda, crânio quadrado massivo e dentes proporcionais), **Giganotossauro** (crânio angular e fileira contínua de espinhos dorsais), **Carnotauro** (focinho curto de touro com dois chifres exatamente acima dos olhos), **Alossauro** (esguio com cristas oculares triangulares), **Velociraptor / Compsognato** (postura baixa horizontal, cauda reta longa, garra em foice e plumas) e **Dilofossauro** (duas cristas curvas paralelas e gola colorida nos estágios maiores).
  - **Semiaquáticos:** **Espinossauro** (focinho crocodiliano longo e vela dorsal semicircular com raios ósseos crescendo por estágio) e **Baryonyx** (corpo baixo, crista baixa e garra pesada em gancho).
  - **Herbívoros, Blindados e Saurópodes:** **Triceratops** (gola ondulada e 3 chifres crescendo por estágio), **Estegossauro** (2 fileiras alternadas de placas e 4 espigões caudais), **Anquilossauro** (tanque blindado com espinhos laterais e clava caudal), **Parassaurolofo** (crista tubular curvada para trás), **Braquiossauro** (ombros altos e pescoço muito longo), **Paquicefalossauro** (domo craniano alto com coroa de nódulos) e **Iguanodonte** (bico herbívoro e esporão branco no polegar).
  - **Aquáticos (*Plesiossauro* e *Ictiossauro*):** corpo hidrodinâmico nadando sempre dentro de rios e lagos, 4 nadadeiras remando em sincronia e marolas animadas (nunca andando em terra como bípedes).
  - **Aéreos (*Pteranodon* e *Quetzalcoatlus*):** asas membranosas largas em 4 quadros de batimento, bico longo, crista craniana progressiva e sombra alada separada no chão.
- **Progressão Visual dos 46 Estágios, Aura Alfa (`✦`) e Escala Real (`Explorador = 1.0x / 48px`):**
  - **Filhotes (`0.56x–0.74x`):** proporções fofas, olhos curiosos, chifres/placas/vela pequenos, comportamento pacífico — alta frequência perto do Acampamento `(0, 0)` e ao redor de ninhos.
  - **Jovens (`0.98x–1.18x`) e Adultos (`1.24x–1.82x`):** anatomia intermediária e completa crescendo progressivamente, distribuídos em distâncias médias e bandos familiares.
  - **Alfas / Gigantes (`2.00x–2.42x`):** detalhes extras de veterano, cores intensas e leve aura dourada `✦` no overworld, na batalha e na DinoDex, predominando em regiões distantes e biomas extremos.
- **Variantes Cromáticas `✦` Unificadas:** paletas especiais **Albina** (pérola/marfim + olhos rubi) e **Melânica** (obsidiana/grafite + detalhes dourados/brasa) aplicadas diretamente sobre os novos sprites anatômicos de todos os 46 estágios, com brilho/halo `✦`.
- **DinoDex Ecológica:** exibe `"Habitat: ???"` até a espécie ser avistada ou capturada, revelando então seu ecossistema natural, porte e linha de crescimento biológico.
