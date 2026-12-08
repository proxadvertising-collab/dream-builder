import { NextResponse } from 'next/server';
import { toBinaryStl } from '@/lib/geometry';
import { normalizeSpec } from '@/lib/normalize';
import { generateCached } from '@/lib/pipeline';
import type { Spec } from '@/lib/spec';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'part';
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { spec?: Spec; part?: string };
    if (!body.spec || !body.part) return NextResponse.json({ error: 'Send "spec" and "part".' }, { status: 400 });
    const { spec } = normalizeSpec(body.spec);
    const gen = await generateCached(spec);
    const part = gen.parts.find((p) => p.id === body.part);
    if (!part) return NextResponse.json({ error: 'No such part.' }, { status: 404 });
    const stl = toBinaryStl(part.mesh, `${spec.title} - ${part.name}`);
    const name = `${slug(spec.title)}-${part.id}.stl`;
    return new NextResponse(Buffer.from(stl), {
      headers: {
        'Content-Type': 'model/stl',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[stl]', err);
    return NextResponse.json({ error: 'Could not make that file.' }, { status: 500 });
  }
}
