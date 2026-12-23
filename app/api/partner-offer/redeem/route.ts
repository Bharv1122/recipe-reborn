import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/db';
import { rateLimit, getClientIp } from '@/lib/rate-limit';
import { findPartnerOffer, isOfferLive, partnerTrialEndsAt } from '@/lib/partner-offers';
import { resolvePartnerTrial } from '@/lib/partner-offer-server';
import { GiftAccountIneligible, redeemLifetimeGift } from '@/lib/lifetime-premium-gift';
import { redeemTesterReward } from '@/lib/tester-reward-server';

export const dynamic = 'force-dynamic';

const INVALID = 'That code is not recognised. Check the spelling and try again.';

type LifetimeRedemptionResult = 'granted' | 'already-premium' | 'taken' | 'missing';

async function redeemLifetimeOffer(
  userId: string,
  offer: NonNullable<ReturnType<typeof findPartnerOffer>>,
): Promise<LifetimeRedemptionResult> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const current = await tx.user.findUnique({
            where: { id: userId },
            select: { subscriptionTier: true },
          });

          if (!current) return 'missing';
          if (current.subscriptionTier !== 'free') return 'already-premium';

          const taken = await tx.user.count({
            where: {
              partnerOfferRedeemedCode: { equals: offer.slug, mode: 'insensitive' },
              id: { not: userId },
            },
          });

          if (taken >= offer.maxRedemptions) return 'taken';

          const redeemedAt = new Date();
          await tx.user.update({
            where: { id: userId },
            data: {
              signupSource: offer.slug,
              subscriptionTier: 'premium',
              subscriptionStatus: 'active',
              currentPeriodEnd: null,
              partnerOfferRedeemedCode: offer.slug,
              partnerOfferRedeemedAt: redeemedAt,
            },
          });

          return 'granted';
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      const retryable =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (retryable && attempt < 2) continue;
      throw error;
    }
  }

  return 'taken';
}

