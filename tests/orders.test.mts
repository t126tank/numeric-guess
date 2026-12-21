import assert from 'node:assert/strict';
import { mock } from 'node:test';

// 用内存假存储替代 Vercel Blob，只模拟本项目用到的 get / put / list。
const store = new Map<string, { body: string; uploadedAt: Date }>();
mock.module('@vercel/blob', {
  namedExports: {
    put: async (p: string, body: string) => { store.set(p, { body, uploadedAt: new Date() }); return {}; },
    get: async (p: string) => {
      const b = store.get(p);
      return b ? { statusCode: 200, stream: new Response(b.body).body, blob: { contentType: 'image/png' } } : null;
    },
    list: async ({ prefix }: { prefix: string }) => ({
      blobs: [...store].filter(([p]) => p.startsWith(prefix)).map(([pathname, b]) => ({ pathname, uploadedAt: b.uploadedAt })),
    }),
  },
});

const auth = await import('../api/auth.ts');
const orders = await import('../api/orders.ts');
const admin = await import('../api/admin.ts');
const insight = await import('../api/insight.ts');

process.env.ACCESS_ANSWERS = 'apple';
process.env.ADMIN_TOKEN = 'admin-secret';
process.env.PRICE_CENTS = '900';
process.env.GEMINI_API_KEY = 'dummy';

const access = (await auth.POST(new Request('https://x', { method: 'POST', body: JSON.stringify({ answer: 'apple' }) })))
  .headers.get('set-cookie')!.split(';')[0];
const req = (url: string, method = 'GET', headers: Record<string, string> = {}) => new Request(`https://x${url}`, { method, headers });
const asUser = (url: string, method = 'GET', extra = '') => req(url, method, { cookie: [access, extra].filter(Boolean).join('; ') });
const asAdmin = (url: string, method = 'GET', token = 'admin-secret') => req(url, method, { 'x-admin-token': token });

// 未通过访问验证不能下单。
assert.equal((await orders.POST(req('/api/orders', 'POST'))).status, 401);

// 下单：金额为原价加 1–99 分，未付款不下发 Cookie。
const created = await orders.POST(asUser('/api/orders', 'POST'));
assert.equal(created.status, 201);
const o = await created.json();
assert.match(o.id, /^[a-f0-9]{32}$/);
assert.ok(+o.amount >= 9.01 && +o.amount <= 9.99, o.amount);
const pending = await orders.GET(asUser(`/api/orders?id=${o.id}`));
assert.equal((await pending.json()).status, 'new');
assert.equal(pending.headers.get('set-cookie'), null);

// 未付款时 AI 洞察返回 402。
const body = JSON.stringify({ target: 1, min: 0, max: 2 });
const ask = (cookie: string) => insight.POST(new Request('https://x', { method: 'POST', body, headers: { cookie } }));
assert.equal((await ask(access)).status, 402);

// 客户声明已付款。
assert.equal((await (await orders.POST(asUser(`/api/orders?id=${o.id}`, 'POST'))).json()).status, 'claimed');

// 后台：口令错误或未配置时拒绝；正确时能看到订单并确认。
assert.equal((await admin.GET(asAdmin('/api/admin', 'GET', 'wrong'))).status, 401);
assert.equal((await admin.GET(req('/api/admin'))).status, 401);
const listed = await (await admin.GET(asAdmin('/api/admin'))).json();
assert.equal(listed[0].id, o.id); assert.equal(listed[0].status, 'claimed');
assert.equal((await admin.POST(asAdmin(`/api/admin?id=${o.id}`, 'POST'))).status, 200);

// 确认后查询订单下发已付款 Cookie，凭它可以调用 AI 洞察（到参数校验这一步）。
const paidRes = await orders.GET(asUser(`/api/orders?id=${o.id}`));
assert.equal((await paidRes.json()).status, 'paid');
const paid = paidRes.headers.get('set-cookie')!;
assert.match(paid, /HttpOnly/); assert.match(paid, /Secure/);
const paidCookie = paid.split(';')[0];
assert.deepEqual(await (await auth.GET(req('/api', 'GET', { cookie: `${access}; ${paidCookie}` }))).json(), { authorized: true, paid: true });
const badBody = new Request('https://x', { method: 'POST', body: '{}', headers: { cookie: `${access}; ${paidCookie}` } });
assert.equal((await insight.POST(badBody)).status, 400);

// 伪造或篡改的已付款 Cookie 无效；更换 ADMIN_TOKEN 后旧 Cookie 失效。
assert.equal((await ask(`${access}; paid=${o.id}.${'0'.repeat(64)}`)).status, 402);
assert.equal((await ask(`${access}; paid=${'a'.repeat(32)}.${paidCookie.split('.')[1]}`)).status, 402);
process.env.ADMIN_TOKEN = 'rotated';
assert.equal((await ask(`${access}; ${paidCookie}`)).status, 402);
process.env.ADMIN_TOKEN = 'admin-secret';

// 不存在的订单返回 404；非法订单号同样 404。
assert.equal((await orders.GET(asUser(`/api/orders?id=${'b'.repeat(32)}`))).status, 404);
assert.equal((await orders.GET(asUser('/api/orders?id=../x'))).status, 404);

// 同一时间未付款订单金额互不重复；99 个零头用完后返回 503。
const amounts = new Set<string>();
for (let i = 0; i < 99; i++) {
  const r = await orders.POST(asUser('/api/orders', 'POST'));
  assert.equal(r.status, 201);
  amounts.add((await r.json()).amount);
}
assert.equal(amounts.size, 99);
assert.equal((await orders.POST(asUser('/api/orders', 'POST'))).status, 503);
// 收款码：需访问验证；未上传时 404，上传后返回图片。
const qr = await import('../api/qr.ts');
assert.equal((await qr.GET(req('/api/qr'))).status, 401);
assert.equal((await qr.GET(asUser('/api/qr'))).status, 404);
store.set('qr.png', { body: 'PNG', uploadedAt: new Date() });
const img = await qr.GET(asUser('/api/qr'));
assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png');
console.log('付款流程测试全部通过');
