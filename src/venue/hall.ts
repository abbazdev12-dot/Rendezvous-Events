import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  InstancedMesh,
  MathUtils,
  Material,
  Object3D,
  Path,
  PlaneGeometry,
  SphereGeometry,
  Shape,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { LayoutId, LightingId, MoodId } from '../content/designer';

/**
 * The shared hall.
 *
 * Both the 3D designer and the scroll journey read the room from here, so
 * measurements, drape geometry, seating plans and light presets can never drift
 * apart. Nothing in this file touches a renderer or the DOM: it is pure scene
 * construction the callers assemble.
 */

export const HALL = {
  width: 34,
  half: 17,
  depth: 56,
  height: 9.6,
  stageZ: -20,
  stageW: 18,
  stageD: 5.2,
};

export const STAGE_TOP = 0.62;
export const ROOM_BG = 0x1b040c;

export type Xf = { x: number; y: number; z: number; ry: number; s: number };
export type Slot = { from: Xf; to: Xf; t: number; delay: number; dying: boolean };
export type Part = { geometry: BufferGeometry; material: Material };

export type Mood = {
  key: number;
  fill: number;
  drape: number;
  floral: number;
  cream: number;
  fog: number;
  accent: number;
};

export const MOODS: Record<MoodId, Mood> = {
  gold: {
    key: 0xffd9a8,
    fill: 0x6b2a22,
    drape: 0x3a0f1d,
    floral: 0xd8a58e,
    cream: 0xeadfc9,
    fog: 0x1b040c,
    accent: 0xd9b171,
  },
  blush: {
    key: 0xffc9bf,
    fill: 0x6d2f38,
    drape: 0x4a1626,
    floral: 0xe8aaa4,
    cream: 0xf2e3d8,
    fog: 0x240810,
    accent: 0xe8b3a8,
  },
  midnight: {
    key: 0xb9cdf5,
    fill: 0x1d3050,
    drape: 0x14203a,
    floral: 0xbccdea,
    cream: 0xe6e9f2,
    fog: 0x0c1220,
    accent: 0x9fb6e0,
  },
  emerald: {
    key: 0xcfe6c6,
    fill: 0x1f4a3a,
    drape: 0x123129,
    floral: 0xd9c496,
    cream: 0xece6d4,
    fog: 0x0d1d18,
    accent: 0xc9b878,
  },
};

export type LightPreset = {
  key: number;
  hemi: number;
  spot: number;
  warm: number;
  fog: number;
  beam: number;
  sweep: number;
  exposure: number;
};

export const LIGHTING: Record<LightingId, LightPreset> = {
  arrival: { key: 1.9, hemi: 1, spot: 0.35, warm: 170, fog: 0.009, beam: 0.06, sweep: 0, exposure: 1.04 },
  dinner: { key: 1.1, hemi: 0.7, spot: 1, warm: 260, fog: 0.014, beam: 0.18, sweep: 0.25, exposure: 1.02 },
  show: { key: 0.3, hemi: 0.4, spot: 3.1, warm: 80, fog: 0.024, beam: 0.55, sweep: 1, exposure: 1.12 },
};

/* --------------------------------------------------------------- animation */

