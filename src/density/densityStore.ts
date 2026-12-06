import {
  DENSITY_DEFAULT_TIER,
  DENSITY_INDEX,
  DENSITY_TIERS,
  isDensityTierId,
  resolveDensity,
  type DensityOption,
  type DensityTierId,
} from './densityOptions';
import {
  createMemoryDensityStorage,
  readDensityPreference,
  writeDensityPreference,
  type DensityStorage,
} from './densityStorage';

export type DensityStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface DensitySnapshot {
  tier: DensityTierId;
  density: DensityOption;
  options: ReadonlyArray<DensityOption>;
  revision: number;
  status: DensityStatus;
  error: Error | null;
}

export interface DensityStore {
  getSnapshot: () => DensitySnapshot;
  subscribe: (listener: () => void) => () => void;
  hydrate: () => Promise<void>;
  setTier: (tier: DensityTierId) => Promise<void>;
  flush: () => Promise<void>;
}

export interface CreateDensityStoreOptions {
  storage?: DensityStorage;
  storageKey?: string;
  defaultTier?: DensityTierId;
}

const storageLocks = new Map<string, Promise<void>>();
const revisionClocks = new Map<string, number>();

const observeRevision = (storageKey: string, revision: number) => {
  revisionClocks.set(
    storageKey,
    Math.max(revisionClocks.get(storageKey) ?? 0, revision),
  );
};

const reserveRevision = (storageKey: string, localRevision: number) => {
  const revision =
    Math.max(revisionClocks.get(storageKey) ?? 0, localRevision) + 1;
  revisionClocks.set(storageKey, revision);
  return revision;
};

const runWithStorageLock = async <Result>(
  storageKey: string,
  task: () => Promise<Result>,
): Promise<Result> => {
  const previousTask = storageLocks.get(storageKey) ?? Promise.resolve();
  const currentTask = previousTask.catch(() => undefined).then(task);
  const settledTask = currentTask.then(
    () => undefined,
    () => undefined,
  );
  storageLocks.set(storageKey, settledTask);

  try {
    return await currentTask;
  } finally {
    if (storageLocks.get(storageKey) === settledTask) {
      storageLocks.delete(storageKey);
    }
  }
};

export const createDensityStore = (
  options: CreateDensityStoreOptions = {},
): DensityStore => {
  const storage = options.storage ?? createMemoryDensityStorage();
  const storageKey = options.storageKey ?? 'card-density-preference';
  const defaultTier = options.defaultTier ?? DENSITY_DEFAULT_TIER;

  const listeners = new Set<() => void>();
  let hydrationPromise: Promise<void> | null = null;
  let writeChain: Promise<void> = Promise.resolve();
  let locallyChanged = false;

  let snapshot: DensitySnapshot = {
    tier: defaultTier,
    density: DENSITY_INDEX[defaultTier],
    options: DENSITY_TIERS,
    revision: 0,
    status: 'idle',
    error: null,
  };

  const emit = (nextSnapshot: DensitySnapshot) => {
    snapshot = nextSnapshot;
    listeners.forEach(listener => listener());
  };

  const getSnapshot = () => snapshot;

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const enqueueWrite = (tier: DensityTierId, revision: number) => {
    const write = writeChain
      .catch(() => undefined)
      .then(async () => {
        try {
          await runWithStorageLock(storageKey, () =>
            writeDensityPreference(storage, storageKey, {revision, tier}),
          );

          if (snapshot.error != null) {
            emit({...snapshot, error: null, status: 'ready'});
          }
        } catch (error) {
          emit({
            ...snapshot,
            status: 'error',
            error:
              error instanceof Error
                ? error
                : new Error('Unable to persist the card density'),
          });
          throw error;
        }
      });

    writeChain = write;
    return write;
  };

  const hydrate = () => {
    if (hydrationPromise != null) {
      return hydrationPromise;
    }

    emit({...snapshot, status: 'loading'});

    hydrationPromise = (async () => {
      try {
        const persistedPreference = await runWithStorageLock(storageKey, () =>
          readDensityPreference(storage, storageKey),
        );

        if (persistedPreference == null) {
          emit({...snapshot, status: 'ready'});
          return;
        }

        if (locallyChanged) {
          const nextRevision = reserveRevision(
            storageKey,
            persistedPreference.revision,
          );
          emit({
            ...snapshot,
            revision: nextRevision,
            status: 'ready',
          });
          enqueueWrite(snapshot.tier, nextRevision);
          return;
        }

        observeRevision(storageKey, persistedPreference.revision);

        const tier = persistedPreference.selection.tier;
        emit({
          ...snapshot,
          tier,
          density: resolveDensity(tier, persistedPreference.selection.tokens),
          revision: persistedPreference.revision,
          status: 'ready',
          error: null,
        });
      } catch (error) {
        emit({
          ...snapshot,
          status: 'error',
          error:
            error instanceof Error
              ? error
              : new Error('Unable to restore the card density'),
        });
      }
    })();

    return hydrationPromise;
  };

  const setTier = (tier: DensityTierId): Promise<void> => {
    if (!isDensityTierId(tier)) {
      return Promise.reject(
        new Error(`Unknown card density tier '${String(tier)}'`),
      );
    }

    if (
      snapshot.tier === tier &&
      snapshot.revision > 0 &&
      snapshot.status === 'ready'
    ) {
      return writeChain;
    }

    locallyChanged = true;
    const revision = reserveRevision(storageKey, snapshot.revision);
    emit({
      ...snapshot,
      tier,
      density: resolveDensity(tier),
      revision,
      status: snapshot.status === 'loading' ? 'loading' : 'ready',
      error: null,
    });

    return enqueueWrite(tier, revision);
  };

  const flush = () => writeChain;

  return {getSnapshot, subscribe, hydrate, setTier, flush};
};
