import * as THREE from "three";
import type { Stats } from "./save";

export type Species =
  | "penguin"
  | "emperor"
  | "rockhopper"
  | "littleblue"
  | "seal"
  | "fox"
  | "puffin"
  | "bear";

export const SPECIES_ORDER: readonly Species[] = [
  "penguin",
  "emperor",
  "rockhopper",
  "littleblue",
  "puffin",
  "seal",
  "fox",
  "bear",
];

/** Where hats and headbands sit (in the creature's body frame). */
export interface HeadAnchor {
  y: number;
  z: number;
  r: number;
}

/** The movable bits of a creature, shared by the animation code. */
export interface CreatureParts {
  body: THREE.Group;
  /** Flippers or front legs, pivoting at the shoulder. */
  armL: THREE.Group;
  armR: THREE.Group;
  /** Feet, hind legs or tail flippers. */
  footL: THREE.Object3D;
  footR: THREE.Object3D;
  openEyes: THREE.Object3D[];
  closedEyes: THREE.Object3D[];
  /** Extra wagging bits (a fox's tail). */
  wag: THREE.Object3D | null;
  head: HeadAnchor;
}

export type Gait = "waddle" | "trot" | "wiggle";

/** How a creature naps against the spike on the title screen. */
export interface RestPose {
  /** Lean back (radians) pivoting at the feet. */
  lean: number;
  /** Roll onto a side (radians). */
  roll: number;
  /** Lift so the body rests on the snow rather than sinking into it. */
  lift: number;
  /** Distance from the spike's edge to where the creature's feet go. */
  reach: number;
  /** Extra yaw relative to facing the middle of the deck. */
  yaw: number;
}

export interface Achievement {
  text: string;
  progress(s: Stats): number;
  goal: number;
}

export interface CreatureInfo {
  name: string;
  blurb: string;
  perk: string;
  gait: Gait;
  scale: number;
  walk: number; // speed multiplier
  turn: number;
  /** Extra build reach. */
  reach: number;
  /** Fraction off the Puffin Peddler's prices. */
  discount: number;
  /** Damage per second to raiders clinging to the hull nearby (bear hug). */
  hug: number;
  rest: RestPose;
  unlock: Achievement | null;
  build(): CreatureParts;
}

const killsOf = (kind: string) => (s: Stats) => s.sunkByKind[kind] ?? 0;

const PENGUIN_REST: RestPose = { lean: 1.32, roll: 0, lift: 0.32, reach: 1.45, yaw: 0 };
/** Curled on one side, head toward the spike, tummy and face toward the camera. */
const BEAST_REST: RestPose = { lean: 0, roll: 1.4, lift: 0.3, reach: 1.0, yaw: Math.PI + 1.3 };

const base = { walk: 1, turn: 1, reach: 0, discount: 0, hug: 0, scale: 1 };

