import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';

// 访问验证：答案只在服务器端（api/auth.ts）校验，不会下发到浏览器。
const AccessGate = ({ onPass }: { onPass: () => void }) => {
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setError('');
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
      });
      if (res.ok) onPass();
      else setError(res.status === 401 ? '回答不正确，请再试一次。' : `验证失败（${res.status}）`);
    } catch {
      setError('网络错误，请稍后再试。');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm px-4">
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="gate-title" className="glass w-full max-w-sm p-8 space-y-5">
        <h2 id="gate-title" className="text-xl font-bold text-indigo-300">访问验证</h2>
        <label htmlFor="gate-answer" className="block text-slate-300">喜欢的食物？</label>
        <input
          id="gate-answer"
          autoFocus
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-lg input-glow"
        />
        {error && <p role="alert" className="text-rose-400 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={checking || !answer.trim()}
          className="w-full py-3 rounded-xl font-bold bg-gradient-to-r from-violet-600 to-indigo-600 disabled:opacity-50"
        >
          {checking ? '验证中…' : '进入'}
        </button>
      </form>
    </div>
  );
};

type PayOrder = { id: string; amount: string; status: 'new' | 'claimed' | 'paid'; expiresAt: number };
const ORDER_KEY = 'payOrderId';

// 付款解锁 AI 洞察：扫经营收款码按精确金额付款，后台（/admin）人工确认后自动解锁。
const PayPanel = ({ onPaid }: { onPaid: () => void }) => {
  const [order, setOrder] = useState<PayOrder | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [qrMissing, setQrMissing] = useState(false);

  const call = async (url: string, method = 'GET'): Promise<PayOrder> => {
    const res = await fetch(url, { method });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || `请求失败（${res.status}）`), { status: res.status });
    return data;
  };

  // 有订单且未付款时每 3 秒查询一次；确认收款后服务器下发已付款 Cookie。
  useEffect(() => {
    const id = order?.id ?? localStorage.getItem(ORDER_KEY);
    if (!id || order?.status === 'paid') return;
    const poll = () => call(`/api/orders?id=${id}`).then((o) => {
      setOrder(o);
      if (o.status === 'paid') { localStorage.removeItem(ORDER_KEY); onPaid(); }
    }).catch((e) => {
      if (e.status === 404) { localStorage.removeItem(ORDER_KEY); setOrder(null); }
    });
    poll();
    const timer = setInterval(poll, 3000);
    return () => clearInterval(timer);
  }, [order?.id, order?.status]);

  const buy = async () => {
    setBusy(true); setError('');
    try {
      const o = await call('/api/orders', 'POST');
      localStorage.setItem(ORDER_KEY, o.id);
      setOrder(o);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const claim = async () => {
    if (!order) return;
    try { setOrder(await call(`/api/orders?id=${order.id}`, 'POST')); } catch (e) { setError((e as Error).message); }
  };

  if (!order) {
    return (
      <div className="space-y-3">
        <p className="text-slate-300">AI 洞察需付费解锁，一次付款 30 天内有效。</p>
        {error && <p role="alert" className="text-rose-400 text-sm">{error}</p>}
        <button onClick={buy} disabled={busy} className="px-6 py-3 rounded-xl font-bold bg-gradient-to-r from-violet-600 to-indigo-600 disabled:opacity-50">
          {busy ? '下单中…' : '付款解锁 AI 洞察'}
        </button>
      </div>
    );
  }

  if (order.status === 'new' && Date.now() > order.expiresAt) {
    return (
      <div className="space-y-3">
        <p className="text-slate-300">订单已过期。</p>
        <button onClick={() => { localStorage.removeItem(ORDER_KEY); setOrder(null); }} className="px-6 py-3 rounded-xl font-bold bg-slate-700">重新下单</button>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-center">
      <p className="text-slate-300">请用支付宝或微信扫码，<b>务必输入以下金额</b>：</p>
      <p className="text-3xl font-bold text-rose-400 mono">¥ {order.amount}</p>
      {/* 真收款码未上传时显示示例码；示例码内容只是一句说明文字，扫了也无法付款。 */}
      <img src={qrMissing ? '/dummy-qr.svg' : '/api/qr'} alt={qrMissing ? '示例收款码' : '经营收款码'} onError={() => setQrMissing(true)} className="w-60 h-60 mx-auto object-contain bg-white rounded-xl" />
      {qrMissing && <p className="text-amber-400 text-sm">示例二维码，仅供演示，请勿扫码付款。</p>}
      <p className="text-slate-500 text-sm">金额不对将无法对账。订单 10 分钟内有效。</p>
      {error && <p role="alert" className="text-rose-400 text-sm">{error}</p>}
      {order.status === 'claimed'
        ? <p role="status" className="text-slate-300">已收到你的付款通知，等待确认中，本区域会自动刷新…</p>
        : <button onClick={claim} className="px-6 py-3 rounded-xl font-bold bg-gradient-to-r from-violet-600 to-indigo-600">我已付款</button>}
    </div>
  );
};

const App = () => {
  // null = 正在向服务器确认该浏览器是否持有有效的访问 Cookie。
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    fetch('/api/auth')
      .then((res) => (res.ok ? res.json() : { authorized: false }))
      .then((data) => { setAuthorized(Boolean(data.authorized)); setPaid(Boolean(data.paid)); })
      .catch(() => setAuthorized(false));
  }, []);
  const [targetNum, setTargetNum] = useState<string>('3.1415');
  const [intA, setIntA] = useState<string>('47000');
  const [intB, setIntB] = useState<string>('53000');
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<{
    math: any;
    aiInsight: string | null; // null = 尚未付款，显示付款面板
  } | null>(null);

  const fetchInsight = async (target: number, min: number, max: number): Promise<string> => {
    try {
      const res = await fetch('/api/insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, min, max }),
      });
      if (!res.ok) throw new Error(`洞察接口 ${res.status}：${await res.text()}`);
      const data = await res.json();
      return data.text || '暂无洞察。';
    } catch (error) {
      console.error('AI 分析失败：', error);
      return '数字今天有点害羞。数学上的协同依然存在，但 AI 洞察暂时离线。';
    }
  };

  // 付款确认后，为当前结果补上 AI 洞察。
  useEffect(() => {
    if (!paid || !result || result.aiInsight !== null) return;
    const { math } = result;
    fetchInsight(math.target, math.min, math.max).then((aiInsight) => setResult((r) => (r && r.math === math ? { ...r, aiInsight } : r)));
  }, [paid, result]);

  const performAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const f = parseFloat(targetNum);
    const a = parseInt(intA);
    const b = parseInt(intB);

    if (isNaN(f) || isNaN(a) || isNaN(b)) {
      alert('请确保所有输入都是有效数字。');
      setLoading(false);
      return;
    }

    const min = Math.min(a, b);
    const max = Math.max(a, b);
    const isInside = f >= min && f <= max;
    const progress = max === min ? 0 : ((f - min) / (max - min)) * 100;

    const mathStats = {
      isInside,
      progress: progress.toFixed(2),
      min,
      max,
      range: max - min,
      target: f,
      isInteger: Number.isInteger(f)
    };

    const aiInsight = paid ? await fetchInsight(f, min, max) : null;
    setResult({ math: mathStats, aiInsight });
    setLoading(false);
  };

  if (authorized === null) return null;
  if (!authorized) return <AccessGate onPass={() => setAuthorized(true)} />;

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <header className="mb-12 text-center">
        <h1 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-violet-400 to-indigo-300">
          数字协同引擎
        </h1>
        <p className="text-slate-400 text-lg">探索你的数值与约束之间的关系。</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        {/* 输入区 */}
        <div className="md:col-span-5">
          <form onSubmit={performAnalysis} className="glass p-8 space-y-6">
            <div>
              <label className="block text-xs font-semibold tracking-wider text-slate-500 mb-2">目标浮点值</label>
              <input 
                type="number" 
                step="any"
                value={targetNum}
                onChange={(e) => setTargetNum(e.target.value)}
                className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-lg mono input-glow text-violet-300"
                placeholder="例如 42.75"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold tracking-wider text-slate-500 mb-2">边界 α</label>
                <input 
                  type="number" 
                  step="1"
                  value={intA}
                  onChange={(e) => setIntA(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-lg mono input-glow"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold tracking-wider text-slate-500 mb-2">边界 Ω</label>
                <input 
                  type="number" 
                  step="1"
                  value={intB}
                  onChange={(e) => setIntB(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-lg mono input-glow"
                  placeholder="100"
                />
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className={`w-full py-4 rounded-xl font-bold text-lg transition-all duration-300 
                ${loading 
                  ? 'bg-slate-700 cursor-not-allowed' 
                  : 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:shadow-[0_0_20px_rgba(124,58,237,0.4)] active:scale-95'
                }`}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  处理中…
                </span>
              ) : '分析协同'}
            </button>
          </form>
        </div>

        {/* 结果区 */}
        <div className="md:col-span-7">
          {result ? (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="glass p-8 shimmer-bg">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold text-indigo-300 uppercase tracking-widest">数学状态</h2>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${result.math.isInside ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                    {result.math.isInside ? '区间内' : '区间外'}
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="relative h-4 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className={`absolute top-0 left-0 h-full transition-all duration-1000 ease-out ${result.math.isInside ? 'bg-gradient-to-r from-violet-500 to-indigo-500' : 'bg-slate-600'}`}
                      style={{ width: `${Math.max(0, Math.min(100, result.math.progress))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs mono text-slate-500">
                    <span>{result.math.min}</span>
                    <span>位置 {result.math.progress}%</span>
                    <span>{result.math.max}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-8">
                  <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800">
                    <p className="text-xs text-slate-500 mb-1">区间宽度</p>
                    <p className="text-xl mono">{result.math.range}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800">
                    <p className="text-xs text-slate-500 mb-1">数值类型</p>
                    <p className="text-xl mono">{result.math.isInteger ? '整数' : '有理数'}</p>
                  </div>
                </div>
              </div>

              <div className="glass p-8 border-l-4 border-l-violet-500">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <svg className="w-5 h-5 text-violet-400" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-3a1 1 0 00-.867.5 1 1 0 11-1.731-1A3 3 0 0113 8a3.001 3.001 0 01-2 2.83V11a1 1 0 11-2 0v-1a1 1 0 011-1 1 1 0 100-2zm0 8a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                  </svg>
                  AI 协同洞察
                </h3>
                {result.aiInsight === null
                  ? <PayPanel onPaid={() => setPaid(true)} />
                  : <p className="text-slate-300 leading-relaxed italic whitespace-pre-line">"{result.aiInsight}"</p>}
              </div>
            </div>
          ) : (
            <div className="glass h-full flex flex-col items-center justify-center p-12 text-center text-slate-500">
              <div className="w-16 h-16 rounded-full bg-slate-800/50 flex items-center justify-center mb-6">
                <svg className="w-8 h-8 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <p className="text-lg">等待输入参数…</p>
              <p className="text-sm mt-2">输入数值，解锁数学共振数据。</p>
            </div>
          )}
        </div>
      </div>

      <footer className="mt-16 text-center text-slate-600 text-xs">
        <p>由 Gemini 3 Flash 与高精度计算逻辑驱动</p>
      </footer>
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
