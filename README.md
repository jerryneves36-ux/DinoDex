# DinoDex • Mundo Infinito (Sandbox Biológico 16-bit)

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

Jogo **sandbox de exploração livre em mundo aberto infinito** em pixel art 16-bit, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Sem Níveis Numéricos ou XP (Crescimento Biológico Natural):** os dinossauros evoluem puramente por estágio de vida (**Filhote → Jovem → Adulto / Alfa**). O desafio depende naturalmente do porte da espécie e do bioma: filhotes pacíficos vivem perto do Acampamento Base, enquanto adultos robustos e predadores Alfas em territórios distantes exigem preparação.
- **Mundo Infinito por Chunks (`16×16` tiles) com `worldSeed` Determinística:** explore em todas as direções sem história linear ou bloqueios. Apenas os `3×3` chunks ao redor da câmera ficam ativos em memória (60 FPS em offscreen canvas) e a `seed` salva garante que o terreno permaneça idêntico ao retornar.
- **Acampamento Base Fixo `(0, 0)` com Cabana de Expedição:** clareira segura na origem com **Cabana Rústica de Expedição 16-bit** (descanso gratuito até Amanhecer/Anoitecer, troca de companheiro catalogado na DinoDex e Oficina de Upgrades de Lanterna, Ferramentas e Velocidade com Madeira, Âmbar e Fósseis), **Barraca Auxiliar**, mesa com mapa/lupa, caixotes, estante de amostras, troncos na fogueira, **Dra. Helena**, **Centro de Cura**, **Loja** e **Cercado**, marcados com ícone de cabana no minimapa (`M`) e atalho `H`.
- **Natureza 16-bit Artesanal, Autotiling de 8 Direções e Pontes Pênseis:** rios sinuosos com **barrancos terrosos em relevo 2.5D** (zero quinas de 90°), pedras submersas com ondulações, vitórias-régias, taboas, caminhos de terra batida com pedrinhas e **pontes pênseis rústicas estreitas** de troncos paralelos com 4 estacas e corrimãos de corda; vegetação artesanal em 4 tons com **pinheiros jurássicos** em camadas serrilhadas, árvores frondosas com raízes aparentes, palmeiras, samambaias, rochas com musgo e **troncos caídos ocos**, todos com sombras suaves no solo.
- **Clima Dinâmico, Minimapa (`M`) e Áudio Ambiental Procedural:** eventos naturais de **chuva leve** (gotas diagonais, respingos e maior atividade de *Espinossauro* e *Baryonyx*) e **neblina matinal/noturna** nos pântanos/cânions; **minimapa expansível (`M`)** com biomas explorados, direção do Acampamento `(0,0)` e marcadores de ninhos, âmbar e raros `✦`; e **áudio ambiental Web Audio API** (brisa, água corrente, chuva e grilos noturnos) respeitando o botão de Mute.
- **O Explorador 16-bit (Corrida, Modo Furtivo, Picareta, Machado, Fogueira Portátil e Lanterna):** sprite detalhado em 3 quadros com boné vermelho, jaqueta verde-oliva e mochila de expedição; **`Shift`** corre `1.5×` com poeira nos pés; **`C`/`Ctrl`** ativa o **Modo Furtivo** (agachado na grama/arbustos, reduz detecção e permite **escanear (`E`)** dinos ariscos/Alfas sem assustar); **`E`** usa a **Picareta** em escavações/rochas (desenterrando âmbar, fósseis e frutas) ou o **Machado** em árvores e troncos caídos (2–3 golpes, barra de progresso, toco caminhável, drop de **Madeira** e regeneração após ciclos); **`F`** acende a **Fogueira Portátil** (descanso, avançar **Amanhecer/Anoitecer**, trocar companheiro e aprimorar **Lanterna** e **Botas de Velocidade**).
- **Companheiro Evoluível, Ecossistema Vivo e Atmosfera Noturna:** o dinossauro companheiro cresce ao explorar, vencer encontros e comer frutas (**Filhote → Jovem → Adulto**), desbloqueando habilidades passivas (**Faro de Escavações** ou **Aura Luminosa Noturna**); herbívoros pastam em arbustos e dormem em grupo à noite (`zZ`); predadores caçam quando com fome e descansam perto de rochas; adultos protegem **Filhotes** ameaçados (`!`); predadores noturnos (*Velociraptor*, *Dilofossauro*) exibem **olhos brilhantes no escuro** junto aos vaga-lumes; dinossauros deixam **pegadas temporárias proporcionais** no solo e o **Carnotauro** tem escala realista de predador médio/corredor (~28% menor que T-Rex e Giga) com repulsão reforçada contra sobreposição.
- **Ciclo Dinâmico de Dia, Entardecer e Noite (~6 min):** indicador discreto na barra superior (`☀ Dia` / `🌇 Entardecer` / `🌙 Noite`), sombras alongadas ao entardecer e noite azulada legível com vaga-lumes nas florestas, brilho na lava e nos cristais de âmbar, halo luminoso em variantes `✦` e maior presença de predadores noturnos (*Velociraptor*, *Dilofossauro*).
- **Dinossauros Vivos Animados (4 Quadros), Densidade Equilibrada e Raridade Real em 6 Ecossistemas:** todas as **20 espécies** e **46 estágios** possuem sprites anatômicos unificados entre overworld, batalha e DinoDex (sem molde genérico), teto reduzido de criaturas simultâneas com espaçamento amplo e respawn fora da tela, proporção natural de estágios (~**45% Jovens**, **35% Adultos** e **20% Filhotes** em todos os biomas), e raridade genuína (**1%–2%** para **Alfas `✦`** em biomas distantes/extremos, **0,5%–1%** para **Albinos/Melânicos** e `< 0,5%` para lendários, com faíscas discretas `✦` e aviso sutil na HUD ao avistar):
  - **Campos Abertos / Pradarias (amplos ao redor de `0,0` e entre florestas):** *Triceratops*, *Estegossauro*, *Parassaurolofo*, *Compsognato* e *Velociraptor*.
  - **Rios, Lagos e Pântanos:** *Espinossauro*, *Baryonyx*, *Braquiossauro*, *Plesiossauro* e *Ictiossauro* (aquáticos sempre nadando na água).
  - **Floresta Densa:** *Dilofossauro*, *Iguanodonte* e *Alossauro*.
  - **Cânions de Âmbar:** *Anquilossauro*, *Paquicefalossauro*, *Pteranodon* e *Quetzalcoatlus*.
  - **Tundra Nevada (raro e distante `>= 72m`):** pinheiros com neve, rochas geladas, lagos congelados e fauna adaptada ao frio.
  - **Terras Vulcânicas (raro e distante `>= 72m`):** *T-Rex*, *Carnotauro* e *Giganotossauro*.
