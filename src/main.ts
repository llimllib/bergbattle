import * as THREE from "three";
import { ChaseCamera } from "./camera";
import { Iceberg } from "./iceberg";
import { Input } from "./input";
import { Ocean } from "./ocean";
import { Penguin } from "./penguin";
import { Floes, Wake, buildSky } from "./scenery";

const HELM_REACH = 2.2;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const fogColor = new THREE.Color(0xb9d8ec);
scene.background = fogColor;
scene.fog = new THREE.Fog(fogColor, 80, 280);
const sunDir = new THREE.Vector3(0.5, 0.8, 0.35).normalize();

const sky = buildSky(fogColor, new THREE.Color(0x4f93cf), sunDir);
scene.add(sky);

scene.add(new THREE.HemisphereLight(0xd8ecff, 0x2b5d80, 1.3));
const sun = new THREE.DirectionalLight(0xfff3e0, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -22;
sun.shadow.camera.right = 22;
sun.shadow.camera.top = 22;
sun.shadow.camera.bottom = -22;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 120;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const ocean = new Ocean({ sunDir, fogColor, fogNear: 80, fogFar: 280 });
scene.add(ocean.mesh);

const berg = new Iceberg();
scene.add(berg.root);

const penguin = new Penguin();
penguin.local.set(0, berg.helmStand.y, berg.helmStand.z + 4);
berg.root.add(penguin.root);

const floes = new Floes();
scene.add(floes.group);
const wake = new Wake();
scene.add(wake.mesh);

const chase = new ChaseCamera(window.innerWidth / window.innerHeight);
const input = new Input(window);

const hudControls = document.getElementById("controls")!;
const prompt = document.getElementById("prompt")!;
const gauge = document.getElementById("gauge")!;

let atHelm = false;

window.addEventListener("resize", () => {
  chase.camera.aspect = window.innerWidth / window.innerHeight;
  chase.camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const tmp = new THREE.Vector3();
const stern = new THREE.Vector3();
const side = new THREE.Vector3();
const vel = new THREE.Vector3();
const timer = new THREE.Timer();
timer.connect(document);

function setHud(): void {
  hudControls.innerHTML = atHelm
    ? "<kbd>A</kbd>/<kbd>D</kbd> turn the wheel &nbsp; <kbd>W</kbd>/<kbd>S</kbd> throttle<br>" +
      "<kbd>Space</kbd> all stop &nbsp; <kbd>E</kbd> leave the helm &nbsp; scroll to zoom"
    : "<kbd>W</kbd>/<kbd>S</kbd> waddle &nbsp; <kbd>A</kbd>/<kbd>D</kbd> turn<br>" +
      "<kbd>E</kbd> take the wheel (when near it) &nbsp; scroll to zoom";
}
setHud();

function bar(v: number, width = 10): string {
  const n = Math.round(Math.abs(v) * width);
  return v >= 0
    ? "·".repeat(width) + "|" + "█".repeat(n) + "·".repeat(width - n)
    : "·".repeat(width - n) + "█".repeat(n) + "|" + "·".repeat(width);
}

function frame(time: number): void {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();

  const nearHelm = penguin.local.distanceTo(berg.helmPos) < HELM_REACH;
  if (input.tapped("KeyE") && (atHelm || nearHelm)) {
    atHelm = !atHelm;
    setHud();
  }

  const fwd = input.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]);
  const turn = input.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);

  if (atHelm) {
    penguin.settleAt(dt, berg.helmStand, 0);
    berg.update(dt, t, { throttle: fwd, steer: turn, allStop: input.tapped("Space") });
  } else {
    penguin.walk(dt, { forward: fwd, turn });
    berg.clampToDeck(penguin.local, 0.5);
    // Don't walk through the helm pedestal.
    tmp.subVectors(penguin.local, berg.helmPos).setY(0);
    const d = tmp.length();
    if (d < 0.85 && d > 1e-4) penguin.local.addScaledVector(tmp, (0.85 - d) / d);
    berg.update(dt, t, null);
  }
  penguin.animate(dt, t, atHelm, Math.abs(berg.speed) + (atHelm ? 0 : Math.abs(fwd) * 2));

  prompt.style.display = !atHelm && nearHelm ? "block" : "none";
  prompt.textContent = "Press E to take the iceberg wheel";

  berg.root.updateMatrixWorld();
  penguin.root.getWorldPosition(tmp);
  chase.zoomBy(input.zoom);
  chase.update(dt, tmp, berg.heading + penguin.yaw);

  const back = berg.radiusAt(-Math.PI / 2);
  berg.root.localToWorld(stern.set(0, 0, -back - 2));
  side.set(Math.cos(berg.heading), 0, -Math.sin(berg.heading));
  vel.copy(berg.forward).multiplyScalar(berg.speed);
  wake.update(dt, t, stern, side, berg.speed);
  floes.update(dt, t, berg.position, berg.radius, vel);
  ocean.update(t, berg.position, berg.radius);

  sky.position.copy(chase.camera.position);
  sun.target.position.copy(berg.position);
  sun.position.copy(berg.position).addScaledVector(sunDir, 60);

  const deg = ((((-berg.heading * 180) / Math.PI) % 360) + 360) % 360;
  gauge.textContent =
    `heading  ${deg.toFixed(0).padStart(3, "0")}°\n` +
    `speed    ${(berg.speed * 1.94).toFixed(1)} kn\n` +
    `throttle ${bar(berg.throttle)}\n` +
    `rudder   ${bar(berg.rudder)}`;

  renderer.render(scene, chase.camera);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  Object.assign(window, { bb: { THREE, scene, berg, penguin, chase, renderer } });
}
