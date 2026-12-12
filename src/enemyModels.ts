import * as THREE from "three";

export interface EnemyModel {
  model: THREE.Group;
  /** Swung back and forth while moving (paddles, wings). */
  paddle: THREE.Object3D | null;
}

const std = (color: number, roughness = 0.7) =>
  new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });

function blob(
  m: THREE.Material,
  r: number,
  p: [number, number, number],
  s: [number, number, number] = [1, 1, 1],
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m);
  mesh.position.set(...p);
  mesh.scale.set(...s);
  return mesh;
}

function shadowed(g: THREE.Group): THREE.Group {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  return g;
}

/** A walrus raider on a driftwood raft with a tattered sail. Faces +Z. */
export function buildRaft(): EnemyModel {
  const g = new THREE.Group();
  const wood = std(0x7a5232);
  const darkWood = std(0x5a3a22);
  for (let i = -2; i <= 2; i++) {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 3.2, 7),
      i % 2 ? wood : darkWood,
    );
    log.rotation.x = Math.PI / 2;
    log.position.set(i * 0.42, 0.1, (i % 2) * 0.15);
    g.add(log);
  }
  for (const z of [-1, 1]) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.25), darkWood);
    tie.position.set(0, 0.32, z);
    g.add(tie);
  }

  // Walrus: hefty brown body, whiskered snout, ivory tusks.
  const hide = std(0x9a6a4a, 0.85);
  const walrus = new THREE.Group();
  walrus.add(blob(hide, 1, [0, 0.85, -0.2], [0.75, 0.62, 0.95]));
  walrus.add(blob(hide, 0.42, [0, 1.35, 0.55]));
  walrus.add(blob(std(0xb88a68), 0.26, [0, 1.2, 0.88], [1.3, 0.8, 0.8]));
  for (const s of [-1, 1]) {
    walrus.add(blob(std(0x111111, 0.3), 0.05, [s * 0.17, 1.5, 0.86]));
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.6, 6), std(0xf4ecd8, 0.4));
    tusk.position.set(s * 0.12, 0.88, 1.0);
    tusk.rotation.x = Math.PI + 0.25;
    walrus.add(tusk);
    walrus.add(blob(hide, 1, [s * 0.65, 0.55, 0.3], [0.18, 0.1, 0.4]));
  }
  // A pirate-ish red cap so they read as raiders.
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.45, 8), std(0xb02a2a));
  cap.position.set(0, 1.85, 0.45);
  cap.rotation.x = -0.3;
  walrus.add(cap);
  g.add(walrus);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3, 6), darkWood);
  mast.position.set(0, 1.6, -1.1);
  g.add(mast);
  const sail = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6, 4, 4),
    new THREE.MeshStandardMaterial({ color: 0xd9ccb0, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  const sp = sail.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.cos(sp.getX(i) * 1.6) * 0.25);
  sail.geometry.computeVertexNormals();
  sail.position.set(0, 2.1, -1.0);
  g.add(sail);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), std(0x111111));
  (flag.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  flag.position.set(0, 3.0, -1.35);
  flag.rotation.y = Math.PI / 2;
  g.add(flag);
  return { model: shadowed(g), paddle: null };
}

