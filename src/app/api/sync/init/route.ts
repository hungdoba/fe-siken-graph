import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { syncGraphs } from '@/db/schema';
import { generateSyncCode } from '@/lib/syncCode';
import type { GraphData } from '@/types';

const bodySchema = z.object({
  graphData: z.custom<GraphData>(),
});

const MAX_RETRY = 5;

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

  for (let attempt = 0; attempt < MAX_RETRY; attempt++) {
    const syncCode = generateSyncCode();
    const exists = await db.query.syncGraphs.findFirst({
      where: eq(syncGraphs.syncCode, syncCode),
      columns: { syncCode: true },
    });

    if (exists) {
      continue;
    }

    const now = new Date();
    await db.insert(syncGraphs).values({
      syncCode,
      graphJson: parsed.data.graphData,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      syncCode,
      graphData: parsed.data.graphData,
      version: 1,
      updatedAt: now.toISOString(),
    });
  }

  return NextResponse.json(
    { error: 'Failed to generate a unique sync code. Please retry.' },
    { status: 500 }
  );
}
