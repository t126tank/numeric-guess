<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1xrFraFeVZ67-l0qbK9f9KY5F9cL_bIp3

## Run Locally

**Prerequisites:** Node.js `^20.19.0 || >=22.12.0`

1. Install dependencies: `npm install`
2. Put `GEMINI_API_KEY=...` and `ACCESS_ANSWERS=<answer1>,<answer2>` in `.env.local` (read only by the server functions, never sent to the browser).
3. Run the app with its API: `npx vercel dev`
   (`npm run dev` serves only the frontend; the AI insight then shows its offline message.)

## Deploy

Deployed on Vercel. `api/insight.ts` is a Vercel Function that calls Gemini, so set
`GEMINI_API_KEY` in the Vercel project's Environment Variables.

The site opens with an access question (喜欢的食物？). `api/auth.ts` checks the answer against
`ACCESS_ANSWERS` (comma-separated, case-insensitive) and sets an HttpOnly cookie; `/api/insight` refuses
requests without it. Changing `ACCESS_ANSWERS` signs everyone out. Run the auth tests with `npm test`.
