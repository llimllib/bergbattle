import * as THREE from "three";
import type { Iceberg } from "./iceberg";
import { waveHeight } from "./waves";

export type EnemyKind = "raft" | "kayak";

interface EnemyStats {
  hp: number;
  speed: number;
  radius: number;
  /** Berg HP drained per second while latched on. */
  dps: number;
  reward: number;
}

export const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  raft: { hp: 7, speed: 3, radius: 1.6, dps: 2, reward: 3 },
  kayak: { hp: 3, speed: 5.5, radius: 1.1, dps: 1, reward: 1 },
};

export class Enemy {
  readonly root = new THREE.Group();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly stats: EnemyStats;
  hp: number;
  /** Once latched, the enemy rides along with the berg at this local polar position. */
  latched: { angle: number; dist: number } | null = null;
  dying = 0;
  /** Set once the kill reward has been paid out. */
  rewarded = false;
  /** Speed (and latched damage) multiplier from frost; 1 = normal. */
  slow = 1;
  private slowTimer = 0;
  /** While stunned the enemy drifts instead of steering. */
  private stun = 0;
  private hitPulse = 0;
  private readonly frost: THREE.Mesh;
  private readonly model: THREE.Group;
  private readonly paddle: THREE.Object3D | null;
  private readonly hpBar: THREE.Mesh;
  private readonly hpGroup = new THREE.Group();

  constructor(
    readonly kind: EnemyKind,
    at: THREE.Vector3,
  ) {
    this.stats = ENEMY_STATS[kind];
    this.hp = this.stats.hp;
    this.pos.copy(at);
    const built = kind === "raft" ? buildRaft() : buildKayak();
    this.model = built.model;
    this.paddle = built.paddle;
    this.root.add(this.model);

    this.frost = new THREE.Mesh(
      new THREE.RingGeometry(this.stats.radius * 0.6, this.stats.radius * 1.3, 24).rotateX(
        -Math.PI / 2,
      ),
      new THREE.MeshBasicMaterial({
        color: 0xc8f0ff,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    this.frost.position.y = 0.05;
    this.frost.visible = false;
    this.root.add(this.frost);

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x220000, depthTest: false, transparent: true }),
    );
    this.hpBar = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xff4040, depthTest: false, transparent: true }),
    );
    this.hpBar.position.z = 0.001;
    bg.renderOrder = 10;
    this.hpBar.renderOrder = 11;
    this.hpGroup.add(bg, this.hpBar);
    this.hpGroup.position.y = 2.8;
    this.hpGroup.visible = false;
    this.root.add(this.hpGroup);
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  /** Returns true if this hit killed the enemy. */
  damage(n: number): boolean {
    if (!this.alive) return false;
    this.hp -= n;
    this.hitPulse = 1;
    this.hpGroup.visible = true;
    return !this.alive;
  }

  /** Slow to `factor` of normal speed for `seconds`. The strongest active slow wins. */
  applySlow(factor: number, seconds: number): void {
    this.slow = Math.min(this.slow, factor);
    this.slowTimer = Math.max(this.slowTimer, seconds);
  }

  /** Shove the enemy (off the hull if latched) along a world XZ direction. */
  knockback(dirX: number, dirZ: number, impulse: number, stunSeconds: number): void {
    if (!this.alive) return;
    const len = Math.hypot(dirX, dirZ) || 1;
    this.latched = null;
    this.vel.set((dirX / len) * impulse, 0, (dirZ / len) * impulse);
    this.stun = Math.max(this.stun, stunSeconds);
  }

  /** Returns false once fully sunk and ready to be removed. */
  update(dt: number, t: number, berg: Iceberg, camera: THREE.Camera): boolean {
    const surface = waveHeight(this.pos.x, this.pos.z, t);
    if (!this.alive) {
      this.dying += dt;
      this.pos.y = surface - this.dying * 1.5;
      this.root.position.copy(this.pos);
      this.model.rotation.z = Math.min(1.2, this.dying * 1.2);
      this.hpGroup.visible = false;
      return this.dying < 2;
    }

    this.slowTimer -= dt;
    if (this.slowTimer <= 0) this.slow = 1;
    this.frost.visible = this.slow < 1;
    this.stun = Math.max(0, this.stun - dt);

    if (this.stun > 0) {
      this.vel.multiplyScalar(Math.exp(-1.2 * dt));
      this.pos.addScaledVector(this.vel, dt);
    } else if (this.latched) {
      const a = berg.heading + this.latched.angle;
      this.pos.x = berg.position.x + Math.sin(a) * this.latched.dist;
      this.pos.z = berg.position.z + Math.cos(a) * this.latched.dist;
      this.root.rotation.y = a + Math.PI; // face the berg
    } else {
      const dx = berg.position.x - this.pos.x;
      const dz = berg.position.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      // Local polar angle (from +X toward +Z) of our position relative to the berg.
      const worldAngle = Math.atan2(-dx, -dz);
      const localAngle = worldAngle - berg.heading;
      const edge = berg.radiusAt(Math.PI / 2 - localAngle) * 1.08 + this.stats.radius;
      if (d <= edge) {
        this.latched = { angle: localAngle, dist: edge };
        this.vel.set(0, 0, 0);
      } else {
        const desired = new THREE.Vector3(dx / d, 0, dz / d).multiplyScalar(
          this.stats.speed * this.slow,
        );
        this.vel.lerp(desired, 1 - Math.exp(-1.5 * dt));
        this.pos.addScaledVector(this.vel, dt);
        if (this.vel.lengthSq() > 0.01) this.root.rotation.y = Math.atan2(this.vel.x, this.vel.z);
      }
    }
    this.pos.y = surface;
    this.root.position.copy(this.pos);
    this.model.rotation.x = Math.sin(t * 2.1 + this.pos.x) * 0.06;
    this.model.rotation.z = Math.sin(t * 1.7 + this.pos.z) * 0.08;

    if (this.paddle) this.paddle.rotation.z = Math.sin(t * (this.latched ? 3 : 7)) * 0.7;

    this.hitPulse = Math.max(0, this.hitPulse - dt * 6);
    this.model.scale.setScalar(1 + this.hitPulse * 0.15);
    this.hpBar.scale.x = Math.max(0.001, this.hp / this.stats.hp);
    this.hpBar.position.x = -0.8 * (1 - this.hpBar.scale.x);
    this.hpGroup.quaternion.copy(camera.quaternion);
    this.hpGroup.quaternion.premultiply(this.root.quaternion.clone().invert());
    return true;
  }
}

