import * as THREE from "three";

const RINGS = 16;
const SPARKLES = 260;

function hash(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

const SNOW_SHADE = new THREE.Color(0xc8d9e7);
const SNOW_BRIGHT = new THREE.Color(0xfbfdff);
const PACKED_EDGE = new THREE.Color(0xc9e2f1);

/**
 * The snowy top surface of the berg: perfectly flat (so walking and building stay
 * simple) but with soft drifts, wind streaks, an icier edge and twinkling sparkles.
 */
export class Deck {
  readonly group = new THREE.Group();
  private readonly sparkleMat: THREE.ShaderMaterial;

  /** `outline` is the deck's edge loop in berg-local space, all at height `y`. */
  constructor(outline: readonly THREE.Vector3[], y: number) {
    this.group.add(buildSurface(outline, y));
    this.sparkleMat = sparkleMaterial();
    this.group.add(buildSparkles(outline, y, this.sparkleMat));
  }

  update(t: number): void {
    this.sparkleMat.uniforms["uTime"]!.value = t;
  }
}

function buildSurface(outline: readonly THREE.Vector3[], y: number): THREE.Mesh {
  // Subdivide the outline so drifts read smoothly.
  const edge: THREE.Vector3[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    edge.push(a.clone(), a.clone().lerp(b, 0.5));
  }
  const segs = edge.length;
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const c = new THREE.Color();
  for (let k = 0; k <= RINGS; k++) {
    const f = k / RINGS;
    for (let s = 0; s < segs; s++) {
      const e = edge[s]!;
      const x = e.x * f;
      const z = e.z * f;
      pos.push(x, y, z);
      nor.push(0, 1, 0);
      const drift = noise(x * 0.22 + 3, z * 0.22) * 0.6 + noise(x * 0.6, z * 0.6 + 9) * 0.4;
      const streak = noise(x * 0.12, z * 0.9 + 4);
      c.copy(SNOW_SHADE).lerp(
        SNOW_BRIGHT,
        THREE.MathUtils.clamp(drift * 0.9 + streak * 0.35, 0, 1),
      );
      if (f > 0.86) c.lerp(PACKED_EDGE, ((f - 0.86) / 0.14) * 0.7);
      col.push(c.r, c.g, c.b);
    }
  }
  const idx: number[] = [];
  for (let k = 0; k < RINGS; k++) {
    for (let s = 0; s < segs; s++) {
      const a = k * segs + s;
      const b = k * segs + ((s + 1) % segs);
      const cc = (k + 1) * segs + s;
      const d = (k + 1) * segs + ((s + 1) % segs);
      idx.push(a, b, cc, b, d, cc);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

function sparkleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aPhase;
      attribute float aSpeed;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vAlpha = pow(max(0.0, sin(uTime * aSpeed + aPhase)), 40.0);
        gl_PointSize = clamp(160.0 / -mv.z, 2.0, 7.0) * vAlpha;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        // Four-point star glint.
        float star = max(0.0, 1.0 - 40.0 * abs(p.x * p.y)) * smoothstep(0.5, 0.05, length(p));
        if (star < 0.02) discard;
        gl_FragColor = vec4(vec3(0.75, 0.9, 1.0) * star * vAlpha, 1.0);
      }
    `,
  });
}

function buildSparkles(
  outline: readonly THREE.Vector3[],
  y: number,
  mat: THREE.ShaderMaterial,
): THREE.Points {
  const pos: number[] = [];
  const phase: number[] = [];
  const speed: number[] = [];
  for (let i = 0; i < SPARKLES; i++) {
    const e = outline[Math.floor(Math.random() * outline.length)]!;
    const f = Math.sqrt(Math.random()) * 0.95;
    pos.push(e.x * f, y + 0.03, e.z * f);
    phase.push(Math.random() * Math.PI * 2);
    speed.push(0.6 + Math.random() * 1.6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aPhase", new THREE.Float32BufferAttribute(phase, 1));
  geo.setAttribute("aSpeed", new THREE.Float32BufferAttribute(speed, 1));
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

const MAX_PRINTS = 160;
const PRINT_LIFE = 9;
const STRIDE = 0.32;
const PRINT_FRESH = new THREE.Color(0x92afc6);
const PRINT_GONE = new THREE.Color(0xeef4f9);

/** Webbed footprints left in the snow, fading as they fill in. Lives in berg-local space. */
export class Footprints {
  readonly mesh: THREE.InstancedMesh;
  private readonly age = new Float32Array(MAX_PRINTS).fill(PRINT_LIFE);
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private next = 0;
  private travelled = 0;
  private left = false;
  private readonly last = new THREE.Vector3();
  private hasLast = false;

  constructor(private readonly y: number) {
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.lineTo(-0.5, 0.45);
    s.lineTo(-0.2, 0.3);
    s.lineTo(0, 0.6);
    s.lineTo(0.2, 0.3);
    s.lineTo(0.5, 0.45);
    s.closePath();
    const geo = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI);
    const mat = new THREE.MeshStandardMaterial({
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PRINTS);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    for (let i = 0; i < MAX_PRINTS; i++) {
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, PRINT_GONE);
    }
  }

  /** Call every frame with the walker's berg-local position and yaw. */
  track(local: THREE.Vector3, yaw: number): void {
    if (!this.hasLast) {
      this.last.copy(local);
      this.hasLast = true;
      return;
    }
    this.travelled += Math.hypot(local.x - this.last.x, local.z - this.last.z);
    this.last.copy(local);
    if (this.travelled < STRIDE) return;
    this.travelled = 0;
    this.left = !this.left;
    const side = this.left ? 0.13 : -0.13;
    const i = this.next;
    this.next = (this.next + 1) % MAX_PRINTS;
    this.age[i] = 0;
    this.dummy.position.set(
      local.x + Math.cos(yaw) * side,
      this.y + 0.01,
      local.z - Math.sin(yaw) * side,
    );
    this.dummy.rotation.set(0, yaw + (this.left ? 0.15 : -0.15), 0);
    this.dummy.scale.setScalar(0.2);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_PRINTS; i++) {
      if (this.age[i]! >= PRINT_LIFE) continue;
      const a = (this.age[i]! += dt) / PRINT_LIFE;
      if (a >= 1) {
        this.dummy.scale.setScalar(0.0001);
        this.dummy.position.set(0, -100, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        this.mesh.instanceMatrix.needsUpdate = true;
      }
      this.mesh.setColorAt(i, this.color.copy(PRINT_FRESH).lerp(PRINT_GONE, a * a));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
