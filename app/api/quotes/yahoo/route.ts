import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest){
  const symbols = req.nextUrl.searchParams.get('symbols') || '';
  const url = 'https://query1.finance.yahoo.com/v7/finance/quote?symbols=' + symbols;
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }});
  const j = await r.json();
  return NextResponse.json({ quotes: j.quoteResponse?.result || [] });
}
