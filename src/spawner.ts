import * as THREE from "three";
import type { EnemyKind } from "./enemies";

const SPAWN_DISTANCE = 70;
const FIRST_INTERMISSION = 30;
const INTERMISSION = 15;

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

interface Pending {
  kind: EnemyKind;
  at: number; // seconds into the wave
  angle: number;
}

export type SpawnerState = "intermission" | "attack";

/** Runs the wave schedule: build time, then an attack, repeat with more enemies. */
export class Spawner {
  wave = 0;
  state: SpawnerState = "intermission";
  countdown = FIRST_INTERMISSION;
  private elapsed = 0;
  private queue: Pending[] = [];

  /** Skip the rest of the intermission. */
  callNext(): void {
    if (this.state === "intermission") this.countdown = 0;
  }

  get remainingToSpawn(): number {
    return this.queue.length;
  }

  /**
   * Advance the schedule. `onSpawn` is called with a world spawn position.
   * `liveEnemies` is how many enemies are still afloat. Returns true when a wave was just cleared.
   */
  update(
    dt: number,
    bergPos: THREE.Vector3,
    liveEnemies: number,
    onSpawn: (kind: EnemyKind, at: THREE.Vector3) => void,
  ): boolean {
    if (this.state === "intermission") {
      this.countdown -= dt;
      if (this.countdown <= 0) this.startWave();
      return false;
    }
    this.elapsed += dt;
    while (this.queue.length && this.queue[0]!.at <= this.elapsed) {
      const p = this.queue.shift()!;
      const at = new THREE.Vector3(
        bergPos.x + Math.sin(p.angle) * SPAWN_DISTANCE,
        0,
        bergPos.z + Math.cos(p.angle) * SPAWN_DISTANCE,
      );
      onSpawn(p.kind, at);
    }
    if (this.queue.length === 0 && liveEnemies === 0) {
      this.state = "intermission";
      this.countdown = INTERMISSION;
      return true;
    }
    return false;
  }

  private startWave(): void {
    this.wave++;
    this.state = "attack";
    this.elapsed = 0;
    const n = this.wave;
    const rafts = 2 + n;
    const kayaks = Math.max(0, (n - 1) * 2);
    // Attacks come from one direction early on, more directions later.
    const fronts = Math.min(1 + Math.floor((n - 1) / 2), 4);
    const base = Math.random() * Math.PI * 2;
    const kinds: EnemyKind[] = shuffle([
      ...Array.from({ length: rafts }, () => "raft" as const),
      ...Array.from({ length: kayaks }, () => "kayak" as const),
    ]);
    const gap = Math.max(0.6, 2.2 - n * 0.15);
    this.queue = kinds.map((kind, i) => ({
      kind,
      at: i * gap,
      angle: base + ((i % fronts) / fronts) * Math.PI * 2 + (Math.random() - 0.5) * 0.5,
    }));
  }
}
