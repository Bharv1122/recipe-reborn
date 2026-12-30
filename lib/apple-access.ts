export const appleProducts = [
  'com.recipereborn.app.premium.monthly',
  'com.recipereborn.app.premium.yearly',
];

export function appleActive(user?: { appleExpiresAt?: Date | null } | null, now = new Date()) {
  return !!user?.appleExpiresAt && user.appleExpiresAt > now;
}

// Present Apple access without changing Stripe or partner billing records.
export function effectivePlan<
  T extends {
    appleExpiresAt?: Date | null;
    appleFreeTrial?: boolean;
    subscriptionTier: string;
    subscriptionStatus: string;
    currentPeriodEnd?: Date | null;
  },
>(user: T): T {
  if (!appleActive(user) || (user.subscriptionTier === 'pro' && user.subscriptionStatus === 'active')) return user;
  return {
    ...user,
    subscriptionTier: 'premium',
    subscriptionStatus: user.appleFreeTrial ? 'trialing' : 'active',
    currentPeriodEnd: user.appleExpiresAt,
  };
}
