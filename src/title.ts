import * as THREE from "three";
import type { Iceberg } from "./iceberg";
import { MenuPanel } from "./menu";
import type { Look, Penguin } from "./penguin";

const WORD = "BERGBATTLE";
/** Which letter gets the crack (the A in BATTLE). */
const CRACKED = 5;
const FLIGHT = 2.6; // seconds from the title shot to the game camera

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
  /** Facing the middle of the deck (the camera frames relative to this). */
  private baseYaw = 0;
  private restYaw = 0;
  private readonly panel: MenuPanel;

  constructor(
    private readonly berg: Iceberg,
    private readonly penguin: Penguin,
    private readonly onStart: () => void,
    private readonly currentLook: () => Look,
  ) {
    this.el = buildDom();
    document.body.classList.add("title-mode");
    this.panel = new MenuPanel(() => {
      this.el.classList.remove("menu-open");
      this.refreshLook();
    });
    this.el.querySelector("#start")!.addEventListener("click", () => this.start());
    this.el.querySelector("#weapons")!.addEventListener("click", () => {
      this.el.classList.add("menu-open");
      this.panel.showWeapons(this.el);
    });
    this.el.querySelector("#wardrobe")!.addEventListener("click", () => {
      this.el.classList.add("menu-open");
      this.panel.showWardrobe(this.el);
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

  /** Pick up any wardrobe changes and re-pose the napping critter. */
  private refreshLook(): void {
    const look = this.currentLook();
    const now = this.penguin.look;
    if (look.species !== now.species || look.headband !== now.headband || look.hat !== now.hat) {
      this.penguin.setLook(look);
    }
    this.poseOnCrag();
  }

  /** Lay the critter down at the foot of the tallest crag, head pillowed on the ice. */
  private poseOnCrag(): void {
    const rest = this.penguin.creature.rest;
    const crag = this.berg.crags.reduce((a, b) => (b.height > a.height ? b : a));
    const toCenter = new THREE.Vector3(-crag.pos.x, 0, -crag.pos.z).normalize();
    this.restSpot
      .copy(crag.pos)
      // Far enough out that, lying down, its head reaches the spike.
      .addScaledVector(toCenter, crag.radius * 0.72 + rest.reach * this.penguin.root.scale.y)
      .setY(crag.pos.y);
    this.baseYaw = Math.atan2(toCenter.x, toCenter.z); // the middle of the deck
    this.restYaw = this.baseYaw + rest.yaw;
    this.penguin.local.copy(this.restSpot);
    this.penguin.yaw = this.restYaw;
    this.penguin.lean = rest.lean;
    this.penguin.roll = rest.roll;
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
      // Keep it put, napping: slow, deep breaths.
      const rest = this.penguin.creature.rest;
      const breath = Math.sin(t * 1.1) * 0.025;
      this.penguin.local.copy(this.restSpot);
      this.penguin.yaw = this.restYaw;
      this.penguin.lean = rest.lean ? rest.lean + breath : 0;
      this.penguin.roll = rest.roll ? rest.roll + breath : 0;
      camera.position.copy(this.titlePos);
      camera.quaternion.copy(this.titleQuat);
      return;
    }

    this.k = Math.min(1, this.k + dt / FLIGHT);
    const e = ease(this.k);
    // Wake up, then hop to his feet as the camera pulls away.
    if (this.k > 0.08) this.penguin.setEyesClosed(false);
    const up = 1 - ease(THREE.MathUtils.clamp((this.k - 0.12) * 4, 0, 1));
    const rest = this.penguin.creature.rest;
    this.penguin.lean = rest.lean * up;
    this.penguin.roll = rest.roll * up;
    this.penguin.yaw = this.baseYaw + rest.yaw * up;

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
      this.penguin.roll = 0;
      this.el.remove();
      this.onStart();
    }
  }

  /** A side-on shot of the napping critter, framed on the middle of its body. */
  private computeTitlePose(t: number): void {
    // Frame the body's center rather than its feet, so creatures lying on their
    // sides are framed as well as a penguin lying on its back.
    this.penguin.root.updateMatrixWorld(true);
    const p = new THREE.Box3().setFromObject(this.penguin.root).getCenter(new THREE.Vector3());
    const yaw = this.berg.heading + this.baseYaw;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const sway = Math.sin(t * 0.25) * 0.6;
    // A side-on shot from slightly above: it lies across the lower right, by the
    // spike, which rises behind the logo.
    this.titlePos
      .copy(p)
      .addScaledVector(right, -4.6)
      .addScaledVector(fwd, 1.3 + sway)
      .add(new THREE.Vector3(0, 1.8, 0));
    this.titleTarget
      .copy(p)
      .addScaledVector(fwd, -2.6)
      .add(new THREE.Vector3(0, 0.8, 0));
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
    ["wardrobe", "Wardrobe"],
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