/** A grey seal paddling a red kayak. Faces +Z. */
export function buildKayak(): EnemyModel {
  const g = new THREE.Group();
  const hull = blob(std(0xd23a2a, 0.5), 1, [0, 0.15, 0], [0.45, 0.25, 1.6]);
  g.add(hull);
  g.add(blob(std(0x222222), 1, [0, 0.33, 0], [0.3, 0.05, 0.45]));
  const fur = std(0x8d96a0, 0.6);
  g.add(blob(fur, 1, [0, 0.65, 0], [0.32, 0.45, 0.3]));
  g.add(blob(fur, 0.26, [0, 1.15, 0.08]));
  g.add(blob(std(0xb7c0c8), 0.13, [0, 1.1, 0.3], [1, 0.8, 1]));
  for (const s of [-1, 1]) g.add(blob(std(0x050505, 0.2), 0.06, [s * 0.11, 1.22, 0.27]));
  g.add(blob(std(0x050505, 0.3), 0.04, [0, 1.13, 0.43]));
  // Bandit mask: these seals mean business too.
  const mask = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 6, 18), std(0x1d1d6b));
  mask.position.set(0, 1.21, 0.05);
  mask.rotation.x = Math.PI / 2;
  g.add(mask);

  const paddle = new THREE.Group();
  paddle.position.set(0, 0.75, 0.2);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), std(0xc9a06a));
  shaft.rotation.z = Math.PI / 2;
  paddle.add(shaft);
  for (const s of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 0.22), std(0xffcc33));
    blade.position.x = s * 1.1;
    paddle.add(blade);
  }
  g.add(paddle);
  return { model: shadowed(g), paddle };
}

/** A sleek otter riding a floating log, clutching a pebble. Faces +Z. */
export function buildOtter(): EnemyModel {
  const g = new THREE.Group();
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 1.6, 8), std(0x6b4a2e));
  log.rotation.x = Math.PI / 2;
  log.position.y = 0.1;
  g.add(log);
  const fur = std(0x6e4b33, 0.8);
  g.add(blob(fur, 1, [0, 0.55, -0.05], [0.24, 0.32, 0.4]));
  g.add(blob(std(0xc9a888), 1, [0, 0.55, 0.12], [0.18, 0.25, 0.25]));
  g.add(blob(fur, 0.18, [0, 0.9, 0.2]));
  g.add(blob(std(0xd8c0a4), 0.09, [0, 0.86, 0.34], [1.1, 0.8, 0.8]));
  for (const s of [-1, 1]) {
    g.add(blob(std(0x050505, 0.2), 0.035, [s * 0.08, 0.96, 0.33]));
    g.add(blob(fur, 0.05, [s * 0.12, 1.04, 0.16]));
  }
  g.add(blob(std(0x888c90, 0.5), 0.08, [0, 0.62, 0.36]));
  return { model: shadowed(g), paddle: null };
}

/** A narwhal in a dented helmet, tusk forward. Swims half-submerged. Faces +Z. */
export function buildNarwhal(): EnemyModel {
  const g = new THREE.Group();
  const skin = std(0x8a9cab, 0.5);
  g.add(blob(skin, 1, [0, 0.15, 0], [0.7, 0.5, 1.7]));
  g.add(blob(std(0xb9c7d2, 0.5), 1, [0, -0.05, 0.1], [0.6, 0.35, 1.5]));
  for (let i = 0; i < 7; i++) {
    g.add(
      blob(std(0x4f5f6c), 0.1, [(Math.random() - 0.5) * 0.8, 0.5, (Math.random() - 0.5) * 2.2]),
    );
  }
  const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.09, 2.2, 8), std(0xf1e8d0, 0.35));
  tusk.rotation.x = Math.PI / 2;
  tusk.position.set(0, 0.35, 2.6);
  g.add(tusk);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    std(0x7c7f86, 0.3),
  );
  helmet.position.set(0, 0.5, 1.0);
  g.add(helmet);
  for (const s of [-1, 1]) {
    g.add(blob(std(0x050505, 0.2), 0.06, [s * 0.45, 0.35, 1.25]));
    const fin = blob(skin, 1, [s * 0.75, 0, 0.5], [0.45, 0.06, 0.25]);
    fin.rotation.y = s * 0.5;
    g.add(fin);
  }
  const tail = blob(skin, 1, [0, 0.15, -1.8], [0.8, 0.06, 0.3]);
  g.add(tail);
  return { model: shadowed(g), paddle: tail };
}

