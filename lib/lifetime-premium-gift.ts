import { createHash } from 'node:crypto';
import { prisma } from '@/lib/db';

type Recipient = { id: string } | { email: string; password: string };

export async function redeemLifetimeGift(code: unknown, recipient: Recipient) {
  if (typeof code !== 'string' || !code.trim() || code.length > 100) return 'unknown';
  const codeHash = createHash('sha256').update(code.trim().toLowerCase()).digest('hex');

  return prisma.$transaction(async (tx) => {
    const gift = await tx.lifetimePremiumGift.findUnique({ where: { codeHash } });
    if (!gift) return 'unknown';
    if (gift.redeemedAt) return 'used';

    const redeemedAt = new Date();
    const grant = {
      subscriptionTier: 'premium',
      subscriptionStatus: 'active',
      currentPeriodEnd: null,
      partnerOfferRedeemedCode: 'lifetime-gift',
      partnerOfferRedeemedAt: redeemedAt,
    };
    const claimed = await tx.lifetimePremiumGift.updateMany({
      where: { codeHash, redeemedAt: null }, data: { redeemedAt },
    });
    if (!claimed.count) return 'used';
    if ('id' in recipient) {
      const updated = await tx.user.updateMany({
        where: { id: recipient.id, subscriptionTier: 'free', stripeSubscriptionId: null },
        data: grant,
      });
      if (!updated.count) throw new GiftAccountIneligible();
    } else {
      const user = await tx.user.create({ data: { ...recipient, ...grant }, select: { id: true, email: true } });
      return { user };
    }
    return 'granted';
  });
}

export class GiftAccountIneligible extends Error {}
