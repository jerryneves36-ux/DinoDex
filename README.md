# DinoDex — RPG Pré-Histórico 2D

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

RPG de navegador completo em pixel art estilo portátil GBA, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Exploração Top-Down (tiles `32×32` em `640×480`):** 4 áreas interconectadas (**Acampamento Base**, **Vale da Samambaia**, **Planalto das Cristas** e **Desfiladeiro Vulcânico**) com terreno texturizado 16-bit, partículas (folhas, poeira e brasas), Centro de Cura, Posto de Suprimentos, Cercado de Armazenamento e **Laboratório da Dra. Helena**. O líder da equipe acompanha você no mapa.
- **História em 3 Atos + Objetivo Atual:** ajude a **Dra. Helena** na Ilha Pangeia, enfrente os batedores dos **Caçadores de Âmbar**, derrote o **Comandante Ignis** para acalmar o **T-Rex Alfa** da cratera e libere o Modo Livre.
- **13 Espécies × 31 Estágios de Crescimento Natural:** evolução biológica da própria espécie (**Filhote → Jovem → Adulto/Alfa**) com sprites `64×64` (batalha) e `48×48` (mapa) sombreados em 4 tons, gerados por código uma única vez na memória (sem imagens externas).
- **Fósseis e Fragmentos de Âmbar:** colete 3 Fragmentos de Âmbar pelos mapas ou batalhas e reviva espécies raras no Laboratório da Dra. Helena (**Quetzalcoatlus Ancestral**, **Espinossauro** e **T-Rex** Filhotes).
- **Variantes Cromáticas (`✦` Albino / Melânico):** chance rara (~1 em 32) de surgirem dinossauros selvagens com paleta alternativa, brilho na entrada e registro especial na equipe e na DinoDex.
- **Batalha por Turnos & Áudio 8-bit:** 4 tipos elementais (`Fogo > Planta > Água > Fogo`, `Rocha > Fogo`), captura com **Âmbar / Dino-Esfera**, efeitos sintetizados via Web Audio API (**Som: ON/OFF**) e save automático em `dinodex_save_v1` com **Novo Jogo** e **Exportar/Importar `.json`**.

## Controles
- **Desktop:** `Setas`/`WASD` mover · `Enter`/`Z`/`Espaço` confirmar (`A`) · `Esc`/`X` voltar (`B`) · `E` Equipe · `P` DinoDex.
- **Celular / Touch:** D-Pad direcional e botões grandes `A` e `B` (`>= 48px`, `safe-area-inset-bottom`), exibidos automaticamente em telas touch ou alternáveis pelo botão **Gamepad**.

## Estrutura do Save (`dinodex_save_v1`)
Os dados são salvos automaticamente no `localStorage` sob a chave `dinodex_save_v1`:
- `mapId`, `player` (`x`, `y`, `dir`), `credits`, `fragments`, `collectedFossils`
- `storyAct` (`1–4`), `storyCompleted`, `badgeIgnis`, `defeatedTrainers`, `steps`
- `party` (até 6 dinos, cada um com `variant`: `null` | `'albino'` | `'melanico'`) e `storage`
- `bag` (`amber`, `amberGold`, `potion`, `superPotion`)
- `dexSeen`, `dexCaught` (IDs `1–31`) e `dexVariants`

## Como Executar Localmente e Publicar no GitHub Pages
1. **Localmente:** execute `python -m http.server 8080` na raiz e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). Todos os caminhos de `manifest.webmanifest` e `sw.js` são relativos (`./`).
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v4`).
