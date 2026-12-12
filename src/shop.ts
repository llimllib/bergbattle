import * as THREE from "three";
import { SHOP_ORDER, TOWER_INFO, type TowerKind } from "./towers";

/** The peddler shows up once a minute. */
export const VISIT_EVERY = 60;
const ARRIVE = 5;
const DOCKED = 20;
const LEAVE = 5;
const OFFERS_PER_VISIT = 3;
const FAR = 70;

export const REPAIR = { hp: 20, cost: 10 };

export type ShopState = "away" | "arriving" | "docked" | "leaving";

/** The Puffin Peddler: a merchant boat that visits every minute selling new weapons. */
export class Shop {
  readonly boat: THREE.Group;
  state: ShopState = "away";
  /** Bumped every visit (and on purchases) so the HUD knows to redraw. */
  version = 0;
  offers: TowerKind[] = [];
  readonly unlocked: TowerKind[] = [];
  private clock = 0;
  private visit = -1;
  private readonly puffin: THREE.Group;

  constructor() {
    const built = buildBoat();
    this.boat = built.boat;
    this.puffin = built.puffin;
    this.boat.visible = false;
  }

  /** Seconds until the boat next docks (0 while it's here). */
  get untilArrival(): number {
    if (this.state !== "away") return 0;
    if (this.clock < VISIT_EVERY) return VISIT_EVERY - this.clock;
    return VISIT_EVERY - ((this.clock - VISIT_EVERY) % VISIT_EVERY);
  }

  /** Seconds the shop stays open (only meaningful while docked). */
  get untilDeparture(): number {
    const p = (this.clock - VISIT_EVERY) % VISIT_EVERY;
    return Math.max(0, ARRIVE + DOCKED - p);
  }

  get open(): boolean {
    return this.state === "docked";
  }

  /** Skip ahead so the boat arrives now (debug/testing). */
  summon(): void {
    const p = this.clock < VISIT_EVERY ? -1 : (this.clock - VISIT_EVERY) % VISIT_EVERY;
    if (p >= 0 && p < ARRIVE + DOCKED) return;
    this.clock = this.clock < VISIT_EVERY ? VISIT_EVERY : this.clock + (VISIT_EVERY - p);
  }

  isUnlocked(kind: TowerKind): boolean {
    return this.unlocked.includes(kind);
  }

  price(kind: TowerKind): number {
    return TOWER_INFO[kind].unlock ?? 0;
  }

  /** Unlock a weapon. The caller handles fish. */
  unlock(kind: TowerKind): void {
    if (this.isUnlocked(kind)) return;
    this.unlocked.push(kind);
    this.offers = this.offers.filter((k) => k !== kind);
    this.version++;
  }

  update(dt: number, t: number, bergRadius: number): void {
    this.clock += dt;
    if (this.clock < VISIT_EVERY) {
      this.setState("away");
    } else {
      const v = Math.floor((this.clock - VISIT_EVERY) / VISIT_EVERY);
      if (v !== this.visit) {
        this.visit = v;
        this.rollOffers();
      }
      const p = (this.clock - VISIT_EVERY) % VISIT_EVERY;
      this.setState(
        p < ARRIVE
          ? "arriving"
          : p < ARRIVE + DOCKED
            ? "docked"
            : p < ARRIVE + DOCKED + LEAVE
              ? "leaving"
              : "away",
      );
      this.placeBoat(p, t, bergRadius);
    }
    this.puffin.rotation.y = -Math.PI / 2 + Math.sin(t * 1.5) * 0.4;
    this.puffin.position.y =
      0.75 + Math.abs(Math.sin(t * 4)) * (this.state === "docked" ? 0.06 : 0);
  }

  private setState(s: ShopState): void {
    if (s === this.state) return;
    this.state = s;
    this.version++;
    this.boat.visible = s !== "away";
  }

  private rollOffers(): void {
    const locked = SHOP_ORDER.filter((k) => !this.isUnlocked(k));
    const pool = [...locked];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    this.offers = pool.slice(0, OFFERS_PER_VISIT);
    this.version++;
  }

  /** Sail in from the starboard side, tie up alongside, then sail away (berg-local). */
  private placeBoat(p: number, t: number, bergRadius: number): void {
    const dock = bergRadius * 1.15 + 2.2;
    let x: number;
    let yaw: number;
    if (p < ARRIVE) {
      const k = 1 - (1 - p / ARRIVE) ** 2; // ease out
      x = FAR + (dock - FAR) * k;
      yaw = -Math.PI / 2 + (Math.PI / 2) * Math.max(0, (p - ARRIVE + 1.5) / 1.5);
    } else if (p < ARRIVE + DOCKED) {
      x = dock;
      yaw = 0;
    } else {
      const k = ((p - ARRIVE - DOCKED) / LEAVE) ** 2; // ease in
      x = dock + (FAR - dock) * k;
      yaw = (Math.PI / 2) * Math.min(1, (p - ARRIVE - DOCKED) / 1.5);
    }
    this.boat.position.set(x, -0.1 + Math.sin(t * 1.8) * 0.12, 1.5);
    this.boat.rotation.set(Math.sin(t * 1.3) * 0.04, yaw, Math.sin(t * 1.6) * 0.06);
  }
}

function signTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = "#1d3b5a";
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = "#ffcf5a";
    g.lineWidth = 8;
    g.strokeRect(6, 6, 500, 116);
    g.fillStyle = "#ffcf5a";
    g.font = "bold 58px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("PUFFIN PEDDLER", 256, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const std = (color: number, roughness = 0.7) =>
  new THREE.MeshStandardMaterial({ color, roughness });

function buildBoat(): { boat: THREE.Group; puffin: THREE.Group } {
  const boat = new THREE.Group();
  const teal = std(0x1f8a8a, 0.5);
  const hull = new THREE.Mesh(
    new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    teal,
  );
  hull.scale.set(1.5, 0.9, 3.4);
  hull.position.y = 0.5;
  boat.add(hull);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 30), std(0xf4f0e6));
  rail.scale.set(1.5, 3.4, 1);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 0.52;
  boat.add(rail);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 24), std(0xb88a5a));
  deck.scale.set(1.42, 1, 3.3);
  deck.position.y = 0.45;
  boat.add(deck);

  // Striped market awning on four poles.
  const pole = std(0x8a5a32);
  for (const [x, z] of [
    [-1, -1.6],
    [1, -1.6],
    [-1, 0.6],
    [1, 0.6],
  ] as const) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), pole);
    p.position.set(x, 1.55, z);
    boat.add(p);
  }
  for (let i = 0; i < 6; i++) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.06, 2.5),
      std(i % 2 ? 0xffffff : 0xe0473c, 0.8),
    );
    stripe.position.set(-1.0 + i * 0.4, 2.7 + Math.sin((i / 5) * Math.PI) * 0.25, -0.5);
    boat.add(stripe);
  }
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.6),
    new THREE.MeshStandardMaterial({ map: signTexture(), side: THREE.DoubleSide, roughness: 0.6 }),
  );
  sign.position.set(-1.25, 2.3, -0.5);
  sign.rotation.y = -Math.PI / 2;
  boat.add(sign);

  // Wares: crates, a barrel of fish, a gleaming new weapon on display.
  const crate = std(0xa0703c);
  for (const [x, z, s] of [
    [0.6, -1.2, 0.6],
    [0.6, -0.5, 0.5],
    [-0.5, 1.6, 0.55],
  ] as const) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crate);
    c.position.set(x, 0.5 + s / 2, z);
    boat.add(c);
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 12), std(0x6b4a2e));
  barrel.position.set(-0.6, 0.8, -1.3);
  boat.add(barrel);
  for (let i = 0; i < 4; i++) {
    const fish = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), std(0xb8c8d8, 0.3));
    fish.scale.set(0.6, 0.6, 2);
    fish.position.set(-0.6 + (i - 1.5) * 0.12, 1.15, -1.3);
    fish.rotation.x = 1.2;
    boat.add(fish);
  }
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.25),
    new THREE.MeshStandardMaterial({ color: 0x9ef0ff, emissive: 0x3ab8ff, emissiveIntensity: 0.8 }),
  );
  gem.position.set(0.6, 1.35, -1.2);
  boat.add(gem);

  // The peddler: a puffin in a captain's cap.
  const puffin = new THREE.Group();
  puffin.position.set(0, 0.75, 0.2);
  const black = std(0x1d2028, 0.5);
  const white = std(0xf6f4ee, 0.6);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), black);
  body.scale.set(1, 1.3, 0.9);
  body.position.y = 0.5;
  puffin.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), white);
  belly.scale.set(1, 1.2, 0.7);
  belly.position.set(0, 0.45, 0.14);
  puffin.add(belly);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), black);
  head.position.y = 1.15;
  puffin.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), white);
  face.scale.set(1.1, 0.9, 0.6);
  face.position.set(0, 1.13, 0.14);
  puffin.add(face);
  // The famous beak: tall, flat, banded orange/yellow/grey.
  const beakColors = [0x6b7380, 0xffc83c, 0xf05a28];
  beakColors.forEach((c, i) => {
    const band = new THREE.Mesh(new THREE.ConeGeometry(0.16 - i * 0.035, 0.12, 4), std(c, 0.4));
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.55, 1, 1.6);
    band.position.set(0, 1.08, 0.36 + i * 0.09);
    puffin.add(band);
  });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), std(0x050505, 0.2));
    eye.position.set(s * 0.11, 1.2, 0.3);
    puffin.add(eye);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), std(0xff7a1a));
    foot.scale.set(0.1, 0.04, 0.16);
    foot.position.set(s * 0.14, 0.02, 0.12);
    puffin.add(foot);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.16, 16), std(0x1d3b5a));
  cap.position.y = 1.4;
  puffin.add(cap);
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16, 1, false, -Math.PI / 2, Math.PI),
    std(0x111111),
  );
  brim.position.set(0, 1.33, 0.12);
  puffin.add(brim);
  boat.add(puffin);

  boat.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return { boat, puffin };
}
