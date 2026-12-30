import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Text } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { Button } from '@/components/ui';
import { apiRequest } from '@/services/api';
import { colors } from '@/theme';

type Receipt = { signed: string; id: string };
type Plan = { id: string; price: string; trial: boolean };
type Eligibility = { token: string; canBuy: boolean };
interface Store {
  addListener(name: 'onTransaction', callback: (receipt: Receipt) => void): { remove(): void };
  plans(): Promise<Plan[]>;
  buy(id: string, account: string): Promise<Receipt | { state: 'pending' | 'cancelled' }>;
  transactions(restore: boolean): Promise<Receipt[]>;
  finish(id: string): Promise<void>;
}
const store = Platform.OS === 'ios' ? requireOptionalNativeModule<Store>('RecipeStore') : null;
const endpoint = '/api/mobile/account/apple';

async function verify(receipt: Receipt) {
  const result = await apiRequest<{ active: boolean }>(endpoint, {
    method: 'POST',
    body: JSON.stringify({ signed: receipt.signed }),
  });
  await store?.finish(receipt.id);
  return result.active;
}

export function ApplePlans({ onRefresh, apple }: { onRefresh: () => Promise<void>; apple: boolean }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!store) return;
    let alive = true;
    const refresh = async () => {
      const info = await apiRequest<Eligibility>(endpoint);
      const items = await store.plans();
      if (alive) setPlans(info.canBuy ? items : []);
    };
    const sync = async () => {
      try {
        for (const receipt of await store.transactions(false)) await verify(receipt);
        if (alive) await onRefresh();
        await refresh();
      } catch {
        if (alive) setMessage('Could not check Apple subscriptions. Try Restore Purchases.');
      }
    };
    const update = store.addListener('onTransaction', (receipt) => {
      verify(receipt)
        .then(async () => {
          if (alive) {
            await onRefresh();
            await refresh();
          }
        })
        .catch(() => {
          if (alive) setMessage('Check your account and try Restore Purchases.');
        });
    });
    const focus = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync();
    });
    void sync();
    return () => {
      alive = false;
      update.remove();
      focus.remove();
    };
  }, [onRefresh]);

  async function run(plan?: Plan) {
    if (!store || busy) return;
    setBusy(true);
    setMessage('');
    try {
      let active = false;
      if (plan) {
        const info = await apiRequest<Eligibility>(endpoint);
        if (!info.canBuy) {
          setPlans([]);
          await onRefresh();
          return;
        }
        const receipt = await store.buy(plan.id, info.token);
        if ('state' in receipt) {
          if (receipt.state === 'pending') setMessage('Waiting for Apple purchase approval.');
          return;
        }
        active = await verify(receipt);
      } else {
        for (const receipt of await store.transactions(true)) active = (await verify(receipt)) || active;
      }
      if (active) setPlans([]);
      await onRefresh();
      setMessage(active ? 'Premium is active.' : 'No active Apple subscription found for this account.');
    } catch {
      setMessage(
        'Apple could not confirm access. Check your original Recipe Reborn account and try Restore Purchases.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {plans.length && !apple ? (
        <>
          <Text style={{ fontSize: 20, fontWeight: '700', color: colors.ink }}>Recipe Reborn Premium</Text>
          <Text>
            Paid Premium includes up to 100 recipes a month and meal planning. Both plans include the same features.
            {plans.some(plan => plan.trial) ? ' During the free week, your limits are 15 recipes or imports combined and 2 meal plans.' : ''}
          </Text>
          {plans.map((plan) => {
            const period = plan.id.endsWith('.monthly') ? 'month' : 'year';
            const renewal = plan.price + ' per ' + period;
            return (
              <Button
                key={plan.id}
                disabled={busy}
                label={plan.trial ? '7 days free, then ' + renewal : 'Subscribe for ' + renewal}
                onPress={() => run(plan)}
              />
            );
          })}
          <Text>
            Apple charges your Apple Account when you confirm or when your eligible free trial ends. Your
            plan renews automatically unless canceled at least 24 hours before the end of the trial or
            billing period. Manage or cancel in Apple Subscriptions.
          </Text>
          <Button
            label="Terms of Use"
            secondary
            onPress={() =>
              Linking.openURL('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/')
            }
          />
          <Button
            label="Privacy Policy"
            secondary
            onPress={() => Linking.openURL('https://recipereborn.com/privacy')}
          />
        </>
      ) : null}
      <Button label="Restore Purchases" secondary disabled={busy || !store} onPress={() => run()} />
      <Button
        label="Manage Apple Subscriptions"
        secondary
        onPress={() => Linking.openURL('https://apps.apple.com/account/subscriptions')}
      />
      {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
    </>
  );
}
