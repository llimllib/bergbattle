import * as THREE from "three";
import { wavesGlsl } from "./waves";

const SIZE = 1000;
const SEGMENTS = 400;
const CELL = SIZE / SEGMENTS;

export interface OceanOptions {
  sunDir: THREE.Vector3;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
}

export class Ocean {
  readonly mesh: THREE.Mesh;
  private readonly uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uFogColor: { value: THREE.Color };
    uFogNear: { value: number };
    uFogFar: { value: number };
    uBergPos: { value: THREE.Vector2 };
    uBergRadius: { value: number };
  };

  constructor(opts: OceanOptions) {
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    this.uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: opts.sunDir.clone().normalize() },
      uFogColor: { value: opts.fogColor },
      uFogNear: { value: opts.fogNear },
      uFogFar: { value: opts.fogFar },
      uBergPos: { value: new THREE.Vector2() },
      uBergRadius: { value: 12 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorld;
        ${wavesGlsl()}
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          world.y += waveHeight(world.xz, uTime);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform vec2 uBergPos;
        uniform float uBergRadius;
        varying vec3 vWorld;
        ${wavesGlsl()}

        float hash(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }
        // Two rotated octaves so the pattern doesn't line up with the grid.
        float fbm(vec2 p) {
          float a = noise(p);
          p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + 17.0;
          return a * 0.65 + noise(p) * 0.35;
        }

        void main() {
          vec3 n = waveNormal(vWorld.xz, uTime);
          // small-scale ripples
          float r1 = noise(vWorld.xz * 0.9 + uTime * 0.6) - 0.5;
          float r2 = noise(vWorld.xz * 1.7 - uTime * 0.8) - 0.5;
          n = normalize(n + vec3(r1, 0.0, r2) * 0.12);

          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);

          vec3 deep = vec3(0.02, 0.16, 0.30);
          vec3 shallow = vec3(0.07, 0.42, 0.55);
          vec3 sky = vec3(0.62, 0.80, 0.94);
          float crest = clamp(vWorld.y * 1.1 + 0.45, 0.0, 1.0);
          vec3 col = mix(deep, shallow, crest * 0.7);
          col = mix(col, sky, clamp(fresnel * 0.85 + 0.08, 0.0, 1.0));

          vec3 h = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(n, h), 0.0), 180.0);
          col += vec3(1.0, 0.95, 0.85) * spec * 1.6;

          // foam on crests
          float fn = fbm(vWorld.xz * 0.5 + uTime * 0.2);
          float fn2 = fbm(vWorld.xz * 1.6 - uTime * 0.3);
          float foam = smoothstep(0.6, 0.85, vWorld.y + (fn2 - 0.5) * 0.5) * smoothstep(0.45, 0.7, fn) * 0.6;
          // foam ring where the berg meets the water
          float d = length(vWorld.xz - uBergPos);
          float ring = 1.0 - smoothstep(0.0, 1.8, abs(d - uBergRadius * 1.05) - fn * 1.2);
          foam = max(foam, ring * smoothstep(0.3, 0.7, fn2));
          col = mix(col, vec3(0.95, 0.98, 1.0), foam * 0.85);

          float dist = length(cameraPosition - vWorld);
          float fog = smoothstep(uFogNear, uFogFar, dist);
          col = mix(col, uFogColor, fog);

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
  }

  /** Keep the water grid centered on `center`, snapped to the grid so vertices don't swim. */
  update(t: number, center: THREE.Vector3, bergRadius: number): void {
    this.uniforms.uTime.value = t;
    this.mesh.position.set(
      Math.round(center.x / CELL) * CELL,
      0,
      Math.round(center.z / CELL) * CELL,
    );
    this.uniforms.uBergPos.value.set(center.x, center.z);
    this.uniforms.uBergRadius.value = bergRadius;
  }
}
