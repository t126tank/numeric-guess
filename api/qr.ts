import { get } from '@vercel/blob';
import { isAuthorized } from './_auth.js';

// 经营收款码图片：在 Vercel 的 Blob 存储根目录上传 qr.png 即可，无需改代码或重新部署。
export async function GET(request: Request) {
  if (!isAuthorized(request)) return new Response('未通过访问验证', { status: 401 });
  const r = await get('qr.png', { access: 'private' }).catch(() => null);
  if (r?.statusCode !== 200) return new Response('还没上传收款码图片 qr.png', { status: 404 });
  return new Response(r.stream, { headers: { 'Content-Type': r.blob.contentType || 'image/png', 'Cache-Control': 'private, max-age=300' } });
}
