import * as THREE from "three";
import type { Enemy } from "../enemies";
import type { Particles } from "../effects";
import type { Iceberg } from "../iceberg";
import type { Shot } from "../projectiles";
import {
  Tower,
  type TowerContext,
  clearIce,
  mesh,
  orange,
  shadow,
  snow,
  std,
  turnToward,
  yawTo,
} from "./base";

export const HARPOON_RANGE = 45;
const RELOAD = 1.1;
const DAMAGE = 9;
/** The Spiky Spiky Spear Shooter trades damage for a chance to reel raiders aboard. */
const REEL_DAMAGE = 3;
const REEL_BELOW = 2 / 3; // of max health
const REEL_CHANCE = 0.5;
const SPLASH = 1.5;
const SPEED = 50;
const TURN_SPEED = 6;
const STAND_DIST = 1.15;

/** A penguin-operated harpoon gun. Only fires when manned and the player clicks. */
export class HarpoonStation extends Tower {
  manned = false;
  private readonly turret = new THREE.Group();
  private readonly harpoon: THREE.Group;
  private readonly muzzle = new THREE.Object3D();
  private yaw = 0;
  private cooldown = 0;
  private aim: THREE.Vector3 | null = null;

  /** Merged with a Fishing Hole: the Spiky Spiky Spear Shooter. */
  private readonly reels: boolean;
  private berg: Iceberg | null = null;
  private particles: Particles | null = null;

  constructor(kind: "harpoon" | "reel" = "harpoon") {
    super(kind);
    this.reels = kind === "reel";
    const r = this.root;
    r.add(mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.4, 10), snow(), [0, 0.2, 0]));
    r.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.6, 8), clearIce(), [0, 0.7, 0]));
    this.turret.position.y = 1.0;
    r.add(this.turret);

    const ice = clearIce();
    // Crossbow-style frame.
    this.turret.add(mesh(new THREE.BoxGeometry(0.3, 0.2, 1.4), ice, [0, 0, 0.2]));
    const bow = mesh(
      new THREE.TorusGeometry(0.75, 0.05, 6, 20, Math.PI),
      ice,
      [0, 0, 0.6],
      [-Math.PI / 2, 0, 0],
    );
    this.turret.add(bow);
    for (const s of [-1, 1]) {
      this.turret.add(
        mesh(
          new THREE.BoxGeometry(0.06, 0.06, 0.55),
          std(0x222222),
          [s * 0.38, 0, 0.35],
          [0, s * 0.95, 0],
        ),
      );
    }
    // Handles for flippers.
    for (const s of [-1, 1]) {
      this.turret.add(
        mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.35, 6), orange(), [s * 0.25, -0.1, -0.45]),
      );
    }
    // Rope coil.
    this.turret.add(
      mesh(
        new THREE.TorusGeometry(0.18, 0.07, 6, 14),
        std(0xc9a46a),
        [0.32, 0.05, -0.2],
        [0, Math.PI / 2, 0],
      ),
    );
    // The loaded harpoon.
    this.harpoon = new THREE.Group();
    this.harpoon.add(
      mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6),
        ice,
        [0, 0.14, 0.3],
        [Math.PI / 2, 0, 0],
      ),
    );
    this.harpoon.add(
      mesh(new THREE.ConeGeometry(0.1, 0.3, 6), orange(), [0, 0.14, 1.2], [Math.PI / 2, 0, 0]),
    );
    this.turret.add(this.harpoon);
    this.muzzle.position.set(0, 0.14, 1.3);
    this.turret.add(this.muzzle);
    if (this.reels) this.addReelBits();
    shadow(r);
  }

  /** Point the gun at a world position (or null to idle). */
  setAim(p: THREE.Vector3 | null): void {
    this.aim = p ? p.clone() : null;
  }

  /** Local yaw of the gun, relative to the berg. */
  get gunYaw(): number {
    return this.root.rotation.y + this.yaw;
  }

  /** Where the operator stands, in berg-local space. */
  standPoint(out: THREE.Vector3): THREE.Vector3 {
    const y = this.gunYaw;
    return out.set(
      this.root.position.x - Math.sin(y) * STAND_DIST,
      this.root.position.y,
      this.root.position.z - Math.cos(y) * STAND_DIST,
    );
  }

  get ready(): boolean {
    return this.cooldown <= 0;
  }

  /** A big fishing reel on the side and extra barbs on the spear. Very spiky. */
  private addReelBits(): void {
    const reel = new THREE.Group();
    reel.position.set(-0.32, -0.05, -0.15);
    reel.rotation.z = Math.PI / 2;
    reel.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 16), std(0x3d6f9e, 0.4)));
    reel.add(
      mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16), orange(), [0, 0.07, 0], [Math.PI / 2, 0, 0]),
    );
    reel.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.28), std(0x222222), [0, 0.1, 0.12]));
    reel.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), orange(), [0, 0.1, 0.26]));
    this.turret.add(reel);
    const barb = clearIce();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const spike = mesh(new THREE.ConeGeometry(0.035, 0.2, 5), barb, [
        Math.cos(a) * 0.09,
        0.14 + Math.sin(a) * 0.09,
        1.05,
      ]);
      spike.rotation.set(-Math.PI / 2 - 0.6, 0, a);
      this.harpoon.add(spike);
    }
  }

  /** Haul a wounded raider out of the sea onto a random spot on the deck. */
  private maybeReel(e: Enemy): void {
    if (!this.berg || !e.alive || e.isBeached || e.kind === "warlord") return;
    if (e.hp >= e.stats.hp * REEL_BELOW || Math.random() >= REEL_CHANCE) return;
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * this.berg.radius * 0.55;
    e.reelIn(new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d));
    this.particles?.burst(e.pos.clone().setY(e.pos.y + 0.5), 25, 0xffffff, 6, 0.18);
  }

  update(ctx: TowerContext): void {
    this.berg = ctx.berg;
    this.particles = ctx.particles;
    this.cooldown -= ctx.dt;
    this.harpoon.visible = this.cooldown < RELOAD * 0.4;
    this.refreshWorldPos();
    if (!this.manned || !this.aim) return;
    const want = this.toLocalYaw(ctx, yawTo(this.worldPos, this.aim));
    [this.yaw] = turnToward(this.yaw, want, TURN_SPEED * ctx.dt);
    this.turret.rotation.y = this.yaw;
  }

  /** Fire at the current aim point if loaded. Returns the shot, or null. */
  tryFire(): Shot | null {
    if (!this.manned || !this.aim || this.cooldown > 0) return null;
    const from = this.muzzle.getWorldPosition(new THREE.Vector3());
    const to = this.aim.clone();
    const flat = new THREE.Vector3(to.x - from.x, 0, to.z - from.z);
    // Fire along the gun's actual heading, out to the aim distance (capped at range).
    const dist = Math.min(flat.length(), HARPOON_RANGE);
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(
      this.turret.getWorldQuaternion(new THREE.Quaternion()),
    );
    dir.y = 0;
    dir.normalize();
    to.set(from.x + dir.x * dist, 0.4, from.z + dir.z * dist);
    this.cooldown = RELOAD;
    return {
      from,
      to,
      flightTime: dist / SPEED + 0.05,
      damage: this.reels ? REEL_DAMAGE : DAMAGE,
      onHit: this.reels ? (e) => this.maybeReel(e) : undefined,
      splash: SPLASH,
      look: "harpoon",
    };
  }
}
