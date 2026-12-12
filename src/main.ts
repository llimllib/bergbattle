import "@fontsource/bungee";
import * as THREE from "three";
import { GameAudio } from "./audio";
import { Builder, sellValue } from "./build";
import { ChaseCamera } from "./camera";
import { installCheats } from "./cheats";
import { Footprints } from "./deck";
import { Bolts, Particles, Shockwaves } from "./effects";
import { Enemy, type EnemyKind, separate } from "./enemies";
import { Decoys, SlushFields } from "./hazards";
import { Hud } from "./hud";
import { DECK_Y, Iceberg } from "./iceberg";
import { Input } from "./input";
import { Ocean } from "./ocean";
import { type Look, Penguin } from "./penguin";
import { Projectiles } from "./projectiles";
import { Floes, Wake, buildSky } from "./scenery";
import { HATS, HEADBANDS } from "./cosmetics";
import { CREATURES, type Species, isUnlocked } from "./creatures";
import { Progress, cosmeticName, pickFindable } from "./progress";
import {
  loadCosmetics,
  loadKnownMerges,
  loadLook,
  loadStats,
  markCosmetic,
  markFound,
  markMergeKnown,
} from "./save";
import { Treasure } from "./treasure";
import { MIN_VISIT_SECONDS, REPAIR, RUMOR_COST, Shop, VISIT_EVERY_WAVES } from "./shop";
import { Spawner } from "./spawner";
import { TitleScreen } from "./title";
import { thumbnail } from "./thumbs";
import {
  HARPOON_RANGE,
  type HarpoonStation,
  TOWER_INFO,
  TOWER_ORDER,
  type TowerContext,
  type TowerKind,
  mergeFor,
  mergeKnown,
} from "./towers";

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

/** The saved look, falling back to defaults for anything locked or not yet found. */
function currentLook(): Look {
  const saved = loadLook();
  const stats = loadStats();
  const found = loadCosmetics();
  const species = (saved.species in CREATURES ? saved.species : "penguin") as Species;
  return {
    species: isUnlocked(species, stats) ? species : "penguin",
    headband:
      saved.headband === "orange" ||
      (found.has(`band:${saved.headband}`) && HEADBANDS.some((h) => h.id === saved.headband))
        ? saved.headband
        : "orange",
    hat:
      saved.hat === "none" ||
      (found.has(`hat:${saved.hat}`) && HATS.some((h) => h.id === saved.hat))
        ? saved.hat
        : "none",
  };
}

const penguin = new Penguin({ look: currentLook() });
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
const bolts = new Bolts();
scene.add(bolts.group);
const shockwaves = new Shockwaves();
scene.add(shockwaves.group);
const slush = new SlushFields();
scene.add(slush.group);
const decoys = new Decoys();
scene.add(decoys.group);
const shop = new Shop();
berg.root.add(shop.boat);
const treasure = new Treasure();
scene.add(treasure.group);

const chase = new ChaseCamera(window.innerWidth / window.innerHeight);

// --- Sound: one goofy song, "piff" for snowballs, a light crack for ice. ---
const audio = new GameAudio();
/** Quieter the further away from the camera something happens. */
const loudness = (at: THREE.Vector3) =>
  THREE.MathUtils.clamp(1.25 - at.distanceTo(chase.camera.position) / 70, 0, 1);
const SNOWY = new Set(["snowball", "pellet", "slush", "penguin", "megaball"]);
projectiles.onLand = (look, at) => {
  if (SNOWY.has(look)) audio.piff(loudness(at) * (look === "pellet" ? 0.7 : 1));
  else audio.crack(loudness(at));
};
floes.onBump = (at, strength) => audio.crack(loudness(at) * strength);
const muteButton = document.getElementById("mute")!;
const showMute = () => {
  muteButton.textContent = audio.muted ? "🔇" : "🔊";
  muteButton.title = audio.muted ? "Sound off (M)" : "Sound on (M)";
};
showMute();
audio.onChange(showMute);
muteButton.addEventListener("click", (e) => {
  e.stopPropagation();
  audio.toggleMute();
});
muteButton.addEventListener("pointerdown", (e) => e.stopPropagation());
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM" && !e.repeat) audio.toggleMute();
});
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
  const shift = input.held("ShiftLeft", "ShiftRight");
  for (let i = 0; i < 10; i++) {
    if (!input.tapped(`Digit${(i + 1) % 10}`)) continue;
    const kind = shift ? shop.unlocked[i] : TOWER_ORDER[i];
    if (kind) builder.select(kind);
  }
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

/** A skua's bomb: falls onto the deck below it and bursts into dirty snow. */
function dropBomb(from: THREE.Vector3): void {
  const to = from.clone();
  to.y = berg.root.position.y + DECK_Y;
  projectiles.fire({
    from,
    to,
    flightTime: 0.7,
    damage: 0,
    splash: 0,
    look: "pellet",
    onImpact: (at) => {
      particles.burst(at, 18, 0x6b5a4a, 5, 0.18);
      particles.burst(at, 10, 0xffffff, 4, 0.14);
    },
  });
}

