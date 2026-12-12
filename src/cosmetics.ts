import * as THREE from "three";
import type { HeadAnchor } from "./creatures";

export type Pattern =
  | "dots"
  | "plain"
  | "stripes"
  | "snowflakes"
  | "flames"
  | "checker"
  | "fishbone";

export interface Headband {
  id: string;
  name: string;
  color: number;
  accent: number;
  pattern: Pattern;
  metallic?: boolean;
}

/** The orange polka-dot bandanna is the default; the rest are found as treasure. */
export const HEADBANDS: readonly Headband[] = [
  { id: "orange", name: "Battle Orange", color: 0xff7a1a, accent: 0xffffff, pattern: "dots" },
  { id: "crimson", name: "Crimson", color: 0xc8102e, accent: 0x7a0a1c, pattern: "plain" },
  { id: "frost", name: "Frostbite", color: 0x5fc4ff, accent: 0xffffff, pattern: "snowflakes" },
  { id: "forest", name: "Pine Stripe", color: 0x2e7d4f, accent: 0xd8f0c8, pattern: "stripes" },
  { id: "royal", name: "Royal Purple", color: 0x6a3fb5, accent: 0xffd24a, pattern: "dots" },
  { id: "flame", name: "Hot Head", color: 0x2a1a14, accent: 0xff8a1a, pattern: "flames" },
  { id: "checker", name: "Checkered Flag", color: 0x111111, accent: 0xffffff, pattern: "checker" },
  { id: "fishbone", name: "Fishbone", color: 0x1f8a8a, accent: 0xf4f0e6, pattern: "fishbone" },
  {
    id: "gold",
    name: "Champion Gold",
    color: 0xffc83c,
    accent: 0xfff2b0,
    pattern: "plain",
    metallic: true,
  },
];

export interface Hat {
  id: string;
  name: string;
  /** Build at the top of a head of radius `r` (origin = head center). */
  build(r: number): THREE.Group;
}

