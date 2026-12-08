import type { IntentParser, ParseResult, Spec } from '../spec';
import { parseLocalSync } from './local';

// Amazon Bedrock intent parser (Converse API + tool use). Turned on with
// INTENT_PARSER=bedrock. Amplify's Bedrock integration injects BEDROCK_REGION
// and BEDROCK_MODEL_ID, and the app's role signs the call (no keys in code).
// Any error or unusable answer falls back to the local parser.

const TOOL_SCHEMA = {
  type: 'object',
  properties: {
    supported: { type: 'boolean', description: 'false if the request is not one of the four families' },
    closest: { type: 'boolean', description: 'true if the request is not exactly a family but one is a reasonable closest match' },
    family: { type: 'string', enum: ['enclosure', 'bracket', 'organizer', 'speaker'] },
    title: { type: 'string', description: 'short plain name for the object, under 6 words' },
    notes: { type: 'array', items: { type: 'string' }, description: 'assumptions you made, in plain English' },
    enclosure: {
      type: 'object',
      properties: {
        innerWidth: { type: 'number' }, innerDepth: { type: 'number' }, innerHeight: { type: 'number' },
        screwBosses: { type: 'boolean' }, fastener: { type: 'string', enum: ['insert', 'self-tap'] }, vents: { type: 'boolean' },
        board: { type: 'string' },
        cableHoles: { type: 'array', items: { type: 'object', properties: { side: { type: 'string', enum: ['front', 'back', 'left', 'right'] }, diameter: { type: 'number' } } } },
      },
    },
    bracket: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['l-bracket', 'round-holder', 'hook'] },
        width: { type: 'number' }, legA: { type: 'number' }, legB: { type: 'number' }, thickness: { type: 'number' },
        gusset: { type: 'boolean' }, holeDiameter: { type: 'number' }, itemDiameter: { type: 'number' },
      },
    },
    organizer: {
      type: 'object',
      properties: {
        drawerWidth: { type: 'number' }, drawerDepth: { type: 'number' }, height: { type: 'number' },
        cols: { type: 'integer' }, rows: { type: 'integer' }, mode: { type: 'string', enum: ['tray', 'bins'] },
      },
    },
    speaker: {
      type: 'object',
      properties: { driverInches: { type: 'number' }, volumeLiters: { type: 'number' }, ported: { type: 'boolean' }, pair: { type: 'boolean' } },
    },
  },
  required: ['supported'],
};

const SYSTEM = `You turn a plain-English request for a 3D printed object into a spec.
Families: enclosure (electronics box with lid), bracket (L bracket, round-holder clip for a pipe or handle, or wall hook),
organizer (drawer tray with a grid, or separate bins), speaker (cabinet for a driver of 2, 3, 4, 5.25 or 6.5 inches).
All lengths in millimetres; convert inches and cm. Enclosure sizes are inside sizes. Organizer sizes are the inside of the drawer.
Bracket legA is the wall leg (or hook back height), legB is the shelf leg (or hook reach).
Fill only what the user said or what is clearly implied; leave the rest out. Always call the tool.`;

export function fromToolInput(input: Record<string, unknown>, asked: string): ParseResult | null {
  if (!input || typeof input !== 'object') return null;
  const family = input.family as Spec['family'] | undefined;
  if (!input.supported || !family) return null;
  const body = (input[family] ?? {}) as Record<string, unknown>;
  const spec = { ...body, family, title: input.title } as unknown as Spec;
  const notes = Array.isArray(input.notes) ? (input.notes as unknown[]).filter((n): n is string => typeof n === 'string').slice(0, 5) : [];
  if (input.closest) {
    return { status: 'closest', spec, notes, asked, message: "We don't build that exact thing yet. Here is the closest thing we make reliably." };
  }
  return { status: 'ok', spec, notes };
}

export function bedrockParser(): IntentParser {
  return {
    name: 'bedrock',
    async parse(text: string): Promise<ParseResult> {
      const local = parseLocalSync(text);
      try {
        const { BedrockRuntimeClient, ConverseCommand } = await import('@aws-sdk/client-bedrock-runtime');
        const client = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? 'us-east-1' });
        const res = await client.send(
          new ConverseCommand({
            modelId: process.env.BEDROCK_MODEL_ID ?? 'us.amazon.nova-lite-v1:0',
            system: [{ text: SYSTEM }],
            messages: [{ role: 'user', content: [{ text: text.slice(0, 600) }] }],
            inferenceConfig: { maxTokens: 600, temperature: 0 },
            toolConfig: {
              tools: [{ toolSpec: { name: 'make_spec', description: 'Return the object spec', inputSchema: { json: TOOL_SCHEMA as never } } }],
              toolChoice: { tool: { name: 'make_spec' } },
            },
          }),
        );
        const block = res.output?.message?.content?.find((c) => 'toolUse' in c && c.toolUse);
        const parsed = block?.toolUse ? fromToolInput(block.toolUse.input as Record<string, unknown>, text) : null;
        if (parsed) return parsed;
        // model said "not supported": trust the local parser's friendly message if it also failed
        return local;
      } catch (err) {
        console.warn('[bedrock] falling back to local parser:', (err as Error).message);
        return local;
      }
    },
  };
}
