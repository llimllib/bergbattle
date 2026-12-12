import * as THREE from "three";
import type { Particles } from "./effects";
import type { Enemy } from "./enemies";
import { Penguin } from "./penguin";

const GRAVITY = 18;

export type ShotLook =
  | "snowball"
  | "shard"
  | "harpoon"
  | "pellet"
  | "freezebomb"
  | "slush"
  | "penguin"
  | "spear"
  | "megaball"
  | "fish"
  | "glacier";

export interface Shot {
  from: THREE.Vector3;
  to: THREE.Vector3;
  flightTime: number;
  damage: number;
  /** Radius around the impact point that takes damage. */
  splash: number;
  look: ShotLook;
  /** Damage everything it passes through instead of exploding at the end. */
  pierce?: boolean;
  /** Extra effect where it lands. */
  onImpact?: ((at: THREE.Vector3) => void) | undefined;
  /** Called for every enemy this shot damages. */
  onHit?: ((e: Enemy) => void) | undefined;
  /** Which weapon fired it (credited for kills, e.g. "fish"). */
  by?: string | undefined;
}

interface Projectile {
  mesh: THREE.Object3D;
  shot: Shot;
  vel: THREE.Vector3;
  age: number;
  spin: THREE.Vector3;
  hit: Set<Enemy>;
}

const MESHES: Record<ShotLook, () => THREE.Object3D> = (() => {
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xb9e6fb,
    roughness: 0.15,
    emissive: 0x2a7aa0,
    emissiveIntensity: 0.4,
    flatShading: true,
  });
  const snowball = new THREE.SphereGeometry(0.2, 10, 8);
  const pellet = new THREE.SphereGeometry(0.12, 8, 6);
  const shard = new THREE.IcosahedronGeometry(0.4, 0);
  const shaft = new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6).rotateX(Math.PI / 2);
  const tip = new THREE.ConeGeometry(0.12, 0.35, 6).rotateX(Math.PI / 2).translate(0, 0, 0.95);
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.4 });
  const freezeMat = new THREE.MeshStandardMaterial({
    color: 0xbff0ff,
    emissive: 0x4ac8ff,
    emissiveIntensity: 1.2,
  });
  const freeze = new THREE.SphereGeometry(0.3, 12, 10);
  const slushMat = new THREE.MeshStandardMaterial({ color: 0xdff3f0, roughness: 0.9 });
  const slush = new THREE.IcosahedronGeometry(0.4, 1);
  const spear = new THREE.ConeGeometry(0.12, 2.4, 6).rotateX(Math.PI / 2);
  const megaball = new THREE.SphereGeometry(0.5, 14, 10);
  const glacier = new THREE.IcosahedronGeometry(0.55, 0);
  const fishBody = new THREE.SphereGeometry(0.25, 12, 8);
  const fishTail = new THREE.ConeGeometry(0.18, 0.25, 4);
  const fishMat = new THREE.MeshStandardMaterial({
    color: 0x9fc3d8,
    roughness: 0.25,
    metalness: 0.4,
  });
  const fishEye = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const flyer = new Penguin({ band: 0xffd23c, scale: 0.45 }).root;
  flyer.rotation.x = 1.3; // belly-first
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x7c8a5a, roughness: 0.6 }),
  );
  helmet.position.y = 1.45;
  flyer.add(helmet);
  return {
    freezebomb: () => new THREE.Mesh(freeze, freezeMat),
    slush: () => new THREE.Mesh(slush, slushMat),
    spear: () => new THREE.Mesh(spear, iceMat),
    megaball: () => new THREE.Mesh(megaball, snowMat),
    glacier: () => new THREE.Mesh(glacier, iceMat),
    fish: () => {
      // A frozen fish, tail and all.
      const g = new THREE.Group();
      const body = new THREE.Mesh(fishBody, fishMat);
      body.scale.set(0.45, 0.6, 1.3);
      g.add(body);
      const tail = new THREE.Mesh(fishTail, fishMat);
      tail.position.z = -0.42;
      tail.rotation.x = -Math.PI / 2;
      tail.scale.set(1, 1, 0.25);
      g.add(tail);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), fishEye);
      eye.position.set(0.1, 0.06, 0.25);
      g.add(eye);
      return g;
    },
    penguin: () => {
      const g = new THREE.Group();
      g.add(flyer.clone());
      return g;
    },
    snowball: () => new THREE.Mesh(snowball, snowMat),
    pellet: () => new THREE.Mesh(pellet, snowMat),
    shard: () => new THREE.Mesh(shard, iceMat),
    harpoon: () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(shaft, iceMat), new THREE.Mesh(tip, tipMat));
      return g;
    },
  };
})();

