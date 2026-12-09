import {getThemeValue} from './utilities';
import {
  BaseTheme,
  Dimensions,
  ResponsiveBaseTheme,
  RestyleFunction,
  RNStyleProperty,
  StyleTransformFunction,
} from './types';
import {getResponsiveValue} from './utilities/getResponsiveValue';

const getMemoizedMapHashKey = (
  dimensions: Dimensions | null,
  themeKey: string,
  property: string,
  value: string | number | boolean,
) => {
  return `${dimensions?.height}x${dimensions?.width}-${themeKey}-${property}-${value}`;
};

interface MemoizedTheme {
  entries: {[key: string]: {[key: string]: any}};
  keys: string[];
  nextKeyIndex: number;
}

const MAX_MEMOIZED_THEME_ENTRIES = 8192;
const memoizedThemes = new WeakMap<BaseTheme, MemoizedTheme>();

const getMemoizedTheme = (theme: BaseTheme) => {
  let memoizedTheme = memoizedThemes.get(theme);
  if (memoizedTheme == null) {
    memoizedTheme = {entries: {}, keys: [], nextKeyIndex: 0};
    memoizedThemes.set(theme, memoizedTheme);
  }
  return memoizedTheme;
};

const setMemoizedValue = (
  memoizedTheme: MemoizedTheme,
  key: string,
  value: {[key: string]: any},
) => {
  if (memoizedTheme.entries[key] != null) {
    memoizedTheme.entries[key] = value;
    return;
  }

  if (memoizedTheme.keys.length < MAX_MEMOIZED_THEME_ENTRIES) {
    memoizedTheme.keys.push(key);
    memoizedTheme.entries[key] = value;
    return;
  }

  const evictedKey = memoizedTheme.keys[memoizedTheme.nextKeyIndex];
  delete memoizedTheme.entries[evictedKey];
  memoizedTheme.keys[memoizedTheme.nextKeyIndex] = key;
  memoizedTheme.entries[key] = value;
  memoizedTheme.nextKeyIndex =
    (memoizedTheme.nextKeyIndex + 1) % MAX_MEMOIZED_THEME_ENTRIES;
};

const createRestyleFunction = <
  Theme extends BaseTheme = BaseTheme,
  TProps extends {[key: string]: any} = {[key: string]: any},
  P extends keyof TProps = keyof TProps,
  K extends keyof Theme | undefined = undefined,
  S extends RNStyleProperty = RNStyleProperty,
>({
  property,
  transform,
  styleProperty,
  themeKey,
}: {
  property: P;
  transform?: StyleTransformFunction<Theme, K, TProps[P]>;
  styleProperty?: S;
  themeKey?: K;
}) => {
  const styleProp = styleProperty || property.toString();

  const func: RestyleFunction<TProps, Theme, S | P> = (
    props,
    {theme, dimensions},
  ) => {
    const memoizedTheme = getMemoizedTheme(theme);

    const memoizedMapHashKey = (() => {
      if (
        themeKey &&
        property &&
        props[property] &&
        typeof themeKey === 'string' &&
        typeof property === 'string'
      ) {
        /*
        The following code is required to ensure all variants that have different breakpoint objects are turned into unique strings. By simply retuning String(props[property]), two different variants with breakpoints will return the same string.
        For example, if we have the following variant:
          spacingVariant: {
            defaults: {},
            noPadding: {
              phone: 'none',
              tablet: 'none',
            },
            mediumPadding: {
              phone: 'm',
              tablet: 'm',
            }
          }
        using String(props[property]) will turn both variants into [object Object], making them equivalent and resulting in separate styles being memoized into the same hash key.
        By building the propertyValue string ourselves from the breakpoints, we can format the variants to be "phone:nonetablet:none" and "phone:mtablet:m" respectively, making each memoized hash key unique.
        */
        let propertyValue = '';
        if (typeof props[property] === 'object') {
          for (const [breakpoint, value] of Object.entries(props[property])) {
            propertyValue += `${breakpoint}:${value}`;
          }
        } else {
          propertyValue = String(props[property]);
        }

        return getMemoizedMapHashKey(
          dimensions,
          String(themeKey),
          String(property),
          propertyValue,
        );
      } else {
        return null;
      }
    })();

    if (memoizedMapHashKey != null) {
      const memoizedValue = memoizedTheme.entries[memoizedMapHashKey];
      if (memoizedValue != null) {
        return memoizedValue as {[key in S | P]?: any};
      }
    }

    const value = (() => {
      if (isResponsiveTheme(theme) && dimensions) {
        return getResponsiveValue(props[property], {
          theme,
          dimensions,
          themeKey,
          transform,
        });
      } else {
        return getThemeValue(props[property], {theme, themeKey, transform});
      }
    })();
    if (value === undefined) return {};

    if (memoizedMapHashKey != null) {
      const memoizedValue = {
        [styleProp]: value,
      };
      setMemoizedValue(memoizedTheme, memoizedMapHashKey, memoizedValue);
      return memoizedValue as {[key in S | P]?: typeof value};
    }
    return {
      [styleProp]: value,
    } as {[key in S | P]?: typeof value};
  };

  return {
    property,
    themeKey,
    variant: false,
    styleProperty: styleProp as RNStyleProperty,
    func,
  };
};

function isResponsiveTheme(
  theme: BaseTheme | ResponsiveBaseTheme,
): theme is ResponsiveBaseTheme {
  if (theme.breakpoints !== undefined) {
    return true;
  }
  return false;
}

export default createRestyleFunction;
