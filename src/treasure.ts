import * as THREE from "three";
import { waveHeight } from "./waves";

const COLLECT_MARGIN = 3;

export interface Chest {
  readonly root: THREE.Group;
  readonly pos: THREE.Vector3;
  /** The cosmetic id inside (e.g. "hat:crown"). */
  readonly item: string;
}

/**
 * Treasure chests bobbing in the sea, each holding a hat or headband. Sail the berg
 * over one to haul it aboard. A tall golden light beam makes them easy to spot.
 */
export class Treasure {
  readonly group = new THREE.Group();
  readonly chests: Chest[] = [];

  spawn(at: THREE.Vector3, item: string): void {
    const root = buildChest();
    const pos = at.clone();
    root.position.copy(pos);
    this.group.add(root);
    this.chests.push({ root, pos, item });
  }

  /** Is this item already floating out there? */
  has(item: string): boolean {
    return this.chests.some((c) => c.item === item);
  }

  /** Bob the chests; returns items collected by the berg this frame. */
  update(t: number, bergPos: THREE.Vector3, bergRadius: number): string[] {
    const got: string[] = [];
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const c = this.chests[i]!;
      c.root.position.set(c.pos.x, waveHeight(c.pos.x, c.pos.z, t) - 0.1, c.pos.z);
      c.root.rotation.set(Math.sin(t * 1.7 + i) * 0.12, t * 0.3 + i, Math.sin(t * 1.3 + i) * 0.12);
      const beam = c.root.getObjectByName("beam");
      if (beam)
        (beam as THREE.Mesh).scale.x = (beam as THREE.Mesh).scale.z = 1 + Math.sin(t * 3) * 0.15;
      if (Math.hypot(c.pos.x - bergPos.x, c.pos.z - bergPos.z) < bergRadius + COLLECT_MARGIN) {
        got.push(c.item);
        this.group.remove(c.root);
        this.chests.splice(i, 1);
      }
    }
    return got;
  }
}

function buildChest(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc83c, roughness: 0.3, metalness: 0.7 });
  // A little barrel-raft so the chest floats.
  for (let i = -1; i <= 1; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.2, 8), wood);
    log.rotation.z = Math.PI / 2;
    log.position.set(0, 0.1, i * 0.45);
    g.add(log);
  }
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), wood);
  box.position.y = 0.7;
  g.add(box);
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 1.2, 12, 1, false, 0, Math.PI),
    wood,
  );
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 1.05;
  g.add(lid);
  for (const x of [-0.45, 0.45]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.74, 0.84), gold);
    band.position.set(x, 0.7, 0);
    g.add(band);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.25, 0.08), gold);
  lock.position.set(0, 0.85, 0.42);
  g.add(lock);
  // Glow spilling out and a beam of light to the sky.
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.8 }),
  );
  glow.position.y = 1.1;
  g.add(glow);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.6, 40, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe27a,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beam.name = "beam";
  beam.position.y = 20;
  g.add(beam);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o !== beam && o !== glow) o.castShadow = true;
  });
  return g;
}
