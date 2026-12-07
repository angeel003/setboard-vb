import type {
  GameMode,
  LineupSubmission,
  Player,
  PlayerRole,
  SetNumber,
  TeamRoster,
  TeamSide,
} from '../types/volleyball';
import { getZoneIds, normalizeMatchCode } from './volleyball';

/**
 * Computes a tiny 2-hex-char checksum to guard against scan corruption or manual typos.
 */
function computeCrc2(input: string): string {
  let hash = 0x5a;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) & 0xff;
  }
  return hash.toString(16).toUpperCase().padStart(2, '0');
}

/**
 * Encodes a lineup submission into a compact ASCII string so the QR code has huge,
 * low-density squares that scan cleanly even on older phones or poor gym lighting.
 * Formats:
 * - Without team name: VL1|<CODE>|<6|4>|<SET>|<A|B>|<z1,z2,...>|<lib1,lib2>|<cap>|<CRC2>
 * - With team name:    VL1|<CODE>|<6|4>|<SET>|<A|B>|<z1,z2,...>|<lib1,lib2>|<cap>|<TEAM>|<CRC2>
 */
export function encodeLineupCompact(sub: {
  matchCode: string;
  mode: GameMode;
  setNumber: SetNumber;
  side: TeamSide;
  teamName?: string;
  positions: Record<number, number | null>;
  liberos: [number | null, number | null];
  captainNumber: number | null;
}): string {
  const code = normalizeMatchCode(sub.matchCode) || '0000X';
  const modeTag = sub.mode === '6x6' ? '6' : '4';
  const zones = getZoneIds(sub.mode)
    .map((z) => sub.positions[z] ?? 0)
    .join(',');
  const libs = [sub.liberos[0] ?? 0, sub.liberos[1] ?? 0].join(',');
  const cap = sub.captainNumber ?? 0;
  const cleanName = (sub.teamName || '').replace(/\|/g, ' ').trim().slice(0, 22);

  const core = cleanName
    ? `VL1|${code}|${modeTag}|${sub.setNumber}|${sub.side}|${zones}|${libs}|${cap}|${cleanName}`
    : `VL1|${code}|${modeTag}|${sub.setNumber}|${sub.side}|${zones}|${libs}|${cap}`;
  const crc = computeCrc2(core);
  return `${core}|${crc}`;
}

export function decodeLineupCompact(
  raw: string
): { ok: true; submission: LineupSubmission } | { ok: false; error: string } {
  const trimmed = raw.trim();
  const parts = trimmed.split('|');
  if ((parts.length !== 9 && parts.length !== 10) || parts[0] !== 'VL1') {
    return { ok: false, error: 'El código no corresponde a una alineación de SetBoard.' };
  }

  const hasTeamName = parts.length === 10;
  const [, rawCode, modeTag, rawSet, rawSide, rawZones, rawLibs, rawCap] = parts;
  const rawTeamName = hasTeamName ? parts[8].trim() : '';
  const crc = hasTeamName ? parts[9] : parts[8];

  const core = parts.slice(0, parts.length - 1).join('|');
  if (computeCrc2(core) !== crc.toUpperCase()) {
    return { ok: false, error: 'Código dañado o incompleto (error de verificación).' };
  }

  const mode: GameMode | null = modeTag === '6' ? '6x6' : modeTag === '4' ? '4x4' : null;
  if (!mode) {
    return { ok: false, error: 'Modalidad de juego no válida en el código.' };
  }

  const setNum = Number(rawSet) as SetNumber;
  if (![1, 2, 3, 4, 5].includes(setNum)) {
    return { ok: false, error: 'Número de set inválido.' };
  }

  if (rawSide !== 'A' && rawSide !== 'B') {
    return { ok: false, error: 'Equipo inválido (debe ser Local o Visitante).' };
  }

  const expectedZones = getZoneIds(mode);
  const zoneNums = rawZones.split(',').map((s) => Number(s));
  if (zoneNums.length !== expectedZones.length || zoneNums.some((n) => Number.isNaN(n))) {
    return { ok: false, error: 'Posiciones de pista corruptas.' };
  }

  const positions: Record<number, number | null> = {};
  expectedZones.forEach((z, idx) => {
    positions[z] = zoneNums[idx] > 0 ? zoneNums[idx] : null;
  });

  const libNums = rawLibs.split(',').map((s) => Number(s));
  if (libNums.length !== 2 || libNums.some((n) => Number.isNaN(n))) {
    return { ok: false, error: 'Datos de líberos inválidos.' };
  }
  const liberos: [number | null, number | null] = [
    libNums[0] > 0 ? libNums[0] : null,
    libNums[1] > 0 ? libNums[1] : null,
  ];

  const capNum = Number(rawCap);
  const captainNumber = !Number.isNaN(capNum) && capNum > 0 ? capNum : null;

  return {
    ok: true,
    submission: {
      id: crypto.randomUUID(),
      matchCode: normalizeMatchCode(rawCode),
      mode,
      setNumber: setNum,
      side: rawSide,
      teamName: rawTeamName || undefined,
      positions,
      liberos,
      captainNumber,
      submittedAt: Date.now(),
      channel: 'qr',
      status: 'received',
    },
  };
}

