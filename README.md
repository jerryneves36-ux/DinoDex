# DinoDex — Exploração Pré-Histórica Infinita (16-bit)

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

Jogo **sandbox de exploração livre em mundo aberto infinito** em pixel art 16-bit, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Mundo Infinito por Chunks (`16×16` tiles) com `worldSeed` Determinística:** explore em todas as direções sem barreiras narrativas. Apenas os `3×3` chunks ao redor da câmera ficam ativos em memória, mantendo 60 FPS constantes, e a `seed` salva garante que o terreno seja sempre o mesmo ao retornar pelo mesmo caminho.
- **Acampamento Base Seguro (`0, 0`):** ponto central com **Centro de Cura**, **Bancada de Reviver Fósseis** (3 Fragmentos de Âmbar = 1 filhote raro), **Loja de Suprimentos**, fogueira e acesso ao **Cercado**, além do botão rápido **`⌂ Acampamento`** (tecla `H`) sempre visível na HUD.
- **Arte HD-2D / 16-bit Rico, Rios Naturais e Vegetação Orgânica:** iluminação solar quente nos pontos altos, sombras profundas na base, tufos de capim em forma de leque sem blocos quadrados, bordas orgânicas entre terrenos, árvores altas com casca texturizada e múltiplos aglomerados de folhas, rochas facetadas com musgo, rios com terra úmida, faixa turquesa rasa, azul profundo e cristais de âmbar mineráveis.
- **20 Espécies × 46 Estágios Organizados por Ecossistema:** fauna exclusiva por bioma — **Pradarias e Bosques** (*Estegossauro*, *Triceratops*, *Parassaurolofo*, *Compsognato*, *Velociraptor*), **Rios, Lagos e Pântanos** (*Espinossauro*, *Baryonyx*, *Braquiossauro*, *Plesiossauro*, *Ictiossauro*), **Floresta Densa** (*Dilofossauro*, *Iguanodonte*, *Alossauro*), **Cânions de Âmbar** (*Anquilossauro*, *Paquicefalossauro*, *Pteranodon*, *Quetzalcoatlus*) e **Terras Vulcânicas** (*T-Rex*, *Carnotauro*, *Giganotossauro*, com maior chance de **Alfas** e **Melânicos `✦`**). Na **DinoDex**, o habitat permanece `"Desconhecido"` até a espécie ser avistada ou capturada.
- **Save Automático & Backup:** persistência em `localStorage` (`dinodex_save_v1`, `version: 4`, retrocompatível com saves antigos), com **Exportar/Importar `.json`** e **Novo Jogo**.

## Controles
- **Desktop:** `Setas`/`WASD` mover · `Enter`/`Z`/`Espaço` interagir/confirmar (`A`) · `Esc`/`X` voltar (`B`) · `H` Voltar ao Acampamento · `E` Equipe · `P` DinoDex.
- **Celular / Touch:** D-Pad direcional e botões grandes `A` e `B` (`>= 48px`), exibidos automaticamente em telas touch ou alternáveis pelo botão **Gamepad**.

## Estrutura do Save (`dinodex_save_v1`)
Os dados são salvos automaticamente no `localStorage` sob a chave `dinodex_save_v1` (`version: 4`, retrocompatível com versões anteriores):
- `worldSeed` (inteiro determinístico do mapa infinito)
- `player` (`x`, `y`, `dir` em coordenadas livres)
- `credits`, `fragments`, `minedAmber` (chaves `"x,y"` dos cristais minerados), `steps`
- `party` (até 6 dinos, com `variant`: `null` | `'albino'` | `'melanico'`) e `storage` (Cercado)
- `bag` (`amber`, `amberGold`, `potion`, `superPotion`)
- `dexSeen`, `dexCaught` (IDs `1–31`) e `dexVariants`

## Como Executar Localmente e Publicar no GitHub Pages
1. **Localmente:** execute `python -m http.server 8080` na raiz e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). Todos os caminhos de `manifest.webmanifest` e `sw.js` são relativos (`./`).
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v8`).
