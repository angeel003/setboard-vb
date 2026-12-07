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

const DIAMOND_COORDS_NORMAL: Record<number, { left: string; top: string }> = {
  3: { left: '50%', top: '20%' },
  4: { left: '21%', top: '50%' },
  2: { left: '79%', top: '50%' },
  1: { left: '50%', top: '81%' },
};

const DIAMOND_COORDS_MIRRORED: Record<number, { left: string; top: string }> = {
  1: { left: '50%', top: '20%' },
  2: { left: '21%', top: '50%' },
  4: { left: '79%', top: '50%' },
  3: { left: '50%', top: '81%' },
};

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
    <div className="relative flex h-5 items-center justify-center court-net border-y border-white/85">
      <span className="net-antenna absolute top-0 bottom-0 left-0" />
      <span className="rounded bg-slate-950/90 px-2 py-0.5 text-[9px] font-bold tracking-[0.28em] text-slate-200 uppercase">
        RED
      </span>
      <span className="net-antenna absolute top-0 bottom-0 right-0" />
    </div>
  );

  const renderZoneToken = (zone: number, isDiamond = false) => {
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
        className={`group relative flex flex-col items-center justify-center rounded-xl transition-all duration-150 ${
          isDiamond
            ? compact
              ? 'h-[58px] w-[72px]'
              : 'h-[68px] w-[84px]'
            : compact
              ? 'min-h-[64px] p-1'
              : 'min-h-[82px] p-1.5 sm:min-h-[90px]'
        } ${
          readOnly
            ? 'cursor-default'
            : 'cursor-pointer active:scale-95 hover:bg-black/5'
        } ${
          isSelected
            ? 'bg-slate-950/20 ring-2 ring-white shadow-inner'
            : isDragTarget
              ? 'bg-emerald-500/25 ring-2 ring-white'
              : ''
        }`}
      >
        {/* Roman Zone label */}
        <span
          className={`pointer-events-none absolute font-bold text-white/80 ${
            isDiamond
              ? 'top-0.5 left-1 text-[9px]'
              : compact
                ? 'top-1 left-1.5 text-[10px]'
                : 'top-1 left-1.5 text-[11px]'
          }`}
        >
          {ROMAN_ZONES[zone]}
        </span>

        {/* Server indicator on Zone I */}
        {isServerZone && (
          <span
            title="Zona de saque (I)"
            className={`pointer-events-none absolute rounded px-1 py-0.5 text-[8px] font-bold tracking-wide uppercase ${
              isDiamond ? 'top-0.5 right-0.5' : 'top-1 right-1'
            } ${
              isServing
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-slate-950/30 text-white/95'
            }`}
          >
            {isServing ? 'Saca' : 'Saque'}
          </span>
        )}

        {num !== null ? (
          <div className="flex flex-col items-center gap-0.5">
            <div
              style={{ backgroundColor: teamColor }}
              className={`jersey-disc relative flex flex-col items-center justify-center rounded-full font-display font-extrabold text-white ring-2 ring-white transition-transform duration-150 ${
                compact || isDiamond
                  ? 'h-10 w-10 text-xl'
                  : 'h-12 w-12 text-2xl sm:h-[52px] sm:w-[52px] sm:text-[26px]'
              } ${isSelected ? 'scale-105 ring-slate-950' : ''}`}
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
                className={`max-w-[74px] truncate rounded-md bg-slate-950/75 px-1.5 py-0.5 font-semibold text-white backdrop-blur-xs ${
                  compact || isDiamond ? 'text-[9px]' : 'text-[10px]'
                }`}
              >
                {player.name.split(' ')[0]}
              </span>
            )}
          </div>
        ) : (
          <div
            className={`flex items-center justify-center rounded-full border-2 border-dashed border-white/75 bg-white/15 text-white/90 transition group-hover:bg-white/25 ${
              compact || isDiamond
                ? 'h-10 w-10 text-sm'
                : 'h-12 w-12 text-base sm:h-[52px] sm:w-[52px]'
            }`}
          >
            <span className="font-semibold">{readOnly ? '—' : '+'}</span>
          </div>
        )}
      </button>
    );
  };

  const diamondCoords = mirrored ? DIAMOND_COORDS_MIRRORED : DIAMOND_COORDS_NORMAL;

  return (
    <div className="w-full select-none">
      {teamLabel && (
        <div className="mb-1.5 flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full ring-2 ring-white shadow-2xs"
              style={{ backgroundColor: teamColor }}
            />
            <span className="text-xs font-extrabold tracking-wide text-slate-800 uppercase">
              {teamLabel}
            </span>
          </div>
          {captainNumber && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-700 shadow-2xs">
              <span className="font-extrabold underline decoration-2">C</span>
              <span>#{captainNumber}</span>
            </span>
          )}
        </div>
      )}

      {/* Taraflex 2.0 Court */}
      <div className="court-freezone relative overflow-hidden rounded-2xl p-2.5 sm:p-3.5">
        <div className="court-surface relative overflow-visible rounded-sm">
          {!mirrored && <NetStrip />}

          {mode === '6x6' ? (
            <div className="relative p-1.5 sm:p-2">
              <div className="grid grid-cols-3 gap-1.5">
                {rows[0].map((z) => renderZoneToken(z))}
              </div>
              {/* Solid 3m line + authentic dashed free-zone extensions */}
              <div className="relative my-2 border-t-2 border-white">
                <span className="pointer-events-none absolute -top-[2px] -left-2.5 w-2 border-t-2 border-dashed border-white/80" />
                <span className="pointer-events-none absolute -top-[2px] -right-2.5 w-2 border-t-2 border-dashed border-white/80" />
                <span className="absolute -top-2.5 right-1.5 rounded bg-[#E18B49] px-1 text-[9px] font-bold tracking-wider text-white/95 uppercase">
                  3m
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {rows[1].map((z) => renderZoneToken(z))}
              </div>
            </div>
          ) : (
            /* Compact 4x4 Diamond (Rombo) */
            <div
              className={`relative w-full ${
                compact ? 'h-[164px]' : 'h-[196px] sm:h-[214px]'
              }`}
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-40"
              >
                <polygon
                  points="50,20 79,50 50,81 21,50"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
              </svg>
              {[1, 2, 3, 4].map((z) => (
                <div
                  key={z}
                  style={{
                    left: diamondCoords[z].left,
                    top: diamondCoords[z].top,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                >
                  {renderZoneToken(z, true)}
                </div>
              ))}
            </div>
          )}

          {mirrored && <NetStrip />}
        </div>
      </div>

      {/* Liberos Bar (6x6 only) */}
      {showLiberos && mode === '6x6' && (
        <div className="surface-card mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2">
          <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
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
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'border border-dashed border-slate-300 bg-slate-50 text-slate-500 hover:bg-slate-100'
                  } ${isSel ? 'ring-2 ring-[#1E4F80] ring-offset-1' : ''}`}
                >
                  <span className="font-display text-sm">
                    {libNum !== null ? `#${libNum}` : `L${slot + 1} +`}
                  </span>
                  {libPlayer?.name && (
                    <span className="max-w-[68px] truncate text-[11px] font-medium text-slate-300">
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