const IMPACT: Record<ShotLook, { count: number; speed: number; size: number; ice: boolean }> = {
  snowball: { count: 10, speed: 4, size: 0.14, ice: false },
  pellet: { count: 5, speed: 3, size: 0.1, ice: false },
  shard: { count: 30, speed: 7, size: 0.25, ice: true },
  harpoon: { count: 18, speed: 6, size: 0.18, ice: true },
  freezebomb: { count: 20, speed: 5, size: 0.2, ice: true },
  slush: { count: 20, speed: 4, size: 0.22, ice: false },
  penguin: { count: 40, speed: 8, size: 0.25, ice: true },
  spear: { count: 12, speed: 4, size: 0.15, ice: true },
  megaball: { count: 30, speed: 6, size: 0.22, ice: false },
  glacier: { count: 36, speed: 7, size: 0.28, ice: true },
  fish: { count: 16, speed: 5, size: 0.16, ice: true },
};

/** Ballistic projectiles that land where they were aimed and damage everything nearby. */
export class Projectiles {
  readonly group = new THREE.Group();
  private readonly live: Projectile[] = [];
  /** Called wherever a projectile lands (for sound). */
  onLand: ((look: ShotLook, at: THREE.Vector3) => void) | null = null;

  constructor(private readonly particles: Particles) {}

  fire(shot: Shot): void {
    const mesh = MESHES[shot.look]();
    mesh.traverse((o) => (o.castShadow = true));
    mesh.position.copy(shot.from);
    const T = shot.flightTime;
    const vel = shot.to.clone().sub(shot.from).divideScalar(T);
    vel.y += 0.5 * GRAVITY * T;
    this.group.add(mesh);
    const spinning = ["shard", "snowball", "slush", "megaball", "glacier", "fish"].includes(
      shot.look,
    );
    this.live.push({
      mesh,
      shot,
      vel,
      age: 0,
      spin: spinning
        ? new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(8)
        : new THREE.Vector3(),
      hit: new Set(),
    });
    const big = shot.look === "shard" || shot.look === "harpoon";
    this.particles.burst(shot.from, big ? 10 : 3, 0xffffff, big ? 4 : 2, big ? 0.18 : 0.08);
  }

  update(dt: number, enemies: readonly Enemy[]): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i]!;
      p.age += dt;
      p.vel.y -= GRAVITY * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.shot.look === "harpoon" || p.shot.look === "spear") {
        p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      } else if (p.shot.look === "penguin") {
        p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
        p.mesh.rotation.z += dt * 2;
      } else {
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
      }
      const at = p.mesh.position;
      if (p.shot.pierce) {
        // Skewer everything along the way.
        for (const e of enemies) {
          if (!e.alive || p.hit.has(e) || Math.abs(e.pos.y - at.y) > 3) continue;
          if (Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= p.shot.splash + e.stats.radius * 0.5) {
            p.hit.add(e);
            e.damage(p.shot.damage, p.shot.by);
            p.shot.onHit?.(e);
            this.particles.burst(e.pos.clone().setY(e.pos.y + 0.6), 8, 0xbfeaff, 4, 0.12);
          }
        }
      }
      if (p.age < p.shot.flightTime) continue;

      if (!p.shot.pierce) {
        for (const e of enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
          if (d <= p.shot.splash + e.stats.radius * 0.5) {
            e.damage(p.shot.damage, p.shot.by);
            p.shot.onHit?.(e);
          }
        }
      }
      p.shot.onImpact?.(at.clone());
      this.onLand?.(p.shot.look, at);
      const fx = IMPACT[p.shot.look];
      this.particles.burst(at, fx.count, 0xffffff, fx.speed, fx.size);
      if (fx.ice) this.particles.burst(at, Math.ceil(fx.count / 2), 0x9fdcf5, fx.speed, fx.size);
      this.group.remove(p.mesh);
      this.live.splice(i, 1);
    }
  }
}
