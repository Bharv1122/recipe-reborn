import { selectStoreEnvironment, storageSuffix } from '@/services/store-environment';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { migrateShoppingCache } from '@/services/shopping-cache';
import { migrateRecipeCache } from '@/services/recipe-cache';
import { colors } from '@/theme';

export { ErrorBoundary } from 'expo-router';

function SessionRouter() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    const publicReset = segments[0] === 'forgot-password' || segments[0] === 'reset-password' || segments[0] === 'walkthrough';
    if (!user && !inAuth && !publicReset) router.replace('/(auth)/sign-in');
    if (user && inAuth) router.replace('/(tabs)');
  }, [user, loading, segments, router]);

  if (loading) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}>
      <ActivityIndicator color={colors.green} size="large" />
      <Text style={{ color: colors.muted, marginTop: 12 }}>Opening Recipe Reborn…</Text>
    </View>;
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }} />;
}

export default function RootLayout() {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    if (state !== 'loading') return;
    let active = true;
    selectStoreEnvironment().then(
      () => { if (active) setState('ready'); },
      () => { if (active) setState('failed'); },
    );
    return () => { active = false; };
  }, [state]);
  if (state !== 'ready') return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      {state === 'loading' ? <ActivityIndicator /> : <>
        <Text>Could not verify this installation with Apple. Check your connection and try again.</Text>
        <Button title="Try again" onPress={() => setState('loading')} />
      </>}
    </View>
  );
  return (
    <SQLiteProvider databaseName={'recipe-reborn-mobile' + storageSuffix + '.db'} onInit={async db => { await migrateShoppingCache(db); await migrateRecipeCache(db); }}>
      <AuthProvider><SessionRouter /></AuthProvider>
    </SQLiteProvider>
  );
}