/** A leopard seal on an armored ice-breaker barge with a spiked ram. Faces +Z. */
export function buildIcebreaker(): EnemyModel {
  const g = new THREE.Group();
  const iron = std(0x4a5058, 0.45);
  const rust = std(0x7a4a2e, 0.8);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 3.6), iron);
  hull.position.y = 0.2;
  g.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.4, 4), iron);
  bow.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  bow.position.set(0, 0.2, 2.5);
  g.add(bow);
  for (const x of [-0.8, 0, 0.8]) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 6), std(0xbfc6cc, 0.3));
    spike.rotation.x = Math.PI / 2;
    spike.position.set(x, 0.45, 3.1);
    g.add(spike);
  }
  for (const s of [-1, 1]) {
    g.add(
      new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 3.4), rust)
        .translateX(s * 1.3)
        .translateY(0.7),
    );
  }
  const fur = std(0x9aa0a6, 0.7);
  g.add(blob(fur, 1, [0, 1.15, -0.3], [0.7, 0.55, 1.1]));
  g.add(blob(fur, 0.42, [0, 1.55, 0.7], [1, 0.85, 1.2]));
  for (let i = 0; i < 10; i++) {
    g.add(
      blob(std(0x3a3d40), 0.08, [
        (Math.random() - 0.5) * 1.1,
        1.35 + Math.random() * 0.35,
        -0.9 + Math.random() * 1.6,
      ]),
    );
  }
  for (const s of [-1, 1]) g.add(blob(std(0x050505, 0.2), 0.06, [s * 0.17, 1.7, 1.12]));
  const goggles = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 18), std(0x2a2a2a));
  goggles.position.set(0, 1.68, 0.72);
  goggles.rotation.x = Math.PI / 2;
  g.add(goggles);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 1.1, 10), rust);
  stack.position.set(0, 1.0, -1.4);
  g.add(stack);
  return { model: shadowed(g), paddle: null };
}

/** A skua with a bomb satchel. Flies; wings are the "paddle". Faces +Z. */
export function buildSkua(): EnemyModel {
  const g = new THREE.Group();
  const brown = std(0x5a4636, 0.8);
  g.add(blob(brown, 1, [0, 0, 0], [0.28, 0.25, 0.65]));
  g.add(blob(brown, 0.2, [0, 0.12, 0.6]));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 6), std(0x222222, 0.4));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.08, 0.88);
  g.add(beak);
  for (const s of [-1, 1]) g.add(blob(std(0xfff0a0, 0.3), 0.04, [s * 0.1, 0.18, 0.72]));
  g.add(blob(brown, 1, [0, 0.02, -0.75], [0.2, 0.04, 0.3]));
  g.add(blob(std(0x3a5a2a), 0.2, [0, -0.25, 0.05], [1, 0.8, 1.2]));
  const wings = new THREE.Group();
  for (const s of [-1, 1]) {
    const wing = new THREE.Group();
    wing.add(blob(brown, 1, [s * 0.7, 0, 0], [0.7, 0.05, 0.28]));
    wing.add(blob(std(0xe8e0d0), 1, [s * 1.15, 0, -0.05], [0.18, 0.05, 0.15]));
    wing.userData["side"] = s;
    wings.add(wing);
  }
  g.add(wings);
  return { model: shadowed(g), paddle: wings };
}

/** The Walrus Warlord: a huge war-raft, a crowned walrus and a battle standard. */
export function buildWarlord(): EnemyModel {
  const { model } = buildRaft();
  model.scale.setScalar(1.8);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc83c, metalness: 0.7, roughness: 0.3 });
  const crown = new THREE.Group();
  crown.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.18, 10, 1, true), gold));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pt = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 5), gold);
    pt.position.set(Math.cos(a) * 0.32, 0.2, Math.sin(a) * 0.32);
    crown.add(pt);
  }
  crown.position.set(0, 1.95, 0.5);
  model.add(crown);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x7a1020, side: THREE.DoubleSide }),
  );
  banner.position.set(0.9, 2.4, -1.0);
  model.add(banner);
  return { model: shadowed(model), paddle: null };
}