/** Creature perks that live outside the character itself. */
function applyPerks(): void {
  builder.reachBonus = penguin.creature.reach;
  shop.discount = penguin.creature.discount;
}

/** Float a chest out in the sea with something the player hasn't found yet. */
function spawnTreasure(at: THREE.Vector3 | null, item?: string): void {
  const what = item ?? pickFindable((id) => treasure.has(id));
  if (!what) return;
  let where = at;
  if (!where) {
    const a = Math.random() * Math.PI * 2;
    const d = 45 + Math.random() * 20;
    where = new THREE.Vector3(
      berg.position.x + Math.sin(a) * d,
      0,
      berg.position.z + Math.cos(a) * d,
    );
  }
  treasure.spawn(where, what);
  hud.flash("✨ Treasure spotted! Sail over it to haul it aboard.");
}

/** A polar bear cub squeezes raiders clinging to the hull nearby. */
function bearHug(dt: number): void {
  const hug = penguin.creature.hug;
  if (!hug) return;
  penguin.root.getWorldPosition(tmp);
  for (const e of enemies) {
    if (!e.alive || !e.latched) continue;
    if (Math.hypot(e.pos.x - tmp.x, e.pos.z - tmp.z) > 4.5) continue;
    e.damage(hug * dt);
    if (Math.random() < dt * 3)
      particles.burst(e.pos.clone().setY(e.pos.y + 0.8), 4, 0xffffff, 3, 0.1);
  }
}

function buyWeapon(kind: TowerKind): void {
  const price = shop.price(kind);
  if (!shop.open || fish < price || shop.isUnlocked(kind)) return;
  fish -= price;
  shop.unlock(kind);
  markFound(kind);
  progress.bought();
  hud.setUnlocked(shop.unlocked);
  const slot = shop.unlocked.length;
  hud.flash(`Unlocked ${TOWER_INFO[kind].name}!${slot <= 10 ? ` (Shift+${slot % 10})` : ""}`);
}

function buyRumor(): void {
  const result = shop.rumor;
  if (!shop.open || !result || fish < RUMOR_COST) return;
  fish -= RUMOR_COST;
  markMergeKnown(result);
  shop.rumorTold();
  const m = mergeFor(result);
  if (m) {
    hud.flash(
      `🔮 ${TOWER_INFO[m.parts[0]].name} + ${TOWER_INFO[m.parts[1]].name} = ${TOWER_INFO[result].name}!`,
    );
  }
}

function buyRepair(): void {
  if (!shop.open || fish < REPAIR.cost || bergHp >= BERG_MAX_HP) return;
  fish -= REPAIR.cost;
  bergHp = Math.min(BERG_MAX_HP, bergHp + REPAIR.hp);
  hud.flash(`Berg patched! +${REPAIR.hp} health`);
}

function updateCombat(dt: number, t: number): void {
  const living = enemies.filter((e) => e.alive).length;
  const cleared = spawner.update(dt, berg.position, living, (kind, at) => {
    const e = new Enemy(kind, at);
    enemies.push(e);
    scene.add(e.root);
    if (kind === "warlord") hud.flash("⚠ The Walrus Warlord approaches!");
  });
  if (cleared) {
    const bonus = 3 + spawner.wave;
    fish += bonus;
    hud.flash(`Wave ${spawner.wave} repelled! +${bonus} fish`);
    progress.waveRepelled(spawner.wave);
    if (Math.random() < 0.45) spawnTreasure(null);
    // Every third wave, the Puffin Peddler sails up and the break stretches so you can shop.
    if (spawner.wave % VISIT_EVERY_WAVES === 0) {
      shop.arrive();
      spawner.countdown = Math.max(spawner.countdown, MIN_VISIT_SECONDS);
    }
  }
  // He casts off as soon as the next wave begins.
  if (spawner.state === "attack" && shop.visiting) shop.depart();

  separate(enemies);
  decoys.update(dt, t, enemies);
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i]!;
    if (e.alive && e.latched) bergHp -= e.stats.dps * e.slow * dt;
    const keep = e.update(dt, t, berg, chase.camera);
    bergHp -= e.pendingBergDamage;
    if (e.pendingBergDamage >= 4) hud.flash(`💥 ${e.stats.name} rams the berg!`);
    if (e.bombAt) dropBomb(e.bombAt);
    if (!keep) {
      scene.remove(e.root);
      enemies.splice(i, 1);
    }
  }
  slush.update(dt, t, enemies);
  bearHug(dt);
  progress.sailed(Math.abs(berg.speed) * dt);
  progress.tick(dt);
  for (const item of treasure.update(t, berg.position, berg.radius)) {
    markCosmetic(item);
    hud.flash(`🎁 Found: ${cosmeticName(item)}! Try it on in the Wardrobe.`);
    particles.burst(berg.position.clone().setY(4), 40, 0xffd84a, 7, 0.2);
  }

  const ctx: TowerContext = {
    dt,
    t,
    enemies,
    berg,
    particles,
    fire: (shot) => projectiles.fire(shot),
    addFish: (n) => (fish += n),
    zap: (points, color) => bolts.zap(points, color),
    shockwave: (at, radius, color) => shockwaves.ring(at, radius, color),
    spawnSlush: (at) => slush.spawn(at),
    spawnDecoy: (at) => decoys.spawn(at),
  };
  for (const tower of builder.towers) tower.update(ctx);
  projectiles.update(dt, enemies);

  // Pay out for kills, whatever caused them.
  for (const e of enemies) {
    if (e.alive || e.rewarded) continue;
    e.rewarded = true;
    fish += e.stats.reward;
    // Fish Cannon kills drop bonus fish; raiders reeled onto the berg give one more.
    const bonus = (e.lastHitBy === "fish" ? 2 : 0) + (e.isBeached ? 1 : 0);
    if (bonus) {
      fish += bonus;
      particles.burst(e.pos.clone().setY(e.pos.y + 1), 10 * bonus, 0x9fc3d8, 4, 0.12);
    }
    progress.sank(e.kind);
    // The Warlord always drops treasure: his crown, the first time.
    if (e.kind === "warlord") {
      const crown =
        loadCosmetics().has("hat:crown") || treasure.has("hat:crown") ? undefined : "hat:crown";
      spawnTreasure(e.pos.clone(), crown);
    }
    particles.burst(e.pos, 20, 0x8fd0ff, 5, 0.2);
  }

  if (bergHp <= 0 && !gameOver) {
    gameOver = true;
    bergHp = 0;
    hud.showGameOver(Math.max(0, spawner.wave - 1));
    progress.flush();
  }
}

