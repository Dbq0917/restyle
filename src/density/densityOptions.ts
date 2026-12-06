export type DensityTierId = 'compact' | 'medium' | 'loose';

export interface DensityTokens {
  padding: number;
  borderRadius: number;
  gap: number;
}

export type DensityTokenOverrides = Partial<DensityTokens>;

export interface DensityOption extends DensityTokens {
  id: DensityTierId;
  label: string;
  order: number;
  aliases: ReadonlyArray<string>;
}

export interface DensitySelection {
  tier: DensityTierId;
  tokens?: DensityTokenOverrides;
}

export const DENSITY_DEFAULT_TIER: DensityTierId = 'medium';

export const DENSITY_TIERS: ReadonlyArray<DensityOption> = [
  {
    id: 'compact',
    label: '紧',
    order: 0,
    padding: 8,
    borderRadius: 6,
    gap: 8,
    aliases: ['tight', 'dense', 'small', '紧凑', '紧密'],
  },
  {
    id: 'medium',
    label: '中',
    order: 1,
    padding: 12,
    borderRadius: 10,
    gap: 12,
    aliases: [
      'middle',
      'normal',
      'regular',
      'default',
      'standard',
      '中间',
      '中等',
      '标准',
    ],
  },
  {
    id: 'loose',
    label: '松',
    order: 2,
    padding: 20,
    borderRadius: 16,
    gap: 16,
    aliases: [
      'relaxed',
      'spacious',
      'large',
      'comfortable',
      '宽松',
      '松散',
      '松弛',
    ],
  },
];

export type DensityIndex = {
  [Tier in DensityTierId]: DensityOption;
};

export const DENSITY_INDEX: Readonly<DensityIndex> = DENSITY_TIERS.reduce(
  (index, option) => {
    index[option.id] = option;
    return index;
  },
  {} as DensityIndex,
);

export const isDensityTierId = (value: unknown): value is DensityTierId =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(DENSITY_INDEX, value);

export const parseDensityTier = (value: unknown): DensityTierId | null => {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }

  const candidate = trimmed.toLowerCase();
  for (const option of DENSITY_TIERS) {
    if (
      option.id === candidate ||
      option.label === trimmed ||
      option.aliases.some(alias => alias.toLowerCase() === candidate)
    ) {
      return option.id;
    }
  }

  return null;
};

const normalizeTokenNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
};

export const resolveDensity = (
  tier: DensityTierId,
  overrides?: DensityTokenOverrides | null,
): DensityOption => {
  const base = DENSITY_INDEX[tier];
  const padding = normalizeTokenNumber(overrides?.padding) ?? base.padding;
  const borderRadius =
    normalizeTokenNumber(overrides?.borderRadius) ?? base.borderRadius;
  const gap = normalizeTokenNumber(overrides?.gap) ?? base.gap;

  return {
    ...base,
    padding,
    borderRadius,
    gap,
  };
};

const TIER_FIELDS = [
  'tier',
  'tierId',
  'densityTier',
  'density',
  'tierName',
  'name',
  'value',
  'selected',
  'choice',
] as const;

export const normalizeDensitySelection = (
  raw: unknown,
): DensitySelection | null => {
  if (raw == null) {
    return null;
  }

  if (typeof raw === 'string') {
    const tier = parseDensityTier(raw);
    return tier == null ? null : {tier};
  }

  if (typeof raw !== 'object') {
    return null;
  }

  const record = raw as {[key: string]: unknown};
  let tier: DensityTierId | null = null;
  for (const field of TIER_FIELDS) {
    if (field in record) {
      tier = parseDensityTier(record[field]);
      if (tier != null) {
        break;
      }
    }
  }

  if (tier == null) {
    return null;
  }

  const tokens: DensityTokenOverrides = {};
  const padding = normalizeTokenNumber(record.padding);
  if (padding !== undefined) {
    tokens.padding = padding;
  }

  const borderRadius =
    normalizeTokenNumber(record.borderRadius) ??
    normalizeTokenNumber(record.radius);
  if (borderRadius !== undefined) {
    tokens.borderRadius = borderRadius;
  }

  const gap = normalizeTokenNumber(record.gap);
  if (gap !== undefined) {
    tokens.gap = gap;
  }

  const selection: DensitySelection = {tier};
  if (Object.keys(tokens).length > 0) {
    selection.tokens = tokens;
  }
  return selection;
};
