export interface Env {
  MATCHES_KV: KVNamespace;
}

interface StoredMatch {
  id: string;
  code: string;
  mode: '6x6' | '4x4';
  teamAName: string;
  teamBName: string;
  category?: string;
  createdAt: number;
  updatedAt: number;
  sets: Record<string, { A?: unknown; B?: unknown; validated?: boolean; validatedAt?: number }>;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

const TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days so expired codes recycle automatically

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');

    // POST /api/matches -> create/register match room
    if (request.method === 'POST' && path === '/api/matches') {
      const body = (await request.json()) as StoredMatch;
      const code = String(body.code || '').toUpperCase().trim();
      if (!code) return json({ error: 'Código de partido requerido' }, 400);

      const key = `match:${code}`;
      const existing = await env.MATCHES_KV.get<StoredMatch>(key, 'json');
      if (existing) {
        if (existing.id && body.id && existing.id === body.id) {
          return json(existing, 200);
        }
        return json({ error: 'Código de partido en uso', code }, 409);
      }

      const stored: StoredMatch = {
        ...body,
        code,
        updatedAt: Date.now(),
      };
      await env.MATCHES_KV.put(key, JSON.stringify(stored), {
        expirationTtl: TTL_SECONDS,
      });
      return json(stored, 201);
    }

    // GET /api/matches/:code
    const getMatch = path.match(/^\/api\/matches\/([A-Z0-9]+)$/i);
    if (request.method === 'GET' && getMatch) {
      const code = getMatch[1].toUpperCase();
      const stored = await env.MATCHES_KV.get<StoredMatch>(`match:${code}`, 'json');
      if (!stored) return json({ error: 'Partido no encontrado' }, 404);
      return json(stored);
    }

    // POST /api/matches/:code/lineups
    const postLineup = path.match(/^\/api\/matches\/([A-Z0-9]+)\/lineups$/i);
    if (request.method === 'POST' && postLineup) {
      const code = postLineup[1].toUpperCase();
      const key = `match:${code}`;
      const submission = (await request.json()) as {
        setNumber: number;
        side: 'A' | 'B';
        mode?: '6x6' | '4x4';
        teamName?: string;
      };

      const existing = (await env.MATCHES_KV.get<StoredMatch>(key, 'json')) || {
        id: crypto.randomUUID(),
        code,
        mode: submission.mode || '6x6',
        teamAName: 'Equipo Local',
        teamBName: 'Equipo Visitante',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        sets: {},
      };

      const setKey = String(submission.setNumber || 1);
      const currentSet = existing.sets[setKey] || {};
      existing.sets[setKey] = {
        ...currentSet,
        [submission.side]: {
          ...submission,
          status: 'received',
        },
      };
      existing.updatedAt = Date.now();

      await env.MATCHES_KV.put(key, JSON.stringify(existing), {
        expirationTtl: TTL_SECONDS,
      });
      return json({ ok: true, match: existing });
    }

    // PATCH /api/matches/:code/sets/:set
    const patchSet = path.match(/^\/api\/matches\/([A-Z0-9]+)\/sets\/([1-5])$/i);
    if (request.method === 'PATCH' && patchSet) {
      const code = patchSet[1].toUpperCase();
      const setKey = patchSet[2];
      const key = `match:${code}`;
      const existing = await env.MATCHES_KV.get<StoredMatch>(key, 'json');
      if (!existing) return json({ error: 'Partido no encontrado' }, 404);

      const patch = (await request.json()) as { validated?: boolean };
      const currentSet = existing.sets[setKey] || {};
      existing.sets[setKey] = {
        ...currentSet,
        validated: Boolean(patch.validated),
        validatedAt: patch.validated ? Date.now() : undefined,
      };
      existing.updatedAt = Date.now();

      await env.MATCHES_KV.put(key, JSON.stringify(existing), {
        expirationTtl: TTL_SECONDS,
      });
      return json(existing);
    }

    return json({ ok: true, service: 'SetBoard Worker' });
  },
};
