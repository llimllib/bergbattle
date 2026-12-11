import type { Iceberg } from "./iceberg";
import type { Placement } from "./towers";

export const CELL = 2;
const EDGE_MARGIN = 0.3;
const HELM_CLEARANCE = 1.6;

export interface Cell {
  i: number;
  j: number;
}

export const cellKey = (c: Cell): string => `${c.i},${c.j}`;

/** Grid of build cells on the berg deck, in the berg's local XZ frame. */
export class BuildGrid<T> {
  private readonly occupied = new Map<string, T>();

  constructor(private readonly berg: Iceberg) {}

  cellAt(x: number, z: number): Cell {
    return { i: Math.round(x / CELL), j: Math.round(z / CELL) };
  }

  center(c: Cell): { x: number; z: number } {
    return { x: c.i * CELL, z: c.j * CELL };
  }

  /** Whether the whole cell lies on the deck and clear of the helm. */
  onDeck(c: Cell): boolean {
    const { x, z } = this.center(c);
    const h = CELL / 2;
    for (const [dx, dz] of [
      [-h, -h],
      [h, -h],
      [-h, h],
      [h, h],
    ] as const) {
      const px = x + dx;
      const pz = z + dz;
      const r = Math.hypot(px, pz);
      if (r > this.berg.radiusAt(Math.atan2(pz, px)) * 0.95 - EDGE_MARGIN) return false;
    }
    const helm = this.berg.helmPos;
    const stand = this.berg.helmStand;
    const hx = (helm.x + stand.x) / 2;
    const hz = (helm.z + stand.z) / 2;
    // Distance from helm area to the nearest point of the cell square.
    const nx = Math.max(Math.abs(hx - x) - h, 0);
    const nz = Math.max(Math.abs(hz - z) - h, 0);
    return Math.hypot(nx, nz) > HELM_CLEARANCE;
  }

  /** Whether the cell is in the outermost band of buildable cells. */
  onRim(c: Cell): boolean {
    const { x, z } = this.center(c);
    const deckR = this.berg.radiusAt(Math.atan2(z, x)) * 0.95 - EDGE_MARGIN;
    return Math.hypot(x, z) > deckR - CELL * 1.6;
  }

  /** Rim cells within 45° of the bow (+Z). */
  onBow(c: Cell): boolean {
    const { x, z } = this.center(c);
    return this.onRim(c) && Math.abs(Math.atan2(x, z)) < Math.PI / 4;
  }

  allows(c: Cell, placement: Placement): boolean {
    if (!this.onDeck(c)) return false;
    if (placement === "rim") return this.onRim(c);
    if (placement === "bow") return this.onBow(c);
    return true;
  }

  /** Yaw that points local +Z outward from the berg's center through this cell. */
  outwardYaw(c: Cell): number {
    const { x, z } = this.center(c);
    return Math.atan2(x, z);
  }

  get(c: Cell): T | undefined {
    return this.occupied.get(cellKey(c));
  }

  set(c: Cell, v: T): void {
    this.occupied.set(cellKey(c), v);
  }

  delete(c: Cell): void {
    this.occupied.delete(cellKey(c));
  }
}
