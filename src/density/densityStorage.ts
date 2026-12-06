import {
  normalizeDensitySelection,
  type DensitySelection,
  type DensityTierId,
  type DensityTokenOverrides,
} from './densityOptions';

export interface DensityStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
}

export const DENSITY_STORAGE_KEY = 'card-density-preference';
export const DENSITY_STORAGE_VERSION = 2;

export interface DensityPreference {
  revision: number;
  selection: DensitySelection;
  legacy: boolean;
}

export interface DensityPreferenceRecord {
  version: number;
  revision: number;
  tier: DensityTierId;
  tokens?: DensityTokenOverrides;
  checksum?: string;
}

export interface WriteDensityPreferenceInput {
  revision: number;
  tier: DensityTierId;
  tokens?: DensityTokenOverrides;
}

export const createMemoryDensityStorage = (
  initialValues: {[key: string]: string} = {},
): DensityStorage => {
  const values = new Map<string, string>(Object.entries(initialValues));
  return {
    async getItem(key) {
      return values.has(key) ? (values.get(key) as string) : null;
    },
    async setItem(key, value) {
      values.set(key, value);
    },
    async removeItem(key) {
      values.delete(key);
    },
  };
};

const fnv1aChecksum = (value: string): string => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

const checksumSource = (record: {
  version: number;
  revision: number;
  tier: DensityTierId;
  tokens?: DensityTokenOverrides;
}): string =>
  JSON.stringify({
    v: record.version,
    r: record.revision,
    t: record.tier,
    p: record.tokens ?? null,
  });

export const createDensityRecord = (
  input: WriteDensityPreferenceInput,
): DensityPreferenceRecord => {
  const record: DensityPreferenceRecord = {
    version: DENSITY_STORAGE_VERSION,
    revision: input.revision,
    tier: input.tier,
  };

  if (input.tokens != null && Object.keys(input.tokens).length > 0) {
    record.tokens = input.tokens;
  }

  record.checksum = fnv1aChecksum(checksumSource(record));
  return record;
};

export const parseDensityRecord = (
  raw: string | null | undefined,
): DensityPreference | null => {
  if (raw == null) {
    return null;
  }

  const text = raw.trim();
  if (text === '') {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    const legacySelection = normalizeDensitySelection(text);
    return legacySelection == null
      ? null
      : {revision: 0, selection: legacySelection, legacy: true};
  }

  const selection = normalizeDensitySelection(parsed);
  if (selection == null) {
    return null;
  }

  const container =
    typeof parsed === 'object' && parsed != null
      ? (parsed as {[key: string]: unknown})
      : {};

  const revision =
    typeof container.revision === 'number' &&
    Number.isFinite(container.revision) &&
    container.revision >= 0
      ? Math.floor(container.revision)
      : 0;

  const storedVersion =
    typeof container.version === 'number' ? container.version : undefined;
  const storedChecksum = container.checksum;

  if (
    storedVersion === DENSITY_STORAGE_VERSION &&
    typeof storedChecksum === 'string' &&
    storedChecksum.length > 0
  ) {
    const expectedChecksum = fnv1aChecksum(
      checksumSource({
        version: DENSITY_STORAGE_VERSION,
        revision,
        tier: selection.tier,
        tokens: selection.tokens,
      }),
    );
    if (storedChecksum !== expectedChecksum) {
      return null;
    }
  }

  return {
    revision,
    selection,
    legacy:
      storedVersion === undefined || storedVersion < DENSITY_STORAGE_VERSION,
  };
};

const getStorageKeys = (key: string) => ({
  active: key,
  staging: `${key}:staging`,
  backup: `${key}:backup`,
});

const safeGetItem = async (
  storage: DensityStorage,
  key: string,
): Promise<string | null> => {
  try {
    return await storage.getItem(key);
  } catch {
    return null;
  }
};

const discardStaging = async (storage: DensityStorage, stagingKey: string) => {
  try {
    if (storage.removeItem == null) {
      await storage.setItem(stagingKey, '');
    } else {
      await storage.removeItem(stagingKey);
    }
  } catch {
    // Staging cleanup is best effort; the staging key is never read as state.
  }
};

export const readDensityPreference = async (
  storage: DensityStorage,
  key: string,
): Promise<DensityPreference | null> => {
  const {active, backup} = getStorageKeys(key);
  const [activeRaw, backupRaw] = await Promise.all([
    safeGetItem(storage, active),
    safeGetItem(storage, backup),
  ]);

  const activeRecord = parseDensityRecord(activeRaw);
  const backupRecord = parseDensityRecord(backupRaw);

  if (activeRecord != null && backupRecord != null) {
    return activeRecord.revision >= backupRecord.revision
      ? activeRecord
      : backupRecord;
  }

  return activeRecord ?? backupRecord;
};

export const writeDensityPreference = async (
  storage: DensityStorage,
  key: string,
  input: WriteDensityPreferenceInput,
): Promise<void> => {
  const {active, staging, backup} = getStorageKeys(key);
  const record = createDensityRecord(input);
  const payload = JSON.stringify(record);

  await storage.setItem(staging, payload);
  const stagedRecord = parseDensityRecord(await safeGetItem(storage, staging));
  if (
    stagedRecord == null ||
    stagedRecord.revision !== record.revision ||
    stagedRecord.selection.tier !== record.tier
  ) {
    throw new Error('Card density staging write was incomplete');
  }

  const previousRecord = await readDensityPreference(storage, key);
  let backupPayload: string | null = null;
  if (previousRecord != null) {
    const backupRecord = createDensityRecord({
      revision: previousRecord.revision,
      tier: previousRecord.selection.tier,
      tokens: previousRecord.selection.tokens,
    });
    backupPayload = JSON.stringify(backupRecord);
    await storage.setItem(backup, backupPayload);
  }

  await storage.setItem(active, payload);
  const committedRecord = parseDensityRecord(
    await safeGetItem(storage, active),
  );
  if (
    committedRecord == null ||
    committedRecord.revision !== record.revision ||
    committedRecord.selection.tier !== record.tier
  ) {
    if (backupPayload != null) {
      try {
        await storage.setItem(active, backupPayload);
      } catch {
        // The restore failure is reported by the commit error below.
      }
    }
    throw new Error('Card density commit was incomplete');
  }

  await discardStaging(storage, staging);
};
