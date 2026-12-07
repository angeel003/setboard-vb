import type {
  GameMode,
  LineupSubmission,
  MatchSetState,
  PlayerRole,
  RefereeMatch,
  SavedLineupTemplate,
  SetNumber,
  TeamRoster,
} from '../types/volleyball';

export const SET_NUMBERS: SetNumber[] = [1, 2, 3, 4, 5];

export const ROMAN_ZONES: Record<number, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
  6: 'VI',
};

export const ROLE_LABELS: Record<PlayerRole, string> = {
  COL: 'Colocador/a',
  OP: 'Opuesto/a',
  REC: 'Receptor/a',
  CEN: 'Central',
  LIB: 'Líbero',
  UNI: 'Polivalente',
};

export const ROLE_BADGE_COLORS: Record<PlayerRole, string> = {
  COL: 'bg-sky-100 text-sky-800 border-sky-200',
  OP: 'bg-rose-100 text-rose-800 border-rose-200',
  REC: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CEN: 'bg-violet-100 text-violet-800 border-violet-200',
  LIB: 'bg-slate-900 text-amber-300 border-slate-700',
  UNI: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const TEAM_COLORS = [
  { name: 'Rojo', hex: '#dc2626' },
  { name: 'Azul', hex: '#2563eb' },
  { name: 'Esmeralda', hex: '#059669' },
  { name: 'Ámbar', hex: '#d97706' },
  { name: 'Morado', hex: '#7c3aed' },
  { name: 'Negro', hex: '#0f172a' },
];

export function getZoneCount(mode: GameMode): number {
  return mode === '6x6' ? 6 : 4;
}

export function getZoneIds(mode: GameMode): number[] {
  return mode === '6x6' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4];
}

/**
 * Court layout with NET at the TOP (coach / standard view)
 * or NET at the BOTTOM (mirrored top-court view for referee face-to-face mode).
 *
 * 4x4 Minivoley uses the authentic diamond ("rombo") layout:
 *   Net at top:    [3] / [4, 2] / [1]
 *   Net at bottom: [1] / [2, 4] / [3]
 */
export function getCourtGridRows(mode: GameMode, mirrored = false): number[][] {
  if (mode === '6x6') {
    if (mirrored) {
      return [
        [1, 6, 5], // back row at top
        [2, 3, 4], // front row near bottom net
      ];
    }
    return [
      [4, 3, 2], // front row near top net
      [5, 6, 1], // back row (1 = server)
    ];
  }

  if (mirrored) {
    return [
      [1],    // server / back center
      [2, 4], // flanks
      [3],    // center near bottom net
    ];
  }
  return [
    [3],    // center near top net
    [4, 2], // flanks
    [1],    // server / back center
  ];
}

export function createEmptyPositions(mode: GameMode): Record<number, number | null> {
  const pos: Record<number, number | null> = {};
  for (const z of getZoneIds(mode)) {
    pos[z] = null;
  }
  return pos;
}

/**
 * Clockwise volleyball rotation:
 * Winning serve moves Z2 -> Z1, Z3 -> Z2, ..., Z1 -> Z6 (or Z4 in 4x4).
 * Counter-clockwise ('ccw') undoes one rotation.
 */
export function rotatePositions(
  positions: Record<number, number | null>,
  mode: GameMode,
  direction: 'cw' | 'ccw' = 'cw'
): Record<number, number | null> {
  const count = getZoneCount(mode);
  const next: Record<number, number | null> = {};

  for (let z = 1; z <= count; z++) {
    if (direction === 'cw') {
      const sourceZone = z === count ? 1 : z + 1;
      next[z] = positions[sourceZone] ?? null;
    } else {
      const sourceZone = z === 1 ? count : z - 1;
      next[z] = positions[sourceZone] ?? null;
    }
  }
  return next;
}

export function applyRotationSteps(
  positions: Record<number, number | null>,
  mode: GameMode,
  steps: number
): Record<number, number | null> {
  const count = getZoneCount(mode);
  const normalized = ((steps % count) + count) % count;
  let current = { ...positions };
  for (let i = 0; i < normalized; i++) {
    current = rotatePositions(current, mode, 'cw');
  }
  return current;
}

export interface LineupValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface PreviousSetSnapshot {
  positions: Record<number, number | null>;
  liberos: [number | null, number | null];
}

export function detectRedesignatedLiberos(
  currentLiberos: [number | null, number | null],
  previousSets: PreviousSetSnapshot[] | undefined,
  mode: GameMode
): number[] {
  if (mode !== '6x6' || !previousSets || previousSets.length === 0) return [];
  const zones = getZoneIds(mode);
  const prevCourtNums = new Set<number>();
  for (const prev of previousSets) {
    for (const z of zones) {
      const n = prev.positions[z];
      if (n) prevCourtNums.add(n);
    }
  }
  return currentLiberos.filter(
    (lib): lib is number => lib !== null && lib !== undefined && prevCourtNums.has(lib)
  );
}

