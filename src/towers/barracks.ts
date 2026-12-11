import * as THREE from "three";
import type { Enemy } from "../enemies";
import { DECK_Y } from "../iceberg";
import { Penguin } from "../penguin";
import { Tower, type TowerContext, mesh, orange, shadow, snow, std } from "./base";

const MAX_TROOPS = 3;
const TRAIN_TIME = 8;
const SLIDE_SPEED = 6;
const WALK_SPEED = 2;
const THROW_RANGE = 10;
const THROW_RELOAD = 0.8;
/** Troops respond to raiders latched on, or this close to the hull. */
const ALERT_DISTANCE = 7;

interface Troop {
  penguin: Penguin;
  target: Enemy | null;
  cooldown: number;
  /** Offset from the fort where this troop idles. */
  post: THREE.Vector3;
}

/** A snow fort that trains penguin troops to defend the edges of the berg. */
export class SnowFortBarracks extends Tower {
  private readonly troops: Troop[] = [];
  private trainTimer = 0;
  private parent: THREE.Object3D | null = null;
  private readonly flag: THREE.Mesh;

  constructor() {
    super("barracks");
    const r = this.root;
    const s = snow();
    // Crenellated walls with a gate in the front (+Z).
    const H = 0.7;
    const L = 1.9;
    r.add(mesh(new THREE.BoxGeometry(L, H, 0.3), s, [0, H / 2, -L / 2 + 0.15]));
    for (const x of [-1, 1])
      r.add(mesh(new THREE.BoxGeometry(0.3, H, L), s, [x * (L / 2 - 0.15), H / 2, 0]));
    for (const x of [-1, 1])
      r.add(mesh(new THREE.BoxGeometry(0.55, H, 0.3), s, [x * 0.67, H / 2, L / 2 - 0.15]));
    for (let i = 0; i < 4; i++) {
      const t = -L / 2 + 0.2 + (i * (L - 0.4)) / 3;
      r.add(mesh(new THREE.BoxGeometry(0.22, 0.22, 0.32), s, [t, H + 0.11, -L / 2 + 0.15]));
      r.add(mesh(new THREE.BoxGeometry(0.32, 0.22, 0.22), s, [-L / 2 + 0.15, H + 0.11, t]));
      r.add(mesh(new THREE.BoxGeometry(0.32, 0.22, 0.22), s, [L / 2 - 0.15, H + 0.11, t]));
    }
    // Igloo bunkhouse inside.
    r.add(
      mesh(new THREE.SphereGeometry(0.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), s, [0, 0, -0.2]),
    );
    r.add(mesh(new THREE.BoxGeometry(0.3, 0.35, 0.2), std(0x1a2a3a), [0, 0.17, 0.38]));
    // Flagpole with an orange pennant.
    r.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), std(0x8a5a32), [0.7, 0.9, -0.7]));
    this.flag = mesh(new THREE.PlaneGeometry(0.6, 0.35), orange(), [1.0, 1.6, -0.7]);
    (this.flag.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    r.add(this.flag);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.flag.rotation.y = Math.sin(ctx.t * 4) * 0.25;
    if (this.troops.length < MAX_TROOPS) {
      this.trainTimer += ctx.dt;
      if (this.trainTimer >= TRAIN_TIME) {
        this.trainTimer = 0;
        this.spawnTroop(ctx);
      }
    }
    for (const troop of this.troops) this.updateTroop(troop, ctx);
  }

  override dispose(): void {
    for (const t of this.troops) this.parent?.remove(t.penguin.root);
    this.troops.length = 0;
  }

  private spawnTroop(ctx: TowerContext): void {
    const p = new Penguin({ band: 0x3d7bd9, scale: 0.55 });
    const i = this.troops.length;
    const post = new THREE.Vector3((i - 1) * 0.7, 0, 1.5);
    p.local.set(this.root.position.x, DECK_Y, this.root.position.z + 0.6);
    p.yaw = 0;
    ctx.berg.root.add(p.root);
    this.parent = ctx.berg.root;
    this.troops.push({ penguin: p, target: null, cooldown: 0, post });
  }

  private pickTarget(ctx: TowerContext, near: THREE.Vector3): Enemy | null {
    const b = ctx.berg.position;
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of ctx.enemies) {
      if (!e.alive) continue;
      const fromBerg = Math.hypot(e.pos.x - b.x, e.pos.z - b.z);
      if (!e.latched && fromBerg > ctx.berg.radius * 1.1 + ALERT_DISTANCE) continue;
      const d = Math.hypot(e.pos.x - near.x, e.pos.z - near.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private updateTroop(troop: Troop, ctx: TowerContext): void {
    const p = troop.penguin;
    const world = p.root.getWorldPosition(new THREE.Vector3());
    if (!troop.target?.alive) troop.target = this.pickTarget(ctx, world);
    troop.cooldown -= ctx.dt;

    const e = troop.target;
    if (!e) {
      // Head back to the fort and stand guard.
      const home = new THREE.Vector3(
        this.root.position.x + troop.post.x,
        DECK_Y,
        this.root.position.z + troop.post.z,
      );
      const arrived = p.steerTo(ctx.dt, home, WALK_SPEED);
      if (arrived) p.faceToward(ctx.dt, 0);
      p.slide += (0 - p.slide) * Math.min(1, ctx.dt * 6);
      ctx.berg.clampToDeck(p.local, 0.4);
      p.animate(ctx.dt, ctx.t, false, 0);
      return;
    }

    // Slide to the edge of the deck nearest the raider.
    const local = ctx.berg.root.worldToLocal(e.pos.clone());
    const th = Math.atan2(local.z, local.x);
    const edge = ctx.berg.radiusAt(th) * 0.95 - 0.7;
    const spot = new THREE.Vector3(Math.cos(th) * edge, DECK_Y, Math.sin(th) * edge);
    const arrived = p.steerTo(ctx.dt, spot, SLIDE_SPEED);
    p.slide += ((arrived ? 0 : 1) - p.slide) * Math.min(1, ctx.dt * 8);
    ctx.berg.clampToDeck(p.local, 0.4);

    const dist = Math.hypot(e.pos.x - world.x, e.pos.z - world.z);
    if (arrived) p.faceToward(ctx.dt, Math.atan2(local.x - p.local.x, local.z - p.local.z));
    if (arrived && dist <= THROW_RANGE && troop.cooldown <= 0) {
      troop.cooldown = THROW_RELOAD;
      const flight = 0.35 + dist / 30;
      const to = e.pos.clone().addScaledVector(e.vel, flight);
      to.y += 0.5;
      ctx.fire({
        from: world.setY(world.y + 0.7),
        to,
        flightTime: flight,
        damage: 1,
        splash: 0.9,
        look: "pellet",
      });
    }
    p.animate(ctx.dt, ctx.t, false, 0);
  }
}
