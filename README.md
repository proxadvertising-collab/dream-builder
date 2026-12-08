# 3D Dream Builder

**Describe it. Print it. Build it.**

Type what you want to make, in plain words. 3D Dream Builder gives you:

1. **A parts list split into PRINT and BUY.**
2. **BUY items with plain store search links** (Amazon, Google Shopping, McMaster-Carr or Parts Express). There are no affiliate tags.
3. **Print-ready STL files** for every printed part. They come from parametric templates tuned to your request and are checked to be watertight before download.
4. **Short build steps.**

It also has a live 3D preview, and an Adjust panel to change sizes and rebuild the files.

> Built for the AWS Builder Center "Amplify Your Ideas" hackathon. Category: #commercial-potential.

## What it makes today

| Family | Examples | Printed parts |
|---|---|---|
| Boxes and enclosures | Raspberry Pi, Arduino, ESP32, any inside size | Base with corner screw posts, cable holes and vent slots. Lid with a locating lip and countersunk screw holes. |
| Mounts and brackets | Shelf brackets, L brackets, snap clips for a broom or pipe, wall hooks | One part, printed on its side so the layers carry the load, with countersunk screw holes |
| Organizers | Drawer tray with a grid, or separate bins for big drawers | Tray, or N copies of one bin |
| Speaker cabinets | 2, 3, 4, 5.25 and 6.5 inch drivers, sealed or ported, single or pair | Cabinet (back and sides, with a port tube and binding post holes) and a front baffle with the driver cutout |

Requests outside these families get an honest "coming soon" with example prompts. Some get a "closest match": for example, "storage for my screws" becomes a drawer tray.

## Run it

```bash
npm install
npm run dev          # http://localhost:3210
npm test             # parser + generator unit tests
npm run build && npm start
npm run examples     # with the app running: 12 example prompts end to end, STLs re-checked
node scripts/screenshots.mjs   # with the app running: saves UI screenshots to docs/
```

Node 22.12 or later. No cloud credentials are needed to run it locally.

## How it works

```
text ──► IntentParser ──► normalizeSpec ──► generator (manifold-3d WASM) ──► plan
          local | Bedrock    clamp to the        watertight meshes            PRINT / BUY / steps
                             printer + defaults        │
                                                       └──► /api/stl  binary STL download + 3D preview (three.js)
```

- **`src/lib/parser/local.ts`** is a deterministic offline parser. It reads mm, cm and inches, sizes like "120 x 80 x 40", grids like "3 by 4", board names (Raspberry Pi, Arduino, ESP32), counts written as words ("two cable holes"), and features (vents, port, pair, gusset, self-tapping screws).
- **`src/lib/parser/bedrock.ts`** is the Amazon Bedrock parser. It uses the Converse API with a forced tool call, so the model must return a structured spec (Amazon Nova or Claude on Bedrock). It is turned on with `INTENT_PARSER=bedrock`. Any error falls back to the local parser.
- **`src/lib/normalize.ts`** sits between the parser and the generators. Whatever the parser says, it clamps sizes to what prints well on a 220 x 220 x 250 mm bed and fills in safe defaults: 2.4 mm walls, 0.3 mm lid clearance, and holes sized for M3 heat-set inserts. It also explains every change in plain English.
- **`src/lib/generators/*`** builds the geometry with [manifold-3d](https://github.com/elalish/manifold). Its boolean operations always produce manifold (watertight) solids. Every part is placed flat on the bed in its print orientation.
- **`src/lib/geometry.ts`** writes binary STL files and runs an independent watertight check: every edge is shared by exactly two triangles in opposite directions, and the volume is positive.
- **`src/lib/plan.ts`** builds the hardware BUY catalog and the build steps for each family.
- **Next.js (App Router).** `/api/plan` and `/api/stl` run on the server. The page is static.

## AWS services (planned)

| Service | Use | Cost on the free tier |
|---|---|---|
| **AWS Amplify (Gen 3) Hosting + compute** | Hosts the Next.js app and runs `/api/plan` and `/api/stl` | Basic plan, $0. Each request takes about 10 to 150 ms of compute. |
| **Amazon Bedrock** (Amazon Nova Lite, through Amplify's Bedrock integration) | Turns free-form descriptions into a spec | Billed per token, about 600 tokens a request. Covered by AWS credits. |
| **Amazon S3** (optional) | Store generated STLs for share links | Not needed yet. STLs are generated on demand. |

The Amplify Bedrock integration injects `BEDROCK_REGION` and `BEDROCK_MODEL_ID`, and the app's role signs the calls, so there are no keys in code.

## Deploy (after approval)

```bash
aws agent-toolkit add-skill --skill-name aws-amplify   # Amplify skill for the coding agent
aws amplifygen3 create --name dream-builder           # writes amplify.jsonc
aws amplifygen3 deploy                                # preview URL
aws amplifygen3 integration connect bedrock --name intent --app dream-builder \
  --arn arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0 --env preview --env production
aws amplifygen3 var set INTENT_PARSER bedrock
aws amplifygen3 deploy --env production
```

## Limits worth knowing

- Sizes are trusted as given. Measure your part or drawer first.
- Driver cutouts are typical values. Check your driver's datasheet and change the cutout if it differs.
- Boards are not screwed down. Use stick-on standoffs or foam tape.

## License

MIT. See [LICENSE](LICENSE).
