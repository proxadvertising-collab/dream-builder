import type { Manifold, ManifoldToplevel, CrossSection } from 'manifold-3d';

// Thin wrapper over manifold-3d (WASM). Manifold guarantees watertight (manifold)
// output from every boolean, which is what makes the STL files printable.

let wasmPromise: Promise<ManifoldToplevel> | null = null;

export function getWasm(): Promise<ManifoldToplevel> {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const mod = await import('manifold-3d');
      const wasm = await mod.default();
      wasm.setup();
      return wasm;
    })();
  }
  return wasmPromise;
}

export interface MeshData {
  positions: Float32Array; // xyz per vertex
  indices: Uint32Array; // 3 per triangle
}

type Deletable = { delete(): void };

/** Geometry helpers that track every WASM object so it can be freed after use. */
export class Kit {
  private owned: Deletable[] = [];
  constructor(public readonly w: ManifoldToplevel) {}

  own<T extends Deletable>(x: T): T {
    this.owned.push(x);
    return x;
  }
  free() {
    for (const o of this.owned) {
      try {
        o.delete();
      } catch {
        /* already freed */
      }
    }
    this.owned = [];
  }

  box(x: number, y: number, z: number, at: [number, number, number] = [0, 0, 0]): Manifold {
    return this.own(this.own(this.w.Manifold.cube([x, y, z])).translate(at));
  }
  /** Cylinder standing on z, centred on (cx, cy). */
  cyl(h: number, r: number, cx = 0, cy = 0, z = 0, segs = 48): Manifold {
    return this.own(this.own(this.w.Manifold.cylinder(h, r, r, segs)).translate([cx, cy, z]));
  }
  /** Box with rounded vertical edges, corner at (x0, y0, z0). */
  roundedBox(x: number, y: number, z: number, r: number, at: [number, number, number] = [0, 0, 0]): Manifold {
    const rr = Math.min(r, x / 2 - 0.01, y / 2 - 0.01);
    if (rr <= 0.2) return this.box(x, y, z, at);
    const cs = this.own(this.w.CrossSection.square([x - 2 * rr, y - 2 * rr]));
    const rounded = this.own(this.own(cs.offset(rr, 'Round', 2, 48)).translate([rr, rr]));
    return this.own(this.own(rounded.extrude(z)).translate(at));
  }
  /** Extrude a 2D polygon (xy points) up z by h. */
  prism(points: [number, number][], h: number, z = 0): Manifold {
    const cs: CrossSection = this.own(new this.w.CrossSection([points], 'Positive'));
    return this.own(this.own(cs.extrude(h)).translate([0, 0, z]));
  }
  crossSection(points: [number, number][]): CrossSection {
    return this.own(new this.w.CrossSection([points], 'Positive'));
  }
  union(...parts: Manifold[]): Manifold {
    return this.own(this.w.Manifold.union(parts));
  }
  sub(a: Manifold, ...cut: Manifold[]): Manifold {
    if (!cut.length) return a;
    const c = cut.length === 1 ? cut[0] : this.union(...cut);
    return this.own(a.subtract(c));
  }
  move(m: Manifold, v: [number, number, number]): Manifold {
    return this.own(m.translate(v));
  }
  rotate(m: Manifold, v: [number, number, number]): Manifold {
    return this.own(m.rotate(v));
  }
  /** Put the part flat on the bed (z = 0) and centred on x/y. */
  placeOnBed(m: Manifold): Manifold {
    const b = m.boundingBox();
    return this.own(
      m.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]]),
    );
  }
  toMesh(m: Manifold): MeshData {
    const mesh = m.getMesh();
    const n = mesh.numProp;
    const vp = mesh.vertProperties;
    const count = vp.length / n;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = vp[i * n];
      positions[i * 3 + 1] = vp[i * n + 1];
      positions[i * 3 + 2] = vp[i * n + 2];
    }
    return { positions, indices: new Uint32Array(mesh.triVerts) };
  }
}

export async function withKit<T>(fn: (k: Kit) => T): Promise<T> {
  const k = new Kit(await getWasm());
  try {
    return fn(k);
  } finally {
    k.free();
  }
}

