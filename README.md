# DinoDex • Mundo Infinito

**Jogar agora (GitHub Pages):** https://jerryneves36-ux.github.io/DinoDex/

Jogo **sandbox 16-bit de exploração livre em mundo aberto infinito**, feito em **HTML5, CSS3 e JavaScript puros (módulos ES nativos)**, sem dependências externas nem etapa de build, pronto para funcionar offline como **PWA**.

## Principais mecânicas
- **Crescimento biológico sem níveis ou XP:** 20 espécies e 46 estágios (`Filhote → Jovem → Adulto / Alfa`) distribuídos em 6 biomas (*Pradarias*, *Floresta Densa*, *Rios/Lagos/Pântanos*, *Cânions de Âmbar*, *Tundra Nevada* e *Terras Vulcânicas*), incluindo variantes **Albina** e **Melânica**.
- **Mundo infinito por chunks (`16×16`):** geração determinística via `worldSeed` com `3×3` chunks ativos ao redor da câmera e Acampamento Base fixo em `(0, 0)` (Cabana, Laboratório da Dra. Helena, Clínica, Loja, Área de Descanso e Cercado).
- **Ciclo dia/noite real (~6 min) e Lanterna automática:** à noite a escuridão atinge até **74%** de opacidade; a **Lanterna (`L`)** começa desligada de dia, **acende automaticamente ao anoitecer** e pode ser desligada manualmente sem reacender sozinha no mesmo ciclo noturno.
- **Clima, áudio e atividades de campo:** climas dinâmicos por bioma, áudio procedural (Web Audio API), Picareta/Machado (`E`), Fogueira Portátil com culinária (`F` / `Q`), POIs procedurais, ninhos com incubação na Cabana e 5 Missões de Campo (`J`).
- **Orientação inicial opcional (Dra. Helena):** convite não bloqueante ao iniciar uma nova expedição com 3 objetivos livres (*escanear um dinossauro*, *cortar uma árvore* e *acender a fogueira*); recompensa de `+50 CR` e `+2 Âmbar`, nunca reexibida após dispensar, concluir ou avançar no save.

## Controles
- **Desktop:** `WASD`/Setas mover · `Shift` correr (`1.5×`) · `C` Modo Furtivo · `E`/`Espaço`/`Enter`/`Z` interagir/Picareta/Machado/Escanear (`A`) · `L` Lanterna · `F` Fogueira Portátil · `Q` alimento assado · `J` Missões · `M` Mapa · `H` Acampamento `(0, 0)` · `T` Equipe · `P` DinoDex · `Esc`/`X` voltar (`B`) · `F11`/`Alt+Enter` Tela Cheia · `☰ Opções`. Atalhos do jogo são ignorados quando `Ctrl` ou `Meta` estiver pressionado.
- **Celular / Touch:** `D-Pad`, `A`, `B`, `CORRER`, `FURTIVO`, `MAPA` e botão compacto `☰ MENU` (agrupando `LUZ`, `FOGUEIRA`, `EQUIPE` e `DINODEX`).

## Arquitetura e Save
- **Módulos ES nativos:**
  - `script.js` — motor de exploração, mundo infinito, IA ecológica, batalha, HUD e controles.
  - `js/sprites.js` — sprites de dinossauros (4 quadros), explorador, retratos, tiles e props 16-bit em offscreen canvas.
  - `js/save.js` — persistência, validação, limpeza de chaves antigas e exportação/importação `.json`.
- **Persistência (`dinodex_save_v3`, `version: 6`, `worldVersion: 6`):**
  - Limpeza automática de chaves legadas (`dinodex_save_v1`, `dinodex_save_v2` e chaves `dinodex_*` antigas) ao iniciar.
  - Salvamento automático contínuo, além de `visibilitychange` (apenas quando `document.hidden === true`) e `pagehide`.
  - Confirmação obrigatória em **Nova Expedição** quando já existe save salvo.
  - Campos principais: `worldSeed`, `player`, `credits`, `fragments`, `fossils`, `wood`, `dayCycles`, `lanternOn`, `upgrades`, alterações de mundo (`choppedTrees`, `brokenProps`, `activeCampfire`, `minedAmber`, `dugSpots`, `foragedSpots`, `exploredChunks`, `poiMarkers`, `discoveredPois`, `lootedPois`, `scannedNests`, `incubatingEggs`, `worldEvents`), `party`, `storage`, `bag`, `dexSeen`, `dexCaught`, `dexVariants`, `missions`, `tutorial`, `weather`.

## Executar localmente e publicar
1. **Local:** sirva a raiz via HTTP (necessário para módulos ES), por exemplo:
   - `python -m http.server 8080` e abra `http://localhost:8080`.
2. **GitHub Pages:** publique a branch `main` (pasta `/`). `manifest.webmanifest`, `sw.js` e imports ES usam caminhos relativos (`./`).
   - Sempre que alterar arquivos publicados, incremente `CACHE_NAME` em `sw.js` (atualmente `dinodex-cache-v48`).