export const CREATURES: Record<Species, CreatureInfo> = {
  penguin: {
    ...base,
    name: "Adélie Penguin",
    blurb: "The original berg defender. Never without an orange bandanna.",
    perk: "Well-rounded.",
    gait: "waddle",
    rest: PENGUIN_REST,
    unlock: null,
    build: () => buildPenguin({}),
  },
  emperor: {
    ...base,
    name: "Emperor Penguin",
    blurb: "Tall, regal, and very good at reaching things.",
    perk: "Builds 1.5 further away, but waddles a bit slower.",
    gait: "waddle",
    walk: 0.85,
    reach: 1.5,
    scale: 1.18,
    rest: { ...PENGUIN_REST, reach: 1.7 },
    unlock: { text: "Repel wave 10", goal: 10, progress: (s) => s.bestWave },
    build: () =>
      buildPenguin({
        body: 0x283041,
        belly: 0xfdf8ea,
        beak: 0x1d1d22,
        beakStripe: 0xff9a2e,
        tall: 1.15,
        extras: (b) => {
          // Golden ear patches and a warm wash on the upper chest.
          for (const s of [-1, 1]) {
            b.add(blob(mat(0xffb636, 0.5), 1, [s * 0.24, 1.18, 0.12], [0.07, 0.14, 0.1]));
          }
          b.add(blob(mat(0xffe29a, 0.6), 1, [0, 1.0, 0.27], [0.24, 0.13, 0.1]));
        },
      }),
  },
  rockhopper: {
    ...base,
    name: "Rockhopper Penguin",
    blurb: "Spiky yellow crest, zero patience.",
    perk: "Fast on its feet and quick to turn.",
    gait: "waddle",
    walk: 1.3,
    turn: 1.25,
    scale: 0.92,
    rest: PENGUIN_REST,
    unlock: { text: "Sail 1,000 meters", goal: 1000, progress: (s) => Math.floor(s.sailed) },
    build: () =>
      buildPenguin({
        body: 0x2b3038,
        beak: 0xe0472c,
        extras: (b) => {
          // Spiky yellow eyebrows that fan out behind the eyes.
          // Long enough to flare out past a headband.
          const yellow = mat(0xffd629, 0.5);
          for (const s of [-1, 1]) {
            for (let i = 0; i < 5; i++) {
              const plume = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.5, 5), yellow);
              plume.geometry.translate(0, 0.25, 0); // pivot at the base
              plume.position.set(s * 0.15, 1.36, 0.18 - i * 0.04);
              plume.rotation.set(-1.25 - i * 0.12, 0, -s * (1.0 + i * 0.12));
              b.add(plume);
            }
          }
        },
      }),
  },
  littleblue: {
    ...base,
    name: "Little Blue Penguin",
    blurb: "The smallest penguin there is, and the fastest waddler on the berg.",
    perk: "Fastest walker, but a shorter build reach.",
    gait: "waddle",
    walk: 1.45,
    turn: 1.15,
    reach: -1,
    scale: 0.75,
    rest: { ...PENGUIN_REST, reach: 1.15 },
    unlock: { text: "Sink 50 otters", goal: 50, progress: killsOf("otter") },
    build: () => buildPenguin({ body: 0x5d7fa8, beak: 0x2b2b30, extras: () => {} }),
  },
  puffin: {
    ...base,
    name: "Puffin",
    blurb: "The Peddler's cousin. Gets the family discount.",
    perk: "Puffin Peddler prices are 15% cheaper.",
    gait: "waddle",
    discount: 0.15,
    scale: 0.88,
    rest: PENGUIN_REST,
    unlock: {
      text: "Buy 5 weapons from the Puffin Peddler",
      goal: 5,
      progress: (s) => s.peddlerBuys,
    },
    build: buildPuffin,
  },
  seal: {
    ...base,
    name: "Seal Pup",
    blurb: "A fluffy white seal pup with enormous eyes. Do not underestimate.",
    perk: "Slides along on its belly, a little faster than walking.",
    gait: "wiggle",
    walk: 1.15,
    rest: { lean: 0, roll: 1.3, lift: 0.28, reach: 1.1, yaw: Math.PI + 1.3 },
    unlock: { text: "Defeat 4 Walrus Warlords", goal: 4, progress: killsOf("warlord") },
    build: buildSealPup,
  },
  fox: {
    ...base,
    name: "Arctic Fox",
    blurb: "A tiny snow-white fox with a tail bigger than its sense of danger.",
    perk: "Nimble: quick on its paws and very quick to turn.",
    gait: "trot",
    walk: 1.2,
    turn: 1.6,
    rest: BEAST_REST,
    unlock: { text: "Sink 25 skua bombers", goal: 25, progress: killsOf("skua") },
    build: buildFox,
  },
  bear: {
    ...base,
    name: "Polar Bear Cub",
    blurb: "Big paws, bigger hugs. Raiders don't enjoy the hugs.",
    perk: "Bear hug: raiders clinging to the hull nearby take damage. Walks slowly.",
    gait: "trot",
    walk: 0.8,
    hug: 1.5,
    scale: 1.05,
    rest: { ...BEAST_REST, reach: 1.1 },
    unlock: { text: "Sink 300 raiders", goal: 300, progress: (s) => s.sunk },
    build: buildBearCub,
  },
};

export function isUnlocked(species: Species, stats: Stats): boolean {
  const u = CREATURES[species].unlock;
  return !u || u.progress(stats) >= u.goal;
}

// ---------------------------------------------------------------------------
// Models. Every creature stands with its feet at y=0 and faces +Z.

function mat(color: number, roughness = 0.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

function blob(
  m: THREE.Material,
  r: number,
  pos: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m);
  mesh.position.set(...pos);
  mesh.scale.set(...scale);
  return mesh;
}

