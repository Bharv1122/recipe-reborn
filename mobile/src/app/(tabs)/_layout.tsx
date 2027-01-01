import { Text, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandTitle } from '@/components/brand';
import { colors } from '@/theme';

function TabIcon({ symbol, color }: { symbol: string; color: ColorValue }) {
  return <Text style={{ color, fontSize: 20 }}>{symbol}</Text>;
}

function HomeIcon({ color }: { color: ColorValue }) { return <TabIcon symbol="🏠" color={color} />; }
function RecipesIcon({ color }: { color: ColorValue }) { return <TabIcon symbol="📖" color={color} />; }
function PlansIcon({ color }: { color: ColorValue }) { return <TabIcon symbol="📅" color={color} />; }
function ShoppingIcon({ color }: { color: ColorValue }) { return <TabIcon symbol="🛒" color={color} />; }
function AccountIcon({ color }: { color: ColorValue }) { return <TabIcon symbol="👤" color={color} />; }

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return <Tabs screenOptions={{
    headerStyle: { backgroundColor: colors.yellow },
    headerTintColor: colors.brown,
    tabBarActiveTintColor: colors.brown,
    tabBarInactiveTintColor: colors.white,
    tabBarActiveBackgroundColor: colors.yellow,
    tabBarItemStyle: { borderRadius: 12, overflow: 'hidden', marginHorizontal: 3 },
    tabBarLabelStyle: { fontWeight: '700' },
    tabBarStyle: { backgroundColor: colors.greenDark, height: 64 + insets.bottom, paddingBottom: 8 + insets.bottom, paddingTop: 5 },
  }}>
    <Tabs.Screen name="index" options={{ title: 'Menu', headerTitle: BrandTitle, tabBarIcon: HomeIcon }} />
    <Tabs.Screen name="library" options={{ title: 'Recipes', tabBarIcon: RecipesIcon }} />
    <Tabs.Screen name="scan" options={{ title: 'Scan a package', href: null }} />
    <Tabs.Screen name="plans" options={{ title: 'Meal Plans', tabBarIcon: PlansIcon }} />
    <Tabs.Screen name="shopping" options={{ title: 'Shopping', tabBarIcon: ShoppingIcon }} />
    <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: AccountIcon }} />
  </Tabs>;
}
