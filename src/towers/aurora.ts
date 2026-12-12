import * as THREE from "three";
import type { Enemy } from "../enemies";
import { Tower, type TowerContext, mesh, pickTarget, shadow, snow, std } from "./base";

const RANGE = 16;
const RELOAD = 1.1;
const DAMAGE = 2;
const JUMPS = 3;
const JUMP_RANGE = 7;
const COLORS = [0x6bffb0, 0x7ad8ff, 0xc28bff];

/** A lantern full of captured aurora that zaps a raider and arcs between its friends. */
export class AuroraLantern extends Tower {
  private readonly orb: THREE.Mesh;
  private readonly glow: THREE.PointLight;
  private readonly tip = new THREE.Object3D();
  private cooldown = 0;
  private flash = 0;

  constructor() {
    super("aurora");
    const r = this.root;
    r.add(mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.4, 10), snow(), [0, 0.2, 0]));
    const iron = std(0x2f3a48, 0.4);
    r.add(mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.3, 8), iron, [0, 1.05, 0]));
    // Lantern cage.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      r.add(
        mesh(new THREE.BoxGeometry(0.05, 0.75, 0.05), iron, [
          Math.cos(a) * 0.32,
          2.05,
          Math.sin(a) * 0.32,
        ]),
      );
    }
    r.add(mesh(new THREE.ConeGeometry(0.45, 0.35, 4), iron, [0, 2.6, 0], [0, Math.PI / 4, 0]));
    r.add(
      mesh(new THREE.CylinderGeometry(0.4, 0.35, 0.1, 4), iron, [0, 1.68, 0], [0, Math.PI / 4, 0]),
    );
    this.orb = mesh(
      new THREE.IcosahedronGeometry(0.26, 1),
      new THREE.MeshStandardMaterial({
        color: 0x9effd0,
        emissive: 0x3dffa0,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.9,
      }),
      [0, 2.05, 0],
    );
    r.add(this.orb);
    this.glow = new THREE.PointLight(0x7affc0, 3, 6, 2);
    this.glow.position.set(0, 2.05, 0);
    r.add(this.glow);
    this.tip.position.set(0, 2.05, 0);
    r.add(this.tip);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.cooldown -= ctx.dt;
    this.flash = Math.max(0, this.flash - ctx.dt * 4);
    const hue = (ctx.t * 0.1) % 1;
    const m = this.orb.material as THREE.MeshStandardMaterial;
    m.emissive.setHSL(0.35 + hue * 0.4, 1, 0.5);
    m.emissiveIntensity = 1.2 + this.flash * 3;
    this.glow.intensity = 2 + this.flash * 8;
    this.orb.rotation.y += ctx.dt;
    if (this.cooldown > 0) return;

    this.refreshWorldPos();
    const first = pickTarget(ctx.enemies, this.worldPos, RANGE);
    if (!first) return;
    this.cooldown = RELOAD;
    this.flash = 1;

    // Chain to the nearest unzapped raiders.
    const chain: Enemy[] = [first];
    let cur = first;
    for (let j = 0; j < JUMPS; j++) {
      let next: Enemy | null = null;
      let bestD = JUMP_RANGE;
      for (const e of ctx.enemies) {
        if (!e.alive || chain.includes(e)) continue;
        const d = e.pos.distanceTo(cur.pos);
        if (d < bestD) {
          bestD = d;
          next = e;
        }
      }
      if (!next) break;
      chain.push(next);
      cur = next;
    }
    const points = [this.tip.getWorldPosition(new THREE.Vector3())];
    chain.forEach((e, i) => {
      e.damage(DAMAGE * (i === 0 ? 1 : 0.75));
      const p = e.pos.clone();
      p.y += e.stats.flying ? 0 : 0.8;
      points.push(p);
      ctx.particles.burst(p, 6, COLORS[i % COLORS.length]!, 3, 0.1);
    });
    ctx.zap(points, COLORS[Math.floor(Math.random() * COLORS.length)]!);
  }
}
