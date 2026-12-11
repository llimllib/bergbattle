import { SnowFortBarracks } from "./barracks";
import type { Tower, TowerKind } from "./base";
import { AvalancheChute } from "./chute";
import { FishingHole } from "./fishery";
import { FrostSprayer } from "./frost";
import { HarpoonStation } from "./harpoon";
import { SpikedProw } from "./prow";
import { BallisticTurret } from "./turret";

export * from "./base";
export { HarpoonStation, HARPOON_RANGE } from "./harpoon";

export function createTower(kind: TowerKind): Tower {
  switch (kind) {
    case "blaster":
    case "cannon":
      return new BallisticTurret(kind);
    case "frost":
      return new FrostSprayer();
    case "chute":
      return new AvalancheChute();
    case "prow":
      return new SpikedProw();
    case "fishery":
      return new FishingHole();
    case "harpoon":
      return new HarpoonStation();
    case "barracks":
      return new SnowFortBarracks();
  }
}
