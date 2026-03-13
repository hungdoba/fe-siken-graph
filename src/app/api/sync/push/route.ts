import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { GraphData } from '@/types';
import { getDb } from '@/db';
import { syncGraphs } from '@/db/schema';
import { normalizeSyncCode } from '@/lib/syncCode';

const bodySchema = z.object({
  syncCode: z.string().min(1),
  graphData: z.custom<GraphData>(),
});

export async function POST(request: Request) {
  let db;
  try {
    db = getDb();
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Database is not configured.',
      },
      { status: 500 }
    );
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const syncCode = normalizeSyncCode(parsed.data.syncCode);
  const existing = await db.query.syncGraphs.findFirst({
    where: eq(syncGraphs.syncCode, syncCode),
    columns: { version: true },
  });

  if (!existing) {
    return NextResponse.json(
      { error: 'Sync code not found.' },
      { status: 404 }
    );
  }

  const nextVersion = existing.version + 1;
  const now = new Date();

  await db
    .update(syncGraphs)
    .set({
      graphJson: parsed.data.graphData,
      version: nextVersion,
      updatedAt: now,
    })
    .where(eq(syncGraphs.syncCode, syncCode));

  return NextResponse.json({
    syncCode,
    graphData: parsed.data.graphData,
    version: nextVersion,
    updatedAt: now.toISOString(),
  });
}
