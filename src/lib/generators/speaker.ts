import type { Manifold } from 'manifold-3d';
import { BED } from '../spec';
import type { SpeakerSpec } from '../spec';
import { Kit, axisCyl } from '../geometry';
import { defaultShell, makeBase, makeLid } from './shell';
import type { GenerationResult } from './types';

// Typical driver sizes (mm). Real drivers vary: the plan tells the builder to
// check the cutout on their driver's datasheet.
export const DRIVERS: Record<number, { cutout: number; frame: number; port: number; fb: number }> = {
  2: { cutout: 46, frame: 55, port: 16, fb: 100 },
  3: { cutout: 68, frame: 82, port: 20, fb: 75 },
  4: { cutout: 90, frame: 106, port: 25, fb: 60 },
  5.25: { cutout: 118, frame: 140, port: 32, fb: 50 },
  6.5: { cutout: 142, frame: 168, port: 38, fb: 45 },
};

/** Helmholtz port length in mm for a round port. */
export function portLength(volumeL: number, portDmm: number, fb: number): number {
  const dv = portDmm / 10;
  const cm = (23562.5 * dv * dv) / (fb * fb * volumeL) - 0.732 * dv;
  return cm * 10;
}

export function speakerLayout(s: SpeakerSpec) {
  const drv = DRIVERS[s.driverInches];
  const t = s.wall;
  const maxXY = BED.x - 2 * t - 2;
  const iw = Math.min(maxXY, drv.frame + 16);
  const ih = Math.min(maxXY, Math.max(drv.frame + 16, Math.round(iw * 1.25)));
  const maxDepth = BED.z - t - 2;
  let idepth = (s.volumeLiters * 1e6) / (iw * ih);
  const warnings: string[] = [];
  const minDepth = 50;
  if (idepth > maxDepth) {
    idepth = maxDepth;
    warnings.push(`Volume lowered to ${((iw * ih * idepth) / 1e6).toFixed(1)} L so the cabinet fits the printer.`);
  }
  if (idepth < minDepth) idepth = minDepth;
  idepth = Math.round(idepth);
  const volume = (iw * ih * idepth) / 1e6;
  let port: { d: number; len: number; fb: number } | null = null;
  if (s.ported) {
    const maxLen = idepth - 25;
    for (const d of [drv.port, Math.round(drv.port * 0.8)]) {
      for (let fb = drv.fb; fb <= drv.fb * 1.8; fb += 2) {
        const len = portLength(volume, d, fb);
        if (len <= maxLen && len >= 10) {
          port = { d, len: Math.round(len), fb };
          break;
        }
      }
      if (port) break;
    }
    if (!port) warnings.push('This box is too shallow for a useful port, so it was built sealed.');
    else if (port.fb !== drv.fb) warnings.push(`Port tuned to about ${port.fb} Hz so the tube fits inside the box.`);
  }
  return { drv, t, iw, ih, idepth, volume, port, warnings };
}

export function generateSpeaker(k: Kit, s: SpeakerSpec): GenerationResult {
  const L = speakerLayout(s);
  const { drv, t } = L;
  // The cabinet is printed baffle-opening up: inside depth runs along z, the back panel is the floor.
  const o = defaultShell({
    iw: L.iw,
    id: L.ih,
    ih: L.idepth,
    wall: t,
    floor: t,
    radius: 6,
    bossR: 4,
    bossHoleD: 4.0,
    bossHoleDepth: 8,
    lidT: 5,
    lipH: 5,
    lipW: 2,
  });
  const W = L.iw + 2 * t;
  const H = L.ih + 2 * t;
  const cuts: Manifold[] = [];
  // binding posts: two 8 mm holes, 19 mm apart, low on the back panel
  for (const dx of [-9.5, 9.5]) cuts.push(k.cyl(t + 2, 4, W / 2 + dx, t + 22, -1));
  let base = makeBase(k, o);
  if (L.port) {
    const pr = L.port.d / 2;
    const px = W / 2;
    const py = H - t - pr - 14;
    const tube = k.cyl(L.port.len, pr + 2, px, py, 0, 64);
    base = k.union(base, tube);
    cuts.push(axisCyl(k, 'z', L.port.len + 2, pr, pr, [px, py, -1], 64));
  }
  base = k.sub(base, ...cuts);

  // baffle: driver cutout plus four pilot holes on the frame
  const cx = W / 2;
  const cy = H / 2;
  const pcd = (drv.cutout / 2 + drv.frame / 2) / 2;
  const baffleCuts: Manifold[] = [k.cyl(o.lidT + o.lipH + 2, drv.cutout / 2, cx, cy, -1, 128)];
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 4) * (2 * i + 1);
    baffleCuts.push(k.cyl(o.lidT + 2, 1.4, cx + pcd * Math.cos(a), cy + pcd * Math.sin(a), -1, 24));
  }
  const baffle = makeLid(k, o, baffleCuts);
  const qty = s.pair ? 2 : 1;
  return {
    parts: [
      {
        id: 'cabinet',
        name: 'Cabinet (back and sides)',
        qty,
        mesh: k.toMesh(k.placeOnBed(base)),
        printNote: 'Print open side up. 3 walls, 20% infill. Use PETG or PLA; no supports.',
      },
      {
        id: 'baffle',
        name: 'Front baffle',
        qty,
        mesh: k.toMesh(k.placeOnBed(baffle)),
        printNote: 'Print face down, lip up. 4 walls so the driver screws bite well.',
      },
    ],
    facts: {
      driver: `${s.driverInches} inch`,
      insideVolume: `${L.volume.toFixed(2)} L (before driver and port)`,
      outside: `${W.toFixed(0)} x ${H.toFixed(0)} x ${(L.idepth + t + o.lidT).toFixed(0)} mm`,
      type: L.port ? `ported, about ${L.port.fb} Hz, ${L.port.d} mm x ${L.port.len} mm port` : 'sealed',
      driverCutout: `${drv.cutout} mm`,
    },
    warnings: L.warnings,
  };
}
