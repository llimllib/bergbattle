import * as THREE from "three";
import { waveHeight } from "./waves";

const FIELD = 480; // floes live in a square this big around the berg
const FLOE_COUNT = 110;

interface Floe {
  mesh: THREE.Mesh;
  radius: number;
  vx: number;
  vz: number;
  spin: number;
  /** Seconds until this floe can make another bump sound. */
  bumpCooldown: number;
}

/** Small drifting ice floes that give a sense of motion and get shoved by the berg. */
export class Floes {
  readonly group = new THREE.Group();
  /** Called when the berg knocks into a floe (`strength` ~0..1). */
  onBump: ((at: THREE.Vector3, strength: number) => void) | null = null;
  private readonly floes: Floe[] = [];

  constructor() {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xeef6fb,
      roughness: 0.6,
      flatShading: true,
    });
    for (let i = 0; i < FLOE_COUNT; i++) {
      const radius = 0.8 + Math.random() ** 2 * 3.5;
      const geo = new THREE.CylinderGeometry(
        radius,
        radius * 1.15,
        0.7,
        6 + Math.floor(Math.random() * 4),
      );
      const p = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const s = 1 + Math.sin(Math.atan2(p.getZ(k), p.getX(k)) * 3 + i) * 0.15;
        p.setXYZ(k, p.getX(k) * s, p.getY(k), p.getZ(k) * s);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.position.set((Math.random() - 0.5) * FIELD, 0, (Math.random() - 0.5) * FIELD);
      if (Math.hypot(mesh.position.x, mesh.position.z) < 25) mesh.position.x += 40;
      mesh.rotation.y = Math.random() * Math.PI * 2;
      this.group.add(mesh);
      this.floes.push({
        mesh,
        radius,
        vx: 0,
        vz: 0,
        spin: (Math.random() - 0.5) * 0.05,
        bumpCooldown: 0,
      });
    }
  }

  update(
    dt: number,
    t: number,
    bergPos: THREE.Vector3,
    bergRadius: number,
    bergVel: THREE.Vector3,
  ): void {
    const half = FIELD / 2;
    for (const f of this.floes) {
      const p = f.mesh.position;
      // Wrap around the berg so the field is endless.
      if (p.x - bergPos.x > half) p.x -= FIELD;
      if (p.x - bergPos.x < -half) p.x += FIELD;
      if (p.z - bergPos.z > half) p.z -= FIELD;
      if (p.z - bergPos.z < -half) p.z += FIELD;

      // Get shoved by the berg.
      const dx = p.x - bergPos.x;
      const dz = p.z - bergPos.z;
      const d = Math.hypot(dx, dz);
      const minD = bergRadius * 1.1 + f.radius;
      if (d < minD && d > 0.001) {
        const nx = dx / d;
        const nz = dz / d;
        p.x = bergPos.x + nx * minD;
        p.z = bergPos.z + nz * minD;
        const push = Math.max(0, bergVel.x * nx + bergVel.z * nz);
        f.vx += nx * (push + 0.3);
        f.vz += nz * (push + 0.3);
        f.spin += (Math.random() - 0.5) * 0.2;
        if (f.bumpCooldown <= 0 && push > 0.2) {
          f.bumpCooldown = 1.2;
          this.onBump?.(p, Math.min(1, 0.4 + push / 4));
        }
      }
      f.bumpCooldown -= dt;
      f.vx *= Math.exp(-0.4 * dt);
      f.vz *= Math.exp(-0.4 * dt);
      f.spin *= Math.exp(-0.3 * dt);
      p.x += f.vx * dt;
      p.z += f.vz * dt;
      p.y = waveHeight(p.x, p.z, t) + 0.05;
      f.mesh.rotation.y += f.spin * dt;
      const e = 0.6;
      f.mesh.rotation.x = (waveHeight(p.x, p.z + e, t) - waveHeight(p.x, p.z - e, t)) / (2 * e);
      f.mesh.rotation.z = -(waveHeight(p.x + e, p.z, t) - waveHeight(p.x - e, p.z, t)) / (2 * e);
    }
  }
}

const WAKE_MAX = 160;

/** Foam patches churned up behind the paddlewheel. */
export class Wake {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: THREE.Vector3[] = [];
  private readonly age: number[] = [];
  private readonly life: number[] = [];
  private readonly size: number[] = [];
  private next = 0;
  private accum = 0;
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const geo = new THREE.CircleGeometry(1, 10);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf2fbff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, WAKE_MAX);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < WAKE_MAX; i++) {
      this.pos.push(new THREE.Vector3());
      this.age.push(1);
      this.life.push(1);
      this.size.push(1);
    }
  }

  update(
    dt: number,
    t: number,
    stern: THREE.Vector3,
    sideways: THREE.Vector3,
    speed: number,
  ): void {
    this.accum += dt * Math.abs(speed) * 6;
    while (this.accum > 1) {
      this.accum -= 1;
      const i = this.next;
      this.next = (this.next + 1) % WAKE_MAX;
      this.pos[i]!.copy(stern).addScaledVector(sideways, (Math.random() - 0.5) * 3.5);
      this.age[i] = 0;
      this.life[i] = 3 + Math.random() * 3;
      this.size[i] = 0.5 + Math.random() * 0.8;
    }
    for (let i = 0; i < WAKE_MAX; i++) {
      const a = (this.age[i]! += dt) / this.life[i]!;
      const p = this.pos[i]!;
      const s = a >= 1 ? 0 : this.size[i]! * (0.6 + a * 1.8) * (1 - a * a);
      this.dummy.position.set(p.x, waveHeight(p.x, p.z, t) + 0.06, p.z);
      this.dummy.scale.setScalar(Math.max(s, 0.0001));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Gradient sky dome that follows the camera. */
export function buildSky(
  horizon: THREE.Color,
  zenith: THREE.Color,
  sunDir: THREE.Vector3,
): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uHorizon: { value: horizon },
      uZenith: { value: zenith },
      uSun: { value: sunDir.clone().normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uHorizon;
      uniform vec3 uZenith;
      uniform vec3 uSun;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.6));
        float sun = max(dot(normalize(vDir), uSun), 0.0);
        col += vec3(1.0, 0.92, 0.75) * (pow(sun, 600.0) * 2.0 + pow(sun, 12.0) * 0.15);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
