import React from 'react';
import {act, create as render} from 'react-test-renderer';
import {View} from 'react-native';

import {ThemeProvider} from '../context';
import createRestyleComponent from '../createRestyleComponent';
import useThemePreference from '../hooks/useThemePreference';
import {backgroundColor, BackgroundColorProps} from '../restyleFunctions';
import {createPersistentThemeStore} from '../themeStore';
import {ThemeStorage} from '../themeStorage';

const storageValues = new Map<string, string>();
const storage: ThemeStorage = {
  async getItem(key) {
    return storageValues.get(key) ?? null;
  },
  async setItem(key, value) {
    storageValues.set(key, value);
  },
  async removeItem(key) {
    storageValues.delete(key);
  },
};

const themes = {
  light: {
    colors: {background: '#FFF', panel: '#EEE'},
    spacing: {},
  },
  dark: {
    colors: {background: '#111', panel: '#333'},
    spacing: {},
  },
};
type TestTheme = typeof themes.light;

const Box = createRestyleComponent<
  BackgroundColorProps<TestTheme> & React.ComponentProps<typeof View>,
  TestTheme
>([backgroundColor]);

const store = createPersistentThemeStore<'light' | 'dark'>({
  storage,
  storageKey: 'shared-theme',
  defaultTheme: 'light',
  themes,
});

const App = () => {
  const {themeName, setTheme} = useThemePreference(store);

  return (
    <ThemeProvider theme={themes[themeName]}>
      <Box testID="area-a" backgroundColor="panel" />
      <Box testID="area-b" backgroundColor="panel" />
      <View testID="theme-name" accessibilityLabel={themeName} />
      <View testID="toggle" onTouchEnd={() => setTheme('dark')} />
    </ThemeProvider>
  );
};

describe('useThemePreference', () => {
  it('updates both subscribed areas from the same theme preference', async () => {
    let renderer: ReturnType<typeof render>;

    act(() => {
      renderer = render(<App />);
    });

    const getArea = (testID: string) =>
      renderer!.root
        .findAllByType(View)
        .find(view => view.props.testID === testID)!;

    expect(getArea('area-a').props.style).toStrictEqual([
      {backgroundColor: '#EEE'},
    ]);
    expect(getArea('area-b').props.style).toStrictEqual([
      {backgroundColor: '#EEE'},
    ]);

    await act(async () => {
      renderer!.root.findByProps({testID: 'toggle'}).props.onTouchEnd();
      await store.flush();
    });

    expect(getArea('area-a').props.style).toStrictEqual([
      {backgroundColor: '#333'},
    ]);
    expect(getArea('area-b').props.style).toStrictEqual([
      {backgroundColor: '#333'},
    ]);
    expect(
      renderer!.root.findByProps({testID: 'theme-name'}).props
        .accessibilityLabel,
    ).toBe('dark');
  });
});
