import { TOWER_INFO, type TowerKind } from "./towers";

const KEY = "bergbattle.found";

/** Shop weapons the player has ever bought, remembered across games in this browser. */
export function loadFound(): Set<TowerKind> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.filter((k): k is TowerKind => typeof k === "string" && k in TOWER_INFO));
  } catch {
    return new Set();
  }
}

export function markFound(kind: TowerKind): void {
  try {
    const found = loadFound();
    found.add(kind);
    if (savesFrozen) return;
    localStorage.setItem(KEY, JSON.stringify([...found]));
  } catch {
    // Private browsing or storage disabled: discoveries just won't persist.
  }
}

/** Lifetime stats, used for creature achievements. */
export interface Stats {
  sunk: number;
  sunkByKind: Record<string, number>;
  bestWave: number;
  sailed: number;
  peddlerBuys: number;
}

const STATS_KEY = "bergbattle.stats";
const COSMETICS_KEY = "bergbattle.cosmetics";
const LOOK_KEY = "bergbattle.look";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

/** Once progress is being reset, nothing may write it back (e.g. a save on page close). */
let savesFrozen = false;

/** Wipe all saved progress. The mute setting is a preference, so it stays. */
export function resetProgress(): void {
  savesFrozen = true;
  for (const k of [KEY, STATS_KEY, COSMETICS_KEY, LOOK_KEY, MERGES_KEY]) {
    try {
      localStorage.removeItem(k);
    } catch {
      // storage unavailable: nothing saved to reset
    }
  }
}

function write(key: string, value: unknown): void {
  if (savesFrozen) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: progress just won't persist.
  }
}

export function loadStats(): Stats {
  return read<Stats>(STATS_KEY, {
    sunk: 0,
    sunkByKind: {},
    bestWave: 0,
    sailed: 0,
    peddlerBuys: 0,
  });
}

export function saveStats(s: Stats): void {
  write(STATS_KEY, s);
}

/** Hats and headbands found as treasure (ids). */
export function loadCosmetics(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(COSMETICS_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function markCosmetic(id: string): void {
  const found = loadCosmetics();
  found.add(id);
  write(COSMETICS_KEY, [...found]);
}

/** What the player has chosen to wear. Ids are validated by the caller. */
export interface SavedLook {
  species: string;
  headband: string;
  hat: string;
}

export function loadLook(): SavedLook {
  return read<SavedLook>(LOOK_KEY, { species: "penguin", headband: "orange", hat: "none" });
}

export function saveLook(look: SavedLook): void {
  write(LOOK_KEY, look);
}

const MERGES_KEY = "bergbattle.merges";

/** Secret merge recipes the player has discovered (by result kind). */
export function loadKnownMerges(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(MERGES_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function markMergeKnown(result: string): void {
  const known = loadKnownMerges();
  known.add(result);
  write(MERGES_KEY, [...known]);
}
