import * as THREE from "three";
import {
  type EnemyModel,
  buildIcebreaker,
  buildKayak,
  buildNarwhal,
  buildOtter,
  buildRaft,
  buildSkua,
  buildWarlord,
} from "./enemyModels";
import { DECK_Y, type Iceberg } from "./iceberg";
import { waveHeight } from "./waves";

export type EnemyKind = "raft" | "kayak" | "otter" | "narwhal" | "icebreaker" | "skua" | "warlord";

export interface EnemyStats {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  /** Berg HP drained per second while latched on. */
  dps: number;
  reward: number;
  /** Flat damage subtracted from each hit (a hit always does at least 25%). */
  armor: number;
  /** Height of the health bar. */
  bar: number;
  /** One-off berg damage when it first slams into the hull. */
  impact: number;
  /** Charge speed once close to the berg (0 = never charges). */
  charge: number;
  flying: boolean;
  /** Radar dot color. */
  color: string;
}

const base = {
  armor: 0,
  bar: 2.8,
  impact: 0,
  charge: 0,
  flying: false,
};

export const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  raft: {
    ...base,
    name: "Walrus raft",
    hp: 7,
    speed: 3,
    radius: 1.6,
    dps: 2,
    reward: 3,
    color: "#ff5a3c",
  },
  kayak: {
    ...base,
    name: "Seal kayak",
    hp: 3,
    speed: 5.5,
    radius: 1.1,
    dps: 1,
    reward: 1,
    bar: 2,
    color: "#ffd23c",
  },
  otter: {
    ...base,
    name: "Otter",
    hp: 1.5,
    speed: 6,
    radius: 0.7,
    dps: 0.5,
    reward: 1,
    bar: 1.5,
    color: "#c8925a",
  },
  narwhal: {
    ...base,
    name: "Narwhal lancer",
    hp: 8,
    speed: 3,
    radius: 1.4,
    dps: 1,
    reward: 4,
    bar: 1.8,
    impact: 8,
    charge: 13,
    color: "#9ad0ff",
  },
  icebreaker: {
    ...base,
    name: "Leopard-seal ice-breaker",
    hp: 28,
    speed: 1.8,
    radius: 2.2,
    dps: 4,
    reward: 8,
    armor: 1,
    bar: 3.2,
    color: "#b0b8c0",
  },
  skua: {
    ...base,
    name: "Skua bomber",
    hp: 3,
    speed: 7,
    radius: 0.9,
    dps: 0,
    reward: 2,
    bar: 1.2,
    flying: true,
    color: "#e8e0d0",
  },
  warlord: {
    ...base,
    name: "Walrus Warlord",
    hp: 90,
    speed: 1.6,
    radius: 3,
    dps: 6,
    reward: 30,
    armor: 1,
    bar: 5.5,
    color: "#ff2a6a",
  },
};

export const ENEMY_MODELS: Record<EnemyKind, () => EnemyModel> = {
  raft: buildRaft,
  kayak: buildKayak,
  otter: buildOtter,
  narwhal: buildNarwhal,
  icebreaker: buildIcebreaker,
  skua: buildSkua,
  warlord: buildWarlord,
};

const FLY_HEIGHT = 9;
const REEL_TIME = 0.9; // seconds to haul a raider up onto the deck
const BEACHED_DPS = 2; // damage per second while flopping about on the berg
const ORBIT_RADIUS = 6;
const BOMB_INTERVAL = 3;
const CHARGE_RANGE = 22;

/** Something besides the berg that raiders can be lured to (decoy buoys). */
export interface Lure {
  readonly pos: THREE.Vector3;
  readonly alive: boolean;
  bite(damage: number): void;
}

export class Enemy {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly stats: EnemyStats;
  hp: number;
  /** Once latched, the enemy rides along with the berg at this local polar position. */
  latched: { angle: number; dist: number } | null = null;
  dying = 0;
  /** Set once the kill reward has been paid out. */
  rewarded = false;
  /** Speed (and latched damage) multiplier from frost; 1 = normal. */
  slow = 1;
  /** Berg damage to apply this frame (ramming impacts, bombs). Consumed by the game loop. */
  pendingBergDamage = 0;
  /** World position of a bomb dropped this frame, for effects. */
  bombAt: THREE.Vector3 | null = null;
  /** Decoy this enemy is chasing instead of the berg. */
  lure: Lure | null = null;
  private slowTimer = 0;
  /** While stunned the enemy drifts instead of steering. */
  private stun = 0;
  private hitPulse = 0;
  private bombTimer = BOMB_INTERVAL * Math.random();
  private orbitAngle = Math.random() * Math.PI * 2;
  private readonly frost: THREE.Mesh;
  private readonly iceBlock: THREE.Mesh;
  private frozenTimer = 0;
  /** The weapon that landed the last hit (e.g. "fish" for the Fish Cannon). */
  lastHitBy: string | undefined;
  /** Reeled in by a Reel Harpoon: flopping around on the deck at this berg-local spot. */
  private beached: { spot: THREE.Vector3; from: THREE.Vector3; t: number } | null = null;
  private readonly model: THREE.Group;
  private readonly paddle: THREE.Object3D | null;
  private readonly hpBar: THREE.Mesh;
  private readonly hpGroup = new THREE.Group();

