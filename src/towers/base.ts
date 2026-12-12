import * as THREE from "three";
import type { Particles } from "../effects";
import type { Enemy } from "../enemies";
import type { Iceberg } from "../iceberg";
import type { Shot } from "../projectiles";

export type TowerKind =
  | "blaster"
  | "cannon"
  | "frost"
  | "chute"
  | "prow"
  | "fishery"
  | "harpoon"
  | "barracks"
  // Sold by the Puffin Peddler:
  | "gatling"
  | "ballista"
  | "freezer"
  | "mortar"
  | "aurora"
  | "lens"
  | "foghorn"
  | "decoy"
  | "catapult"
  | "golem"
  // Made by merging two defenses:
  | "blizzard"
  | "barrage"
  | "glacier"
  | "fishcannon"
  | "whiteout"
  | "lightning"
  | "reel";

/** Where on the deck a tower may be built. */
export type Placement = "deck" | "rim" | "bow";

export interface TowerInfo {
  name: string;
  cost: number;
  placement: Placement;
  /** Shown as a ring while placing/hovering; 0 = none. */
  range: number;
  blurb: string;
  /** Fish to unlock it from the Puffin Peddler; absent for starting defenses. */
  unlock?: number;
}

/** Shop weapons, in palette order once unlocked (Shift + number keys). */
export const SHOP_ORDER: readonly TowerKind[] = [
  "gatling",
  "ballista",
  "freezer",
  "mortar",
  "aurora",
  "lens",
  "foghorn",
  "decoy",
  "catapult",
  "golem",
];

/** Palette order; also the number keys 1–8. */
export const TOWER_ORDER: readonly TowerKind[] = [
  "blaster",
  "cannon",
  "frost",
  "chute",
  "prow",
  "fishery",
  "harpoon",
  "barracks",
];

