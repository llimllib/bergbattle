import * as THREE from "three";
import type { Enemy } from "../enemies";
import {
  Tower,
  type TowerContext,
  clearIce,
  mesh,
  orange,
  pickTarget,
  shadow,
  snow,
  std,
} from "./base";

const RANGE = 20;
const MIN_DPS = 0.5;
const MAX_DPS = 7;
const HEAT_UP = 4; // seconds on one target to reach full power

/**
 * A huge polished ice lens that focuses sunlight into a beam. Damage ramps up the
 * longer it stays on the same target. (Yes, an ice lens. It works. Ask any physicist.)
 */
export class IceLens extends Tower {
  private readonly head = new THREE.Group();
  private readonly beam: THREE.Mesh;
  private readonly focus = new THREE.Object3D();
  private target: Enemy | null = null;
  private heat = 0;

  constructor() {
    super("lens");
    const r = this.root;
    r.add(mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.4, 10), snow(), [0, 0.2, 0]));
    const wood = std(0x8a5a32);
    for (const s of [-1, 1])
      r.add(mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), wood, [s * 0.65, 1.0, 0]));
    this.head.position.y = 1.55;
    r.add(this.head);
    const lens = mesh(new THREE.SphereGeometry(0.6, 20, 12), clearIce());
    lens.scale.set(1, 1, 0.25);
    this.head.add(lens);
    this.head.add(mesh(new THREE.TorusGeometry(0.6, 0.06, 8, 24), orange()));
    this.focus.position.z = 0.2;
    this.head.add(this.focus);

    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.18, 1, 8, 1, true)
        .translate(0, 0.5, 0)
        .rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfff2b0,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.beam.visible = false;
    this.focus.add(this.beam);
    shadow(r);
  }

  update(ctx: TowerContext): void {
    this.refreshWorldPos();
    if (!this.target?.alive || this.target.pos.distanceTo(this.worldPos) > RANGE + 1) {
      const next = pickTarget(ctx.enemies, this.worldPos, RANGE);
      if (next !== this.target) this.heat = 0;
      this.target = next;
    }
    const e = this.target;
    this.beam.visible = !!e;
    if (!e) {
      this.head.rotation.y += ctx.dt * 0.3;
      return;
    }
    // Aim the whole lens head at the target (world -> root-local).
    const aim = e.pos.clone();
    aim.y += e.stats.flying ? 0 : 0.6;
    this.head.lookAt(aim);

    this.heat = Math.min(HEAT_UP, this.heat + ctx.dt);
    const k = this.heat / HEAT_UP;
    e.damage((MIN_DPS + (MAX_DPS - MIN_DPS) * k * k) * ctx.dt);

    const from = this.focus.getWorldPosition(new THREE.Vector3());
    const len = from.distanceTo(aim);
    this.beam.scale.set(0.6 + k * 1.4, 0.6 + k * 1.4, len);
    const m = this.beam.material as THREE.MeshBasicMaterial;
    m.color.setHSL(0.13 - k * 0.1, 1, 0.6 + k * 0.1);
    m.opacity = 0.35 + k * 0.5 + Math.sin(ctx.t * 30) * 0.05;
    if (Math.random() < ctx.dt * (2 + k * 20)) ctx.particles.burst(aim, 2, 0xffd27a, 2, 0.08);
  }
}
