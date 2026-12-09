import createRestyleFunction from '../createRestyleFunction';
import composeRestyleFunctions from '../composeRestyleFunctions';
import {
  backgroundColor,
  backgroundColorShorthand,
  spacing,
  spacingShorthand,
} from '../restyleFunctions';

const theme = {
  colors: {
    black: '#111111',
  },
  spacing: {
    m: 16,
  },
  breakpoints: {},
};

const dimensions = {
  width: 375,
  height: 667,
};

describe('composeRestyleFunctions', () => {
  const restyleFunctions = [
    createRestyleFunction({property: 'color', themeKey: 'colors'}),
    createRestyleFunction({property: 'margin', themeKey: 'spacing'}),
  ];

  it('composes multiple restyleFunctions into one', () => {
    const {buildStyle} = composeRestyleFunctions(restyleFunctions);
    expect(
      buildStyle({color: 'black', margin: 'm'}, {theme, dimensions}),
    ).toStrictEqual({
      color: '#111111',
      margin: 16,
    });
  });

  it('combines all restyle function input properties into a list', () => {
    const {properties} = composeRestyleFunctions(restyleFunctions);
    expect(properties).toStrictEqual(['color', 'margin']);
  });

  describe('conflicting aliases', () => {
    const conflictTheme = {
      colors: {
        black: '#111111',
        white: '#EEEEEE',
      },
      spacing: {
        s: 8,
        m: 24,
      },
      breakpoints: {},
    };

    const conflictRestyleFunctions = composeRestyleFunctions([
      backgroundColor,
      backgroundColorShorthand,
      spacing,
      spacingShorthand,
    ]);

    it('resolves full names and aliases independently of prop order', () => {
      const fullNamesFirst = conflictRestyleFunctions.buildStyle(
        {
          backgroundColor: 'black',
          bg: 'white',
          margin: 's',
          m: 'm',
        },
        {theme: conflictTheme, dimensions},
      );
      const aliasesFirst = conflictRestyleFunctions.buildStyle(
        {
          bg: 'white',
          backgroundColor: 'black',
          m: 'm',
          margin: 's',
        },
        {theme: conflictTheme, dimensions},
      );

      expect(fullNamesFirst).toStrictEqual(aliasesFirst);
      expect(fullNamesFirst).toStrictEqual({
        backgroundColor: '#111111',
        margin: 8,
      });
    });

    it('keeps the result of a card that uses only one spelling', () => {
      expect(
        conflictRestyleFunctions.buildStyle(
          {backgroundColor: 'black', margin: 's'},
          {theme: conflictTheme, dimensions},
        ),
      ).toStrictEqual({
        backgroundColor: '#111111',
        margin: 8,
      });
      expect(
        conflictRestyleFunctions.buildStyle(
          {bg: 'white', m: 'm'},
          {theme: conflictTheme, dimensions},
        ),
      ).toStrictEqual({
        backgroundColor: '#EEEEEE',
        margin: 24,
      });
    });

    it('uses full names for transform aliases as well', () => {
      const customRestyleFunctions = composeRestyleFunctions([
        createRestyleFunction({property: 'opacity'}),
        createRestyleFunction({
          property: 'transparency',
          styleProperty: 'opacity',
          transform: ({value}: {value: number}) => 1 - value,
        }),
      ]);

      expect(
        customRestyleFunctions.buildStyle(
          {opacity: 0.5, transparency: 0.1},
          {theme: conflictTheme, dimensions},
        ),
      ).toStrictEqual({opacity: 0.5});
      expect(
        customRestyleFunctions.buildStyle(
          {transparency: 0.1, opacity: 0.5},
          {theme: conflictTheme, dimensions},
        ),
      ).toStrictEqual({opacity: 0.5});
    });
  });
});
