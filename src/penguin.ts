import * as THREE from "three";
import {
  type Headband,
  buildBandanna,
  hat as hatById,
  headband as headbandById,
} from "./cosmetics";
import { CREATURES, type CreatureInfo, type CreatureParts, type Species } from "./creatures";

const WALK_SPEED = 3.2;
const TURN_SPEED = 2.6;

export interface Look {
  species: Species;
  headband: string;
  hat: string;
}

export const DEFAULT_LOOK: Look = { species: "penguin", headband: "orange", hat: "none" };

export interface PenguinOptions {
  /** Bandanna color override (troops, the catapult volunteer). */
  band?: number;
  scale?: number;
  look?: Look;
}

export interface WalkInput {
  forward: number; // -1..1
  turn: number; // -1..1, positive = turn right
}

/**
 * A battle-ready critter (a penguin by default). Lives in the iceberg's local frame
 * and faces +Z. The model is rebuilt whenever the look changes.
 */
export class Penguin {
  readonly root = new THREE.Group();
  /** Position on the deck in the berg's local frame. */
  readonly local = new THREE.Vector3();
  yaw = 0;
  /** 0 = standing, 1 = belly-sliding. */
  slide = 0;
  /** Leaning back (radians), e.g. napping against a crag on the title screen. */
  lean = 0;
  /** Lying on a side (radians). */
  roll = 0;
  look: Look;
  creature: CreatureInfo;

  private parts!: CreatureParts;
  private tails: THREE.Group[] = [];
  private walkPhase = 0;
  private walkAmount = 0;
  private grip = 0;
  private readonly bandOverride: number | undefined;
  private readonly baseScale: number;

  constructor(opts: PenguinOptions = {}) {
    this.look = opts.look ?? DEFAULT_LOOK;
    this.creature = CREATURES[this.look.species];
    this.bandOverride = opts.band;
    this.baseScale = opts.scale ?? 1;
    this.root.rotation.order = "YXZ";
    this.build();
  }

  /** Swap creature/headband/hat, rebuilding the model in place. */
  setLook(look: Look): void {
    this.look = look;
    this.creature = CREATURES[look.species];
    this.root.clear();
    this.build();
  }

  private build(): void {
    const parts = this.creature.build();
    this.parts = parts;
    this.root.add(parts.body);
    // Penguins' feet hang off the root so the body can waddle over them.
    if (this.creature.gait === "waddle") this.root.add(parts.footL, parts.footR);

    const band: Headband =
      this.bandOverride !== undefined
        ? { id: "custom", name: "", color: this.bandOverride, accent: 0xffffff, pattern: "dots" }
        : headbandById(this.look.headband);
    const bandanna = buildBandanna(parts.head, band);
    parts.body.add(bandanna.group);
    this.tails = bandanna.tails;

    const hat = hatById(this.look.hat).build(parts.head.r);
    hat.position.set(0, parts.head.y, parts.head.z);
    parts.body.add(hat);

    this.root.scale.setScalar(this.baseScale * this.creature.scale);
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }

  walk(dt: number, input: WalkInput): void {
    this.yaw -= input.turn * TURN_SPEED * this.creature.turn * dt;
    const step = input.forward * WALK_SPEED * this.creature.walk * dt;
    this.local.x += Math.sin(this.yaw) * step;
    this.local.z += Math.cos(this.yaw) * step;
    const moving = Math.min(1, Math.abs(input.forward) + Math.abs(input.turn) * 0.5);
    this.walkAmount += (moving - this.walkAmount) * Math.min(1, dt * 10);
  }

  setEyesClosed(closed: boolean): void {
    for (const e of this.parts.openEyes) e.visible = !closed;
    for (const e of this.parts.closedEyes) e.visible = closed;
  }

