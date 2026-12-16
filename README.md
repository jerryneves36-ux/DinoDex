# DinoDex • Mundo Infinito (Sandbox Biológico 16-bit)

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

Jogo **sandbox de exploração livre em mundo aberto infinito** em pixel art 16-bit, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Sem Níveis Numéricos ou XP (Crescimento Biológico Natural):** os dinossauros evoluem puramente por estágio de vida (**Filhote → Jovem → Adulto / Alfa**). O desafio depende naturalmente do porte da espécie e do bioma: filhotes pacíficos vivem perto do Acampamento Base, enquanto adultos robustos e predadores Alfas em territórios distantes exigem preparação.
- **Mundo Infinito por Chunks (`16×16` tiles) com `worldSeed` Determinística:** explore em todas as direções sem história linear ou bloqueios. Apenas os `3×3` chunks ao redor da câmera ficam ativos em memória (60 FPS em offscreen canvas) e a `seed` salva garante que o terreno permaneça idêntico ao retornar.
- **Acampamento Base Fixo `(0, 0)`:** clareira segura na origem com **Dra. Helena**, **Centro de Cura**, **Bancada de Reviver Fósseis** (3 Fragmentos de Âmbar `✦` = 1 filhote raro), **Loja de Expedição**, fogueira e **Cercado**, além do botão rápido **`⌂ Acampamento (0,0)`** (tecla `H`).
- **Natureza 16-bit Artesanal, Autotiling de 8 Direções e Pontes Pênseis:** rios sinuosos com **barrancos terrosos em relevo 2.5D** (zero quinas de 90°), pedras submersas com ondulações, vitórias-régias, taboas, caminhos de terra batida com pedrinhas e **pontes pênseis rústicas estreitas** de troncos paralelos com 4 estacas e corrimãos de corda; vegetação artesanal em 4 tons com **pinheiros jurássicos** em camadas serrilhadas, árvores frondosas com raízes aparentes, palmeiras, samambaias, rochas com musgo e **troncos caídos ocos**, todos com sombras suaves no solo.
- **Clima Dinâmico, Minimapa (`M`) e Áudio Ambiental Procedural:** eventos naturais de **chuva leve** (gotas diagonais, respingos e maior atividade de *Espinossauro* e *Baryonyx*) e **neblina matinal/noturna** nos pântanos/cânions; **minimapa expansível (`M`)** com biomas explorados, direção do Acampamento `(0,0)` e marcadores de ninhos, âmbar e raros `✦`; e **áudio ambiental Web Audio API** (brisa, água corrente, chuva e grilos noturnos) respeitando o botão de Mute.
- **O Explorador 16-bit (Corrida, Ações de Campo, Lanterna Noturna e Retratos):** sprite detalhado em 3 quadros (Frente, Costas e Lado) com boné vermelho, jaqueta verde-oliva e mochila de expedição com rolo de dormir e cantil; segure **`Shift`** (ou ative **`CORRER`** no celular) para correr `1.5×` com nuvens de poeira nos pés, respingos na água rasa e acompanhamento do dinossauro parceiro; animações de **escavação** com picareta, **descoberta (`✦`)** ao coletar âmbar, **lanterna automática com cone de luz quente à noite** e **retratos de expressão** (Neutro, Entusiasmado e Alerta) na HUD e nos diálogos.
- **Companheiro Seguidor, Alimentação Natural e Ecossistema Vivo:** o primeiro dinossauro ativo da equipe segue o jogador pelo mapa (com ondinhas na água, ritmo acelerado durante corrida e recolhimento automático em batalha); colete **Frutas/Samambaias** e **Peixes/Caça** no mapa para alimentar a equipe e acelerar o crescimento biológico (**Filhote → Jovem → Adulto / Alfa**); observe bandos de herbívoros, predadores territoriais (`!`) que também caçam presas menores, *Braquiossauros* bebendo água nos rios, pegadas, ninhos com ovos, escavações e partículas de poeira/folhas nos passos.
- **Ciclo Dinâmico de Dia, Entardecer e Noite (~6 min):** indicador discreto na barra superior (`☀ Dia` / `🌇 Entardecer` / `🌙 Noite`), sombras alongadas ao entardecer e noite azulada legível com vaga-lumes nas florestas, brilho na lava e nos cristais de âmbar, halo luminoso em variantes `✦` e maior presença de predadores noturnos (*Velociraptor*, *Dilofossauro*).
- **Dinossauros Vivos Animados (4 Quadros), Densidade Equilibrada e Raridade Real em 6 Ecossistemas:** todas as **20 espécies** e **46 estágios** possuem sprites anatômicos unificados entre overworld, batalha e DinoDex (sem molde genérico), teto reduzido de criaturas simultâneas com espaçamento amplo e respawn fora da tela, Filhotes e Jovens como encontros mais comuns, Adultos ocasionais, e raridade genuína (**1%–2%** para **Alfas `✦`** em biomas distantes/extremos, **0,5%–1%** para **Albinos/Melânicos** e `< 0,5%` para lendários, com faíscas discretas `✦` e aviso sutil na HUD ao avistar):
  - **Campos Abertos / Pradarias (amplos ao redor de `0,0` e entre florestas):** *Triceratops*, *Estegossauro*, *Parassaurolofo*, *Compsognato* e *Velociraptor*.
  - **Rios, Lagos e Pântanos:** *Espinossauro*, *Baryonyx*, *Braquiossauro*, *Plesiossauro* e *Ictiossauro* (aquáticos sempre nadando na água).
  - **Floresta Densa:** *Dilofossauro*, *Iguanodonte* e *Alossauro*.
  - **Cânions de Âmbar:** *Anquilossauro*, *Paquicefalossauro*, *Pteranodon* e *Quetzalcoatlus*.
  - **Tundra Nevada (raro e distante `>= 72m`):** pinheiros com neve, rochas geladas, lagos congelados e fauna adaptada ao frio.
  - **Terras Vulcânicas (raro e distante `>= 72m`):** *T-Rex*, *Carnotauro* e *Giganotossauro*.
