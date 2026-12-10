// 全路由审计：逐页访问，抓 console 报错 / 未捕获异常 / 白屏 / 横向溢出
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9340;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-audit';
const BASE = 'http://127.0.0.1:5278';

const ROUTES = [
  ['/', '发现页'],
  ['/e/e-demo-01', '漫展详情'],
  ['/e/e-demo-04', '联动餐厅'],
  ['/e/new', '提交活动'],
  ['/t/t-demo-1', '团队详情'],
  ['/t/new', '建团'],
  ['/m', '消息列表'],
  ['/b', '约拍广场'],
  ['/me', '我的'],
  ['/p/u-demo-02', '服务方主页'],
  ['/terms', '用户协议'],
  ['/this-does-not-exist', '不存在的路由'],
];

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`,
  '--window-size=400,900', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const l = await r.json();
      const p = l.find(t => t.type === 'page');
      if (p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl;
    } catch { /* wait */ }
    await sleep(400);
  }
  throw new Error('cdp fail');
}

const ws = new WebSocket(await getWs());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
const events = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    events.push({ type: 'EXCEPTION', text: d.exception?.description || d.text });
  }
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
    events.push({ type: m.params.type.toUpperCase(), text: m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200) });
  }
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) {
    events.push({ type: 'LOG-' + m.params.entry.level, text: m.params.entry.text.slice(0, 200) });
  }
};
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => pending.set(mid, r)); };

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true });

const report = [];
for (const [path, name] of ROUTES) {
  events.length = 0;
  await send('Page.navigate', { url: BASE + path });
  await sleep(2600);

  const probe = await send('Runtime.evaluate', {
    expression: `(() => {
      const de = document.documentElement;
      return JSON.stringify({
        textLen: (document.body.innerText || '').trim().length,
        overflow: de.scrollWidth - window.innerWidth,
        title: (document.querySelector('h1,h2')?.innerText || '').slice(0, 30)
      });
    })()`,
    returnByValue: true,
  });
  let p = {};
  try { p = JSON.parse(probe.result.result.value); } catch { p = { textLen: -1, overflow: -1, title: '' }; }

  const errs = events.filter(e => e.type !== 'WARNING' && e.type !== 'LOG-warning');
  const warns = events.filter(e => e.type === 'WARNING' || e.type === 'LOG-warning');
  report.push({ path, name, ...p, errs: errs.length, warns: warns.length, samples: errs.slice(0, 2).map(e => e.text) });
  console.log(`${name.padEnd(8)} ${path.padEnd(22)} 文字${String(p.textLen).padStart(4)} 溢出${String(p.overflow).padStart(3)}px 错误${errs.length} 警告${warns.length}`);
  if (errs.length) errs.slice(0, 3).forEach(e => console.log(`        ✗ ${e.text}`));
}

const bad = report.filter(r => r.errs > 0 || r.textLen < 20 || r.overflow > 2);
console.log('\n' + '='.repeat(60));
console.log(`  访问 ${report.length} 个路由，问题页 ${bad.length} 个`);
bad.forEach(b => console.log(`   ⚠ ${b.name} ${b.path}｜文字${b.textLen}｜溢出${b.overflow}px｜错误${b.errs}`));
console.log('='.repeat(60));

writeFileSync('D:\\ds工作区\\coslink-app\\过程记录\\审计报告.json', JSON.stringify(report, null, 2));
ws.close(); chrome.kill(); await sleep(500);
rmSync(PROF, { recursive: true, force: true });
process.exit(0);
