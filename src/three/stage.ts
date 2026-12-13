import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeRadial } from "./textures";

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  keyLight: THREE.DirectionalLight;
  resize(w: number, h: number): void;
  render(): void;
  dispose(): void;
}

/**
 * Renderer, controlled lighting and a neutral studio environment.
 * The canvas is transparent; the page gradient forms the exhibition hall.
 */
export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 1.6, 5);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.5;

  const keyLight = new THREE.DirectionalLight(new THREE.Color("#fff1dc"), 2.6);
  keyLight.position.set(3.2, 5.4, 3.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 14;
  keyLight.shadow.camera.left = -3.2;
  keyLight.shadow.camera.right = 3.2;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -1.5;
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);

  const fill = new THREE.DirectionalLight(new THREE.Color("#dfe8ff"), 0.5);
  fill.position.set(-4.4, 2.2, 2.6);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(new THREE.Color("#ffb46a"), 1.35);
  rim.position.set(-2.6, 3.2, -4.4);
  scene.add(rim);

  // shadow catcher + soft contact pooling under the plinth
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.ShadowMaterial({ opacity: 0.34 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  scene.add(ground);

  const contactTex = makeRadial("rgba(0,0,0,0.55)", "rgba(0,0,0,0)");
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 2.7),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.004;
  scene.add(contact);

  const resize = (w: number, h: number): void => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);

  return {
    renderer,
    scene,
    camera,
    keyLight,
    resize,
    render: () => renderer.render(scene, camera),
    dispose() {
      pmrem.dispose();
      envTex.dispose();
      contactTex.dispose();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      contact.geometry.dispose();
      (contact.material as THREE.Material).dispose();
      renderer.dispose();
    },
  };
}
