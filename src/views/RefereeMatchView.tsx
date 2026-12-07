import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Keyboard,
  LayoutGrid,
  Lock,
  Printer,
  QrCode,
  RectangleVertical,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  Unlock,
} from 'lucide-react';
import type {
  LineupSubmission,
  RefereeMatch,
  SetNumber,
  TeamSide,
} from '../types/volleyball';
import {
  applyRotationSteps,
  createEmptyPositions,
  detectRedesignatedLiberos,
  formatDateShort,
  formatTimeShort,
  getZoneCount,
  getZoneIds,
  ROMAN_ZONES,
  SET_NUMBERS,
  validateLineup,
} from '../lib/volleyball';
import {
  decodeLineupCompact,
  encodeMatchInvite,
} from '../lib/compactCodec';
import { saveMatch } from '../lib/storage';
import { fetchCloudMatchUpdates, isCloudConfigured } from '../services/sync';
import { CourtBoard } from '../components/CourtBoard';
import { FullCourtBoard, type FullCourtTeamData } from '../components/FullCourtBoard';
import { QrDisplayModal } from '../components/QrDisplayModal';
import { QrScannerModal } from '../components/QrScannerModal';
import type { LeaveWarningInfo } from '../components/ConfirmLeaveModal';

interface RefMatchUiCache {
  activeSet?: SetNumber;
  courtViewMode?: 'full' | 'split';
  focusedSide?: TeamSide | 'both';
  quickSide?: TeamSide | null;
  quickZones?: Record<number, string>;
  quickLib1?: string;
  quickLib2?: string;
}

function loadRefMatchCache(matchId: string): RefMatchUiCache {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(`setboard:ref-match:${matchId}`);
    return raw ? (JSON.parse(raw) as RefMatchUiCache) : {};
  } catch {
    return {};
  }
}

interface RefereeMatchViewProps {
  match: RefereeMatch;
  onUpdateMatch: (match: RefereeMatch) => Promise<void>;
  onLeaveWarningChange?: (warning: LeaveWarningInfo | null) => void;
}

