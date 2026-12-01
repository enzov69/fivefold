/** Shared app context: the store, and navigation between screens. */

import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Store } from '../state/store';

export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreContext.Provider');
  return store;
}

export type Tab = 'today' | 'program' | 'history' | 'progress' | 'settings';

/** Screens pushed over the tabs. */
export type Route =
  | { kind: 'lift'; id: string }
  | { kind: 'session'; id: string }
  | { kind: 'addLift'; workoutIndex: number }
  | { kind: 'bodyWeights' }
  | { kind: 'plates' }
  | { kind: 'backups' }
  | { kind: 'about' };

export interface Nav {
  push: (route: Route) => void;
  pop: () => void;
  goTo: (tab: Tab) => void;
}

export const NavContext = createContext<Nav>({ push: () => undefined, pop: () => undefined, goTo: () => undefined });

export const useNav = (): Nav => useContext(NavContext);
