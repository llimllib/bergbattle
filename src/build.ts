import * as THREE from "three";
import { BuildGrid, CELL, type Cell } from "./grid";
import { DECK_Y, type Iceberg } from "./iceberg";
import { TOWER_STATS, Tower, buildTowerModel, type TowerKind } from "./towers";

export const BUILD_RANGE = 6;
const SELL_REFUND = 0.5;

const OK = new THREE.Color(0x66ff99);
const BAD = new THREE.Color(0xff5555);

export type BuildResult =
  | { ok: true; fishDelta: number; message: string }
  | { ok: false; message: string };

/** Lets the penguin place and sell towers on the berg deck with the mouse. */
export class Builder {
  selected: TowerKind | null = null;
  readonly towers: Tower[] = [];
  private readonly grid: BuildGrid<Tower>;
  private readonly cells = new Map<Tower, Cell>();
  private hover: Cell | null = null;
  private readonly pointer = new THREE.Vector2(-9, -9);
  private readonly raycaster = new THREE.Raycaster();

  private readonly ghosts: Record<TowerKind, THREE.Group>;
  private readonly ghostMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  private readonly tile: THREE.Mesh;
  private readonly rangeRing: THREE.Mesh;
  private readonly reachRing: THREE.Mesh;

  constructor(
    private readonly berg: Iceberg,
    private readonly camera: THREE.Camera,
  ) {
    this.grid = new BuildGrid<Tower>(berg);

    const ghost = (kind: TowerKind) => {
      const g = buildTowerModel(kind).root;
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = this.ghostMat;
          o.castShadow = false;
        }
      });
      g.visible = false;
      berg.root.add(g);
      return g;
    };
    this.ghosts = { blaster: ghost("blaster"), cannon: ghost("cannon") };

    this.tile = new THREE.Mesh(
      new THREE.PlaneGeometry(CELL * 0.94, CELL * 0.94).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.tile.visible = false;
    berg.root.add(this.tile);

    const ring = (color: number, opacity: number) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.97, 1, 96).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
      );
      m.visible = false;
      m.renderOrder = 5;
      berg.root.add(m);
      return m;
    };
    this.rangeRing = ring(0xffffff, 0.5);
    this.reachRing = ring(0xff7a1a, 0.6);
  }

  setPointer(ndcX: number, ndcY: number): void {
    this.pointer.set(ndcX, ndcY);
  }

  select(kind: TowerKind | null): void {
    this.selected = this.selected === kind ? null : kind;
  }

  update(penguinLocal: THREE.Vector3, fish: number): void {
    this.hover = this.pickCell();
    for (const g of Object.values(this.ghosts)) g.visible = false;
    this.tile.visible = false;
    this.rangeRing.visible = false;
    this.reachRing.visible = this.selected !== null;
    this.reachRing.position.set(penguinLocal.x, DECK_Y + 0.03, penguinLocal.z);
    this.reachRing.scale.setScalar(BUILD_RANGE);

    const c = this.hover;
    if (!c) return;
    const { x, z } = this.grid.center(c);
    const existing = this.grid.get(c);

    if (this.selected && !existing) {
      const ok =
        this.grid.onDeck(c) &&
        this.inReach(c, penguinLocal) &&
        fish >= TOWER_STATS[this.selected].cost;
      const color = ok ? OK : BAD;
      const g = this.ghosts[this.selected];
      g.visible = true;
      g.position.set(x, DECK_Y, z);
      this.ghostMat.color.copy(color);
      this.showTile(x, z, color);
      this.showRange(x, z, TOWER_STATS[this.selected].range);
    } else if (existing) {
      this.showTile(x, z, new THREE.Color(0xffd27a));
      this.showRange(x, z, existing.stats.range);
    }
  }

  tryPlace(penguinLocal: THREE.Vector3, fish: number): BuildResult | null {
    const c = this.hover;
    const kind = this.selected;
    if (!c || !kind) return null;
    const stats = TOWER_STATS[kind];
    if (this.grid.get(c)) return { ok: false, message: "Something's already built there" };
    if (!this.grid.onDeck(c)) return { ok: false, message: "Can't build there" };
    if (!this.inReach(c, penguinLocal)) return { ok: false, message: "Too far: waddle closer!" };
    if (fish < stats.cost) return { ok: false, message: `Need ${stats.cost} fish` };

    const tower = new Tower(kind);
    const { x, z } = this.grid.center(c);
    tower.root.position.set(x, DECK_Y, z);
    this.berg.root.add(tower.root);
    this.grid.set(c, tower);
    this.cells.set(tower, c);
    this.towers.push(tower);
    return { ok: true, fishDelta: -stats.cost, message: `Built ${stats.name}` };
  }

  trySell(penguinLocal: THREE.Vector3): BuildResult | null {
    const c = this.hover;
    if (!c) return null;
    const tower = this.grid.get(c);
    if (!tower) return null;
    if (!this.inReach(c, penguinLocal)) return { ok: false, message: "Too far: waddle closer!" };
    this.berg.root.remove(tower.root);
    this.grid.delete(c);
    this.cells.delete(tower);
    this.towers.splice(this.towers.indexOf(tower), 1);
    const refund = Math.floor(tower.stats.cost * SELL_REFUND);
    return { ok: true, fishDelta: refund, message: `Sold for ${refund} fish` };
  }

  /** Push a walker (berg-local) out of tower footprints. */
  collide(p: THREE.Vector3, radius: number): void {
    for (const t of this.towers) {
      const dx = p.x - t.root.position.x;
      const dz = p.z - t.root.position.z;
      const d = Math.hypot(dx, dz);
      const min = CELL * 0.45 + radius;
      if (d < min && d > 1e-4) {
        p.x += (dx / d) * (min - d);
        p.z += (dz / d) * (min - d);
      }
    }
  }

  private inReach(c: Cell, penguinLocal: THREE.Vector3): boolean {
    const { x, z } = this.grid.center(c);
    return Math.hypot(x - penguinLocal.x, z - penguinLocal.z) <= BUILD_RANGE;
  }

  private showTile(x: number, z: number, color: THREE.Color): void {
    this.tile.visible = true;
    this.tile.position.set(x, DECK_Y + 0.02, z);
    (this.tile.material as THREE.MeshBasicMaterial).color.copy(color);
  }

  private showRange(x: number, z: number, range: number): void {
    this.rangeRing.visible = true;
    this.rangeRing.position.set(x, DECK_Y + 0.04, z);
    this.rangeRing.scale.setScalar(range);
  }

  /** Cell under the mouse, found by intersecting the deck plane in berg-local space. */
  private pickCell(): Cell | null {
    if (Math.abs(this.pointer.x) > 1 || Math.abs(this.pointer.y) > 1) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const inv = this.berg.root.matrixWorld.clone().invert();
    const ray = this.raycaster.ray.clone().applyMatrix4(inv);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DECK_Y);
    const hit = ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return null;
    const c = this.grid.cellAt(hit.x, hit.z);
    // Only allow cells that are at least partly on the berg.
    return Math.hypot(hit.x, hit.z) < this.berg.radius * 1.05 ? c : null;
  }
}
