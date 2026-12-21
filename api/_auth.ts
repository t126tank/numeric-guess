import { createHash } from 'node:crypto';

// 以 "_" 开头的文件不会被 Vercel 当作路由。
const COOKIE = 'access';

// ACCESS_ANSWERS：可接受的答案，逗号分隔，例如 "apple,苹果"。比对时不区分大小写。
function answers(): string[] {
  return (process.env.ACCESS_ANSWERS ?? '').split(',').map((a) => a.trim().toLowerCase()).filter(Boolean);
}

// 令牌由答案派生：不知道答案就无法伪造，答案一改旧令牌即失效。
function token(): string | null {
  const list = answers();
  return list.length ? createHash('sha256').update(`numeric-guess:${list.join(',')}`).digest('hex') : null;
}

export function isAnswerCorrect(answer: unknown): boolean {
  return typeof answer === 'string' && answers().includes(answer.trim().toLowerCase());
}

export function isAuthorized(request: Request): boolean {
  const t = token();
  if (!t) return false; // 未配置 ACCESS_ANSWERS 时一律拒绝
  const cookies = request.headers.get('cookie') ?? '';
  return cookies.split(';').some((c) => c.trim() === `${COOKIE}=${t}`);
}

export function accessCookie(): string {
  return `${COOKIE}=${token()}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
}