function easeOut(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

const scratch = new Object3D();

function evalSlot(slot: Slot): Xf {
  const t = easeOut(MathUtils.clamp(slot.t, 0, 1));
  return {
    x: slot.from.x + (slot.to.x - slot.from.x) * t,
    y: slot.from.y + (slot.to.y - slot.from.y) * t,
    z: slot.from.z + (slot.to.z - slot.from.z) * t,
    ry: slot.from.ry + (slot.to.ry - slot.from.ry) * t,
    s: slot.from.s + (slot.to.s - slot.from.s) * t,
  };
}

/**
 * One transform pool shared by one or more instanced meshes (a chair is a
 * seat, a back and a base). Targets are diffed so unchanged seats stay put and
 * new ones grow in with a stagger.
 */
export class InstancedPool {
  private meshes: InstancedMesh[] = [];
  private slots: Slot[] = [];
  private dirty = true;

  constructor(
    private parts: Part[],
    private capacity: number,
    private duration = 0.6,
  ) {
    this.parts.forEach((part) => {
      const mesh = new InstancedMesh(part.geometry, part.material, capacity);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.count = 0;
      this.meshes.push(mesh);
    });
  }

  addTo(parent: Object3D) {
    this.meshes.forEach((mesh) => parent.add(mesh));
  }

  setTargets(targets: Xf[], stagger = 0.0035) {
    const capped = targets.slice(0, this.capacity);
    const next: Slot[] = capped.map((to, index) => {
      const previous = this.slots[index];
      const current = previous ? evalSlot(previous) : null;
      const settled =
        !!current &&
        current.s > 0.99 &&
        Math.abs(current.x - to.x) < 0.001 &&
        Math.abs(current.z - to.z) < 0.001 &&
        Math.abs(current.ry - to.ry) < 0.001;

      return {
        from: settled ? { ...to } : current ?? { ...to, s: 0.001 },
        to,
        t: settled ? 1 : 0,
        delay: settled ? 0 : Math.min(index, 90) * stagger,
        dying: false,
      };
    });

    this.slots.slice(capped.length).forEach((slot) => {
      const from = evalSlot(slot);
      next.push({ from, to: { ...from, s: 0 }, t: 0, delay: 0, dying: true });
    });

    this.slots = next;
    this.dirty = true;
    this.write();
  }

  /** Jump straight to the targets, with no grow-in. Used on first paint. */
  settle(targets: Xf[]) {
    this.slots = targets.slice(0, this.capacity).map((to) => ({
      from: { ...to },
      to,
      t: 1,
      delay: 0,
      dying: false,
    }));
    this.dirty = false;
    this.write();
  }

  tick(dt: number) {
    if (!this.dirty) return;

    let moving = false;
    this.slots.forEach((slot) => {
      if (slot.delay > 0) {
        slot.delay = Math.max(0, slot.delay - dt);
        moving = true;
        return;
      }
      if (slot.t < 1) {
        slot.t = Math.min(1, slot.t + dt / this.duration);
        if (slot.t < 1) moving = true;
      }
    });

    if (this.slots.some((slot) => slot.dying && slot.t >= 1)) {
      this.slots = this.slots.filter((slot) => !(slot.dying && slot.t >= 1));
    }

    this.write();
    this.dirty = moving;
  }

  /**
   * Hot path: runs every frame while seats move. The transform is evaluated
   * inline into one module-level scratch object, so a full room animating does
   * not allocate anything at all.
   */
  private write() {
    this.slots.forEach((slot, index) => {
      const t = easeOut(MathUtils.clamp(slot.t, 0, 1));
      scratch.position.set(
        slot.from.x + (slot.to.x - slot.from.x) * t,
        slot.from.y + (slot.to.y - slot.from.y) * t,
        slot.from.z + (slot.to.z - slot.from.z) * t,
      );
      scratch.rotation.set(0, slot.from.ry + (slot.to.ry - slot.from.ry) * t, 0);
      scratch.scale.setScalar(Math.max(slot.from.s + (slot.to.s - slot.from.s) * t, 0.0001));
      scratch.updateMatrix();
      this.meshes.forEach((mesh) => mesh.setMatrixAt(index, scratch.matrix));
    });
    this.meshes.forEach((mesh) => {
      mesh.count = this.slots.length;
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  dispose(disposeGeometry = false) {
    this.meshes.forEach((mesh) => {
      mesh.removeFromParent();
      mesh.dispose();
    });
    if (disposeGeometry) this.parts.forEach((part) => part.geometry.dispose());
    this.meshes = [];
    this.slots = [];
  }
}

/* ---------------------------------------------------------------- geometry */

export function archGeometry(width: number, height: number, opening: number, spring: number) {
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
    depth: 0.35,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    bevelSegments: 1,
    curveSegments: 20,
  });
  geometry.translate(0, 0, -0.18);
  return geometry;
}

/** A hanging cloth panel: a plane with folds pressed into it. */
export function drapeGeometry(width: number, height: number, folds = 6) {
  const geometry = new PlaneGeometry(width, height, folds * 12, 18);
  const position = geometry.attributes.position;

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const u = (x + width / 2) / width;
    const v = (y + height / 2) / height;
    const phase = u * Math.PI * folds;
    const fold = Math.sin(phase) * 0.14 + Math.sin(phase * 2) * 0.035;
    const gather = 0.5 + 0.5 * v;
    const sway = Math.sin(v * Math.PI) * 0.06;
    position.setZ(i, fold * gather + sway);
  }

  geometry.computeVertexNormals();
  return geometry;
}

export function seatingFor(layout: LayoutId, guests: number) {
  const chairs: Xf[] = [];
  const tables: Xf[] = [];

  if (layout === 'theatre') {
    const perRow = 20;
    const rows = Math.max(1, Math.ceil(guests / perRow));
    const gap = Math.min(2.5, 38 / rows);

    for (let index = 0; index < guests; index += 1) {
      const row = Math.floor(index / perRow);
      const column = index % perRow;
      const x = (column - (perRow - 1) / 2) * 1.15;
      // A shallow arc reads as a real auditorium from the camera.
      const z = -13 + row * gap + Math.pow(Math.abs(x) / 11.5, 2) * 1.15;
      chairs.push({ x, y: 0, z, ry: Math.PI, s: 1 });
    }

    return { chairs, tables };
  }

  const banquet = layout === 'banquet';
  const perTable = banquet ? 12 : 8;
  const total = Math.max(1, Math.ceil(guests / perTable));
  const columns = banquet ? 3 : 6;
  const rows = Math.ceil(total / columns);
  const xStep = banquet ? 10.2 : 5.1;
  const zGap = Math.min(banquet ? 4.4 : 4.6, 38 / rows);
  const firstZ = 3 - ((rows - 1) * zGap) / 2;

  for (let table = 0; table < total; table += 1) {
    const column = table % columns;
    const row = Math.floor(table / columns);
    const x = (column - (columns - 1) / 2) * xStep;
    const z = firstZ + row * zGap;
    tables.push({ x, y: 0, z, ry: 0, s: 1 });

    if (banquet) {
      for (let seat = 0; seat < 6 && chairs.length < guests; seat += 1) {
        const chairX = x - 3.75 + seat * 1.5;
        chairs.push({ x: chairX, y: 0, z: z - 1.18, ry: Math.PI, s: 1 });
        if (chairs.length < guests) {
          chairs.push({ x: chairX, y: 0, z: z + 1.18, ry: 0, s: 1 });
        }
      }
    } else {
      for (let seat = 0; seat < 8 && chairs.length < guests; seat += 1) {
        const angle = (seat / 8) * Math.PI * 2 + Math.PI / 8;
        chairs.push({
          x: x + Math.cos(angle) * 1.62,
          y: 0,
          z: z + Math.sin(angle) * 1.62,
          ry: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
          s: 1,
        });
      }
    }
  }

  return { chairs, tables };
}

/** Upholstered seat and back, with slender metal legs. */
export function chairParts(linen: Material, base: Material): Part[] {
  return [
    {
      geometry: new RoundedBoxGeometry(0.5, 0.12, 0.52, 3, 0.055).translate(0, 0.47, 0),
      material: linen,
    },
    {
      geometry: new RoundedBoxGeometry(0.49, 0.62, 0.11, 3, 0.05).translate(0, 0.82, -0.23),
      material: linen,
    },
    ...[-1, 1].flatMap((x) =>
      [-1, 1].map((z) => ({
        geometry: new CylinderGeometry(0.018, 0.022, 0.44, 8).translate(x * 0.18, 0.22, z * 0.2),
        material: base,
      })),
    ),
  ];
}

/** Long banquet tables or round tables, with a floral centrepiece. */
export function tableParts(layout: LayoutId, linen: Material, floral: Material): Part[] {
  if (layout === 'banquet') {
    return [
      {
        geometry: new RoundedBoxGeometry(9.2, 0.12, 1.7, 4, 0.055).translate(0, 0.76, 0),
        material: linen,
      },
      {
        geometry: new RoundedBoxGeometry(8.9, 0.62, 1.48, 4, 0.08).translate(0, 0.4, 0),
        material: linen,
      },
      { geometry: new SphereGeometry(0.24, 10, 8).translate(-3, 1.02, 0), material: floral },
      { geometry: new SphereGeometry(0.3, 10, 8).translate(0, 1.06, 0), material: floral },
      { geometry: new SphereGeometry(0.24, 10, 8).translate(3, 1.02, 0), material: floral },
    ];
  }

  return [
    { geometry: new CylinderGeometry(1.1, 1.1, 0.08, 24).translate(0, 0.76, 0), material: linen },
    { geometry: new CylinderGeometry(0.96, 0.88, 0.72, 24).translate(0, 0.4, 0), material: linen },
    { geometry: new SphereGeometry(0.26, 10, 8).translate(0, 1.02, 0), material: floral },
  ];
}
