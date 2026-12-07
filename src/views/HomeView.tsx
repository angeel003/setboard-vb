import { useState } from 'react';
import { ChevronRight, Plus, ScanLine, Share2, SlidersHorizontal } from 'lucide-react';
import type { GameMode, RefereeMatch, TeamRoster } from '../types/volleyball';
import {
  formatDateShort,
  formatTimeShort,
  SET_NUMBERS,
  TEAM_COLORS,
} from '../lib/volleyball';
import {
  decodeTeamShare,
  encodeTeamCompact,
  encodeTeamShareUrl,
  exportTeamFileJson,
} from '../lib/compactCodec';
import { QrDisplayModal } from '../components/QrDisplayModal';
import { QrScannerModal } from '../components/QrScannerModal';

interface HomeViewProps {
  matches: RefereeMatch[];
  teams: TeamRoster[];
  templateCount: number;
  onGoReferee: () => void;
  onOpenMatch: (matchId: string) => void;
  onGoCoach: (options?: {
    subTab?: 'lineup' | 'teams';
    teamId?: string;
    notice?: string;
  }) => void;
  onCreateTeam: (team: TeamRoster) => Promise<void>;
  onLoadDemo: () => Promise<void>;
}

export function HomeView({
  matches,
  teams,
  templateCount,
  onGoReferee,
  onOpenMatch,
  onGoCoach,
  onCreateTeam,
  onLoadDemo,
}: HomeViewProps) {
  const [showNewTeam, setShowNewTeam] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamCategory, setTeamCategory] = useState('');
  const [teamMode, setTeamMode] = useState<GameMode>('6x6');
  const [teamColor, setTeamColor] = useState(TEAM_COLORS[0].hex);
  const [sharingTeam, setSharingTeam] = useState<TeamRoster | null>(null);
  const [showImportTeam, setShowImportTeam] = useState(false);

  const recentMatches = matches.slice(0, 3);
  const showDemoPrompt = matches.length === 0 && teams.length === 0;

  const handleQuickCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    const created: TeamRoster = {
      id: crypto.randomUUID(),
      name: teamName.trim(),
      category: teamCategory.trim() || undefined,
      mode: teamMode,
      color: teamColor,
      players: [],
      updatedAt: Date.now(),
    };
    await onCreateTeam(created);
    setTeamName('');
    setTeamCategory('');
    setShowNewTeam(false);
    onGoCoach({
      subTab: 'teams',
      teamId: created.id,
      notice: `Equipo "${created.name}" creado. Añade sus jugadores.`,
    });
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-5">
        <p className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
          Control de competición
        </p>
        <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-zinc-900">
          Selecciona tu rol
        </h2>
      </div>

      {/* Role Selector */}
      <section className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onGoReferee}
          className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 text-left transition hover:border-zinc-900 active:scale-[0.99]"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <rect x="4" y="3" width="16" height="18" rx="2" />
                  <path d="M8 8h8M8 12h8M8 16h5" />
                </svg>
              </div>
              <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-zinc-700">
                {matches.length} {matches.length === 1 ? 'partido' : 'partidos'}
              </span>
            </div>
            <h3 className="mt-4 text-lg font-bold text-zinc-900">Árbitro</h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Crea encuentros, escanea alineaciones, controla rotaciones en pista y genera el acta de rotaciones en PDF.
            </p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-semibold text-zinc-900">
            <span>Abrir partidos</span>
            <ChevronRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-zinc-900" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoCoach({ subTab: 'lineup' })}
          className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 text-left transition hover:border-[#1E4D7B] active:scale-[0.99]"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1E4D7B] text-white">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="3" y1="11" x2="21" y2="11" />
                  <circle cx="8" cy="7.5" r="1.2" fill="currentColor" />
                  <circle cx="12" cy="7.5" r="1.2" fill="currentColor" />
                  <circle cx="16" cy="7.5" r="1.2" fill="currentColor" />
                  <circle cx="8" cy="15.5" r="1.2" fill="currentColor" />
                  <circle cx="12" cy="15.5" r="1.2" fill="currentColor" />
                  <circle cx="16" cy="15.5" r="1.2" fill="currentColor" />
                </svg>
              </div>
              <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-zinc-700">
                {teams.length} {teams.length === 1 ? 'equipo' : 'equipos'} · {templateCount} plantillas
              </span>
            </div>
            <h3 className="mt-4 text-lg font-bold text-zinc-900">Entrenador</h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Prepara tu sexteto inicial, rota en un toque, comparte plantillas con el cuerpo técnico y entrega sin cobertura.
            </p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs font-semibold text-[#1E4D7B]">
            <span>Preparar alineación</span>
            <ChevronRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-[#1E4D7B]" />
          </div>
        </button>
      </section>

      {/* Mis Equipos directly on Home */}
      <section className="mt-6">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
            Mis equipos ({teams.length})
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowImportTeam(true)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 active:scale-95"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>Importar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewTeam((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 text-xs font-semibold text-white hover:bg-zinc-800 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo equipo</span>
            </button>
          </div>
        </div>

        {showNewTeam && (
          <form
            onSubmit={handleQuickCreateTeam}
            className="mb-3 rounded-2xl border border-zinc-200 bg-white p-4"
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Nombre del equipo (ej. CV Juvenil A)"
                className="h-10 rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-sm font-semibold focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={teamCategory}
                onChange={(e) => setTeamCategory(e.target.value)}
                placeholder="Categoría (opcional)"
                className="h-10 rounded-xl border border-zinc-300 bg-zinc-50 px-3 text-xs font-medium focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="grid grid-cols-2 rounded-xl border border-zinc-200 bg-zinc-100 p-0.5">
                  {(['6x6', '4x4'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTeamMode(m)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        teamMode === m ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-600'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  {TEAM_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      aria-label={c.name}
                      onClick={() => setTeamColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`h-6 w-6 rounded-full ${
                        teamColor === c.hex ? 'ring-2 ring-zinc-900 ring-offset-2' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewTeam(false)}
                  className="h-9 rounded-lg px-3 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-zinc-900 px-3.5 text-xs font-semibold text-white"
                >
                  Crear y añadir jugadores
                </button>
              </div>
            </div>
          </form>
        )}

        {teams.length > 0 ? (
          <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            {teams.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: t.color }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-zinc-900">
                      {t.name}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {t.mode} · {t.players.length} jugadores
                      {t.category ? ` · ${t.category}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onGoCoach({ subTab: 'teams', teamId: t.id })}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Personalizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSharingTeam(t)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Compartir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onGoCoach({ subTab: 'lineup', teamId: t.id })}
                    className="inline-flex h-8 items-center rounded-lg bg-zinc-900 px-2.5 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    Alinear
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-5 text-center text-xs text-zinc-500">
            Crea tu equipo aquí o importa uno por QR, enlace o archivo <code className="font-mono">.json</code> para preparar alineaciones en segundos.
          </div>
        )}
      </section>

      {/* Quick Recent Matches or Single-Row Demo Loader */}
      {recentMatches.length > 0 ? (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
              Partidos recientes
            </h3>
            <button
              type="button"
              onClick={onGoReferee}
              className="text-xs font-semibold text-zinc-600 hover:text-zinc-900"
            >
              Ver todos
            </button>
          </div>
          <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            {recentMatches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpenMatch(m.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-zinc-50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="rounded-md bg-zinc-900 px-2 py-1 font-mono text-xs font-bold tabular-nums text-white">
                    #{m.code}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-zinc-900">
                      {m.teamAName} <span className="font-normal text-zinc-400">vs</span>{' '}
                      {m.teamBName}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {m.mode} · {formatDateShort(m.createdAt)} · {formatTimeShort(m.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <div className="hidden gap-1 sm:flex">
                    {SET_NUMBERS.map((s) => {
                      const st = m.sets[s];
                      const active = Boolean(st?.A || st?.B);
                      return (
                        <span
                          key={s}
                          className={`h-2 w-2 rounded-full ${
                            st?.validated
                              ? 'bg-emerald-500'
                              : active
                                ? 'bg-[#E59A5C]'
                                : 'bg-zinc-200'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-400" />
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        showDemoPrompt && (
          <section className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-bold text-zinc-900">
                Modo demostración disponible
              </p>
              <p className="text-xs text-zinc-500">
                Carga 2 equipos de ejemplo y el partido <code className="font-mono font-semibold text-zinc-700">#8775K</code> para probar la pista ahora mismo.
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadDemo}
              className="shrink-0 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 active:scale-95"
            >
              Cargar datos de prueba
            </button>
          </section>
        )
      )}

      <p className="mt-6 text-center text-[11px] text-zinc-400">
        Guardado automático en el dispositivo · Entrega offline mediante QR compacto · 6x6 y Minivoley 4x4 en rombo
      </p>

      {/* Share Team QR / Link / File from Home */}
      {sharingTeam && (
        <QrDisplayModal
          open={Boolean(sharingTeam)}
          title={`Compartir equipo · ${sharingTeam.name}`}
          subtitle={`${sharingTeam.players.length} jugadores · ${sharingTeam.mode}. Escanea el QR, envía el enlace o descarga el archivo.`}
          payload={encodeTeamCompact(sharingTeam)}
          shareUrl={encodeTeamShareUrl(
            sharingTeam,
            typeof window !== 'undefined' ? window.location.origin : ''
          )}
          onDownloadFile={() => {
            const json = exportTeamFileJson(sharingTeam);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${sharingTeam.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || 'equipo'}.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          onClose={() => setSharingTeam(null)}
        />
      )}

      {/* Import Team QR / Link / File from Home */}
      <QrScannerModal
        open={showImportTeam}
        title="Importar equipo"
        placeholder="Pega enlace (?team=...), código VT1|... o carga un archivo .json"
        allowFileImport
        onDetected={(raw) => {
          const decoded = decodeTeamShare(raw);
          if (!decoded.ok) return { ok: false, error: decoded.error };
          onCreateTeam(decoded.team).then(() => {
            onGoCoach({
              subTab: 'teams',
              teamId: decoded.team.id,
              notice: `Equipo "${decoded.team.name}" (${decoded.team.players.length} jug.) importado.`,
            });
          });
          return { ok: true };
        }}
        onClose={() => setShowImportTeam(false)}
      />
    </main>
  );
}
