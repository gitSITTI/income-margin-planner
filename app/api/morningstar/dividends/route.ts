import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest){
  const symbols = req.nextUrl.searchParams.get('symbols')?.split(',') || [];
  // TODO: Call Morningstar with process.env.MORNINGSTAR_KEY and map to:
  // { rows: [{ symbol, indicatedYield, ttmDividend, nextExDate }] }
  return NextResponse.json({ rows: symbols.map(s => ({ symbol: s })) });
}
