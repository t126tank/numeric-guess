import assert from 'node:assert/strict';
import * as auth from '../api/auth.ts';
import * as insight from '../api/insight.ts';

const post = (fn: any, body: unknown, cookie = '') =>
  fn(new Request('https://x/api', { method: 'POST', body: JSON.stringify(body), headers: cookie ? { cookie } : {} }));

// Not configured: fail closed.
delete process.env.ACCESS_ANSWERS;
assert.equal((await post(auth.POST, { answer: 'apple' })).status, 401);

process.env.ACCESS_ANSWERS = 'apple,苹果';
for (const ok of ['apple', 'apple', ' apple ', '苹果']) assert.equal((await post(auth.POST, { answer: ok })).status, 200, ok);
for (const bad of ['beijing', '', 'dalia', 123, null]) assert.equal((await post(auth.POST, { answer: bad })).status, 401, String(bad));

const res = await post(auth.POST, { answer: '苹果' });
const setCookie = res.headers.get('set-cookie')!;
assert.match(setCookie, /HttpOnly/); assert.match(setCookie, /Secure/);
assert.ok(!setCookie.includes('apple') && !setCookie.includes('苹果'), 'cookie must not leak the answer');
const cookie = setCookie.split(';')[0];

assert.deepEqual(await (await auth.GET(new Request('https://x', { headers: { cookie } }))).json(), { authorized: true });
assert.deepEqual(await (await auth.GET(new Request('https://x'))).json(), { authorized: false });
assert.deepEqual(await (await auth.GET(new Request('https://x', { headers: { cookie: 'access=forged' } }))).json(), { authorized: false });

// insight requires the cookie; with it, the request reaches validation (400 for bad body).
assert.equal((await post(insight.POST, { target: 1, min: 0, max: 2 })).status, 401);
process.env.GEMINI_API_KEY = 'dummy';
assert.equal((await post(insight.POST, { target: 'x' }, cookie)).status, 400);

// Changing the answers invalidates old cookies.
process.env.ACCESS_ANSWERS = 'sushi';
assert.deepEqual(await (await auth.GET(new Request('https://x', { headers: { cookie } }))).json(), { authorized: false });
console.log('ALL AUTH TESTS PASSED');