const std = (color: number, roughness = 0.6, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function mesh(
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
) {
  const x = new THREE.Mesh(geo, m);
  x.position.set(...pos);
  return x;
}

export const HATS: readonly Hat[] = [
  { id: "none", name: "No hat", build: () => new THREE.Group() },
  {
    id: "captain",
    name: "Captain's Cap",
    build: (r) => {
      const g = new THREE.Group();
      g.add(
        mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.95, r * 0.45, 20), std(0x1d3b5a), [
          0,
          r * 0.95,
          0,
        ]),
      );
      g.add(
        mesh(new THREE.CylinderGeometry(r * 0.97, r * 0.97, r * 0.1, 20), std(0xffc83c, 0.3, 0.6), [
          0,
          r * 0.8,
          0,
        ]),
      );
      const brim = mesh(
        new THREE.CylinderGeometry(r * 0.7, r * 0.7, r * 0.06, 20, 1, false, -Math.PI / 2, Math.PI),
        std(0x111111),
        [0, r * 0.74, r * 0.45],
      );
      g.add(brim);
      g.add(
        mesh(new THREE.SphereGeometry(r * 0.1, 10, 8), std(0xffc83c, 0.3, 0.6), [
          0,
          r * 1.0,
          r * 0.88,
        ]),
      );
      return g;
    },
  },
  {
    id: "beanie",
    name: "Pom-pom Beanie",
    build: (r) => {
      const g = new THREE.Group();
      const knit = new THREE.MeshStandardMaterial({
        map: stripeTexture(0xd8342a, 0xffffff),
        roughness: 1,
      });
      g.add(
        mesh(new THREE.SphereGeometry(r * 1.03, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), knit, [
          0,
          r * 0.45,
          0,
        ]),
      );
      g.add(
        mesh(new THREE.TorusGeometry(r * 0.98, r * 0.12, 8, 24), std(0xd8342a, 1), [
          0,
          r * 0.47,
          0,
        ]).rotateX(Math.PI / 2),
      );
      g.add(mesh(new THREE.IcosahedronGeometry(r * 0.28, 1), std(0xffffff, 1), [0, r * 1.55, 0]));
      return g;
    },
  },
  {
    id: "tusks",
    name: "Tusk Helmet",
    build: (r) => {
      const g = new THREE.Group();
      g.add(
        mesh(
          new THREE.SphereGeometry(r * 1.05, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
          std(0x8a8f96, 0.35, 0.6),
          [0, r * 0.35, 0],
        ),
      );
      g.add(
        mesh(new THREE.TorusGeometry(r * 1.02, r * 0.07, 6, 24), std(0x6b4a2e), [
          0,
          r * 0.38,
          0,
        ]).rotateX(Math.PI / 2),
      );
      for (const s of [-1, 1]) {
        const tusk = mesh(new THREE.ConeGeometry(r * 0.16, r * 1.1, 10), std(0xf1e8d0, 0.35), [
          s * r * 0.95,
          r * 1.05,
          0,
        ]);
        tusk.rotation.z = -s * 0.7;
        g.add(tusk);
      }
      return g;
    },
  },
  {
    id: "goggles",
    name: "Aviator Goggles",
    build: (r) => {
      const g = new THREE.Group();
      g.add(
        mesh(new THREE.TorusGeometry(r * 1.0, r * 0.08, 6, 28), std(0x5a3a22, 0.8), [
          0,
          r * 0.55,
          0,
        ]).rotateX(Math.PI / 2 - 0.3),
      );
      for (const s of [-1, 1]) {
        const lens = mesh(
          new THREE.CylinderGeometry(r * 0.26, r * 0.26, r * 0.18, 16),
          std(0x8a6a3a, 0.4, 0.5),
          [s * r * 0.32, r * 0.8, r * 0.78],
        );
        lens.rotation.x = Math.PI / 2 - 0.5;
        g.add(lens);
        const glass = mesh(
          new THREE.CircleGeometry(r * 0.2, 16),
          new THREE.MeshStandardMaterial({
            color: 0xffb84a,
            roughness: 0.05,
            metalness: 0.3,
            emissive: 0x553300,
          }),
          [s * r * 0.32, r * 0.85, r * 0.87],
        );
        glass.rotation.x = -0.5;
        g.add(glass);
      }
      return g;
    },
  },
  {
    id: "fish",
    name: "Fish Hat",
    build: (r) => {
      // A whole fish, flopped across the head. Very stylish.
      const g = new THREE.Group();
      const scales = std(0x8fb7cf, 0.3, 0.4);
      const fish = mesh(new THREE.SphereGeometry(r * 0.5, 16, 10), scales, [0, r * 1.05, 0]);
      fish.scale.set(0.55, 0.45, 1.5);
      g.add(fish);
      const tail = mesh(new THREE.ConeGeometry(r * 0.3, r * 0.4, 4), scales, [
        0,
        r * 1.05,
        -r * 0.85,
      ]);
      tail.rotation.x = Math.PI / 2;
      tail.scale.set(1, 1, 0.2);
      g.add(tail);
      for (const s of [-1, 1]) {
        g.add(
          mesh(new THREE.SphereGeometry(r * 0.06, 8, 6), std(0x111111, 0.2), [
            s * r * 0.16,
            r * 1.13,
            r * 0.55,
          ]),
        );
      }
      return g;
    },
  },
  {
    id: "crown",
    name: "Warlord's Crown",
    build: (r) => {
      const g = new THREE.Group();
      const gold = std(0xffc83c, 0.25, 0.8);
      g.add(
        mesh(new THREE.CylinderGeometry(r * 0.75, r * 0.8, r * 0.35, 16, 1, true), gold, [
          0,
          r * 0.95,
          0,
        ]),
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(
          mesh(new THREE.ConeGeometry(r * 0.13, r * 0.4, 5), gold, [
            Math.cos(a) * r * 0.75,
            r * 1.3,
            Math.sin(a) * r * 0.75,
          ]),
        );
      }
      const gem = new THREE.MeshStandardMaterial({
        color: 0xd8102e,
        emissive: 0x500010,
        roughness: 0.1,
      });
      g.add(mesh(new THREE.OctahedronGeometry(r * 0.14), gem, [0, r * 0.98, r * 0.8]));
      return g;
    },
  },
];

/** Everything that can be found as treasure. */
export const FINDABLE: readonly string[] = [
  ...HEADBANDS.filter((h) => h.id !== "orange").map((h) => `band:${h.id}`),
  ...HATS.filter((h) => h.id !== "none").map((h) => `hat:${h.id}`),
];

export function cosmeticName(id: string): string {
  const [kind, key] = id.split(":");
  if (kind === "band") return `${HEADBANDS.find((h) => h.id === key)?.name ?? key} headband`;
  return HATS.find((h) => h.id === key)?.name ?? key ?? id;
}

export const headband = (id: string): Headband =>
  HEADBANDS.find((h) => h.id === id) ?? HEADBANDS[0]!;
export const hat = (id: string): Hat => HATS.find((h) => h.id === id) ?? HATS[0]!;

// ---------------------------------------------------------------------------
// Headband textures, drawn once per style and wrapped around the band.

const textures = new Map<string, THREE.CanvasTexture>();

