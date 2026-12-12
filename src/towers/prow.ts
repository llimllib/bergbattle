import * as THREE from "three";
import type { Enemy } from "../enemies";
import { Tower, type TowerContext, clearIce, mesh, orange, shadow, snow } from "./base";

const ZONE_OFFSET = 2.5; // how far out past the tower the ram zone sits
const ZONE_RADIUS = 3.5;
const MIN_RAM_SPEED = 0.8;
const HIT_COOLDOWN = 1;
const LATCHED_DPS = 2.5;

/**
 * Ice spikes mounted at the bow. Sailing into raiders rams them; raiders that cling
 * on next to the spikes get hurt. Local +Z points out over the water.
 */
export class SpikedProw extends Tower {
  private readonly cooldowns = new Map<Enemy, number>();
  private readonly spikes = new THREE.Group();

  constructor() {
    super("prow");
    const r = this.root;
    r.add(mesh(new THREE.BoxGeometry(1.8, 0.5, 1.2), snow(), [0, 0.25, -0.3]));
    r.add(mesh(new THREE.BoxGeometry(1.85, 0.1, 0.15), orange(), [0, 0.45, 0.25]));
    const ice = clearIce();
    for (const [x, y, len, rad] of [
      [0, 0.35, 3.4, 0.32],
      [-0.6, 0.25, 2.6, 0.25],
      [0.6, 0.25, 2.6, 0.25],
      [-0.3, 0.6, 2.2, 0.2],
      [0.3, 0.6, 2.2, 0.2],
    ] as const) {
      const spike = mesh(
        new THREE.ConeGeometry(rad, len, 6),
        ice,
        [x, y, len / 2],
        [Math.PI / 2 + 0.12, 0, 0],
      );
      this.spikes.add(spike);
    }
    r.add(this.spikes);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    for (const [e, cd] of this.cooldowns) {
      if (cd - ctx.dt <= 0 || !e.alive) this.cooldowns.delete(e);
      else this.cooldowns.set(e, cd - ctx.dt);
    }
    this.refreshWorldPos();
    const yaw = this.worldYaw(ctx);
    const outX = Math.sin(yaw);
    const outZ = Math.cos(yaw);
    const zx = this.worldPos.x + outX * ZONE_OFFSET;
    const zz = this.worldPos.z + outZ * ZONE_OFFSET;
    const fwd = ctx.berg.forward;
    const ramSpeed = ctx.berg.speed * (fwd.x * outX + fwd.z * outZ);
    this.spikes.position.z = Math.sin(ctx.t * 8) * 0.03 * Math.min(1, Math.abs(ramSpeed));

    for (const e of ctx.enemies) {
      if (!e.alive || e.stats.flying) continue;
      if (Math.hypot(e.pos.x - zx, e.pos.z - zz) > ZONE_RADIUS) continue;
      if (e.latched) {
        e.damage(LATCHED_DPS * ctx.dt);
        continue;
      }
      if (ramSpeed < MIN_RAM_SPEED || this.cooldowns.has(e)) continue;
      e.damage(2 + ramSpeed * 2.2);
      // Shove them forward and off to the side they're already on.
      const sx = e.pos.x - zx;
      const sz = e.pos.z - zz;
      e.knockback(outX * 1.5 + sx * 0.5, outZ * 1.5 + sz * 0.5, 6 + ramSpeed * 2, 1.2);
      this.cooldowns.set(e, HIT_COOLDOWN);
      ctx.particles.burst(e.pos.clone().setY(e.pos.y + 0.5), 18, 0xffffff, 6, 0.2);
      ctx.particles.burst(e.pos.clone().setY(e.pos.y + 0.5), 10, 0x8a5a3a, 5, 0.15);
    }
  }
}
