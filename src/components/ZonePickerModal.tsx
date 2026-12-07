import { useEffect, useState } from 'react';
import { Check, Delete, Trash2, Users, X } from 'lucide-react';
import type { GameMode, Player } from '../types/volleyball';
import {
  getZoneIds,
  ROLE_BADGE_COLORS,
  ROLE_LABELS,
  ROMAN_ZONES,
} from '../lib/volleyball';
import { useLockBodyScroll } from '../lib/useLockBodyScroll';

interface ZonePickerModalProps {
  open: boolean;
  title: string;
  mode: GameMode;
  targetKind: 'zone' | 'libero';
  targetZone?: number;
  initialNumber: number | null;
  usedNumbers: number[];
  players: Player[];
  teamColor: string;
  positions: Record<number, number | null>;
  liberos: [number | null, number | null];
  isCaptain?: boolean;
  allowCaptainToggle?: boolean;
  onSelectNumber: (number: number | null, makeCaptain?: boolean) => void;
  onClose: () => void;
}

export function ZonePickerModal({
  open,
  title,
  mode,
  targetKind,
  targetZone,
  initialNumber,
  usedNumbers,
  players,
  teamColor,
  positions,
  liberos,
  isCaptain = false,
  allowCaptainToggle = true,
  onSelectNumber,
  onClose,
}: ZonePickerModalProps) {
  const hasPlayers = players.length > 0;
  const [tab, setTab] = useState<'roster' | 'keypad'>(
    hasPlayers ? 'roster' : 'keypad'
  );
  const [digits, setDigits] = useState('');
  const [captain, setCaptain] = useState(isCaptain);

  useLockBodyScroll(open);

  useEffect(() => {
    if (!open) return;
    setTab(players.length > 0 ? 'roster' : 'keypad');
    setDigits(initialNumber ? String(initialNumber) : '');
    setCaptain(isCaptain);
  }, [open, initialNumber, isCaptain, players.length]);

  if (!open) return null;

  const parsed = digits ? Number(digits) : null;
  const isDuplicate = parsed !== null && usedNumbers.includes(parsed);
  const isValid =
    parsed === null || (parsed >= 1 && parsed <= 99 && !isDuplicate);

  const pressDigit = (d: string) => {
    setDigits((prev) => {
      if (prev.length >= 2) return prev;
      if (prev === '' && d === '0') return '';
      return prev + d;
    });
  };

  const getPlayerLocation = (num: number): string | null => {
    for (const z of getZoneIds(mode)) {
      if (positions[z] === num) {
        if (targetKind === 'zone' && targetZone === z) return 'Actual';
        return `Zona ${ROMAN_ZONES[z]}`;
      }
    }
    if (mode === '6x6') {
      if (liberos[0] === num) return 'L1';
      if (liberos[1] === num) return 'L2';
    }
    return null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden overscroll-none touch-none bg-slate-950/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl touch-auto sm:rounded-2xl safe-pb"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">{title}</h3>
            <p className="text-xs text-zinc-500">
              {hasPlayers
                ? 'Selecciona un jugador de la plantilla o escribe el dorsal'
                : 'Introduce dorsal del jugador (1–99)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Switcher when roster exists */}
        {hasPlayers && (
          <div className="px-4 pt-3">
            <div className="grid grid-cols-2 rounded-xl border border-zinc-200 bg-zinc-100 p-0.5">
              <button
                type="button"
                onClick={() => setTab('roster')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                  tab === 'roster'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-600'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Plantilla ({players.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('keypad')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  tab === 'keypad'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-600'
                }`}
              >
                Teclado numérico
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4">
          {tab === 'roster' && hasPlayers ? (
            <div className="space-y-2">
              {players.map((p) => {
                const loc = getPlayerLocation(p.number);
                const isCurrent = loc === 'Actual';

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectNumber(
                        p.number,
                        allowCaptainToggle
                          ? captain || Boolean(p.isCaptain && initialNumber === null)
                          : undefined
                      );
                      onClose();
                    }}
                    className={`flex w-full items-center gap-3.5 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                      isCurrent
                        ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900'
                        : loc
                          ? 'border-zinc-200 bg-zinc-50/70 hover:border-zinc-400'
                          : 'border-zinc-200 bg-white hover:border-zinc-900'
                    }`}
                  >
                    {/* Large circle jersey number on the left */}
                    <div
                      style={{
                        backgroundColor: p.isLibero ? '#0f172a' : teamColor,
                      }}
                      className="jersey-disc flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full font-display text-2xl font-extrabold text-white ring-2 ring-white"
                    >
                      <span className="leading-none">{p.number}</span>
                      {p.isCaptain && (
                        <span className="mt-0.5 h-[2px] w-4 rounded-full bg-white" />
                      )}
                    </div>

                    {/* Player Name & Position */}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-zinc-900">
                        {p.name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                            ROLE_BADGE_COLORS[p.role]
                          }`}
                        >
                          {p.role}
                        </span>
                        <span className="truncate text-xs text-zinc-500">
                          {ROLE_LABELS[p.role]}
                        </span>
                      </div>
                    </div>

                    {/* Location badge */}
                    {loc && (
                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold ${
                          isCurrent
                            ? 'bg-zinc-900 text-white'
                            : 'border border-zinc-200 bg-white text-zinc-600'
                        }`}
                      >
                        {loc}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Quick Captain / Clear footer inside roster view */}
              {initialNumber !== null && (
                <div className="mt-3 flex gap-2 border-t border-zinc-100 pt-3">
                  {allowCaptainToggle && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNumber(initialNumber, !isCaptain);
                        onClose();
                      }}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                        isCaptain
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700'
                      }`}
                    >
                      <span className="font-bold underline decoration-2">C</span>
                      <span>{isCaptain ? 'Quitar Capitán' : 'Hacer Capitán'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectNumber(null, false);
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Vaciar</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div
                className={`mb-2 flex items-center justify-between rounded-xl border px-4 py-2.5 ${
                  isDuplicate
                    ? 'border-rose-400 bg-rose-50'
                    : 'border-zinc-200 bg-zinc-50'
                }`}
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Dorsal
                </span>
                <span
                  className={`font-display text-3xl font-extrabold tracking-tight ${
                    isDuplicate ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  {digits || '—'}
                </span>
              </div>

              {isDuplicate && (
                <p className="mb-2.5 border-l-4 border-rose-600 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800">
                  El dorsal #{parsed} ya está asignado en esta alineación.
                </p>
              )}

              {allowCaptainToggle && (
                <button
                  type="button"
                  onClick={() => setCaptain((c) => !c)}
                  className={`mb-3 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    captain
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <span className="inline-flex flex-col items-center leading-none font-extrabold">
                    <span className="text-[11px]">C</span>
                    <span
                      className={`mt-0.5 h-[2px] w-3 ${
                        captain ? 'bg-amber-400' : 'bg-zinc-400'
                      }`}
                    />
                  </span>
                  <span>
                    {captain ? 'Capitán en pista (activo)' : 'Marcar como Capitán en pista'}
                  </span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => pressDigit(d)}
                    className="h-12 rounded-xl border border-zinc-200 bg-white text-xl font-bold tabular-nums text-zinc-900 transition hover:bg-zinc-50 active:scale-95"
                  >
                    {d}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    onSelectNumber(null, false);
                    onClose();
                  }}
                  className="flex h-12 items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Vaciar</span>
                </button>

                <button
                  type="button"
                  onClick={() => pressDigit('0')}
                  className="h-12 rounded-xl border border-zinc-200 bg-white text-xl font-bold tabular-nums text-zinc-900 transition hover:bg-zinc-50 active:scale-95"
                >
                  0
                </button>

                <button
                  type="button"
                  onClick={() => setDigits((prev) => prev.slice(0, -1))}
                  aria-label="Borrar dígito"
                  className="flex h-12 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 text-zinc-700 active:scale-95"
                >
                  <Delete className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!isValid}
                onClick={() => {
                  if (!isValid) return;
                  onSelectNumber(parsed, captain);
                  onClose();
                }}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 text-sm font-bold text-white transition hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-40"
              >
                <Check className="h-4 w-4" />
                <span>Confirmar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
