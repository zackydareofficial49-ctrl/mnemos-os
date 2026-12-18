import { Suspense } from 'react';
import Link from 'next/link';
import { CalendarPlus, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { getSharedMomentById } from '@/app/api/share/route';

async function SharedMomentContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const moment = getSharedMomentById(id) ?? getSharedMomentById('demo');

  if (!moment) {
    return (
      <div className="apple-card" style={{ maxWidth: 460, textAlign: 'center' }}>
        <h1 className="large-title" style={{ fontSize: 26 }}>
          Moment Not Found
        </h1>
        <p className="page-lead" style={{ marginBottom: 18 }}>
          This shared takeaway link may have expired.
        </p>
        <Link href="/" className="btn btn-primary">
          Open Recall
        </Link>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: 580 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 18,
        }}
      >
        <Link
          href="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
          }}
        >
          <div className="brand-squircle" style={{ width: 32, height: 32 }}>
            <div className="brand-ring">
              <div className="brand-core" />
            </div>
          </div>
          <span className="brand-name">Recall</span>
        </Link>

        <span className="encryption-badge" style={{ padding: '6px 12px', fontSize: 12 }}>
          <ShieldCheck size={13} /> Mutual Takeaway Card
        </span>
      </div>

      <article className="hero-summary-card" style={{ padding: '28px 30px' }}>
        <p className="eyebrow">
          {moment.dateKey}
          {moment.timeLabel ? ` · ${moment.timeLabel}` : ''} · Shared by {moment.sharedBy}
        </p>
        <h1 className="large-title" style={{ fontSize: 30, marginBottom: 12 }}>
          {moment.title}
        </h1>
        <p style={{ fontSize: 15.5, color: 'var(--label-secondary)', lineHeight: 1.6, marginTop: 0 }}>
          {moment.summary}
        </p>

        {moment.participants.length > 0 && (
          <div className="moment-footer" style={{ marginBottom: 18 }}>
            {moment.participants.map((p) => (
              <span key={p} className="meta-chip">
                {p}
              </span>
            ))}
          </div>
        )}

        {moment.commitments.length > 0 && (
          <div style={{ paddingTop: 18, borderTop: '1px solid var(--separator)' }}>
            <h2 className="title-2" style={{ fontSize: 17, marginBottom: 10 }}>
              Agreed Next Steps
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {moment.commitments.map((c, idx) => {
                const targetDate = moment.dateKey.replace(/-/g, '');
                const calUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
                  `[Recall] ${c.text}`
                )}&dates=${targetDate}T090000Z/${targetDate}T093000Z`;
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '12px 14px',
                      borderRadius: 14,
                      background: 'var(--bg-fill-tertiary)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <CheckCircle2 size={17} style={{ color: 'var(--sys-blue)', flexShrink: 0 }} />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14.2 }}>{c.text}</div>
                        {c.dueLabel && (
                          <div style={{ fontSize: 12, color: 'var(--label-tertiary)' }}>
                            {c.dueLabel}
                            {c.person ? ` · ${c.person}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                    <a
                      href={calUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-tinted"
                    >
                      <CalendarPlus size={13} /> Calendar
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div
          style={{
            marginTop: 22,
            paddingTop: 18,
            borderTop: '1px solid var(--separator)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: 12.5, color: 'var(--label-tertiary)' }}>
            Only this takeaway was shared — private transcripts never leave the sender’s vault.
          </div>
          <Link href="/" className="btn btn-primary btn-sm">
            <Sparkles size={14} /> Try Recall Free
          </Link>
        </div>
      </article>
    </div>
  );
}

export default function SharedMomentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '32px 18px',
        position: 'relative',
        zIndex: 1,
      }}
    >
      <Suspense fallback={<div style={{ color: 'var(--label-secondary)' }}>Loading takeaway…</div>}>
        <SharedMomentContent params={params} />
      </Suspense>
    </main>
  );
}
