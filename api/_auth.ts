import { createHash } from 'node:crypto';

// Files starting with "_" are not exposed as routes by Vercel.
const COOKIE = 'access';

// ACCESS_ANSWERS: comma-separated accepted answers, e.g. "dalian,大连". Compared case-insensitively.
function answers(): string[] {
  return (process.env.ACCESS_ANSWERS ?? '').split(',').map((a) => a.trim().toLowerCase()).filter(Boolean);
}

// Token derives from the configured answers, so it is unforgeable without them and rotates when they change.
function token(): string | null {
  const list = answers();
  return list.length ? createHash('sha256').update(`numeric-guess:${list.join(',')}`).digest('hex') : null;
}

export function isAnswerCorrect(answer: unknown): boolean {
  return typeof answer === 'string' && answers().includes(answer.trim().toLowerCase());
}

export function isAuthorized(request: Request): boolean {
  const t = token();
  if (!t) return false; // fail closed when ACCESS_ANSWERS is not configured
  const cookies = request.headers.get('cookie') ?? '';
  return cookies.split(';').some((c) => c.trim() === `${COOKIE}=${t}`);
}

export function accessCookie(): string {
  return `${COOKIE}=${token()}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
}
