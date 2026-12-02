import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EquirectangularReflectionMapping,
  ExtrudeGeometry,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PCFSoftShadowMap,
  PMREMGenerator,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  Scene,
  Shape,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import gsap from 'gsap';
import { EASE } from '../lib/motion';

/**
 * "The Arrival" — the cinematic intro scene.
 *
 * Everything here is parametric: archways, floor, drapery, table and candles are
 * built from primitives at run time, so the intro downloads no model payload.
 * The only external payload is three.js itself (dynamically imported) and the
 * self-hosted Draco decoder, which is not reached because no glTF is loaded yet.
 */

export type IntroSceneHandle = {
  skip: () => void;
  dispose: () => void;
};

const BG = 0x1b040c;
const CHAMPAGNE = 0xd8b47c;

const RING_R = 0.62;
const RING_Y = 2.12;
const RING_Z = 4.3;

const CAM_END = new Vector3(0, 1.98, 8.9);
const LOOK_START = new Vector3(0, 2.72, 10);
const LOOK_END = new Vector3(0, 2.14, RING_Z);

const BASE_FOV = 42;
const BASE_ASPECT = 16 / 9;
const HALF_H_FOV = Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) * BASE_ASPECT);

function glowTexture(rgb: string, size = 256): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, `rgba(${rgb},1)`);
    gradient.addColorStop(0.15, `rgba(${rgb},0.82)`);
    gradient.addColorStop(0.45, `rgba(${rgb},0.22)`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function shaftTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, 'rgba(255,236,200,0.5)');
    gradient.addColorStop(0.5, 'rgba(255,236,200,0.14)');
    gradient.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 256);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * A 64×128 gradient equirect that PMREM turns into the scene environment.
 * Replaces a full procedural room: the rings still get a champagne highlight to
 * reflect, but it costs a few milliseconds instead of stalling the main thread
 * mid-sequence, which is what stretched the first cut of this intro.
 */
function environmentTexture(renderer: WebGLRenderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, '#ffe9c8');
    gradient.addColorStop(0.3, '#8f5a48');
    gradient.addColorStop(0.62, '#3d1120');
    gradient.addColorStop(1, '#12020a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 128);

    const highlight = ctx.createRadialGradient(20, 32, 0, 20, 32, 18);
    highlight.addColorStop(0, 'rgba(255,238,210,1)');
    highlight.addColorStop(1, 'rgba(255,238,210,0)');
    ctx.fillStyle = highlight;
    ctx.fillRect(0, 0, 64, 128);
  }

  const texture = new CanvasTexture(canvas);
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(texture);
  pmrem.dispose();
  texture.dispose();

  return target;
}

function archGeometry(): ExtrudeGeometry {
  const width = 6.8;
  const height = 5.4;
  const opening = 3.7;
  const spring = 2.15;
  const radius = opening / 2;

  const shape = new Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.lineTo(-width / 2, 0);

  const hole = new Path();
  hole.moveTo(-radius, 0);
  hole.lineTo(-radius, spring);
  hole.absarc(0, spring, radius, Math.PI, 0, true);
  hole.lineTo(radius, 0);
  hole.lineTo(-radius, 0);

  shape.holes.push(hole);

  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.4,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 1,
    curveSegments: 18,
  });
  geometry.translate(0, 0, -0.2);
  return geometry;
}