/**
 * Encodes a match invite for the referee's QR modal.
 */
export function encodeMatchInvite(match: {
  code: string;
  mode: GameMode;
  teamAName: string;
  teamBName: string;
}): string {
  const clean = (s: string) => s.replace(/\|/g, ' ').trim().slice(0, 22);
  const modeTag = match.mode === '6x6' ? '6' : '4';
  return `VM1|${normalizeMatchCode(match.code)}|${modeTag}|${clean(match.teamAName)}|${clean(match.teamBName)}`;
}

export function decodeMatchInvite(raw: string): {
  ok: true;
  code: string;
  mode?: GameMode;
  teamAName?: string;
  teamBName?: string;
} | { ok: false; error: string } {
  const trimmed = raw.trim();

  // Support VM1|CODE|6|TeamA|TeamB
  if (trimmed.startsWith('VM1|')) {
    const parts = trimmed.split('|');
    if (parts.length >= 3) {
      const code = normalizeMatchCode(parts[1]);
      if (code.length >= 4) {
        return {
          ok: true,
          code,
          mode: parts[2] === '4' ? '4x4' : '6x6',
          teamAName: parts[3] || undefined,
          teamBName: parts[4] || undefined,
        };
      }
    }
  }

  // Support direct app URL ?join=8775K&mode=6x6
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const u = new URL(trimmed);
      const join = u.searchParams.get('join');
      if (join) {
        const modeParam = u.searchParams.get('mode');
        return {
          ok: true,
          code: normalizeMatchCode(join),
          mode: modeParam === '4x4' ? '4x4' : '6x6',
        };
      }
    }
  } catch {
    // Ignore URL parse error
  }

  // Support plain 4-6 char match code
  const normalized = normalizeMatchCode(trimmed);
  if (normalized.length >= 4 && normalized.length <= 6 && /^[0-9A-Z]+$/.test(normalized)) {
    return { ok: true, code: normalized };
  }

  return { ok: false, error: 'No se reconoce un código de partido válido.' };
}

const ROLE_ORDER: PlayerRole[] = ['COL', 'OP', 'REC', 'CEN', 'LIB', 'UNI'];

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes a complete team roster into a compact shareable string (VT1|...|CRC2)
 * for offline QR scanning or URL sharing.
 */
export function encodeTeamCompact(team: TeamRoster): string {
  const cleanText = (s: string, maxLen: number) =>
    s.replace(/[|;:]/g, ' ').trim().slice(0, maxLen);

  const name = cleanText(team.name || 'Mi Equipo', 24) || 'Mi Equipo';
  const modeTag = team.mode === '4x4' ? '4' : '6';
  const hex = (team.color || '#dc2626').replace('#', '').slice(0, 6);
  const category = cleanText(team.category || '', 24);

  const playersStr = team.players
    .map((p) => {
      const roleIdx = Math.max(0, ROLE_ORDER.indexOf(p.role));
      const flags = `${p.isLibero ? 'L' : ''}${p.isCaptain ? 'C' : ''}`;
      return `${p.number}:${cleanText(p.name || `J${p.number}`, 16)}:${roleIdx}:${flags}`;
    })
    .join(';');

  const core = `VT1|${name}|${modeTag}|${hex}|${category}|${playersStr}`;
  const crc = computeCrc2(core);
  return `${core}|${crc}`;
}

export function encodeTeamShareUrl(team: TeamRoster, origin: string): string {
  const token = toBase64Url(encodeTeamCompact(team));
  return `${origin.replace(/\/+$/, '')}/?team=${token}`;
}

export function exportTeamFileJson(team: TeamRoster): string {
  return JSON.stringify(
    {
      version: 1,
      kind: 'setboard-team',
      exportedAt: Date.now(),
      team,
    },
    null,
    2
  );
}

