import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  Eraser,
  FolderOpen,
  Plus,
  QrCode,
  RotateCcw,
  RotateCw,
  ScanLine,
  Send,
  Share2,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  GameMode,
  LineupDraft,
  LineupSubmission,
  Player,
  PlayerRole,
  SavedLineupTemplate,
  SetNumber,
  TeamRoster,
  TeamSide,
} from '../types/volleyball';
import {
  createEmptyPositions,
  getZoneIds,
  normalizeMatchCode,
  ROLE_BADGE_COLORS,
  ROLE_LABELS,
  ROMAN_ZONES,
  rotatePositions,
  SET_NUMBERS,
  TEAM_COLORS,
  validateLineup,
} from '../lib/volleyball';
import {
  decodeMatchInvite,
  decodeTeamShare,
  encodeLineupCompact,
  encodeTeamCompact,
  encodeTeamShareUrl,
  exportTeamFileJson,
} from '../lib/compactCodec';
import {
  deleteTeam,
  deleteTemplate,
  getDraft,
  saveDraft,
  saveTeam,
  saveTemplate,
} from '../lib/storage';
import { submitLineup } from '../services/sync';
import { CourtBoard } from '../components/CourtBoard';
import { ZonePickerModal } from '../components/ZonePickerModal';
import { QrDisplayModal } from '../components/QrDisplayModal';
import { QrScannerModal } from '../components/QrScannerModal';
import type { LeaveWarningInfo } from '../components/ConfirmLeaveModal';

const COACH_UI_STORAGE_KEY = 'setboard:coach-ui';

interface CoachUiCache {
  subTab?: 'lineup' | 'teams';
  editingTeamId?: string | null;
  teamNameInput?: string;
  teamCatInput?: string;
  teamModeInput?: GameMode;
  teamColorInput?: string;
  newPlayerNumber?: string;
  newPlayerName?: string;
  newPlayerRole?: PlayerRole;
}

function loadCoachUiCache(): CoachUiCache {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(COACH_UI_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CoachUiCache) : {};
  } catch {
    return {};
  }
}

interface CoachViewProps {
  teams: TeamRoster[];
  templates: SavedLineupTemplate[];
  initialJoinCode?: string;
  initialJoinMode?: GameMode;
  initialSubTab?: 'lineup' | 'teams';
  initialTeamId?: string;
  initialNotice?: string;
  onLeaveWarningChange?: (warning: LeaveWarningInfo | null) => void;
  onRefreshData: () => Promise<void>;
}

