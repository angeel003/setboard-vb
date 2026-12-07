import {
  AlertTriangle,
  ArrowUpDown,
  EyeOff,
  Keyboard,
  RotateCcw,
  RotateCw,
  ScanLine,
} from 'lucide-react';
import type { GameMode, LineupSubmission, TeamSide } from '../types/volleyball';
import {
  applyRotationSteps,
  getCourtGridRows,
  ROMAN_ZONES,
} from '../lib/volleyball';

export interface FullCourtTeamData {
  side: TeamSide;
  name: string;
  color: string;
  submission?: LineupSubmission;
  rotStep: number;
  isServing: boolean;
  hiddenForFairPlay: boolean;
  redesignatedLiberos: number[];
}

interface FullCourtBoardProps {
  mode: GameMode;
  topTeam: FullCourtTeamData;
  bottomTeam: FullCourtTeamData;
  validated?: boolean;
  onRotate: (side: TeamSide, delta: 1 | -1 | 0) => void;
  onToggleServe: (side: TeamSide) => void;
  onSwapSides: () => void;
  onScanQr: () => void;
  onQuickEntry: (side: TeamSide) => void;
}

const DIAMOND_COORDS_NORMAL: Record<number, { left: string; top: string }> = {
  3: { left: '50%', top: '21%' },
  4: { left: '21%', top: '50%' },
  2: { left: '79%', top: '50%' },
  1: { left: '50%', top: '79%' },
};

const DIAMOND_COORDS_MIRRORED: Record<number, { left: string; top: string }> = {
  1: { left: '50%', top: '21%' },
  2: { left: '21%', top: '50%' },
  4: { left: '79%', top: '50%' },
  3: { left: '50%', top: '79%' },
};

