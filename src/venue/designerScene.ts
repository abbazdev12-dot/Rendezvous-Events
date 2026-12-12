import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SpotLight,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three';
import gsap from 'gsap';
import { EASE } from '../lib/motion';
import { gradientEnvironment, glowTexture, shaftTexture } from '../lib/procedural';
import type { Quality } from '../lib/quality';
import {
  HALL,
  InstancedPool,
  LIGHTING,
  MOODS,
  ROOM_BG,
  STAGE_TOP,
  archGeometry,
  chairParts,
  drapeGeometry,
  seatingFor,
  tableParts,
  type Xf,
} from './hall';
import type { DesignerState, EventTypeId, LayoutId, LightingId, MoodId } from '../content/designer';

/**
 * "The Hall" — a parametric room the visitor can re-dress.
 *
 * Everything is generated from primitives at run time: no glTF, no photos, no
 * external textures. Seating is instanced and animated through one small pool
 * class, so 500 chairs still cost three draw calls and a guest-count change is
 * a matrix update rather than a rebuild.
 */

export type DesignerHandle = {
  update: (state: DesignerState) => void;
  walkIn: () => void;
  snapshot: () => string | null;
  dispose: () => void;
};

type View = {
  radius: number;
  theta: number;
  phi: number;
  tx: number;
  ty: number;
  tz: number;
};

const CHAIR_CAPACITY = 512;

const HOME: View = { radius: 30, theta: 0.26, phi: 0.24, tx: 0, ty: 1.5, tz: -7 };
const WALK_START: View = { radius: 34, theta: 0.05, phi: 0.12, tx: 0, ty: 1.6, tz: -7 };
const WALK_END: View = { radius: 15, theta: 0.04, phi: 0.2, tx: 0, ty: 2.2, tz: -15 };

const YAW_LIMIT = 0.5;
const PITCH_MIN = 0.06;
const PITCH_MAX = 0.6;
const RADIUS_MIN = 18;
const RADIUS_MAX = 44;

/* -------------------------------------------------------------------- scene */

