export interface ThemeStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
}

export interface PersistedThemePreference<ThemeName extends string = string> {
  version: number;
  revision: number;
  themeName: ThemeName;
  checksum: string;
}

const checksum = (value: string) => {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return (hash >>> 0).toString(16).padStart(8, '0');
};

const getChecksumSource = <ThemeName extends string>({
  version,
  revision,
  themeName,
}: Pick<
  PersistedThemePreference<ThemeName>,
  'version' | 'revision' | 'themeName'
>) => JSON.stringify({version, revision, themeName});

const serialize = <ThemeName extends string>(
  record: PersistedThemePreference<ThemeName>,
) => JSON.stringify(record);

export const createThemePreferenceRecord = <ThemeName extends string>({
  version,
  revision,
  themeName,
}: Pick<
  PersistedThemePreference<ThemeName>,
  'version' | 'revision' | 'themeName'
>): PersistedThemePreference<ThemeName> => ({
  version,
  revision,
  themeName,
  checksum: checksum(getChecksumSource({version, revision, themeName})),
});

const parseThemePreferenceRecord = <ThemeName extends string>(
  value: string | null,
  version: number,
): PersistedThemePreference<ThemeName> | null => {
  if (value == null) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (typeof parsed !== 'object' || parsed == null) {
      return null;
    }

    const {
      version: storedVersion,
      revision,
      themeName,
      checksum: storedChecksum,
    } = parsed as Partial<PersistedThemePreference<ThemeName>>;

    if (
      storedVersion !== version ||
      typeof revision !== 'number' ||
      !Number.isFinite(revision) ||
      revision < 0 ||
      typeof themeName !== 'string' ||
      typeof storedChecksum !== 'string'
    ) {
      return null;
    }

    const expectedChecksum = checksum(
      getChecksumSource({version: storedVersion, revision, themeName}),
    );

    if (storedChecksum !== expectedChecksum) {
      return null;
    }

    return {
      version: storedVersion,
      revision,
      themeName: themeName as ThemeName,
      checksum: storedChecksum,
    };
  } catch {
    return null;
  }
};

const getStorageKeys = (key: string) => ({
  active: key,
  staging: `${key}:staging`,
  backup: `${key}:backup`,
});

const readRecord = async <ThemeName extends string>(
  storage: ThemeStorage,
  key: string,
  version: number,
) => {
  try {
    return parseThemePreferenceRecord<ThemeName>(
      await storage.getItem(key),
      version,
    );
  } catch {
    return null;
  }
};

const removeItem = async (storage: ThemeStorage, key: string) => {
  const removal = storage.removeItem
    ? storage.removeItem(key)
    : storage.setItem(key, '');
  await removal.catch(() => undefined);
};

export const readThemePreference = async <ThemeName extends string>(
  storage: ThemeStorage,
  key: string,
  version: number,
): Promise<PersistedThemePreference<ThemeName> | null> => {
  const {active, backup} = getStorageKeys(key);
  const [activeRecord, backupRecord] = await Promise.all([
    readRecord<ThemeName>(storage, active, version),
    readRecord<ThemeName>(storage, backup, version),
  ]);

  if (activeRecord == null) {
    return backupRecord;
  }

  if (backupRecord == null || activeRecord.revision >= backupRecord.revision) {
    return activeRecord;
  }

  return backupRecord;
};

export const writeThemePreference = async <ThemeName extends string>(
  storage: ThemeStorage,
  key: string,
  record: PersistedThemePreference<ThemeName>,
  version: number,
) => {
  const {active, staging, backup} = getStorageKeys(key);
  const serializedRecord = serialize(record);

  await storage.setItem(staging, serializedRecord);
  const stagedRecord = parseThemePreferenceRecord<ThemeName>(
    await storage.getItem(staging),
    version,
  );

  if (
    stagedRecord == null ||
    stagedRecord.revision !== record.revision ||
    stagedRecord.themeName !== record.themeName
  ) {
    throw new Error('Theme preference staging write was incomplete');
  }

  const previousRecord = await readThemePreference<ThemeName>(
    storage,
    key,
    version,
  );

  if (previousRecord != null) {
    await storage.setItem(backup, serialize(previousRecord));
  }

  await storage.setItem(active, serializedRecord);
  const committedRecord = parseThemePreferenceRecord<ThemeName>(
    await storage.getItem(active),
    version,
  );

  if (
    committedRecord == null ||
    committedRecord.revision !== record.revision ||
    committedRecord.themeName !== record.themeName
  ) {
    if (previousRecord != null) {
      try {
        await storage.setItem(active, serialize(previousRecord));
      } catch {
        throw new Error('Theme preference fallback restore failed');
      }
    }
    throw new Error('Theme preference commit was incomplete');
  }

  await removeItem(storage, staging);
};