export const TOWER_INFO: Record<TowerKind, TowerInfo> = {
  blaster: {
    name: "Snowball Blaster",
    cost: 5,
    placement: "deck",
    range: 22,
    blurb: "Rapid snowballs at short range.",
  },
  cannon: {
    name: "Ice Cannon",
    cost: 12,
    placement: "deck",
    range: 38,
    blurb: "Slow, long-range ice lobs that splash.",
  },
  frost: {
    name: "Frost Sprayer",
    cost: 8,
    placement: "deck",
    range: 11,
    blurb: "Cone of freezing mist. Slows raiders and their gnawing.",
  },
  chute: {
    name: "Avalanche Chute",
    cost: 10,
    placement: "rim",
    range: 7,
    blurb: "Rim only. Dumps snow on raiders at the hull and knocks them off.",
  },
  prow: {
    name: "Spiked Prow",
    cost: 10,
    placement: "bow",
    range: 0,
    blurb: "Front rim only. Ram raiders at speed; spikes hurt raiders clinging to the bow.",
  },
  fishery: {
    name: "Fishing Hole",
    cost: 8,
    placement: "deck",
    range: 0,
    blurb: "Catches a fish every 7s, twice as fast while sailing.",
  },
  harpoon: {
    name: "Harpoon Station",
    cost: 15,
    placement: "deck",
    range: 45,
    blurb: "Press E to man it, aim with the mouse, click to fire. Idle when unmanned.",
  },
  barracks: {
    name: "Snow Fort Barracks",
    cost: 45,
    placement: "deck",
    range: 0,
    blurb: "Pricey! Trains 3 penguin troops who slide to the edge and pelt raiders.",
  },
  gatling: {
    name: "Snowball Gatling",
    cost: 14,
    unlock: 15,
    placement: "deck",
    range: 18,
    blurb: "Spinning barrels spit a blizzard of small snowballs.",
  },
  ballista: {
    name: "Icicle Ballista",
    cost: 16,
    unlock: 18,
    placement: "deck",
    range: 34,
    blurb: "Fires an icicle spear that pierces every raider in a line.",
  },
  freezer: {
    name: "Freeze Bomb Lobber",
    cost: 14,
    unlock: 18,
    placement: "deck",
    range: 26,
    blurb: "Freezes raiders solid. Frozen raiders are brittle: +50% damage taken.",
  },
  mortar: {
    name: "Slush Mortar",
    cost: 12,
    unlock: 14,
    placement: "deck",
    range: 30,
    blurb: "Lobs slush that leaves a slowing, chilling patch on the water.",
  },
  aurora: {
    name: "Aurora Lantern",
    cost: 20,
    unlock: 22,
    placement: "deck",
    range: 16,
    blurb: "Zaps a raider and arcs to up to 3 more. Great against skuas.",
  },
  lens: {
    name: "Ice Lens",
    cost: 18,
    unlock: 20,
    placement: "deck",
    range: 20,
    blurb: "Focuses sunlight into a beam that heats up the longer it holds a target.",
  },
  foghorn: {
    name: "Foghorn",
    cost: 16,
    unlock: 16,
    placement: "deck",
    range: 14,
    blurb: "A mighty HONK that blasts every nearby raider away from the berg.",
  },
  decoy: {
    name: "Decoy Buoy Launcher",
    cost: 12,
    unlock: 14,
    placement: "rim",
    range: 0,
    blurb: "Rim only. Launches fake penguins that lure raiders away. Sail off and leave them!",
  },
  catapult: {
    name: "Penguin Catapult",
    cost: 22,
    unlock: 25,
    placement: "deck",
    range: 30,
    blurb: "Flings a helmeted volunteer who belly-flops onto raiders for huge splash damage.",
  },
  golem: {
    name: "Snow Golem",
    cost: 18,
    unlock: 20,
    placement: "rim",
    range: 5.5,
    blurb: "Rim only. A hulking snowman that punches raiders off the hull.",
  },
  blizzard: {
    name: "Blizzard Blaster",
    cost: 13,
    placement: "deck",
    range: 24,
    blurb: "Rapid frosty snowballs that slow down whatever they hit.",
  },
  barrage: {
    name: "Snowball Barrage",
    cost: 17,
    placement: "deck",
    range: 32,
    blurb: "Lobs a giant snowball that bursts into a spray of smaller ones.",
  },
  glacier: {
    name: "Glacier Cannon",
    cost: 20,
    placement: "deck",
    range: 36,
    blurb: "Shells freeze the sea solid where they land, trapping raiders in blocks of ice.",
  },
  fishcannon: {
    name: "Fish Cannon",
    cost: 20,
    placement: "deck",
    range: 34,
    blurb: "Fires frozen fish. Raiders it sinks drop 2 bonus fish.",
  },
  whiteout: {
    name: "Whiteout",
    cost: 27,
    placement: "deck",
    range: 9,
    blurb: "A swirling snow cloud that slows and pelts everything nearby, flyers included.",
  },
  lightning: {
    name: "Lightning Spear",
    cost: 36,
    placement: "deck",
    range: 34,
    blurb: "An icicle spear that pierces a whole line and zaps every raider it skewers.",
  },
  reel: {
    name: "Spiky Spiky Spear Shooter",
    cost: 23,
    placement: "deck",
    range: 45,
    blurb:
      "Man it with E. Weaker than a harpoon, but a hit on a raider under 2/3 health has a 50% chance to reel it onto the berg, where it flops about taking damage and gives an extra fish when it sinks.",
  },
};

/** Click one defense onto another to merge them into something better. */
export interface Merge {
  parts: [TowerKind, TowerKind];
  result: TowerKind;
  /** Hidden in the Weapons guide until discovered (by merging, or a Peddler rumor). */
  secret: boolean;
}

