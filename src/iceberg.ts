import * as THREE from "three";
import { Deck } from "./deck";
import { waveHeight } from "./waves";

/** Height of the walkable deck above the berg's waterline (local y). */
export const DECK_Y = 2.4;
const BASE_RADIUS = 11;
const SEGMENTS = 32;

// Handling: the berg is a heavy base you reposition, not a race car.
const MAX_SPEED = 3.5; // units/s
const ACCEL = 0.35; // units/s²
const MAX_TURN_RATE = 0.14; // rad/s at full rudder and full speed
const THROTTLE_RATE = 0.5; // throttle units per second while held
const RUDDER_RATE = 0.8;

const ICE_TOP = new THREE.Color(0xf4f8fc);
const ICE_SIDE = new THREE.Color(0x9fd3ea);
const ICE_DEEP = new THREE.Color(0x2d74a3);

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothTo(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export interface HelmInput {
  throttle: number; // -1..1 (change request)
  steer: number; // -1..1 (change request)
  allStop: boolean;
}

export class Iceberg {
  readonly root = new THREE.Group();
  /** Outline radius per segment, used to keep walkers on deck. */
  private readonly radii: number[] = [];

  readonly position = new THREE.Vector3();
  heading = 0;
  speed = 0;
  yawRate = 0;
  /** Persistent controls, like a ship's telegraph and wheel. */
  throttle = 0; // -0.5..1
  rudder = 0; // -1..1

  private bob = 0;
  private pitch = 0;
  private roll = 0;

  private readonly helmWheel: THREE.Group;
  private readonly lever: THREE.Object3D;
  private readonly paddle: THREE.Group;
  /** Where the penguin stands to steer (local). */
  readonly helmStand = new THREE.Vector3();
  /** Location of the helm pedestal (local), for collision. */
  readonly helmPos = new THREE.Vector3();
  readonly deck: Deck;
  /** Rim crags (berg-local base position, height, base radius). */
  readonly crags: { pos: THREE.Vector3; height: number; radius: number }[] = [];
  private deckOutline: THREE.Vector3[] = [];

  constructor(seed = 7) {
    const rand = mulberry32(seed);
    for (let i = 0; i < SEGMENTS; i++) {
      const th = (i / SEGMENTS) * Math.PI * 2;
      const r =
        BASE_RADIUS *
        (1 + 0.07 * Math.sin(3 * th + 1) + 0.05 * Math.sin(5 * th + 2) + (rand() - 0.5) * 0.06);
      this.radii.push(r);
    }

    const body = new THREE.Mesh(this.buildGeometry(rand), iceMaterial());
    body.castShadow = true;
    body.receiveShadow = true;
    this.root.add(body);
    this.deck = new Deck(this.deckOutline, DECK_Y);
    this.root.add(this.deck.group);
    this.addCrags(rand);

    const back = this.radiusAt(-Math.PI / 2);
    this.helmPos.set(0, DECK_Y, -back * 0.45);
    this.helmStand.set(0, DECK_Y, this.helmPos.z - 1.1);
    const helm = buildHelm();
    helm.group.position.copy(this.helmPos);
    this.root.add(helm.group);
    this.helmWheel = helm.wheel;
    this.lever = helm.lever;

    this.paddle = buildPaddlewheel();
    const paddleMount = new THREE.Group();
    paddleMount.position.set(0, 0, -back - 0.9);
    paddleMount.add(this.paddle);
    paddleMount.add(buildPaddleStruts());
    this.root.add(paddleMount);
  }

  get radius(): number {
    return BASE_RADIUS;
  }

  /** Outline radius at local polar angle `th` (measured from +X toward +Z). */
  radiusAt(th: number): number {
    const u = ((((th / (Math.PI * 2)) % 1) + 1) % 1) * SEGMENTS;
    const i = Math.floor(u);
    const f = u - i;
    const a = this.radii[i % SEGMENTS] ?? BASE_RADIUS;
    const b = this.radii[(i + 1) % SEGMENTS] ?? BASE_RADIUS;
    return a + (b - a) * f;
  }

  /** Clamp a local deck position so walkers stay on top of the berg. */
  clampToDeck(p: THREE.Vector3, margin: number): void {
    const th = Math.atan2(p.z, p.x);
    const max = this.radiusAt(th) * 0.95 - margin;
    const r = Math.hypot(p.x, p.z);
    if (r > max) {
      p.x *= max / r;
      p.z *= max / r;
    }
  }

  get forward(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
  }

  update(dt: number, t: number, helm: HelmInput | null): void {
    if (helm) {
      if (helm.allStop) {
        this.throttle = 0;
        this.rudder = 0;
      }
      this.throttle = THREE.MathUtils.clamp(
        this.throttle + helm.throttle * THROTTLE_RATE * dt,
        -0.5,
        1,
      );
      this.rudder = THREE.MathUtils.clamp(this.rudder + helm.steer * RUDDER_RATE * dt, -1, 1);
      // Snap tiny values to zero so it's easy to center.
      if (helm.throttle === 0 && Math.abs(this.throttle) < 0.04) this.throttle = 0;
      if (helm.steer === 0 && Math.abs(this.rudder) < 0.04) this.rudder = 0;
    }

    // Heavy, slow response.
    const targetSpeed = this.throttle * MAX_SPEED;
    const dv = THREE.MathUtils.clamp(targetSpeed - this.speed, -ACCEL * dt, ACCEL * dt);
    this.speed += dv;
    const steerAuthority = 0.25 + 0.75 * Math.min(1, Math.abs(this.speed) / MAX_SPEED);
    const targetYaw = -this.rudder * MAX_TURN_RATE * steerAuthority * Math.sign(this.speed || 1);
    this.yawRate = smoothTo(this.yawRate, targetYaw, 0.6, dt);
    this.heading += this.yawRate * dt;

    const fwd = this.forward;
    this.position.addScaledVector(fwd, this.speed * dt);

    // Buoyancy: sample the waves around the hull and settle toward them slowly.
    const L = 9;
    const px = this.position.x;
    const pz = this.position.z;
    const rx = fwd.z;
    const rz = -fwd.x; // local +X in world
    const hC = waveHeight(px, pz, t);
    const hF = waveHeight(px + fwd.x * L, pz + fwd.z * L, t);
    const hB = waveHeight(px - fwd.x * L, pz - fwd.z * L, t);
    const hR = waveHeight(px + rx * L, pz + rz * L, t);
    const hL = waveHeight(px - rx * L, pz - rz * L, t);
    const avg = (hC * 2 + hF + hB + hR + hL) / 6;
    this.bob = smoothTo(this.bob, avg * 0.8, 2, dt);
    this.pitch = smoothTo(this.pitch, -Math.atan2(hF - hB, 2 * L) * 0.6, 1.5, dt);
    this.roll = smoothTo(this.roll, Math.atan2(hR - hL, 2 * L) * 0.6, 1.5, dt);

    this.root.position.set(px, this.bob, pz);
    this.root.rotation.set(this.pitch, this.heading, this.roll, "YXZ");

    // Animate the controls and drive.
    this.helmWheel.rotation.z = this.rudder * Math.PI * 2.5;
    this.lever.rotation.x = -this.throttle * 0.8;
    this.paddle.rotation.x += (this.speed / 1.6) * dt;
  }

  private buildGeometry(rand: () => number): THREE.BufferGeometry {
    const pos: number[] = [];
    const col: number[] = [];
    const ring = (scale: number, y: number, jit: number) =>
      this.radii.map((r, i) => {
        const th = (i / SEGMENTS) * Math.PI * 2;
        const rr = r * scale * (1 + (rand() - 0.5) * jit);
        return new THREE.Vector3(
          Math.cos(th) * rr,
          y + (rand() - 0.5) * jit * 2,
          Math.sin(th) * rr,
        );
      });

    const colorFor = (y: number, top: boolean): THREE.Color => {
      if (top) return ICE_TOP.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.03);
      const t = THREE.MathUtils.clamp((DECK_Y - y) / 9, 0, 1);
      return ICE_SIDE.clone()
        .lerp(ICE_DEEP, t)
        .offsetHSL(0, 0, (rand() - 0.5) * 0.06);
    };

    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, top = false) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      const cc = colorFor((a.y + b.y + c.y) / 3, top);
      for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b);
    };

    // Concentric rings: flat snowy deck, a lip, then sloping ice sides that bulge underwater.
    const deck = [ring(0.35, DECK_Y, 0.15), ring(0.7, DECK_Y, 0.08), ring(0.96, DECK_Y, 0.02)];
    const sides = [
      deck[2]!,
      ring(1.0, DECK_Y - 0.4, 0.04),
      ring(1.04, DECK_Y - 1.5, 0.1),
      ring(1.08, 0.0, 0.08),
      ring(1.14, -1.8, 0.1),
      ring(1.12, -5, 0.12),
      ring(0.7, -8.5, 0.15),
    ];
    // Flatten the deck rings exactly so the penguin stands on a level surface.
    for (const r of deck) for (const v of r) v.y = DECK_Y;

    // The walkable top is a separate, more detailed mesh (see deck.ts).
    this.deckOutline = deck[2]!;
    const n = SEGMENTS;

    const stitch = (a: THREE.Vector3[], b: THREE.Vector3[], top: boolean) => {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        tri(a[i]!, a[j]!, b[i]!, top);
        tri(a[j]!, b[j]!, b[i]!, top);
      }
    };
    for (let k = 0; k < sides.length - 1; k++) stitch(sides[k]!, sides[k + 1]!, false);
    const bottom = sides[sides.length - 1]!;
    const bc = new THREE.Vector3(0, -10, 0);
    for (let i = 0; i < n; i++) tri(bc, bottom[i]!, bottom[(i + 1) % n]!);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /** A few jagged ice crags along the rim for silhouette. They sit outside the walkable area. */
  private addCrags(rand: () => number): void {
    const mat = iceMaterial();
    const angles = [0.4, 1.9, 2.3, 3.9, 5.2];
    for (const th of angles) {
      const r = this.radiusAt(th);
      const h = 2 + rand() * 2.5;
      const radius = 1 + rand() * 0.8;
      const geo = new THREE.ConeGeometry(radius, h, 5, 2);
      jitter(geo, 0.18, rand);
      paint(geo, ICE_TOP, ICE_SIDE, h);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(th) * r * 0.97, DECK_Y + h / 2 - 0.3, Math.sin(th) * r * 0.97);
      m.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.3);
      m.castShadow = true;
      m.receiveShadow = true;
      this.root.add(m);
      this.crags.push({
        pos: new THREE.Vector3(Math.cos(th) * r * 0.97, DECK_Y, Math.sin(th) * r * 0.97),
        height: h,
        radius,
      });
    }
  }
}

function iceMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.55,
    metalness: 0.0,
  });
}

function jitter(geo: THREE.BufferGeometry, amount: number, rand: () => number): void {
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  // Jitter shared positions consistently so the mesh stays closed.
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let d = seen.get(key);
    if (!d) {
      d = [(rand() - 0.5) * amount, (rand() - 0.5) * amount, (rand() - 0.5) * amount];
      seen.set(key, d);
    }
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
}

function paint(geo: THREE.BufferGeometry, top: THREE.Color, bottom: THREE.Color, h: number): void {
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  const c: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((p.getY(i) + h / 2) / h, 0, 1);
    const cc = bottom.clone().lerp(top, t);
    c.push(cc.r, cc.g, cc.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
}

const clearIce = () =>
  new THREE.MeshStandardMaterial({
    color: 0xbfe9ff,
    roughness: 0.15,
    metalness: 0.05,
    transparent: true,
    opacity: 0.85,
    emissive: 0x1d5a7a,
    emissiveIntensity: 0.25,
  });

/** The iceberg wheel: an ice ship's wheel on a pedestal with a throttle lever. */
function buildHelm(): { group: THREE.Group; wheel: THREE.Group; lever: THREE.Object3D } {
  const group = new THREE.Group();
  const ice = clearIce();
  const packed = new THREE.MeshStandardMaterial({
    color: 0xdff1fb,
    roughness: 0.7,
    flatShading: true,
  });

  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.4), packed);
  pedestal.position.y = 0.45;
  pedestal.castShadow = true;
  group.add(pedestal);

  const wheel = new THREE.Group();
  wheel.position.set(0, 1.05, -0.28);
  wheel.scale.setScalar(0.62);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 24), ice);
  wheel.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10), ice);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.86, 6), ice);
    spoke.position.set(Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0);
    spoke.rotation.z = a - Math.PI / 2;
    wheel.add(spoke);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.22, 6), ice);
    handle.position.set(Math.cos(a) * 0.97, Math.sin(a) * 0.97, 0);
    handle.rotation.z = a - Math.PI / 2;
    wheel.add(handle);
  }
  wheel.traverse((o) => (o.castShadow = true));
  group.add(wheel);

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8), packed);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, 1.05, -0.15);
  group.add(axle);

  // Throttle lever on the side of the pedestal.
  const lever = new THREE.Group();
  lever.position.set(0.3, 0.6, 0);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), packed);
  stick.position.y = 0.27;
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.5 }),
  );
  knob.position.y = 0.56;
  lever.add(stick, knob);
  lever.traverse((o) => (o.castShadow = true));
  group.add(lever);

  return { group, wheel, lever };
}

/** Paddlewheel at the stern, driven by the throttle. */
function buildPaddlewheel(): THREE.Group {
  const g = new THREE.Group();
  const ice = clearIce();
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.6, 10), ice);
  axle.rotation.z = Math.PI / 2;
  g.add(axle);
  for (const side of [-1.5, 1.5]) {
    const disc = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.08, 6, 20), ice);
    disc.rotation.y = Math.PI / 2;
    disc.position.x = side;
    g.add(disc);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 0.7), ice);
    blade.position.set(0, Math.cos(a) * 1.2, Math.sin(a) * 1.2);
    blade.rotation.x = -a;
    g.add(blade);
  }
  g.position.y = 0.3;
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function buildPaddleStruts(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xdff1fb,
    roughness: 0.7,
    flatShading: true,
  });
  for (const side of [-1.9, 1.9]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 2.4), mat);
    strut.position.set(side, DECK_Y - 0.3, 0.9);
    strut.rotation.x = 0.35;
    strut.castShadow = true;
    g.add(strut);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.6, 0.3), mat);
    post.position.set(side, 0.9, 0);
    g.add(post);
  }
  return g;
}