export function decodeTeamShare(
  raw: string
): { ok: true; team: TeamRoster } | { ok: false; error: string } {
  let payload = raw.trim();
  if (!payload) {
    return { ok: false, error: 'El código o enlace del equipo está vacío.' };
  }

  // Support single-team JSON files
  if (payload.startsWith('{')) {
    try {
      const parsed = JSON.parse(payload) as {
        kind?: string;
        team?: Partial<TeamRoster>;
        teams?: Partial<TeamRoster>[];
        name?: string;
        players?: Player[];
        mode?: GameMode;
        color?: string;
        category?: string;
      };
      const rawTeam =
        parsed.team ||
        (Array.isArray(parsed.teams) && parsed.teams.length > 0 ? parsed.teams[0] : undefined) ||
        (parsed.name && Array.isArray(parsed.players) ? parsed : undefined);

      if (rawTeam && rawTeam.name) {
        const players: Player[] = Array.isArray(rawTeam.players)
          ? rawTeam.players
              .filter((p) => Number.isInteger(Number(p.number)) && Number(p.number) >= 1 && Number(p.number) <= 99)
              .map((p) => ({
                id: crypto.randomUUID(),
                number: Number(p.number),
                name: String(p.name || `Jugador ${p.number}`).slice(0, 24),
                role: ROLE_ORDER.includes(p.role) ? p.role : 'UNI',
                isLibero: Boolean(p.isLibero || p.role === 'LIB'),
                isCaptain: Boolean(p.isCaptain),
              }))
          : [];
        return {
          ok: true,
          team: {
            id: crypto.randomUUID(),
            name: String(rawTeam.name).trim().slice(0, 32),
            category: rawTeam.category ? String(rawTeam.category).trim() : undefined,
            mode: rawTeam.mode === '4x4' ? '4x4' : '6x6',
            color:
              typeof rawTeam.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawTeam.color)
                ? rawTeam.color
                : '#dc2626',
            players: players.sort((a, b) => a.number - b.number),
            updatedAt: Date.now(),
          },
        };
      }
      return { ok: false, error: 'El archivo JSON no contiene un equipo válido.' };
    } catch {
      return { ok: false, error: 'El archivo JSON no es válido.' };
    }
  }

  // Extract ?team=... if it's a URL
  if (payload.startsWith('http://') || payload.startsWith('https://')) {
    try {
      const u = new URL(payload);
      const param = u.searchParams.get('team');
      if (!param) {
        return { ok: false, error: 'El enlace no contiene ninguna plantilla de equipo.' };
      }
      payload = fromBase64Url(param.trim());
    } catch {
      return { ok: false, error: 'Enlace o token de equipo no válido.' };
    }
  } else if (!payload.startsWith('VT1|')) {
    // Allow raw base64url token pasted directly
    try {
      payload = fromBase64Url(payload);
    } catch {
      return { ok: false, error: 'Código de equipo no reconocido.' };
    }
  }

  const parts = payload.split('|');
  if (parts.length !== 7 || parts[0] !== 'VT1') {
    return { ok: false, error: 'El código no corresponde a una plantilla de equipo válida.' };
  }

  const [, name, modeTag, hex, category, playersStr, crc] = parts;
  const core = parts.slice(0, 6).join('|');
  if (computeCrc2(core) !== crc.toUpperCase()) {
    return { ok: false, error: 'Plantilla dañada o incompleta (error de verificación).' };
  }

  const mode: GameMode = modeTag === '4' ? '4x4' : '6x6';
  const color = /^[0-9a-fA-F]{6}$/.test(hex) ? `#${hex}` : '#dc2626';

  const players: Player[] = [];
  if (playersStr) {
    for (const entry of playersStr.split(';')) {
      if (!entry) continue;
      const [numStr, pName, roleStr, flags = ''] = entry.split(':');
      const num = Number(numStr);
      if (!Number.isInteger(num) || num < 1 || num > 99) {
        return { ok: false, error: 'Dorsal inválido en la plantilla recibida.' };
      }
      const roleIdx = Number(roleStr);
      const role: PlayerRole =
        roleIdx >= 0 && roleIdx < ROLE_ORDER.length ? ROLE_ORDER[roleIdx] : 'UNI';
      players.push({
        id: crypto.randomUUID(),
        number: num,
        name: pName || `Jugador ${num}`,
        role,
        isLibero: flags.includes('L'),
        isCaptain: flags.includes('C'),
      });
    }
  }

  return {
    ok: true,
    team: {
      id: crypto.randomUUID(),
      name: name || 'Equipo importado',
      category: category || undefined,
      mode,
      color,
      players: players.sort((a, b) => a.number - b.number),
      updatedAt: Date.now(),
    },
  };
}
