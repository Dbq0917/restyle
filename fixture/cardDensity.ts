import AsyncStorage from '@react-native-async-storage/async-storage';

import {createDensityStore} from './restyle';

export const cardDensityStore = createDensityStore({
  storage: AsyncStorage,
  storageKey: '@shopify/restyle/fixture/card-density',
  defaultTier: 'medium',
});

export interface MallProduct {
  id: string;
  title: string;
  subtitle: string;
  price: string;
}

export const MALL_PRODUCTS: MallProduct[] = Array.from(
  {length: 12},
  (_, index) => ({
    id: `mall-product-${index + 1}`,
    title: `商城商品 ${index + 1}`,
    subtitle: '商城自营 · 次日达 · 七天无理由',
    price: `¥${(9.9 + index * 12.5).toFixed(2)}`,
  }),
);
