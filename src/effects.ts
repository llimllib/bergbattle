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

interface Bolt {
  line: THREE.Line;
  age: number;
}

/** Short-lived jagged lightning lines (Aurora Lantern). */
export class Bolts {
  readonly group = new THREE.Group();
  private readonly live: Bolt[] = [];

  zap(points: readonly THREE.Vector3[], color: number): void {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      for (let k = 0; k < 6; k++) {
        const p = a.clone().lerp(b, k / 6);
        if (k > 0)
          p.add(
            new THREE.Vector3(
              Math.random() - 0.5,
              Math.random() - 0.5,
              Math.random() - 0.5,
            ).multiplyScalar(0.6),
          );
        pts.push(p);
      }
    }
    pts.push(points[points.length - 1]!.clone());
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending }),
    );
    line.frustumCulled = false;
    this.group.add(line);
    this.live.push({ line, age: 0 });
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i]!;
      b.age += dt;
      (b.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - b.age / 0.3);
      if (b.age > 0.3) {
        this.group.remove(b.line);
        b.line.geometry.dispose();
        (b.line.material as THREE.Material).dispose();
        this.live.splice(i, 1);
      }
    }
  }
}

interface Wave {
  mesh: THREE.Mesh;
  age: number;
  radius: number;
}

/** Expanding rings on the water (Foghorn blasts). */
export class Shockwaves {
  readonly group = new THREE.Group();
  private readonly live: Wave[] = [];
  private readonly geo = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);

  ring(at: THREE.Vector3, radius: number, color: number): void {
    const mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
    );
    mesh.position.copy(at);
    this.group.add(mesh);
    this.live.push({ mesh, age: 0, radius });
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const w = this.live[i]!;
      w.age += dt;
      const a = w.age / 0.6;
      w.mesh.scale.setScalar(0.5 + a * w.radius);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - a));
      if (a >= 1) {
        this.group.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        this.live.splice(i, 1);
      }
    }
  }
}
