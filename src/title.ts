import * as THREE from "three";
import type { Iceberg } from "./iceberg";
import { MenuPanel } from "./menu";
import type { Penguin } from "./penguin";

const WORD = "BERGBATTLE";
/** Which letter gets the crack (the A in BATTLE). */
const CRACKED = 5;
const FLIGHT = 2.6; // seconds from the title shot to the game camera
/** Lying on his back, head propped against the spike. */
const LEAN = 1.32;

export type TitleState = "title" | "flying" | "done";

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/**
 * The start screen: an iceberg-lettered logo over a live shot of the penguin resting
 * against one of the berg's ice spikes. Start flies the camera into the game view.
 */
export class TitleScreen {
  state: TitleState = "title";
  private k = 0;
  private readonly el: HTMLElement;
  private readonly titlePos = new THREE.Vector3();
  private readonly titleQuat = new THREE.Quaternion();
  private readonly titleTarget = new THREE.Vector3();
  private readonly look = new THREE.Object3D();
  private readonly restSpot = new THREE.Vector3();
  private restYaw = 0;
  private readonly panel: MenuPanel;

  constructor(
    private readonly berg: Iceberg,
    private readonly penguin: Penguin,
    private readonly onStart: () => void,
  ) {
    this.el = buildDom();
    document.body.classList.add("title-mode");
    this.panel = new MenuPanel(() => this.el.classList.remove("menu-open"));
    this.el.querySelector("#start")!.addEventListener("click", () => this.start());
    this.el.querySelector("#weapons")!.addEventListener("click", () => {
      this.el.classList.add("menu-open");
      this.panel.showWeapons(this.el);
    });
    this.el.querySelector("#howto")!.addEventListener("click", () => {
      this.el.classList.add("menu-open");
      this.panel.showHowToPlay(this.el);
    });
    window.addEventListener("keydown", (e) => {
      if (this.state !== "title") return;
      if (this.panel.open) {
        if (e.code === "Escape") this.panel.close();
        return;
      }
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        this.start();
      }
    });
    this.poseOnCrag();
  }

  get playing(): boolean {
    return this.state === "done";
  }

  start(): void {
    if (this.state !== "title" || this.panel.open) return;
    this.state = "flying";
    this.el.classList.add("leaving");
    document.body.classList.remove("title-mode");
  }

  /** Lay the penguin down at the foot of the tallest crag, head pillowed on the ice. */
  private poseOnCrag(): void {
    const crag = this.berg.crags.reduce((a, b) => (b.height > a.height ? b : a));
    const toCenter = new THREE.Vector3(-crag.pos.x, 0, -crag.pos.z).normalize();
    this.restSpot
      .copy(crag.pos)
      // Far enough out that, lying back, his head reaches the spike.
      .addScaledVector(toCenter, crag.radius * 0.72 + 1.45)
      .setY(crag.pos.y);
    this.restYaw = Math.atan2(toCenter.x, toCenter.z); // face the middle of the deck
    this.penguin.local.copy(this.restSpot);
    this.penguin.yaw = this.restYaw;
    this.penguin.lean = LEAN;
    this.penguin.setEyesClosed(true);
  }

  /**
   * Call after the chase camera has positioned `camera` for gameplay. While the title is
   * up (or during the fly-in) this overrides it.
   */
  update(dt: number, t: number, camera: THREE.PerspectiveCamera): void {
    if (this.state === "done") return;
    this.computeTitlePose(t);

    if (this.state === "title") {
      // Keep the penguin put, napping: slow, deep breaths.
      this.penguin.local.copy(this.restSpot);
      this.penguin.yaw = this.restYaw;
      this.penguin.lean = LEAN + Math.sin(t * 1.1) * 0.025;
      camera.position.copy(this.titlePos);
      camera.quaternion.copy(this.titleQuat);
      return;
    }

    this.k = Math.min(1, this.k + dt / FLIGHT);
    const e = ease(this.k);
    // Wake up, then hop to his feet as the camera pulls away.
    if (this.k > 0.08) this.penguin.setEyesClosed(false);
    const up = THREE.MathUtils.clamp((this.k - 0.12) * 4, 0, 1);
    this.penguin.lean = LEAN * (1 - ease(up));

    // Orbit around the penguin: swing from in front of it to behind and above,
    // always keeping it in view. Interpolate in spherical coordinates.
    const c = this.penguin.root.getWorldPosition(new THREE.Vector3());
    const chasePos = camera.position.clone();
    const chaseDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const from = new THREE.Spherical().setFromVector3(this.titlePos.clone().sub(c));
    const to = new THREE.Spherical().setFromVector3(chasePos.clone().sub(c));
    let dTheta = to.theta - from.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    const s = new THREE.Spherical(
      from.radius * (to.radius / from.radius) ** e, // log-lerp feels like a steady pull-back
      from.phi + (to.phi - from.phi) * e,
      from.theta + dTheta * e,
    );
    camera.position.setFromSpherical(s).add(c);
    const chaseTarget = chasePos.clone().addScaledVector(chaseDir, chasePos.distanceTo(c));
    camera.lookAt(this.titleTarget.clone().lerp(chaseTarget, e));
    if (this.k >= 1) {
      this.state = "done";
      this.penguin.lean = 0;
      this.el.remove();
      this.onStart();
    }
  }

  /** A low shot in front of the penguin, looking back at it and the spike behind. */
  private computeTitlePose(t: number): void {
    const p = this.penguin.root.getWorldPosition(new THREE.Vector3());
    const yaw = this.berg.heading + this.restYaw;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const sway = Math.sin(t * 0.25) * 0.6;
    // A side-on shot from slightly above: he lies stretched out across the lower right,
    // head pillowed against the spike, which rises behind the logo.
    this.titlePos
      .copy(p)
      .addScaledVector(right, -4.6)
      .addScaledVector(fwd, 0.6 + sway)
      .add(new THREE.Vector3(0, 2.3, 0));
    this.titleTarget
      .copy(p)
      .addScaledVector(fwd, -3.3)
      .add(new THREE.Vector3(0, 1.3, 0));
    this.look.position.copy(this.titlePos);
    this.look.lookAt(this.titleTarget);
    // Object3D.lookAt points +Z at the target; cameras look down -Z, so flip.
    this.look.rotateY(Math.PI);
    this.titleQuat.copy(this.look.quaternion);
  }
}

