import * as THREE from "three";
import { Builder, sellValue } from "./build";
import { ChaseCamera } from "./camera";
import { Footprints } from "./deck";
import { Particles } from "./effects";
import { Enemy, separate } from "./enemies";
import { Hud } from "./hud";
import { DECK_Y, Iceberg } from "./iceberg";
import { Input } from "./input";
import { Ocean } from "./ocean";
import { Penguin } from "./penguin";
import { Projectiles } from "./projectiles";
import { Floes, Wake, buildSky } from "./scenery";
import { Spawner } from "./spawner";
import { HARPOON_RANGE, type HarpoonStation, TOWER_ORDER, type TowerContext } from "./towers";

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
const footprints = new Footprints(DECK_Y);
berg.root.add(footprints.mesh);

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
let manning: HarpoonStation | null = null;
/** Camera yaw (berg-relative) frozen while manning, so aiming doesn't swing the view. */
let manningViewYaw = 0;
let fish = STARTING_FISH;
let bergHp = BERG_MAX_HP;
let gameOver = false;

const hud = new Hud(
  (kind) => builder.select(kind),
  () => location.reload(),
);
hud.setControls("walk");

const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.8, 1.1, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0xff7a1a,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  }),
);
reticle.visible = false;
scene.add(reticle);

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
  if (manning) {
    if (e.button === 0) {
      const shot = manning.tryFire();
      if (shot) projectiles.fire(shot);
    }
    return;
  }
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
  TOWER_ORDER.forEach((kind, i) => {
    if (input.tapped(`Digit${i + 1}`)) builder.select(kind);
  });
  if (input.tapped("Escape")) builder.selected = null;
  if (input.tapped("KeyN")) spawner.callNext();
  if (gameOver && input.tapped("KeyR")) location.reload();
}

function leaveStation(): void {
  atHelm = false;
  if (manning) manning.manned = false;
  manning = null;
  reticle.visible = false;
  hud.setControls("walk");
}

/** The harpoon the penguin would man with E, if it's closer than the helm. */
function harpoonInReach(): HarpoonStation | null {
  const harpoon = builder.harpoonNear(penguin.local, HELM_REACH);
  if (!harpoon) return null;
  const helmDist = penguin.local.distanceTo(berg.helmPos);
  return penguin.local.distanceTo(harpoon.root.position) < helmDist ? harpoon : null;
}

function updatePlayer(dt: number, t: number): void {
  const nearHelm = penguin.local.distanceTo(berg.helmPos) < HELM_REACH;
  const harpoon = atHelm || manning ? null : harpoonInReach();
  if (input.tapped("KeyE")) {
    if (atHelm || manning) {
      leaveStation();
    } else if (harpoon) {
      manning = harpoon;
      manning.manned = true;
      manningViewYaw = penguin.yaw;
      builder.selected = null;
      hud.setControls("harpoon");
    } else if (nearHelm) {
      atHelm = true;
      hud.setControls("helm");
    }
  }
  const fwd = input.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]);
  const turn = input.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);

  if (manning) {
    const aim = builder.pointerOnWater();
    manning.setAim(aim);
    if (aim) {
      const from = manning.root.getWorldPosition(tmp);
      const inRange = Math.hypot(aim.x - from.x, aim.z - from.z) <= HARPOON_RANGE;
      reticle.visible = true;
      reticle.position.set(aim.x, 0.6, aim.z);
      (reticle.material as THREE.MeshBasicMaterial).color.set(
        !inRange ? 0xff4444 : manning.ready ? 0xff7a1a : 0x888888,
      );
    } else {
      reticle.visible = false;
    }
    // Waddle around the gun (not through it) to stand behind it as it swivels.
    penguin.approach(
      dt,
      manning.standPoint(new THREE.Vector3()),
      manning.gunYaw,
      manning.root.position,
      0.8,
      7,
    );
    berg.update(dt, t, null);
  } else if (atHelm) {
    penguin.approach(dt, berg.helmStand, 0, berg.helmPos, 1.05, 3.2);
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
  const busy = atHelm || manning !== null;
  penguin.animate(dt, t, busy, Math.abs(berg.speed) + (busy ? 0 : Math.abs(fwd) * 2));
  hud.setPrompt(
    busy
      ? null
      : harpoon
        ? "Press E to man the harpoon"
        : nearHelm
          ? "Press E to take the iceberg wheel"
          : null,
  );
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
    if (e.alive && e.latched) bergHp -= e.stats.dps * e.slow * dt;
    if (!e.update(dt, t, berg, chase.camera)) {
      scene.remove(e.root);
      enemies.splice(i, 1);
    }
  }

  const ctx: TowerContext = {
    dt,
    t,
    enemies,
    berg,
    particles,
    fire: (shot) => projectiles.fire(shot),
    addFish: (n) => (fish += n),
  };
  for (const tower of builder.towers) tower.update(ctx);
  projectiles.update(dt, enemies);

  // Pay out for kills, whatever caused them.
  for (const e of enemies) {
    if (e.alive || e.rewarded) continue;
    e.rewarded = true;
    fish += e.stats.reward;
    particles.burst(e.pos, 20, 0x8fd0ff, 5, 0.2);
  }

  if (bergHp <= 0 && !gameOver) {
    gameOver = true;
    bergHp = 0;
    hud.showGameOver(Math.max(0, spawner.wave - 1));
  }
}

function hoverHint(): string | null {
  const t = builder.hovered;
  if (!t) return null;
  return `${t.info.name}: ${t.info.blurb} Right-click to sell for ${sellValue(t)} fish.`;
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
  const viewYaw = berg.heading + (manning ? manningViewYaw : penguin.yaw);
  chase.update(dt, tmp, viewYaw);
  builder.update(penguin.local, fish, !manning && !gameOver);

  const back = berg.radiusAt(-Math.PI / 2);
  berg.root.localToWorld(stern.set(0, 0, -back - 2));
  side.set(Math.cos(berg.heading), 0, -Math.sin(berg.heading));
  vel.copy(berg.forward).multiplyScalar(berg.speed);
  wake.update(dt, t, stern, side, berg.speed);
  floes.update(dt, t, berg.position, berg.radius, vel);
  ocean.update(t, berg.position, berg.radius);
  particles.update(dt, t);
  footprints.track(penguin.local, penguin.yaw);
  footprints.update(dt);
  berg.deck.update(t);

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
    hoverHint: hoverHint(),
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
      spawn: (kind: "raft" | "kayak", x: number, z: number) => {
        const e = new Enemy(kind, new THREE.Vector3(x, 0, z));
        enemies.push(e);
        scene.add(e.root);
        return e;
      },
    },
  });
}
