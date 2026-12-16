# DinoDex • Mundo Infinito (Sandbox Biológico 16-bit)

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

Jogo **sandbox de exploração livre em mundo aberto infinito** em pixel art 16-bit, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Sem Níveis Numéricos ou XP (Crescimento Biológico Natural):** os dinossauros evoluem puramente por estágio de vida (**Filhote → Jovem → Adulto / Alfa**). O desafio depende naturalmente do porte da espécie e do bioma: filhotes pacíficos vivem perto do Acampamento Base, enquanto adultos robustos e predadores Alfas em territórios distantes exigem preparação.
- **Mundo Infinito por Chunks (`16×16` tiles) com `worldSeed` Determinística:** explore em todas as direções sem história linear ou bloqueios. Apenas os `3×3` chunks ao redor da câmera ficam ativos em memória (60 FPS em offscreen canvas) e a `seed` salva garante que o terreno permaneça idêntico ao retornar.
- **Acampamento Base Fixo `(0, 0)`:** clareira segura na origem com **Dra. Helena**, **Centro de Cura**, **Bancada de Reviver Fósseis** (3 Fragmentos de Âmbar `✦` = 1 filhote raro), **Loja de Expedição**, fogueira e **Cercado**, além do botão rápido **`⌂ Acampamento (0,0)`** (tecla `H`).
- **Natureza 16-bit Variada por Bioma, Água Rasa Atravessável e Lava Pontual:** catálogo expandido de árvores e flora em offscreen canvas (carvalhos antigos, arbustos floridos, araucárias, samambaias arbóreas gigantes, palmeiras inclinadas, salgueiros pendentes, árvores secas retorcidas e suculentas) com Y-sorting, rios sinuosos com **água rasa atravessável** e **pontes estreitas (2–3 tiles)**, escarpas de **pedra natural rachada** e poças pontuais de lava limpa nas Terras Vulcânicas.
- **Ecossistema Vivo (Bandos, Predadores Territoriais, Pegadas, Ninhos e Escavações):** herbívoros (*Triceratops*, *Estegossauro*, *Parassaurolofo*, *Braquiossauro*) pastam em bandos de 2–3 indivíduos e recuam se o jogador correr em sua direção; carnívoros patrulham seu território, entram em alerta (`!`) e perseguem o jogador; margens de rios trazem **pegadas**, clareiras escondem **ninhos com ovos** vigiados por adultos e o solo possui **pontos de escavação brilhantes** para desenterrar âmbar e suprimentos.
- **Ciclo Dinâmico de Dia, Entardecer e Noite (~6 min):** indicador discreto na barra superior (`☀ Dia` / `🌇 Entardecer` / `🌙 Noite`), sombras alongadas ao entardecer e noite azulada legível com vaga-lumes nas florestas, brilho na lava e nos cristais de âmbar, halo luminoso em variantes `✦` e maior presença de predadores noturnos (*Velociraptor*, *Dilofossauro*).
- **Dinossauros Vivos Animados (4 Quadros) com Silhuetas Exclusivas em 5 Ecossistemas:** 20 espécies e 46 estágios com desenho procedural individualizado por espécie (sem molde genérico), escala realista (`0.7x–2.5x`), ciclos de passos/voo/nado animados, flip horizontal e variantes **Albinas** e **Melânicas `✦`** com brilho no mapa:
  - **Pradarias e Bosques:** *Triceratops*, *Estegossauro*, *Parassaurolofo*, *Compsognato* e *Velociraptor*.
  - **Rios, Lagos e Pântanos:** *Espinossauro*, *Baryonyx*, *Braquiossauro*, *Plesiossauro* e *Ictiossauro*.
  - **Floresta Densa:** *Dilofossauro*, *Iguanodonte* e *Alossauro*.
  - **Cânions de Âmbar:** *Anquilossauro*, *Paquicefalossauro*, *Pteranodon* e *Quetzalcoatlus*.
  - **Terras Vulcânicas:** *T-Rex*, *Carnotauro* e *Giganotossauro*.
- **DinoDex Ecológica:** exibe `Habitat: ???` até a espécie ser avistada, revelando o habitat natural, porte e crescimento biológico ao catalogar.
- **Save Automático & Backup:** persistência em `localStorage` (`dinodex_save_v1`, `version: 5`, retrocompatível com saves anteriores), com **Exportar/Importar `.json`** e **Novo Jogo**.

## Controles
- **Desktop:** `Setas`/`WASD` mover · `Enter`/`Z`/`Espaço` interagir/confirmar (`A`) · `Esc`/`X` voltar (`B`) · `H` Acampamento `(0,0)` · `E` Equipe · `P` DinoDex.
- **Celular / Touch:** D-Pad direcional e botões grandes `A` e `B` (`>= 48px`), exibidos automaticamente em telas touch ou alternáveis pelo botão **Gamepad**.

## Estrutura do Save (`dinodex_save_v1`)
Salvo automaticamente no `localStorage` sob a chave `dinodex_save_v1` (`version: 5`, migrando saves `v1–v4` automaticamente):
- `worldSeed` (inteiro determinístico do mundo infinito)
- `player` (`x`, `y`, `dir` em coordenadas livres)
- `credits`, `fragments`, `minedAmber` (chaves `"x,y"` dos veios de âmbar coletados), `dugSpots` (chaves `"x,y"` dos pontos de escavação já coletados), `steps`
- `party` (até 6 dinos biológicos com `speciesId`, `growth`, `hp`, `maxHp`, `atk`, `def`, `spd`, `variant`, `moves` — sem `level`/`xp`) e `storage` (Cercado)
- `bag` (`amber`, `amberGold`, `potion`, `superPotion`)
- `dexSeen`, `dexCaught` (IDs `1–46`) e `dexVariants`

## Como Executar Localmente e Publicar no GitHub Pages
1. **Localmente:** execute `python -m http.server 8080` na raiz e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). Todos os caminhos de `manifest.webmanifest` e `sw.js` são relativos (`./`).
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v11`).