/** Keep enemies from stacking on top of each other. */
export function separate(enemies: Enemy[]): void {
  for (let a = 0; a < enemies.length; a++) {
    const ea = enemies[a]!;
    if (!ea.alive || ea.latched) continue;
    for (let b = a + 1; b < enemies.length; b++) {
      const eb = enemies[b]!;
      if (!eb.alive) continue;
      const dx = eb.pos.x - ea.pos.x;
      const dz = eb.pos.z - ea.pos.z;
      const d = Math.hypot(dx, dz);
      const min = ea.stats.radius + eb.stats.radius;
      if (d < min && d > 1e-4) {
        const push = (min - d) / 2;
        ea.pos.x -= (dx / d) * push;
        ea.pos.z -= (dz / d) * push;
        if (!eb.latched) {
          eb.pos.x += (dx / d) * push;
          eb.pos.z += (dz / d) * push;
        }
      }
    }
  }
}

const std = (color: number, roughness = 0.7) =>
  new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });

function blob(
  m: THREE.Material,
  r: number,
  p: [number, number, number],
  s: [number, number, number] = [1, 1, 1],
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m);
  mesh.position.set(...p);
  mesh.scale.set(...s);
  return mesh;
}

function shadowed(g: THREE.Group): THREE.Group {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}

/** A walrus raider on a driftwood raft with a tattered sail. Faces +Z. */
function buildRaft(): { model: THREE.Group; paddle: THREE.Object3D | null } {
  const g = new THREE.Group();
  const wood = std(0x7a5232);
  const darkWood = std(0x5a3a22);
  for (let i = -2; i <= 2; i++) {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 3.2, 7),
      i % 2 ? wood : darkWood,
    );
    log.rotation.x = Math.PI / 2;
    log.position.set(i * 0.42, 0.1, (i % 2) * 0.15);
    g.add(log);
  }
  for (const z of [-1, 1]) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.25), darkWood);
    tie.position.set(0, 0.32, z);
    g.add(tie);
  }

  // Walrus: hefty brown body, whiskered snout, ivory tusks.
  const hide = std(0x9a6a4a, 0.85);
  const walrus = new THREE.Group();
  walrus.add(blob(hide, 1, [0, 0.85, -0.2], [0.75, 0.62, 0.95]));
  walrus.add(blob(hide, 0.42, [0, 1.35, 0.55]));
  walrus.add(blob(std(0xb88a68), 0.26, [0, 1.2, 0.88], [1.3, 0.8, 0.8]));
  for (const s of [-1, 1]) {
    walrus.add(blob(std(0x111111, 0.3), 0.05, [s * 0.17, 1.5, 0.86]));
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.6, 6), std(0xf4ecd8, 0.4));
    tusk.position.set(s * 0.12, 0.88, 1.0);
    tusk.rotation.x = Math.PI + 0.25;
    walrus.add(tusk);
    walrus.add(blob(hide, 1, [s * 0.65, 0.55, 0.3], [0.18, 0.1, 0.4]));
  }
  // A pirate-ish red cap so they read as raiders.
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.45, 8), std(0xb02a2a));
  cap.position.set(0, 1.85, 0.45);
  cap.rotation.x = -0.3;
  walrus.add(cap);
  g.add(walrus);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3, 6), darkWood);
  mast.position.set(0, 1.6, -1.1);
  g.add(mast);
  const sail = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6, 4, 4),
    new THREE.MeshStandardMaterial({ color: 0xd9ccb0, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  const sp = sail.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.cos(sp.getX(i) * 1.6) * 0.25);
  sail.geometry.computeVertexNormals();
  sail.position.set(0, 2.1, -1.0);
  g.add(sail);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), std(0x111111));
  (flag.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  flag.position.set(0, 3.0, -1.35);
  flag.rotation.y = Math.PI / 2;
  g.add(flag);
  return { model: shadowed(g), paddle: null };
}

