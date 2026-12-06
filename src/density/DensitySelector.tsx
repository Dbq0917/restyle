import React from 'react';
import {Text, View, type ViewProps} from 'react-native';

import {useDensity} from './useDensity';

export interface DensitySelectorProps extends ViewProps {
  label?: string;
  optionTestIDPrefix?: string;
}

const containerStyle = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
};

const labelStyle = {
  marginRight: 8,
  fontSize: 14,
};

const optionsRowStyle = {
  flexDirection: 'row' as const,
};

const optionStyle = {
  paddingHorizontal: 12,
  paddingVertical: 6,
  marginRight: 8,
  borderRadius: 8,
  borderWidth: 1,
  borderColor: '#C9CED6',
  backgroundColor: '#FFFFFF',
};

const selectedOptionStyle = {
  borderColor: '#1F6FEB',
  backgroundColor: '#E8F0FE',
};

const optionTextStyle = {
  fontSize: 14,
  color: '#333333',
};

const selectedOptionTextStyle = {
  fontSize: 14,
  color: '#1F6FEB',
  fontWeight: '600' as const,
};

export function DensitySelector({
  label,
  optionTestIDPrefix,
  style,
  ...rest
}: DensitySelectorProps) {
  const {tier, options, setTier} = useDensity();
  const labelNode =
    label != null && label !== '' ? (
      <Text style={labelStyle}>{label}</Text>
    ) : null;

  const handleSelect = (tierId: (typeof options)[number]['id']) => {
    setTier(tierId).catch(() => undefined);
  };

  return (
    <View {...rest} style={[containerStyle, style]}>
      {labelNode}
      <View style={optionsRowStyle}>
        {options.map(option => {
          const selected = option.id === tier;
          const optionTestID =
            optionTestIDPrefix != null && optionTestIDPrefix !== ''
              ? `${optionTestIDPrefix}-density-option-${option.id}`
              : `density-option-${option.id}`;
          const optionStyleValue = [
            optionStyle,
            selected ? selectedOptionStyle : null,
          ];
          const textStyleValue = selected
            ? selectedOptionTextStyle
            : optionTextStyle;
          return (
            <View
              key={option.id}
              testID={optionTestID}
              accessibilityRole="button"
              accessibilityLabel={`${option.label}密度档`}
              accessibilityState={{selected}}
              onTouchEnd={() => {
                handleSelect(option.id);
              }}
              style={optionStyleValue}
            >
              <Text style={textStyleValue}>{option.label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default DensitySelector;
