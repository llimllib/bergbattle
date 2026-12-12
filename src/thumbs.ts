import * as THREE from "three";

export interface ThumbOptions {
  size?: number;
  /** Render as a dark silhouette (for undiscovered things). */
  silhouette?: boolean;
  /** Camera yaw around the object. */
  yaw?: number;
}

let renderer: THREE.WebGLRenderer | null = null;

/** Render a 3D object to a PNG data URL, framed to fit, on a transparent background. */
export function thumbnail(obj: THREE.Object3D, opts: ThumbOptions = {}): string {
  const size = opts.size ?? 160;
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearColor(0x000000, 0);
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(size, size, false);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x35607e, 2.2));
  const sun = new THREE.DirectionalLight(0xfff3e0, 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);

  if (opts.silhouette) {
    const dark = new THREE.MeshBasicMaterial({ color: 0x0d2b44 });
    obj.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = dark;
      if (o instanceof THREE.Light) o.visible = false;
    });
  }
  scene.add(obj);
  obj.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(obj);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 1000);
  const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(15))) * 1.02;
  const yaw = opts.yaw ?? 0.7;
  const dir = new THREE.Vector3(Math.sin(yaw), 0.55, Math.cos(yaw)).normalize();
  cam.position.copy(sphere.center).addScaledVector(dir, dist);
  cam.lookAt(sphere.center);

  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL("image/png");
  scene.remove(obj);
  return url;
}
