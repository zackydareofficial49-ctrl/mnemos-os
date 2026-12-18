import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export interface SharedMomentRecord {
  id: string;
  title: string;
  dateKey: string;
  timeLabel: string;
  summary: string;
  participants: string[];
  commitments: Array<{ text: string; dueLabel?: string; person?: string }>;
  sharedBy: string;
  createdAt: string;
}

const globalShares = globalThis as unknown as {
  __recallSharedMoments?: Map<string, SharedMomentRecord>;
};

function getShareStore(): Map<string, SharedMomentRecord> {
  if (!globalShares.__recallSharedMoments) {
    const map = new Map<string, SharedMomentRecord>();
    // Pre-seed one clean sample shared moment so /share/demo always works
    map.set('demo', {
      id: 'demo',
      title: 'Warm minimalist studio concept',
      dateKey: new Date().toISOString().slice(0, 10),
      timeLabel: '09:15',
      summary:
        'Agreed to move toward warm minimalist interiors — natural travertine limestone, matte white oak, brushed bronze, and soft indirect lighting.',
      participants: ['You', 'Amara'],
      commitments: [
        {
          text: 'Send revised warm-minimalist design proposal and budget breakdown',
          dueLabel: 'Friday',
          person: 'You',
        },
      ],
      sharedBy: 'Recall Member',
      createdAt: new Date().toISOString(),
    });
    globalShares.__recallSharedMoments = map;
  }
  return globalShares.__recallSharedMoments;
}

export function getSharedMomentById(id: string): SharedMomentRecord | null {
  return getShareStore().get(id) ?? null;
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Missing id' }, { status: 400 });
  }
  const item = getSharedMomentById(id);
  if (!item) {
    return NextResponse.json({ ok: false, error: 'Shared moment not found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, moment: item });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const title = String(body?.title || '').trim();
    const summary = String(body?.summary || '').trim();
    if (!title || !summary) {
      return NextResponse.json({ ok: false, error: 'Title and summary are required.' }, { status: 400 });
    }

    const id = crypto.randomBytes(5).toString('hex');
    const record: SharedMomentRecord = {
      id,
      title,
      dateKey: String(body?.dateKey || new Date().toISOString().slice(0, 10)),
      timeLabel: String(body?.timeLabel || ''),
      summary,
      participants: Array.isArray(body?.participants) ? body.participants.slice(0, 8) : [],
      commitments: Array.isArray(body?.commitments) ? body.commitments.slice(0, 10) : [],
      sharedBy: String(body?.sharedBy || 'Recall Member'),
      createdAt: new Date().toISOString(),
    };

    getShareStore().set(id, record);
    return NextResponse.json({
      ok: true,
      id,
      shareUrl: `${req.nextUrl.origin}/share/${id}`,
      moment: record,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Could not create share card.' },
      { status: 400 }
    );
  }
}