/**
 * Redeem a community code on an existing account.
 *
 * The typed code is stored in User.signupSource. URL parameters never populate
 * a community offer. Entitlement is recomputed server-side at checkout; this
 * endpoint only records which code the account redeemed.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Please sign in first' }, { status: 401 });
    }

    // Codes are short and guessable by design, so throttle attempts.
    const ip = getClientIp(request);
    const { success } = await rateLimit(`redeem:${ip}`, 10, 300);
    if (!success) {
      return NextResponse.json(
        { error: 'Too many attempts. Please try again in a few minutes.' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const offer = findPartnerOffer((body as { code?: unknown }).code as string);

    if (!offer) {
      const gift = await redeemLifetimeGift(body?.code, { id: session.user.id });
      if (gift === 'granted') return NextResponse.json({
        message: 'Lifetime Premium unlocked. No payment or renewal is required.',
        offer: { label: 'Lifetime Premium', lifetime: true, trialDays: 0, trialRecipeLimit: 100 },
      });
      if (gift === 'used') return NextResponse.json({ error: 'That code has already been used.' }, { status: 409 });
      return NextResponse.json({ error: INVALID }, { status: 400 });
    }

    if (offer.requiresCompletion) {
      const { status, ...result } = await redeemTesterReward(session.user.id);
      return NextResponse.json(result, { status });
    }

    if (!isOfferLive(offer)) {
      return NextResponse.json(
        { error: `The ${offer.label} offer has ended.` },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        signupSource: true,
        createdAt: true,
        subscriptionTier: true,
        partnerOfferRedeemedCode: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }

    // Already on a paid plan — nothing to unlock, and we should not quietly
    // rewrite their attribution.
    if (user.subscriptionTier !== 'free') {
      return NextResponse.json(
        { error: 'Your account is already on Premium.' },
        { status: 400 }
      );
    }

    if (offer.directAccess) {
      if (user.partnerOfferRedeemedCode) {
        return NextResponse.json(
          { error: 'This account has already used a community offer.' },
          { status: 409 }
        );
      }

      const taken = await prisma.user.count({
        where: {
          signupSource: { equals: offer.slug, mode: 'insensitive' },
          id: { not: user.id },
        },
      });
      if (taken >= offer.maxRedemptions) {
        return NextResponse.json(
          { error: `The ${offer.label} offer has reached its limit.` },
          { status: 409 }
        );
      }

      const redeemedAt = new Date();
      await prisma.user.update({
        where: { id: user.id },
        data: {
          signupSource: offer.slug,
          subscriptionTier: 'premium',
          subscriptionStatus: 'trialing',
          currentPeriodEnd: partnerTrialEndsAt(offer, redeemedAt),
          partnerOfferRedeemedCode: offer.slug,
          partnerOfferRedeemedAt: redeemedAt,
        },
      });

      return NextResponse.json({
        message: `${offer.label} unlocked — full Premium for ${offer.trialDays} days. No card required.`,
        offer: {
          slug: offer.slug,
          label: offer.label,
          trialDays: offer.trialDays,
          trialRecipeLimit: offer.trialRecipeLimit,
          fullPremium: offer.fullPremium,
        },
      });
    }

    if (offer.slug === 'steph') {
      const result = await redeemLifetimeOffer(user.id, offer);

      if (result === 'missing') {
        return NextResponse.json({ error: 'Account not found' }, { status: 404 });
      }
      if (result === 'already-premium') {
        return NextResponse.json(
          { error: 'Your account is already on Premium.' },
          { status: 400 }
        );
      }
      if (result === 'taken') {
        return NextResponse.json(
          { error: 'That code has already been used.' },
          { status: 409 }
        );
      }

      return NextResponse.json({
        message: `${offer.label} — Premium unlocked for good. No trial, no card, nothing to renew.`,
        offer: {
          slug: offer.slug,
          label: offer.label,
          lifetime: true,
          trialDays: 0,
          trialRecipeLimit: offer.trialRecipeLimit,
        },
      });
    }

    if (user.signupSource !== offer.slug) {
      await prisma.user.update({
        where: { id: user.id },
        data: { signupSource: offer.slug },
      });
    }

    // A lifetime comp is granted here and then simply exists. No Stripe
    // subscription, so there is no renewal to fail and no webhook that can
    // later revoke it — currentPeriodEnd stays null, which every entitlement
    // check already treats as "not time-limited".
    if (offer.lifetime) {
      const taken = await prisma.user.count({
        where: {
          signupSource: { equals: offer.slug, mode: 'insensitive' },
          subscriptionTier: 'premium',
          stripeSubscriptionId: null,
          id: { not: user.id },
        },
      });

      if (taken >= offer.maxRedemptions) {
        return NextResponse.json(
          { error: 'That code has already been used.' },
          { status: 409 }
        );
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { subscriptionTier: 'premium', subscriptionStatus: 'active' },
      });

      return NextResponse.json({
        message: `${offer.label} — Premium unlocked for good. No trial, no card, nothing to renew.`,
        offer: {
          slug: offer.slug,
          label: offer.label,
          lifetime: true,
          trialDays: 0,
          trialRecipeLimit: offer.trialRecipeLimit,
        },
      });
    }

    // Re-resolve after writing so the response reflects reality — including
    // the case where the offer is full and they get the standard trial.
    const resolved = await resolvePartnerTrial({
      signupSource: offer.slug,
      createdAt: user.createdAt,
    });

    if (!resolved.offer) {
      return NextResponse.json(
        {
          error: `The ${offer.label} offer has reached its limit, so the standard ${resolved.trialDays}-day trial applies.`,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      message: `${offer.label} unlocked — ${resolved.trialDays} days free.`,
      offer: {
        slug: offer.slug,
        label: offer.label,
        trialDays: resolved.trialDays,
        trialRecipeLimit: resolved.trialRecipeLimit,
      },
    });
  } catch (error) {
    if (error instanceof GiftAccountIneligible) return NextResponse.json({ error: 'This gift requires a free account without a linked subscription.' }, { status: 409 });
    console.error('Partner offer redeem error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
