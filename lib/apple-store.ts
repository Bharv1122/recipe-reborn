import {
  AppStoreServerAPIClient,
  Environment,
  SignedDataVerifier,
  Status,
} from '@apple/app-store-server-library';
import { prisma } from '@/lib/db';
import { appleProducts } from './apple-access';

const bundleId = 'com.recipereborn.app';
export function appleStore() {
  const { APPLE_STORE_ENV, APPLE_IAP_KEY, APPLE_IAP_KEY_ID, APPLE_IAP_ISSUER, APPLE_ROOTS_BASE64 } =
    process.env;
  if (
    !APPLE_IAP_KEY ||
    !APPLE_IAP_KEY_ID ||
    !APPLE_IAP_ISSUER ||
    !APPLE_ROOTS_BASE64 ||
    !['Production', 'Sandbox'].includes(APPLE_STORE_ENV || '')
  )
    throw Error('Apple billing unavailable');
  const env = APPLE_STORE_ENV === 'Production' ? Environment.PRODUCTION : Environment.SANDBOX;
  if (env === Environment.SANDBOX && process.env.VERCEL_ENV === 'production')
    throw Error('Sandbox requires an isolated deployment');
  const roots = APPLE_ROOTS_BASE64.split(',').map((s) => Buffer.from(s.trim(), 'base64'));
  return {
    verifier: new SignedDataVerifier(roots, true, env, bundleId, 6845185157),
    client: new AppStoreServerAPIClient(
      APPLE_IAP_KEY.replace(/\\n/g, '\n'),
      APPLE_IAP_KEY_ID,
      APPLE_IAP_ISSUER,
      bundleId,
      env,
    ),
  };
}

// Never trust a device-supplied expiry. Re-query Apple on purchases, restores and notifications.
export async function reconcile(store: ReturnType<typeof appleStore>, signed: string, userId?: string) {
  const first = await store.verifier.verifyAndDecodeTransaction(signed);
  const token = first.appAccountToken?.toLowerCase();
  const original = first.originalTransactionId;
  if (!token || !original || !first.transactionId || !appleProducts.includes(first.productId || ''))
    return null;
  const user = await prisma.user.findUnique({ where: { appleAccountToken: token }, select: { id: true } });
  if (!user || (userId && user.id !== userId)) return null;
  const checked = new Date();
  const result = await store.client.getAllSubscriptionStatuses(first.transactionId);
  for (const group of result.data || []) {
    for (const entry of group.lastTransactions || []) {
      if (entry.originalTransactionId !== original || !entry.signedTransactionInfo) continue;
      const tx = await store.verifier.verifyAndDecodeTransaction(entry.signedTransactionInfo);
      if (
        tx.originalTransactionId !== original ||
        tx.appAccountToken?.toLowerCase() !== token ||
        !appleProducts.includes(tx.productId || '') ||
        !tx.expiresDate ||
        !entry.status
      )
        return null;
      let end = entry.status === Status.ACTIVE ? tx.expiresDate : 0;
      if (entry.status === Status.BILLING_GRACE_PERIOD && entry.signedRenewalInfo) {
        const renewal = await store.verifier.verifyAndDecodeRenewalInfo(entry.signedRenewalInfo);
        if (renewal.originalTransactionId === original) end = renewal.gracePeriodExpiresDate || 0;
      }
      if (tx.revocationDate || tx.isUpgraded) end = 0;
      const active = end > Date.now();
      const changed = await prisma.user.updateMany({
        where: {
          id: user.id,
          appleAccountToken: token,
          AND: [
            { OR: [{ appleCheckedAt: null }, { appleCheckedAt: { lt: checked } }] },
            {
              OR: [
                { appleOriginalId: original },
                { appleOriginalId: null },
                ...(active ? [{ appleExpiresAt: null }, { appleExpiresAt: { lte: checked } }] : []),
              ],
            },
          ],
        },
        data: {
          appleOriginalId: original,
          appleFreeTrial: active && tx.offerDiscountType === 'FREE_TRIAL',
          appleExpiresAt: active ? new Date(end) : null,
          appleCheckedAt: checked,
        },
      });
      if (!changed.count) {
        const latest = await prisma.user.findUnique({
          where: { id: user.id },
          select: { appleExpiresAt: true, appleOriginalId: true },
        });
        return latest?.appleOriginalId === original
          ? !!latest.appleExpiresAt && latest.appleExpiresAt > new Date()
          : null;
      }
      return active;
    }
  }
  throw Error('No current subscription status');
}