/** A grey seal paddling a red kayak. Faces +Z. */
function buildKayak(): { model: THREE.Group; paddle: THREE.Object3D | null } {
  const g = new THREE.Group();
  const hull = blob(std(0xd23a2a, 0.5), 1, [0, 0.15, 0], [0.45, 0.25, 1.6]);
  g.add(hull);
  g.add(blob(std(0x222222), 1, [0, 0.33, 0], [0.3, 0.05, 0.45]));
  const fur = std(0x8d96a0, 0.6);
  g.add(blob(fur, 1, [0, 0.65, 0], [0.32, 0.45, 0.3]));
  g.add(blob(fur, 0.26, [0, 1.15, 0.08]));
  g.add(blob(std(0xb7c0c8), 0.13, [0, 1.1, 0.3], [1, 0.8, 1]));
  for (const s of [-1, 1]) g.add(blob(std(0x050505, 0.2), 0.06, [s * 0.11, 1.22, 0.27]));
  g.add(blob(std(0x050505, 0.3), 0.04, [0, 1.13, 0.43]));
  // Bandit mask: these seals mean business too.
  const mask = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 6, 18), std(0x1d1d6b));
  mask.position.set(0, 1.21, 0.05);
  mask.rotation.x = Math.PI / 2;
  g.add(mask);

  const paddle = new THREE.Group();
  paddle.position.set(0, 0.75, 0.2);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), std(0xc9a06a));
  shaft.rotation.z = Math.PI / 2;
  paddle.add(shaft);
  for (const s of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 0.22), std(0xffcc33));
    blade.position.x = s * 1.1;
    paddle.add(blade);
  }
  g.add(paddle);
  return { model: shadowed(g), paddle };
}