function canvasTexture(
  key: string,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  let tex = textures.get(key);
  if (tex) return tex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) draw(g, c.width, c.height);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textures.set(key, tex);
  return tex;
}

const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

function stripeTexture(a: number, b: number): THREE.CanvasTexture {
  return canvasTexture(`beanie:${a}:${b}`, (g, w, h) => {
    g.fillStyle = css(a);
    g.fillRect(0, 0, w, h);
    g.fillStyle = css(b);
    for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 6);
  });
}

export function headbandTexture(band: Headband): THREE.CanvasTexture {
  return canvasTexture(`band:${band.id}`, (g, w, h) => {
    g.fillStyle = css(band.color);
    g.fillRect(0, 0, w, h);
    g.fillStyle = css(band.accent);
    g.strokeStyle = css(band.accent);
    switch (band.pattern) {
      case "dots":
        for (let x = 16; x < w; x += 32) {
          g.beginPath();
          g.arc(x, h / 2, 6, 0, Math.PI * 2);
          g.fill();
        }
        break;
      case "stripes":
        g.lineWidth = 8;
        for (let x = -h; x < w + h; x += 28) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x + h, h);
          g.stroke();
        }
        break;
      case "snowflakes":
        g.lineWidth = 2.5;
        for (let x = 20; x < w; x += 42) {
          for (let k = 0; k < 3; k++) {
            const a = (k * Math.PI) / 3;
            g.beginPath();
            g.moveTo(x - Math.cos(a) * 11, h / 2 - Math.sin(a) * 11);
            g.lineTo(x + Math.cos(a) * 11, h / 2 + Math.sin(a) * 11);
            g.stroke();
          }
        }
        break;
      case "flames":
        for (let x = 0; x < w; x += 32) {
          for (const [c, s] of [
            [band.accent, 1],
            [0xffd84a, 0.55],
          ] as const) {
            g.fillStyle = css(c);
            g.beginPath();
            g.moveTo(x, h);
            g.quadraticCurveTo(x + 4, h - 30 * s, x + 16, h - 52 * s);
            g.quadraticCurveTo(x + 22, h - 26 * s, x + 32, h);
            g.fill();
          }
        }
        break;
      case "checker":
        for (let x = 0; x < w; x += 16) {
          for (let y = 0; y < h; y += 16) {
            if ((x + y) % 32 === 0) g.fillRect(x, y, 16, 16);
          }
        }
        break;
      case "fishbone":
        g.lineWidth = 3;
        for (let x = 12; x < w; x += 48) {
          const y = h / 2;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 30, y);
          for (let i = 1; i < 5; i++) {
            g.moveTo(x + i * 6, y - 8);
            g.lineTo(x + i * 6, y + 8);
          }
          g.stroke();
          g.beginPath();
          g.arc(x + 34, y, 5, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - 7, y - 7);
          g.lineTo(x - 7, y + 7);
          g.closePath();
          g.fill();
        }
        break;
      case "plain":
        g.fillStyle = "rgba(0,0,0,0.12)";
        g.fillRect(0, h * 0.75, w, h * 0.25);
        break;
    }
  });
}

/** A bandanna tied around a head; returns the fluttering tails for animation. */
export function buildBandanna(
  head: HeadAnchor,
  band: Headband,
): { group: THREE.Group; tails: THREE.Group[] } {
  const k = head.r / 0.3;
  const tex = headbandTexture(band).clone();
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  const cloth = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: band.metallic ? 0.25 : 0.8,
    metalness: band.metallic ? 0.7 : 0,
  });
  const solid = new THREE.MeshStandardMaterial({
    color: band.color,
    roughness: band.metallic ? 0.25 : 0.8,
    metalness: band.metallic ? 0.7 : 0,
  });
  const group = new THREE.Group();
  group.position.set(0, head.y + 0.12 * k, head.z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29 * k, 0.055 * k, 8, 28), cloth);
  ring.rotation.x = Math.PI / 2 - 0.25;
  ring.scale.set(1.02, 1.0, 1.6);
  group.add(ring);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075 * k, 12, 10), solid);
  knot.position.set(0, -0.03 * k, -0.31 * k);
  knot.scale.set(1.2, 0.9, 0.8);
  group.add(knot);
  const tails: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const tail = new THREE.Group();
    tail.position.set(s * 0.04 * k, -0.03 * k, -0.33 * k);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09 * k, 0.02 * k, 0.34 * k), solid);
    strip.position.z = -0.17 * k;
    tail.add(strip);
    tail.rotation.set(-0.7, s * 0.35, 0);
    tails.push(tail);
    group.add(tail);
  }
  return { group, tails };
}
