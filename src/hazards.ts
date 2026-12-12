import * as THREE from "three";
import type { Enemy, Lure } from "./enemies";
import { waveHeight } from "./waves";

const SLUSH_LIFE = 7;
const SLUSH_RADIUS = 4;
const SLUSH_SLOW = 0.45;
const SLUSH_DPS = 0.8;

interface Slush {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  age: number;
}

/** Patches of slush on the water that slow and chill anything paddling through. */
export class SlushFields {
  readonly group = new THREE.Group();
  private readonly live: Slush[] = [];
  private readonly geo = new THREE.CircleGeometry(SLUSH_RADIUS, 24).rotateX(-Math.PI / 2);

  spawn(at: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshStandardMaterial({
        color: 0xdff3f0,
        roughness: 0.9,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    );
    // Lumpy edges: a few extra blobs.
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const blob = new THREE.Mesh(this.geo, mesh.material);
      blob.scale.setScalar(0.3 + Math.random() * 0.25);
      blob.position.set(Math.cos(a) * SLUSH_RADIUS * 0.8, 0.01, Math.sin(a) * SLUSH_RADIUS * 0.8);
      mesh.add(blob);
    }
    const pos = at.clone();
    mesh.position.copy(pos);
    this.group.add(mesh);
    this.live.push({ mesh, pos, age: 0 });
  }

  update(dt: number, t: number, enemies: readonly Enemy[]): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i]!;
      s.age += dt;
      const fade = 1 - s.age / SLUSH_LIFE;
      s.mesh.position.y = waveHeight(s.pos.x, s.pos.z, t) + 0.08;
      (s.mesh.material as THREE.MeshStandardMaterial).opacity = 0.8 * Math.min(1, fade * 3);
      s.mesh.scale.setScalar(Math.min(1, s.age * 4));
      for (const e of enemies) {
        if (!e.alive || e.stats.flying) continue;
        if (Math.hypot(e.pos.x - s.pos.x, e.pos.z - s.pos.z) > SLUSH_RADIUS) continue;
        e.applySlow(SLUSH_SLOW, 0.4);
        e.damage(SLUSH_DPS * dt);
      }
      if (fade <= 0) {
        this.group.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.live.splice(i, 1);
      }
    }
  }
}

const DECOY_HP = 25;
const DECOY_LIFE = 30;
const LURE_RANGE = 32;

/** A bobbing fake penguin on a buoy. Raiders nearby chase it instead of the berg. */
export class Decoy implements Lure {
  readonly pos: THREE.Vector3;
  readonly root = new THREE.Group();
  private hp = DECOY_HP;
  private age = 0;

  constructor(at: THREE.Vector3) {
    this.pos = at.clone();
    const red = new THREE.MeshStandardMaterial({ color: 0xd8342a, roughness: 0.6 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.6 });
    const black = new THREE.MeshStandardMaterial({ color: 0x252b3a, roughness: 0.5 });
    const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.5, 12), red);
    buoy.position.y = 0.15;
    this.root.add(buoy);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.15, 12), white);
    stripe.position.y = 0.25;
    this.root.add(stripe);
    // A crude cut-out penguin, convincing enough for a walrus.
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), black);
    body.scale.set(1, 1.4, 0.8);
    body.position.y = 0.9;
    this.root.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), white);
    belly.scale.set(1, 1.3, 0.6);
    belly.position.set(0, 0.85, 0.15);
    this.root.add(belly);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), black);
    head.position.y = 1.55;
    this.root.add(head);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.05, 6, 16),
      new THREE.MeshStandardMaterial({ color: 0xff7a1a }),
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.62;
    this.root.add(band);
    this.root.traverse((o) => (o.castShadow = true));
  }

  get alive(): boolean {
    return this.hp > 0 && this.age < DECOY_LIFE;
  }

  bite(damage: number): void {
    this.hp -= damage;
  }

  update(dt: number, t: number): void {
    this.age += dt;
    this.pos.y = waveHeight(this.pos.x, this.pos.z, t);
    this.root.position.copy(this.pos);
    this.root.rotation.z = Math.sin(t * 2.3) * 0.15;
    this.root.rotation.x = Math.sin(t * 1.7) * 0.1;
    // Sink as it's chewed apart or times out.
    const worn = Math.max(1 - this.hp / DECOY_HP, this.age / DECOY_LIFE);
    this.root.position.y -= worn * worn * 0.8;
  }
}

export class Decoys {
  readonly group = new THREE.Group();
  readonly live: Decoy[] = [];

  spawn(at: THREE.Vector3): Decoy {
    const d = new Decoy(at);
    this.group.add(d.root);
    this.live.push(d);
    return d;
  }

  /** Hook nearby enemies on the closest live decoy. */
  update(dt: number, t: number, enemies: readonly Enemy[]): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const d = this.live[i]!;
      d.update(dt, t);
      if (!d.alive) {
        this.group.remove(d.root);
        this.live.splice(i, 1);
      }
    }
    for (const e of enemies) {
      if (!e.alive || e.stats.flying || e.latched || e.isBeached) {
        e.lure = null;
        continue;
      }
      if (e.lure?.alive) continue;
      let best: Decoy | null = null;
      let bestD = LURE_RANGE;
      for (const d of this.live) {
        const dist = Math.hypot(d.pos.x - e.pos.x, d.pos.z - e.pos.z);
        if (dist < bestD) {
          bestD = dist;
          best = d;
        }
      }
      e.lure = best;
    }
  }
}
