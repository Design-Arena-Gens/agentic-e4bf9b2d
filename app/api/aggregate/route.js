import Parser from 'rss-parser';
import { NextResponse } from 'next/server';
import { cleanText, summarizeText, buildNarrationScript } from '../../../lib/summarize.js';

export const runtime = 'nodejs';

const parser = new Parser({
  timeout: 15000,
  headers: { 'user-agent': 'AgenticDaily/1.0 (+https://agentic-e4bf9b2d.vercel.app)' }
});

async function fetchFeed(url) {
  try {
    const feed = await parser.parseURL(url);
    const items = (feed.items || []).map((it) => {
      const description = it.contentSnippet || it.summary || it.content || it.description || '';
      return {
        id: it.id || it.guid || it.link || `${url}-${it.isoDate || it.pubDate || Math.random()}`,
        title: cleanText(it.title || ''),
        url: it.link || '',
        description: cleanText(description),
        publishedAt: it.isoDate || it.pubDate || null,
        sourceTitle: cleanText(feed.title || new URL(url).hostname)
      };
    });
    return items;
  } catch (e) {
    return [];
  }
}

function dedupeByUrl(items) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const key = it.url || it.title;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(it);
  }
  return out;
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const sources = Array.isArray(body.sources) ? body.sources : [];
  const limitPerFeed = Math.min(Number(body.limitPerFeed) || 5, 20);

  if (sources.length === 0) {
    return NextResponse.json({ segments: [] });
  }

  const all = (await Promise.all(sources.map((u) => fetchFeed(u)))).flat();
  const deduped = dedupeByUrl(all);
  deduped.sort((a, b) => {
    const ad = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const bd = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return bd - ad;
  });

  const limitedByFeed = [];
  const feedCount = new Map();
  for (const it of deduped) {
    const key = it.sourceTitle || 'feed';
    const c = feedCount.get(key) || 0;
    if (c >= limitPerFeed) continue;
    feedCount.set(key, c + 1);
    limitedByFeed.push(it);
  }

  const segments = limitedByFeed.map((it, idx) => {
    const summary = summarizeText(it.description || it.title || '', 3);
    const scriptText = buildNarrationScript({ ...it, summary });
    return {
      id: it.id || String(idx),
      title: it.title,
      url: it.url,
      summary,
      sourceTitle: it.sourceTitle,
      publishedAt: it.publishedAt,
      scriptText
    };
  });

  return NextResponse.json({ segments });
}

