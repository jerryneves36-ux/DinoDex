# DinoDex — RPG Pré-Histórico 2D (16-bit)

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

RPG de navegador completo em pixel art 16-bit texturizado, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Câmera Suave & 7 Biomas Interconectados (`32×24` a `36×28` tiles `32×32`):** preenchimento de 100% da tela interna sem faixas escuras, percorrendo **Acampamento Base**, **Vale da Samambaia**, **Pântano Nebuloso**, **Cânion de Âmbar**, **Floresta Jurássica Densa**, **Desfiladeiro Vulcânico** e **Santuário da Cratera**, cada um com texturas 16-bit, partículas atmosféricas e arena de batalha própria.
- **Campanha Longa em 6 Capítulos + Pós-Jogo:** progressão guiada com bloqueios narrativos, evolução da equipe do **Rival Leo**, duelos contra o **Guardião Silva**, **Guardião Rocha**, **Tenentes Lira e Vex**, **Comandante Ignis** e o lendário **T-Rex Alfa Guardião**, além de **7 Diários de Expedição** espalhados pela Ilha Pangeia.
- **4 Missões Secundárias & Caderno de Jornada:** ajude NPCs opcionais (*Gigante Gentil*, *Amostras Brilhantes*, *Predador das Águas* e *Memórias de Pangeia*) e acompanhe capítulos, missões e diários lidos pelo menu **Jornada** (`J`).
- **13 Espécies × 31 Estágios de Crescimento Natural:** evolução biológica da própria espécie (**Filhote → Jovem → Adulto/Alfa**) com sprites `64×64` (batalha) e `48×48` (mapa, incluindo companheiro seguindo o jogador) sombreados em 4 tons.
- **Laboratório de Fósseis & Variantes Cromáticas (`✦` Albino / Melânico):** combine 3 Fragmentos de Âmbar no Laboratório da Dra. Helena para reviver espécies raras e encontre variantes cromáticas no mato alto (~1/32, ou chance dobrada no Santuário da Cratera).
- **Batalha por Turnos, Animações & Áudio 8-bit:** 4 tipos elementais com partículas próprias (chamas, folhas, bolhas e estilhaços), dinossauros que respiram, avançam e piscam ao receber dano, transição de entrada com persianas e efeitos sintetizados via Web Audio API (**Som: ON/OFF**).
- **Mapas com Profundidade 2.5D:** Y-sorting (personagens passam atrás das copas), sombras suaves, decoração do solo por bioma (flores, ossos fósseis, raízes, cogumelos...) e água com ondas animadas.
- **Save & Retrocompatibilidade:** save automático em `dinodex_save_v1` (com migração transparente de saves antigos, **Novo Jogo** e **Exportar/Importar `.json`**).

## Controles
- **Desktop:** `Setas`/`WASD` mover · `Enter`/`Z`/`Espaço` confirmar (`A`) · `Esc`/`X` voltar (`B`) · `J` Jornada · `E` Equipe · `P` DinoDex.
- **Celular / Touch:** D-Pad direcional e botões grandes `A` e `B` (`>= 48px`, `safe-area-inset-bottom`), exibidos automaticamente em telas touch ou alternáveis pelo botão **Gamepad**.

## Estrutura do Save (`dinodex_save_v1`)
Os dados são salvos automaticamente no `localStorage` sob a chave `dinodex_save_v1` (`version: 3`, retrocompatível com saves `v1`/`v2`):
- `mapId` (`camp`, `valley`, `swamp`, `canyon`, `forest`, `volcano`, `sanctuary`), `player` (`x`, `y`, `dir`), `credits`, `fragments`, `collectedFossils`
- `storyAct` (`1–6` capítulos + `7` Pós-Jogo), `storyCompleted`, `badgeIgnis`, `defeatedTrainers`, `steps`
- `journalsRead` (IDs `j1–j7`), `sideQuests` (`q_gentle_giant`, `q_amber_samples`, `q_swamp_alpha`, `q_lost_diaries`), `swampAlphaCalmed`, `podRescued`, `guardianCalmed`
- `party` (até 6 dinos, com `variant`: `null` | `'albino'` | `'melanico'`) e `storage`
- `bag` (`amber`, `amberGold`, `potion`, `superPotion`), `dexSeen`, `dexCaught` (IDs `1–31`) e `dexVariants`

## Como Executar Localmente e Publicar no GitHub Pages
1. **Localmente:** execute `python -m http.server 8080` na raiz e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). Todos os caminhos de `manifest.webmanifest` e `sw.js` são relativos (`./`).
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v6`).