  constructor(
    readonly kind: EnemyKind,
    at: THREE.Vector3,
  ) {
    this.stats = ENEMY_STATS[kind];
    this.hp = this.stats.hp;
    this.pos.copy(at);
    if (this.stats.flying) this.pos.y = FLY_HEIGHT;
    const built = ENEMY_MODELS[kind]();
    this.model = built.model;
    this.paddle = built.paddle;
    this.root.add(this.model);

    this.frost = new THREE.Mesh(
      new THREE.RingGeometry(this.stats.radius * 0.6, this.stats.radius * 1.3, 24).rotateX(
        -Math.PI / 2,
      ),
      new THREE.MeshBasicMaterial({
        color: 0xc8f0ff,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    this.frost.position.y = 0.05;
    this.frost.visible = false;
    this.root.add(this.frost);

    // A block of ice for when the Glacier Cannon freezes it solid.
    const r = this.stats.radius;
    this.iceBlock = new THREE.Mesh(
      new THREE.BoxGeometry(r * 1.9, r * 1.6, r * 2.2),
      new THREE.MeshStandardMaterial({
        color: 0xbfeaff,
        transparent: true,
        opacity: 0.55,
        roughness: 0.1,
        emissive: 0x2a7aa0,
        emissiveIntensity: 0.25,
      }),
    );
    this.iceBlock.position.y = r * 0.5;
    this.iceBlock.visible = false;
    this.root.add(this.iceBlock);

    const w = Math.max(1.2, this.stats.radius * 1.1);
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x220000, depthTest: false, transparent: true }),
    );
    this.hpBar = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 0.18),
      new THREE.MeshBasicMaterial({
        color: this.stats.armor ? 0xc0c8d0 : 0xff4040,
        depthTest: false,
        transparent: true,
      }),
    );
    this.hpBar.position.z = 0.001;
    this.hpBar.userData["width"] = w;
    bg.renderOrder = 10;
    this.hpBar.renderOrder = 11;
    this.hpGroup.add(bg, this.hpBar);
    this.hpGroup.position.y = this.stats.bar;
    this.hpGroup.visible = kind === "warlord";
    this.root.add(this.hpGroup);
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  /** Frozen nearly solid: brittle, takes extra damage. */
  get frozen(): boolean {
    return this.slow <= 0.15;
  }

  /** Returns true if this hit killed the enemy. */
  /** On the berg's deck, reeled in by a Reel Harpoon. */
  get isBeached(): boolean {
    return this.beached !== null;
  }

  damage(n: number, by?: string): boolean {
    if (!this.alive) return false;
    if (by) this.lastHitBy = by;
    let dmg = this.stats.armor ? Math.max(n * 0.25, n - this.stats.armor) : n;
    if (this.frozen) dmg *= 1.5;
    this.hp -= dmg;
    this.hitPulse = 1;
    this.hpGroup.visible = true;
    return !this.alive;
  }

  /** Frozen solid in a block of ice: can't move, barely gnaws, and is brittle. */
  freeze(seconds: number): void {
    if (!this.alive) return;
    this.applySlow(0.05, seconds);
    this.frozenTimer = Math.max(this.frozenTimer, seconds);
    this.stun = Math.max(this.stun, seconds);
    this.vel.set(0, 0, 0);
  }

  /** Haul this raider out of the sea and onto the deck (berg-local `spot`). */
  reelIn(spot: THREE.Vector3): void {
    if (!this.alive || this.beached || this.kind === "warlord") return;
    this.latched = null;
    this.lure = null;
    this.vel.set(0, 0, 0);
    this.beached = { spot: spot.clone().setY(DECK_Y), from: this.pos.clone(), t: 0 };
    this.hpGroup.visible = true;
  }

  /** Slow to `factor` of normal speed for `seconds`. The strongest active slow wins. */
  applySlow(factor: number, seconds: number): void {
    this.slow = Math.min(this.slow, factor);
    this.slowTimer = Math.max(this.slowTimer, seconds);
  }

  /** Shove the enemy (off the hull if latched) along a world XZ direction. */
  knockback(dirX: number, dirZ: number, impulse: number, stunSeconds: number): void {
    if (!this.alive) return;
    const len = Math.hypot(dirX, dirZ) || 1;
    // Bosses and armored barges barely budge.
    const heft = this.stats.armor ? 0.35 : 1;
    this.latched = null;
    this.vel.set((dirX / len) * impulse * heft, 0, (dirZ / len) * impulse * heft);
    this.stun = Math.max(this.stun, stunSeconds * heft);
  }

  /** Returns false once fully sunk and ready to be removed. */
  update(dt: number, t: number, berg: Iceberg, camera: THREE.Camera): boolean {
    this.pendingBergDamage = 0;
    this.bombAt = null;
    const surface = waveHeight(this.pos.x, this.pos.z, t);
    if (!this.alive) {
      this.dying += dt;
      this.iceBlock.visible = false;
      if (this.beached) {
        // On the deck there's nothing to sink into: shrink away in a puff.
        this.model.scale.setScalar(Math.max(0.01, 1 - this.dying * 1.5));
        this.hpGroup.visible = false;
        return this.dying < 0.7;
      }
      if (this.stats.flying) {
        this.pos.y = Math.max(surface - this.dying, this.pos.y - dt * 12);
        this.model.rotation.z += dt * 8;
      } else {
        this.pos.y = surface - this.dying * 1.5;
        this.model.rotation.z = Math.min(1.2, this.dying * 1.2);
      }
      this.root.position.copy(this.pos);
      this.hpGroup.visible = false;
      return this.dying < 2;
    }

    this.slowTimer -= dt;
    if (this.slowTimer <= 0) this.slow = 1;
    this.frost.visible = this.slow < 1;
    this.stun = Math.max(0, this.stun - dt);
    this.frozenTimer = Math.max(0, this.frozenTimer - dt);
    this.iceBlock.visible = this.frozenTimer > 0;

    if (this.beached) {
      this.flop(dt, t, berg);
    } else if (this.stats.flying) {
      this.fly(dt, t, berg);
    } else {
      this.swim(dt, berg);
      this.pos.y = surface;
      this.model.rotation.x = Math.sin(t * 2.1 + this.pos.x) * 0.06;
      this.model.rotation.z = Math.sin(t * 1.7 + this.pos.z) * 0.08;
    }
    this.root.position.copy(this.pos);
    this.frost.position.y = this.stats.flying ? -0.3 : 0.05;

    this.animatePaddle(t);
    this.hitPulse = Math.max(0, this.hitPulse - dt * 6);
    this.model.scale.setScalar((this.kind === "warlord" ? 1.8 : 1) * (1 + this.hitPulse * 0.15));
    const w = this.hpBar.userData["width"] as number;
    this.hpBar.scale.x = Math.max(0.001, this.hp / this.stats.hp);
    this.hpBar.position.x = -(w / 2) * (1 - this.hpBar.scale.x);
    this.hpGroup.quaternion.copy(camera.quaternion);
    this.hpGroup.quaternion.premultiply(this.root.quaternion.clone().invert());
    return true;
  }

  /** Flopping helplessly on the deck, taking damage, after being reeled in. */
  private flop(dt: number, t: number, berg: Iceberg): void {
    const b = this.beached!;
    b.t = Math.min(1, b.t + dt / REEL_TIME);
    berg.root.updateMatrixWorld();
    const target = berg.root.localToWorld(b.spot.clone());
    if (b.t < 1) {
      // Swing up out of the water in an arc.
      this.pos.lerpVectors(b.from, target, b.t);
      this.pos.y += Math.sin(b.t * Math.PI) * 5;
      this.model.rotation.x = b.t * Math.PI * 2;
    } else {
      this.pos.copy(target);
      this.model.rotation.x = 0;
      this.model.rotation.z = Math.sin(t * 9) * 0.35; // flop flop flop
      this.root.rotation.y = berg.heading + Math.sin(t * 2) * 0.5;
      this.damage(BEACHED_DPS * dt, this.lastHitBy);
    }
  }

  private swim(dt: number, berg: Iceberg): void {
    if (this.stun > 0) {
      this.vel.multiplyScalar(Math.exp(-1.2 * dt));
      this.pos.addScaledVector(this.vel, dt);
      return;
    }
    if (this.latched) {
      const a = berg.heading + this.latched.angle;
      this.pos.x = berg.position.x + Math.sin(a) * this.latched.dist;
      this.pos.z = berg.position.z + Math.cos(a) * this.latched.dist;
      this.root.rotation.y = a + Math.PI; // face the berg
      return;
    }

    // Chase a decoy if one has us hooked.
    if (this.lure?.alive) {
      const dx = this.lure.pos.x - this.pos.x;
      const dz = this.lure.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > this.stats.radius + 1.2) {
        this.steer(dt, dx / d, dz / d, this.stats.speed * this.slow);
      } else {
        this.vel.multiplyScalar(Math.exp(-4 * dt));
        this.lure.bite(Math.max(this.stats.dps, 0.5) * this.slow * dt);
        this.root.rotation.y = Math.atan2(dx, dz);
      }
      return;
    }

    const dx = berg.position.x - this.pos.x;
    const dz = berg.position.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    // Local polar angle (from +X toward +Z) of our position relative to the berg.
    const worldAngle = Math.atan2(-dx, -dz);
    const localAngle = worldAngle - berg.heading;
    const edge = berg.radiusAt(Math.PI / 2 - localAngle) * 1.08 + this.stats.radius;
    if (d <= edge) {
      this.latched = { angle: localAngle, dist: edge };
      this.pendingBergDamage += this.stats.impact * this.slow;
      this.vel.set(0, 0, 0);
      return;
    }
    const charging = this.stats.charge > 0 && d - edge < CHARGE_RANGE;
    const speed = (charging ? this.stats.charge : this.stats.speed) * this.slow;
    this.steer(dt, dx / d, dz / d, speed, charging ? 4 : 1.5);
  }

  private steer(dt: number, dirX: number, dirZ: number, speed: number, accel = 1.5): void {
    const desired = new THREE.Vector3(dirX, 0, dirZ).multiplyScalar(speed);
    this.vel.lerp(desired, 1 - Math.exp(-accel * dt));
    this.pos.addScaledVector(this.vel, dt);
    if (this.vel.lengthSq() > 0.01) this.root.rotation.y = Math.atan2(this.vel.x, this.vel.z);
  }

  /** Circle above the deck dropping bombs. */
  private fly(dt: number, t: number, berg: Iceberg): void {
    const dx = berg.position.x - this.pos.x;
    const dz = berg.position.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (this.stun > 0) {
      this.vel.multiplyScalar(Math.exp(-1.2 * dt));
      this.pos.addScaledVector(this.vel, dt);
    } else {
      // Head for a point on a circle over the deck, advancing around it.
      this.orbitAngle += dt * (this.stats.speed / ORBIT_RADIUS) * 0.6 * this.slow;
      const tx = berg.position.x + Math.sin(this.orbitAngle) * ORBIT_RADIUS;
      const tz = berg.position.z + Math.cos(this.orbitAngle) * ORBIT_RADIUS;
      const ex = tx - this.pos.x;
      const ez = tz - this.pos.z;
      const e = Math.hypot(ex, ez) || 1;
      this.steer(dt, ex / e, ez / e, this.stats.speed * this.slow, 2);
    }
    this.pos.y = FLY_HEIGHT + Math.sin(t * 2 + this.orbitAngle) * 0.4;
    this.model.rotation.z = -0.35; // banking

    if (d < berg.radius * 0.9) {
      this.bombTimer -= dt * this.slow;
      if (this.bombTimer <= 0) {
        this.bombTimer = BOMB_INTERVAL;
        this.pendingBergDamage += 2;
        this.bombAt = this.pos.clone();
      }
    }
  }

  private animatePaddle(t: number): void {
    const p = this.paddle;
    if (!p) return;
    if (this.stats.flying) {
      for (const wing of p.children) {
        const s = wing.userData["side"] as number;
        wing.rotation.z = s * Math.sin(t * 9) * 0.5;
      }
    } else if (this.kind === "narwhal") {
      p.rotation.x = Math.sin(t * 6) * 0.3;
    } else {
      p.rotation.z = Math.sin(t * (this.latched ? 3 : 7)) * 0.7;
    }
  }
}

/** Keep enemies from stacking on top of each other. */
export function separate(enemies: Enemy[]): void {
  for (let a = 0; a < enemies.length; a++) {
    const ea = enemies[a]!;
    if (!ea.alive || ea.latched || ea.stats.flying || ea.isBeached) continue;
    for (let b = a + 1; b < enemies.length; b++) {
      const eb = enemies[b]!;
      if (!eb.alive || eb.stats.flying || eb.isBeached) continue;
      const dx = eb.pos.x - ea.pos.x;
      const dz = eb.pos.z - ea.pos.z;
      const d = Math.hypot(dx, dz);
      const min = ea.stats.radius + eb.stats.radius;
      if (d < min && d > 1e-4) {
        const push = (min - d) / 2;
        ea.pos.x -= (dx / d) * push;
        ea.pos.z -= (dz / d) * push;
        if (!eb.latched) {
          eb.pos.x += (dx / d) * push;
          eb.pos.z += (dz / d) * push;
        }
      }
    }
  }
}
