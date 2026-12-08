// Prompt -> what the parser must pull out. Used by the parser tests and the end-to-end script.
export interface Fixture {
  prompt: string;
  family: 'enclosure' | 'bracket' | 'organizer' | 'speaker';
  expect: Record<string, unknown>;
}

export const FIXTURES: Fixture[] = [
  { prompt: 'A box for my Raspberry Pi 4 with a lid, screw posts and two cable holes on the back', family: 'enclosure', expect: { innerWidth: 95, innerDepth: 66, cableHoles: 2, vents: true } },
  { prompt: 'Project enclosure 120 x 80 x 40 mm with vents and a USB hole on the left', family: 'enclosure', expect: { innerWidth: 120, innerDepth: 80, innerHeight: 40, vents: true, cableHoles: 1, holeSide: 'left', holeDiameter: 12 } },
  { prompt: 'Waterproof-ish case for an Arduino Uno with one power cable hole', family: 'enclosure', expect: { innerWidth: 78, vents: false, cableHoles: 1 } },
  { prompt: 'A small box 60x40x25mm for an ESP32 sensor with a lid', family: 'enclosure', expect: { innerWidth: 60, innerDepth: 40, innerHeight: 25 } },
  { prompt: 'Shelf bracket 150mm by 120mm, 30mm wide, strong with a gusset', family: 'bracket', expect: { kind: 'l-bracket', legA: 150, legB: 120, width: 30, gusset: true } },
  { prompt: 'Wall mount for a 32mm broom handle', family: 'bracket', expect: { kind: 'round-holder', itemDiameter: 32 } },
  { prompt: 'L bracket 60 x 60 mm to join two boards at a right angle', family: 'bracket', expect: { kind: 'l-bracket', legA: 60, legB: 60 } },
  { prompt: 'A wall hook for headphones, 25mm wide', family: 'bracket', expect: { kind: 'hook', width: 25 } },
  { prompt: 'Drawer organizer for a drawer 300 x 400 mm, 50mm tall, 3 by 4 grid', family: 'organizer', expect: { drawerWidth: 300, drawerDepth: 400, height: 50, cols: 3, rows: 4, mode: 'bins' } },
  { prompt: 'Bins for my desk drawer 200x150mm, 40mm deep, 2x3', family: 'organizer', expect: { drawerWidth: 200, drawerDepth: 150, height: 40, cols: 2, rows: 3, mode: 'bins' } },
  { prompt: 'Bookshelf speaker cabinet for a 4 inch driver, ported, make a pair', family: 'speaker', expect: { driverInches: 4, ported: true, pair: true } },
  { prompt: 'Small sealed speaker box for a 3 inch full range driver', family: 'speaker', expect: { driverInches: 3, ported: false, pair: false } },
  { prompt: 'Organizer tray for a 12 x 16 inch drawer, 2 inches tall, 12 compartments', family: 'organizer', expect: { drawerWidth: 304.8, drawerDepth: 406.4, height: 50.8, cols: 3, rows: 4 } },
  { prompt: 'Subwoofer box for a 6.5" woofer', family: 'speaker', expect: { driverInches: 6.5, ported: true } },
  { prompt: 'heavy duty L bracket 80 x 50 mm, 8mm thick', family: 'bracket', expect: { kind: 'l-bracket', legA: 80, legB: 50, thickness: 8 } },
  { prompt: 'enclosure for electronics 10cm x 6cm x 3cm, self tapping screws', family: 'enclosure', expect: { innerWidth: 100, innerDepth: 60, innerHeight: 30, fastener: 'self-tap' } },
];
