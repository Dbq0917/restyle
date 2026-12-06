import React from 'react';
import {View, type ViewProps} from 'react-native';

import {useDensity} from './useDensity';

export type DensityCardProps = ViewProps;

export function DensityCard({style, ...rest}: DensityCardProps) {
  const {density} = useDensity();

  return (
    <View
      {...rest}
      style={[
        {
          padding: density.padding,
          borderRadius: density.borderRadius,
        },
        style,
      ]}
    />
  );
}

export default DensityCard;
