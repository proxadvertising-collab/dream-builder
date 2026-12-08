// Structured spec shared by the parser (local or Bedrock), the generators and the UI.
// All lengths are millimetres.

export type Family = 'enclosure' | 'bracket' | 'organizer' | 'speaker';
export type Side = 'front' | 'back' | 'left' | 'right';

export interface CableHole {
  side: Side;
  diameter: number;
}

export interface EnclosureSpec {
  family: 'enclosure';
  title: string;
  innerWidth: number;
  innerDepth: number;
  innerHeight: number;
  wall: number;
  screwBosses: boolean;
  fastener: 'insert' | 'self-tap';
  cableHoles: CableHole[];
  vents: boolean;
  board?: string;
}

export interface BracketSpec {
  family: 'bracket';
  title: string;
  kind: 'l-bracket' | 'round-holder' | 'hook';
  width: number; // extrusion width (how wide the part is)
  legA: number; // l-bracket: wall leg; hook: back plate height
  legB: number; // l-bracket: shelf leg; hook: arm reach
  thickness: number;
  gusset: boolean;
  holeDiameter: number;
  itemDiameter: number; // round-holder: diameter of the thing being held
}

export interface OrganizerSpec {
  family: 'organizer';
  title: string;
  drawerWidth: number;
  drawerDepth: number;
  height: number;
  cols: number;
  rows: number;
  mode: 'tray' | 'bins';
  wall: number;
}

export interface SpeakerSpec {
  family: 'speaker';
  title: string;
  driverInches: number;
  volumeLiters: number;
  ported: boolean;
  wall: number;
  pair: boolean;
}

export type Spec = EnclosureSpec | BracketSpec | OrganizerSpec | SpeakerSpec;

export type ParseResult =
  | { status: 'ok'; spec: Spec; notes: string[] }
  | { status: 'closest'; spec: Spec; notes: string[]; asked: string; message: string }
  | { status: 'unsupported'; message: string; suggestions: string[] };

export interface IntentParser {
  name: 'local' | 'bedrock';
  parse(text: string): Promise<ParseResult>;
}

// Printer assumptions: common 220 x 220 x 250 mm bed.
export const BED = { x: 220, y: 220, z: 250 };

export const FAMILY_LABEL: Record<Family, string> = {
  enclosure: 'Enclosure / box',
  bracket: 'Mount / bracket',
  organizer: 'Organizer',
  speaker: 'Speaker cabinet',
};

export const EXAMPLE_PROMPTS = [
  'A box for my Raspberry Pi 4 with a lid, screw posts and two cable holes on the back',
  'Project enclosure 120 x 80 x 40 mm with vents and a USB hole on the left',
  'Waterproof-ish case for an Arduino Uno with one power cable hole',
  'A small box 60x40x25mm for an ESP32 sensor with a lid',
  'Shelf bracket 150mm by 120mm, 30mm wide, strong with a gusset',
  'Wall mount for a 32mm broom handle',
  'L bracket 60 x 60 mm to join two boards at a right angle',
  'A wall hook for headphones, 25mm wide',
  'Drawer organizer for a drawer 300 x 400 mm, 50mm tall, 3 by 4 grid',
  'Bins for my desk drawer 200x150mm, 40mm deep, 2x3',
  'Bookshelf speaker cabinet for a 4 inch driver, ported, make a pair',
  'Small sealed speaker box for a 3 inch full range driver',
];
