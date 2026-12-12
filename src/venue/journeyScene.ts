import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  SpotLight,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three';
import gsap from 'gsap';
import { EASE } from '../lib/motion';
import { glowTexture, shaftTexture } from '../lib/procedural';
import {
  HALL,
  InstancedPool,
  ROOM_BG,
  STAGE_TOP,
  archGeometry,
  chairParts,
  drapeGeometry,
  seatingFor,
  tableParts,
} from './hall';
import type { EventTypeId } from '../content/designer';

/**
 * The scroll journey.
 *
 * One fixed, full-viewport canvas behind the page. Scroll progress (0..1) flies
 * the camera down the same procedural hall the designer uses, so the venue is
 * continuous: the doorway at the top of the page is the room the visitor later
 * re-dresses in section 03.
 *
 * Everything is lit with emissive/additive materials instead of shadow maps —
 * a moving camera would re-render the shadow atlas every frame, and on a
 * mid-range phone that is the first thing to drop.
 */

export type JourneyTier = 'low' | 'medium' | 'high';

export type JourneyHandle = {
  setProgress: (progress: number) => void;
  setActive: (active: boolean) => void;
  dispose: () => void;
};

type Decor = { root: Group; materials: Material[] };

const GOLD = 0xd9b171;
const CREAM = 0xeadfc9;

/** Camera stops, in hall metres. Index maps to progress along the curve. */
const CAMERA_POSITIONS = [
  new Vector3(0, 2.9, 32),
  new Vector3(0, 2.45, 24),
  new Vector3(0, 2.05, 13),
  new Vector3(0.9, 2.5, 2),
  new Vector3(0, 2.55, -7),
  new Vector3(0, 2.9, 3),
  new Vector3(0, 3.6, 8),
];

const CAMERA_TARGETS = [
  new Vector3(0, 3.2, -18),
  new Vector3(0, 3.0, -16),
  new Vector3(0, 2.7, -18),
  new Vector3(0, 2.4, -19),
  new Vector3(0, 2.2, -20),
  new Vector3(0, 7.0, -2),
  new Vector3(0, 7.8, 0),
];

