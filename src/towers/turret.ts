import * as THREE from "three";
import type { ShotLook } from "../projectiles";
import { Penguin } from "../penguin";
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
  turnToward,
  yawTo,
} from "./base";

export type TurretKind =
  | "blaster"
  | "cannon"
  | "gatling"
  | "freezer"
  | "mortar"
  | "catapult"
  | "blizzard"
  | "barrage"
  | "glacier"
  | "fishcannon";

interface TurretStats {
  range: number;
  reload: number;
  damage: number;
  splash: number;
  /** Flight time = base + distance * perUnit. Longer = higher arc. */
  flightBase: number;
  flightPerUnit: number;
  turnSpeed: number;
  look: ShotLook;
  /** Can it hit flying raiders? */
  air: boolean;
  /** Extra effect where the shot lands. */
  impact?: (at: THREE.Vector3, ctx: TowerContext) => void;
  /** Credited for kills (the Fish Cannon pays a bonus). */
  by?: string;
}

const STATS: Record<TurretKind, TurretStats> = {
  blaster: {
    range: 22,
    reload: 0.4,
    damage: 1,
    splash: 1.4,
    flightBase: 0.15,
    flightPerUnit: 1 / 32,
    turnSpeed: 5,
    look: "snowball",
    air: true,
  },
  cannon: {
    range: 38,
    reload: 2.4,
    damage: 6,
    splash: 3.5,
    flightBase: 0.8,
    flightPerUnit: 1 / 40,
    turnSpeed: 1.6,
    look: "shard",
    air: false,
  },
  gatling: {
    range: 18,
    reload: 0.12,
    damage: 0.45,
    splash: 1.0,
    flightBase: 0.1,
    flightPerUnit: 1 / 40,
    turnSpeed: 7,
    look: "pellet",
    air: true,
  },
  freezer: {
    range: 26,
    reload: 3.2,
    damage: 1,
    splash: 3,
    flightBase: 0.7,
    flightPerUnit: 1 / 40,
    turnSpeed: 2.5,
    look: "freezebomb",
    air: true,
    impact: (at, ctx) => {
      for (const e of ctx.enemies) {
        if (e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= 3) e.applySlow(0.05, 2.5);
      }
      ctx.particles.burst(at, 30, 0xbfeaff, 5, 0.22);
    },
  },
  mortar: {
    range: 30,
    reload: 4,
    damage: 1,
    splash: 2,
    flightBase: 1.1,
    flightPerUnit: 1 / 45,
    turnSpeed: 2,
    look: "slush",
    air: false,
    impact: (at, ctx) => ctx.spawnSlush(at),
  },
  catapult: {
    range: 30,
    reload: 4.5,
    damage: 10,
    splash: 2.8,
    flightBase: 1.2,
    flightPerUnit: 1 / 40,
    turnSpeed: 1.5,
    look: "penguin",
    air: false,
    impact: (at, ctx) => ctx.shockwave(at, 3, 0xffffff),
  },
  // Ice Cannon + Frost Sprayer: freezes the sea (and raiders) solid where it lands.
  glacier: {
    range: 36,
    reload: 2.8,
    damage: 4,
    splash: 3,
    flightBase: 0.9,
    flightPerUnit: 1 / 40,
    turnSpeed: 1.6,
    look: "glacier",
    air: false,
    impact: (at, ctx) => {
      for (const e of ctx.enemies) {
        if (!e.alive || e.stats.flying) continue;
        if (Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= 3.2 + e.stats.radius * 0.5) e.freeze(3);
      }
      ctx.shockwave(at.clone().setY(0.3), 3.5, 0xbfeaff);
      ctx.particles.burst(at, 24, 0xdff6ff, 4, 0.2);
    },
  },
  // Fishing Hole + Ice Cannon: frozen fish. Raiders it sinks drop bonus fish.
  fishcannon: {
    range: 34,
    reload: 2.2,
    damage: 5,
    splash: 2.5,
    flightBase: 0.8,
    flightPerUnit: 1 / 40,
    turnSpeed: 1.8,
    look: "fish",
    air: false,
    by: "fish",
  },
  // Blaster + Frost Sprayer: snowballs packed with frost.
  blizzard: {
    range: 24,
    reload: 0.3,
    damage: 1,
    splash: 1.5,
    flightBase: 0.15,
    flightPerUnit: 1 / 32,
    turnSpeed: 5,
    look: "snowball",
    air: true,
    impact: (at, ctx) => {
      for (const e of ctx.enemies) {
        if (e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= 1.8) e.applySlow(0.55, 1.5);
      }
      ctx.particles.burst(at, 6, 0xbfeaff, 3, 0.1);
    },
  },
  // Blaster + Ice Cannon: a giant snowball that bursts into a spray of small ones.
  barrage: {
    range: 32,
    reload: 2.6,
    damage: 2,
    splash: 2,
    flightBase: 1.0,
    flightPerUnit: 1 / 40,
    turnSpeed: 1.8,
    look: "megaball",
    air: false,
    impact: (at, ctx) => {
      const from = at.clone();
      from.y += 0.8;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + Math.random() * 0.5;
        const d = 1.5 + Math.random() * 3;
        ctx.fire({
          from,
          to: new THREE.Vector3(at.x + Math.cos(a) * d, 0.4, at.z + Math.sin(a) * d),
          flightTime: 0.45 + Math.random() * 0.2,
          damage: 1.5,
          splash: 1.3,
          look: "snowball",
        });
      }
    },
  },
};

