import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import type { PartnerOffer } from '@/lib/partner-offers';
import { redeemLifetimeGift } from '@/lib/lifetime-premium-gift';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { rateLimit, getClientIp } from '@/lib/rate-limit';
import { isOfferLive, partnerTrialEndsAt, resolveSignupAttribution } from '@/lib/partner-offers';

async function createLifetimeSignup(email: string, password: string, offer: PartnerOffer) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const taken = await tx.user.count({
            where: {
              partnerOfferRedeemedCode: { equals: offer.slug, mode: 'insensitive' },
            },
          });
          const offerGranted = taken < offer.maxRedemptions;
          if (!offerGranted) return { user: null, offerGranted };

          const grantedAt = new Date();

          const user = await tx.user.create({
            data: {
              email,
              password,
              signupSource: offer.slug,
              subscriptionTier: 'premium',
              subscriptionStatus: 'active',
              currentPeriodEnd: null,
              partnerOfferRedeemedCode: offer.slug,
              partnerOfferRedeemedAt: grantedAt,
            },
          });

          return { user, offerGranted };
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

  throw new Error('Unable to safely redeem lifetime offer');
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const { success } = await rateLimit(`signup:${ip}`, 5, 60);
    if (!success) {
      return NextResponse.json(
        { error: 'Too many signup attempts. Please try again in a minute.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { email: rawEmail, password, confirmPassword, src, code, adultConfirmed } = body;
    if (adultConfirmed !== true) {
      return NextResponse.json(
        { error: 'You must confirm you are 18 or older to create an account. Update the app or sign up on recipereborn.com.' },
        { status: 400 }
      );
    }
    // Case-insensitive matching: mixed-case signups created duplicate/unfindable
    // accounts in the old app — always store lowercase
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : rawEmail;

    if (!email || !password || !confirmPassword) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: 'Passwords do not match' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters' },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: 'Email already exists' },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    // Community offers are code-only. Campaign links still provide ordinary
    // attribution, but a URL such as ?src=Finnsters cannot grant the trial.
    const { typedOffer, signupSource } = resolveSignupAttribution(
      typeof code === 'string' ? code : null,
      typeof src === 'string' ? src : null,
    );

    if (!typedOffer && code) {
      const gift = await redeemLifetimeGift(code, { email, password: hashedPassword });
      if (gift === 'used') return NextResponse.json({ error: 'That code has already been used.' }, { status: 409 });
      if (typeof gift === 'object') {
        return NextResponse.json({ message: 'User created successfully', user: gift.user }, { status: 201 });
      }
    }

    if (typedOffer?.requiresCompletion) {
      return NextResponse.json({ error: 'TESTERTHANKS is a reward for completing the 14-day test. Sign up without this code; redeem it after Beth confirms completion.' }, { status: 400 });
    }

    if (typedOffer?.slug === 'steph' && isOfferLive(typedOffer)) {
      const { user, offerGranted } = await createLifetimeSignup(email, hashedPassword, typedOffer);
      if (!offerGranted || !user) {
        return NextResponse.json(
          { error: 'That code has already been used.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { message: 'User created successfully', user: { id: user.id, email: user.email } },
        { status: 201 }
      );
    }

    // Direct-access and lifetime offers land the account on Premium at signup.
    // Capacity is checked here too, otherwise signup could bypass redemption
    // limits.
    let offerGranted = false;
    if ((typedOffer?.lifetime || typedOffer?.directAccess) && isOfferLive(typedOffer)) {
      const taken = await prisma.user.count({
        where: {
          signupSource: { equals: typedOffer.slug, mode: 'insensitive' },
          ...(typedOffer.lifetime
            ? { subscriptionTier: 'premium', stripeSubscriptionId: null }
            : {}),
        },
      });
      offerGranted = taken < typedOffer.maxRedemptions;
    }

    const grantedAt = new Date();

    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        ...(signupSource ? { signupSource } : {}),
        ...(offerGranted
          ? {
              subscriptionTier: 'premium',
              subscriptionStatus: typedOffer?.lifetime ? 'active' : 'trialing',
              currentPeriodEnd: typedOffer?.directAccess
                ? partnerTrialEndsAt(typedOffer, grantedAt)
                : null,
              partnerOfferRedeemedCode: typedOffer!.slug,
              partnerOfferRedeemedAt: grantedAt,
            }
          : {}),
      },
    });

    return NextResponse.json(
      { message: 'User created successfully', user: { id: user.id, email: user.email } },
      { status: 201 }
    );
  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    );
  }
}
