import type { GraphData } from '@/types';

export interface SyncPayload {
  syncCode: string;
  graphData: GraphData;
  version: number;
  updatedAt: string;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;

  if (!response.ok) {
    throw new Error(payload?.error ?? 'Sync request failed.');
  }

  return payload as T;
}

export async function initSync(graphData: GraphData): Promise<SyncPayload> {
  const response = await fetch('/api/sync/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ graphData }),
  });

  return parseResponse<SyncPayload>(response);
}

export async function pullSync(syncCode: string): Promise<SyncPayload> {
  const response = await fetch(
    `/api/sync/pull?code=${encodeURIComponent(syncCode)}`,
    {
      method: 'GET',
    }
  );

  return parseResponse<SyncPayload>(response);
}

export async function pushSync(
  syncCode: string,
  graphData: GraphData
): Promise<SyncPayload> {
  const response = await fetch('/api/sync/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ syncCode, graphData }),
  });

  return parseResponse<SyncPayload>(response);
}
