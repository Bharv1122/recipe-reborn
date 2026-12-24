import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

const production = String(Constants.expoConfig?.extra?.apiBaseUrl || 'https://recipereborn.com').replace(/\/$/, '');
const sandbox = String(Constants.expoConfig?.extra?.sandboxApiBaseUrl || '').replace(/\/$/, '');
export let baseUrl = production;
export let storageSuffix = '';
let selected = false;

// Select the whole API before reading any authentication or offline data.
// The API independently verifies every purchase in its configured environment.
export async function selectStoreEnvironment(refresh = false) {
  if (selected || Platform.OS !== 'ios' || !sandbox) return;
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(sandbox) || new URL(sandbox).origin === new URL(production).origin)
    throw Error('A separate HTTPS sandbox is required');
  const store = requireOptionalNativeModule<{ environment(): Promise<string>; refreshEnvironment(): Promise<string> }>('RecipeStore');
  if (!store || typeof store.environment !== 'function' || (refresh && typeof store.refreshEnvironment !== 'function'))
    throw Error('Store module missing');
  const environment = refresh ? await store.refreshEnvironment() : await store.environment();
  if (environment !== 'Production' && environment !== 'Sandbox') throw Error('Store unavailable');
  if (environment === 'Sandbox') {
    baseUrl = sandbox;
    storageSuffix = '.sandbox.' + new URL(sandbox).hostname;
  }
  selected = true;
}
