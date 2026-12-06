import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';

import {
  DENSITY_TIERS,
  type DensityOption,
  type DensityTierId,
} from './densityOptions';
import {
  createDensityStore,
  type DensitySnapshot,
  type DensityStore,
} from './densityStore';
import type {DensityStorage} from './densityStorage';

export interface DensityController extends DensitySnapshot {
  options: ReadonlyArray<DensityOption>;
  setTier: (tier: DensityTierId) => Promise<void>;
  hydrate: () => Promise<void>;
  flush: () => Promise<void>;
}

export const DensityContext = createContext<DensityStore | null>(null);

export interface DensityProviderProps {
  children: React.ReactNode;
  storage?: DensityStorage;
  storageKey?: string;
  defaultTier?: DensityTierId;
  store?: DensityStore;
}

let sharedDefaultStore: DensityStore | undefined;

const getSharedDefaultStore = (): DensityStore => {
  if (sharedDefaultStore == null) {
    sharedDefaultStore = createDensityStore();
  }
  return sharedDefaultStore;
};

export function DensityProvider({
  children,
  storage,
  storageKey,
  defaultTier,
  store: providedStore,
}: DensityProviderProps) {
  const storeRef = useRef<DensityStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current =
      providedStore ?? createDensityStore({storage, storageKey, defaultTier});
  }

  const store = providedStore ?? storeRef.current;

  useEffect(() => {
    store.hydrate();
  }, [store]);

  return (
    <DensityContext.Provider value={store}>{children}</DensityContext.Provider>
  );
}

export function useDensityStore(store: DensityStore): DensityController {
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  return {
    ...snapshot,
    options: DENSITY_TIERS,
    setTier: store.setTier,
    hydrate: store.hydrate,
    flush: store.flush,
  };
}

export function useDensity(storeOverride?: DensityStore): DensityController {
  const contextStore = useContext(DensityContext);
  const store = storeOverride ?? contextStore ?? getSharedDefaultStore();
  return useDensityStore(store);
}