/** Auto-aiming tower that lobs ballistic shots, leading its target. */
export class BallisticTurret extends Tower {
  private readonly stats: TurretStats;
  private readonly turret: THREE.Group;
  private readonly barrel: THREE.Object3D;
  private readonly muzzle: THREE.Object3D;
  private readonly barrelRest: number;
  private cooldown = 0;
  private recoil = 0;
  private yaw = 0;

  private readonly model: TurretModel;
  private firing = 0;

  constructor(kind: TurretKind) {
    super(kind);
    this.stats = STATS[kind];
    const m = BUILD[kind]();
    this.model = m;
    this.turret = m.turret;
    this.barrel = m.barrel;
    this.muzzle = m.muzzle;
    this.barrelRest = m.barrel.position.z;
    this.root.add(m.root);
  }

  update(ctx: TowerContext): void {
    const s = this.stats;
    this.cooldown -= ctx.dt;
    this.recoil = Math.max(0, this.recoil - ctx.dt * 4);
    this.firing = Math.max(0, this.firing - ctx.dt);
    if (this.model.animate) this.model.animate(ctx.dt, this.firing > 0, this.recoil);
    else this.barrel.position.z = this.barrelRest - this.recoil * 0.3;

    this.refreshWorldPos();
    const target = pickTarget(ctx.enemies, this.worldPos, s.range, { air: s.air });
    if (!target) return;

    const dist = Math.hypot(target.pos.x - this.worldPos.x, target.pos.z - this.worldPos.z);
    const flight = s.flightBase + dist * s.flightPerUnit;
    const aim = target.pos.clone().addScaledVector(target.vel, flight);
    aim.y = target.pos.y + 0.6;

    const want = this.toLocalYaw(ctx, yawTo(this.worldPos, aim));
    const [yaw, diff] = turnToward(this.yaw, want, s.turnSpeed * ctx.dt);
    this.yaw = yaw;
    this.turret.rotation.y = yaw;

    if (this.cooldown > 0 || Math.abs(diff) > 0.15) return;
    this.cooldown = s.reload;
    this.recoil = 1;
    this.firing = 0.3;
    const impact = s.impact;
    ctx.fire({
      by: s.by,
      onImpact: impact ? (at) => impact(at, ctx) : undefined,
      from: this.muzzle.getWorldPosition(new THREE.Vector3()),
      to: aim,
      flightTime: flight,
      damage: s.damage,
      splash: s.splash,
      look: s.look,
    });
  }
}

interface TurretModel {
  root: THREE.Group;
  turret: THREE.Group;
  barrel: THREE.Object3D;
  muzzle: THREE.Object3D;
  /** Custom animation; replaces the default barrel recoil. */
  animate?: (dt: number, firing: boolean, recoil: number) => void;
}

const BUILD: Record<TurretKind, () => TurretModel> = {
  blaster: buildBlaster,
  cannon: buildCannon,
  gatling: buildGatling,
  freezer: buildFreezer,
  mortar: buildMortar,
  catapult: buildCatapult,
  blizzard: buildBlizzard,
  barrage: buildBarrage,
  glacier: buildGlacier,
  fishcannon: buildFishCannon,
};

