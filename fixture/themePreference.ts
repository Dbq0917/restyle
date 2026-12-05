import AsyncStorage from '@react-native-async-storage/async-storage';

import {createPersistentThemeStore} from './restyle';
import {ThemeName, themes} from './theme';

export const themePreferenceStore = createPersistentThemeStore<ThemeName>({
  storage: AsyncStorage,
  storageKey: '@shopify/restyle/fixture/theme-preference',
  defaultTheme: 'light',
  themes,
});
