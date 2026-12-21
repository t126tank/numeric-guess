import { isAuthorized } from './_auth.js';
import { createOrder, isOrderId, paidCookie, publicView, readOrder, saveOrder } from './_orders.js';

// 客户侧订单接口，必须先通过访问验证。
// POST            下单
// GET  ?id=…      查询订单；已确认收款时下发已付款 Cookie
// POST ?id=…      客户声明“我已付款”
// shortcut: 下单没有限流，恶意刷单可占满 99 个零头；上线规模变大后加 Vercel Firewall 限流规则。

export async function GET(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: '未通过访问验证' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('id');
  const o = isOrderId(id) ? await readOrder(id) : null;
  if (!o) return Response.json({ error: '订单不存在' }, { status: 404 });
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
  if (o.status === 'paid') headers['Set-Cookie'] = paidCookie(o.id);
  return Response.json(publicView(o), { headers });
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: '未通过访问验证' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('id');
  if (id === null) {
    const o = await createOrder();
    if (!o) return Response.json({ error: '下单的人太多，请稍后再试' }, { status: 503 });
    return Response.json(publicView(o), { status: 201 });
  }
  const o = isOrderId(id) ? await readOrder(id) : null;
  if (!o) return Response.json({ error: '订单不存在' }, { status: 404 });
  if (o.status === 'new') {
    o.status = 'claimed';
    o.claimedAt = Date.now();
    await saveOrder(o);
  }
  return Response.json(publicView(o));
}
