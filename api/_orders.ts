import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { get, list, put } from '@vercel/blob';

// 经营收款码 + 手动确认：订单存在 Vercel Blob（私有），每单一个 JSON 文件。
// 以 "_" 开头的文件不会被 Vercel 当作路由。

export type Order = {
  id: string;
  amountCents: number;
  status: 'new' | 'claimed' | 'paid';
  createdAt: number;
  expiresAt: number;
  claimedAt?: number;
  paidAt?: number;
};

const ORDER_TTL_MS = 10 * 60 * 1000;
const PAID_COOKIE = 'paid';
const priceCents = () => Number(process.env.PRICE_CENTS) || 900;
const path = (id: string) => `orders/${id}.json`;
export const isOrderId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
export const yuan = (cents: number) => (cents / 100).toFixed(2);
const isOpen = (o: Order) => o.status !== 'paid' && Date.now() < o.expiresAt;

export async function readOrder(id: string): Promise<Order | null> {
  const r = await get(path(id), { access: 'private', useCache: false }).catch(() => null);
  return r?.statusCode === 200 ? ((await new Response(r.stream).json()) as Order) : null;
}

export async function saveOrder(o: Order): Promise<void> {
  await put(path(o.id), JSON.stringify(o), {
    access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60,
  });
}

// 最近的订单（按更新时间倒序）。sinceMs 用来只读近期订单，减少读取次数。
export async function recentOrders(sinceMs = 0, limit = 100): Promise<Order[]> {
  const { blobs } = await list({ prefix: 'orders/', limit: 1000 });
  const picked = blobs.filter((b) => b.uploadedAt.getTime() >= sinceMs)
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime()).slice(0, limit);
  const orders = await Promise.all(picked.map((b) => readOrder(b.pathname.slice(7, -5))));
  return orders.filter((o): o is Order => o !== null).sort((a, b) => b.createdAt - a.createdAt);
}

// 每单加 1–99 分零头，让同一时间未付款的订单金额互不相同，方便对账。
// shortcut: 先读再写，并发下单时极少数情况下可能撞同一金额；流量大了换 Upstash Redis 做原子分配。
export async function createOrder(): Promise<Order | null> {
  const price = priceCents();
  const used = new Set((await recentOrders(Date.now() - ORDER_TTL_MS, 1000)).filter(isOpen).map((o) => o.amountCents));
  const free: number[] = [];
  for (let c = 1; c <= 99; c++) if (!used.has(price + c)) free.push(price + c);
  if (!free.length) return null;
  const now = Date.now();
  const o: Order = { id: randomBytes(16).toString('hex'), amountCents: free[randomInt(free.length)], status: 'new', createdAt: now, expiresAt: now + ORDER_TTL_MS };
  await saveOrder(o);
  return o;
}

export function publicView(o: Order) {
  return { id: o.id, amount: yuan(o.amountCents), status: o.status, expiresAt: o.expiresAt };
}

export function isAdmin(request: Request): boolean {
  const want = process.env.ADMIN_TOKEN;
  if (!want) return false; // 未配置口令时后台一律拒绝
  const got = Buffer.from(request.headers.get('x-admin-token') ?? '');
  const w = Buffer.from(want);
  return got.length === w.length && timingSafeEqual(got, w);
}

// 已付款凭证：Cookie 值为 "订单号.签名"，签名密钥取自 ADMIN_TOKEN，无需读存储即可校验；换口令即全部作废。
function sign(id: string): string | null {
  const key = process.env.ADMIN_TOKEN;
  return key ? createHmac('sha256', key).update(`paid:${id}`).digest('hex') : null;
}

export function paidCookie(id: string): string {
  return `${PAID_COOKIE}=${id}.${sign(id)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
}

export function hasPaid(request: Request): boolean {
  const c = (request.headers.get('cookie') ?? '').split(';').map((s) => s.trim()).find((s) => s.startsWith(`${PAID_COOKIE}=`));
  const [id, sig] = (c?.slice(PAID_COOKIE.length + 1) ?? '').split('.');
  const want = isOrderId(id) ? sign(id) : null;
  return !!want && !!sig && sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}
