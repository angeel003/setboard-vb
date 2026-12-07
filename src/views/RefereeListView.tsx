import { useEffect, useState } from 'react';
import { Calendar, ChevronRight, Plus, Trash2 } from 'lucide-react';
import type { GameMode, RefereeMatch } from '../types/volleyball';
import {
  createNewMatch,
  formatDateShort,
  formatTimeShort,
  SET_NUMBERS,
} from '../lib/volleyball';
import { deleteMatch, saveMatch } from '../lib/storage';
import { syncMatchCreated } from '../services/sync';
import type { LeaveWarningInfo } from '../components/ConfirmLeaveModal';

const REF_FORM_KEY = 'setboard:ref-new-match';

interface RefNewFormCache {
  showNewForm?: boolean;
  teamAName?: string;
  teamBName?: string;
  category?: string;
  mode?: GameMode;
}

function loadRefNewForm(): RefNewFormCache {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(REF_FORM_KEY);
    return raw ? (JSON.parse(raw) as RefNewFormCache) : {};
  } catch {
    return {};
  }
}

interface RefereeListViewProps {
  matches: RefereeMatch[];
  onOpenMatch: (matchId: string) => void;
  onLeaveWarningChange?: (warning: LeaveWarningInfo | null) => void;
  onRefreshData: () => Promise<void>;
}

export function RefereeListView({
  matches,
  onOpenMatch,
  onLeaveWarningChange,
  onRefreshData,
}: RefereeListViewProps) {
  const initialForm = loadRefNewForm();
  const [showNewForm, setShowNewForm] = useState(
    initialForm.showNewForm ?? matches.length === 0
  );
  const [teamAName, setTeamAName] = useState(initialForm.teamAName || '');
  const [teamBName, setTeamBName] = useState(initialForm.teamBName || '');
  const [category, setCategory] = useState(initialForm.category || '');
  const [mode, setMode] = useState<GameMode>(initialForm.mode || '6x6');

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        REF_FORM_KEY,
        JSON.stringify({ showNewForm, teamAName, teamBName, category, mode })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [showNewForm, teamAName, teamBName, category, mode]);

  useEffect(() => {
    if (!onLeaveWarningChange) return;
    if (showNewForm && (teamAName.trim() || teamBName.trim() || category.trim())) {
      onLeaveWarningChange({
        title: 'Partido sin crear',
        message:
          'Has escrito datos para un nuevo partido que aún no has creado. Si retrocedes ahora, se descartará este formulario.',
      });
    } else {
      onLeaveWarningChange(null);
    }
    return () => onLeaveWarningChange(null);
  }, [onLeaveWarningChange, showNewForm, teamAName, teamBName, category]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const match = createNewMatch({
      teamAName: teamAName || 'Equipo Local',
      teamBName: teamBName || 'Equipo Visitante',
      mode,
      category,
      existingCodes: matches.map((m) => m.code),
    });
    await saveMatch(match);
    const syncedMatch = await syncMatchCreated(match);
    await onRefreshData();
    setTeamAName('');
    setTeamBName('');
    setCategory('');
    setShowNewForm(false);
    try {
      window.sessionStorage.removeItem(REF_FORM_KEY);
    } catch {
      // Ignore
    }
    onOpenMatch(syncedMatch.id);
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-5 sm:px-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-zinc-900">
            Mis partidos
          </h2>
          <p className="text-xs text-zinc-500">
            Genera un código de encuentro y recibe las alineaciones de cada set.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white transition hover:bg-zinc-800 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo partido</span>
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="mb-5 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5"
        >
          <h3 className="mb-3 text-sm font-bold text-zinc-900">
            Configurar encuentro
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
                Equipo Local
              </label>
              <input
                type="text"
                value={teamAName}
                onChange={(e) => setTeamAName(e.target.value)}
                placeholder="Ej. CV Sierra Sur"
                className="mt-1 h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-sm font-medium focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
                Equipo Visitante
              </label>
              <input
                type="text"
                value={teamBName}
                onChange={(e) => setTeamBName(e.target.value)}
                placeholder="Ej. Atlético Levante"
                className="mt-1 h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-sm font-medium focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
                Categoría / Competición
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ej. Juvenil Femenino (opcional)"
                className="mt-1 h-10 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-sm font-normal focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
                Modalidad
              </label>
              <div className="mt-1 grid h-10 grid-cols-2 rounded-xl border border-zinc-200 bg-zinc-100 p-0.5">
                {(['6x6', '4x4'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-lg text-xs font-bold transition ${
                      mode === m
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-600'
                    }`}
                  >
                    {m === '6x6' ? '6x6 Oficial' : '4x4 Minivoley'}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2 border-t border-zinc-100 pt-3">
            <button
              type="button"
              onClick={() => {
                setTeamAName('');
                setTeamBName('');
                setCategory('');
                setShowNewForm(false);
              }}
              className="h-9 rounded-lg px-3.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white active:scale-95"
            >
              Crear partido
            </button>
          </div>
        </form>
      )}

      {matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-zinc-700">
            No tienes partidos creados.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Pulsa "Nuevo partido" arriba para generar un código y empezar a recibir alineaciones.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {matches.map((match) => (
            <div
              key={match.id}
              className="surface-card flex flex-col justify-between rounded-2xl p-4 transition hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-[#0D1B2A] px-2.5 py-1 font-display text-sm font-extrabold tracking-wider text-white">
                    #{match.code}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-semibold text-zinc-700">
                      {match.mode}
                    </span>
                    <Calendar className="h-3.5 w-3.5" />
                    <span className="tabular-nums">
                      {formatDateShort(match.createdAt)} · {formatTimeShort(match.createdAt)}
                    </span>
                  </div>
                </div>

                <h3 className="mt-3 text-base font-bold text-zinc-900">
                  {match.teamAName}{' '}
                  <span className="font-normal text-zinc-400">vs</span>{' '}
                  {match.teamBName}
                </h3>
                {match.category && (
                  <p className="text-xs text-zinc-500">{match.category}</p>
                )}

                <div className="mt-3 flex items-center gap-1.5">
                  {SET_NUMBERS.map((s) => {
                    const st = match.sets[s];
                    const hasA = Boolean(st?.A);
                    const hasB = Boolean(st?.B);
                    const val = Boolean(st?.validated);
                    return (
                      <div
                        key={s}
                        className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          val
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : hasA || hasB
                              ? 'border-zinc-300 bg-zinc-100 text-zinc-800'
                              : 'border-zinc-200 bg-white text-zinc-400'
                        }`}
                      >
                        <span>S{s}</span>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            hasA ? 'bg-rose-600' : 'bg-zinc-300'
                          }`}
                        />
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            hasB ? 'bg-sky-600' : 'bg-zinc-300'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenMatch(match.id)}
                  className="flex h-9 flex-1 items-center justify-between rounded-xl bg-[#173F68] px-3 text-xs font-bold text-white hover:bg-[#1E4F80] active:scale-[0.99]"
                >
                  <span>Abrir partido</span>
                  <ChevronRight className="h-4 w-4 text-sky-200" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `¿Eliminar el partido #${match.code} (${match.teamAName} vs ${match.teamBName})?`
                      )
                    )
                      return;
                    await deleteMatch(match.id);
                    await onRefreshData();
                  }}
                  aria-label="Eliminar partido"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
