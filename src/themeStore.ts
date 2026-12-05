import {
  createThemePreferenceRecord,
  readThemePreference,
  ThemeStorage,
  writeThemePreference,
} from './themeStorage';

export type ThemePreferenceStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ThemeStoreSnapshot<ThemeName extends string> {
  themeName: ThemeName;
  revision: number;
  status: ThemePreferenceStatus;
  error: Error | null;
}

export interface PersistentThemeStore<ThemeName extends string> {
  getSnapshot: () => ThemeStoreSnapshot<ThemeName>;
  subscribe: (listener: () => void) => () => void;
  hydrate: () => Promise<void>;
  setTheme: (themeName: ThemeName) => Promise<void>;
  flush: () => Promise<void>;
}

export interface CreateThemeStoreOptions<ThemeName extends string> {
  storage: ThemeStorage;
  storageKey: string;
  defaultTheme: ThemeName;
  themes: {[Theme in ThemeName]: unknown};
  version?: number;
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

export const createPersistentThemeStore = <ThemeName extends string>({
  storage,
  storageKey,
  defaultTheme,
  themes,
  version = 1,
}: CreateThemeStoreOptions<ThemeName>): PersistentThemeStore<ThemeName> => {
  const themeNames = Object.keys(themes) as ThemeName[];
  const listeners = new Set<() => void>();
  let hydrationPromise: Promise<void> | null = null;
  let writeChain: Promise<void> = Promise.resolve();
  let locallyChanged = false;
  let snapshot: ThemeStoreSnapshot<ThemeName> = {
    themeName: defaultTheme,
    revision: 0,
    status: 'idle',
    error: null,
  };

  const emit = (nextSnapshot: ThemeStoreSnapshot<ThemeName>) => {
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

  const enqueueWrite = (themeName: ThemeName, revision: number) => {
    const write = writeChain
      .catch(() => undefined)
      .then(async () => {
        try {
          await runWithStorageLock(storageKey, () =>
            writeThemePreference(
              storage,
              storageKey,
              createThemePreferenceRecord({
                version,
                revision,
                themeName,
              }),
              version,
            ),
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
                : new Error('Unable to persist the theme preference'),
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
        const persistedRecord = await runWithStorageLock(storageKey, () =>
          readThemePreference<ThemeName>(storage, storageKey, version),
        );

        if (persistedRecord == null) {
          emit({...snapshot, status: 'ready'});
          return;
        }

        if (locallyChanged) {
          const nextRevision = reserveRevision(
            storageKey,
            persistedRecord.revision,
          );
          emit({
            ...snapshot,
            revision: nextRevision,
            status: 'ready',
          });
          enqueueWrite(snapshot.themeName, nextRevision);
          return;
        }

        observeRevision(storageKey, persistedRecord.revision);

        if (!themeNames.includes(persistedRecord.themeName)) {
          emit({...snapshot, status: 'ready'});
          return;
        }

        emit({
          ...snapshot,
          themeName: persistedRecord.themeName,
          revision: persistedRecord.revision,
          status: 'ready',
        });
      } catch (error) {
        emit({
          ...snapshot,
          status: 'error',
          error:
            error instanceof Error
              ? error
              : new Error('Unable to restore the theme preference'),
        });
      }
    })();

    return hydrationPromise;
  };

  const setTheme = (themeName: ThemeName) => {
    if (!themeNames.includes(themeName)) {
      return Promise.reject(new Error(`Unknown theme '${String(themeName)}'`));
    }

    if (snapshot.themeName === themeName && snapshot.revision > 0) {
      return writeChain;
    }

    locallyChanged = true;
    const revision = reserveRevision(storageKey, snapshot.revision);
    emit({
      ...snapshot,
      themeName,
      revision,
      status: snapshot.status === 'loading' ? 'loading' : 'ready',
      error: null,
    });

    return enqueueWrite(themeName, revision);
  };

  const flush = () => writeChain;

  return {getSnapshot, subscribe, hydrate, setTheme, flush};
};
