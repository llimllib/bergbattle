import * as THREE from "three";
import { Tower, type TowerContext, clearIce, mesh, orange, shadow, snow } from "./base";

const RADIUS = 7;
const COOLDOWN = 7;
const DAMAGE = 4;
const IMPULSE = 9;
const STUN = 1.6;

/**
 * Rim-mounted chute that dumps a slide of snow over the edge when raiders get close,
 * knocking latched raiders off the hull. Local +Z points out over the water.
 */
export class AvalancheChute extends Tower {
  private cooldown = 0;
  private readonly pile = new THREE.Group();
  private readonly lip = new THREE.Object3D();

  constructor() {
    super("chute");
    const r = this.root;
    const ice = clearIce();
    // Trough angled down and out over the edge.
    const trough = new THREE.Group();
    trough.position.set(0, 0.55, 0.3);
    trough.rotation.x = 0.45;
    trough.add(mesh(new THREE.BoxGeometry(1.1, 0.08, 2.6), ice, [0, 0, 0.6]));
    for (const s of [-1, 1]) {
      trough.add(mesh(new THREE.BoxGeometry(0.08, 0.35, 2.6), ice, [s * 0.55, 0.15, 0.6]));
    }
    trough.add(mesh(new THREE.BoxGeometry(1.2, 0.06, 0.12), orange(), [0, 0.3, 1.85]));
    this.lip.position.set(0, 0.2, 1.9);
    trough.add(this.lip);
    r.add(trough);
    // Support legs.
    for (const s of [-1, 1])
      r.add(mesh(new THREE.BoxGeometry(0.15, 0.6, 0.15), snow(), [s * 0.5, 0.3, -0.4]));

    // The stockpile of snow that refills between avalanches.
    this.pile.position.set(0, 0.3, -0.55);
    const snowMat = snow();
    for (const [x, y, z, s] of [
      [0, 0.2, 0, 0.6],
      [-0.35, 0.1, 0.15, 0.4],
      [0.35, 0.1, 0.1, 0.42],
      [0, 0.55, -0.05, 0.38],
      [0.1, 0.25, 0.4, 0.35],
    ] as const) {
      this.pile.add(mesh(new THREE.IcosahedronGeometry(s, 1), snowMat, [x, y, z]));
    }
    r.add(this.pile);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.cooldown = Math.max(0, this.cooldown - ctx.dt);
    const fill = 1 - this.cooldown / COOLDOWN;
    this.pile.scale.setScalar(0.25 + 0.75 * fill);
    if (this.cooldown > 0) return;

    this.refreshWorldPos();
    const inRange = ctx.enemies.filter(
      (e) =>
        e.alive &&
        !e.stats.flying &&
        Math.hypot(e.pos.x - this.worldPos.x, e.pos.z - this.worldPos.z) <= RADIUS,
    );
    if (!inRange.some((e) => e.latched) && inRange.length < 2) return;

    const b = ctx.berg.position;
    for (const e of inRange) {
      e.damage(DAMAGE);
      e.knockback(e.pos.x - b.x, e.pos.z - b.z, IMPULSE, STUN);
    }
    const yaw = this.worldYaw(ctx);
    const dir = new THREE.Vector3(Math.sin(yaw), -0.5, Math.cos(yaw));
    const at = this.lip.getWorldPosition(new THREE.Vector3());
    ctx.particles.spray(at, dir, 70, 0xffffff, 9, 0.3, 0.9);
    ctx.particles.spray(at, dir, 25, 0xcdeefc, 7, 0.22, 1.1);
    this.cooldown = COOLDOWN;
  }
}