export function RefereeMatchView({
  match,
  onUpdateMatch,
  onLeaveWarningChange,
}: RefereeMatchViewProps) {
  const cachedUi = loadRefMatchCache(match.id);
  const [activeSet, setActiveSet] = useState<SetNumber>(cachedUi.activeSet || 1);
  const [courtViewMode, setCourtViewMode] = useState<'full' | 'split'>(
    cachedUi.courtViewMode || 'full'
  );
  const [focusedSide, setFocusedSide] = useState<TeamSide | 'both'>(
    cachedUi.focusedSide || 'A'
  );
  const [showInviteQr, setShowInviteQr] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [quickSide, setQuickSide] = useState<TeamSide | null>(
    cachedUi.quickSide ?? null
  );
  const [quickZones, setQuickZones] = useState<Record<number, string>>(
    cachedUi.quickZones || {}
  );
  const [quickLib1, setQuickLib1] = useState(cachedUi.quickLib1 || '');
  const [quickLib2, setQuickLib2] = useState(cachedUi.quickLib2 || '');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const payload: RefMatchUiCache = {
        activeSet,
        courtViewMode,
        focusedSide,
        quickSide,
        quickZones,
        quickLib1,
        quickLib2,
      };
      window.sessionStorage.setItem(
        `setboard:ref-match:${match.id}`,
        JSON.stringify(payload)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    match.id,
    activeSet,
    courtViewMode,
    focusedSide,
    quickSide,
    quickZones,
    quickLib1,
    quickLib2,
  ]);

  useEffect(() => {
    if (!onLeaveWarningChange) return;
    if (quickSide !== null) {
      onLeaveWarningChange({
        title: 'Entrada manual abierta',
        message:
          'Tienes una alineación manual abierta sin guardar todavía. Si retrocedes ahora, se perderán los dorsales que estés escribiendo en ese cuadro.',
      });
    } else {
      onLeaveWarningChange(null);
    }
    return () => onLeaveWarningChange(null);
  }, [onLeaveWarningChange, quickSide]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Optional cloud poll every 6s when configured & online
  useEffect(() => {
    if (!isCloudConfigured()) return;
    const id = setInterval(() => {
      fetchCloudMatchUpdates(match).then((updated) => {
        if (updated.updatedAt !== match.updatedAt) {
          onUpdateMatch(updated);
        }
      });
    }, 6000);
    return () => clearInterval(id);
  }, [match, onUpdateMatch]);

  const setState = match.sets[activeSet];
  const hasA = Boolean(setState.A);
  const hasB = Boolean(setState.B);
  const bothReceived = hasA && hasB;
  const hiddenForFairPlay =
    match.hideUntilBoth && !bothReceived && !setState.revealed;

  const zoneCount = getZoneCount(match.mode);

  const persist = async (next: RefereeMatch) => {
    await saveMatch(next);
    await onUpdateMatch(next);
  };

  const handleToggleFairPlay = () => {
    persist({ ...match, hideUntilBoth: !match.hideUntilBoth });
  };

  const handleSwapSides = () => {
    persist({ ...match, swappedSides: !match.swappedSides });
  };

  const handleValidateSet = () => {
    const nextVal = !setState.validated;
    persist({
      ...match,
      sets: {
        ...match.sets,
        [activeSet]: {
          ...setState,
          validated: nextVal,
          validatedAt: nextVal ? Date.now() : undefined,
        },
      },
    });
    showToast(
      nextVal
        ? `Set ${activeSet} validado y bloqueado.`
        : `Set ${activeSet} desbloqueado para cambios.`
    );
  };

  const handleLiveRotate = (side: TeamSide, delta: 1 | -1 | 0) => {
    const current = setState.liveRotations[side] || 0;
    const nextRot =
      delta === 0 ? 0 : (current + delta + zoneCount) % zoneCount;
    persist({
      ...match,
      sets: {
        ...match.sets,
        [activeSet]: {
          ...setState,
          liveRotations: {
            ...setState.liveRotations,
            [side]: nextRot,
          },
        },
      },
    });
  };

  const handleToggleServe = (side: TeamSide) => {
    persist({
      ...match,
      sets: {
        ...match.sets,
        [activeSet]: {
          ...setState,
          servingSide: side,
        },
      },
    });
  };

  const applyIncomingSubmission = async (sub: LineupSubmission) => {
    const targetSet = sub.setNumber;
    const prevSetState = match.sets[targetSet];
    const nextTeamAName =
      sub.side === 'A' && sub.teamName && match.teamAName === 'Equipo Local'
        ? sub.teamName
        : match.teamAName;
    const nextTeamBName =
      sub.side === 'B' && sub.teamName && match.teamBName === 'Equipo Visitante'
        ? sub.teamName
        : match.teamBName;

    const nextMatch: RefereeMatch = {
      ...match,
      teamAName: nextTeamAName,
      teamBName: nextTeamBName,
      sets: {
        ...match.sets,
        [targetSet]: {
          ...prevSetState,
          [sub.side]: {
            ...sub,
            status: 'received',
          },
          liveRotations: {
            ...prevSetState.liveRotations,
            [sub.side]: 0,
          },
        },
      },
      updatedAt: Date.now(),
    };
    await persist(nextMatch);
    setActiveSet(targetSet);
    const displayTeam =
      sub.teamName || (sub.side === 'A' ? nextTeamAName : nextTeamBName);
    showToast(`Recibido Set ${targetSet} · ${displayTeam}`);
  };

  const openQuickEntry = (side: TeamSide) => {
    const existing = setState[side];
    const init: Record<number, string> = {};
    for (const z of getZoneIds(match.mode)) {
      init[z] = existing?.positions[z] ? String(existing.positions[z]) : '';
    }
    setQuickZones(init);
    setQuickLib1(existing?.liberos[0] ? String(existing.liberos[0]) : '');
    setQuickLib2(existing?.liberos[1] ? String(existing.liberos[1]) : '');
    setQuickError(null);
    setQuickSide(side);
  };

  const submitQuickEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSide) return;
    const positions = createEmptyPositions(match.mode);
    for (const z of getZoneIds(match.mode)) {
      const n = Number(quickZones[z]);
      positions[z] = Number.isInteger(n) && n > 0 ? n : null;
    }
    const l1 = Number(quickLib1);
    const l2 = Number(quickLib2);
    const liberos: [number | null, number | null] =
      match.mode === '6x6'
        ? [
            Number.isInteger(l1) && l1 > 0 ? l1 : null,
            Number.isInteger(l2) && l2 > 0 ? l2 : null,
          ]
        : [null, null];

    const previousSets = SET_NUMBERS.filter((s) => s < activeSet)
      .map((s) => match.sets[s]?.[quickSide])
      .filter((s): s is LineupSubmission => Boolean(s));

    const check = validateLineup(
      positions,
      liberos,
      null,
      match.mode,
      undefined,
      previousSets
    );
    if (!check.valid) {
      setQuickError(check.errors[0]);
      return;
    }

    const submission: LineupSubmission = {
      id: crypto.randomUUID(),
      matchCode: match.code,
      mode: match.mode,
      setNumber: activeSet,
      side: quickSide,
      teamName: quickSide === 'A' ? match.teamAName : match.teamBName,
      positions,
      liberos,
      captainNumber: null,
      submittedAt: Date.now(),
      channel: 'manual',
      status: 'received',
    };
    await applyIncomingSubmission(submission);
    setQuickSide(null);
  };

  const invitePayload = encodeMatchInvite({
    code: match.code,
    mode: match.mode,
    teamAName: match.teamAName,
    teamBName: match.teamBName,
  });

  const leftOrTopSide: TeamSide = match.swappedSides ? 'B' : 'A';
  const rightOrBottomSide: TeamSide = match.swappedSides ? 'A' : 'B';

  const buildTeamData = (side: TeamSide): FullCourtTeamData => {
    const sub = setState[side];
    const prevTeamSets = SET_NUMBERS.filter((s) => s < activeSet)
      .map((s) => match.sets[s]?.[side])
      .filter((s): s is LineupSubmission => Boolean(s));

    return {
      side,
      name: side === 'A' ? match.teamAName : match.teamBName,
      color: side === 'A' ? '#dc2626' : '#2563eb',
      submission: sub,
      rotStep: setState.liveRotations[side] || 0,
      isServing: setState.servingSide === side,
      hiddenForFairPlay,
      redesignatedLiberos: sub
        ? detectRedesignatedLiberos(sub.liberos, prevTeamSets, match.mode)
        : [],
    };
  };

  const renderTeamPanel = (side: TeamSide, mirrored: boolean) => {
    const sub = setState[side];
    const teamName = side === 'A' ? match.teamAName : match.teamBName;
    const teamColor = side === 'A' ? '#dc2626' : '#2563eb';
    const rotStep = setState.liveRotations[side] || 0;
    const isServing = setState.servingSide === side;

    const displayedPositions = sub
      ? applyRotationSteps(sub.positions, match.mode, rotStep)
      : createEmptyPositions(match.mode);

    const prevTeamSets = SET_NUMBERS.filter((s) => s < activeSet)
      .map((s) => match.sets[s]?.[side])
      .filter((s): s is LineupSubmission => Boolean(s));
    const redesignatedLibs = sub
      ? detectRedesignatedLiberos(sub.liberos, prevTeamSets, match.mode)
      : [];

    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: teamColor }}
              />
              <h3 className="truncate text-sm font-black text-slate-900">
                {teamName}
              </h3>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                {side === 'A' ? 'LOCAL' : 'VISITANTE'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {sub
                ? `Recibida ${formatTimeShort(sub.submittedAt)} (${
                    sub.channel === 'qr'
                      ? 'vía QR'
                      : sub.channel === 'online'
                        ? 'en línea'
                        : sub.channel === 'manual'
                          ? 'manual'
                          : 'local'
                  })`
                : 'Pendiente de recibir alineación'}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleServe(side)}
              className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                isServing
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isServing ? '● Sacando' : 'Dar saque'}
            </button>
            {!setState.validated && (
              <button
                type="button"
                onClick={() => openQuickEntry(side)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Manual</span>
              </button>
            )}
          </div>
        </div>

        {hiddenForFairPlay && sub ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <EyeOff className="h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-extrabold text-slate-800">
              Alineación recibida y oculta
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Se mostrará automáticamente en cuanto llegue la del otro equipo.
            </p>
          </div>
        ) : sub ? (
          <>
            {redesignatedLibs.length > 0 && (
              <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Re-designación de líbero (
                  {redesignatedLibs.map((n) => `#${n}`).join(', ')} · Regla 19.4)
                </span>
              </div>
            )}
            <CourtBoard
              mode={match.mode}
              positions={displayedPositions}
              liberos={sub.liberos}
              captainNumber={sub.captainNumber}
              teamColor={teamColor}
              mirrored={mirrored}
              isServing={isServing}
              readOnly
              compact
            />

            {/* Live Rotation Tracker Controls */}
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2">
              <div className="text-xs">
                <span className="font-black text-slate-900">R{rotStep + 1}</span>
                <span className="ml-1.5 text-[11px] text-slate-500">
                  {rotStep === 0 ? 'Inicial' : `+${rotStep} rot.`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleLiveRotate(side, -1)}
                  className="inline-flex h-8 items-center gap-1 rounded-xl bg-white px-2.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleLiveRotate(side, 1)}
                  className="inline-flex h-8 items-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white active:scale-95"
                >
                  <RotateCw className="h-3.5 w-3.5 text-amber-400" />
                  <span>Rotar</span>
                </button>
                {rotStep !== 0 && (
                  <button
                    type="button"
                    onClick={() => handleLiveRotate(side, 0)}
                    className="h-8 rounded-xl bg-amber-100 px-2.5 text-[11px] font-bold text-amber-900"
                    title="Volver a la rotación inicial enviada"
                  >
                    Inicio
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-5 text-center">
            <p className="text-xs font-bold text-slate-600">
              Esperando alineación de {teamName}...
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
              >
                <ScanLine className="h-4 w-4 text-amber-400" />
                <span>Escanear QR</span>
              </button>
              <button
                type="button"
                onClick={() => openQuickEntry(side)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
              >
                <Keyboard className="h-4 w-4" />
                <span>Entrada rápida</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <main className="no-print mx-auto max-w-5xl px-3 py-4 sm:px-5">
        {toast && (
          <div className="fixed top-20 right-3 left-3 z-40 mx-auto max-w-md rounded-2xl bg-slate-900 px-4 py-3 text-center text-xs font-bold text-amber-300 shadow-xl">
            {toast}
          </div>
        )}

        {/* Broadcast Scoreboard Header Card */}
        <section className="overflow-hidden rounded-2xl bg-[#0D1B2A] p-4 text-white shadow-[0_14px_30px_-14px_rgba(13,27,42,0.5)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-white/15 px-2.5 py-0.5 font-display text-base font-extrabold tracking-widest text-white ring-1 ring-white/20">
                  #{match.code}
                </span>
                <span className="rounded-md bg-[#1E4F80] px-2 py-0.5 text-[11px] font-bold text-sky-100">
                  {match.mode}
                </span>
                {match.category && (
                  <span className="text-xs text-slate-300">{match.category}</span>
                )}
              </div>
              <h2 className="mt-2 flex flex-wrap items-center gap-2 text-lg font-extrabold tracking-tight sm:text-xl">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  {match.teamAName}
                </span>
                <span className="text-xs font-semibold text-slate-400">vs</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                  {match.teamBName}
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowInviteQr(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/20 active:scale-95"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>QR partido</span>
              </button>
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#E8995A] px-3 text-xs font-extrabold text-slate-950 shadow-xs transition hover:brightness-105 active:scale-95"
              >
                <ScanLine className="h-3.5 w-3.5" />
                <span>Escanear</span>
              </button>
              {isCloudConfigured() && (
                <button
                  type="button"
                  onClick={() =>
                    fetchCloudMatchUpdates(match).then((u) => {
                      onUpdateMatch(u);
                      showToast('Sincronizado con la nube.');
                    })
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-2.5 text-xs font-semibold text-white ring-1 ring-white/15 hover:bg-white/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white ring-1 ring-white/15 hover:bg-white/20"
                title="Imprimir o guardar en PDF"
              >
                <Printer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </button>
            </div>
          </div>

          {/* Set Tabs */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <div className="flex items-center gap-1">
              {SET_NUMBERS.map((s) => {
                const st = match.sets[s];
                const active = activeSet === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setActiveSet(s)}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-display text-sm font-bold tracking-wide transition ${
                      active
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'bg-white/10 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    <span>SET {s}</span>
                    {st.validated ? (
                      <Lock className="h-3 w-3" />
                    ) : (
                      <span className="flex gap-0.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            st.A ? 'bg-emerald-400' : active ? 'bg-slate-300' : 'bg-slate-500'
                          }`}
                        />
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            st.B ? 'bg-emerald-400' : active ? 'bg-slate-300' : 'bg-slate-500'
                          }`}
                        />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleFairPlay}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  match.hideUntilBoth
                    ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                {match.hideUntilBoth ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>Ocultar hasta ambos</span>
              </button>

              <button
                type="button"
                onClick={handleSwapSides}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/15"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>Cambio de campo</span>
              </button>

              <button
                type="button"
                onClick={handleValidateSet}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                  setState.validated
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white text-slate-950 hover:bg-slate-100'
                }`}
              >
                {setState.validated ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Validado</span>
                  </>
                ) : (
                  <>
                    <Unlock className="h-3.5 w-3.5" />
                    <span>Validar Set {activeSet}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Court View Switcher */}
        <section className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-0.5">
            <button
              type="button"
              onClick={() => setCourtViewMode('full')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                courtViewMode === 'full'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600'
              }`}
            >
              <RectangleVertical className="h-3.5 w-3.5" />
              <span>Pista completa</span>
            </button>
            <button
              type="button"
              onClick={() => setCourtViewMode('split')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                courtViewMode === 'split'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Campo a campo</span>
            </button>
          </div>

          {courtViewMode === 'split' && (
            <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-0.5">
              {(
                [
                  ['A', match.teamAName],
                  ['B', match.teamBName],
                  ['both', 'Ambos'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFocusedSide(key)}
                  className={`max-w-[115px] truncate rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    focusedSide === key
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Court Visualization */}
        <section className="mt-3">
          {courtViewMode === 'full' ? (
            <FullCourtBoard
              mode={match.mode}
              topTeam={buildTeamData(leftOrTopSide)}
              bottomTeam={buildTeamData(rightOrBottomSide)}
              validated={setState.validated}
              onRotate={handleLiveRotate}
              onToggleServe={handleToggleServe}
              onSwapSides={handleSwapSides}
              onScanQr={() => setShowScanner(true)}
              onQuickEntry={openQuickEntry}
            />
          ) : focusedSide === 'both' ? (
            <div className="grid gap-4 md:grid-cols-2">
              {renderTeamPanel(leftOrTopSide, true)}
              {renderTeamPanel(rightOrBottomSide, false)}
            </div>
          ) : (
            <div className="mx-auto max-w-xl">
              {renderTeamPanel(focusedSide, false)}
            </div>
          )}
        </section>
      </main>

      {/* Printable Official Lineup Sheet */}
      <section className="print-only p-4 text-black">
        <div className="mb-4 border-b-2 border-black pb-2">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-black">
              HOJA DE ALINEACIONES · PARTIDO #{match.code}
            </h1>
            <span className="text-sm font-bold">
              {formatDateShort(match.createdAt)} · {match.mode}
            </span>
          </div>
          <p className="text-sm font-semibold">
            {match.teamAName} (Local) vs {match.teamBName} (Visitante)
            {match.category ? ` — ${match.category}` : ''}
          </p>
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black p-2 text-left">Set</th>
              <th className="border border-black p-2 text-left">
                {match.teamAName} (Zonas I → {zoneCount === 6 ? 'VI' : 'IV'})
              </th>
              <th className="border border-black p-2 text-left">
                {match.teamBName} (Zonas I → {zoneCount === 6 ? 'VI' : 'IV'})
              </th>
            </tr>
          </thead>
          <tbody>
            {SET_NUMBERS.map((s) => {
              const st = match.sets[s];
              const formatSub = (sub?: LineupSubmission) => {
                if (!sub) return '—';
                const posStr = getZoneIds(match.mode)
                  .map((z) => `${ROMAN_ZONES[z]}:${sub.positions[z] ?? '-'}`)
                  .join(' · ');
                const libStr = sub.liberos.filter(Boolean).join(', ');
                return `${posStr}${libStr ? ` | L: ${libStr}` : ''}`;
              };
              return (
                <tr key={s}>
                  <td className="border border-black p-2 font-bold">Set {s}</td>
                  <td className="border border-black p-2">{formatSub(st.A)}</td>
                  <td className="border border-black p-2">{formatSub(st.B)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Match Invite QR Modal */}
      <QrDisplayModal
        open={showInviteQr}
        title={`Código del partido #${match.code}`}
        subtitle={`${match.teamAName} vs ${match.teamBName} (${match.mode})`}
        payload={invitePayload}
        onClose={() => setShowInviteQr(false)}
      />

      {/* Scanner for Coach QR Lineup */}
      <QrScannerModal
        open={showScanner}
        title="Escanear alineación del entrenador"
        placeholder="Pega aquí el código VL1|... de la alineación"
        onDetected={(raw) => {
          const decoded = decodeLineupCompact(raw);
          if (!decoded.ok) return { ok: false, error: decoded.error };
          applyIncomingSubmission(decoded.submission);
          return { ok: true };
        }}
        onClose={() => setShowScanner(false)}
      />

      {/* Quick Manual Entry Modal */}
      {quickSide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3"
          onClick={() => setQuickSide(null)}
        >
          <form
            onSubmit={submitQuickEntry}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"
          >
            <h3 className="text-base font-black text-slate-900">
              Entrada rápida · Set {activeSet} ·{' '}
              {quickSide === 'A' ? match.teamAName : match.teamBName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Introduce los dorsales por zona si el entrenador te muestra su hoja o pantalla.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {getZoneIds(match.mode).map((z) => (
                <div key={z}>
                  <label className="block text-[11px] font-bold text-slate-500">
                    Zona {ROMAN_ZONES[z]}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    required
                    value={quickZones[z] || ''}
                    onChange={(e) =>
                      setQuickZones((prev) => ({ ...prev, [z]: e.target.value }))
                    }
                    className="mt-1 h-11 w-full rounded-xl border border-slate-300 text-center text-base font-black"
                  />
                </div>
              ))}
            </div>

            {match.mode === '6x6' && (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500">
                    Líbero 1 (opc.)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={quickLib1}
                    onChange={(e) => setQuickLib1(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-300 text-center text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500">
                    Líbero 2 (opc.)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={quickLib2}
                    onChange={(e) => setQuickLib2(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-300 text-center text-sm font-bold"
                  />
                </div>
              </div>
            )}

            {quickError && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                {quickError}
              </p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuickSide(null)}
                className="h-10 rounded-xl px-4 text-xs font-bold text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="h-10 rounded-xl bg-slate-900 px-5 text-xs font-extrabold text-white"
              >
                Guardar alineación
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
