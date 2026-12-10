// 线上站点审计：对 GitHub Pages 的真实 URL 逐页检查
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9358;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-live';
const BASE = 'https://ricardo-wang-0604.github.io/coslink';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\线上';
mkdirSync(OUT, { recursive: true });

const ROUTES = [
  ['/', '01-发现页'],
  ['/e/e-demo-01', '02-漫展详情'],
  ['/t/t-demo-1', '03-团队阵容表'],
  ['/b', '04-约拍广场'],
  ['/m', '05-消息'],
  ['/me', '06-我的'],
  ['/register', '07-注册'],
  ['/terms', '08-用户协议'],
  ['/t/t-demo-1', '09-深层链接'],
];

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`, '--window-size=420,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getWs() {
  for (let i = 0; i < 40; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl; } catch {}
    await sleep(400);
  }
  throw new Error('cdp fail');
}
const ws = new WebSocket(await getWs());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); let errs = []; let fails = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 160));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 160));
  if (m.method === 'Network.loadingFailed') fails.push(m.params.errorText + ' ' + (m.params.type || ''));
};
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true });

// 全新浏览器没有登录态，先用「演示账号」进入
await send('Page.navigate', { url: BASE + '/welcome' });
await sleep(4000);
const loginClick = await js(`(() => {
  const b = [...document.querySelectorAll('button,a')].find(x => /演示/.test(x.textContent));
  if (b) { b.click(); return b.textContent.trim(); } return null;
})()`);
console.log('登录动作:', loginClick ?? '未找到演示入口');
await sleep(3500);
console.log('登录后 URL:', await js('location.pathname'));

let bad = 0;
for (const [path, name] of ROUTES) {
  errs = []; fails = [];
  await send('Page.navigate', { url: BASE + path });
  await sleep(5000);
  if (path === '/') {
    await js(`(() => { const cb=document.querySelector('input[type=checkbox]'); if(cb&&!cb.checked) cb.click();
      const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='继续使用'); if(b)b.click(); })()`);
    await sleep(1000);
  }
  const p = JSON.parse(await js(`(() => {
    const de = document.documentElement;
    return JSON.stringify({ textLen:(document.body.innerText||'').trim().length, overflow: de.scrollWidth - window.innerWidth,
      url: location.pathname, title: document.title });
  })()`) ?? '{}');
  const ok = !errs.length && p.textLen > 20 && p.overflow <= 2;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name.padEnd(10)} ${path.padEnd(16)} 文字${String(p.textLen).padStart(4)} 溢出${String(p.overflow).padStart(3)} 错${errs.length} 失败请求${fails.length}`);
  if (p.url && path !== '/' && !p.url.includes(path.split('/').slice(0, 2).join('/'))) console.log('    ⚠ URL 被改写为 ' + p.url);
  errs.slice(0, 2).forEach(e => console.log('    ' + e));
  fails.slice(0, 2).forEach(f => console.log('    req: ' + f));

  const h = await js(`Math.min(Math.max(document.body.scrollHeight, 900), 2200)`);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.min(Math.max(h ?? 900, 900), 2200), deviceScaleFactor: 2, mobile: true });
  await sleep(500);
  const s = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}\\${name}.png`, Buffer.from(s.result.data, 'base64'));
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true });
}

console.log('\n' + '='.repeat(60));
console.log(`  ${ROUTES.length} 个页面，问题 ${bad} 个`);
console.log('='.repeat(60));
ws.close(); chrome.kill(); await sleep(400);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
