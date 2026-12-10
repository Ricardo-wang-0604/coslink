// 子路径部署预检：确认 /coslink/ 下能正常渲染
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9356;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-base';
const BASE = 'http://127.0.0.1:5290/coslink';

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
let id = 0; const pending = new Map(); const errs = []; const failedReq = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 150));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 150));
  if (m.method === 'Network.loadingFailed') failedReq.push(m.params.errorText + ' ' + (m.params.type || ''));
};
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true });

const ROUTES = ['/', '/t/t-demo-1', '/b', '/me', '/terms'];
for (const r of ROUTES) {
  errs.length = 0; failedReq.length = 0;
  await send('Page.navigate', { url: BASE + r });
  await sleep(2800);
  if (r === '/') {
    await js(`(() => { const cb=document.querySelector('input[type=checkbox]'); if(cb&&!cb.checked) cb.click();
      const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='继续使用'); if(b)b.click(); })()`);
    await sleep(900);
  }
  const p = JSON.parse(await js(`(() => {
    const de = document.documentElement;
    return JSON.stringify({ textLen: (document.body.innerText||'').trim().length, overflow: de.scrollWidth - window.innerWidth,
      title: document.title, imgs: document.querySelectorAll('img').length });
  })()`) ?? '{}');
  const flag = (errs.length || p.textLen < 20) ? '✗' : '✓';
  console.log(`${flag} ${r.padEnd(14)} 文字${String(p.textLen).padStart(4)} 图${String(p.imgs).padStart(2)} 溢出${String(p.overflow).padStart(3)} 错${errs.length} 失败请求${failedReq.length}`);
  errs.slice(0, 2).forEach(e => console.log('    ' + e));
  failedReq.slice(0, 2).forEach(f => console.log('    req-fail: ' + f));
}

// 深层链接回退测试：直接访问不存在的路径
errs.length = 0;
await send('Page.navigate', { url: BASE + '/t/t-demo-1' });
await sleep(2800);
const deep = await js(`JSON.stringify({ url: location.pathname, textLen: (document.body.innerText||'').trim().length })`);
console.log('深层链接:', deep);

const s = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('D:\\ds工作区\\coslink-app\\_base_shot.png', Buffer.from(s.result.data, 'base64'));

ws.close(); chrome.kill(); await sleep(300);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
