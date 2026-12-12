import * as THREE from "three";

const BLACK = 0x252b3a;
const WHITE = 0xf7f7f2;
const ORANGE = 0xff7a1a;
const BEAK = 0xf2a024;

const WALK_SPEED = 3.2;
const TURN_SPEED = 2.6;

function mat(color: number, roughness = 0.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function blob(
  color: THREE.Material,
  r: number,
  pos: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), color);
  m.position.set(...pos);
  m.scale.set(...scale);
  return m;
}

export interface PenguinOptions {
  /** Bandanna color. */
  band?: number;
  scale?: number;
}

export interface WalkInput {
  forward: number; // -1..1
  turn: number; // -1..1, positive = turn right
}

/** A battle-ready penguin. Lives in the iceberg's local frame and faces +Z. */
export class Penguin {
  readonly root = new THREE.Group();
  /** Position on the deck in the berg's local frame. */
  readonly local = new THREE.Vector3();
  yaw = 0;

  private readonly body = new THREE.Group();
  private readonly flipperL = new THREE.Group();
  private readonly flipperR = new THREE.Group();
  private readonly footL: THREE.Mesh;
  private readonly footR: THREE.Mesh;
  private readonly tails: THREE.Group[] = [];
  private walkPhase = 0;
  private walkAmount = 0;
  private grip = 0;
  /** 0 = standing, 1 = belly-sliding. */
  slide = 0;
  /** Leaning back (radians), e.g. resting against a crag on the title screen. */
  lean = 0;
  private readonly openEyes: THREE.Object3D[] = [];
  private readonly closedEyes: THREE.Object3D[] = [];

