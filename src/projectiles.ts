import * as THREE from "three";
import type { Particles } from "./effects";
import type { Enemy } from "./enemies";
import { TOWER_STATS, type Shot } from "./towers";

const GRAVITY = 18;

interface Projectile {
  mesh: THREE.Mesh;
  shot: Shot;
  vel: THREE.Vector3;
  age: number;
  spin: THREE.Vector3;
}

const snowballGeo = new THREE.SphereGeometry(0.2, 10, 8);
const snowballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
const shardGeo = new THREE.IcosahedronGeometry(0.4, 0);
const shardMat = new THREE.MeshStandardMaterial({
  color: 0xb9e6fb,
  roughness: 0.15,
  emissive: 0x2a7aa0,
  emissiveIntensity: 0.4,
  flatShading: true,
});

/** Ballistic projectiles that land where they were aimed and damage everything nearby. */
export class Projectiles {
  readonly group = new THREE.Group();
  private readonly live: Projectile[] = [];

  constructor(private readonly particles: Particles) {}

  fire(shot: Shot): void {
    const cannon = shot.kind === "cannon";
    const mesh = new THREE.Mesh(cannon ? shardGeo : snowballGeo, cannon ? shardMat : snowballMat);
    mesh.castShadow = true;
    mesh.position.copy(shot.from);
    const T = shot.flightTime;
    const vel = shot.to.clone().sub(shot.from).divideScalar(T);
    vel.y += 0.5 * GRAVITY * T;
    this.group.add(mesh);
    this.live.push({
      mesh,
      shot,
      vel,
      age: 0,
      spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(8),
    });
    this.particles.burst(shot.from, cannon ? 10 : 4, 0xffffff, cannon ? 4 : 2, cannon ? 0.18 : 0.1);
  }

  /** Advance projectiles; returns enemies killed this frame. */
  update(dt: number, enemies: readonly Enemy[]): Enemy[] {
    const killed: Enemy[] = [];
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i]!;
      p.age += dt;
      p.vel.y -= GRAVITY * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      if (p.age < p.shot.flightTime) continue;

      const at = p.mesh.position;
      const stats = TOWER_STATS[p.shot.kind];
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
        if (d <= stats.splash + e.stats.radius * 0.5) {
          e.damage(stats.damage);
          if (!e.alive) killed.push(e);
        }
      }
      const cannon = p.shot.kind === "cannon";
      this.particles.burst(at, cannon ? 30 : 10, 0xffffff, cannon ? 7 : 4, cannon ? 0.25 : 0.14);
      if (cannon) this.particles.burst(at, 14, 0x9fdcf5, 6, 0.22);
      this.group.remove(p.mesh);
      this.live.splice(i, 1);
    }
    return killed;
  }
}
