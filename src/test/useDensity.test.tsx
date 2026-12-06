import React from 'react';
import {act, create as render} from 'react-test-renderer';
import {Text, View} from 'react-native';

import {
  DensityCard,
  DensityProvider,
  DensitySelector,
  createDensityStore,
} from '../density';
import {DENSITY_INDEX} from '../density/densityOptions';
import {
  readDensityPreference,
  type DensityStorage,
} from '../density/densityStorage';
import type {DensityStore} from '../density/densityStore';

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

const CARD_COUNT = 12;

interface StyleObject {
  [key: string]: unknown;
}
type Renderer = ReturnType<typeof render>;

const flattenStyle = (style: unknown): StyleObject => {
  const result: StyleObject = {};
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value != null && typeof value === 'object') {
      Object.assign(result, value as StyleObject);
    }
  };
  visit(style);
  return result;
};

const Shelf = () => (
  <View>
    <DensitySelector
      testID="entry-settings"
      optionTestIDPrefix="settings"
      label="后台档位"
    />
    <DensitySelector
      testID="entry-toolbar"
      optionTestIDPrefix="toolbar"
      label="货架工具"
    />
    <View testID="shelf">
      {Array.from({length: CARD_COUNT}, (_, index) => (
        <DensityCard key={index} testID={`card-${index}`}>
          <Text>商品 {index + 1}</Text>
        </DensityCard>
      ))}
    </View>
  </View>
);

const findHostViews = (renderer: Renderer, testID: string) =>
  renderer.root
    .findAllByType(View)
    .filter(view => view.props.testID === testID);

const getCardStyles = (renderer: Renderer): StyleObject[] =>
  renderer.root
    .findAllByType(View)
    .filter(
      view =>
        typeof view.props.testID === 'string' &&
        view.props.testID.startsWith('card-'),
    )
    .map(view => flattenStyle(view.props.style));

const findOptionButton = (
  renderer: Renderer,
  entryPrefix: string,
  tierId: string,
) => {
  const testID = `${entryPrefix}-density-option-${tierId}`;
  const buttons = findHostViews(renderer, testID);
  expect(buttons).toHaveLength(1);
  return buttons[0];
};

const pressEntryOption = async (
  renderer: Renderer,
  store: DensityStore,
  entryPrefix: string,
  tierId: string,
) => {
  const button = findOptionButton(renderer, entryPrefix, tierId);
  await act(async () => {
    button.props.onTouchEnd();
    await store.flush();
  });
};

const selectedOptionButtons = (renderer: Renderer, tierId: string) =>
  renderer.root
    .findAllByType(View)
    .filter(
      view =>
        typeof view.props.testID === 'string' &&
        view.props.testID.endsWith(`density-option-${tierId}`) &&
        view.props.accessibilityState?.selected === true,
    );

const renderShelf = (store: DensityStore): Renderer => {
  let renderer: Renderer | undefined;
  act(() => {
    renderer = render(
      <DensityProvider store={store}>
        <Shelf />
      </DensityProvider>,
    );
  });
  return renderer as Renderer;
};

