import * as THREE from "three";

const MIN_DIST = 8;
const MAX_DIST = 80;
const PITCH = THREE.MathUtils.degToRad(52); // high, strategic view of the deck

/** Camera that sits above and behind a target, lazily swinging to match its facing. */
export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private yaw = 0;
  private dist = 40;
  private targetDist = 40;
  private readonly focus = new THREE.Vector3();
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 2000);
  }

  zoomBy(steps: number): void {
    this.targetDist = THREE.MathUtils.clamp(
      this.targetDist * Math.pow(1.12, steps),
      MIN_DIST,
      MAX_DIST,
    );
  }

  update(dt: number, target: THREE.Vector3, targetYaw: number): void {
    if (!this.initialized) {
      this.yaw = targetYaw;
      this.focus.copy(target);
      this.initialized = true;
    }
    const d = Math.atan2(Math.sin(targetYaw - this.yaw), Math.cos(targetYaw - this.yaw));
    this.yaw += d * (1 - Math.exp(-3 * dt));
    this.focus.lerp(target, 1 - Math.exp(-10 * dt));
    this.dist += (this.targetDist - this.dist) * (1 - Math.exp(-8 * dt));

    const back = Math.cos(PITCH) * this.dist;
    const up = Math.sin(PITCH) * this.dist;
    this.camera.position.set(
      this.focus.x - Math.sin(this.yaw) * back,
      this.focus.y + up,
      this.focus.z - Math.cos(this.yaw) * back,
    );
    // Look slightly ahead of the penguin so more of the deck in front is visible.
    this.camera.lookAt(
      this.focus.x + Math.sin(this.yaw) * 2,
      this.focus.y + 0.8,
      this.focus.z + Math.cos(this.yaw) * 2,
    );
  }
}
