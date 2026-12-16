import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { dbRecordTransaction, dbUpgradeUserPlan } from '@/lib/db';
import { checkRateLimit, getSessionFromRequest } from '@/lib/security';

const PRICING = {
  monthly: {
    USD: 999, // $9.99
    NGN: 1490000, // ₦14,900
  },
  annual: {
    USD: 8900, // $89.00/yr
    NGN: 13500000, // ₦135,000/yr
  },
} as const;

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    if (!checkRateLimit(`checkout:${ip}`, 15, 60_000)) {
      return NextResponse.json({ ok: false, error: 'Rate limit exceeded.' }, { status: 429 });
    }

    const session = getSessionFromRequest(req);
    const body = await req.json();
    const provider = body?.provider === 'stripe' ? 'stripe' : 'paystack';
    const interval = body?.interval === 'annual' ? 'annual' : 'monthly';
    const currency = body?.currency === 'NGN' ? 'NGN' : 'USD';
    const email = String(body?.email || session?.email || 'member@recall.app').trim();
    const userId = session?.uid || `guest_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 10)}`;

    const amountMinor = PRICING[interval][currency];
    const reference = `rcl_${provider}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const origin = req.nextUrl.origin;

    // 1. Live Paystack Checkout when PAYSTACK_SECRET_KEY is configured
    if (provider === 'paystack' && process.env.PAYSTACK_SECRET_KEY) {
      const res = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: amountMinor,
          currency,
          reference,
          callback_url: `${origin}/?billing=success&ref=${reference}`,
          metadata: { userId, plan: 'pro', interval },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.status) {
        return NextResponse.json(
          { ok: false, error: data?.message || 'Paystack initialization failed.' },
          { status: 502 }
        );
      }

      await dbRecordTransaction({
        id: `tx_${crypto.randomBytes(6).toString('hex')}`,
        userId,
        provider: 'paystack',
        reference,
        amountMinor,
        currency,
        plan: `pro_${interval}`,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        mode: 'live',
        provider: 'paystack',
        checkoutUrl: data.data.authorization_url,
        reference,
      });
    }

    // 2. Live Stripe Checkout when STRIPE_SECRET_KEY is configured
    if (provider === 'stripe' && process.env.STRIPE_SECRET_KEY) {
      const params = new URLSearchParams({
        mode: 'subscription',
        customer_email: email,
        success_url: `${origin}/?billing=success&ref=${reference}`,
        cancel_url: `${origin}/?billing=canceled`,
        'line_items[0][price_data][currency]': currency.toLowerCase(),
        'line_items[0][price_data][unit_amount]': String(amountMinor),
        'line_items[0][price_data][recurring][interval]': interval === 'annual' ? 'year' : 'month',
        'line_items[0][price_data][product_data][name]': `Recall Pro (${interval})`,
        'line_items[0][quantity]': '1',
        'metadata[userId]': userId,
        'metadata[reference]': reference,
      });

      const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        return NextResponse.json(
          { ok: false, error: data?.error?.message || 'Stripe checkout initialization failed.' },
          { status: 502 }
        );
      }

      await dbRecordTransaction({
        id: `tx_${crypto.randomBytes(6).toString('hex')}`,
        userId,
        provider: 'stripe',
        reference,
        amountMinor,
        currency,
        plan: `pro_${interval}`,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        mode: 'live',
        provider: 'stripe',
        checkoutUrl: data.url,
        reference,
      });
    }

    // 3. Instant Sandbox Checkout (lets users test full Pro activation before live merchant keys are added)
    await dbRecordTransaction({
      id: `tx_${crypto.randomBytes(6).toString('hex')}`,
      userId,
      provider: 'sandbox',
      reference,
      amountMinor,
      currency,
      plan: `pro_${interval}`,
      status: 'succeeded',
      createdAt: new Date().toISOString(),
    });
    if (session?.uid) {
      await dbUpgradeUserPlan(session.uid, 'pro', `${provider}-sandbox`);
    }

    return NextResponse.json({
      ok: true,
      mode: 'sandbox',
      provider,
      reference,
      plan: 'pro',
      message: `Pro (${interval}) activated in sandbox mode. Add ${
        provider === 'paystack' ? 'PAYSTACK_SECRET_KEY' : 'STRIPE_SECRET_KEY'
      } in Vercel env vars to accept live payments.`,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Checkout failed.' },
      { status: 500 }
    );
  }
}
