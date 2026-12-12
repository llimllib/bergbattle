import * as THREE from "three";
import type { Enemy } from "../enemies";
import {
  Tower,
  type TowerContext,
  clearIce,
  mesh,
  orange,
  pickTarget,
  shadow,
  snow,
  std,
  turnToward,
  yawTo,
} from "./base";

const RANGE = 34;
const RELOAD = 2.6;
const DAMAGE = 5;
const SPEED = 55;
const ZAP_DAMAGE = 2;
const ZAP_RANGE = 7;
const ZAP_JUMPS = 2;

/**
 * A big crossbow firing icicle spears that skewer every raider in a line.
 * The Lightning Spear (merged with an Aurora Lantern) also zaps each raider it skewers.
 */
export class IcicleBallista extends Tower {
  private readonly lightning: boolean;
  private orb: THREE.Mesh | null = null;
  private readonly turret = new THREE.Group();
  private readonly loaded: THREE.Mesh;
  private readonly muzzle = new THREE.Object3D();
  private yaw = 0;
  private cooldown = 0;

  constructor(kind: "ballista" | "lightning" = "ballista") {
    super(kind);
    this.lightning = kind === "lightning";
    const r = this.root;
    r.add(mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.45, 10), snow(), [0, 0.22, 0]));
    this.turret.position.y = 0.45;
    r.add(this.turret);
    const wood = std(0x8a5a32);
    this.turret.add(mesh(new THREE.BoxGeometry(0.3, 0.25, 2.0), wood, [0, 0.35, 0.2]));
    for (const s of [-1, 1]) {
      this.turret.add(
        mesh(new THREE.BoxGeometry(1.0, 0.1, 0.12), wood, [s * 0.55, 0.42, 0.85], [0, s * 0.35, 0]),
      );
    }
    this.turret.add(mesh(new THREE.TorusGeometry(0.12, 0.04, 6, 12), orange(), [0, 0.35, -0.75]));
    this.loaded = mesh(
      new THREE.ConeGeometry(0.1, 2.0, 6),
      clearIce(),
      [0, 0.55, 0.35],
      [Math.PI / 2, 0, 0],
    );
    this.turret.add(this.loaded);
    this.muzzle.position.set(0, 0.55, 1.3);
    this.turret.add(this.muzzle);
    if (this.lightning) {
      // An aurora orb crackling on top, wired to the spear.
      const iron = std(0x2f3a48, 0.4);
      this.turret.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.6, 6), iron, [0, 0.75, -0.4]));
      this.orb = mesh(
        new THREE.IcosahedronGeometry(0.22, 1),
        new THREE.MeshStandardMaterial({
          color: 0x9effd0,
          emissive: 0x3dffa0,
          emissiveIntensity: 1.4,
        }),
        [0, 1.15, -0.4],
      );
      this.turret.add(this.orb);
      (this.loaded.material as THREE.MeshStandardMaterial).emissive.set(0x3dffa0);
    }
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.cooldown -= ctx.dt;
    if (this.orb) {
      this.orb.rotation.y += ctx.dt * 3;
      const m = this.orb.material as THREE.MeshStandardMaterial;
      m.emissive.setHSL(0.35 + Math.sin(ctx.t * 0.7) * 0.15, 1, 0.5);
    }
    this.loaded.visible = this.cooldown < RELOAD * 0.5;
    this.refreshWorldPos();
    const target = pickTarget(ctx.enemies, this.worldPos, RANGE, { air: false });
    if (!target) return;
    const want = this.toLocalYaw(ctx, yawTo(this.worldPos, target.pos));
    const [yaw, diff] = turnToward(this.yaw, want, 2.5 * ctx.dt);
    this.yaw = yaw;
    this.turret.rotation.y = yaw;
    if (this.cooldown > 0 || Math.abs(diff) > 0.05) return;
    this.cooldown = RELOAD;
    const from = this.muzzle.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(target.pos.x - from.x, 0, target.pos.z - from.z).normalize();
    // Fly the full range, nearly flat, skewering anything on the way.
    const to = from.clone().addScaledVector(dir, RANGE);
    to.y = 0.3;
    ctx.fire({
      from,
      to,
      flightTime: RANGE / SPEED,
      damage: DAMAGE,
      splash: 1.1,
      look: "spear",
      pierce: true,
      onHit: this.lightning ? (e) => this.chainZap(ctx, e) : undefined,
    });
  }

  /** Lightning leaps from a skewered raider to its nearest neighbors. */
  private chainZap(ctx: TowerContext, from: Enemy): void {
    const hit: Enemy[] = [from];
    let cur = from;
    for (let j = 0; j < ZAP_JUMPS; j++) {
      let next: Enemy | null = null;
      let best = ZAP_RANGE;
      for (const e of ctx.enemies) {
        if (!e.alive || hit.includes(e)) continue;
        const d = e.pos.distanceTo(cur.pos);
        if (d < best) {
          best = d;
          next = e;
        }
      }
      if (!next) break;
      hit.push(next);
      cur = next;
    }
    const points = hit.map((e) => e.pos.clone().setY(e.pos.y + (e.stats.flying ? 0 : 0.8)));
    for (const e of hit) e.damage(ZAP_DAMAGE);
    if (points.length > 1) ctx.zap(points, 0x7affc0);
    ctx.particles.burst(points[0]!, 8, 0x7affc0, 3, 0.1);
  }
}
