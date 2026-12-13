# AGENTS.md

Bergbattle: a goofy 3D tower-defense game. A penguin defends a drivable iceberg. Three.js +
TypeScript + Vite, deployed as a static site to GitHub Pages
(https://llimllib.github.io/bergbattle/) on every push to `main`.

## Tooling

Tools are managed with mise (`mise.toml`): node, oxlint, oxfmt.

    mise run dev        # vite dev server
    mise run check      # tsc (strict) + oxlint --deny-warnings + oxfmt --check
    mise run fmt        # format src/ and tests/
    mise run build      # typecheck + vite build to dist/
    mise run smoke      # Playwright smoke test (tests/smoke.mjs); BB_CHROMIUM overrides the browser

Run `mise run fmt` and `mise run check` before committing; CI runs check + smoke + build.
Playwright is pinned to 1.64.1 to match the locally installed Chromium.

## Issues

Track work in `issues.db` (SQLite, committed) via `bin/issue`, not plan files:

    bin/issue list [open|closed|all]
    bin/issue add "title" ["body"] [phase]
    bin/issue show ID | note ID "text" | start ID | close ID

## Code map

- `main.ts` wires everything and runs the frame loop. In dev, `window.bb` exposes game state
  and helpers (`addFish`, `spawn`, `unlockAll`, `spawnTreasure`, …) used by tests.
- World: `ocean.ts` + `waves.ts` (GLSL and JS wave height must stay in sync), `iceberg.ts`,
  `deck.ts`, `scenery.ts`, `camera.ts`.
- Player: `penguin.ts` (any creature, any look), `creatures.ts` (species, perks, achievements),
  `cosmetics.ts` (headbands, hats).
- Combat: `towers/` (`base.ts` holds `TOWER_INFO`, `MERGES`; `index.ts` is the factory),
  `projectiles.ts`, `enemies.ts` + `enemyModels.ts`, `spawner.ts`, `hazards.ts`, `effects.ts`.
- Meta: `shop.ts` (Puffin Peddler, every 3 waves), `treasure.ts`, `progress.ts`, `save.ts`
  (all localStorage persistence), `cheats.ts`.
- UI: `hud.ts`, `title.ts`, `menu.ts` (Wardrobe, Weapons, How to Play), `index.html` (styles).
- Audio: `audio.ts`. Soundtrack is `public/music/bergbattle-yeah.m4a`; SFX are synthesized.

## Conventions

- Berg-local space: deck at `DECK_Y`, +Z is the bow. Towers and the penguin live in `berg.root`.
- Models are built from Three.js primitives in code; no external model assets.
- Adding a tower: `TowerKind` + `TOWER_INFO` in `towers/base.ts`, a class or `turret.ts` stats,
  and a case in `towers/index.ts`. Merges are entries in `MERGES` and start secret.
- Keep the tone light and goofy. Don't recreate existing games' characters or assets.
- Visual changes: verify with a headless screenshot, not just the type checker.