- **DinoDex Ecológica:** exibe `Habitat: ???` até a espécie ser avistada, revelando o habitat natural, porte e crescimento biológico ao catalogar.
- **Save Automático & Backup:** persistência em `localStorage` (`dinodex_save_v2`, removendo automaticamente o legado `dinodex_save_v1` para regenerar o mundo limpo), com **Exportar/Importar `.json`** e **Novo Jogo**.

## Controles
- **Desktop:** `Setas`/`WASD` mover · `Shift` correr (`1.5×`) · `C`/`Ctrl` Modo Furtivo · `E`/`Espaço`/`Enter`/`Z` Cabana/Picareta/Machado/Escanear/Interagir (`A`) · `F` Fogueira Portátil · `M` Mapa Expandido · `Esc`/`X` voltar (`B`) · `H` Acampamento `(0,0)` · `T` Equipe · `P` DinoDex · `F11` / `Alt + Enter` Tela Cheia (também pelo botão na barra superior).
- **Celular / Touch:** D-Pad direcional, atalhos `CORRER`, `FURTIVO`, `FOGUEIRA`, `EQUIPE`, `DEX` e `MAPA` e botões grandes `A` e `B` (`>= 48px`), exibidos automaticamente em telas touch ou alternáveis pelo botão **Gamepad**.

## Estrutura do Save (`dinodex_save_v2`)
Salvo automaticamente no `localStorage` sob a chave `dinodex_save_v2` (`version: 5`):
- `worldSeed` (inteiro determinístico do mundo infinito)
- `player` (`x`, `y`, `dir` em coordenadas livres)
- `credits`, `fragments`, `fossils`, `wood`, `dayCycles`, `upgrades` (`lantern`, `boots`, `tools`), `choppedTrees` (regeneração natural após ciclos), `activeCampfire`, `minedAmber`, `dugSpots`, `foragedSpots`, `exploredChunks`, `poiMarkers` e `steps`
- `party` (até 6 dinos biológicos com `speciesId`, `growth`, `hp`, `maxHp`, `atk`, `def`, `spd`, `variant`, `moves` — sem `level`/`xp`) e `storage` (Cercado)
- `bag` (`amber`, `amberGold`, `potion`, `superPotion`, `berries`, `fish`)
- `dexSeen`, `dexCaught` (IDs `1–46`) e `dexVariants`

## Como Executar Localmente e Publicar no GitHub Pages
1. **Localmente:** execute `python -m http.server 8080` na raiz e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). Todos os caminhos de `manifest.webmanifest` e `sw.js` são relativos (`./`).
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v24`).
