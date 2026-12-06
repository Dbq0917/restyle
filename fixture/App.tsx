import React from 'react';
import {SafeAreaView, ScrollView} from 'react-native';

import type {VariantProps} from './restyle';
import {
  ThemeProvider,
  createBox,
  createText,
  createRestyleComponent,
  createVariant,
  DensityProvider,
  DensityCard,
  DensitySelector,
  useDensity,
} from './restyle';
import {theme, Theme} from './theme';
import {cardDensityStore, MALL_PRODUCTS, type MallProduct} from './cardDensity';

const Box = createBox<Theme>();
const Text = createText<Theme>();

const EntryPanel = ({
  title,
  prefix,
  label,
}: {
  title: string;
  prefix: string;
  label: string;
}) => (
  <Box
    padding="m"
    marginBottom="s"
    style={{
      backgroundColor: '#FFFFFF',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: '#E5E7EB',
    }}
  >
    <Text
      style={{
        fontSize: 13,
        fontWeight: '700',
        color: '#374151',
        marginBottom: 8,
      }}
    >
      {title}
    </Text>
    <DensitySelector optionTestIDPrefix={prefix} label={label} />
  </Box>
);

const MallCard = ({product}: {product: MallProduct}) => {
  const {density} = useDensity();

  return (
    <DensityCard
      testID={`mall-card-${product.id}`}
      style={{
        marginBottom: density.gap,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        shadowColor: '#101010',
        shadowOffset: {width: 0, height: 1},
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 2,
      }}
    >
      <Box
        flexDirection="row"
        justifyContent="space-between"
        alignItems="center"
      >
        <Box flex={1} paddingRight="s">
          <Text style={{fontSize: 16, fontWeight: '700', color: '#101010'}}>
            {product.title}
          </Text>
          <Text style={{fontSize: 12, color: '#6B7280', marginTop: 4}}>
            {product.subtitle}
          </Text>
        </Box>
        <Text style={{fontSize: 18, fontWeight: '800', color: '#E11D48'}}>
          {product.price}
        </Text>
      </Box>
    </DensityCard>
  );
};

const MallShelf = () => (
  <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 48}}>
    <Text variant="header" style={{fontSize: 32}}>
      商城列表
    </Text>
    <Text
      variant="body"
      style={{color: '#6B7280', marginTop: 4, marginBottom: 16}}
    >
      紧、中、松三档疏密。切换任一个入口，整架卡片一起变；选择会写入本地，下次进来仍是这一档。
    </Text>

    <EntryPanel title="入口一 · 后台档位设置" prefix="settings" label="后台" />
    <EntryPanel title="入口二 · 货架快速疏密" prefix="toolbar" label="货架" />

    {MALL_PRODUCTS.map(product => (
      <MallCard key={product.id} product={product} />
    ))}
  </ScrollView>
);

const App = () => (
  <ThemeProvider theme={theme}>
    <Box backgroundColor="background" flex={1}>
      <SafeAreaView style={{flex: 1}}>
        <DensityProvider store={cardDensityStore}>
          <MallShelf />
        </DensityProvider>
      </SafeAreaView>
    </Box>
  </ThemeProvider>
);

export default App;
