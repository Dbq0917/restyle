import {StyleSheet, ViewStyle} from 'react-native';

import {
  RestyleFunctionContainer,
  BaseTheme,
  Dimensions,
  RNStyle,
  RestyleFunction,
} from './types';
import {AllProps} from './restyleFunctions';

interface CompiledRestyleFunction<
  TProps extends {[key: string]: any},
  Theme extends BaseTheme,
> {
  func: RestyleFunction<TProps, Theme, string>;
  priority: number;
}

const composeRestyleFunctions = <
  Theme extends BaseTheme,
  TProps extends AllProps<Theme>,
>(
  restyleFunctions: (
    | RestyleFunctionContainer<TProps, Theme>
    | RestyleFunctionContainer<TProps, Theme>[]
  )[],
) => {
  const flattenedRestyleFunctions = restyleFunctions.reduce(
    (acc: RestyleFunctionContainer<TProps, Theme>[], item) => {
      return acc.concat(item);
    },
    [],
  );

  const properties = flattenedRestyleFunctions.map(styleFunc => {
    return styleFunc.property;
  });
  const propertiesMap = properties.reduce(
    (acc, prop) => ({...acc, [prop]: true}),
    {} as {[key in keyof TProps]: true},
  );

  // Variants provide the base layer, aliases are next, and full style
  // property names have the highest precedence within a layer. The function
  // index is only a deterministic tie-breaker between functions of the same
  // kind, so prop insertion order never affects the result.
  const priorityStride = flattenedRestyleFunctions.length + 1;
  const funcsMap = flattenedRestyleFunctions.reduce((acc, each, index) => {
    const styleProperty =
      each.styleProperty === undefined ? each.property : each.styleProperty;
    const isAlias = String(each.property) !== String(styleProperty);
    let kind = 2;
    if (each.variant) {
      kind = 0;
    } else if (isAlias) {
      kind = 1;
    }

    return {
      ...acc,
      [each.property]: {
        func: each.func,
        priority: kind * priorityStride + index,
      },
    };
  }, {} as {[key in keyof TProps]: CompiledRestyleFunction<TProps, Theme>});

  // TInputProps is a superset of TProps since TProps are only the Restyle Props
  const buildStyleObject = (
    props: TProps,
    {
      theme,
      dimensions,
    }: {
      theme: Theme;
      dimensions: Dimensions | null;
    },
    baseStyle?: ViewStyle,
  ) => {
    const styles: ViewStyle = baseStyle ? {...baseStyle} : {};
    const winningPriorities: {[key: string]: number} = {};
    const options = {theme, dimensions};
    // We make the assumption that the props object won't have extra prototype keys.
    // eslint-disable-next-line guard-for-in
    for (const key in props) {
      const restyleFunction = funcsMap[key];
      if (restyleFunction == null) continue;

      const mappedProps = restyleFunction.func(props, options);
      // eslint-disable-next-line guard-for-in
      for (const mappedKey in mappedProps) {
        const currentPriority = winningPriorities[mappedKey];
        if (
          currentPriority === undefined ||
          restyleFunction.priority >= currentPriority
        ) {
          styles[mappedKey as keyof ViewStyle] = mappedProps[mappedKey];
          winningPriorities[mappedKey] = restyleFunction.priority;
        }
      }
    }

    return styles;
  };

  const buildStyle = (
    props: TProps,
    context: {
      theme: Theme;
      dimensions: Dimensions | null;
    },
  ): RNStyle => {
    const {stylesheet} = StyleSheet.create({
      stylesheet: buildStyleObject(props, context),
    });
    return stylesheet;
  };

  return {
    buildStyle,
    buildStyleObject,
    properties,
    propertiesMap,
  };
};

export default composeRestyleFunctions;