export function validateLineup(
  positions: Record<number, number | null>,
  liberos: [number | null, number | null],
  captainNumber: number | null,
  mode: GameMode,
  roster?: TeamRoster,
  previousSets?: PreviousSetSnapshot[]
): LineupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const zones = getZoneIds(mode);

  const courtNumbers: number[] = [];
  for (const z of zones) {
    const num = positions[z];
    if (num === null || num === undefined || Number.isNaN(num)) {
      errors.push(`Falta jugador en Zona ${ROMAN_ZONES[z]}`);
    } else {
      if (!Number.isInteger(num) || num < 1 || num > 99) {
        errors.push(`Dorsal inválido (${num}) en Zona ${ROMAN_ZONES[z]}`);
      } else {
        courtNumbers.push(num);
      }
    }
  }

  // Duplicate checks in court
  const seenCourt = new Set<number>();
  const duplicatesInCourt = new Set<number>();
  for (const n of courtNumbers) {
    if (seenCourt.has(n)) duplicatesInCourt.add(n);
    seenCourt.add(n);
  }
  for (const dup of duplicatesInCourt) {
    errors.push(`El dorsal #${dup} está repetido en pista`);
  }

  // Libero checks (only applies to 6x6; Minivoley 4x4 does not use liberos)
  const validLiberos =
    mode === '6x6'
      ? liberos.filter((n): n is number => n !== null && n !== undefined)
      : [];
  for (const lib of validLiberos) {
    if (!Number.isInteger(lib) || lib < 1 || lib > 99) {
      errors.push(`Dorsal de líbero inválido (#${lib})`);
    }
    if (seenCourt.has(lib)) {
      errors.push(`El dorsal #${lib} no puede estar en pista y como líbero a la vez`);
    }
  }

  if (validLiberos.length === 2 && validLiberos[0] === validLiberos[1]) {
    errors.push(`Los dos líberos tienen el mismo dorsal (#${validLiberos[0]})`);
  }

  if (roster) {
    for (const z of zones) {
      const num = positions[z];
      if (!num) continue;
      const player = roster.players.find((p) => p.number === num);
      if (player?.isLibero) {
        warnings.push(
          `#${num} (${player.name}) figura como Líbero habitual en la plantilla (permitido si juega hoy como jugador de campo).`
        );
      }
    }
  }

  // Cross-set FIVB/RFEVB rules (19.1.3 & 19.4)
  if (mode === '6x6' && previousSets && previousSets.length > 0) {
    const prevLiberoNums = new Set<number>();
    for (const prev of previousSets) {
      for (const l of prev.liberos) {
        if (l) prevLiberoNums.add(l);
      }
    }

    for (const n of courtNumbers) {
      if (prevLiberoNums.has(n)) {
        errors.push(
          `El dorsal #${n} actuó como Líbero en un set anterior y no puede pasar a jugador de campo en este partido (Regla 19.1.3).`
        );
      }
    }

    for (const lib of detectRedesignatedLiberos(liberos, previousSets, mode)) {
      warnings.push(
        `Re-designación de líbero (#${lib}, Regla 19.4): el líbero sustituido no podrá volver a jugar en este partido.`
      );
    }
  }

  if (captainNumber === null) {
    warnings.push('Opcional: marca un capitán en pista o plantilla.');
  } else {
    const allActive = new Set([...courtNumbers, ...validLiberos]);
    if (!allActive.has(captainNumber)) {
      warnings.push(`El capitán (#${captainNumber}) no figura entre los jugadores asignados.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// 32 unambiguous symbols (excludes 0, O, 1, I, L) -> 32^6 > 1.07 billion combinations
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function randomInt(max: number): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let val = 0;
    do {
      globalThis.crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % max;
  }
  return Math.floor(Math.random() * max);
}

export function generateMatchCode(existingCodes?: Iterable<string>): string {
  const taken = new Set<string>();
  if (existingCodes) {
    for (const c of existingCodes) {
      taken.add(c.toUpperCase());
    }
  }
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    }
    if (!taken.has(code)) return code;
  }
  let fallback = '';
  for (let i = 0; i < 6; i++) {
    fallback += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return fallback;
}

export function normalizeMatchCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
}

export function createEmptySets(): Record<SetNumber, MatchSetState> {
  return {
    1: { liveRotations: { A: 0, B: 0 }, servingSide: 'A' },
    2: { liveRotations: { A: 0, B: 0 }, servingSide: 'B' },
    3: { liveRotations: { A: 0, B: 0 }, servingSide: 'A' },
    4: { liveRotations: { A: 0, B: 0 }, servingSide: 'B' },
    5: { liveRotations: { A: 0, B: 0 }, servingSide: 'A' },
  };
}

export function createNewMatch(params: {
  teamAName: string;
  teamBName: string;
  mode: GameMode;
  category?: string;
  code?: string;
  existingCodes?: Iterable<string>;
}): RefereeMatch {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    code: params.code
      ? normalizeMatchCode(params.code)
      : generateMatchCode(params.existingCodes),
    mode: params.mode,
    teamAName: params.teamAName.trim() || 'Equipo Local',
    teamBName: params.teamBName.trim() || 'Equipo Visitante',
    category: params.category?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
    hideUntilBoth: false,
    swappedSides: false,
    sets: createEmptySets(),
  };
}

export function createDemoData(): {
  team: TeamRoster;
  rivalTeam: TeamRoster;
  template: SavedLineupTemplate;
  match: RefereeMatch;
} {
  const now = Date.now();

  const team: TeamRoster = {
    id: 'demo-team-local',
    name: 'CV Sierra Sur',
    category: '1ª División Autonómica',
    mode: '6x6',
    color: '#dc2626',
    updatedAt: now,
    players: [
      { id: 'p1', number: 7, name: 'Lucía G.', role: 'COL', isCaptain: true },
      { id: 'p2', number: 12, name: 'Marta R.', role: 'REC' },
      { id: 'p3', number: 4, name: 'Elena S.', role: 'CEN' },
      { id: 'p4', number: 9, name: 'Paula M.', role: 'OP' },
      { id: 'p5', number: 15, name: 'Carla D.', role: 'REC' },
      { id: 'p6', number: 2, name: 'Sofía V.', role: 'CEN' },
      { id: 'p7', number: 1, name: 'Andrea L.', role: 'LIB', isLibero: true },
      { id: 'p8', number: 18, name: 'Nerea P.', role: 'LIB', isLibero: true },
      { id: 'p9', number: 11, name: 'Irene T.', role: 'REC' },
      { id: 'p10', number: 14, name: 'Claudia B.', role: 'CEN' },
      { id: 'p11', number: 3, name: 'Alba F.', role: 'COL' },
    ],
  };

  const rivalTeam: TeamRoster = {
    id: 'demo-team-visitante',
    name: 'Atlético Levante VB',
    category: '1ª División Autonómica',
    mode: '6x6',
    color: '#2563eb',
    updatedAt: now,
    players: [
      { id: 'r1', number: 5, name: 'Valeria N.', role: 'COL', isCaptain: true },
      { id: 'r2', number: 8, name: 'Carmen O.', role: 'REC' },
      { id: 'r3', number: 10, name: 'Julia C.', role: 'CEN' },
      { id: 'r4', number: 16, name: 'Sara H.', role: 'OP' },
      { id: 'r5', number: 6, name: 'Ana K.', role: 'REC' },
      { id: 'r6', number: 21, name: 'Noa Z.', role: 'CEN' },
      { id: 'r7', number: 13, name: 'Vera M.', role: 'LIB', isLibero: true },
    ],
  };

  const template: SavedLineupTemplate = {
    id: 'demo-template-r1',
    name: 'Sexteto Base R1',
    mode: '6x6',
    teamId: team.id,
    positions: { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 },
    liberos: [1, 18],
    captainNumber: 7,
    updatedAt: now,
  };

  const match = createNewMatch({
    teamAName: 'CV Sierra Sur',
    teamBName: 'Atlético Levante VB',
    mode: '6x6',
    category: '1ª División · Demo',
    code: '8775K',
  });

  const subA: LineupSubmission = {
    id: 'demo-sub-a-1',
    matchCode: match.code,
    mode: '6x6',
    setNumber: 1,
    side: 'A',
    teamName: 'CV Sierra Sur',
    positions: { 1: 7, 2: 12, 3: 4, 4: 9, 5: 15, 6: 2 },
    liberos: [1, 18],
    captainNumber: 7,
    submittedAt: now - 120000,
    channel: 'local',
    status: 'received',
  };

  const subB: LineupSubmission = {
    id: 'demo-sub-b-1',
    matchCode: match.code,
    mode: '6x6',
    setNumber: 1,
    side: 'B',
    teamName: 'Atlético Levante VB',
    positions: { 1: 5, 2: 8, 3: 10, 4: 16, 5: 6, 6: 21 },
    liberos: [13, null],
    captainNumber: 5,
    submittedAt: now - 60000,
    channel: 'local',
    status: 'received',
  };

  match.sets[1] = {
    A: subA,
    B: subB,
    validated: false,
    liveRotations: { A: 0, B: 0 },
    servingSide: 'A',
  };

  return { team, rivalTeam, template, match };
}

export function formatTimeShort(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(ts: number): string {
  return new Date(ts).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
