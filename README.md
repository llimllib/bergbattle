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
- **M** mute (or the speaker button)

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

### Merging

Pick a defense and click it onto a matching one to merge them (a gold square means they'll merge).
You pay for the part you add; selling a merged tower refunds 2/3 of both parts.

| Merge | Result |
| --- | --- |
| Snowball Blaster + Frost Sprayer | **Blizzard Blaster**: rapid snowballs that slow whatever they hit |
| Snowball Blaster + Ice Cannon | **Snowball Barrage**: a giant snowball that bursts into a spray of smaller ones |

Five more merges are **secret recipes**: they show as "??? + ???" in the Weapons guide until you
make them (hovering a matching pair says "these might merge into something…"), or until the Puffin
Peddler sells you a rumor. Discoveries are remembered across games. (Spoilers: Glacier Cannon,
Fish Cannon, Whiteout, Lightning Spear, and the Spiky Spiky Spear Shooter.)

### The Puffin Peddler

After every third wave a puffin merchant boat docks alongside the berg for the break between
waves (at least 30 seconds), offering 3 of these weapons. He leaves when the next wave starts. Unlocking one is permanent; it then appears in the second palette row (**Shift+1…0**).
The peddler also sells a Snow Patch (+20 berg health).

| Weapon | Unlock | Build | Notes |
| --- | --- | --- | --- |
| Snowball Gatling | 15 | 14 | Very fast, small snowballs; hits flyers |
| Icicle Ballista | 18 | 16 | Spear pierces every raider in a line |
| Freeze Bomb Lobber | 18 | 14 | Freezes raiders; frozen raiders take +50% damage |
| Slush Mortar | 14 | 12 | Leaves slowing, chilling slush on the water |
| Aurora Lantern | 22 | 20 | Chain zap to up to 4 raiders; hits flyers |
| Ice Lens | 20 | 18 | Beam that heats up the longer it holds a target |
| Foghorn | 16 | 16 | Blasts nearby raiders away from the berg |
| Decoy Buoy Launcher | 14 | 12 | Rim only; fake penguins lure raiders away |
| Penguin Catapult | 25 | 22 | Belly-flopping penguin, big splash damage |
| Snow Golem | 20 | 18 | Rim only; punches raiders off the hull |

### Creatures and the Wardrobe

Pick who you play as (and what you wear) in the **Wardrobe** on the start screen. Creatures are
earned with achievements tracked across games; hats and headbands are found in treasure chests
that float up after some waves (sail the berg over them; the Walrus Warlord always drops one).

| Creature | Achievement | Perk |
| --- | --- | --- |
| Adélie Penguin | (start) | Well-rounded |
| Emperor Penguin | Repel wave 10 | +1.5 build reach, a bit slower |
| Rockhopper Penguin | Sail 1,000 meters | Faster walking and turning |
| Little Blue Penguin | Sink 50 otters | Fastest walker, shorter reach |
| Puffin | Buy 5 Peddler weapons | Peddler prices 15% cheaper |
| Seal Pup | Defeat 4 Walrus Warlords | Belly-slides a little faster |
| Arctic Fox | Sink 25 skua bombers | Very nimble |
| Polar Bear Cub | Sink 300 raiders | Bear hug damages raiders clinging nearby; slow |

### Raiders

Walrus rafts, seal kayaks, otter packs, narwhal lancers (charge for a ramming hit), armored
leopard-seal ice-breakers, skua bombers (fly over the deck dropping bombs), and the Walrus Warlord,
who leads every fifth wave.

Raiders (walruses on rafts, seals in kayaks) latch onto the berg and chip away at it. Kills earn fish; spend fish on defenses.

## Issues

Tracked in `issues.db` (SQLite) via `bin/issue`:

    bin/issue list [open|closed|all]
    bin/issue add "title" ["body"] [phase]
    bin/issue show ID | note ID "text" | start ID | close ID | reopen ID
