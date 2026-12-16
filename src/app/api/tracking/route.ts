import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { dbGetTrackingSummary, dbRecordTrackingEvent, isPostgresConfigured } from '@/lib/db';
import { getSessionFromRequest, signWebhookPayload } from '@/lib/security';

export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  const summary = await dbGetTrackingSummary(session?.uid);
  return NextResponse.json({
    ok: true,
    databaseConnected: isPostgresConfigured(),
    ...summary,
  });
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    const body = await req.json();
    const eventType = String(body?.eventType || 'memory.captured');
    const sourceApp = String(body?.sourceApp || 'recall');
    const durationSec = Number(body?.durationSec || 0);
    const payload = (body?.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<
      string,
      unknown
    >;

    const record = {
      id: `trk_${crypto.randomBytes(6).toString('hex')}`,
      userId: session?.uid || 'local-device',
      eventType,
      sourceApp,
      durationSec,
      payload,
      createdAt: new Date().toISOString(),
    };

    await dbRecordTrackingEvent(record);

    // Optional signed webhook dispatch so external services (Zapier, Make, n8n, custom AI) process user data
    let dispatched = false;
    const webhookUrl = typeof body?.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
    if (webhookUrl && /^https?:\/\//i.test(webhookUrl)) {
      const serialized = JSON.stringify(record);
      const signature = signWebhookPayload(
        serialized,
        process.env.WEBHOOK_SIGNING_SECRET || 'recall-webhook-secret'
      );
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Recall-Event': eventType,
            'X-Recall-Signature': signature,
          },
          body: serialized,
        });
        dispatched = true;
      } catch {
        dispatched = false;
      }
    }

    return NextResponse.json({ ok: true, id: record.id, dispatched });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Tracking failed.' },
      { status: 400 }
    );
  }
}