- **DinoDex Ecológica:** exibe `Habitat: ???` até a espécie ser avistada, revelando o habitat natural, porte e crescimento biológico ao catalogar.
- **Save Automático & Backup:** persistência em `localStorage` (`dinodex_save_v1`, `version: 5`, retrocompatível com saves anteriores), com **Exportar/Importar `.json`** e **Novo Jogo**.

## Controles
- **Desktop:** `Setas`/`WASD` mover · `Shift` correr (`1.5×`) · `E`/`Espaço`/`Enter`/`Z` interagir/confirmar (`A`) · `M` abrir/fechar Mapa Expandido · `Esc`/`X` voltar (`B`) · `H` Acampamento `(0,0)` · `T` Equipe · `P` DinoDex.
- **Celular / Touch:** D-Pad direcional, atalhos `CORRER`, `EQUIPE`, `DEX` e `MAPA` e botões grandes `A` e `B` (`>= 48px`), exibidos automaticamente em telas touch ou alternáveis pelo botão **Gamepad**.

## Estrutura do Save (`dinodex_save_v1`)
Salvo automaticamente no `localStorage` sob a chave `dinodex_save_v1` (`version: 5`, migrando saves `v1–v4` automaticamente):
- `worldSeed` (inteiro determinístico do mundo infinito)
- `player` (`x`, `y`, `dir` em coordenadas livres)
- `credits`, `fragments`, `minedAmber`, `dugSpots`, `foragedSpots` (pontos coletados no mundo), `exploredChunks` e `poiMarkers` (minimapa/mapa expandido), `steps`
- `party` (até 6 dinos biológicos com `speciesId`, `growth`, `hp`, `maxHp`, `atk`, `def`, `spd`, `variant`, `moves` — sem `level`/`xp`) e `storage` (Cercado)
- `bag` (`amber`, `amberGold`, `potion`, `superPotion`, `berries`, `fish`)
- `dexSeen`, `dexCaught` (IDs `1–46`) e `dexVariants`

## Como Executar Localmente e Publicar no GitHub Pages
1. **Localmente:** execute `python -m http.server 8080` na raiz e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). Todos os caminhos de `manifest.webmanifest` e `sw.js` são relativos (`./`).
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v18`).
