# Bergbattle

A penguin defends their iceberg. Three.js + TypeScript + Vite, built as a static site.

## Dev

    mise install        # node, oxlint, oxfmt
    mise run install    # npm deps
    mise run dev        # dev server
    mise run check      # tsc + oxlint + oxfmt --check
    mise run build      # typecheck + build static site to dist/
    mise run smoke      # headless browser smoke test (Playwright)

## Controls

- **W/S** waddle, **A/D** turn, **mouse wheel** zoom
- **E** near the iceberg wheel to take the helm: **A/D** turn the wheel, **W/S** throttle, **Space** all stop, **E** to let go
- **1–8** pick a defense, **click** the deck to build (the penguin must be within reach), **right-click** to sell for 2/3 of cost, **Esc** cancel
- **E** next to a Harpoon Station to man it: aim with the mouse, **click** to fire, **E** to let go
- **N** call the next wave early

### Defenses

| Key | Defense | Cost | Notes |
| --- | --- | --- | --- |
| 1 | Snowball Blaster | 5 | Rapid snowballs, short range |
| 2 | Ice Cannon | 12 | Slow, long-range splash |
| 3 | Frost Sprayer | 8 | Mist cone slows raiders (and their gnawing) |
| 4 | Avalanche Chute | 10 | Rim only; knocks latched raiders off the hull |
| 5 | Spiked Prow | 10 | Front rim only; ram raiders at speed |
| 6 | Fishing Hole | 8 | Income; faster while sailing |
| 7 | Harpoon Station | 15 | Penguin-operated, big damage |
| 8 | Snow Fort Barracks | 45 | Trains 3 penguin troops who defend the edges |

Raiders (walruses on rafts, seals in kayaks) latch onto the berg and chip away at it. Kills earn fish; spend fish on defenses.

## Issues

Tracked in `issues.db` (SQLite) via `bin/issue`:

    bin/issue list [open|closed|all]
    bin/issue add "title" ["body"] [phase]
    bin/issue show ID | note ID "text" | start ID | close ID | reopen ID