/** Packed-snow base, rotating turret with a hopper of snowballs and a stubby barrel. */
function buildBlaster(): TurretModel {
  const root = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.6, 10), snow());
  base.position.y = 0.3;
  root.add(base);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 6, 20), orange());
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 0.55;
  root.add(stripe);

  const turret = new THREE.Group();
  turret.position.y = 0.6;
  root.add(turret);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.9), snow());
  body.position.y = 0.3;
  turret.add(body);
  const hopper = new THREE.Group();
  hopper.position.set(0, 0.6, -0.15);
  const ball = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  for (const [x, y, z] of [
    [-0.18, 0, -0.1],
    [0.18, 0, -0.1],
    [0, 0, 0.15],
    [0, 0.25, 0],
    [-0.2, 0.05, 0.2],
    [0.2, 0.05, 0.2],
  ] as const) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), ball);
    b.position.set(x, y, z);
    hopper.add(b);
  }
  turret.add(hopper);

  const barrel = new THREE.Group();
  barrel.position.set(0, 0.35, 0.35);
  const tubeMat = clearIce();
  tubeMat.side = THREE.DoubleSide;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.9, 10, 1, true), tubeMat);
  tube.rotation.x = Math.PI / 2 - 0.15;
  tube.position.z = 0.4;
  barrel.add(tube);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 14), orange());
  ring.position.set(0, 0.07, 0.85);
  barrel.add(ring);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.08, 0.9);
  barrel.add(muzzle);
  turret.add(barrel);

  shadow(root);
  return { root, turret, barrel, muzzle };
}

/** Heavy ice block base and a thick clear-ice barrel pitched up for long lobs. */
function buildCannon(): TurretModel {
  const root = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 1.7), snow());
  base.position.y = 0.25;
  root.add(base);
  for (const [x, z] of [
    [-0.7, -0.7],
    [0.7, -0.7],
    [-0.7, 0.7],
    [0.7, 0.7],
  ] as const) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), clearIce());
    post.position.set(x, 0.6, z);
    root.add(post);
  }

  const turret = new THREE.Group();
  turret.position.y = 0.5;
  root.add(turret);
  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 0.35, 12), snow());
  cradle.position.y = 0.18;
  turret.add(cradle);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.7, 0.8), clearIce());
    cheek.position.set(s * 0.45, 0.6, 0);
    turret.add(cheek);
  }

  const pitch = new THREE.Group();
  pitch.position.y = 0.75;
  pitch.rotation.x = -0.6;
  turret.add(pitch);
  const barrel = new THREE.Group();
  pitch.add(barrel);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.9, 12), clearIce());
  tube.rotation.x = Math.PI / 2;
  tube.position.z = 0.55;
  barrel.add(tube);
  const breech = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), clearIce());
  breech.position.z = -0.35;
  barrel.add(breech);
  for (const z of [0.2, 1.35]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.05, 6, 16), orange());
    band.position.z = z;
    barrel.add(band);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.z = 1.5;
  barrel.add(muzzle);

  shadow(root);
  return { root, turret, barrel, muzzle };
}

/** Six spinning clear-ice barrels on a snow drum. */
function buildGatling(): TurretModel {
  const root = new THREE.Group();
  root.add(mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.5, 10), snow(), [0, 0.25, 0]));
  const turret = new THREE.Group();
  turret.position.y = 0.5;
  root.add(turret);
  turret.add(mesh(new THREE.BoxGeometry(0.8, 0.6, 0.9), snow(), [0, 0.35, -0.1]));
  turret.add(mesh(new THREE.BoxGeometry(0.5, 0.15, 0.4), orange(), [0, 0.72, -0.3]));
  const barrel = new THREE.Group();
  barrel.position.set(0, 0.4, 0.4);
  const spinner = new THREE.Group();
  const ice = clearIce();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    spinner.add(
      mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6),
        ice,
        [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.5],
        [Math.PI / 2, 0, 0],
      ),
    );
  }
  spinner.add(mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 14), orange(), [0, 0, 0.95]));
  barrel.add(spinner);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 1.1);
  barrel.add(muzzle);
  turret.add(barrel);
  let spin = 0;
  shadow(root);
  return {
    root,
    turret,
    barrel,
    muzzle,
    animate: (dt, firing) => {
      spin += ((firing ? 25 : 0) - spin) * Math.min(1, dt * 4);
      spinner.rotation.z += spin * dt;
    },
  };
}

