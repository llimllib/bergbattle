import * as THREE from "three";
import { waveHeight } from "./waves";

const MAX = 500;
const GRAVITY = 14;

/** Pooled particle bursts: snow puffs, ice shards, water splashes. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: THREE.Vector3[] = [];
  private readonly vel: THREE.Vector3[] = [];
  private readonly life = new Float32Array(MAX);
  private readonly age = new Float32Array(MAX);
  private readonly size = new Float32Array(MAX);
  private next = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor() {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, flatShading: true });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) {
      this.pos.push(new THREE.Vector3());
      this.vel.push(new THREE.Vector3());
      this.age[i] = 1;
      this.life[i] = 1;
      this.mesh.setColorAt(i, this.color.set(0xffffff));
    }
  }

  burst(at: THREE.Vector3, count: number, color: number, speed: number, size: number): void {
    this.color.set(color);
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      this.pos[i]!.copy(at);
      const a = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 0.8;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.vel[i]!.set(Math.cos(a) * s, up * speed, Math.sin(a) * s);
      this.age[i] = 0;
      this.life[i] = 0.5 + Math.random() * 0.6;
      this.size[i] = size * (0.5 + Math.random() * 0.7);
      this.mesh.setColorAt(i, this.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** Emit particles in a cone around `dir` (world, needn't be normalized). */
  spray(
    at: THREE.Vector3,
    dir: THREE.Vector3,
    count: number,
    color: number,
    speed: number,
    size: number,
    spread: number,
  ): void {
    this.color.set(color);
    const d = dir.clone().normalize();
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      this.pos[i]!.copy(at);
      const s = speed * (0.6 + Math.random() * 0.4);
      this.vel[i]!.set(
        d.x + (Math.random() - 0.5) * spread,
        d.y + (Math.random() - 0.5) * spread + 0.25,
        d.z + (Math.random() - 0.5) * spread,
      ).multiplyScalar(s);
      this.age[i] = 0;
      this.life[i] = 0.4 + Math.random() * 0.5;
      this.size[i] = size * (0.5 + Math.random() * 0.7);
      this.mesh.setColorAt(i, this.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, t: number): void {
    for (let i = 0; i < MAX; i++) {
      const a = (this.age[i]! += dt) / this.life[i]!;
      const p = this.pos[i]!;
      if (a < 1) {
        const v = this.vel[i]!;
        v.y -= GRAVITY * dt;
        p.addScaledVector(v, dt);
        const floor = waveHeight(p.x, p.z, t);
        if (p.y < floor) this.age[i] = this.life[i]!;
      }
      this.dummy.position.copy(p);
      this.dummy.scale.setScalar(a >= 1 ? 0.0001 : this.size[i]! * (1 - a * a));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
