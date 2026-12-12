import * as THREE from "three";
import type { Enemy } from "../enemies";
import { Tower, type TowerContext, mesh, orange, shadow, snow, std } from "./base";

const REACH = 5.5;
const RELOAD = 1.3;
const DAMAGE = 5;

/** A hulking snowman on the rim who punches raiders off the hull. Local +Z points outward. */
export class SnowGolem extends Tower {
  private readonly body = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private cooldown = 0;
  private punch = 0;
  private useLeft = false;

  constructor() {
    super("golem");
    const r = this.root;
    const s = snow();
    r.add(this.body);
    this.body.add(mesh(new THREE.IcosahedronGeometry(0.85, 2), s, [0, 0.75, 0]));
    this.body.add(mesh(new THREE.IcosahedronGeometry(0.62, 2), s, [0, 1.85, 0]));
    this.body.add(mesh(new THREE.IcosahedronGeometry(0.45, 2), s, [0, 2.7, 0.05]));
    const coal = std(0x1a1a1a, 0.9);
    for (const x of [-0.16, 0.16])
      this.body.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), coal, [x, 2.82, 0.4]));
    // Angry brow.
    for (const x of [-1, 1]) {
      this.body.add(
        mesh(
          new THREE.BoxGeometry(0.2, 0.05, 0.05),
          coal,
          [x * 0.16, 2.95, 0.42],
          [0, 0, x * 0.35],
        ),
      );
    }
    this.body.add(
      mesh(new THREE.ConeGeometry(0.08, 0.45, 8), orange(), [0, 2.7, 0.62], [Math.PI / 2, 0, 0]),
    );
    for (const y of [1.65, 1.95, 2.2])
      this.body.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), coal, [0, y, 0.6]));
    // Orange scarf, to match the boss.
    this.body.add(
      mesh(new THREE.TorusGeometry(0.42, 0.09, 6, 18), orange(), [0, 2.32, 0], [Math.PI / 2, 0, 0]),
    );

    for (const [arm, side] of [
      [this.armL, -1],
      [this.armR, 1],
    ] as const) {
      arm.position.set(side * 0.55, 1.95, 0);
      arm.add(mesh(new THREE.IcosahedronGeometry(0.3, 1), s, [side * 0.2, -0.15, 0.25]));
      arm.add(mesh(new THREE.IcosahedronGeometry(0.34, 1), s, [side * 0.25, -0.35, 0.65]));
      this.body.add(arm);
    }
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.cooldown -= ctx.dt;
    this.punch = Math.max(0, this.punch - ctx.dt * 4);
    const swing = Math.sin(this.punch * Math.PI);
    const active = this.useLeft ? this.armL : this.armR;
    const idle = this.useLeft ? this.armR : this.armL;
    active.rotation.x = -swing * 1.3;
    active.position.z = swing * 0.6;
    idle.rotation.x = Math.sin(ctx.t * 2) * 0.05;
    idle.position.z = 0;
    this.body.rotation.z = Math.sin(ctx.t * 1.3) * 0.03;
    if (this.cooldown > 0) return;

    this.refreshWorldPos();
    let target: Enemy | null = null;
    let bestD = REACH;
    for (const e of ctx.enemies) {
      if (!e.alive || e.stats.flying) continue;
      const d = Math.hypot(e.pos.x - this.worldPos.x, e.pos.z - this.worldPos.z) - e.stats.radius;
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }
    if (!target) return;
    this.cooldown = RELOAD;
    this.punch = 1;
    this.useLeft = !this.useLeft;
    // Turn to face the target (within the rim's outward arc).
    const want = Math.atan2(target.pos.x - this.worldPos.x, target.pos.z - this.worldPos.z);
    const local = this.toLocalYaw(ctx, want);
    this.body.rotation.y = THREE.MathUtils.clamp(
      Math.atan2(Math.sin(local), Math.cos(local)),
      -1.2,
      1.2,
    );
    target.damage(DAMAGE);
    const b = ctx.berg.position;
    target.knockback(target.pos.x - b.x, target.pos.z - b.z, 6, 0.8);
    const hit = target.pos.clone();
    hit.y += 0.8;
    ctx.particles.burst(hit, 18, 0xffffff, 6, 0.2);
  }
}