export const MERGES: readonly Merge[] = [
  { parts: ["blaster", "frost"], result: "blizzard", secret: false },
  { parts: ["blaster", "cannon"], result: "barrage", secret: false },
  { parts: ["cannon", "frost"], result: "glacier", secret: true },
  { parts: ["fishery", "cannon"], result: "fishcannon", secret: true },
  { parts: ["gatling", "blizzard"], result: "whiteout", secret: true },
  { parts: ["ballista", "aurora"], result: "lightning", secret: true },
  { parts: ["harpoon", "fishery"], result: "reel", secret: true },
];

/** Is this merge's recipe known? Secret ones need discovering (`known` = saved results). */
export function mergeKnown(m: Merge, known: ReadonlySet<string>): boolean {
  return !m.secret || known.has(m.result);
}

export function mergeFor(result: TowerKind): Merge | undefined {
  return MERGES.find((m) => m.result === result);
}

/** What `adding` merged onto `existing` makes, if anything (order doesn't matter). */
export function mergeResult(adding: TowerKind, existing: TowerKind): TowerKind | null {
  for (const m of MERGES) {
    const [a, b] = m.parts;
    if ((a === adding && b === existing) || (b === adding && a === existing)) return m.result;
  }
  return null;
}

export interface TowerContext {
  dt: number;
  t: number;
  enemies: readonly Enemy[];
  berg: Iceberg;
  particles: Particles;
  fire(shot: Shot): void;
  addFish(n: number, at: THREE.Vector3): void;
  /** Draw a lightning bolt through world points. */
  zap(points: readonly THREE.Vector3[], color: number): void;
  /** Expanding ring on the water. */
  shockwave(at: THREE.Vector3, radius: number, color: number): void;
  spawnSlush(at: THREE.Vector3): void;
  spawnDecoy(at: THREE.Vector3): void;
}

export abstract class Tower {
  readonly root = new THREE.Group();
  readonly info: TowerInfo;
  protected readonly worldPos = new THREE.Vector3();

  constructor(readonly kind: TowerKind) {
    this.info = TOWER_INFO[kind];
  }

  abstract update(ctx: TowerContext): void;

  /** Called when the tower is sold. */
  dispose(): void {}

  protected refreshWorldPos(): void {
    this.root.getWorldPosition(this.worldPos);
  }

  /** World yaw of the tower's local +Z (ignoring the berg's pitch/roll). */
  protected worldYaw(ctx: TowerContext): number {
    return ctx.berg.heading + this.root.rotation.y;
  }

  /** Convert a world yaw into this tower's local yaw. */
  protected toLocalYaw(ctx: TowerContext, worldYaw: number): number {
    return worldYaw - this.worldYaw(ctx);
  }
}

/** Closest living enemy in range, preferring ones already gnawing on the berg. */
export function pickTarget(
  enemies: readonly Enemy[],
  from: THREE.Vector3,
  range: number,
  opts: { air?: boolean; airOnly?: boolean } = { air: true },
): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  const r2 = range * range;
  for (const e of enemies) {
    if (!e.alive || (!opts.air && e.stats.flying) || (opts.airOnly && !e.stats.flying)) continue;
    const dx = e.pos.x - from.x;
    const dz = e.pos.z - from.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    const score = d2 - (e.latched ? 1e4 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function yawTo(from: THREE.Vector3, to: THREE.Vector3): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Rotate `current` toward `target` by at most `maxStep`; returns [newYaw, remainingDiff]. */
export function turnToward(current: number, target: number, maxStep: number): [number, number] {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const next = current + THREE.MathUtils.clamp(diff, -maxStep, maxStep);
  return [next, diff];
}

export const snow = () =>
  new THREE.MeshStandardMaterial({ color: 0xeef5fa, roughness: 0.8, flatShading: true });
export const clearIce = () =>
  new THREE.MeshStandardMaterial({
    color: 0xa9def7,
    roughness: 0.15,
    transparent: true,
    opacity: 0.9,
    emissive: 0x1d5a7a,
    emissiveIntensity: 0.3,
  });
export const orange = () => new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6 });
export const std = (color: number, roughness = 0.7) =>
  new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });

export function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  return m;
}

export function shadow(g: THREE.Object3D): void {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}
