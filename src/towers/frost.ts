import * as THREE from "three";
import {
  Tower,
  type TowerContext,
  clearIce,
  mesh,
  orange,
  pickTarget,
  shadow,
  snow,
  turnToward,
  yawTo,
} from "./base";

const RANGE = 11;
const HALF_ANGLE = 0.45; // radians
const SLOW = 0.4;
const SLOW_SECONDS = 1.2;
const DPS = 0.6;
const TURN_SPEED = 3;
const MIST_RATE = 70; // particles per second while spraying

/** Sprays a cone of freezing mist that slows everything caught in it. */
export class FrostSprayer extends Tower {
  private readonly turret = new THREE.Group();
  private readonly nozzle = new THREE.Object3D();
  private readonly tank: THREE.Mesh;
  private yaw = 0;
  private mist = 0;

  constructor() {
    super("frost");
    const r = this.root;
    r.add(mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.5, 10), snow(), [0, 0.25, 0]));
    this.turret.position.y = 0.5;
    r.add(this.turret);

    // A pressurized tank of supercooled slush feeding a flared nozzle.
    const tankMat = clearIce();
    tankMat.color.set(0xd6f4ff);
    this.tank = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12), tankMat, [0, 0.55, -0.2]);
    this.turret.add(this.tank);
    this.turret.add(mesh(new THREE.SphereGeometry(0.32, 12, 8), tankMat, [0, 1.0, -0.2]));
    this.turret.add(
      mesh(
        new THREE.TorusGeometry(0.33, 0.04, 6, 16),
        orange(),
        [0, 0.75, -0.2],
        [Math.PI / 2, 0, 0],
      ),
    );
    const pipe = mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.6, 8),
      clearIce(),
      [0, 0.55, 0.25],
      [Math.PI / 2, 0, 0],
    );
    this.turret.add(pipe);
    const flareMat = clearIce();
    flareMat.side = THREE.DoubleSide;
    const flare = mesh(
      new THREE.CylinderGeometry(0.3, 0.09, 0.45, 12, 1, true),
      flareMat,
      [0, 0.55, 0.75],
      [Math.PI / 2, 0, 0],
    );
    this.turret.add(flare);
    this.nozzle.position.set(0, 0.55, 1.0);
    this.turret.add(this.nozzle);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.refreshWorldPos();
    const target = pickTarget(ctx.enemies, this.worldPos, RANGE);
    const wobble = Math.sin(ctx.t * 3) * 0.03;
    this.tank.scale.set(1 + wobble, 1, 1 + wobble);
    if (!target) return;

    const want = this.toLocalYaw(ctx, yawTo(this.worldPos, target.pos));
    const [yaw, diff] = turnToward(this.yaw, want, TURN_SPEED * ctx.dt);
    this.yaw = yaw;
    this.turret.rotation.y = yaw;
    if (Math.abs(diff) > 0.3) return;

    const sprayYaw = this.worldYaw(ctx) + this.yaw;
    const dir = new THREE.Vector3(Math.sin(sprayYaw), -0.12, Math.cos(sprayYaw));
    this.mist += MIST_RATE * ctx.dt;
    if (this.mist >= 1) {
      const n = Math.floor(this.mist);
      this.mist -= n;
      const at = this.nozzle.getWorldPosition(new THREE.Vector3());
      ctx.particles.spray(at, dir, n, 0xe4f7ff, 11, 0.16, 0.45);
    }

    for (const e of ctx.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - this.worldPos.x;
      const dz = e.pos.z - this.worldPos.z;
      const d = Math.hypot(dx, dz);
      if (d > RANGE) continue;
      const off = Math.atan2(dx, dz) - sprayYaw;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > HALF_ANGLE) continue;
      e.applySlow(SLOW, SLOW_SECONDS);
      e.damage(DPS * ctx.dt);
    }
  }
}
