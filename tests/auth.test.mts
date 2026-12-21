import assert from 'node:assert/strict';
import * as auth from '../api/auth.ts';
import * as insight from '../api/insight.ts';

const post = (fn: any, body: unknown, cookie = '') =>
  fn(new Request('https://x/api', { method: 'POST', body: JSON.stringify(body), headers: cookie ? { cookie } : {} }));

// 未配置时一律拒绝。
delete process.env.ACCESS_ANSWERS;
assert.equal((await post(auth.POST, { answer: 'apple' })).status, 401);

process.env.ACCESS_ANSWERS = 'apple,苹果';
for (const ok of ['apple', 'ApPle', ' APPLE ', '苹果']) assert.equal((await post(auth.POST, { answer: ok })).status, 200, ok);
for (const bad of ['beijing', '', 'dalia', 123, null]) assert.equal((await post(auth.POST, { answer: bad })).status, 401, String(bad));

const res = await post(auth.POST, { answer: '苹果' });
const setCookie = res.headers.get('set-cookie')!;
assert.match(setCookie, /HttpOnly/); assert.match(setCookie, /Secure/);
assert.ok(!setCookie.includes('apple') && !setCookie.includes('苹果'), 'Cookie 中不得包含答案');
const cookie = setCookie.split(';')[0];

assert.deepEqual(await (await auth.GET(new Request('https://x', { headers: { cookie } }))).json(), { authorized: true, paid: false });
assert.deepEqual(await (await auth.GET(new Request('https://x'))).json(), { authorized: false, paid: false });
assert.deepEqual(await (await auth.GET(new Request('https://x', { headers: { cookie: 'access=forged' } }))).json(), { authorized: false, paid: false });

// 洞察接口需要访问 Cookie；只有访问 Cookie、未付款时返回 402。
assert.equal((await post(insight.POST, { target: 1, min: 0, max: 2 })).status, 401);
process.env.GEMINI_API_KEY = 'dummy';
assert.equal((await post(insight.POST, { target: 'x' }, cookie)).status, 402);

// 更改答案后旧 Cookie 失效。
process.env.ACCESS_ANSWERS = 'sushi';
assert.deepEqual(await (await auth.GET(new Request('https://x', { headers: { cookie } }))).json(), { authorized: false, paid: false });
console.log('访问验证测试全部通过');