  constructor(opts: PenguinOptions = {}) {
    const black = mat(BLACK, 0.45);
    const white = mat(WHITE, 0.7);
    const orange = mat(ORANGE, 0.8);
    const band = mat(opts.band ?? ORANGE, 0.8);
    const beak = mat(BEAK, 0.4);

    this.root.add(this.body);
    const b = this.body;
    b.add(blob(black, 1, [0, 0.65, 0], [0.46, 0.62, 0.42]));
    b.add(blob(white, 1, [0, 0.6, 0.12], [0.38, 0.5, 0.33]));
    b.add(blob(black, 0.3, [0, 1.27, 0.02]));
    const lidMat = mat(0xe8eef4, 0.6);
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      eye.add(blob(white, 0.085, [s * 0.1, 1.31, 0.24]));
      eye.add(blob(mat(0x0a0a0a, 0.2), 0.045, [s * 0.105, 1.31, 0.31]));
      eye.add(blob(mat(0xffffff, 0.1), 0.014, [s * 0.105 + 0.015, 1.33, 0.35]));
      b.add(eye);
      this.openEyes.push(eye);
      // Closed: a sleepy little curve where the eye was.
      const lid = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI), lidMat);
      lid.position.set(s * 0.1, 1.315, 0.305);
      lid.rotation.set(-0.25, s * 0.35, Math.PI);
      lid.visible = false;
      b.add(lid);
      this.closedEyes.push(lid);
    }
    const beakMesh = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 10), beak);
    beakMesh.rotation.x = Math.PI / 2;
    beakMesh.position.set(0, 1.22, 0.38);
    b.add(beakMesh);

    // Flippers pivot at the shoulder.
    for (const [g, s] of [
      [this.flipperL, 1],
      [this.flipperR, -1],
    ] as const) {
      g.position.set(s * 0.4, 0.98, 0);
      const f = blob(black, 1, [s * 0.06, -0.32, 0], [0.08, 0.36, 0.17]);
      f.rotation.z = s * 0.15;
      g.add(f);
      b.add(g);
    }

    this.footL = blob(orange, 1, [0.16, 0.04, 0.14], [0.12, 0.045, 0.2]);
    this.footR = blob(orange, 1, [-0.16, 0.04, 0.14], [0.12, 0.045, 0.2]);
    this.root.add(this.footL, this.footR);

    this.buildBandanna(band);
    this.root.scale.setScalar(opts.scale ?? 1);
    this.root.rotation.order = "YXZ";

    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }

  private buildBandanna(cloth: THREE.Material): void {
    // Band wrapped around the forehead, tilted slightly.
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.055, 8, 28), cloth);
    band.rotation.x = Math.PI / 2 - 0.25;
    band.position.set(0, 1.39, 0.0);
    band.scale.set(1.02, 1.0, 1.6);
    this.body.add(band);

    // White polka dots on the band.
    const dot = mat(WHITE, 0.8);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const d = blob(dot, 0.018, [Math.sin(a) * 0.335, 0, Math.cos(a) * 0.335]);
      const holder = new THREE.Group();
      holder.position.set(0, 1.39 + Math.cos(a) * 0.072, 0);
      holder.add(d);
      this.body.add(holder);
    }

    // Knot and fluttering tails at the back.
    const knot = blob(cloth, 0.075, [0, 1.36, -0.31], [1.2, 0.9, 0.8]);
    this.body.add(knot);
    for (const s of [-1, 1]) {
      const tail = new THREE.Group();
      tail.position.set(s * 0.04, 1.36, -0.33);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.34), cloth);
      strip.position.z = -0.17;
      tail.add(strip);
      tail.rotation.set(-0.7, s * 0.35, 0);
      this.tails.push(tail);
      this.body.add(tail);
    }
  }

  walk(dt: number, input: WalkInput): void {
    this.yaw -= input.turn * TURN_SPEED * dt;
    const step = input.forward * WALK_SPEED * dt;
    this.local.x += Math.sin(this.yaw) * step;
    this.local.z += Math.cos(this.yaw) * step;
    const moving = Math.min(1, Math.abs(input.forward) + Math.abs(input.turn) * 0.5);
    this.walkAmount += (moving - this.walkAmount) * Math.min(1, dt * 10);
  }

  setEyesClosed(closed: boolean): void {
    for (const e of this.openEyes) e.visible = !closed;
    for (const e of this.closedEyes) e.visible = closed;
  }

  /** Walk (or slide) toward a deck spot. Returns true once there. */
  steerTo(dt: number, target: THREE.Vector3, speed: number): boolean {
    const dx = target.x - this.local.x;
    const dz = target.z - this.local.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) {
      this.walkAmount += (0 - this.walkAmount) * Math.min(1, dt * 10);
      return true;
    }
    const step = Math.min(d, speed * dt);
    this.local.x += (dx / d) * step;
    this.local.z += (dz / d) * step;
    this.faceToward(dt, Math.atan2(dx, dz));
    this.walkAmount += (1 - this.walkAmount) * Math.min(1, dt * 10);
    return false;
  }

  /**
   * Walk to `target` (berg-local), detouring around a round obstacle centered at
   * `obstacle`, then settle there facing `yaw`. Returns true once in place.
   */
  approach(
    dt: number,
    target: THREE.Vector3,
    yaw: number,
    obstacle: THREE.Vector3,
    radius: number,
    speed: number,
  ): boolean {
    if (Math.hypot(target.x - this.local.x, target.z - this.local.z) < 0.2) {
      this.settleAt(dt, target, yaw);
      return true;
    }
    const ax = this.local.x;
    const az = this.local.z;
    const abx = target.x - ax;
    const abz = target.z - az;
    const len = Math.hypot(abx, abz);
    // Closest point on the straight path to the obstacle's center.
    const u = THREE.MathUtils.clamp(
      ((obstacle.x - ax) * abx + (obstacle.z - az) * abz) / (len * len),
      0,
      1,
    );
    const blocked =
      u > 0 &&
      u < 1 &&
      Math.hypot(ax + abx * u - obstacle.x, az + abz * u - obstacle.z) < radius * 0.85;
    let goal = target;
    if (blocked) {
      // Step out to the side of the obstacle we're already on.
      const px = -abz / len;
      const pz = abx / len;
      const side = (ax - obstacle.x) * px + (az - obstacle.z) * pz >= 0 ? 1 : -1;
      const r = radius + 0.4;
      goal = new THREE.Vector3(obstacle.x + px * side * r, target.y, obstacle.z + pz * side * r);
    }
    this.steerTo(dt, goal, speed);
    return false;
  }

  faceToward(dt: number, yaw: number): void {
    const d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += d * Math.min(1, dt * 10);
  }

  /** Glide toward a spot and face a direction (e.g. taking the helm). */
  settleAt(dt: number, target: THREE.Vector3, yaw: number): void {
    const k = Math.min(1, dt * 8);
    this.local.x += (target.x - this.local.x) * k;
    this.local.z += (target.z - this.local.z) * k;
    let d = yaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * k;
    this.walkAmount += (0 - this.walkAmount) * k;
  }

  /** Update the model pose. `wind` is apparent wind speed for the bandanna tails. */
  animate(dt: number, t: number, gripping: boolean, wind: number): void {
    this.root.position.copy(this.local);
    this.root.rotation.y = this.yaw;
    // Belly slide: tip forward onto the belly, flippers swept back.
    this.root.rotation.x = this.slide * 1.35 - this.lean;
    this.root.position.y += this.slide * 0.35 * this.root.scale.y;
    // Lying back pivots at the feet; lift a little so the back rests on the snow.
    this.root.position.y += Math.max(0, Math.sin(this.lean)) * 0.32 * this.root.scale.y;

    this.walkPhase += dt * 11 * this.walkAmount;
    const w = this.walkAmount;
    const s = Math.sin(this.walkPhase);
    this.body.rotation.z = s * 0.14 * w;
    this.body.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.05 * w + Math.sin(t * 2) * 0.008;
    this.footL.position.z = 0.14 + s * 0.14 * w;
    this.footR.position.z = 0.14 - s * 0.14 * w;
    this.footL.position.y = 0.04 + Math.max(0, s) * 0.06 * w;
    this.footR.position.y = 0.04 + Math.max(0, -s) * 0.06 * w;

    this.grip += ((gripping ? 1 : 0) - this.grip) * Math.min(1, dt * 6);
    const flap = 0.25 * w + Math.sin(t * 1.5) * 0.03;
    this.flipperL.rotation.set(-1.3 * this.grip, 0, flap + 0.35 * this.grip);
    this.flipperR.rotation.set(-1.3 * this.grip, 0, -flap - 0.35 * this.grip);

    const flutter = 0.15 + Math.min(1, wind / 4) * 0.5;
    this.tails.forEach((tail, i) => {
      const ph = t * (6 + wind) + i * 1.7;
      tail.rotation.x = -0.9 + flutter * 0.9 + Math.sin(ph) * 0.15 * flutter;
      tail.rotation.z = Math.sin(ph * 0.7) * 0.25 * flutter;
    });
  }
}
