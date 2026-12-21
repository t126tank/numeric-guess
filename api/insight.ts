import { GoogleGenAI } from '@google/genai';
import { isAuthorized } from './_auth.js';
import { hasPaid } from './_orders.js';

// Vercel Function：GEMINI_API_KEY 只留在服务器端。需同时通过访问验证并完成付款。
export async function POST(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: '未通过访问验证' }, { status: 401 });
  if (!hasPaid(request)) return Response.json({ error: '请先付款解锁 AI 洞察' }, { status: 402 });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return Response.json({ error: '未配置 GEMINI_API_KEY' }, { status: 500 });

  const body = await request.json().catch(() => null);
  const { target, min, max } = body ?? {};
  if (![target, min, max].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return Response.json({ error: 'target、min、max 必须是有限数字' }, { status: 400 });
  }

  // SDK 3 默认使用 v1 API，而 gemini-3-flash-preview 等预览模型只在 v1beta 上提供。
  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Analyze these numbers: Target: ${target}, Min bound: ${min}, Max bound: ${max}.
        Provide a short, fascinating mathematical or historical paragraph about these specific numbers.
        Focus on their relationship or individual properties. Keep it under 100 words.
        Write the same paragraph in three languages, in this order: Chinese, English, Japanese.
        Separate the three versions with a blank line and do not add language labels.
        Reply in plain text without Markdown.`,
    });
    return Response.json({ text: response.text ?? '' });
  } catch (error) {
    // Gemini 的报错只含状态和原因、不含密钥；原样返回便于排查。
    console.error('Gemini 调用失败：', error);
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