export function createDesignerScene(
  canvas: HTMLCanvasElement,
  options: { tier: Quality; state: DesignerState; reduced?: boolean },
): DesignerHandle {
  const high = options.tier === 'high';
  const textures: { dispose: () => void }[] = [];
  const tweenTargets: object[] = [];
  const creamMaterials: MeshStandardMaterial[] = [];
  const accentMaterials: MeshStandardMaterial[] = [];

  let mood: MoodId = options.state.mood;
  let current: DesignerState = { ...options.state };
  let fog: FogExp2;
  let ledMaterial: MeshStandardMaterial | null = null;

  const renderer = new WebGLRenderer({
    canvas,
    antialias: high,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const pixelRatioCap = options.tier === 'high' ? 1.75 : options.tier === 'medium' ? 1.25 : 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = LIGHTING[options.state.lighting].exposure;
  // Shadow maps cost a second render pass per casting light, so the reduced tier
  // renders unlit shadows and relies on the mood lighting instead.
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const environment = gradientEnvironment(renderer);
  textures.push(environment);

  const scene = new Scene();
  scene.background = new Color(ROOM_BG);
  scene.environment = environment.texture;

  fog = new FogExp2(MOODS[mood].fog, LIGHTING[options.state.lighting].fog);
  scene.fog = fog;

  const camera = new PerspectiveCamera(44, 16 / 9, 0.1, 220);

  /* ------------------------------------------------------------------ lights */
  const start = LIGHTING[options.state.lighting];
  const hemi = new HemisphereLight(0x8a4a58, 0x120206, start.hemi);
  scene.add(hemi);

  const key = new DirectionalLight(MOODS[mood].key, start.key);
  key.position.set(14, 28, 10);
  key.target.position.set(0, 0, -6);
  key.castShadow = high;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -30;
  key.shadow.camera.right = 30;
  key.shadow.camera.top = 36;
  key.shadow.camera.bottom = -36;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 90;
  key.shadow.bias = -0.0007;
  key.shadow.radius = 4;
  scene.add(key, key.target);

  const spots: SpotLight[] = [-5.4, 0, 5.4].map((x, index) => {
    const spot = new SpotLight(MOODS[mood].key, start.spot * 600, 70, 0.62, 0.9, 1.6);
    spot.position.set(x, 8.3, -17.6);
    spot.target.position.set(x * 0.5, 0, -19.4);
    spot.castShadow = high && index === 1;
    if (index === 1) {
      spot.shadow.mapSize.set(high ? 1024 : 512, high ? 1024 : 512);
      spot.shadow.bias = -0.0015;
      spot.shadow.radius = 5;
    }
    scene.add(spot, spot.target);
    return spot;
  });

  const warmLights = [-8, 2, 12].map((z) => {
    const light = new PointLight(MOODS[mood].key, start.warm, 30, 2);
    light.position.set(0, 7.4, z);
    scene.add(light);
    return light;
  });

  const stageWash = new PointLight(MOODS[mood].key, start.spot * 240 + 60, 34, 2);
  stageWash.position.set(0, 6.4, -18.5);
  scene.add(stageWash);

  /* --------------------------------------------------------------- materials */
  const floorMaterial = new MeshStandardMaterial({
    color: 0x2c0b14,
    roughness: 0.34,
    metalness: 0.34,
    envMapIntensity: 0.3,
    emissive: 0x1a0509,
    emissiveIntensity: 0.55,
  });
  const wallMaterial = new MeshStandardMaterial({
    color: 0x38101d,
    roughness: 0.94,
    metalness: 0.03,
    envMapIntensity: 0.1,
    emissive: 0x100307,
    emissiveIntensity: 0.5,
  });
  const drapeMaterial = new MeshPhysicalMaterial({
    color: MOODS[mood].drape,
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.16,
    sheen: 0.45,
    sheenRoughness: 0.92,
    sheenColor: new Color(MOODS[mood].cream),
    side: DoubleSide,
  });
  const linenMaterial = new MeshPhysicalMaterial({
    color: MOODS[mood].cream,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.35,
    sheen: 0.68,
    sheenRoughness: 0.88,
    sheenColor: new Color(0xffead1),
  });
  const floralMaterial = new MeshStandardMaterial({
    color: MOODS[mood].floral,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.2,
  });
  const goldMaterial = new MeshStandardMaterial({
    color: MOODS[mood].accent,
    metalness: 0.96,
    roughness: 0.22,
    envMapIntensity: 1.35,
  });
  const darkMetal = new MeshStandardMaterial({
    color: 0x2a181c,
    roughness: 0.55,
    metalness: 0.6,
    envMapIntensity: 0.4,
  });
  const lampMaterial = new MeshStandardMaterial({
    color: 0xffe9c8,
    emissive: 0xffa860,
    emissiveIntensity: 2.4,
    roughness: 0.6,
  });
  const beamMaterial = new MeshStandardMaterial({
    color: MOODS[mood].key,
    emissive: MOODS[mood].key,
    emissiveIntensity: 1.2,
    transparent: true,
    opacity: LIGHTING[options.state.lighting].beam,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });

  function cream() {
    const material = new MeshStandardMaterial({
      color: MOODS[mood].cream,
      roughness: 0.86,
      metalness: 0.03,
      envMapIntensity: 0.2,
    });
    creamMaterials.push(material);
    return material;
  }

  function accent(emissive = 0.5) {
    const material = new MeshStandardMaterial({
      color: MOODS[mood].accent,
      emissive: MOODS[mood].accent,
      emissiveIntensity: emissive,
      roughness: 0.5,
      metalness: 0.6,
    });
    accentMaterials.push(material);
    return material;
  }

  const glow = glowTexture('255,232,196');
  textures.push(glow);

  /* ------------------------------------------------------------------- shell */
  const floor = new Mesh(new PlaneGeometry(HALL.width, HALL.depth), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 2);
  floor.receiveShadow = true;
  scene.add(floor);

  const shell = new Group();
  scene.add(shell);

  [-1, 1].forEach((side) => {
    const wall = new Mesh(new BoxGeometry(0.4, HALL.height, HALL.depth), wallMaterial);
    wall.position.set(side * HALL.half, HALL.height / 2, 2);
    wall.receiveShadow = true;
    shell.add(wall);
  });

  const backWall = new Mesh(new PlaneGeometry(HALL.width, HALL.height), wallMaterial);
  backWall.position.set(0, HALL.height / 2, -26);
  backWall.receiveShadow = true;
  shell.add(backWall);

  // Cloth panels down both walls, folded in the geometry.
  [-1, 1].forEach((side) => {
    [-19, -5, 9, 23].forEach((z) => {
      const panel = new Mesh(drapeGeometry(13.2, 8.6, 7), drapeMaterial);
      panel.position.set(side * (HALL.half - 0.45), 4.5, z);
      panel.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      panel.receiveShadow = true;
      shell.add(panel);
    });
  });

  // Valance across the back of the stage.
  const valance = new Mesh(drapeGeometry(18.5, 2.4, 9), drapeMaterial);
  valance.position.set(0, 8.1, -25.4);
  shell.add(valance);

  // Stage riser, steps and a champagne nosing.
  const riser = new Mesh(new BoxGeometry(HALL.stageW, STAGE_TOP, HALL.stageD), wallMaterial);
  riser.position.set(0, STAGE_TOP / 2, HALL.stageZ);
  riser.receiveShadow = true;
  riser.castShadow = true;
  scene.add(riser);

  const nosing = new Mesh(new BoxGeometry(HALL.stageW + 0.1, 0.06, 0.12), goldMaterial);
  nosing.position.set(0, STAGE_TOP, HALL.stageZ + HALL.stageD / 2);
  scene.add(nosing);

  [1.6, 3.2].forEach((offset, index) => {
    const step = new Mesh(new BoxGeometry(6.4, 0.16, 0.9), wallMaterial);
    step.position.set(0, 0.08 + index * 0.16, HALL.stageZ + HALL.stageD / 2 + 0.6 + offset * 0.5);
    step.receiveShadow = true;
    scene.add(step);
  });

  // Chandelier glows, one per third of the room.
  const chandelierMaterial = new SpriteMaterial({
    map: glow,
    color: MOODS[mood].key,
    transparent: true,
    opacity: 0.45,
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
  const chairPool = new InstancedPool(chairParts(linenMaterial, darkMetal), CHAIR_CAPACITY);
  chairPool.addTo(scene);

  let tablePool: InstancedPool | null = null;

  function buildTables(layout: LayoutId) {
    if (tablePool) {
      tablePool.dispose(true);
      tablePool = null;
    }
    if (layout === 'theatre') return;
    tablePool = new InstancedPool(tableParts(layout, linenMaterial, floralMaterial), 72);
    tablePool.addTo(scene);
  }

  /** Reads the pool through a fresh scope so TS keeps the nullable type. */
  function setTableTargets(targets: Xf[], stagger: number) {
    const pool: InstancedPool | null = tablePool;
    pool?.setTargets(targets, stagger);
  }

  const seating = seatingFor(options.state.layout, options.state.guests);
  buildTables(options.state.layout);
  chairPool.setTargets(seating.chairs, 0.002);
  setTableTargets(seating.tables, 0.004);

  /* ------------------------------------------------------------------- decor */
  type Decor = { root: Group; materials: Material[]; visible: boolean };
  const decor: Record<EventTypeId, Decor> = {} as Record<EventTypeId, Decor>;

  function decorGroup(): Decor {
    const root = new Group();
    root.position.z = HALL.stageZ;
    scene.add(root);
    return { root, materials: [], visible: true };
  }

  function addMesh(group: Decor, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.root.add(mesh);
    if (!group.materials.includes(material)) group.materials.push(material);
    return mesh;
  }

  /* Wedding: ivory backdrop, gold frame, plaster arch, floral columns, aisle. */
  {
    const group = decorGroup();
    const parchment = new MeshStandardMaterial({
      color: 0xd3c3a6,
      roughness: 0.94,
      metalness: 0.02,
      emissive: 0x2a1c12,
      emissiveIntensity: 0.3,
    });
    const backdrop = addMesh(group, new PlaneGeometry(17.6, 7.4), parchment, 0, 4.2, -3.6);
    backdrop.receiveShadow = true;

    const top = addMesh(group, new BoxGeometry(17.8, 0.12, 0.14), goldMaterial, 0, 7.9, -3.5);
    top.castShadow = true;
    [-8.85, 8.85].forEach((x) => {
      addMesh(group, new BoxGeometry(0.14, 7.4, 0.14), goldMaterial, x, 4.2, -3.5);
    });

    const arch = addMesh(group, archGeometry(7.6, 5.6, 3.8, 2.4), cream(), 0, STAGE_TOP, -0.6);
    arch.castShadow = true;

    const cluster = new IcosahedronGeometry(0.26, 0);
    const florals = new InstancedMesh(cluster, floralMaterial, 26);
    const dummy = new Object3D();
    const spots: [number, number, number][] = [
      [-3.6, 0.3, -0.5], [3.6, 0.3, -0.5], [-3.9, 1.4, -0.4], [3.9, 1.4, -0.4],
      [-3.4, 3.4, -0.5], [3.4, 3.4, -0.5], [-2.2, 4.9, -0.5], [2.2, 4.9, -0.5],
      [0, 5.5, -0.5], [-3.7, 2.6, -0.4], [3.7, 2.6, -0.4], [-2.9, 5.2, -0.5],
      [2.9, 5.2, -0.5], [-1.3, 5.6, -0.5], [1.3, 5.6, -0.5], [-4.2, 0.9, -0.3],
      [4.2, 0.9, -0.3], [-2.8, 0.4, -0.6], [2.8, 0.4, -0.6], [-4.4, 2.2, -0.4],
      [4.4, 2.2, -0.4], [-1.8, 5.9, -0.45], [1.8, 5.9, -0.45], [-0.6, 5.9, -0.45],
      [0.6, 5.9, -0.45], [4.2, 4.2, -0.45],
    ];
    spots.forEach((spot, index) => {
      dummy.position.set(spot[0], spot[1] + STAGE_TOP, spot[2]);
      dummy.scale.setScalar(0.85 + ((index * 37) % 7) * 0.06);
      dummy.updateMatrix();
      florals.setMatrixAt(index, dummy.matrix);
    });
    florals.instanceMatrix.needsUpdate = true;
    florals.castShadow = true;
    group.root.add(florals);

    // Two urns at the mouth of the aisle.
    [-2.9, 2.9].forEach((x) => {
      addMesh(group, new CylinderGeometry(0.28, 0.4, 0.9, 14), goldMaterial, x, STAGE_TOP + 0.45, 3.5);
      const urn = new Mesh(cluster, floralMaterial);
      urn.position.set(x, STAGE_TOP + 1.1, 3.5);
      urn.scale.setScalar(1.35);
      group.root.add(urn);
      if (!group.materials.includes(floralMaterial)) group.materials.push(floralMaterial);
    });

    // Aisle runner from the stage to the back of the room.
    const runner = new Mesh(
      new PlaneGeometry(2.7, 30),
      new MeshStandardMaterial({ color: 0x5a1a2c, roughness: 0.8, metalness: 0.05 }),
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.012, 15.2);
    runner.receiveShadow = true;
    group.root.add(runner);

    // A champagne edge keeps the aisle legible against a dark floor.
    [-1.45, 1.45].forEach((x) => {
      const edge = new Mesh(new PlaneGeometry(0.06, 30), goldMaterial);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(x, 0.014, 15.2);
      group.root.add(edge);
      if (!group.materials.includes(goldMaterial)) group.materials.push(goldMaterial);
    });

    decor.wedding = group;
  }

  /* Corporate: gold proscenium, brand panel, lectern, planters and uplights. */
  {
    const group = decorGroup();
    const panel = new Mesh(
      new PlaneGeometry(15.6, 6.6),
      new MeshStandardMaterial({
        color: MOODS[mood].drape,
        roughness: 0.9,
        metalness: 0.05,
        emissive: MOODS[mood].fill,
        emissiveIntensity: 0.25,
      }),
    );
    panel.position.set(0, 4.1, -3.5);
    panel.receiveShadow = true;
    group.root.add(panel);
    group.materials.push(panel.material as Material);

    [-8.1, 8.1].forEach((x) => {
      addMesh(group, new BoxGeometry(0.5, 7.6, 0.5), goldMaterial, x, 3.8, -2.9);
    });
    addMesh(group, new BoxGeometry(17, 0.55, 0.55), goldMaterial, 0, 7.5, -2.9);

    // Brand band: three champagne rules stand in for a logo lockup.
    [0, 0.9, 1.8].forEach((offset, index) => {
      addMesh(
        group,
        new BoxGeometry(index === 1 ? 7.2 : 4.4, 0.1, 0.06),
        accent(1.1),
        0,
        4.9 - offset,
        -3.4,
      );
    });

    const lectern = addMesh(group, new BoxGeometry(0.7, 1.15, 0.55), goldMaterial, 4.2, STAGE_TOP + 0.58, 1.4);
    lectern.castShadow = true;
    addMesh(group, new BoxGeometry(0.5, 0.1, 0.4), cream(), 4.2, STAGE_TOP + 1.2, 1.5);

    [-5.4, 5.4].forEach((x) => {
      addMesh(group, new CylinderGeometry(0.62, 0.72, 1.15, 16), goldMaterial, x, STAGE_TOP + 0.58, 1.9);
      const frond = new Mesh(new IcosahedronGeometry(0.55, 0), floralMaterial);
      frond.position.set(x, STAGE_TOP + 1.5, 1.9);
      group.root.add(frond);
    });

    // Uplight cones against the backdrop.
    [-6.2, -3.1, 3.1, 6.2].forEach((x) => {
      const up = new Mesh(new PlaneGeometry(1.5, 5.2), beamMaterial);
      up.position.set(x, 3.6, -3.2);
      group.root.add(up);
      if (!group.materials.includes(beamMaterial)) group.materials.push(beamMaterial);
    });

    decor.corporate = group;
  }

  /* Concert: LED wall, truss, moving heads, PA stacks, catwalk and haze. */
  {
    const group = decorGroup();
    ledMaterial = new MeshStandardMaterial({
      color: 0x1c0a12,
      emissive: MOODS[mood].accent,
      emissiveIntensity: 0.9,
      roughness: 0.5,
      metalness: 0.1,
    });

    const columns = 9;
    const rows = 5;
    const panels = new InstancedMesh(new BoxGeometry(1.55, 1.05, 0.16), ledMaterial, columns * rows);
    panels.receiveShadow = false;
    const dummy = new Object3D();
    let panelIndex = 0;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        dummy.position.set((column - (columns - 1) / 2) * 1.66, 2.2 + row * 1.16, -3.4);
        dummy.updateMatrix();
        panels.setMatrixAt(panelIndex, dummy.matrix);
        panelIndex += 1;
      }
    }
    panels.instanceMatrix.needsUpdate = true;
    group.root.add(panels);
    group.materials.push(ledMaterial);

    // Frame around the wall.
    addMesh(group, new BoxGeometry(16, 0.24, 0.24), darkMetal, 0, 7.4, -3.3);
    addMesh(group, new BoxGeometry(16, 0.24, 0.24), darkMetal, 0, 0.9, -3.3);

    // Truss and fixtures above the stage.
    addMesh(group, new BoxGeometry(16, 0.3, 0.3), darkMetal, 0, 7.9, 0.4);
    addMesh(group, new BoxGeometry(16, 0.3, 0.3), darkMetal, 0, 7.9, -2.4);
    [-6, -3, 0, 3, 6].forEach((x) => {
      addMesh(group, new ConeGeometry(0.2, 0.4, 8), darkMetal, x, 7.55, 0.4);
      addMesh(group, new CylinderGeometry(0.16, 0.16, 0.06, 10), lampMaterial, x, 7.33, 0.4);
    });

    // PA stacks left and right of the stage.
    [-7.4, 7.4].forEach((x) => {
      [0, 1.0].forEach((offset) => {
        addMesh(group, new BoxGeometry(1.5, 0.9, 1.1), darkMetal, x, 1.2 + offset, 0.6);
      });
    });

    // Catwalk into the room.
    addMesh(group, new BoxGeometry(3.2, 0.24, 9), wallMaterial, 0, STAGE_TOP + 0.1, 4.6);

    // Haze caught in the beams: a soft gradient instead of a solid cone.
    const shaft = shaftTexture();
    textures.push(shaft);
    const hazeMaterial = new MeshBasicMaterial({
      map: shaft,
      color: MOODS[mood].key,
      transparent: true,
      opacity: 0.34,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    hazeMaterial.userData.baseOpacity = 0.34;

    [-4.6, -1.5, 1.5, 4.6].forEach((x) => {
      const cone = new Mesh(new ConeGeometry(1.15, 6.8, 20, 1, true), hazeMaterial);
      cone.position.set(x, 4, -1);
      group.root.add(cone);
    });
    group.materials.push(hazeMaterial);

    decor.concert = group;
  }

  /* --------------------------------------------------------- decor switching */
  const decorMaterials = Object.values(decor).flatMap((group) => group.materials);

  function setDecorVisibility(id: EventTypeId, animate: boolean) {
    (Object.keys(decor) as EventTypeId[]).forEach((key) => {
      const group = decor[key];
      const on = key === id;

      if (!animate) {
        group.root.visible = on;
        group.root.scale.y = 1;
        group.materials.forEach((material) => {
          const base =
            typeof material.userData.baseOpacity === 'number'
              ? material.userData.baseOpacity
              : 1;
          material.transparent = base < 1;
          material.opacity = base;
        });
        return;
      }

      gsap.killTweensOf(group.materials);
      if (on) group.root.visible = true;

      group.materials.forEach((material) => {
        material.transparent = true;
        const base =
          typeof material.userData.baseOpacity === 'number' ? material.userData.baseOpacity : 1;
        const tween = gsap.to(material, {
          opacity: on ? base : 0,
          duration: 0.6,
          ease: EASE.out,
          onComplete: () => {
            if (on) {
              const base =
                typeof material.userData.baseOpacity === 'number'
                  ? material.userData.baseOpacity
                  : 1;
              material.transparent = base < 1;
              material.depthWrite = base >= 1;
            } else {
              group.root.visible = false;
            }
          },
        });
        tweenTargets.push(tween);
      });

      gsap.to(group.root.scale, { y: on ? 1 : 0.94, duration: 0.6, ease: EASE.out });
    });
  }

  setDecorVisibility(options.state.event, false);

  /* ------------------------------------------------------------------- mood */
  function colorTween(target: Color, hex: number) {
    const to = new Color(hex);
    const tween = gsap.to(target, { r: to.r, g: to.g, b: to.b, duration: 0.6, ease: EASE.out });
    tweenTargets.push(tween);
  }

  function applyMood(id: MoodId) {
    mood = id;
    const next = MOODS[id];

    colorTween(drapeMaterial.color, next.drape);
    colorTween(floralMaterial.color, next.floral);
    colorTween(linenMaterial.color, next.cream);
    colorTween(goldMaterial.color, next.accent);
    colorTween(key.color, next.key);
    colorTween(hemi.color, next.fill);
    colorTween(spots[0].color, next.key);
    spots.forEach((spot, index) => index > 0 && colorTween(spot.color, next.key));
    warmLights.forEach((light) => colorTween(light.color, next.key));
    colorTween(stageWash.color, next.key);
    colorTween(beamMaterial.color, next.key);
    colorTween(beamMaterial.emissive, next.key);
    colorTween(chandelierMaterial.color, next.key);
    colorTween(fog.color, next.fog);

    creamMaterials.forEach((material) => colorTween(material.color, next.cream));
    accentMaterials.forEach((material) => {
      colorTween(material.color, next.accent);
      colorTween(material.emissive, next.accent);
    });
    if (ledMaterial) colorTween(ledMaterial.emissive, next.accent);
  }

  /* --------------------------------------------------------------- lighting */
  function applyLighting(id: LightingId) {
    const preset = LIGHTING[id];

    const tween = gsap.to(
      {
        key: key.intensity,
        hemi: hemi.intensity,
        spot: spots[0].intensity,
        warm: warmLights[0].intensity,
        stage: stageWash.intensity,
        beam: beamMaterial.opacity,
        fog: fog.density,
        exposure: renderer.toneMappingExposure,
      },
      {
        key: preset.key,
        hemi: preset.hemi,
        spot: preset.spot * 600,
        warm: preset.warm,
        stage: preset.spot * 240 + 60,
        beam: preset.beam,
        fog: preset.fog,
        exposure: preset.exposure,
        duration: 0.6,
        ease: EASE.inOut,
        onUpdate() {
          const self = this.targets()[0] as {
            key: number; hemi: number; spot: number; warm: number; stage: number; beam: number; fog: number; exposure: number;
          };
          key.intensity = self.key;
          hemi.intensity = self.hemi;
          spots.forEach((spot) => {
            spot.intensity = self.spot;
          });
          warmLights.forEach((light) => {
            light.intensity = self.warm;
          });
          stageWash.intensity = self.stage;
          beamMaterial.opacity = self.beam;
          fog.density = self.fog;
          renderer.toneMappingExposure = self.exposure;
        },
      },
    );
    tweenTargets.push(tween);
  }

  let sweep = LIGHTING[options.state.lighting].sweep;

  /* ------------------------------------------------------------------ camera */
  const view: View = { ...HOME };
  let baseTheta = view.theta;
  let portraitFit = 1;
  let tweening = false;
  let dragging = false;
  let autoRotate = !options.reduced;
  const lookTarget = new Vector3();

  function applyCamera() {
    lookTarget.set(view.tx, view.ty, view.tz);
    const radius = MathUtils.clamp(view.radius * portraitFit, RADIUS_MIN, RADIUS_MAX + 4);
    const horizontal = radius * Math.cos(view.phi);

    camera.position.set(
      view.tx + horizontal * Math.sin(view.theta),
      view.ty + radius * Math.sin(view.phi),
      view.tz + horizontal * Math.cos(view.theta),
    );
    camera.lookAt(lookTarget);
  }

  function resize() {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    portraitFit = camera.aspect < 0.8 ? 1.32 : camera.aspect < 1.25 ? 1.12 : 1;
    camera.updateProjectionMatrix();
    applyCamera();
  }

  resize();
  applyCamera();
  renderer.render(scene, camera);

  /* ---------------------------------------------------------------- controls */
  const cleanups: (() => void)[] = [];
  let lastX = 0;
  let lastY = 0;

  const stopAuto = () => {
    autoRotate = false;
  };

  const onDown = (event: PointerEvent) => {
    dragging = true;
    stopAuto();
    lastX = event.clientX;
    lastY = event.clientY;
    gsap.killTweensOf(view);
    tweening = false;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-grabbing');
  };

  const onMove = (event: PointerEvent) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;

    view.theta = MathUtils.clamp(view.theta - dx * 0.0035, -YAW_LIMIT, YAW_LIMIT);
    view.phi = MathUtils.clamp(view.phi + dy * 0.0024, PITCH_MIN, PITCH_MAX);
    baseTheta = view.theta;
    applyCamera();
  };

  const onUp = () => {
    dragging = false;
    canvas.classList.remove('is-grabbing');
    baseTheta = view.theta;
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  cleanups.push(() => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
  });

  let visible = true;
  let lost = false;
  let loopRunning = false;
  const clock = { last: performance.now() };
  const basePixelRatio = renderer.getPixelRatio();
  let currentQuality = options.tier;
  let probeFrames = 0;
  let probeStart = 0;

  /** Steps high → medium → low when a sustained sample falls below 40 fps. */
  function probeBudget(time: number) {
    if (probeStart === 0) probeStart = time;
    probeFrames += 1;
    const elapsed = time - probeStart;
    if (elapsed < 2500) return;

    const fps = (probeFrames * 1000) / elapsed;
    probeStart = time;
    probeFrames = 0;
    if (fps >= 40 || currentQuality === 'low') return;

    currentQuality = currentQuality === 'high' ? 'medium' : 'low';
    renderer.setPixelRatio(
      Math.min(basePixelRatio, currentQuality === 'medium' ? 1.25 : 1),
    );
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.needsUpdate = true;
    scene.traverse((object) => {
      const material = (object as Mesh).material;
      if (Array.isArray(material)) material.forEach((entry) => (entry.needsUpdate = true));
      else if (material) material.needsUpdate = true;
    });
    resize();
    if (import.meta.env.DEV) {
      console.info(`[Rendezvous] Designer quality downgraded to ${currentQuality} (${Math.round(fps)} fps).`);
    }
  }

  function frame(time: number) {
    const dt = Math.min(0.05, (time - clock.last) / 1000);
    clock.last = time;

    if (!visible) return;

    probeBudget(time);
    chairPool.tick(dt);
    tablePool?.tick(dt);

    if (autoRotate && !dragging && !tweening && !options.reduced) {
      view.theta = baseTheta + Math.sin(time * 0.00016) * 0.14;
      applyCamera();
    }

    if (sweep > 0) {
      const swing = Math.sin(time * 0.0011) * 0.55 * sweep;
      spots.forEach((spot, index) => {
        spot.target.position.x = (index - 1) * 2 + swing * (index === 1 ? 1 : 0.6);
        spot.target.position.z = -19.4 + Math.cos(time * 0.0009 + index) * 0.7 * sweep;
        spot.target.updateMatrixWorld();
      });
      beamMaterial.opacity = Math.max(0.04, LIGHTING[current.lighting].beam * (0.85 + Math.sin(time * 0.0016) * 0.15));
    }

    renderer.render(scene, camera);
  }

  function startLoop() {
    if (loopRunning || lost) return;
    loopRunning = true;
    clock.last = performance.now();
    renderer.setAnimationLoop(frame);
  }

  function stopLoop() {
    if (!loopRunning) return;
    loopRunning = false;
    renderer.setAnimationLoop(null);
  }

  function sync() {
    if (visible && !document.hidden) startLoop();
    else stopLoop();
  }

  const viewportObserver = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      sync();
    },
    { threshold: 0 },
  );
  viewportObserver.observe(canvas);

  const onVisibility = () => sync();
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

  const onContextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    stopLoop();
    canvas.classList.add('is-context-lost');
  };
  const onContextRestored = () => {
    lost = false;
    canvas.classList.remove('is-context-lost');
    resize();
    applyCamera();
    sync();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  cleanups.push(() => {
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  startLoop();

  /* ------------------------------------------------------------------ public */
  function update(next: DesignerState) {
    const layoutChanged = next.layout !== current.layout;
    const guestsChanged = next.guests !== current.guests;

    if (layoutChanged) {
      buildTables(next.layout);
      const plan = seatingFor(next.layout, next.guests);
      chairPool.setTargets(plan.chairs, 0.0028);
      setTableTargets(plan.tables, 0.004);
    } else if (guestsChanged) {
      const plan = seatingFor(next.layout, next.guests);
      chairPool.setTargets(plan.chairs, 0.0028);
      setTableTargets(plan.tables, 0.004);
    }

    if (next.event !== current.event) setDecorVisibility(next.event, true);
    if (next.mood !== current.mood) applyMood(next.mood);
    if (next.lighting !== current.lighting) {
      applyLighting(next.lighting);
      sweep = LIGHTING[next.lighting].sweep;
    }

    current = { ...next };
  }

  function walkIn() {
    autoRotate = false;
    stopAuto();
    gsap.killTweensOf(view);

    if (options.reduced) {
      Object.assign(view, WALK_END);
      applyCamera();
      return;
    }

    tweening = true;
    Object.assign(view, WALK_START);
    applyCamera();

    gsap
      .timeline({
        onComplete: () => {
          tweening = false;
          baseTheta = view.theta;
        },
      })
      .to(view, {
        radius: 24,
        phi: 0.16,
        ty: 1.9,
        tz: -11,
        duration: 2.4,
        ease: EASE.in,
        onUpdate: applyCamera,
      })
      .to(view, {
        radius: WALK_END.radius,
        phi: WALK_END.phi,
        ty: WALK_END.ty,
        tz: WALK_END.tz,
        theta: WALK_END.theta,
        duration: 3.6,
        ease: EASE.out,
        onUpdate: applyCamera,
      });
  }

  function snapshot() {
    renderer.render(scene, camera);
    try {
      return canvas.toDataURL('image/webp', 0.9);
    } catch {
      try {
        return canvas.toDataURL('image/png');
      } catch {
        return null;
      }
    }
  }

  function dispose() {
    renderer.setAnimationLoop(null);
    viewportObserver.disconnect();
    resizeObserver.disconnect();
    cleanups.forEach((cleanup) => cleanup());
    gsap.killTweensOf(view);
    tweenTargets.forEach((target) => gsap.killTweensOf(target));
    gsap.killTweensOf(decorMaterials);

    chairPool.dispose();
    tablePool?.dispose(true);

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
  }

  return { update, walkIn, snapshot, dispose };
}
