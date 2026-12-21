import { appleStore, reconcile } from '@/lib/apple-store';
export async function POST(request: Request) {
  const { signedPayload } = (await request.json().catch(() => ({}))) || {};
  if (typeof signedPayload !== 'string' || signedPayload.length > 100000)
    return new Response(null, { status: 400 });
  try {
    const store = appleStore();
    const event = await store.verifier.verifyAndDecodeNotification(signedPayload);
    if (event.data?.signedTransactionInfo) await reconcile(store, event.data.signedTransactionInfo);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
