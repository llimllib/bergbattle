import * as THREE from "three";
import { Tower, type TowerContext, clearIce, mesh, shadow, snow, std } from "./base";

const RADIUS = 9;
const SLOW = 0.5;
const DPS = 1.6;
const PELT_EVERY = 0.12; // seconds between visible snowballs

/**
 * Snowball Gatling + Blizzard Blaster: a spinning snow-cannon that wraps the area in a
 * blizzard. Everything inside (flyers too) is slowed and steadily pelted.
 */
export class Whiteout extends Tower {
  private readonly spinner = new THREE.Group();
  private readonly cloud: THREE.Mesh;
  private pelt = 0;
  private swirl = 0;

  constructor() {
    super("whiteout");
    const r = this.root;
    r.add(mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.5, 12), snow(), [0, 0.25, 0]));
    r.add(mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.7, 8), std(0x2f3a48, 0.4), [0, 0.85, 0]));
    // A ring of barrels pointing every which way, spinning like a sprinkler.
    this.spinner.position.y = 1.25;
    const ice = clearIce();
    this.spinner.add(mesh(new THREE.SphereGeometry(0.32, 14, 10), std(0x3ab0ff, 0.3)));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const barrel = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.75, 8), ice, [
        Math.cos(a) * 0.45,
        0.05,
        Math.sin(a) * 0.45,
      ]);
      barrel.rotation.set(0, -a, Math.PI / 2 - 0.25);
      this.spinner.add(barrel);
    }
    r.add(this.spinner);
    // A faint, swirling dome of snow showing the storm's reach.
    this.cloud = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.cloud.scale.y = 0.35;
    r.add(this.cloud);
    shadow(r);
    this.cloud.castShadow = false;
    this.cloud.receiveShadow = false;
  }

  update(ctx: TowerContext): void {
    this.refreshWorldPos();
    const inside = ctx.enemies.filter(
      (e) => e.alive && Math.hypot(e.pos.x - this.worldPos.x, e.pos.z - this.worldPos.z) <= RADIUS,
    );
    const busy = inside.length > 0;
    this.swirl += ((busy ? 14 : 2) - this.swirl) * Math.min(1, ctx.dt * 2);
    this.spinner.rotation.y += this.swirl * ctx.dt;
    const m = this.cloud.material as THREE.MeshBasicMaterial;
    m.opacity += ((busy ? 0.18 : 0.06) - m.opacity) * Math.min(1, ctx.dt * 3);
    this.cloud.rotation.y -= ctx.dt * 0.6;

    // Flurries whirling around the storm's edge.
    if (Math.random() < ctx.dt * (busy ? 30 : 6)) {
      const a = Math.random() * Math.PI * 2;
      const d = RADIUS * (0.4 + Math.random() * 0.6);
      const at = new THREE.Vector3(
        this.worldPos.x + Math.cos(a) * d,
        this.worldPos.y + 0.5 + Math.random() * 2,
        this.worldPos.z + Math.sin(a) * d,
      );
      const tangent = new THREE.Vector3(-Math.sin(a), 0.1, Math.cos(a));
      ctx.particles.spray(at, tangent, 2, 0xffffff, 6, 0.1, 0.4);
    }
    if (!busy) return;

    for (const e of inside) {
      e.applySlow(SLOW, 0.4);
      e.damage(DPS * ctx.dt);
    }
    // Every so often, a visible snowball at someone in the storm.
    this.pelt -= ctx.dt;
    if (this.pelt <= 0) {
      this.pelt = PELT_EVERY;
      const e = inside[Math.floor(Math.random() * inside.length)]!;
      const from = this.spinner.getWorldPosition(new THREE.Vector3());
      const to = e.pos.clone();
      to.y += e.stats.flying ? 0 : 0.5;
      // Cosmetic: the storm's damage is the aura above, so these do nothing extra.
      ctx.fire({ from, to, flightTime: 0.35, damage: 0, splash: 0, look: "pellet" });
    }
  }
}
