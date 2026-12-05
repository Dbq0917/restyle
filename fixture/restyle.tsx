// `tsc` is run with `noEmit`, so we need to explicitly import from `/src/index.ts`
export type {VariantProps} from '@shopify/restyle/src/index';
export {
  ThemeProvider,
  createBox,
  createPersistentThemeStore,
  createText,
  createTheme,
  createRestyleComponent,
  createVariant,
  useThemePreference,
} from '@shopify/restyle/src/index';
