import type { Manifold } from 'manifold-3d';
import { Kit, axisCyl } from '../geometry';

// A box with an open top, optional corner screw posts, and a matching lid
// that has a locating lip. Used by enclosures and speaker cabinets.

export interface ShellOptions {
  iw: number; // inside width (x)
  id: number; // inside depth (y)
  ih: number; // inside height (z)
  wall: number;
  floor: number;
  radius: number; // outside corner radius
  bosses: boolean;
  bossR: number;
  bossHoleD: number; // hole in the post (heat-set insert or self-tap pilot)
  bossHoleDepth: number;
  lidT: number;
  lipH: number;
  lipW: number;
  clearance: number;
  lidScrewD: number;
}

export function defaultShell(p: Partial<ShellOptions> & Pick<ShellOptions, 'iw' | 'id' | 'ih' | 'wall'>): ShellOptions {
  return {
    floor: 2,
    radius: 4,
    bosses: true,
    bossR: 3.5,
    bossHoleD: 4.0,
    bossHoleDepth: 6,
    lidT: 2,
    lipH: 4,
    lipW: 1.6,
    clearance: 0.3,
    lidScrewD: 3.4,
    ...p,
  };
}

export function bossCenters(o: ShellOptions): [number, number][] {
  const inset = o.wall + o.bossR - 0.8;
  const W = o.iw + 2 * o.wall;
  const D = o.id + 2 * o.wall;
  return [
    [inset, inset],
    [W - inset, inset],
    [inset, D - inset],
    [W - inset, D - inset],
  ];
}

export function makeBase(k: Kit, o: ShellOptions): Manifold {
  const W = o.iw + 2 * o.wall;
  const D = o.id + 2 * o.wall;
  const H = o.ih + o.floor;
  const outer = k.roundedBox(W, D, H, o.radius);
  const cavity = k.roundedBox(o.iw, o.id, o.ih + 1, Math.max(0.5, o.radius - o.wall), [o.wall, o.wall, o.floor]);
  let base = k.sub(outer, cavity);
  if (o.bosses) {
    const posts = bossCenters(o).map(([x, y]) => k.cyl(H, o.bossR, x, y, 0));
    base = k.union(base, ...posts);
    const depth = Math.min(o.bossHoleDepth, o.ih - 1);
    const holes = bossCenters(o).map(([x, y]) => k.cyl(depth + 1, o.bossHoleD / 2, x, y, H - depth));
    base = k.sub(base, ...holes);
  }
  return base;
}

/** Lid printed outside-face down: plate at z 0..lidT, lip pointing up. */
export function makeLid(k: Kit, o: ShellOptions, extraCuts: Manifold[] = []): Manifold {
  const W = o.iw + 2 * o.wall;
  const D = o.id + 2 * o.wall;
  const plate = k.roundedBox(W, D, o.lidT, o.radius);
  const c = o.clearance;
  const lipOuter = k.roundedBox(o.iw - 2 * c, o.id - 2 * c, o.lipH, Math.max(0.5, o.radius - o.wall - c), [
    o.wall + c,
    o.wall + c,
    o.lidT,
  ]);
  const lipInner = k.roundedBox(
    o.iw - 2 * c - 2 * o.lipW,
    o.id - 2 * c - 2 * o.lipW,
    o.lipH + 2,
    Math.max(0.5, o.radius - o.wall - c - o.lipW),
    [o.wall + c + o.lipW, o.wall + c + o.lipW, o.lidT - 1],
  );
  let lip = k.sub(lipOuter, lipInner);
  // the lid is flipped over to fit, so mirror the post positions in y
  const posts = bossCenters(o).map(([x, y]) => [x, D - y] as [number, number]);
  if (o.bosses) {
    lip = k.sub(lip, ...posts.map(([x, y]) => k.cyl(o.lipH + 2, o.bossR + 0.6, x, y, o.lidT - 0.5)));
  }
  let lid = k.union(plate, lip);
  const cuts: Manifold[] = [...extraCuts];
  if (o.bosses) {
    for (const [x, y] of posts) {
      cuts.push(k.cyl(o.lidT + 2, o.lidScrewD / 2, x, y, -1));
      // countersink on the outside face (the face on the print bed)
      cuts.push(axisCyl(k, 'z', 1.6, o.lidScrewD / 2 + 1.6, o.lidScrewD / 2, [x, y, -0.01]));
    }
  }
  if (cuts.length) lid = k.sub(lid, ...cuts);
  return lid;
}