/** Shiny button eyes with two highlights (the cute kind), plus sleepy closed versions. */
function cuteEyes(
  b: THREE.Group,
  parts: Pick<CreatureParts, "openEyes" | "closedEyes">,
  x: number,
  y: number,
  z: number,
  r: number,
  lidColor = 0x222222,
): void {
  const glossy = new THREE.MeshStandardMaterial({
    color: 0x0b0b10,
    roughness: 0.05,
    metalness: 0.2,
  });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lid = mat(lidColor, 0.5);
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.add(blob(glossy, r, [s * x, y, z], [1, 1.1, 0.7]));
    eye.add(blob(shine, r * 0.32, [s * x + r * 0.3, y + r * 0.35, z + r * 0.55]));
    eye.add(blob(shine, r * 0.15, [s * x - r * 0.25, y - r * 0.3, z + r * 0.6]));
    b.add(eye);
    parts.openEyes.push(eye);
    const closed = new THREE.Mesh(new THREE.TorusGeometry(r * 0.8, r * 0.16, 6, 12, Math.PI), lid);
    closed.position.set(s * x, y, z + r * 0.4);
    closed.rotation.set(0, s * 0.3, Math.PI);
    closed.visible = false;
    b.add(closed);
    parts.closedEyes.push(closed);
  }
}

/** Rosy cheeks. */
function blush(b: THREE.Group, x: number, y: number, z: number, r: number): void {
  const pink = new THREE.MeshStandardMaterial({
    color: 0xff9fb4,
    roughness: 0.9,
    transparent: true,
    opacity: 0.75,
  });
  for (const s of [-1, 1]) b.add(blob(pink, r, [s * x, y, z], [1, 0.6, 0.4]));
}

function emptyParts(): CreatureParts {
  return {
    body: new THREE.Group(),
    armL: new THREE.Group(),
    armR: new THREE.Group(),
    footL: new THREE.Group(),
    footR: new THREE.Group(),
    openEyes: [],
    closedEyes: [],
    wag: null,
    head: { y: 1.27, z: 0.02, r: 0.3 },
  };
}

interface PenguinStyle {
  body?: number;
  belly?: number;
  beak?: number;
  beakStripe?: number;
  pupil?: number;
  tall?: number;
  extras?: (body: THREE.Group) => void;
}

/** The classic penguin shape, recolored and decorated for each species. */
function buildPenguin(style: PenguinStyle): CreatureParts {
  const p = emptyParts();
  const b = p.body;
  const dark = mat(style.body ?? 0x252b3a, 0.45);
  const white = mat(style.belly ?? 0xf7f7f2, 0.7);
  const tall = style.tall ?? 1;
  b.add(blob(dark, 1, [0, 0.65 * tall, 0], [0.46, 0.62 * tall, 0.42]));
  b.add(blob(white, 1, [0, 0.6 * tall, 0.12], [0.38, 0.5 * tall, 0.33]));
  const headY = 0.65 * tall + 0.62;
  b.add(blob(dark, 0.3, [0, headY, 0.02]));
  p.head = { y: headY, z: 0.02, r: 0.3 };

  const lidMat = mat(0xe8eef4, 0.6);
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.add(blob(white, 0.085, [s * 0.1, headY + 0.04, 0.24]));
    eye.add(blob(mat(style.pupil ?? 0x0a0a0a, 0.2), 0.045, [s * 0.105, headY + 0.04, 0.31]));
    eye.add(blob(mat(0xffffff, 0.1), 0.014, [s * 0.105 + 0.015, headY + 0.06, 0.35]));
    b.add(eye);
    p.openEyes.push(eye);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI), lidMat);
    lid.position.set(s * 0.1, headY + 0.045, 0.305);
    lid.rotation.set(-0.25, s * 0.35, Math.PI);
    lid.visible = false;
    b.add(lid);
    p.closedEyes.push(lid);
  }
  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.24, 10),
    mat(style.beak ?? 0xf2a024, 0.4),
  );
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, headY - 0.05, 0.38);
  b.add(beak);
  if (style.beakStripe !== undefined) {
    b.add(blob(mat(style.beakStripe, 0.4), 1, [0, headY - 0.09, 0.36], [0.05, 0.025, 0.1]));
  }

  for (const [g, s] of [
    [p.armL, 1],
    [p.armR, -1],
  ] as const) {
    g.position.set(s * 0.4, 0.98 * tall, 0);
    const f = blob(dark, 1, [s * 0.06, -0.32, 0], [0.08, 0.36 * tall, 0.17]);
    f.rotation.z = s * 0.15;
    g.add(f);
    b.add(g);
  }
  const orange = mat(0xff7a1a, 0.8);
  p.footL = blob(orange, 1, [0.16, 0.04, 0.14], [0.12, 0.045, 0.2]);
  p.footR = blob(orange, 1, [-0.16, 0.04, 0.14], [0.12, 0.045, 0.2]);
  style.extras?.(b);
  return p;
}

