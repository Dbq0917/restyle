---
id: persisting-theme
title: Persisting the selected theme
---

`ThemeProvider` controls the theme used by every Restyle component below it.
If the selected theme should survive an app restart, keep the preference in a
small external store and pass its current value to `ThemeProvider`.

```tsx
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {useEffect} from 'react';
import {
  ThemeProvider,
  createPersistentThemeStore,
  useThemePreference,
} from '@shopify/restyle';

const themes = {light, dark};
type ThemeName = keyof typeof themes;

const themePreference = createPersistentThemeStore<ThemeName>({
  storage: AsyncStorage,
  storageKey: '@shopify/example/theme',
  defaultTheme: 'light',
  themes,
});

const App = () => {
  const {themeName, setTheme, hydrate} = useThemePreference(themePreference);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <ThemeProvider theme={themes[themeName]}>
      {/* Every component below this provider updates together. */}
      <Toggle
        value={themeName === 'dark'}
        onValueChange={value => setTheme(value ? 'dark' : 'light')}
      />
    </ThemeProvider>
  );
};
```

The selected theme changes in memory immediately, so all subscribed components
rerender before the asynchronous write finishes. Writes are serialized by the
store, which means a slower, earlier write cannot replace a newer choice.

The persisted value only contains the theme name, version, revision, and a
checksum. It never contains a partially copied palette. Hydration validates the
record and ignores:

- uncommitted staging data;
- torn or checksum-invalid records;
- records written with another schema version;
- theme names that are no longer available in `themes`.

If the active record is invalid, the last complete backup is used. If no valid
record remains, the store keeps the complete `defaultTheme` instead of exposing
missing colors to the UI.

Use `flush()` when a caller must wait until the latest preference has been
committed, for example before an explicit app shutdown:

```tsx
await themePreference.flush();
```

The store accepts any storage with `getItem`, `setItem`, and an optional
`removeItem` method, so it can be backed by AsyncStorage, MMKV, or another
key-value adapter.
