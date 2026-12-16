import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { dbRecordTransaction, dbUpgradeUserPlan } from '@/lib/db';

/**
 * Unified verified webhook handler for Paystack (HMAC-SHA512) and Stripe (HMAC-SHA256).
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  // Paystack webhook verification
  const paystackSig = req.headers.get('x-paystack-signature');
  if (paystackSig && process.env.PAYSTACK_SECRET_KEY) {
    const hash = crypto
      .createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
      .update(rawBody)
      .digest('hex');

    if (hash !== paystackSig) {
      return NextResponse.json({ ok: false, error: 'Invalid Paystack signature' }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    if (event?.event === 'charge.success') {
      const userId = event?.data?.metadata?.userId;
      const reference = event?.data?.reference || `ps_${Date.now()}`;
      if (userId) {
        await dbUpgradeUserPlan(String(userId), 'pro', 'paystack');
        await dbRecordTransaction({
          id: `tx_${crypto.randomBytes(6).toString('hex')}`,
          userId: String(userId),
          provider: 'paystack',
          reference: String(reference),
          amountMinor: Number(event?.data?.amount ?? 0),
          currency: String(event?.data?.currency ?? 'NGN'),
          plan: String(event?.data?.metadata?.interval || 'pro'),
          status: 'succeeded',
          createdAt: new Date().toISOString(),
        });
      }
    }
    return NextResponse.json({ ok: true, provider: 'paystack' });
  }

  // Stripe webhook verification
  const stripeSig = req.headers.get('stripe-signature');
  if (stripeSig && process.env.STRIPE_WEBHOOK_SECRET) {
    const parts = Object.fromEntries(
      stripeSig.split(',').map((kv) => kv.split('=') as [string, string])
    );
    const signedPayload = `${parts.t}.${rawBody}`;
    const expected = crypto
      .createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET)
      .update(signedPayload)
      .digest('hex');

    if (!parts.v1 || expected !== parts.v1) {
      return NextResponse.json({ ok: false, error: 'Invalid Stripe signature' }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    if (event?.type === 'checkout.session.completed') {
      const userId = event?.data?.object?.metadata?.userId;
      const reference = event?.data?.object?.metadata?.reference || event?.id;
      if (userId) {
        await dbUpgradeUserPlan(String(userId), 'pro', 'stripe');
        await dbRecordTransaction({
          id: `tx_${crypto.randomBytes(6).toString('hex')}`,
          userId: String(userId),
          provider: 'stripe',
          reference: String(reference),
          amountMinor: Number(event?.data?.object?.amount_total ?? 999),
          currency: String(event?.data?.object?.currency ?? 'USD').toUpperCase(),
          plan: 'pro',
          status: 'succeeded',
          createdAt: new Date().toISOString(),
        });
      }
    }
    return NextResponse.json({ ok: true, provider: 'stripe' });
  }

  return NextResponse.json(
    { ok: false, error: 'Missing webhook signature or server secret.' },
    { status: 400 }
  );
}