function buildPuffin(): CreatureParts {
  const p = buildPenguin({
    body: 0x1d2028,
    belly: 0xf6f4ee,
    beak: 0xffc83c,
    extras: (b) => {
      // Big white face discs and the famous striped triangular beak.
      for (const s of [-1, 1]) {
        b.add(blob(mat(0xf6f4ee, 0.6), 1, [s * 0.14, 1.27, 0.16], [0.13, 0.17, 0.12]));
      }
      const colors = [0x6b7380, 0xffc83c, 0xf05a28];
      colors.forEach((c, i) => {
        const band = new THREE.Mesh(new THREE.ConeGeometry(0.17 - i * 0.04, 0.12, 4), mat(c, 0.4));
        band.rotation.x = Math.PI / 2;
        band.scale.set(0.5, 1, 1.6);
        band.position.set(0, 1.2, 0.33 + i * 0.09);
        b.add(band);
      });
    },
  });
  return p;
}

function buildSealPup(): CreatureParts {
  const p = emptyParts();
  const b = p.body;
  const fluff = mat(0xfbf8f1, 0.95);
  const shade = mat(0xe9e6df, 0.95);
  // Round, squishy body lying along the ice, with a bit of extra fluff.
  b.add(blob(fluff, 1, [0, 0.42, -0.1], [0.5, 0.42, 0.78]));
  b.add(blob(shade, 1, [0, 0.36, -0.55], [0.36, 0.3, 0.45]));
  for (const [x, y, z, r] of [
    [0.25, 0.62, -0.1, 0.22],
    [-0.25, 0.6, 0.05, 0.22],
    [0, 0.72, -0.3, 0.24],
  ] as const) {
    b.add(blob(fluff, r, [x, y, z]));
  }
  // A big round head.
  const headY = 0.72;
  const headZ = 0.55;
  b.add(blob(fluff, 0.4, [0, headY, headZ]));
  p.head = { y: headY + 0.05, z: headZ, r: 0.39 };
  cuteEyes(b, p, 0.16, headY + 0.06, headZ + 0.31, 0.1);
  blush(b, 0.25, headY - 0.06, headZ + 0.28, 0.07);
  // Little black nose and a muzzle.
  b.add(blob(mat(0xf2eee6, 0.9), 1, [0, headY - 0.08, headZ + 0.36], [0.13, 0.09, 0.08]));
  b.add(blob(mat(0x1a1a1a, 0.3), 1, [0, headY - 0.04, headZ + 0.43], [0.045, 0.032, 0.03]));
  // Whisker dots.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      b.add(
        blob(mat(0x9a9a9a, 0.6), 0.008, [
          s * (0.05 + i * 0.025),
          headY - 0.09 - (i % 2) * 0.02,
          headZ + 0.43,
        ]),
      );
    }
  }
  // Front flippers.
  for (const [g, s] of [
    [p.armL, 1],
    [p.armR, -1],
  ] as const) {
    g.position.set(s * 0.42, 0.22, 0.25);
    g.add(blob(shade, 1, [s * 0.1, -0.05, 0.05], [0.16, 0.04, 0.12]));
    b.add(g);
  }
  // Tail flippers.
  const tail = new THREE.Group();
  tail.position.set(0, 0.2, -0.95);
  for (const s of [-1, 1]) {
    const f = blob(shade, 1, [s * 0.1, 0, -0.1], [0.11, 0.035, 0.16]);
    f.rotation.y = s * 0.5;
    tail.add(f);
  }
  b.add(tail);
  p.footL = tail;
  p.footR = new THREE.Group();
  return p;
}

