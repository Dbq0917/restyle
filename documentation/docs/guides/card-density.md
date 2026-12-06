---
id: card-density
title: Card density tiers
---

The mall card shelf uses three density tiers: `compact` (紧), `medium` (中,
the default), and `loose` (松). Each tier is described by one entry in a single
index, `DENSITY_TIERS` / `DENSITY_INDEX`, and every entry carries the layout
tokens the cards need: `padding`, `borderRadius`, and `gap`. There is no second
list of spacing values for the two settings surfaces to drift apart.

```tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {useEffect} from 'react';
import {
  DensityCard,
  DensitySelector,
  DensityProvider,
  createDensityStore,
} from '@shopify/restyle';

const cardDensityStore = createDensityStore({
  storage: AsyncStorage,
  storageKey: '@shopify/example/card-density',
  defaultTier: 'medium',
});

const MallList = ({products}) => (
  <>
    {/* The backend/settings entry and the shelf toolbar entry are both
        DensitySelector instances bound to the same provider/store. */}
    <DensitySelector optionTestIDPrefix="settings" label="后台档位" />
    <DensitySelector optionTestIDPrefix="toolbar" label="货架疏密" />

    {products.map(product => (
      <DensityCard key={product.id} testID={`card-${product.id}`}>
        {/* card content */}
      </DensityCard>
    ))}
  </>
);

const App = () => {
  useEffect(() => {
    void cardDensityStore.hydrate();
  }, []);

  return (
    <DensityProvider store={cardDensityStore}>
      <MallList products={products} />
    </DensityProvider>
  );
};
```

Switching a tier updates the store snapshot synchronously. Every
`DensityCard` subscribes through `useSyncExternalStore`, so all cards on the
shelf rerender with the same `padding` and `borderRadius` in the same pass; an
older per-card style is never left behind. Both entries call the same
`setTier`, so the later choice is the single current tier for the whole shelf.

The chosen tier is persisted as a small versioned record and restored on the
next launch. Writes go through a staging key, a backup key, and the active key
with a read-back check; a slower earlier write is serialized behind the latest
one, and two store handles sharing one storage key coordinate through a
per-key lock and revision clock. `flush()` waits for the committed write.

Reading is deliberately tolerant across generations:

- the previous generation stored only the tier name, as a bare string or as
  `{tierName: 'loose'}`; those values are recognized and mapped to the new
  index entry;
- the new `padding` / `borderRadius` fields are resolved from the index, so an
  empty, `null`, or missing token falls back to that tier's default;
- a truncated or invalid file (for example a write interrupted by power loss)
  fails parsing and is never used as a complete record; the reader falls back to
  the last complete backup, then to `medium`;
- a current record with a bad checksum or an unknown tier is ignored.

Any storage implementing `getItem`, `setItem`, and optional `removeItem`
works, including AsyncStorage, MMKV, or an in-memory adapter for tests:

```ts
import {createDensityStore, createMemoryDensityStorage} from '@shopify/restyle';

const store = createDensityStore({storage: createMemoryDensityStorage()});
await store.hydrate();
await store.setTier('loose');
await store.flush();
```
