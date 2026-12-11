import type { Enemy } from "./enemies";
import type { Spawner } from "./spawner";
import { TOWER_INFO, TOWER_ORDER, type TowerKind } from "./towers";

const RADAR_RANGE = 100;

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e as T;
}

export class Hud {
  private readonly controls = el("controls");
  private readonly prompt = el("prompt");
  private readonly gauge = el("gauge");
  private readonly wave = el("wave");
  private readonly hpFill = el("hpfill");
  private readonly fish = el("fish");
  private readonly toast = el("toast");
  private readonly gameOver = el("gameover");
  private readonly gameOverText = el("gameover-text");
  private readonly radar = el<HTMLCanvasElement>("radar");
  private readonly radarCtx: CanvasRenderingContext2D;
  private readonly tools: HTMLButtonElement[] = [];
  private readonly toolInfo = el("toolinfo");
  private hoveredTool: TowerKind | null = null;
  private toastTimer = 0;

  constructor(onTool: (kind: TowerKind) => void, onRestart: () => void) {
    const ctx = this.radar.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    this.radarCtx = ctx;
    const palette = el("palette");
    TOWER_ORDER.forEach((kind, i) => {
      const info = TOWER_INFO[kind];
      const b = document.createElement("button");
      b.className = "tool";
      b.dataset["kind"] = kind;
      b.innerHTML = `<span class="key">${i + 1}</span><b>${info.name}</b>🐟 ${info.cost}`;
      palette.append(b);
      this.tools.push(b);
      b.addEventListener("pointerenter", () => (this.hoveredTool = kind));
      b.addEventListener("pointerleave", () => (this.hoveredTool = null));
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        onTool(kind);
      });
      b.addEventListener("pointerdown", (e) => e.stopPropagation());
    });
    el("restart").addEventListener("click", onRestart);
  }

  setControls(mode: "walk" | "helm" | "harpoon"): void {
    if (mode === "harpoon") {
      this.controls.innerHTML =
        "Mouse to aim &nbsp; <b>click</b> to fire &nbsp; <kbd>E</kbd> leave the harpoon<br>" +
        "<kbd>N</kbd> next wave now &nbsp; scroll to zoom";
      return;
    }
    this.controls.innerHTML =
      mode === "helm"
        ? "<kbd>A</kbd>/<kbd>D</kbd> turn the wheel &nbsp; <kbd>W</kbd>/<kbd>S</kbd> throttle &nbsp; <kbd>Space</kbd> all stop<br>" +
          "<kbd>E</kbd> leave the helm &nbsp; <kbd>N</kbd> next wave now &nbsp; scroll to zoom"
        : "<kbd>W</kbd>/<kbd>S</kbd> waddle &nbsp; <kbd>A</kbd>/<kbd>D</kbd> turn &nbsp; <kbd>E</kbd> take the wheel / man a harpoon<br>" +
          "<kbd>1</kbd>–<kbd>8</kbd> pick a defense, click deck to build, right-click to sell, <kbd>Esc</kbd> cancel<br>" +
          "<kbd>N</kbd> next wave now &nbsp; scroll to zoom";
  }

  setPrompt(text: string | null): void {
    this.prompt.style.display = text ? "block" : "none";
    if (text) this.prompt.textContent = text;
  }

  flash(message: string): void {
    this.toast.textContent = message;
    this.toast.style.opacity = "1";
    this.toastTimer = 1.6;
  }

  update(
    dt: number,
    state: {
      fish: number;
      hp: number;
      maxHp: number;
      spawner: Spawner;
      enemiesLeft: number;
      selected: TowerKind | null;
      /** Text about whatever's under the mouse on deck. */
      hoverHint: string | null;
      heading: number;
      speed: number;
      throttle: number;
      rudder: number;
    },
  ): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast.style.opacity = "0";
    }
    this.fish.textContent = `🐟 ${state.fish}`;
    this.hpFill.style.width = `${Math.max(0, (state.hp / state.maxHp) * 100)}%`;
    const sp = state.spawner;
    this.wave.textContent =
      sp.state === "intermission"
        ? `${sp.wave === 0 ? "Raiders spotted!" : `Wave ${sp.wave} repelled!`} Wave ${sp.wave + 1} in ${Math.ceil(sp.countdown)}s`
        : `Wave ${sp.wave}: ${state.enemiesLeft} raiders left`;
    for (const b of this.tools) {
      const kind = b.dataset["kind"] as TowerKind;
      b.classList.toggle("selected", state.selected === kind);
      b.classList.toggle("poor", state.fish < TOWER_INFO[kind].cost);
    }
    const shown = this.hoveredTool ?? state.selected;
    if (shown) {
      const info = TOWER_INFO[shown];
      this.toolInfo.style.display = "block";
      this.toolInfo.textContent = `${info.name} (${info.cost} fish): ${info.blurb}`;
    } else if (state.hoverHint) {
      this.toolInfo.style.display = "block";
      this.toolInfo.textContent = state.hoverHint;
    } else {
      this.toolInfo.style.display = "none";
    }

    const deg = ((((-state.heading * 180) / Math.PI) % 360) + 360) % 360;
    this.gauge.textContent =
      `heading  ${deg.toFixed(0).padStart(3, "0")}°\n` +
      `speed    ${(state.speed * 1.94).toFixed(1)} kn\n` +
      `throttle ${bar(state.throttle)}\n` +
      `rudder   ${bar(state.rudder)}`;
  }

  /** Top-down radar, rotated so the camera's forward is up. */
  drawRadar(
    cx: number,
    cz: number,
    viewYaw: number,
    enemies: readonly Enemy[],
    bergRadius: number,
  ): void {
    const c = this.radarCtx;
    const w = this.radar.width;
    const r = w / 2;
    c.clearRect(0, 0, w, w);
    c.strokeStyle = "#ffffff30";
    for (const f of [0.33, 0.66]) {
      c.beginPath();
      c.arc(r, r, r * f, 0, Math.PI * 2);
      c.stroke();
    }
    const scale = (r - 6) / RADAR_RANGE;
    const toScreen = (x: number, z: number): [number, number] => {
      const dx = x - cx;
      const dz = z - cz;
      // Rotate world so viewYaw points up the screen; screen right is camera right.
      const fwd = dx * Math.sin(viewYaw) + dz * Math.cos(viewYaw);
      const right = -dx * Math.cos(viewYaw) + dz * Math.sin(viewYaw);
      return [r + right * scale, r - fwd * scale];
    };
    c.fillStyle = "#e8f6ff";
    c.beginPath();
    c.arc(r, r, Math.max(3, bergRadius * scale), 0, Math.PI * 2);
    c.fill();
    for (const e of enemies) {
      if (!e.alive) continue;
      let [x, y] = toScreen(e.pos.x, e.pos.z);
      const d = Math.hypot(x - r, y - r);
      if (d > r - 5) {
        x = r + ((x - r) / d) * (r - 5);
        y = r + ((y - r) / d) * (r - 5);
      }
      c.fillStyle = e.kind === "raft" ? "#ff5a3c" : "#ffd23c";
      c.beginPath();
      c.arc(x, y, e.kind === "raft" ? 4 : 3, 0, Math.PI * 2);
      c.fill();
    }
  }

  showGameOver(waves: number): void {
    this.gameOverText.textContent = `You held out for ${waves} wave${waves === 1 ? "" : "s"}.`;
    this.gameOver.style.display = "flex";
  }
}

function bar(v: number, width = 10): string {
  const n = Math.round(Math.abs(v) * width);
  return v >= 0
    ? "·".repeat(width) + "|" + "█".repeat(n) + "·".repeat(width - n)
    : "·".repeat(width - n) + "█".repeat(n) + "|" + "·".repeat(width);
}
