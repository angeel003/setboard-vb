export type GameMode = '6x6' | '4x4';
export type TeamSide = 'A' | 'B';
export type SetNumber = 1 | 2 | 3 | 4 | 5;
export type PlayerRole = 'COL' | 'OP' | 'REC' | 'CEN' | 'LIB' | 'UNI';
export type SubmissionChannel = 'online' | 'qr' | 'manual' | 'local';
export type SubmissionStatus = 'pending' | 'sent' | 'received' | 'validated';

export interface Player {
  id: string;
  number: number;
  name: string;
  role: PlayerRole;
  isLibero?: boolean;
  isCaptain?: boolean;
}

export interface TeamRoster {
  id: string;
  name: string;
  category?: string;
  mode: GameMode;
  color: string;
  players: Player[];
  updatedAt: number;
}

export interface LineupDraftSetSnapshot {
  positions: Record<number, number | null>;
  liberos: [number | null, number | null];
  captainNumber: number | null;
}

export interface LineupDraft {
  id: string; // e.g. "active"
  matchCode: string;
  mode: GameMode;
  setNumber: SetNumber;
  side: TeamSide;
  teamId?: string;
  teamName?: string;
  positions: Record<number, number | null>;
  liberos: [number | null, number | null];
  captainNumber: number | null;
  setHistory?: Partial<Record<SetNumber, LineupDraftSetSnapshot>>;
  updatedAt: number;
}

export interface LineupSubmission {
  id: string;
  matchCode: string;
  mode: GameMode;
  setNumber: SetNumber;
  side: TeamSide;
  teamName?: string;
  positions: Record<number, number | null>;
  liberos: [number | null, number | null];
  captainNumber: number | null;
  submittedAt: number;
  channel: SubmissionChannel;
  status: SubmissionStatus;
}

export interface SavedLineupTemplate {
  id: string;
  name: string;
  mode: GameMode;
  teamId?: string;
  positions: Record<number, number | null>;
  liberos: [number | null, number | null];
  captainNumber: number | null;
  updatedAt: number;
}

export interface MatchSetState {
  A?: LineupSubmission;
  B?: LineupSubmission;
  validated?: boolean;
  validatedAt?: number;
  revealed?: boolean;
  liveRotations: {
    A: number; // 0..5 for 6x6 or 0..3 for 4x4 (0 = R1 initial)
    B: number;
  };
  servingSide?: TeamSide;
}

export interface RefereeMatch {
  id: string;
  code: string;
  mode: GameMode;
  teamAName: string;
  teamBName: string;
  category?: string;
  createdAt: number;
  updatedAt: number;
  hideUntilBoth: boolean;
  swappedSides: boolean;
  sets: Record<SetNumber, MatchSetState>;
}

export interface OutboxItem {
  id: string;
  submission: LineupSubmission;
  attempts: number;
  lastAttemptAt?: number;
}
