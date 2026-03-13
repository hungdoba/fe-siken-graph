import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { syncGraphs } from '@/db/schema';
import { normalizeSyncCode } from '@/lib/syncCode';

export async function GET(request: Request) {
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

  const { searchParams } = new URL(request.url);
  const rawCode = searchParams.get('code');
  if (!rawCode) {
    return NextResponse.json({ error: 'Missing sync code.' }, { status: 400 });
  }

  const syncCode = normalizeSyncCode(rawCode);
  const row = await db.query.syncGraphs.findFirst({
    where: eq(syncGraphs.syncCode, syncCode),
  });

  if (!row) {
    return NextResponse.json(
      { error: 'Sync code not found.' },
      { status: 404 }
    );
  }

  return NextResponse.json({
    syncCode: row.syncCode,
    graphData: row.graphJson,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  });
}
