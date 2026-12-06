import {DENSITY_INDEX} from '../density/densityOptions';
import {createDensityStore, type DensityStore} from '../density/densityStore';
import {
  createDensityRecord,
  type DensityStorage,
} from '../density/densityStorage';

class MemoryStorage implements DensityStorage {
  values = new Map<string, string>();
  beforeSetItem?: (key: string, value: string) => Promise<void>;

  async getItem(key: string): Promise<string | null> {
    return this.values.has(key) ? (this.values.get(key) as string) : null;
  }

  async setItem(key: string, value: string): Promise<void> {
    if (this.beforeSetItem != null) {
      await this.beforeSetItem(key, value);
    }
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

const createStore = (storage: DensityStorage, storageKey: string) =>
  createDensityStore({storage, storageKey});

describe('createDensityStore', () => {
  it('restores the selected tier on the next launch', async () => {
    const storage = new MemoryStorage();
    const firstLaunch = createStore(storage, 'restore');

    await firstLaunch.hydrate();
    await firstLaunch.setTier('loose');
    await firstLaunch.flush();

    const secondLaunch = createStore(storage, 'restore');
    await secondLaunch.hydrate();

    expect(secondLaunch.getSnapshot()).toMatchObject({
      tier: 'loose',
      revision: 1,
      status: 'ready',
      error: null,
    });
    expect(secondLaunch.getSnapshot().density).toMatchObject({
      padding: DENSITY_INDEX.loose.padding,
      borderRadius: DENSITY_INDEX.loose.borderRadius,
    });
  });

  it('notifies subscribers immediately when the tier changes', async () => {
    const store = createStore(new MemoryStorage(), 'subscribe');
    const listener = jest.fn();
    store.subscribe(listener);

    await store.hydrate();
    listener.mockClear();

    await store.setTier('compact');

    expect(listener).toHaveBeenCalled();
    expect(store.getSnapshot().tier).toBe('compact');
    expect(store.getSnapshot().density.padding).toBe(
      DENSITY_INDEX.compact.padding,
    );
  });

  it('rejects an unknown tier without changing the current selection', async () => {
    const store = createStore(new MemoryStorage(), 'invalid-tier');
    await store.hydrate();

    await expect(store.setTier('extra-loose' as never)).rejects.toThrow(
      /Unknown card density tier/,
    );
    expect(store.getSnapshot().tier).toBe('medium');
  });

  it('serializes writes so a later choice is not overwritten by an earlier one', async () => {
    const storage = new MemoryStorage();
    let releaseFirstWrite: () => void = () => undefined;
    const firstWriteBlocked = new Promise<void>(resolve => {
      releaseFirstWrite = resolve;
    });
    let markBlockStarted: () => void = () => undefined;
    const blockStarted = new Promise<void>(resolve => {
      markBlockStarted = resolve;
    });
    let shouldBlock = true;

    storage.beforeSetItem = async key => {
      if (shouldBlock && key.endsWith(':staging')) {
        shouldBlock = false;
        markBlockStarted();
        await firstWriteBlocked;
      }
    };

    const store = createStore(storage, 'serial-writes');
    const compactWrite = store.setTier('compact');
    await blockStarted;
    const looseWrite = store.setTier('loose');

    releaseFirstWrite();
    await Promise.all([compactWrite, looseWrite, store.flush()]);

    expect(store.getSnapshot().tier).toBe('loose');

    const reopened = createStore(storage, 'serial-writes');
    await reopened.hydrate();
    expect(reopened.getSnapshot().tier).toBe('loose');
  });

  it('coordinates two entry handles sharing one storage location', async () => {
    const storage = new MemoryStorage();
    let releaseFirstWrite: () => void = () => undefined;
    const firstWriteBlocked = new Promise<void>(resolve => {
      releaseFirstWrite = resolve;
    });
    let markBlockStarted: () => void = () => undefined;
    const blockStarted = new Promise<void>(resolve => {
      markBlockStarted = resolve;
    });
    let shouldBlock = true;

    storage.beforeSetItem = async key => {
      if (shouldBlock && key.endsWith(':staging')) {
        shouldBlock = false;
        markBlockStarted();
        await firstWriteBlocked;
      }
    };

    const settingsEntry: DensityStore = createStore(storage, 'two-entries');
    const toolbarEntry: DensityStore = createStore(storage, 'two-entries');

    const firstAdjustment = settingsEntry.setTier('compact');
    await blockStarted;
    const secondAdjustment = toolbarEntry.setTier('loose');

    releaseFirstWrite();
    await Promise.all([firstAdjustment, secondAdjustment]);
    await Promise.all([settingsEntry.flush(), toolbarEntry.flush()]);

    const reopened = createStore(storage, 'two-entries');
    await reopened.hydrate();
    expect(reopened.getSnapshot().tier).toBe('loose');
  });

  it('keeps a choice made before hydration finished and persists it', async () => {
    const storage = new MemoryStorage();
    storage.values.set(
      'race',
      JSON.stringify(createDensityRecord({revision: 5, tier: 'loose'})),
    );

    const store = createStore(storage, 'race');
    const localChoice = store.setTier('compact');
    const hydration = store.hydrate();

    await localChoice;
    await hydration;
    await store.flush();

    expect(store.getSnapshot().tier).toBe('compact');

    const reopened = createStore(storage, 'race');
    await reopened.hydrate();
    expect(reopened.getSnapshot().tier).toBe('compact');
  });

  it('survives a torn active record by restoring the complete backup', async () => {
    const storage = new MemoryStorage();
    const writer = createStore(storage, 'torn-store');
    await writer.hydrate();
    await writer.setTier('medium');
    await writer.flush();
    await writer.setTier('compact');
    await writer.flush();

    storage.values.set('torn-store', '{"version":2,"revision":2,"tier":"comp');

    const reopened = createStore(storage, 'torn-store');
    await reopened.hydrate();

    expect(reopened.getSnapshot()).toMatchObject({
      tier: 'medium',
      status: 'ready',
      error: null,
    });
  });
});
