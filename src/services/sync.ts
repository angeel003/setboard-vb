import type { LineupSubmission, RefereeMatch, SetNumber } from '../types/volleyball';
import {
  enqueueOutbox,
  getMatchByCode,
  listOutbox,
  removeOutbox,
  saveMatch,
} from '../lib/storage';
import { generateMatchCode } from '../lib/volleyball';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || '';
const CHANNEL_NAME = 'setboard-sync';

export type SyncMessage =
  | { type: 'LINEUP_SUBMITTED'; submission: LineupSubmission }
  | { type: 'MATCH_UPDATED'; matchCode: string };

let bc: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!bc) {
    bc = new BroadcastChannel(CHANNEL_NAME);
  }
  return bc;
}

export function isCloudConfigured(): boolean {
  return Boolean(API_URL);
}

export function subscribeLocalSync(handler: (msg: SyncMessage) => void): () => void {
  const channel = getChannel();
  if (!channel) return () => {};
  const listener = (ev: MessageEvent<SyncMessage>) => {
    if (ev.data) handler(ev.data);
  };
  channel.addEventListener('message', listener);
  return () => channel.removeEventListener('message', listener);
}

function broadcastLocal(msg: SyncMessage): void {
  try {
    getChannel()?.postMessage(msg);
  } catch {
    // Ignore broadcast errors
  }
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Registers a match room in the cloud if configured.
 * If the server detects a 409 code collision, automatically regenerates a free 6-char code
 * and persists the updated match locally.
 */
export async function syncMatchCreated(match: RefereeMatch): Promise<RefereeMatch> {
  let current = match;
  broadcastLocal({ type: 'MATCH_UPDATED', matchCode: current.code });
  if (!API_URL || !navigator.onLine) return current;

  const triedCodes = new Set<string>([current.code]);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetchWithTimeout(`${API_URL}/api/matches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(current),
      });
      if (res.status === 409) {
        const nextCode = generateMatchCode(triedCodes);
        triedCodes.add(nextCode);
        current = { ...current, code: nextCode, updatedAt: Date.now() };
        await saveMatch(current);
        broadcastLocal({ type: 'MATCH_UPDATED', matchCode: current.code });
        continue;
      }
      return current;
    } catch {
      return current;
    }
  }
  return current;
}

/**
 * Sends a lineup submission through:
 * 1) Same-device local match + BroadcastChannel (always instant, works in 2 tabs offline)
 * 2) Cloud Worker API if configured and online
 * 3) IndexedDB Outbox queue if offline or request fails (auto-retries when online)
 */
export async function submitLineup(
  submission: LineupSubmission
): Promise<{ delivered: 'cloud' | 'local-match' | 'queued'; submission: LineupSubmission }> {
  // 1. If the referee match also exists locally (same device / demo / 2 tabs), update it immediately
  const localMatch = await getMatchByCode(submission.matchCode);
  let deliveredLocally = false;
  if (localMatch) {
    const updatedSet = {
      ...localMatch.sets[submission.setNumber],
      [submission.side]: {
        ...submission,
        status: 'received' as const,
      },
    };
    const updatedMatch: RefereeMatch = {
      ...localMatch,
      sets: {
        ...localMatch.sets,
        [submission.setNumber]: updatedSet,
      },
      updatedAt: Date.now(),
    };
    await saveMatch(updatedMatch);
    deliveredLocally = true;
  }

  broadcastLocal({ type: 'LINEUP_SUBMITTED', submission });

  // 2. Cloud sync if configured
  if (API_URL) {
    if (navigator.onLine) {
      try {
        const res = await fetchWithTimeout(
          `${API_URL}/api/matches/${encodeURIComponent(submission.matchCode)}/lineups`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...submission, channel: 'online' }),
          }
        );
        if (res.ok) {
          const sentSub: LineupSubmission = {
            ...submission,
            channel: 'online',
            status: 'sent',
          };
          return { delivered: 'cloud', submission: sentSub };
        }
      } catch {
        // Fall through to outbox queue
      }
    }

    const pendingSub: LineupSubmission = {
      ...submission,
      status: 'pending',
    };
    await enqueueOutbox({
      id: submission.id,
      submission: pendingSub,
      attempts: 1,
      lastAttemptAt: Date.now(),
    });
    return { delivered: 'queued', submission: pendingSub };
  }

  return {
    delivered: deliveredLocally ? 'local-match' : 'queued',
    submission: {
      ...submission,
      channel: 'local',
      status: deliveredLocally ? 'received' : 'sent',
    },
  };
}

/**
 * Flushes pending outbox items when network is back.
 */
export async function flushOutbox(): Promise<number> {
  if (!API_URL || !navigator.onLine) return 0;
  const items = await listOutbox();
  let flushed = 0;

  for (const item of items) {
    try {
      const res = await fetchWithTimeout(
        `${API_URL}/api/matches/${encodeURIComponent(item.submission.matchCode)}/lineups`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...item.submission, channel: 'online' }),
        }
      );
      if (res.ok) {
        await removeOutbox(item.id);
        flushed++;
      } else {
        await enqueueOutbox({
          ...item,
          attempts: item.attempts + 1,
          lastAttemptAt: Date.now(),
        });
      }
    } catch {
      await enqueueOutbox({
        ...item,
        attempts: item.attempts + 1,
        lastAttemptAt: Date.now(),
      });
    }
  }
  return flushed;
}

/**
 * Fetches updates for a referee match from cloud if configured.
 */
export async function fetchCloudMatchUpdates(match: RefereeMatch): Promise<RefereeMatch> {
  if (!API_URL || !navigator.onLine) return match;
  try {
    const res = await fetchWithTimeout(`${API_URL}/api/matches/${encodeURIComponent(match.code)}`);
    if (!res.ok) return match;
    const remote = (await res.json()) as Partial<RefereeMatch>;
    if (!remote.sets) return match;

    const mergedSets = { ...match.sets };
    for (const s of [1, 2, 3, 4, 5] as SetNumber[]) {
      const rSet = remote.sets[s];
      const lSet = mergedSets[s];
      if (!rSet) continue;

      const pickNewest = (localSub?: LineupSubmission, remoteSub?: LineupSubmission) => {
        if (!localSub) return remoteSub;
        if (!remoteSub) return localSub;
        return remoteSub.submittedAt >= localSub.submittedAt ? remoteSub : localSub;
      };

      mergedSets[s] = {
        ...lSet,
        A: pickNewest(lSet.A, rSet.A),
        B: pickNewest(lSet.B, rSet.B),
        validated: lSet.validated || rSet.validated,
        validatedAt: lSet.validatedAt || rSet.validatedAt,
      };
    }

    const updated: RefereeMatch = {
      ...match,
      sets: mergedSets,
      updatedAt: Date.now(),
    };
    await saveMatch(updated);
    return updated;
  } catch {
    return match;
  }
}
