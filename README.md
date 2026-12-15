# DinoDex — RPG Pré-Histórico 2D

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

RPG de navegador completo em pixel art estilo portátil clássico, feito 100% em **HTML5, CSS3 e JavaScript puros**, sem dependências externas em runtime e pronto para funcionar offline como **PWA** no GitHub Pages.

## Funcionalidades
- **Exploração Top-Down (`16×16` tiles):** 4 áreas interconectadas (**Acampamento Base**, **Vale da Samambaia**, **Planalto das Cristas** e **Desfiladeiro Vulcânico**) com colisão, NPCs, Centro de Cura, Posto de Suprimentos, Cercado de Armazenamento e o **Líder de Expedição Ignis**.
- **12 Espécies × 29 Estágios de Crescimento Natural:** evolução biológica da própria espécie (**Filhote → Jovem → Adulto/Alfa**) com sprites `24×24` frente e costas que crescem em porte e detalhes (chifres, placas, cristas, vela dorsal, armadura e cicatrizes).
- **Batalha por Turnos:** 4 tipos elementais (`Fogo > Planta > Água > Fogo`, `Rocha > Fogo`), barras de HP/XP animadas, captura com **Âmbar / Dino-Esfera**, aprendizado de golpes e animação de crescimento/evolução.
- **Áudio 8-bit Sintetizado:** efeitos sonoros gerados via Web Audio API com controle de **Som: ON/OFF** sempre visível.
- **Save Automático + Backup:** salvamento automático no `localStorage` (`dinodex_save_v1`), **Novo Jogo** e **Exportar/Importar Save (`.json`)**.
- **PWA Offline:** `manifest.webmanifest`, ícones em `icons/` e `sw.js` com caminhos relativos (`./`).

## Controles
- **Desktop:**
  - `Setas` ou `WASD`: mover / navegar menus
  - `Enter`, `Z` ou `Espaço`: confirmar / interagir (`A`)
  - `Esc` ou `X`: voltar / cancelar (`B`)
  - `E`: abrir Equipe · `P`: abrir DinoDex
- **Celular / Touch:**
  - D-Pad direcional à esquerda e botões grandes `A` e `B` à direita exibidos automaticamente em telas touch (ou ativáveis pelo botão **Gamepad** no topo).

## Estrutura do Save (`dinodex_save_v1`)
Os dados são armazenados em JSON no `localStorage` sob a chave `dinodex_save_v1`:
- `mapId`, `player` (`x`, `y`, `dir`), `credits`, `badgeIgnis`, `defeatedTrainers`, `steps`
- `party` (até 6 dinossauros ativos) e `storage` (Cercado do Acampamento)
- `bag` (`amber`, `amberGold`, `potion`, `superPotion`)
- `dexSeen` e `dexCaught` (IDs de `1` a `29`)

## Como Executar Localmente e Publicar no GitHub Pages
1. **Localmente:** sirva a pasta raiz por qualquer servidor HTTP estático (ex.: `npx serve .` ou `python -m http.server 8080`) e acesse `http://localhost:8080`.
2. **GitHub Pages:** publique a branch principal (raiz `/`) nas configurações do repositório. Todos os caminhos do `manifest.webmanifest` e `sw.js` são relativos (`./`).
   - Ao atualizar arquivos locais, incremente `CACHE_NAME` em `sw.js` (ex.: `dinodex-cache-v2` → `dinodex-cache-v3`).
