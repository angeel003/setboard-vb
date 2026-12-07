import { useCallback, useEffect, useState } from 'react';
import type {
  GameMode,
  RefereeMatch,
  SavedLineupTemplate,
  TeamRoster,
} from './types/volleyball';
import { createDemoData, normalizeMatchCode } from './lib/volleyball';
import { decodeTeamShare } from './lib/compactCodec';
import {
  isStoragePersisted,
  listMatches,
  listOutbox,
  listTeams,
  listTemplates,
  requestPersistentStorage,
  saveMatch,
  saveTeam,
  saveTemplate,
} from './lib/storage';
import {
  flushOutbox,
  isCloudConfigured,
  subscribeLocalSync,
} from './services/sync';
import { TopBar } from './components/TopBar';
import { InstallAndBackupModal } from './components/InstallAndBackupModal';
import { HomeView } from './views/HomeView';
import { CoachView } from './views/CoachView';
import { RefereeListView } from './views/RefereeListView';
import { RefereeMatchView } from './views/RefereeMatchView';

type Screen =
  | { view: 'home' }
  | {
      view: 'coach';
      joinCode?: string;
      joinMode?: GameMode;
      subTab?: 'lineup' | 'teams';
      teamId?: string;
      notice?: string;
    }
  | { view: 'referee-list' }
  | { view: 'referee-match'; matchId: string };

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [screen, setScreen] = useState<Screen>({ view: 'home' });
  const [teams, setTeams] = useState<TeamRoster[]>([]);
  const [templates, setTemplates] = useState<SavedLineupTemplate[]>([]);
  const [matches, setMatches] = useState<RefereeMatch[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isPersisted, setIsPersisted] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallBackup, setShowInstallBackup] = useState(false);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true);

  const refreshData = useCallback(async () => {
    const [t, tpl, m, ob] = await Promise.all([
      listTeams(),
      listTemplates(),
      listMatches(),
      listOutbox(),
    ]);
    setTeams(t);
    setTemplates(tpl);
    setMatches(m);
    setPendingCount(ob.length);
  }, []);

  // Boot: request persistent storage, load IndexedDB, parse ?join=...
  useEffect(() => {
    requestPersistentStorage().then(setIsPersisted);
    isStoragePersisted().then((p) => {
      if (p) setIsPersisted(true);
    });
    refreshData();

    const params = new URLSearchParams(window.location.search);
    const join = params.get('join');
    const teamParam = params.get('team');

    if (teamParam) {
      const decoded = decodeTeamShare(teamParam);
      if (decoded.ok) {
        saveTeam(decoded.team).then(async () => {
          await refreshData();
          window.history.replaceState({}, '', window.location.pathname);
          setScreen({
            view: 'coach',
            subTab: 'teams',
            teamId: decoded.team.id,
            notice: `Equipo "${decoded.team.name}" (${decoded.team.players.length} jug.) importado desde enlace.`,
          });
        });
        return;
      }
    }

    if (join) {
      const modeParam = params.get('mode') === '4x4' ? '4x4' : '6x6';
      setScreen({
        view: 'coach',
        joinCode: normalizeMatchCode(join),
        joinMode: modeParam,
      });
    }
  }, [refreshData]);

  // Connectivity + PWA install prompt + BroadcastChannel sync
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      flushOutbox().then(() => refreshData());
    };
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    const unsubSync = subscribeLocalSync(() => {
      refreshData();
    });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      unsubSync();
    };
  }, [refreshData]);

  const handleLoadDemo = async () => {
    const demo = createDemoData();
    await Promise.all([
      saveTeam(demo.team),
      saveTeam(demo.rivalTeam),
      saveTemplate(demo.template),
      saveMatch(demo.match),
    ]);
    await refreshData();
  };

  const handleTriggerInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const activeMatch =
    screen.view === 'referee-match'
      ? matches.find((m) => m.id === screen.matchId)
      : undefined;

  const headerInfo = (() => {
    if (screen.view === 'coach') {
      return {
        title: 'Entrenador · Alineaciones',
        subtitle: 'Autoguardado local al instante',
        onBack: () => setScreen({ view: 'home' }),
      };
    }
    if (screen.view === 'referee-list') {
      return {
        title: 'Árbitro · Partidos',
        subtitle: 'Gestión de encuentros y QR',
        onBack: () => setScreen({ view: 'home' }),
      };
    }
    if (screen.view === 'referee-match') {
      return {
        title: activeMatch ? `Partido #${activeMatch.code}` : 'Partido',
        subtitle: activeMatch
          ? `${activeMatch.teamAName} vs ${activeMatch.teamBName}`
          : undefined,
        onBack: () => setScreen({ view: 'referee-list' }),
      };
    }
    return {
      title: 'SetBoard',
      subtitle: 'Rotaciones 6x6 y Minivoley · Offline-First',
      onBack: undefined,
    };
  })();

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-zinc-900">
      <TopBar
        title={headerInfo.title}
        subtitle={headerInfo.subtitle}
        onBack={headerInfo.onBack}
        isOnline={isOnline}
        pendingCount={pendingCount}
        cloudConfigured={isCloudConfigured()}
        onRetrySync={() => flushOutbox().then(() => refreshData())}
        onOpenInstallBackup={() => setShowInstallBackup(true)}
      />

      {screen.view === 'home' && (
        <HomeView
          matches={matches}
          teams={teams}
          templateCount={templates.length}
          onGoReferee={() => setScreen({ view: 'referee-list' })}
          onOpenMatch={(matchId) => setScreen({ view: 'referee-match', matchId })}
          onGoCoach={(opts) =>
            setScreen({
              view: 'coach',
              subTab: opts?.subTab,
              teamId: opts?.teamId,
              notice: opts?.notice,
            })
          }
          onCreateTeam={async (team) => {
            await saveTeam(team);
            await refreshData();
          }}
          onLoadDemo={handleLoadDemo}
        />
      )}

      {screen.view === 'coach' && (
        <CoachView
          teams={teams}
          templates={templates}
          initialJoinCode={screen.joinCode}
          initialJoinMode={screen.joinMode}
          initialSubTab={screen.subTab}
          initialTeamId={screen.teamId}
          initialNotice={screen.notice}
          onRefreshData={refreshData}
        />
      )}

      {screen.view === 'referee-list' && (
        <RefereeListView
          matches={matches}
          onOpenMatch={(matchId) => setScreen({ view: 'referee-match', matchId })}
          onRefreshData={refreshData}
        />
      )}

      {screen.view === 'referee-match' && activeMatch && (
        <RefereeMatchView
          match={activeMatch}
          onUpdateMatch={async (updated) => {
            setMatches((prev) =>
              prev.map((m) => (m.id === updated.id ? updated : m))
            );
            await refreshData();
          }}
        />
      )}

      <InstallAndBackupModal
        open={showInstallBackup}
        canInstallPrompt={Boolean(installPrompt)}
        isStandalone={isStandalone}
        isPersisted={isPersisted}
        onTriggerInstall={handleTriggerInstall}
        onDataImported={refreshData}
        onClose={() => setShowInstallBackup(false)}
      />
    </div>
  );
}

export default App;
