import {
  createPersistentThemeStore,
  createThemePreferenceRecord,
  ThemeStorage,
} from '../index';

class MemoryStorage implements ThemeStorage {
  values = new Map<string, string>();
  beforeSetItem?: (key: string, value: string) => Promise<void>;

  async getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string) {
    if (this.beforeSetItem) {
      await this.beforeSetItem(key, value);
    }
    this.values.set(key, value);
  }

  async removeItem(key: string) {
    this.values.delete(key);
  }
}

const storageKey = 'theme-preference';
const themes = {light: {}, dark: {}};

const createStore = (storage: ThemeStorage, version = 1) =>
  createPersistentThemeStore<'light' | 'dark'>({
    storage,
    storageKey,
    defaultTheme: 'light',
    themes,
    version,
  });

describe('createPersistentThemeStore', () => {
  it('restores a complete persisted theme on the next launch', async () => {
    const storage = new MemoryStorage();
    const firstLaunch = createStore(storage);

    await firstLaunch.hydrate();
    await firstLaunch.setTheme('dark');
    await firstLaunch.flush();

    const secondLaunch = createStore(storage);
    await secondLaunch.hydrate();

    expect(secondLaunch.getSnapshot()).toMatchObject({
      themeName: 'dark',
      status: 'ready',
      error: null,
    });
  });

  it('serializes writes so a later action cannot be overwritten by an earlier one', async () => {
    const storage = new MemoryStorage();
    let releaseFirstWrite: () => void = () => undefined;
    const firstWriteBlocked = new Promise<void>(resolve => {
      releaseFirstWrite = resolve;
    });
    let shouldBlock = true;

    storage.beforeSetItem = async key => {
      if (shouldBlock && key.endsWith(':staging')) {
        shouldBlock = false;
        await firstWriteBlocked;
      }
    };

    const store = createStore(storage);
    const darkWrite = store.setTheme('dark');
    const lightWrite = store.setTheme('light');

    releaseFirstWrite();
    await Promise.all([darkWrite, lightWrite, store.flush()]);

    expect(store.getSnapshot().themeName).toBe('light');

    const reopenedStore = createStore(storage);
    await reopenedStore.hydrate();
    expect(reopenedStore.getSnapshot().themeName).toBe('light');
  });

  it('orders writes from separate areas that share the same storage location', async () => {
    const storage = new MemoryStorage();
    let releaseFirstWrite: () => void = () => undefined;
    const firstWriteBlocked = new Promise<void>(resolve => {
      releaseFirstWrite = resolve;
    });
    let shouldBlock = true;

    storage.beforeSetItem = async key => {
      if (shouldBlock && key.endsWith(':staging')) {
        shouldBlock = false;
        await firstWriteBlocked;
      }
    };

    const areaA = createStore(storage);
    const areaB = createStore(storage);
    const firstWrite = areaA.setTheme('dark');
    const laterWrite = areaB.setTheme('light');

    releaseFirstWrite();
    await Promise.all([firstWrite, laterWrite]);

    const reopenedStore = createStore(storage);
    await reopenedStore.hydrate();
    expect(reopenedStore.getSnapshot().themeName).toBe('light');
  });

  it('does not read an uncommitted staging copy', async () => {
    const storage = new MemoryStorage();
    const store = createStore(storage);

    await store.setTheme('light');
    await store.flush();
    storage.values.set(
      `${storageKey}:staging`,
      JSON.stringify(
        createThemePreferenceRecord({
          version: 1,
          revision: 99,
          themeName: 'dark',
        }),
      ),
    );

    const reopenedStore = createStore(storage);
    await reopenedStore.hydrate();
    expect(reopenedStore.getSnapshot().themeName).toBe('light');
  });

  it('falls back to the last complete copy when the active record is torn', async () => {
    const storage = new MemoryStorage();
    const store = createStore(storage);

    await store.setTheme('light');
    await store.flush();
    await store.setTheme('dark');
    await store.flush();
    storage.values.set(storageKey, '{"version":1,"revision":2,"theme');

    const reopenedStore = createStore(storage);
    await reopenedStore.hydrate();

    expect(reopenedStore.getSnapshot()).toMatchObject({
      themeName: 'light',
      status: 'ready',
      error: null,
    });
  });

  it('ignores records with an incompatible version or invalid checksum', async () => {
    const storage = new MemoryStorage();
    storage.values.set(
      storageKey,
      JSON.stringify(
        createThemePreferenceRecord({
          version: 2,
          revision: 10,
          themeName: 'dark',
        }),
      ),
    );
    storage.values.set(
      `${storageKey}:backup`,
      JSON.stringify({
        version: 1,
        revision: 9,
        themeName: 'dark',
        checksum: 'not-a-checksum',
      }),
    );

    const store = createStore(storage);
    await store.hydrate();

    expect(store.getSnapshot()).toMatchObject({
      themeName: 'light',
      status: 'ready',
      error: null,
    });
  });

  it('keeps a local choice when persisted state arrives after the choice', async () => {
    const storage = new MemoryStorage();
    const firstLaunch = createStore(storage);

    await firstLaunch.setTheme('dark');
    await firstLaunch.flush();

    const secondLaunch = createStore(storage);
    const localChoice = secondLaunch.setTheme('light');
    const hydration = secondLaunch.hydrate();

    await Promise.all([localChoice, hydration, secondLaunch.flush()]);

    expect(secondLaunch.getSnapshot().themeName).toBe('light');
  });
});
