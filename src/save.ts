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
    localStorage.setItem(KEY, JSON.stringify([...found]));
  } catch {
    // Private browsing or storage disabled: discoveries just won't persist.
  }
}