const positionCurve = new CatmullRomCurve3(CAMERA_POSITIONS, false, 'catmullrom', 0.35);
const targetCurve = new CatmullRomCurve3(CAMERA_TARGETS, false, 'catmullrom', 0.35);

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createJourneyScene(
  canvas: HTMLCanvasElement,
  options: { tier: JourneyTier },
): JourneyHandle {
  const quality = options.tier;
  const high = quality === 'high';
  const low = quality === 'low';
  const textures: { dispose: () => void }[] = [];
  const tweens: gsap.core.Tween[] = [];
  const lookAt = new Vector3();
  const drift = new Vector3();

  const renderer = new WebGLRenderer({
    canvas,
    antialias: high,
    alpha: false,
    powerPreference: 'high-performance',
  });
  // Resolution is the cheapest quality lever there is: it scales fragment cost
  // quadratically, which is exactly what a weak GPU cannot pay.
  const maxPixelRatio = high ? 2 : quality === 'medium' ? 1.5 : 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new Scene();
  scene.background = new Color(ROOM_BG);
  const fog = new FogExp2(ROOM_BG, 0.017);
  scene.fog = fog;

  const camera = new PerspectiveCamera(46, 1, 0.1, 240);

  /* ------------------------------------------------------------------ lights */
  const hemi = new HemisphereLight(0x8a4a58, 0x120206, 0.72);
  scene.add(hemi);

  const key = new SpotLight(0xffd9a8, 240, 90, 0.9, 0.92, 1.5);
  key.position.set(0, 9, 24);
  key.target.position.set(0, 0, -2);
  scene.add(key, key.target);

  // Every extra real light re-compiles and re-runs the material shader, so the
  // tiers drop lights rather than just dimming them.
  const stageXs = high ? [-5.2, 0, 5.2] : quality === 'medium' ? [-4.6, 4.6] : [0];
  const warmZs = high ? [-14, 0, 14] : quality === 'medium' ? [-12, 10] : [0];

  const stageSpots = stageXs.map((x) => {
    const spot = new SpotLight(0xffd9a8, 520, 60, 0.55, 0.95, 1.4);
    spot.position.set(x, 8.1, -17.6);
    spot.target.position.set(x * 0.45, 0, -19.6);
    scene.add(spot, spot.target);
    return spot;
  });

  const warmLights = warmZs.map((z) => {
    const light = new SpotLight(0xffdcb0, 130, 34, 1.05, 1, 1.6);
    light.position.set(0, 7.05, z);
    light.target.position.set(0, 0, z);
    scene.add(light, light.target);
    return light;
  });

  /* --------------------------------------------------------------- materials */
  // Standard (PBR) shading is the single most expensive thing in the frame on a
  // software or low-end GPU. Lower tiers use Lambert for the large surfaces and
  // keep Standard only where a metal highlight actually reads.
  const surface = (
    standard: ConstructorParameters<typeof MeshStandardMaterial>[0],
    lambert: ConstructorParameters<typeof MeshLambertMaterial>[0],
  ): Material => (high ? new MeshStandardMaterial(standard) : new MeshLambertMaterial(lambert));

  const floorMaterial = surface(
    { color: 0x2c0b14, roughness: 0.34, metalness: 0.36, emissive: 0x1a0509, emissiveIntensity: 0.55 },
    { color: 0x341018, emissive: 0x1a0509 },
  );
  const wallMaterial = surface(
    { color: 0x2c0a15, roughness: 0.95, metalness: 0.03, emissive: 0x100307, emissiveIntensity: 0.42 },
    { color: 0x36101c, emissive: 0x120309 },
  );
  const drapeMaterial = surface(
    { color: 0x3a0f1d, roughness: 0.96, metalness: 0.02, side: DoubleSide },
    { color: 0x45121f, side: DoubleSide },
  );
  const linenMaterial = surface(
    { color: 0xdccfb6, roughness: 0.92, metalness: 0 },
    { color: 0xdccfb6, emissive: 0x2a2113 },
  );
  const floralMaterial = surface(
    { color: 0xd8a58e, roughness: 0.9, metalness: 0 },
    { color: 0xd8a58e, emissive: 0x241310 },
  );
  const goldMaterial = high
    ? new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.32 })
    : new MeshLambertMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.16 });
  const darkMetal = high
    ? new MeshStandardMaterial({ color: 0x2a181c, roughness: 0.55, metalness: 0.6 })
    : new MeshLambertMaterial({ color: 0x2a181c });
  const lampMaterial = new MeshLambertMaterial({
    color: 0xffe9c8,
    emissive: 0xffa860,
    emissiveIntensity: 2.4,
  });

  const glow = glowTexture('255,232,196');
  const shaft = shaftTexture();
  textures.push(glow, shaft);

  /* -------------------------------------------------------------------- room */
  const floor = new Mesh(new PlaneGeometry(HALL.width, 66), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 3);
  scene.add(floor);

  // A dark ceiling keeps the "outdoors" void from showing when the camera rises.
  const ceiling = new Mesh(
    new PlaneGeometry(HALL.width, 66),
    new MeshBasicMaterial({ color: 0x120309 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, HALL.height + 0.2, 3);
  scene.add(ceiling);

  [-1, 1].forEach((side) => {
    const wall = new Mesh(new BoxGeometry(0.4, HALL.height, 66), wallMaterial);
    wall.position.set(side * HALL.half, HALL.height / 2, 3);
    scene.add(wall);
  });

  const backWall = new Mesh(new PlaneGeometry(HALL.width, HALL.height), wallMaterial);
  backWall.position.set(0, HALL.height / 2, -26);
  scene.add(backWall);

  // Cloth panels down both walls.
  const panelGeometry = drapeGeometry(13.2, 8.6, 7);
  [-1, 1].forEach((side) => {
    [-19, -3, 11].forEach((z) => {
      const panel = new Mesh(panelGeometry, drapeMaterial);
      panel.position.set(side * (HALL.half - 0.45), 4.5, z);
      panel.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(panel);
    });
  });

  // Entrance: the room's own front doors, shown once at the top of the page.
  const doorGeometry = drapeGeometry(4.6, 8.4, 6);
  const doorLeft = new Mesh(doorGeometry, drapeMaterial);
  const doorRight = new Mesh(doorGeometry, drapeMaterial);
  doorLeft.position.set(-2.34, 4.3, 27.4);
  doorRight.position.set(2.34, 4.3, 27.4);
  scene.add(doorLeft, doorRight);

  [-1, 1].forEach((side) => {
    const post = new Mesh(new BoxGeometry(0.24, 8.7, 0.24), goldMaterial);
    post.position.set(side * 4.85, 4.35, 27.4);
    scene.add(post);
  });
  const lintel = new Mesh(new BoxGeometry(9.9, 0.22, 0.3), goldMaterial);
  lintel.position.set(0, 8.6, 27.4);
  scene.add(lintel);

  // Valance, stage riser, nosing, steps.
  const valance = new Mesh(drapeGeometry(18.5, 2.4, 9), drapeMaterial);
  valance.position.set(0, 8.1, -25.4);
  scene.add(valance);

  const riser = new Mesh(new BoxGeometry(HALL.stageW, STAGE_TOP, HALL.stageD), wallMaterial);
  riser.position.set(0, STAGE_TOP / 2, HALL.stageZ);
  scene.add(riser);

  const nosing = new Mesh(new BoxGeometry(HALL.stageW + 0.1, 0.06, 0.12), goldMaterial);
  nosing.position.set(0, STAGE_TOP, HALL.stageZ + HALL.stageD / 2);
  scene.add(nosing);

  [1.6, 3.2].forEach((offset, index) => {
    const step = new Mesh(new BoxGeometry(6.4, 0.16, 0.9), wallMaterial);
    step.position.set(0, 0.08 + index * 0.16, HALL.stageZ + HALL.stageD / 2 + 0.6 + offset * 0.5);
    scene.add(step);
  });

  // Chandelier glows: the brightest thing in the room, and the camera's last stop.
  const chandelierMaterial = new SpriteMaterial({
    map: glow,
    color: 0xffe0b4,
    transparent: true,
    opacity: 0.5,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  [-14, 0, 14].forEach((z) => {
    const sprite = new Sprite(chandelierMaterial);
    sprite.position.set(0, 7.2, z);
    sprite.scale.setScalar(4.2);
    scene.add(sprite);
  });

  /* ----------------------------------------------------------------- seating */
  const chairPool = new InstancedPool(chairParts(linenMaterial, darkMetal), 260);
  chairPool.addTo(scene);

  const tablePool = new InstancedPool(tableParts('round', linenMaterial, floralMaterial), 40);
  tablePool.addTo(scene);

  const seating = seatingFor('round', 150);
  chairPool.settle(seating.chairs);
  tablePool.settle(seating.tables);

  /* ------------------------------------------------------------------- decor */
  function decorGroup(): Decor {
    const root = new Group();
    root.position.z = HALL.stageZ;
    scene.add(root);
    return { root, materials: [] };
  }

  function add(
    decor: Decor,
    geometry: BufferGeometry,
    material: Material,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    decor.root.add(mesh);
    if (!decor.materials.includes(material)) decor.materials.push(material);
    return mesh;
  }

  const decor: Record<EventTypeId, Decor> = {} as Record<EventTypeId, Decor>;

  {
    const group = decorGroup();
    const parchment = new MeshStandardMaterial({
      color: 0xd3c3a6,
      roughness: 0.94,
      metalness: 0.02,
      emissive: 0x2a1c12,
      emissiveIntensity: 0.34,
    });
    add(group, new PlaneGeometry(17.6, 7.4), parchment, 0, 4.2, -3.6);
    add(group, new BoxGeometry(17.8, 0.12, 0.14), goldMaterial, 0, 7.9, -3.5);
    [-8.85, 8.85].forEach((x) => {
      add(group, new BoxGeometry(0.14, 7.4, 0.14), goldMaterial, x, 4.2, -3.5);
    });
    add(group, archGeometry(7.6, 5.6, 3.8, 2.4), linenMaterial, 0, STAGE_TOP, -0.6);

    [-2.9, 2.9].forEach((x) => {
      add(group, new CylinderGeometry(0.28, 0.4, 0.9, 14), goldMaterial, x, STAGE_TOP + 0.45, 3.5);
      add(group, new IcosahedronGeometry(0.42, 0), floralMaterial, x, STAGE_TOP + 1.15, 3.5);
    });
    decor.wedding = group;
  }

  {
    const group = decorGroup();
    const panel = new MeshStandardMaterial({
      color: 0x3a0f1d,
      roughness: 0.9,
      metalness: 0.05,
      emissive: 0x6b2a22,
      emissiveIntensity: 0.3,
    });
    add(group, new PlaneGeometry(15.6, 6.6), panel, 0, 4.1, -3.5);
    [-8.1, 8.1].forEach((x) => {
      add(group, new BoxGeometry(0.5, 7.6, 0.5), goldMaterial, x, 3.8, -2.9);
    });
    add(group, new BoxGeometry(17, 0.55, 0.55), goldMaterial, 0, 7.5, -2.9);

    const accent = new MeshStandardMaterial({
      color: GOLD,
      emissive: GOLD,
      emissiveIntensity: 1.1,
      roughness: 0.5,
      metalness: 0.6,
    });
    [0, 0.9, 1.8].forEach((offset, index) => {
      add(group, new BoxGeometry(index === 1 ? 7.2 : 4.4, 0.1, 0.06), accent, 0, 4.9 - offset, -3.4);
    });
    add(group, new BoxGeometry(0.7, 1.15, 0.55), goldMaterial, 4.2, STAGE_TOP + 0.58, 1.4);
    [-5.4, 5.4].forEach((x) => {
      add(group, new CylinderGeometry(0.62, 0.72, 1.15, 16), goldMaterial, x, STAGE_TOP + 0.58, 1.9);
      add(group, new IcosahedronGeometry(0.55, 0), floralMaterial, x, STAGE_TOP + 1.5, 1.9);
    });
    decor.corporate = group;
  }

  {
    const group = decorGroup();
    const led = new MeshStandardMaterial({
      color: 0x1c0a12,
      emissive: GOLD,
      emissiveIntensity: 0.95,
      roughness: 0.5,
      metalness: 0.1,
    });
    const columns = 9;
    const rows = 5;
    const panels = new InstancedMesh(new BoxGeometry(1.55, 1.05, 0.16), led, columns * rows);
    const dummy = new Object3D();
    let index = 0;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        dummy.position.set((column - (columns - 1) / 2) * 1.66, 2.2 + row * 1.16, -3.4);
        dummy.updateMatrix();
        panels.setMatrixAt(index, dummy.matrix);
        index += 1;
      }
    }
    panels.instanceMatrix.needsUpdate = true;
    group.root.add(panels);
    group.materials.push(led);

    add(group, new BoxGeometry(16, 0.24, 0.24), darkMetal, 0, 7.4, -3.3);
    add(group, new BoxGeometry(16, 0.3, 0.3), darkMetal, 0, 7.9, 0.4);
    [-6, -3, 0, 3, 6].forEach((x) => {
      add(group, new ConeGeometry(0.2, 0.4, 8), darkMetal, x, 7.55, 0.4);
      add(group, new CylinderGeometry(0.16, 0.16, 0.06, 10), lampMaterial, x, 7.33, 0.4);
    });
    [-7.4, 7.4].forEach((x) => {
      add(group, new BoxGeometry(1.5, 0.9, 1.1), darkMetal, x, 1.2, 0.6);
      add(group, new BoxGeometry(1.5, 0.9, 1.1), darkMetal, x, 2.2, 0.6);
    });
    decor.concert = group;
  }

  /* ------------------------------------------------------------- light shafts */
  const shaftMaterial = new MeshBasicMaterial({
    map: shaft,
    color: 0xffe0b4,
    transparent: true,
    opacity: 0.12,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  shaftMaterial.userData.baseOpacity = 0.2;

  stageXs.forEach((x) => {
    const cone = new Mesh(new ConeGeometry(1.3, 7.4, high ? 18 : 10, 1, true), shaftMaterial);
    cone.position.set(x, 4.4, -17.8);
    scene.add(cone);
  });

  /* -------------------------------------------------------------- gold dust */
  const dustCount = high ? 1400 : quality === 'medium' ? 700 : 260;
  const dustGeometry = new BufferGeometry();
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 26;
    positions[i * 3 + 1] = 0.4 + Math.random() * 8;
    positions[i * 3 + 2] = -24 + Math.random() * 56;
  }
  dustGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const dust = new Points(
    dustGeometry,
    new PointsMaterial({
      map: glow,
      color: 0xffe3b8,
      size: high ? 0.14 : low ? 0.26 : 0.2,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  scene.add(dust);

  /* ------------------------------------------------------------- decor state */
  function setDecor(id: EventTypeId, animate: boolean) {
    (Object.keys(decor) as EventTypeId[]).forEach((keyName) => {
      const group = decor[keyName];
      const on = keyName === id;

      if (!animate) {
        group.root.visible = on;
        group.materials.forEach((material) => {
          material.transparent = false;
          material.opacity = 1;
        });
        return;
      }

      gsap.killTweensOf(group.materials);
      if (on) group.root.visible = true;
      group.materials.forEach((material) => {
        material.transparent = true;
        const tween = gsap.to(material, {
          opacity: on ? 1 : 0,
          duration: 0.7,
          ease: EASE.out,
          onComplete: () => {
            if (on) material.transparent = false;
            else group.root.visible = false;
          },
        });
        tweens.push(tween);
      });
    });
  }

  let decorState: EventTypeId = 'wedding';
  setDecor(decorState, false);

  /* ------------------------------------------------------------------ camera */
  let targetProgress = 0;
  let progress = 0;
  let active = true;
  let lost = false;

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function applyProgress(value: number) {
    positionCurve.getPoint(value, camera.position);
    targetCurve.getPoint(value, lookAt);
    camera.lookAt(lookAt);

    // Exposure: bright and open at the door, deep and theatrical at the stage.
    renderer.toneMappingExposure = 1.02 + smoothstep(0.28, 0.72, value) * 0.14;
    fog.density = 0.016 + smoothstep(0.4, 1, value) * 0.012;

    const stageHeat = smoothstep(0.28, 0.58, value);
    stageSpots.forEach((spot) => {
      spot.intensity = 420 + stageHeat * 380;
    });
    const contact = smoothstep(0.68, 0.95, value);
    hemi.intensity = 0.72 - contact * 0.34;
    key.intensity = 240 - contact * 175;
    chandelierMaterial.opacity = 0.3 + contact * 0.2;
    shaftMaterial.opacity = 0.06 + stageHeat * 0.1 + contact * 0.06;

    // The front doors are only visible at the very top of the page.
    const open = smoothstep(0, 0.1, value);
    doorLeft.position.x = -2.34 - open * 4.2;
    doorRight.position.x = 2.34 + open * 4.2;

    const next: EventTypeId = value < 0.26 ? 'wedding' : value < 0.42 ? 'corporate' : 'concert';
    if (next !== decorState) {
      decorState = next;
      setDecor(next, true);
    }
  }

  resize();
  applyProgress(0);
  renderer.render(scene, camera);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const clock = { last: performance.now() };
  const driftTime = { value: 0 };
  const basePixelRatio = renderer.getPixelRatio();
  let probeFrames = 0;
  let probeStart = 0;
  let probed = false;

  /**
   * One short sample after the scene has settled. If the device cannot hold
   * ~40 fps even at its tier's settings, drop resolution and the dust field:
   * the composition survives, the frame cost falls by roughly half.
   */
  function probeBudget(time: number) {
    if (probed) return;
    if (probeStart === 0) probeStart = time;
    probeFrames += 1;
    const elapsed = time - probeStart;
    if (elapsed < 2500) return;
    probed = true;
    if ((probeFrames * 1000) / elapsed >= 40) return;
    renderer.setPixelRatio(Math.min(basePixelRatio, low ? 0.75 : 1));
    dust.visible = false;
    resize();
  }

  function frame(time: number) {
    const dt = Math.min(0.05, (time - clock.last) / 1000);
    clock.last = time;

    if (!active || document.hidden) return;

    probeBudget(time);

    // Frame-rate independent damping: the camera keeps easing after scrolling stops.
    const delta = targetProgress - progress;
    progress += delta * (1 - Math.pow(0.0016, dt));
    if (Math.abs(delta) < 0.0002) progress = targetProgress;

    applyProgress(progress);

    // Dust drifts; the offset is a sine of a single accumulated clock, so the
    // field never pops and nothing is allocated per frame.
    driftTime.value += dt;
    drift.set(
      Math.sin(driftTime.value * 0.09) * 0.9,
      Math.sin(driftTime.value * 0.14) * 0.28,
      Math.cos(driftTime.value * 0.07) * 0.9,
    );
    dust.position.copy(drift);
    dust.rotation.y = driftTime.value * 0.006;

    renderer.render(scene, camera);
  }

  // The loop is parked whenever the scene is hidden or the hand-off section is
  // in view, so an idle canvas costs nothing at all rather than one wasted frame
  // every 16 ms.
  let loopRunning = false;
  function start() {
    if (loopRunning || lost) return;
    loopRunning = true;
    clock.last = performance.now();
    renderer.setAnimationLoop(frame);
  }
  function stop() {
    if (!loopRunning) return;
    loopRunning = false;
    renderer.setAnimationLoop(null);
  }

  const onVisibility = () => {
    if (document.hidden) stop();
    else if (active) start();
  };
  document.addEventListener('visibilitychange', onVisibility);

  // A lost context is recoverable: preventDefault asks the browser to restore
  // it, and the CSS background covers the canvas while it rebuilds.
  const onContextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    stop();
    canvas.classList.add('is-context-lost');
  };
  const onContextRestored = () => {
    lost = false;
    canvas.classList.remove('is-context-lost');
    resize();
    applyProgress(progress);
    if (active) start();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  start();

  return {
    setProgress(next: number) {
      targetProgress = Math.min(1, Math.max(0, next));
    },
    setActive(next: boolean) {
      active = next;
      if (next) start();
      else stop();
    },
    dispose() {
      stop();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      tweens.forEach((tween) => tween.kill());
      chairPool.dispose(true);
      tablePool.dispose(true);

      scene.traverse((object) => {
        const mesh = object as Mesh;
        mesh.geometry?.dispose?.();
        const material = (mesh as Mesh & { material?: Material | Material[] }).material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose?.();
      });

      textures.forEach((texture) => texture.dispose());
      renderer.renderLists.dispose();
      renderer.dispose();
    },
  };
}
