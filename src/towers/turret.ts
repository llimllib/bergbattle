import * as THREE from "three";
import type { ShotLook } from "../projectiles";
import {
  Tower,
  type TowerContext,
  clearIce,
  orange,
  pickTarget,
  shadow,
  snow,
  turnToward,
  yawTo,
} from "./base";

interface TurretStats {
  range: number;
  reload: number;
  damage: number;
  splash: number;
  /** Flight time = base + distance * perUnit. Longer = higher arc. */
  flightBase: number;
  flightPerUnit: number;
  turnSpeed: number;
  look: ShotLook;
}

const STATS: Record<"blaster" | "cannon", TurretStats> = {
  blaster: {
    range: 22,
    reload: 0.4,
    damage: 1,
    splash: 1.4,
    flightBase: 0.15,
    flightPerUnit: 1 / 32,
    turnSpeed: 5,
    look: "snowball",
  },
  cannon: {
    range: 38,
    reload: 2.4,
    damage: 6,
    splash: 3.5,
    flightBase: 0.8,
    flightPerUnit: 1 / 40,
    turnSpeed: 1.6,
    look: "shard",
  },
};

/** Auto-aiming tower that lobs ballistic shots, leading its target. */
export class BallisticTurret extends Tower {
  private readonly stats: TurretStats;
  private readonly turret: THREE.Group;
  private readonly barrel: THREE.Object3D;
  private readonly muzzle: THREE.Object3D;
  private readonly barrelRest: number;
  private cooldown = 0;
  private recoil = 0;
  private yaw = 0;

  constructor(kind: "blaster" | "cannon") {
    super(kind);
    this.stats = STATS[kind];
    const m = kind === "blaster" ? buildBlaster() : buildCannon();
    this.turret = m.turret;
    this.barrel = m.barrel;
    this.muzzle = m.muzzle;
    this.barrelRest = m.barrel.position.z;
    this.root.add(m.root);
  }

  update(ctx: TowerContext): void {
    const s = this.stats;
    this.cooldown -= ctx.dt;
    this.recoil = Math.max(0, this.recoil - ctx.dt * 4);
    this.barrel.position.z = this.barrelRest - this.recoil * 0.3;

    this.refreshWorldPos();
    const target = pickTarget(ctx.enemies, this.worldPos, s.range);
    if (!target) return;

    const dist = Math.hypot(target.pos.x - this.worldPos.x, target.pos.z - this.worldPos.z);
    const flight = s.flightBase + dist * s.flightPerUnit;
    const aim = target.pos.clone().addScaledVector(target.vel, flight);
    aim.y = target.pos.y + 0.6;

    const want = this.toLocalYaw(ctx, yawTo(this.worldPos, aim));
    const [yaw, diff] = turnToward(this.yaw, want, s.turnSpeed * ctx.dt);
    this.yaw = yaw;
    this.turret.rotation.y = yaw;

    if (this.cooldown > 0 || Math.abs(diff) > 0.15) return;
    this.cooldown = s.reload;
    this.recoil = 1;
    ctx.fire({
      from: this.muzzle.getWorldPosition(new THREE.Vector3()),
      to: aim,
      flightTime: flight,
      damage: s.damage,
      splash: s.splash,
      look: s.look,
    });
  }
}

interface TurretModel {
  root: THREE.Group;
  turret: THREE.Group;
  barrel: THREE.Object3D;
  muzzle: THREE.Object3D;
}

/** Packed-snow base, rotating turret with a hopper of snowballs and a stubby barrel. */
function buildBlaster(): TurretModel {
  const root = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.6, 10), snow());
  base.position.y = 0.3;
  root.add(base);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 6, 20), orange());
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 0.55;
  root.add(stripe);

  const turret = new THREE.Group();
  turret.position.y = 0.6;
  root.add(turret);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.9), snow());
  body.position.y = 0.3;
  turret.add(body);
  const hopper = new THREE.Group();
  hopper.position.set(0, 0.6, -0.15);
  const ball = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  for (const [x, y, z] of [
    [-0.18, 0, -0.1],
    [0.18, 0, -0.1],
    [0, 0, 0.15],
    [0, 0.25, 0],
    [-0.2, 0.05, 0.2],
    [0.2, 0.05, 0.2],
  ] as const) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), ball);
    b.position.set(x, y, z);
    hopper.add(b);
  }
  turret.add(hopper);

  const barrel = new THREE.Group();
  barrel.position.set(0, 0.35, 0.35);
  const tubeMat = clearIce();
  tubeMat.side = THREE.DoubleSide;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.9, 10, 1, true), tubeMat);
  tube.rotation.x = Math.PI / 2 - 0.15;
  tube.position.z = 0.4;
  barrel.add(tube);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 14), orange());
  ring.position.set(0, 0.07, 0.85);
  barrel.add(ring);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.08, 0.9);
  barrel.add(muzzle);
  turret.add(barrel);

  shadow(root);
  return { root, turret, barrel, muzzle };
}

/** Heavy ice block base and a thick clear-ice barrel pitched up for long lobs. */
function buildCannon(): TurretModel {
  const root = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 1.7), snow());
  base.position.y = 0.25;
  root.add(base);
  for (const [x, z] of [
    [-0.7, -0.7],
    [0.7, -0.7],
    [-0.7, 0.7],
    [0.7, 0.7],
  ] as const) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), clearIce());
    post.position.set(x, 0.6, z);
    root.add(post);
  }

  const turret = new THREE.Group();
  turret.position.y = 0.5;
  root.add(turret);
  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 0.35, 12), snow());
  cradle.position.y = 0.18;
  turret.add(cradle);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.7, 0.8), clearIce());
    cheek.position.set(s * 0.45, 0.6, 0);
    turret.add(cheek);
  }

  const pitch = new THREE.Group();
  pitch.position.y = 0.75;
  pitch.rotation.x = -0.6;
  turret.add(pitch);
  const barrel = new THREE.Group();
  pitch.add(barrel);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.9, 12), clearIce());
  tube.rotation.x = Math.PI / 2;
  tube.position.z = 0.55;
  barrel.add(tube);
  const breech = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), clearIce());
  breech.position.z = -0.35;
  barrel.add(breech);
  for (const z of [0.2, 1.35]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.05, 6, 16), orange());
    band.position.z = z;
    barrel.add(band);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.z = 1.5;
  barrel.add(muzzle);

  shadow(root);
  return { root, turret, barrel, muzzle };
}
