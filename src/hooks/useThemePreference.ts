import {useSyncExternalStore} from 'react';

import type {PersistentThemeStore} from '../themeStore';

const useThemePreference = <ThemeName extends string>(
  store: PersistentThemeStore<ThemeName>,
) => {
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  return {
    ...snapshot,
    setTheme: store.setTheme,
    hydrate: store.hydrate,
    flush: store.flush,
  };
};

export default useThemePreference;