function buildDom(): HTMLElement {
  const root = document.createElement("div");
  root.id = "title";
  const logo = document.createElement("h1");
  logo.className = "logo";
  logo.setAttribute("aria-label", WORD);
  [...WORD].forEach((ch, i) => {
    const l = document.createElement("span");
    l.className = i === CRACKED ? "l cracked" : "l ice";
    l.dataset["ch"] = ch;
    l.setAttribute("aria-hidden", "true");
    // Each letter tilts and bobs like its own little berg.
    l.style.setProperty("--r", `${((i * 37) % 7) - 3}deg`);
    l.style.setProperty("--d", `${-(i * 0.43).toFixed(2)}s`);
    if (i === CRACKED) {
      const ghost = document.createElement("span");
      ghost.className = "ghost";
      ghost.textContent = ch;
      l.append(ghost);
      for (const side of ["a", "b"]) {
        const piece = document.createElement("span");
        piece.className = `ice piece ${side}`;
        piece.dataset["ch"] = ch;
        piece.textContent = ch;
        l.append(piece);
      }
    } else {
      l.textContent = ch;
    }
    logo.append(l);
  });
  const tagline = document.createElement("p");
  tagline.className = "tagline";
  tagline.textContent = "One penguin. One iceberg. Far too many walruses.";
  const menu = document.createElement("div");
  menu.className = "title-menu";
  const start = document.createElement("button");
  start.id = "start";
  start.textContent = "Start";
  const more = document.createElement("div");
  more.className = "title-more";
  for (const [id, label] of [
    ["weapons", "Weapons"],
    ["howto", "How to Play"],
  ] as const) {
    const b = document.createElement("button");
    b.id = id;
    b.className = "title-btn";
    b.textContent = label;
    more.append(b);
  }
  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = "press Enter to start";
  menu.append(start, more, hint);
  root.append(logo, tagline, menu);
  document.body.append(root);
  return root;
}
