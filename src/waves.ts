// Shared wave model. The GLSL below and `waveHeight` must stay in sync so
// that floating objects sit on the same surface the shader draws.

interface Wave {
  dirX: number;
  dirZ: number;
  amp: number;
  k: number; // wavenumber (2π / wavelength)
  speed: number; // phase speed multiplier
}

function wave(angleDeg: number, amp: number, wavelength: number, speed: number): Wave {
  const a = (angleDeg * Math.PI) / 180;
  return { dirX: Math.cos(a), dirZ: Math.sin(a), amp, k: (2 * Math.PI) / wavelength, speed };
}

export const WAVES: readonly Wave[] = [
  wave(20, 0.35, 38, 1.0),
  wave(75, 0.22, 22, 1.2),
  wave(-40, 0.12, 13, 1.5),
  wave(140, 0.07, 7, 1.9),
];

export function waveHeight(x: number, z: number, t: number): number {
  let h = 0;
  for (const w of WAVES) {
    h += w.amp * Math.sin((w.dirX * x + w.dirZ * z) * w.k + t * w.speed * Math.sqrt(9.8 * w.k));
  }
  return h;
}

/** GLSL source defining `float waveHeight(vec2 p, float t)` and `vec3 waveNormal(vec2 p, float t)`. */
const f = (n: number) => n.toFixed(6);

export function wavesGlsl(): string {
  const terms = WAVES.map((w) => {
    const omega = w.speed * Math.sqrt(9.8 * w.k);
    return { d: `vec2(${f(w.dirX)}, ${f(w.dirZ)})`, a: f(w.amp), k: f(w.k), o: f(omega) };
  });
  const height = terms.map((w) => `  h += ${w.a} * sin(dot(${w.d}, p) * ${w.k} + t * ${w.o});`);
  const grad = terms.map(
    (w) => `  g += ${w.a} * ${w.k} * cos(dot(${w.d}, p) * ${w.k} + t * ${w.o}) * ${w.d};`,
  );
  return `
float waveHeight(vec2 p, float t) {
  float h = 0.0;
${height.join("\n")}
  return h;
}
vec3 waveNormal(vec2 p, float t) {
  vec2 g = vec2(0.0);
${grad.join("\n")}
  return normalize(vec3(-g.x, 1.0, -g.y));
}
`;
}