export function CoachView({
  teams,
  templates,
  initialJoinCode,
  initialJoinMode,
  initialSubTab,
  initialTeamId,
  initialNotice,
  onLeaveWarningChange,
  onRefreshData,
}: CoachViewProps) {
  const initialUi = useMemo(() => loadCoachUiCache(), []);
  const [subTab, setSubTab] = useState<'lineup' | 'teams'>(
    initialSubTab ?? initialUi.subTab ?? 'lineup'
  );

  // Lineup Builder State (persisted automatically to IndexedDB drafts)
  const [loadedDraft, setLoadedDraft] = useState(false);
  const [matchCode, setMatchCode] = useState(initialJoinCode || '');
  const [mode, setMode] = useState<GameMode>(initialJoinMode || '6x6');
  const [setNumber, setSetNumber] = useState<SetNumber>(1);
  const [side, setSide] = useState<TeamSide>('A');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [positions, setPositions] = useState<Record<number, number | null>>(() =>
    createEmptyPositions(initialJoinMode || '6x6')
  );
  const [liberos, setLiberos] = useState<[number | null, number | null]>([null, null]);
  const [captainNumber, setCaptainNumber] = useState<number | null>(null);
  const [setHistory, setSetHistory] = useState<
    Partial<
      Record<
        SetNumber,
        {
          positions: Record<number, number | null>;
          liberos: [number | null, number | null];
          captainNumber: number | null;
        }
      >
    >
  >({});

  // UI Helpers & Modals
  const [selectedZone, setSelectedZone] = useState<number | null>(null);
  const [selectedLiberoSlot, setSelectedLiberoSlot] = useState<0 | 1 | null>(null);
  const [keypadTarget, setKeypadTarget] = useState<
    { kind: 'zone'; zone: number } | { kind: 'libero'; slot: 0 | 1 } | null
  >(null);
  const [showQrOut, setShowQrOut] = useState(false);
  const [showScanMatch, setShowScanMatch] = useState(false);
  const [showScanTeam, setShowScanTeam] = useState(false);
  const [sharingTeam, setSharingTeam] = useState<TeamRoster | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  // Team Editor State (persisted in sessionStorage across accidental reload)
  const [editingTeamId, setEditingTeamId] = useState<string | null>(
    initialTeamId ?? initialUi.editingTeamId ?? null
  );
  const [teamNameInput, setTeamNameInput] = useState(initialUi.teamNameInput || '');
  const [teamCatInput, setTeamCatInput] = useState(initialUi.teamCatInput || '');
  const [teamModeInput, setTeamModeInput] = useState<GameMode>(
    initialUi.teamModeInput || '6x6'
  );
  const [teamColorInput, setTeamColorInput] = useState(
    initialUi.teamColorInput || TEAM_COLORS[0].hex
  );
  const [newPlayerNumber, setNewPlayerNumber] = useState(
    initialUi.newPlayerNumber || ''
  );
  const [newPlayerName, setNewPlayerName] = useState(initialUi.newPlayerName || '');
  const [newPlayerRole, setNewPlayerRole] = useState<PlayerRole>(
    initialUi.newPlayerRole || 'REC'
  );
  const [hasUnsentChanges, setHasUnsentChanges] = useState(false);
  const skipNextDirtyRef = useRef(true);

  const showToast = (kind: 'ok' | 'warn', text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (initialNotice) {
      showToast('ok', initialNotice);
    }
  }, [initialNotice]);

  useEffect(() => {
    if (initialTeamId) {
      setEditingTeamId(initialTeamId);
      setSelectedTeamId(initialTeamId);
    }
  }, [initialTeamId]);

  // Load saved draft on mount
  useEffect(() => {
    let mounted = true;
    getDraft('active').then((draft) => {
      if (!mounted) return;
      if (draft) {
        if (!initialJoinCode) setMatchCode(draft.matchCode || '');
        if (!initialJoinMode) setMode(draft.mode || '6x6');
        setSetNumber(draft.setNumber || 1);
        setSide(draft.side || 'A');
        if (!initialTeamId) setSelectedTeamId(draft.teamId || '');
        setPositions(draft.positions || createEmptyPositions(draft.mode || '6x6'));
        setLiberos(draft.liberos || [null, null]);
        setCaptainNumber(draft.captainNumber ?? null);
        if (draft.setHistory) setSetHistory(draft.setHistory);
      }
      skipNextDirtyRef.current = true;
      setLoadedDraft(true);
    });
    return () => {
      mounted = false;
    };
  }, [initialJoinCode, initialJoinMode, initialTeamId]);

  // Select first team automatically if none selected
  useEffect(() => {
    if (!selectedTeamId && teams.length > 0) {
      setSelectedTeamId(teams[0].id);
    }
  }, [teams, selectedTeamId]);

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId),
    [teams, selectedTeamId]
  );

  // Instant autosave on every single change (including setHistory)
  useEffect(() => {
    if (!loadedDraft) return;
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
    } else {
      setHasUnsentChanges(true);
    }
    const draft: LineupDraft = {
      id: 'active',
      matchCode,
      mode,
      setNumber,
      side,
      teamId: selectedTeamId || undefined,
      teamName: activeTeam?.name,
      positions,
      liberos,
      captainNumber,
      setHistory,
      updatedAt: Date.now(),
    };
    saveDraft(draft);
  }, [
    loadedDraft,
    matchCode,
    mode,
    setNumber,
    side,
    selectedTeamId,
    activeTeam?.name,
    positions,
    liberos,
    captainNumber,
    setHistory,
  ]);

  // Persist coach subTab & unsaved team/player form inputs across reload
  useEffect(() => {
    try {
      const payload: CoachUiCache = {
        subTab,
        editingTeamId,
        teamNameInput,
        teamCatInput,
        teamModeInput,
        teamColorInput,
        newPlayerNumber,
        newPlayerName,
        newPlayerRole,
      };
      window.sessionStorage.setItem(COACH_UI_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [
    subTab,
    editingTeamId,
    teamNameInput,
    teamCatInput,
    teamModeInput,
    teamColorInput,
    newPlayerNumber,
    newPlayerName,
    newPlayerRole,
  ]);

  // Report leave warning to App when user presses Back arrow with unsaved/unsent edits
  useEffect(() => {
    if (!onLeaveWarningChange) return;
    const hasFormText = Boolean(
      teamNameInput.trim() || newPlayerNumber.trim() || newPlayerName.trim()
    );
    const hasLineupTokens =
      Object.values(positions).some((v) => v !== null) ||
      liberos[0] !== null ||
      liberos[1] !== null;

    if (hasFormText) {
      onLeaveWarningChange({
        title: 'Datos de formulario sin guardar',
        message:
          'Has empezado a escribir un equipo o jugador que todavía no has añadido. Si retrocedes ahora, esos campos sin confirmar se perderán.',
      });
    } else if (hasUnsentChanges && hasLineupTokens) {
      onLeaveWarningChange({
        title: 'Alineación sin enviar',
        message:
          'Tu alineación queda guardada automáticamente en el dispositivo, pero aún no la has enviado ni mostrado por QR al árbitro. ¿Seguro que quieres salir?',
      });
    } else {
      onLeaveWarningChange(null);
    }
    return () => onLeaveWarningChange(null);
  }, [
    onLeaveWarningChange,
    teamNameInput,
    newPlayerNumber,
    newPlayerName,
    hasUnsentChanges,
    positions,
    liberos,
  ]);

  const previousSets = useMemo(() => {
    return SET_NUMBERS.filter((s) => s < setNumber)
      .map((s) => setHistory[s])
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [setHistory, setNumber]);

  const validation = useMemo(
    () => validateLineup(positions, liberos, captainNumber, mode, activeTeam, previousSets),
    [positions, liberos, captainNumber, mode, activeTeam, previousSets]
  );

  const usedNumbers = useMemo(() => {
    const s = new Set<number>();
    for (const z of getZoneIds(mode)) {
      const n = positions[z];
      if (n) s.add(n);
    }
    if (mode === '6x6') {
      if (liberos[0]) s.add(liberos[0]);
      if (liberos[1]) s.add(liberos[1]);
    }
    return s;
  }, [mode, positions, liberos]);

  const switchMode = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    const clean = createEmptyPositions(nextMode);
    for (const z of getZoneIds(nextMode)) {
      clean[z] = positions[z] ?? null;
    }
    setPositions(clean);
    if (nextMode === '4x4') {
      setLiberos([null, null]);
      setSelectedLiberoSlot(null);
    }
    setSelectedZone(null);
  };

  const handleZoneClick = (zone: number) => {
    setSelectedLiberoSlot(null);
    setKeypadTarget({ kind: 'zone', zone });
  };

  const handleLiberoClick = (slot: 0 | 1) => {
    setSelectedZone(null);
    setKeypadTarget({ kind: 'libero', slot });
  };

  const placePlayerNumber = (num: number | null, zone: number) => {
    setPositions((prev) => {
      const next = { ...prev };
      if (num !== null) {
        for (const z of getZoneIds(mode)) {
          if (z !== zone && next[z] === num) {
            next[z] = prev[zone] ?? null;
          }
        }
      }
      next[zone] = num;
      return next;
    });
    if (num !== null) {
      setLiberos((prev) => [
        prev[0] === num ? null : prev[0],
        prev[1] === num ? null : prev[1],
      ]);
      const p = activeTeam?.players.find((pl) => pl.number === num);
      if (p?.isCaptain && captainNumber === null) {
        setCaptainNumber(num);
      }
    }
  };

  const handleBenchPlayerTap = (player: Player) => {
    // If libero slot is selected, or player is flagged libero and no court zone selected -> place in libero
    if (selectedLiberoSlot !== null) {
      setPositions((prev) => {
        const next = { ...prev };
        for (const z of getZoneIds(mode)) {
          if (next[z] === player.number) next[z] = null;
        }
        return next;
      });
      setLiberos((prev) => {
        const next: [number | null, number | null] = [...prev];
        if (next[0] === player.number) next[0] = null;
        if (next[1] === player.number) next[1] = null;
        next[selectedLiberoSlot] = player.number;
        return next;
      });
      setSelectedLiberoSlot(null);
      return;
    }

    if (player.isLibero && selectedZone === null) {
      setPositions((prev) => {
        const next = { ...prev };
        for (const z of getZoneIds(mode)) {
          if (next[z] === player.number) next[z] = null;
        }
        return next;
      });
      setLiberos((prev) => {
        if (prev[0] === player.number || prev[1] === player.number) return prev;
        if (prev[0] === null) return [player.number, prev[1]];
        if (prev[1] === null) return [prev[0], player.number];
        return [player.number, prev[1]];
      });
      return;
    }

    // Place in selected zone, or first empty zone
    const zones = getZoneIds(mode);
    const targetZone =
      selectedZone ?? zones.find((z) => positions[z] === null) ?? 1;
    placePlayerNumber(player.number, targetZone);

    // Advance selection automatically to next empty zone for ultra-fast entry
    const nextEmpty = zones.find(
      (z) => z !== targetZone && positions[z] === null
    );
    setSelectedZone(nextEmpty ?? null);
  };

  const handleRotate = (dir: 'cw' | 'ccw') => {
    setPositions((prev) => rotatePositions(prev, mode, dir));
    setSelectedZone(null);
  };

  const handleCopyPreviousSet = () => {
    const prevSet = (setNumber > 1 ? setNumber - 1 : 1) as SetNumber;
    const saved = setHistory[prevSet];
    if (!saved) {
      showToast('warn', `No hay alineación previa guardada en el Set ${prevSet}.`);
      return;
    }
    setPositions({ ...saved.positions });
    setLiberos([...saved.liberos]);
    setCaptainNumber(saved.captainNumber);
    showToast('ok', `Copiado del Set ${prevSet}. Pulsa "Rotar" si quieres avanzar un turno.`);
  };

  const handleSaveTemplate = async () => {
    const defaultName = `${activeTeam?.name || 'Alineación'} · Set ${setNumber}`;
    const name = window.prompt('Nombre para guardar esta plantilla:', defaultName);
    if (!name?.trim()) return;
    await saveTemplate({
      id: crypto.randomUUID(),
      name: name.trim(),
      mode,
      teamId: selectedTeamId || undefined,
      positions: { ...positions },
      liberos: [...liberos],
      captainNumber,
      updatedAt: Date.now(),
    });
    await onRefreshData();
    showToast('ok', `Plantilla "${name.trim()}" guardada localmente.`);
  };

  const handleApplyTemplate = (tpl: SavedLineupTemplate) => {
    setMode(tpl.mode);
    setPositions({ ...tpl.positions });
    setLiberos([...tpl.liberos]);
    setCaptainNumber(tpl.captainNumber);
    setShowTemplates(false);
    showToast('ok', `Plantilla "${tpl.name}" cargada.`);
  };

  const snapshotCurrentSet = () => {
    setSetHistory((prev) => ({
      ...prev,
      [setNumber]: {
        positions: { ...positions },
        liberos: [...liberos],
        captainNumber,
      },
    }));
  };

  const handleSendLineup = async () => {
    if (!validation.valid) {
      showToast('warn', validation.errors[0]);
      return;
    }
    const cleanCode = normalizeMatchCode(matchCode);
    if (cleanCode.length < 4) {
      showToast('warn', 'Introduce el código del partido del árbitro (o escanea su QR).');
      return;
    }

    snapshotCurrentSet();

    const submission: LineupSubmission = {
      id: crypto.randomUUID(),
      matchCode: cleanCode,
      mode,
      setNumber,
      side,
      teamName: activeTeam?.name,
      positions: { ...positions },
      liberos: [...liberos],
      captainNumber,
      submittedAt: Date.now(),
      channel: 'local',
      status: 'pending',
    };

    const res = await submitLineup(submission);
    setHasUnsentChanges(false);
    await onRefreshData();

    if (res.delivered === 'cloud') {
      showToast('ok', `Set ${setNumber} enviado en línea al partido #${cleanCode}.`);
    } else if (res.delivered === 'local-match') {
      showToast('ok', `Set ${setNumber} entregado directamente al partido #${cleanCode}.`);
    } else {
      showToast(
        'ok',
        `Guardado en cola de envío. Si estás sin cobertura en el pabellón, pulsa "QR / Hoja".`
      );
      setShowQrOut(true);
    }
  };

  const handleOpenQrOut = () => {
    if (!validation.valid) {
      showToast('warn', validation.errors[0]);
      return;
    }
    snapshotCurrentSet();
    setHasUnsentChanges(false);
    setShowQrOut(true);
  };

  const compactQrPayload = useMemo(
    () =>
      encodeLineupCompact({
        matchCode: matchCode || '0000X',
        mode,
        setNumber,
        side,
        teamName: activeTeam?.name,
        positions,
        liberos,
        captainNumber,
      }),
    [matchCode, mode, setNumber, side, activeTeam?.name, positions, liberos, captainNumber]
  );

  // Team management handlers
  const editingTeam = teams.find((t) => t.id === editingTeamId);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamNameInput.trim()) return;
    const newTeam: TeamRoster = {
      id: crypto.randomUUID(),
      name: teamNameInput.trim(),
      category: teamCatInput.trim() || undefined,
      mode: teamModeInput,
      color: teamColorInput,
      players: [],
      updatedAt: Date.now(),
    };
    await saveTeam(newTeam);
    await onRefreshData();
    setTeamNameInput('');
    setTeamCatInput('');
    setEditingTeamId(newTeam.id);
    setSelectedTeamId(newTeam.id);
    showToast('ok', `Equipo "${newTeam.name}" creado.`);
  };

  const handleAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeam) return;
    const num = Number(newPlayerNumber);
    if (!Number.isInteger(num) || num < 1 || num > 99) {
      showToast('warn', 'Dorsal debe estar entre 1 y 99.');
      return;
    }
    if (editingTeam.players.some((p) => p.number === num)) {
      showToast('warn', `Ya existe el dorsal #${num} en este equipo.`);
      return;
    }
    const newPlayer: Player = {
      id: crypto.randomUUID(),
      number: num,
      name: newPlayerName.trim() || `Jugador ${num}`,
      role: newPlayerRole,
      isLibero: newPlayerRole === 'LIB',
      isCaptain: editingTeam.players.length === 0,
    };
    const updated: TeamRoster = {
      ...editingTeam,
      players: [...editingTeam.players, newPlayer].sort((a, b) => a.number - b.number),
      updatedAt: Date.now(),
    };
    await saveTeam(updated);
    await onRefreshData();
    setNewPlayerNumber('');
    setNewPlayerName('');
  };

  const togglePlayerFlag = async (playerId: string, flag: 'isLibero' | 'isCaptain') => {
    if (!editingTeam) return;
    const updatedPlayers = editingTeam.players.map((p) => {
      if (flag === 'isCaptain') {
        return { ...p, isCaptain: p.id === playerId ? !p.isCaptain : false };
      }
      if (p.id === playerId) {
        const nextLib = !p.isLibero;
        return {
          ...p,
          isLibero: nextLib,
          role: nextLib ? ('LIB' as PlayerRole) : p.role === 'LIB' ? 'UNI' : p.role,
        };
      }
      return p;
    });
    await saveTeam({ ...editingTeam, players: updatedPlayers, updatedAt: Date.now() });
    await onRefreshData();
  };

  const removePlayer = async (playerId: string) => {
    if (!editingTeam) return;
    const updatedPlayers = editingTeam.players.filter((p) => p.id !== playerId);
    await saveTeam({ ...editingTeam, players: updatedPlayers, updatedAt: Date.now() });
    await onRefreshData();
  };

  return (
    <main className="mx-auto max-w-4xl px-3 pt-3 pb-28 sm:px-5">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-20 right-3 left-3 z-40 mx-auto max-w-md rounded-2xl px-4 py-3 text-xs font-bold shadow-xl transition ${
            toast.kind === 'ok'
              ? 'bg-emerald-700 text-white'
              : 'bg-amber-500 text-slate-950'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1">
        <button
          type="button"
          onClick={() => setSubTab('lineup')}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
            subTab === 'lineup'
              ? 'bg-white text-zinc-900 shadow-2xs'
              : 'text-zinc-600'
          }`}
        >
          <QrCode className="h-4 w-4" />
          <span>Alineación de Set</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('teams')}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
            subTab === 'teams'
              ? 'bg-white text-zinc-900 shadow-2xs'
              : 'text-zinc-600'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Mis Equipos ({teams.length})</span>
        </button>
      </div>

      {subTab === 'lineup' ? (
        <div className="space-y-4">
          {/* Match + Team Controls Card */}
          <section className="surface-card rounded-2xl p-3.5 sm:p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {/* Match Code + QR Scan */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Código del partido
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={matchCode}
                    onChange={(e) => setMatchCode(normalizeMatchCode(e.target.value))}
                    placeholder="Ej. 8775K"
                    maxLength={6}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-display text-lg font-extrabold tracking-widest text-slate-900 uppercase focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowScanMatch(true)}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white shadow-2xs active:scale-95"
                    title="Escanear QR del árbitro"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>QR</span>
                  </button>
                </div>
              </div>

              {/* Active Team selector + Game Mode */}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Plantilla equipo
                  </label>
                  <select
                    value={selectedTeamId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedTeamId(id);
                      const t = teams.find((x) => x.id === id);
                      if (t && t.mode !== mode) switchMode(t.mode);
                    }}
                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="">Entrada libre (sin plantilla)</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.mode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Modalidad
                  </label>
                  <div className="mt-1 grid h-10 grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                    {(['6x6', '4x4'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => switchMode(m)}
                        className={`rounded-lg text-xs font-bold transition ${
                          mode === m
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Set + Local/Visitante */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-1">
                <span className="mr-1 text-[11px] font-bold uppercase text-slate-500">
                  Set:
                </span>
                {SET_NUMBERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      snapshotCurrentSet();
                      setSetNumber(s);
                      if (setHistory[s]) {
                        setPositions({ ...setHistory[s]!.positions });
                        setLiberos([...setHistory[s]!.liberos]);
                        setCaptainNumber(setHistory[s]!.captainNumber);
                      }
                    }}
                    className={`h-8 w-8 rounded-lg font-display text-sm font-extrabold transition active:scale-95 ${
                      setNumber === s
                        ? 'bg-[#173F68] text-white shadow-2xs'
                        : setHistory[s]
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setSide('A')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    side === 'A'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Local
                </button>
                <button
                  type="button"
                  onClick={() => setSide('B')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    side === 'B'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Visitante
                </button>
              </div>
            </div>
          </section>

          {/* Main Court + Bench Layout */}
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Court & Quick Actions */}
            <div className="space-y-3 lg:col-span-7">
              <CourtBoard
                mode={mode}
                positions={positions}
                liberos={liberos}
                captainNumber={captainNumber}
                players={activeTeam?.players || []}
                teamColor={activeTeam?.color || '#dc2626'}
                teamLabel={activeTeam?.name || (side === 'A' ? 'Equipo Local' : 'Equipo Visitante')}
                selectedZone={selectedZone}
                selectedLiberoSlot={selectedLiberoSlot}
                onZoneClick={handleZoneClick}
                onLiberoClick={handleLiberoClick}
                onDropPlayerOnZone={(zone, jersey) => placePlayerNumber(jersey, zone)}
                onSwapZones={(from, to) =>
                  setPositions((prev) => ({
                    ...prev,
                    [from]: prev[to] ?? null,
                    [to]: prev[from] ?? null,
                  }))
                }
              />

              {/* Action Pill Bar */}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleRotate('ccw')}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 shadow-2xs active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Rotar ↺</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRotate('cw')}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 shadow-2xs active:scale-95"
                >
                  <RotateCw className="h-3.5 w-3.5 text-amber-600" />
                  <span>Rotar ↻</span>
                </button>
                {setNumber > 1 && (
                  <button
                    type="button"
                    onClick={handleCopyPreviousSet}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 shadow-2xs active:scale-95"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar Set {setNumber - 1}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 shadow-2xs active:scale-95"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span>Guardar plantilla</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 shadow-2xs active:scale-95"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Plantillas ({templates.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPositions(createEmptyPositions(mode));
                    setLiberos([null, null]);
                    setCaptainNumber(null);
                    setSelectedZone(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 active:scale-95"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Limpiar</span>
                </button>
              </div>

              {/* Saved Templates Drawer */}
              {showTemplates && (
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                  <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                    Plantillas guardadas
                  </h4>
                  {templates.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aún no tienes plantillas guardadas. Pulsa "Guardar plantilla" cuando tengas un sexteto listo.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {templates.map((tpl) => (
                        <div
                          key={tpl.id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => handleApplyTemplate(tpl)}
                            className="flex-1 text-left"
                          >
                            <span className="text-xs font-bold text-slate-900">
                              {tpl.name}
                            </span>
                            <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {tpl.mode}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteTemplate(tpl.id);
                              await onRefreshData();
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            aria-label="Eliminar plantilla"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bench & Validation Column */}
            <div className="space-y-3 lg:col-span-5">
              {/* Validation Status */}
              <div className="space-y-2">
                {validation.valid ? (
                  <div className="flex items-center gap-2 border-l-4 border-emerald-600 bg-white px-3 py-2.5 text-xs font-semibold text-emerald-900 ring-1 ring-zinc-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Alineación reglamentaria lista para enviar.</span>
                  </div>
                ) : (
                  <div className="space-y-1 border-l-4 border-rose-600 bg-rose-50 px-3 py-2.5 text-xs text-rose-950 ring-1 ring-rose-200">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>Revisa antes de enviar:</span>
                    </div>
                    <ul className="list-disc pl-5 text-[11px] font-medium">
                      {validation.errors.map((err) => (
                        <li key={err}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {validation.warnings.length > 0 && (
                  <div className="space-y-1 border-l-4 border-amber-500 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 ring-1 ring-amber-200">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                      <span>Aviso reglamentario</span>
                    </div>
                    <ul className="list-disc pl-5 text-[11px] font-medium">
                      {validation.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Roster Bench */}
              <div className="surface-card rounded-2xl p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                      {activeTeam ? `Banquillo · ${activeTeam.name}` : 'Entrada rápida'}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {selectedZone
                        ? `Toca un jugador para colocarlo en Zona ${ROMAN_ZONES[selectedZone]}`
                        : selectedLiberoSlot !== null
                          ? `Toca un jugador para Líbero ${selectedLiberoSlot + 1}`
                          : 'Toca un jugador para asignarlo o arrástralo a la pista'}
                    </p>
                  </div>
                  {!activeTeam && (
                    <button
                      type="button"
                      onClick={() => setSubTab('teams')}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                    >
                      + Crear equipo
                    </button>
                  )}
                </div>

                {activeTeam && activeTeam.players.length > 0 ? (
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-2">
                    {activeTeam.players.map((p) => {
                      const inUse = usedNumbers.has(p.number);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              'application/voley-jersey',
                              String(p.number)
                            );
                          }}
                          onClick={() => handleBenchPlayerTap(p)}
                          className={`flex items-center gap-2 rounded-xl border p-2 text-left transition active:scale-95 ${
                            inUse
                              ? 'border-slate-200 bg-slate-100 opacity-50'
                              : 'border-slate-200 bg-white hover:border-slate-900 shadow-2xs'
                          }`}
                        >
                          <span
                            style={{
                              backgroundColor: p.isLibero
                                ? '#0f172a'
                                : activeTeam.color,
                            }}
                            className="jersey-disc flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-lg font-extrabold text-white"
                          >
                            {p.number}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {p.name}
                            </p>
                            <div className="flex items-center gap-1">
                              <span
                                className={`rounded border px-1 text-[9px] font-bold ${
                                  ROLE_BADGE_COLORS[p.role]
                                }`}
                              >
                                {p.role}
                              </span>
                              {p.isCaptain && (
                                <span
                                  title="Capitán"
                                  className="rounded border border-zinc-300 bg-zinc-100 px-1 text-[9px] font-extrabold text-zinc-900 underline decoration-2"
                                >
                                  C
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                    Pulsa directamente sobre cualquier círculo de la pista para introducir el dorsal con el teclado numérico gigante, o crea tu plantilla en <strong>Mis Equipos</strong>.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="fixed right-0 bottom-0 left-0 z-20 border-t border-slate-200/90 bg-white/90 px-3 py-2.5 backdrop-blur-xl safe-pb">
            <div className="mx-auto grid max-w-4xl grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleOpenQrOut}
                className="flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 shadow-2xs hover:bg-slate-50 active:scale-[0.99] sm:text-sm"
              >
                <QrCode className="h-4 w-4 text-[#1E4F80]" />
                <span>QR / Hoja Offline</span>
              </button>
              <button
                type="button"
                onClick={handleSendLineup}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#173F68] to-[#0D1B2A] text-xs font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.99] sm:text-sm"
              >
                <Send className="h-4 w-4" />
                <span>Enviar Set {setNumber}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Teams Management Tab */
        <div className="grid gap-4 md:grid-cols-12">
          {/* Create Team + Team List */}
          <div className="space-y-4 md:col-span-5">
            <form
              onSubmit={handleCreateTeam}
              className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Plus className="h-4 w-4 text-amber-600" />
                <span>Nuevo Equipo</span>
              </h3>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  required
                  value={teamNameInput}
                  onChange={(e) => setTeamNameInput(e.target.value)}
                  placeholder="Nombre del equipo (ej. CV Juvenil A)"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
                />
                <input
                  type="text"
                  value={teamCatInput}
                  onChange={(e) => setTeamCatInput(e.target.value)}
                  placeholder="Categoría (opcional)"
                  className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-medium focus:border-slate-900 focus:bg-white focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                    {(['6x6', '4x4'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTeamModeInput(m)}
                        className={`rounded-lg px-3 py-1 text-xs font-bold ${
                          teamModeInput === m
                            ? 'bg-slate-900 text-white'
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
                        onClick={() => setTeamColorInput(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`h-6 w-6 rounded-full ${
                          teamColorInput === c.hex
                            ? 'ring-2 ring-slate-900 ring-offset-2'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  className="h-10 w-full rounded-xl bg-slate-900 text-xs font-bold text-white active:scale-[0.99]"
                >
                  Crear equipo
                </button>
              </div>
            </form>

            <button
              type="button"
              onClick={() => setShowScanTeam(true)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white text-xs font-extrabold text-slate-800 transition hover:border-slate-900 active:scale-[0.99]"
            >
              <ScanLine className="h-4 w-4 text-amber-600" />
              <span>Importar equipo por QR o enlace</span>
            </button>

            <div className="space-y-2">
              {teams.map((t) => (
                <div
                  key={t.id}
                  onClick={() => setEditingTeamId(t.id)}
                  className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3.5 transition ${
                    editingTeamId === t.id
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-4 w-4 shrink-0 rounded-full ring-2 ring-white"
                      style={{ backgroundColor: t.color }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold">{t.name}</p>
                      <p
                        className={`text-[11px] ${
                          editingTeamId === t.id ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {t.players.length} jugadores · {t.mode}
                        {t.category ? ` · ${t.category}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (!window.confirm(`¿Eliminar el equipo "${t.name}"?`)) return;
                      await deleteTeam(t.id);
                      if (editingTeamId === t.id) setEditingTeamId(null);
                      await onRefreshData();
                    }}
                    className={`p-1.5 rounded-lg ${
                      editingTeamId === t.id
                        ? 'text-slate-300 hover:text-rose-300'
                        : 'text-slate-400 hover:text-rose-600'
                    }`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Roster Editor */}
          <div className="md:col-span-7">
            {editingTeam ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Plantilla · {editingTeam.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Añade dorsales una vez y úsalos toda la temporada.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSharingTeam(editingTeam)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 active:scale-95"
                    >
                      <Share2 className="h-3.5 w-3.5 text-amber-600" />
                      <span>Compartir QR / Enlace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeamId(editingTeam.id);
                        setSubTab('lineup');
                      }}
                      className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950"
                    >
                      Usar en pista
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={handleAddPlayer}
                  className="mb-4 grid grid-cols-12 gap-2 rounded-2xl bg-slate-50 p-2.5"
                >
                  <input
                    type="number"
                    min={1}
                    max={99}
                    required
                    value={newPlayerNumber}
                    onChange={(e) => setNewPlayerNumber(e.target.value)}
                    placeholder="Nº"
                    className="col-span-3 h-10 rounded-xl border border-slate-300 bg-white px-2 text-center font-bold text-slate-900"
                  />
                  <input
                    type="text"
                    value={newPlayerName}
                    onChange={(e) => setNewPlayerName(e.target.value)}
                    placeholder="Nombre"
                    className="col-span-5 h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                  />
                  <select
                    value={newPlayerRole}
                    onChange={(e) => setNewPlayerRole(e.target.value as PlayerRole)}
                    className="col-span-4 h-10 rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
                  >
                    {Object.entries(ROLE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {k} · {label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="col-span-12 flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-bold text-white active:scale-[0.99]"
                  >
                    <UserPlus className="h-4 w-4 text-amber-400" />
                    <span>Añadir jugador</span>
                  </button>
                </form>

                {editingTeam.players.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Todavía no hay jugadores en este equipo.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {editingTeam.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            style={{
                              backgroundColor: p.isLibero
                                ? '#0f172a'
                                : editingTeam.color,
                            }}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black text-white"
                          >
                            {p.number}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {p.name}
                            </p>
                            <span className="text-[10px] font-semibold text-slate-500">
                              {ROLE_LABELS[p.role]}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => togglePlayerFlag(p.id, 'isLibero')}
                            title="Líbero"
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                              p.isLibero
                                ? 'bg-slate-900 text-amber-300'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            <Shield className="inline h-3.5 w-3.5" /> L
                          </button>
                          <button
                            type="button"
                            onClick={() => togglePlayerFlag(p.id, 'isCaptain')}
                            title="Capitán"
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                              p.isCaptain
                                ? 'bg-zinc-900 text-white underline decoration-amber-400 decoration-2'
                                : 'bg-zinc-100 text-zinc-500'
                            }`}
                          >
                            C
                          </button>
                          <button
                            type="button"
                            onClick={() => removePlayer(p.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-[220px] items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/60 p-6 text-center text-xs font-medium text-slate-500">
                Selecciona un equipo de la lista o crea uno nuevo para gestionar su plantilla.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Zone Player Picker + Numeric Keypad Modal */}
      <ZonePickerModal
        open={keypadTarget !== null}
        title={
          keypadTarget?.kind === 'zone'
            ? `Zona ${ROMAN_ZONES[keypadTarget.zone]}`
            : keypadTarget?.kind === 'libero'
              ? `Líbero ${keypadTarget.slot + 1}`
              : ''
        }
        mode={mode}
        targetKind={keypadTarget?.kind === 'libero' ? 'libero' : 'zone'}
        targetZone={keypadTarget?.kind === 'zone' ? keypadTarget.zone : undefined}
        initialNumber={
          keypadTarget?.kind === 'zone'
            ? positions[keypadTarget.zone] ?? null
            : keypadTarget?.kind === 'libero'
              ? liberos[keypadTarget.slot]
              : null
        }
        usedNumbers={(() => {
          const currentVal =
            keypadTarget?.kind === 'zone'
              ? positions[keypadTarget.zone] ?? null
              : keypadTarget?.kind === 'libero'
                ? liberos[keypadTarget.slot]
                : null;
          return Array.from(usedNumbers).filter((n) => n !== currentVal);
        })()}
        players={activeTeam?.players || []}
        teamColor={activeTeam?.color || '#dc2626'}
        positions={positions}
        liberos={liberos}
        isCaptain={
          keypadTarget?.kind === 'zone' &&
          positions[keypadTarget.zone] !== null &&
          positions[keypadTarget.zone] === captainNumber
        }
        allowCaptainToggle={keypadTarget?.kind === 'zone'}
        onSelectNumber={(num, makeCaptain) => {
          if (!keypadTarget) return;
          if (keypadTarget.kind === 'zone') {
            placePlayerNumber(num, keypadTarget.zone);
            if (makeCaptain && num !== null) {
              setCaptainNumber(num);
            } else if (!makeCaptain && positions[keypadTarget.zone] === captainNumber) {
              setCaptainNumber(null);
            }
          } else {
            setPositions((prev) => {
              const next = { ...prev };
              if (num !== null) {
                for (const z of getZoneIds(mode)) {
                  if (next[z] === num) next[z] = null;
                }
              }
              return next;
            });
            setLiberos((prev) => {
              const next: [number | null, number | null] = [...prev];
              if (num !== null) {
                if (next[0] === num) next[0] = null;
                if (next[1] === num) next[1] = null;
              }
              next[keypadTarget.slot] = num;
              return next;
            });
          }
          setSelectedZone(null);
          setSelectedLiberoSlot(null);
        }}
        onClose={() => setKeypadTarget(null)}
      />

      {/* Offline QR + Digital Sheet Modal */}
      <QrDisplayModal
        open={showQrOut}
        title={`Entrega Set ${setNumber} · ${side === 'A' ? 'Local' : 'Visitante'}`}
        subtitle={`Partido #${normalizeMatchCode(matchCode) || 'SIN-CÓDIGO'} · Escanea desde el móvil del árbitro`}
        payload={compactQrPayload}
        lineupPreview={{
          mode,
          setNumber,
          side,
          matchCode: normalizeMatchCode(matchCode) || '0000X',
          teamName: activeTeam?.name,
          teamColor: activeTeam?.color,
          positions,
          liberos,
          captainNumber,
          players: activeTeam?.players,
        }}
        onClose={() => setShowQrOut(false)}
      />

      {/* Match Invite QR Scanner */}
      <QrScannerModal
        open={showScanMatch}
        title="Unirse a partido por QR o código"
        placeholder="Pega código VM1|..., URL o código (ej. 8775K)"
        onDetected={(raw) => {
          const parsed = decodeMatchInvite(raw);
          if (!parsed.ok) return { ok: false, error: parsed.error };
          setMatchCode(parsed.code);
          if (parsed.mode) switchMode(parsed.mode);
          showToast('ok', `Conectado al partido #${parsed.code}`);
          return { ok: true };
        }}
        onClose={() => setShowScanMatch(false)}
      />

      {/* Share Team QR + Link + File Modal */}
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
            a.download = `${sharingTeam.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || 'equipo'}.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast('ok', `Archivo de "${sharingTeam.name}" descargado.`);
          }}
          onClose={() => setSharingTeam(null)}
        />
      )}

      {/* Import Team QR / Link / File Scanner */}
      <QrScannerModal
        open={showScanTeam}
        title="Importar plantilla de equipo"
        placeholder="Pega enlace (?team=...), código VT1|... o carga un archivo .json"
        allowFileImport
        onDetected={(raw) => {
          const decoded = decodeTeamShare(raw);
          if (!decoded.ok) return { ok: false, error: decoded.error };
          saveTeam(decoded.team).then(async () => {
            await onRefreshData();
            setEditingTeamId(decoded.team.id);
            setSelectedTeamId(decoded.team.id);
            showToast(
              'ok',
              `Equipo "${decoded.team.name}" (${decoded.team.players.length} jug.) importado.`
            );
          });
          return { ok: true };
        }}
        onClose={() => setShowScanTeam(false)}
      />
    </main>
  );
}
