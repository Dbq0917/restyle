import * as restyle from '../index';

describe('card density public exports', () => {
  it('exposes the index, store, storage helpers, and React bindings', () => {
    expect(restyle.DENSITY_TIERS.map(tier => tier.id)).toStrictEqual([
      'compact',
      'medium',
      'loose',
    ]);
    expect(restyle.DENSITY_INDEX.medium.label).toBe('中');
    expect(restyle.DENSITY_DEFAULT_TIER).toBe('medium');

    expect(typeof restyle.createDensityStore).toBe('function');
    expect(typeof restyle.createMemoryDensityStorage).toBe('function');
    expect(typeof restyle.createDensityRecord).toBe('function');
    expect(typeof restyle.parseDensityRecord).toBe('function');
    expect(typeof restyle.readDensityPreference).toBe('function');
    expect(typeof restyle.writeDensityPreference).toBe('function');
    expect(typeof restyle.normalizeDensitySelection).toBe('function');
    expect(typeof restyle.resolveDensity).toBe('function');

    expect(typeof restyle.DensityProvider).toBe('function');
    expect(typeof restyle.DensityCard).toBe('function');
    expect(typeof restyle.DensitySelector).toBe('function');
    expect(typeof restyle.useDensity).toBe('function');
    expect(typeof restyle.useDensityStore).toBe('function');
    expect(restyle.DensityContext).toBeDefined();
  });

  it('keeps the existing restyle exports available', () => {
    expect(typeof restyle.createTheme).toBe('function');
    expect(typeof restyle.createBox).toBe('function');
    expect(typeof restyle.createText).toBe('function');
    expect(typeof restyle.createVariant).toBe('function');
    expect(typeof restyle.ThemeProvider).toBe('function');
  });
});
