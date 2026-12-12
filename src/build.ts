import * as THREE from "three";
import { BuildGrid, CELL, type Cell } from "./grid";
import { DECK_Y, type Iceberg } from "./iceberg";
import {
  HarpoonStation,
  TOWER_INFO,
  type Tower,
  type TowerKind,
  createTower,
  mergeFor,
  mergeKnown,
  mergeResult,
} from "./towers";
import { loadKnownMerges, markMergeKnown } from "./save";

export const BUILD_RANGE = 6;
const SELL_REFUND = 2 / 3;

const OK = new THREE.Color(0x66ff99);
const MERGE = new THREE.Color(0xffc83c);
const BAD = new THREE.Color(0xff5555);

export type BuildResult =
  | { ok: true; fishDelta: number; message: string }
  | { ok: false; message: string };

export function sellValue(t: Tower): number {
  return Math.floor(t.info.cost * SELL_REFUND);
}

/** Lets the penguin place and sell towers on the berg deck with the mouse. */
export class Builder {
  selected: TowerKind | null = null;
  /** Extra reach from the chosen creature (Emperor penguins have long flippers). */
  reachBonus = 0;
  readonly towers: Tower[] = [];
  private readonly grid: BuildGrid<Tower>;
  private hover: Cell | null = null;
  /** A tower temporarily hidden while its merge result is previewed in its place. */
  private hiddenForPreview: Tower | null = null;
  private readonly pointer = new THREE.Vector2(-9, -9);
  private readonly raycaster = new THREE.Raycaster();

  private readonly ghosts = new Map<TowerKind, THREE.Object3D>();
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

  /** Tower under the mouse, if any (for HUD hints). */
  get hovered(): Tower | undefined {
    return this.hover ? this.grid.get(this.hover) : undefined;
  }

  update(penguinLocal: THREE.Vector3, fish: number, active: boolean): void {
    if (this.hiddenForPreview) this.hiddenForPreview.root.visible = true;
    this.hiddenForPreview = null;
    this.hover = active ? this.pickCell() : null;
    for (const g of this.ghosts.values()) g.visible = false;
    this.tile.visible = false;
    this.rangeRing.visible = false;
    this.reachRing.visible = active && this.selected !== null;
    this.reachRing.position.set(penguinLocal.x, DECK_Y + 0.03, penguinLocal.z);
    this.reachRing.scale.setScalar(BUILD_RANGE + this.reachBonus);

    const c = this.hover;
    if (!c) return;
    const { x, z } = this.grid.center(c);
    const existing = this.grid.get(c);

    if (this.selected && !existing) {
      const info = TOWER_INFO[this.selected];
      const ok =
        this.grid.allows(c, info.placement) && this.inReach(c, penguinLocal) && fish >= info.cost;
      const color = ok ? OK : BAD;
      const g = this.ghost(this.selected);
      g.visible = true;
      g.position.set(x, DECK_Y, z);
      g.rotation.y = info.placement === "deck" ? 0 : this.grid.outwardYaw(c);
      this.ghostMat.color.copy(color);
      this.showTile(x, z, color);
      this.showRange(x, z, info.range);
    } else if (existing) {
      const merged = this.selected ? mergeResult(this.selected, existing.kind) : null;
      if (merged && this.selected) {
        // Preview what they'd merge into, in the old tower's place.
        const ok = this.inReach(c, penguinLocal) && fish >= TOWER_INFO[this.selected].cost;
        existing.root.visible = false;
        this.hiddenForPreview = existing;
        const g = this.ghost(merged);
        g.visible = true;
        g.position.set(x, DECK_Y, z);
        g.rotation.y = 0;
        this.ghostMat.color.copy(ok ? MERGE : BAD);
        this.showTile(x, z, ok ? MERGE : BAD);
        this.showRange(x, z, TOWER_INFO[merged].range);
      } else {
        this.showTile(x, z, new THREE.Color(0xffd27a));
        this.showRange(x, z, existing.info.range);
      }
    }
  }

  /** If the selected defense would merge with the one under the mouse: what it'd make. */
  get mergePreview(): { adding: TowerKind; onto: TowerKind; result: TowerKind } | null {
    const existing = this.hovered;
    if (!existing || !this.selected) return null;
    const result = mergeResult(this.selected, existing.kind);
    return result ? { adding: this.selected, onto: existing.kind, result } : null;
  }