function hoverHint(): string | null {
  const m = builder.mergePreview;
  if (m) {
    const recipe = mergeFor(m.result);
    if (recipe && !mergeKnown(recipe, loadKnownMerges())) {
      return `✨ These two might merge into something… Click to find out! (${TOWER_INFO[m.adding].cost} fish)`;
    }
    return `Merge: ${TOWER_INFO[m.adding].name} + ${TOWER_INFO[m.onto].name} → ${TOWER_INFO[m.result].name} (${TOWER_INFO[m.adding].cost} fish). ${TOWER_INFO[m.result].blurb}`;
  }
  const t = builder.hovered;
  if (!t) return null;
  return `${t.info.name}: ${t.info.blurb} Right-click to sell for ${sellValue(t)} fish.`;
}

const progress = new Progress((msg) => hud.flash(msg));
installCheats();
window.addEventListener("pagehide", () => progress.flush());

const title = new TitleScreen(
  berg,
  penguin,
  () => {
    applyPerks();
    hud.flash("Defend the berg!");
  },
  currentLook,
);

function frame(time: number): void {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();

  if (!title.playing) {
    // Behind the title the world idles: the berg bobs, the penguin rests.
    berg.update(dt, t, null);
    penguin.animate(dt, t, false, 0);
  } else {
    handleKeys();
    if (!gameOver) {
      updatePlayer(dt, t);
      updateCombat(dt, t);
    }
  }

  berg.root.updateMatrixWorld();
  penguin.root.getWorldPosition(tmp);
  chase.zoomBy(input.zoom);
  const viewYaw = berg.heading + (manning ? manningViewYaw : penguin.yaw);
  chase.update(dt, tmp, viewYaw);
  title.update(dt, t, chase.camera);
  builder.update(penguin.local, fish, !manning && !gameOver);

  const back = berg.radiusAt(-Math.PI / 2);
  berg.root.localToWorld(stern.set(0, 0, -back - 2));
  side.set(Math.cos(berg.heading), 0, -Math.sin(berg.heading));
  vel.copy(berg.forward).multiplyScalar(berg.speed);
  wake.update(dt, t, stern, side, berg.speed);
  floes.update(dt, t, berg.position, berg.radius, vel);
  ocean.update(t, berg.position, berg.radius);
  particles.update(dt, t);
  bolts.update(dt);
  shockwaves.update(dt);
  if (!gameOver && title.playing) shop.update(dt, t, berg.radius);
  hud.updateShop(shop, fish, bergHp, BERG_MAX_HP, spawner, buyWeapon, buyRepair, buyRumor);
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
  hud.drawRadar(berg.position.x, berg.position.z, viewYaw, enemies, berg.radius, treasure.chests);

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
      shop,
      title,
      audio,
      floes,
      treasure,
      progress,
      spawnTreasure: (item?: string) => spawnTreasure(null, item),
      Penguin,
      thumbnail,
      unlockAll: () => {
        for (const k of Object.keys(TOWER_INFO) as TowerKind[]) {
          if (TOWER_INFO[k].unlock) shop.unlock(k);
        }
        hud.setUnlocked(shop.unlocked);
      },
      spawn: (kind: EnemyKind, x: number, z: number) => {
        const e = new Enemy(kind, new THREE.Vector3(x, 0, z));
        enemies.push(e);
        scene.add(e.root);
        return e;
      },
    },
  });
}
