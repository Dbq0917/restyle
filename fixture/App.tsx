import React, {useEffect} from 'react';
import {SafeAreaView, Switch} from 'react-native';

import type {VariantProps} from './restyle';
import {
  ThemeProvider,
  createBox,
  createText,
  createRestyleComponent,
  createVariant,
  useThemePreference,
} from './restyle';
import {Theme, themes} from './theme';
import {themePreferenceStore} from './themePreference';

const Box = createBox<Theme>();
const Text = createText<Theme>();

const Card = createRestyleComponent<
  VariantProps<Theme, 'cardVariants'> & React.ComponentProps<typeof Box>,
  Theme
>(
  [
    createVariant({
      themeKey: 'cardVariants',
      defaults: {
        margin: {
          phone: 's',
          tablet: 'm',
        },
        backgroundColor: 'cardPrimaryBackground',
      },
    }),
  ],
  Box,
);

const App = () => {
  const {themeName, setTheme, hydrate} =
    useThemePreference(themePreferenceStore);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const darkMode = themeName === 'dark';
  const selectedTheme = themes[themeName];
  const toggleTheme = () => {
    setTheme(darkMode ? 'light' : 'dark').catch(() => undefined);
  };

  return (
    <ThemeProvider theme={selectedTheme}>
      <Box backgroundColor="background" flex={1}>
        <SafeAreaView style={{flex: 1}}>
          <Box flex={1} paddingHorizontal="m" gap="s">
            <Text variant="header">Welcome</Text>
            <Card variant="primary">
              <Text variant="body">
                Area A and Area B share the same persisted theme preference.
              </Text>
              <Box
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
              >
                <Text variant="body">Area A</Text>
                <Switch value={darkMode} onValueChange={toggleTheme} />
              </Box>
            </Card>
            <Card variant="secondary">
              <Text variant="body">
                Changing the theme from either area updates both areas before
                the preference is written to storage.
              </Text>
              <Box
                flexDirection="row"
                justifyContent="space-between"
                alignItems="center"
              >
                <Text variant="body">Area B</Text>
                <Switch value={darkMode} onValueChange={toggleTheme} />
              </Box>
            </Card>
          </Box>
        </SafeAreaView>
      </Box>
    </ThemeProvider>
  );
};

export default App;
