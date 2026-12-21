import { requireMobileUserId } from '@/lib/mobile-auth';
import { prisma } from '@/lib/db';
import { appleStore, reconcile } from '@/lib/apple-store';
import { hasPremiumAccess } from '@/lib/entitlement';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  let id: string;
  try {
    id = requireMobileUserId(request);
  } catch {
    return new Response(null, { status: 401 });
  }
  try {
    appleStore();
    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    return Response.json(
      {
        token: user.appleAccountToken,
        canBuy:
          !hasPremiumAccess(user) &&
          !(
            user.stripeSubscriptionId &&
            ['active', 'past_due', 'trialing'].includes(user.subscriptionStatus)
          ),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return Response.json({ error: 'Apple subscriptions are unavailable.' }, { status: 503 });
  }
}
export async function POST(request: Request) {
  let id: string;
  try {
    id = requireMobileUserId(request);
  } catch {
    return new Response(null, { status: 401 });
  }
  const { signed } = (await request.json().catch(() => ({}))) || {};
  if (typeof signed !== 'string' || signed.length > 32000) return new Response(null, { status: 400 });
  try {
    const active = await reconcile(appleStore(), signed, id);
    if (active === null)
      return Response.json(
        { error: 'Check that you are signed in to the original Recipe Reborn account.' },
        { status: 409 },
      );
    return Response.json({ active });
  } catch {
    return Response.json({ error: 'Unable to verify with Apple. Try Restore Purchases.' }, { status: 503 });
  }
}
