import { isAdmin, isOrderId, readOrder, recentOrders, saveOrder, yuan } from './_orders.js';

// 收款后台接口，需请求头 x-admin-token = ADMIN_TOKEN。
// GET            最近 100 个订单（不含已过期且未声明付款的）
// POST ?id=…     确认收款

export async function GET(request: Request) {
  if (!isAdmin(request)) return Response.json({ error: '口令不对' }, { status: 401 });
  const now = Date.now();
  const list = (await recentOrders()).filter((o) => o.status !== 'new' || now < o.expiresAt).map((o) => ({
    id: o.id, amount: yuan(o.amountCents), status: o.status, createdAt: o.createdAt,
    expired: o.status !== 'paid' && now >= o.expiresAt,
  }));
  return Response.json(list, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!isAdmin(request)) return Response.json({ error: '口令不对' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('id');
  const o = isOrderId(id) ? await readOrder(id) : null;
  if (!o) return Response.json({ error: '订单不存在' }, { status: 404 });
  // 过期订单也允许确认：客户可能晚付了钱，由你核对后决定。
  if (o.status !== 'paid') {
    o.status = 'paid';
    o.paidAt = Date.now();
    await saveOrder(o);
  }
  return Response.json({ ok: true });
}
