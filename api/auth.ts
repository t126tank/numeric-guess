import { accessCookie, isAnswerCorrect, isAuthorized } from './_auth.js';
import { hasPaid } from './_orders.js';

// GET：该浏览器是否已持有有效的访问 Cookie，以及是否已付款。
export function GET(request: Request) {
  return Response.json({ authorized: isAuthorized(request), paid: hasPaid(request) });
}

// POST { answer }：回答与 ACCESS_ANSWERS 匹配时下发访问 Cookie。
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isAnswerCorrect(body?.answer)) return Response.json({ authorized: false }, { status: 401 });
  return Response.json({ authorized: true }, { headers: { 'Set-Cookie': accessCookie() } });
}