/** A squat frost-blue mortar with a glowing freeze bomb ready in the breech. */
function buildFreezer(): TurretModel {
  const root = new THREE.Group();
  root.add(mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.45, 12), snow(), [0, 0.22, 0]));
  const turret = new THREE.Group();
  turret.position.y = 0.45;
  root.add(turret);
  const pitch = new THREE.Group();
  pitch.position.y = 0.45;
  pitch.rotation.x = -0.8;
  turret.add(pitch);
  const barrel = new THREE.Group();
  pitch.add(barrel);
  const tubeMat = clearIce();
  tubeMat.color.set(0x7fd6ff);
  barrel.add(
    mesh(
      new THREE.CylinderGeometry(0.33, 0.4, 1.1, 12),
      tubeMat,
      [0, 0, 0.35],
      [Math.PI / 2, 0, 0],
    ),
  );
  barrel.add(mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 16), std(0x3ab0ff, 0.3), [0, 0, 0.85]));
  const glow = new THREE.MeshStandardMaterial({
    color: 0xbff0ff,
    emissive: 0x4ac8ff,
    emissiveIntensity: 1.2,
  });
  barrel.add(mesh(new THREE.SphereGeometry(0.22, 12, 10), glow, [0, 0, 0.75]));
  for (const s of [-1, 1])
    turret.add(mesh(new THREE.BoxGeometry(0.14, 0.65, 0.6), snow(), [s * 0.45, 0.35, 0]));
  const muzzle = new THREE.Object3D();
  muzzle.position.z = 0.95;
  barrel.add(muzzle);
  shadow(root);
  return { root, turret, barrel, muzzle };
}

/** A fat, stubby mortar tube with a slush bucket beside it. */
function buildMortar(): TurretModel {
  const root = new THREE.Group();
  root.add(mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), snow(), [0, 0.17, 0]));
  const turret = new THREE.Group();
  turret.position.y = 0.35;
  root.add(turret);
  const pitch = new THREE.Group();
  pitch.position.y = 0.3;
  pitch.rotation.x = -1.0;
  turret.add(pitch);
  const barrel = new THREE.Group();
  pitch.add(barrel);
  barrel.add(
    mesh(
      new THREE.CylinderGeometry(0.42, 0.5, 0.9, 12),
      std(0x6c7a86, 0.5),
      [0, 0, 0.3],
      [Math.PI / 2, 0, 0],
    ),
  );
  barrel.add(mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 16), orange(), [0, 0, 0.72]));
  barrel.add(mesh(new THREE.CircleGeometry(0.4, 12), std(0xcfeae6), [0, 0, 0.74]));
  turret.add(
    mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.35, 10), std(0x3d6f9e), [0.55, 0.17, -0.45]),
  );
  turret.add(mesh(new THREE.SphereGeometry(0.2, 10, 8), std(0xdff3f0), [0.55, 0.35, -0.45]));
  const muzzle = new THREE.Object3D();
  muzzle.position.z = 0.8;
  barrel.add(muzzle);
  shadow(root);
  return { root, turret, barrel, muzzle };
}

/** A wooden catapult arm with a helmeted penguin volunteer waiting in the bucket. */
function buildCatapult(): TurretModel {
  const root = new THREE.Group();
  const wood = std(0x8a5a32);
  root.add(mesh(new THREE.BoxGeometry(1.4, 0.3, 1.7), snow(), [0, 0.15, 0]));
  const turret = new THREE.Group();
  turret.position.y = 0.3;
  root.add(turret);
  turret.add(mesh(new THREE.BoxGeometry(1.1, 0.15, 1.5), wood, [0, 0.08, 0]));
  for (const s of [-1, 1]) {
    turret.add(mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), wood, [s * 0.4, 0.55, 0.2]));
  }
  turret.add(
    mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6),
      std(0x333333),
      [0, 0.95, 0.2],
      [0, 0, Math.PI / 2],
    ),
  );
  const barrel = new THREE.Group(); // the throwing arm
  barrel.position.set(0, 0.95, 0.2);
  barrel.add(mesh(new THREE.BoxGeometry(0.14, 0.14, 1.6), wood, [0, 0, -0.6]));
  barrel.add(
    mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.22, 10, 1, true), wood, [0, 0.12, -1.35]),
  );
  const volunteer = new Penguin({ band: 0xffd23c, scale: 0.35 });
  volunteer.root.position.set(0, 0.05, -1.35);
  volunteer.root.rotation.x = -0.3;
  barrel.add(volunteer.root);
  turret.add(barrel);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 1.8, 0.4);
  turret.add(muzzle);
  shadow(root);
  const rest = 0.55;
  barrel.rotation.x = rest;
  return {
    root,
    turret,
    barrel,
    muzzle,
    animate: (_dt, _firing, recoil) => {
      // Fling: snap the arm over the top, then crank it back down.
      barrel.rotation.x = rest - Math.sin(Math.min(1, recoil) * Math.PI * 0.5) * 2.2;
      volunteer.root.visible = recoil < 0.15;
    },
  };
}