describe('mall card shelf density', () => {
  it('updates all twelve cards together when either entry switches the tier', async () => {
    const storage = new MemoryStorage();
    const store = createDensityStore({storage, storageKey: 'shelf-live'});
    const renderer = renderShelf(store);

    await act(async () => {
      await store.hydrate();
    });

    let cardStyles = getCardStyles(renderer);
    expect(cardStyles).toHaveLength(CARD_COUNT);
    for (const cardStyle of cardStyles) {
      expect(cardStyle.padding).toBe(DENSITY_INDEX.medium.padding);
      expect(cardStyle.borderRadius).toBe(DENSITY_INDEX.medium.borderRadius);
    }

    await pressEntryOption(renderer, store, 'settings', 'loose');
    cardStyles = getCardStyles(renderer);
    for (const cardStyle of cardStyles) {
      expect(cardStyle.padding).toBe(DENSITY_INDEX.loose.padding);
      expect(cardStyle.borderRadius).toBe(DENSITY_INDEX.loose.borderRadius);
    }
    expect(selectedOptionButtons(renderer, 'loose')).toHaveLength(2);

    await pressEntryOption(renderer, store, 'toolbar', 'compact');
    cardStyles = getCardStyles(renderer);
    for (const cardStyle of cardStyles) {
      expect(cardStyle.padding).toBe(DENSITY_INDEX.compact.padding);
      expect(cardStyle.borderRadius).toBe(DENSITY_INDEX.compact.borderRadius);
    }
    expect(
      cardStyles.some(style => style.padding === DENSITY_INDEX.loose.padding),
    ).toBe(false);
    expect(
      cardStyles.some(
        style => style.borderRadius === DENSITY_INDEX.loose.borderRadius,
      ),
    ).toBe(false);
    expect(selectedOptionButtons(renderer, 'compact')).toHaveLength(2);

    act(() => {
      renderer.unmount();
    });
  });

  it('restores the last selected tier after the app is closed and reopened', async () => {
    const storage = new MemoryStorage();
    const firstStore = createDensityStore({
      storage,
      storageKey: 'shelf-restart',
    });
    const firstRenderer = renderShelf(firstStore);

    await act(async () => {
      await firstStore.hydrate();
    });
    await pressEntryOption(firstRenderer, firstStore, 'settings', 'loose');

    act(() => {
      firstRenderer.unmount();
    });

    const secondStore = createDensityStore({
      storage,
      storageKey: 'shelf-restart',
    });
    const secondRenderer = renderShelf(secondStore);
    await act(async () => {
      await secondStore.hydrate();
    });

    const cardStyles = getCardStyles(secondRenderer);
    expect(cardStyles).toHaveLength(CARD_COUNT);
    for (const cardStyle of cardStyles) {
      expect(cardStyle.padding).toBe(DENSITY_INDEX.loose.padding);
      expect(cardStyle.borderRadius).toBe(DENSITY_INDEX.loose.borderRadius);
    }
    expect(selectedOptionButtons(secondRenderer, 'loose')).toHaveLength(2);

    act(() => {
      secondRenderer.unmount();
    });
  });

  it('migrates the previous name-only tier and applies the new padding and radius', async () => {
    const storage = new MemoryStorage();
    storage.values.set(
      'shelf-legacy',
      JSON.stringify({version: 1, tierName: 'loose'}),
    );

    const store = createDensityStore({storage, storageKey: 'shelf-legacy'});
    const renderer = renderShelf(store);
    await act(async () => {
      await store.hydrate();
    });

    const cardStyles = getCardStyles(renderer);
    for (const cardStyle of cardStyles) {
      expect(cardStyle.padding).toBe(DENSITY_INDEX.loose.padding);
      expect(cardStyle.borderRadius).toBe(DENSITY_INDEX.loose.borderRadius);
    }

    const persisted = await readDensityPreference(storage, 'shelf-legacy');
    expect(persisted?.legacy).toBe(true);
    expect(persisted?.selection.tier).toBe('loose');

    act(() => {
      renderer.unmount();
    });
  });

  it('treats a half-written file as missing and falls back to the middle tier', async () => {
    const storage = new MemoryStorage();
    storage.values.set('shelf-torn', '{"version":2,"revision":4,"tier":"loos');

    const store = createDensityStore({storage, storageKey: 'shelf-torn'});
    const renderer = renderShelf(store);
    await act(async () => {
      await store.hydrate();
    });

    expect(store.getSnapshot()).toMatchObject({
      tier: 'medium',
      status: 'ready',
      error: null,
    });

    const cardStyles = getCardStyles(renderer);
    for (const cardStyle of cardStyles) {
      expect(cardStyle.padding).toBe(DENSITY_INDEX.medium.padding);
      expect(cardStyle.borderRadius).toBe(DENSITY_INDEX.medium.borderRadius);
    }

    await pressEntryOption(renderer, store, 'toolbar', 'compact');
    const rewritten = storage.values.get('shelf-torn') as string;
    expect(() => JSON.parse(rewritten)).not.toThrow();

    const reopenedStore = createDensityStore({
      storage,
      storageKey: 'shelf-torn',
    });
    await reopenedStore.hydrate();
    expect(reopenedStore.getSnapshot().tier).toBe('compact');

    act(() => {
      renderer.unmount();
    });
  });
});