function buildFox(): CreatureParts {
  const p = emptyParts();
  const b = p.body;
  const fur = mat(0xf7f5f0, 0.9);
  const cream = mat(0xece6da, 0.9);
  const pink = mat(0xffb3c4, 0.8);
  // Compact fluffy body with a chest ruff.
  b.add(blob(fur, 1, [0, 0.58, -0.05], [0.34, 0.32, 0.55]));
  b.add(blob(fur, 0.26, [0, 0.72, 0.3]));
  // Round head, pointy snout, huge ears.
  const headY = 0.98;
  const headZ = 0.45;
  b.add(blob(fur, 0.32, [0, headY, headZ]));
  b.add(blob(fur, 0.2, [0.15, headY - 0.06, headZ - 0.02]));
  b.add(blob(fur, 0.2, [-0.15, headY - 0.06, headZ - 0.02]));
  p.head = { y: headY + 0.04, z: headZ, r: 0.31 };
  const snout = blob(cream, 1, [0, headY - 0.07, headZ + 0.3], [0.12, 0.1, 0.16]);
  b.add(snout);
  b.add(blob(mat(0x161616, 0.25), 0.045, [0, headY - 0.04, headZ + 0.45]));
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 8), fur);
    ear.position.set(s * 0.18, headY + 0.3, headZ - 0.02);
    ear.rotation.z = -s * 0.35;
    b.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 8), pink);
    inner.position.set(s * 0.175, headY + 0.27, headZ + 0.04);
    inner.rotation.z = -s * 0.35;
    b.add(inner);
  }
  cuteEyes(b, p, 0.13, headY + 0.04, headZ + 0.24, 0.075);
  blush(b, 0.2, headY - 0.06, headZ + 0.22, 0.055);

  // Four short legs with little paws.
  const leg = (g: THREE.Group, x: number, z: number) => {
    g.position.set(x, 0.42, z);
    g.add(blob(fur, 1, [0, -0.18, 0], [0.075, 0.2, 0.075]));
    g.add(blob(cream, 1, [0, -0.38, 0.03], [0.08, 0.05, 0.1]));
    b.add(g);
  };
  leg(p.armL, 0.16, 0.25);
  leg(p.armR, -0.16, 0.25);
  const hindL = new THREE.Group();
  const hindR = new THREE.Group();
  leg(hindL, 0.17, -0.32);
  leg(hindR, -0.17, -0.32);
  p.footL = hindL;
  p.footR = hindR;

  // The magnificent tail: a fluffy curl, nearly as big as the fox.
  // Fluffy puffs along an arc that sweeps back and curls up over the fox's back,
  // getting plumper toward the end, with a bright white tip.
  const tail = new THREE.Group();
  tail.position.set(0, 0.6, -0.5);
  const tip = mat(0xffffff, 0.9);
  const N = 7;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const a = u * 1.75;
    const r = 0.5;
    const z = -Math.sin(a) * r - 0.05;
    const y = (1 - Math.cos(a)) * r * 0.75;
    const size = 0.15 + Math.sin(u * Math.PI * 0.8) * 0.16;
    tail.add(blob(i === N - 1 ? tip : fur, size, [0, y, z], [1.15, 0.95, 1.15]));
  }
  b.add(tail);
  p.wag = tail;
  return p;
}

function buildBearCub(): CreatureParts {
  const p = emptyParts();
  const b = p.body;
  const fur = mat(0xf1ead6, 0.95);
  const muzzle = mat(0xe4dac2, 0.95);
  b.add(blob(fur, 1, [0, 0.66, -0.05], [0.5, 0.46, 0.66]));
  const headY = 1.05;
  const headZ = 0.55;
  b.add(blob(fur, 0.36, [0, headY, headZ]));
  p.head = { y: headY + 0.04, z: headZ, r: 0.35 };
  b.add(blob(muzzle, 1, [0, headY - 0.1, headZ + 0.3], [0.16, 0.12, 0.13]));
  b.add(blob(mat(0x161616, 0.3), 1, [0, headY - 0.05, headZ + 0.42], [0.06, 0.045, 0.04]));
  for (const s of [-1, 1]) {
    b.add(blob(fur, 0.11, [s * 0.25, headY + 0.29, headZ - 0.05]));
    b.add(blob(mat(0xd9c9a8, 0.9), 0.06, [s * 0.25, headY + 0.29, headZ - 0.0]));
  }
  cuteEyes(b, p, 0.13, headY + 0.07, headZ + 0.29, 0.06);
  blush(b, 0.22, headY - 0.05, headZ + 0.26, 0.05);
  const leg = (g: THREE.Group, x: number, z: number) => {
    g.position.set(x, 0.5, z);
    g.add(blob(fur, 1, [0, -0.22, 0], [0.14, 0.26, 0.14]));
    g.add(blob(muzzle, 1, [0, -0.46, 0.04], [0.15, 0.06, 0.17]));
    b.add(g);
  };
  leg(p.armL, 0.26, 0.32);
  leg(p.armR, -0.26, 0.32);
  const hindL = new THREE.Group();
  const hindR = new THREE.Group();
  leg(hindL, 0.27, -0.38);
  leg(hindR, -0.27, -0.38);
  p.footL = hindL;
  p.footR = hindR;
  b.add(blob(fur, 0.1, [0, 0.8, -0.7]));
  return p;
}
