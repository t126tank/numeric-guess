import { GoogleGenAI } from '@google/genai';
import { isAuthorized } from './_auth.js';

// Vercel Function: keeps GEMINI_API_KEY on the server.
export async function POST(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return Response.json({ error: 'GEMINI_API_KEY is not set' }, { status: 500 });

  const body = await request.json().catch(() => null);
  const { target, min, max } = body ?? {};
  if (![target, min, max].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return Response.json({ error: 'target, min and max must be finite numbers' }, { status: 400 });
  }

  // SDK 3 defaults to the v1 API, which lacks preview models such as gemini-3-flash-preview.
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
    // Gemini errors carry status and reason, not the key; surface them so failures are diagnosable.
    console.error('Gemini call failed:', error);
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
