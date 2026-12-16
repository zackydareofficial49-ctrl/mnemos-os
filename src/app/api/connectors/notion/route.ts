import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { apiToken, databaseId, title, summaryBlocks } = body as {
      apiToken?: string;
      databaseId?: string;
      title?: string;
      summaryBlocks?: string[];
    };

    if (!apiToken || !databaseId || !title) {
      return NextResponse.json(
        { ok: false, error: 'Notion Integration Token, Database ID, and Title are required.' },
        { status: 400 }
      );
    }

    const response = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        parent: { database_id: databaseId.trim() },
        properties: {
          Name: {
            title: [{ text: { content: title } }],
          },
        },
        children: (summaryBlocks ?? []).slice(0, 20).map((line) => ({
          object: 'block',
          type: 'paragraph',
          paragraph: {
            rich_text: [{ type: 'text', text: { content: line.slice(0, 1900) } }],
          },
        })),
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return NextResponse.json(
        { ok: false, error: `Notion API error (${response.status}): ${err.slice(0, 220)}` },
        { status: 502 }
      );
    }

    const page = await response.json();
    return NextResponse.json({ ok: true, id: page.id, url: page.url });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Notion sync failed.' },
      { status: 500 }
    );
  }
}
