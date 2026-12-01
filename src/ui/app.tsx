import { useEffect, useState } from 'preact/hooks';
import type { Store } from '../store';
import { isIOS, isStandalone } from '../platform';
import { DialogHost, Icon, NavContext, StoreContext, BackButton, type Route } from './components';
import { TodayScreen } from './today';
import { WorkoutScreen } from './workout';
import { LiftDetailScreen } from './liftDetail';
import { AddLiftScreen, ProgramScreen } from './program';
import { HistoryScreen, SessionScreen } from './history';
import { BodyWeightsScreen, ProgressScreen } from './progress';
import { AboutScreen, BackupsScreen, PlatesScreen, SettingsScreen } from './settings';
import { InstallGuide } from './install';

type Tab = 'today' | 'program' | 'history' | 'progress' | 'settings';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'program', label: 'Program', icon: 'program' },
  { id: 'history', label: 'History', icon: 'calendar' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
];

const INSTALL_SEEN_KEY = 'fivefold-install-guide-seen';

export function App({ store, update }: { store: Store; update: UpdateSignal }) {
  const [, setVersion] = useState(0);
  const [tab, setTab] = useState<Tab>('today');
  const [stack, setStack] = useState<Route[]>([]);
  const [showInstall, setShowInstall] = useState(() => {
    if (isStandalone()) return false;
    try { return localStorage.getItem(INSTALL_SEEN_KEY) !== '1'; } catch { return true; }
  });
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => store.subscribe(() => setVersion((v) => v + 1)), [store]);
  useEffect(() => update.listen(() => setUpdateReady(true)), [update]);
  useEffect(() => {
    const save = () => { void store.flush(); };
    const onVisibility = () => { if (document.visibilityState === 'hidden') save(); else setVersion((v) => v + 1); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', save);
    };
  }, [store]);

  const nav = {
    push: (r: Route) => setStack((s) => [...s, r]),
    pop: () => setStack((s) => s.slice(0, -1)),
  };
  const goTo = (t: Tab) => { setStack([]); setTab(t); };
  const closeInstall = () => {
    try { localStorage.setItem(INSTALL_SEEN_KEY, '1'); } catch { /* fine */ }
    setShowInstall(false);
  };

  const top = stack[stack.length - 1];

  return (
    <StoreContext.Provider value={store}>
      <NavContext.Provider value={nav}>
        <DialogHost>
          <div class="screen">
            <main class="screen-body" style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
              {store.notice && (
                <div class="banner warn" role="alert">
                  <span class="grow" style={{ flex: 1 }}>{store.notice}</span>
                  <button class="icon-btn" aria-label="Dismiss" onClick={() => store.setNotice(null)}><Icon name="close" size={18} /></button>
                </div>
              )}
              {updateReady && !store.data.active && (
                <button class="banner" style={{ width: '100%', textAlign: 'left' }} onClick={async () => { await store.flush(); update.apply(); }}>
                  <span class="grow" style={{ flex: 1 }}><strong>Update ready.</strong> Tap to restart Fivefold with the new version.</span>
                  <span aria-hidden="true">›</span>
                </button>
              )}
              {tab === 'today' && <TodayScreen onGoTo={goTo} />}
              {tab === 'program' && <ProgramScreen />}
              {tab === 'history' && <HistoryScreen />}
              {tab === 'progress' && <ProgressScreen />}
              {tab === 'settings' && <SettingsScreen onShowInstall={() => setShowInstall(true)} />}
            </main>
            <nav class="tabbar" aria-label="Sections">
              {TABS.map((t) => (
                <button key={t.id} aria-current={tab === t.id && !top ? 'page' : undefined} onClick={() => goTo(t.id)}>
                  <Icon name={t.icon} />
                  {t.label}
                </button>
              ))}
            </nav>
          </div>

          {top && (
            <div class="screen modal" style={{ zIndex: 15 }} key={stack.length}>
              <RouteView route={top} />
            </div>
          )}

          {store.workoutOpen && <WorkoutScreen />}
          {showInstall && <InstallGuide onClose={closeInstall} ios={isIOS()} />}
        </DialogHost>
      </NavContext.Provider>
    </StoreContext.Provider>
  );
}

function RouteView({ route }: { route: Route }) {
  switch (route.kind) {
    case 'lift': return <LiftDetailScreen liftId={route.id} left={<BackButton />} />;
    case 'session': return <SessionScreen id={route.id} />;
    case 'addLift': return <AddLiftScreen workoutIndex={route.workoutIndex} />;
    case 'bodyWeights': return <BodyWeightsScreen />;
    case 'plates': return <PlatesScreen />;
    case 'backups': return <BackupsScreen />;
    case 'about': return <AboutScreen />;
  }
}

/** Lets the service worker code tell the UI an update is waiting, and apply it on request. */
export interface UpdateSignal {
  listen: (fn: () => void) => () => void;
  apply: () => void;
}
