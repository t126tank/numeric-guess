<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# 数字协同引擎

输入一个目标数和两个边界，页面即时算出它是否落在区间内、所处位置和区间宽度。AI 洞察由 Gemini 生成，以中、英、日三语输出，需付费解锁。

AI Studio 原项目：https://ai.studio/apps/drive/1xrFraFeVZ67-l0qbK9f9KY5F9cL_bIp3
线上地址：https://numeric-guess.vercel.app

## 本地运行

**前置条件：** Node.js `^20.19.0 || >=22.12.0`（运行 `npm test` 需 22.3 及以上）

1. 安装依赖：`npm install`
2. 在 `.env.local` 中写入以下变量（只由服务器端函数读取，不会发到浏览器）：
   - `GEMINI_API_KEY=...`
   - `ACCESS_ANSWERS=<答案1>,<答案2>`
   - `ADMIN_TOKEN=<长随机口令>`
   - `BLOB_READ_WRITE_TOKEN=...`（用 `npx vercel env pull` 获取）
3. 连同接口一起启动：`npx vercel dev`
   （`npm run dev` 只启动前端，接口不可用。）
4. 运行测试：`npm test`

## 部署（Vercel）

| 环境变量 | 类型 | 说明 |
| --- | --- | --- |
| `GEMINI_API_KEY` | Sensitive | Google AI Studio 的 API Key |
| `ACCESS_ANSWERS` | Plain | “喜欢的食物？”的可接受答案，逗号分隔，不区分大小写 |
| `ADMIN_TOKEN` | Sensitive | 收款后台口令；同时用作已付款 Cookie 的签名密钥，更换后所有已付款凭证失效 |
| `PRICE_CENTS` | Plain，可选 | 原价（分），默认 `900`，即 9 元；每单另加 1–99 分零头 |
| `BLOB_READ_WRITE_TOKEN` | 自动 | 把私有 Blob 存储连接到项目后由 Vercel 自动生成 |

修改环境变量后需要 Redeploy 才会生效。

在 Vercel 项目的 Storage → Blob 中，把经营收款码图片以 `qr.png` 为名上传到存储根目录。未上传时付款面板显示示例二维码（`public/dummy-qr.svg`，内容只是一句说明文字），并提示请勿扫码付款。

## 访问验证与付款流程

1. **访问验证**：首页先问“喜欢的食物？”。`api/auth.ts` 把回答与 `ACCESS_ANSWERS` 比对，通过后下发 HttpOnly Cookie。没有这个 Cookie，所有接口都拒绝访问。修改 `ACCESS_ANSWERS` 会让所有人重新验证。
2. **免费计算**：区间判断、位置、宽度都在浏览器里计算。
3. **付款解锁 AI 洞察**（经营收款码 + 手动确认）：
   1. 点“付款解锁 AI 洞察”，`POST /api/orders` 生成订单。金额为原价加随机零头，同一时间未付款的订单金额互不相同；订单 10 分钟内有效。
   2. 客户用支付宝或微信扫码，按页面显示的精确金额付款，再点“我已付款”。
   3. 站长打开 `/admin`，输入 `ADMIN_TOKEN`，核对到账后点“确认收款”。客户已声明付款的订单以黄色高亮。
   4. 客户页面每 3 秒查询一次订单。确认后服务器下发已付款 Cookie（`订单号.HMAC 签名`，30 天有效），随后自动显示 AI 洞察。

| 接口 | 说明 |
| --- | --- |
| `GET/POST /api/auth` | 查询验证与付款状态 / 提交答案 |
| `POST /api/orders` | 下单；零头用完时返回 503 |
| `GET /api/orders?id=…` | 查询订单；已确认时下发已付款 Cookie |
| `POST /api/orders?id=…` | 客户声明“我已付款” |
| `GET /api/qr` | 经营收款码图片（读取 Blob 存储中的 `qr.png`） |
| `GET /api/admin` | 后台订单列表，需请求头 `x-admin-token` |
| `POST /api/admin?id=…` | 确认收款，需请求头 `x-admin-token`；过期订单也可确认 |
| `POST /api/insight` | AI 洞察；未验证返回 401，未付款返回 402 |

## 已知限制

- 个人收款码和经营收款码都不会把到账通知推送给程序，所以只能人工确认。全自动确认需要支付宝当面付或微信 Native 支付等商户接口。
- 订单存放在 Blob 存储中，每单一个 JSON 文件，适合小流量。并发下单时极少数情况下可能出现相同金额；流量变大后改用 Upstash Redis。
- 下单接口没有限流，上线规模变大后可在 Vercel Firewall 加限流规则。
