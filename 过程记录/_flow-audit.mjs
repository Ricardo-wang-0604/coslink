// 新流程审计：未登录→welcome→演示账号→各页面
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9360;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-flow';
const BASE = 'http://127.0.0.1:5290/coslink';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\预览';
mkdirSync(OUT, { recursive: true });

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
let id = 0; const pending = new Map(); let errs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 140));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 140));
};
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const probe = async () => JSON.parse(await js(`(() => {
  const de = document.documentElement;
  return JSON.stringify({ url: location.pathname, textLen: (document.body.innerText||'').trim().length,
    overflow: de.scrollWidth - window.innerWidth, h1: (document.querySelector('h1,h2')?.innerText||'').slice(0,24) });
})()`) ?? '{}');
async function shot(name) {
  const h = await js(`Math.min(Math.max(document.body.scrollHeight, 900), 2200)`);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.min(Math.max(h ?? 900, 900), 2200), deviceScaleFactor: 2, mobile: true });
  await sleep(500);
  const s = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}\\${name}.png`, Buffer.from(s.result.data, 'base64'));
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true });
}

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true });

// 1. 未登录访问首页
errs = [];
await send('Page.navigate', { url: BASE + '/' });
await sleep(3500);
let p = await probe();
console.log(`未登录访问 / → ${p.url}  「${p.h1}」  文字${p.textLen}  错${errs.length}`);
await shot('22-未登录跳转welcome');

// 2. 直接访问注册页
errs = [];
await send('Page.navigate', { url: BASE + '/register' });
await sleep(3000);
p = await probe();
console.log(`访问 /register → ${p.url}  文字${p.textLen}  错${errs.length}`);
await shot('23-注册页');

// 3. 用演示账号进入
errs = [];
await send('Page.navigate', { url: BASE + '/welcome' });
await sleep(3000);
const clicked = await js(`(() => {
  const b = [...document.querySelectorAll('button,a')].find(x => /演示/.test(x.textContent));
  if (b) { b.click(); return b.textContent.trim(); } return null;
})()`);
console.log('点演示账号按钮:', clicked ?? '没找到');
await sleep(3000);
p = await probe();
console.log(`点完之后 → ${p.url}  文字${p.textLen}  错${errs.length}`);

// 4. 已登录状态下巡检
const ROUTES = [['/', '01-发现页'], ['/t/t-demo-1', '03-团队阵容表'], ['/b', '04-约拍广场'],
                ['/m', '05-消息'], ['/me', '06-我的'], ['/me/edit', '14-资料编辑']];
let bad = 0;
for (const [path, name] of ROUTES) {
  errs = [];
  await send('Page.navigate', { url: BASE + path });
  await sleep(3000);
  p = await probe();
  const ok = !errs.length && p.textLen > 20 && p.overflow <= 2;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name.padEnd(10)} ${p.url.padEnd(14)} 文字${String(p.textLen).padStart(4)} 溢出${String(p.overflow).padStart(3)} 错${errs.length}`);
  errs.slice(0, 2).forEach(e => console.log('    ' + e));
  await shot(name);
}

console.log(`\n问题页 ${bad} 个`);
ws.close(); chrome.kill(); await sleep(300);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
