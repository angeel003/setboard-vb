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
    colClass = ''
  ) => {
    const isCap =
      num !== null &&
      team.submission?.captainNumber !== null &&
      team.submission?.captainNumber === num;
    const isServerZone = zone === 1;

    return (
      <div
        key={`${team.side}-${zone}`}
        className={`relative flex min-h-[58px] flex-col items-center justify-center rounded-lg p-1 sm:min-h-[66px] ${colClass}`}
      >
        <span className="pointer-events-none absolute top-1 left-1.5 text-[10px] font-bold text-white/75">
          {ROMAN_ZONES[zone]}
        </span>

        {isServerZone && (
          <span
            className={`pointer-events-none absolute top-1 right-1 rounded px-1.5 py-0.5 text-[8px] font-bold uppercase ${
              team.isServing
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-zinc-950/25 text-white/90'
            }`}
          >
            {team.isServing ? 'Saca' : 'Saque'}
          </span>
        )}

        {num !== null ? (
          <div
            style={{ backgroundColor: team.color }}
            className="relative flex h-10 w-10 flex-col items-center justify-center rounded-full text-base font-extrabold tabular-nums text-white shadow-md ring-2 ring-white sm:h-11 sm:w-11 sm:text-lg"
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
          <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-white/65 bg-white/15 text-xs font-semibold text-white/80">
            —
          </div>
        )}
      </div>
    );
  };

  const renderHalfCourt = (team: FullCourtTeamData, mirrored: boolean) => {
    if (team.hiddenForFairPlay && team.submission) {
      return (
        <div className="flex min-h-[144px] flex-col items-center justify-center p-4 text-center text-white">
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
        <div className="flex min-h-[144px] flex-col items-center justify-center gap-2 p-4 text-center">
          <p className="text-xs font-bold text-white">
            Esperando alineación de {team.name}
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            <button
              type="button"
              onClick={onScanQr}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-white active:scale-95"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>Escanear QR</span>
            </button>
            {!validated && (
              <button
                type="button"
                onClick={() => onQuickEntry(team.side)}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-900 shadow-xs active:scale-95"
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
      return (
        <div className="relative space-y-1 p-1.5 sm:p-2">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
          >
            <polygon
              points="50,16 84,50 50,84 16,50"
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          </svg>
          {rows.map((row, rIdx) => (
            <div key={rIdx} className="relative z-10 grid grid-cols-3 gap-1.5">
              {row.length === 1
                ? renderZoneToken(row[0], displayed[row[0]] ?? null, team, 'col-start-2')
                : row.map((z, idx) =>
                    renderZoneToken(
                      z,
                      displayed[z] ?? null,
                      team,
                      idx === 0 ? 'col-start-1' : 'col-start-3'
                    )
                  )}
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="p-1.5 sm:p-2">
        <div className="grid grid-cols-3 gap-1.5">
          {rows[0].map((z) =>
            renderZoneToken(z, displayed[z] ?? null, team)
          )}
        </div>
        <div className="relative my-1.5 border-t-2 border-white">
          <span className="absolute -top-2.5 right-1 bg-[#E59A5C] px-1 text-[8px] font-bold tracking-wider text-white/90 uppercase">
            3m
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {rows[1].map((z) =>
            renderZoneToken(z, displayed[z] ?? null, team)
          )}
        </div>
      </div>
    );
  };

  const renderTeamBar = (team: FullCourtTeamData) => {
    const libs = team.submission?.liberos.filter((n): n is number => n !== null) || [];
    return (
      <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: team.color }}
            />
            <span className="truncate text-xs font-bold text-zinc-900 sm:text-sm">
              {team.name}
            </span>
            <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600">
              {team.side === 'A' ? 'LOCAL' : 'VISIT.'}
            </span>
            {mode === '6x6' && libs.length > 0 && (
              <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                L {libs.map((l) => `#${l}`).join(' · ')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleServe(team.side)}
              className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                team.isServing
                  ? 'bg-emerald-600 text-white'
                  : 'border border-zinc-200 bg-zinc-50 text-zinc-600'
              }`}
            >
              {team.isServing ? '● Saca' : 'Saque'}
            </button>
            {team.submission && !team.hiddenForFairPlay && (
              <>
                <span className="px-1 text-[11px] font-extrabold tabular-nums text-zinc-800">
                  R{team.rotStep + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onRotate(team.side, -1)}
                  aria-label="Deshacer rotación"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRotate(team.side, 1)}
                  aria-label="Rotar equipo"
                  className="flex h-7 items-center gap-1 rounded-lg bg-zinc-900 px-2 text-[11px] font-semibold text-white active:scale-95"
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
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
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

      <div className="court-freezone overflow-hidden rounded-2xl p-2.5 shadow-sm sm:p-3.5">
        <div className="court-surface overflow-hidden rounded-sm">
          {renderHalfCourt(topTeam, true)}

          <div className="relative flex h-7 items-center justify-between court-net border-y-2 border-white px-3 text-white">
            <span className="net-antenna absolute top-0 bottom-0 left-0" />
            <span className="text-[10px] font-bold tracking-[0.22em] text-zinc-200 uppercase">
              RED CENTRAL
            </span>
            <button
              type="button"
              onClick={onSwapSides}
              className="inline-flex items-center gap-1 rounded bg-zinc-800/90 px-2 py-0.5 text-[10px] font-semibold text-zinc-100 hover:bg-zinc-700 active:scale-95"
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
