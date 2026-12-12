import { SnowFortBarracks } from "./barracks";
import type { Tower, TowerKind } from "./base";
import { AuroraLantern } from "./aurora";
import { IcicleBallista } from "./ballista";
import { AvalancheChute } from "./chute";
import { DecoyLauncher } from "./decoy";
import { Foghorn } from "./foghorn";
import { SnowGolem } from "./golem";
import { IceLens } from "./lens";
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
    case "gatling":
    case "freezer":
    case "mortar":
    case "catapult":
    case "blizzard":
    case "barrage":
      return new BallisticTurret(kind);
    case "ballista":
      return new IcicleBallista();
    case "aurora":
      return new AuroraLantern();
    case "lens":
      return new IceLens();
    case "foghorn":
      return new Foghorn();
    case "decoy":
      return new DecoyLauncher();
    case "golem":
      return new SnowGolem();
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