export function FullCourtBoard({
  mode,
  topTeam,
  bottomTeam,
  validated = false,
  onRotate,
  onToggleServe,
  onSwapSides,
  onScanQr,
  onQuickEntry,
}: FullCourtBoardProps) {
  const renderZoneToken = (
    zone: number,
    num: number | null,
    team: FullCourtTeamData,
    isDiamond = false
  ) => {
    const isCap =
      num !== null &&
      team.submission?.captainNumber !== null &&
      team.submission?.captainNumber === num;
    const isServerZone = zone === 1;

    return (
      <div
        key={`${team.side}-${zone}`}
        className={`relative flex flex-col items-center justify-center rounded-lg ${
          isDiamond ? 'h-[50px] w-[66px]' : 'min-h-[58px] p-1 sm:min-h-[64px]'
        }`}
      >
        <span className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-bold text-white/80">
          {ROMAN_ZONES[zone]}
        </span>

        {isServerZone && (
          <span
            className={`pointer-events-none absolute top-0.5 right-0.5 rounded px-1 py-0.5 text-[7px] font-bold uppercase ${
              team.isServing
                ? 'bg-emerald-500 text-white shadow-2xs'
                : 'bg-slate-950/30 text-white/95'
            }`}
          >
            {team.isServing ? 'Saca' : 'Saque'}
          </span>
        )}

        {num !== null ? (
          <div
            style={{ backgroundColor: team.color }}
            className="jersey-disc relative flex h-9 w-9 flex-col items-center justify-center rounded-full font-display text-lg font-extrabold text-white ring-2 ring-white sm:h-10 sm:w-10 sm:text-xl"
          >
            <span className="leading-none">{num}</span>
            {isCap && (
              <span
                title="Capitán en pista"
                className="mt-0.5 h-[2px] w-3.5 rounded-full bg-white"
              />
            )}
          </div>
        ) : (
          <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-dashed border-white/65 bg-white/15 text-xs font-semibold text-white/85">
            —
          </div>
        )}
      </div>
    );
  };

  const renderHalfCourt = (team: FullCourtTeamData, mirrored: boolean) => {
    if (team.hiddenForFairPlay && team.submission) {
      return (
        <div className="flex min-h-[132px] flex-col items-center justify-center p-4 text-center text-white">
          <EyeOff className="h-5 w-5 opacity-80" />
          <p className="mt-1.5 text-xs font-bold">
            Alineación de {team.name} recibida y oculta
          </p>
          <p className="text-[11px] text-white/80">
            Se mostrará al recibir la del rival.
          </p>
        </div>
      );
    }

    if (!team.submission) {
      return (
        <div className="flex min-h-[132px] flex-col items-center justify-center gap-2 p-4 text-center">
          <p className="text-xs font-bold text-white">
            Esperando alineación de {team.name}
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            <button
              type="button"
              onClick={onScanQr}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white active:scale-95"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>Escanear QR</span>
            </button>
            {!validated && (
              <button
                type="button"
                onClick={() => onQuickEntry(team.side)}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-900 shadow-xs active:scale-95"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Manual</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    const displayed = applyRotationSteps(
      team.submission.positions,
      mode,
      team.rotStep
    );
    const rows = getCourtGridRows(mode, mirrored);

    if (mode === '4x4') {
      const coords = mirrored ? DIAMOND_COORDS_MIRRORED : DIAMOND_COORDS_NORMAL;
      return (
        <div className="relative h-[152px] w-full sm:h-[168px]">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-40"
          >
            <polygon
              points="50,21 79,50 50,79 21,50"
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          </svg>
          {[1, 2, 3, 4].map((z) => (
            <div
              key={z}
              style={{ left: coords[z].left, top: coords[z].top }}
              className="absolute -translate-x-1/2 -translate-y-1/2"
            >
              {renderZoneToken(z, displayed[z] ?? null, team, true)}
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="p-1.5 sm:p-2">
        <div className="grid grid-cols-3 gap-1.5">
          {rows[0].map((z) => renderZoneToken(z, displayed[z] ?? null, team))}
        </div>
        <div className="relative my-1.5 border-t-2 border-white">
          <span className="pointer-events-none absolute -top-[2px] -left-2.5 w-2 border-t-2 border-dashed border-white/80" />
          <span className="pointer-events-none absolute -top-[2px] -right-2.5 w-2 border-t-2 border-dashed border-white/80" />
          <span className="absolute -top-2.5 right-1 rounded bg-[#E18B49] px-1 text-[8px] font-bold tracking-wider text-white/95 uppercase">
            3m
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {rows[1].map((z) => renderZoneToken(z, displayed[z] ?? null, team))}
        </div>
      </div>
    );
  };

  const renderTeamBar = (team: FullCourtTeamData) => {
    const libs = team.submission?.liberos.filter((n): n is number => n !== null) || [];
    return (
      <div className="surface-card rounded-xl px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: team.color }}
            />
            <span className="truncate text-xs font-bold text-slate-900 sm:text-sm">
              {team.name}
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              {team.side === 'A' ? 'LOCAL' : 'VISIT.'}
            </span>
            {mode === '6x6' && libs.length > 0 && (
              <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-display text-xs font-bold text-white">
                L {libs.map((l) => `#${l}`).join(' · ')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleServe(team.side)}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                team.isServing
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'border border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {team.isServing ? '● Saca' : 'Saque'}
            </button>
            {team.submission && !team.hiddenForFairPlay && (
              <>
                <span className="px-1 font-display text-sm font-extrabold text-slate-800">
                  R{team.rotStep + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onRotate(team.side, -1)}
                  aria-label="Deshacer rotación"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRotate(team.side, 1)}
                  aria-label="Rotar equipo"
                  className="flex h-7 items-center gap-1 rounded-lg bg-slate-900 px-2 text-[11px] font-semibold text-white active:scale-95"
                >
                  <RotateCw className="h-3 w-3" />
                  <span>Rotar</span>
                </button>
              </>
            )}
            {!validated && (
              <button
                type="button"
                onClick={() => onQuickEntry(team.side)}
                aria-label="Editar manualmente"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              >
                <Keyboard className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {team.redesignatedLiberos.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5 border-l-4 border-amber-500 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              Re-designación de líbero (
              {team.redesignatedLiberos.map((n) => `#${n}`).join(', ')} · Regla 19.4)
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-xl space-y-2 select-none">
      {renderTeamBar(topTeam)}

      <div className="court-freezone overflow-hidden rounded-2xl p-2.5 sm:p-3.5">
        <div className="court-surface relative overflow-visible rounded-sm">
          {renderHalfCourt(topTeam, true)}

          <div className="relative flex h-7 items-center justify-between court-net border-y-2 border-white px-3 text-white">
            <span className="net-antenna absolute top-0 bottom-0 left-0" />
            <span className="text-[10px] font-bold tracking-[0.22em] text-slate-200 uppercase">
              RED CENTRAL
            </span>
            <button
              type="button"
              onClick={onSwapSides}
              className="inline-flex items-center gap-1 rounded-md bg-slate-800/95 px-2 py-0.5 text-[10px] font-semibold text-slate-100 hover:bg-slate-700 active:scale-95"
            >
              <ArrowUpDown className="h-3 w-3" />
              <span>Invertir</span>
            </button>
            <span className="net-antenna absolute top-0 bottom-0 right-0" />
          </div>

          {renderHalfCourt(bottomTeam, false)}
        </div>
      </div>

      {renderTeamBar(bottomTeam)}
    </div>
  );
}
