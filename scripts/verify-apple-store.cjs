const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.resolve('.apple-test-'));
try {
  fs.writeFileSync(path.join(dir, 'db.js'), 'module.exports = {prisma:{user:global.mockUser}}');
  const writes = [];
  global.mockUser = {
    findUnique: async () => ({ id: 'member' }),
    updateMany: async ({ data }) => {
      writes.push(data);
      return { count: 1 };
    },
  };
  const load = (name) => {
    const outfile = path.join(dir, name + '.cjs');
    buildSync({
      entryPoints: ['lib/' + name + '.ts'],
      outfile,
      bundle: true,
      platform: 'node',
      packages: 'external',
      alias: { '@/lib/db': path.join(dir, 'db.js') },
    });
    return require(outfile);
  };
  const { appleProducts, effectivePlan } = load('apple-access');
  const { hasPremiumAccess } = load('entitlement');
  const { reconcile } = load('apple-store');
  const free = { subscriptionTier: 'free', subscriptionStatus: 'active' };
  const future = new Date(Date.now() + 60000);
  assert.equal(hasPremiumAccess({ ...free, appleExpiresAt: future }), true);
  assert.equal(hasPremiumAccess({ ...free, appleExpiresAt: new Date(0) }), false);
  assert.equal(effectivePlan({ ...free, appleExpiresAt: future }).subscriptionTier, 'premium');
  assert.equal(
    hasPremiumAccess({ ...free, subscriptionTier: 'premium', appleExpiresAt: new Date(0) }),
    true,
  );
  assert.equal(
    hasPremiumAccess({ ...free, subscriptionTier: 'premium', subscriptionStatus: 'past_due' }),
    false,
  );
  assert.equal(effectivePlan({ subscriptionTier: 'pro', subscriptionStatus: 'canceled', appleExpiresAt: future }).subscriptionTier, 'premium');
  const tx = {
    transactionId: '101',
    originalTransactionId: '100',
    appAccountToken: 'token',
    productId: appleProducts[0],
    expiresDate: +future,
  };
  const entry = { status: 1, originalTransactionId: '100', signedTransactionInfo: 'latest' };
  let latest = { ...tx };
  const store = {
    verifier: {
      verifyAndDecodeTransaction: async (str) => (str === 'latest' ? latest : tx),
      verifyAndDecodeRenewalInfo: async () => ({
        originalTransactionId: '100',
        gracePeriodExpiresDate: +future,
      }),
    },
    client: { getAllSubscriptionStatuses: async () => ({ data: [{ lastTransactions: [entry] }] }) },
  };
  async function test() {
    const sync = () => reconcile(store, 'receipt', 'member');
    assert.equal(await reconcile(store, 'receipt', 'stranger'), null);
    latest.appAccountToken = 'someone else';
    assert.equal(await sync(), null);
    latest = { ...tx, productId: 'other' };
    assert.equal(await sync(), null);
    assert.equal(writes.length, 0);
    latest = { ...tx, productId: appleProducts[1] };
    assert.equal(await sync(), true);
    assert.equal(+writes.at(-1).appleExpiresAt, +future);
    latest.offerDiscountType = 'FREE_TRIAL';
    assert.equal(await sync(), true);
    assert.equal(effectivePlan({ ...free, ...writes.at(-1) }).subscriptionStatus, 'trialing');
    delete latest.offerDiscountType;
    assert.equal(await sync(), true);
    assert.equal(writes.at(-1).appleFreeTrial, false);
    latest.isUpgraded = true;
    assert.equal(await sync(), false);
    latest.isUpgraded = false;
    latest.revocationDate = Date.now();
    assert.equal(await sync(), false);
    assert.equal(writes.at(-1).appleExpiresAt, null);
    latest = { ...tx, expiresDate: Date.now() - 1000 };
    assert.equal(await sync(), false);
    entry.status = 4;
    entry.signedRenewalInfo = 'grace';
    assert.equal(await sync(), true);
    for (const status of [2, 3, 5]) {
      entry.status = status;
      assert.equal(await sync(), false);
    }
    console.log('Apple subscription fixtures passed');
  }
  test().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