export function createIntroScene(
  canvas: HTMLCanvasElement,
  options: { tier: 'B' | 'C' },
): IntroSceneHandle {
  const high = options.tier === 'C';
  const textures: CanvasTexture[] = [];

  const renderer = new WebGLRenderer({
    canvas,
    antialias: high,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;

  if (high) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
  }

  const scene = new Scene();
  scene.background = new Color(BG);
  scene.fog = new FogExp2(BG, 0.048);

  const camera = new PerspectiveCamera(BASE_FOV, BASE_ASPECT, 0.1, 120);

  // The environment gives the gold something to reflect. Built once, kept alive
  // only as long as the scene.
  const environment = environmentTexture(renderer);
  scene.environment = environment.texture;

  /* ------------------------------------------------------------------ lights */
  const hemisphere = new HemisphereLight(0x5a1a28, 0x0b0206, 0.34);
  scene.add(hemisphere);

  const key = new DirectionalLight(0xffe4bc, high ? 0.75 : 0.85);
  key.position.set(6, 12, 16);
  key.target.position.set(0, 1.2, 6);
  scene.add(key, key.target);

  if (high) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 60;
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -12;
    key.shadow.bias = -0.0008;
  }

  const tableLight = new PointLight(0xf7d8a6, 11, 12, 2);
  tableLight.position.set(0, 2.4, 3.4);
  scene.add(tableLight);

  // Washes the archway that closes the composition behind the table.
  const focusLight = new PointLight(0xffdcae, 30, 16, 2);
  focusLight.position.set(0, 3.1, 1.6);
  scene.add(focusLight);

  const archLight = new PointLight(0x9c2b46, 55, 26, 2);
  archLight.position.set(0, 2.6, 21);
  scene.add(archLight);

  /* ------------------------------------------------------------------- floor */
  const floorMaterial = new MeshStandardMaterial({
    color: 0x1d0610,
    roughness: 0.55,
    metalness: 0.15,
    envMapIntensity: 0.28,
  });
  const floor = new Mesh(new PlaneGeometry(48, 74), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 8);
  floor.receiveShadow = high;
  scene.add(floor);

  const glow = glowTexture('255,232,196');
  const shaft = shaftTexture();
  textures.push(glow, shaft);

  const poolMaterial = new MeshBasicMaterial({
    map: glow,
    transparent: true,
    opacity: 0.09,
    blending: AdditiveBlending,
    depthWrite: false,
    color: CHAMPAGNE,
  });
  const pool = new Mesh(new PlaneGeometry(16, 16), poolMaterial);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.02, 4.2);
  scene.add(pool);

  /* ------------------------------------------------------------- architecture */
  const stoneMaterial = new MeshStandardMaterial({
    color: 0x38121f,
    roughness: 0.86,
    metalness: 0.05,
    envMapIntensity: 0.1,
  });

  const archPositions = [19, 14.5, 10.2];
  const arch = archGeometry();
  archPositions.forEach((z) => {
    const mesh = new Mesh(arch, stoneMaterial);
    mesh.position.z = z;
    mesh.castShadow = high;
    mesh.receiveShadow = high;
    scene.add(mesh);
  });

  // The arch that the camera settles in front of — it closes the shot behind the
  // table so the ending reads as a lit venue rather than an empty dark room.
  const closingArch = new Mesh(arch, stoneMaterial);
  closingArch.position.z = 0.4;
  closingArch.receiveShadow = high;
  scene.add(closingArch);

  // Long draped walls keep the camera corridor enclosed without another download.
  const drapeMaterial = new MeshStandardMaterial({
    color: 0x1c060e,
    roughness: 0.95,
    metalness: 0.02,
    envMapIntensity: 0.08,
  });
  [-1, 1].forEach((side) => {
    const wall = new Mesh(new BoxGeometry(0.16, 6.2, 34), drapeMaterial);
    wall.position.set(side * 7.4, 3.1, 12);
    wall.receiveShadow = high;
    scene.add(wall);
  });

  const backWall = new Mesh(new PlaneGeometry(19, 7.4), drapeMaterial);
  backWall.position.set(0, 3.4, -2.6);
  scene.add(backWall);

  // Light shafts standing in each archway.
  const shaftMaterial = new MeshBasicMaterial({
    map: shaft,
    transparent: true,
    opacity: high ? 0.11 : 0.09,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  archPositions.forEach((z) => {
    const plane = new Mesh(new PlaneGeometry(5.6, 6.6), shaftMaterial);
    plane.position.set(0, 3.3, z + 0.35);
    scene.add(plane);
  });

  /* --------------------------------------------------------- table and candles */
  const tableGroup = new Group();
  tableGroup.position.set(0, 0, 2.5);
  scene.add(tableGroup);

  const linenMaterial = new MeshStandardMaterial({
    color: 0xb3a184,
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.25,
  });

  const cloth = new Mesh(new BoxGeometry(3.3, 0.48, 1.0), linenMaterial);
  cloth.position.y = 0.3;
  cloth.castShadow = high;
  cloth.receiveShadow = high;
  tableGroup.add(cloth);

  const top = new Mesh(new BoxGeometry(3.45, 0.09, 1.05), linenMaterial);
  top.position.y = 0.73;
  top.castShadow = high;
  tableGroup.add(top);

  const candleMaterial = new MeshStandardMaterial({
    color: 0xe8cba4,
    emissive: 0xff9d4a,
    emissiveIntensity: 1.8,
    roughness: 0.85,
  });
  const candleGeometry = new CylinderGeometry(0.011, 0.011, 0.1, 6);
  const candleCount = 14;
  const candles = new InstancedMesh(candleGeometry, candleMaterial, candleCount);
  const dummy = new Object3D();

  for (let index = 0; index < candleCount; index += 1) {
    dummy.position.set(-1.43 + index * 0.22, 0.825, 0);
    dummy.updateMatrix();
    candles.setMatrixAt(index, dummy.matrix);
  }
  candles.instanceMatrix.needsUpdate = true;
  tableGroup.add(candles);

  /* -------------------------------------------------------------- chandeliers */
  const chandelierMaterial = new SpriteMaterial({
    map: glow,
    color: 0xffd6a2,
    transparent: true,
    opacity: 0.38,
    blending: AdditiveBlending,
    depthWrite: false,
  });

  const chandeliers = new Group();
  [
    [-3.2, 19],
    [3.3, 15],
    [-3.1, 11],
    [3.2, 6.5],
  ].forEach(([x, z]) => {
    const sprite = new Sprite(chandelierMaterial);
    sprite.position.set(x, 5.05, z);
    sprite.scale.setScalar(3.2);
    chandeliers.add(sprite);
  });
  scene.add(chandeliers);

  /* -------------------------------------------------------------------- brand */
  const goldMaterial = new MeshStandardMaterial({
    color: CHAMPAGNE,
    metalness: 1,
    roughness: 0.19,
    envMapIntensity: 1.4,
  });
  const ringGeometry = new TorusGeometry(RING_R, 0.026, 18, 148);

  const ringA = new Mesh(ringGeometry, goldMaterial);
  ringA.position.set(-2.6, RING_Y + 0.9, RING_Z + 0.02);
  ringA.rotation.set(0, -1.35, 0.9);
  scene.add(ringA);

  const ringB = new Mesh(ringGeometry, goldMaterial);
  ringB.position.set(2.6, RING_Y + 0.9, RING_Z - 0.02);
  ringB.rotation.set(0, 1.35, -0.9);
  scene.add(ringB);

  const gemGroup = new Group();
  // Sits clear of the point where the two ring tubes cross, so it is never occluded.
  gemGroup.position.set(0, RING_Y + 0.92, RING_Z);
  gemGroup.scale.setScalar(0.0001);
  scene.add(gemGroup);

  const gemMesh = new Mesh(
    new OctahedronGeometry(0.125, 0),
    new MeshStandardMaterial({
      color: 0xf0dcb4,
      metalness: 0.96,
      roughness: 0.07,
      envMapIntensity: 1.7,
      emissive: 0x8a6a34,
      emissiveIntensity: 0.4,
      flatShading: true,
    }),
  );
  gemMesh.scale.set(1, 1.45, 1);
  gemGroup.add(gemMesh);

  const glintMaterial = new SpriteMaterial({
    map: glow,
    color: 0xfff1d4,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const glint = new Sprite(glintMaterial);
  glint.position.set(0, RING_Y + 0.92, RING_Z);
  glint.scale.setScalar(0.2);
  scene.add(glint);

  /* --------------------------------------------------------------------- dust */
  const dustCount = high ? 420 : 190;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let index = 0; index < dustCount; index += 1) {
    dustPositions[index * 3] = (Math.random() - 0.5) * 13;
    dustPositions[index * 3 + 1] = Math.random() * 5.4 + 0.2;
    dustPositions[index * 3 + 2] = Math.random() * 24 - 1;
  }

  const dustGeometry = new BufferGeometry();
  dustGeometry.setAttribute('position', new BufferAttribute(dustPositions, 3));

  const dustMaterial = new PointsMaterial({
    size: 0.05,
    map: glow,
    color: 0xe6d0a6,
    transparent: true,
    opacity: 0.7,
    blending: AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const dust = new Points(dustGeometry, dustMaterial);
  scene.add(dust);

  /* ------------------------------------------------------------------- camera */
  const flight = new CatmullRomCurve3([
    new Vector3(1.15, 2.52, 26),
    new Vector3(-0.75, 2.15, 20.5),
    new Vector3(0.55, 1.96, 15),
    new Vector3(-0.3, 1.9, 11),
    CAM_END.clone(),
  ]);

  const rig = { p: 0 };
  const lookTarget = LOOK_START.clone();

  function updateCamera() {
    const progress = MathUtils.clamp(rig.p, 0, 1);
    camera.position.copy(flight.getPoint(progress));
    lookTarget.lerpVectors(LOOK_START, LOOK_END, progress);
    camera.lookAt(lookTarget);
  }

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);

    const aspect = width / height;
    camera.aspect = aspect;
    // Hold a constant horizontal field of view so portrait screens still frame
    // the full interlocking mark instead of cropping it.
    const fov = (2 * Math.atan(Math.tan(HALF_H_FOV) / aspect) * 180) / Math.PI;
    camera.fov = MathUtils.clamp(fov, 38, 76);
    camera.updateProjectionMatrix();
  }

  resize();
  updateCamera();

  // Compile shaders before the sequence starts, so the first frame is not the
  // frame that blocks and drops the camera dolly.
  renderer.compile(scene, camera);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  /* -------------------------------------------------------------------- motion */
  const timeline = gsap.timeline({ paused: true });

  timeline.to(rig, { p: 1, duration: 2.5, ease: EASE.inOut, onUpdate: updateCamera }, 1.0);

  timeline.fromTo(
    ringA.position,
    { x: -2.6, y: RING_Y + 0.9 },
    { x: -0.34, y: RING_Y, duration: 1.5, ease: EASE.out },
    2.85,
  );
  timeline.fromTo(
    ringA.rotation,
    { y: -1.35, z: 0.9 },
    { y: 0, z: 0.06, duration: 1.5, ease: EASE.out },
    2.85,
  );
  timeline.fromTo(
    ringB.position,
    { x: 2.6, y: RING_Y + 0.9 },
    { x: 0.34, y: RING_Y, duration: 1.5, ease: EASE.out },
    2.92,
  );
  timeline.fromTo(
    ringB.rotation,
    { y: 1.35, z: -0.9 },
    { y: 0, z: -0.06, duration: 1.5, ease: EASE.out },
    2.92,
  );

  timeline.to(gemGroup.scale, { x: 1, y: 1, z: 1, duration: 0.55, ease: EASE.outStrong }, 4.15);
  timeline.fromTo(
    gemGroup.rotation,
    { y: -1.4 },
    { y: 0, duration: 0.9, ease: EASE.out },
    4.15,
  );

  timeline.to(glint.scale, { x: 1.5, y: 1.5, z: 1, duration: 0.6, ease: EASE.out }, 4.3);
  timeline.to(glintMaterial, { opacity: 0.85, duration: 0.14, yoyo: true, repeat: 1 }, 4.3);
  timeline.to(glint.scale, { x: 0.6, y: 0.6, z: 1, duration: 0.7, ease: EASE.in }, 4.6);

  timeline.to(camera.position, { z: CAM_END.z - 0.35, duration: 1.1, ease: EASE.inOut }, 4.6);

  timeline.play();

  /* ---------------------------------------------------------------------- loop */
  let elapsed = 0;
  renderer.setAnimationLoop(() => {
    elapsed += 0.016;
    dust.position.y = Math.sin(elapsed * 0.32) * 0.07;
    dust.rotation.y = Math.sin(elapsed * 0.11) * 0.03;
    renderer.render(scene, camera);
  });

  return {
    skip() {
      timeline.kill();
      rig.p = 1;
      updateCamera();
    },
    dispose() {
      timeline.kill();
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();

      scene.traverse((object) => {
        const mesh = object as Mesh;
        mesh.geometry?.dispose?.();
        const material = (mesh as Mesh & { material?: unknown }).material;
        if (Array.isArray(material)) {
          material.forEach((entry) => (entry as MeshStandardMaterial).dispose());
        } else if (material) {
          (material as MeshStandardMaterial).dispose();
        }
      });

      dustGeometry.dispose();
      dustMaterial.dispose();
      textures.forEach((texture) => texture.dispose());
      environment.dispose();
      renderer.dispose();
    },
  };
}