  tryPlace(penguinLocal: THREE.Vector3, fish: number): BuildResult | null {
    const c = this.hover;
    const kind = this.selected;
    if (!c || !kind) return null;
    const info = TOWER_INFO[kind];
    const existing = this.grid.get(c);
    if (existing) {
      const merged = mergeResult(kind, existing.kind);
      if (!merged) return { ok: false, message: "Something's already built there" };
      if (!this.inReach(c, penguinLocal)) return { ok: false, message: "Too far: waddle closer!" };
      if (fish < info.cost) return { ok: false, message: `Need ${info.cost} fish` };
      // Swap the old tower for the merged one, in place.
      existing.dispose();
      this.berg.root.remove(existing.root);
      this.towers.splice(this.towers.indexOf(existing), 1);
      if (this.hiddenForPreview === existing) this.hiddenForPreview = null;
      const tower = createTower(merged);
      tower.root.position.copy(existing.root.position);
      this.berg.root.add(tower.root);
      this.grid.set(c, tower);
      this.towers.push(tower);
      this.selected = null;
      const recipe = mergeFor(merged);
      const discovered = !!recipe && !mergeKnown(recipe, loadKnownMerges());
      markMergeKnown(merged);
      return {
        ok: true,
        fishDelta: -info.cost,
        message: discovered
          ? `🔮 Secret recipe discovered: ${TOWER_INFO[merged].name}!`
          : `✨ Merged into a ${TOWER_INFO[merged].name}!`,
      };
    }
    if (!this.grid.allows(c, info.placement)) {
      const where =
        info.placement === "rim"
          ? "on the edge of the berg"
          : info.placement === "bow"
            ? "on the front edge of the berg"
            : "there";
      return { ok: false, message: `${info.name} must go ${where}` };
    }
    if (!this.inReach(c, penguinLocal)) return { ok: false, message: "Too far: waddle closer!" };
    if (fish < info.cost) return { ok: false, message: `Need ${info.cost} fish` };

    const tower = createTower(kind);
    const { x, z } = this.grid.center(c);
    tower.root.position.set(x, DECK_Y, z);
    if (info.placement !== "deck") tower.root.rotation.y = this.grid.outwardYaw(c);
    this.berg.root.add(tower.root);
    this.grid.set(c, tower);
    this.towers.push(tower);
    return { ok: true, fishDelta: -info.cost, message: `Built ${info.name}` };
  }

  trySell(penguinLocal: THREE.Vector3): BuildResult | null {
    const c = this.hover;
    if (!c) return null;
    const tower = this.grid.get(c);
    if (!tower) return null;
    if (!this.inReach(c, penguinLocal)) return { ok: false, message: "Too far: waddle closer!" };
    if (tower instanceof HarpoonStation && tower.manned) {
      return { ok: false, message: "Someone's manning that" };
    }
    tower.dispose();
    this.berg.root.remove(tower.root);
    this.grid.delete(c);
    this.towers.splice(this.towers.indexOf(tower), 1);
    const refund = sellValue(tower);
    return { ok: true, fishDelta: refund, message: `Sold for ${refund} fish` };
  }

  /** Nearest harpoon station within `reach` of a berg-local point. */
  harpoonNear(p: THREE.Vector3, reach: number): HarpoonStation | null {
    let best: HarpoonStation | null = null;
    let bestD = reach;
    for (const t of this.towers) {
      if (!(t instanceof HarpoonStation)) continue;
      const d = Math.hypot(p.x - t.root.position.x, p.z - t.root.position.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  /** Where the mouse ray meets sea level, in world space. */
  pointerOnWater(): THREE.Vector3 | null {
    if (Math.abs(this.pointer.x) > 1 || Math.abs(this.pointer.y) > 1) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const sea = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    return this.raycaster.ray.intersectPlane(sea, new THREE.Vector3());
  }

  private ghost(kind: TowerKind): THREE.Object3D {
    let g = this.ghosts.get(kind);
    if (!g) {
      g = createTower(kind).root;
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = this.ghostMat;
          o.castShadow = false;
          o.receiveShadow = false;
        }
      });
      this.berg.root.add(g);
      this.ghosts.set(kind, g);
    }
    return g;
  }

  private inReach(c: Cell, penguinLocal: THREE.Vector3): boolean {
    const { x, z } = this.grid.center(c);
    return Math.hypot(x - penguinLocal.x, z - penguinLocal.z) <= BUILD_RANGE + this.reachBonus;
  }

  private showTile(x: number, z: number, color: THREE.Color): void {
    this.tile.visible = true;
    this.tile.position.set(x, DECK_Y + 0.02, z);
    (this.tile.material as THREE.MeshBasicMaterial).color.copy(color);
  }

  private showRange(x: number, z: number, range: number): void {
    if (range <= 0) return;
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
    return Math.hypot(hit.x, hit.z) < this.berg.radius * 1.05 ? c : null;
  }
}
