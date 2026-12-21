import { accessCookie, isAnswerCorrect, isAuthorized } from './_auth.js';

// GET: does this browser already hold a valid access cookie?
export function GET(request: Request) {
  return Response.json({ authorized: isAuthorized(request) });
}

// POST { answer }: set the access cookie when the answer matches ACCESS_ANSWERS.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isAnswerCorrect(body?.answer)) return Response.json({ authorized: false }, { status: 401 });
  return Response.json({ authorized: true }, { headers: { 'Set-Cookie': accessCookie() } });
}
