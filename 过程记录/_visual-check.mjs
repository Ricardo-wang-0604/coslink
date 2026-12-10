// 视觉重构验收：多宽度 + 双视角截图
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9362;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-visual';
const BASE = 'http://127.0.0.1:5290/coslink';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\视觉验收';
mkdirSync(OUT, { recursive: true });

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`, '--window-size=1440,1000', 'about:blank'], { stdio: 'ignore' });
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

await send('Runtime.enable'); await send('Page.enable');

async function setViewport(w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: w < 700 });
  await sleep(900);
}
async function agree() {
  await js(`(() => {
    const cb = document.querySelector('input[type=checkbox]');
    if (cb && !cb.checked) cb.click();
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '继续使用');
    if (b) b.click();
  })()`);
  await sleep(1000);
}
async function goto(path) {
  await send('Page.navigate', { url: BASE + path });
  await sleep(3400);
  await agree();
  await sleep(600);
}
async function shot(name, full = false) {
  let h = 900;
  if (full) {
    h = Math.min(Math.max(await js(`document.body.scrollHeight`) ?? 900, 900), 3200);
    await send('Emulation.setDeviceMetricsOverride', { width: (await js('window.innerWidth')), height: h, deviceScaleFactor: 2, mobile: true });
    await sleep(700);
  }
  const s = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}\\${name}.png`, Buffer.from(s.result.data, 'base64'));
  console.log('  已存', name);
}

// 登录
await setViewport(390, 900);
await goto('/welcome');
await js(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>/演示/.test(x.textContent)); if(b) b.click(); })()`);
await sleep(3200);

// 发现页 390
errs = [];
await goto('/');
console.log('Discover 390 err=', errs.length);
await shot('A1-发现页-390', true);

// 发现页 1280
await setViewport(1280, 900);
errs = [];
await goto('/');
const desk = JSON.parse(await js(`(() => { const de=document.documentElement; return JSON.stringify({
  overflow: de.scrollWidth - window.innerWidth, textLen:(document.body.innerText||'').trim().length }); })()`) ?? '{}');
console.log('Discover 1280 溢出=', desk.overflow, ' err=', errs.length);
await shot('A2-发现页-1280');

// 团队详情 390 · 团长视角（u-demo-01 是 t-demo-1 的团长）
await setViewport(390, 900);
await js(`localStorage.setItem('coslink.mock.current_user','u-demo-01')`);
errs = [];
await goto('/t/t-demo-1');
const leaderView = await js(`(document.body.innerText||'').includes('团长视角') ? '团长视角' : '未知'`);
console.log('TeamDetail 队长视角:', leaderView, ' err=', errs.length);
await shot('B1-团队详情-390-团长', true);

// Coser 视角
await js(`localStorage.setItem('coslink.mock.current_user','u-demo-02')`);
errs = [];
await goto('/t/t-demo-1');
const coserView = await js(`(document.body.innerText||'').match(/团长视角|Coser/)?.[0] ?? '未知'`);
console.log('TeamDetail Coser 视角标记:', coserView, ' err=', errs.length);
await shot('B2-团队详情-390-Coser', true);

// 团队详情 1440
await setViewport(1440, 1000);
errs = [];
await goto('/t/t-demo-1');
const wide = JSON.parse(await js(`(() => { const de=document.documentElement; return JSON.stringify({
  overflow: de.scrollWidth - window.innerWidth }); })()`) ?? '{}');
console.log('TeamDetail 1440 溢出=', wide.overflow, ' err=', errs.length);
await shot('B3-团队详情-1440');

ws.close(); chrome.kill(); await sleep(400);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
