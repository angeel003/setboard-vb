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

function getTeamInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'EQ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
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
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-[#1E4F80] uppercase">
            Centro de pista
          </p>
          <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[28px]">
            Elige tu modo
          </h2>
        </div>
        <span className="hidden rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs sm:inline-flex">
          6x6 · 4x4 Rombo · Offline QR
        </span>
      </div>

      {/* Athletic Role Cards */}
      <section className="grid gap-3.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={onGoReferee}
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-[#0D1B2A] p-5 text-left text-white shadow-[0_12px_28px_-12px_rgba(13,27,42,0.45)] transition hover:-translate-y-0.5 active:scale-[0.99]"
        >
          <svg
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -right-4 -bottom-4 h-32 w-32 text-white/[0.05]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="16" y="16" width="88" height="88" rx="10" />
            <line x1="16" y1="60" x2="104" y2="60" />
            <line x1="16" y1="42" x2="104" y2="42" strokeDasharray="4 4" />
            <line x1="16" y1="78" x2="104" y2="78" strokeDasharray="4 4" />
          </svg>

          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/15">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                >
                  <rect x="4" y="3" width="16" height="18" rx="2" />
                  <path d="M8 8h8M8 12h8M8 16h5" />
                </svg>
              </div>
              <span className="rounded-lg bg-white/10 px-2.5 py-1 font-display text-xs font-bold tracking-wide text-slate-200 ring-1 ring-white/15">
                {matches.length} {matches.length === 1 ? 'PARTIDO' : 'PARTIDOS'}
              </span>
            </div>
            <h3 className="mt-4 text-lg font-extrabold tracking-tight">Árbitro</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Crea encuentros con código y QR, visualiza ambos campos en pista completa y controla rotaciones en directo.
            </p>
          </div>
          <div className="relative z-10 mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-xs font-bold text-white">
            <span>Abrir panel arbitral</span>
            <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoCoach({ subTab: 'lineup' })}
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#173F68] to-[#1E4F80] p-5 text-left text-white shadow-[0_12px_28px_-12px_rgba(23,63,104,0.48)] transition hover:-translate-y-0.5 active:scale-[0.99]"
        >
          <svg
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -right-4 -bottom-4 h-32 w-32 text-white/[0.06]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="60" cy="34" r="10" />
            <circle cx="32" cy="62" r="10" />
            <circle cx="88" cy="62" r="10" />
            <circle cx="60" cy="90" r="10" />
          </svg>

          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="3" y1="11" x2="21" y2="11" />
                  <circle cx="8" cy="7.5" r="1.2" fill="#E8995A" stroke="none" />
                  <circle cx="12" cy="7.5" r="1.2" fill="#E8995A" stroke="none" />
                  <circle cx="16" cy="7.5" r="1.2" fill="#E8995A" stroke="none" />
                  <circle cx="8" cy="15.5" r="1.2" fill="#E8995A" stroke="none" />
                  <circle cx="12" cy="15.5" r="1.2" fill="#E8995A" stroke="none" />
                  <circle cx="16" cy="15.5" r="1.2" fill="#E8995A" stroke="none" />
                </svg>
              </div>
              <span className="rounded-lg bg-white/15 px-2.5 py-1 font-display text-xs font-bold tracking-wide text-white ring-1 ring-white/20">
                {teams.length} {teams.length === 1 ? 'EQUIPO' : 'EQUIPOS'} · {templateCount} PLANT.
              </span>
            </div>
            <h3 className="mt-4 text-lg font-extrabold tracking-tight">Entrenador</h3>
            <p className="mt-1 text-xs leading-relaxed text-sky-100/90">
              Coloca jugadores tocando cada zona, rota en 1 toque, comparte plantillas por enlace o QR y envía sin cobertura.
            </p>
          </div>
          <div className="relative z-10 mt-5 flex items-center justify-between border-t border-white/15 pt-3 text-xs font-bold text-white">
            <span>Preparar alineación</span>
            <ChevronRight className="h-4 w-4 text-sky-200 transition group-hover:translate-x-0.5" />
          </div>
        </button>
      </section>

      {/* Mis Equipos directly on Home */}
      <section className="mt-7">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold tracking-wider text-slate-500 uppercase">
            Mis equipos ({teams.length})
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowImportTeam(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-95"
            >
              <ScanLine className="h-3.5 w-3.5 text-[#1E4F80]" />
              <span>Importar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewTeam((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuevo equipo</span>
            </button>
          </div>
        </div>

        {showNewTeam && (
          <form
            onSubmit={handleQuickCreateTeam}
            className="surface-card mb-3 rounded-2xl p-4"
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Nombre del equipo (ej. CV Juvenil A)"
                className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={teamCategory}
                onChange={(e) => setTeamCategory(e.target.value)}
                placeholder="Categoría (opcional)"
                className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-medium focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                  {(['6x6', '4x4'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTeamMode(m)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        teamMode === m
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600'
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
                      className={`h-6 w-6 rounded-full transition ${
                        teamColor === c.hex ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewTeam(false)}
                  className="h-9 rounded-xl px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white"
                >
                  Crear y añadir jugadores
                </button>
              </div>
            </div>
          </form>
        )}

        {teams.length > 0 ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {teams.map((t) => (
              <div
                key={t.id}
                className="surface-card flex flex-col justify-between rounded-2xl p-3.5 transition hover:border-slate-300"
              >
                <div className="flex items-center gap-3">
                  <div
                    style={{ backgroundColor: t.color }}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-base font-extrabold tracking-wider text-white shadow-xs"
                  >
                    {getTeamInitials(t.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-slate-900">
                      {t.name}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                      <span className="font-bold text-slate-700">{t.mode}</span> ·{' '}
                      {t.players.length} jugadores
                      {t.category ? ` · ${t.category}` : ''}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => onGoCoach({ subTab: 'teams', teamId: t.id })}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Personalizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSharingTeam(t)}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Compartir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onGoCoach({ subTab: 'lineup', teamId: t.id })}
                    className="inline-flex h-8 items-center justify-center rounded-lg bg-[#173F68] px-3 text-[11px] font-bold text-white hover:bg-[#1E4F80]"
                  >
                    Alinear
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-5 text-center text-xs text-slate-500">
            Crea tu equipo aquí o importa uno por QR, enlace o archivo <code className="font-mono">.json</code> para preparar alineaciones en segundos.
          </div>
        )}
      </section>

      {/* Quick Recent Matches or Single-Row Demo Loader */}
      {recentMatches.length > 0 ? (
        <section className="mt-7">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-extrabold tracking-wider text-slate-500 uppercase">
              Partidos recientes
            </h3>
            <button
              type="button"
              onClick={onGoReferee}
              className="text-xs font-semibold text-[#1E4F80] hover:underline"
            >
              Ver todos
            </button>
          </div>
          <div className="surface-card divide-y divide-slate-100 overflow-hidden rounded-2xl">
            {recentMatches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpenMatch(m.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50/90"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-display text-sm font-extrabold tracking-wider text-white">
                    #{m.code}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {m.teamAName} <span className="font-normal text-slate-400">vs</span>{' '}
                      {m.teamBName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {m.mode} · {formatDateShort(m.createdAt)} · {formatTimeShort(m.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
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
                                ? 'bg-[#E18B49]'
                                : 'bg-slate-200'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        showDemoPrompt && (
          <section className="surface-card mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl px-4 py-3.5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-bold text-slate-900">
                ¿Quieres probar una jornada de ejemplo?
              </p>
              <p className="text-xs text-slate-500">
                Carga 2 plantillas completas y el partido <code className="font-mono font-semibold text-slate-700">#8775K</code> para probar la pista en directo.
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadDemo}
              className="shrink-0 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 active:scale-95"
            >
              Cargar datos de prueba
            </button>
          </section>
        )
      )}

      {/* Share Team QR / Link / File from Home */}
      {sharingTeam && (
        <QrDisplayModal
          open={Boolean(sharingTeam)}
          title={`Compartir equipo · ${sharingTeam.name}`}
          subtitle={`${sharingTeam.players.length} jugadores · ${sharingTeam.mode}. Escanea el QR, envía el enlace o descarga el archivo.`}
          payload={encodeTeamCompact(sharingTeam)}
          shareUrl={encodeTeamShareUrl(
            sharingTeam,
            typeof window !== 'undefined'
              ? `${window.location.origin}${window.location.pathname}`
              : ''
          )}
          onDownloadFile={() => {
            const json = exportTeamFileJson(sharingTeam);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${
              sharingTeam.name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'equipo'
            }.json`;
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