export function bounds(mesh: MeshData) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      if (p[i + a] < min[a]) min[a] = p[i + a];
      if (p[i + a] > max[a]) max[a] = p[i + a];
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]].map((v) => Math.round(v * 10) / 10) as [
    number,
    number,
    number,
  ];
  return { min, max, size };
}

/**
 * Watertight check on the indexed mesh: every edge must be used by exactly two
 * triangles, once in each direction (closed, consistently oriented surface).
 */
export function checkWatertight(mesh: MeshData): { ok: boolean; badEdges: number; triangles: number; volume: number } {
  const edges = new Map<string, number>();
  const idx = mesh.indices;
  for (let t = 0; t < idx.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = idx[t + e];
      const b = idx[t + ((e + 1) % 3)];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : 1000));
    }
  }
  let bad = 0;
  for (const v of edges.values()) if (v !== 1001) bad++;
  // signed volume (positive for outward-facing triangles)
  let vol = 0;
  const p = mesh.positions;
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    vol +=
      (p[i] * (p[j + 1] * p[k + 2] - p[j + 2] * p[k + 1]) -
        p[i + 1] * (p[j] * p[k + 2] - p[j + 2] * p[k]) +
        p[i + 2] * (p[j] * p[k + 1] - p[j + 1] * p[k])) /
      6;
  }
  return { ok: bad === 0 && idx.length > 0 && vol > 0, badEdges: bad, triangles: idx.length / 3, volume: vol };
}

/** Binary STL (little endian), units mm. */
export function toBinaryStl(mesh: MeshData, name = 'dream-builder'): Uint8Array {
  const triCount = mesh.indices.length / 3;
  const buf = new ArrayBuffer(84 + triCount * 50);
  const dv = new DataView(buf);
  const header = `3D Dream Builder - ${name}`.slice(0, 80);
  for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
  dv.setUint32(80, triCount, true);
  const p = mesh.positions;
  let off = 84;
  for (let t = 0; t < triCount; t++) {
    const a = mesh.indices[t * 3] * 3;
    const b = mesh.indices[t * 3 + 1] * 3;
    const c = mesh.indices[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    dv.setFloat32(off, nx, true); dv.setFloat32(off + 4, ny, true); dv.setFloat32(off + 8, nz, true);
    off += 12;
    for (const v of [a, b, c]) {
      dv.setFloat32(off, p[v], true); dv.setFloat32(off + 4, p[v + 1], true); dv.setFloat32(off + 8, p[v + 2], true);
      off += 12;
    }
    dv.setUint16(off, 0, true);
    off += 2;
  }
  return new Uint8Array(buf);
}

export type Axis = 'x' | 'y' | 'z';

/** Cylinder or cone starting at `at` and running `h` along +axis. */
export function axisCyl(k: Kit, axis: Axis, h: number, rLow: number, rHigh: number, at: [number, number, number], segs = 40): Manifold {
  let m = k.own(k.w.Manifold.cylinder(h, rLow, rHigh, segs));
  if (axis === 'x') m = k.rotate(m, [0, 90, 0]);
  if (axis === 'y') m = k.rotate(m, [-90, 0, 0]);
  return k.move(m, at);
}

/** Screw hole through a plate along an axis with an optional countersink at the `headAt` end. */
export function screwHole(
  k: Kit,
  axis: Axis,
  from: number,
  to: number,
  d: number,
  pos: [number, number],
  countersink: 'start' | 'end' | 'none' = 'none',
): Manifold {
  const len = to - from;
  const at = (v: number): [number, number, number] =>
    axis === 'x' ? [v, pos[0], pos[1]] : axis === 'y' ? [pos[0], v, pos[1]] : [pos[0], pos[1], v];
  const parts = [axisCyl(k, axis, len + 2, d / 2, d / 2, at(from - 1))];
  const csD = d * 2;
  const csH = (csD - d) / 2 + 0.01;
  if (countersink === 'start') parts.push(axisCyl(k, axis, csH + 0.5, csD / 2 + 0.5, d / 2, at(from - 0.5)));
  if (countersink === 'end') parts.push(axisCyl(k, axis, csH + 0.5, d / 2, csD / 2 + 0.5, at(to - csH)));
  return parts.length === 1 ? parts[0] : k.union(...parts);
}
