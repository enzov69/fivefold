import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { deviceFlag, isIOS, isStandalone } from '../platform/env';
import { unlockAudioOnTaps } from '../platform/sound';
import { keepScreenOn } from '../platform/wakeLock';
import type { Store } from '../state/store';
import { DialogHost } from '../ui/components/Dialog';
import { Icon, type IconName } from '../ui/components/Icon';
import { BackButton, Banner, BannerButton } from '../ui/components/layout';
import { useRestAlerts } from '../ui/hooks/useRestAlerts';
import { useTicker } from '../ui/hooks/useTicker';
import { HistoryScreen } from '../ui/screens/history/HistoryScreen';
import { SessionScreen } from '../ui/screens/history/SessionScreen';
import { InstallGuide } from '../ui/screens/install/InstallGuide';
import { LiftDetailScreen } from '../ui/screens/lift/LiftDetailScreen';
import { AddLiftScreen } from '../ui/screens/program/AddLiftScreen';
import { ProgramScreen } from '../ui/screens/program/ProgramScreen';
import { BodyWeightsScreen } from '../ui/screens/progress/BodyWeightsScreen';
import { ProgressScreen } from '../ui/screens/progress/ProgressScreen';
import { AboutScreen } from '../ui/screens/settings/AboutScreen';
import { BackupsScreen } from '../ui/screens/settings/BackupsScreen';
import { PlatesScreen } from '../ui/screens/settings/PlatesScreen';
import { SettingsScreen } from '../ui/screens/settings/SettingsScreen';
import { SetupScreen } from '../ui/screens/setup/SetupScreen';
import { TodayScreen } from '../ui/screens/today/TodayScreen';
import { RestPill } from '../ui/screens/workout/RestBar';
import { WorkoutScreen } from '../ui/screens/workout/WorkoutScreen';
import { type Nav, NavContext, type Route, StoreContext, type Tab, useStore } from './context';
import type { UpdateSignal } from './serviceWorker';

const TABS: readonly { id: Tab; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'program', label: 'Program', icon: 'program' },
  { id: 'history', label: 'History', icon: 'calendar' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
];

const installGuideSeen = deviceFlag('fivefold-install-guide-seen');

/** Re-renders whenever the store changes, and when the app comes back to the front (so dates and timers are fresh). */
function useStoreUpdates(store: Store): void {
  const [, setVersion] = useState(0);
  useEffect(() => store.subscribe(() => setVersion((v) => v + 1)), [store]);
  useEffect(() => {
    const save = () => void store.flush();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save();
      else setVersion((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', save);
    };
  }, [store]);
}

export function App({ store, updates }: { store: Store; updates: UpdateSignal }) {
  useStoreUpdates(store);
  const [tab, setTab] = useState<Tab>('today');
  const [stack, setStack] = useState<Route[]>([]);
  // Each tab keeps its own scroll position, like a native tab bar.
  const body = useRef<HTMLElement>(null);
  const tabRef = useRef<Tab>(tab);
  const scrollByTab = useRef<Partial<Record<Tab, number>>>({});
  const [showInstall, setShowInstall] = useState(() => !isStandalone() && !installGuideSeen.get());
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => updates.listen(() => setUpdateReady(true)), [updates]);

  const nav = useMemo<Nav>(
    () => ({
      push: (r) => setStack((s) => [...s, r]),
      pop: () => setStack((s) => s.slice(0, -1)),
      goTo: (t) => {
        if (body.current) scrollByTab.current[tabRef.current] = body.current.scrollTop;
        setStack([]);
        setTab(t);
      },
    }),
    [],
  );

  const closeInstall = (remember: boolean) => {
    if (remember) installGuideSeen.set();
    setShowInstall(false);
  };
  const applyUpdate = async () => {
    await store.flush();
    updates.apply();
  };

  const top = stack.at(-1);
  const { active } = store.data;
  const screenOn = store.keepScreenAwake;
  useEffect(() => (screenOn ? keepScreenOn() : undefined), [screenOn]);
  useEffect(() => unlockAudioOnTaps(document), []);
  const workoutShowing = store.workoutOpen && (active !== null || store.summary !== null);
  const setupShowing = store.needsSetup;
  const restPill = active?.rest && !workoutShowing && !showInstall ? active.rest : null;

  useLayoutEffect(() => {
    tabRef.current = tab;
    if (body.current) body.current.scrollTop = scrollByTab.current[tab] ?? 0;
  }, [tab]);

  const onTab = (t: Tab) => {
    // Tapping the tab you're on goes back to its top.
    if (t === tab && !top) body.current?.scrollTo({ top: 0, behavior: 'smooth' });
    else nav.goTo(t);
  };

  return (
    <StoreContext.Provider value={store}>
      <NavContext.Provider value={nav}>
        <DialogHost>
          <div class="screen" inert={top !== undefined || workoutShowing || showInstall || setupShowing}>
            <main ref={body} class={restPill ? 'screen-body tab-body with-rest-pill' : 'screen-body tab-body'}>
              {store.notice && (
                <Banner tone="warn" onDismiss={() => store.dismissNotice()}>
                  {store.notice.text}
                </Banner>
              )}
              {updateReady && !active && (
                <BannerButton onClick={applyUpdate}>
                  <strong>Update ready.</strong> Tap to restart Fivefold with the new version.
                </BannerButton>
              )}
              {tab === 'today' && <TodayScreen />}
              {tab === 'program' && <ProgramScreen />}
              {tab === 'history' && <HistoryScreen />}
              {tab === 'progress' && <ProgressScreen />}
              {tab === 'settings' && <SettingsScreen onShowInstall={() => setShowInstall(true)} />}
            </main>
            <nav class="tabbar" aria-label="Sections">
              {TABS.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  aria-current={tab === t.id && !top ? 'page' : undefined}
                  onClick={() => onTab(t.id)}
                >
                  <Icon name={t.icon} />
                  {t.label}
                </button>
              ))}
            </nav>
          </div>

          {top && (
            <div
              class={restPill ? 'screen modal layer-route with-rest-pill' : 'screen modal layer-route'}
              key={stack.length}
              inert={workoutShowing || showInstall || setupShowing}
            >
              <RouteView route={top} />
            </div>
          )}

          {restPill && <RestPill rest={restPill} low={top !== undefined} onOpen={() => store.startWorkout()} />}
          {workoutShowing && <WorkoutScreen />}
          {setupShowing && (
            <div class="layer" inert={showInstall}>
              <SetupScreen />
            </div>
          )}
          {showInstall && <InstallGuide onClose={closeInstall} ios={isIOS()} />}
          <RestAlerts />
        </DialogHost>
      </NavContext.Provider>
    </StoreContext.Provider>
  );
}

/** Rest timer beeps, wherever you are in the app. Renders nothing. */
function RestAlerts() {
  const store = useStore();
  const rest = store.data.active?.rest ?? null;
  useTicker(rest ? 250 : null);
  useRestAlerts(rest, store.settings.sounds, store.now());
  return null;
}

function RouteView({ route }: { route: Route }) {
  switch (route.kind) {
    case 'lift':
      return <LiftDetailScreen liftId={route.id} left={<BackButton />} />;
    case 'session':
      return <SessionScreen id={route.id} />;
    case 'addLift':
      return <AddLiftScreen workoutIndex={route.workoutIndex} />;
    case 'bodyWeights':
      return <BodyWeightsScreen />;
    case 'plates':
      return <PlatesScreen />;
    case 'backups':
      return <BackupsScreen />;
    case 'about':
      return <AboutScreen />;
  }
}
