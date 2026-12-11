import * as THREE from "three";
import { Builder } from "./build";
import { ChaseCamera } from "./camera";
import { Particles } from "./effects";
import { Enemy, separate } from "./enemies";
import { Hud } from "./hud";
import { Iceberg } from "./iceberg";
import { Input } from "./input";
import { Ocean } from "./ocean";
import { Penguin } from "./penguin";
import { Projectiles } from "./projectiles";
import { Floes, Wake, buildSky } from "./scenery";
import { Spawner } from "./spawner";

const HELM_REACH = 2.2;
const BERG_MAX_HP = 100;
const STARTING_FISH = 15;
const FOG_NEAR = 120;
const FOG_FAR = 420;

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
scene.fog = new THREE.Fog(fogColor, FOG_NEAR, FOG_FAR);
const sunDir = new THREE.Vector3(0.5, 0.8, 0.35).normalize();

const sky = buildSky(fogColor, new THREE.Color(0x4f93cf), sunDir);
scene.add(sky);

scene.add(new THREE.HemisphereLight(0xd8ecff, 0x2b5d80, 1.3));
const sun = new THREE.DirectionalLight(0xfff3e0, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30;
sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -30;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const ocean = new Ocean({ sunDir, fogColor, fogNear: FOG_NEAR, fogFar: FOG_FAR });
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
const particles = new Particles();
scene.add(particles.mesh);
const projectiles = new Projectiles(particles);
scene.add(projectiles.group);

const chase = new ChaseCamera(window.innerWidth / window.innerHeight);
const input = new Input(window);
const builder = new Builder(berg, chase.camera);
const spawner = new Spawner();
const enemies: Enemy[] = [];

let atHelm = false;
let fish = STARTING_FISH;
let bergHp = BERG_MAX_HP;
let gameOver = false;

const hud = new Hud(
  (kind) => builder.select(kind),
  () => location.reload(),
);
hud.setControls(atHelm);

window.addEventListener("resize", () => {
  chase.camera.aspect = window.innerWidth / window.innerHeight;
  chase.camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const canvas = renderer.domElement;
canvas.addEventListener("pointermove", (e) => {
  builder.setPointer(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1,
  );
});
canvas.addEventListener("pointerleave", () => builder.setPointer(-9, -9));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  if (gameOver) return;
  const result =
    e.button === 2 ? builder.trySell(penguin.local) : builder.tryPlace(penguin.local, fish);
  if (!result) return;
  if (result.ok) fish += result.fishDelta;
  hud.flash(result.message);
});

const tmp = new THREE.Vector3();
const stern = new THREE.Vector3();
const side = new THREE.Vector3();
const vel = new THREE.Vector3();
const timer = new THREE.Timer();
timer.connect(document);

function handleKeys(): void {
  if (input.tapped("Digit1")) builder.select("blaster");
  if (input.tapped("Digit2")) builder.select("cannon");
  if (input.tapped("Escape")) builder.selected = null;
  if (input.tapped("KeyN")) spawner.callNext();
  if (gameOver && input.tapped("KeyR")) location.reload();
}

function updatePlayer(dt: number, t: number): void {
  const nearHelm = penguin.local.distanceTo(berg.helmPos) < HELM_REACH;
  if (input.tapped("KeyE") && (atHelm || nearHelm)) {
    atHelm = !atHelm;
    hud.setControls(atHelm);
  }
  const fwd = input.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]);
  const turn = input.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);

  if (atHelm) {
    penguin.settleAt(dt, berg.helmStand, 0);
    berg.update(dt, t, { throttle: fwd, steer: turn, allStop: input.tapped("Space") });
  } else {
    penguin.walk(dt, { forward: fwd, turn });
    berg.clampToDeck(penguin.local, 0.5);
    builder.collide(penguin.local, 0.4);
    // Don't walk through the helm pedestal.
    tmp.subVectors(penguin.local, berg.helmPos).setY(0);
    const d = tmp.length();
    if (d < 0.85 && d > 1e-4) penguin.local.addScaledVector(tmp, (0.85 - d) / d);
    berg.update(dt, t, null);
  }
  penguin.animate(dt, t, atHelm, Math.abs(berg.speed) + (atHelm ? 0 : Math.abs(fwd) * 2));
  hud.setPrompt(!atHelm && nearHelm ? "Press E to take the iceberg wheel" : null);
}

function updateCombat(dt: number, t: number): void {
  const living = enemies.filter((e) => e.alive).length;
  const cleared = spawner.update(dt, berg.position, living, (kind, at) => {
    const e = new Enemy(kind, at);
    enemies.push(e);
    scene.add(e.root);
  });
  if (cleared) {
    const bonus = 3 + spawner.wave;
    fish += bonus;
    hud.flash(`Wave ${spawner.wave} repelled! +${bonus} fish`);
  }

  separate(enemies);
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i]!;
    if (e.alive && e.latched) bergHp -= e.stats.dps * dt;
    if (!e.update(dt, t, berg, chase.camera)) {
      scene.remove(e.root);
      enemies.splice(i, 1);
    }
  }

  for (const tower of builder.towers) {
    const shot = tower.update(dt, enemies, berg.heading);
    if (shot) projectiles.fire(shot);
  }
  for (const e of projectiles.update(dt, enemies)) {
    fish += e.stats.reward;
    particles.burst(e.pos, 20, 0x8fd0ff, 5, 0.2);
  }

  if (bergHp <= 0 && !gameOver) {
    gameOver = true;
    bergHp = 0;
    hud.showGameOver(Math.max(0, spawner.wave - 1));
  }
}

function frame(time: number): void {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();

  handleKeys();
  if (!gameOver) {
    updatePlayer(dt, t);
    updateCombat(dt, t);
  }

  berg.root.updateMatrixWorld();
  penguin.root.getWorldPosition(tmp);
  chase.zoomBy(input.zoom);
  const viewYaw = berg.heading + penguin.yaw;
  chase.update(dt, tmp, viewYaw);
  builder.update(penguin.local, fish);

  const back = berg.radiusAt(-Math.PI / 2);
  berg.root.localToWorld(stern.set(0, 0, -back - 2));
  side.set(Math.cos(berg.heading), 0, -Math.sin(berg.heading));
  vel.copy(berg.forward).multiplyScalar(berg.speed);
  wake.update(dt, t, stern, side, berg.speed);
  floes.update(dt, t, berg.position, berg.radius, vel);
  ocean.update(t, berg.position, berg.radius);
  particles.update(dt, t);

  sky.position.copy(chase.camera.position);
  sun.target.position.copy(berg.position);
  sun.position.copy(berg.position).addScaledVector(sunDir, 70);

  hud.update(dt, {
    fish,
    hp: bergHp,
    maxHp: BERG_MAX_HP,
    spawner,
    enemiesLeft: enemies.filter((e) => e.alive).length + spawner.remainingToSpawn,
    selected: builder.selected,
    heading: berg.heading,
    speed: berg.speed,
    throttle: berg.throttle,
    rudder: berg.rudder,
  });
  hud.drawRadar(berg.position.x, berg.position.z, viewYaw, enemies, berg.radius);

  renderer.render(scene, chase.camera);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  Object.assign(window, {
    bb: {
      THREE,
      scene,
      berg,
      penguin,
      chase,
      renderer,
      builder,
      spawner,
      enemies,
      addFish: (n: number) => (fish += n),
    },
  });
}
