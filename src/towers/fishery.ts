import * as THREE from "three";
import { Tower, type TowerContext, mesh, orange, shadow, snow, std } from "./base";

const INTERVAL = 7;
const SAILING_SPEED = 1;

/** A hole in the ice with a rod over it. Catches fish, faster while the berg is under way. */
export class FishingHole extends Tower {
  private timer = 0;
  private readonly bobber: THREE.Mesh;
  private readonly rod = new THREE.Group();
  private tug = 0;

  constructor() {
    super("fishery");
    const r = this.root;
    r.add(
      mesh(
        new THREE.CylinderGeometry(0.6, 0.6, 0.04, 20),
        new THREE.MeshStandardMaterial({ color: 0x0b3a5c, roughness: 0.1, metalness: 0.2 }),
        [0, 0.02, 0.15],
      ),
    );
    r.add(
      mesh(
        new THREE.TorusGeometry(0.65, 0.12, 6, 20),
        snow(),
        [0, 0.05, 0.15],
        [Math.PI / 2, 0, 0],
      ),
    );

    // Rod leaning out over the hole from a little snow seat.
    r.add(mesh(new THREE.BoxGeometry(0.5, 0.35, 0.4), snow(), [0, 0.18, -0.75]));
    this.rod.position.set(0, 0.4, -0.65);
    const wood = std(0x8a5a32);
    this.rod.add(
      mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.4, 6), wood, [0, 0.45, 0.45], [0.9, 0, 0]),
    );
    this.rod.add(
      mesh(
        new THREE.TorusGeometry(0.07, 0.025, 6, 10),
        std(0x333333),
        [0.05, 0.15, 0.1],
        [0, Math.PI / 2, 0],
      ),
    );
    r.add(this.rod);
    const line = mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.9, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      [0, 0.5, 0.15],
    );
    r.add(line);
    this.bobber = mesh(new THREE.SphereGeometry(0.07, 10, 8), orange(), [0, 0.07, 0.15]);
    r.add(this.bobber);

    // A bucket for the catch.
    r.add(mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.3, 10), std(0x3d6f9e), [0.65, 0.15, -0.55]));
    shadow(r);
  }

  update(ctx: TowerContext): void {
    const rate = Math.abs(ctx.berg.speed) > SAILING_SPEED ? 2 : 1;
    this.timer += ctx.dt * rate;
    this.tug = Math.max(0, this.tug - ctx.dt * 3);
    this.bobber.position.y = 0.07 + Math.sin(ctx.t * 3) * 0.02 - this.tug * 0.06;
    this.rod.rotation.x = -this.tug * 0.35;
    if (this.timer < INTERVAL) return;
    this.timer -= INTERVAL;
    this.tug = 1;
    this.refreshWorldPos();
    const at = this.worldPos.clone().setY(this.worldPos.y + 0.4);
    ctx.particles.burst(at, 8, 0xc0d6e4, 3, 0.1);
    ctx.particles.burst(at, 4, 0x6fb4d8, 3, 0.08);
    ctx.addFish(1, at);
  }
}
