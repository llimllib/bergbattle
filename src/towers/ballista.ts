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
  std,
  turnToward,
  yawTo,
} from "./base";

const RANGE = 34;
const RELOAD = 2.6;
const DAMAGE = 5;
const SPEED = 55;

/** A big crossbow firing icicle spears that skewer every raider in a line. */
export class IcicleBallista extends Tower {
  private readonly turret = new THREE.Group();
  private readonly loaded: THREE.Mesh;
  private readonly muzzle = new THREE.Object3D();
  private yaw = 0;
  private cooldown = 0;

  constructor() {
    super("ballista");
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
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.cooldown -= ctx.dt;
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
    });
  }
}
