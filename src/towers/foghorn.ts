import * as THREE from "three";
import { Tower, type TowerContext, mesh, orange, shadow, snow, std } from "./base";

const RADIUS = 14;
const COOLDOWN = 9;
const DAMAGE = 1;
const IMPULSE = 10;
const STUN = 1.3;

/** A brass foghorn whose HONK blasts every nearby raider away from the berg. */
export class Foghorn extends Tower {
  private readonly horn = new THREE.Group();
  private readonly mouth = new THREE.Object3D();
  private cooldown = 0;
  private blast = 0;

  constructor() {
    super("foghorn");
    const r = this.root;
    r.add(mesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), snow(), [0, 0.25, 0]));
    const brass = new THREE.MeshStandardMaterial({
      color: 0xd4a33a,
      metalness: 0.8,
      roughness: 0.3,
    });
    r.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 8), std(0x333333), [0, 0.9, 0]));
    this.horn.position.y = 1.3;
    r.add(this.horn);
    this.horn.add(
      mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.7, 10),
        brass,
        [0, 0, -0.2],
        [Math.PI / 2, 0, 0],
      ),
    );
    const bellMat = brass.clone();
    bellMat.side = THREE.DoubleSide;
    this.horn.add(
      mesh(
        new THREE.CylinderGeometry(0.55, 0.15, 0.8, 16, 1, true),
        bellMat,
        [0, 0, 0.5],
        [-Math.PI / 2, 0, 0],
      ),
    );
    this.horn.add(mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 20), orange(), [0, 0, 0.9]));
    // A pump handle for some penguin to work.
    r.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 0.8), std(0x8a5a32), [0.5, 0.75, 0], [0.4, 0, 0]));
    this.mouth.position.z = 0.9;
    this.horn.add(this.mouth);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.cooldown = Math.max(0, this.cooldown - ctx.dt);
    this.blast = Math.max(0, this.blast - ctx.dt * 3);
    this.horn.scale.setScalar(1 + this.blast * 0.25);
    this.horn.rotation.y += ctx.dt * 0.4; // slowly sweeps
    if (this.cooldown > 0) return;

    this.refreshWorldPos();
    const near = ctx.enemies.filter(
      (e) =>
        e.alive &&
        !e.stats.flying &&
        Math.hypot(e.pos.x - this.worldPos.x, e.pos.z - this.worldPos.z) <= RADIUS,
    );
    if (near.length === 0) return;
    this.cooldown = COOLDOWN;
    this.blast = 1;
    const b = ctx.berg.position;
    for (const e of near) {
      e.damage(DAMAGE);
      e.knockback(e.pos.x - b.x, e.pos.z - b.z, IMPULSE, STUN);
    }
    const at = this.worldPos.clone();
    at.y = 0.3;
    ctx.shockwave(at, RADIUS, 0xfff1c4);
    ctx.shockwave(at, RADIUS * 0.7, 0xffffff);
    const m = this.mouth.getWorldPosition(new THREE.Vector3());
    const dir = m.clone().sub(this.horn.getWorldPosition(new THREE.Vector3()));
    ctx.particles.spray(m, dir, 25, 0xffffff, 6, 0.15, 1.2);
  }
}