/** A Snowball Blaster with a Frost Sprayer's slush tank strapped on. */
function buildBlizzard(): TurretModel {
  const m = buildBlaster();
  const frost = clearIce();
  frost.color.set(0xd6f4ff);
  m.turret.add(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 12), frost, [0.45, 0.55, -0.25]));
  m.turret.add(mesh(new THREE.SphereGeometry(0.22, 12, 8), frost, [0.45, 0.85, -0.25]));
  m.turret.add(
    mesh(
      new THREE.TorusGeometry(0.23, 0.035, 6, 14),
      std(0x3ab0ff, 0.3),
      [0.45, 0.6, -0.25],
      [Math.PI / 2, 0, 0],
    ),
  );
  // Frosty blue trim instead of orange.
  m.root.traverse((o) => {
    if (
      o instanceof THREE.Mesh &&
      o.material instanceof THREE.MeshStandardMaterial &&
      o.material.color.getHex() === 0xff7a1a
    ) {
      o.material = std(0x3ab0ff, 0.4);
    }
  });
  shadow(m.root);
  return m;
}

/** An Ice Cannon whose breech is a heap of snowballs waiting to be packed into one giant one. */
function buildBarrage(): TurretModel {
  const m = buildCannon();
  const ball = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  for (const [x, y, z, r] of [
    [-0.55, 0.45, -0.45, 0.2],
    [-0.35, 0.45, -0.6, 0.18],
    [-0.5, 0.7, -0.55, 0.17],
    [0.55, 0.45, -0.5, 0.2],
    [0.5, 0.7, -0.5, 0.15],
  ] as const) {
    m.turret.add(mesh(new THREE.SphereGeometry(r, 10, 8), ball, [x, y, z]));
  }
  // A big snowball peeking out of the muzzle.
  m.barrel.add(mesh(new THREE.SphereGeometry(0.3, 14, 10), ball, [0, 0, 1.45]));
  shadow(m.root);
  return m;
}

/** An Ice Cannon with a Frost Sprayer's tank and frosty blue bands. */
function buildGlacier(): TurretModel {
  const m = buildCannon();
  const frost = clearIce();
  frost.color.set(0xd6f4ff);
  for (const x of [-0.62, 0.62]) {
    m.turret.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 12), frost, [x, 0.6, -0.45]));
    m.turret.add(mesh(new THREE.SphereGeometry(0.2, 12, 8), frost, [x, 0.95, -0.45]));
  }
  m.root.traverse((o) => {
    if (
      o instanceof THREE.Mesh &&
      o.material instanceof THREE.MeshStandardMaterial &&
      o.material.color.getHex() === 0xff7a1a
    ) {
      o.material = std(0x3ab0ff, 0.4);
    }
  });
  // An icy chunk loaded in the muzzle.
  m.barrel.add(mesh(new THREE.IcosahedronGeometry(0.26, 0), frost, [0, 0, 1.45]));
  shadow(m.root);
  return m;
}

/** An Ice Cannon fed from a bucket of frozen fish, with one sticking out of the barrel. */
function buildFishCannon(): TurretModel {
  const m = buildCannon();
  const scales = new THREE.MeshStandardMaterial({
    color: 0x9fc3d8,
    roughness: 0.25,
    metalness: 0.4,
  });
  const fish = mesh(new THREE.SphereGeometry(0.22, 12, 8), scales, [0, 0, 1.55]);
  fish.scale.set(0.5, 0.65, 1.3);
  m.barrel.add(fish);
  const tail = mesh(
    new THREE.ConeGeometry(0.16, 0.22, 4),
    scales,
    [0, 0, 1.95],
    [Math.PI / 2, 0, 0],
  );
  tail.scale.set(1, 1, 0.25);
  m.barrel.add(tail);
  m.turret.add(
    mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.42, 12), std(0x3d6f9e), [0.62, 0.2, -0.5]),
  );
  for (let i = 0; i < 3; i++) {
    const f = mesh(new THREE.SphereGeometry(0.1, 8, 6), scales, [
      0.55 + i * 0.07,
      0.45,
      -0.5 + (i - 1) * 0.07,
    ]);
    f.scale.set(0.5, 0.6, 1.4);
    f.rotation.x = -0.8;
    m.turret.add(f);
  }
  shadow(m.root);
  return m;
}
