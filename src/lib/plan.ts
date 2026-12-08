import { bounds } from './geometry';
import type { GenerationResult } from './generators';
import { DRIVERS } from './generators/speaker';
import type { Spec } from './spec';

export interface BuyLink {
  store: string;
  url: string;
}
export interface BuyItem {
  name: string;
  qty: number;
  why: string;
  optional?: boolean;
  links: BuyLink[];
}
export interface PrintPart {
  id: string;
  name: string;
  qty: number;
  sizeMm: [number, number, number];
  printNote: string;
  triangles: number;
}
export interface Plan {
  title: string;
  family: Spec['family'];
  printParts: PrintPart[];
  buyItems: BuyItem[];
  steps: string[];
  printSettings: { material: string; layerHeight: string; infill: string; supports: string };
  facts: Record<string, string | number>;
  warnings: string[];
}

// Plain search links, no affiliate or tracking tags.
export function searchLinks(query: string, audio = false): BuyLink[] {
  const q = encodeURIComponent(query);
  const links: BuyLink[] = [
    { store: 'Amazon', url: `https://www.amazon.com/s?k=${q}` },
    { store: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${q}` },
  ];
  if (audio) links.push({ store: 'Parts Express', url: `https://www.parts-express.com/search?keyword=${q}` });
  else links.push({ store: 'McMaster-Carr', url: `https://www.mcmaster.com/products/${q}` });
  return links;
}

function item(name: string, qty: number, why: string, query: string, opts: { optional?: boolean; audio?: boolean } = {}): BuyItem {
  return { name, qty, why, optional: opts.optional, links: searchLinks(query, opts.audio) };
}

export function buildPlan(spec: Spec, gen: GenerationResult, notes: string[] = []): Plan {
  const printParts: PrintPart[] = gen.parts.map((p) => ({
    id: p.id,
    name: p.name,
    qty: p.qty,
    sizeMm: bounds(p.mesh).size,
    printNote: p.printNote,
    triangles: p.mesh.indices.length / 3,
  }));
  const buy: BuyItem[] = [];
  const steps: string[] = [];
  let material = 'PLA';
  let infill = '20%';

  switch (spec.family) {
    case 'enclosure': {
      const holes = spec.cableHoles.length;
      if (spec.screwBosses) {
        if (spec.fastener === 'insert') {
          buy.push(item('M3 heat-set inserts (M3 x 5 mm long, 4 mm outside)', 4, 'Press into the 4 corner posts with a soldering iron so the lid screws hold for years.', 'M3 heat set inserts brass'));
          buy.push(item('M3 x 8 mm flat head screws', 4, 'Hold the lid down. The lid holes are countersunk for flat heads.', 'M3 x 8mm flat head countersunk screws'));
        } else {
          buy.push(item('M3 x 10 mm self-tapping screws for plastic', 4, 'Screw straight into the corner posts to hold the lid.', 'M3 x 10mm self tapping screws for plastic'));
        }
      }
      if (holes) buy.push(item('Rubber grommets assortment', holes, 'Protect cables where they pass through the wall.', 'rubber grommet assortment kit', { optional: true }));
      buy.push(item('Self-adhesive rubber feet', 4, 'Stops the box sliding and scratching the desk.', 'self adhesive rubber bumper feet', { optional: true }));
      if (spec.board?.startsWith('Raspberry')) buy.push(item('M2.5 nylon standoff kit', 1, 'Lifts the board off the floor of the box.', 'M2.5 nylon standoff kit', { optional: true }));
      else if (spec.board) buy.push(item('M3 nylon standoff kit', 1, 'Lifts the board off the floor of the box.', 'M3 nylon standoff kit', { optional: true }));
      if (!spec.vents && notes.some((n) => /waterproof/.test(n))) buy.push(item('3 mm foam gasket tape', 1, 'Seals the gap under the lid against splashes.', 'closed cell foam gasket tape 3mm', { optional: true }));
      steps.push('Print the base and the lid. No supports are needed.');
      if (spec.screwBosses && spec.fastener === 'insert') steps.push('Heat a soldering iron to about 220 C and press one insert into each corner post until it sits flush.');
      if (holes) steps.push(`Push a grommet into ${holes === 1 ? 'the cable hole' : 'each cable hole'}, then feed your cables through.`);
      steps.push(spec.board ? `Fix your ${spec.board} to the floor with standoffs or foam tape, then plug in the cables.` : 'Fix your parts inside with standoffs, screws or foam tape.');
      steps.push(spec.screwBosses ? 'Drop the lid on so the lip sits inside the walls, then fit the 4 screws. Do not overtighten.' : 'Press the lid on. The lip holds it by friction.');
      steps.push('Stick the rubber feet under the corners.');
      break;
    }
    case 'bracket': {
      material = 'PETG (stronger and less brittle than PLA)';
      infill = '40%, 4 walls';
      const count = Number(gen.facts.screwHoles ?? 2);
      if (spec.kind === 'l-bracket') {
        buy.push(item('#8 (4 mm) x 3/4 inch flat head wood screws', count, 'One for each countersunk hole.', '#8 x 3/4 flat head wood screws'));
        buy.push(item('Drywall anchors for #8 screws', Math.ceil(count / 2), 'Only if the wall side goes into drywall.', 'drywall anchors #8', { optional: true }));
        steps.push('Print the bracket on its side, as the file is oriented. This puts the layers along the load.');
        steps.push('Hold it in place, mark the holes with a pencil, and drill 3 mm pilot holes (or fit anchors in drywall).');
        steps.push('Screw the wall leg first, check it is level, then screw the shelf or board to the top leg from below.');
        steps.push('Test with a light load before you trust it with anything heavy.');
      } else {
        buy.push(item('#8 (4 mm) x 1 inch flat head wood screws', 2, 'Fix the part to the wall.', '#8 x 1 inch flat head wood screws'));
        buy.push(item('Drywall anchors for #8 screws', 2, 'Only for drywall.', 'drywall anchors #8', { optional: true }));
        steps.push('Print the part flat, as the file is oriented.');
        steps.push('Hold it on the wall, mark the 2 holes, and drill 3 mm pilot holes (or fit anchors in drywall).');
        steps.push('Screw it to the wall. The holes are countersunk so the heads sit flush.');
        steps.push(spec.kind === 'round-holder' ? 'Push the handle into the clip until it clicks in.' : 'Hang your item on the hook.');
      }
      break;
    }
    case 'organizer': {
      infill = '15%, 2 walls';
      buy.push(item('Non-slip drawer liner', 1, 'Keeps the organizer from sliding when the drawer opens.', 'non slip drawer liner', { optional: true }));
      steps.push(spec.mode === 'bins' ? `Print ${spec.cols * spec.rows} bins. You can print several at once.` : 'Print the tray. It prints in one piece with no supports.');
      steps.push('Lay the liner in the drawer if you are using one.');
      steps.push(spec.mode === 'bins' ? `Set the bins in a ${spec.cols} x ${spec.rows} grid. They are sized to fill the drawer with a small gap.` : 'Drop the tray into the drawer.');
      steps.push('Sort your things in.');
      break;
    }
    case 'speaker': {
      material = 'PETG or PLA';
      const n = spec.pair ? 2 : 1;
      const drv = DRIVERS[spec.driverInches];
      buy.push(item(`${spec.driverInches} inch full range speaker driver`, n, `Look for a cutout near ${drv.cutout} mm and a frame under ${drv.frame} mm.`, `${spec.driverInches} inch full range speaker driver`, { audio: true }));
      buy.push(item('Speaker binding posts (pair, 19 mm spacing)', n, 'Mount in the two holes on the back.', 'speaker binding posts 3/4 inch spacing', { audio: true }));
      buy.push(item('M3 heat-set inserts', 4 * n, 'Go in the 4 corner posts to hold the front baffle.', 'M3 heat set inserts brass'));
      buy.push(item('M3 x 12 mm flat head screws', 4 * n, 'Hold the front baffle on.', 'M3 x 12mm flat head countersunk screws'));
      buy.push(item('#6 x 1/2 inch pan head screws', 4 * n, 'Fix the driver to the baffle.', '#6 x 1/2 pan head screws'));
      buy.push(item('3 mm foam gasket tape', 1, 'Seals the baffle so the box is airtight.', 'closed cell foam gasket tape 3mm'));
      buy.push(item('Polyester fiber fill (small bag)', 1, 'Loosely fill the box to smooth the sound.', 'polyfill speaker damping', { audio: true, optional: true }));
      buy.push(item('16 AWG speaker wire', 1, 'Connects the driver to the posts, and the posts to your amp.', '16 AWG speaker wire', { audio: true }));
      buy.push(item('Small stereo amplifier board (2 x 25 W or similar)', 1, 'Only if you have no amp yet.', 'class D stereo amplifier board 2x25W', { audio: true, optional: true }));
      steps.push(`Print ${n === 2 ? 'two cabinets and two baffles' : 'the cabinet and the baffle'}. Thick walls (3 or more) make the box less buzzy.`);
      steps.push('Press the heat-set inserts into the 4 corner posts.');
      steps.push('Fit the binding posts in the back and solder or crimp short wires to them.');
      steps.push('Screw the driver into the baffle with the pan head screws. Check the polarity: red post to the + tab.');
      steps.push('Loosely fill the box with fiber fill, keeping it away from the port if there is one.');
      steps.push('Run foam tape around the baffle lip, then screw the baffle on with the 4 flat head screws.');
      steps.push('Connect to your amp and play something quiet first.');
      break;
    }
  }

  return {
    title: spec.title,
    family: spec.family,
    printParts,
    buyItems: buy,
    steps,
    printSettings: { material, layerHeight: '0.2 mm', infill, supports: 'None' },
    facts: gen.facts,
    warnings: gen.warnings,
  };
}
