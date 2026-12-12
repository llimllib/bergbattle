import * as THREE from "three";
import { Tower, type TowerContext, mesh, orange, shadow, snow, std } from "./base";

const INTERVAL = 16;
const THROW_DISTANCE = 16;
const FLIGHT = 1.4;

/**
 * Rim-mounted launcher that lobs decoy penguins on buoys out into the water.
 * Raiders nearby chase the decoy instead of the berg. Local +Z points outward.
 */
export class DecoyLauncher extends Tower {
  private timer = INTERVAL * 0.5;
  private readonly arm = new THREE.Group();
  private readonly ready: THREE.Group;
  private pending: { at: THREE.Vector3; t: number } | null = null;

  constructor() {
    super("decoy");
    const r = this.root;
    r.add(mesh(new THREE.BoxGeometry(1.3, 0.35, 1.3), snow(), [0, 0.17, 0]));
    const wood = std(0x8a5a32);
    for (const s of [-1, 1])
      r.add(mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), wood, [s * 0.45, 0.6, -0.2]));
    this.arm.position.set(0, 0.9, -0.2);
    this.arm.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), wood, [0, 0, -0.4]));
    this.arm.add(mesh(new THREE.CylinderGeometry(0.25, 0.2, 0.15, 10), wood, [0, 0.08, -0.95]));
    // A tiny decoy waiting in the cup.
    this.ready = new THREE.Group();
    const red = std(0xd8342a, 0.6);
    this.ready.add(mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 10), red));
    this.ready.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), std(0x252b3a), [0, 0.2, 0]));
    this.ready.add(
      mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12), orange(), [0, 0.3, 0], [Math.PI / 2, 0, 0]),
    );
    this.ready.position.set(0, 0.15, -0.95);
    this.arm.add(this.ready);
    this.arm.rotation.x = 0.4;
    r.add(this.arm);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.timer += ctx.dt;
    const fill = Math.min(1, this.timer / INTERVAL);
    this.ready.visible = fill > 0.3;
    // Fling animation right after a launch.
    this.arm.rotation.x = 0.4 - (this.timer < 0.3 ? Math.sin((this.timer / 0.3) * Math.PI) * 2 : 0);

    if (this.pending) {
      this.pending.t -= ctx.dt;
      if (this.pending.t <= 0) {
        ctx.spawnDecoy(this.pending.at);
        ctx.particles.burst(this.pending.at, 20, 0xffffff, 4, 0.18);
        this.pending = null;
      }
    }
    if (this.timer < INTERVAL) return;
    // Only bother when raiders are around.
    this.refreshWorldPos();
    const threat = ctx.enemies.some(
      (e) =>
        e.alive &&
        !e.stats.flying &&
        Math.hypot(e.pos.x - this.worldPos.x, e.pos.z - this.worldPos.z) < 45,
    );
    if (!threat) return;
    this.timer = 0;
    const yaw = this.worldYaw(ctx);
    const at = new THREE.Vector3(
      this.worldPos.x + Math.sin(yaw) * THROW_DISTANCE,
      0.3,
      this.worldPos.z + Math.cos(yaw) * THROW_DISTANCE,
    );
    const from = this.ready.getWorldPosition(new THREE.Vector3());
    ctx.fire({ from, to: at, flightTime: FLIGHT, damage: 0, splash: 0, look: "pellet" });
    this.pending = { at, t: FLIGHT };
  }
}
