import {
  DENSITY_INDEX,
  DENSITY_TIERS,
  normalizeDensitySelection,
  resolveDensity,
} from '../density/densityOptions';
import {
  createDensityRecord,
  createMemoryDensityStorage,
  parseDensityRecord,
  readDensityPreference,
  writeDensityPreference,
  type DensityStorage,
} from '../density/densityStorage';

class MemoryStorage implements DensityStorage {
  values = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.values.has(key) ? (this.values.get(key) as string) : null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

class TornActiveStorage extends MemoryStorage {
  async setItem(key: string, value: string): Promise<void> {
    if (key === 'torn-commit') {
      this.values.set(
        key,
        value.slice(0, Math.max(1, Math.floor(value.length / 2))),
      );
      return;
    }
    await super.setItem(key, value);
  }
}

describe('density option index', () => {
  it('keeps exactly three ordered tiers with padding and radius tokens', () => {
    expect(DENSITY_TIERS.map(option => option.id)).toStrictEqual([
      'compact',
      'medium',
      'loose',
    ]);
    expect(DENSITY_TIERS.map(option => option.label)).toStrictEqual([
      '紧',
      '中',
      '松',
    ]);

    for (const option of DENSITY_TIERS) {
      expect(DENSITY_INDEX[option.id]).toBe(option);
      expect(option.padding).toBeGreaterThan(0);
      expect(option.borderRadius).toBeGreaterThan(0);
    }

    expect(DENSITY_INDEX.compact.padding).toBeLessThan(
      DENSITY_INDEX.medium.padding,
    );
    expect(DENSITY_INDEX.medium.padding).toBeLessThan(
      DENSITY_INDEX.loose.padding,
    );
  });

  it('fills empty or missing padding and radius from the index defaults', () => {
    expect(resolveDensity('loose')).toMatchObject({
      padding: DENSITY_INDEX.loose.padding,
      borderRadius: DENSITY_INDEX.loose.borderRadius,
    });

    expect(
      resolveDensity('medium', {
        padding: null,
        borderRadius: '',
        gap: Number.NaN,
      }),
    ).toMatchObject({
      padding: DENSITY_INDEX.medium.padding,
      borderRadius: DENSITY_INDEX.medium.borderRadius,
      gap: DENSITY_INDEX.medium.gap,
    });

    expect(resolveDensity('compact', {padding: '10'})).toMatchObject({
      padding: 10,
      borderRadius: DENSITY_INDEX.compact.borderRadius,
    });
  });

  it('recognizes the previous name-only tier values and their aliases', () => {
    expect(normalizeDensitySelection('loose')).toStrictEqual({tier: 'loose'});
    expect(normalizeDensitySelection('松')).toStrictEqual({tier: 'loose'});
    expect(normalizeDensitySelection('tight')).toStrictEqual({tier: 'compact'});
    expect(normalizeDensitySelection('宽松')).toStrictEqual({tier: 'loose'});
    expect(normalizeDensitySelection('中')).toStrictEqual({tier: 'medium'});

    expect(normalizeDensitySelection({tierName: 'loose'})).toStrictEqual({
      tier: 'loose',
    });
    expect(normalizeDensitySelection({density: 'compact'})).toStrictEqual({
      tier: 'compact',
    });
    expect(
      normalizeDensitySelection({tier: 'medium', padding: null}),
    ).toStrictEqual({
      tier: 'medium',
    });

    expect(normalizeDensitySelection('super-wide')).toBeNull();
    expect(normalizeDensitySelection({tier: 'unknown'})).toBeNull();
    expect(normalizeDensitySelection({})).toBeNull();
    expect(normalizeDensitySelection(42)).toBeNull();
    expect(normalizeDensitySelection(null)).toBeNull();
  });
});

describe('parseDensityRecord', () => {
  it('reads a complete current record', () => {
    const record = createDensityRecord({revision: 3, tier: 'loose'});
    const parsed = parseDensityRecord(JSON.stringify(record));

    expect(parsed).toMatchObject({
      revision: 3,
      legacy: false,
      selection: {tier: 'loose'},
    });
  });

  it('migrates a legacy bare tier name and a legacy version 1 record', () => {
    const plainName = parseDensityRecord('loose');
    expect(plainName).toMatchObject({
      revision: 0,
      legacy: true,
      selection: {tier: 'loose'},
    });

    const jsonStringName = parseDensityRecord(JSON.stringify('compact'));
    expect(jsonStringName?.selection.tier).toBe('compact');
    expect(jsonStringName?.legacy).toBe(true);

    const legacyRecord = parseDensityRecord(
      JSON.stringify({version: 1, revision: 2, tierName: 'medium'}),
    );
    expect(legacyRecord).toMatchObject({
      revision: 2,
      legacy: true,
      selection: {tier: 'medium'},
    });
  });

  it('does not treat a truncated or garbled file as a complete preference', () => {
    expect(parseDensityRecord(null)).toBeNull();
    expect(parseDensityRecord('')).toBeNull();
    expect(parseDensityRecord('   ')).toBeNull();
    expect(
      parseDensityRecord('{"version":2,"revision":4,"tier":"loos'),
    ).toBeNull();
    expect(parseDensityRecord('{"version":2,"revision":4,"tier":')).toBeNull();
    expect(parseDensityRecord('[1,2,3]')).toBeNull();
    expect(parseDensityRecord('{"unrelated": true}')).toBeNull();
  });

  it('rejects a current record whose checksum does not match', () => {
    const record = createDensityRecord({revision: 5, tier: 'compact'});
    const tampered = {...record, tier: 'loose'};

    expect(parseDensityRecord(JSON.stringify(tampered))).toBeNull();
  });
});

describe('density storage protocol', () => {
  it('round-trips the chosen tier through the atomic key protocol', async () => {
    const storage = new MemoryStorage();

    await writeDensityPreference(storage, 'density-roundtrip', {
      revision: 1,
      tier: 'compact',
    });
    expect(
      await readDensityPreference(storage, 'density-roundtrip'),
    ).toStrictEqual({
      revision: 1,
      legacy: false,
      selection: {tier: 'compact'},
    });
    expect(storage.values.has('density-roundtrip:staging')).toBe(false);

    await writeDensityPreference(storage, 'density-roundtrip', {
      revision: 2,
      tier: 'loose',
    });

    const active = parseDensityRecord(storage.values.get('density-roundtrip'));
    const backup = parseDensityRecord(
      storage.values.get('density-roundtrip:backup'),
    );
    expect(active?.selection.tier).toBe('loose');
    expect(active?.revision).toBe(2);
    expect(backup?.selection.tier).toBe('compact');
    expect(backup?.revision).toBe(1);
    expect(storage.values.has('density-roundtrip:staging')).toBe(false);

    expect(
      await readDensityPreference(storage, 'density-roundtrip'),
    ).toStrictEqual({
      revision: 2,
      legacy: false,
      selection: {tier: 'loose'},
    });
  });

  it('falls back to the last complete backup when the active record is torn', async () => {
    const storage = new MemoryStorage();
    await writeDensityPreference(storage, 'density-torn-read', {
      revision: 1,
      tier: 'medium',
    });
    await writeDensityPreference(storage, 'density-torn-read', {
      revision: 2,
      tier: 'compact',
    });

    storage.values.set(
      'density-torn-read',
      '{"version":2,"revision":2,"tier":"comp',
    );

    const restored = await readDensityPreference(storage, 'density-torn-read');
    expect(restored?.selection.tier).toBe('medium');
    expect(restored?.revision).toBe(1);
  });

  it('throws when the committed active record cannot be read back completely', async () => {
    const storage = new TornActiveStorage();

    await expect(
      writeDensityPreference(storage, 'torn-commit', {
        revision: 1,
        tier: 'loose',
      }),
    ).rejects.toThrow(/incomplete/);

    expect(await readDensityPreference(storage, 'torn-commit')).toBeNull();
  });

  it('uses the memory storage factory as a working adapter', async () => {
    const storage = createMemoryDensityStorage({
      'seed-key': JSON.stringify(
        createDensityRecord({revision: 1, tier: 'loose'}),
      ),
    });
    const preference = await readDensityPreference(storage, 'seed-key');
    expect(preference?.selection.tier).toBe('loose');
  });
});