  /** Walk (or slide) toward a deck spot. Returns true once there. */
  steerTo(dt: number, target: THREE.Vector3, speed: number): boolean {
    const dx = target.x - this.local.x;
    const dz = target.z - this.local.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) {
      this.walkAmount += (0 - this.walkAmount) * Math.min(1, dt * 10);
      return true;
    }
    const step = Math.min(d, speed * dt);
    this.local.x += (dx / d) * step;
    this.local.z += (dz / d) * step;
    this.faceToward(dt, Math.atan2(dx, dz));
    this.walkAmount += (1 - this.walkAmount) * Math.min(1, dt * 10);
    return false;
  }

  /**
   * Walk to `target` (berg-local), detouring around a round obstacle centered at
   * `obstacle`, then settle there facing `yaw`. Returns true once in place.
   */
  approach(
    dt: number,
    target: THREE.Vector3,
    yaw: number,
    obstacle: THREE.Vector3,
    radius: number,
    speed: number,
  ): boolean {
    if (Math.hypot(target.x - this.local.x, target.z - this.local.z) < 0.2) {
      this.settleAt(dt, target, yaw);
      return true;
    }
    const ax = this.local.x;
    const az = this.local.z;
    const abx = target.x - ax;
    const abz = target.z - az;
    const len = Math.hypot(abx, abz);
    // Closest point on the straight path to the obstacle's center.
    const u = THREE.MathUtils.clamp(
      ((obstacle.x - ax) * abx + (obstacle.z - az) * abz) / (len * len),
      0,
      1,
    );
    const blocked =
      u > 0 &&
      u < 1 &&
      Math.hypot(ax + abx * u - obstacle.x, az + abz * u - obstacle.z) < radius * 0.85;
    let goal = target;
    if (blocked) {
      // Step out to the side of the obstacle we're already on.
      const px = -abz / len;
      const pz = abx / len;
      const side = (ax - obstacle.x) * px + (az - obstacle.z) * pz >= 0 ? 1 : -1;
      const r = radius + 0.4;
      goal = new THREE.Vector3(obstacle.x + px * side * r, target.y, obstacle.z + pz * side * r);
    }
    this.steerTo(dt, goal, speed);
    return false;
  }

  faceToward(dt: number, yaw: number): void {
    const d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += d * Math.min(1, dt * 10);
  }

  /** Glide toward a spot and face a direction (e.g. taking the helm). */
  settleAt(dt: number, target: THREE.Vector3, yaw: number): void {
    const k = Math.min(1, dt * 8);
    this.local.x += (target.x - this.local.x) * k;
    this.local.z += (target.z - this.local.z) * k;
    let d = yaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * k;
    this.walkAmount += (0 - this.walkAmount) * k;
  }

  /** Update the model pose. `wind` is apparent wind speed for the bandanna tails. */
  animate(dt: number, t: number, gripping: boolean, wind: number): void {
    const sc = this.root.scale.y;
    this.root.position.copy(this.local);
    this.root.rotation.y = this.yaw;
    // Belly slide: tip forward onto the belly. Napping: lean back / roll onto a side.
    this.root.rotation.x = this.slide * 1.35 - this.lean;
    this.root.rotation.z = this.roll;
    this.root.position.y += this.slide * 0.35 * sc;
    const lift = this.creature.rest.lift;
    this.root.position.y +=
      (Math.max(0, Math.sin(this.lean)) + Math.abs(Math.sin(this.roll))) * lift * sc;

    this.walkPhase += dt * 11 * this.walkAmount;
    const w = this.walkAmount;
    const s = Math.sin(this.walkPhase);
    const p = this.parts;
    this.grip += ((gripping ? 1 : 0) - this.grip) * Math.min(1, dt * 6);

    if (this.creature.gait === "waddle") {
      p.body.rotation.z = s * 0.14 * w;
      p.body.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.05 * w + Math.sin(t * 2) * 0.008;
      p.footL.position.z = 0.14 + s * 0.14 * w;
      p.footR.position.z = 0.14 - s * 0.14 * w;
      p.footL.position.y = 0.04 + Math.max(0, s) * 0.06 * w;
      p.footR.position.y = 0.04 + Math.max(0, -s) * 0.06 * w;
      const flap = 0.25 * w + Math.sin(t * 1.5) * 0.03;
      p.armL.rotation.set(-1.3 * this.grip, 0, flap + 0.35 * this.grip);
      p.armR.rotation.set(-1.3 * this.grip, 0, -flap - 0.35 * this.grip);
    } else if (this.creature.gait === "trot") {
      // Diagonal pairs of legs swing together; a little bounce in the step.
      const swing = s * 0.6 * w;
      p.armL.rotation.x = swing - 0.9 * this.grip;
      p.armR.rotation.x = -swing - 0.9 * this.grip;
      p.footL.rotation.x = -swing;
      p.footR.rotation.x = swing;
      p.body.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.06 * w + Math.sin(t * 2) * 0.008;
      p.body.rotation.x = Math.sin(this.walkPhase * 2) * 0.03 * w;
    } else {
      // Seal pup: a happy belly-wiggle.
      p.body.rotation.y = s * 0.12 * w;
      p.body.position.y = Math.abs(s) * 0.05 * w + Math.sin(t * 2) * 0.01;
      p.body.scale.z = 1 + Math.sin(this.walkPhase * 2) * 0.04 * w;
      const flap = Math.sin(this.walkPhase) * 0.6 * w + Math.sin(t * 1.5) * 0.05;
      p.armL.rotation.set(-0.6 * this.grip, flap, 0.2);
      p.armR.rotation.set(-0.6 * this.grip, -flap, -0.2);
      p.footL.rotation.y = Math.sin(t * 3 + this.walkPhase) * 0.25;
    }
    if (p.wag) p.wag.rotation.y = Math.sin(t * (4 + w * 6)) * (0.25 + w * 0.2);

    const flutter = 0.15 + Math.min(1, wind / 4) * 0.5;
    this.tails.forEach((tail, i) => {
      const ph = t * (6 + wind) + i * 1.7;
      tail.rotation.x = -0.9 + flutter * 0.9 + Math.sin(ph) * 0.15 * flutter;
      tail.rotation.z = Math.sin(ph * 0.7) * 0.25 * flutter;
    });
  }
}
