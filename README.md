# Bergbattle

A penguin defends their iceberg. Three.js + TypeScript + Vite, built as a static site.

## Dev

    mise install        # node, oxlint, oxfmt
    mise run install    # npm deps
    mise run dev        # dev server
    mise run check      # tsc + oxlint + oxfmt --check
    mise run build      # typecheck + build static site to dist/

## Controls

- **W/S** waddle, **A/D** turn, **mouse wheel** zoom
- **E** near the iceberg wheel to take the helm: **A/D** turn the wheel, **W/S** throttle, **Space** all stop, **E** to let go
- **1/2** pick Snowball Blaster / Ice Cannon, **click** the deck to build (the penguin must be within reach), **right-click** to sell, **Esc** cancel
- **N** call the next wave early

Raiders (walruses on rafts, seals in kayaks) latch onto the berg and chip away at it. Kills earn fish; spend fish on defenses.

## Issues

Tracked in `issues.db` (SQLite) via `bin/issue`:

    bin/issue list [open|closed|all]
    bin/issue add "title" ["body"] [phase]
    bin/issue show ID | note ID "text" | start ID | close ID | reopen ID
