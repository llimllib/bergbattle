import { FINDABLE, cosmeticName } from "./cosmetics";
import { CREATURES, SPECIES_ORDER, type Species, isUnlocked } from "./creatures";
import type { EnemyKind } from "./enemies";
import { type Stats, loadCosmetics, loadStats, saveStats } from "./save";

const SAVE_EVERY = 3; // seconds

/** Lifetime stats for achievements, saved as you play, with unlock announcements. */
export class Progress {
  readonly stats: Stats = loadStats();
  private readonly unlocked: Set<Species>;
  private dirty = false;
  private timer = 0;

  constructor(private readonly notify: (msg: string) => void) {
    this.unlocked = new Set(SPECIES_ORDER.filter((s) => isUnlocked(s, this.stats)));
  }

  sank(kind: EnemyKind): void {
    this.stats.sunk++;
    this.stats.sunkByKind[kind] = (this.stats.sunkByKind[kind] ?? 0) + 1;
    this.changed();
  }

  waveRepelled(wave: number): void {
    this.stats.bestWave = Math.max(this.stats.bestWave, wave);
    this.changed();
    this.flush();
  }

  sailed(distance: number): void {
    this.stats.sailed += distance;
    this.dirty = true;
  }

  bought(): void {
    this.stats.peddlerBuys++;
    this.changed();
  }

  tick(dt: number): void {
    this.timer += dt;
    if (this.timer < SAVE_EVERY) return;
    this.timer = 0;
    this.checkUnlocks();
    this.flush();
  }

  /** Save now, if anything changed since the last save. */
  flush(): void {
    if (!this.dirty) return;
    saveStats(this.stats);
    this.dirty = false;
  }

  private changed(): void {
    this.dirty = true;
    this.checkUnlocks();
  }

  private checkUnlocks(): void {
    for (const s of SPECIES_ORDER) {
      if (this.unlocked.has(s) || !isUnlocked(s, this.stats)) continue;
      this.unlocked.add(s);
      this.flush();
      this.notify(`🎉 New creature: ${CREATURES[s].name}! Pick it in the Wardrobe.`);
    }
  }
}

/** A random hat/headband the player hasn't found yet (and isn't already floating out there). */
export function pickFindable(floating: (id: string) => boolean): string | null {
  const found = loadCosmetics();
  const left = FINDABLE.filter((id) => !found.has(id) && !floating(id));
  return left.length ? left[Math.floor(Math.random() * left.length)]! : null;
}

export { cosmeticName };
