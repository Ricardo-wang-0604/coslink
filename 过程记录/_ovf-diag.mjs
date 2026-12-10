// 桌面端溢出定位 + 重新截图
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9364;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-ovf';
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
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Runtime.enable'); await send('Page.enable');

async function setViewport(w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: w < 700 });
  await sleep(800);
}
async function agree() {
  const r = await js(`(() => {
    const cb = document.querySelector('input[type=checkbox]');
    if (cb && !cb.checked) cb.click();
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '继续使用');
    if (b) { b.click(); return 'agreed'; }
    return 'no-modal';
  })()`);
  await sleep(1200);
  return r;
}

await setViewport(390, 900);
await send('Page.navigate', { url: BASE + '/welcome' });
await sleep(3500);
await js(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>/演示/.test(x.textContent)); if(b) b.click(); })()`);
await sleep(3000);
console.log('协议:', await agree());

// 定位 1280 下的溢出元素
await setViewport(1280, 900);
await send('Page.navigate', { url: BASE + '/' });
await sleep(3500);
await agree();
const culprits = await js(`(() => {
  const vw = window.innerWidth;
  const out = [];
  document.querySelectorAll('*').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > vw + 2) {
      out.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className || '').toString().slice(0, 70),
        right: Math.round(r.right),
        width: Math.round(r.width),
        depth: (() => { let d=0,p=el; while(p=p.parentElement) d++; return d; })()
      });
    }
  });
  out.sort((a,b) => a.depth - b.depth);
  return JSON.stringify({ vw, docW: document.documentElement.scrollWidth, items: out.slice(0, 12) }, null, 1);
})()`);
console.log(culprits);

ws.close(); chrome.kill(); await sleep(300);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
