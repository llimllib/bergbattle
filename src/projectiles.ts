import * as THREE from "three";
import type { Particles } from "./effects";
import type { Enemy } from "./enemies";

const GRAVITY = 18;

export type ShotLook = "snowball" | "shard" | "harpoon" | "pellet";

export interface Shot {
  from: THREE.Vector3;
  to: THREE.Vector3;
  flightTime: number;
  damage: number;
  /** Radius around the impact point that takes damage. */
  splash: number;
  look: ShotLook;
}

interface Projectile {
  mesh: THREE.Object3D;
  shot: Shot;
  vel: THREE.Vector3;
  age: number;
  spin: THREE.Vector3;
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
  return {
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
};

/** Ballistic projectiles that land where they were aimed and damage everything nearby. */
export class Projectiles {
  readonly group = new THREE.Group();
  private readonly live: Projectile[] = [];

  constructor(private readonly particles: Particles) {}

  fire(shot: Shot): void {
    const mesh = MESHES[shot.look]();
    mesh.traverse((o) => (o.castShadow = true));
    mesh.position.copy(shot.from);
    const T = shot.flightTime;
    const vel = shot.to.clone().sub(shot.from).divideScalar(T);
    vel.y += 0.5 * GRAVITY * T;
    this.group.add(mesh);
    const spinning = shot.look === "shard" || shot.look === "snowball";
    this.live.push({
      mesh,
      shot,
      vel,
      age: 0,
      spin: spinning
        ? new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(8)
        : new THREE.Vector3(),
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
      if (p.shot.look === "harpoon") {
        p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      } else {
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
      }
      if (p.age < p.shot.flightTime) continue;

      const at = p.mesh.position;
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
        if (d <= p.shot.splash + e.stats.radius * 0.5) e.damage(p.shot.damage);
      }
      const fx = IMPACT[p.shot.look];
      this.particles.burst(at, fx.count, 0xffffff, fx.speed, fx.size);
      if (fx.ice) this.particles.burst(at, Math.ceil(fx.count / 2), 0x9fdcf5, fx.speed, fx.size);
      this.group.remove(p.mesh);
      this.live.splice(i, 1);
    }
  }
}
