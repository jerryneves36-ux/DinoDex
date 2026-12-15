# DinoDex — Exploração Pré-Histórica Infinita (16-bit)

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

Jogo **sandbox de exploração livre em mundo aberto infinito** em pixel art 16-bit, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Mundo Infinito por Chunks (`16×16` tiles) com `worldSeed` Determinística:** explore em todas as direções sem barreiras narrativas. Apenas os `3×3` chunks ao redor da câmera ficam ativos em memória, mantendo 60 FPS constantes, e a `seed` salva garante que o terreno seja sempre o mesmo ao retornar pelo mesmo caminho.
- **Acampamento Base Seguro (`0, 0`):** ponto central com **Centro de Cura**, **Bancada de Reviver Fósseis** (3 Fragmentos de Âmbar = 1 filhote raro), **Loja de Suprimentos**, fogueira e acesso ao **Cercado**, além do botão rápido **`⌂ Acampamento`** (tecla `H`) sempre visível na HUD.
- **Biomas Orgânicos, Rios e Natureza Variada (16-bit):** transições suaves por ruído procedural entre **Pradaria Verdejante**, **Bosque Jurássico**, **Pântano Nebuloso**, **Cânion de Âmbar** e **Terras Vulcânicas**, com rios contínuos, margens de areia/cascalho, pedras na água, vaus rasos atravessáveis, pontes naturais, árvores frondosas, pinheiros, palmeiras, samambaias gigantes, troncos caídos, juncos e **cristais de âmbar mineráveis no chão**.
- **Dinossauros Vivos no Mapa & Escala Proporcional Realista:** os dinossauros andam, pastam e patrulham o cenário em tempo real (com brilho `✦` para variantes **Albinas** e **Melânicas**). Os sprites são maiores e proporcionais ao personagem humano (`1.0x`): Filhotes/pequenos (`0.70x–0.85x`), Jovens/médios (`1.12x–1.40x`), Adultos/Alfas robustos (`1.70x–2.00x`) e Gigantes como o *Braquiossauro* (`2.42x`). A distribuição escala com a distância de `(0, 0)`: Filhotes perto, Jovens na distância média e Alfas poderosos longe.
- **13 Espécies × 31 Estágios de Crescimento Natural:** evolução biológica da própria espécie (**Filhote → Jovem → Adulto/Alfa**), batalhas por turnos ao encostar nos dinossauros, partículas elementais, áudio 8-bit sintetizado via Web Audio API e meta de completar 100% da **DinoDex**.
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
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v7`).
