import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

async function fetchWikipediaSummary(query) {
  const endpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;
  const res = await fetch(endpoint, {
    headers: { 'user-agent': 'AgenticDaily/1.0 (+https://agentic-e4bf9b2d.vercel.app)' },
    cache: 'no-store'
  });
  if (!res.ok) {
    return null;
  }
  const data = await res.json();
  return {
    title: data.title,
    extract: data.extract,
    url: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(query)}`,
    description: data.description || null
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query') || '';
  if (!query) return NextResponse.json({ result: null });
  const result = await fetchWikipediaSummary(query);
  return NextResponse.json({ result });
}

