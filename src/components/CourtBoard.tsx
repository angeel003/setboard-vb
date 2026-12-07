import { useState } from 'react';
import type { GameMode, Player } from '../types/volleyball';
import { getCourtGridRows, ROMAN_ZONES } from '../lib/volleyball';

interface CourtBoardProps {
  mode: GameMode;
  positions: Record<number, number | null>;
  liberos?: [number | null, number | null];
  captainNumber?: number | null;
  players?: Player[];
  teamColor?: string;
  teamLabel?: string;
  selectedZone?: number | null;
  selectedLiberoSlot?: 0 | 1 | null;
  mirrored?: boolean;
  isServing?: boolean;
  readOnly?: boolean;
  compact?: boolean;
  showLiberos?: boolean;
  onZoneClick?: (zone: number) => void;
  onLiberoClick?: (slot: 0 | 1) => void;
  onDropPlayerOnZone?: (zone: number, jerseyNumber: number) => void;
  onSwapZones?: (fromZone: number, toZone: number) => void;
}

export function CourtBoard({
  mode,
  positions,
  liberos = [null, null],
  captainNumber = null,
  players = [],
  teamColor = '#dc2626',
  teamLabel,
  selectedZone = null,
  selectedLiberoSlot = null,
  mirrored = false,
  isServing = false,
  readOnly = false,
  compact = false,
  showLiberos = true,
  onZoneClick,
  onLiberoClick,
  onDropPlayerOnZone,
  onSwapZones,
}: CourtBoardProps) {
  const [dragOverZone, setDragOverZone] = useState<number | null>(null);
  const rows = getCourtGridRows(mode, mirrored);

  const getPlayerByNumber = (num: number | null | undefined) => {
    if (!num) return undefined;
    return players.find((p) => p.number === num);
  };

  const handleDragStartZone = (e: React.DragEvent, zone: number, num: number | null) => {
    if (readOnly || !num) return;
    e.dataTransfer.setData('application/voley-zone', String(zone));
    e.dataTransfer.setData('application/voley-jersey', String(num));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropZone = (e: React.DragEvent, targetZone: number) => {
    if (readOnly) return;
    e.preventDefault();
    setDragOverZone(null);

    const fromZoneRaw = e.dataTransfer.getData('application/voley-zone');
    if (fromZoneRaw) {
      const fromZone = Number(fromZoneRaw);
      if (fromZone && fromZone !== targetZone) {
        onSwapZones?.(fromZone, targetZone);
      }
      return;
    }

    const jerseyRaw = e.dataTransfer.getData('application/voley-jersey');
    if (jerseyRaw) {
      const jersey = Number(jerseyRaw);
      if (jersey > 0) {
        onDropPlayerOnZone?.(targetZone, jersey);
      }
    }
  };

  const NetStrip = () => (
    <div className="relative flex h-5 items-center justify-center court-net border-y border-white/80">
      <span className="net-antenna absolute top-0 bottom-0 left-0" />
      <span className="rounded bg-zinc-950/90 px-2 py-0.5 text-[9px] font-bold tracking-[0.26em] text-zinc-200 uppercase">
        RED
      </span>
      <span className="net-antenna absolute top-0 bottom-0 right-0" />
    </div>
  );

  const renderZoneCell = (zone: number, colClass = '') => {
    const num = positions[zone] ?? null;
    const player = getPlayerByNumber(num);
    const isSelected = selectedZone === zone;
    const isCap = num !== null && captainNumber !== null && num === captainNumber;
    const isServerZone = zone === 1;
    const isDragTarget = dragOverZone === zone;

    return (
      <button
        key={zone}
        type="button"
        disabled={readOnly && !onZoneClick}
        draggable={!readOnly && num !== null}
        onDragStart={(e) => handleDragStartZone(e, zone, num)}
        onDragOver={(e) => {
          if (readOnly) return;
          e.preventDefault();
          setDragOverZone(zone);
        }}
        onDragLeave={() => setDragOverZone(null)}
        onDrop={(e) => handleDropZone(e, zone)}
        onClick={() => onZoneClick?.(zone)}
        className={`group relative flex flex-col items-center justify-center rounded-lg transition-all duration-150 ${colClass} ${
          compact ? 'min-h-[62px] p-1' : 'min-h-[82px] p-1.5 sm:min-h-[90px]'
        } ${
          readOnly
            ? 'cursor-default'
            : 'cursor-pointer active:scale-95 hover:bg-black/5'
        } ${
          isSelected
            ? 'bg-zinc-950/15 ring-2 ring-white shadow-inner'
            : isDragTarget
              ? 'bg-emerald-500/25 ring-2 ring-white'
              : ''
        }`}
      >
        <span
          className={`pointer-events-none absolute top-1 left-1.5 font-bold ${
            compact ? 'text-[10px]' : 'text-[11px]'
          } text-white/75`}
        >
          {ROMAN_ZONES[zone]}
        </span>

        {isServerZone && (
          <span
            title="Zona de saque (I)"
            className={`pointer-events-none absolute top-1 right-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase ${
              isServing
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-zinc-950/25 text-white/90'
            }`}
          >
            {isServing ? 'Saca' : 'Saque'}
          </span>
        )}

        {num !== null ? (
          <div className="flex flex-col items-center gap-0.5">
            <div
              style={{ backgroundColor: teamColor }}
              className={`relative flex flex-col items-center justify-center rounded-full font-extrabold tabular-nums text-white shadow-md ring-2 ring-white transition-transform duration-150 ${
                compact ? 'h-10 w-10 text-base' : 'h-12 w-12 text-lg sm:h-13 sm:w-13 sm:text-xl'
              } ${isSelected ? 'scale-105 ring-zinc-950' : ''}`}
            >
              <span className="leading-none">{num}</span>
              {isCap && (
                <span
                  title="Capitán en pista"
                  className="mt-0.5 h-[2.5px] w-4 rounded-full bg-white"
                />
              )}
            </div>
            {player?.name && (
              <span
                className={`max-w-[74px] truncate rounded bg-zinc-950/75 px-1.5 py-0.5 font-semibold text-white ${
                  compact ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                {player.name.split(' ')[0]}
              </span>
            )}
          </div>
        ) : (
          <div
            className={`flex items-center justify-center rounded-full border-2 border-dashed border-white/70 bg-white/15 text-white/85 ${
              compact ? 'h-10 w-10 text-xs' : 'h-12 w-12 text-sm sm:h-13 sm:w-13'
            }`}
          >
            <span className="font-semibold">{readOnly ? '—' : '+'}</span>
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="w-full select-none">
      {teamLabel && (
        <div className="mb-1.5 flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: teamColor }}
            />
            <span className="text-xs font-bold tracking-wide text-zinc-800 uppercase">
              {teamLabel}
            </span>
          </div>
          {captainNumber && (
            <span className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-700">
              <span className="font-bold underline decoration-2">C</span>
              <span>#{captainNumber}</span>
            </span>
          )}
        </div>
      )}

      {/* Olympic Taraflex Court: blue free-zone + matte terracotta court + crisp white lines */}
      <div className="court-freezone overflow-hidden rounded-2xl p-2.5 shadow-sm sm:p-3.5">
        <div className="court-surface overflow-hidden rounded-sm">
          {!mirrored && <NetStrip />}

          <div className="relative p-1.5 sm:p-2">
            {mode === '6x6' ? (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {rows[0].map((z) => renderZoneCell(z))}
                </div>
                <div className="relative my-2 border-t-2 border-white">
                  <span className="absolute -top-2.5 right-1 bg-[#E59A5C] px-1 text-[9px] font-bold tracking-wider text-white/90 uppercase">
                    3m
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {rows[1].map((z) => renderZoneCell(z))}
                </div>
              </>
            ) : (
              <div className="relative space-y-1">
                {/* Subtle diamond guide lines */}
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
                      ? renderZoneCell(row[0], 'col-start-2')
                      : row.map((z, idx) =>
                          renderZoneCell(z, idx === 0 ? 'col-start-1' : 'col-start-3')
                        )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {mirrored && <NetStrip />}
        </div>
      </div>

      {/* Liberos Bar (6x6 only) */}
      {showLiberos && mode === '6x6' && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2">
          <span className="text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
            Líberos
          </span>
          <div className="flex items-center gap-2">
            {([0, 1] as const).map((slot) => {
              const libNum = liberos[slot];
              const libPlayer = getPlayerByNumber(libNum);
              const isSel = selectedLiberoSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  disabled={readOnly}
                  onClick={() => onLiberoClick?.(slot)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums transition ${
                    readOnly ? 'cursor-default' : 'cursor-pointer active:scale-95'
                  } ${
                    libNum !== null
                      ? 'bg-zinc-900 text-white'
                      : 'border border-dashed border-zinc-300 bg-zinc-50 text-zinc-500'
                  } ${isSel ? 'ring-2 ring-sky-600 ring-offset-1' : ''}`}
                >
                  <span>{libNum !== null ? `#${libNum}` : `L${slot + 1} +`}</span>
                  {libPlayer?.name && (
                    <span className="max-w-[68px] truncate text-[11px] font-medium text-zinc-300">
                      {libPlayer.name.split(' ')[0]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
